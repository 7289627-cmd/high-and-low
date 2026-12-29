/* Three winter knockouts: snowball, icicle, snowman. This file is not part of the first download: main.js (loadLater) fetches it once a game begins.
   build.py puts winter.css and the translations that only this file needs in front of it. */
{
/* props for the winter knockouts */
const W8=`<div class="x8-bg">${[[6,.1],[17,2.6],[29,1.2],[41,3.7],[52,.6],[63,2.1],[74,4.2],[85,1.6],[94,3.1]].map((a,i)=>`<i class="x8-fl" style="left:${a[0]}%;animation-delay:-${a[1]}s;animation-duration:${4.4+(i*7%5)*.5}s"></i>`).join('')}</div>`;
const accN8=(p,f)=>{const i=(p.acc||0)%ACC.length;return accSVG(p,Math.round(ACCBOX[i].split(' ')[2]*1.1*f))};
const BALL8=`<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="67" fill="#F6FBFF" stroke="${INK}" stroke-width="3.5"/><path d="M132 48A66 66 0 0 1 14 105Q74 128 110 88Q128 68 132 48z" fill="#CFE4F0"/><path d="M24 48Q34 26 56 18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="70" cy="70" r="67" fill="none" stroke="${INK}" stroke-width="3.5"/></svg>`;
const SPARK8=`<svg viewBox="0 0 24 24"><path d="M12 1q1.5 9.5 11 11q-9.5 1.5-11 11q-1.5-9.5-11-11q9.5-1.5 11-11z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`;
const ICI8=`<svg viewBox="0 0 50 74"><path d="M3 2Q25-3 47 2Q46 22 39 34Q36 50 30 58Q27 66 25 72Q21 62 18 54Q12 44 10 32Q4 18 3 2z" fill="#A9E0F8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M36 6q-1 14-5 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/><g class="x8-ey"><g style="animation:x3off .01s linear 2.6s forwards"><circle cx="17" cy="19" r="6.5" fill="#fff" stroke="${INK}" stroke-width="2.2"/><circle cx="33" cy="19" r="6.5" fill="#fff" stroke="${INK}" stroke-width="2.2"/><circle cx="18" cy="22" r="2.8" fill="${INK}"/><circle cx="32" cy="22" r="2.8" fill="${INK}"/><path d="M9 10l13 5M41 10l-13 5" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M20 36q5-5 10 0" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/></g><g style="opacity:0;animation:x3on .01s linear 2.6s forwards"><path d="M11 21q6-8 12 0M27 21q6-8 12 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><path d="M18 31q7 8 14 0" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/></g></g></svg>`;
/* 0 plain, 1 with eyes that wander and a creeping grin, 2 knocked out */
const HEAD8=(m,x)=>{const eye=(x,y)=>`<circle cx="${x}" cy="${y}" r="5.5" fill="${INK}"/><circle cx="${x-1.5}" cy="${y-2}" r="1.6" fill="#fff"/>`;
  return `<svg viewBox="0 0 80 76"><circle cx="40" cy="38" r="35.5" fill="#F6FBFF"/><path d="M74 30A35 35 0 0 1 12 60Q42 69 60 48Q71 40 74 30z" fill="#CFE4F0"/><path d="M14 28Q19 16 30 11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="40" cy="38" r="35.5" fill="none" stroke="${INK}" stroke-width="3.2"/>${m===2?`<g stroke="${INK}" stroke-width="5" stroke-linecap="round"><path d="M21 23l10 10M31 23l-10 10M49 23l10 10M59 23l-10 10"/></g><path d="M26 58q5-5 10 0t10 0t9 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`
  :`<g ${m?'class="x8-ce"':''}>${eye(29,28)}${eye(52,28)}</g>${m?`<g fill="${INK}" style="animation:x3off .01s linear 1.62s forwards"><circle cx="24" cy="53" r="2.4"/><circle cx="32" cy="57" r="2.4"/><circle cx="41" cy="58.5" r="2.4"/><circle cx="50" cy="57" r="2.4"/><circle cx="58" cy="53" r="2.4"/></g>`:''}<g ${m?'style="opacity:0;animation:x3on .01s linear 1.62s forwards"':''}><path d="M20 49Q41 55 62 49Q58 67 41 67Q24 67 20 49z" fill="${INK}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 52.5Q41 56.5 57 52.5L55 57.5Q41 61 27 57.5z" fill="#fff"/></g>`}<path d="M42 37Q42 47 36 47Q24 46 10 42Q24 37 36 34Q42 33 42 37z" fill="#FF8A2B" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/><path d="M30 38l2 4M23 40l1.5 3" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>${x||''}</svg>`};
const ARM8=(d,u,v,o)=>`<g class="x8-arm" style="--u:${u}deg;--v:${v}deg;transform-origin:${o};animation:x8armu 5s linear both"><path d="${d}" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#9A7646" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const BODY8=`<svg viewBox="0 0 112 104">${ARM8('M14 42L-12 22M-3 29L-6 14M-3 29L-15 32',70,34,'14px 42px')}${ARM8('M98 42L124 22M115 29L118 14M115 29L127 32',-70,-34,'98px 42px')}<path d="M56 3Q86 3 101 30Q116 62 98 88Q86 101 56 101Q26 101 14 88Q-4 62 11 30Q26 3 56 3z" fill="#F6FBFF"/><path d="M106 48Q112 78 95 90Q82 100 56 100Q30 100 18 92Q62 96 86 74Q102 62 106 48z" fill="#CFE4F0"/><path d="M17 40Q24 22 40 14" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M56 3Q86 3 101 30Q116 62 98 88Q86 101 56 101Q26 101 14 88Q-4 62 11 30Q26 3 56 3z" fill="none" stroke="${INK}" stroke-width="3.5"/><circle cx="56" cy="19" r="4" fill="${INK}"/><circle cx="56" cy="33" r="4" fill="${INK}"/></svg>`;
const TAG8=t=>`<svg viewBox="0 0 80 44"><path d="M12 14L30 3M68 14L50 3" stroke="${INK}" stroke-width="2.2" fill="none"/><rect x="2" y="13" width="76" height="28" rx="5" fill="#E9BE7C" stroke="${INK}" stroke-width="3"/><path d="M8 18.5h26" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>${T3(t,40,33.5,18.5*Math.min(1,5.2/[...t].reduce((a,c)=>a+(c>'\u2e80'?1.5:/\p{M}/u.test(c)?0:/[\u0600-\u06ff]/.test(c)?.7:1),0)),INK)}</svg>`;
/* The flag is narrower than the signs, and a full-width letter is as wide as it is high. */
const FLAG8=n=>{const t=n||uiText('BRRR!');return T3(t,41,29,n?19:Math.min(17.5,51/[...t].filter(c=>c>'\u2e80').length),INK)};

Object.assign(CAPTION,{snowball:'got rolled up by a homesick snowball.',icicle:'got frozen solid by a patient icicle.',snowman:"trusted a snowman who wasn't one."});
Object.assign(SHORT,{snowball:'Rolled up',icicle:'Frozen',snowman:'Fooled'});
Object.assign(SCENE_MS,{snowball:4900,icicle:5000,snowman:5000});
Object.assign(DEATH_SFX,{
 snowball:[['k_snow3',.27,1.15,.6],['k_roll',.33,1,.8],['k_rollbig',1.24],['k_eep',1.57],['k_whump',1.99],['k_plop',2.42,1.1,.5],['k_snow2',2.5,.95,.45],['k_snow3',2.86,1.2,.4],['k_plop',3.12,1.35,.6]],
 icicle:[['k_creak',.05,1.05,.6],['k_plop',.55,1.6,.6],['k_gulp',.64],['k_snow',.94,1.08,.6],['k_creak',1.02,1.12,.8],['k_snow2',1.5,1.1,.6],['k_creak',1.56,1,.8],['k_teeth',1.8],['k_tink',2.2],['k_mmhm',2.32],['k_frost',2.63],['k_snow2',3.05,.95,.9],['k_icetap',3.27,1,.8],['k_icetap',3.45,1.05,.7]],
 snowman:[['tick',.5,.7,.8],['tick',.83,.75,.8],['k_snow2',1.09],['k_snow',1.49,.96],['k_uhoh',1.57],['k_plop',1.96,.8,.9],['k_woosh',2.12,.9,.7],['k_plonk',2.4],['k_snow3',2.72,1.1,.4],['k_plop',3.03,1,.6],['k_paper',3.13,1.1,.6],['k_giggle',3.5]]
});
Object.assign(DEATH_ICON,{
 snowball:`<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="9.5" fill="#F6FBFF" stroke="${INK}" stroke-width="1.8"/><path d="M20.4 9.5a9 9 0 0 1-15 9.3q9 2 12.5-4.3 1.9-3 2.5-5z" fill="#CFE4F0"/><path d="M8 10l3 3M11 10l-3 3M13.5 10l3 3M16.5 10l-3 3M9.5 17q2.5-2 5.5 0" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/></svg>`,
 icicle:`<svg viewBox="0 0 24 24"><path d="M2 2.5h20v3q-2.5 2-5 .5-2.5 2-5 0-2.5 2-5 0-2.5 1.5-5-.5z" fill="#F6FBFF" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/><path d="M7.5 7h9Q16 14 12 22.5 8 14 7.5 7z" fill="#A9E0F8" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M13.5 10q0 3-1 5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`,
 snowman:`<svg viewBox="0 0 24 24"><circle cx="12" cy="12.5" r="9.8" fill="#F6FBFF" stroke="${INK}" stroke-width="1.8"/><circle cx="9" cy="9.5" r="1.6" fill="${INK}"/><circle cx="15.5" cy="9.5" r="1.6" fill="${INK}"/><path d="M13 12.5q0 2.5-2 2.5l-7.5-1.5 7.5-2.3q2-.5 2 1.3z" fill="#FF8A2B" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 18.5q4 1.5 7-1" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/></svg>`
});
SFX.load(SFX.LATER);
/* motion in winter.css (x8) */
Object.assign(SCENES,{
snowball:(p,k,n)=>{
const g=p.acc%ACC.length===5;
const STUCK=`<svg viewBox="0 0 140 140"><g fill="none" stroke="#A9CDE0" stroke-width="3.5" stroke-linecap="round"><path d="M17 62q1-14 9-25M104 23q9 5 14 13M12 82q2 8 6 14M121 96q4-6 5-12M100 118q7-4 11-9"/></g><g fill="none" stroke="${p.color}" stroke-width="9.5" stroke-linecap="round"><path class="x8-lw" style="transform-origin:44px 66px" d="M44 66L-8 46"/><path class="x8-lw x8-lw2" style="transform-origin:96px 66px" d="M96 66L148 46"/><path d="M55 104L30 130M85 104L110 130"/></g><ellipse cx="25" cy="133" rx="10.5" ry="5" fill="${INK}"/><ellipse cx="115" cy="133" rx="10.5" ry="5" fill="${INK}"/><rect x="38" y="22" width="64" height="92" rx="32" fill="${p.color}" stroke="${INK}" stroke-width="3"/><ellipse cx="54" cy="40" rx="6" ry="11" fill="#fff" opacity=".25"/><g stroke="${INK}" stroke-width="5" stroke-linecap="round"><path d="M51 50l12 12M63 50l-12 12M77 50l12 12M89 50l-12 12"/></g><path d="M60 83q5-4 10 0t10 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>${g?`<g transform="translate(20 9)">${ACC[5]()}</g>`:''}<path d="M28 118Q30 103 43 104Q50 94 61 101Q72 95 80 103Q93 98 99 107Q110 107 111 118Q92 130 70 130Q46 130 28 118z" fill="#F6FBFF"/><path d="M34 111Q36 103 44 104Q50 94 61 101Q72 95 80 103Q93 98 99 107Q103 106 106 109" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M31 41Q36 30 46 33Q53 24 62 26Q52 14 38 24Q28 30 31 41z" fill="#F6FBFF"/></svg>`;
return `${W8}<div class="x3-shake x8-s" style="animation:x8rum .07s linear 1.24s 11 alternate,x3shake .6s linear 2.01s">
${E3('x8-sm','animation:x8sm 5s linear both,x3off .01s linear 1.3s forwards',`<div class="x8-roll" style="animation:x8smr 5s linear both">${BALL8}</div>`)}
${A3(p,{s:1.5,d:null,cls:'x8-ba',st:'animation:x8ba 5s linear both,x3off .01s linear 2s forwards'})}
${E3('x8-ball','height:132px;animation:x8ball 5s linear both',`${E3('x8-bf','animation:x3flag .45s cubic-bezier(.2,1.8,.4,1) 3.1s both',`<div class="x5-sway"><svg viewBox="0 0 76 86"><path d="M9 84V6" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M9 6h62v30H9z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>${FLAG8(n)}</svg></div>`)}<div>${BALL8}</div><div class="x8-roll" style="animation:x8roll 5s linear both"><div style="opacity:0;animation:x3on .01s linear 2s forwards">${STUCK}</div></div>${g?'':E3('x8-bh','animation:x8bh 1.5s linear 2s forwards',`<div class="x8-hc">${accN8(p,1)}</div>`)}`)}
${[[-88,-60],[-60,-86],[-34,-40],[52,-70],[84,-48],[100,-88],[66,-100],[-104,-30]].map((a,i)=>`<i class="x8-bit" style="--dx:${a[0]}px;--up:${a[1]}px;animation-delay:${(2.01+i%3*.03).toFixed(2)}s"></i>`).join('')}
${puff3(2.02,-104,-40,1)}${puff3(2.06,48,44,1)}
${word3('WHUMP!',2.02,'max(98px,31%)',8,-8,36)}
${K3(k,'left:6px','x8-kk x5-lf')}
</div>`},

icicle:(p,k,n)=>{
const COLD=charSVG(p,'happy').replace(/<circle cx="(39|65)" cy="[^"]*" r="5\.2"[^>]*\/>/g,'<g class="x8-dart">$&</g>').replace('</g><path d="M37 68',`<g class="x8-lid"><circle cx="37" cy="47" r="11" fill="${p.color}"/><circle cx="63" cy="47" r="11" fill="${p.color}"/><path d="M27 49q10 6 20 0M53 49q10 6 20 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g></g><path d="M37 68`);
return `${W8}<div class="x3-shake x8-s" style="${SH(2.76,.4)}">
${E3('x8-eave','',`<svg viewBox="0 0 326 44" preserveAspectRatio="none"><g fill="#CDEEFC" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"><path d="M26 14h16l-7 25zM62 14h11l-5 16zM248 14h12l-5 19zM284 14h16l-8 27z"/></g><path d="M-4-4H330V15Q316 24 300 17Q282 26 262 18Q240 25 218 17Q194 24 170 17Q146 25 122 17Q100 25 80 18Q58 25 40 17Q20 25-4 16z" fill="#F6FBFF" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M6 9Q80 14 160 9T322 9" fill="none" stroke="#CFE4F0" stroke-width="4" stroke-linecap="round"/></svg>`)}
<i class="x8-drip"></i>
${E3('actor x8-ib','z-index:3;animation:x8ib 5s linear both',`<div class="x3-ex" style="animation:x3pop .3s ease-out .56s forwards,x3off .01s linear 2.24s forwards">!</div><div style="animation:x3off .01s linear .56s forwards">${charSVG(p,'idle')}</div><div class="x3-l" style="opacity:0;animation:x3on .01s linear .56s forwards,x3off .01s linear 2.3s forwards">${charSVG(p,'scared')}</div><div class="x3-l" style="opacity:0;animation:x3on .01s linear 2.3s forwards">${COLD}</div>`)}
${E3('x8-ice','opacity:0;animation:x8ice .3s linear 2.62s forwards',`<div style="animation:x8shv .1s linear 3.28s 2,x8shv .1s linear 3.44s 2"><svg viewBox="0 0 134 156"><rect x="4" y="4" width="126" height="148" rx="13" fill="#8BD3F2" opacity=".27"/><path d="M17 4h100q13 0 13 13H4Q4 4 17 4z" fill="#fff" opacity=".55"/><path d="M116 17h14v122q0 13-13 13h-1z" fill="#4FA9D6" opacity=".3"/><path d="M16 78V34q0-5 5-9M16 92v7M27 60L52 29M31 74L72 24" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/><rect x="4" y="4" width="126" height="148" rx="13" fill="none" stroke="${INK}" stroke-width="3.5"/>${T3(n||uiText('BRRR!'),67,141,25,'#fff','stroke="'+INK+'" stroke-width="5" stroke-linejoin="round" paint-order="stroke"')}</svg></div>`)}
${E3('x8-ici','animation:x8ici 5s linear both',ICI8)}
${E3('x8-mound','animation:x8mound .25s ease-out 3.05s forwards',`<svg viewBox="0 0 58 22"><path d="M2 21Q5 6 16 8Q24 0 34 5Q47 3 56 21z" fill="#F6FBFF"/><path d="M2 17Q6 6 16 8Q24 0 34 5Q46 3 56 17" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/></svg>`)}
${[[-46,150,2.95],[40,120,3.2],[-30,72,3.5],[52,164,3.7]].map(a=>`<i class="x8-sp" style="left:calc(50% + ${a[0]}px);bottom:${a[1]}px;animation-delay:${a[2]}s">${SPARK8}</i>`).join('')}
<div class="x3-word" style="left:calc(50% + 72px);top:52px;--rot:9deg;font-size:28px;-webkit-text-stroke-width:6px;animation:x3word .3s cubic-bezier(.2,1.6,.4,1) 2.2s both,x3off .01s linear 2.62s forwards">${uiHTML('TINK!')}</div>
${word3('BRRR!',2.74,'max(98px,31%)',12,-8,42)}
${K3(k,'left:6px','x8-ki',`<i class="x3-sg" style="left:62px;top:36px;animation-delay:3.28s"></i><i class="x3-sg" style="left:62px;top:36px;animation-delay:3.44s"></i>`)}
</div>`},

snowman:(p,k,n)=>{
const g=p.acc%ACC.length===5;
const SPECS=`<g transform="translate(-3.5 -13.4) scale(.88)">${ACC[5]()}</g>`;
const kg=k&&k.acc%ACC.length===5;
const bare=m=>charSVG(p,m).replace(ACC[(p.acc||0)%ACC.length](),'').replace('M19 66l-9 14M81 66l9 14','M22 74L-10 60M78 74L110 60');
const SEC=(c,d,h)=>`<div class="${c}" style="opacity:0;animation:x3on .01s linear ${d}s forwards">${h}</div>`;
return `${W8}<div class="x3-shake x8-s" style="${SH(2.41,.45)}">
${E3('actor x8-smb','animation:x8smb 5s linear both',`<div class="x8-diz"><div class="x3-ex" style="animation:x3pop .3s ease-out 1.52s forwards,x3off .01s linear 2.36s forwards">!</div><div style="animation:x3off .01s linear 1.52s forwards">${charSVG(p,'idle')}</div><div class="x3-l" style="opacity:0;animation:x3on .01s linear 1.52s forwards,x3off .01s linear 2.4s forwards">${charSVG(p,'scared')}</div>${SEC('x3-l',2.4,bare('dead'))}</div>`)}
<div class="x8-man" style="animation:x8man 5s linear both">
 ${E3('x8-feet','',`<svg viewBox="0 0 52 26"><path d="M15 0v18M37 0v18" stroke="${k?k.color:'#8A6A3B'}" stroke-width="6"/><ellipse cx="12" cy="21" rx="9" ry="4.5" fill="${INK}"/><ellipse cx="40" cy="21" rx="9" ry="4.5" fill="${INK}"/></svg>`)}
 ${E3('x8-in','animation:x8in .5s ease-out 2s forwards',k?`<div class="x5-lf">${charSVG(k,'happy')}</div>`:`<div style="margin:0 0 34px">${HEAD8(0)}</div>`)}
 ${E3('x8-body','',BODY8)}
 ${E3('x8-tag','',`<div style="transform-origin:50% 0;animation:x8tg1 .14s ease-in 3.1s forwards">${TAG8(uiText('SNOWMAN'))}</div><div style="position:absolute;inset:0;opacity:0;transform-origin:50% 0;animation:x8tg2 .3s ease-out 3.24s forwards">${TAG8(n||uiText('BOO'))}</div>`)}
 ${k&&!kg?E3('x8-top','',`<div class="x8-hc">${accN8(k,.74)}</div>`):''}
</div>
${E3('x8-head','animation:x8head 5s linear both',`<div style="animation:x3off .01s linear 2.41s forwards">${HEAD8(1,kg?`<g style="animation:x3off .01s linear 2s forwards">${SPECS}</g>`:'')}</div><div class="x3-l" style="opacity:0;animation:x3on .01s linear 2.41s forwards">${HEAD8(2,g?SPECS:'')}</div>`)}
${g?'':E3('x8-hh','animation:x8hh .85s linear 2.42s forwards',`<div class="x8-hc">${accN8(p,1)}</div>`)}
${E3('x3-diz','left:calc(50% - 62px);bottom:190px;animation:x3on .01s linear 3.3s forwards',[0,.35,.7].map(d=>`<i class="x3-dz" style="animation-delay:${d}s"><i style="animation-delay:${(d+.2).toFixed(2)}s">${STAR3}</i></i>`).join(''))}
${[[-74,-40],[-46,-66],[40,-60],[70,-36],[18,-80],[-90,-16]].map((a,i)=>`<i class="x8-bit" style="left:calc(50% - 62px);bottom:112px;--dx:${a[0]}px;--up:${a[1]}px;animation-delay:${(2.41+i%3*.03).toFixed(2)}s"></i>`).join('')}
${puff3(2.42,-122,-30)}${puff3(2.42,-34,26)}
${word3('PLONK!',2.42,'max(96px,30%)',7,-8,38)}
</div>`}
});
}
