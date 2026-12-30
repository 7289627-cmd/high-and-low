const {JSDOM}=require('jsdom');const fs=require('fs');
const SITE=fs.existsSync(__dirname+'/../site')?__dirname+'/../site':__dirname+'/../..'; // working copy, or the repo root
const raw=fs.readFileSync(SITE+'/index.html','utf8').replace(/<script src="[^"]*"><\/script>/g,'').replace(/<link [^>]*>/g,'');
const hub={};
function makeFakeClient(){
  return {
    channel(name,opts){
      const subs=hub[name]||(hub[name]=[]);
      const me={handlers:[],name};
      const ch={
        on(type,filter,cb){me.handlers.push({event:filter.event,cb});return ch},
        subscribe(cb){subs.push(me);setTimeout(()=>cb&&cb('SUBSCRIBED'),10);return ch},
        send(m){subs.forEach(o=>{if(o===me)return;o.handlers.forEach(h=>{if(h.event===m.event)setTimeout(()=>h.cb({event:m.event,payload:JSON.parse(JSON.stringify(m.payload))}),5)})});return Promise.resolve('ok')},
        _me:me
      };
      return ch;
    },
    removeChannel(ch){const subs=hub[ch._me.name];const i=subs.indexOf(ch._me);if(i>=0)subs.splice(i,1);return Promise.resolve('ok')}
  };
}
const all=[];
function phone(name,online,times){
  const html=online?raw:raw.replace(/<script>window\.HL_CONFIG=[^<]*<\/script>/,'');
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://x.test/'+name,
    beforeParse(w){
      if(online){const fc=makeFakeClient();w.supabase={createClient:()=>fc}}
      w.HL_TEST_Q_MS=300;w.HL_TEST_FILL_MS=900;w.HL_TEST_QJOIN_MS=1500;Object.assign(w,times);if(!online)w.HL_NEED_NET=1;
    }});
  const w=dom.window;w.errs=[];w.addEventListener('error',e=>w.errs.push(e.message));
  w.$=s=>w.document.querySelector(s);all.push(w);return w;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fail=m=>{console.log('FAIL quick play: '+m);process.exit(1)};
const st=P=>JSON.parse(P.eval('JSON.stringify({ph:G&&G.phase,n:G&&G.players.length,bots:G?G.players.filter(p=>p.bot===1&&p.hb===1).length:0,humans:G?G.players.filter(p=>!p.bot).map(p=>p.pid):[],host:isHost,code:code,pub:G&&G.pub})'));
async function until(P,f,ms){const t=Date.now();for(;;){const late=Date.now()-t>=ms;let s;try{s=st(P)}catch(e){s=null}if(s&&f(s))return s;if(late)return null;await wait(100)}}
const started=s=>(s.ph==='secrets'||s.ph==='play')&&s.n===2;
(async()=>{
  // a) one phone alone
  const A=phone('a',true);await wait(400);
  A.$('#playBtn').click();
  const sa=await until(A,started,9000);
  if(!sa)fail('(a) not started in 8s '+A.eval('JSON.stringify([view,mode,G&&G.phase,G&&G.players.length])'));
  if(sa.bots!==1)fail('(a) expected 1 hidden bot, got '+sa.bots);
  if(!/BOT/.test(A.$('#app').textContent))fail('(a) the computer player is not marked BOT');
  if(A.errs.length)fail('(a) page errors '+A.errs.join('|'));
  if(A.eval('LS.get("hl-session")'))fail('(a) public room saved a rejoin session');
  // a2) Back asks first in number picking, then leaves.
  if(A.eval('hlBack()')!==true||!A.$('#quitBtn'))fail('(a2) Back in number picking did not ask');
  else A.$('#quitBtn').click();
  await wait(300);
  if(A.eval('view')!=='home')fail('(a2) Back did not leave number picking');
  for(const k in hub)delete hub[k]; // windows stay open: closing one with work still queued crashes jsdom
  // b) two phones
  // Q starts once P's room is open, listens longer and gets longer to join, and P waits 20 s before a bot takes the seat. So a PC that stalls for seconds still pairs them.
  const P=phone('p',true,{HL_TEST_FILL_MS:8000}),Q=phone('q',true,{HL_TEST_Q_MS:1200,HL_TEST_QJOIN_MS:3000});await wait(400);
  P.$('#playBtn').click();if(!await until(P,s=>s.ph&&s.host,9000))fail('(b) first phone opened no room');
  Q.$('#playBtn').click();
  const sp=await until(P,s=>started(s)&&s.humans.length===2,20000);
  if(!sp)fail('(b) not started with both humans '+JSON.stringify([st(P),(()=>{try{return st(Q)}catch(e){return 'noQ'}})()])+P.errs+Q.errs);
  const sq=await until(Q,s=>s.ph==='secrets'||s.ph==='play',4000);
  if(!sq)fail('(b) second phone not in the game');
  if(!sp.host)fail('(b) first phone is not host');
  if(sq.host||sq.code!==sp.code)fail('(b) not the same room '+sp.code+' vs '+sq.code);
  if(P.errs.length||Q.errs.length)fail('(b) page errors '+P.errs.concat(Q.errs).join('|'));
  P.eval('leaveGame()');Q.eval('leaveGame()');await wait(300);for(const k in hub)delete hub[k];
  // c) rooms not available
  const C=phone('c',false);await wait(400);
  if(C.eval('roomState')==='ok')fail('(c) roomState unexpectedly ok');
  C.$('#playBtn').click();await wait(1500);
  if(C.eval('view')!=='home'||C.eval('!!G'))fail('(c) a game started without a connection');
  if(!C.$('#retryNet'))fail('(c) no offline card');
  if(C.errs.length)fail('(c) page errors '+C.errs.join('|'));
  // d) Back on the home screen: sheet closes first, then it is not handled (the app exits)
  C.$('#infoBtn').click();
  if(C.$('#ov').hidden)fail('(d) info sheet did not open');
  if(C.eval('hlBack()')!==true||!C.$('#ov').hidden)fail('(d) Back did not close the sheet');
  let exited=0;C.HLNative={exit(){exited++}};
  if(C.eval('hlBack()')!==false||exited!==1)fail('(d) Back on home should call HLNative.exit and report not handled');
  if(C.errs.length)fail('(d) page errors '+C.errs.join('|'));
  console.log('PASS quick play');process.exit(0);
})();
