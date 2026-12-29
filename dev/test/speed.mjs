// How fast does the game start on a phone? Compares two built copies by turns, so a busy PC slows both the same.
//   node speed.mjs old=C:/path/to/old new=C:/path/to/new [--pairs 5] [--net good,bad] [--what load,play] [--think 2000] [--played] [--shots folder]
// load: from opening the page until Play answers a tap, with bytes, requests and processor time.
// play: from tapping Play until a brand-new player can make a first choice of their own (pick a number, then HIGHER or LOWER).
// --played: somebody who has played before, instead of a brand-new player.
// Needs Playwright (HL_PLAYWRIGHT = a package.json next to it). Hidden, muted. Nothing leaves this PC: the live game service is
// replaced by a stand-in in the page, with the same delay as the pretend network. Wall clock from a busy PC lies: compare medians.
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import zlib from 'node:zlib';import {createRequire} from 'node:module';
const need=createRequire(process.env.HL_PLAYWRIGHT||import.meta.url);
const {chromium}=need('playwright');
const av=process.argv.slice(2),flag=(n,d)=>{const i=av.indexOf('--'+n);return i<0?d:av[i+1]};
const sides=av.filter(a=>/^\w+=/.test(a)).map(a=>({name:a.split('=')[0],dir:path.resolve(a.slice(a.indexOf('=')+1))}));
if(!sides.length||sides.some(s=>!fs.existsSync(s.dir+'/index.html'))){console.log('Give name=folder, each with a built index.html');process.exit(2)}
const NET={good:{rtt:60,bps:10e6/8},bad:{rtt:150,bps:1.6e6/8}},CPU=+flag('cpu',4),PAIRS=+flag('pairs',5),THINK=+flag('think',2000);
const nets=flag('net','good,bad').split(','),what=flag('what','load,play').split(','),shots=flag('shots','');
const TYPE={html:'text/html; charset=utf-8',js:'text/javascript',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',mp3:'audio/mpeg',woff2:'font/woff2',css:'text/css',svg:'image/svg+xml'};
const ZIP=/\.(html|js|json|css|svg|webmanifest)$/,cache=new Map();
function serve(dir){return new Promise(res=>{
  const s=http.createServer((q,r)=>{
    const f=path.join(dir,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));
    if(!f.startsWith(dir)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
    if(!cache.has(f)){const b=fs.readFileSync(f);cache.set(f,ZIP.test(f)?zlib.gzipSync(b,{level:6}):b)}  // the website sends text zipped
    const b=cache.get(f),h={'content-type':TYPE[f.split('.').pop()]||'application/octet-stream','content-length':b.length,'cache-control':'max-age=600'};
    if(ZIP.test(f))h['content-encoding']='gzip';
    r.writeHead(200,h);r.end(b);
  });s.listen(0,'127.0.0.1',()=>res(s))})}
for(const s of sides){s.srv=await serve(s.dir);s.url='http://127.0.0.1:'+s.srv.address().port+'/'}
// Runs in the page before its own code: notes the moment each thing is really there to be tapped.
const probe=({think})=>{
  const T=window.__T={long:0,longN:0};
  try{new PerformanceObserver(l=>{for(const e of l.getEntries()){T.long+=e.duration;T.longN++}}).observe({type:'longtask',buffered:true})}catch(e){}
  try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='first-contentful-paint')T.fcp=e.startTime}).observe({type:'paint',buffered:true})}catch(e){}
  const $=s=>document.querySelector(s),now=()=>performance.now();
  const look=()=>{const b=$('#playBtn');if(!T.ready&&b&&b.onclick)T.ready=now();
    if(T.tap&&!T.left&&!b)T.left=now()};
  new MutationObserver(look).observe(document,{childList:true,subtree:true});
  document.addEventListener('click',e=>{if(!T.tap&&e.target.closest&&e.target.closest('#playBtn'))T.tap=e.timeStamp},true);
  let locked=0;
  setInterval(()=>{
    if(!T.tap)return;const clear=!$('#ov')||$('#ov').hidden;
    try{if(typeof G!=='undefined'&&G){if(!T.rival&&G.players.length>1)T.rival=now();if(!T.play&&G.phase==='play'){T.play=now();T.first=G.players[G.turn].pid===PID?'me':'rival'}}}catch(e){}
    if(clear&&$('#lockBtn')&&!T.pick)T.pick=now();
    if(T.pick&&!locked&&now()-T.pick>=think&&$('#lockBtn')){locked=1;T.lock=now();$('#lockBtn').click()}
    if(clear&&$('[data-pickdir]')&&!T.choice)T.choice=now();
  },30);
};
const playing=process.env.HL_NO_GPU; // set it while a game uses the graphics card
const browser=await chromium.launch({headless:true,channel:'chromium',args:['--mute-audio',...(playing?['--disable-gpu']:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu'])]});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(side,net,kind,shot){
  const N=NET[net],ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,locale:flag('lang','en-US')});
  const page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
  await ctx.addInitScript(probe,{think:THINK});if(av.includes('--played'))await ctx.addInitScript(()=>localStorage.setItem('hl-elo-n','3'));
  await page.route(u=>!u.href.startsWith(side.url)&&/^http/.test(u.protocol),r=>r.request().method()==='POST'?r.fulfill({status:201,headers:{'access-control-allow-origin':'*'},body:''}):r.request().method()==='OPTIONS'?r.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}}):r.abort());
  await page.routeWebSocket(/^wss:/,ws=>{let first=true;ws.onMessage(m=>{ // the live service, as far as one lone phone sees it
    if(typeof m!=='string')return;const a=JSON.parse(m);if(!Array.isArray(a))return;const [jr,ref,topic,ev]=a;
    if(!['phx_join','phx_leave','heartbeat'].includes(ev))return;const d=first?N.rtt*4:N.rtt;first=false;
    setTimeout(()=>{try{ws.send(JSON.stringify([jr,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[]}}]))}catch(e){}},d)})});
  const cdp=await ctx.newCDPSession(page);
  await cdp.send('Network.enable');await cdp.send('Performance.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:N.rtt,downloadThroughput:N.bps,uploadThroughput:N.bps/2});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:CPU});
  const met=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const out={};
  try{
    await page.goto(side.url,{waitUntil:'commit',timeout:60000});
    await page.waitForFunction(()=>window.__T&&__T.ready,null,{timeout:60000,polling:50});
    if(kind==='load'){
      await page.waitForLoadState('load',{timeout:60000});await wait(500);
      const m=await met();
      Object.assign(out,await page.evaluate(()=>{const t=__T.ready,n=performance.getEntriesByType('navigation')[0],rs=performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin));
        const by=rs.filter(r=>r.responseEnd<=t);
        return{ready:t,fcp:__T.fcp||0,kbReady:(n.encodedBodySize+by.reduce((a,r)=>a+r.encodedBodySize,0))/1024,kbAll:(n.encodedBodySize+rs.reduce((a,r)=>a+r.encodedBodySize,0))/1024,reqAll:rs.length+1,longMs:__T.long}}));
      out.cpuMs=m.TaskDuration*1000;
      // what the first tap pulls in
      await page.tap('#playBtn');await page.waitForFunction(()=>__T.left,null,{timeout:20000});
      out.tapMs=await page.evaluate(()=>__T.left-__T.tap);
      await wait(net==='bad'?16000:6000);
      Object.assign(out,await page.evaluate(()=>{const a=performance.getEntriesByType('resource').filter(r=>r.startTime>=__T.tap&&r.name.startsWith(location.origin)),z=k=>{const r=a.find(x=>x.name.endsWith(k));return r&&r.responseEnd?r.responseEnd-__T.tap:NaN};
        return{tapKb:a.reduce((s,r)=>s+r.encodedBodySize,0)/1024,tapReq:a.length,sndTick:z('/tick.mp3'),sndReady:z('/vo_ready.mp3'),sndGo:z('/vo_go.mp3'),music:z('/play.mp3')}}));
    }else{
      await wait(700);await page.tap('#playBtn');
      if(shot){for(let i=0;i<14;i++){await page.screenshot({path:`${shot}-${String(i).padStart(2,'0')}.png`});await wait(500)}}
      await page.waitForFunction(()=>__T.choice,null,{timeout:120000,polling:100});
      Object.assign(out,await page.evaluate(()=>{const t=__T.tap,o={first:__T.first};for(const k of['pick','lock','rival','play','choice'])o[k]=__T[k]-t;return o}));
    }
  }catch(e){errs.push(String(e.message).split('\n')[0])}
  out.errs=errs;await ctx.close();return out;
}
const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?(a.length%2?a[a.length>>1]:(a[a.length/2-1]+a[a.length/2])/2):NaN};
const all={};
for(const kind of what)for(const net of(kind==='play'?nets.slice(0,1):nets)){
  const got=Object.fromEntries(sides.map(s=>[s.name,[]]));all[kind+' '+net]=got;
  for(let i=0;i<PAIRS;i++){
    const order=i%2?[...sides].reverse():sides;
    if(kind==='load')for(const s of order)got[s.name].push(await run(s,net,kind));
    else await Promise.all(order.map(async s=>got[s.name].push(await run(s,net,kind,shots&&i===0?path.join(shots,s.name):'')))); // mostly waiting, so both at once is fair
  }
  console.log(`\n== ${kind}, ${net} network, processor ${CPU}x slower, ${PAIRS} each${kind==='play'?`, number picked after ${THINK/1000} s`:''}`);
  const keys=[...new Set(sides.flatMap(s=>got[s.name].flatMap(Object.keys)))].filter(k=>k!=='errs'&&k!=='first');
  for(const k of keys)console.log(k.padEnd(9),sides.map(s=>{const v=got[s.name].map(r=>r[k]).filter(Number.isFinite);return `${s.name} ${med(v).toFixed(0)} (${Math.min(...v).toFixed(0)} to ${Math.max(...v).toFixed(0)})`}).join('   |   '));
  if(kind==='play')console.log('first    ',sides.map(s=>s.name+' '+got[s.name].map(r=>r.first).join(' ')).join('   |   '));
  for(const s of sides){const e=got[s.name].flatMap(r=>r.errs);if(e.length)console.log('ERRORS',s.name,[...new Set(e)].join(' | '))}
}
await browser.close();for(const s of sides)s.srv.close();
process.exit(Object.values(all).some(g=>Object.values(g).flat().some(r=>r.errs.length))?1:0);
