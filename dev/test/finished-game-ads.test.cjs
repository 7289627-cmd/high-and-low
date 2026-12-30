const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const { JSDOM } = require('jsdom');

const dev = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-game-ads-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
fs.copyFileSync(path.join(dev, 'build.py'), path.join(temp, 'build.py'));
fs.cpSync(path.join(dev, 'src'), path.join(temp, 'src'), { recursive: true });
fs.mkdirSync(path.join(temp, 'test'));
execFileSync(process.env.HL_TEST_PYTHON || 'python3', ['-X', 'utf8', path.join(temp, 'build.py')]);
const game = fs.readFileSync(path.join(temp, 'test', '_built.js'), 'utf8');

function phone(t, native) {
  const dom = new JSDOM('<main id="app"></main><div id="ov" hidden></div>', {
    url: 'https://localhost/', runScripts: 'dangerously', pretendToBeVisual: true,
    virtualConsole: new (require('jsdom').VirtualConsole)(),
  });
  const w = dom.window;
  t.after(() => w.close());
  w.HL_NO_TRACK = true;
  w.localStorage.setItem('hl-wins', '500'); // every hat is there, so a win brings no new one
  if (native) w.HLNative = native;
  const script = w.document.createElement('script');
  script.text = game;
  w.document.body.append(script);
  return w;
}

// a rated duel against a fill-in. seen: finished duels before this one, enough to be past the ad-free start
function startGame(w, pub = true) {
  w.eval(`startSolo(); hostStart(); G.players=[byPid(PID),G.players.find(p => p.pid!==PID)]; G.turn=0; G.pub=${pub ? 1 : 0}; G.phase='play'; G.stage='show'; update()`);
}
const SEEN = '{"n":4,"since":1}';

function finishGame(w) {
  w.eval(`G.players.slice(1).forEach(p => { p.a=0 }); advance(G.seq); update()`);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(ok, ms = 3000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (ok()) return true;
  return false;
}

function resultButton(w, selector) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Result button did not appear')), 2500);
    const observer = new w.MutationObserver(() => {
      const button = w.document.querySelector(selector);
      if (button) { clearTimeout(timeout); observer.disconnect(); resolve(button); }
    });
    observer.observe(w.document.querySelector('#ov'), { childList: true });
  });
}

test('the ad comes before the result, and the result comes after it', async t => {
  const attempts = [];
  let close;
  const w = phone(t, { showInterstitial(current) {
    attempts.push({ round: w.eval('G.gid'), current, resultOpen: !!w.document.getElementById('againBtn') });
    return new Promise(resolve => { close = resolve; });
  } });
  w.localStorage.setItem('hl-ad', SEEN);

  startGame(w);
  assert.equal(attempts.length, 0);
  finishGame(w);
  assert.equal(attempts.length, 0, 'the knockout scene plays first');
  assert.ok(await until(() => w.document.body.style.pointerEvents === 'none'), 'taps must rest before an ad');
  assert.equal(attempts.length, 0, 'the ad opened while taps still counted');
  assert.ok(await until(() => attempts.length === 1));
  assert.equal(w.document.body.style.pointerEvents, '', 'taps must work again');
  assert.equal(attempts[0].resultOpen, false, 'never on top of the result and its buttons');
  assert.equal(attempts[0].current(), true);
  w.eval('update(); G.en++; update(); {const saved=G; G=null; update(); G=saved;} G.phase="play"; update(); G.phase="over"; update()');
  await sleep(1200);
  assert.equal(attempts.length, 1, 'repeat renders and replayed state do not request again');
  assert.equal(w.document.getElementById('againBtn'), null, 'the result waits for the ad');
  close(true);
  assert.ok(await until(() => w.document.getElementById('againBtn')), 'no result after the ad');
  assert.equal(w.eval('HLAds.pace().since'), 0);
  assert.equal(attempts[0].current(), false, 'once the result is up, no ad may open on top of it');
});

test('leaving before the ad opens cancels it', async t => {
  let current;
  const w = phone(t, { showInterstitial(c) { current = c; return new Promise(() => {}); } });
  w.localStorage.setItem('hl-ad', SEEN);
  startGame(w); finishGame(w);
  assert.ok(await until(() => current));
  assert.equal(current(), true);
  await w.eval('leaveGame()');
  assert.equal(current(), false);
});

test('an ad that never answers holds the result back only for a moment', async t => {
  let current;
  const w = phone(t, { showInterstitial(c) { current = c; return new Promise(() => {}); } });
  w.HL_TEST_AD_WAIT = 400;
  w.localStorage.setItem('hl-ad', SEEN);
  startGame(w); finishGame(w);
  assert.ok(await until(() => current));
  assert.ok(await until(() => w.document.getElementById('againBtn')), 'the result never came');
  assert.equal(current(), false, 'a late ad must not cover the result');
});

test('no ad ready: the result comes at once, and the next duel may ask again', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return Promise.resolve(false); } });
  w.localStorage.setItem('hl-ad', SEEN);
  for (let i = 1; i <= 2; i++) {
    startGame(w); finishGame(w);
    assert.ok(await until(() => w.document.getElementById('againBtn')));
    assert.equal(attempts, i, 'only an ad that was really shown counts');
    await w.eval('leaveGame()');
  }
});

test('the first four duels, every second one after them, three minutes, eight a day, and good news stay free', async t => {
  const w = phone(t);
  const from = Date.parse('2026-06-01T09:00:00');
  let now = from;
  w.Date.now = () => now;
  const due = good => w.eval(`HLAds.due(${!!good})`);
  const shown = () => w.eval('HLAds.shown()');
  assert.deepEqual([due(), due(), due(), due()], [false, false, false, false]);
  assert.equal(due(), true); shown();
  now += 100000; assert.equal(due(), false, 'the next one');
  now += 70000; assert.equal(due(), false, 'two duels, but not three minutes');
  now += 20000; assert.equal(due(true), false, 'a new hat or rank');
  assert.equal(due(), true); shown();
  for (let i = 0; i < 6; i++) { now += 200000; due(); now += 200000; assert.equal(due(), true, `ad ${i + 3}`); shown(); }
  now += 200000; due(); now += 200000;
  assert.equal(due(), false, 'a ninth ad on one day');
  now = from + 86400000;
  assert.equal(due(), true, 'the next day');
  w.localStorage.setItem('hl-ad', '{"n":"x","at":-5}');
  assert.equal(due(), false, 'a damaged record starts over');
});

test('a win that brings a new hat shows the hat, not an ad', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return Promise.resolve(true); } });
  w.localStorage.setItem('hl-ad', SEEN);
  w.localStorage.setItem('hl-wins', '17');
  startGame(w); finishGame(w);
  assert.ok(await resultButton(w, '#againBtn'));
  assert.match(w.document.getElementById('ov').textContent, /New hat: Beanie/);
  assert.equal(attempts, 0);
});

test('games with friends never show an ad', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return Promise.resolve(true); } });
  w.localStorage.setItem('hl-ad', '{"n":40,"since":9}');
  startGame(w, false); finishGame(w);
  assert.ok(await resultButton(w, '#ovLobby'));
  assert.equal(attempts, 0);
});

test('a locked hat for the rest of the day: offered only with an ad loaded, given only after it was watched', async t => {
  let watched = false, prepared = 0, shows = 0;
  const w = phone(t, { showInterstitial: async () => false, prepareRewarded: async () => { prepared++; return true; }, showRewarded: async () => { shows++; return watched; } });
  const hat = () => w.document.querySelector('[data-hk="18"]');
  w.localStorage.setItem('hl-wins', '3');
  w.eval('openLook()');
  assert.equal(hat().disabled, true, 'before the ad is loaded');
  assert.ok(await until(() => hat() && !hat().disabled));
  assert.equal(prepared, 1);
  const offer = async () => {
    assert.ok(await until(() => hat() && !hat().disabled));
    hat().click();
    assert.match(w.document.querySelector('.hat-ad').textContent, /Wizard hat.*Watch an ad to wear this hat for the rest of today/s);
    w.document.getElementById('hatAdBtn').click();
    assert.ok(await until(() => w.document.querySelector('.looksheet')));
  };
  assert.equal(shows, 0, 'nothing starts by itself');
  await offer();
  assert.equal(shows, 1);
  assert.equal(w.eval('hatUnlocked(18)'), false, 'closed early');
  watched = true;
  await offer();
  assert.deepEqual([w.eval('hatUnlocked(18)'), w.eval('myLook().k'), w.eval('hatUnlocked(17)')], [true, 18, false]);
  w.HL_TEST_NOW = Date.now() + 86400000;
  assert.deepEqual([w.eval('hatUnlocked(18)'), w.eval('myLook().k') < 6], [false, true], 'over the next day');
});

test('without a rewarded ad every locked hat stays a locked hat', async t => {
  const w = phone(t);
  w.localStorage.setItem('hl-wins', '3');
  w.eval('openLook()');
  await sleep(100);
  assert.equal(w.document.querySelectorAll('.pk-hat.locked:not([disabled])').length, 0);
});

test('does not advertise on an early exit, restored result, or hidden result', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return new Promise(() => {}); } });
  const due = () => w.localStorage.setItem('hl-ad', '{"n":9,"since":9}');
  due();
  startGame(w);
  const restored = w.eval('JSON.stringify(G)');
  await w.eval('leaveGame()');
  assert.equal(attempts, 0, 'leaving normal play is not an ad opportunity');

  w.eval(`startSolo(); G=${restored}; G.phase='over'; update()`);
  assert.ok(await resultButton(w, '#againBtn'));
  assert.equal(attempts, 0, 'an already-completed round sent on reconnect is not a new result');
  await w.eval('leaveGame()');

  Object.defineProperty(w.document, 'hidden', { value: true, configurable: true });
  startGame(w);
  finishGame(w);
  Object.defineProperty(w.document, 'hidden', { value: false });
  w.eval('update()');
  assert.equal(attempts, 0, 'background completion cannot trigger an ad upon return');
  assert.ok(await resultButton(w, '#againBtn'));

  await w.eval('leaveGame()');
  Object.defineProperty(w.navigator, 'onLine', { value: false, configurable: true });
  startGame(w);
  finishGame(w);
  assert.ok(await resultButton(w, '#againBtn'));
  assert.equal(attempts, 0, 'an offline result cannot attempt native presentation');
});

test('keeps web results available with no native bridge', async t => {
  const w = phone(t);
  startGame(w, false);
  finishGame(w);
  const close = await resultButton(w, '#ovClose');
  close.click();
  assert.equal(w.document.getElementById('ov').hidden, true);
  assert.equal(w.eval('G.phase'), 'over');
});

test('a public opponent leaving early still shows the win without an ad', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return Promise.resolve(true); } });
  w.localStorage.setItem('hl-ad', SEEN);
  startGame(w);
  w.eval(`G.pub=1; isPub=true; mode='online'; G.players.length=2;
    const opponent=G.players[1]; opponent.bot=0;
    peerMap.set(opponent.pid,{pres:{gone:true}}); update()`);
  assert.equal(w.eval('G.phase'), 'over');
  assert.ok(await resultButton(w, '#againBtn'));
  assert.equal(attempts, 0);
});

test('a room update cannot reopen results or advertise while an early exit is pending', async t => {
  let attempts = 0;
  const w = phone(t, { showInterstitial() { attempts++; return Promise.resolve(true); } });
  w.localStorage.setItem('hl-ad', SEEN);
  startGame(w);
  const leaving = w.eval(`R={leave:()=>new Promise(r=>window.finishDisconnect=r),presence:()=>Promise.resolve()};leaveGame()`);
  w.eval('update()');
  finishGame(w);
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(attempts, 0);
  assert.equal(w.document.getElementById('ov').hidden, true);
  w.finishDisconnect();
  await leaving;
});
