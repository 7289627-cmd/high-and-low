/* Coins and powerups. Function declarations only at top level (this file is concatenated BEFORE main.js in one script). */

/* ---------- Data ---------- */
/* Power icons: 48 px grid, 4 px ink outline, game palette (same hand as RANK_ART). Static strings only; never built from network data. */
const PW_ART={
  snap:'<circle cx="21" cy="27" r="17" fill="#fff" stroke="#1E2240" stroke-width="4"/><circle cx="21" cy="27" r="10.5" fill="#EE4B3B" stroke="#1E2240" stroke-width="3.5"/><circle cx="21" cy="27" r="4" fill="#FFD23F" stroke="#1E2240" stroke-width="3"/><path d="M25 23 40 8" stroke="#1E2240" stroke-width="4" stroke-linecap="round"/><path d="M34 6.5 41.5 6.5 41.5 14" fill="none" stroke="#1E2240" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 20a12 12 0 0 1 6-6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>',
  peek:'<circle cx="13" cy="26" r="9.5" fill="#fff" stroke="#1E2240" stroke-width="4"/><circle cx="35" cy="26" r="9.5" fill="#fff" stroke="#1E2240" stroke-width="4"/><circle cx="16" cy="28" r="5" fill="#1E2240"/><circle cx="38" cy="28" r="5" fill="#1E2240"/><circle cx="17.5" cy="26" r="1.7" fill="#fff"/><circle cx="39.5" cy="26" r="1.7" fill="#fff"/><path d="M5 10 19 14M43 10 29 14" stroke="#1E2240" stroke-width="4" stroke-linecap="round"/>',
  double:'<path d="M5 6h24a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H17l-7 6v-6H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#BFE9FF" stroke="#1E2240" stroke-width="4" stroke-linejoin="round" transform="translate(1 0)"/><path d="M21 19h22a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3h-4v7l-8-7H21a3 3 0 0 1-3-3V22a3 3 0 0 1 3-3z" fill="#FFD23F" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M25 28a4.5 4.5 0 1 1 8 2.8L25 36h9" fill="none" stroke="#1E2240" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>',
  shield:'<path d="M24 4 41 9v14c0 10-7 17-17 21C14 40 7 33 7 23V9z" fill="#3D7BFF" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M24 12 34 15v8c0 6-4 10-10 13z" fill="#FFD23F" stroke="#1E2240" stroke-width="3" stroke-linejoin="round"/><path d="M12 13v9" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".8"/>',
  freeze:'<path d="M7 16 24 6 41 16V34L24 44 7 34z" fill="#BFE9FF" stroke="#1E2240" stroke-width="4" stroke-linejoin="round"/><path d="M24 26 41 16V34L24 44z" fill="#8FD3EE" stroke="#1E2240" stroke-width="3" stroke-linejoin="round"/><path d="M7 16 24 26 41 16M24 26V44" fill="none" stroke="#1E2240" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 6 41 16 24 26 7 16z" fill="#fff" stroke="#1E2240" stroke-width="3" stroke-linejoin="round"/><path d="M11 24v6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'
};
function pwIcon(id,cls){const a=Object.prototype.hasOwnProperty.call(PW_ART,id)?PW_ART[id]:'';return a?`<svg class="pw-svg${cls?' '+cls:''}" viewBox="0 0 48 48" aria-hidden="true">${a}</svg>`:''}
function pwDefs(){return [
  {id:'snap',name:'Instant Showdown',cost:8,desc:'Everyone into the guess zone'},
  {id:'peek',name:'Peek',cost:2,desc:'Odd or even'},
  {id:'double',name:'Double Down',cost:3,desc:'Ask twice'},
  {id:'shield',name:'Shield',cost:3,desc:'Blocks the next hit'},
  {id:'freeze',name:'Freeze',cost:4,desc:'Next player skips a turn'}
]}
function pwDef(id){return pwDefs().find(d=>d.id===id)||null}
function myCoins(){const c=LS.get(LSK('hl-coins'));return Number.isInteger(c)&&c>0?c:0}
function pwCoins(p){if(!p||(p.bot&&!p.hb))return 0;if(p.pid===PID)return myCoins();const c=(getPres(p.pid)||{}).co;return Number.isInteger(c)&&c>0?c:0}
/* Coins this game paid: {g: game, n: how many, day: with the extra for the first game of the day}. Shown once on its result. */
let pwWon=null;
function pwPay(n,day){
  const g=G?G.gid:'';if(!pwWon||pwWon.g!==g)pwWon={g,n:0,day:false};
  pwWon.n+=n;if(day)pwWon.day=true;LS.set(LSK('hl-coins'),myCoins()+n);
}
function pwEarn(){pwPay(5)}
function pwWinBlock(){
  const w=pwWon;pwWon=null;if(!w||w.g!==(G?G.gid:''))return '';
  sfx('lock',{delay:0.3});
  return `<div class="newhat pw-won" role="img" aria-label="${uiHTML('{count} coins',{count:'+'+fmt(w.n)})}">${pwCoinSVG(26)}<b>+${w.n}</b>${w.day?stSunSVG(24):''}</div>`;
}
function pwHomePill(){const c=myCoins();return c>0?`<div class="wins-pill coins-home">${pwCoinSVG(16)}<b>${c}</b><span class="sr-only">${uiHTML('Coins')}</span></div>`:''}
function pwSpend(ev){
  if(!G||ev.a!==PID)return;
  const d=pwDef(ev.t);if(!d)return;
  const key=G.gid+':'+G.turnNo;
  if(LS.get(LSK('hl-pwspent'))===key)return;
  LS.set(LSK('hl-pwspent'),key);
  track('power',{k:ev.t});
  LS.set(LSK('hl-coins'),Math.max(0,myCoins()-d.cost));
}
function pwCoinSVG(s){return `<svg viewBox="0 0 16 16" width="${s||14}" height="${s||14}" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="#FFD23F" stroke="#1E2240" stroke-width="2"/><circle cx="8" cy="8" r="3" fill="none" stroke="#1E2240" stroke-width="1.5"/></svg>`}
function pwCoinPill(p){if(p&&p.bot&&!p.hb)return '';return `<span class="coin-pill" title="${uiHTML("Coins")}">${pwCoinSVG(14)}<b>${pwCoins(p)}</b></span>`}

/* ---------- Shared validation (host and client). Returns '' when OK, else a short reason ---------- */
function pwCan(p,id,tg){
  const d=pwDef(id);if(!d||!p||!p.a)return 'Not available';
  if(G.pwTurn===G.turnNo)return 'Used this turn';
  const alive=G.players.filter(x=>x.a);
  if(id==='double'&&!(G.sub&&isAsk(G.sub[0])))return 'Before asking';
  if(id==='shield'&&p.sh)return 'Already up';
  if(id==='freeze'&&alive.length<3)return '3 or more players';
  if(id==='peek'){const t=byPid(tg);if(!t||!t.a||t.pid===p.pid)return 'Pick another player'}
  return '';
}

/* ---------- Host side ---------- */
function pwReset(){
  G.bx={};G.pk={};G.pr=null;G.turnNo=0;G.pwTurn=-1;
  for(const p of G.players){p.sh=0;p.fz=0}
}
function pwPassTurn(){
  G.turn=nextAlive(G.turn);
  const alive=G.players.filter(p=>p.a).length;
  for(let k=0;k<G.players.length;k++){
    const p=G.players[G.turn];
    if(!p.fz)break;
    p.fz=0;
    if(alive>=3){G.ev={id:++G.en,t:'frozen',tg:p.pid};G.turn=nextAlive(G.turn)}
  }
  beginTurn();
}
function pwHostTick(){
  if(!G||G.phase!=='play')return false;
  if(G.stage==='power')return pwFinish();
  if(G.stage!=='await'||G.q)return false;
  const cur=G.players[G.turn];
  if(!cur||!cur.a||cur.bot)return false;
  const r=(getPres(cur.pid)||{}).pw;
  if(!r||typeof r!=='object'||r.gid!==G.gid||r.turn!==G.turnNo)return false;
  if(pwCan(cur,r.id,r.tg))return false;
  return pwApply(cur,r.id,r.tg);
}
function pwWindow(p,secret,isUser,by){
  let lo=1,hi=G.max;
  for(const o of G.players)if(o.a&&o.pid!==p.pid){const k=kn(o.pid,p.pid);lo=Math.max(lo,k.lo);hi=Math.min(hi,k.hi)}
  if(lo>hi){lo=1;hi=G.max}
  if(hi-lo+1>10&&Number.isInteger(secret)){
    const a=Math.max(lo,secret-9),b=Math.min(secret,hi-9);
    if(b>=a){const s=a+Math.floor(Math.random()*(b-a+1));lo=s;hi=s+9}
  }
  let dec=null;
  if(!isUser&&Number.isInteger(secret)){
    const bk=by?kn(by,p.pid).x:[],c=[];for(let n=lo;n<=hi;n++)if(n!==secret&&!bk.includes(n))c.push(n);
    if(c.length)dec=c[Math.floor(Math.random()*c.length)];
  }
  return{lo,hi,dec};
}
function pwApply(cur,id,tg){
  G.pwTurn=G.turnNo;
  if(id==='double'){
    G.sub.splice(1,0,G.sub[0]);G.subN=(G.subN||0)+1;
    G.ev={id:++G.en,t:'double',a:cur.pid};
  } else if(id==='shield'){
    cur.sh=1;G.ev={id:++G.en,t:'shield',a:cur.pid};
  } else if(id==='freeze'){
    const n=G.players[nextAlive(G.turn)];n.fz=1;
    G.ev={id:++G.en,t:'freeze',a:cur.pid,tg:n.pid};
  } else if(id==='peek'){
    const t=byPid(tg);
    if(t.bot){
      if(!G.pk[cur.pid])G.pk[cur.pid]={};
      G.pk[cur.pid][t.pid]=botSecrets[t.pid]%2===1?'odd':'even';
      G.ev={id:++G.en,t:'peek',a:cur.pid,tg:t.pid};
    } else {
      G.pr={id:uid(),k:'peek',by:cur.pid,tg:t.pid,need:[t.pid],until:Date.now()+8000};
      G.stage='power';pwWake();
    }
  } else if(id==='snap'){
    const need=[],res={};
    for(const p of G.players){
      if(!p.a)continue;
      if(p.bot)res[p.pid]=pwWindow(p,botSecrets[p.pid],p.pid===cur.pid,cur.pid);else need.push(p.pid);
    }
    G.pr={id:uid(),k:'snap',by:cur.pid,need,res,until:Date.now()+8000};
    G.stage='power';pwWake();
  }
  return true;
}
function pwWake(){later(()=>schedule(),8300)}
function pwAnswerOf(pid){
  const r=(getPres(pid)||{}).prr;
  return r&&typeof r==='object'&&r.gid===G.gid&&r.id===G.pr.id?r:null;
}
function pwFinish(){
  const pr=G.pr;
  if(!pr||!Array.isArray(pr.need)){G.pr=null;G.stage='await';return true}
  const waiting=pr.need.filter(pid=>{const p=byPid(pid);return p&&p.a&&!p.bot&&!pwAnswerOf(pid)});
  if(waiting.length&&Date.now()<pr.until)return false;
  if(pr.k==='snap'){
    const bx={};
    for(const p of G.players){
      if(!p.a)continue;
      const r=p.bot?(pr.res||{})[p.pid]:pwAnswerOf(p.pid);
      if(!r)continue;
      if(Number.isInteger(r.lo)&&Number.isInteger(r.hi)&&r.lo<=r.hi&&r.hi-r.lo<=9){
        for(const a of G.players){
          if(!a.a||a.pid===p.pid)continue;
          const k=kn(a.pid,p.pid),nl=Math.max(k.lo,r.lo),nh=Math.min(k.hi,r.hi);
          if(nl<=nh){k.lo=nl;k.hi=nh}
        }
      }
      if(p.pid!==pr.by){const uk=kn(pr.by,p.pid);if(Number.isInteger(r.dec)&&r.dec>=uk.lo&&r.dec<=uk.hi&&!uk.x.includes(r.dec))bx[p.pid]=r.dec}
    }
    G.bx[pr.by]=bx;
    G.ev={id:++G.en,t:'snap',a:pr.by};
  } else {
    const r=pwAnswerOf(pr.tg);
    if(r&&typeof r.odd==='boolean'){if(!G.pk[pr.by])G.pk[pr.by]={};G.pk[pr.by][pr.tg]=r.odd?'odd':'even'}
    G.ev={id:++G.en,t:'peek',a:pr.by,tg:pr.tg};
  }
  G.pr=null;G.stage='await';timerSched='';botSched=-1;
  try{fixSub()}catch(e){}
  return true;
}

/* ---------- Every phone: answer power requests about my secret ---------- */
function pwAnswer(){
  if(G&&myPres.co!==myCoins())setP({co:myCoins()});
  if(!G||G.phase!=='play'||G.stage!=='power'||!G.pr||!mySecret||!Array.isArray(G.pr.need))return;
  if(!G.pr.need.includes(PID))return;
  {const m=byPid(PID);if(!m||m.bot)return}
  const r=myPres.prr;if(r&&r.gid===G.gid&&r.id===G.pr.id)return;
  const prr={gid:G.gid,id:G.pr.id};
  if(G.pr.k==='peek')prr.odd=mySecret.n%2===1;
  else{
    const me=byPid(PID);if(!me)return;
    const w=pwWindow(me,mySecret.n,G.pr.by===PID,G.pr.by);
    prr.lo=w.lo;prr.hi=w.hi;prr.dec=w.dec;
  }
  setP({prr});
}

/* ---------- Display helpers (my phone only) ---------- */
function myXs(t){
  const o=t.x.slice();
  const b=G&&G.bx&&G.bx[PID];
  if(b&&Number.isInteger(b[t.pid]))o.push(b[t.pid]);
  const pk=G&&G.pk&&G.pk[PID]&&G.pk[PID][t.pid];
  if(pk&&zone(t)){for(let n=t.lo;n<=t.hi;n++)if((pk==='odd')!==(n%2===1))o.push(n)}
  return o;
}
function leftX(p){
  if(!zone(p))return left(p);
  const xs=myXs(p);let n=0;
  for(let k=p.lo;k<=p.hi;k++)if(!xs.includes(k))n++;
  return n;
}
function pwBits(p){
  let h=pwCoinPill(p);
  if(p.a&&p.sh)h+=`<span class="pw-ic-sm" title="${uiHTML("Shield")}" aria-label="${uiHTML("Shielded")}">${pwIcon('shield','pw-i18')}</span>`;
  if(p.a&&p.fz)h+=`<span class="pw-ic-sm" title="${uiHTML("Frozen")}" aria-label="${uiHTML("Frozen")}">${pwIcon('freeze','pw-i18')}</span>`;
  const pk=G&&G.pk&&G.pk[PID]&&G.pk[PID][p.pid];
  if(p.a&&pk)h+=`<span class="pw-par ${pk}">${uiHTML(pk==='odd'?'ODD':'EVEN')}</span>`;
  return h?`<span class="pw-bits">${h}</span>`:'';
}
const PW_BOLT='<svg class="pw-bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2.5 5 13.5h6l-1.5 8 9-12h-6z" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
function pwBtnHTML(){
  const me=byPid(PID);
  return me&&me.a&&canAct()?`<button class="btn sm pw-btn" id="pwBtn">${PW_BOLT}${uiHTML('Powers')}</button>`:'';
}

/* ---------- Powers sheet ---------- */
function pwClose(){ui.pwOpen=false;closeOv()}
function pwSheetHTML(){
  const me=byPid(PID);
  const cards=pwDefs().map(d=>{
    let why=pwCan(me,d.id,d.id==='peek'?'x':null);
    if(!why&&myCoins()<d.cost)why='Not enough coins';
    if(why==='Pick another player')why=G.players.some(p=>p.a&&p.pid!==PID)?'':'Nobody to peek at';
    return `<div class="pw-card ${why?'off':''}"><span class="pw-ic">${pwIcon(d.id,'pw-i44')}</span><span class="pw-tx"><span class="pw-nm"><b>${uiHTML(d.name)}</b><span class="pw-cost">${pwCoinSVG(13)}${d.cost}</span></span><span class="pw-ds">${uiHTML(d.desc)}</span>${why?`<em class="pw-why">${uiHTML(why)}</em>`:''}</span><button class="btn sm go" data-pw="${d.id}" aria-label="${uiHTML('Use {name}',{name:uiText(d.name)})}" ${why?'disabled':''}>${uiHTML("Use")}</button></div>`;
  }).join('');
  return `<div class="sheet pw-sheet"><h2>${PW_BOLT}${uiHTML('Powers')}</h2><div class="pw-have">${pwCoinPill(me)}</div><div class="pw-list">${cards}</div><div class="btn-row"><button class="btn" id="pwClose">${uiHTML("Close")}</button></div></div>`;
}
function pwPeekHTML(){
  const others=G.players.filter(p=>p.a&&p.pid!==PID);
  return `<div class="sheet pw-sheet"><h2>${uiHTML("Peek at who?")}</h2><div class="pw-targets">${others.map(p=>`<button class="pw-tg" data-pwtg="${esc(p.pid)}"><span class="mini">${charSVG(pv(p),'idle')}</span><b>${esc(p.name)}</b>${botTag(p)}</button>`).join('')}</div><div class="btn-row"><button class="btn" id="pwBack">${uiHTML("Back")}</button><button class="btn" id="pwClose">${uiHTML("Close")}</button></div></div>`;
}
function pwShow(html){
  openOv(html,e=>{if(e.target===document.getElementById('ov'))pwClose()});
  const g=id=>document.getElementById(id);
  if(g('pwClose'))g('pwClose').onclick=()=>{sfx('pick');pwClose()};
  if(g('pwBack'))g('pwBack').onclick=()=>{sfx('pick');pwShow(pwSheetHTML())};
  document.querySelectorAll('[data-pw]').forEach(b=>b.onclick=()=>{
    sfx('pick');
    if(b.dataset.pw==='peek')pwShow(pwPeekHTML());else pwSend(b.dataset.pw,null);
  });
  document.querySelectorAll('[data-pwtg]').forEach(b=>b.onclick=()=>{sfx('pick');pwSend('peek',b.dataset.pwtg)});
}
function pwOpen(){
  if(!G||!canAct())return;
  sfx('pick');ui.pwOpen=true;pwShow(pwSheetHTML());
}
function pwSend(id,tg){
  if(!G||!canAct())return;
  const d=pwDef(id);if(!d||myCoins()<d.cost)return;
  setP({pw:{gid:G.gid,turn:G.turnNo,id,tg:tg||null}});
  pwClose();
}
function pwBind(){
  const b=document.getElementById('pwBtn');if(b)b.onclick=pwOpen;
  if(ui.pwOpen){
    const ov=document.getElementById('ov');
    if(!ov||ov.hidden||!ov.querySelector('.pw-sheet'))ui.pwOpen=false;
    else if(!G||!canAct())pwClose();
  }
}

/* ---------- Events ---------- */
function pwBubble(ev,pid,text,ic){
  ui.bubble={pid,id:ev.id,up:true,text,ic:ic||''};
  later(()=>{if(ui.bubble&&ui.bubble.id===ev.id){ui.bubble=null;render(true)}},1800);
  render(true);
}
function pwEvent(ev){
  const A=byPid(ev.a);
  pwSpend(ev);
  if(ev.t==='snap'){
    const id=++sceneSeq,t0=Date.now();
    const who=A?(A.pid===PID?uiText('You'):A.name):uiText('Someone');
    openOv(`<div class="sheet center"><div class="stage pw-stage">${A?`<div class="actor a-dance">${charSVG(pv(A),'happy')}</div>`:''}</div><h2>${uiHTML("Instant Showdown")}</h2><p>${uiHTML('{name} pulled everyone into the guess zone!',{name:who})}</p></div>`,()=>{if(id===sceneSeq&&Date.now()-t0>500)closeOv()});
    later(()=>{if(id===sceneSeq)closeOv()},2600);
    sfx('vo_final');sfx('wheelland',{delay:0.2});
  }
  else if(ev.t==='peek'){pwBubble(ev,ev.tg,'Peek','peek');sfx('pick')}
  else if(ev.t==='double')sfx('land');
  else if(ev.t==='shield'){pwBubble(ev,ev.a,'Shield','shield');sfx('lock')}
  else if(ev.t==='blocked'){pwBubble(ev,ev.tg,'Blocked!');sfx('bonk')}
  else if(ev.t==='freeze'||ev.t==='frozen'){pwBubble(ev,ev.tg,'Frozen','freeze');sfx('zap')}
}
function pwEvText(ev,name,target){
  const mine=ev.tg===PID;
  switch(ev.t){
    case 'snap':return uiText('{name} pulled everyone into the guess zone!',{name});
    case 'peek':return uiText('{name} peeked at {target}.',{name,target});
    case 'double':return uiText('{name} doubled down.',{name});
    case 'shield':return uiText('{name} raised a shield.',{name});
    case 'blocked':return uiText(mine?'Your shield blocked {name}!':"{target}'s shield blocked {name}!",{name:ev.a===PID?uiText('you'):name,target});
    case 'freeze':return uiText('{name} froze {target}.',{name,target});
    case 'frozen':return uiText(mine?'You are frozen and skip a turn.':'{target} is frozen and skips a turn.',{target});
  }
  return '';
}
