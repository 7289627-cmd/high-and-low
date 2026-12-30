// Store build: one tap for the Terms before a new player enters a name. Runs the built page with the native bridge in front, as sync-web.sh puts them together.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('../../test/node_modules/jsdom');

const site = path.resolve(__dirname, fs.existsSync(path.join(__dirname, '../../site')) ? '../../site' : '../../..');
const read = f => fs.readFileSync(path.join(site, f), 'utf8');
const built = read('index.html');
const html = built.replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');
const bridgePath = path.join(__dirname, '../native/hlnative.js');
const bridge = fs.readFileSync(bridgePath, 'utf8');
const { WORDS } = require('../native/terms.js');
const locales = ['en', ...fs.readdirSync(path.join(__dirname, '../../src/locales')).map(f => f.replace('.json', ''))];

async function until(w, check) {
  for (let i = 0; i < 200; i++) { if (w.eval(check)) return; await new Promise(r => setTimeout(r, 25)); }
  assert.fail('never happened: ' + check);
}
async function open(t, { saved = {}, hash = '', app = true, lang = 'en', slow } = {}) {
  const channel = { on: () => channel, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 5); return channel; }, send: async () => 'ok' };
  const calls = { exit: 0, back: null };
  const { window: w } = new JSDOM(app ? html.replace('<script>window.HL_CONFIG', '<script>window.startBridge()</script><script>window.HL_CONFIG') : html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://localhost/' + hash,
    beforeParse(w) {
      w.HL_NO_TRACK = true;
      w.HL_NATIVE_CONFIG = { ADS_ENABLED: false };
      Object.defineProperty(w.navigator, 'languages', { value: [lang] });
      for (const k in saved) w.localStorage.setItem(k, saved[k]);
      w.supabase = { createClient: () => ({ channel: () => channel, removeChannel: async () => 'ok' }) };
      w.fetch = async f => { if (slow) await slow; return { text: async () => read(f) }; };
      w.Element.prototype.scrollIntoView = () => {};
      const App = { addListener: async (e, f) => { if (e === 'backButton') calls.back = f; }, getLaunchUrl: async () => undefined, exitApp: async () => { calls.exit++; } };
      w.startBridge = () => { w.require = createRequire(bridgePath); w.Capacitor = { getPlatform: () => 'android', Plugins: { App } }; w.eval(bridge); };
    },
  });
  w.errors = [];
  w.addEventListener('error', e => w.errors.push(e.message));
  t.after(() => w.close());
  if (app) assert.ok(w.HLNative, 'the bridge did not start');
  await until(w, `roomState==='ok'`);
  await until(w, `document.readyState==='complete'`);
  return { w, calls };
}
const $ = (w, s) => w.document.querySelector(s);
const asked = w => !$(w, '#ov').hidden && !!$(w, '#termsOk');

test('a new player agrees once and is not asked again', async t => {
  const { w } = await open(t);
  assert.ok(asked(w));
  assert.equal(w.document.querySelectorAll('.terms-ask button').length, 1);
  assert.equal(w.localStorage.getItem('hl-terms2'), null, 'remembered before the tap');
  $(w, '#ov').click();
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(asked(w), 'a tap beside the sheet or Escape is no answer');
  const before = { ...w.localStorage };
  assert.ok(asked((await open(t, { saved: before })).w), 'closing the app without an answer must ask again');
  assert.ok(asked((await open(t, { saved: { 'hl-terms': '1' } })).w), 'the Terms have changed since then');
  $(w, '#termsOk').click();
  assert.equal($(w, '#ov').hidden, true);
  assert.equal(w.eval('view'), 'home');
  assert.ok(!asked((await open(t, { saved: { ...w.localStorage } })).w), 'asked twice');
  assert.deepEqual(w.errors, []);
});

test('somebody who played before this question existed is asked too', async t => {
  for (const [k, v] of Object.entries({ 'hl-name': '"Omi"', 'hl-elo': '1020', 'hl-fill-seen': '["Pip"]', 'hl-coins': '5', 'hl-look': '{"c":1,"k":2}' }))
    assert.ok(asked((await open(t, { saved: { 'hl-pid': '"pabcdefgh"', [k]: v } })).w), k);
});

test('the website never asks and does not carry the words', async t => {
  assert.ok(!asked((await open(t, { app: false })).w));
  assert.ok(!built.includes('termsOk') && !built.includes(WORDS.fr[0]));
});

test('an invite is one tap further away, not more', async t => {
  const { w } = await open(t, { hash: '#room=ABCD' });
  await until(w, `ui.codeIn==='ABCD'`);
  assert.ok(asked(w));
  $(w, '#termsOk').click();
  $(w, '#joinBtn').click();
  await until(w, `view==='game'&&code==='ABCD'&&connected`);
  assert.equal($(w, '#ov').hidden, true);
  assert.deepEqual(w.errors, []);
  const old = (await open(t, { hash: '#room=ABCD', saved: { 'hl-name': '"Omi"', 'hl-terms2': '1' } })).w;
  await until(old, `view==='game'&&code==='ABCD'&&connected`);
});

test('Terms and Privacy open over the game, close again, and keep the invite', async t => {
  const { w } = await open(t, { hash: '#room=ABCD' });
  await until(w, `ui.codeIn==='ABCD'`);
  for (const [file, title] of [['terms.html', 'Terms'], ['privacy.html', 'Privacy Policy']]) {
    $(w, `.terms-ask a[href="${file}"]`).click();
    await until(w, `!!document.querySelector('.terms-page h2')`);
    assert.equal($(w, '.terms-page h2').textContent, title);
    assert.equal($(w, '.terms-page nav,.terms-page script,.terms-page a[href="./"],.terms-page a[href="support.html"]'), null);
    assert.equal($(w, '#contact').href, 'mailto:support@liquidhorizongame.com');
    for (const a of w.document.querySelectorAll('.terms-page a[href^="https:"]')) assert.equal(a.target, '_blank');
    const inside = $(w, '.terms-page a[href^="#"]');
    if (inside) inside.click();
    $(w, '#ovX').click();
    assert.ok(asked(w));
  }
  assert.equal(w.location.href, 'https://localhost/#room=ABCD');
  assert.equal(w.localStorage.getItem('hl-terms2'), null, 'reading is not agreeing');
  assert.deepEqual(w.errors, []);
});

test('a page that arrives after the answer stays away', async t => {
  let arrive;
  const { w } = await open(t, { slow: new Promise(r => { arrive = r; }) });
  $(w, '.terms-ask a').click();
  $(w, '#termsOk').click();
  arrive();
  await new Promise(r => setTimeout(r, 50));
  assert.equal($(w, '#ov').hidden, true);
});

test('Android Back closes a page, leaves the app from the question, and is the game\'s own afterwards', async t => {
  const { w, calls } = await open(t);
  $(w, '.terms-ask a').click();
  await until(w, `!!document.querySelector('.terms-page')`);
  calls.back();
  assert.ok(asked(w));
  assert.equal(calls.exit, 0);
  calls.back();
  assert.equal(calls.exit, 1);
  assert.ok(asked(w), 'Back must not count as an answer');
  $(w, '#termsOk').click();
  $(w, '#infoBtn').click();
  calls.back();
  assert.equal($(w, '#ov').hidden, true);
  assert.equal(calls.exit, 1);
});

test('every language of the game has the sentence, both links and the button', async t => {
  assert.deepEqual(Object.keys(WORDS).sort(), [...locales].sort());
  assert.equal(new Set(Object.values(WORDS).map(x => x[0])).size, locales.length);
  for (const lang of locales) {
    const { w } = await open(t, { lang });
    const p = $(w, '.terms-ask p');
    assert.equal(w.document.documentElement.lang, lang);
    assert.equal(p.textContent, WORDS[lang][0].replace(/[[\]{}]/g, ''));
    assert.deepEqual([...p.querySelectorAll('a')].map(a => a.getAttribute('href')), ['terms.html', 'privacy.html']);
    assert.equal($(w, '#termsOk').textContent, WORDS[lang][1]);
  }
});
