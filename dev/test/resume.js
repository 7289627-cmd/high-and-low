// Resume test: phones lock, switch apps and lose signal. Same jsdom + fake hub harness as leave.js / chaos.js.
// A "silent" phone has its hub traffic muted in both directions (what a locked or offline phone looks like).
// Pass = every scenario ends in a finished game or an explicitly asserted state, with no page errors.
const {JSDOM}=require('jsdom');const act=require('./act.js');const fs=require('fs');
const SITE=fs.existsSync(__dirname+'/../site')?__dirname+'/../site':__dirname+'/../..'; // working copy, or the repo root
const page=f=>fs.readFileSync(f,'utf8').replace(/<script src="[^"]*"><\/script>/g,'').replace(/<link [^>]*>/g,'').replace(/<meta http-equiv[^>]*>/,'');
const html=page(process.env.HL_PAGE||SITE+'/index.html');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const info=m=>console.error('  info: '+m);
const dbg=m=>{if(process.env.RDBG)console.error('    . '+m)};

// One browser: its tabs share storage and Web Locks. close(w) ends a tab the way a killed app does: no goodbye, its locks are freed.
function browser(){
  const d=new Map(),q=[];let held=null;
  const next=()=>{if(held||!q.length)return;const r=held=q.shift(),end=()=>{if(held===r){held=null;next()}};Promise.resolve().then(()=>r.cb({name:r.name})).then(end,end)};
  return{store:{getItem:k=>d.has(k)?d.get(k):null,setItem:(k,v)=>{d.set(k,String(v))},removeItem:k=>{d.delete(k)},get length(){return d.size},key:i=>[...d.keys()][i]},
    locks:w=>({request:(name,cb)=>new Promise(res=>{q.push({name,w,cb:l=>{const p=Promise.resolve(cb(l));p.then(res,res);return p}});next()})}),
    free(w){for(let i=q.length;i--;)if(q[i].w===w)q.splice(i,1);if(held&&held.w===w){held=null;next()}}};
}
function world(){
  const hub={},muted=new Set(),offline=new Set(),chans=[];
  function client(tag){return{
    // the server answers a ping unless this phone's own line is dead
    realtime:{socketAdapter:{getSocket:()=>({ping:cb=>{setTimeout(()=>{if(!offline.has(tag))cb(5)},5);return true}})}},
    channel(name){const subs=hub[name]||(hub[name]=[]);const me={handlers:[],name,tag,cb:null};chans.push(me);
      const ch={on(t,f,cb){me.handlers.push({event:f.event,cb});return ch},
        subscribe(cb){me.cb=cb;subs.push(me);setTimeout(()=>cb&&cb('SUBSCRIBED'),10);return ch},
        send(m){if(muted.has(tag))return Promise.resolve('ok');subs.forEach(o=>{if(o===me||muted.has(o.tag))return;o.handlers.forEach(h=>{if(h.event===m.event)setTimeout(()=>{if(!muted.has(o.tag))h.cb({event:m.event,payload:JSON.parse(JSON.stringify(m.payload))})},5)})});return Promise.resolve('ok')},_me:me};return ch},
    removeChannel(ch){const subs=hub[ch._me.name];const i=subs.indexOf(ch._me);if(i>=0)subs.splice(i,1);return Promise.resolve('ok')}}}
  const W={hub,muted,
    empty(){for(const k in hub)delete hub[k];chans.length=0}, // the phones so far can no longer be heard
    mute:t=>muted.add(t),unmute:t=>muted.delete(t),
    // airplane mode: nothing gets through, but the app is not told yet
    offline:t=>{muted.add(t);offline.add(t)},
    close(w){muted.add(w.tag);if(w.browser)w.browser.free(w);w.close()},
    subs:(tag)=>Object.values(hub).reduce((n,s)=>n+s.filter(m=>m.tag===tag).length,0),
    // the socket dies without a goodbye (tunnel, lock screen): the app only learns through the status callback
    kill:(tag)=>{chans.filter(m=>m.tag===tag).forEach(m=>{const s=hub[m.name],i=s.indexOf(m);if(i>=0){s.splice(i,1);if(m.cb)m.cb('CLOSED')}})},
    phone(tag,hooks,br,pg){
      const locks={n:0,active:0};
      const dom=new JSDOM(pg||html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://x.test/'+tag+Math.random().toString(36).slice(2,6),
        beforeParse(w){const fc=client(tag);w.supabase={createClient:()=>fc};w.HL_CONFIG={url:'x',key:'y'};
          w.events=[];w.fetch=(u,o)=>{if(o&&o.body)w.events.push(JSON.parse(o.body));return Promise.resolve({})}; // play stats stay here
          if(br){Object.defineProperty(w,'localStorage',{value:br.store});Object.defineProperty(w.navigator,'locks',{value:br.locks(w)})}
          w.HL_TEST_TIMER_MS=1200;w.HL_TEST_WD_MS=3000;Object.assign(w,hooks||{});
          w._vis='visible';Object.defineProperty(w.document,'visibilityState',{get:()=>w._vis,configurable:true});
          Object.defineProperty(w.navigator,'wakeLock',{configurable:true,value:{request:()=>{
            const ls=[];const l={released:false,addEventListener:(e,f)=>ls.push(f),release(){if(!l.released){l.released=true;locks.active--;ls.forEach(f=>f())}return Promise.resolve()}};
            locks.n++;locks.active++;return Promise.resolve(l)}}});
        }});
      const w=dom.window;w.errs=[];w.addEventListener('error',e=>w.errs.push(e.message));w.$=q=>w.document.querySelector(q);w.tag=tag;w.locks=locks;w.browser=br;
      w.setVis=v=>{w._vis=v;w.document.dispatchEvent(new w.Event('visibilitychange'))};
      return w;
    }};
  return W;
}
const type=(P,id,v)=>{P.$(id).value=v;P.$(id).dispatchEvent(new P.Event('input'))};
async function hostRoom(W,hooks){const A=W.phone('A',hooks);await wait(300);type(A,'#nameIn','Host');A.$('#hostBtn').click();await wait(250);return A}
async function joinRoom(P,name,code){type(P,'#nameIn',name);type(P,'#codeIn',code);P.$('#joinBtn').click();await wait(400)}
const lockNum=(P,n)=>{for(const k of String(n))P.$('.key[data-k="'+k+'"]').click();P.$('#lockBtn').click()};
// 3 friends in a room, max 100, secrets locked, game in play
async function friends(W,hooks){
  dbg('friends');const A=await hostRoom(W,hooks),code=A.$('.code').textContent;dbg('hosted');
  const B=W.phone('B',hooks),C=W.phone('C',hooks);await wait(300);
  await joinRoom(B,'Bee',code);await joinRoom(C,'Cee',code);
  for(let i=0;i<50&&A.eval('G.players.length')!==3;i++)await wait(100);
  if(A.eval('G.players.length')!==3)throw new Error('lobby did not fill');
  A.$('[data-max="100"]').click();await wait(100);A.$('#startBtn').click();await wait(500);
  for(const P of [A,B,C])for(let i=0;i<60&&!P.$('#lockBtn');i++)await wait(100);
  const sec={A:41,B:57,C:63};lockNum(A,41);lockNum(B,57);lockNum(C,63);
  for(let i=0;i<60&&A.eval('G.phase')!=='play';i++)await wait(100);
  if(A.eval('G.phase')!=='play')throw new Error('game did not start');
  dbg('started');return {A,B,C,code,sec};
}
// a rated duel between two phones, both numbers locked, in play. P hosts, Q joins.
const RATED={HL_TEST_Q_MS:300,HL_TEST_FILL_MS:1400,HL_TEST_QJOIN_MS:1500,HL_TEST_GONE_MS:60000,HL_TEST_HOSTLOST_MS:60000};
// A PC that stalls for seconds at the wrong moment can still split them, so set up again then: match.js and quick.js are the tests for finding each other.
async function duel(W,o){
  for(let n=1;;n++)try{return await pairUp(W,o||{})}catch(e){if(n===3)throw e;info('setting the duel up again: '+e.message);W.empty()}
}
async function pairUp(W,o){
  const bP=browser(),bQ=browser(),h=Object.assign({},RATED,o.hooks);
  // Q starts once P's room is open, listens longer and gets longer to join, and P waits 20 s before a bot takes the seat. So a PC that stalls for seconds still pairs them.
  const P=W.phone('P',Object.assign({},h,{HL_TEST_FILL_MS:8000}),bP,o.pageP),Q=W.phone('Q',Object.assign({},h,{HL_TEST_Q_MS:1200,HL_TEST_QJOIN_MS:3000}),bQ,o.pageQ);await wait(400);
  P.$('#playBtn').click();for(let i=0;i<50&&!P.eval('!!G&&isHost');i++)await wait(100);
  Q.$('#playBtn').click();
  for(let i=0;i<150&&js(P,'G?G.players.filter(p=>!p.bot).length:0')!==2;i++)await wait(100);
  if(js(P,'G.players.filter(p=>!p.bot).length')!==2)throw new Error('duel did not pair two humans');
  for(const X of [P,Q])for(let i=0;i<60&&!X.$('#lockBtn');i++)await wait(100);
  lockNum(P,37);lockNum(Q,52);
  for(let i=0;i<150&&![P,Q].every(X=>X.eval('!!G&&G.phase==="play"&&G.stage!=="wheel"'));i++)await wait(100);
  if(Q.eval('G&&G.phase')!=='play')throw new Error('duel did not start');
  if(!P.eval('isHost')||Q.eval('isHost'))throw new Error('P should host');
  return {P,Q,bP,bQ,NP:P.eval('NAME'),NQ:Q.eval('NAME')};
}
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(f())return true;await wait(50)}return !!f()};
// two phones play a duel to the end: same winner on both, a result on both, and ratings that match it
async function playOut(P,Q){
  if(!await drive([P,Q],()=>[P,Q].every(X=>X.eval('!!G&&G.phase')==='over'),240000))return 'the duel never finished '+P.eval('JSON.stringify([G.phase,G.stage,G.seq,G.q])');
  if(!await until(()=>P.$('.elo-res')&&Q.$('.elo-res'),4000))return 'a phone shows no result';
  const r=[P,Q].map(X=>X.eval('myElo()')-1000),won=P.eval('G.win')===P.eval('PID');
  if(P.eval('G.win')!==Q.eval('G.win')||r[won?0:1]!==20||r[won?1:0]!==-20)return 'ratings do not match the result: '+r+', host won '+won;
  info('host '+(won?'won':'lost')+', ratings '+r+', turns '+P.eval('G.turnNo'));
  const e=errsOf([P,Q]);return e.length?'page errors '+JSON.stringify(e):null;
}
async function drive(phones,pred,ms,each){
  const t0=Date.now();
  while(Date.now()-t0<ms){for(const P of phones)if(!W_muted(P))act(P);if(each)each();await wait(100);if(pred())return true}
  return pred();
}
let curW=null;const W_muted=P=>curW&&curW.muted.has(P.tag);
const js=(P,s)=>JSON.parse(P.eval('JSON.stringify('+s+')'));
const errsOf=ps=>ps.map(P=>[...new Set(P.errs)]).filter(e=>e.length);

const results=[];
const PART=/^(\d+)\/(\d+)$/.exec(process.argv[2]||'');let seen=0; // `resume.js 2/4` runs the 2nd of 4 parts, `resume.js '(d2)'` one scenario
async function scenario(name,fn){
  if(PART?seen++%PART[2]!==PART[1]-1:process.argv[2]&&!name.includes(process.argv[2]))return;
  console.error('scenario '+name);
  curW=world();let r;const t00=Date.now();
  try{r=await fn(curW)}catch(e){r='threw '+(e&&e.stack||e).toString().slice(0,300)}
  console.error('  ('+Math.round((Date.now()-t00)/1000)+'s)');results.push([name,r||null]);
}

(async()=>{
  // (a) a joiner is silent for 8 s (under the 10 s peer timeout) and a second time for 14 s (past it on both sides), then returns
  for(const [tag,silentMs] of [['a1',8000],['a2',14000]])await scenario('('+tag+') joiner silent '+silentMs/1000+'s then back',async W=>{
    const {A,B,C,sec}=await friends(W,{HL_TEST_HOSTLOST_MS:40000});
    await drive([A,B,C],()=>A.eval('G.seq')>=2,15000);
    const bef=js(B,'mySecret');if(!bef||bef.n!==sec.B)return 'B has no secret before';
    const gid=A.eval('G.gid');
    dbg('muting');W.mute('B');const t0=Date.now();
    await drive([A,B,C],()=>Date.now()-t0>silentMs,silentMs+2000);
    const mid=js(A,'G.players.map(p=>[p.name,p.bot,p.a])');
    if(mid.find(p=>p[0]==='Bee')[1]!==0)return 'host replaced B after only '+silentMs/1000+'s';
    W.unmute('B');B.setVis('visible');
    for(let i=0;i<60&&!B.eval('!!G&&!!mySecret');i++)await wait(100);   // the host's next heartbeat (3 s) brings the game back
    if(B.eval('view')!=='game')return 'B left the game (view '+B.eval('view')+')';
    const aft=js(B,'mySecret');if(!aft||aft.n!==sec.B||aft.gid!==gid)return 'B lost its secret '+JSON.stringify(aft);
    const me=js(B,'(G&&byPid(PID))||null');if(!me||me.bot||!me.a)return 'B seat changed '+JSON.stringify(me);
    if(js(A,'G.players.filter(p=>p.name==="Bee").length')!==1)return 'duplicate Bee seat';
    const s0=A.eval('G.seq');
    const over=await drive([A,B,C],()=>A.eval('G.phase')==='over'||(tag==='a2'&&A.eval('G.seq')>=s0+3),90000);
    if(!over)return 'game never finished '+A.eval('JSON.stringify([G.phase,G.stage,G.seq,G.turn,G.sub,G.q])');
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (b1) a joiner is silent but its page keeps running for longer than the takeover time: replaced by a hidden easy bot
  await scenario('(b1) joiner silent past takeover, page alive, then back',async W=>{
    const {A,B,C}=await friends(W,{HL_TEST_GONE_MS:12000,HL_TEST_HOSTLOST_MS:60000});
    await drive([A,B,C],()=>A.eval('G.seq')>=2,15000);
    W.mute('B');const t0=Date.now();
    await drive([A,B,C],()=>js(A,'G.players.find(p=>p.name==="Bee").bot')===1,40000);
    const rep=js(A,'G.players.find(p=>p.name==="Bee")');
    if(rep.bot!==1||rep.hb!==1||rep.ez!==1)return 'B was not replaced by an easy bot '+JSON.stringify(rep);
    info('B replaced after '+Math.round((Date.now()-t0)/1000)+'s (test GONE=12s, real 90s)');
    W.unmute('B');B.setVis('visible');await wait(2500);
    // what does the returning phone show?
    const st=js(B,'({view,hasG:!!G,me:G&&byPid(PID)&&{bot:byPid(PID).bot,a:byPid(PID).a},canAct:canAct(),txt:document.querySelector("#app").textContent.slice(0,200)})');
    info('B after return: '+JSON.stringify(st));
    if(st.view==='home')info('B went home');
    else if(!/watching/i.test(st.txt))return 'returning replaced player is on a dead screen (own card, no controls, no hint): '+JSON.stringify(st);
    if(B.$('[data-pickdir]')||B.$('.g[data-n]'))return 'replaced player can still act';
    const s0=A.eval('G.seq');
    const moved=await drive([A,C],()=>A.eval('G.phase')==='over'||A.eval('G.seq')>=s0+3,60000);
    if(!moved)return 'game stopped moving after takeover';
    // the bot kept B's pid: if it wins, B must not be credited (coins, "You win!"). Force that ending on the host.
    A.eval('G.phase="over";G.win='+JSON.stringify(B.eval('PID'))+';G.en++;publishG()');
    await wait(2500);
    if(B.eval('G.phase')!=='over')return 'test setup: B did not see the end';
    if((B.eval('LS.get(LSK("hl-wins"))')|0)>0)return 'replaced player was credited a win (coins)';
    if(/You win/i.test(B.$('#app').textContent+(B.$('.ov')?B.$('.ov').textContent:'')))return 'replaced player told "You win!"';
    if(B.$('.ov'))return 'replaced player got a winner sheet';
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (b2) the phone was frozen (iOS) for longer than the host-lost time: on return it must hear the host before giving up
  await scenario('(b2) frozen phone back after host-lost time',async W=>{
    const {A,B,C}=await friends(W,{HL_TEST_HOSTLOST_MS:30000});
    await drive([A,B,C],()=>A.eval('G.seq')>=1,10000);
    W.mute('B');await wait(12000);   // past the 10 s peer sweep: B's peer list is empty
    // JS was frozen: B's own clock says the host was last seen long ago
    B.eval('hostSeenAt=Date.now()-45000');
    W.unmute('B');B.setVis('visible');await wait(1500);
    for(let i=0;i<60&&B.eval('view')==='game'&&!B.eval('!!G&&!!byPid(PID)');i++)await wait(100);
    if(B.eval('view')!=='game')return 'frozen phone declared the host lost the moment it woke ('+B.eval('JSON.stringify(ui.homeErr||"")')+')';
    if(!B.eval('!!G&&!!byPid(PID)'))return 'B did not get its seat back';
    const s0=A.eval('G.seq');
    const moved=await drive([A,B,C],()=>A.eval('G.phase')==='over'||A.eval('G.seq')>=s0+3,60000);
    if(!moved)return 'game stopped moving';
    if(js(B,'G.players.find(p=>p.pid===PID).bot')!==0)return 'B was replaced';
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (c) the HOST is silent for 8 s, then returns: no duplicated turns
  await scenario('(c) host silent 8s then back',async W=>{
    const {A,B,C}=await friends(W,{HL_TEST_HOSTLOST_MS:40000});
    await drive([A,B,C],()=>A.eval('G.seq')>=2,15000);
    const seen=[];let bad=null,last={seq:-1,tn:-1};
    const watch=()=>{try{const g=js(A,'({gid:G.gid,seq:G.seq,tn:G.turnNo,turn:G.turn,en:G.en,ph:G.phase})');
      if(g.seq<last.seq&&g.tn<=last.tn)bad='host seq went backwards '+JSON.stringify([last,g]);
      if(g.tn<last.tn)bad='turnNo went backwards '+JSON.stringify([last,g]);
      const k=g.tn;const prev=seen[k];if(prev!==undefined&&prev!==g.turn)bad='turnNo '+k+' held two different turns';seen[k]=g.turn;
      if(g.tn>last.tn&&g.tn>last.tn+1)bad='turnNo skipped '+JSON.stringify([last,g]);
      last={seq:g.seq,tn:g.tn}}catch(e){}};
    last=js(A,'({seq:G.seq,tn:G.turnNo})');W.mute('A');const t0=Date.now();
    await drive([A,B,C],()=>Date.now()-t0>8000,10000,watch);
    W.unmute('A');A.setVis('visible');
    const over=await drive([A,B,C],()=>A.eval('G.phase')==='over',90000,watch);
    if(!over)return 'game never finished '+A.eval('JSON.stringify([G.phase,G.stage,G.seq,G.turn,G.sub,G.q])');
    if(bad)return bad;
    for(const P of [B,C])if(P.eval('view')!=='game'&&P.eval('view')!=='home')return 'odd view';
    if(js(A,'G.players.filter(p=>p.bot).length')!==0)return 'a player was replaced by a bot during a short host blip';
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d0) a duel that freezes at any question fails here. The store builds only run the quick check, so it must play one whole duel.
  await scenario('(d0) rated duel: two phones play to the end',async W=>{const {P,Q}=await duel(W);return playOut(P,Q)});

  // (d) rated Play duel, the human opponent disappears for good: the one that stays wins and is rated exactly once. More of this on a fast clock in rated-rules.test.cjs.
  await scenario('(d1) rated duel: joiner vanishes, host wins',async W=>{
    const {P,Q}=await duel(W,{hooks:{HL_TEST_GONE_MS:15000,HL_TEST_HOSTLOST_MS:8000}});
    const n0=P.eval('LS.get(LSK("hl-elo-n"))|0'),e0=P.eval('myElo()');
    W.mute('Q');   // Q never comes back
    const qPid=Q.eval('PID');
    const over=await drive([P],()=>P.eval('G.phase')==='over',40000);
    if(!over)return 'host could not finish the duel '+P.eval('JSON.stringify([G.phase,G.stage,G.seq,G.turn,G.q,G.players.map(p=>[p.name,p.bot,p.a])])');
    await wait(1500);
    const opp=js(P,'G.players.find(p=>p.pid!==PID)');
    if(opp.bot)return 'a computer player took the seat '+JSON.stringify(opp);
    const n1=P.eval('LS.get(LSK("hl-elo-n"))|0'),e1=P.eval('myElo()'),won=P.eval('G.win')===P.eval('PID');
    if(n1!==n0+1)return 'rating applied '+(n1-n0)+' times, expected once';
    if(!won||e1<=e0)return 'the host who stayed did not win: '+won+' '+e0+'->'+e1;
    // more ticks must not apply it again
    for(let i=0;i<8;i++){P.eval('schedule()');await wait(250)}
    if((P.eval('LS.get(LSK("hl-elo-n"))|0'))!==n1)return 'rating applied again after the result';
    // leaving after the game is over costs nothing more
    await P.eval('leaveGame()');await wait(300);
    if((P.eval('LS.get(LSK("hl-elo-n"))|0'))!==n1||P.eval('myElo()')!==e1)return 'leaving after the result changed the rating again';
    info('host won: '+e0+' -> '+e1+', applied once');
    const e=errsOf([P,Q]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d2) the other way round: the HOST vanishes. The game lives on the host phone, but the joiner who stays wins all the same.
  await scenario('(d2) rated duel: host vanishes, joiner wins',async W=>{
    const {P,Q,bQ}=await duel(W,{hooks:{HL_TEST_GONE_MS:30000,HL_TEST_HOSTLOST_MS:8000}});
    const e0=Q.eval('myElo()');
    W.mute('P');
    // within the 10 s peer timeout the stake dialog still shows (host may be fine); after it, G is null
    await wait(16000);
    if(Q.eval('eloAtStake()')!==0)return 'stake still shown after host went silent';
    const hostName=P.eval('NAME'),txt=Q.$('#app').textContent;
    if(/Finding a match/.test(txt)||!txt.includes(hostName+' lost connection')||!txt.includes('Waiting for '+hostName))return 'joiner is not told who dropped: '+txt.slice(0,120);
    // closing or reloading here is not a dodge: the next start takes nothing
    const saved=browser();for(let i=0;i<bQ.store.length;i++){const k=bQ.store.key(i);saved.store.setItem(k,bQ.store.getItem(k))}
    const R=W.phone('R',RATED,saved);await wait(500);
    if(R.eval('myElo()')!==e0||R.eval('LS.get(LSK("hl-elo-n"))|0')!==0)return 'reloading while the host is gone cost rating '+e0+'->'+R.eval('myElo()');
    if(!await until(()=>Q.$('.elo-res.up'),30000))return 'the joiner who stayed sees no win';
    await wait(3000);
    if(Q.eval('myElo()')<=e0||Q.eval('LS.get(LSK("hl-elo-n"))|0')!==1)return 'the joiner who stayed was not paid once: '+e0+'->'+Q.eval('myElo()');
    const e=errsOf([P,Q]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d3) the opponent has vanished but is not replaced yet (10 s .. takeover time): leaving must not cost rating
  await scenario('(d3) rated duel: opponent gone, host leaves before takeover',async W=>{
    const {P,Q}=await duel(W);
    const e0=P.eval('myElo()');
    W.mute('Q');await wait(16000);
    if(P.eval('G.players.some(p=>p.bot&&p.hb)'))return 'test setup: opponent already replaced';
    const stake=P.eval('eloAtStake()');
    P.$('#leaveBtn').click();await wait(300);
    if(P.$('.stake'))return 'rating warning appeared after the opponent vanished';
    P.$('#quitBtn')?.click();
    await wait(800);
    if(P.eval('view')!=='home')return 'host did not get home';
    const e1=P.eval('myElo()');
    if(stake>0||e1<e0)return 'host lost '+(e0-e1)+' rating (stake shown '+stake+') for leaving a duel whose opponent had vanished';
    return null;
  });

  // (d4) the player's own line is dead: the host only looks gone, so closing the app still costs the loss
  await scenario('(d4) rated duel: joiner goes offline and closes the app',async W=>{
    const {Q,bQ,NP}=await duel(W);
    const e0=Q.eval('myElo()'),stake=Q.eval('eloAtStake()');if(!(stake>0))return 'no stake in a live duel';
    W.offline('Q');
    if(!await until(()=>Q.eval('oppAway()'),30000))return 'test setup: Q still hears the host';
    await wait(6500);
    if(Q.$('#app').textContent.includes(NP+' lost connection'))return 'the offline phone blames the other player';
    W.close(Q);const R=W.phone('R',{...RATED,HLNative:{}},bQ); // the app: only it sends play stats
    if(!await until(()=>R.eval('myElo()')===e0-stake,1500))return 'going offline and closing dodged the loss: '+e0+'->'+R.eval('myElo()')+', stake '+stake;
    const st=JSON.stringify(R.events.filter(e=>e.ev==='rated').map(e=>[e.props.won,e.props.elo,e.props.m]));
    if(st!=='[[0,1000,"s"]]')return 'play stats of this loss should be rounded and name the mode: '+st;
    return null;
  });

  // (d5) the host drops for a moment and returns: the duel goes on, and quitting it costs rating again
  await scenario('(d5) rated duel: host comes back, then the joiner quits',async W=>{
    const {P,Q,bQ,NP}=await duel(W);
    const e0=Q.eval('myElo()'),stake=Q.eval('eloAtStake()');
    W.mute('P');
    if(!await until(()=>Q.$('#app').textContent.includes(NP+' lost connection'),30000))return 'joiner is not told who dropped';
    W.unmute('P');
    if(!await until(()=>Q.eval('!!G&&G.phase==="play"&&!oppAway()'),5000))return 'the duel did not come back';
    if(/lost connection/.test(Q.$('#app').textContent))return 'still says the host dropped';
    W.close(Q);const R=W.phone('R',RATED,bQ);
    if(!await until(()=>R.eval('myElo()')===e0-stake,1500))return 'quitting a live duel cost nothing: '+e0+'->'+R.eval('myElo()');
    const e=errsOf([P]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d6) a second tab on the same browser while the duel goes on: nothing is taken, and the win still counts
  await scenario('(d6) rated duel: a second tab opens, then the first tab wins',async W=>{
    const {P,Q,bQ}=await duel(W);
    const e0=Q.eval('myElo()');
    const T=W.phone('T',RATED,bQ);await wait(1000);
    if(T.eval('myElo()')!==e0)return 'opening a second tab cost rating '+e0+'->'+T.eval('myElo()');
    P.eval('G.phase="over";G.win='+JSON.stringify(Q.eval('PID'))+';G.en++;publishG()');
    if(!await until(()=>Q.eval('G&&G.phase')==='over',3000))return 'test setup: Q did not see the end';
    await wait(500);
    if(!(Q.eval('myElo()')>e0))return 'the win did not raise the rating '+e0+'->'+Q.eval('myElo()');
    const won=Q.eval('myElo()');W.close(Q);await wait(500);
    if(T.eval('myElo()')!==won)return 'closing the finished duel changed the rating';
    const e=errsOf([P,T]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d7) a second tab is no way out either: closing the first one costs the loss, even after a search in the second
  await scenario('(d7) rated duel: a second tab opens, then the first tab is closed',async W=>{
    const {Q,bQ}=await duel(W);
    const e0=Q.eval('myElo()'),stake=Q.eval('eloAtStake()');
    const T=W.phone('T',RATED,bQ);await wait(500);
    T.$('#playBtn').click();await wait(400);T.$('#leaveBtn').click();
    if(!bQ.store.getItem('hl-pend'))return 'the second tab threw away the loss saved by the first';
    await wait(400);
    if(T.eval('myElo()')!==e0)return 'the second tab took the loss early';
    W.close(Q);
    if(!await until(()=>T.eval('myElo()')===e0-stake,1500))return 'closing the duel with a second tab open dodged the loss: '+e0+'->'+T.eval('myElo()');
    const R=W.phone('R',RATED,bQ);await wait(800);
    if(R.eval('myElo()')!==e0-stake)return 'the loss was taken twice';
    // a tab that was open all along must not write its own next duel over a loss that is still owed
    bQ.store.setItem('hl-pend',JSON.stringify({gid:'closed',stake:7,at:1}));
    T.$('#playBtn').click();
    if(!await until(()=>T.$('#lockBtn'),14000))return 'test setup: the second tab found no duel';
    T.$('#lockBtn').click();
    if(!await until(()=>T.eval('!!G&&G.phase==="play"'),19000))return 'test setup: the second duel did not start'; // the number is picked during the search now, so this wait holds the search too
    await wait(500);
    if(T.eval('myElo()')!==e0-stake-7)return 'the next duel wiped a loss that was still owed';
    if(T.eval('LS.get("hl-pend").gid')!==T.eval('G.gid'))return 'the next duel left no note of its own';
    const e=errsOf([T,R]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d10) phones on two versions play a duel to the end, then one where the host quits. Needs the other version's page: HL_OLD_PAGE=<index.html>
  if(process.env.HL_OLD_PAGE)for(const oldHosts of [true,false])await scenario('(d10) rated duel: '+(oldHosts?'old version hosts, new joins':'new version hosts, old joins'),async W=>{
    const old=page(process.env.HL_OLD_PAGE),pages=oldHosts?{pageP:old}:{pageQ:old};
    if(old===html)return 'both pages are the same version';
    const {P,Q}=await duel(W,pages);
    const bad=await playOut(P,Q);if(bad)return bad;
    const V=world(),d=await duel(V,pages);
    d.P.$('#leaveBtn').click();d.P.$('#quitBtn').click();
    if(!await until(()=>d.Q.eval('myElo()')===1020&&d.P.eval('myElo()')===980,4000))return 'ratings after the host quit: '+[d.P,d.Q].map(X=>X.eval('myElo()'));
    const e=errsOf([d.P,d.Q]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d8) the host moves on first: the joiner keeps the result, and its own buttons still work long after
  for(const btn of ['#againBtn','#ovX'])await scenario('(d8) rated duel: host taps '+btn+' first',async W=>{
    const {P,Q}=await duel(W);
    P.eval('G.phase="over";G.win=PID;G.en++;publishG()');
    for(const X of [P,Q])if(!await until(()=>X.$('#againBtn')&&X.$('.elo-res'),4000))return 'no result sheet on '+X.tag;
    const gid=Q.eval('G.gid'),elo=Q.eval('myElo()'),sheet=Q.$('#ov .sheet');
    P.$(btn).click();
    await wait(14000); // past the goodbye and past the time a silent phone is dropped from the room
    if(Q.eval('view')!=='game'||Q.$('#ov .sheet')!==sheet)return 'the joiner lost the result sheet';
    if(Q.eval('G&&G.gid')!==gid)return 'the joiner lost the finished game';
    if(Q.eval('myElo()')!==elo)return 'the rating changed afterwards';
    await P.eval('leaveGame()');
    Q.$(btn).click();
    if(btn==='#ovX'){if(!await until(()=>Q.eval('view')==='home',2000))return 'X did not go home'}
    else if(!await until(()=>Q.eval('!!G&&G.pub===1&&G.phase==="secrets"&&G.gid')&&Q.eval('G.gid')!==gid,12000))return 'Play again found no new duel';
    if(Q.eval('myElo()')!==elo)return 'moving on changed the rating';
    const e=errsOf([P,Q]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (d9) the host quits: the joiner who stayed is paid once and sees the result, with the hat it just won
  await scenario('(d9) rated duel: host quits, joiner wins',async W=>{
    const {P,Q}=await duel(W);
    Q.eval('LS.set(LSK("hl-wins"),HAT_NEED[7]-1)'); // one win short of a hat
    const n=k=>Q.eval('LS.get(LSK("'+k+'"))|0'),e0=Q.eval('myElo()'),w0=n('hl-wins'),c0=n('hl-coins'),pE=P.eval('myElo()');
    P.$('#leaveBtn').click();P.$('#quitBtn').click();
    if(!await until(()=>Q.$('#againBtn'),4000))return 'the winner sees no result';
    const txt=Q.$('#ov').textContent;
    if(!/You win!/.test(txt)||!Q.$('.elo-res.up')||!Q.$('.pw-won'))return 'the result misses the win, the rating or the coins: '+txt;
    if(!txt.includes('New hat: '+Q.eval('hatName(7)')))return 'the new hat is not announced: '+txt;
    await wait(13000);
    if(!(Q.eval('myElo()')>e0)||n('hl-elo-n')!==1)return 'rating '+e0+'->'+Q.eval('myElo()')+' in '+n('hl-elo-n')+' games';
    if(n('hl-wins')!==w0+1)return 'wins '+w0+'->'+n('hl-wins')+', expected one more';
    if(n('hl-coins')!==c0+10)return 'coins '+c0+'->'+n('hl-coins')+', expected 10 more: 5 for the win, 5 for the first game of the day';
    if(!(P.eval('myElo()')<pE))return 'the host quit for free';
    Q.$('#ovX').click();
    if(!await until(()=>Q.eval('view')==='home',2000))return 'X did not go home';
    if(n('hl-wins')!==w0+1||n('hl-coins')!==c0+10||n('hl-elo-n')!==1)return 'going home paid again';
    const e=errsOf([P,Q]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (e) the same phone joins twice quickly: one seat, one channel, no leaked heartbeat
  await scenario('(e) double join',async W=>{
    const A=await hostRoom(W,{}),code=A.$('.code').textContent;
    const B=W.phone('B',{});await wait(300);
    type(B,'#nameIn','Bee');type(B,'#codeIn',code);
    B.$('#joinBtn').click();
    B.eval('startOnline(false,"'+code+'")');B.eval('startOnline(false,"'+code+'")');   // a second tap / reconnect race
    await wait(1500);
    if(A.eval('G.players.length')!==2)return 'expected 2 seats, got '+A.eval('G.players.map(p=>p.name).join()');
    if(W.subs('B')!==1)return 'B holds '+W.subs('B')+' channels (leaked connection from the double join)';
    A.$('[data-max="100"]').click();await wait(100);A.$('#startBtn').click();await wait(500);
    lockNum(A,41);lockNum(B,57);
    for(let i=0;i<60&&A.eval('G.phase')!=='play';i++)await wait(100);
    if(A.eval('G.phase')!=='play')return 'game did not start';
    const s0=A.eval('G.seq');
    const moved=await drive([A,B],()=>A.eval('G.phase')==='over'||A.eval('G.seq')>=s0+3,60000);
    if(!moved)return 'game stopped moving';
    if(A.eval('G.players.length')!==2)return 'extra seat appeared';
    const e=errsOf([A,B]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (f) hidden -> visible reconnects when the channel died while hidden; the screen lock is dropped and taken again
  await scenario('(f) visibility reconnect + wake lock',async W=>{
    const {A,B,C}=await friends(W,{HL_TEST_HOSTLOST_MS:40000});
    await wait(500);
    if(B.locks.active!==1)return 'wake lock not held in game ('+B.locks.active+')';
    // hidden: the OS drops the lock, then the socket dies
    B.setVis('hidden');await wait(200);
    W.kill('B');await wait(300);
    if(B.eval('R.connected()'))return 'test setup: channel still connected';
    const n0=B.locks.n;
    B.setVis('visible');
    let ok=false;for(let i=0;i<30&&!ok;i++){await wait(100);ok=B.eval('R.connected()')}
    if(!ok)return 'no reconnect after hidden->visible';
    if(W.subs('B')!==1)return 'B holds '+W.subs('B')+' channels after reconnect';
    if(B.locks.active!==1||B.locks.n!==n0+1)return 'wake lock not taken again after returning (active '+B.locks.active+', requests '+(B.locks.n-n0)+')';
    // the room still works after the reconnect
    const s0=A.eval('G.seq');
    const moved=await drive([A,B,C],()=>A.eval('G.phase')==='over'||A.eval('G.seq')>=s0+3,60000);
    if(!moved)return 'game stopped moving after reconnect';
    // leaving releases the lock, and no timer survives leaveGame
    B.$('#ovClose')&&B.$('#ovClose').click();
    B.$('#leaveBtn').click();B.$('#quitBtn')?.click();await wait(1500);
    if(B.eval('view')!=='home')return 'B did not get home';
    if(B.locks.active!==0)return 'wake lock still held on the home screen';
    const t=B.eval('timers.length');if(t!==0)return t+' later() timers survive leaveGame';
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  // (g) later() timers must not fire after leaveGame, host or joiner, mid-game
  await scenario('(g) no timers after leaveGame',async W=>{
    const {A,B,C}=await friends(W,{HL_TEST_HOSTLOST_MS:40000});
    await drive([A,B,C],()=>A.eval('G.seq')>=2,15000);
    for(const P of [C,A]){P.$('#leaveBtn').click();P.$('#quitBtn')?.click();await wait(80)}
    // everything that was pending must be gone, and nothing may come back
    for(let i=0;i<20;i++){await wait(150);for(const P of [A,C]){if(P.eval('timers.length')!==0&&i>8)return P.tag+' has '+P.eval('timers.length')+' timers pending after leaving'}}
    for(const P of [A,C])if(P.eval('view')!=='home')return P.tag+' not home';
    await wait(4000);
    const e=errsOf([A,B,C]);if(e.length)return 'page errors '+JSON.stringify(e);
    return null;
  });

  const bad=results.filter(r=>r[1]);
  if(!results.length)bad.push(['no scenario matched',process.argv[2]]);
  for(const r of results)console.error((r[1]?'FAIL ':'ok   ')+r[0]+(r[1]?': '+r[1]:''));
  console.log(bad.length?'FAIL resume: '+bad.map(r=>r[0]+' '+r[1]).join(' | '):'PASS resume ('+results.length+' scenarios)');
  process.exit(bad.length?1:0);
})();
