// Nobody may be left waiting without an end or a message. Phones talk through a fake hub.
// Every phone runs on one clock that only the test moves, so a busy computer cannot change the result.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const site = fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'; // same rule as quick.js
const html = fs.readFileSync(path.join(__dirname, site, 'index.html'), 'utf8')
  .replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');

let now = Date.parse('2026-01-01T12:00:00Z'), lastId = 0;
const jobs = new Map(); // id -> { at, fn, every, owner }
function addJob(owner, fn, ms, every) {
  const wait = Math.max(1, Number(ms) || 0);
  jobs.set(++lastId, { at: now + wait, fn, every: every ? wait : 0, owner });
  return lastId;
}
const settle = () => new Promise(resolve => setImmediate(resolve)); // let promises finish
// run the next job that is due by the given time; false when there is none
async function step(end) {
  let id = 0, job = null;
  for (const [k, j] of jobs) if (j.at <= end && (!job || j.at < job.at)) { id = k; job = j; }
  if (!job) { now = end; return false; }
  now = job.at;
  if (job.every) job.at += job.every; else jobs.delete(id);
  job.fn();
  await settle();
  return true;
}
async function sleep(seconds) { const end = now + seconds * 1000; while (await step(end)); }
async function until(phone, check, seconds = 200) {
  const end = now + seconds * 1000;
  await settle();
  while (!phone.eval(check)) if (!await step(end)) return !!phone.eval(check);
  return true;
}

function world(t) {
  const hub = {};
  // line: how this phone's connection behaves. wait: ms until it is up (Infinity: every try times out), lag: ms a message of this phone is on its way, deaf: it looks open and carries nothing,
  // ping(answer): the phone can ask the server whether it is there
  const client = line => ({
    realtime: { socketAdapter: { getSocket: () => line.ping && { ping: line.ping } } },
    channel(name) {
      const subs = hub[name] || (hub[name] = []);
      const me = { handlers: [], name, line };
      const channel = {
        me,
        on(type, filter, cb) { me.handlers.push({ event: filter.event, cb }); return channel; },
        subscribe(cb) {
          let on = false;
          const up = () => { on = true; if (!subs.includes(me)) subs.push(me); cb('SUBSCRIBED'); };
          me.open = true;
          if (line.wait === Infinity) addJob(hub, () => me.open && !on && cb('TIMED_OUT'), 10000, true);
          else addJob(hub, () => me.open && up(), line.wait || 1);
          (line.calls || (line.calls = [])).push({ up: () => me.open && up(), down: () => { if (me.open) { cut(me); cb('CHANNEL_ERROR'); } } });
          return channel;
        },
        send(m) {
          const text = JSON.stringify(m.payload);
          for (const other of subs) if (other !== me && subs.includes(me) && !line.deaf) for (const h of other.handlers) {
            if (h.event === m.event) addJob(hub, () => subs.includes(other) && !other.line.deaf && h.cb({ payload: JSON.parse(text) }), line.lag || 1);
          }
          return Promise.resolve('ok');
        },
      };
      return channel;
    },
    removeChannel(channel) { drop(channel.me); return Promise.resolve('ok'); },
  });
  const drop = me => { me.open = false; cut(me); };
  const cut = me => { const subs = hub[me.name], i = subs.indexOf(me); if (i >= 0) subs.splice(i, 1); };
  return async (name, saved, line = {}) => {
    const shared = client(line), mine = [];
    const { window: w } = new JSDOM(html, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/',
      virtualConsole: new VirtualConsole(),
      beforeParse(w) {
        w.Date.now = () => now;
        w.setTimeout = (fn, ms, ...a) => addJob(w, () => fn(...a), ms);
        w.setInterval = (fn, ms, ...a) => addJob(w, () => fn(...a), ms, true);
        w.clearTimeout = w.clearInterval = id => { jobs.delete(id); };
        w.requestAnimationFrame = fn => addJob(w, () => fn(now), 50);
        w.cancelAnimationFrame = w.clearTimeout;
        for (const k in saved) w.localStorage.setItem(k, saved[k]);
        w.HL_NO_TRACK = true;
        w.supabase = { createClient: () => ({ ...shared, channel(n) { const c = shared.channel(n); mine.push(c.me); return c; } }) };
      },
    });
    // the page goes away without saying goodbye
    w.kill = () => { mine.forEach(drop); for (const [id, j] of jobs) if (j.owner === w) jobs.delete(id); w.close(); };
    t.after(w.kill);
    await until(w, `roomState==='ok'`);
    if (name) w.eval(`NAME=${JSON.stringify(name)}`);
    return w;
  };
}

async function friends(open, ...names) {
  const phones = [];
  for (const name of names) {
    const w = await open(name);
    w.eval(`startOnline(${!phones.length},'ABCD')`);
    phones.push(w);
    assert.ok(await until(phones[0], `G.players.length===${phones.length}`), `${name} did not join`);
  }
  phones[0].eval(`G.max=100;publishG();hostStart()`);
  for (const w of phones) assert.ok(await until(w, `G&&G.phase==='secrets'`), 'game did not start');
  return phones;
}
const lock = (...phones) => phones.forEach(w => w.document.getElementById('lockBtn').click());

// lock every number and wait for the first turn
async function firstTurn(...phones) {
  lock(...phones);
  for (const w of phones) assert.ok(await until(w, `G&&G.phase==='play'&&G.stage==='await'`, 60), 'play did not start');
}

async function reload(open, w, phase = 'secrets') {
  const saved = { ...w.localStorage };
  w.kill();
  const again = await open('', saved);
  assert.ok(await until(again, `G&&G.phase==='${phase}'`), 'the room was not restored');
  return again;
}

test('a friend who left is replaced even when the host reloads in between', async t => {
  const open = world(t);
  const [host, gone] = await friends(open, 'Host', 'Gone');
  lock(host);
  gone.kill();
  await sleep(3);
  const again = await reload(open, host);
  await sleep(60);
  assert.equal(again.eval('G.players[1].bot'), 0, 'a friend gets the full 90 seconds to come back');
  assert.ok(await until(again, 'G.players[1].bot===1', 60), 'still waiting for the friend who left');
});

for (const who of ['host', 'guest']) {
  test(`number picking still ends after the ${who} locks a number and reloads`, async t => {
    const open = world(t);
    const [host, guest] = await friends(open, 'Host', 'Guest');
    lock(who === 'host' ? host : guest);
    await sleep(3);
    const again = await reload(open, who === 'host' ? host : guest);
    assert.equal(again.document.getElementById('lockBtn'), null, 'the number was forgotten');
    lock(who === 'host' ? guest : host);
    assert.ok(await until(who === 'host' ? again : host, `G.phase==='play'`, 30), 'number picking never ended');
  });
}

const FREE = "You can leave for free. You won't lose any rating.";
const CLOSES = 'If you leave, the room closes for everyone.';
const screen = w => w.document.getElementById('app').textContent;

test('waiting for a number shows the time and, after 40 seconds, that leaving is free', async t => {
  const phones = await friends(world(t), 'Host', 'Guest'), [host, guest] = phones;
  assert.equal(guest.document.getElementById('waitFor'), null, 'shown to the player who is still picking');
  lock(guest);
  await sleep(20);
  const early = Number(screen(guest).match(/You've waited (\d+) sec/)[1]);
  assert.ok(early >= 19 && early <= 21, `waited 20 seconds, the screen says ${early}`);
  assert.ok(!screen(guest).includes(FREE));
  assert.ok(await until(guest, `document.getElementById('app').textContent.includes(${JSON.stringify(FREE)})`, 40));
  assert.ok(Number(screen(guest).match(/You've waited (\d+) sec/)[1]) >= 40);
  guest.document.getElementById('leaveBtn').click();
  assert.ok(await until(guest, `view==='home'`, 20));
  assert.equal(guest.eval('myElo()'), 1000);
});

test('a friends host who waits is told that leaving closes the room for everyone', async t => {
  const [host, guest] = await friends(world(t), 'Host', 'Guest');
  lock(host);
  await sleep(20);
  assert.ok(!screen(host).includes(CLOSES));
  await sleep(21);
  assert.ok(screen(host).includes(CLOSES), 'no message');
  assert.ok(!screen(host).includes(FREE), 'leaving is not free for the others');
  host.document.getElementById('leaveBtn').click();
  assert.ok(await until(guest, `view==='home'`, 20), 'the room did not close');
});

const clock = w => w.document.querySelector('.tclock b')?.textContent ?? null;

test('with the timer off, the last 15 seconds are shown before the game takes a turn someone waits for', async t => {
  const phones = await friends(world(t), 'Host', 'Guest');
  assert.equal(phones[0].eval('G.timer'), 0);
  await firstTurn(...phones);
  await sleep(55);
  assert.equal(phones.map(clock).join(), ',', 'the clock is only for the end');
  await sleep(10);
  for (const w of phones) assert.ok(Number(clock(w)) >= 8 && Number(clock(w)) <= 12, `10 seconds left, the clock says ${clock(w)}`);
  assert.equal(phones[0].eval('G.en'), 0, 'the turn was taken before the countdown');
  await sleep(12);
  assert.ok(phones[0].eval('G.en') > 0, 'the turn was not taken after 75 seconds');
});

for (const away of [2, 30]) {
  test(`with the timer off, a host who reloads for ${away} seconds does not restart the turn`, async t => {
    const open = world(t);
    const [host, guest] = await friends(open, 'Host', 'Guest');
    await firstTurn(host, guest);
    await sleep(40);
    const saved = { ...host.localStorage };
    host.kill();
    await sleep(away);
    const again = await open('', saved);
    assert.ok(await until(again, `G&&G.phase==='play'`, 5));
    await sleep(away === 2 ? 25 : 1);
    const [a, b] = [again, guest].map(clock).map(Number);
    if (away === 2) assert.ok(a > 0 && Math.abs(a - b) <= 1, `host clock ${a}, guest clock ${b}`);
    else assert.ok(a >= 13 && a <= 15, `the last 15 seconds are always shown, the clock says ${a}`);
    assert.equal(again.eval('G.en'), 0, 'taken too early');
    // the guest's clock may not sit at 0
    let zero = 0;
    while (again.eval('G.en') === 0 && zero < 60) { await sleep(1); if (clock(guest) === '0') zero++; }
    assert.ok(zero <= (away === 2 ? 2 : 14), `the guest looked at 0 for ${zero} seconds`);
  });
}

test('with the timer off, a knocked-out friend counts as waiting only while the game is open', async t => {
  const open = world(t);
  const [host, bee, cee] = await friends(open, 'Host', 'Bee', 'Cee');
  await firstTurn(host, bee, cee);
  host.eval(`G.players[1].a=0;G.players[1].d='anvil';takeOver(G.players[2]);G.turn=0;beginTurn();publishG()`);
  await sleep(1);
  assert.ok(host.eval(`canAct()&&turnLimit()===75`), 'Bee is watching');
  const saved = { ...bee.localStorage };
  bee.kill();
  await sleep(120);
  assert.equal(host.eval('G.en'), 0, 'the turn was taken with only bots waiting');
  assert.equal(clock(host), null);
  // Bee opens the game again: someone is waiting, so the turn ends, but not without the last 15 seconds
  const again = await open('', saved);
  assert.ok(await until(again, `G&&G.phase==='play'`, 10));
  assert.ok(await until(host, `!!document.querySelector('.tclock')`, 10), 'no countdown');
  assert.ok(Number(clock(host)) >= 13);
  await sleep(10);
  assert.equal(host.eval('G.en'), 0, 'taken too early');
  await sleep(10);
  assert.ok(host.eval('G.en') > 0, 'the turn was never taken');
});

test('with the timer on, the clock shows from the start of the turn', async t => {
  const phones = await friends(world(t), 'Host', 'Guest');
  phones[0].eval('G.timer=40;publishG()');
  await firstTurn(...phones);
  for (const w of phones) assert.ok(Number(clock(w)) >= 39, `the clock says ${clock(w)}`);
  await sleep(36);
  assert.equal(phones[0].eval('G.en'), 0, 'taken too early');
  await sleep(6);
  assert.ok(phones[0].eval('G.en') > 0, 'the turn was not taken after 40 seconds');
});

test('Practice with the timer off never takes your turn', async t => {
  const w = await world(t)('Solo');
  w.eval('startSolo();hostStart()');
  assert.ok(await until(w, `!!document.getElementById('lockBtn')`));
  lock(w);
  assert.ok(await until(w, 'canAct()', 300), 'my turn never came');
  const before = w.eval('G.en');
  await sleep(110);
  assert.equal(w.eval('G.en'), before, 'the game took the turn');
  assert.ok(w.eval('canAct()'));
  assert.equal(clock(w), null);
});

test('friends keep waiting for a host whose phone is locked, and play on when it is back', async t => {
  const open = world(t);
  const [host, guest] = await friends(open, 'Host', 'Guest');
  lock(guest);
  await sleep(3);
  const saved = { ...host.localStorage };
  host.kill(); // a locked iPhone sends nothing at all
  await sleep(150);
  assert.equal(guest.eval('view'), 'game', 'sent home');
  assert.match(screen(guest), /Waiting for Host…/);
  assert.ok(guest.eval(`!!LS.get('hl-session')`), 'the room was forgotten');
  assert.ok(guest.document.getElementById('leaveBtn'));
  const again = await open('', saved);
  assert.ok(await until(guest, `G&&G.phase==='secrets'`, 15), 'the friend did not get the game back');
  lock(again);
  assert.ok(await until(guest, `G&&G.phase==='play'`, 30), 'the game did not go on');
});

test('friends in the lobby wait for a locked host too, but a host who leaves still closes the room', async t => {
  const open = world(t), host = await open('Host'), guest = await open('Guest');
  host.eval(`startOnline(true,'ABCD')`);
  guest.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(guest, `G&&G.players.length===2`));
  const saved = { ...host.localStorage };
  host.kill();
  await sleep(100);
  assert.match(screen(guest), /Waiting for Host…/);
  const again = await open('', saved);
  assert.ok(await until(guest, `G&&G.phase==='lobby'&&G.players.length===2`, 15));
  again.document.getElementById('leaveBtn').click();
  assert.ok(await until(guest, `view==='home'`, 10));
});

test('a friend who opens the invite while the host is away is told what to do, and gets in alone', async t => {
  const open = world(t), guest = await open('Guest');
  guest.eval(`startOnline(false,'ABCD')`);
  await sleep(3);
  assert.doesNotMatch(screen(guest), /Ask your friend/);
  await sleep(10);
  assert.match(screen(guest), /Ask your friend to open High & Low again\. You will join by yourself\./);
  const host = await open('Host');
  host.eval(`startOnline(true,'ABCD')`);
  assert.ok(await until(guest, `G&&G.players.length===2`, 15));
});

// What the player reads about the line: the strip under the header, or nothing.
const strip = w => { const el = w.document.querySelector('.conn-banner'); return el ? el.textContent : ''; };
const lose = async line => { line.calls.forEach(c => c.down()); await settle(); };
const back = async line => { line.calls.forEach(c => c.up()); await settle(); };

test('Play on a slow line: locking the number never says the line was lost', async t => {
  const open = world(t), line = { wait: 25000 }, w = await open('Luna', {}, line);
  w.eval('quickPlay()');
  assert.ok(await until(w, 'picking()'));
  await sleep(3);
  const said = new Set();
  lock(w);
  for (let i = 0; i < 80 && !w.eval('connected'); i++) { await sleep(0.25); if (w.eval(`mode==='online'`)) said.add(w.eval('G&&G.phase') + ' ' + strip(w)); }
  assert.deepEqual([...said].filter(s => /Reconnecting/.test(s)), []);
  assert.ok(await until(w, `G&&G.phase==='play'`, 60));
  assert.ok(!said.has('play Connecting…'), 'a duel against fill-ins does not wait for the line');
});

test('a room on a slow line says Connecting until it is up, then a real loss says Reconnecting', async t => {
  const open = world(t), line = { wait: 9000 }, host = await open('Host', {}, line);
  host.eval(`startOnline(true,'ABCD')`);
  await sleep(1);
  assert.equal(strip(host), '', 'a normal line needs no message');
  await sleep(3);
  assert.equal(strip(host), 'Connecting…');
  await sleep(6);
  assert.equal(host.eval('connected'), true);
  assert.equal(strip(host), '');
  await lose(line); // one second after it came up
  await sleep(1);
  assert.equal(strip(host), '', 'a short hiccup needs no message');
  await sleep(2);
  assert.equal(strip(host), 'Reconnecting…');
  await back(line);
  await sleep(1);
  assert.equal(strip(host), '');
});

test('a second room starts fresh: the line of the first one does not count', async t => {
  const open = world(t), line = {}, w = await open('Host', {}, line);
  w.eval(`startOnline(true,'ABCD')`);
  await sleep(2);
  assert.equal(w.eval('connected'), true);
  w.eval('leaveGame()');
  await sleep(1);
  line.wait = 8000;
  w.eval(`startOnline(true,'EFGH')`);
  await settle();
  assert.ok(w.document.querySelector('.status.off'), 'the new room says Live before its line is up');
  await sleep(4);
  assert.equal(strip(w), 'Connecting…');
});

test('a friend whose own line does not come up is not told to call the host', async t => {
  const open = world(t), line = { wait: Infinity }, guest = await open('Guest', {}, line);
  guest.eval(`startOnline(false,'ABCD')`);
  await sleep(45);
  assert.equal(strip(guest), 'Connecting…');
  assert.doesNotMatch(screen(guest), /Ask your friend/);
  assert.ok(guest.document.getElementById('leaveBtn'));
  await back(line);
  await sleep(3);
  assert.equal(strip(guest), '');
  assert.doesNotMatch(screen(guest), /Ask your friend/, 'the host gets a few seconds to be heard');
  await sleep(10);
  assert.match(screen(guest), /Ask your friend/);
});

// every sentence that blames the host while `seconds` pass
async function blamed(w, seconds) {
  const seen = new Set();
  for (let i = 0; i < seconds * 10; i++) { await sleep(0.1); const m = screen(w).match(/\w+ lost connection|Ask your friend/); if (m) seen.add(m[0]); }
  return [...seen];
}
async function room(open, line) {
  const host = await open('Host', {}, { lag: 1500 }), guest = await open('Guest', {}, line);
  host.eval(`startOnline(true,'ABCD')`);
  guest.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(guest, `G&&G.players.length===2`));
  host.eval(`G.max=100;publishG();hostStart()`);
  for (const w of [host, guest]) assert.ok(await until(w, `G&&G.phase==='secrets'`));
  await firstTurn(host, guest);
  return [host, guest];
}

for (const kind of ['is known to be lost', 'only looks open']) {
  test(`a friend whose own line was away does not blame the host (the line ${kind})`, async t => {
    const line = {}, open = world(t);
    const asked = [];
    if (kind === 'only looks open') line.ping = answer => { if (line.deaf) asked.push(answer); else addJob(t, answer, 60); };
    const [host, guest] = await room(open, line);
    if (line.ping) line.deaf = true; else await lose(line);
    assert.deepEqual(await blamed(guest, 20), []);
    assert.match(screen(guest), /Waiting for Host…/);
    if (line.ping) { line.deaf = false; asked.forEach(f => f()); await settle(); } else await back(line);
    assert.deepEqual(await blamed(guest, 4), []);
    assert.equal(guest.eval('G&&G.phase'), 'play', 'the game did not come back');
    // a host who is really gone is still named
    host.kill();
    assert.ok(await until(guest, `document.getElementById('app').textContent.includes('Host lost connection')`, 14), 'the host who left is not named');
  });
}

test('a host who is gone when the friend comes back is named a few seconds later', async t => {
  const line = {}, [host, guest] = await room(world(t), line);
  await lose(line);
  await sleep(5);
  host.kill();
  await sleep(15);
  await back(line);
  assert.deepEqual(await blamed(guest, 4), []);
  assert.deepEqual(await blamed(guest, 8), ['Host lost connection']);
});

test('a friend still looking for the room: after a lost line the host gets the same few seconds again', async t => {
  const open = world(t), line = {}, guest = await open('Guest', {}, line);
  guest.eval(`startOnline(false,'ABCD')`);
  await sleep(4);
  await lose(line);
  await sleep(12);
  const host = await open('Host', {}, { lag: 1500 });
  host.eval(`startOnline(true,'ABCD')`);
  await sleep(4);
  await back(line);
  assert.deepEqual(await blamed(guest, 5), []);
  assert.ok(await until(guest, 'G&&G.players.length===2', 5), 'the room did not appear');
});

test('Play against fill-ins on a slow line: no strip between the locked number and the duel', async t => {
  const w = await world(t)('Luna', {}, { wait: 8000 }), seen = new Set();
  w.eval('quickPlay()');
  await sleep(0.3);
  lock(w);
  for (let i = 0; i < 700 && !w.eval('connected'); i++) { await sleep(0.01); seen.add(strip(w)); }
  assert.equal(w.eval('G.phase'), 'play');
  assert.deepEqual([...seen], ['']);
});

test('a line lost while a number is picked hangs its strip from the header, not above the buttons', async t => {
  const line = {}, open = world(t), host = await open('Host'), guest = await open('Guest', {}, line);
  host.eval(`startOnline(true,'ABCD')`);
  guest.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(guest, `G&&G.players.length===2`));
  host.eval(`hostStart()`);
  assert.ok(await until(guest, 'picking()'));
  await lose(line);
  await sleep(4);
  assert.equal(strip(guest), 'Reconnecting…');
  assert.ok(guest.document.querySelector('header.hung>.conn-banner'));
  lock(guest);
  await sleep(1);
  assert.equal(strip(guest), 'Reconnecting…');
  assert.equal(guest.document.querySelector('.hung'), null);
});

test('a friend who joins a running game late over a slow line', async t => {
  const open = world(t), phones = await friends(open, 'Host', 'Guest');
  await firstTurn(...phones);
  const line = { wait: 6000 }, late = await open('Late', {}, line);
  late.eval(`startOnline(false,'ABCD')`);
  await sleep(4);
  assert.equal(strip(late), 'Connecting…');
  assert.ok(await until(late, 'G&&!byPid(PID)', 15), 'the running game is not shown');
  assert.equal(strip(late), '');
  await lose(line);
  await sleep(4);
  assert.equal(strip(late), 'Reconnecting…');
  assert.equal(strip(phones[0]), '');
});

test('a reload while a number is picked: nothing pushes the buttons down before the line is up', async t => {
  const open = world(t), [host] = await friends(open, 'Host', 'Guest'), saved = { ...host.localStorage };
  host.kill();
  const again = await open('', saved, { wait: 12000 });
  assert.ok(await until(again, 'picking()'));
  await sleep(4);
  assert.equal(strip(again), '');
  assert.ok(again.document.querySelector('.status.off'));
  lock(again);
  await sleep(1);
  assert.equal(strip(again), 'Connecting…');
});

test('the waiting texts exist in every language', () => {
  const dir = path.join(__dirname, '../src/locales');
  for (const file of fs.readdirSync(dir)) {
    const catalog = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    assert.match(catalog["You've waited {count} sec"] || '', /\{count\}/, file);
    assert.ok(catalog[FREE] && catalog[CLOSES], file);
    assert.ok(catalog['Ask your friend to open High & Low again. You will join by yourself.'], file);
    assert.ok(catalog['Your last duel was closed before it ended, so it counts as a loss.'], file);
    assert.match(catalog['With the timer off, the game takes your turn after {count} seconds, but only if other people are waiting.'] || '', /\{count\}/, file);
  }
});

/* ---------- Block and report ---------- */
const play = w => w.document.getElementById('playBtn').click();
const humans = w => w.eval('G?G.players.filter(p=>!p.bot).length:0');
const click = (w, id) => { const el = w.document.getElementById(id); assert.ok(el, `no ${id}`); el.click(); };
// both press Play and end up in one duel, which the second one loses
async function duel(a, b) {
  play(a); play(b);
  for (const w of [a, b]) assert.ok(await until(w, `G&&G.phase==='secrets'`, 30), 'no duel started');
  assert.deepEqual([humans(a), humans(b)], [2, 2], 'the two did not meet');
  await firstTurn(a, b);
  const host = a.eval('isHost') ? a : b;
  host.eval(`G.q=null;G.stage='show';byPid('${b.eval('PID')}').a=0;advance(G.seq)`);
  for (const w of [a, b]) assert.ok(await until(w, `!!document.getElementById('repBtn')`, 20), 'no flag on the result');
}
// both look for a game at the same time; true when they met
async function meet(a, b, gap) {
  for (const w of [a, b]) { await w.eval('leaveGame()'); await settle(); }
  play(a); await sleep(gap); play(b);
  let met = false;
  for (const w of [a, b]) {
    assert.ok(await until(w, `G&&byPid(PID)&&(G.phase==='secrets'||G.phase==='play')`, 40), 'left without a game');
    met = met || w.eval(`G.players.some(p=>p.pid==='${(w === a ? b : a).eval('PID')}')`);
  }
  return met;
}

test('a block hides the player, is kept after a reload, and the two never meet in Play again', async t => {
  const open = world(t);
  let a = await open('Ann');
  const b = await open('Rude');
  await duel(b, a);
  const text = () => a.document.getElementById('ov').textContent;
  assert.match(text(), /Rude wins!/);
  click(a, 'repBtn');
  const link = new URL(a.document.getElementById('rpMail').href);
  assert.equal(link.protocol + link.pathname, 'mailto:support@liquidhorizongame.com');
  assert.equal(link.searchParams.get('subject'), 'High & Low player report');
  assert.equal(link.searchParams.get('body'), `Player: Rude\r\nRoom: ${a.eval('code')}\r\nTime: ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC\r\n\r\nWhat happened?\r\n`);
  assert.equal(a.eval('blkList.length'), 0, 'a report must not block');
  click(a, 'rpBlock'); click(a, 'rpBlock');
  assert.match(text(), /Rude/, 'Unblock did not bring the name back');
  click(a, 'rpBlock'); click(a, 'ovX');
  assert.match(text(), /Bean wins!/);
  assert.ok(!(text() + screen(a)).includes('Rude'), 'the name is still shown');
  assert.equal(b.eval('G.players.some(p=>p.name==="Bean")'), false, 'the other phone noticed');
  assert.ok(a.document.getElementById('againBtn'), 'the result did not come back');
  // the blocked player's faces make no sound
  a.eval('window.heard=0;SFX.play=()=>{heard++}');
  b.eval('tauntSend(0)'); await sleep(1);
  assert.deepEqual([a.eval('heard'), a.eval('ui.pops.length')], [0, 0]);
  const saved = { ...a.localStorage };
  a.kill(); a = await open('Ann', saved);
  for (let i = 0; i < 12; i++) assert.equal(await meet(...(i % 2 ? [a, b] : [b, a]), i * 0.4), false, `met again, try ${i}`);
  await a.eval('leaveGame()');
  click(a, 'infoBtn'); click(a, 'unblockAll');
  assert.equal(a.document.getElementById('unblockAll'), null);
  assert.equal(await meet(a, b, 0.1), true, 'unblocking did not work');
});

test('a blocked player on an older version is not met either', async t => {
  const open = world(t), a = await open('Ann'), b = await open('Rude');
  a.eval(`blkList=['${b.eval('PID')}'];repPids=new Set(blkList)`);
  b.eval(`{const make=makeSupabaseQueue;window.makeSupabaseQueue=c=>{const q=make(c),say=q.announce;q.announce=o=>{const x={...o};delete x.id;say(x)};return q}}`);
  for (let i = 0; i < 6; i++) assert.equal(await meet(...(i % 2 ? [a, b] : [b, a]), i * 0.7), false, `met, try ${i}`);
});

test('friends rooms: a blocked player gets no seat, and a blocked host is said so', async t => {
  const open = world(t), host = await open('Ann'), guest = await open('Rude');
  host.eval(`startOnline(true,'ABCD')`); guest.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(host, 'G.players.length===2', 20));
  click(host, 'flagBtn'); click(host, 'rpBlock');
  assert.ok(await until(host, 'G.players.length===1', 10), 'still seated');
  await sleep(10);
  assert.equal(host.eval('G.players.length'), 1, 'came back in');
  await host.eval('leaveGame()'); await guest.eval('leaveGame()'); await sleep(2);
  guest.eval(`startOnline(true,'WXYZ')`); await sleep(1); host.eval(`startOnline(false,'WXYZ')`);
  assert.ok(await until(host, `view==='home'&&document.getElementById('app').textContent.includes('You blocked the host')`, 20), 'no message');
});

test('a report says Reported only when it has arrived, and carries no number of the person who reports', async t => {
  const open = world(t), a = await open('Ann'), b = await open('Rude'), sent = [];
  await duel(b, a);
  let up = false;
  a.eval(`HL_CONFIG={url:'https://db.test',key:'k'}`);
  a.fetch = async (u, o) => { if (o && o.body) sent.push(JSON.parse(o.body)); if (!up) throw new Error('offline'); return { ok: true }; };
  const send = () => a.document.getElementById('rpSend');
  click(a, 'repBtn'); click(a, 'rpSend'); await settle();
  assert.ok(send() && !send().disabled, 'no second try after a report that failed');
  assert.equal(send().textContent, 'Try again');
  up = true; click(a, 'rpSend'); await settle();
  assert.equal(send(), null);
  assert.match(a.document.getElementById('ov').textContent, /Reported/);
  assert.equal(sent.length, 2);
  assert.deepEqual([sent[1].ev, sent[1].props.nm, sent[1].props.p], ['report', 'Rude', b.eval('PID')]);
  assert.notEqual(sent[1].sid, a.eval('trackId()'));
});

test('a host on the removed list: the guest reads that the host left', async t => {
  const open = world(t), host = await open('Ann'), guest = await open('Rude');
  host.eval(`banList=['${guest.eval('PID')}']`);
  guest.eval(`startOnline(true,'WXYZ')`); await sleep(1); host.eval(`startOnline(false,'WXYZ')`);
  assert.ok(await until(host, `view==='home'&&document.getElementById('app').textContent.includes('The host left')`, 20), 'no message');
});

test('a player who turns out to be under 13 gets a ready-made name, also in the room they are in', async t => {
  const open = world(t), host = await open('Host'), kid = await open('Tommy');
  host.eval(`startOnline(true,'ABCD')`); kid.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(host, `G.players.some(p=>p.name==='Tommy')`, 20));
  kid.eval('hlChild()'); await sleep(3);
  assert.equal(host.eval(`G.players.some(p=>p.name==='Tommy')`), false, 'the typed name is still shown');
  assert.ok(kid.eval('FILL_NAMES.includes(NAME)'));
  assert.equal(host.eval('G.players[1].name'), kid.eval('NAME'));
});

test('names hidden by the first report button stay hidden', async t => {
  const open = world(t), a = await open('Ann', { 'hl-rep': '["rude"]', 'hl-name': '"Ann"', 'hl-wins': '7' }), b = await open('Rude');
  await duel(b, a);
  assert.match(a.document.getElementById('ov').textContent, /Bean wins!/);
  assert.equal(a.eval('winsN()'), 7);
});

test('with several others the flag asks who, and only that player is blocked', async t => {
  const [host, , third] = await friends(world(t), 'Host', 'Nice', 'Rude');
  click(host, 'flagBtn');
  const rows = [...host.document.querySelectorAll('[data-rp]')];
  assert.deepEqual(rows.map(r => r.textContent.trim()), ['Nice', 'Rude']);
  rows[1].click(); click(host, 'rpBlock'); click(host, 'ovX');
  assert.equal(host.eval('blkList.join()'), third.eval('PID'));
  assert.deepEqual([...host.eval('G.players.map(p=>p.name)')], ['Host', 'Nice', 'Bean']);
  await sleep(5);
  assert.equal(third.eval('G.players[2].name'), 'Rude', 'the block reached the other phones');
});

test('a computer player is marked BOT in every place, and has no flag', async t => {
  const a = await world(t)('Ann');
  play(a);
  assert.ok(await until(a, `G&&G.phase==='secrets'`, 60), 'no game');
  assert.equal(a.eval('G.players.filter(p=>p.bot).length'), 1);
  const row = () => { const n = a.eval('G.players.find(p=>p.bot).name'); return [...a.document.querySelectorAll('.who,.nm')].find(e => e.textContent.includes(n)); };
  assert.match(row().textContent, /BOT/, 'not marked while picking a number');
  assert.equal(a.document.getElementById('flagBtn'), null, 'a flag for a computer player');
  assert.ok(await until(a, `{const l=document.getElementById('lockBtn');if(l&&!l.disabled)l.click()};G.phase==='play'`, 60), 'no play');
  // Your own turn shows only the numbers. The rival's card is there while the rival asks.
  a.eval('G.turn=G.players.findIndex(p=>p.bot);render()');
  assert.ok(row(), 'the rival has no card');
  assert.match(row().textContent, /BOT/, 'not marked in the duel');
});

test('a player on the removed list is not met in Play and gets no seat with friends', async t => {
  const open = world(t), a = await open('Ann'), b = await open('Rude');
  a.eval(`banList=['${b.eval('PID')}']`);
  for (let i = 0; i < 4; i++) assert.equal(await meet(...(i % 2 ? [a, b] : [b, a]), i * 0.5), false, `met, try ${i}`);
  await a.eval('leaveGame()'); await b.eval('leaveGame()'); await settle();
  a.eval(`startOnline(true,'ABCD')`); b.eval(`startOnline(false,'ABCD')`);
  await sleep(12);
  assert.equal(a.eval('G.players.length'), 1, 'seated');
});

test('the removed list is read once, and a missing or broken one removes nobody', async t => {
  const a = await world(t)('Ann'), asked = [];
  let body = '["pabc","__proto__",7]';
  a.HL_SITE = 'https://site.test/';
  a.fetch = async u => { asked.push(u); return { ok: true, json: async () => JSON.parse(body) }; };
  a.eval('banLoad();banLoad()'); await settle();
  assert.deepEqual(asked, ['https://site.test/banned.json']);
  assert.deepEqual([...a.eval('banList')], ['pabc']);
  body = 'oops'; a.eval('banAsked=false;banList=[];banLoad()'); await settle();
  assert.equal(a.eval('banList.length'), 0);
  assert.equal(a.eval('banAsked'), false, 'the next game may ask again');
});

test('a known child gets a ready-made name and cannot type one', async t => {
  const a = await world(t)('Marie');
  a.eval('window.HL_CHILD=true;hlChild()');
  assert.ok(a.eval('FILL_NAMES.includes(NAME)'), a.eval('NAME'));
  assert.equal(a.document.getElementById('nameIn').readOnly, true);
  const n = a.eval('NAME'); a.eval('hlChild()');
  assert.equal(a.eval('NAME'), n, 'the name changed at the next start');
});
