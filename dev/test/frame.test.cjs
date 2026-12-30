/* The web build inside a frame, the way a game website shows it. Real headless Chrome, no other site is contacted.
   One test opens the game on its own page, to show that nothing changed there.
   Run: python3 build.py web && node --test test/frame.test.cjs   (needs npm ci --prefix dev/test and Chrome or Chromium)
   Env: HL_CHROME=<browser file>, HL_SHOT_DIR=<folder> saves a picture of every step. */
const {describe,test,before,after}=require('node:test');const assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),{spawn}=require('child_process');
const {WebSocketServer}=require('ws');
const SITE=fs.existsSync(__dirname+'/../site')?__dirname+'/../site':__dirname+'/../..'; // working copy, or the repo root
const PUBLIC='https://7289627-cmd.github.io/high-and-low/';
const SHOTS=process.env.HL_SHOT_DIR;
const BANNED='https://7289627-cmd.github.io/high-and-low/banned.json'; // our own list of removed players, the one thing the game reads from its website
const SIZES=[[390,700,'touch'],[844,390,'touch'],[907,510],[1280,720]];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const cleanup=[];let sitePort,cdp;

/* ---------- Local servers: the game, the website around it, and a stand-in for the rooms service ---------- */
const TYPES={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',png:'image/png',mp3:'audio/mpeg',woff2:'font/woff2',webmanifest:'application/manifest+json'};
function gameServer(){
  const root=path.resolve(SITE),rooms=new Map();
  const relay=(topic,event,payload,from)=>{for(const o of rooms.get(topic)||[])if(o!==from)o.send(JSON.stringify([null,null,topic,'broadcast',{type:'broadcast',event,payload}]))};
  const srv=http.createServer((q,s)=>{
    if(q.method==='POST'){ // a message sent before the room connection is open
      let t='';q.on('data',d=>t+=d).on('end',()=>{for(const m of JSON.parse(t).messages)relay('realtime:'+m.topic,m.event,m.payload);s.writeHead(202);s.end()});return;
    }
    const name=decodeURIComponent(new URL(q.url,'http://x').pathname).slice(1)||'index.html',file=path.join(root,name);
    if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){s.writeHead(404);return s.end()}
    let body=fs.readFileSync(file);
    // only the address of the rooms service changes, so the page keeps its own rules, library and room code
    if(name==='index.html')body=body.toString('utf8').replace(/(https|wss):\/\/[a-z0-9-]+\.supabase\.co/g,(m,p)=>(p==='wss'?'ws':'http')+'://127.0.0.1:'+srv.address().port);
    s.writeHead(200,{'content-type':TYPES[name.split('.').pop()]||'application/octet-stream'});s.end(body);
  });
  const wss=new WebSocketServer({server:srv});
  wss.on('connection',ws=>{
    ws.on('close',()=>rooms.forEach(r=>r.delete(ws)));
    ws.on('message',(raw,binary)=>{
      if(binary){ // the library packs messages: kind, five lengths, encoding, then join ref, ref, topic, event, meta, JSON
        const [,j,r,t,e,m]=raw;let i=7+j+r;const topic=raw.toString('utf8',i,i+=t),event=raw.toString('utf8',i,i+=e);
        return relay(topic,event,JSON.parse(raw.toString('utf8',i+m)),ws);
      }
      const [join,ref,topic,event]=JSON.parse(raw);
      if(event==='phx_join'){if(!rooms.has(topic))rooms.set(topic,new Set());rooms.get(topic).add(ws)}
      if(event==='phx_leave')rooms.get(topic)?.delete(ws);
      ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response:event==='phx_join'?{postgres_changes:[]}:{}}]));
    });
  });
  return srv;
}
/* A long page with the game in a sandboxed frame. 127.0.0.1 and localhost are two different sites to Chrome. */
const siteServer=()=>http.createServer((q,s)=>{
  const u=new URL(q.url,'http://x');s.writeHead(200,{'content-type':TYPES.html});
  if(u.pathname!=='/play')return s.end('<!doctype html><title>Games</title><h1>All games</h1>');
  s.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Game page</title>
<body style="margin:0;height:4000px;background:#ddd"><div style="height:300px"></div><input id="search" style="position:absolute;top:305px;left:0;height:24px">
<iframe id="game" sandbox="allow-scripts allow-same-origin allow-popups allow-forms" allow="autoplay" style="display:block;border:0;margin-top:40px;width:${+u.searchParams.get('w')}px;height:${+u.searchParams.get('h')}px" src="http://127.0.0.1:${+u.searchParams.get('game')}/index.html"></iframe>`);
});
const listen=(srv,host)=>new Promise(r=>srv.listen(0,host,()=>{cleanup.push(()=>{srv.closeAllConnections();srv.close()});r(srv.address().port)}));

/* ---------- Chrome over its own debugging protocol, so there is no extra package ---------- */
function findChrome(){
  const list=[process.env.HL_CHROME],home=os.homedir();
  for(const d of [home+'/AppData/Local/ms-playwright',home+'/.cache/ms-playwright',home+'/Library/Caches/ms-playwright'])
    if(fs.existsSync(d))for(const v of fs.readdirSync(d).filter(x=>x.startsWith('chromium_headless_shell-')).sort().reverse())
      for(const f of fs.readdirSync(path.join(d,v)))for(const n of ['chrome-headless-shell','chrome-headless-shell.exe','headless_shell'])list.push(path.join(d,v,f,n));
  list.push('/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe');
  return list.find(f=>f&&fs.existsSync(f));
}
async function startChrome(){
  const exe=findChrome();assert.ok(exe,'no Chrome or Chromium found, set HL_CHROME');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hl-frame-'));
  const p=spawn(exe,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update',
    '--mute-audio','--site-per-process','--autoplay-policy=document-user-activation-required','--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost',
    ...(process.platform==='linux'?['--no-sandbox']:[]),'about:blank'],{stdio:['ignore','ignore','pipe'],windowsHide:true});
  const gone=new Promise(r=>p.once('exit',r));
  cleanup.push(async()=>{cdp.send('Browser.close').catch(()=>{});await Promise.race([gone,wait(15000)]);p.kill();await gone;
    for(let i=0;i<40&&fs.existsSync(dir);i++)try{fs.rmSync(dir,{recursive:true,force:true})}catch(e){await wait(500)}}); // Windows holds the files for a while
  const url=await new Promise((res,rej)=>{let t='';p.stderr.on('data',d=>{t+=d;const m=/DevTools listening on (ws:\S+)/.exec(t);if(m)res(m[1])});gone.then(()=>rej(new Error('Chrome stopped: '+t)))});
  const ws=new WebSocket(url),waiting=new Map(),subs=new Set();let id=0;
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const w=waiting.get(m.id);waiting.delete(m.id);m.error?w.rej(new Error(w.method+': '+m.error.message)):w.res(m.result)}else subs.forEach(f=>f(m))};
  cdp={on:f=>subs.add(f),send:(method,params={},sessionId)=>new Promise((res,rej)=>{waiting.set(++id,{res,rej,method});ws.send(JSON.stringify({id,method,params,sessionId}))})};
}

/* Runs inside the game before its own scripts. */
const INIT=noStorage=>`window.HL_TEST_Q_MS=300;window.HL_TEST_FILL_MS=500;window.HL_TEST_QJOIN_MS=800;window.HL_TEST_BOT_K=0.05;
window.__audio=[];for(const n of ['AudioContext','webkitAudioContext']){const C=window[n];if(C)window[n]=class extends C{constructor(...a){super(...a);__audio.push(this)}}}
{const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){__audio.push(this);return play.call(this)}}
window.__sound=()=>__audio.some(a=>a.state?a.state==='running':!a.paused);`+
(noStorage?`for(const n of ['localStorage','sessionStorage','indexedDB','caches'])Object.defineProperty(window,n,{configurable:true,get(){throw new DOMException('Access is denied for this document.','SecurityError')}});
Object.defineProperty(document,'cookie',{get(){throw new DOMException('Access is denied','SecurityError')},set(){throw new DOMException('Access is denied','SecurityError')}});`:'');

const newGame=()=>listen(gameServer(),'127.0.0.1'); // its own rooms, so two tests never meet in Play
/* One visitor with their own browser profile, on the website, with the game in the frame. */
async function visit(game,[w,h,touch],{noStorage=false}={}){
  const {browserContextId}=await cdp.send('Target.createBrowserContext');
  const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank',browserContextId});
  const {sessionId:page}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});
  const V={errors:[],requests:[],popups:[],w,h,touch,frame:null,x:0,y:0,scroll:0};let shotN=0;
  const mine=new Set([page]);
  const setup=async s=>{
    await Promise.all(['Runtime.enable','Page.enable','Network.enable','Log.enable'].map(m=>cdp.send(m,{},s)));
    await cdp.send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true},s);
    if(touch)await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true},s);
  };
  cdp.on(async m=>{
    const p=m.params;
    if(m.method==='Target.targetCreated'&&p.targetInfo.browserContextId===browserContextId&&p.targetInfo.type==='page'&&p.targetInfo.targetId!==targetId)V.popups.push(p.targetInfo.targetId);
    if(!mine.has(m.sessionId))return;
    if(m.method==='Target.attachedToTarget'){
      const s=p.sessionId;mine.add(s);
      if(p.targetInfo.type==='iframe'){V.frame=s;await setup(s);await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:INIT(noStorage)},s)}
      cdp.send('Runtime.runIfWaitingForDebugger',{},s).catch(()=>{});
    }
    else if(m.method==='Runtime.exceptionThrown')V.errors.push('page error: '+(p.exceptionDetails.exception?.description||p.exceptionDetails.text));
    else if(m.method==='Runtime.consoleAPICalled'&&p.type==='error')V.errors.push('console: '+p.args.map(a=>a.value||a.description).join(' '));
    else if(m.method==='Log.entryAdded'&&p.entry.level==='error'&&p.entry.url!==BANNED/* a PC without internet */)!/wake-lock|crbug.com.414348233/.test(p.entry.text)&&V.errors.push('browser: '+p.entry.text+' '+(p.entry.url||''));
    else if(m.method==='Network.requestWillBeSent')V.requests.push(p.request.url);
  });
  await setup(page);
  // the window is a little larger than the frame, as on a real site
  V.W=touch?w:w+60;V.H=h+80;
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:V.W,height:V.H,deviceScaleFactor:1,mobile:!!touch},page);
  const run=(s,x)=>cdp.send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true},s).then(r=>{if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception?.description||r.exceptionDetails.text)+' in '+x);return r.result.value});
  V.outer=x=>run(page,x);V.game=x=>run(V.frame,x);
  V.until=async(f,what,ms=20000)=>{const t=Date.now();let v,e;while(Date.now()-t<ms){try{v=typeof f==='string'?await V.game(f):await f();if(v)return v}catch(x){e=x}await wait(60)}
    if(SHOTS)await V.shot('failed');throw new Error('timeout: '+what+(e?' ('+e.message+')':'')+' errors: '+V.errors.join(' | '))};
  V.go=url=>cdp.send('Page.navigate',{url},page);
  V.front=()=>cdp.send('Page.bringToFront',{},page);
  V.back=async()=>{const h=await cdp.send('Page.getNavigationHistory',{},page);await cdp.send('Page.navigateToHistoryEntry',{entryId:h.entries[h.currentIndex-1].id},page)};
  V.shot=async n=>{if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});const r=await cdp.send('Page.captureScreenshot',{format:'png'},page);fs.writeFileSync(path.join(SHOTS,`${w}x${h}${noStorage?'-nostorage':''}-${String(++shotN).padStart(2,'0')}-${n}.png`),Buffer.from(r.data,'base64'))};
  V.press=async(x,y)=>{
    if(touch)await Promise.all([cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]},page),cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},page)]); // together: a slow PC would turn it into a long press
    else for(const type of ['mouseMoved','mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1},page);
  };
  // where a control can really be pressed: scrolls only the game's own panels, null when it is missing, hidden or covered
  V.spot=sel=>V.game(`(()=>{const el=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.offsetParent!==null&&!e.disabled);if(!el)return null;
    let r=el.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)for(let p=el.parentElement;p;p=p.parentElement)if(p.scrollHeight>p.clientHeight+1&&/auto|scroll/.test(getComputedStyle(p).overflowY)){p.scrollTop+=r.top-innerHeight/2;r=el.getBoundingClientRect();break}
    const x=r.left+r.width/2,y=r.top+r.height/2,t=document.elementFromPoint(x,y);return t&&(t===el||el.contains(t))?[x,y]:null})()`);
  V.inView=async sel=>assert.ok(await V.game(`document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().bottom<=innerHeight`),sel+' is below the edge of the frame');
  // two frames first: a touch in the same moment a screen appears lands on the picture before it, which no finger is quick enough to do
  V.tap=async(sel,ms)=>{await V.until(()=>V.spot(sel),sel+' can be pressed',ms);await V.game('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');const s=await V.until(()=>V.spot(sel),sel+' can be pressed',ms);await V.press(V.x+s[0],V.y+s[1])};
  V.key=async(key,o={})=>{for(const type of ['keyDown','keyUp'])await cdp.send('Input.dispatchKeyEvent',{type,key,code:o.code||key,windowsVirtualKeyCode:o.vk||key.toUpperCase().charCodeAt(0),...(type==='keyDown'&&(key.length===1||o.text)?{text:o.text||key}:{})},page)};
  V.type=async s=>{for(const c of s)await V.key(c)};
  // taps a field and types, one letter at a time like a player
  V.write=async(id,s,want=s)=>{await V.tap(id);await V.until(`document.activeElement===document.querySelector('${id}')`,id+' has the keyboard',5000);await V.type(s);
    assert.equal(await V.game(`document.querySelector('${id}').value`),want,'the keyboard reaches '+id)};
  V.wheel=deltaY=>cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:V.x+w/2,y:V.y+h/2,deltaX:0,deltaY},page);
  // tries every way a player can move a page while the pointer is over the game; the website must stay where it is
  V.still=async where=>{
    const x=V.x+w/2,y=V.y+h/2;
    const same=async how=>{await wait(150);assert.equal(await V.outer('scrollY'),V.scroll,`the website scrolled while playing: ${where}, ${how}, `+await V.game('document.activeElement.tagName+" "+document.hasFocus()'))};
    if(touch)for(const d of [-180,180]){
      await cdp.send('Input.synthesizeScrollGesture',{x,y,yDistance:d,gestureSourceType:'touch',speed:1600},page);
    }else for(const deltaY of [400,-900])for(let i=0;i<3;i++)await V.wheel(deltaY);
    await same(touch?'swipe':'wheel');
    if(await V.game("document.hasFocus()&&document.activeElement.tagName!=='INPUT'"))for(const [k,vk,text] of [['PageDown',34],['ArrowDown',40],[' ',32,' '],['End',35]]){
      if(k===' '&&!await V.game('document.activeElement===document.body'))continue;
      await V.key(k,{vk,text,code:k===' '?'Space':k});await same(k===' '?'space key':k+' key');
    }
  };
  V.open=async()=>{
    V.frame=null;await V.go(`http://localhost:${sitePort}/`);await wait(150);
    await V.go(`http://localhost:${sitePort}/play?w=${w}&h=${h}&game=${game}`);
    await V.until("typeof roomState!=='undefined'&&roomState==='ok'&&!!document.querySelector('#playBtn')",'the home screen');
    await V.outer('scrollTo(0,300)');await wait(100);
    const r=await V.outer("(()=>{const r=document.querySelector('#game').getBoundingClientRect();return [r.left,r.top,scrollY]})()");
    [V.x,V.y,V.scroll]=r;assert.equal(V.scroll,300);
  };
  // the same game on its own page, the way the website shows it
  V.openAlone=async()=>{
    if(!V.frame)await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:INIT(noStorage)},page);
    V.frame=page;await V.go(`http://localhost:${sitePort}/`);await wait(150);await V.go(`http://127.0.0.1:${game}/index.html`);
    await V.until("typeof roomState!=='undefined'&&roomState==='ok'&&!!document.querySelector('#playBtn')",'the home screen');
  };
  V.done=async()=>{
    const outside=V.requests.filter(u=>!/^(data:|blob:|about:|https?:\/\/(127\.0\.0\.1|localhost)[:/])/.test(u)&&u!==BANNED);
    assert.deepEqual(outside,[],'requests to other sites, such as an ad network');
    assert.deepEqual(V.errors,[],'errors in the page');
    assert.equal(await V.outer('scrollY'),V.scroll,'the website scrolled');
    await cdp.send('Target.disposeBrowserContext',{browserContextId});
  };
  return V;
}
/* Presses whatever a player would press next, with real taps. The slider starts in the middle, so games end quickly. */
async function step(V){
  for(const s of ['#lockBtn','.g[data-n]','[data-pickdir]','#askGo'])if(await V.spot(s)){await V.tap(s,2000).catch(()=>{});return s}
}
async function playOut(all,seenStep=async()=>{}){
  const t=Date.now();
  while(Date.now()-t<150000){
    let over=0;
    for(const V of all){
      if(await V.game("!!G&&G.phase==='over'&&!!document.querySelector('#ovX')")){over++;continue}
      const s=await step(V);if(s)await seenStep(V,s);
    }
    if(over===all.length)return;
    await wait(80);
  }
  for(const V of all)await V.shot('stuck');
  assert.fail('the game never ended: '+JSON.stringify(await Promise.all(all.map(V=>V.game('[view,G&&G.phase,G&&G.stage,G&&G.turnNo]')))));
}

before(async()=>{sitePort=await listen(siteServer(),'localhost');await startChrome();await cdp.send('Target.setDiscoverTargets',{discover:true})});
after(async()=>{for(const f of cleanup.reverse())await f()});

async function duel(size,opt){
  const V=await visit(await newGame(),size,opt);await V.open();await V.shot('home');
  assert.equal(await V.game('HL_FRAMED'),true);await V.inView('#playBtn');
  await wait(400);assert.equal(await V.game('__sound()'),false,'sound started before a tap');
  await V.still('home');
  await V.write('#nameIn','Frame');
  await V.tap('#playBtn');await V.until('__sound()','sound after a tap',5000);
  await V.until("!!document.querySelector('#lockBtn')",'picking a number');await V.shot('secret');await V.inView('#lockBtn');await V.still('picking a number');
  const seen=new Set();
  await playOut([V],async(_,s)=>{
    if(seen.has(s))return;seen.add(s);await wait(250);await V.shot('after-'+s.replace(/\W/g,''));
    if(s==='[data-pickdir]')await V.still('asking');
    if(s==='#askGo'){ // the player uses the website for a moment, then comes back
      await V.press(20,V.y-22);await wait(100);assert.equal(await V.game('document.hasFocus()'),false,'focus left the game');
      await V.type('55');assert.equal(await V.outer("document.querySelector('#search').value"),'55');
      await V.press(V.x+6,V.y+V.h-6);await V.until('document.hasFocus()','focus back in the game',5000);
    }
  });
  await V.shot('result');await V.still('result');
  await V.tap('#ovX');await V.until("view==='home'",'home after the duel');
  await V.done();
}

async function room(a,b,opt){
  const game=await newGame(),A=await visit(game,a,opt),B=await visit(game,b,opt);await A.open();await B.open();
  for(const [V,n] of [[A,'Ann'],[B,'Bob']]){await V.write('#nameIn',n);await V.tap('#friendsBtn');await V.until("!!document.querySelector('.code')",'own room')}
  const code=await A.game("document.querySelector('.code').textContent");
  await B.write('#lobCode',code.toLowerCase(),code);
  await B.tap('#lobJoin');
  await A.until('G&&G.players.length===2','both players in the room');await A.until('G.players.map(p=>p.name).join()==="Ann,Bob"','both names');
  await A.shot('room');await B.shot('room');
  await A.tap('[data-max="100"]');await A.tap('#startBtn');
  await B.until("!!G&&G.phase!=='lobby'",'the game starting in the other frame');await playOut([A,B]);
  assert.equal(await A.game('G.win'),await B.game('G.win'),'both frames show the same winner');
  await A.shot('room-result');await B.shot('room-result');
  await A.done();await B.done();
}
describe('inside a frame',{concurrency:4},()=>{
for(const size of SIZES)test(`duel to the end at ${size[0]}x${size[1]}`,{timeout:240000},()=>duel(size));
test('duel to the end with storage blocked',{timeout:240000},()=>duel(SIZES[0],{noStorage:true}));
test('friends room between two frames',{timeout:240000},()=>room(SIZES[3],SIZES[0]));
test('friends room with storage blocked',{timeout:240000},()=>room(SIZES[1],SIZES[2],{noStorage:true}));

test('Back, invite and page links behave inside a frame',{timeout:180000},async()=>{
  const V=await visit(await newGame(),SIZES[0]);await V.open();
  await V.tap('#infoBtn');await V.tap('.legal a');await V.until(()=>V.popups.length===1,'the privacy page in its own tab',5000);
  await cdp.send('Target.closeTarget',{targetId:V.popups[0]});await V.front(); // the player comes back: a tab behind another one draws nothing, so the next tap would wait for ever
  await V.tap('#ovClose');
  await V.tap('#friendsBtn');await V.until("!!document.querySelector('.code')",'own room');
  await V.tap('#inviteBtn');
  const link=await V.until("ui.inviteUrl||(ui.inviteCopied&&inviteURL())",'the invite link',5000);
  assert.equal(link,PUBLIC+'#room='+await V.game('code'),'a friend must land on the public page, not on the file inside the frame');
  await V.shot('invite');
  await V.tap('#leaveBtn');await V.until("view==='home'",'home');
  await V.done();
});
test('the wheel moves the game and not the website while the screen is rebuilt',{timeout:180000},async()=>{
  const V=await visit(await newGame(),SIZES[2]);await V.open();
  await V.tap('#friendsBtn');await V.until("!!document.querySelector('.code')",'own room');
  await V.wheel(300);await V.until("document.querySelector('.scroll').scrollTop>100",'the panel scrolls',3000);
  await V.game('setInterval(()=>render(true),40);1');
  for(let i=0;i<5;i++)await V.still('the lobby, rebuilt all the time');
  await V.done();
});
test('Back leaves the website page in one press',{timeout:180000},async()=>{
  const V=await visit(await newGame(),SIZES[3]);await V.open();
  await V.tap('#infoBtn');await V.tap('#ovClose');await V.back();
  await V.until(async()=>await V.outer('location.pathname')==='/','the page before the game',4000);
  assert.deepEqual(V.errors,[]);
});
test('the normal page is unchanged: Back, links, invite and wheel',{timeout:180000},async()=>{
  const game=await newGame(),V=await visit(game,SIZES[0]);await V.openAlone();
  const onPage=()=>V.game("location.pathname==='/index.html'&&!!document.querySelector('#app')");
  assert.equal(await V.game('HL_FRAMED'),false);
  assert.equal(await V.game("document.documentElement.classList.contains('framed')"),false,'the frame layout is off');
  assert.equal(await V.game("document.body.dispatchEvent(new WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true}))"),true,'the browser scrolls by itself');
  // Back closes what is open and stays in the game
  await V.tap('#infoBtn');await V.until("!!document.querySelector('#ovClose')",'the about sheet');await V.back();
  await V.until("document.querySelector('#ov').hidden",'Back closes the sheet',5000);assert.ok(await onPage(),'Back closed the game together with the sheet');
  await V.tap('#friendsBtn');await V.until("!!document.querySelector('.code')",'own room');
  assert.equal(await V.game('inviteURL()'),`http://127.0.0.1:${game}/index.html#room=`+await V.game('code'),'an invite uses the address of the page');
  await V.back();await V.until("!!document.querySelector('#quitBtn')",'Back asks before leaving the room',5000);assert.ok(await onPage(),'Back closed the game');await V.tap('#quitBtn');await V.until("view==='home'",'home after leaving the room',5000);assert.ok(await onPage(),'Back closed the game together with the room');
  assert.deepEqual(V.errors,[]);assert.deepEqual(V.popups,[]);
  // a page link opens in the same tab
  await V.openAlone();await V.tap('#infoBtn');await V.tap('.legal a');
  await V.until("location.pathname==='/privacy.html'",'the privacy page in the same tab',5000);assert.deepEqual(V.popups,[]);
});
});
