/* ---------- Ads (app builds only) ----------
   The website never shows ads. A store build provides window.HLNative with any of:
     showInterstitial(current)     shows an already-loaded ad if current() still permits presentation
     showRewarded()                Promise<boolean>, true if the player watched to the end
     buyNoAds()                    Promise<boolean>, true once the purchase is owned
     ownsNoAds()                   boolean or Promise<boolean>
     restore()                     Promise<boolean>, asks the store to restore purchases (optional; shows the "Restore purchases" button when present)
     keepAwake(on)                 boolean, keeps the screen on while a game runs (optional; app WebViews have no navigator.wakeLock). main.js keepAwake() calls it on change and still tries the web API
     openRoom(urlOrHash)           boolean, bridge-internal: opens #room=CODE from an app link (sets location.hash, reloads once)
     haptic(kind), exit()          optional, see src/haptics.js and hlBack() in main.js
   The bridge (app/native/hlnative.js) also mirrors hl-* localStorage keys into Capacitor Preferences and restores them before the game boots.
   A full-screen ad may come between the knockout and the result of a rated duel, see due(). */
/* Nothing in the first 4 finished duels on this phone, then at most every second one, 3 minutes apart, 8 a day. */
const AD_FREE=4,AD_EVERY=2,AD_GAP=180000,AD_DAY=8;
/* Taps do nothing this long before an ad opens. */
const AD_REST=700;
const HLAds={
  attempted:new Set(),
  noAds(){try{return localStorage.getItem('hl-noads')==='1'}catch(e){return false}},
  setNoAds(v){try{localStorage.setItem('hl-noads',v?'1':'0')}catch(e){}},
  pace(){const p=LS.get(LSK('hl-ad')),i=k=>p&&Number.isInteger(p[k])&&p[k]>0?p[k]:0;return{n:i('n'),since:i('since'),at:i('at'),day:p&&typeof p.day==='string'?p.day:'',c:i('c')}},
  /* Counts one finished rated duel and says whether an ad may follow it. good: there is a new hat or rank to enjoy, so no ad now. */
  due(good){
    const p=HLAds.pace(),gone=Date.now()-p.at;p.n++;p.since++;LS.set(LSK('hl-ad'),p);
    return !good&&p.n>AD_FREE&&p.since>=AD_EVERY&&!(gone>=0&&gone<AD_GAP)&&!(p.day===stDay(0)&&p.c>=AD_DAY);
  },
  shown(){const p=HLAds.pace(),t=stDay(0);p.c=p.day===t?p.c+1:1;p.day=t;p.at=Date.now();p.since=0;LS.set(LSK('hl-ad'),p)},
  /* Rewarded: wear a locked hat for the rest of the day. The button is there only while an ad is loaded. */
  hatReady:false,
  hatPrepare(then){
    if(HLAds.hatReady||!window.HLNative||!window.HLNative.prepareRewarded)return;
    Promise.resolve(window.HLNative.prepareRewarded()).then(ok=>{if(ok){HLAds.hatReady=true;then()}},()=>{});
  },
  async hatWatch(){
    HLAds.hatReady=false;let ok=false;
    try{track('ad',{t:'reward',s:'show'});ok=await window.HLNative.showRewarded()===true}catch(e){}
    track('ad',{t:'reward',s:ok?'close':'fail'});return ok;
  },
  can(){return !!(window.HLNative&&window.HLNative.showInterstitial)&&!HLAds.noAds()},
  async finished(round,current){
    if(!HLAds.can()||HLAds.attempted.has(round))return;
    HLAds.attempted.add(round);
    if(HLAds.attempted.size>64)HLAds.attempted.delete(HLAds.attempted.values().next().value);
    if(!current())return;
    try{
      track('ad',{t:'inter',s:'show'});
      const shown=await window.HLNative.showInterstitial(current);
      if(shown)HLAds.shown();
      track('ad',{t:'inter',s:shown?'close':'fail'});
    }catch(e){track('ad',{t:'inter',s:'fail'})}
  },
  canBuy(){return !!(window.HLNative&&window.HLNative.buyNoAds)&&!HLAds.noAds()},
  async buy(){try{const ok=await window.HLNative.buyNoAds();if(ok){HLAds.setNoAds(true);track('noads')}return !!ok}catch(e){return false}},
  async restore(){try{if(window.HLNative&&window.HLNative.restore)await window.HLNative.restore()}catch(e){}await HLAds.sync()},
  async sync(){try{if(window.HLNative&&window.HLNative.ownsNoAds){const o=await window.HLNative.ownsNoAds();if(o)HLAds.setNoAds(true)}}catch(e){}}
};
HLAds.sync();
