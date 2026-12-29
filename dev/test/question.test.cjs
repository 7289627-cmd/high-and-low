// A duel between two phones: the rival's question can be read before the answer shows, the answer itself still leaves at once,
// and after a loss the sign tells what this phone knows. Every phone runs on one clock that only the test moves.
// HL_OLD=<an older index.html> also plays the old version against this one, both ways round.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const site = fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'; // same rule as quick.js
const read = file => fs.readFileSync(file, 'utf8').replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');
const now_ = read(path.join(__dirname, site, 'index.html')), old_ = process.env.HL_OLD ? read(process.env.HL_OLD) : null;

let now = Date.parse('2026-01-01T12:00:00Z'), lastId = 0;
const jobs = new Map(), sent = []; // sent: every message, { at, from, text }
function addJob(owner, fn, ms, every) {
  const wait = Math.max(1, Number(ms) || 0);
  jobs.set(++lastId, { at: now + wait, fn, every: every ? wait : 0, owner });
  return lastId;
}
async function step(end) {
  let id = 0, job = null;
  for (const [k, j] of jobs) if (j.at <= end && (!job || j.at < job.at)) { id = k; job = j; }
  if (!job) { now = end; return false; }
  now = job.at;
  if (job.every) job.at += job.every; else jobs.delete(id);
  job.fn();
  await new Promise(resolve => setImmediate(resolve));
  return true;
}
async function sleep(seconds) { const end = now + seconds * 1000; while (await step(end)); }
async function until(phone, check, seconds = 60) {
  const end = now + seconds * 1000;
  while (!phone.eval(check)) if (!await step(end)) return !!phone.eval(check);
  return true;
}

function world(t) {
  const hub = {};
  return async (name, html = now_) => {
    const client = {
      channel(room) {
        const subs = hub[room] || (hub[room] = []), me = { handlers: [], room };
        const channel = {
          me,
          on(type, filter, cb) { me.handlers.push({ event: filter.event, cb }); return channel; },
          subscribe(cb) { subs.push(me); addJob(hub, () => cb('SUBSCRIBED'), 1); return channel; },
          send(m) {
            const text = JSON.stringify(m.payload); sent.push({ at: now, from: name, text });
            for (const other of subs) if (other !== me) for (const h of other.handlers) if (h.event === m.event) addJob(hub, () => h.cb({ payload: JSON.parse(text) }), 40);
            return Promise.resolve('ok');
          },
        };
        return channel;
      },
      removeChannel(c) { const s = hub[c.me.room], i = s.indexOf(c.me); if (i >= 0) s.splice(i, 1); return Promise.resolve('ok'); },
    };
    const { window: w } = new JSDOM(html, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/', virtualConsole: new VirtualConsole(),
      beforeParse(w) {
        w.Date.now = () => now;
        w.setTimeout = (fn, ms, ...a) => addJob(w, () => fn(...a), ms);
        w.setInterval = (fn, ms, ...a) => addJob(w, () => fn(...a), ms, true);
        w.clearTimeout = w.clearInterval = id => { jobs.delete(id); };
        w.requestAnimationFrame = fn => addJob(w, () => fn(now), 50);
        w.cancelAnimationFrame = w.clearTimeout;
        w.HL_NO_TRACK = true;
        w.supabase = { createClient: () => client };
      },
    });
    w.errs = []; w.addEventListener('error', e => w.errs.push(e.message));
    t.after(() => { for (const [id, j] of jobs) if (j.owner === w) jobs.delete(id); w.close(); });
    assert.ok(await until(w, `roomState==='ok'`));
    w.eval(`NAME=${JSON.stringify(name)}`);
    return w;
  };
}
async function duel(t, hostHtml, guestHtml) {
  const open = world(t), host = await open('Host', hostHtml), guest = await open('Guest', guestHtml);
  host.eval(`startOnline(true,'ABCD')`); guest.eval(`startOnline(false,'ABCD')`);
  assert.ok(await until(host, 'G.players.length===2'), 'the guest did not join');
  host.eval('G.max=100;publishG();hostStart();G.turn=0;publishG()');
  for (const [w, n] of [[host, 84], [guest, 42]]) {
    assert.ok(await until(w, `G&&G.phase==='secrets'`));
    w.eval(`lockSecret(${n})`);
  }
  for (const w of [host, guest]) assert.ok(await until(w, `G&&G.phase==='play'&&G.stage==='await'`), 'play did not start');
  return { host, guest };
}
const ask = (w, dir, x) => w.eval(`ui.dir='${dir}';sendAct({tg:curTarget().pid,t:'askall',dir:'${dir}',x:${x}})`);
const mine = w => { const e = w.document.querySelector('.card.mine .rb-ends'); return e ? e.textContent : ''; };
const bubble = w => { const e = w.document.querySelector('.rq'); return e ? e.textContent : ''; };

test('the question can be read before my bar drops, and my answer is sent at once', async t => {
  const { host, guest } = await duel(t);
  for (const [a, b, turn] of [[host, guest, 'first'], [guest, host, 'second']]) {
    assert.ok(await until(a, 'canAct()'), `${turn} turn never came`);
    await sleep(1);
    const before = mine(b); ask(a, 'h', 50);
    assert.ok(await until(b, `!!document.querySelector('.rq')`, 5), 'no question on the screen');
    const seen = now;
    assert.match(bubble(b), /HIGHER.*50/); assert.equal(before, '1100');
    if (b === guest) {
      const n = sent.length; await sleep(0.2);
      assert.ok(sent.slice(n - 1).some(m => m.from === 'Guest' && /"rep":\{[^}]*"ans":/.test(m.text)), 'the answer was held back');
    }
    while (mine(b) === before && now - seen < 5000) await sleep(0.05);
    const read_ = now - seen;
    assert.ok(read_ >= 1150 && read_ <= 1400, `the bar dropped after ${read_} ms`);
    assert.equal(mine(b), b === guest ? '150' : '51100');
    assert.match(bubble(b), /50/, 'the question went away before the answer could be compared with it');
    assert.ok(await until(b, 'canAct()', 5), 'the next turn never came');
    assert.ok(now - seen < 2400, `the turn took ${now - seen} ms, longer than before`);
  }
  assert.deepEqual([...host.errs, ...guest.errs], []);
});

test('a wrong guess shows the number first; a right one still brings the knockout and the result', async t => {
  const { host, guest } = await duel(t);
  await until(host, 'canAct()');
  host.eval(`G.kn[PID][G.players[1].pid]={lo:40,hi:46,x:[]};beginTurn();publishG()`);
  for (const [n, text] of [[41, 'Wrong!'], [42, '']]) {
    assert.ok(await until(host, 'canAct()', 30));
    host.eval(`sendAct({tg:curTarget().pid,t:'guess',n:${n}})`);
    assert.ok(await until(guest, `(document.querySelector('.rq')||{}).textContent==='${n}?'`, 5), 'the guess was not shown');
    const seen = now, over = `!document.getElementById('ov').hidden`;
    assert.ok(await until(guest, text ? `(document.querySelector('.card.mine .bubble')||{}).textContent==='${text}'` : over, 5));
    assert.ok(now - seen >= 800, `the end came after ${now - seen} ms`);
    if (text) { assert.ok(await until(guest, 'canAct()', 5)); ask(guest, 'h', 50); } // and back to the host
  }
  assert.match(guest.document.querySelector('#ov h2').textContent, /42/);
  assert.ok(await until(guest, `winShown===G.gid`, 20), 'no result');
});

test('after a lost Play duel the sign shows the number of the built-in rival, and "?" for a person', async t => {
  const w = await world(t)('Solo');
  w.eval('startSolo(true)');
  assert.ok(await until(w, `G.phase==='secrets'`, 30)); w.eval('lockSecret(7)');
  assert.ok(await until(w, `G.phase==='play'&&G.stage==='await'`, 30));
  w.eval(`{const r=G.players.find(p=>p.pid!==PID);G.turn=G.players.indexOf(r);G.kn[r.pid][PID]={lo:7,hi:7,x:[]};G.kn[PID][r.pid]={lo:80,hi:99,x:[]};botSecrets[r.pid]=84;beginTurn();publishG()}`);
  assert.ok(await until(w, `!!document.querySelector('.lost-sign')`, 60), 'no sign after the loss');
  assert.equal(w.document.querySelector('.lost-sign b').textContent, '84');
  assert.equal(w.document.querySelector('.lost-sign em').textContent, '80 – 99');
  const sign = `{const d=document.createElement('div');d.innerHTML=lostSignHTML(byPid(G.win));d.querySelector('b').textContent}`;
  w.eval('byPid(G.win).bot=0'); assert.equal(w.eval(sign), '?', 'a person\'s number is not known here');
  w.eval('G.kn[PID][G.win]={lo:83,hi:85,x:[83,85]}'); assert.equal(w.eval(sign), '84', 'one number left is the number');
});

for (const [a, b] of [['old', 'new'], ['new', 'old']]) {
  test(`a whole duel, ${a} version hosting, ${b} version joining`, { skip: !old_ && 'set HL_OLD to run' }, async t => {
    const from = sent.length, { host, guest } = await duel(t, a === 'old' ? old_ : now_, b === 'old' ? old_ : now_);
    const phones = [host, guest];
    for (let i = 0; i < 900 && host.eval('G.phase') === 'play'; i++) {
      const w = phones.find(p => p.eval('canAct()'));
      if (!w) { await sleep(0.2); continue; }
      w.eval(`{const v=mv(curTarget());isAsk(G.sub[0])?sendAct({tg:curTarget().pid,t:'askall',dir:'h',x:Math.floor((v.lo+v.hi)/2)}):sendAct({tg:curTarget().pid,t:'guess',n:candList(v)[0]})}`);
      await sleep(1);
    }
    for (const p of phones) { assert.ok(await until(p, `G.phase==='over'`, 20), 'the duel did not end'); assert.deepEqual(p.errs, []); }
    assert.equal(host.eval('G.win'), guest.eval('G.win'));
    // both versions send the same fields, except the mark of a phone that knows the 90 seconds rule (duelWatch); older versions ignore it
    const keys = who => { const s = new Set(), walk = (o, p) => { for (const k in o) { const q = p + '.' + (/^[a-z]{1,6}$/i.test(k) ? k : '*'); s.add(q); if (o[k] && typeof o[k] === 'object') walk(o[k], q); } }; sent.slice(from).filter(m => m.from === who).forEach(m => walk(JSON.parse(m.text), '')); s.delete('.p.dv'); return [...s].sort(); };
    t.diagnostic(`fields host ${keys('Host').length}, guest ${keys('Guest').length}`);
    duel.keys = duel.keys || {}; duel.keys[a + ' host'] = keys('Host'); duel.keys[b + ' guest'] = keys('Guest');
    if (duel.keys['old host'] && duel.keys['new host']) { assert.deepEqual(duel.keys['new host'], duel.keys['old host']); assert.deepEqual(duel.keys['new guest'], duel.keys['old guest']); }
  });
}
