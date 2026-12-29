// Presentation only: never reads payment/order data, submits actions or requests a service.
import {previewAllowed} from './workspace-model.mjs';
const body=document.body;
const preview=previewAllowed(location.hostname);
if(preview){
  for(const link of document.querySelectorAll('.ve-ops-home')) link.setAttribute('href','workspace-preview.html');
}
const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
const animations=new Set();
function animate(nodes,options={}){
  const items=Array.from(nodes).filter(node=>node.getClientRects().length);
  if(preference.matches||!window.gsap||!items.length)return;
  const tween=window.gsap.fromTo(items,{opacity:.76,y:8},{opacity:1,y:0,duration:.46,stagger:.045,ease:'power3.out',overwrite:'auto',clearProps:'opacity,transform',...options,onComplete(){animations.delete(tween)}});
  animations.add(tween);
}
preference.addEventListener?.('change',()=>{
  if(!preference.matches)return;
  for(const tween of animations){tween.progress(1);tween.kill()}
  animations.clear();
});
function start(){
  if(preference.matches||!window.gsap)return;
  body.classList.add('ops-gsap');
  animate(document.querySelectorAll('.ve-ops-nav .brand,.ve-ops-nav nav,.hero > div,.hero > button,.heading > div,.heading > button'),{duration:.52,stagger:.035});
  // Orders already has specialist FLIP and status choreography: avoid double animations.
  if(!body.classList.contains('ve-payments'))return;
  const workspace=document.getElementById('workspace');
  const list=document.getElementById('list');
  const dialog=document.getElementById('detail');
  let first=true;
  function reveal(){
    if(workspace.hidden)return;
    if(first){
      first=false;
      animate(workspace.querySelectorAll('.metrics > article,.workspace > .panel'),{duration:.48,stagger:.045});
    }
  }
  new MutationObserver(reveal).observe(workspace,{attributes:true,attributeFilter:['hidden']});
  reveal();
  new MutationObserver(()=>{
    if(!workspace.hidden)animate(Array.from(list.children).slice(0,6),{duration:.29,stagger:.025});
  }).observe(list,{childList:true});
  new MutationObserver(()=>{
    if(dialog.open)animate([dialog],{duration:.32,stagger:0});
  }).observe(dialog,{attributes:true,attributeFilter:['open']});
}
if(document.readyState==='complete')start();
else window.addEventListener('load',start,{once:true});
