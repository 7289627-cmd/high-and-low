/* ---------- Anonymous play stats (Android app only) ----------
   One row per event in the Supabase table "events". No names, no room codes, no free text, and nothing that follows a person: sid is random, new at every start and never stored.
   The website sends none: asking everybody in Europe for consent first would be worse. A player report uses the same table, see trackReport. */
const TRACK_V=2;
/* Build code, sent as props.b on every event. Bump it on each release (one place). Short code: letters, digits, dot. */
const HL_VER='2612.3';
let trackSid=null,trackT0=0,trackGame=null,trackQ0=0,trackW=null;
function trackNew(){let s='';const a='abcdefghijklmnopqrstuvwxyz0123456789';for(let i=0;i<12;i++)s+=a[Math.floor(Math.random()*36)];return s}
function trackId(){return trackSid||(trackSid=trackNew())}
/* Whole days since this phone first played, 0 to 60: shows whether players come back without knowing who they are. The date stays on the phone. */
function trackDay(){
  if(!window.HLNative)return 0;
  const today=Math.floor(Date.now()/864e5);let f=parseInt(LS.get('hl-first'),10);
  if(!(f>0&&f<=today)){f=today;LS.set('hl-first',f)}
  return Math.min(60,today-f);
}
/* Promise<boolean>: true once the server has stored the row. */
function trackPost(ev,props,sid){
  const c=window.HL_CONFIG,no=Promise.resolve(false);
  if(!c||!c.url||!/^https:\/\//.test(c.url)||typeof fetch!=='function')return no;
  if(/[#&]player=/.test(location.hash))return no; // test tabs
  return fetch(c.url+'/rest/v1/events',{method:'POST',keepalive:true,
    headers:{'apikey':c.key,'Authorization':'Bearer '+c.key,'Content-Type':'application/json','Prefer':'return=minimal'},
    body:JSON.stringify({ev,sid:sid||trackId(),props:Object.assign({v:TRACK_V,b:HL_VER},props||{})})}).then(r=>!!(r&&r.ok),()=>false);
}
function track(ev,props){
  try{
    if(!window.HLNative||window.HL_NO_TRACK)return;
    if(window.HL_AGE_CHECK){window.HL_AGE_CHECK.then(()=>track(ev,props));return} // the app is still asking the store about this player's age (hlnative.js clears this)
    trackPost(ev,props);
  }catch(e){}
}
/* A report about a player is for safety, not statistics: it goes out from every version that has the button. Its number is its own, so it cannot be joined to the games of the person who reports. */
function trackReport(props){try{return trackPost('report',props,trackNew())}catch(e){return Promise.resolve(false)}}
function trackKind(){return typeof isPub!=='undefined'&&isPub?'play':(mode==='solo'?'practice':'friends')}
// Play mode code s/m/l from the range (matches MODES in rating.js)
function trackMode(max){return max===100?'s':max===10000?'m':max===100000?'l':null}
// 'x' rounded to the nearest 100 (rating bucket)
function trackBucket(e){return Number.isInteger(e)?Math.round(e/100)*100:null}
// Play search started (quickPlay) or ended (leave/cancel)
function trackSearchStart(){trackQ0=Date.now();trackW=null}
function trackCounts(){const ps=(G&&G.players)||[];return{n:ps.length,bots:ps.filter(p=>p.bot).length}}
// called from update(): notices a game starting and ending on this phone
function trackTick(){
  try{
    if(!G){return}
    // seconds from tapping Play until a second player (real or fill-in) is in the room
    if(trackQ0&&G.pub&&G.players.length>=2){trackW=Math.min(999,Math.round((Date.now()-trackQ0)/1000));trackQ0=0}
    if(G.phase==='play'&&trackGame!==G.gid){trackGame=G.gid;trackT0=Date.now();
      const o=Object.assign({kind:trackKind(),m:trackMode(G.max)},trackCounts());if(G.pub&&trackW!==null)o.w=trackW;
      track('game_start',o)}
    if(G.phase==='over'&&trackGame===G.gid){trackGame=G.gid+':done';
      const o=Object.assign({kind:trackKind(),m:trackMode(G.max),secs:Math.round((Date.now()-trackT0)/1000),t:Math.min(999,G.turnNo||0),won:G.win===PID?1:0},trackCounts());
      track('game_end',o)}
  }catch(e){}
}
function trackLeave(){
  try{
    if(G&&trackGame===G.gid&&G.phase==='play')track('leave',{kind:trackKind(),m:trackMode(G.max),secs:Math.round((Date.now()-trackT0)/1000),t:Math.min(999,G.turnNo||0)});
    else if(trackQ0)track('qleave',{m:trackMode(playMode().max),w:Math.min(999,Math.round((Date.now()-trackQ0)/1000))}); // gave up while finding a match
    trackGame=null;trackQ0=0;trackW=null;
  }catch(e){}
}
