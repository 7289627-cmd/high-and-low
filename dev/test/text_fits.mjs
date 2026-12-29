/* Does every text fit? Opens the web build at 360x640 in all eleven languages and lists every text that is
   wider or higher than its box, runs off the screen, or lies under something else. Saves a picture of every screen.
   Run: python3 build.py web && node test/text_fits.mjs [language,language]
   Env: HL_PLAYWRIGHT=<folder with node_modules/playwright>, HL_SHOT_DIR=<folder for pictures>, HL_SITE_DIR=<another built folder>.
   Screens are set up from inside the page, so this checks looks, not rules. No other site is contacted and the page is muted. */
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const {chromium}=createRequire(path.join(process.env.HL_PLAYWRIGHT||HERE,'package.json'))('playwright');
const SITE=process.env.HL_SITE_DIR||path.join(HERE,'../..'),SHOTS=process.env.HL_SHOT_DIR;
const [W,H]=(process.env.HL_SIZE||'360x640').split('x').map(Number);
const ALL=['en','ar','es-419','fr','hi','id','ja','ko','pt-BR','zh-Hans','zh-Hant'],LANGS=process.argv[2]?process.argv[2].split(','):ALL;
const NAMES={ar:['سلمى','يوسف','نجوى','مروج','عزيز','رؤى'],hi:['अर्जुन','प्रीति','रोहित','खुशी','मौली','ऋतु'],ja:['さくら','ぐりとぐら','ゆうじ','あおい','はるか','りょう'],ko:['지훈','서연','민준이네','하늘','뽀글이','도윤'],
  'zh-Hans':['小明','晓雨','大龙','静静','阿强','思思'],'zh-Hant':['小明','曉雨','大龍','靜靜','阿強','思思']};
const LATIN=['Maya','Jiggly Peggy','Gypsy','Theo','Big Quaggy','Zoë'];
const FAKE=`(()=>{const hub={};const client=()=>({channel(name){const subs=hub[name]||(hub[name]=[]),me={h:[]};const ch={on(t,f,cb){me.h.push([f.event,cb]);return ch},
subscribe(cb){subs.push(me);setTimeout(()=>cb&&cb('SUBSCRIBED'),5);return ch},send(m){for(const o of subs)if(o!==me)for(const [e,cb] of o.h)if(e===m.event)setTimeout(()=>cb({event:e,payload:JSON.parse(JSON.stringify(m.payload))}),3);return Promise.resolve('ok')},_o:[subs,me]};return ch},
removeChannel(ch){const [s,m]=ch._o,i=s.indexOf(m);if(i>=0)s.splice(i,1);return Promise.resolve('ok')}});const c=client();window.supabase={createClient:()=>c}})()`;

const TYPES={html:'text/html; charset=utf-8',js:'text/javascript',png:'image/png',woff2:'font/woff2',mp3:'audio/mpeg',webmanifest:'application/manifest+json'};
const srv=http.createServer((q,s)=>{const f=path.join(SITE,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/^\/$/,'/index.html'));
  if(!f.startsWith(path.resolve(SITE))||!fs.existsSync(f)){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':TYPES[f.split('.').pop()]||'application/octet-stream'});s.end(fs.readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const BASE=`http://127.0.0.1:${srv.address().port}/`;

/* Runs in the page. Measures the drawn letters, not the line box: tall scripts reach far outside their line. */
function audit(){
  const out=[],cv=document.createElement('canvas').getContext('2d'),round=Math.round;
  const st=document.createElement('style');st.textContent='*{pointer-events:auto!important}.sr-only{display:none!important}';document.head.append(st);
  const z=parseFloat(getComputedStyle(document.documentElement).zoom)||1,ov=document.querySelector('#ov'),root=ov&&!ov.hidden?ov:document.body;
  const say=(el,t,why)=>out.push(`"${t.slice(0,40)}" ${why}  [${(el.closest('[class]')||el).className.toString().trim().split(/\s+/).slice(0,2).join('.')} > ${el.tagName.toLowerCase()}]`);
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){
    const t=n.textContent.trim(),el=n.parentElement;if(!t||!el||/^(STYLE|SCRIPT|TITLE|OPTION)$/.test(el.tagName)||el.closest('svg,.rotate-cover'))continue;
    let hide=false;for(let p=el;p;p=p.parentElement){const c=getComputedStyle(p);if(p.hidden||c.display==='none'||c.visibility==='hidden'||+c.opacity<.05){hide=true;break}}if(hide)continue;
    const cs=getComputedStyle(el),rg=document.createRange();rg.selectNodeContents(n);const rs=[...rg.getClientRects()].filter(r=>r.width>1);if(!rs.length)continue;
    cv.font=`${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize)*z}px ${cs.fontFamily}`;const m=cv.measureText(t),ink=parseFloat(cs.webkitTextStrokeWidth)*z/2||0;
    const L=Math.min(...rs.map(r=>r.left)),R=Math.max(...rs.map(r=>r.right)),one=rs[0],last=rs.at(-1);
    const turned=(()=>{for(let p=el;p;p=p.parentElement){const x=getComputedStyle(p);if((x.transform!=='none'&&!/^matrix\(1, 0, 0, 1,/.test(x.transform))||(x.rotate&&x.rotate!=='none'))return true}return false})();
    const T=turned?one.top:one.top+m.fontBoundingBoxAscent-m.actualBoundingBoxAscent-ink,B=turned?last.bottom:last.top+m.fontBoundingBoxAscent+m.actualBoundingBoxDescent+ink;
    if(cs.textOverflow==='ellipsis'&&R-L>el.getBoundingClientRect().width+.2){say(el,t,'is shortened with …');continue}
    if(el.scrollWidth>el.clientWidth+1&&cs.overflowX!=='visible'&&el.clientWidth)say(el,t,`is cut short by ${el.scrollWidth-el.clientWidth} px`);
    // the box: every parent that clips, and the nearest one that is drawn with a border or a colour
    let drawn=false,y=T,yb=B;
    for(let p=el;p&&p!==document.documentElement;p=p.parentElement){
      const c=getComputedStyle(p);if(c.display==='inline'){if(c.position==='fixed')break;continue}
      const r=p.getBoundingClientRect(),clipX=c.overflowX!=='visible',clipY=c.overflowY!=='visible',scrollY=/auto|scroll/.test(c.overflowY)&&p.scrollHeight>p.clientHeight+1;
      const box=!drawn&&!turned&&(parseFloat(c.borderTopWidth)>0||!/rgba\(.*, 0\)|transparent/.test(c.backgroundColor));if(box)drawn=true;
      if(clipX||box){const o=Math.max(r.left-L,R-r.right);if(o>1)say(el,t,`is ${round(o)} px wider than ${p.className||p.tagName}`)}
      if(scrollY){y=Math.max(y,r.top);yb=Math.min(yb,r.bottom);break}
      if(clipY||box){const o=Math.max(r.top-T,B-r.bottom);if(o>1)say(el,t,`is ${round(o)} px higher than ${p.className||p.tagName}`)}
      if(c.position==='fixed')break;
    }
    if(L<-1||R>innerWidth+1)say(el,t,'runs off the screen');
    // is something drawn over the letters?
    if(turned||cs.pointerEvents==='x')continue;
    let hit=0,all=0,who='';for(const r of rs)for(let i=1;i<8;i++)for(const f of [.35,.5,.62,.72]){
      const px=r.left+r.width*i/8,py=r.top+r.height*f;if(py<y||py>yb||py<0||py>=innerHeight||px<0||px>=innerWidth)continue;
      const e=document.elementFromPoint(px,py);if(!e)continue;const q=e.getBoundingClientRect();if(px<q.left-1||px>q.right+1||py<q.top-1||py>q.bottom+1)continue; // only its larger touch area
      all++;if(!(e===el||el.contains(e)||e.contains(el))){hit++;who=(e.closest('[class]')||e).className.baseVal||e.className||e.tagName}}
    if(all&&hit/all>.12)say(el,t,`lies ${round(hit/all*100)}% under ${who}`);
  }
  st.remove();return [...new Set(out)];
}

const b=await chromium.launch({channel:'chromium',headless:true,args:['--mute-audio','--disable-background-networking']});
let total=0;const errors=[];
async function language(l){
  const ctx=await b.newContext({viewport:{width:W,height:H},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
  const names=NAMES[l]||LATIN,lines=[];
  await ctx.addInitScript(([l,name])=>{window.HL_NO_TRACK=true;window.narrow=()=>{G.kn={};for(const a of G.players)for(const t of G.players)if(a!==t){const k=kn(a.pid,t.pid);k.lo=G.max*.05+1;k.hi=G.max}}; // 95,000 left: the widest count
    window.HL_TEST_Q_MS=300;window.HL_TEST_BOT_K=100;for(const [k,v] of [['hl-language',l],['hl-name',JSON.stringify(name)],['hl-elo','1104'],['hl-elo-n','14'],['hl-coins','25']])localStorage.setItem(k,v)},[l,names[0]]);
  await ctx.route('**/*',r=>{const u=r.request().url();return u.includes('/vendor/supabase-')?r.fulfill({contentType:'text/javascript',body:FAKE}):u.startsWith(BASE)||/^(data|blob):/.test(u)?r.continue():r.abort()});
  const pg=await ctx.newPage();pg.setDefaultTimeout(180000);pg.on('pageerror',e=>errors.push(l+': '+e.message));
  // the page's own rules forbid eval, so ask again and again from here
  const until=async x=>{for(const t=Date.now();Date.now()-t<180000;await pg.waitForTimeout(60))if(await pg.evaluate(x))return;throw new Error('timeout: '+x)};
  await pg.goto(BASE+'index.html');await until("roomState==='ok'&&document.fonts.status==='loaded'");
  const see=async(name,ms=700)=>{await pg.waitForTimeout(ms);await pg.evaluate(()=>document.fonts.ready.then(()=>0));
    if(SHOTS)await pg.screenshot({path:path.join(SHOTS,`${l}-${name}.png`)});for(const x of await pg.evaluate(audit))lines.push(`${l}  ${name}: ${x}`)};
  const ready=async(bots,max)=>{ // a friends room with computer players, and my own number locked in
    await pg.evaluate(async()=>{closeOv();await startOnline(true,'ABCD')});await until("R&&R.presence&&view==='game'&&G&&G.phase==='lobby'&&G.players.length===1");
    await pg.evaluate(([bots,max,names])=>{for(let i=0;i<bots;i++)addBot();G.players.forEach((p,i)=>p.name=names[i]);G.max=max;G.timer=0;publishG();render(true)},[bots,max,names])};
  const play=async()=>{await pg.evaluate(()=>hostStart());await until("G.phase==='secrets'");await pg.evaluate(()=>{lockSecret(Math.round(G.max*.77))});await until("G.phase==='play'&&G.stage!=='wheel'");await pg.evaluate(()=>closeOv());
    await pg.evaluate(()=>{G.turn=G.players.findIndex(p=>p.pid===PID);G.stage='await';G.q=null;G.ev=null;G.st={[PID]:[1]};beginTurn();G.stage='await';publishG();render(true)});await until("!!document.querySelector('[data-pickdir],.g')")};
  await see('home');
  await pg.evaluate(()=>{ui.friends=true;render(true);document.querySelectorAll('.scroll,.panel,main').forEach(e=>e.scrollTop=1e4)});await see('home-friends');
  await ready(1,100000);await play();
  await see('duel-question');
  await pg.click('[data-pickdir="h"]');await see('duel-number');
  await pg.evaluate(()=>{pwOpen()});await see('powers');
  if(await pg.evaluate(()=>[document.querySelector('#ov'),document.querySelector('#ov .sheet')].map(e=>{e.scrollTop=1e4;return e.scrollTop}).some(Boolean)))await see('powers-end');
  await pg.evaluate(()=>{pwClose();narrow();const o=G.players.find(p=>p.pid!==PID);G.turn=G.players.indexOf(o);G.stage='await';G.q=null;G.seq++;render(true)});await see('duel-cards',500);
  // the rival's question stays up as long as the slow computer players of this check need
  for(const d of ['h','l']){await pg.evaluate(d=>{const o=G.players.find(p=>p.pid!==PID);G.seq++;G.q={a:o.pid,seq:G.seq,t:'askall',dir:d,xs:{[PID]:77000}};rqTick();render(true)},d);await see('rival-asks-'+d,500)}
  await pg.evaluate(()=>{rq=null;G.q=null;render(true)});
  await pg.emulateMedia({reducedMotion:'no-preference'});
  await pg.evaluate(()=>{closeOv();const me=byPid(PID),o=G.players.find(p=>p!==me);showScene('chomp',o,uiText('Eaten'),uiText('{name} got gobbled up by the number monster.',{name:o.name}),60000,me,77000)});await see('eaten',3700);await pg.emulateMedia({reducedMotion:'reduce'});
  await pg.evaluate(()=>{const me=byPid(PID),o=G.players.find(p=>p!==me);G.pub=1;o.hb=1;o.a=0;closeOv();G.phase='over';G.win=PID;LS.set(LSK('hl-elo'),1130);eloLast={gid:G.gid,d:26,from:1104,to:1130,up:false};window.__pwWon=5;render(true);showWinner()});await see('win',2200);
  if(await pg.evaluate(()=>[document.querySelector('#ov'),document.querySelector('#ov .sheet')].map(e=>{e.scrollTop=1e4;return e.scrollTop}).some(Boolean)))await see('win-end');
  for(const n of [7,95000]){await pg.evaluate(n=>{const me=byPid(PID),o=G.players.find(p=>p!==me);closeOv();me.a=0;o.a=1;o.bot=1;o.ez=0;botSecrets[o.pid]=n;G.max=n>999?100000:100;const k=kn(PID,o.pid);k.lo=1;k.hi=G.max;G.win=o.pid;eloLast={gid:G.gid,d:-14,from:1130,to:1116,up:false};showWinner()},n);await see('lost-'+n,2200)}
  if(SHOTS){await pg.emulateMedia({reducedMotion:'no-preference'});await pg.evaluate(()=>showWinner());await pg.waitForTimeout(1500);for(let i=0;i<4;i++){await pg.waitForTimeout(180);await pg.screenshot({path:path.join(SHOTS,`${l}-lost-moving-${i}.png`)})}await pg.emulateMedia({reducedMotion:'reduce'})} // the winner hops: no face may go behind the sign
  await pg.evaluate(()=>openPlayer());await see('block');await pg.click('#rpBlock');await see('blocked');
  await pg.evaluate(async()=>{closeOv();await leaveGame()});
  await pg.evaluate(()=>{quickPlay()});await see('finding',150);await pg.evaluate(async()=>{closeOv();await leaveGame()});
  await ready(5,10000);await see('party-room');await play();
  for(const max of [10000,100000]){
    await pg.evaluate(max=>{G.max=max;narrow();publishG();render(true)},max);
    await see('party-question-'+max);await pg.click('[data-pickdir="h"]');await see('party-number-'+max);await pg.click('#askBack');
  }
  for(const max of [10000,100000]){
    await pg.evaluate(max=>{G.max=max;narrow();const o=G.players.find(p=>p.pid!==PID);G.turn=G.players.indexOf(o);G.stage='await';G.q=null;G.seq++;render(true)},max);await see('party-cards-'+max,500)}
  await ctx.close();return lines;
}
if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
// a page can crash when the computer runs out of memory: then that language starts again
const todo=[...LANGS],found={};
await Promise.all([0,1,2].map(async()=>{let l;while((l=todo.shift()))for(let go=1;go<4;go++)try{found[l]=await language(l);break}catch(e){if(go===3||!/crashed/.test(e.message)){errors.push(l+': '+e.message.slice(0,300));found[l]=[];break}}}));
for(const l of LANGS){console.log(`${l}: ${found[l].length}`);for(const x of found[l])console.log('  '+x);total+=found[l].length}
await b.close();srv.close();
console.log(errors.length?'page errors:\n  '+errors.join('\n  '):'no page errors');
console.log(`${errors.length?'FAIL':total?'LOOK':'PASS'} text fits (${LANGS.length} languages, ${W}x${H}, ${total} texts to look at)`);process.exit(errors.length?1:0);
