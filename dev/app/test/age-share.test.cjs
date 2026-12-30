// The store's age signal (Android) and the phone's share sheet, both in native/hlnative.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const sourcePath = path.join(__dirname, '../native/hlnative.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function boot({ check, platform = 'android', plugins = {} } = {}) {
  const calls = [], options = [];
  const AdMob = {
    requestConsentInfo: async () => { calls.push('consent'); return { canRequestAds: true }; },
    initialize: async o => { calls.push('init'); options.push(o); },
    prepareInterstitial: async () => calls.push('inter'),
    prepareRewardVideoAd: async o => { calls.push('rewarded ' + o.adId); },
    addListener: async () => ({ remove() {} }),
  };
  const Plugins = { AdMob, ...plugins };
  if (check) Plugins.AgeSignals = { check };
  const window = { HL_NATIVE_CONFIG: { ADS_ENABLED: true, TEST_MODE: true, AGE_TIMEOUT_MS: 60 }, Capacitor: { getPlatform: () => platform, Plugins }, addEventListener() {} };
  const document = { readyState: 'complete', addEventListener() {}, querySelector: () => null };
  vm.runInNewContext(source, { window, document, navigator: {}, setTimeout, clearTimeout, Promise, Date, require: createRequire(sourcePath) });
  return { window, calls, options, native: window.HLNative };
}

test('ads and statistics wait for the answer, then run as usual', async () => {
  let answer;
  const { window, calls } = await boot({ check: () => new Promise(r => { answer = r; }) });
  await sleep(20);
  assert.ok(window.HL_AGE_CHECK, 'statistics must wait');
  assert.deepEqual(calls, []);
  answer({ quiet: false });
  await sleep(30);
  assert.equal(window.HL_AGE_CHECK, null);
  assert.equal(window.HL_NO_TRACK, undefined);
  assert.deepEqual(calls.slice(0, 3), ['consent', 'init', 'inter']);
});

test('every ad request is marked as child-directed and rated for everyone', async () => {
  const { options } = await boot({ check: async () => ({ quiet: false, child: false }) });
  await sleep(30);
  assert.deepEqual({ ...options[0] }, { maxAdContentRating: 'General', tagForChildDirectedTreatment: true });
});

test('under 13: the game is told once and gives a ready-made name', async () => {
  let told = 0;
  const { window } = await boot({ check: async () => { await sleep(20); return { quiet: true, child: true }; } });
  window.hlChild = () => { told++; };
  await sleep(40);
  assert.equal(window.HL_CHILD, true);
  assert.equal(told, 1);
  const teen = await boot({ check: async () => ({ quiet: true, child: false }) });
  await sleep(20);
  assert.equal(teen.window.HL_CHILD, undefined);
});

test('not known to be an adult where the law asks: no ads, no statistics', async () => {
  const { window, calls, native } = await boot({ check: async () => ({ quiet: true }) });
  await sleep(40);
  assert.equal(window.HL_NO_TRACK, true);
  assert.deepEqual(calls, [], 'the ad SDK was touched');
  assert.equal(await native.showInterstitial(), false);
  assert.equal(await native.prepareRewarded(), false);
  assert.equal(await native.showRewarded(), false);
  assert.deepEqual(calls, []);
});

test('no answer in time: play goes on without ads and statistics', async () => {
  const { window, calls, native } = await boot({ check: () => new Promise(() => {}) });
  await sleep(120);
  assert.equal(window.HL_NO_TRACK, true);
  assert.ok(!window.HL_AGE_CHECK);
  assert.deepEqual(calls, []);
  assert.equal(await native.showInterstitial(), false);
});

test('a failure: no ads and no statistics, and the game goes on', async () => {
  const { window, native } = await boot({ check: async () => { throw new Error('no Play Store'); } });
  await sleep(120);
  assert.equal(window.HL_NO_TRACK, true);
  assert.ok(!window.HL_AGE_CHECK);
  assert.equal(await native.showInterstitial(), false);
});

test('an iPhone or an older build: the game goes on as before', async () => {
  for (const o of [{ check: async () => ({ quiet: true }), platform: 'ios' }, {}]) {
    const { window, calls } = await boot(o);
    await sleep(120);
    assert.equal(window.HL_NO_TRACK, undefined);
    assert.ok(!window.HL_AGE_CHECK);
    assert.ok(calls.includes('inter'));
  }
});

test('a late answer still counts', async () => {
  const { window, native } = await boot({ check: async () => { await sleep(100); return { quiet: true }; } });
  await sleep(140);
  assert.equal(window.HL_NO_TRACK, true);
  assert.equal(await native.prepareRewarded(), false);
});

test('a rewarded ad is loaded only when the game asks for one', async () => {
  const { calls, native } = await boot();
  await sleep(30);
  assert.ok(!calls.some(c => c.startsWith('rewarded')));
  assert.equal(await native.prepareRewarded(), true);
  assert.equal(await native.prepareRewarded(), true);
  assert.deepEqual(calls.filter(c => c.startsWith('rewarded')), ['rewarded ca-app-pub-3940256099942544/5224354917']);
});

test('sharing: picture and link, a cancel is fine, no plugin means false', async () => {
  const shared = [], files = [];
  const plugins = { Share: { share: async o => { shared.push(o); } }, Filesystem: { writeFile: async o => { files.push(o); return { uri: 'file:///cache/x.png' }; } } };
  let { native } = await boot({ plugins });
  assert.equal(await native.share({ text: 'Hi', url: 'https://x.test/', dataUrl: 'data:image/png;base64,QUJD' }), true);
  assert.deepEqual({ ...files[0] }, { path: 'high-and-low.png', data: 'QUJD', directory: 'CACHE' });
  assert.deepEqual(JSON.parse(JSON.stringify(shared[0])), { title: 'High & Low', text: 'Hi', url: 'https://x.test/', files: ['file:///cache/x.png'] });
  assert.equal(await native.share({ text: 'Hi', url: 'https://x.test/' }), true);
  assert.equal(shared[1].files, undefined);
  plugins.Share.share = async () => { throw new Error('Share canceled'); };
  assert.equal(await native.share({ text: 'Hi', url: 'https://x.test/' }), true);
  plugins.Share.share = async () => { throw new Error('nothing can open this'); };
  assert.equal(await native.share({ text: 'Hi', url: 'https://x.test/' }), false);
  ({ native } = await boot());
  assert.equal(await native.share({ text: 'Hi' }), false);
});
