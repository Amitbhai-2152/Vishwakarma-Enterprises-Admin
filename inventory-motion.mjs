import './motion-system.mjs?v=32h1';
/* Presentation only. Changes no inventory state, API or numerical values. */
const pref=matchMedia('(prefers-reduced-motion: reduce)');
const workspace=document.getElementById('workspace');
const art=document.querySelector('.ve-stock-art');
const sculpture=document.querySelector('.ve-stock-sculpture');
if(/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(location.origin))document.querySelector('.ve-stock-home').href='workspace-preview.html';
let dispose=()=>{};
function init(){
  dispose();
  if(pref.matches||!window.gsap)return;
  const gsap=window.gsap,ctx=gsap.context(()=>{}),controller=new AbortController();
  let observer,started=false;
  const seen=new WeakSet();
  const reveal=elements=>ctx.add(()=>{const targets=elements.filter(el=>el.getClientRects().length&&!seen.has(el));targets.forEach(el=>seen.add(el));if(targets.length)gsap.fromTo(targets,{opacity:.82,y:14},{opacity:1,y:0,duration:.65,stagger:.065,ease:'power3.out',clearProps:'opacity,transform'});});
  function start(){
    if(workspace.hidden||started)return;
    started=true;
    document.body.classList.add('ve-stock-motion');
    ctx.add(()=>{
      const tl=gsap.timeline({defaults:{ease:'power3.out'}});
      tl.fromTo('.title h1',{y:24,opacity:.65},{y:0,opacity:1,duration:.75,clearProps:'opacity,transform'},0)
        .fromTo('.title p,.ve-stock-actions',{y:16,opacity:.75},{y:0,opacity:1,duration:.62,stagger:.07,clearProps:'opacity,transform'},.12)
        .fromTo('.ve-stock-plate',{opacity:.45,scale:.85},{opacity:1,scale:1,duration:.72,stagger:.075,clearProps:'opacity,scale'},.06);
      if(matchMedia('(hover:hover) and (pointer:fine)').matches){
        const rx=gsap.quickTo(sculpture,'rotationX',{duration:.65,ease:'power3.out'}),rz=gsap.quickTo(sculpture,'rotationZ',{duration:.65,ease:'power3.out'});
        const hero=art.closest('.title');
        hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();rx(24+(e.clientY-r.top-r.height/2)/r.height*14);rz(-12+(e.clientX-r.left-r.width/2)/r.width*9);},{signal:controller.signal});
        hero.addEventListener('pointerleave',()=>{rx(24);rz(-12);},{signal:controller.signal});
      }
    });
    reveal([...workspace.querySelectorAll('.metrics article')]);
    const panels=[...workspace.querySelectorAll('.mainGrid>.panel,.bottomGrid>.panel,.automation')];
    if('IntersectionObserver'in window){observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){reveal([e.target]);observer.unobserve(e.target)}},{threshold:.10});panels.forEach(p=>observer.observe(p));}else reveal(panels);
  }
  const state=new MutationObserver(start);state.observe(workspace,{attributes:true,attributeFilter:['hidden']});start();
  dispose=()=>{state.disconnect();observer?.disconnect();controller.abort();ctx.revert();document.body.classList.remove('ve-stock-motion');};
}
pref.addEventListener?.('change',init);
window.addEventListener('pagehide',()=>dispose());
window.addEventListener('pageshow',e=>{if(e.persisted)init();});
if(document.readyState==='complete')init();else window.addEventListener('load',init,{once:true});
