
/* ---------- Storage + identity ---------- */
const LS={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}},
  del(k){try{localStorage.removeItem(k)}catch(e){}}};
const uid=()=>Math.random().toString(36).slice(2,10);
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g,'').trim().slice(0,12);
/* A player id is used as an object key all over the engine: only plain tokens, never names like __proto__. */
const okPid=s=>typeof s==='string'&&/^[\w-]{1,40}$/.test(s)&&!(s in Object.prototype);
let PID=LS.get('hl-pid'); if(typeof PID!=='string'){PID='p'+uid();LS.set('hl-pid',PID)}
{const t=(location.hash.match(/player=(\w{1,8})/)||[])[1];if(t)PID+='-'+t;}
const LSTAG=(location.hash.match(/player=(\w{1,8})/)||[])[1]||'';const LSK=k=>LSTAG?k+'@'+LSTAG:k;
let NAME=clean(LS.get(LSK('hl-name')))||'';
const CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ';

/* ---------- App state ---------- */
let view='home', mode=null, code=null, isHost=false;
let isPub=false, roomNS=null, roomState='checking', R=null, connected=false, lineUpAt=0, lineBackAt=0;/* when the line of this room came up: the first time (0 before that) and the last time */
let myPres={}, peerMap=new Map(), lastSeen={};
let G=null, botSecrets={}, mySecret=null;
let lastEv=null, evPrimed=null, winShown=null, winPending=null;
let adRound=null, leaveSeq=0, leaving=false;
let ui={target:null,dir:'h',step:'dir',num:'',typed:'',pad:LS.get('hl-askpad')===1,sec:'',land:false,err:'',show:false,bubble:null,pre:null,seq:null,homeErr:'',codeIn:'',inviteCopied:false,inviteUrl:'',timerSeq:null,timerStart:0,picker:false,pops:[],tauntUntil:0};
let discSince=0, timerSched='', turnSaved='';
let sched=false, lastSig='', botSched=0, botAt=0, qSched=0, tickTimer=null, wheelSched=null;

const nonverbalCues={vo_ready:'tick',vo_go:'send',vo_youwin:'yes',vo_gameover:'nope',vo_final:'wheelland',vo_hurry:'hint',vo_timeover:'error',vo_wrong:'nope'};
function sfx(k,o){try{SFX.play(HLI18n.locale()==='en'?k:nonverbalCues[k]||k,o)}catch(e){}}
const babRate=()=>{const me=G&&byPid(PID);return 0.9+((me?me.c:0)%6)*0.07};
const sfxSeen={hint:new Set(),seq:new Set(),go:new Set(),burst:new Set(),final:new Set(),hurry:new Set(),over:new Set(),lobby:{gid:null,n:0}};
let hbTimer=null,hbPeriod=0;
function hint(key,text){return '';if(LS.get('hl-hint-'+key))return '';if(!sfxSeen.hint.has(key)){sfxSeen.hint.add(key);sfx('hint')}return `<div class="hint-pop"><span>${text}</span></div>`}
function seen(key){LS.set('hl-hint-'+key,1)}
const hatCount=()=>typeof HAT_NAMES!=='undefined'?HAT_NAMES.length:ACC.length;
const hatName=i=>typeof HAT_NAMES!=='undefined'?HAT_NAMES[i]:'Hat '+(i+1);
const HAT_NEED=[0,0,0,0,0,0,1,2,3,5,8,12,18,25,35,45,60,75,100,150];
const winsN=()=>{const w=LS.get(LSK('hl-wins'));return Number.isInteger(w)&&w>0?w:0};
/* A locked hat worn for the rest of the day after a rewarded ad (apps only). */
const hatToday=()=>{const t=LS.get(LSK('hl-hat-day'));return t&&t.day===stDay(0)?t.k:-1};
const hatUnlocked=i=>i<6||winsN()>=(HAT_NEED[i]||99)||hatToday()===i;
const validLook=l=>l&&typeof l==='object'&&Number.isInteger(l.c)&&l.c>=0&&l.c<6&&Number.isInteger(l.k)&&l.k>=0&&l.k<hatCount()?{c:l.c,k:l.k}:null;
function myLook(){const l=validLook(LS.get(LSK('hl-look')));if(!l)return null;if(!hatUnlocked(l.k))l.k=l.c;return l}
const pv=p=>({color:COLORS[p.c%6],acc:(p.k!=null?p.k:p.c),id:p.c});
const TAUNTS=['😂','😱','🤔','😈','🙏','🔥'],TAUNT_NAMES=['Laugh','Shocked','Thinking','Evil grin','Please','Fire'];
/* Block and report. A block is kept on this phone by player id: the name shows as Bean, taunts are gone, and the two are never matched again.
   hl-rep is the older list of names hidden by the first report button; it still counts. */
const REPK='hl-rep',BLKK=LSK('hl-block'),BLKCAP=500,MAILTO='support@liquidhorizongame.com',repKey=n=>String(n==null?'':n).trim().toLowerCase();
const strList=k=>{const a=LS.get(k);return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]};
let repList=strList(REPK),blkList=strList(BLKK).filter(okPid),repPids=new Set(blkList),repOrig={};
/* The law wants it plain when a player is no person: this mark stands wherever a player's name is listed, except on the wheel, where it does not fit. */
const botTag=p=>p&&p.bot?`<span class="tag bt">${uiHTML("BOT")}</span>`:'';
const blocked=pid=>blkList.includes(pid)||banList.includes(pid);
/* Players we took out for breaking the rules: a short list of random player ids beside the website, read once when online play starts. Nobody meets them in Play, and no friends room gives them a seat. Without an answer the list is empty. */
let banList=[],banAsked=false;
function banLoad(){
  if(banAsked||!window.HL_SITE||typeof fetch!=='function')return;banAsked=true;
  fetch(window.HL_SITE+'banned.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).then(a=>{if(Array.isArray(a))banList=a.filter(okPid)}).catch(()=>{banAsked=false});
}
function repFix(p){
  if(!p||p.pid===PID)return;
  if(!repPids.has(p.pid)){const k=repKey(p.name);if(k==='bean'||!repList.includes(k))return;repPids.add(p.pid)}
  if(p.name!=='Bean'){repOrig[p.pid]=p.name;p.name='Bean'}
}
function repOthers(){return G&&mode==='online'?G.players.filter(p=>p.pid!==PID&&(!p.bot||p.ez)):[]}
const REP_FLAG='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 5h12l-3 4.5 3 4.5H6" fill="currentColor"/></svg>';
function repBtnHTML(cls){return repOthers().length?`<button class="${cls||'btn round rep-btn'}" id="${cls?'flagBtn':'repBtn'}" aria-label="${uiHTML('Block or report')}">${REP_FLAG}</button>`:''}
function setBlocked(p,on){
  if(on){
    repPids.add(p.pid);repFix(p);ui.pops=ui.pops.filter(x=>x.pid!==p.pid);
    if(!blocked(p.pid)&&!p.pid.startsWith('bot-'))blkList=[...blkList,p.pid].slice(-BLKCAP);
  }else{
    const nm=repOrig[p.pid]||p.name;p.name=nm;delete repOrig[p.pid];repPids.delete(p.pid);
    blkList=blkList.filter(x=>x!==p.pid);repList=repList.filter(x=>x!==repKey(nm));LS.set(REPK,repList);
  }
  LS.set(BLKK,blkList);
}
/* Opens the player's own mail program. Only the shown name, the room code and the time go in; the player sees it all before sending. */
function reportHref(p){
  const body=`Player: ${repOrig[p.pid]||p.name}\r\nRoom: ${code}\r\nTime: ${new Date(Date.now()).toISOString().slice(0,16).replace('T',' ')} UTC\r\n\r\n${uiText('What happened?')}\r\n`;
  return `mailto:${MAILTO}?subject=${encodeURIComponent('High & Low player report')}&body=${encodeURIComponent(body)}`;
}
/* One tap sends the shown name and the random player id to us. The iPhone app offers only the email. */
const reported=new Set();
const canReport=()=>!!(window.HL_CONFIG&&window.HL_CONFIG.url)&&!window.HL_NO_REPORT;
/* The sheet may open on top of the result, which comes back untouched (only the name on it changes). */
function openPlayer(){
  const o=$('#ov'),under=o.hidden?null:[...o.childNodes],gid=G&&G.gid;
  const close=()=>{
    if(!under){closeOv();return}
    o.replaceChildren(...under);const b=$('#repBtn');if(b)b.focus({preventScroll:true});
    o.querySelectorAll('[data-nm]').forEach(e=>{const p=byPid(e.dataset.nm);if(p)e.textContent=e.dataset.wins?uiText('{name} wins!',{name:p.name}):p.name});
  };
  const show=pid=>{
    const all=repOthers(),p=all.length===1?all[0]:all.find(q=>q.pid===pid);
    if(!all.length||G.gid!==gid&&!p){close();return}
    const off=p&&repPids.has(p.pid);
    openOv(`<div class="sheet center has-x"><button class="ov-x" id="ovX" aria-label="${uiHTML('Close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg></button>`+(p?
`<div class="rp-bean">${charSVG(pv(p),off?'scared':'idle')}</div><h2>${off?uiHTML('Blocked'):esc(p.name)}</h2>
<div class="rp-acts"><button class="btn ${off?'':'primary'} full" id="rpBlock">${uiHTML(off?'Unblock':'Block')}</button>${reported.has(p.pid)?`<button class="btn full" disabled>${uiHTML('Reported')}</button>`:canReport()?`<button class="btn full" id="rpSend">${uiHTML('Report')}</button>`:''}<a class="${canReport()?'link rp-mail':'btn full'}" id="rpMail" href="${esc(reportHref(p))}">${uiHTML('Report by email')}</a></div><p class="rp-to" dir="ltr">${MAILTO}</p>`
:`<h2>${uiHTML('Block or report')}</h2><div class="rp-acts">${all.map(q=>`<button class="btn full rp-row" data-rp="${esc(q.pid)}"><span class="lpic">${charSVG(pv(q),'idle')}</span><b>${esc(q.name)}</b></button>`).join('')}</div>`)+'</div>');
    $('#ovX').onclick=close;
    $$('[data-rp]').forEach(b=>b.onclick=()=>show(b.dataset.rp));
    if(!p)return;
    $('#rpBlock').onclick=()=>{const now=byPid(p.pid);if(!now){close();return}setBlocked(now,!off);sfx('pick');show(p.pid);announce(uiText(off?'Unblock':'Blocked'));render(true);schedule()/* a friends host frees the seat now */};
    {const s=$('#rpSend');if(s)s.onclick=async()=>{s.disabled=true;sfx('pick');const ok=await trackReport({k:isPub?1:2,n:G.players.length,nm:String(repOrig[p.pid]||p.name).slice(0,12),p:p.pid});if(ok)reported.add(p.pid);if(!s.isConnected)return;/* only say it when it has arrived */
      if(ok){announce(uiText('Reported'));show(p.pid)}else{s.disabled=false;s.textContent=uiText('Try again')}}}
  };
  show();
}
let tnN=Math.floor(Date.now()/1000),tnSeen={},popId=0,newHatIdx=null;
let babAt=0;
/* Other phones can send taunts as fast as they like: at most one babble sound per 300 ms. */
function babOk(){const n=Date.now();if(n-babAt<300)return false;babAt=n;return true}
function addPop(pid,e){
  if(repPids.has(pid))return;
  if(ui.pops.length>=24)return;
  const id=++popId;ui.pops.push({pid,e,id,until:Date.now()+1600});
  later(()=>{ui.pops=ui.pops.filter(x=>x.until>Date.now());render(true)},1660);
}
function popHTML(pid){
  const now=Date.now();
  return ui.pops.filter(x=>x.pid===pid&&x.until>now).map(x=>`<span class="taunt-pop" style="animation-delay:-${((1600-(x.until-now))/1000).toFixed(2)}s">${x.e}</span>`).join('');
}
function trackTaunts(){
  if(G&&G.bt)for(const pid in G.bt){
    const tn=G.bt[pid],k='b:'+pid+':'+G.gid;
    if(!(k in tnSeen)){tnSeen[k]=view==='game'&&G.phase!=='lobby'?0:tn.n}
    if(tn.n>tnSeen[k]){tnSeen[k]=tn.n;addPop(pid,TAUNTS[tn.e]);const p=byPid(pid);if(!repPids.has(pid)&&babOk())sfx('babble'+rnd(1,3),{rate:0.9+((p?p.c:0)%6)*0.07})}
  }
  for(const [pid,v] of peerMap){
    const tn=v.pres.tn,n=tn&&Number.isInteger(tn.n)?tn.n:0;
    if(!(pid in tnSeen)){tnSeen[pid]=n;continue}
    if(n>tnSeen[pid]){
      tnSeen[pid]=n;
      if(Number.isInteger(tn.e)&&tn.e>=0&&tn.e<TAUNTS.length){
        addPop(pid,TAUNTS[tn.e]);botHear(pid,tn.e);
        const p=byPid(pid);if(!repPids.has(pid)&&babOk())sfx('babble'+rnd(1,3),{rate:0.9+((p?p.c:0)%6)*0.07});
      }
    }
  }
}
function tauntSend(e){
  if(Date.now()<ui.tauntUntil||!G)return;
  tnN++;setP({tn:{n:tnN,e}});addPop(PID,TAUNTS[e]);botHear(PID,e);
  sfx('babble'+rnd(1,3),{rate:babRate()});
  ui.tauntUntil=Date.now()+1500;later(()=>render(true),1530);render(true);
}
function tauntBar(){
  const dis=Date.now()<ui.tauntUntil;
  return `<div class="taunt-bar" role="group" aria-label="${uiHTML("Taunts")}">${TAUNTS.map((e,i)=>`<button class="taunt-btn" data-tn="${i}" aria-label="${uiHTML(TAUNT_NAMES[i])}" ${dis?'disabled':''}>${e}</button>`).join('')}</div>`;
}
/* True the first time a finished game is counted under this name. Two tabs of one browser can each show a finished game, and both are looked at every second: remembering only the last one paid them in turns, for ever. So the last 20 are kept, and each tab also remembers its own. */
const counted=new Set();
function once(name,game){
  const k=LSK(name),was=LS.get(k),list=Array.isArray(was)?was:was?[was]:[];
  if(counted.has(k+game)||list.includes(game))return false;
  counted.add(k+game);LS.set(k,[...list,game].slice(-20));return true;
}
function countWin(){
  if(!once('hl-lastwin',G.gid+':'+G.en))return;
  pwEarn();
  const prev=winsN(),now=prev+1;LS.set(LSK('hl-wins'),now);
  newHatIdx=null;
  for(let i=6;i<hatCount();i++){const nd=HAT_NEED[i]||99;if(nd>prev&&nd<=now)newHatIdx=i}
}
function awardsHTML(){
  const st=G.st||{},rows=[];
  const best=(i,min)=>{let b=null,bv=null;for(const p of G.players){const a=st[p.pid];if(!a||a[i]==null)continue;const v=a[i];if(bv===null||(min?v<bv:v>bv)){b=p;bv=v}}return b?{p:b,v:bv}:null};
  const add=(name,r,txt)=>{if(r)rows.push(`<div class="award"><span class="aw-bean">${charSVG(pv(r.p),'idle')}</span><span class="aw-txt"><b>${uiHTML(name)}</b><span class="aw-who"><span data-nm="${esc(r.p.pid)}">${esc(r.p.name)}</span>${botTag(r.p)}</span></span><span class="aw-stat">${txt}</span></div>`)};
  let r=best(1);if(r&&r.v>0)add('Most deadly',r,uiHTML(HLI18n.pluralKey('{count} kill','{count} kills',r.v),{count:fmt(r.v)}));
  r=best(2);if(r&&r.v>0)add('Worst guesser',r,uiHTML(HLI18n.pluralKey('{count} miss','{count} misses',r.v),{count:fmt(r.v)}));
  r=best(3,true);if(r)add('Closest call',r,uiHTML('{count} left',{count:fmt(r.v)}));
  r=best(0);if(r&&r.v>0)add('Most curious',r,uiHTML(HLI18n.pluralKey('{count} question','{count} questions',r.v),{count:fmt(r.v)}));
  return rows.length?`<div class="awards">${rows.slice(0,4).join('')}</div>`:'';
}
const byPid=pid=>G&&G.players.find(p=>p.pid===pid);
/* My own seat was taken over by a bot while I was away (see takeOver). It keeps my pid, so wins and rating must not count for me. */
const replaced=()=>{const m=byPid(PID);return !!(m&&m.bot)};
function kn(aPid,tPid){
  if(!G)return{lo:1,hi:10000,x:[]};
  const m=G.kn&&G.kn[aPid],k=m&&m[tPid];
  if(k)return k;
  const f={lo:1,hi:G.max,x:[]};
  if(isHost){if(!G.kn)G.kn={};if(!G.kn[aPid])G.kn[aPid]={};G.kn[aPid][tPid]=f}
  return f;
}
function vw(aPid,t){const k=kn(aPid,t.pid);return Object.assign({},t,{lo:k.lo,hi:k.hi,x:k.x})}
function mv(t){return vw(PID,t)}
function setDanger(){
  if(!G)return;
  const ls=Math.max(50,G.max*0.02);
  for(const p of G.players){
    if(!p.a){p.dg=0;continue}
    let m=Infinity;
    for(const o of G.players)if(o.a&&o.pid!==p.pid){const l=left(vw(o.pid,p));if(l<m)m=l}
    p.dg=m<=10?3:m<=ls?2:m<=G.max*0.2?1:0;
  }
}
const zone=p=>p.hi-p.lo+1<=10;
const left=p=>{let n=p.hi-p.lo+1;if(n<=10)n-=p.x.filter(v=>v>=p.lo&&v<=p.hi).length;return n};
const candList=p=>{const o=[];for(let n=p.lo;n<=p.hi;n++)if(!p.x.includes(n))o.push(n);return o};
const getPres=pid=>pid===PID?myPres:(peerMap.get(pid)||{}).pres;

/* ---------- Network ---------- */
/* This phone's own line is up: the server answered after that moment. When somebody goes silent, this tells their dropout from mine. */
const lineUp=since=>connected&&navigator.onLine!==false&&(!R||!R.answered||R.answered(since));
/* Joining phone: the host went silent. Remember who it was. In a friends room this phone keeps waiting, because a locked iPhone is silent too and comes back. In a rated duel, closing the app now is not a dodge, so the saved loss goes, but only once my own line is known to be up. Just after waking, or after my own line was away, give the host a moment to be heard. */
let hostGone=null,hostPid='',wokeAt=0;
function hostSilent(){
  if(G&&(!isPub||G.phase==='secrets'||G.phase==='play')){const o=byPid(hostPid);hostGone={gid:G.gid,name:o?o.name:'',at:Date.now(),up:0,sure:0}}
  if(!hostGone||hostGone.sure||!lineUp(hostGone.at))return;
  const now=Date.now();
  if(!hostGone.up){hostGone.up=1;if(now-hostGone.at>3000)lineBackAt=now}/* the server took that long to answer: my line was away too, even if it looked open */
  if(now-Math.max(wokeAt,lineBackAt)>5000){hostGone.sure=1;pendClear(hostGone.gid)}
}
function setP(patch){
  for(const k in patch){if(patch[k]===null)delete myPres[k];else myPres[k]=patch[k]}
  if(R)R.presence(patch).catch(()=>{});
  schedule();
}
function rebuildPeers(list){
  peerMap=new Map();
  for(const p of list){
    if(p.isMe)continue;
    const pr=p.presence||{};
    if(pr.code!==code||!okPid(pr.pid)||pr.pid===PID)continue;
    const prev=peerMap.get(pr.pid);
    if(!prev||p.updatedAt>prev.updatedAt)peerMap.set(pr.pid,{pres:pr,updatedAt:p.updatedAt,heard:p.heard});
    lastSeen[pr.pid]=Date.now();
  }
}
async function connectRoom(session){
  const ns=roomNS;
  let r;
  try{r=await ns.join('hl-'+code.toLowerCase())}catch(e){r=ns}
  if(session!==leaveSeq){
    try{if(r!==ns&&r.leave)await r.leave()}catch(e){}
    return;
  }
  R=r;
  const disconnected=()=>{if(session===leaveSeq){connected=false;schedule()}};
  R.onPeers(ch=>{if(session===leaveSeq){rebuildPeers(ch.peers);schedule()}},disconnected);
  if(R.onConnection)R.onConnection(c=>{if(session===leaveSeq){if(c){if(!connected)lineBackAt=Date.now();lineUpAt=lineUpAt||Date.now();discSince=0}connected=c;schedule()}},disconnected);
  R.presence(myPres).catch(()=>{});
}
let updBurst=0,updT=0;
/* Loop breaker: more than 120 updates in one second means something is feeding itself. Drop to a slow timer so the phone never freezes. */
function schedule(){
  if(sched)return;sched=true;
  const now=Date.now();if(now-updT>1000){updT=now;updBurst=0}
  if(++updBurst>120){setTimeout(()=>{sched=false;update()},250);return}
  queueMicrotask(()=>{sched=false;update()});
}
/* Never trust game state from the network: force every field to the type and range the screens expect. */
function cleanG(g){
  try{
    if(!g||typeof g!=='object'||!Array.isArray(g.players))return null;
    const int=(v,d,lo,hi)=>Number.isInteger(v)?Math.min(hi,Math.max(lo,v)):d;
    const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
    const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
    if(!['lobby','secrets','play','over'].includes(g.phase))return null;
    g.max=[100,1000,10000,100000].includes(g.max)?g.max:10000;g.pub=g.pub?1:0;g.forfeit=int(g.forfeit,g.forfeit?1:0,0,2);
    const hats=typeof hatCount==='function'?hatCount():12;
    g.players=g.players.slice(0,6).filter(p=>p&&typeof p==='object'&&okPid(p.pid)).map(p=>{
      for(const k in p){const v=p[k];if(k!=='name'&&(typeof v==='object'||typeof v==='function'||(typeof v==='string'&&v.length>40)))delete p[k]}
      p.name=safeName(clean(p.name)||'Player',!g.pub);repFix(p);p.c=int(p.c,0,0,5);p.k=p.k==null?null:int(p.k,0,0,hats-1);
      p.dg=int(p.dg,0,0,3);if('el' in p)p.el=int(p.el,ELO0,100,3000);
      p.a=p.a?1:0;p.bot=p.bot?1:0;p.hb=p.hb?1:0;p.ez=p.ez?1:0;p.sh=p.sh?1:0;p.fz=p.fz?1:0;p.d=DEATHS.includes(p.d)?p.d:'';
      if('co' in p)p.co=int(p.co,0,0,99999);return p});
    if(!g.players.length)return null;
    const ids=new Set(g.players.map(p=>p.pid)),key=k=>ids.has(k);
    {const o={};
      for(const a in obj(g.kn)){
        if(!key(a))continue;
        const m=obj(g.kn[a]),r={};
        for(const t in m){
          const k=m[t];if(!key(t)||!k||typeof k!=='object'||!Number.isInteger(k.lo)||!Number.isInteger(k.hi))continue;
          const lo=int(k.lo,1,1,g.max);
          r[t.slice(0,40)]={lo,hi:int(k.hi,g.max,lo,g.max),x:Array.isArray(k.x)?k.x.filter(Number.isInteger).slice(0,40):[]};
        }
        o[a.slice(0,40)]=r;
      }
      g.kn=o}
    {const o={},b=obj(g.bt);let c=0;for(const k in b){const t=b[k];if(!key(k)||c++>=6||!t||!Number.isInteger(t.n)||!Number.isInteger(t.e)||t.e<0||t.e>5)continue;o[k.slice(0,40)]={n:int(t.n,0,0,1e6),e:t.e}}g.bt=o}
    g.gid=str(g.gid,24);g.turn=int(g.turn,0,0,g.players.length-1);g.seq=int(g.seq,0,0,1e9);
    g.stage=['await','show','wheel','power'].includes(g.stage)?g.stage:'await';
    g.en=int(g.en,0,0,1e9);g.asked=int(g.asked,0,0,1e9);g.turnNo=int(g.turnNo,0,0,1e9);g.pwTurn=int(g.pwTurn,-1,-1,1e9);
    g.sub=Array.isArray(g.sub)?g.sub.filter(s=>typeof s==='string').slice(0,12).map(s=>s.slice(0,40)):[];
    g.subN=int(g.subN,g.sub.length,0,12);g.timer=[0,20,40].includes(g.timer)?g.timer:0;
    g.win=typeof g.win==='string'?g.win.slice(0,40):null;g.bs=typeof g.bs==='number'?g.bs:0.5;
    if(g.q){const q=g.q;
      if(typeof q!=='object'||!['ask','guess','askall'].includes(q.t)||typeof q.a!=='string'||(q.t!=='askall'&&typeof q.tg!=='string'))g.q=null;
      else{q.dir=q.dir==='l'?'l':'h';q.x=int(q.x,1,0,g.max);q.n=int(q.n,1,0,g.max);q.seq=int(q.seq,0,0,1e9);
        if(q.t==='askall'){q.tg='';const xs={};for(const k in obj(q.xs)){if(!key(k))continue;if(Number.isInteger(q.xs[k]))xs[k.slice(0,40)]=int(q.xs[k],1,1,g.max)}q.xs=xs}}}
    if(g.ev){const e=g.ev;
      if(typeof e!=='object'||typeof e.t!=='string')g.ev=null;
      else{e.id=int(e.id,0,0,1e9);e.t=e.t.replace(/[^a-z]/g,'').slice(0,12);e.a=str(e.a,40);e.tg=str(e.tg,40);
        e.n=int(e.n,0,0,g.max);e.x=int(e.x,0,0,g.max);e.k=DEATHS.includes(e.k)?e.k:'anvil';e.dir=e.dir==='l'?'l':'h';e.ans=e.ans?1:0;
        if(e.t==='askall'){const rs={};for(const k in obj(e.rs)){if(!key(k))continue;const v=e.rs[k];if(v&&typeof v==='object'&&Number.isInteger(v.x))rs[k.slice(0,40)]={x:int(v.x,1,0,g.max),ans:v.ans?1:0}}e.rs=rs;e.bl=Array.isArray(e.bl)?e.bl.filter(z=>typeof z==='string').map(z=>z.slice(0,40)).slice(0,6):[]}}}
    const st={};for(const k in obj(g.st)){const v=g.st[k];if(key(k)&&Array.isArray(v))st[k.slice(0,40)]=v.slice(0,4).map(n=>Number.isInteger(n)?n:null)}g.st=st;
    const bx={};for(const k in obj(g.bx)){if(!key(k))continue;bx[k]={};for(const j in obj(g.bx[k]))if(key(j)&&Number.isInteger(g.bx[k][j]))bx[k][j]=g.bx[k][j]}g.bx=bx;
    const pk={};for(const k in obj(g.pk)){if(!key(k))continue;pk[k]={};for(const j in obj(g.pk[k]))if(key(j)&&(g.pk[k][j]==='odd'||g.pk[k][j]==='even'))pk[k][j]=g.pk[k][j]}g.pk=pk;
    if(g.pr){const r=g.pr;
      if(typeof r!=='object'||!['snap','peek'].includes(r.k))g.pr=null;
      else{r.id=str(String(r.id),24);r.by=str(r.by,40);r.need=Array.isArray(r.need)?r.need.filter(s=>typeof s==='string').slice(0,6).map(s=>s.slice(0,40)):[];r.until=typeof r.until==='number'?r.until:0;if(r.tg!=null)r.tg=str(r.tg,40)}}
    return g;
  }catch(e){return null}
}
function update(){
  keepAwake();
  if(view==='game'){
    if(!isHost&&G&&G.pub&&G.phase==='over'&&byPid(PID)&&!replaced()){/* a finished duel stays on this phone, whatever the host does next: the result sheet and Play again need it */}
    else if(!isHost){
      let h=null;for(const v of peerMap.values())if(v.pres.role==='host'&&v.pres.game&&typeof v.pres.game==='object')h=v;
      if(h&&blocked(h.pres.pid)){
        const g=h.pres.game,inIt=!isPub&&Array.isArray(g.players)&&g.players.some(p=>p&&p.pid===PID);
        if(g.phase==='lobby'||(!G&&!inIt)){if(isPub){h=null;if(qp&&qp.skip)qp.skip()/* leave at once, before that phone starts */}else{leaveGame().then(()=>{ui.homeErr=blkList.includes(h.pres.pid)?'You blocked the host':'The host left';render(true)});return}}
      }
      const m=G&&byPid(PID),live=G&&G.pub&&G.phase==='play'&&m&&!replaced(),won=duelWon();
      const quit=h&&h.pres.gone&&live&&(m.a||won!==null); // the host left on purpose mid-duel: the stayer wins, as on the host's side. After a knockout that decides.
      if(h&&h.pres.gone&&!quit){const wp=G&&G.pub;eloSkip=true;leaveGame().then(()=>{if(!wp)ui.homeErr='The host left';render(true)});return}
      if(h){hostSeenAt=Date.now();hostGone=null;hostPid=h.pres.pid}
      else if(live)hostGone=null; // duelWatch decides how long to wait
      else if(isPub&&hostSeenAt&&Date.now()-hostSeenAt>(window.HL_TEST_HOSTLOST_MS||60000)){hostSeenAt=0;const wp=G&&G.pub;eloSkip=true;leaveGame().then(()=>{if(!wp)ui.homeErr='Lost the host';render(true)});return}
      else hostSilent();
      if(quit||(live&&!h&&won!==null)){G.phase='over';G.win=won===false?G.players.find(p=>p.pid!==PID).pid:PID;G.forfeit=won===null?1:0}
      else if(!h&&live){/* the duel as last seen */}
      else G=h?cleanG(h.pres.game):null;
      if(G&&G.pub&&!isPub)G.pub=0; // a rated room is only one this phone joined through Play
      if(G&&G.pub&&G.phase==='play'&&replaced()&&eloPlayGid===G.gid){byPid(PID).bot=0;G.phase='over';G.win=G.players.find(p=>p.pid!==PID).pid;G.forfeit=2} // an older host gave my seat away: I was gone for too long
      const dv=duelWatch();if(dv){duelSettle(dv);if(dv==='void')return}
    } else {hostTick();if(leaving)return}
    syncSecret();preUse();answerIfAsked();rqTick();try{pwAnswer()}catch(e){}playNewEvent();a11Watch();stateSounds();if(window.showdownTick)try{showdownTick()}catch(e){}
    if(G&&G.phase==='play'&&G.stage==='await'){const k=G.gid+':'+G.seq;if(ui.timerSeq!==k){ui.timerSeq=k;ui.timerStart=Date.now()}if(isHost&&!G.timer&&turnSaved!==k){turnSaved=k;saveHost()}}
    if(G&&G.seq!==ui.seq){ui.seq=G.seq;ui.target=null;ui.step='dir';ui.num=ui.typed='';ui.err=''}
    if(G&&G.phase==='play'&&G.stage==='wheel'&&ui.wheel!==G.gid){ui.wheel=G.gid;showWheel()}
    if(G&&G.phase==='over'&&G.win===PID&&!replaced())try{countWin()}catch(e){}
    if(G&&G.phase==='play'&&G.pub&&!replaced()){eloPlayGid=G.gid;const w=duelWon();if(w===null)eloPend();else duelBook(w)}
    if(G&&G.phase==='over'){const w=G.win===PID;if(!replaced()){if(G.pub)eloApply(w);stGame(w,true);stDaily()}if(G.pub)pendClear(G.gid)}
    if(G&&G.phase==='over')try{botGameDone()}catch(e){}
    try{trackTaunts()}catch(e){}
    trackTick();
    if(!leaving&&G&&G.phase==='play'&&HLAds.can()&&byPid(PID)&&!replaced())adRound=G.gid;
    if(!leaving&&G&&G.phase==='over'){
      const round=G.gid;
      const current=()=>!leaving&&view==='game'&&G&&G.gid===round&&G.phase==='over'&&!replaced();
      if(adRound===round&&(G.forfeit||document.hidden||navigator.onLine===false))adRound=null;
      if(winShown!==round&&winPending!==round&&!replaced()){
        winPending=round;
        later(function show(){
          const wait=rqWait()?300:sceneEnd-Date.now();if(wait>0&&current()){later(show,wait+300);return} // the scene is still on: the winner left early
          if(winPending===round)winPending=null;
          if(!current()||winShown===round)return;
          winShown=round;
          const ad=adRound===round&&!!G.pub&&!!byPid(PID)&&HLAds.due(newHatIdx!==null||!!(eloLast&&eloLast.gid===round&&eloLast.up));
          if(adRound===round)adRound=null;
          if(!ad){showWinner();return}
          // The ad comes before the result and its buttons, never on top of them. Without a loaded ad the result comes at once, and an ad that hangs does not hold it back.
          let seen=false;const result=()=>{if(!seen&&current()){seen=true;showWinner()}};
          const rest=on=>{document.body.style.pointerEvents=on?'none':''};rest(true); // a finger still tapping faces must not land on the ad
          setTimeout(()=>{rest(false);HLAds.finished(round,()=>!seen&&current()&&!document.hidden&&navigator.onLine!==false).then(result)},AD_REST);
          later(result,AD_REST+(window.HL_TEST_AD_WAIT||10000));
        },900);
      }
    }
  }
  render();
}

function stateSounds(){
  try{
    if(!G)return;
    if(G.phase==='lobby'){
      const L=sfxSeen.lobby,n=G.players.length;
      if(L.gid===G.gid){if(n>L.n)sfx('join');else if(n<L.n)sfx('leave')}
      L.gid=G.gid;L.n=n;
    } else sfxSeen.lobby.gid=null;
    if(G.phase==='play'&&G.stage==='await'){
      const key=G.gid+':'+G.seq;
      if(!sfxSeen.seq.has(key)){
        sfxSeen.seq.add(key);
        const cur=G.players[G.turn];
        if(G.seq===1&&!sfxSeen.go.has(G.gid)){sfxSeen.go.add(G.gid);sfx('vo_go')}
        else if(cur&&cur.pid===PID&&G.sub&&G.sub.length===G.subN){sfx('yourturn');haptic('tap')}
      }
    }
    if(G.phase==='play'&&G.players.length>=3&&G.players.filter(p=>p.a).length===2&&!sfxSeen.final.has(G.gid)){sfxSeen.final.add(G.gid);sfx('vo_final',{delay:0.6})}
    heartCheck();
  }catch(e){}
}
function heartOn(){
  if(!G||G.phase!=='play'||G.stage!=='await'||!G.sub||!G.sub.length)return 0;
  const t=byPid(G.sub[0]),cur=G.players[G.turn];
  if(!t||!t.a||!cur||(cur.pid!==PID&&t.pid!==PID))return 0;
  const v=vw(cur.pid,t);
  if(!zone(v))return 0;
  return left(v)<=3?600:900;
}
function heartCheck(){
  const per=heartOn();
  if(!per){if(hbTimer){clearInterval(hbTimer);hbTimer=null;hbPeriod=0}return}
  if(hbTimer&&hbPeriod===per)return;
  clearInterval(hbTimer);hbPeriod=per;
  const beat=()=>{if(!heartOn()){clearInterval(hbTimer);hbTimer=null;hbPeriod=0;return}sfx('heart');sfx('heart',{delay:0.18})};
  hbTimer=setInterval(beat,per);beat();
}
function sceneMs(k){return (typeof SCENE_MS!=='undefined'&&SCENE_MS&&SCENE_MS[k])||3900}
function deathSfx(k){
  const d=(window.DEATH_SFX&&window.DEATH_SFX[k])||[];
  d.forEach(x=>sfx(x[0],{delay:x[1],rate:x[2]||1,vol:x[3]==null?1:x[3]}));
  later(()=>haptic('thud'),Math.round(hapticImpactAt(k)*1000));
}

/* ---------- Host engine ---------- */
function newLobby(){
  return{gid:uid(),phase:'lobby',max:1000,timer:0,players:[Object.assign({pid:PID,name:safeName(NAME||'Host',!isPub),c:0,bot:0,a:1,d:'',dg:0},myLook()||{})],st:{},
    turn:0,seq:0,stage:'await',q:null,ev:null,en:0,asked:0,win:null};
}
function publishG(){
  if(isHost&&G&&G.phase==='play')try{setDanger()}catch(e){}
  {const c=JSON.parse(JSON.stringify(G));c.players.forEach(p=>{if(repOrig[p.pid])p.name=repOrig[p.pid]});setP({game:c})}
  saveHost();
}
/* What the host needs to carry on after a reload, with the time this turn began. */
function saveHost(){if(!G.pub)LS.set('hl-host-'+code,{G,botSecrets,at:Date.now(),turn:ui.timerSeq,turnAt:ui.timerStart})}
function applyLooks(){
  let ch=false;
  for(const p of G.players){
    if(p.bot)continue;
    const l=p.pid===PID?myLook():validLook((getPres(p.pid)||{}).look);
    if(!l)continue;
    if(p.k!==l.k){p.k=l.k;ch=true}
    if(p.c!==l.c&&!G.players.some(q=>q!==p&&q.c===l.c)){p.c=l.c;ch=true}
  }
  return ch;
}
function freeColor(){for(let c=0;c<6;c++)if(!G.players.some(p=>p.c===c))return c;return 0}
/* Seconds a player gets for this turn. With the timer off that is still 75 while another person waits, and only the last 15 are shown. 0 = no limit: only bots are waiting.
   A friend who is out and has closed the game is not waiting. A living friend who drops off counts until a bot takes over. */
const OFF_SECS=75,OFF_SHOW=15;
function turnLimit(){
  if(G.timer>0)return G.timer;
  const cur=G.players[G.turn];
  return cur&&G.players.some(p=>{const pr=getPres(p.pid);return !p.bot&&p.pid!==cur.pid&&(p.a||(pr&&!pr.gone))})?OFF_SECS:0;
}
/* Timer off, host side: ms until the turn is taken. It counts from the start of the turn, also after a reload or when a friend comes back, but the last 15 seconds are always shown first. */
function offWait(key){
  const now=Date.now();
  if(ui.timerSeq!==key){ui.timerSeq=key;ui.timerStart=now}
  ui.timerStart=Math.min(now,Math.max(ui.timerStart,now-(OFF_SECS-OFF_SHOW)*1000));
  return ui.timerStart+OFF_SECS*1000-now;
}
let wdSig='',wdAt=0,hostSeenAt=0,wakeLock=null;
/* Keep the screen on during a game so phones do not lock and drop out. */
function keepAwake(){
  const want=view==='game'&&document.visibilityState==='visible';
  try{const N=window.HLNative;if(N&&N.keepAwake&&keepAwake.n!==want){keepAwake.n=want;N.keepAwake(want)}}catch(e){} /* f02: app WebViews have no navigator.wakeLock; the native plugin does it, the web path below stays as fallback */
  try{
    if(want&&!wakeLock&&navigator.wakeLock){wakeLock=1;navigator.wakeLock.request('screen').then(l=>{wakeLock=l;l.addEventListener('release',()=>{wakeLock=null})}).catch(()=>{wakeLock=null})}
    else if(!want&&wakeLock&&wakeLock.release){wakeLock.release().catch(()=>{});wakeLock=null}
  }catch(e){wakeLock=null}
}
/* Watchdog: a state that should move by itself (showing a result, the wheel, a power, a pending question) may never sit longer than 25 s. */
function watchdog(){
  if(!G||G.phase!=='play'){wdSig='';return false}
  const sig=[G.gid,G.stage,G.seq,G.en,G.q?1:0,G.pr?1:0].join(':');
  if(sig!==wdSig){wdSig=sig;wdAt=Date.now();return false}
  const wc=G.players[G.turn];const selfMoving=G.stage!=='await'||!!G.q||!!(wc&&wc.bot);
  if(!selfMoving||Date.now()-wdAt<(window.HL_TEST_WD_MS||25000))return false;
  wdAt=Date.now();
  if(G.stage==='wheel'){beginTurn();return true}
  G.pr=null;
  if(G.q){G.q=null;if(G.sub&&G.sub.length)G.sub.shift()}
  G.stage='show';const s=G.seq;later(()=>advance(s),300);
  return true;
}
const FILL_NAMES=['Mia','Leo','Zoe','Kai','Ava','Max','Ivy','Sam','Noa','Eli','Luna','Theo','Ruby','Finn','Maya','Jude','Nova','Otis','Remy','Cleo'];
function addFillBot(){
  if(G.players.length>=6)return;
  const nm=freshName(G.players.map(p=>p.name));
  const np={pid:'bot-'+uid(),name:nm,c:freeColor(),bot:1,hb:1,a:1,d:'',dg:0};
  const k=fillLook();if(k!=null)np.k=k;
  np.el=Math.min(3000,Math.max(100,myElo()+rnd(-80,80)));
  repFix(np);G.players.push(np);
}
/* Public room pacing (host side): fill bots at 1.5, 2.5, 3.5 steps, start 1.5 s after 4 players. Returns true when the game was started. */
let pubAt=0,pubFills=0,pubFullAt=0,pubJit=0;
/* The very first Play duel of a phone gets to the first question fast: the built-in rival sits down after 1 s, and against that rival the new player asks first, without the wheel.
   Real people still come first: the room stays open to them until the number is picked (at most as long as in any other duel), and whoever joins gets the rival's seat. Then the duel is like any other. Both facts stay on this phone. */
let pubNew=false,firstGid='';
const firstDuel=()=>!(LS.get(LSK('hl-elo-n'))|0)&&!LS.get(LSK('hl-lastwin'));
function pubTick(){
  const step=window.HL_TEST_FILL_MS||2000,now=Date.now();
  if(!pubAt){pubAt=now;pubFills=0;pubFullAt=0;pubJit=Math.random()*1.5;pubNew=firstDuel()}
  if(G.max!==playMode().max)G.max=playMode().max;
  if(G.timer!==40)G.timer=40;
  if(G.players.length<PUB_N&&pubFills<PUB_N-1&&now-pubAt>=step*(pubNew?0.5:2.5+pubJit+pubFills)){pubFills++;addFillBot();publishG()}
  if(G.players.length>=PUB_N){
    if(!pubFullAt)pubFullAt=now;
    const short=pubNew&&G.players.some(p=>p.bot);
    if(now-pubFullAt>=(short?700:1500)&&!(short&&picking()&&now-pubAt<step*(2.5+pubJit))){pubFullAt=0;hostStart();return true}
  } else pubFullAt=0;
  return false;
}
function hostTick(){
  if(!G)return;
  botLifeTick();
  const dv=duelWatch();if(dv&&G.phase==='play'){duelSettle(dv);return}if(dv&&dv!=='win'){duelSettle('void');return}
  if(duelBlind()){wdAt=Date.now();return}
  if(watchdog()){publishG();return}
  let ch=false;
  const me=byPid(PID);const myNm=safeName(NAME||'Host',!G.pub);if(me&&me.name!==myNm){me.name=myNm;ch=true}
  if(me&&G.phase==='lobby'&&me.el!==myElo()){me.el=myElo();ch=true}
  if(G.phase==='lobby'&&mode==='online'){
    for(const [pid,v] of peerMap){
      if(v.pres.role!=='player'||v.pres.gone||blocked(pid))continue;
      const nm0=clean(v.pres.name)||'Player',nm=safeName(nm0,!G.pub);
      const p=byPid(pid);
      if(p){if((repOrig[pid]&&p.name==='Bean'?repOrig[pid]:p.name)!==nm){p.name=nm;repFix(p);ch=true}}
      if(!p&&G.pub&&pubNew&&G.players.length>=PUB_N){const b=G.players.findIndex(q=>q.bot);if(b>0){G.players.splice(b,1);pubFills=pubFullAt=0}}
      if(!p&&G.players.length<(G.pub?PUB_N:6)){const l=validLook(v.pres.look);const np={pid,name:nm,el:Number.isInteger(v.pres.el)?Math.min(3000,Math.max(100,v.pres.el)):ELO0,c:l&&!G.players.some(q=>q.c===l.c)?l.c:freeColor(),bot:0,a:1,d:'',dg:0};if(l)np.k=l.k;repFix(np);G.players.push(np);ch=true}
    }
    const before=G.players.length;
    G.players=G.players.filter(p=>p.bot||p.pid===PID||(peerMap.has(p.pid)&&!peerMap.get(p.pid).pres.gone&&!blocked(p.pid)));
    if(G.players.length!==before)ch=true;
  }
  if(G.phase==='lobby'&&applyLooks())ch=true;
  if(G.phase==='lobby'&&G.pub&&pubTick())return;
  if((G.phase==='secrets'||G.phase==='play')&&mode==='online'){
    for(const p of G.players){
      if(!p.a||p.bot||p.pid===PID||duelWon()!==null)continue;
      const pp=peerMap.get(p.pid);
      if(pp&&pp.pres.gone){if(G.pub&&G.phase==='play'&&G.players.length===2){G.phase='over';G.win=PID;G.forfeit=1;publishG();return} /* the opponent left a rated duel: I win */takeOver(p);ch=true}
      else if(pp)lastSeen[p.pid]=Date.now();
      else if(G.pub){if(dv){takeOver(p);ch=true}} // gone while the numbers are picked: nothing is at stake yet, a fill-in takes the seat
      else if(Date.now()-(lastSeen[p.pid]||Date.now())>(window.HL_TEST_GONE_MS||90000)){takeOver(p);ch=true}
    }
  }
  if(G.phase==='secrets'){
    const ready=G.players.every(p=>!p.a||(p.bot&&!(G.bw&&G.bw[p.pid]))||(getPres(p.pid)||{}).ready===G.gid);
    if(ready){G.phase='play';G.stage='wheel';G.seq=0;G.q=null;G.sub=[];G.subN=0;ch=true}
  }
  if(G.phase==='play'&&G.stage==='wheel'&&wheelSched!==G.gid){
    const g=G.gid;wheelSched=g;
    later(()=>{if(G&&G.gid===g&&G.phase==='play'&&G.stage==='wheel'){beginTurn();publishG()}},firstGid===g?1700:6000);
  }
  if(pwHostTick())ch=true;
  if(G.phase==='play'&&G.stage==='await'){
    const cur=G.players[G.turn];
    if(!cur.a&&!G.q){G.stage='show';const s0=G.seq;later(()=>advance(s0),600);publishG();return}
    if(!G.q){fixSub();if(!G.sub.length){G.stage='show';const s0=G.seq;later(()=>advance(s0),300);publishG();return}}
    if(!G.q){
      if(cur.bot){
        if(botSched!==G.seq||Date.now()-botAt>botWait+4000){const s=G.seq;botSched=s;botAt=Date.now();botWait=botWaitMs(cur);later(()=>{if(G&&G.seq===s&&G.stage==='await'&&!G.q&&G.phase==='play'){const c=G.players[G.turn];if(!c||!c.bot||!c.a)return;G.q=botChoose(c);if(!G.q){G.sub.shift();G.stage='show';later(()=>advance(s),300)}publishG()}},botWait)}
      } else {
        const act=(getPres(cur.pid)||{}).act;
        if(act&&act.gid===G.gid&&act.seq===G.seq&&validAct(cur,act)){
          G.q=act.t==='askall'?buildAskAll(cur,act.dir==='l'?'l':'h',act.x):{seq:G.seq,a:cur.pid,tg:act.tg,t:'guess',n:act.n};ch=true;
        } else if(turnLimit()&&timerSched!==G.gid+':'+G.seq){
          const key=G.gid+':'+G.seq,hold=holdN;timerSched=key;
          later(()=>{
            if(hold!==holdN)return;
            if(duelBlind()){timerSched='';return}
            if(!G||G.gid+':'+G.seq!==key||G.phase!=='play'||G.stage!=='await'||G.q)return;
            if(!turnLimit()){timerSched='';return} // nobody is waiting now: look again if someone comes back
            const c=G.players[G.turn];if(!c||!G.sub||!G.sub.length)return;
            if(isAsk(G.sub[0])){
              const f=focusOf(c.pid);if(!f)return;const v=vw(c.pid,f);
              G.q=buildAskAll(c,'h',Math.floor((v.lo+v.hi-1)/2));
            } else {
              const t=byPid(G.sub[0]);if(!t)return;
              const v=vw(c.pid,t),cl=candList(v);if(!cl.length){G.sub.shift();G.stage='show';const s1=G.seq;later(()=>advance(s1),300);publishG();return}
              G.q={seq:G.seq,a:c.pid,tg:t.pid,t:'guess',n:cl[rnd(0,cl.length-1)]};
            }
            publishG();
          },window.HL_TEST_TIMER_MS||(G.timer>0?G.timer*1000:offWait(key)));
        }
      }
    }
    if(G.q&&G.q.t==='askall'){
      if(hostAskAll())return;
    } else if(G.q){
      const tg=byPid(G.q.tg);
      if(!tg||!tg.a){G.q=null;ch=true}
      else if(tg.sh){resolve({blocked:1});return}
      else if(tg.bot){
        if(qSched!==G.seq){const s=G.seq;qSched=s;later(()=>{if(G&&G.q&&G.q.seq===s&&G.q.t==='guess'){const b=botSecrets[tg.pid];resolve({hit:b===G.q.n})}},800)}
      } else {
        const rep=(getPres(tg.pid)||{}).rep;
        if(rep&&rep.gid===G.gid&&rep.seq===G.seq){resolve(rep);return}
      }
    }
  }
  if(ch)publishG();
}
function validAct(cur,a){
  if(!G.sub||!G.sub.length)return false;
  if(a.t==='askall'){
    if(!isAsk(G.sub[0]))return false;
    const f=focusOf(cur.pid);
    if(!f||a.tg!==f.pid||!Number.isInteger(a.x))return false;
    const t=vw(cur.pid,f);
    return a.dir==='l'?(a.x>=t.lo+1&&a.x<=t.hi):(a.x>=t.lo&&a.x<=t.hi-1);
  }
  if(a.tg!==G.sub[0])return false;
  const t0=byPid(a.tg);
  if(!t0||!t0.a||t0.pid===cur.pid)return false;
  const t=vw(cur.pid,t0);
  if(a.t==='guess')return zone(t)&&Number.isInteger(a.n)&&a.n>=t.lo&&a.n<=t.hi&&!t.x.includes(a.n);
  return false;
}
function pickDeath(){const recent=G.players.map(p=>p.d).filter(Boolean).slice(-3);const pool=DEATHS.filter(k=>SCENES[k]&&!recent.includes(k));return pool[rnd(0,pool.length-1)]}
/* alive opponents of pid in circle order; nzOpp = those NOT in the guess zone from pid's views */
function oppsOf(pid){
  const n=G.players.length,i0=G.players.findIndex(p=>p.pid===pid),o=[];
  for(let k=1;k<n;k++){const p=G.players[(i0+k)%n];if(p.a&&p.pid!==pid)o.push(p)}
  return o;
}
function nzOpp(pid){return oppsOf(pid).filter(o=>!zone(vw(pid,o)))}
/* Turn steps: '*' asks everyone, '*'+pid asks just that player, a bare pid is a guess at that player. */
function isAsk(s){return typeof s==='string'&&s[0]==='*'}
function askTg(pid){
  const c=G&&G.players[G.turn],s=c&&c.pid===pid&&G.sub&&G.sub[0],one=isAsk(s)&&s.length>1?s.slice(1):'';
  return nzOpp(pid).filter(o=>!one||o.pid===one);
}
function focusOf(pid){
  let best=null,bn=0;
  for(const o of askTg(pid)){const v=vw(pid,o),sz=v.hi-v.lo+1;if(sz>bn){bn=sz;best=o}}
  return best;
}
function buildAskAll(c,dir,x){
  const f=focusOf(c.pid),fv=vw(c.pid,f),xs={};
  for(const o of askTg(c.pid))xs[o.pid]=o.pid===f.pid?x:spreadX(x,fv,vw(c.pid,o),dir);
  return{seq:G.seq,a:c.pid,tg:'',t:'askall',dir,xs};
}
/* drop dead targets, drop '*' steps with nobody left to ask (then everyone in the zone gets a guess step) */
function fixSub(){
  const cur=G.players[G.turn];if(!cur||!Array.isArray(G.sub))return;
  const before=G.sub.length;
  G.sub=G.sub.filter(s=>{if(s==='*')return true;const o=byPid(isAsk(s)?s.slice(1):s);return !!o&&o.a&&o.pid!==cur.pid&&(!isAsk(s)||!zone(vw(cur.pid,o)))});
  if(G.sub.includes('*')&&!nzOpp(cur.pid).length){
    G.sub=G.sub.filter(s=>s!=='*');
    for(const p of oppsOf(cur.pid))if(!G.sub.includes(p.pid))G.sub.push(p.pid);
  }
  G.subN=Math.max(G.sub.length,(G.subN||0)+G.sub.length-before);
}
let askAt={k:'',t:0};
function hostAskAll(){
  const q=G.q,k=G.gid+':'+q.seq;
  const a=byPid(q.a),min=a&&isFill(a)?600+fillHold():600;
  if(askAt.k!==k){askAt={k,t:Date.now()};later(()=>schedule(),min+50);later(()=>schedule(),6150)}
  const age=Date.now()-askAt.t;
  if(age<min)return false;
  const rep={};let wait=0;
  for(const pid in q.xs){
    const o=byPid(pid);if(!o||!o.a||o.sh||o.bot)continue;
    const r=(getPres(pid)||{}).rep;
    if(r&&r.gid===G.gid&&r.seq===q.seq&&typeof r.ans==='boolean')rep[pid]=r.ans;else wait++;
  }
  if(wait&&(age<6000||duelMute()))return false;
  resolveAll(rep);return true;
}
function resolveAll(rep){
  const q=G.q,a=byPid(q.a);if(!a)return;
  G.asked++;const id=++G.en;
  if(!G.st)G.st={};
  const sa=G.st[a.pid]||(G.st[a.pid]=[0,0,0,null]);sa[0]++;
  const rs={},bl=[];
  for(const pid in q.xs){
    const o=byPid(pid);if(!o||!o.a)continue;
    const x=q.xs[pid];
    if(o.sh){o.sh=0;bl.push(pid);continue}
    let yes;
    if(o.bot){const b=botSecrets[pid];yes=q.dir==='h'?b>x:b<x}
    else if(pid in rep)yes=!!rep[pid];
    else continue;
    const k=kn(a.pid,pid);
    if(q.dir==='h'){if(yes)k.lo=x+1;else k.hi=x}
    else{if(yes)k.hi=x-1;else k.lo=x}
    rs[pid]={x,ans:yes?1:0};
    const st=G.st[pid]||(G.st[pid]=[0,0,0,null]),lf=left(vw(a.pid,o));st[3]=st[3]==null?lf:Math.min(st[3],lf);
  }
  G.ev={id,t:'askall',a:a.pid,dir:q.dir,rs,bl};
  const si=(G.sub||[]).findIndex(isAsk);if(si>=0)G.sub.splice(si,1);
  G.q=null;G.stage='show';publishG();
  const s=G.seq;later(()=>advance(s),1500);
}
function resolve(res){
  const q=G.q;const a=byPid(q.a),t=byPid(q.tg);if(!a||!t)return;
  G.asked++;let delay=1900;const id=++G.en;
  if(!G.st)G.st={};
  const sa=G.st[a.pid]||(G.st[a.pid]=[0,0,0,null]),stt=G.st[t.pid]||(G.st[t.pid]=[0,0,0,null]);
  sa[0]++;
  if(res.blocked){
    t.sh=0;G.ev={id,t:'blocked',a:a.pid,tg:t.pid};
  } else if(res.hit){
    t.a=0;t.d=pickDeath();G.ev={id,t:'hit',a:a.pid,tg:t.pid,n:q.n,k:t.d};delay=sceneMs(t.d)+300;
  } else {
    kn(a.pid,t.pid).x.push(q.n);
    G.ev={id,t:'miss',a:a.pid,tg:t.pid,n:q.n};delay=1900;
  }
  if(G.ev.t==='hit')sa[1]++;else if(G.ev.t!=='blocked')sa[2]++;
  if(t.a){const lf=left(vw(a.pid,t));stt[3]=stt[3]==null?lf:Math.min(stt[3],lf)}
  {const si=(G.sub||[]).indexOf(q.tg);if(si>=0)G.sub.splice(si,1)}
  G.q=null;G.stage='show';publishG();
  const s=G.seq;later(()=>advance(s),delay);
}
function advance(s){
  if(!G||G.seq!==s||G.stage!=='show')return;
  const alive=G.players.filter(p=>p.a);
  if(alive.length<=1){G.phase='over';G.win=alive[0]?alive[0].pid:null;publishG();return}
  fixSub();
  if(!G.players[G.turn].a||!G.sub.length){pwPassTurn()}
  else{G.seq++;G.stage='await';G.q=null}
  publishG();
}
function nextAlive(i){const n=G.players.length;for(let k=0;k<n;k++){i=(i+1)%n;if(G.players[i].a)return i}return i}
function beginTurn(){
  if(!G.players[G.turn].a)G.turn=nextAlive(G.turn);
  const cur=G.players[G.turn],sub=[];
  const nz=nzOpp(cur.pid),st=G.st&&G.st[cur.pid];
  if(nz.length===1||(nz.length&&!(st&&st[0])))sub.push('*');
  else for(const o of nz)sub.push('*'+o.pid);
  for(const o of oppsOf(cur.pid))if(zone(vw(cur.pid,o)))sub.push(o.pid);
  G.sub=sub;G.subN=sub.length;G.seq++;G.turnNo=(G.turnNo||0)+1;G.stage='await';G.q=null;
}
/* A leaver becomes a hidden easy bot with a fresh secret that contradicts nobody. */
function takeOver(p){
  p.bot=1;p.hb=1;p.ez=1;
  if(G.phase!=='play'){botSecrets[p.pid]=rnd(1,G.max);return}
  let lo=1,hi=G.max;
  const askers=G.players.filter(o=>o.a&&o.pid!==p.pid);
  for(const o of askers){const k=kn(o.pid,p.pid);lo=Math.max(lo,k.lo);hi=Math.min(hi,k.hi)}
  if(lo>hi){lo=1;hi=G.max}
  const par=[];for(const o of askers){const v=G.pk&&G.pk[o.pid]&&G.pk[o.pid][p.pid];if(v)par.push(v)}
  const ok=(n,par2)=>askers.every(o=>!kn(o.pid,p.pid).x.includes(n))&&(!par2||par.every(v=>(v==='odd')===(n%2===1)));
  let c=[];
  for(let n=lo;n<=hi;n++)if(ok(n,true))c.push(n);
  if(!c.length)for(let n=lo;n<=hi;n++)if(ok(n,false))c.push(n);
  botSecrets[p.pid]=c.length?c[rnd(0,c.length-1)]:rnd(lo,hi);
}
function botChoose(me){
  const base={seq:G.seq,a:me.pid};
  if(isAsk(G.sub[0])){
    const dir=isFill(me)?botDirFor(me.pid):Math.random()<.5?'h':'l',xs={};
    for(const o of askTg(me.pid)){
      const t=vw(me.pid,o);
      const sk=me.ez?0.15:(G.pub&&me.hb&&Number.isInteger(me.el))?eloSkill(me.el):Math.max(0.1,Math.min(1,(G.bs==null?0.5:G.bs)+botLeaderBias(me.pid,o)));
      xs[o.pid]=isFill(me)?botAskX(t,sk,dir,G.max):botSplit(t,sk,dir,Math.random(),Math.random());
    }
    return{...base,tg:'',t:'askall',dir,xs};
  }
  const t0=byPid(G.sub[0]);if(!t0)return null;const t=vw(me.pid,t0);
  const c=candList(t);if(!c.length)return null;
  return{...base,tg:t.pid,t:'guess',n:c[rnd(0,c.length-1)]};
}
function hostStart(){
  G.gid=uid();G.phase='secrets';G.turn=rnd(0,G.players.length-1);G.seq=0;G.stage='await';G.q=null;G.sub=[];G.subN=0;G.ev=null;G.en=0;G.asked=0;G.win=null;G.st={};
  G.forfeit=0;
  botSecrets={};
  {const hn=G.players.filter(p=>!p.bot).length;G.bs=hn===1?botSkillBase():0.5}
  firstGid='';if(G.pub&&pubNew&&G.players.every(p=>p.bot||p.pid===PID)){firstGid=G.gid;G.turn=G.players.findIndex(p=>p.pid===PID)}
  G.kn={};
  for(const a of G.players){G.kn[a.pid]={};for(const t of G.players)if(t!==a)G.kn[a.pid][t.pid]={lo:1,hi:G.max,x:[]}}
  for(const p of G.players){Object.assign(p,{a:1,d:'',dg:0});lastSeen[p.pid]=Date.now();if(p.bot)botSecrets[p.pid]=isFill(p)?botSecretPick(G.max):rnd(1,G.max)}
  botLockInit();
  pwReset();
  publishG();
}

/* ---------- Every phone: secret, answering, events ---------- */
function syncSecret(){
  if(!G||!G.gid){mySecret=null;return}
  if(!mySecret||mySecret.gid!==G.gid){const s=LS.get('hl-sec-'+code+'-'+G.gid+'-'+PID);mySecret=s&&s.gid===G.gid?s:null}
  /* a reload keeps my number but forgets that I said I was ready: say it again, or number picking never ends */
  if(mySecret&&G.phase==='secrets'&&myPres.ready!==G.gid)setP({ready:G.gid});
}
function answerIfAsked(){
  if(!G||G.phase!=='play'||!G.q||!mySecret)return;
  const me=byPid(PID);if(!me||me.bot||!me.a)return;
  const q=G.q;
  if(q.t==='askall'){if(!q.xs||!Number.isInteger(q.xs[PID]))return}
  else if(q.tg!==PID)return;
  const r=myPres.rep;if(r&&r.gid===G.gid&&r.seq===q.seq)return;
  const s=mySecret.n;
  const rep={gid:G.gid,seq:q.seq};
  if(q.t==='askall')rep.ans=q.dir==='l'?s<q.xs[PID]:s>q.xs[PID];
  else if(q.t==='ask')rep.ans=q.dir==='l'?s<q.x:s>q.x;else rep.hit=s===q.n;
  setP({rep});
}
function bubOf(pid){const b=ui.bubble;if(!b)return null;if(b.items)return b.items[pid]||null;return b.pid===pid?b:null}
function askallBubbles(ev){
  const rs=ev.rs||{},bl=ev.bl||[],it={},ans=r=>({up:!!r.ans,text:r.ans?'Yes!':'Nope!'});
  if(ev.a===PID){
    for(const pid in rs)it[pid]=ans(rs[pid]);
    for(const pid of bl)it[pid]={up:false,text:'Blocked!'};
  } else if(rs[PID])it[PID]=ans(rs[PID]);
  else if(bl.includes(PID))it[PID]={up:false,text:'Blocked!'};
  else it[ev.a]={up:false,text:'…'};
  return it;
}
function playNewEvent(){
  if(!G)return;
  if(evPrimed!==G.gid){evPrimed=G.gid;lastEv=G.ev?G.ev.id:0;return}
  if(!G.ev||G.ev.id===lastEv||rqWait())return;
  lastEv=G.ev.id;const ev=G.ev;
  const A=byPid(ev.a),T=byPid(ev.tg);
  try{pwEvent(ev)}catch(e){}
  const inv=ev.a===PID||ev.tg===PID;
  if(ev.t==='ask'||ev.t==='miss'||ev.t==='askall')try{announce(evText(ev))}catch(e){}
  if(ev.t==='askall'){
    const rs=ev.rs||{},bl=ev.bl||[],mine=rs[PID];
    if(ev.a===PID)sfx(Object.values(rs).some(r=>r.ans)?'yes':'nope');
    else if(mine)sfx(G.players.length===2?'k_crunch':mine.ans?'yes':'nope',G.players.length===2?{vol:.6}:null);
    else if(bl.includes(PID))sfx('bonk');
    else sfx('pick');
    ui.bubble={id:ev.id,items:askallBubbles(ev)};
    later(()=>{if(ui.bubble&&ui.bubble.id===ev.id){ui.bubble=null;render(true)}},1800);
    if(mine||bl.includes(PID)){seen('asked');if(navigator.vibrate)try{navigator.vibrate(30)}catch(e){}}
    return;
  }
  if(ev.t==='ask')sfx(inv?(ev.ans?'yes':'nope'):'pick');
  else if(ev.t==='miss')sfx(inv?'nope':'pick');
  else if(ev.t==='bonk'){sfx('bonk');sfx('vo_wrong',{delay:0.45})}
  else if(ev.t==='hit'||ev.t==='out')deathSfx(ko(ev.k));
  if(ev.t==='ask'||ev.t==='miss'){
    ui.bubble=inv?{pid:ev.tg,id:ev.id,up:ev.t==='ask'&&!!ev.ans,text:ev.t==='miss'?'Wrong!':(ev.ans?'Yes!':'Nope!')}:{pid:ev.tg,id:ev.id,up:false,text:ev.t==='miss'?'Miss!':'…'};
    later(()=>{if(ui.bubble&&ui.bubble.id===ev.id){ui.bubble=null;render(true)}},1800);
    if(ev.t==='ask'&&ev.tg===PID)seen('asked');
    if(navigator.vibrate&&ev.tg===PID)try{navigator.vibrate(30)}catch(e){}
  }
  else if(ev.t==='hit'&&T)showScene(ko(ev.k),T,uiText('{name} guessed {number}!',{name:A?.name||uiText('Someone'),number:fmt(ev.n)}),uiText('{name} '+CAPTION[ko(ev.k)],{name:T.pid===PID?uiText('You'):T.name}),sceneMs(ko(ev.k)),A||null,ev.n);
  else if(ev.t==='out'&&A)showScene(ko(ev.k),A,uiText("It wasn't {number}!",{number:fmt(ev.n)}),uiText('{name} '+CAPTION[ko(ev.k)],{name:A.pid===PID?uiText('You'):A.name}),sceneMs(ko(ev.k)));
  else if(ev.t==='bonk'&&A)showScene('bonk',A,uiText("It wasn't {number}!",{number:fmt(ev.n)}),uiText('{name} got bonked and lost a heart. {count} left.',{name:A.pid===PID?uiText('You'):A.name,count:fmt(A.h)}),2500);
}
function evText(ev){
  const A=byPid(ev.a),T=byPid(ev.tg);
  const name=A?(A.pid===PID?uiText('You'):A.name):'';
  const target=T?(T.pid===PID?uiText('you'):T.name):'';
  const direction=uiText(ev.dir==='l'?'lower':'higher');
  const pt=pwEvText(ev,name,target);if(pt)return pt;
  if(ev.t==='askall'){
    const r=(ev.rs||{})[PID];
    if(G.players.length===2)return ev.a===PID?uiText('You asked.'):uiText('{name} asked.',{name:A?.name||uiText('They')});
    if(ev.a===PID)return uiText('You asked everyone.');
    if(r)return uiText('{name} asked you: {direction} than {number}? {answer}',{name,direction,number:fmt(r.x),answer:uiText(r.ans?'Yes.':'No.')});
    if((ev.bl||[]).includes(PID))return uiText('Your shield blocked {name}!',{name});
    return uiText('{name} asked everyone.',{name});
  }
  const inv=ev.a===PID||ev.tg===PID;
  if(!inv&&ev.t==='ask')return uiText('{name} asked {target}.',{name,target});
  if(!inv&&ev.t==='miss')return uiText('{name} guessed at {target}. Miss.',{name,target});
  switch(ev.t){
    case 'ask':return uiText('{name} asked {target}: {direction} than {number}? {answer}',{name,target,direction,number:fmt(ev.x),answer:uiText(ev.ans?'Yes.':'No.')});
    case 'hit':return uiText(T?.pid===PID?'{name} guessed {number}. You are out.':'{name} guessed {number}. {target} is out.',{name,target,number:fmt(ev.n)});
    case 'miss':return uiText('{name} guessed {number} for {target}. Wrong.',{name,target,number:fmt(ev.n)});
    case 'bonk':return uiText('{name} missed with {number} and lost a heart.',{name,number:fmt(ev.n)});
    case 'out':return uiText('{name} missed with {number} and ran out of hearts.',{name,number:fmt(ev.n)});
  }
  return '';
}
function qText(q){
  const A=byPid(q.a),T=byPid(q.tg);
  const name=A?(A.pid===PID?uiText('You'):A.name):'';
  const target=T?(T.pid===PID?uiText('you'):T.name):'';
  const direction=uiText(q.dir==='l'?'lower':'higher');
  if(q.t==='askall'){
    const x=q.xs&&q.xs[PID];
    if(q.a===PID)return uiText('You are asking everyone…');
    return Number.isInteger(x)?uiText('{name} is asking you: {direction} than {number}?',{name,direction,number:fmt(x)}):uiText('{name} is asking everyone…',{name});
  }
  if(q.a!==PID&&q.tg!==PID)return uiText(q.t==='ask'?'{name} is asking {target}…':'{name} is guessing at {target}…',{name,target});
  if(q.t==='ask')return uiText(q.a===PID?'You are asking {target}: {direction} than {number}?':'{name} is asking {target}: {direction} than {number}?',{name,target,direction,number:fmt(q.x)});
  return uiText(q.a===PID?'You are guessing {target} picked {number}…':'{name} is guessing {target} picked {number}…',{name,target,number:fmt(q.n)});
}

/* ---------- Duel: the rival's question to me ----------
   My phone answers at once, so the question used to be gone after 0.6 s. Now it stays readable first, and only then come my answer, the sound and the drop of my bar.
   Only this phone's picture waits. What is sent, and when, is as before, so the other phone may run any version. */
const RQ_ASK=1200,RQ_GUESS=900; // ms; a knockout scene still fits before the result sheet
let rq=null;
const duelOn=()=>!!G&&G.phase==='play'&&G.players.length===2&&!!byPid(PID);
function rqTick(){
  const q=G&&G.q;if(!q||!duelOn()||q.a===PID)return;
  if(q.t==='askall'?!Number.isInteger((q.xs||{})[PID]):q.tg!==PID)return;
  const key=G.gid+':'+q.seq;if(rq&&rq.key===key)return;
  rq={key,gid:G.gid,q,at:Date.now(),ms:(q.t==='guess'?RQ_GUESS:RQ_ASK)*botK()};
  later(()=>{schedule()},rq.ms+20);
}
/* true while the answer is known but not shown yet */
function rqWait(){return !!rq&&view==='game'&&!!G&&G.gid===rq.gid&&evPrimed===G.gid&&!!G.ev&&G.ev.id!==lastEv&&!G.q&&Date.now()-rq.at<rq.ms}
/* the question on screen: from the moment it is asked until the next turn */
function rqNow(){return rq&&duelOn()&&rq.key===G.gid+':'+G.seq?rq.q:null}
function rqX(q){return q.t==='askall'?q.xs[PID]:q.x}
/* Between the two cards: VS, or what the rival says. */
function rqMidHTML(){
  const q=rqNow(),r=G.players.find(p=>p.pid!==PID);
  if(!q||!r)return '<div class="vs">VS</div>';
  const el=Date.now()-rq.at,mark=(uiText('Is it {direction} than {number}?').match(/[?\u061F\uFF1F]/)||['?'])[0];
  const say=q.t==='guess'?`<b class="rq-n">${fmt(q.n)}${mark}</b>`:uiMarkup('Is it {direction} than {number}?',{direction:`<b class="rq-d ${q.dir==='l'?'lo':'hi'}">${uiHTML(q.dir==='l'?'LOWER':'HIGHER')}</b>`,number:`<b class="rq-n">${fmt(rqX(q))}</b>`});
  return `<div class="vs rq-on"><div class="rq ${q.t==='guess'?'one':''}" style="animation-delay:-${el}ms">${say}</div></div>`;
}
/* My own bar in a duel: what the rival knows about my number. While the rival thinks, a magnifier goes over it; when the rival asks, the part being asked about lights up. */
function mineBarHTML(p){
  const r=G.players.find(o=>o.pid!==PID);if(!r)return huntHTML(p);
  const v=vw(r.pid,p),z=zone(v),n=v.hi-v.lo+1,q=G.q&&rqNow();let aim='';
  if(q&&q.t==='guess'){if(n>1)aim=`<i class="aim-on" style="left:${((q.n-v.lo)/n*100).toFixed(2)}%;width:${(100/n).toFixed(2)}%"></i>`}
  else if(q){const c=Math.max(0,Math.min(100,(rqX(q)-v.lo+(q.dir==='l'?0:1))/n*100));aim=q.dir==='l'?`<i class="aim-on" style="left:0;width:${c.toFixed(2)}%"></i>`:`<i class="aim-on" style="left:${c.toFixed(2)}%;right:0"></i>`}
  else if(G.phase==='play'&&G.stage==='await'&&!G.q&&G.players[G.turn].pid===r.pid)aim=`<i class="aim-look" style="${ph(3.4,0)}">${AIM_GLASS}</i>`;
  return `<span class="mybar" role="img" aria-label="${n>=G.max?uiHTML('Nobody is close yet'):uiHTML('{name} has you down to {count}',{name:r.name,count:fmt(n)})}">${hpHTML(PID,v,z)}<span class="aim">${aim}</span></span>${z?`<span class="zone">${uiHTML('{count} LEFT',{count:fmt(left(v))})}</span>`:''}`;
}
const AIM_GLASS='<svg viewBox="0 0 48 48"><path d="M30 30l11 11" stroke="#1E2240" stroke-width="11" stroke-linecap="round"/><path d="M30 30l11 11" stroke="#FFD23F" stroke-width="3.5" stroke-linecap="round"/><circle cx="20" cy="20" r="14" fill="#BFE9FF" fill-opacity=".55" stroke="#1E2240" stroke-width="4"/><path d="M12 19a9 9 0 0 1 7-7" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>';

/* ---------- Overlays ---------- */
/* perf: while a sheet or scene covers the screen, endless decorative loops underneath (home scenery, bobbing beans, blinking eyes) are paused and resumed on close. One-shot animations keep running. */
let ovHeld=[];
function ovLoops(){
  try{
    const o=document.getElementById('ov'),app=document.getElementById('app');
    if(!o||!app||!document.getAnimations)return;
    if(o.hidden){const h=ovHeld;ovHeld=[];h.forEach(a=>{try{a.play()}catch(e){}});return}
    document.getAnimations().forEach(a=>{
      if(a.playState!=='running'||!a.effect||!a.effect.target||!app.contains(a.effect.target))return;
      if(a.effect.getComputedTiming().iterations!==Infinity)return;
      a.pause();ovHeld.push(a);
    });
  }catch(e){}
}
/* a11y: focus moves into the sheet on open and returns to the opener on close; announce() feeds one polite live region */
let ovOpener=null;
function a11Sel(el){if(!el||el===document.body)return null;let sel=null;if(el.id)sel='#'+el.id;else{const k=Object.keys(el.dataset||{})[0];if(k)sel='[data-'+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+String(el.dataset[k]).replace(/["\\]/g,'')+'"]'}return {el,sel}}
function openOv(html,onTap){
  const o=$('#ov');if(o.hidden)ovOpener=a11Sel(document.activeElement);
  o.innerHTML=html;o.hidden=false;o.onclick=onTap||null;
  const s=o.querySelector('.sheet');
  if(s){s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.tabIndex=-1;const h=s.querySelector('h2');if(h){h.id='ovTitle';s.setAttribute('aria-labelledby','ovTitle')}try{s.focus({preventScroll:true})}catch(e){}}
  ovLoops();
}
function closeOv(){
  const o=$('#ov'),was=!o.hidden;o.hidden=true;o.innerHTML='';o.onclick=null;
  if(was&&ovOpener){const t=ovOpener;ovOpener=null;try{const el=t.el&&t.el.isConnected?t.el:(t.sel&&document.querySelector(t.sel));if(el&&!el.disabled&&el.focus)el.focus({preventScroll:true})}catch(e){}}
  ovLoops();
}
function announce(t){
  if(!t)return;let l=document.getElementById('live');
  if(!l){l=document.createElement('div');l.id='live';l.className='sr-only';l.setAttribute('role','status');l.setAttribute('aria-live','polite');l.setAttribute('aria-atomic','true');document.body.appendChild(l)}
  l.textContent='';clearTimeout(announce.t);announce.t=setTimeout(()=>{l.textContent=t},60);
}
let a11Turn='';
function a11Watch(){if(canAct()){const k=G.gid+':'+G.turnNo;if(a11Turn!==k){a11Turn=k;announce(uiText('Your turn'))}}}
/* The winter knockouts are a file of their own (src/later), so the first screen does not wait for them. It is fetched ten seconds after a game or a search begins, behind the other sounds and the music, and before anybody is likely to be out; after a failure it tries again at the next screen, at most twice a minute. */
let laterAt=0;
function loadLater(){
  if(!window.HL_LATER||(laterAt&&Date.now()-laterAt<30e3))return;
  laterAt=Date.now();
  setTimeout(()=>{const s=document.createElement('script');s.src=window.HL_LATER;s.onload=()=>{laterAt=Infinity};s.onerror=()=>s.remove();document.head.appendChild(s)},1e4);
}
let sceneEnd=0;
function showScene(kind,p,title,text,ms,killer,n){
  const id=++sceneSeq;sceneEnd=Date.now()+ms;
  try{MUSIC.duck(ms)}catch(e){}
  openOv(`<div class="sheet center"><div class="stage">${SCENES[kind](pv(p),killer?pv(killer):null,n!=null?fmt(n):'')}</div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`,()=>{if(id===sceneSeq){sceneEnd=0;closeOv()}});
  later(()=>{if(id===sceneSeq)closeOv()},ms);
}
/* After a lost duel: the number I was after, over the range I had it down to. This phone knows the number only when the rival was the built-in one, or when a single number was left. Another person's phone never sends it, so then the sign asks "?". */
function lostSignHTML(w){
  const v=mv(w),c=left(v)<=10?candList(v):[],n=isHost&&w.bot&&w.hb&&!w.ez&&Number.isInteger(botSecrets[w.pid])?botSecrets[w.pid]:c.length===1?c[0]:null;
  const t=n===null?'?':fmt(n);
  return `<div class="lost-sign ${t.length>5?'long':''}" role="img" aria-label="${uiHTML('{name}, between {min} and {max}',{name:w.name,min:fmt(v.lo),max:fmt(v.hi)})}: ${t}"><span><b>${t}</b><em>${rangeHTML(v.lo,v.hi)}</em></span></div>`;
}
/* The next hat and how far away it is, without words. */
function nextHatHTML(){
  const w=winsN(),i=HAT_NEED.findIndex(n=>n>w),me=byPid(PID);if(i<0||!me)return '';
  const nd=HAT_NEED[i];
  return `<div class="nexthat" role="img" aria-label="${uiHTML(hatName(i))}: ${uiHTML('Win {number}',{number:fmt(nd)})}, ${fmt(w)}"><span class="nx-bean">${charSVG({color:COLORS[me.c%6],acc:i,id:me.c},'idle')}</span><span class="nx-bar"><i style="width:${Math.round(w/nd*100)}%"></i></span><b dir="ltr">${fmt(w)}/${fmt(nd)}</b></div>`;
}
function showWinner(){
  if(!G||G.phase!=='over')return;
  ++sceneSeq;
  const round=G.gid;
  const w=byPid(G.win);
  const lo=G.pub&&G.players.length===2&&w?G.players.find(p=>p.pid!==w.pid):null;
  let conf='';if(!(lo&&lo.pid===PID))for(let i=0;i<26;i++)conf+=`<i class="fall" style="left:${rnd(0,96)}%;animation-delay:${(Math.random()*2.4).toFixed(2)}s;background:${COLORS[i%6]}"></i>`;
  const lost=!!lo&&lo.pid===PID;
  if(lost)sfx('k_plop',{delay:.5});else sfx('win');
  sfx(w&&w.pid===PID?'vo_youwin':'vo_gameover',{delay:0.9});haptic(w&&w.pid===PID?'win':'lose');
  const name=w?(w.pid===PID?uiHTML('You win!'):uiHTML('{name} wins!',{name:w.name})):uiHTML('Nobody survived');
  announce(w?(w.pid===PID?uiText('You win'):uiText('{name} wins',{name:w.name})):uiText('Nobody survived'));
  let hatBlock='';const nh=newHatIdx;newHatIdx=null;
  if(nh!=null&&w&&w.pid===PID){hatBlock=`<div class="newhat"><span class="nh-bean">${charSVG({color:COLORS[w.c%6],acc:nh,id:w.c},'happy')}</span><b>${uiHTML('New hat: {name}',{name:uiText(hatName(nh))})}</b></div>`;sfx('lock',{delay:0.5})}
  openOv(`<div class="sheet center has-x"><button class="ov-x" id="ovX" aria-label="${uiHTML("Close")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg></button><div class="stage">${conf}${w?`<div class="actor a-hop${lo?' pw2 pw-w':''}">${charSVG(pv(w),'happy')}</div>`:''}${lost?lostSignHTML(w):''}${lo?`<div class="actor a-slump pw2 pw-l">${charSVG(pv(lo),'scared')}</div>`:''}</div><h2${w&&w.pid!==PID?` data-nm="${esc(w.pid)}" data-wins="1"`:''}>${name}</h2>${G.pub&&G.forfeit===2&&lo?`<p class="hint">${lost?uiHTML('You were away too long, so this duel counts as a loss.'):uiHTML("{name} didn't come back.",{name:lo.name})}</p>`:''}${eloResultHTML()}${pwWinBlock()}${hatBlock||(lo?nextHatHTML():'')}${G.players.length>2?awardsHTML():''}
<div class="btn-row">${G.pub?`<button class="btn primary" id="againBtn">${uiHTML("Play again")}</button>`+shareBtnHTML()+repBtnHTML():`${isHost?`<button class="btn primary" id="ovLobby">${uiHTML("Play again")}</button>`:''}${shareBtnHTML()}${repBtnHTML()}<button class="btn" id="ovClose">${uiHTML("Close")}</button>`}</div></div>`);
  {const c=$('#ovClose');if(c)c.onclick=closeOv}
  {const x=$('#ovX');if(x)x.onclick=()=>{closeOv();if(G&&G.gid===round&&G.pub)leaveGame()}}
  {const a=$('#againBtn');if(a)a.onclick=()=>{if(G&&G.gid===round)playAgain()}}
  {const sb=$('#shareBtn');if(sb)sb.onclick=()=>shareWin(sb)}
  {const rb=$('#repBtn');if(rb)rb.onclick=openPlayer}
  const l=$('#ovLobby');if(l)l.onclick=()=>{closeOv();if(G&&G.gid===round)toLobby()};
  if($('.er.ru'))later(()=>{if(!$('.er.ru'))return;sfx('d_ding');if(typeof haptic==='function')haptic('win');later(()=>{const c=$('.er-conf');if(c)c.remove()},2600)},950);
  return $('#ovX');
}
function toLobby(){if(!isHost||!G)return;G.players=G.players.filter(p=>!p.hb);G.phase='lobby';G.q=null;G.ev=null;G.gid=uid();publishG()}

/* ---------- Play (quick match) ---------- */
let qp=null,pubTimer=null;
/* The number is picked while the match is being found, so that wait is not dead time. Nothing about it leaves this phone: it is locked in the usual way as soon as the duel exists. ui.pre: null, or {max,n} with n=0 until it is locked. */
const preOn=()=>view==='game'&&isPub&&!!ui.pre&&(!G||G.phase==='lobby'||!byPid(PID));
const picking=()=>preOn()?!ui.pre.n:!!G&&G.phase==='secrets'&&!!byPid(PID)&&!mySecret;
const pickMax=()=>preOn()?ui.pre.max:G.max;
function preStart(){ui.pre={max:playMode().max,n:0};ui.sec=String(rnd(1,ui.pre.max));ui.secTyped=false;ui.err=''}
/* The duel is here: lock what was picked, or carry on picking where the slider is. A range other than the one asked for starts over. */
function preUse(){
  const p=ui.pre;if(!p||!G||G.phase==='lobby'||!byPid(PID))return;
  ui.pre=null;if(G.phase!=='secrets'||!G.pub||mySecret||G.max!==p.max)return;
  ui.secGid=G.gid;if(p.n)lockSecret(p.n);
}
const QFAIL=new Map(); // room code -> time a join to it failed on this phone
function qFailed(c){const t=QFAIL.get(c);if(t&&Date.now()-t<120000)return true;QFAIL.delete(c);return false}
function pubWake(){clearInterval(pubTimer);pubTimer=setInterval(schedule,250)}
function quickStop(){
  clearInterval(pubTimer);pubTimer=null;
  if(qp){clearInterval(qp.ann);try{qp.q&&qp.q.leave()}catch(e){}qp=null}
}
async function playAgain(){
  closeOv();track('again',{m:trackMode(playMode().max)});
  const id=await leaveGame();
  if(id===leaveSeq&&view==='home'&&!G)return quickPlay();
}
function waitRows(players){
  let list=players;
  if(!list){const l=myLook()||{};list=[{pid:PID,name:safeName(NAME||'You'),c:l.c!=null?l.c:0,k:l.k!=null?l.k:null}]}
  const rows=list.map(p=>`<div class="prow2"><span class="lpic">${popHTML(p.pid)}${charSVG(pv(p),'idle','bob')}</span><span class="who"><b>${esc(p.name)}</b>${p.pid===PID?`<span class="tag up">${uiHTML("YOU")}</span>`:''}${botTag(p)}</span><span></span></div>`).join('');
  return `<div class="plist">${rows}</div>`;
}
const findingHTML=()=>`<p class="finding">${uiHTML("Finding a match")}<span class="dots"><i>.</i><i>.</i><i>.</i></span></p><p class="tip botnote">${uiHTML('If nobody is free, you play a bot. If someone leaves, a bot finishes their game.')}</p>`;
function waitHTML(players){
  return `<main class="scroll waitv"><h1 class="logo small">High<span>&amp;</span>Low</h1><section class="panel">${waitRows(players)}</section>
${findingHTML()}
<button class="btn" id="leaveBtn">${uiHTML("Leave")}</button></main>`;
}
async function quickPlay(){
  quickStop();trackSearchStart();banLoad();eloClosed=false;setInvite(null);
  pmSel=playMode().k; // from here on another tab can change the saved range, but not the one this duel counts at
  fillName();
  if(offline()){trackQ0=0;render(true);return}
  if(roomState!=='ok'||!roomNS||!window.makeSupabaseQueue||!window.HL_CONFIG){preStart();startSolo(true);return}
  const my={q:null,ann:0,merge:null,merged:0};qp=my;
  mode='search';view='game';G=null;code=null;isHost=false;isPub=true;myPres={};peerMap=new Map();preStart();
  render(true);
  const opens=[];
  try{
    my.q=window.makeSupabaseQueue(window.HL_CONFIG);
    my.q.onOpen(m=>{if(m&&typeof m.code==='string'&&/^[A-Z]{4}$/.test(m.code)&&Number.isInteger(m.n)&&m.n<PUB_N&&m.n>=1&&m.max===playMode().max&&!blocked(m.id)&&opens.length<64){opens.push({code:m.code,n:m.n,t:Date.now()});if(my.merge)my.merge()}});
    my.q.join();
  }catch(e){my.q=null}
  const qms=window.HL_TEST_Q_MS||2000,joinMs=window.HL_TEST_QJOIN_MS||3000;
  let waited=0;
  await new Promise(r=>setTimeout(r,qms));
  if(qp!==my)return;
  // newest-first pick of the fullest live advert, skipping codes that failed on this phone in the last 2 minutes
  const pick=()=>{const t=Date.now();return opens.filter(o=>t-o.t<5000&&!qFailed(o.code)).sort((a,b)=>(b.n-a.n)||(b.t-a.t))[0]};
  // the queue stays open while we try, so a failed join can use the next advert or announce our own room
  const reset=async()=>{const q=my.q,q0=trackQ0,pre=ui.pre;my.q=null;trackQ0=0;await leaveGame();trackQ0=q0;my.q=q;qp=my;ui.pre=pre;mode='search';view='game';isPub=true;render(true)};
  const tryJoin=async o=>{
    const s0=Date.now();
    startOnline(false,o.code,true);
    await new Promise(r=>{my.skip=r;setTimeout(r,joinMs)});
    if(qp!==my)return 'gone';
    if(G&&byPid(PID)){my.merge=null;try{my.q&&my.q.leave()}catch(e){}my.q=null;return 'ok'}
    QFAIL.set(o.code,Date.now());
    await reset();waited+=Date.now()-s0;
    return qp===my?'fail':'gone';
  };
  const host=()=>{
    if(qp!==my)return;
    let c='';for(let i=0;i<4;i++)c+=CODE_CHARS[rnd(0,CODE_CHARS.length-1)];
    pubAt=Date.now()-Math.min(waited,5000);pubFills=0;pubFullAt=0;pubJit=Math.random()*1.5;pubNew=firstDuel();
    startOnline(true,c,true);
    G.pub=1;publishG();pubWake();
    if(my.q){
      const ann=()=>{
        if(qp!==my)return;
        if(!G||!isHost||!G.pub||G.phase!=='lobby'){quickStop();return}
        const n=G.players.filter(p=>!pubNew||!p.bot).length;
        if(n<PUB_N)my.q.announce({id:PID,code,n,max:playMode().max,at:Date.now()});
      };
      my.ann=setInterval(ann,Math.min(1500,Math.round(qms*0.75)));ann();
      // two phones that both decided to host: the one with the larger code joins the other (once)
      my.merge=()=>{
        if(qp!==my||my.merged||!G||!isHost||!G.pub||G.phase!=='lobby'||G.players.length!==1)return;
        for(const v of peerMap.values())if(v.pres.role==='player'&&!v.pres.gone&&!blocked(v.pres.pid))return;
        const t=Date.now(),o=opens.filter(o=>o.code<code&&o.n===1&&t-o.t<5000&&!qFailed(o.code)).sort((a,b)=>a.code<b.code?-1:1)[0];
        if(!o)return;
        my.merged=1;my.merge=null;clearInterval(my.ann);my.ann=0;
        (async()=>{
          await reset();
          if(qp!==my)return;
          const r=await tryJoin(o);
          if(r==='fail')host();
        })();
      };
    }
  };
  for(let i=0;i<2&&my.q;i++){
    const o=pick();
    if(!o)break;
    const r=await tryJoin(o);
    if(r!=='fail')return;
  }
  host();
}
/* ---------- Actions ---------- */
async function startOnline(asHost,c,pub){
  if(!roomNS)return;
  /* A second tap or a reconnect race must not open a second channel: the first one would keep sending its stale presence forever. */
  if(mode==='online'&&view==='game'&&code===c&&isHost===asHost&&isPub===!!pub)return;
  const session=leaveSeq;banLoad();eloClosed=false;if(asHost||pub||c!==invite)setInvite(null);
  mode='online';isHost=asHost;code=c;view='game';connected=false;lineUpAt=lineBackAt=discSince=0;tnSeen={};isPub=!!pub;
  myPres={pid:PID,name:safeName(NAME||'Player',!pub),code,role:asHost?'host':'player',el:myElo(),dv:1/* knows duelWatch */};{const l=myLook();if(l)myPres.look=l}
  if(asHost){const saved=pub?null:LS.get('hl-host-'+code);if(saved&&saved.G&&Date.now()-saved.at<3*3600e3){G=saved.G;botSecrets=saved.botSecrets||{};if(!G.timer&&saved.turnAt>0){ui.timerSeq=saved.turn;ui.timerStart=saved.turnAt}for(const p of G.players)lastSeen[p.pid]=Date.now()/* a friend who left before the reload is still replaced after 90 s */}else G=newLobby();myPres.game=JSON.parse(JSON.stringify(G))}
  else G=null;
  if(!pub){LS.set(LSK('hl-session'),{code,host:asHost,at:Date.now()});if(NAME)LS.set(LSK('hl-name'),NAME)}
  render(true);
  try{await connectRoom(session)}catch(e){if(session===leaveSeq)roomState='none'}
  if(session!==leaveSeq)return;
  schedule();
  clearInterval(tickTimer);tickTimer=setInterval(schedule,pub?1000:4000);
}
function startSolo(pub){
  eloClosed=false;setInvite(null);
  mode='solo';isHost=true;code='solo';view='game';R=null;peerMap=new Map();isPub=!!pub;
  G=newLobby();
  if(pub){G.pub=1;pubAt=Date.now();pubFills=0;pubFullAt=0;pubJit=Math.random()*1.5;pubNew=firstDuel();pubWake()}
  else for(let i=0;i<2;i++)addBot();
  myPres={pid:PID,name:safeName(NAME||'You',!pub),code,role:'host'};tnSeen={};
  schedule();
}
function addBot(){
  if(G.players.length>=6)return;
  const used=G.players.map(p=>p.name);const nm=BOT_NAMES.find(n=>!used.includes(n))||'Bot';
  G.players.push({pid:'bot-'+uid(),name:nm,c:freeColor(),bot:1,a:1,d:'',dg:0});
}
/* ask: the back gesture, easy to do by accident, always gets the question once there is a room to lose. */
function requestLeave(ask,dearer){
  if(leaving)return;
  if(!G||(ask!==true&&(G.phase==='lobby'||G.phase==='secrets'))){
    leaveGame();
    return;
  }
  const stake=eloAtStake();
  const warning=stake>0?`<p class="stake">${uiMarkup("You'll lose {number} rating",{number:'<b>'+fmt(stake)+'</b>'})}</p>`:'';
  openOv(`<div class="sheet center"><h2>${uiHTML(stake>0?'Leave the duel?':'Leave the game?')}</h2>${warning}<div class="btn-row"><button class="btn primary" id="stayBtn">${uiHTML("Keep playing")}</button><button class="btn" id="quitBtn">${uiHTML("Leave")}</button></div></div>`);
  $('#stayBtn').onclick=closeOv;
  const from=dearer?Date.now()+500:0; // the second half of a double tap is no answer to the new question
  $('#quitBtn').onclick=()=>{if(Date.now()>=from)eloAtStake()>stake?requestLeave(true,true):leaveGame()}; // dearer: the missing rival came back while the question was open
}
async function leaveGame(){
  const id=++leaveSeq;
  leaving=true;
  const won=eloSkip?null:duelWon();
  if(won!==null){duelBook(won);G.phase='over';G.win=won?PID:G.players.find(p=>p.pid!==PID).pid;trackTick();if(isHost)publishG()}
  else if(G&&G.pub&&G.phase==='play'&&!eloSkip){const m=byPid(PID);if(m&&m.a&&!m.bot&&!oppVanished()){eloApply(false);stGame(false,false)}}eloSkip=false;eloRoom='';pendClear();
  trackLeave();hostSeenAt=0;hostGone=null;quickStop();isPub=false;clearInterval(hbTimer);hbTimer=null;hbPeriod=0;
  clearTimers();clearInterval(tickTimer);tickTimer=null;winPending=null;adRound=null;closeOv();
  try{if(R&&R!==roomNS&&R.leave)await R.leave(won!==null&&!isHost)/* after a knockout an older host would take a goodbye for a win */;else if(R)await R.presence({code:null,role:null,game:null,act:null,rep:null,ready:null})}catch(e){}
  if(id!==leaveSeq)return;
  setInvite(null);LS.del(LSK('hl-session'));if(isHost&&code)LS.del('hl-host-'+code);
  R=null;view='home';mode=null;G=null;code=null;pubAt=0;isHost=false;myPres={};peerMap=new Map();ui={...ui,target:null,bubble:null,pre:null};
  leaving=false;keepAwake();render(true);return id;
}
function lockSecret(n){
  haptic('tap');
  ui.sec='';mySecret={gid:G.gid,n};LS.set('hl-sec-'+code+'-'+G.gid+'-'+PID,mySecret);
  setP({ready:G.gid});
}
function sendAct(act){setP({act:{gid:G.gid,seq:G.seq,...act}})}
function doAsk(){
  const t=curTarget();if(!t||!askViewOn())return;
  const sl=askSlots(mv(t)),x=ui.pad?(ui.typed?Number(ui.typed):NaN):Number(sl.prefix+ui.num);
  const lo=sl.lo, hi=sl.hi;
  if(!Number.isInteger(x)||x<lo||x>hi){ui.err=uiText('Pick {min} to {max}',{min:fmt(lo),max:fmt(hi)});sfx('error');render(true);return}
  ui.err='';sfx('send');sendAct({tg:t.pid,t:'askall',dir:ui.dir,x});seen('num');ui.step='dir';ui.num=ui.typed='';
}

/* ---------- Render ---------- */
let nbTimer=null,nbIv=null,nbN=0;
function nbStop(){clearTimeout(nbTimer);clearInterval(nbIv);nbTimer=nbIv=null}
['pointerup','pointercancel','blur','contextmenu'].forEach(t=>window.addEventListener(t,nbStop,true));
document.addEventListener('visibilitychange',nbStop);
let sldDown=false,sldPend=false;
/* The slider can be redrawn under the finger and then never hears the lift, so the window listens too. */
function sldFree(e){
  if(!sldDown||e.isPrimary===false||(e.touches&&e.touches.length))return; // another finger
  sldDown=false;if(sldPend){sldPend=false;render(true)}
}
['pointerup','pointercancel','touchend','touchcancel','blur','visibilitychange'].forEach(t=>window.addEventListener(t,sldFree,true));
/* An iPhone drops a tap when the button under the finger is replaced before the click. So redraws wait while a finger is on a button, one second at most. */
let tapOn=false,tapPend=false,tapT=0;
function tapFree(){clearTimeout(tapT);tapOn=false;if(tapPend)render(true)}
window.addEventListener('pointerdown',e=>{
  if(e.isPrimary===false||!e.target.closest||!e.target.closest('#app button:not(.nb)'))return; // + and - repeat while held
  clearTimeout(tapT);tapOn=true;tapT=setTimeout(tapFree,1000);
},true);
window.addEventListener('pointerup',()=>{if(tapOn){clearTimeout(tapT);tapT=setTimeout(tapFree,350)}},true); // the click comes after the lift, or never if the finger slid off
window.addEventListener('click',()=>{if(tapOn){clearTimeout(tapT);tapOn=false;setTimeout(()=>{if(tapPend)render(true)},0)}},true);
['pointercancel','blur','visibilitychange'].forEach(t=>window.addEventListener(t,()=>{if(tapOn)tapFree()},true));
function render(force){
  if(tapOn){tapPend=true;return}
  if(rqWait())return; // the answer is already here, but the question is still being read
  if(sldDown&&view==='game'&&((askViewOn()&&ui.step==='num')||(picking()&&!force))){sldPend=true;return}
  trackConn();if(view==='game')loadLater();
  if(ui.pops.length)ui.pops=ui.pops.filter(x=>x.until>Date.now());
  const sig=JSON.stringify([view,mode,roomState,connected,connBanner(),timerLeft()!==null,waitLong(),G,{...ui,land:0},mySecret,myPres.act,myPres.ready,hostGone,oppAway()&&[oppVanished(),awayLeft()!==null],
    G&&G.players.map(p=>[(getPres(p.pid)||{}).ready,peerMap.has(p.pid)]),NAME,!!G||askHost()]);
  tapPend=false;if(!force&&sig===lastSig)return;lastSig=sig;
  const ae=document.activeElement,keepId=ae&&ae.id,selS=ae&&ae.selectionStart;
  const app=$('#app');
  // keep scroll position of scrollable areas across re-renders (taps used to jump back to the top)
  const SCROLLERS=['.scroll','.cast','.picker'];
  const keepScroll=SCROLLERS.map(s=>{const el=app.querySelector(s);return el?el.scrollTop:0});
  const winY=window.scrollY;
  if(pickPatch(app)){if(keepId&&!ae.isConnected){const el=document.getElementById(keepId);if(el)el.focus({preventScroll:true})}return}
  app.innerHTML=view==='home'?homeHTML():gameHTML();sldDown=sldPend=false; // whatever slider was held is replaced now
  pickHead=view==='game'&&$('#pickPanel')?headerHTML():'';
  SCROLLERS.forEach((s,i)=>{const el=app.querySelector(s);if(el&&keepScroll[i])el.scrollTop=keepScroll[i]});
  if(winY)window.scrollTo(0,winY);
  bind();
  kiteStart();hkoStart();
  if(!$('#ov').hidden)ovLoops();
  try{MUSIC.set(view==='home'?'home':'play')}catch(e){}
  if(keepId){const el=document.getElementById(keepId);if(el&&el.getAttribute('role')==='slider')el.focus({preventScroll:true});else if(el&&el.tagName==='INPUT'){el.focus({preventScroll:true});try{if(selS!=null)el.setSelectionRange(selS,selS)}catch(e){}}}
}
const SCENE_T0=Date.now();
function ph(dur,off){return `animation-delay:-${(((Date.now()-SCENE_T0)/1000+(off||0))%dur).toFixed(2)}s`}
function homeSceneHTML(){
  const bean=(i,mood)=>charSVG({color:COLORS[i%COLORS.length],acc:i%COLORS.length,id:30+i},mood||'happy');
  const nums=['7','?','42','3','?','99'];
  const tree=(l,b,sc,d)=>`<span class="tree" style="left:${l}%;bottom:${b}px;--s:${sc};${ph(4.5,d)}"><i class="crown"></i><i class="crown c2"></i><i class="trunk"></i></span>`;
  const pine=(l,b,sc,d)=>`<span class="tree pine" style="left:${l}%;bottom:${b}px;--s:${sc};${ph(4.5,d)}"><svg viewBox="0 0 64 100"><rect x="26" y="70" width="12" height="28" rx="3" fill="#9A6442" stroke="#1E2240" stroke-width="4"/><path d="M32 44 56 78H8Z" fill="#2E9E68" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M32 24 52 56H12Z" fill="#34AC72" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M32 4 47 34H17Z" fill="#58C98D" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/></svg></span>`;
  const flower=(l,b,c,d)=>`<i class="flower" style="left:${l}%;bottom:${b}px;--c:${c};${ph(2.6,d)}"></i>`;
  const bird=(cls,dur,off)=>`<span class="bird ${cls}" style="${ph(dur,off)}"><svg viewBox="0 0 28 12"><path d="M2 9Q8 0 14 8Q20 0 26 9" fill="none" stroke="#1E2240" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  return `<div class="hscene" aria-hidden="true">
<svg class="hsun" viewBox="-90 -90 180 180"><g class="rays" style="${ph(60,0)}" fill="#FFD23F" stroke="#1E2240" stroke-width="5" stroke-linejoin="round"><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(0)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(30)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(60)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(90)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(120)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(150)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(180)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(210)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(240)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(270)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(300)"/><path d="M-9 -58L0 -84L9 -58Z" transform="rotate(330)"/></g><circle r="46" fill="#FFD23F" stroke="#1E2240" stroke-width="6"/><ellipse cx="-16" cy="-18" rx="13" ry="8" fill="#fff" opacity=".55" transform="rotate(-30 -16 -18)"/></svg>
<i class="cloud c1" style="${ph(70,10)}"></i><i class="cloud c2" style="${ph(95,50)}"></i><i class="cloud c3" style="${ph(120,90)}"></i><i class="cloud c4" style="${ph(84,30)}"></i>
${bird('b1',24,3)}${bird('b2',24,4.2)}${bird('b3',31,17)}
${nums.map((n,i)=>`<span class="fnum" style="left:${8+i*16}%;animation-duration:${16+(i*5)%9}s;${ph(16+(i*5)%9,i*3.7)}">${n}</span>`).join('')}
<svg class="hill far" viewBox="0 0 1000 200" preserveAspectRatio="none"><path d="M0 200V96C90 40 190 34 300 92S520 150 660 84S880 20 1000 78V200Z" fill="#7AD3A6"/><path d="M0 200V96C90 40 190 34 300 92S520 150 660 84S880 20 1000 78" fill="none" stroke="#1E2240" stroke-width="5" vector-effect="non-scaling-stroke"/></svg>
${tree(9,150,.8,0)}${tree(27,118,.6,1.2)}${tree(63,128,.72,2.1)}${tree(88,160,.9,3)}
<svg class="hill near" viewBox="0 0 1000 160" preserveAspectRatio="none"><path d="M0 160V70C140 16 260 30 400 74S640 120 800 60S940 40 1000 58V160Z" fill="#3FB67A"/><path d="M0 70C140 16 260 30 400 74S640 120 800 60S940 40 1000 58" fill="none" stroke="#1E2240" stroke-width="5" vector-effect="non-scaling-stroke"/></svg>
${pine(15,112,.85,.6)}${pine(46,74,1.05,1.7)}${pine(83,96,.9,2.6)}
${flower(4,84,'#F0503C',0)}${flower(15,98,'#FFD23F',.5)}${flower(33,82,'#fff',1.1)}${flower(57,70,'#FF8FC7',.2)}${flower(72,84,'#FFD23F',1.6)}${flower(83,98,'#F0503C',.9)}${flower(95,92,'#fff',2)}
<div class="path"></div>
<svg class="kitesvg" id="kiteSvg"><path id="kiteStr" fill="none" stroke="#1E2240" stroke-width="2" stroke-linecap="round"/><path id="kiteTail" fill="none" stroke="#1E2240" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><g id="kiteBows"></g><g id="kite"><path d="M0-30 20 0 0 38-20 0Z" fill="#F0503C" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M0-30 20 0 0 0Z" fill="#FFD23F"/><path d="M0 0 0 38-20 0Z" fill="#4A7BF7"/><path d="M0-30V38M-20 0H20" stroke="#1E2240" stroke-width="3"/><path d="M0-30 20 0 0 38-20 0Z" fill="none" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/></g></svg>
<div class="hs-show" id="hsShow"><div class="hs-catch"><span class="hs-b a" style="${ph(2.8,0)}">${bean(1,'happy')}</span><span class="hs-ballx" style="${ph(2.8,0)}"><span class="hs-bally" style="${ph(1.4,0)}"></span></span><span class="hs-b b" style="${ph(2.8,1.4)}">${bean(3,'happy')}</span></div></div>
<span class="hs-walk" style="${ph(26,6)}"><span class="hs-waddle">${bean(4,'idle')}</span></span>
<span class="hs-kiter" id="kiteBean" style="${ph(3.4,0)}">${bean(0,'happy')}</span>
<span class="hs-chase" style="${ph(19,6)}"><span class="hs-run r1">${bean(2,'happy')}</span><span class="hs-run r2">${bean(3,'scared')}</span></span>
<span class="bfly" style="${ph(17,2)}"><i></i><i></i></span>
</div>`;
}
/* Home screen: every now and then one of the two ball players has a number guessed, and the anvil comes. Silent. It shows what the game is about before anybody has pressed Play.
   Once every 26 s, like the walker behind them, so that one is always out of the way.
   The screen is redrawn now and then, so the running knockout is put back at the second it had reached. */
const HKO_EVERY=26000,HKO_MS=6400,HKO_NUMS=['7','42','3','99'];
let hkoTimer=0;
function hkoStart(){
  clearTimeout(hkoTimer);
  const box=document.getElementById('hsShow');if(!box||view!=='home'||typeof box.getAnimations!=='function')return;
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const t=Math.max(0,Date.now()-SCENE_T0-HKO_FIRST),i=Math.floor(t/HKO_EVERY),at=t%HKO_EVERY,old=box.querySelector('.hko');
  const on=at<HKO_MS;box.classList.toggle('hs-ko',on);
  if(old)old.remove();
  if(on){
    const n=fmt(HKO_NUMS[i%HKO_NUMS.length]),p={color:COLORS[3],acc:3,id:33},k=charSVG({color:COLORS[1],acc:1,id:31},'happy');
    box.insertAdjacentHTML('beforeend',`<div class="hko"><span class="hko-a">${k}</span><b class="hko-say">${n}!</b><div class="hko-st">${SCENES.anvil(p,null,n)}</div><b class="hko-card">${n}</b></div>`);
    const st=box.querySelector('.hko-st');st.querySelector('.x3-word').animate({opacity:[1,0]},{duration:200,delay:2500,fill:'forwards'}); // room for the flag with the number
    for(const a of box.querySelector('.hko').getAnimations({subtree:true})){const el=a.effect&&a.effect.target;a.currentTime=el&&st.contains(el)?at-1000:at}
  }
  hkoTimer=setTimeout(hkoStart,(on?HKO_MS:HKO_EVERY)-at+20);
}
const HKO_FIRST=700;

/* The kite: flown with a little physics-free maths so the string always reaches the bean's hand. */
let kiteOn=false,kiteLast=0,kiteC=null,kiteHand=0;
function kiteFrame(now){
  const svg=document.getElementById('kiteSvg'),bn=document.getElementById('kiteBean');
  if(!svg||!bn||view!=='home'){kiteOn=false;kiteC=null;return}
  /* perf: 30 fps is plenty for a slow kite, and nothing needs drawing while a sheet covers the scene */
  const ovEl=document.getElementById('ov');
  if(now-kiteLast<30||(ovEl&&!ovEl.hidden&&kiteLast)){requestAnimationFrame(kiteFrame);return}
  kiteLast=now;
  /* perf: layout facts that do not change between frames are read once per render (kiteStart clears the cache) */
  if(!kiteC){const gap=document.querySelector('.skygap');kiteC={W:innerWidth,gr:gap?gap.getBoundingClientRect():{top:80,height:70},still:!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)}}
  const W=kiteC.W,gr=kiteC.gr,still=kiteC.still;
  const t=still?2.2:now/1000;
  /* the bean only leans a few px over seconds, so its hand position is re-read about 5 times a second, not every frame (a rect read forces style and layout while animations run) */
  if(!kiteC.h||now-kiteHand>200){const br=bn.getBoundingClientRect();kiteC.h=[br.left+br.width*0.16,br.top+br.height*0.52];kiteHand=now}
  const hx=kiteC.h[0],hy=kiteC.h[1];
  const cx=hx-Math.min(W*0.24,260),cy=gr.top+gr.height*0.5,ax=Math.min(W*0.2,200),ay=Math.max(8,gr.height*0.16);
  const kx=cx+ax*Math.sin(t*0.55)+6*Math.sin(t*2.3),ky=cy+ay*Math.sin(t*1.1+0.6)+4*Math.sin(t*3.1);
  const rot=-18+16*Math.cos(t*0.55)+5*Math.sin(t*2.3);
  const k=document.getElementById('kite');if(k)k.setAttribute('transform',`translate(${kx.toFixed(1)} ${ky.toFixed(1)}) rotate(${rot.toFixed(1)})`);
  const r=rot*Math.PI/180,tx=kx-38*Math.sin(r),ty=ky+38*Math.cos(r);
  const mx=(tx+hx)/2,my=(ty+hy)/2,d=Math.hypot(hx-tx,hy-ty);
  const st=document.getElementById('kiteStr');if(st)st.setAttribute('d',`M${hx.toFixed(1)} ${hy.toFixed(1)}Q${(mx+d*0.1).toFixed(1)} ${(my+d*0.16).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`);
  let dd=`M${tx.toFixed(1)} ${ty.toFixed(1)}`;
  /* perf: the three tail bows are created once and only their path data changes (was innerHTML every frame) */
  const bw=document.getElementById('kiteBows');
  if(bw&&bw.childElementCount!==3){let h='';for(let i=2;i<=6;i+=2)h+=`<path fill="${i===4?'#FFD23F':'#4A7BF7'}" stroke="#1E2240" stroke-width="2" stroke-linejoin="round"/>`;bw.innerHTML=h}
  for(let i=1;i<=6;i++){
    const lag=t-i*0.16,px=tx+i*9*Math.cos(r+1.25)+7*Math.sin(lag*3.2+i*0.9)+i*2.2*Math.cos(lag*0.55)*-3,py=ty+i*11+3*Math.cos(lag*3.2+i);
    dd+=`L${px.toFixed(1)} ${py.toFixed(1)}`;
    if(i%2===0&&bw&&bw.children[i/2-1])bw.children[i/2-1].setAttribute('d',`M${(px-6).toFixed(1)} ${(py-4).toFixed(1)}l12 8v-8l-12 8z`);
  }
  const tl=document.getElementById('kiteTail');if(tl)tl.setAttribute('d',dd);
  if(still){kiteOn=false;return}
  requestAnimationFrame(kiteFrame);
}
function kiteStart(){kiteC=null;if(kiteOn||typeof requestAnimationFrame!=='function'||!document.getElementById('kiteSvg'))return;kiteOn=true;kiteLast=0;requestAnimationFrame(kiteFrame)}
window.addEventListener('resize',()=>{kiteC=null});
/* Home screen wardrobe: your bean sits beside your name; tapping it opens colours and every hat (locked ones show the wins needed). */
function homeLook(){return myLook()||{c:0,k:0}}
function meBean(){const l=homeLook();return charSVG({color:COLORS[l.c%6],acc:l.k,id:l.c},'idle')}
function lookSheetHTML(){
  const l=homeLook();
  const sw=COLORS.map((c,i)=>`<button class="pk-sw ${i===l.c?'sel':''}" data-hc="${i}" aria-label="${uiHTML('Color {number}',{number:fmt(i+1)})}" aria-pressed="${i===l.c}">${charSVG({color:c,acc:l.k,id:i},'idle')}</button>`).join('');
  let hats='';
  for(let i=0;i<hatCount();i++){
    const ok=hatUnlocked(i),ad=!ok&&HLAds.hatReady;
    hats+=`<button class="pk-hat ${i===l.k?'sel':''} ${ok?'':'locked'} ${ad?'ad':''}" data-hk="${i}" ${ok||ad?'':'disabled'} aria-pressed="${i===l.k}">${ok?'':`<span class="lockb">${ad?AD_SVG:LOCK_SVG}</span>`}<span class="hb">${charSVG({color:COLORS[l.c%6],acc:i,id:l.c},'idle')}</span><span class="hn">${ok?uiHTML(hatName(i)):uiHTML('Win {number}',{number:fmt(HAT_NEED[i]||99)})}</span></button>`;
  }
  return `<div class="sheet center has-x looksheet" aria-label="${uiHTML("Your look")}"><button class="ov-x" id="ovX" aria-label="${uiHTML("Close")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg></button><div class="look-me">${charSVG({color:COLORS[l.c%6],acc:l.k,id:l.c},'happy')}</div><div class="picker"><div class="pk-row">${sw}</div><div class="pk-grid">${hats}</div></div></div>`;
}
/* A locked hat after an ad: what the ad gives is said before it starts. */
const AD_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
function openHatAd(k){
  const c=homeLook().c;
  openOv(`<div class="sheet center has-x hat-ad"><button class="ov-x" id="ovX" aria-label="${uiHTML("Close")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg></button><div class="look-me">${charSVG({color:COLORS[c%6],acc:k,id:c},'happy')}</div><h2>${uiHTML(hatName(k))}</h2><p>${uiHTML('Watch an ad to wear this hat for the rest of today.')}</p><button class="btn primary full" id="hatAdBtn">${AD_SVG}<span>${uiHTML('Watch ad')}</span></button></div>`);
  $('#ovX').onclick=openLook;
  $('#hatAdBtn').onclick=async e=>{
    const b=e.currentTarget;b.disabled=true;
    const ok=await HLAds.hatWatch();
    if(ok){LS.set(LSK('hl-hat-day'),{k,day:stDay(0)});LS.set(LSK('hl-look'),{c,k});sfx('win')}
    if(b.isConnected&&!$('#ov').hidden)openLook();else render(true);
  };
}
function openLook(){
  HLAds.hatPrepare(()=>{if(view==='home'&&!$('#ov').hidden&&$('#ov .looksheet')){const y=$('#ov .sheet').scrollTop;openLook();$('#ov .sheet').scrollTop=y}});
  openOv(lookSheetHTML(),e=>{
    const b=e.target.closest?e.target.closest('button'):null;
    if(!b){if(e.target.id==='ov'){closeOv();render(true)}return}
    if(b.id==='ovX'){closeOv();render(true);return}
    const cur=homeLook();let nl=null;
    if(b.dataset.hc!=null)nl=validLook({...cur,c:+b.dataset.hc});
    else if(b.dataset.hk!=null&&!hatUnlocked(+b.dataset.hk)){if(HLAds.hatReady){sfx('pick');openHatAd(+b.dataset.hk)}return}
    else if(b.dataset.hk!=null)nl=validLook({...cur,k:+b.dataset.hk});
    if(nl){LS.set(LSK('hl-look'),nl);sfx('pick');const sc=$('#ov .sheet'),y=sc?sc.scrollTop:0;openLook();const s2=$('#ov .sheet');if(s2)s2.scrollTop=y}
  });
}
function homeHTML(){
  const sess=LS.get(LSK('hl-session'));const canRejoin=sess&&/^[A-Z]{4}$/.test(sess.code)&&Date.now()-sess.at<3*3600e3&&roomState==='ok';
  const online=roomState==='ok';
  if(canRejoin||ui.codeIn||ui.homeErr){if(!ui.fAuto){ui.fAuto=true;ui.friends=true}}else ui.fAuto=false;
  const joinRow=`<div class="join-row"><input dir="ltr" id="codeIn" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(ui.codeIn)}" placeholder="${uiHTML("CODE")}" aria-label="${uiHTML("Room code")}"><button class="btn ${ui.invited?'primary':''}" id="joinBtn" ${online?'':'disabled'}>${uiHTML("Join")}</button></div>${ui.homeErr?`<p class="err">${uiHTML(ui.homeErr)}</p>`:''}`; // right under the name for a new player with an invite link, so Join shows on small phones
  return `<main class="scroll home">${homeSceneHTML()}
<section class="hero"><button class="info-btn" id="infoBtn" aria-label="${uiHTML("About")}">i</button>${muteHTML()}<h1 class="logo big">High<span>&amp;</span>Low</h1><div class="skygap"></div>${stPillRow(eloPill())}${pwHomePill()}</section>
${offline()?offlineHTML():''}<section class="panel" ${offline()?'hidden':''}>
 ${eloClosed?`<p class="tip">${uiHTML(eloClosed==='void'?'The duel ended without a result. Your rating stays the same.':'Your last duel was closed before it ended, so it counts as a loss.')}</p>`:''}
 <div class="field me-row"><button class="me-btn" id="meBtn" aria-label="${uiHTML("Change look")}">${meBean()}</button><input dir="auto" id="nameIn"${window.HL_CHILD?' readonly':''} maxlength="12" autocomplete="nickname" aria-label="${uiHTML("Your name")}" value="${esc(NAME)}" placeholder="${uiHTML("Your name")}"></div>
 ${ui.invited?joinRow:''}
 ${modesHTML()}
 <button id="playBtn" class="btn primary big full">${uiHTML("Play")}</button>
 <button id="friendsBtn" class="btn full" aria-expanded="${!!ui.friends}">${uiHTML("Play with friends")}</button>
 <div class="friends ${ui.friends?'':'closed'}">
  ${canRejoin?`<button class="btn go full" id="rejoinBtn">${uiHTML('Rejoin room {code}',{code:sess.code})}</button>`:''}
  <button class="btn primary full" id="hostBtn" ${online?'':'disabled'}>${uiHTML("Host a game")}</button>
  ${ui.invited?'':joinRow}
  <button class="btn full" id="soloBtn" ${NEED_NET?'hidden':''}>${uiHTML("Practice")}</button>
 </div>
 ${roomState==='checking'?`<p class="tip">${uiHTML("Connecting…")}</p>`:''}
</section>
</main>`;
}
function inviteURL(){const app=window.HLNative||window.HL_FRAMED||location.protocol==='capacitor:';return (app&&window.HL_SITE?window.HL_SITE:location.origin+location.pathname)+'#room='+code} /* e04: inside the app the origin is capacitor://localhost or https://localhost, useless to a friend, so use the public address. The same goes for the address of a frame inside a game website */
function qrHTML(){
  if(!window.qrcode||!code)return '';
  try{const q=window.qrcode(0,'M');q.addData(inviteURL());q.make();
    return `<div class="qr"><img src="${q.createDataURL(6,2)}" alt="${uiHTML('QR code to join room {code}',{code})}" aria-describedby="roomQrHint"></div>
<p class="tip" id="roomQrHint">${uiHTML("To join, scan with your phone’s camera and open the link.")}</p>`}catch(e){return ''}
}
function trackConn(){
  if(view!=='game'||mode!=='online'||connected){discSince=0;return}
  if(!discSince){discSince=Date.now();later(()=>render(),2100)}
}
/* 'lost': this room had a line and lost it, or in a rated duel it has given no sign for 8 s (just after waking it gets 3 s to answer). 'first': its line has not come up yet, so nothing was lost. While a number is picked the header alone says that, and a duel against fill-ins does not wait for the line at all, from the moment its players are set. A strip while a number is picked hangs from the header over the face, so it pushes no button away from under the finger. */
function connBanner(){
  if(connected&&lineQuiet()&&Date.now()-wokeAt>3000)return 'lost';
  if(view!=='game'||mode!=='online'||preOn()||connected||!discSince||Date.now()-discSince<=2000)return '';
  if(lineUpAt)return 'lost';
  return picking()||(G&&G.phase!=='lobby'&&G.players.every(p=>p.bot||p.pid===PID))?'':'first';
}
/* A guest hears nothing from the host for 7 s. That is only the host's doing while this phone's own line is up, so every return of the line starts the 7 s again. */
function askHost(){return connected&&lineBackAt>0&&Date.now()-lineBackAt>7000}
function timerLeft(){
  if(!G||G.phase!=='play'||G.stage!=='await'||G.q||oppAway())return null;
  const lim=turnLimit();if(!lim)return null;
  const cur=G.players[G.turn];if(!cur||cur.bot||!cur.a)return null;
  if(ui.timerSeq!==G.gid+':'+G.seq)return null;
  const v=Math.max(0,Math.ceil(lim-(Date.now()-ui.timerStart)/1000));
  return G.timer>0||v<=OFF_SHOW?v:null;
}
function timerPill(){
  const v=timerLeft();if(v===null)return '';
  const f=Math.min(1,v/(G.timer||OFF_SHOW));
  return `<span class="tclock ${v<6?'low':''}" style="--f:${f.toFixed(3)};${ph(v<6?0.28:3.6,0)}" role="timer" aria-label="${uiHTML('{count} seconds left',{count:fmt(v)})}"><i class="bell l"></i><i class="bell r"></i><i class="foot l"></i><i class="foot r"></i><span class="face"><b>${fmt(v)}</b></span></span>`;
}
/* Number picking has no time limit. Once this phone is done it shows how long it has waited, and after 40 s what leaving does: it costs nothing, but a friends host closes the room for everyone. */
let waitGid='',waitAt=0,waitSaid='';
function waitSecs(){
  if(!G||G.phase!=='secrets'||(byPid(PID)&&!mySecret))return null;
  if(waitGid!==G.gid){waitGid=G.gid;waitAt=Date.now()}
  return Math.floor((Date.now()-waitAt)/1000);
}
function waitLong(){return waitSecs()>=40}
function leaveText(){return G.pub||!isHost?"You can leave for free. You won't lose any rating.":'If you leave, the room closes for everyone.'}
function waitText(){return uiText("You've waited {count} sec",{count:fmt(waitSecs())})}
/* A rated duel stands still while the other phone is away. The one who stays reads when that ends. */
function awayText(){const n=awayLeft();return n===null?'':uiText("If {name} isn't back in {count} sec, you win.",{name:duelOpp().name,count:fmt(n)}).replace(fmt(n)+' ',fmt(n)+'\u00a0')}
function awayHTML(){
  const o=duelOpp(),t=awayText();
  return `<main class="scroll"><section class="panel center"><div class="big-bean">${charSVG(pv(o),'scared','bob')}</div>${oppVanished()?`<h2>${uiHTML('{name} lost connection',{name:o.name})}</h2>`:''}<p class="hint">${uiHTML('Waiting for {name}…',{name:o.name})}</p>${t?`<p class="hint" id="awayFor">${esc(t)}</p>`:''}</section></main>`;
}
let awaySaid='';
function awayTick(){
  const el=$('#awayFor'),t=el&&awayText();if(!t)return;
  el.textContent=t;const k=G.gid+dw.heard;if(awaySaid!==k){awaySaid=k;announce(t)}
}
function waitTick(){
  const el=$('#waitFor');if(!el||waitSecs()===null)return;
  el.textContent=waitText();
  if(waitLong()&&waitSaid!==G.gid){waitSaid=G.gid;render();announce(uiText(leaveText()))}
}
const SPK='<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
function muteHTML(){
  const m=SFX.muted;
  return `<button class="mute-btn" id="muteBtn" aria-label="${uiHTML(m?'Unmute sounds':'Mute sounds')}" aria-pressed="${m}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none">${SPK}${m?'<path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>':'<path d="M16 8.5q3 3.5 0 7M19 5.5q6 6.5 0 13" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>'}</svg></button>`;
}
function headerHTML(){
  const cb=connBanner(),fl=repBtnHTML('mute-btn flag-btn'),st=mode==='solo'?`<span class="status solo"><i></i>${uiHTML("Practice")}</span>`:(connected&&!cb?`<span class="status${fl?' fl':''}"><i></i>${uiHTML("Live")}</span>`:`<span class="status off${fl?' fl':''}"><i></i>${uiHTML("Connecting")}</span>`);
  const ban=cb?`<div class="conn-banner ${cb}">${uiHTML(cb==='lost'?"Reconnecting…":"Connecting…")}</div>`:'';
  const hung=!!ban&&picking();
  return `<header class="bar${hung?' hung':''}"><h1 class="logo small">High<span>&amp;</span>Low</h1>${mode==='online'&&!isPub?`<span class="pill">${esc(code)}</span>`:''}${st}${fl}${muteHTML()}<button class="btn sm" id="leaveBtn">${uiHTML("Leave")}</button>${hung?ban+'</header>':'</header>'+ban}`;
}
function gameHTML(){
  if(!G&&hostGone)return headerHTML()+`<main class="scroll"><section class="panel center"><div class="big-bean">${charSVG({color:COLORS[2],acc:4,id:2},'scared','bob')}</div>${hostGone.sure?`<h2>${uiHTML('{name} lost connection',{name:hostGone.name})}</h2>`:''}<p class="hint">${uiHTML('Waiting for {name}…',{name:hostGone.name})}</p></section></main>`;
  if(preOn())return headerHTML()+secretsHTML();
  if(mode==='search'||(isPub&&!G))return waitHTML(null);
  if(!G){
    return headerHTML()+`<main class="scroll"><section class="panel center"><div class="big-bean">${charSVG({color:COLORS[2],acc:4,id:2},'scared','bob')}</div><h2>${uiHTML('Looking for room {code}…',{code})}</h2>${askHost()?`<p class="hint">${uiHTML('Ask your friend to open High & Low again. You will join by yourself.')}</p>`:''}
</section></main>`;
  }
  if(G.phase==='lobby')return G.pub?waitHTML(G.players):headerHTML()+lobbyHTML();
  if(G.phase==='secrets')return headerHTML()+secretsHTML();
  if((!byPid(PID)||replaced())&&G.phase!=='over')return headerHTML()+`<main class="cast" data-showdown="${uiHTML('FINAL SHOWDOWN')}">${G.players.map(cardHTML).join('')}</main><section class="tray"><p class="hint">${uiHTML("Watching")}</p></section>`;
  if(oppAway())return headerHTML()+awayHTML();
  if(askViewOn())return headerHTML()+askViewHTML();
  if(guessViewOn())return headerHTML()+guessViewHTML();
  const duel=G.players.length===2,me0=G.players.findIndex(p=>p.pid===PID);
  const order=duel&&me0===0?[1,0]:G.players.map((_,i)=>i);
  return headerHTML()+`<main class="cast ${duel?'duel':''}" data-showdown="${uiHTML('FINAL SHOWDOWN')}"><div class="clock-corner">${timerPill()}</div>${order.map(i=>cardHTML(G.players[i],i)).join(duel?rqMidHTML():'')}</main><section class="tray">${trayHTML()}</section>`;
}
function canAct(){
  if(!G||G.phase!=='play'||oppAway())return false;
  const cur=G.players[G.turn];const sent=myPres.act&&myPres.act.gid===G.gid&&myPres.act.seq===G.seq;
  const me=byPid(PID);if(!me||me.bot||!me.a)return false;
  return cur&&cur.pid===PID&&G.stage==='await'&&!G.q&&!sent;
}
function curTarget(){
  if(!G||G.phase!=='play'||G.stage==='wheel'||!G.sub||!G.sub.length)return null;
  if(isAsk(G.sub[0])){const c=G.players[G.turn];return c?focusOf(c.pid):null}
  return byPid(G.sub[0]);
}
function guessViewOn(){const t=curTarget();return canAct()&&!isAsk(G.sub[0])&&!!t&&t.a}
function guessViewHTML(){
  const t=curTarget(),tv=mv(t),xs=myXs(tv),btns=[];
  for(let n=tv.lo;n<=tv.hi;n++){const x=xs.includes(n);btns.push(`<button class="g" ${x?'disabled':`data-n="${n}"`}>${fmt(n)}</button>`)}
  return `<main class="guessv"><div class="ask-top">${timerPill()}${pwBtnHTML()}</div>
<div class="ped"><div class="ped-bean jit">${popHTML(t.pid)}${charSVG(pv(t),'scared')}</div><div class="ped-base"><b>${esc(t.name)}</b>${botTag(t)}</div></div>
<p class="ped-q">${uiHTML("Which one is it?")}</p>
<div class="guess-grid big n${btns.length} ${fmt(tv.hi).length>=7?'c2':fmt(tv.hi).length>=5?'c3':''}">${btns.join('')}</div></main>`;
}
function askViewOn(){const t=curTarget();return canAct()&&isAsk(G.sub[0])&&!!t&&t.a}
const BIG_UP=`<svg class="arrow" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8l40 46H66v38H34V54H10z" fill="#fff" stroke="#1E2240" stroke-width="6" stroke-linejoin="round"/></svg>`;
const BIG_DN=`<svg class="arrow" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 92l40-46H66V8H34v38H10z" fill="#fff" stroke="#1E2240" stroke-width="6" stroke-linejoin="round"/></svg>`;
const BKSP=`<svg viewBox="0 0 32 24" aria-hidden="true" width="30" height="22"><path d="M10 2h19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H10L1 12z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M15 8l8 8M23 8l-8 8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
function padHTML(extra,rise){
  const k=n=>`<button class="key" data-k="${n}">${n}</button>`;
  return `<div class="pad ${rise?'rise':''}">${[1,2,3,4,5,6,7,8,9].map(k).join('')}<button class="key del" data-k="del" aria-label="${uiHTML("Delete")}">${BKSP}</button>${k(0)}${extra}</div>`;
}
function askSlots(t){
  const lo=ui.dir==='l'?t.lo+1:t.lo,hi=ui.dir==='l'?t.hi:t.hi-1;
  const a=String(lo),b=String(hi),n=b.length;let prefix='';
  if(a.length===n){let i=0;while(i<n&&a[i]===b[i])i++;prefix=a.slice(0,i)}
  if(prefix.length>=n)prefix=prefix.slice(0,n-1);
  return{lo,hi,n,prefix,open:n-prefix.length};
}
/* The asking slider. x is always a whole number inside the allowed range for the chosen direction. */
function askX(){
  const t=curTarget();if(!t)return null;
  const sl=askSlots(mv(t));if(!ui.num)return null;
  const x=Number(sl.prefix+ui.num);
  return Number.isInteger(x)?Math.min(sl.hi,Math.max(sl.lo,x)):null;
}
function setAskX(x){
  const t=curTarget();if(!t)return;
  const sl=askSlots(mv(t));x=Math.min(sl.hi,Math.max(sl.lo,Math.round(x)));
  const str=String(x);ui.num=sl.prefix&&str.startsWith(sl.prefix)&&str.length===sl.n?str.slice(sl.prefix.length):str;ui.err='';
}
function askMid(tv){return ui.dir==='l'?Math.ceil((tv.lo+tv.hi+1)/2):Math.floor((tv.lo+tv.hi-1)/2)}
function sliderParts(tv,x){
  const T=tv.hi-tv.lo+1,hiMode=ui.dir!=='l';
  const leftN=Math.min(T-1,Math.max(1,hiMode?x-tv.lo+1:x-tv.lo)),cut=tv.lo+leftN;
  const rg=(a,b)=>a===b?fmt(a):fmt(a)+' – '+fmt(b);
  return{T,leftN,f:leftN/T,lc:hiMode?'no':'yes',rc:hiMode?'yes':'no',lt:rg(tv.lo,cut-1),rt:rg(cut,tv.hi)};
}
function sliderHTML(tv){
  const x=askX();if(x===null)return '';
  const q=sliderParts(tv,x),seg=(c,fl,fr)=>`<i class="${c} ${fr<0.17?'tiny':''}" style="flex:${fl} 1 0"><em>${uiHTML(c==='yes'?'YES':'NO')}</em></i>`;
  return `<div class="sld" id="sld" role="slider" tabindex="0" aria-label="${uiHTML("Number")}" aria-valuemin="${askSlots(tv).lo}" aria-valuemax="${askSlots(tv).hi}" aria-valuenow="${x}" aria-valuetext="${uiHTML('{direction} than {number}',{direction:uiText(ui.dir==='l'?'Lower':'Higher'),number:fmt(x)})}">
<div class="sld-track" id="sldTrack">${seg(q.lc,q.leftN,q.f)}${seg(q.rc,q.T-q.leftN,1-q.f)}<b class="sld-thumb" id="sldThumb" style="left:${(q.f*100).toFixed(3)}%"></b></div>
<div class="rl-caps"><span class="${q.lc}" id="sldL">${q.lt}</span><span class="${q.rc}" id="sldR">${q.rt}</span></div></div>`;
}
/* Repaint the slider in place while dragging, so the finger never loses the thumb. */
function sliderPaint(){
  const t=curTarget(),x=askX();if(!t||x===null)return;
  const tv=mv(t),q=sliderParts(tv,x),tr=$('#sldTrack');if(!tr)return;
  const segs=tr.querySelectorAll('i');
  if(segs[0]){segs[0].style.flex=q.leftN+' 1 0';segs[0].classList.toggle('tiny',q.f<0.17)}
  if(segs[1]){segs[1].style.flex=(q.T-q.leftN)+' 1 0';segs[1].classList.toggle('tiny',1-q.f<0.17)}
  const th=$('#sldThumb');if(th)th.style.left=(q.f*100).toFixed(3)+'%';
  const l=$('#sldL'),r=$('#sldR');if(l)l.textContent=q.lt;if(r)r.textContent=q.rt;
  const bn=$('#bigNum');if(bn)bn.textContent=fmt(x);
  const sd=$('#sld');if(sd){sd.setAttribute('aria-valuenow',x);sd.setAttribute('aria-valuetext',uiText('{direction} than {number}',{direction:uiText(ui.dir==='l'?'Lower':'Higher'),number:fmt(x)}))}
}
function secPaint(){
  const tr=$('#secTrack');if(!tr)return false;
  const mx=pickMax(),n=Math.min(mx,Math.max(1,Number(ui.sec)||1)),f=mx>1?(n-1)/(mx-1):0,pc=(f*100).toFixed(3)+'%';
  {const sd=$('#secSld');if(sd){sd.setAttribute('aria-valuenow',n);sd.setAttribute('aria-valuetext',fmt(n))}}
  $('#secFill').style.width=pc;$('#secThumb').style.left=pc;$('#secNum').textContent=fmt(n);
  const lb=$('#lockBtn');if(lb)lb.disabled=false;
  return true;
}
function secBind(){
  const sd=$('#secSld'),tr=$('#secTrack');if(!sd||!tr)return;
  const at=e=>{
    const r=tr.getBoundingClientRect(),f=Math.min(1,Math.max(0,((e.clientX-r.left)/Math.max(1,r.width)-0.04)/0.92));
    const n=String(1+Math.round(f*(pickMax()-1)));
    if(n!==ui.sec){ui.sec=n;ui.secTyped=false;ui.err='';secPaint();haptic('tick');const now=Date.now();if(now-sldTickAt>70){sldTickAt=now;sfx('tick',{vol:0.5,rate:0.9+f*0.5})}}
  };
  let down=false;
  sd.onpointerdown=e=>{down=true;sldDown=true;try{sd.setPointerCapture(e.pointerId)}catch(_){}sd.classList.add('drag');at(e);e.preventDefault()};
  sd.onpointermove=e=>{if(down)at(e)};
  const up=()=>{if(down){down=false;sldDown=false;sd.classList.remove('drag');buzz(8);if(sldPend){sldPend=false;render(true)}}};
  sd.onpointerup=up;sd.onpointercancel=up;
  sd.onkeydown=e=>{const x=a11SldKey(e,Number(ui.sec)||1,1,pickMax());if(x===null)return;e.preventDefault();ui.sec=String(x);ui.secTyped=false;ui.err='';secPaint();sfx('tick',{vol:0.5})};
}
/* keyboard for both sliders: Left/Right 1, Shift 10, PageUp/PageDown 10% of the range, Home/End. Returns the new value or null. */
function a11SldKey(e,x,lo,hi){
  if(e.ctrlKey||e.metaKey||e.altKey)return null;
  const k=e.key,st=e.shiftKey?10:1,pg=Math.max(1,Math.round((hi-lo+1)/10));let n=null;
  if(k==='ArrowLeft'||k==='ArrowDown')n=x-st;else if(k==='ArrowRight'||k==='ArrowUp')n=x+st;
  else if(k==='PageDown')n=x-pg;else if(k==='PageUp')n=x+pg;else if(k==='Home')n=lo;else if(k==='End')n=hi;
  return n===null?null:Math.min(hi,Math.max(lo,n));
}
let sldTickAt=0;
function sliderBind(){
  const sd=$('#sld'),tr=$('#sldTrack');if(!sd||!tr)return;
  const at=e=>{
    const t=curTarget();if(!t)return;
    const tv=mv(t),r=tr.getBoundingClientRect(),T=tv.hi-tv.lo+1;
    const f=Math.min(1,Math.max(0,((e.clientX-r.left)/Math.max(1,r.width)-0.04)/0.92));
    const leftN=Math.min(T-1,Math.max(1,Math.round(f*T)));
    const before=ui.num;setAskX(ui.dir!=='l'?tv.lo+leftN-1:tv.lo+leftN);
    if(ui.num!==before){sliderPaint();haptic('tick');const now=Date.now();if(now-sldTickAt>70){sldTickAt=now;sfx('tick',{vol:0.5,rate:0.9+f*0.5})}}
  };
  let down=false;
  sd.onpointerdown=e=>{down=true;sldDown=true;try{sd.setPointerCapture(e.pointerId)}catch(_){}sd.classList.add('drag');at(e);e.preventDefault()};
  sd.onpointermove=e=>{if(down)at(e)};
  const up=()=>{if(down){down=false;sldDown=false;sd.classList.remove('drag');buzz(8);if(sldPend){sldPend=false;render(true)}}};
  sd.onpointerup=up;sd.onpointercancel=up;
  sd.onkeydown=e=>{const t=curTarget(),cur=askX();if(!t||cur===null)return;const sl=askSlots(mv(t)),x=a11SldKey(e,cur,sl.lo,sl.hi);if(x===null)return;e.preventDefault();if(x!==cur){setAskX(x);sliderPaint();sfx('tick',{vol:0.5})}};
}
function askRowHTML(f,fv){
  const o=askTg(PID).filter(x=>x.pid!==f.pid);
  return `<span class="ar f"><span class="ar-b">${charSVG(pv(f),'scared','bob')}</span><span class="ar-r">${rangeHTML(fv.lo,fv.hi)}</span></span>`+o.map(x=>`<span class="ar"><span class="ar-b">${charSVG(pv(x),'scared','bob')}</span></span>`).join('');
}
/* Group games, one opponent at a time: a big banner of who this question goes to. */
function whoHTML(t,tv){
  const k=G.gid+':'+G.seq,fresh=ui.whoK!==k;ui.whoK=k;
  return `<div class="who ${fresh?'pop':''}" style="--c:${esc(pv(t).color||'#fff')}"><span class="who-b">${charSVG(pv(t),'scared','bob')}</span><span class="who-t"><b>${esc(t.name)}</b><em>${rangeHTML(tv.lo,tv.hi)}</em></span>${botTag(t)}</div>`;
}
const ICO_PAD=`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="currentColor">${[4,12,20].map(y=>[4,12,20].map(x=>`<rect x="${x-2.6}" y="${y-2.6}" width="5.2" height="5.2" rx="1.4"/>`).join('')).join('')}</g></svg>`;
const ICO_SLD=`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2 12h20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="9" y="5" width="6" height="14" rx="2.5" fill="#fff" stroke="currentColor" stroke-width="2.5"/></svg>`;
function askViewHTML(){
  const t=curTarget(),me=byPid(PID),tv=mv(t);
  const k=(G.subN||1)-G.sub.length+1;
  const one=G.players.length>2&&askTg(PID).length===1;
  const top=`<div class="ask-top">${ui.step==='num'?`<button class="btn sm" id="askBack">${uiHTML("Back")}</button><button class="btn sm padtog" id="padTog" aria-label="${uiHTML(ui.pad?'Use the slider':'Use the number pad')}">${ui.pad?ICO_SLD:ICO_PAD}</button>`:''}
${timerPill()}${ui.step==='num'?'':pwBtnHTML()}${one?'':`<div class="ask-row">${askRowHTML(t,tv)}</div>`}</div>${one?whoHTML(t,tv):''}`;
  if(ui.step!=='num'){
    const bk=G.gid+':'+G.seq;
    if(!sfxSeen.burst.has(bk)){sfxSeen.burst.add(bk);[0,0.14,0.28,0.42].forEach(d=>sfx('babble'+rnd(1,3),{delay:d,rate:babRate()+(Math.random()-.5)*0.16}))}
    return `<section class="askv">${top}${hint('dir','Tap HIGHER or LOWER')}<div class="split">
<button class="half hi" data-pickdir="h">${BIG_UP}<span class="word">${uiHTML("HIGHER")}</span></button>
<button class="half lo" data-pickdir="l"><span class="word">${uiHTML("LOWER")}</span>${BIG_DN}</button>
<div class="speaker"><span class="spk-bean jit-slow">${charSVG(pv(me),'talk')}</span><div class="speech"><span class="jit">${uiHTML("Is it…")}</span></div></div>
</div></section>`;
  }
  const land=ui.land;ui.land=false;
  const word=ui.dir==='l'?'LOWER':'HIGHER';
  if(!ui.num)setAskX(askMid(tv));
  const x=askX(),ty=ui.pad?(ui.typed||''):null;
  return `<section class="askv ${ui.pad?'padon':''}">${top}
<div class="say"><span class="spk-bean jit-slow">${charSVG(pv(me),'talk')}</span>
<div class="speech big ${land?'pop':''}">${uiMarkup('Is it {direction} than {number}?',{direction:`<button class="dirword ${ui.dir==='l'?'lo':'hi'} ${land?'land':''}" id="flipDir" aria-label="${uiHTML(ui.dir==='l'?'Lower, switch to higher':'Higher, switch to lower')}">${uiHTML(word)}</button>`,number:`<span class="numslot"><span class="bignum ${ty===''?'blank':''}" id="bigNum">${ty===null?fmt(x):ty===''?'_':fmt(Number(ty))}</span></span>`})}</div></div>
${ui.pad?'':sliderHTML(tv)}
${ui.err?`<p class="err">${esc(ui.err)}</p>`:''}
${ui.pad?padHTML('',false):''}
<div class="nudge two" ${ui.pad?'hidden':''}><button class="key nb" data-k="dec" aria-label="${uiHTML("One lower")}">−</button><button class="key nb" data-k="inc" aria-label="${uiHTML("One higher")}">+</button></div>
<button class="btn primary big full" id="askGo">${uiHTML("Ask")}</button>
</section>`;
}
function wheelSVG(){
  const ps=G.players,n=ps.length,R=134,c=140;
  const pt=a=>{const r=a*Math.PI/180;return[(c+R*Math.sin(r)).toFixed(2),(c-R*Math.cos(r)).toFixed(2)]};
  let s='';
  ps.forEach((p,i)=>{
    const a0=i*360/n,a1=(i+1)*360/n,[x0,y0]=pt(a0),[x1,y1]=pt(a1),mid=(a0+a1)/2;
    s+=n===1?`<circle cx="${c}" cy="${c}" r="${R}" fill="#FFF8EC"/>`:`<path d="M${c} ${c}L${x0} ${y0}A${R} ${R} 0 ${a1-a0>180?1:0} 1 ${x1} ${y1}Z" fill="${i%2?'#F1E4CB':'#FFF8EC'}" stroke="#1E2240" stroke-width="3" stroke-linejoin="round"/>`;
    const bean=charSVG(pv(p),'idle').replace(/^<svg[^>]*>/,`<svg x="${c-24}" y="${c-R+16}" width="48" height="67" viewBox="0 -14 100 140">`);
    s+=`<g transform="rotate(${mid.toFixed(2)} ${c} ${c})">${bean}<text x="${c}" y="${c-R+100}" text-anchor="middle" font-family="Bagel Fat One, sans-serif" font-size="15" fill="#1E2240">${esc(p.name)}</text></g>`;
  });
  s+=`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#1E2240" stroke-width="6"/><circle cx="${c}" cy="${c}" r="20" fill="#1E2240"/><text x="${c}" y="${c+8}" text-anchor="middle" font-family="Bagel Fat One, sans-serif" font-size="22" fill="#FFD23F">?</text>`;
  return `<svg viewBox="0 0 280 280" aria-hidden="true">${s}</svg>`;
}
/* First duel ever, against the built-in rival: no wheel to wait for, just the two of them. */
function showFirst(){
  const id=++sceneSeq,me=byPid(PID),o=G.players.find(p=>p.pid!==PID);
  openOv(`<div class="sheet center"><div class="stage"><div class="actor a-hop pw2 pw-w">${charSVG(pv(me),'happy')}</div><div class="actor pw2 pw-l">${charSVG(pv(o),'idle')}</div></div><h2>${uiHTML('You go first!')}</h2></div>`);
  sfx('vo_ready');buzz(40);
  later(()=>{if(id===sceneSeq)closeOv()},1500);
}
function showWheel(){
  if(!G)return;
  if(firstGid===G.gid)return showFirst();
  const id=++sceneSeq,n=G.players.length,w=360/n,first=G.players[G.turn];
  const final=360*6-(G.turn+.5)*w+(Math.random()-.5)*w*.6;
  openOv(`<div class="sheet center"><h2>${uiHTML("Who goes first?")}</h2><div class="wheel-wrap"><div class="wheel" id="wheel">${wheelSVG()}</div>
<svg class="pointer" viewBox="0 0 40 44" aria-hidden="true"><path d="M20 42L4 6h32z" fill="#EE4B3B" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/></svg></div>
<p id="wheelMsg" class="wheel-msg"></p></div>`);
  const el=$('#wheel');
  sfx('spin');sfx('vo_ready',{delay:0.3});
  {let prev=null,cum=0,idx=0;
   const loop=()=>{
    if(id!==sceneSeq||!el||!el.isConnected)return;
    try{
      const tf=getComputedStyle(el).transform,m=tf&&tf.match(/matrix\(([^)]+)\)/);
      if(m){const v=m[1].split(',').map(Number),raw=Math.atan2(v[1],v[0])*180/Math.PI;
        if(prev!==null){let d=((raw-prev)%360+360)%360;if(d>180)d-=360;if(d>0)cum+=d}
        prev=raw;
        const ni=Math.floor(cum/w);let c=0;
        while(idx<ni){idx++;if(c++<3)sfx('tick')}
      }
    }catch(e){}
    requestAnimationFrame(loop);
   };
   requestAnimationFrame(loop);}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(el)el.style.transform=`rotate(${final}deg)`}));
  later(()=>{if(id!==sceneSeq)return;const m=$('#wheelMsg');if(m){m.textContent=first.pid===PID?uiText('You go first!'):uiText('{name} goes first!',{name:first.name});m.classList.add('win')}sfx('wheelland');buzz(40)},4300);
  later(()=>{if(id===sceneSeq)closeOv()},5800);
}
function padPress(k){
  const field=picking()?'sec':'num';
  if(field==='num'&&ui.pad&&(/^\d$/.test(k)||k==='del')){
    const max=String(askSlots(mv(curTarget())).hi).length;let v=ui.typed||'';
    if(k==='del'){sfx('del');v=v.slice(0,-1)}
    else{sfx('key');if(v.length<max&&!(v===''&&k==='0'))v+=k}
    ui.typed=v;ui.err='';render(true);return;
  }
  const sl=field==='num'?askSlots(mv(curTarget())):null;
  const maxLen=sl?sl.open:String(pickMax()).length;
  let v=ui[field];
  if(field==='sec'&&(k==='inc'||k==='dec')){sfx('tick');ui.sec=String(Math.min(pickMax(),Math.max(1,(Number(ui.sec)||1)+(k==='inc'?1:-1))));ui.secTyped=false;ui.err='';if(!secPaint())render(true);return}
  if(field==='sec'&&!ui.secTyped&&(/^\d$/.test(k)||k==='del')){v='';ui.secTyped=true}
  if(k==='del'){sfx('del');v=v.slice(0,-1)}
  else if(k==='mid'||k==='inc'||k==='dec'){const t=curTarget();if(!t)return;sfx(k==='mid'?'pick':'tick');const cur=askX();setAskX(k==='mid'||cur===null?askMid(mv(t)):cur+(k==='inc'?1:-1));if($('#sldTrack')){sliderPaint();return}render(true);return}
  else if(/^\d$/.test(k)){if(field==='sec')sfx('key');else sfx('babble'+(1+ui.num.length%3),{rate:babRate()+ui.num.length*0.04});if(v.length<maxLen&&!(v===''&&k==='0'&&!(sl&&sl.prefix)))v+=k}
  ui[field]=v;ui.err='';render(true);
}
function lobbyHTML(){
  const rows=G.players.map(p=>`<div class="prow2"><span class="lpic">${popHTML(p.pid)}${charSVG(pv(p),'idle','bob')}</span><span class="who"><b>${esc(p.name)}</b>${p.pid===PID?`<span class="tag up">${uiHTML("YOU")}</span>`:''}${botTag(p)}${p.pid===G.players[0].pid&&!p.bot&&mode==='online'?`<span class="tag">${uiHTML("HOST")}</span>`:''}</span>
${isHost&&p.bot?`<button class="x" data-rmbot="${esc(p.pid)}" aria-label="${uiHTML('Remove {name}',{name:p.name})}">×</button>`:(p.pid===PID?`<button class="btn sm" id="lookBtn" aria-expanded="${!!ui.picker}">${uiHTML("Change look")}</button>`:'<span></span>')}</div>`).join('');
  const full=!byPid(PID)&&G.players.length>=6;
  return `<main class="scroll">
${mode==='online'?`<section class="panel center"><div class="code">${esc(code)}</div>${qrHTML()}${isHost?`<button class="btn primary full" id="inviteBtn">${uiHTML(ui.inviteCopied?'Copied':'Send invite')}</button>${ui.inviteUrl?`<p class="tip invite-url" style="user-select:text;-webkit-user-select:text;word-break:break-all">${esc(ui.inviteUrl)}</p>`:''}`:''}${isHost&&G.players.filter(q=>!q.bot).length<2?`<div class="join-row lob-join"><input dir="ltr" id="lobCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(ui.codeIn)}" placeholder="${uiHTML("CODE")}" aria-label="${uiHTML("Friend's room code")}"><button class="btn" id="lobJoin">${uiHTML("Join")}</button></div>${ui.lobErr?`<p class="err">${uiHTML(ui.lobErr)}</p>`:''}`:''}</section>`:''}
<section class="panel"><h2>${uiHTML("Players")} <small>${uiHTML('{count} of 6',{count:fmt(G.players.length)})}</small></h2><div class="plist">${rows}</div>
${ui.picker&&byPid(PID)?pickerHTML():''}
${isHost&&G.players.length<6?`<button class="btn sm" id="addBot" aria-describedby="botHint" style="justify-self:start">${uiHTML("+ Add a bot")}</button>`:''}
${isHost||G.players.some(p=>p.bot)?`<p class="tip" id="botHint">${uiHTML("Bots take a seat and play their own turns.")}</p>`:''}
${full?`<p class="err">${uiHTML("This room is full")}</p>`:''}</section>
${byPid(PID)?`<div class="taunt-wrap">${tauntBar()}</div>`:''}
<section class="panel"><h2>${uiHTML("Number range")}</h2>
<p class="tip" id="roomRangeHint">${uiHTML("Everyone picks a secret number from this range.")}</p>
${isHost?`<div class="chips">${[100,1000,10000,100000].map(m=>`<button class="chip-btn" data-max="${m}" aria-describedby="roomRangeHint" aria-pressed="${G.max===m}">${rangeHTML(1,m)}</button>`).join('')}</div>`:`<p class="tip">${rangeHTML(1,G.max)}</p>`}
<h2>${uiHTML("Turn timer")}</h2>
<p class="tip" id="roomTimerHint">${uiHTML("With the timer on, the game takes your turn when time runs out.")}</p>
${mode==='online'?`<p class="tip" id="roomTimerOff">${uiHTML('With the timer off, the game takes your turn after {count} seconds, but only if other people are waiting.',{count:fmt(OFF_SECS)})}</p>`:''}
${isHost?`<div class="chips">${[[0,'Off'],[20,'20 sec'],[40,'40 sec']].map(([v,l])=>`<button class="chip-btn" data-timer="${v}" aria-describedby="roomTimerHint" aria-pressed="${(G.timer||0)===v}">${uiHTML(l==='Off'?l:'{count} sec',{count:fmt(v)})}</button>`).join('')}</div>`:`<p class="tip">${G.timer?uiHTML('{count} sec',{count:fmt(G.timer)}):uiHTML('Off')}</p>`}</section>
${isHost?`<button class="btn primary big" id="startBtn" style="justify-self:center" ${G.players.length<2?'disabled':''}>${uiHTML(G.players.length<2?'Waiting for players…':'Start game')}</button>`:`<p class="hint" style="text-align:center">${uiHTML("Waiting for the host…")}</p>`}
</main>`;
}
const LOCK_SVG='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="2" fill="#1E2240"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="#1E2240" stroke-width="2"/></svg>';
function pickerHTML(){
  const me=byPid(PID),l=myLook();
  const curC=me.c%6,curK=l?l.k:(me.k!=null?me.k:me.c);
  const sw=COLORS.map((c,i)=>{const taken=G.players.some(q=>q.pid!==PID&&q.c===i);
    return `<button class="pk-sw ${i===curC?'sel':''}" data-lc="${i}" ${taken?'disabled':''} aria-label="${uiHTML('Color {number}',{number:fmt(i+1)})}" aria-pressed="${i===curC}">${charSVG({color:c,acc:curK,id:i},'idle')}</button>`}).join('');
  let hats='';
  for(let i=0;i<hatCount();i++){
    const ok=hatUnlocked(i);
    hats+=`<button class="pk-hat ${i===curK?'sel':''} ${ok?'':'locked'}" data-lk="${i}" ${ok?'':'disabled'} aria-pressed="${i===curK}">${ok?'':`<span class="lockb">${LOCK_SVG}</span>`}<span class="hb">${charSVG({color:COLORS[curC],acc:i,id:curC},'idle')}</span><span class="hn">${ok?uiHTML(hatName(i)):uiHTML('Win {number}',{number:fmt(HAT_NEED[i]||99)})}</span></button>`;
  }
  return `<div class="picker"><div class="pk-row">${sw}</div><div class="pk-grid">${hats}</div></div>`;
}
function setLook(patch){
  const me=byPid(PID);if(!me)return;
  const cur=myLook()||{c:me.c%6,k:me.k!=null?me.k:me.c};
  const nl=validLook({...cur,...patch});if(!nl)return;
  LS.set(LSK('hl-look'),nl);setP({look:nl});sfx('pick');render(true);
}
/* Right of (or under) the number: who is in and who is ready. While the match is still being found: who is here so far. */
function pickSideHTML(){
  if(preOn()){const ps=G&&byPid(PID)?G.players:null;return waitRows(ps)+(ps&&ps.length>1?'':findingHTML())}
  const list=G.players.map(p=>{const r=(p.bot&&!(G.bw&&G.bw[p.pid]))||(getPres(p.pid)||{}).ready===G.gid;return `<div class="prow2"><span>${charSVG(pv(p),r?'idle':'scared')}</span><span class="who"><b>${esc(p.name)}</b>${p.pid===PID?`<span class="tag up">${uiHTML("YOU")}</span>`:''}${botTag(p)}</span><span class="${r?'state-ok':'state-wait'}">${uiHTML(r?'Ready':'Picking…')}</span></div>`}).join('');
  return `<h2>${uiHTML("Who's ready")}</h2><div class="ready-list">${list}</div>`+(picking()?'':`
<p class="hint" id="waitFor">${esc(waitText())}</p>${waitLong()?`<p class="tip">${uiHTML(leaveText())}</p>`:''}`);
}
const pickMe=()=>{const m=G&&byPid(PID),l=m||myLook()||{};return pv({c:l.c!=null?l.c:0,k:l.k!=null?l.k:null})};
const pickKey=()=>JSON.stringify([pickMax(),pickMe(),HLI18n.locale()]);
function secretsHTML(){
  if(picking()){
    const mx=pickMax();
    if(!preOn()&&ui.secGid!==G.gid){ui.secGid=G.gid;ui.sec=String(rnd(1,mx));ui.secTyped=false}
    const n=Math.min(mx,Math.max(1,Number(ui.sec)||1)),f=mx>1?(n-1)/(mx-1):0;
    return `<main class="scroll"><section class="panel center secpick" id="pickPanel" data-key="${esc(pickKey())}"><div class="big-bean">${charSVG(pickMe(),'scared','bob')}</div><h2 style="font-family:var(--display);font-weight:400">${uiHTML("Pick your number")}</h2>
<div class="secret-big entry" id="secNum">${ui.sec?fmt(n):'&nbsp;'}</div>
<div class="sld one" id="secSld" role="slider" tabindex="0" aria-label="${uiHTML("Your number")}" aria-valuemin="1" aria-valuemax="${mx}" aria-valuenow="${n}" aria-valuetext="${fmt(n)}"><div class="sld-track" id="secTrack"><i class="pick" id="secFill" style="width:${(f*100).toFixed(3)}%"></i><b class="sld-thumb" id="secThumb" style="left:${(f*100).toFixed(3)}%"></b></div>
<div class="sld-ends"><span>1</span><span>${fmt(mx)}</span></div></div>
${ui.err?`<p class="err">${esc(ui.err)}</p>`:''}
<div class="nudge"><button class="key nb" data-k="dec" aria-label="${uiHTML("One lower")}">−</button><button class="key mid" data-k="rand">${uiHTML("RANDOM")}</button><button class="key nb" data-k="inc" aria-label="${uiHTML("One higher")}">+</button></div>
<div hidden>${padHTML('',false)}</div>
<button class="btn go big full" id="lockBtn" ${ui.sec?'':'disabled'}>${uiHTML("Lock it in")}</button></section>
<section class="panel" id="pickSide">${pickSideHTML()}</section></main>`;
  }
  const mine=preOn()?ui.pre.n:mySecret&&mySecret.n;
  return `<main class="scroll"><section class="panel center"><div class="secret-big">${ui.show&&mine?fmt(mine):'••••'}</div><button class="link" id="showBtn">${uiHTML(ui.show?'Hide':'Show')}</button></section>
<section class="panel">${pickSideHTML()}</section></main>`;
}
/* The rival arrives and the duel starts while a finger may be on the slider or a button. Then only what is around the number is redrawn, so no tap gets lost. */
function pickPatch(app){
  const p=app.querySelector('#pickPanel'),side=app.querySelector('#pickSide');
  if(!p||!side||view!=='game'||!picking()||ui.err||!ui.sec||p.querySelector('.err')||p.dataset.key!==pickKey())return false;
  if(!preOn())ui.secGid=G.gid;
  const h=headerHTML(),main=app.querySelector('main');
  if(h!==pickHead){while(main.previousSibling)main.previousSibling.remove();main.insertAdjacentHTML('beforebegin',h);pickHead=h;bindHead()}
  side.innerHTML=pickSideHTML();secPaint();
  return true;
}
let pickHead='';
let hpPrev={},hpGid='';
function hpHTML(pid,v,z){
  if(hpGid!==G.gid){hpGid=G.gid;hpPrev={}}
  const n=v.hi-v.lo+1;
  let st=hpPrev[pid];if(!st)st=hpPrev[pid]={lo:v.lo,hi:v.hi,plo:v.lo,phi:v.hi,at:0};
  if(st.lo!==v.lo||st.hi!==v.hi){st.plo=st.lo;st.phi=st.hi;st.lo=v.lo;st.hi=v.hi;st.at=Date.now()}
  const el=Date.now()-st.at,pn=st.phi-st.plo+1,cut=pn-n,live=el<1700&&cut>0;
  const frac=Math.log(n)/Math.log(Math.max(G.max,2)),tone=z?'hot':frac>0.66?'ok':frac>0.38?'mid':'low';
  const d=`animation-delay:-${el}ms`;
  const cl=live?(v.lo-st.plo)/pn*100:0,cr=live?(st.phi-v.hi)/pn*100:0;
  const seg=(side,w)=>w>0?`<i class="cut ${side}" style="--w:${Math.max(4,w).toFixed(2)}%;${d}"></i>`:'';
  let mid;
  if(z){
    const xs=myXs(v);let pips='';
    for(let k=v.lo;k<=v.hi;k++)pips+=`<i class="pip ${xs.includes(k)?'x':''}"></i>`;
    mid=`<span class="rb-pips">${pips}</span>`;
  }else mid=`<i class="keep"><em>${uiHTML('{count} left',{count:fmt(n)})}</em></i>`;
  return `<span class="rb ${tone} ${live?'live':''}"><span class="rb-ends ${G.max>=1e5?'n6':G.max>=1e4?'n5':''}"><b class="${live&&cl>0?'pop':''}" style="${d}">${fmt(v.lo)}</b><b class="${live&&cr>0?'pop':''}" style="${d}">${fmt(v.hi)}</b></span><span class="rb-track">${seg('l',cl)}${mid}${seg('r',cr)}</span>${live?`<b class="dmg" style="${d}">−${fmt(cut)}</b>`:''}</span>`;
}
/* My own card: a health bar showing how few numbers the closest opponent still has me down to, with that opponent's face. */
function huntHTML(p){
  let h=null,m=Infinity;
  for(const o of G.players)if(o.a&&o.pid!==p.pid){const l=left(vw(o.pid,p));if(l<m){m=l;h=o}}
  if(!h)return '';
  const frac=Math.log(Math.max(m,1))/Math.log(Math.max(G.max,2)),tone=m<=10?'hot':frac>0.66?'ok':frac>0.38?'mid':'low';
  const fresh=m>=G.max;
  return `<span class="hunt ${tone} ${m>=1e3?'long':''}" role="img" aria-label="${fresh?uiHTML('Nobody is close yet'):uiHTML('{name} has you down to {count}',{name:h.name,count:fmt(m)})}">${fresh?'':`<span class="hunt-b">${charSVG(pv(h),tone==='hot'?'happy':'idle')}</span>`}<span class="hunt-track"><i style="width:${Math.max(8,Math.round(frac*100))}%"></i><em>${uiHTML('{count} left',{count:fmt(m)})}</em></span></span>`;
}
function cardHTML(p,i){
  if(!p.a)return `<div class="card dead"><span class="pic">${popHTML(p.pid)}${TOMB}</span><span class="info"><span class="nm"><b>${esc(p.name)}</b>${p.pid===PID?`<span class="tag up">${uiHTML("YOU")}</span>`:''}${botTag(p)}</span>${pwBits(p)}<span class="rip">${typeof DEATH_ICON!=='undefined'&&p.d?`<span class="dicon">${DEATH_ICON[ko(p.d)]}</span>`:''}${uiHTML(p.d?SHORT[ko(p.d)]:'Out')}</span></span></div>`;
  const cur=G.players[G.turn];
  const sent=myPres.act&&myPres.act.gid===G.gid&&myPres.act.seq===G.seq;
  const pick=false;
  const mine=p.pid===PID;
  const v=mv(p),total=G.max,lf=(v.lo-1)/total*100,w=Math.max((v.hi-v.lo+1)/total*100,2);
  const ct=curTarget(),z=!mine&&zone(v),isT=G.q?(G.q.t==='askall'?!!(G.q.xs&&p.pid in G.q.xs):G.q.tg===p.pid):!!(ct&&ct.pid===p.pid);
  const dg=mine?(p.dg|0):0;
  const bb=bubOf(p.pid),bub=bb?`<span class="bubble ${bb.up?'up':'down'}${bb.ic&&pwIcon(bb.ic)?' pw-bub':''}" style="--n:${[...uiText(bb.text)].reduce((n,c)=>n+(c>'\u1100'?2:1),0)}"${bb.ic&&pwIcon(bb.ic)?` role="img" aria-label="${uiHTML(bb.text)}">${pwIcon(bb.ic,'pw-i28')}`:`>${uiHTML(bb.text)}`}</span>`:'';
  const turnTag='',think=!mine&&!bb&&duelOn()&&i===G.turn&&G.stage==='await'&&!G.q;
  const inner=`<span class="pic ${think?'think':''}">${bub}${think?'<span class="bubble hmm" aria-hidden="true"><i></i><i></i><i></i></span>':''}${popHTML(p.pid)}${charSVG(pv(p),!mine&&G.q&&G.q.a===p.pid&&duelOn()?'talk':isT||z||dg>=2?'scared':'idle','bob')}</span>
<span class="info"><span class="nm"><b>${esc(p.name)}</b>${G.pub&&Number.isInteger(p.el)?`<span class="elo">${p.el}</span>`:''}${mine?`<span class="tag">${uiHTML("YOU")}</span>`:''}${botTag(p)}${turnTag}</span>${pwBits(p)}
${mine?(G.players.length===2?mineBarHTML(p):huntHTML(p)):`${hpHTML(p.pid,v,z)}${z?`<span class="zone">${uiHTML('{count} LEFT',{count:fmt(leftX(v))})}</span>`:''}`}
${mine&&mySecret?`<span class="left">${uiHTML("Yours:")} <b>${ui.show?fmt(mySecret.n):'••••'}</b> <button class="link reveal" id="showBtn">${uiHTML(ui.show?'Hide':'Show')}</button></span>`:''}</span>`;
  if(mine)return `<div class="card mine ${i===G.turn?'is-turn':''} ${isT?'is-target':''} ${dg>=3?'dg3':''}">${inner}</div>`;
  return `<button class="card ${i===G.turn&&G.phase==='play'?'is-turn':''} ${isT?'is-target':''} ${pick?'pick':''}" data-pid="${esc(p.pid)}" ${pick?'':'tabindex="-1"'} aria-label="${uiHTML('{name}, between {min} and {max}',{name:p.name+(p.bot?' ('+uiText('BOT')+')':''),min:fmt(v.lo),max:fmt(v.hi)})}">${inner}</button>`;
}
function trayHTML(){return trayInner()+(byPid(PID)?tauntBar():'')}
function trayInner(){
  if(G.phase==='over'){const w=byPid(G.win);return `<div class="turn-name">${w&&!(w.pid===PID&&replaced())?(w.pid===PID?uiHTML('You win!'):uiHTML('{name} wins!',{name:w.name})):uiHTML('Game over')}</div>${G.pub?'':isHost?`<div class="btn-row"><button class="btn primary" id="toLobby">${uiHTML("Play again")}</button></div>`:`<p class="hint">${uiHTML("Waiting for the host…")}</p>`}`}
  const cur=G.players[G.turn],me=byPid(PID),myTurn=cur.pid===PID&&!(me&&me.bot);
  const evLine=G.ev&&(myTurn||G.ev.a===cur.pid)?`<div class="msg">${esc(evText(G.ev))}</div>`:'';
  const head=`<div class="turn"><span>${charSVG(pv(cur),'idle')}</span><div><div class="turn-name">${myTurn?uiHTML('Your turn'):uiHTML("{name}'s turn",{name:cur.name})}${''}</div>${evLine}</div></div>`;
  if(!myTurn){
    const ct=curTarget();
    let body=G.stage==='wheel'?'':G.q?(rqNow()?'':`<p class="hint">${esc(qText(G.q))}</p>`):(ct?'':`<p class="hint">${uiHTML('Waiting for {name}…',{name:cur.name})}</p>`);
    if((G.q&&G.q.tg===PID)||(!G.q&&ct&&ct.pid===PID))body+=hint('asked','Your phone answers for you. No lying!');
    if(me&&!me.a)body+=`<p class="sub">${uiHTML("You're out")}</p>`;
    return head+body;
  }
  const sent=myPres.act&&myPres.act.gid===G.gid&&myPres.act.seq===G.seq;
  if(G.stage!=='await'||G.q||sent)return head+`<p class="hint">${G.q?esc(qText(G.q)):(G.stage==='await'?uiHTML('Sending…'):(G.stage==='power'?uiHTML('Using a power…'):''))}</p>`;
  const t=curTarget();
  if(!t||!t.a)return head;
  const tv=mv(t),xs=myXs(tv),btns=[];for(let n=tv.lo;n<=tv.hi;n++){const x=xs.includes(n);btns.push(`<button class="g" ${x?'disabled':`data-n="${n}"`}>${fmt(n)}</button>`)}
  return head+hint('guess','Down to 10! Guess their exact number.')+`<div class="pw-row">${pwBtnHTML()}</div>`+`<p class="q">${uiMarkup("Guess {name}'s number",{name:'<b>'+esc(t.name)+'</b>'})}</p><div class="guess-grid">${btns.join('')}</div>
`;
}

/* ---------- Bindings ---------- */
function on(id,fn){const el=document.getElementById(id);if(el)el.onclick=fn;return el}
function showAbout(){
  const languages=HLI18n.languages();
  const selected=HLI18n.preference();
  const option=(code,label)=>`<option value="${esc(code)}" lang="${code==='auto'?HLI18n.locale():esc(code)}"${code===selected?' selected':''}>${esc(label)}</option>`;
  const language=languages.length>1?`<label class="language-field" for="languageChoice"><span>${uiHTML('Language')}</span><select id="languageChoice">${option('auto',uiText('Automatic'))}${languages.map(x=>option(x.code,x.label)).join('')}</select></label>`:'';
  openOv(`<div class="sheet center"><h2>High &amp; Low</h2><p>${uiHTML('If nobody is free, you play a bot. If someone leaves, a bot finishes their game.')}</p><p>${uiHTML('Sounds: Kenney, rubberduck, Ben Burnes and others (CC0).')}</p>${language}<p class="legal"><a href="privacy.html">${uiHTML('Privacy')}</a><a href="terms.html">${uiHTML('Terms')}</a><a href="support.html">${uiHTML('Support')}</a></p><div class="btn-row">${blkList.length||repList.length?`<button class="btn" id="unblockAll">${uiHTML('Unblock everyone')}</button>`:''}<button class="btn" id="ovClose">${uiHTML('Close')}</button></div></div>`);
  $('#ovClose').onclick=closeOv;
  on('unblockAll',()=>{blkList=[];repList=[];repPids.clear();repOrig={};LS.set(BLKK,[]);LS.set(REPK,[]);sfx('pick');showAbout()});
  const choice=$('#languageChoice');
  if(choice)choice.onchange=()=>{
    HLI18n.set(choice.value);
    render(true);
    showAbout();
    $('#languageChoice')?.focus();
  };
}
/* A new player who hosts or opens an invite link gets a random name, so one tap is enough. It is only saved once they enter a room. */
function fillName(){if(!NAME)NAME=FILL_NAMES[rnd(0,FILL_NAMES.length-1)]}
/* Called by the app when the store says that this player is under 13: a ready-made name instead of one they typed, so nothing personal can go out in it. */
function hlChild(){if(!FILL_NAMES.includes(NAME)){NAME='';fillName();LS.set(LSK('hl-name'),NAME)}if(mode==='online'&&myPres.name)setP({name:NAME})/* also in the room they are in */;if(view==='home')render(true)}
function bindHead(){
  on('muteBtn',()=>{SFX.setMuted(!SFX.muted);if(!SFX.muted)sfx('pick');render(true)});
  if(view!=='home'){on('leaveBtn',requestLeave);on('flagBtn',openPlayer)}
}
function bind(){
  bindHead();
  if(view==='home'){
    const ni=$('#nameIn');ni.oninput=()=>{NAME=clean(ni.value);LS.set(LSK('hl-name'),NAME)};ni.onkeydown=e=>{if(e.key==='Enter'&&ui.codeIn&&roomState==='ok')join()};
    const ci=$('#codeIn');ci.oninput=()=>{ci.value=ci.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);ui.codeIn=ci.value};
    const need=()=>{if(!NAME){ui.homeErr='Type your name first';render(true);$('#nameIn').focus();return false}ui.homeErr='';return true};
    on('hostBtn',()=>{if(!need())return;let c='';for(let i=0;i<4;i++)c+=CODE_CHARS[rnd(0,CODE_CHARS.length-1)];track('host');startOnline(true,c)});
    const join=()=>{if(!need())return;const c=ci.value;if(!/^[A-Z]{4}$/.test(c)){ui.homeErr='Room codes are 4 letters';render(true);return}track('join');startOnline(false,c)};
    on('joinBtn',join);ci.onkeydown=e=>{if(e.key==='Enter')join()};
    on('rejoinBtn',()=>{const s=LS.get(LSK('hl-session'));if(s&&/^[A-Z]{4}$/.test(s.code))startOnline(!!s.host,s.code)});
    on('soloBtn',()=>{if(!NAME){NAME='You'}track('practice');startSolo()});
    on('friendsBtn',()=>{
      ui.homeErr='';fillName();
      if(offline()){render(true);return}
      if(roomState!=='ok'||!roomNS){track('practice');startSolo();return}
      let c='';for(let i=0;i<4;i++)c+=CODE_CHARS[rnd(0,CODE_CHARS.length-1)];track('host');startOnline(true,c)});
    on('retryNet',()=>{sfx('pick');initRooms()});
    on('playBtn',()=>{ui.homeErr='';track('play_tap',{m:trackMode(playMode().max)});quickPlay()});
    $$('[data-mode]').forEach(b=>b.onclick=()=>{pmSel=b.dataset.mode;LS.set('hl-pm',pmSel);sfx('pick');render(true)});
    on('meBtn',()=>{sfx('pick');openLook()});
    on('infoBtn',showAbout);
    return;
  }
  if(!G&&!preOn())return;
  on('inviteBtn',()=>{
    const url=inviteURL();
    const fail=()=>{ui.inviteUrl=url;render(true)};
    const copy=()=>{try{
      navigator.clipboard.writeText(url).then(()=>{ui.inviteCopied=true;ui.inviteUrl='';render(true);later(()=>{ui.inviteCopied=false;render(true)},2000)},fail);
    }catch(e){fail()}};
    if(window.HLNative&&typeof HLNative.share==='function'){Promise.resolve(HLNative.share({text:uiText('Join my High & Low game! Room {code}',{code}),url})).then(ok=>{if(ok===false)copy()},copy);return}
    /* e04: a share that fails for a reason other than the player cancelling (WebViews can expose navigator.share and then refuse it) falls back to copy */
    if(navigator.share){try{const r=navigator.share({title:'High & Low',text:uiText('Join my High & Low game! Room {code}',{code}),url});if(r&&r.catch)r.catch(e=>{if(!e||e.name!=='AbortError')copy()})}catch(e){copy()}return}
    copy();
  });
  on('lookBtn',()=>{sfx('pick');ui.picker=!ui.picker;render(true)});
  $$('[data-lc]').forEach(b=>b.onclick=()=>setLook({c:+b.dataset.lc}));
  $$('[data-lk]').forEach(b=>b.onclick=()=>setLook({k:+b.dataset.lk}));
  $$('[data-tn]').forEach(b=>b.onclick=()=>tauntSend(+b.dataset.tn));
  on('addBot',()=>{addBot();publishG()});
  $$('[data-rmbot]').forEach(b=>b.onclick=()=>{G.players=G.players.filter(p=>p.pid!==b.dataset.rmbot);publishG()});
  $$('[data-max]').forEach(b=>b.onclick=()=>{G.max=+b.dataset.max;publishG()});
  $$('[data-timer]').forEach(b=>b.onclick=()=>{G.timer=+b.dataset.timer;publishG()});
  on('startBtn',()=>{if(isHost&&G.players.length>=2)hostStart()});
  on('toLobby',toLobby);
  on('lockBtn',lockFromPad);
  on('showBtn',e=>{e.stopPropagation();ui.show=!ui.show;render(true)});
  $$('[data-pickdir]').forEach(b=>b.onclick=()=>{sfx('pick');sfx('land',{delay:0.18});seen('dir');ui.dir=b.dataset.pickdir;ui.step='num';ui.num=ui.typed='';ui.land=true;ui.err='';buzz(15);render(true)});
  on('flipDir',()=>{sfx('pick');sfx('land',{delay:0.18});ui.dir=ui.dir==='l'?'h':'l';ui.num=ui.typed='';ui.land=true;ui.err='';buzz(15);render(true)});
  on('padTog',()=>{sfx('pick');const was=ui.pad;ui.pad=!was;LS.set('hl-askpad',ui.pad?1:0);
    if(was&&ui.typed){const t=curTarget();if(t)setAskX(Number(ui.typed))}
    ui.typed='';ui.err='';render(true)});
  on('askBack',()=>{ui.step='dir';ui.num=ui.typed='';ui.err='';render(true)});
  $$('.key').forEach(b=>b.onclick=()=>{if(b.dataset.k==='rand'){sfx('pick');ui.sec=String(rnd(1,pickMax()));ui.secTyped=false;ui.err='';render(true)}else padPress(b.dataset.k);buzz(8)});
  {const lc=$('#lobCode');if(lc){lc.oninput=()=>{lc.value=lc.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);ui.codeIn=lc.value;ui.lobErr=''};
    const go=()=>{const c=ui.codeIn;if(!/^[A-Z]{4}$/.test(c)){ui.lobErr='Room codes are 4 letters';render(true);return}if(c===code){ui.lobErr='That is this room';render(true);return}ui.lobErr='';track('join');leaveGame().then(()=>startOnline(false,c))};
    on('lobJoin',go);lc.onkeydown=e=>{if(e.key==='Enter')go()}}}
  on('askGo',doAsk);sliderBind();secBind();
  $$('.key.nb').forEach(b=>{b.onpointerdown=()=>{nbStop();const k=b.dataset.k;nbN=0;nbTimer=setTimeout(()=>{nbIv=setInterval(()=>{if(++nbN>300||!document.querySelector('.key.nb')){nbStop();return}padPress(k)},60)},380)};b.onpointerleave=nbStop});
  pwBind();
  $$('.g[data-n]').forEach(b=>b.onclick=()=>{const t=curTarget();if(t&&canAct()){sfx('send');sendAct({tg:t.pid,t:'guess',n:+b.dataset.n});seen('guess')}});
}

function buzz(ms){if(navigator.vibrate)try{navigator.vibrate(ms)}catch(e){}}
function lockFromPad(){const n=Number(ui.sec),mx=pickMax();if(!Number.isInteger(n)||n<1||n>mx){ui.err=uiText('Pick {min} to {max}',{min:fmt(1),max:fmt(mx)});sfx('error');render(true);return}ui.err='';sfx('send');sfx('lock',{delay:0.15});if(preOn()){haptic('tap');ui.pre.n=n;ui.sec='';render(true)}else lockSecret(n);seen('secret')}
document.addEventListener('keydown',e=>{
  const ov=$('#ov');
  if(ov&&!ov.hidden){
    if(e.key==='Escape'){const b=ov.querySelector('#ovX,#ovClose,#stayBtn,#pwClose,#pwBack');if(b)b.click();else if(ov.onclick)ov.onclick({target:ov});return}
    if(e.key==='Tab'){const f=[...ov.querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]')].filter(x=>x.offsetParent!==null);const s=ov.querySelector('.sheet');
      if(!f.length){e.preventDefault();if(s)s.focus();return}
      const i=f.indexOf(document.activeElement);
      if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&(i<0||i===f.length-1)){e.preventDefault();f[0].focus()}
    }
  }
  if(view!=='game'||(!G&&!preOn())||e.target.tagName==='INPUT')return;
  if(askViewOn()&&ui.step==='dir'&&(e.key==='ArrowUp'||e.key==='ArrowDown')){const b=$('[data-pickdir="'+(e.key==='ArrowUp'?'h':'l')+'"]');if(b){e.preventDefault();b.click()}return}
  if(askViewOn()&&ui.step==='num'&&e.key==='Escape'){const b=$('#askBack');if(b)b.click();return}
  const onPad=picking()||(askViewOn()&&ui.step==='num');
  if(!onPad)return;
  const digit=keypadDigit(e.key);
  if(digit!==null){e.preventDefault();padPress(digit)}
  else if(e.key==='Backspace')padPress('del');
  else if(e.key==='Enter'){if(picking())lockFromPad();else doAsk()}
});
function wake(){
  keepAwake();
  if(document.visibilityState!=='visible')return;
  wokeAt=Date.now();
  if(view==='game'&&R){
    /* A frozen phone wakes with an empty peer list and an old host timestamp: give the host time to be heard before calling it lost. */
    if(hostSeenAt)hostSeenAt=Date.now();
    try{R.presence(myPres).catch(()=>{})}catch(e){}
    try{if(R.connected&&!R.connected()&&R.reconnect)R.reconnect()}catch(e){}
    /* A line can be dead after sleep and still look open. Ask the server; no answer in 4 seconds means a new line. */
    const room=R,t=Date.now();
    if(room.renew&&!room.answered(t))later(()=>{if(R===room&&!document.hidden&&!room.answered(t))room.renew()},4000);
    schedule();
  }
}
document.addEventListener('visibilitychange',wake);
window.addEventListener('pageshow',wake);
setInterval(()=>{
  waitTick();awayTick();
  const tv=timerLeft();
  if(tv!==null&&G&&G.players[G.turn]&&G.players[G.turn].pid===PID){
    const k=ui.timerSeq;
    if(tv<=5&&tv>0&&!sfxSeen.hurry.has('h'+k)){sfxSeen.hurry.add('h'+k);sfx('vo_hurry')}
    if(tv===0&&!sfxSeen.hurry.has('o'+k)){sfxSeen.hurry.add('o'+k);sfx('vo_timeover')}
  }
  if(tv===null)return;if(!$('.tclock'))render();document.querySelectorAll('.tclock').forEach(el=>{const v=timerLeft();if(v===null)return;el.style.setProperty('--f',Math.min(1,v/(G.timer||OFF_SHOW)).toFixed(3));const b=el.querySelector('b');if(b)b.textContent=fmt(v);el.setAttribute('aria-label',uiText('{count} seconds left',{count:fmt(v)}));el.classList.toggle('low',v<6)})},1000);
/* ---------- Internet required (web and app builds) ---------- */
const NEED_NET=!!window.HL_NEED_NET;
function offline(){return NEED_NET&&(navigator.onLine===false||roomState==='none')}
function offlineHTML(){return `<section class="panel center nonet"><svg viewBox="0 0 64 56" aria-hidden="true"><path d="M6 22a38 38 0 0 1 52 0M15 32a25 25 0 0 1 34 0M24 42a12 12 0 0 1 16 0" fill="none" stroke="#1E2240" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="50" r="4" fill="#1E2240"/><path d="M10 6 54 52" stroke="#F0503C" stroke-width="7" stroke-linecap="round"/></svg><h2>${uiHTML("No internet")}</h2><button class="btn primary full" id="retryNet">${uiHTML("Try again")}</button></section>`}
async function initRooms(){
  roomState='checking';render(true);
  try{if(navigator.onLine===false&&NEED_NET)roomNS=null;else if(window.HL_CONFIG&&window.makeSupabaseRoom)roomNS=window.makeSupabaseRoom(window.HL_CONFIG);else roomNS=window.claude&&window.claude.use?await window.claude.use('room'):null}catch(e){roomNS=null}
  roomState=roomNS?'ok':'none';render(true);
}
window.addEventListener('offline',()=>render(true));
window.addEventListener('online',()=>{if(roomState==='none')initRooms();else render(true)});
/* ---------- Boot ---------- */
const hashRoom=()=>{const m=location.hash.match(/room=([A-Za-z]{4})/);return m?m[1].toUpperCase():null};
const DEEP=hashRoom();
/* The invite stays in the address until the player leaves or starts something else, so a reload or "Open in Safari" still finds the room. */
let invite=DEEP;
function setInvite(c){
  invite=c;if(!c)ui.invited=false;if(hashRoom()===c)return;
  try{let h=location.hash.replace(/room=[A-Za-z]{4}&?/,'').replace(/[&#]$/,'');if(c)h=(h?h+'&':'#')+'room='+c;history.replaceState(history.state,'',location.pathname+location.search+h)}catch(e){}
}
/* ---------- Back button and screen wake lock (c10) ---------- */
function hlBack(){
  try{
    const o=$('#ov');
    if(o&&!o.hidden){
      const b=$('#stayBtn')||$('#ovX')||$('#ovClose');
      if(b)b.click();
      else if(!(o.querySelector('#wheel')||o.querySelector('.stage')))closeOv();
      return true;
    }
    if(view==='game'){requestLeave(true);return true}
    if(window.HLNative&&typeof window.HLNative.exit==='function')window.HLNative.exit();
    return false;
  }catch(e){return true}
}
window.hlBack=hlBack;
if(!window.HLNative&&!window.HL_FRAMED&&window.history&&history.pushState){ // in a frame Back belongs to the website: an extra step there traps the visitor
  try{if(!history.state)history.replaceState({hl:0},'',location.href)}catch(e){} // our own entries have a state, an address typed or tapped later has none
  const arm=()=>{try{if(!(history.state&&history.state.hl))history.pushState({hl:1},'',location.href)}catch(e){}};
  arm();
  document.addEventListener('pointerup',arm,{capture:true,passive:true}); // Chrome skips history entries made without a tap, so re-arm on taps
  window.addEventListener('popstate',()=>{
    if(!history.state&&hashRoom())return; // not Back: an invite opened in this tab, see hashchange
    setInvite(invite); // the entry below may still name a room that was left
    if(hlBack())arm();else{setTimeout(()=>{try{history.back()}catch(e){}},0);setTimeout(arm,1500)}});
  window.addEventListener('hashchange',()=>{
    const c=hashRoom();if(history.state||!c)return;
    const busy=view==='game';
    if(!busy)invite=c;
    setInvite(invite);arm();
    if(busy&&code===c)return;
    if(!busy)closeOv();
    if(!busy&&NAME&&roomState==='ok')return startOnline(false,c);
    ui.codeIn=c;
    if(busy)requestLeave(true);
    else{ui.invited=!NAME;fillName();ui.friends=true;render(true)}
  });
}
document.addEventListener('gesturestart',e=>{e.preventDefault()});
/* e04: iOS leaves the page scrolled up after the keyboard closes. Put it back once no field has focus. */
if(/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))document.addEventListener('focusout',e=>{if(e.target&&e.target.tagName==='INPUT')setTimeout(()=>{try{const a=document.activeElement;if(!a||a.tagName!=='INPUT')scrollTo(0,0)}catch(x){}},150)});
if(window.HL_CHILD)hlChild(); // the store answered before this file was read
render(true);
(async()=>{
  await initRooms();
  pendBoot();
track('open',{d:trackDay(),inv:DEEP?1:0,wide:innerWidth>=820?1:0,app:window.HLNative?1:0});
  if(DEEP){
    const s=LS.get(LSK('hl-session')),old=s&&s.code===DEEP&&Date.now()-s.at>=3*3600e3; // a tab left open since yesterday: offer the room, do not walk in
    if(roomState==='ok'&&NAME&&!old)startOnline(false,DEEP);
    else{ui.invited=!NAME;fillName();ui.codeIn=DEEP;ui.friends=true;render(true)}
  }else{
    const s=LS.get(LSK('hl-session'));
    if(s&&/^[A-Z]{4}$/.test(s.code)&&Date.now()-s.at<3*3600e3&&roomState==='ok')startOnline(!!s.host,s.code);
  }
})();
