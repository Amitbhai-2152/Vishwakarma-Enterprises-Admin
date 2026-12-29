import {mountNavigationIcons} from './workspace-icons.mjs?v=33a1';
import {mountPreviewNavigation,contextFor} from './workspace-model.mjs';
/* Phase 32H: finite, presentation-only motion shared by opted-in admin routes. */
const boot=()=>{
 const root=document.documentElement,gsap=window.gsap;
 if(!gsap||!document.body.querySelector('[data-ve-theme-toggle]'))return;
 const media=gsap.matchMedia();
 media.add({motion:'(prefers-reduced-motion: no-preference)',fine:'(hover: hover) and (pointer: fine)'},ctx=>{
  if(!ctx.conditions.motion)return;
  const controller=new AbortController(),{signal}=controller;
  const workspace=document.querySelector('#ve-workspace');
  const authPending=()=>root.classList.contains('ve-auth-pending');
  const observers=[],created=[],active=new Set();
  let started=false,hovered=null,hoverTween=null,hoverTarget=null,navLine=null,navOwner=null,orbScrub=null,orbTween=null;
  const visible=node=>Boolean(node?.getClientRects().length)&&getComputedStyle(node).visibility!=='hidden';
  const own=el=>{if(el)active.add(el);return el;};
  const timeline=(nodes,vars={})=>{
   const elements=nodes.filter(visible);
   if(!elements.length)return;
   elements.forEach(own);
   ctx.add(()=>gsap.timeline({defaults:{ease:'power3.out'}}).fromTo(elements,{y:vars.y??8,opacity:.78},{y:0,opacity:1,duration:vars.duration??.46,stagger:vars.stagger??.055,clearProps:'transform,opacity'}));
  };
  const observe=(node,cb,options)=>{
   if(!('IntersectionObserver'in window)){cb([{target:node,isIntersecting:true,intersectionRatio:1}]);return;}
   const io=new IntersectionObserver(cb,options);observers.push(io);io.observe(node);return io;
  };
  function addOrbit(hero){
   const art=document.createElement('span');art.className='ve-motion-orbit';art.setAttribute('aria-hidden','true');
   const rings=['ve-orbit-outer','ve-orbit-middle','ve-orbit-inner','ve-orbit-core'].map(name=>{const ring=document.createElement('i');ring.className=name;art.append(ring);return ring;});
   hero.append(art);created.push(art);
   ctx.add(()=>{
    own(art);rings.forEach(own);
    const entrance=gsap.timeline({defaults:{ease:'power3.out'}})
     .fromTo(art,{opacity:.15,scale:.88},{opacity:1,scale:1,duration:.95,clearProps:'opacity,transform'})
     .fromTo(rings,{opacity:.3,y:14},{opacity:1,y:0,duration:.65,stagger:.08,clearProps:'opacity,transform'},.1);
    // Reversible desktop viewport scrub; touch retains a finite entrance, with no scroll scrub work.
    const outer=rings[0],inner=rings[2];
    orbScrub=gsap.timeline({paused:true}).fromTo(outer,{rotationZ:-12},{rotationZ:22,duration:1,ease:'none',immediateRender:false},0)
     .fromTo(inner,{rotationZ:14},{rotationZ:-19,duration:1,ease:'none',immediateRender:false},0);
    entrance.eventCallback('onComplete',()=>{if(ctx.conditions.fine&&'IntersectionObserver'in window)observe(hero,entries=>{
     const entry=entries.at(-1);if(!entry)return;
     orbTween?.kill();orbTween=gsap.to(orbScrub,{progress:entry.intersectionRatio,duration:.4,ease:'power2.out',overwrite:true});
    },{threshold:Array.from({length:21},(_,i)=>i/20)});});
   });
   return art;
  }
  function motionDialog(dialog){
   if(!dialog)return;
   let wasOpen=false;
   const refresh=()=>{
    if(dialog.open&&!wasOpen&&!authPending()){
     const items=[dialog.querySelector('.ve-dialog-head strong'),...dialog.querySelectorAll('.ve-search-row .ve-glyph,.ve-drawer .ve-nav-icon')].filter(Boolean).slice(0,9);
     timeline(items,{y:5,duration:.34,stagger:.035});
    }
    wasOpen=dialog.open;
   };
   const mo=new MutationObserver(refresh);mo.observe(dialog,{attributes:true,attributeFilter:['open']});observers.push(mo);refresh();
  }
  function start(){
   if(started||authPending())return;
   started=true;
   if(workspace){
    const hero=workspace.querySelector('.ve-hero');
    if(hero&&visible(hero)){
     addOrbit(hero);
     timeline([hero.querySelector('.ve-kicker'),hero.querySelector('h1'),hero.querySelector('.ve-hero-content>p:not(.ve-kicker)'),hero.querySelector('.ve-date')].filter(Boolean),{y:12,duration:.64,stagger:.075});
    }else timeline([workspace.querySelector('.ve-top-title')].filter(Boolean));
    const seen=new WeakSet();
    const targets=[...workspace.querySelectorAll('.ve-section-heading h2,.ve-tool-card .ve-glyph')].slice(0,45);
    if('IntersectionObserver'in window){
     const io=new IntersectionObserver(entries=>{
      const batch=entries.filter(e=>e.isIntersecting&&!seen.has(e.target)).map(e=>e.target);
      batch.forEach(el=>{seen.add(el);io.unobserve(el)});
      timeline(batch.slice(0,10),{y:7,duration:.43,stagger:.045});
     },{threshold:.15});observers.push(io);targets.forEach(el=>io.observe(el));
    }else timeline(targets.slice(0,8));
    motionDialog(document.querySelector('#ve-search-dialog'));motionDialog(document.querySelector('#ve-mobile-menu'));
   }
   // Animate only non-interactive icon children. Never move hit targets, forms, values or status text.
   if(ctx.conditions.fine){
    const match='.ve-tool-link,.ve-nav-link,.ve-search-row,.ve-hero-shortcut,header a';
    const reset=()=>{
     if(navLine&&navOwner){const line=navLine,owner=navOwner;navLine=null;navOwner=null;ctx.add(()=>gsap.to(line,{scaleX:0,opacity:0,duration:.24,ease:'power2.out',overwrite:true,onComplete:()=>{line.remove();if(!owner.querySelector('.ve-motion-underline'))owner.classList.remove('ve-motion-navlink')}}));}
     if(!hoverTarget){hovered=null;return;}
     hoverTween?.kill();const el=hoverTarget;
     ctx.add(()=>gsap.to(el,{x:0,y:0,rotation:0,duration:.35,ease:'power3.out',clearProps:'transform',overwrite:true}));
     hoverTarget=null;hovered=null;
    };
    const over=e=>{
     if(e.pointerType!=='mouse')return;
     const target=e.target.closest?.(match);
     if(!target||target===hovered||target.contains(e.relatedTarget))return;
     reset();
     const icon=target.querySelector('.ve-arrow,.ve-glyph,.ve-nav-icon');
     if(!icon||!visible(icon)){
      if(!target.matches('header a'))return;
      hovered=target;navOwner=target;navLine=document.createElement('span');navLine.className='ve-motion-underline';navLine.setAttribute('aria-hidden','true');target.classList.add('ve-motion-navlink');target.append(navLine);
      const line=navLine;ctx.add(()=>gsap.fromTo(line,{scaleX:0,opacity:0},{scaleX:1,opacity:1,duration:.38,ease:'power3.out',overwrite:true}));return;
     }
     hovered=target;hoverTarget=own(icon);
     ctx.add(()=>{hoverTween=gsap.to(icon,{x:3,y:-2,rotation:-5,duration:.36,ease:'back.out(1.6)',overwrite:true})});
    };
    const out=e=>{if(hovered&&!hovered.contains(e.relatedTarget))reset()};
    document.addEventListener('pointerover',over,{signal,passive:true});
    document.addEventListener('pointerout',out,{signal,passive:true});
    document.addEventListener('focusin',reset,{signal});
   }
  }
  const auth=new MutationObserver(()=>{start();if(started)auth.disconnect()});
  if(authPending()){auth.observe(root,{attributes:true,attributeFilter:['class']});observers.push(auth);}
  start();
  return()=>{
   controller.abort();observers.forEach(o=>o.disconnect());hoverTween?.kill();orbTween?.kill();orbScrub?.kill();
   active.forEach(el=>gsap.killTweensOf(el));
   created.forEach(el=>el.remove());document.querySelectorAll('.ve-motion-underline').forEach(el=>el.remove());document.querySelectorAll('.ve-motion-navlink').forEach(el=>el.classList.remove('ve-motion-navlink'));
  };
 });
 // matchMedia owns every GSAP context and reverts them when reduced motion changes.
 // Browsers may restore this page from bfcache; leave the context alive to preserve preferences.
};
const startPresentation=()=>{
 mountNavigationIcons();
 // Do not change navigation in authenticated TEST sessions or private tools.
 if(contextFor(location.hostname)==='Review preview'){
  const path=location.pathname.replace(/\.html$/,'');
  const query=new URLSearchParams(location.search);
  const privatePath=/^\/(?:products|staff-price-code|offers|setup)$/.test(path);
  const liveTest=/^\/(?:control-center|restriction-manager)$/.test(path)&&query.get('sample')!=='1'
   ||path==='/complaints'&&query.get('test')==='1'
   ||path==='/orders'&&location.hostname==='deploy-preview-12--leafy-panda-558fad.netlify.app'&&query.get('sample')!=='1';
  if(!privatePath&&!liveTest)mountPreviewNavigation(document,location.hostname);
 }
 boot();
};
if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',startPresentation,{once:true});else startPresentation();
