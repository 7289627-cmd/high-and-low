module.exports=function act(P){
  const q=s=>P.document.querySelector(s);
  const g=q('.g[data-n]');if(g){g.click();return}
  const d=q('[data-pickdir]');if(d){P.document.querySelectorAll('[data-pickdir]')[Math.random()<.5?0:1].click();return}
  if(q('#askGo')&&q('.askv')){q('#askGo').click();return}
  const pick=q('.card.pick');if(pick){pick.click();return}
};
// wait until every phone shows the number pad (a fixed wait is too short on a busy PC)
module.exports.pads=async(...phones)=>{for(let i=0;i<150&&!phones.every(P=>P.document.querySelector('#lockBtn'));i++)await new Promise(r=>setTimeout(r,100))};
