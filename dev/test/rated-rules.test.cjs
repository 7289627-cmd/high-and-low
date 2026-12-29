// Two rules of a rated duel. A knockout counts at once, whoever leaves or closes the game during the scene.
// And when the other phone is gone for good, the player who stayed wins, but nobody wins or escapes a loss by pulling the plug.
// Phones talk through a fake hub, on one clock that only the test moves. A phone can sleep (nothing runs on it), lose its line (it runs but nothing gets through) or be killed.
// HL_PAGE=<index.html> tests another page. HL_OLD_PAGE=<index.html> adds duels between that version and this one.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const site = fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'; // same rule as quick.js
const page = file => fs.readFileSync(file, 'utf8').replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');
const html = page(process.env.HL_PAGE || path.join(__dirname, site, 'index.html'));

let now = Date.parse('2026-01-01T12:00:00Z'), lastId = 0;
const jobs = new Map(); // id -> { at, fn, every, owner }
const addJob = (owner, fn, ms, every) => {
  const wait = Math.max(1, Number(ms) || 0);
  jobs.set(++lastId, { at: now + wait, fn, every: every ? wait : 0, owner });
  return lastId;
};
const settle = () => new Promise(resolve => setImmediate(resolve));
async function step(end) {
  let id = 0, job = null;
  for (const [k, j] of jobs) if (!j.owner.asleep && j.at <= end && (!job || j.at < job.at)) { id = k; job = j; }
  if (!job) { now = end; return false; }
  now = Math.max(now, job.at); // a job that came due during sleep runs late
  if (job.every) job.at = now + job.every; else jobs.delete(id);
  job.fn();
  await settle();
  return true;
}
async function sleep(seconds) { const end = now + seconds * 1000; while (await step(end)); }
async function until(check, seconds = 200) {
  const end = now + seconds * 1000;
  await settle();
  while (!check()) if (!await step(end)) return !!check();
  return true;
}

function world(t) {
  const hub = {}, silent = w => w.asleep || w.noLine;
  const client = w => ({
    // the server answers a phone whose line is up
    realtime: { socketAdapter: { getSocket: () => ({ ping: answer => { if (!silent(w)) addJob(hub, () => silent(w) || answer(60), 60); return true; } }) } },
    channel(name) {
      const subs = hub[name] || (hub[name] = []), me = { handlers: [], w };
      const channel = {
        me, name,
        on(type, filter, cb) { me.handlers.push({ event: filter.event, cb }); return channel; },
        subscribe(cb) { subs.push(me); addJob(w, () => cb('SUBSCRIBED'), 10); return channel; },
        send(m) {
          const text = JSON.stringify(m.payload);
          if (!silent(w)) for (const other of subs) if (other !== me) for (const h of other.handlers) {
            if (h.event === m.event) addJob(hub, () => {
              if (!subs.includes(other)) return;
              const hear = () => h.cb({ payload: JSON.parse(text) });
              if (!silent(other.w)) hear(); else if (now < other.w.keeps) other.w.kept.push(hear);
            }, 40);
          }
          return Promise.resolve('ok');
        },
      };
      return channel;
    },
    removeChannel(channel) { const subs = hub[channel.name], i = subs.indexOf(channel.me); if (i >= 0) subs.splice(i, 1); return Promise.resolve('ok'); },
  });
  return async (name, o = {}) => {
    const { window: w } = new JSDOM(o.page || html, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/', virtualConsole: new VirtualConsole(),
      beforeParse(w) {
        w.Date.now = () => now;
        if (o.beside) Object.defineProperty(w, 'localStorage', { value: o.beside.localStorage }); // another tab of the same browser
        w.setTimeout = (fn, ms, ...a) => addJob(w, () => fn(...a), ms);
        w.setInterval = (fn, ms, ...a) => addJob(w, () => fn(...a), ms, true);
        w.clearTimeout = w.clearInterval = id => { jobs.delete(id); };
        w.requestAnimationFrame = fn => addJob(w, () => fn(now), 50);
        w.cancelAnimationFrame = w.clearTimeout;
        for (const k in o.saved) w.localStorage.setItem(k, o.saved[k]);
        w.HL_NO_TRACK = true; w.HL_LATER = '';
        w.supabase = { createClient: () => client(w) };
        w.errs = []; w.addEventListener('error', e => w.errs.push(e.message));
      },
    });
    w.kill = () => { w.asleep = true; for (const [id, j] of jobs) if (j.owner === w) jobs.delete(id); w.close(); };
    w.kept = []; w.keeps = 0; // until when messages wait in the line of a sleeping phone
    w.wake = () => { w.asleep = false; w.kept.splice(0).forEach(f => f()); w.document.dispatchEvent(new w.Event('visibilitychange')); };
    w.name1 = name;
    t.after(w.kill);
    assert.ok(await until(() => w.eval(`roomState==='ok'`)));
    if (!o.saved) w.eval(`NAME=${JSON.stringify(name)};LS.set(LSK('hl-elo'),1000);LS.set(LSK('hl-elo-n'),20)`);
    return w;
  };
}
const elo = w => w.eval('myElo()'), $ = (w, q) => w.document.querySelector(q);
const text = w => $(w, '#app').textContent + ' ' + $(w, '#ov').textContent;
const phase = w => w.eval('G&&G.phase');
const leave = w => { $(w, '#leaveBtn').click(); if ($(w, '#quitBtn')) $(w, '#quitBtn').click(); };
const sameElo = (w, n, why) => assert.equal(elo(w), n, `${w.name1}: ${why}`);
// a new start of the app with what this phone had saved
async function restart(open, w) { const saved = { ...w.localStorage }; w.kill(); const again = await open(w.name1, { saved }); await sleep(1); return again; }

// H hosts and J joins, both rated 1000 after 20 duels: a win is +14, a loss -14. Numbers 37 and 52, first turn reached.
async function duel(t, pages = {}) {
  const open = world(t), H = await open('Hana', { page: pages.H, beside: pages.beside }), J = await open('Jo', { page: pages.J });
  $(H, '#playBtn').click();
  assert.ok(await until(() => H.eval('!!G&&isHost'), 20));
  // a first duel would be built for a fill-in; these phones have played before
  $(J, '#playBtn').click();
  assert.ok(await until(() => [H, J].every(w => w.eval('!!G&&G.players.length===2&&G.players.every(p=>!p.bot)&&G.phase==="secrets"')), 60), 'the two did not meet');
  for (const [w, n] of [[H, 37], [J, 52]]) { w.eval(`ui.pre=null;lockSecret(${n})`); }
  assert.ok(await until(() => [H, J].every(w => phase(w) === 'play' && w.eval('G.stage') === 'await'), 60), 'play did not start');
  await sleep(1);
  for (const w of [H, J]) assert.equal(w.eval('eloAtStake()'), 14);
  return { open, H, J };
}
// `by` knows the number down to ten and names it. Returns when both phones know.
async function knockout(H, by, other) {
  const n = by === H ? 52 : 37, a = by.eval('PID'), b = other.eval('PID');
  H.eval(`(()=>{const k=G.kn['${a}']['${b}'];k.lo=${n - 3};k.hi=${n + 3};G.turn=G.players.findIndex(p=>p.pid==='${a}');beginTurn();publishG()})()`);
  assert.ok(await until(() => by.eval('guessViewOn()'), 5), 'no guess to make');
  $(by, `.g[data-n="${n}"]`).click();
  assert.ok(await until(() => [H, by, other].every(w => w.eval(`!byPid('${b}').a`)), 8), 'nobody was hit');
}
const noErrors = (...phones) => phones.forEach(w => assert.deepEqual(w.errs, []));

/* ---------- 1. The knockout counts ---------- */
for (const winner of ['host', 'joiner']) for (const leaver of ['winner', 'loser']) for (const how of ['taps Leave', 'closes the game']) {
  test(`knockout by the ${winner}: the ${leaver} ${how} during the scene`, async t => {
    const { open, H, J } = await duel(t);
    const [W, L] = winner === 'host' ? [H, J] : [J, H];
    await knockout(H, W, L);
    await sleep(0.5);
    let gone = leaver === 'winner' ? W : L;
    const stays = gone === W ? L : W;
    if (how === 'taps Leave') { leave(gone); await sleep(1); assert.equal(gone.eval('view'), 'home'); }
    else gone = await restart(open, gone);
    sameElo(gone, gone.name1 === W.name1 ? 1014 : 986, 'rating of the one who left');
    assert.equal($(stays, '.elo-res'), null, 'the result covers the scene');
    if (leaver === 'winner') assert.equal(gone.eval(`LS.get(LSK('hl-wins'))`), 1, 'the win itself is lost');
    assert.ok(await until(() => $(stays, '.elo-res'), 25), 'the one who stayed sees no result');
    sameElo(stays, stays === W ? 1014 : 986, 'rating of the one who stayed');
    assert.match(text(stays), stays === W ? /You win!/ : new RegExp(W.name1 + ' wins!'));
    assert.doesNotMatch(text(stays), /come back|away too long/);
    await sleep(100);
    sameElo(stays, stays === W ? 1014 : 986, 'rated twice');
    const again = await restart(open, stays);
    sameElo(again, stays.name1 === W.name1 ? 1014 : 986, 'rated again at the next start');
    noErrors(H, J);
  });
}
test('a knockout nobody walks away from is shown in full and counted once', async t => {
  const { H, J } = await duel(t);
  await knockout(H, H, J);
  await sleep(2);
  for (const w of [H, J]) assert.equal($(w, '.elo-res'), null, 'the result covers the scene');
  for (const w of [H, J]) assert.ok(await until(() => $(w, '.elo-res'), 15));
  sameElo(H, 1014, 'won'); sameElo(J, 986, 'lost');
  assert.deepEqual([H, J].map(w => w.eval(`LS.get(LSK('hl-elo-n'))`)), [21, 21]);
  noErrors(H, J);
});

/* ---------- 2. The other phone is gone for good ---------- */
for (const who of ['host', 'joiner']) for (const how of ['sleeps', 'has no line']) {
  const cut = w => { if (how === 'sleeps') w.asleep = true; else w.noLine = true; };
  const mend = w => { if (how === 'sleeps') w.wake(); else w.noLine = false; };
  const pick = d => who === 'host' ? [d.H, d.J] : [d.J, d.H]; // [the one who goes, the one who stays]

  test(`the ${who} ${how} for good: the other one is told, waits 90 seconds and wins`, async t => {
    const d = await duel(t), [gone, stays] = pick(d);
    cut(gone);
    await sleep(30);
    assert.match(text(stays), new RegExp(`${gone.name1} lost connection`));
    const m = text(stays).match(new RegExp(`If ${gone.name1} isn't back in (\\d+)\\s+sec, you win`));
    assert.ok(m, 'not told how it ends: ' + text(stays));
    await sleep(Number(m[1]) - 5);
    assert.equal(phase(stays), 'play', 'over too early');
    sameElo(stays, 1000, 'won too early');
    await sleep(12);
    assert.match(text(stays), /You win!/);
    assert.match(text(stays), new RegExp(`${gone.name1} didn't come back`));
    sameElo(stays, 1014, 'the one who stayed');
    await sleep(20);
    mend(gone);
    assert.ok(await until(() => $(gone, '.elo-res'), 40), 'the one who was gone sees no result: ' + text(gone));
    assert.match(text(gone), /away too long/);
    sameElo(gone, 986, 'the one who was gone');
    await sleep(60);
    sameElo(stays, 1014, 'rated twice'); sameElo(gone, 986, 'rated twice');
    noErrors(gone, stays);
  });

  test(`the ${who} ${how} for good and the winner has moved on: still a loss`, async t => {
    const d = await duel(t), [gone, stays] = pick(d);
    cut(gone);
    assert.ok(await until(() => $(stays, '#ovX'), 110));
    $(stays, '#ovX').click();
    await sleep(20);
    assert.equal(stays.eval('view'), 'home');
    mend(gone);
    assert.ok(await until(() => $(gone, '.elo-res'), 60), 'no end for the one who was gone: ' + text(gone));
    sameElo(gone, 986, 'escaped the loss'); sameElo(stays, 1014, 'the winner');
    noErrors(gone, stays);
  });

  test(`the ${who} ${how} for a minute: the seat and the turn are still there`, async t => {
    const d = await duel(t), [gone, stays] = pick(d), before = d.H.eval('JSON.stringify([G.gid,G.turnNo,G.turn,G.asked])');
    cut(gone);
    await sleep(62);
    assert.equal(phase(stays), 'play');
    mend(gone);
    assert.ok(await until(() => [gone, stays].every(w => phase(w) === 'play' && !/Waiting for/.test(text(w))), 6), 'the duel did not come back');
    assert.equal(d.H.eval('JSON.stringify([G.gid,G.turnNo,G.turn,G.asked])'), before, 'the duel went on without the one who was gone');
    assert.equal(gone.eval('byPid(PID).bot||0'), 0); assert.equal(gone.eval('mySecret.n'), gone === d.H ? 37 : 52);
    const turn = [d.H, d.J].find(w => w.eval('G.players[G.turn].pid===PID'));
    assert.ok(turn.eval('timerLeft()') > 30, 'the clock of this turn ran out meanwhile');
    await sleep(30);
    assert.equal(d.H.eval('G.turnNo'), JSON.parse(before)[1], 'an old clock took the turn');
    for (const w of [gone, stays]) sameElo(w, 1000, 'nothing was decided');
    await knockout(d.H, gone, stays);
    for (const w of [gone, stays]) assert.ok(await until(() => $(w, '.elo-res'), 15));
    sameElo(gone, 1014, 'won after coming back'); sameElo(stays, 986, 'lost');
    noErrors(gone, stays);
  });

  test(`the ${who} ${how} again and again: 90 seconds in all, not each time`, async t => {
    const d = await duel(t), [gone, stays] = pick(d);
    cut(gone); await sleep(60); mend(gone); await sleep(8);
    assert.equal(phase(stays), 'play');
    cut(gone); await sleep(50);
    assert.equal(phase(stays), 'over'); sameElo(stays, 1014, 'kept waiting for ever');
    mend(gone);
    assert.ok(await until(() => $(gone, '.elo-res'), 40)); sameElo(gone, 986, 'the one who kept going away');
  });

  test(`the ${who} ${how} for 25 seconds and the other one has left for free: nobody wins`, async t => {
    const d = await duel(t), [gone, stays] = pick(d);
    cut(gone); await sleep(20);
    leave(stays); await sleep(4);
    assert.equal(stays.eval('view'), 'home'); sameElo(stays, 1000, 'leaving a missing rival is free');
    mend(gone);
    await sleep(130);
    assert.equal(gone.eval('view'), 'home', 'waits for ever: ' + text(gone));
    sameElo(gone, 1000, 'pulling the plug and waiting must not win');
    assert.match(text(gone), /ended without a result/);
    noErrors(gone, stays);
  });
}

for (const who of ['host', 'joiner']) test(`the ${who} sleeps for 25 seconds: the turn gets its full time again`, async t => {
  const d = await duel(t), gone = who === 'host' ? d.H : d.J, turnNo = d.H.eval('G.turnNo');
  gone.asleep = true; await sleep(25); gone.wake(); await sleep(30);
  assert.equal(d.H.eval('G.turnNo'), turnNo, 'the clock from before took the turn');
  assert.ok(await until(() => d.H.eval('G.turnNo') > turnNo, 20), 'the turn has no end any more');
});
test('a question asked just before the other phone went to sleep is answered when it is back', async t => {
  const { H, J } = await duel(t);
  H.eval(`G.turn=G.players.findIndex(p=>p.pid===PID);beginTurn();publishG()`); await sleep(0.5);
  J.asleep = true;
  H.eval(`ui.dir='h';ui.num=ui.typed='50';ui.pad=true;doAsk()`);
  await sleep(40); assert.equal(H.eval('G.asked'), 0, 'the question was lost'); J.wake();
  assert.ok(await until(() => H.eval('G.asked') === 1, 8), 'no answer');
  assert.equal(H.eval(`kn(PID,'${J.eval('PID')}').lo`), 51);
});
for (const who of ['host', 'joiner']) test(`the ${who} wakes with old messages in the line, the other one has left: that is no win either`, async t => {
  const d = await duel(t), [gone, stays] = who === 'host' ? [d.H, d.J] : [d.J, d.H];
  gone.asleep = true; gone.keeps = now + 8000; await sleep(20);
  leave(stays); await sleep(4);
  gone.wake(); await sleep(140);
  sameElo(gone, 1000, 'won by sleeping');
});

for (const who of ['host', 'joiner']) {
  const pick = d => who === 'host' ? [d.H, d.J] : [d.J, d.H];
  test(`the ${who} turns the line off and taps Leave: the usual loss, and the other one wins`, async t => {
    const d = await duel(t), [cheat, stays] = pick(d);
    cheat.noLine = true; await sleep(40);
    assert.doesNotMatch(text(cheat), /lost connection|you win/i);
    $(cheat, '#leaveBtn').click();
    assert.match(text(cheat), /You'll lose 14 rating/);
    $(cheat, '#quitBtn').click(); await sleep(1);
    sameElo(cheat, 986, 'the plug was a way out');
    await sleep(70); sameElo(stays, 1014, 'the one who stayed');
  });
  test(`the ${who} without a line waits: that never wins, however long`, async t => {
    const d = await duel(t), [cheat] = pick(d);
    cheat.noLine = true; await sleep(400);
    sameElo(cheat, 1000, 'won without a line'); assert.notEqual(phase(cheat), 'over');
    const again = await restart(d.open, cheat);
    sameElo(again, 986, 'closing it is the usual loss');
  });
  test(`the ${who} closes the game while the other phone is missing: nothing is lost`, async t => {
    const d = await duel(t), [stays, gone] = pick(d);
    gone.asleep = true; await sleep(30);
    sameElo(await restart(d.open, stays), 1000, 'a loss for a rival who was gone');
  });
}

for (const who of ['host', 'joiner']) {
  const pick = d => who === 'host' ? [d.H, d.J] : [d.J, d.H];
  test(`Leave was free when the ${who} asked, then the rival came back: the price is said before it counts`, async t => {
    const d = await duel(t), [me, rival] = pick(d);
    rival.asleep = true; await sleep(30);
    $(me, '#leaveBtn').click();
    assert.doesNotMatch(text(me), /You'll lose/);
    rival.wake(); await sleep(4);
    $(me, '#quitBtn').click(); $(me, '#quitBtn').click(); await sleep(1); // a double tap
    assert.equal(phase(me), 'play', 'left at a price nobody named'); sameElo(me, 1000, 'not agreed to yet');
    assert.match(text(me), /You'll lose 14 rating/);
    $(me, '#quitBtn').click(); await sleep(1);
    assert.equal(me.eval('view'), 'home', 'cannot leave any more'); sameElo(me, 986, 'left'); sameElo(rival, 1014, 'the rival');
    noErrors(me, rival);
  });
  test(`the ${who} leaves at a price that was named: one tap`, async t => {
    const d = await duel(t), [me, rival] = pick(d);
    $(me, '#leaveBtn').click(); $(me, '#quitBtn').click(); await sleep(1);
    assert.equal(me.eval('view'), 'home', 'one tap is enough when the price was named'); sameElo(me, 986, 'left');
    noErrors(me, rival);
  });
  for (const how of ['leaves', 'is knocked out']) test(`the ${who} chooses another range in a second tab and ${how}: the loss still counts`, async t => {
    const d = await duel(t), [me, rival] = pick(d);
    me.eval(`LS.set('hl-pm','l')`); await sleep(1);
    if (how === 'leaves') { leave(me); await sleep(1); } else { await knockout(d.H, rival, me); await sleep(20); }
    sameElo(me, 986, 'a second tab was a way out'); sameElo(rival, 1014, 'the rival');
  });
  test(`the line of the ${who} dies without a word: that phone says so itself, and only that one`, async t => {
    const d = await duel(t), [me, rival] = pick(d), lost = w => !!$(w, '.conn-banner.lost'), off = w => !!$(w, '.status.off');
    for (let i = 0; i < 40; i++) { await sleep(1); for (const w of [me, rival]) assert.ok(!lost(w) && !off(w), `${w.name1}: a healthy line was called lost`); }
    me.noLine = true; await sleep(13);
    assert.equal(me.eval('connected'), true, 'the socket gave up already, so this proves nothing');
    assert.ok(lost(me) && off(me), 'nothing on the screen says that it is this line'); assert.match(text(me), /Reconnecting/);
    await sleep(10); assert.ok(!lost(rival), 'the other phone is told that its own line is lost');
    me.noLine = false; await sleep(4); assert.ok(!lost(me) && !off(me), 'still says it');
    me.asleep = true; await sleep(25); me.wake(); await sleep(1); assert.ok(!lost(me), 'a phone that just woke up is told so at once');
    noErrors(me, rival);
  });
}
test('two tabs of one browser each show a won duel: each is paid once', async t => {
  const tally = w => w.eval(`JSON.stringify(['hl-wins','hl-coins','hl-st-ws','hl-elo'].map(k=>LS.get(LSK(k))))`);
  const one = await duel(t); await knockout(one.H, one.H, one.J); await sleep(20);
  assert.equal(tally(one.H).replace(/^.(\d+),.*/, '$1'), '1');
  const two = await duel(t, { beside: one.H }); await knockout(two.H, two.H, two.J); await sleep(20);
  const now = tally(one.H);
  assert.equal(now, tally(two.H), 'the tabs do not share what they saved'); assert.equal(JSON.parse(now)[0], 2);
  assert.ok(one.H.eval(`G.phase==='over'&&G.win===PID`) && two.H.eval(`G.phase==='over'&&G.win===PID`));
  await sleep(60);
  assert.equal(tally(one.H), now, 'paid again and again');
});

test('both phones without a line for two minutes, both back: the duel goes on', async t => {
  const { H, J } = await duel(t);
  H.noLine = J.noLine = true; await sleep(120);
  H.noLine = false; await sleep(8); J.noLine = false; await sleep(8);
  for (const w of [H, J]) { assert.equal(phase(w), 'play'); assert.doesNotMatch(text(w), /Waiting for/); sameElo(w, 1000, 'nobody left'); }
  await knockout(H, J, H);
  for (const w of [H, J]) assert.ok(await until(() => $(w, '.elo-res'), 15));
  sameElo(J, 1014, 'won'); sameElo(H, 986, 'lost'); noErrors(H, J);
});
for (const first of ['H', 'J']) test(`both phones gone for good: the first one back (${first}) gets no win`, async t => {
  const d = await duel(t);
  d.H.asleep = d.J.asleep = true; await sleep(120);
  d[first].wake(); await sleep(150);
  sameElo(d[first], 986, 'won against a rival who may have waited'); assert.match(text(d[first]), /away too long/);
});
test('a host who pulls the plug while the numbers are picked gets no easy rival', async t => {
  const open = world(t), H = await open('Hana'), J = await open('Jo');
  $(H, '#playBtn').click(); assert.ok(await until(() => H.eval('!!G&&isHost'), 20)); $(J, '#playBtn').click();
  assert.ok(await until(() => H.eval('G.phase==="secrets"&&G.players.every(p=>!p.bot)'), 60));
  H.noLine = true; await sleep(120);
  assert.equal(H.eval('G.players.some(p=>p.bot)'), false);
});
test('a joiner gone while the numbers are picked: a fill-in takes the seat, nobody is rated for it', async t => {
  const open = world(t), H = await open('Hana'), J = await open('Jo');
  $(H, '#playBtn').click(); assert.ok(await until(() => H.eval('!!G&&isHost'), 20)); $(J, '#playBtn').click();
  assert.ok(await until(() => [H, J].every(w => w.eval('!!G&&G.phase==="secrets"&&G.players.every(p=>!p.bot)')), 60));
  H.eval('ui.pre=null;lockSecret(37)');
  J.asleep = true;
  assert.ok(await until(() => phase(H) === 'play', 120)); sameElo(H, 1000, 'not rated yet');
  J.wake(); await sleep(8); leave(J); await sleep(1);
  sameElo(J, 1000, 'nothing was at stake');
});

/* ---------- Another version on the other phone ---------- */
if (process.env.HL_OLD_PAGE) {
  const old = page(process.env.HL_OLD_PAGE);
  for (const [name, pages] of [['old host, new joiner', { H: old }], ['new host, old joiner', { J: old }]]) {
    const fresh = d => pages.H ? d.J : d.H, other = d => pages.H ? d.H : d.J;
    for (const wins of [true, false]) test(`${name}: the new one ${wins ? 'wins' : 'loses'} and leaves during the scene, both are rated right`, async t => {
      const d = await duel(t, pages), N = fresh(d), O = other(d);
      await knockout(d.H, wins ? N : O, wins ? O : N); await sleep(0.5); leave(N); await sleep(20);
      sameElo(N, wins ? 1014 : 986, 'the new one'); sameElo(O, wins ? 986 : 1014, 'the old one');
      noErrors(N, O);
    });
    test(`${name}: the old one wins and leaves during the scene, the new one has lost`, async t => {
      const d = await duel(t, pages), N = fresh(d), O = other(d);
      await knockout(d.H, O, N); await sleep(0.5); leave(O); await sleep(20);
      sameElo(N, 986, 'the new one'); assert.match(text(N), /wins!/); assert.equal(N.eval(`LS.get(LSK('hl-wins'))`), null, 'paid for a win'); noErrors(N, O);
    });
    test(`${name}: the old one is gone for good, the new one wins`, async t => {
      const d = await duel(t, pages), N = fresh(d), O = other(d);
      O.asleep = true; await sleep(110); sameElo(N, 1014, 'the one who stayed');
      O.wake(); await sleep(20); $(N, '#ovX').click(); await sleep(5); assert.ok(elo(O) <= 1000, 'the old one won as well'); noErrors(N, O);
    });
    test(`${name}: the new one is gone for good and has lost`, async t => {
      const d = await duel(t, pages), N = fresh(d);
      N.asleep = true; await sleep(110); N.wake(); await sleep(40); sameElo(N, 986, 'the one who was gone');
    });
    test(`${name}: the new one sleeps for 40 seconds and plays on`, async t => {
      const d = await duel(t, pages), N = fresh(d), O = other(d);
      N.asleep = true; await sleep(40); N.wake(); await sleep(8);
      for (const w of [N, O]) assert.equal(phase(w), 'play');
      await knockout(d.H, N, O);
      for (const w of [N, O]) assert.ok(await until(() => $(w, '.elo-res'), 15));
      sameElo(N, 1014, 'won'); sameElo(O, 986, 'lost'); noErrors(N, O);
    });
  }
}

test('the new texts exist in every language', () => {
  const dir = path.join(__dirname, '../src/locales');
  for (const file of fs.readdirSync(dir)) {
    const c = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    assert.match(c["If {name} isn't back in {count} sec, you win."] || '', /(?=.*\{name\})(?=.*\{count\})/, file);
    assert.match(c["{name} didn't come back."] || '', /\{name\}/, file);
    assert.ok(c['You were away too long, so this duel counts as a loss.'] && c['The duel ended without a result. Your rating stays the same.'], file);
  }
});
