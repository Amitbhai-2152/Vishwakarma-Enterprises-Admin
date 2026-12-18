// Phase 7F motion enhancement. No backend calls or change to order state.
const enabled=()=>!!window.gsap&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
const engine=()=>enabled()?window.gsap:null;
function useMotion(){const g=engine();if(g)document.body.classList.add('gsap-ready');return g}
export function captureRows(list){
 if(!enabled())return new Map();
 return new Map([...list.querySelectorAll('.order-row[data-motion-id]')].map(el=>[el.dataset.motionId,el.getBoundingClientRect().top]));
}
export function animateRows(list,before,enter){
 const g=useMotion();if(!g)return;
 const rows=[...list.querySelectorAll('.order-row[data-motion-id]')];
 rows.forEach((row,i)=>{
  const old=before.get(row.dataset.motionId),delta=old===undefined?0:Math.max(-120,Math.min(120,old-row.getBoundingClientRect().top));
  if(delta&&Math.abs(delta)>1)g.fromTo(row,{y:delta},{y:0,duration:.46,ease:'power3.out',clearProps:'transform',overwrite:true});
  else if(enter&&old===undefined)g.fromTo(row,{y:10,opacity:.55},{y:0,opacity:1,duration:.36,delay:Math.min(i,7)*.035,ease:'power3.out',clearProps:'transform,opacity',overwrite:true});
 });
}
export function animateMetric(button,number,previous,target,name){
 const g=useMotion();if(!g||!Number.isFinite(previous)||previous===target)return;
 // Preserve the true count for assistive tech while the visual numeral rolls.
 button.setAttribute('aria-label',name+' '+target);
 const value={n:previous};
 g.to(value,{n:target,duration:.42,ease:'power2.out',onUpdate:()=>{if(number.isConnected)number.textContent=String(Math.round(value.n))},onComplete:()=>{if(number.isConnected)number.textContent=String(target)}});
 g.fromTo(number,{scale:.94,y:6},{scale:1,y:0,duration:.45,ease:'back.out(1.5)',clearProps:'transform',overwrite:true});
}
export function animateDetail(body,updated){
 const g=useMotion();if(!g)return;
 const head=body.querySelector('.detail-head'),rail=body.querySelector('.progress-rail'),dots=[...body.querySelectorAll('.progress-step .step-dot')];
 const tl=g.timeline({defaults:{ease:'power3.out',clearProps:'transform,opacity'}});
 if(head)tl.fromTo(head,{y:9,opacity:.65},{y:0,opacity:1,duration:.35},0);
 if(rail&&dots.length)tl.fromTo(dots,{scale:.76,opacity:.55},{scale:1,opacity:1,duration:.36,stagger:.065,ease:'back.out(1.6)'},.09);
 if(updated){
  const badge=body.querySelector('.detail-head .chip'),event=body.querySelector('.event');
  if(badge)tl.fromTo(badge,{scale:.84,opacity:.6},{scale:1,opacity:1,duration:.43,ease:'back.out(2)'},.04);
  if(event)tl.fromTo(event,{x:-10,opacity:.6},{x:0,opacity:1,duration:.36},.2);
 }
}
export function animateReview(dialog){
 const g=useMotion();if(!g)return;
 g.fromTo(dialog,{y:18,scale:.97,opacity:.45},{y:0,scale:1,opacity:1,duration:.38,ease:'power4.out',clearProps:'transform,opacity',overwrite:true});
}
export function animateSuccess(toast){
 const g=useMotion();if(!g)return;
 const check=toast.querySelector('.toast-check');
 const tl=g.timeline({defaults:{ease:'power3.out',clearProps:'transform,opacity'}});
 tl.fromTo(toast,{x:16,y:10,opacity:.55},{x:0,y:0,opacity:1,duration:.36});
 if(check)tl.fromTo(check,{scale:.6,rotation:-18},{scale:1,rotation:0,duration:.46,ease:'back.out(2)'},.07);
}
