// Opening an invite link: a new player gets a filled-in name and joins with one tap, a player with a name walks straight in with it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const site = fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'; // same rule as quick.js
const html = fs.readFileSync(path.join(__dirname, site, 'index.html'), 'utf8')
  .replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');

async function until(w, check) {
  for (let i = 0; i < 200; i++) { if (w.eval(check)) return; await new Promise(r => setTimeout(r, 50)); }
  assert.fail('never happened: ' + check);
}
async function open(t, name, hash = '#room=ABCD') {
  const channel = { on: () => channel, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 5); return channel; }, send: async () => 'ok' };
  const { window: w } = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/' + hash,
    beforeParse(w) {
      w.HL_NO_TRACK = true;
      if (name) w.localStorage.setItem('hl-name', JSON.stringify(name));
      w.supabase = { createClient: () => ({ channel: () => channel, removeChannel: async () => 'ok' }) };
    },
  });
  w.errors = [];
  w.addEventListener('error', e => w.errors.push(e.message));
  t.after(() => w.close());
  await until(w, `roomState==='ok'`);
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
const joined = `view==='game'&&mode==='online'&&code==='ABCD'&&!isHost&&connected`;

test('a new player sees a name and joins with one tap', async t => {
  const w = await open(t);
  await until(w, `ui.codeIn==='ABCD'`);
  const name = $(w, '#nameIn').value;
  assert.ok(w.eval('FILL_NAMES').includes(name), 'name field holds: ' + name);
  assert.equal($(w, '.friends .err'), null);
  assert.ok($(w, '#nameIn').compareDocumentPosition($(w, '#joinBtn')) & 4 && $(w, '#joinBtn').compareDocumentPosition($(w, '#playBtn')) & 4, 'Join belongs between the name and Play, so small phones show it');
  $(w, '#joinBtn').click();
  await until(w, joined);
  assert.equal(w.eval('myPres.name'), name);
  assert.equal(JSON.parse(w.localStorage.getItem('hl-name')), name, 'a reload must keep the name');
  assert.deepEqual(w.errors, []);
});

test('a new player can change the name first', async t => {
  const w = await open(t);
  await until(w, `ui.codeIn==='ABCD'`);
  $(w, '#nameIn').value = 'Pip';
  $(w, '#nameIn').dispatchEvent(new w.Event('input'));
  $(w, '#joinBtn').click();
  await until(w, joined);
  assert.equal(w.eval('myPres.name'), 'Pip');
});

test('a player with a name keeps it and goes straight in', async t => {
  const w = await open(t, 'Omi');
  await until(w, joined);
  assert.equal(w.eval('myPres.name'), 'Omi');
  assert.equal(JSON.parse(w.localStorage.getItem('hl-name')), 'Omi');
  assert.deepEqual(w.errors, []);
});

test('an invite opened in a tab that already shows the start screen fills the name in too', async t => {
  const w = await open(t, '', '');
  w.location.hash = '#room=ABCD';
  await until(w, `ui.codeIn==='ABCD'`);
  assert.ok(w.eval('FILL_NAMES').includes($(w, '#nameIn').value));
  $(w, '#joinBtn').click();
  await until(w, joined);
});

test('an emptied name box says so right under Join, and Play puts the start screen back in order', async t => {
  const w = await open(t);
  await until(w, `ui.codeIn==='ABCD'`);
  $(w, '#nameIn').value = '';
  $(w, '#nameIn').dispatchEvent(new w.Event('input'));
  $(w, '#joinBtn').click();
  assert.equal(w.eval('view'), 'home');
  assert.ok($(w, '.err').compareDocumentPosition($(w, '#playBtn')) & 4, 'the message is below Play');
  w.eval(`startSolo();leaveGame()`);
  await until(w, `view==='home'`);
  assert.ok($(w, '#playBtn').compareDocumentPosition($(w, '#joinBtn')) & 4, 'Join is still above Play without an invite');
});
