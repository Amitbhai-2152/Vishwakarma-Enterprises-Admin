import './motion-system.mjs?v=32h1';
import {previewAllowed} from './workspace-model.mjs';
// Only existing dashboard links in the isolated review environment.
if(previewAllowed(location.hostname)){
 document.querySelectorAll('header a[href="index.html"],header a[href="/index.html"],header a[href="/"],main>a.back[href="index.html"],main>a.back[href="/"]').forEach(a=>a.setAttribute('href','workspace-preview.html'));
}
const art=document.querySelector('.maint-art');
const object=art?.querySelector('.maint-object');
const gsap=window.gsap;
// Presentation only; never animate secret codes, metrics, auth controls or action states.
if(art&&object&&gsap){
 const media=gsap.matchMedia();
 media.add({motion:'(prefers-reduced-motion: no-preference)',pointer:'(hover: hover) and (pointer: fine)'},ctx=>{
  if(!ctx.conditions.motion)return;
  const controller=new AbortController();
  let played=false;
  const observer=new IntersectionObserver(entries=>{
   if(played||!entries.some(e=>e.isIntersecting))return;
   played=true;observer.disconnect();
   ctx.add(()=>gsap.timeline({defaults:{ease:'power3.out'}})
    .from(object,{opacity:0,y:22,rotationZ:4,scale:.85,duration:.82})
    .from(object.children,{opacity:.35,y:10,duration:.5,stagger:.075,clearProps:'opacity,transform'},.12));
  },{threshold:.15});
  observer.observe(art);
  if(ctx.conditions.pointer){
   const x=gsap.quickTo(object,'x',{duration:.6,ease:'power3.out'}),y=gsap.quickTo(object,'y',{duration:.6,ease:'power3.out'});
   const parent=art.parentElement;
   parent.addEventListener('pointermove',e=>{if(!played||e.pointerType!=='mouse')return;const r=parent.getBoundingClientRect();x((e.clientX-r.left-r.width/2)/r.width*12);y((e.clientY-r.top-r.height/2)/r.height*8);},{passive:true,signal:controller.signal});
   parent.addEventListener('pointerleave',()=>{x(0);y(0)},{signal:controller.signal});
  }
  return()=>{observer.disconnect();controller.abort()};
 });
}
