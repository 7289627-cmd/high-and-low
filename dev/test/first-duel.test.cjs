// Picking while the match is being found, and the short way into a phone's very first Play duel. Real waiting times, no speed-ups.
// HL_OTHER=<an older index.html> plays the two-phone duels against that version, hosting once on each side.
const assert=require('node:assert/strict'),fs=require('node:fs'),{test}=require('node:test'),{JSDOM}=require('jsdom');
const strip=f=>fs.readFileSync(f,'utf8').replace(/<script src="[^"]*"><\/script>/g,'').replace(/<link [^>]*>/g,'');
const NOW=strip(__dirname+'/../../index.html'),OTHER=process.env.HL_OTHER?strip(process.env.HL_OTHER):NOW;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Time the PC spent on other programs does not count (as in match.js): how late a 100 ms tick comes, minus this process's own work, so a slow game still counts as slow.
let lost=0;
{const cpu=()=>{const u=process.cpuUsage();return(u.user+u.system)/1000};let t=Date.now(),c=cpu();
  setInterval(()=>{const n=Date.now(),u=cpu(),late=n-t-100-(u-c);if(late>30)lost+=late;t=n;c=u},100).unref()}
const clock=()=>Date.now()-lost;
async function until(f,ms,why){const t=clock();for(;;){const late=clock()-t>=ms;let v;try{v=f()}catch(e){}if(v)return v;assert.ok(!late,why);await wait(25)}}
const open=[];
test.after(()=>{for(const w of open)try{w.eval('leaveGame()')}catch(e){}setTimeout(()=>process.exit(process.exitCode||0),300).unref()});
function world(){
  const hub={},drop=new Set();
  const client=()=>({channel(name){const subs=hub[name]||(hub[name]=[]),me={h:[],name},ch={
      on(t,f,cb){me.h.push([f.event,cb]);return ch},subscribe(cb){subs.push(me);setTimeout(()=>cb&&cb('SUBSCRIBED'),10);return ch},
      send(m){if(!drop.has(name))subs.forEach(o=>o!==me&&o.h.forEach(([e,cb])=>e===m.event&&setTimeout(()=>cb({event:e,payload:JSON.parse(JSON.stringify(m.payload))}),5)));return Promise.resolve('ok')},_me:me};return ch},
    removeChannel(ch){const s=hub[ch._me.name],i=s.indexOf(ch._me);if(i>=0)s.splice(i,1);return Promise.resolve('ok')}});
  const phone=(name,{html=NOW,store={},hooks={}}={})=>{
    const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://x.test/'+name,beforeParse(w){
      const c=client();w.supabase={createClient:()=>c};for(const k in store)w.localStorage.setItem(k,JSON.stringify(store[k]));Object.assign(w,hooks)}}).window;
    w.errs=[];w.addEventListener('error',e=>w.errs.push(e.message));w.$=s=>w.document.querySelector(s);open.push(w);return w};
  return{hub,drop,phone};
}
const PLAYED={'hl-elo-n':3};
test('a brand-new player picks at once and asks first within 8 seconds',async()=>{
  const A=world().phone('new');await wait(300);
  const t=clock(),lost0=lost;A.$('#playBtn').click();
  assert.ok(A.$('#lockBtn'),'the number can be picked right after Play');
  assert.match(A.$('#pickSide').textContent,/Finding a match/);
  const slider=A.$('#secSld'),lock=A.$('#lockBtn');
  await until(()=>A.eval('G&&G.players.length')===2,6000,'no rival');
  assert.ok(slider.isConnected&&lock.isConnected,'the picker was rebuilt while the rival came in');
  for(const k of '42')A.$(`.key[data-k="${k}"]`).click();
  assert.equal(A.$('#secNum').textContent,'42');lock.click();
  await until(()=>A.eval('G.phase')==='play',4000,'did not start');
  assert.equal(A.eval('mySecret.n'),42);
  assert.match(A.$('#ov').textContent,/You go first!/);assert.ok(!A.$('#wheel'));
  await until(()=>A.$('[data-pickdir]')&&A.$('#ov').hidden,4000,'no choice');
  const s=(clock()-t)/1000;console.log('first choice after '+s.toFixed(1)+' s, plus '+((lost-lost0)/1000).toFixed(1)+' s lost to other programs');assert.ok(s<8,'took '+s+' s');
  assert.deepEqual([...A.errs],[]);
});
test('a slow picker is not hurried, and a real person can still take the seat until then',async()=>{
  const W=world(),A=W.phone('slow',{hooks:{HL_TEST_FILL_MS:6000,HL_TEST_BOT_K:1}});await wait(300);A.$('#playBtn').click();const lock=A.$('#lockBtn'),n=A.eval('ui.sec');
  await until(()=>A.eval('G&&G.players.some(p=>p.bot)'),6000,'no rival');
  assert.equal(A.eval('G.phase'),'lobby');assert.equal(A.eval('ui.sec'),n);
  const B=W.phone('late',{html:OTHER});await wait(300);B.$('#playBtn').click();
  await until(()=>A.eval('G.players.length===2&&!G.players.some(p=>p.bot)'),11000,'the real person did not get the seat');
  await until(()=>A.eval('G.phase')==='secrets',4000,'no duel');assert.equal(A.eval('ui.sec'),n);assert.ok(lock.isConnected,'the picker was rebuilt');
  await until(()=>B.$('#lockBtn'),4000,'the other phone cannot pick');lock.click();B.$('#lockBtn').click();
  await until(()=>A.$('#wheel'),4000,'a duel between two people starts with the wheel');assert.equal(String(A.eval('mySecret.n')),n);
});
test('after the first duel the wheel and the usual wait are back',async()=>{
  const A=world().phone('old',{store:PLAYED});await wait(300);const t=Date.now();A.$('#playBtn').click();A.$('#lockBtn').click();
  assert.ok(A.$('#showBtn')&&!A.$('#lockBtn'));A.$('#showBtn').click();assert.match(A.$('.secret-big').textContent,/^\d+$/);
  await until(()=>A.eval('G&&G.players.length')===2,12000,'no rival');assert.ok(Date.now()-t>=6900,'the seat for a real person closed early');
  await until(()=>A.$('#wheel'),12000,'no wheel');assert.equal(A.eval('firstGid'),'');
});
test('leaving while picking goes home and forgets the number',async()=>{
  const A=world().phone('leave');await wait(300);A.$('#playBtn').click();A.$('#lockBtn').click();await wait(200);A.$('#leaveBtn').click();await wait(100);
  assert.equal(A.eval('view'),'home');assert.equal(A.eval('ui.pre'),null);A.$('#playBtn').click();assert.ok(A.$('#lockBtn'),'Play again offers no picker');
});
test('a room that does not answer keeps the picked number',async()=>{
  const W=world(),A=W.phone('retry',{store:PLAYED});await wait(300);A.$('#playBtn').click();A.$('.key[data-k="7"]').click();A.$('#lockBtn').click();await wait(300);
  W.hub['hl-queue-v1'][0].h.forEach(([e,cb])=>cb({event:e,payload:{code:'ZZZZ',n:1,max:100}}));
  await until(()=>A.eval('code')==='ZZZZ',4000,'did not try the room');await until(()=>A.eval('isHost&&!!G'),6000,'opened no room of its own');
  assert.equal(A.eval('ui.pre.n'),7);await until(()=>A.eval('G.phase')==='secrets',12000,'no duel');await until(()=>A.eval('mySecret&&mySecret.n')===7,1000,'number lost');
});
for(const [name,h,g] of [['host',NOW,OTHER],['guest',OTHER,NOW]])test('two real people, this version as '+name+': wheel, one whole duel, both agree',async()=>{
  const W=world(),P=W.phone('p',{html:h,hooks:{HL_TEST_FILL_MS:20000}}),Q=W.phone('q',{html:g,hooks:{HL_TEST_Q_MS:2500}});await wait(300);
  P.$('#playBtn').click();await until(()=>P.eval('isHost&&!!G'),6000,'no room');Q.$('#playBtn').click();
  const sec={p:37,q:52},put=(w,n)=>{for(const k of String(n))w.$(`.key[data-k="${k}"]`).click();w.$('#lockBtn').click()};
  for(const [w,n] of [[P,sec.p],[Q,sec.q]])until(()=>w.$('#lockBtn'),15000,'no picker').then(()=>put(w,n));
  await until(()=>P.eval('G.phase')==='play'&&Q.eval('G&&G.phase')==='play',20000,'did not start');
  assert.equal(P.eval('G.players.filter(p=>p.bot).length'),0);assert.ok(P.$('#wheel')&&Q.$('#wheel'),'both see the wheel');
  assert.equal(P.eval('mySecret.n'),37);assert.equal(Q.eval('mySecret.n'),52);assert.equal(P.eval('G.gid'),Q.eval('G.gid'));assert.equal(P.eval('G.turn'),Q.eval('G.turn'));
  const go=setInterval(()=>{for(const w of [P,Q])try{if(!w.$('#ov').hidden)continue;const b=w.$('.g[data-n]:not(:disabled)')||w.$('#askGo')||w.$('[data-pickdir="h"]');if(b)b.click()}catch(e){}},120);
  try{await until(()=>P.eval('G.phase')==='over'&&Q.eval('G&&G.phase')==='over',150000,'the duel did not end')}finally{clearInterval(go)}
  assert.equal(P.eval('G.win'),Q.eval('G.win'));await wait(300);
  const d=[P,Q].map(w=>w.eval('myElo()')-1000);assert.equal(d[0]+d[1],0,'ratings '+d);assert.ok(d[0]);assert.deepEqual([...P.errs,...Q.errs],[]);
});
