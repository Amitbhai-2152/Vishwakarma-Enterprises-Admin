import './motion-system.mjs?v=32h1';
import {previewAllowed} from './workspace-model.mjs';

// Review visitors return to the isolated sample workspace, not the login/editor.
if (previewAllowed(location.hostname)) {
  document.querySelectorAll('header a[href="index.html"], header a[href="/index.html"], header a[href="/"]').forEach(link => {
    link.setAttribute('href', 'workspace-preview.html');
  });
}

// Decorative motion only. Never hide, move or intercept a real form/control.
const body = document.body;
const hero = document.querySelector('.studio-heading');
const art = hero?.querySelector('.management-art');
const object = art?.querySelector('.management-object');
const gsap = window.gsap;
if (hero && art && object && gsap) {
  const mm = gsap.matchMedia();
  mm.add({motion:'(prefers-reduced-motion: no-preference)',pointer:'(hover: hover) and (pointer: fine)'}, context => {
    if (!context.conditions.motion) return;
    let played = false;
    const observer = new IntersectionObserver(entries => {
      if (played || !entries.some(e => e.isIntersecting)) return;
      played = true;
      observer.disconnect();
      context.add(() => {
        gsap.timeline({defaults:{ease:'power3.out'}})
          .from(art,{opacity:0,duration:.47})
          .from(object,{y:25,rotationZ:3,scale:.87,duration:.84},0)
          .from(object.children,{opacity:.35,y:13,duration:.48,stagger:.075,clearProps:'opacity,transform'},.12);
      });
    }, {threshold:.15});
    observer.observe(art);
    const events = new AbortController();
    if (context.conditions.pointer) {
      const toX = gsap.quickTo(art,'x',{duration:.65,ease:'power3.out'});
      const toY = gsap.quickTo(art,'y',{duration:.65,ease:'power3.out'});
      hero.addEventListener('pointermove', event => {
        if (!played || event.pointerType !== 'mouse') return;
        const r = hero.getBoundingClientRect();
        toX((event.clientX-r.left-r.width/2)/r.width*16);
        toY((event.clientY-r.top-r.height/2)/r.height*12);
      },{passive:true,signal:events.signal});
      hero.addEventListener('pointerleave',()=>{toX(0);toY(0);},{signal:events.signal});
    }
    return () => {observer.disconnect();events.abort();};
  });
}
