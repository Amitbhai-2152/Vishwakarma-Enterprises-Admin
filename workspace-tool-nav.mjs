import {mountAdminLanguage} from './admin-language.mjs';
import {groups,tools,dashboard,iconMarkup,previewDestination,sampleReviewContext} from './workspace-model.mjs';

/* Presentation-only navigation, derived from the same groups as Workspace Home. */
export function toolForPath(pathname){
 const path=String(pathname).replace(/^\//,'').replace(/\/$/,'').replace(/\.html$/,'');
 return tools.find(t=>t.path.slice(0,-5)===path)||null;
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function toolNavigationMarkup({hostname,pathname,search=''}){
 const current=toolForPath(pathname);
 const group=groups.find(g=>g.tools.some(t=>t.id===current?.id));
 if(!group||current.id===dashboard.id)return '';
 const sample=sampleReviewContext(hostname,pathname,search);
 const home=sample?'workspace-preview.html':'index.html';
 const siblings=group.tools.filter(t=>t.id!==current.id);
 const link=t=>'<a class="ve-tn-link" href="'+(sample?previewDestination(t.id,hostname):t.path)+'">'+iconMarkup(t.icon)+'<span>'+esc(t.name)+'</span></a>';
 return '<div class="ve-tn-inner"><div class="ve-tn-context"><a class="ve-tn-home" href="'+home+'">'+iconMarkup('home')+'<span>Workspace home</span></a><div class="ve-tn-location">'+iconMarkup(group.id)+'<div><span class="ve-tn-category">'+esc(group.name)+'</span><strong aria-current="page">'+esc(current.name)+'</strong></div></div></div><div class="ve-tn-links" aria-label="Other '+esc(group.name)+' tools">'+siblings.map(link).join('')+'</div></div>';
}

// Supersede the original header's management shortcuts, not workflow actions.
// Explicit route + label pairs limit this to the legacy navigation we audited.
const legacyLabels={
 dashboard:['dashboard','business dashboard'],
 orders:['orders'],payments:['payments'],inventory:['inventory'],offers:['offers'],
 costs:['purchase costs','purchase prices'],expenses:['expenses'],sales:['analytics','reports'],
 profit:['order profit'],controls:['controls','control center'],environment:['environment'],
 health:['system health']
};
export function isLegacyNavigation(href,label){
 if(typeof href!=='string')return false;
 const clean=href.replace(/\?sample=1$/,'');
 const name=String(label).trim().replace(/^←\s*|\s*↗$/g,'').toLowerCase();
 if(/^(?:\/|\/?index(?:\.html)?|\/?workspace-preview(?:\.html)?)$/.test(clean))
  return ['all tools','dashboard','workspace home'].includes(name);
 const target=toolForPath(clean);
 return !!target&&!!legacyLabels[target.id]?.includes(name);
}
export function mountToolNavigation(doc,loc){
 const markup=toolNavigationMarkup(loc);
 if(!markup||doc.querySelector('.ve-tool-nav')||doc.querySelector('#ve-workspace'))return;
 const header=doc.querySelector('body > header');
 if(!header)return;
 if(!doc.querySelector('link[href="workspace-tool-nav.css"]')){
  const style=doc.createElement('link');style.rel='stylesheet';style.href='workspace-tool-nav.css';doc.head.append(style);
 }
 const current=toolForPath(loc.pathname);
 const sample=sampleReviewContext(loc.hostname,loc.pathname,loc.search);
 const group=groups.find(g=>g.tools.some(t=>t.id===current.id));
 const nav=doc.createElement('nav');nav.className='ve-tool-nav';nav.setAttribute('aria-label',group.name+' navigation');nav.innerHTML=markup;
 header.after(nav);
 for(const link of header.querySelectorAll('a[href]')){
  const href=link.getAttribute('href');
  // Brand links on the former Control Center child pages now return to the workspace.
  // Other brand links and every identified action (e.g. GitHub Login) stay intact.
  if(['delivery','restrictions','environment'].includes(current.id)&&link.classList.contains('brand')&&toolForPath(href.replace(/\?sample=1$/,''))?.id==='controls'){
   link.setAttribute('href',sample?'workspace-preview.html':'index.html');
   link.setAttribute('aria-label','Vishwakarma Enterprises — workspace home');
   const subtitle=link.querySelector('small');if(subtitle)subtitle.textContent='Admin workspace';
   continue;
  }
  if(link.id||!isLegacyNavigation(href,link.textContent))continue;
  link.hidden=true;
  link.classList.add('ve-tn-superseded');
 }
}
if(typeof document!=='undefined'){
 const start=()=>{mountToolNavigation(document,location);mountAdminLanguage(document,window,location);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
 else start();
}
