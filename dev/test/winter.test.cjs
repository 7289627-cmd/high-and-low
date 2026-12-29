// The winter knockouts live in winter.js, which comes after the first screen. This checks both sides of that: without the file nothing breaks
// (the anvil falls instead), with it all three knockouts are drawn, named and translated. HL_OLD=<an older index.html> also plays them against that version.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const site = path.join(__dirname, fs.existsSync(path.join(__dirname, '../site')) ? '../site' : '../..'); // same rule as quick.js
const read = f => fs.readFileSync(f, 'utf8').replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link [^>]*>/g, '');
const page = read(path.join(site, 'index.html')), winter = fs.readFileSync(path.join(site, 'winter.js'), 'utf8');
const HIT = { snowball: 1.99, icicle: 2.63, snowman: 2.4 }, NEW = Object.keys(HIT); // the second the hit lands, when the phone buzzes

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(w, check, ms = 12000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(40)) if (w.eval(check)) return;
  assert.fail('never happened: ' + check);
}
function hub() {
  const subs = [];
  return () => ({
    channel() {
      const me = [], ch = {
        me, on(type, filter, cb) { me.push([filter.event, cb]); return ch; },
        subscribe(cb) { subs.push(me); setTimeout(() => cb('SUBSCRIBED'), 5); return ch; },
        send(m) {
          for (const o of subs) if (o !== me) for (const [e, cb] of o) if (e === m.event) setTimeout(() => cb({ payload: JSON.parse(JSON.stringify(m.payload)) }), 5);
          return Promise.resolve('ok');
        },
      };
      return ch;
    },
    removeChannel(ch) { const i = subs.indexOf(ch.me); if (i >= 0) subs.splice(i, 1); return Promise.resolve('ok'); },
  });
}
async function open(t, { lang, client = hub(), html = page } = {}) {
  const { window: w } = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/',
    beforeParse(w) {
      w.HL_NO_TRACK = true;
      if (lang) w.localStorage.setItem('hl-language', lang);
      const c = client();
      w.supabase = { createClient: () => c };
    },
  });
  w.errors = [];
  w.addEventListener('error', e => w.errors.push(e.message));
  t.after(() => w.close());
  await until(w, `roomState==='ok'`);
  return w;
}

test('the first download holds none of it, and the file is asked for once a game begins', async t => {
  for (const s of ['x8-', 'homesick', ...NEW.map(k => k + ':(')]) assert.ok(!page.includes(s), 'index.html holds ' + s);
  const w = await open(t), tag = () => w.document.querySelectorAll('script[src^="winter.js?v="]').length;
  await wait(1800);
  assert.equal(tag(), 0, 'asked for on the start screen');
  w.eval('startSolo()');
  assert.equal(tag(), 0, 'asked for at the same moment as the game');
  await wait(5000);
  assert.equal(tag(), 0, 'asked for while the other sounds and the music still load');
  await until(w, `document.querySelectorAll('script[src^="winter.js?v="]').length===1`);
  w.eval('render(true)');
  assert.equal(tag(), 1);
});

test('without the file the anvil falls, with the words of the anvil', async t => {
  const w = await open(t);
  w.eval(`NAME='Omi';startSolo()`);
  for (let i = 0; i < 60; i++) assert.ok(!NEW.includes(w.eval('pickDeath()')), 'a knockout was picked that is not there');
  for (const k of NEW) {
    w.eval(`G.phase='play';G.sub=[];G.players[1].a=0;G.players[1].d='${k}';render(true);showScene(ko('${k}'),G.players[1],'x',CAPTION[ko('${k}')],100,null,7)`);
    assert.ok(w.document.querySelector('.stage .x3-shake'));
    assert.match(w.eval(`cardHTML(G.players[1],1)`), /Flattened/);
  }
  assert.deepEqual(w.errors, []);
});

test('every winter knockout is drawn, named and heard in every language', async t => {
  const langs = ['en', ...fs.readdirSync(path.join(__dirname, '../src/locales')).map(f => f.replace('.json', ''))], seen = {};
  assert.equal(langs.length, 11);
  for (const lang of langs) {
    const w = await open(t, { lang });
    w.eval(winter);
    w.eval(`NAME='Omi';startSolo();G.phase='play';G.sub=[]`);
    for (const k of NEW) {
      const [line, short, word] = JSON.parse(w.eval(`G.players[1].a=0;G.players[1].d='${k}';showScene('${k}',G.players[1],'','',100,G.players[0]);JSON.stringify(
        [uiText('{name} '+CAPTION['${k}'],{name:'Bo'}),uiText(SHORT['${k}']),[...document.querySelectorAll('.stage .x3-word')].pop().textContent+'|'+document.querySelector('.stage').textContent])`));
      assert.ok(line.includes('Bo') && short && w.eval(`cardHTML(G.players[1],1).includes(DEATH_ICON['${k}'])`));
      if (lang !== 'en') for (const [part, text] of [['line', line], ['label', short], ['words', word]]) assert.notEqual(text, seen[k + part], `${lang} ${k} ${part} is still English`);
      else Object.assign(seen, { [k + 'line']: line, [k + 'label']: short, [k + 'words']: word });
      assert.ok(w.eval(`sceneMs('${k}')>=4000&&DEATH_SFX['${k}'].every(x=>SFX.KEYS.concat(SFX.LATER).includes(x[0]))&&hapticImpactAt('${k}')===${HIT[k]}`));
    }
    assert.ok(w.eval(`(()=>{G.players[1].d='';const s=new Set();for(let i=0;i<400;i++)s.add(pickDeath());return ${JSON.stringify(NEW)}.every(k=>s.has(k))})()`), 'never picked');
    assert.deepEqual(w.errors, []);
  }
});

test('every knockout plays with every hat, on the loser and on the winner', async t => {
  const w = await open(t);
  w.eval(winter);
  assert.equal(w.eval('[ACCBOX.length,HAT_NAMES.length,HAT_NEED.length].every(n=>n===ACC.length)'), true, 'a hat misses its box, its name or its number of wins');
  w.eval(`NAME='Omi';startSolo();G.phase='play';G.sub=[]`);
  const bad = JSON.parse(w.eval(`JSON.stringify(DEATHS.flatMap(k=>ACC.map((_,h)=>{try{
    G.players[0].k=h;G.players[1].k=h;G.players[1].a=0;G.players[1].d=k;showScene(k,G.players[1],'','',100,G.players[0]);
    return /undefined|NaN/.test(document.querySelector('.stage').innerHTML)?k+' '+HAT_NAMES[h]:''}catch(e){return k+' '+HAT_NAMES[h]+': '+e.message}})).filter(Boolean))`));
  assert.deepEqual(bad, []);
  assert.deepEqual(w.errors, []);
});

const sides = [['this version without the file', page, false]];
if (process.env.HL_OLD) sides.push(['the older version', read(process.env.HL_OLD), false]);
for (const [name, other] of sides) for (const newHosts of [true, false]) {
  test(`${newHosts ? 'hosting' : 'visiting'}, a winter knockout meets ${name}`, async t => {
    const client = hub(), A = await open(t, { client }), B = await open(t, { client, html: other });
    A.eval(winter);
    const [host, guest] = newHosts ? [A, B] : [B, A];
    host.eval(`NAME='Host';startOnline(true,'ABCD')`);
    guest.eval(`NAME='Guest';startOnline(false,'ABCD')`);
    await until(host, 'G.players.length===2');
    host.eval('hostStart();G.turn=0;publishG()');
    for (const w of [host, guest]) { await until(w, `!!G&&G.phase==='secrets'`); w.eval('lockSecret(5)'); }
    for (const w of [host, guest]) await until(w, `G.phase==='play'&&G.stage==='await'&&document.querySelector('#ov').hidden`);
    host.eval(`pickDeath=()=>'${newHosts ? 'icicle' : 'piano'}';G.q={a:PID,tg:G.players[1].pid,n:5};resolve({hit:true})`); // the host's phone picks the kind
    await until(guest, `!G.players[1].a&&!!document.querySelector('.stage')`);
    const want = newHosts ? /falling anvil/ : /grand piano/;
    assert.match(guest.document.querySelector('#ov').textContent, want);
    if (newHosts) assert.match(host.document.querySelector('#ov').textContent, /patient icicle/);
    for (const w of [host, guest]) await until(w, `G.phase==='over'&&/win/.test(document.querySelector('#ov').textContent)`); // both reach the result
    assert.deepEqual([...host.errors, ...guest.errors], []);
  });
}
