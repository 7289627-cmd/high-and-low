// What people meet on an iPhone: a finger that is still down when the screen changes, invites, the back swipe, a line that died in the pocket.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const site = fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'; // same rule as quick.js
const page = fs.readFileSync(path.join(__dirname, site, 'index.html'), 'utf8').replace(/<link [^>]*>/g, '');
const html = page.replace(/<script src="[^"]*"><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));

async function until(w, check, ms = 8000) {
  for (const end = Date.now() + ms; !w.eval(check); await wait(20)) if (Date.now() > end) assert.fail('never happened: ' + check);
}
async function open(t, hash = '', saved = {}) {
  const channel = { on: () => channel, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 5); return channel; }, send: async () => 'ok' };
  const { window: w } = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/' + hash, virtualConsole: new VirtualConsole(),
    beforeParse(w) {
      w.HL_NO_TRACK = true;
      for (const k in saved) w.localStorage.setItem(k, JSON.stringify(saved[k]));
      w.supabase = { createClient: () => ({ channel: () => channel, removeChannel: async () => 'ok' }) };
    },
  });
  t.after(async () => { await wait(100); w.close(); }); // jsdom crashes when closed with a history step still queued
  await until(w, `roomState==='ok'`);
  await wait(20);
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
function fire(w, el, type, more) {
  const e = new w.Event(type, { bubbles: type !== 'blur', cancelable: true });
  Object.assign(e, { pointerId: 1, isPrimary: true, clientX: 9 }, more);
  el.dispatchEvent(e);
  if (type === 'pointerdown' && !('onpointerdown' in w.HTMLElement.prototype) && el.onpointerdown) el.onpointerdown(e); // jsdom only knows the listeners
}
const reloaded = (t, w) => open(t, w.location.hash, Object.fromEntries(Object.entries({ ...w.localStorage }).map(([k, v]) => [k, JSON.parse(v)])));
const ASK = `startSolo();hostStart();mySecret={gid:G.gid,n:5};G.phase='play';G.stage='await';G.turn=0;G.q=null;G.seq=1;G.players.forEach(p=>{p.a=1});G.sub=['*'];G.subN=1;ui.seq=1;ui.step='num';ui.dir='h';render(true)`;

for (const lift of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur', 'visibilitychange']) {
  test(`a slider that vanishes under the finger is let go by ${lift}`, async t => {
    const w = await open(t);
    w.eval(ASK);
    fire(w, $(w, '#sld'), 'pointerdown');
    assert.equal(w.eval('sldDown'), true);
    w.eval(`document.getElementById('sld').remove()`); // it can no longer hear the lift
    fire(w, lift === 'blur' ? w : lift === 'visibilitychange' ? w.document : w.document.body, lift);
    assert.equal(w.eval('sldDown'), false);
  });
}

test('after the time ran out under the finger, HIGHER works on the next turn even if the lift is never reported', async t => {
  const w = await open(t);
  w.eval(ASK);
  fire(w, $(w, '#sld'), 'pointerdown');
  w.eval(`G.stage='show';render(true);G.stage='await';ui.step='dir';render(true)`);
  $(w, '[data-pickdir="h"]').click();
  assert.ok($(w, '#sld'), 'HIGHER did nothing');
});

test('a second finger does not end the drag', async t => {
  const w = await open(t);
  w.eval(ASK);
  fire(w, $(w, '#sld'), 'pointerdown');
  fire(w, w.document.body, 'pointerup', { pointerId: 2, isPrimary: false });
  assert.equal(w.eval('sldDown'), true);
});

test('the button under a finger is not replaced before the click', async t => {
  const w = await open(t);
  w.eval(ASK + `;ui.step='dir';render(true)`);
  const b = $(w, '[data-pickdir="h"]');
  fire(w, b, 'pointerdown');
  w.eval(`addPop(PID,'x');render(true)`);
  assert.ok(b.isConnected, 'replaced while pressed');
  fire(w, b, 'pointerup');
  w.eval('render(true)');
  assert.ok(b.isConnected, 'replaced between lift and click');
  b.click();
  assert.ok($(w, '#sld'), 'the tap did nothing');
});

test('a held button delays the screen for a second at most, a lift without a click for less', async t => {
  const w = await open(t);
  for (const lift of [false, true]) {
    w.eval(ASK + `;ui.step='dir';render(true)`);
    const b = $(w, '[data-pickdir="h"]'), from = Date.now();
    fire(w, b, 'pointerdown');
    if (lift) fire(w, b, 'pointerup');
    w.eval('render(true)');
    await until(w, `!tapOn&&!tapPend`, 5000);
    assert.ok(!b.isConnected, 'the waiting redraw was lost');
    assert.ok(Date.now() - from >= (lift ? 300 : 900));
  }
});

test('an invite stays in the address until the player leaves the room', async t => {
  const fresh = await open(t, '#room=ABCD');
  assert.equal(fresh.location.hash, '#room=ABCD');
  assert.equal($(await reloaded(t, fresh), '#codeIn').value, 'ABCD', 'a reload lost the room');
  const w = await open(t, '#flags=x&room=ABCD', { 'hl-name': 'Omi' });
  await until(w, `view==='game'&&code==='ABCD'`);
  assert.match(w.location.hash, /room=ABCD/);
  $(w, '#leaveBtn').click();
  await until(w, `view==='home'`);
  assert.equal(w.location.hash, '#flags=x');
});

for (const go of ['quickPlay()', `startOnline(true,'WXYZ')`, 'startSolo()']) {
  test(`${go} drops the invite from the address`, async t => {
    const w = await open(t, '#room=ABCD');
    w.eval(`NAME='Omi';${go}`);
    assert.equal(w.location.hash, '');
  });
}

test('an invite tab from yesterday offers the room but does not walk in', async t => {
  const w = await open(t, '#room=ABCD', { 'hl-name': 'Omi', 'hl-session': { code: 'ABCD', host: false, at: Date.now() - 864e5 } });
  assert.equal(w.eval('view'), 'home');
  assert.equal($(w, '#codeIn').value, 'ABCD');
});

test('an invite opened in the tab that already shows the game is joined', async t => {
  const w = await open(t, '', { 'hl-name': 'Omi' });
  w.location.hash = '#room=WXYZ';
  await until(w, `view==='game'&&code==='WXYZ'&&!isHost`);
  await wait(50);
  assert.equal(w.location.hash, '#room=WXYZ');
  // during a game it asks first
  w.eval(`startSolo();hostStart();render(true)`);
  w.location.hash = '#room=ABCD';
  await until(w, `!!document.getElementById('quitBtn')`);
  assert.equal(w.eval('view'), 'game');
  $(w, '#quitBtn').click();
  await until(w, `view==='home'`);
  assert.equal($(w, '#codeIn').value, 'ABCD');
});

test('Go on the keyboard joins the invite from the name box', async t => {
  const w = await open(t, '#room=ABCD');
  const box = $(w, '#nameIn');
  box.value = 'Pip';
  fire(w, box, 'input');
  fire(w, box, 'keydown', { key: 'Enter' });
  assert.equal(w.eval('view+code'), 'gameABCD');
});

test('the back swipe asks before leaving a friends lobby or number picking, the Leave button does not', async t => {
  const w = await open(t, '', { 'hl-name': 'Omi' });
  for (const phase of ['lobby', 'secrets']) {
    w.eval(`startOnline(true,'ABCD');addBot();${phase === 'secrets' ? 'hostStart()' : ''};render(true)`);
    await until(w, `history.state&&history.state.hl===1`);
    w.history.back();
    await until(w, `!!document.getElementById('stayBtn')`);
    assert.equal(w.eval('view'), 'game');
    $(w, '#stayBtn').click();
    assert.equal(w.eval('G.phase'), phase);
    $(w, '#leaveBtn').click();
    await until(w, `view==='home'`);
  }
});

test('back after leaving an invited room does not walk into it again', async t => {
  const w = await open(t, '#room=ABCD', { 'hl-name': 'Omi' });
  await until(w, `view==='game'`);
  $(w, '#leaveBtn').click();
  await until(w, `view==='home'`);
  w.history.back();
  await wait(200);
  assert.equal(w.eval('view'), 'home');
  assert.equal(w.location.hash, '');
});

test('the start screen says why points are gone after a duel was closed', async t => {
  const pend = { gid: 'g1', stake: 20, m: 'x', at: Date.now() };
  const w = await open(t, '', { 'hl-name': 'Omi', 'hl-pend': pend, 'hl-elo': 1200 });
  await until(w, 'myElo()===1180');
  assert.match($(w, '#app').textContent, /Your last duel was closed before it ended, so it counts as a loss\./);
  w.eval('startSolo();leaveGame()');
  await until(w, `view==='home'`);
  assert.doesNotMatch($(w, '#app').textContent, /Your last duel/);
});

// The real network library against a server that goes silent without closing the line, as an iPhone can leave it after sleep.
test('a line that died in the pocket is replaced within seconds of coming back', async t => {
  const { WebSocketServer } = require('ws');
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise(r => server.once('listening', r));
  let lines = 0, silent = 0;
  server.on('connection', line => {
    const n = ++lines;
    line.on('message', m => {
      if (n <= silent) return;
      const [join, ref, topic, event] = JSON.parse(m);
      if (event === 'phx_join' || event === 'heartbeat') line.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }]));
    });
  });
  const lib = fs.readFileSync(path.join(__dirname, site, 'vendor/supabase-2.118.0.js'), 'utf8');
  const { window: w } = new JSDOM(html.replace(/window\.HL_CONFIG=\{url:"[^"]*"/, () => `window.HL_CONFIG={url:"http://127.0.0.1:${server.address().port}"`), {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://127.0.0.1/', virtualConsole: new VirtualConsole(),
    beforeParse(w) { w.HL_NO_TRACK = true; w.fetch = async () => { throw new Error('offline'); }; w.Headers = Headers; w.Request = Request; w.Response = Response; w.eval(lib + ';window.supabase=window.supabase||supabase'); },
  });
  t.after(() => { w.close(); server.clients.forEach(c => c.terminate()); server.close(); });
  await until(w, `roomState==='ok'`);
  w.eval(`NAME='Omi';startOnline(true,'ABCD')`);
  await until(w, 'connected');
  // a healthy line is left alone
  w.eval('wake()');
  await wait(4600);
  assert.equal(lines, 1, 'a healthy line was replaced');
  silent = lines;
  w.eval('wake()');
  await wait(1000);
  assert.equal(w.eval('connected'), true, 'the dead line still looks open');
  const end = Date.now() + 9000;
  while (lines < 2 && Date.now() < end) await wait(50);
  assert.equal(lines, 2, 'still on the dead line');
  await until(w, 'connected&&R.answered(0)');
});

test('a slow line puts no banner above the number picker, which would push its buttons down', async t => {
  const w = await open(t, '', { 'hl-name': 'Luna' });
  w.eval(`quickPlay()`);
  await until(w, `picking()&&!!document.querySelector('#pickPanel')`);
  w.eval(`mode='online';connected=false;discSince=Date.now()-5000;render(true)`);
  assert.ok($(w, '.status.off'), 'the header does not say that it is connecting');
  assert.equal($(w, '.conn-banner'), null);
  w.eval(`mode='online';connected=false;discSince=Date.now()-5000;lineUpAt=1;ui.pre=null;G={gid:'g',pub:1,phase:'secrets',max:100,players:[{pid:PID,name:'Luna',a:1,c:0},{pid:'o',name:'Bo',a:1,c:1}],st:{},kn:{}};render(true)`);
  assert.ok($(w, '.conn-banner'), 'a line lost in a room no longer shows its banner');
});

test('every knockout line has its translation', async t => {
  const w = await open(t);
  w.eval(fs.readFileSync(path.join(__dirname, site, 'winter.js'), 'utf8'));
  const keys = w.eval(`Object.values(CAPTION).map(x=>'{name} '+x)`), dir = path.join(__dirname, '../src/locales');
  for (const f of fs.readdirSync(dir)) {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), all = JSON.stringify(s);
    for (const k of keys) assert.ok(all.includes(JSON.stringify(k) + ':'), f + ' misses: ' + k);
  }
});
