/* ---------- Inside a frame on another website (web build only) ----------
   Game websites show the game in an <iframe> on their own page. This file does nothing on the normal page and in the app.
   main.js and share.js also read HL_FRAMED: Back belongs to the website, and invites use the public address. Layout: zz_frame.css.
   Swipes and keys leave the website still because of overscroll-behavior:none in ui2.css. The wheel needs the code below. */
window.HL_FRAMED=!window.HLNative&&window.self!==window.top;
if(window.HL_FRAMED){
  document.documentElement.classList.add('framed');
  /* A page link would replace the game inside the frame, so open it in its own tab. */
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(a){a.target='_blank';a.rel='noopener'}},true);
  /* The screen is rebuilt while a game runs. When the panel under a turning wheel is replaced, Chrome gives the rest of the turn to the website,
     so scroll the panel here and never let the browser do it. */
  document.addEventListener('wheel',e=>{
    if(e.ctrlKey||!e.cancelable)return;
    e.preventDefault();
    for(let el=e.target;el&&el!==document.body&&el.nodeType===1;el=el.parentElement)
      if(/auto|scroll/.test(getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight){el.scrollTop+=e.deltaY*(e.deltaMode?16:1);return}
  },{passive:false});
}
