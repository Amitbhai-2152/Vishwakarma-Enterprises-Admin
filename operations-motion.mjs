import './motion-system.mjs?v=32h1';
// Presentation only: no transaction handlers, persistence, value animation or service access.
import {previewAllowed} from './workspace-model.mjs';
const body=document.body;
const preview=previewAllowed(location.hostname);
if(preview){
  for(const link of document.querySelectorAll('.ve-ops-home')) link.setAttribute('href','workspace-preview.html');
}

const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
const pointer=window.matchMedia('(hover: hover) and (pointer: fine)');
const query=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const visible=nodes=>nodes.filter(node=>node?.getClientRects().length);
let dispose=()=>{};
const workspace=document.getElementById('workspace');
const jump=document.querySelector('.ve-jump');
function updateJump(){
  if(jump)jump.setAttribute('aria-disabled',String(workspace.hidden));
}
updateJump();
new MutationObserver(updateJump).observe(workspace,{attributes:true,attributeFilter:['hidden']});

function init(){
  dispose();
  if(preference.matches||!window.gsap)return;
  const gsap=window.gsap;
  const controller=new AbortController();
  const {signal}=controller;
  const observers=[];
  const tracked=new Set();
  const managed=new Set();
  let enabled=true;
  const listen=(node,event,fn)=>node?.addEventListener(event,fn,{signal});
  const keep=(animation)=>{tracked.add(animation);return animation};
  function motion(nodes,from,to){
    const items=visible(Array.from(nodes));
    if(!enabled||!items.length)return;
    items.forEach(item=>managed.add(item));
    let tween;
    tween=window.gsap.fromTo(items,from,{overwrite:'auto',...to,onComplete:()=>{tracked.delete(tween);items.forEach(item=>managed.delete(item))},onInterrupt:()=>{tracked.delete(tween);items.forEach(item=>{if(!item.isConnected)managed.delete(item)})}});
    return keep(tween);
  }
  let timeline;
  function buildTimeline(){
    timeline=gsap.timeline({defaults:{ease:'power3.out'},onComplete:()=>tracked.delete(timeline)});
    return keep(timeline);
  }
  const nav=document.querySelector('.ve-ops-nav nav');
  const brand=document.querySelector('.ve-ops-nav .brand');
  const hero=document.querySelector('.ve-gallery-hero');
  const art=document.querySelector('.ve-art-object');
  const gallery=document.querySelector('.ve-gallery');
  const heading=hero?.querySelector('h1');
  const intro=hero?.querySelector('.ve-hero-copy > p');
  const actions=query('.ve-hero-actions > *',hero);
  const entrance=buildTimeline();
  const add=(nodes,from,to,at)=>{
    const items=visible(nodes);
    if(!items.length)return;
    items.forEach(item=>managed.add(item));
    entrance.fromTo(items,from,{...to,overwrite:'auto',clearProps:'transform,opacity'},at);
  };
  body.classList.add('ve-motion-ready','ops-gsap');
  add([brand],{y:-8,opacity:.65},{y:0,opacity:1,duration:.48},0);
  add(query('a,button',nav),{y:8,opacity:.7},{y:0,opacity:1,duration:.45,stagger:.045},.04);
  add([heading],{y:20,opacity:.68},{y:0,opacity:1,duration:.63},.06);
  add([intro],{y:13,opacity:.78},{y:0,opacity:1,duration:.5},.14);
  add(actions,{y:10,opacity:.72},{y:0,opacity:1,duration:.43,stagger:.06},.2);
  add([art],{rotation:-19,scale:.75,opacity:.6},{rotation:0,scale:1,opacity:1,duration:1.04,ease:'expo.out'},.04);
  add(query('.ve-ring',gallery),{scale:.72,opacity:.5},{scale:1,opacity:1,duration:.75,stagger:.09,ease:'back.out(1.12)'},.16);

  // Finite choreography for the first visible metrics and primary panels, followed by
  // one-time intersection reveals. Never hide, delay, or move an interactive control offscreen.
  const revealed=new WeakSet();
  const reveal=(nodes)=>{
    const items=visible(nodes).filter(n=>!revealed.has(n));
    items.forEach(n=>revealed.add(n));
    motion(items,{y:12,opacity:.82,scale:.988},{y:0,opacity:1,scale:1,duration:.62,stagger:.055,ease:'power3.out',clearProps:'transform,opacity'});
  };
  const panels=query('.work-grid > .panel,.workspace > .panel',workspace);
  const observePanels=()=>{
    if(!('IntersectionObserver' in window)){reveal(panels);return}
    const io=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){reveal([entry.target]);io.unobserve(entry.target)}
    },{threshold:.12});
    panels.forEach(panel=>io.observe(panel));observers.push(io);
  };
  let initialMetrics=false;
  const onWorkspace=()=>{
    if(workspace.hidden)return;
    const metrics=query('.metrics > *',workspace);
    if(!initialMetrics&&metrics.length){
      initialMetrics=true;
      // Orders already owns its metrics' individual FLIP/count transitions; animate the container only.
      if(body.classList.contains('ve-orders'))reveal(visible([workspace.querySelector('.metrics')]));
      else reveal(metrics);
    }
  };
  observePanels();
  onWorkspace();
  const stateObserver=new MutationObserver(onWorkspace);
  stateObserver.observe(workspace,{attributes:true,attributeFilter:['hidden']});
  stateObserver.observe(workspace.querySelector('.metrics'),{childList:true});
  observers.push(stateObserver);

  // A real, interruptible sliding navigation highlight, with keyboard support.
  if(pointer.matches&&nav){
    const indicator=document.createElement('span');
    indicator.className='ve-nav-indicator';indicator.setAttribute('aria-hidden','true');
    nav.prepend(indicator);managed.add(indicator);
    const current=nav.querySelector('[aria-current=page]');
    const place=(target,animate=true)=>{
      if(!target||nav.getBoundingClientRect().width<1)return;
      const base=nav.getBoundingClientRect(),rect=target.getBoundingClientRect();
      const vars={x:rect.left-base.left+nav.scrollLeft,y:rect.top-base.top+nav.scrollTop,scaleX:rect.width,scaleY:rect.height,opacity:target===current?0:1,transformOrigin:'0 0',overwrite:'auto'};
      if(animate)gsap.to(indicator,{...vars,duration:.36,ease:'power3.out'});
      else gsap.set(indicator,vars);
    };
    gsap.set(indicator,{width:1,height:1,opacity:0});
    for(const item of query('a,button',nav)){
      listen(item,'pointerenter',()=>place(item));
      listen(item,'focus',()=>place(item));
    }
    listen(nav,'pointerleave',()=>place(current));
    listen(nav,'focusout',e=>{if(!nav.contains(e.relatedTarget))place(current)});
    listen(window,'resize',()=>place(current,false));
    place(current,false);
  }

  // Magnetic motion moves only the decorative refresh icon, leaving the click target fixed.
  if(pointer.matches&&gallery&&art){
    const artX=gsap.quickTo(art,'x',{duration:.65,ease:'power3.out'});
    const artY=gsap.quickTo(art,'y',{duration:.65,ease:'power3.out'});
    const artRotate=gsap.quickTo(art,'rotation',{duration:.75,ease:'power3.out'});
    let rect;
    listen(gallery,'pointerenter',()=>{rect=gallery.getBoundingClientRect()});
    listen(gallery,'pointermove',e=>{
      if(!rect||entrance.isActive())return;
      const x=Math.max(-1,Math.min(1,(e.clientX-rect.left)/rect.width*2-1));
      const y=Math.max(-1,Math.min(1,(e.clientY-rect.top)/rect.height*2-1));
      artX(x*12);artY(y*10);artRotate(x*7);
    });
    listen(gallery,'pointerleave',()=>{artX(0);artY(0);artRotate(0)});
    const button=document.getElementById('refresh'),icon=button?.querySelector('.refresh-icon');
    if(icon){
      managed.add(icon);
      const moveX=gsap.quickTo(icon,'x',{duration:.35,ease:'power3.out'});
      const moveY=gsap.quickTo(icon,'y',{duration:.35,ease:'power3.out'});
      let bounds;
      listen(button,'pointerenter',()=>{bounds=button.getBoundingClientRect()});
      listen(button,'pointermove',e=>{
        if(!bounds||button.disabled)return;
        moveX((e.clientX-bounds.left-bounds.width/2)*.09);
        moveY((e.clientY-bounds.top-bounds.height/2)*.16);
      });
      listen(button,'pointerleave',()=>{moveX(0);moveY(0)});
      listen(button,'pointerdown',()=>{if(!button.disabled)gsap.to(icon,{rotation:'+=180',duration:.45,ease:'power2.out',overwrite:'auto'})});
    }
  }

  // Payment list and modal only: orders retains the specialized existing motion engine.
  if(body.classList.contains('ve-payments')){
    const list=document.getElementById('list');
    const dialog=document.getElementById('detail');
    const rows=new MutationObserver(()=>{
      if(!workspace.hidden)motion(Array.from(list.children).slice(0,8),{y:8,opacity:.83},{y:0,opacity:1,duration:.37,stagger:.035,ease:'power2.out',clearProps:'transform,opacity'});
    });
    rows.observe(list,{childList:true});observers.push(rows);
    const dialogObserver=new MutationObserver(()=>{
      if(dialog.open)motion([dialog.querySelector('.detail-inner')],{y:9,opacity:.75,scale:.99},{y:0,opacity:1,scale:1,duration:.4,ease:'power3.out',clearProps:'transform,opacity'});
    });
    dialogObserver.observe(dialog,{attributes:true,attributeFilter:['open']});observers.push(dialogObserver);
  }

  dispose=()=>{
    enabled=false;controller.abort();
    observers.forEach(o=>o.disconnect());
    for(const animation of [...tracked])animation.kill();
    for(const node of managed){
      // The dedicated orders engine owns rows and detail children, never targeted here.
      gsap.killTweensOf(node);gsap.set(node,{clearProps:'transform,opacity'});
    }
    nav?.querySelector('.ve-nav-indicator')?.remove();
    body.classList.remove('ve-motion-ready','ops-gsap');
    tracked.clear();managed.clear();
  };
}
preference.addEventListener?.('change',init);
if(document.readyState==='complete')init();
else window.addEventListener('load',init,{once:true});
