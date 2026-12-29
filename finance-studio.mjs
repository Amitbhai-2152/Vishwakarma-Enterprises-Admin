import './motion-system.mjs?v=32h1';
/* Finite presentation motion only; never changes a field, financial value or request. */
import {previewAllowed} from './workspace-model.mjs';
if(previewAllowed(location.hostname))for(const link of document.querySelectorAll('.studio-home'))link.href='workspace-preview.html';
const pref=matchMedia('(prefers-reduced-motion: reduce)');
const body=document.body,hero=document.querySelector('.studio-hero'),sculpture=document.querySelector('.studio-sculpture');
const region=document.querySelector('#workspace,#report');
let dispose=()=>{};
function start(){
  dispose();
  if(pref.matches||!window.gsap)return;
  const gsap=window.gsap,ctx=gsap.context(()=>{}),controller=new AbortController();
  const seen=new WeakSet();let io;
  const visible=el=>el.getClientRects().length>0;
  const reveal=nodes=>ctx.add(()=>{
    const targets=nodes.filter(el=>visible(el)&&!seen.has(el));targets.forEach(el=>seen.add(el));
    if(targets.length)gsap.fromTo(targets,{opacity:.83,y:14},{opacity:1,y:0,duration:.6,stagger:.07,ease:'power3.out',clearProps:'opacity,transform'});
  });
  body.classList.add('studio-motion');
  ctx.add(()=>{
    const tl=gsap.timeline({defaults:{ease:'power3.out'}});
    tl.fromTo(hero.querySelector('h1'),{y:22,opacity:.65},{y:0,opacity:1,duration:.75,clearProps:'transform,opacity'},0)
      .fromTo(hero.querySelector('p'),{y:13,opacity:.78},{y:0,opacity:1,duration:.6,clearProps:'transform,opacity'},.14)
      .fromTo([...sculpture.children],{opacity:.35},{opacity:1,duration:.75,stagger:.07,clearProps:'opacity'},.08);
    if(matchMedia('(hover:hover) and (pointer:fine)').matches){
      const baseX=body.classList.contains('ve-sales')?7:12,baseZ=body.classList.contains('ve-sales')?-8:-12;
      const rx=gsap.quickTo(sculpture,'rotationX',{duration:.6,ease:'power3.out'}),rz=gsap.quickTo(sculpture,'rotationZ',{duration:.6,ease:'power3.out'});
      hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();rx(baseX+((e.clientY-r.top)/r.height-.5)*12);rz(baseZ+((e.clientX-r.left)/r.width-.5)*10);},{signal:controller.signal});
      hero.addEventListener('pointerleave',()=>{rx(baseX);rz(baseZ)},{signal:controller.signal});
    }
  });
  function chartReveal(el){
    if(!visible(el)||seen.has(el))return;
    seen.add(el);
    ctx.add(()=>gsap.fromTo(el,{opacity:.65,scaleX:.84},{opacity:1,scaleX:1,duration:.66,ease:'power3.out',clearProps:'transform,opacity'}));
  }
  const chartItems=()=>[...region.querySelectorAll('canvas,progress')];
  function scan(){
    if(region.hidden)return;
    reveal([...region.querySelectorAll('.metrics article')]);
    const panels=[...region.querySelectorAll('.panel')];
    if(io)panels.forEach(p=>{if(!seen.has(p))io.observe(p)});else reveal(panels);
    chartItems().forEach(el=>{if(io){if(!seen.has(el))io.observe(el)}else chartReveal(el)});
  }
  if('IntersectionObserver' in window)io=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){if(e.target.matches('canvas,progress'))chartReveal(e.target);else reveal([e.target]);io.unobserve(e.target);}
  },{threshold:.08});
  const state=new MutationObserver(scan);state.observe(region,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});scan();
  const dialogs=[...document.querySelectorAll('dialog')];
  const dialogObserver=new MutationObserver(entries=>{for(const {target} of entries)if(target.open)ctx.add(()=>gsap.fromTo(target,{opacity:.8,y:8},{opacity:1,y:0,duration:.27,ease:'power3.out',clearProps:'opacity,transform'}));});
  dialogs.forEach(d=>dialogObserver.observe(d,{attributes:true,attributeFilter:['open']}));
  dispose=()=>{state.disconnect();dialogObserver.disconnect();io?.disconnect();controller.abort();ctx.revert();body.classList.remove('studio-motion');};
}
pref.addEventListener?.('change',start);
window.addEventListener('pagehide',()=>dispose());
window.addEventListener('pageshow',e=>{if(e.persisted)start()});
if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
