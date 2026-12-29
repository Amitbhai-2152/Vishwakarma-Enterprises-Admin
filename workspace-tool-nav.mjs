import {groups,tools,dashboard,iconMarkup,previewDestination,sampleReviewContext} from './workspace-model.mjs';

/* Shared, presentation-only navigation. Does not intercept business controls,
   read records, change authentication, or send service requests. */
export function toolForPath(pathname){
 const path=String(pathname).replace(/^\//,'').replace(/\/$/,'').replace(/\.html$/,'');
 return tools.find(t=>t.path.slice(0,-5)===path)||null;
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function toolNavigationMarkup({hostname,pathname,search=''}){
 const current=toolForPath(pathname);
 if(!current||current.id===dashboard.id)return '';
 const sample=sampleReviewContext(hostname,pathname,search);
 const dest=t=>sample?previewDestination(t.id,hostname):t.path;
 const link=t=>'<a class="ve-tn-link" href="'+dest(t)+'"'+(t.id===current.id?' aria-current="page"':'')+'>'+iconMarkup(t.icon)+'<span>'+esc(t.name)+'</span></a>';
 const heading=g=>'<h3>'+iconMarkup(g.id)+'<span>'+esc(g.name)+'</span></h3>';
 const allGroups=groups.map(g=>'<section class="ve-tn-section">'+heading(g)+g.tools.map(link).join('')+'</section>').join('');
 const groupMenu=g=>'<details class="ve-tn-group"><summary>'+iconMarkup(g.id)+'<span>'+esc(g.name)+'</span>'+iconMarkup('chevron')+'</summary><div class="ve-tn-dropdown">'+g.tools.map(link).join('')+'</div></details>';
 return '<div class="ve-tn-inner"><details class="ve-tn-all"><summary>'+iconMarkup('menu')+'<span>All tools</span>'+iconMarkup('chevron')+'</summary><div class="ve-tn-panel"><div class="ve-tn-panel-title"><strong>Management tools</strong><span>Current: '+esc(current.name)+'</span></div><div class="ve-tn-grid"><section class="ve-tn-section ve-tn-overview"><h3>Overview</h3><a class="ve-tn-link" href="'+(sample?'workspace-preview.html':'index.html')+'">'+iconMarkup('home')+'<span>Workspace home</span></a>'+link(dashboard)+'</section>'+allGroups+'</div></div></details><a class="ve-tn-dashboard" href="'+dest(dashboard)+'">'+iconMarkup('dashboard')+'<span>Dashboard</span></a><div class="ve-tn-groups">'+groups.map(groupMenu).join('')+'</div><span class="ve-tn-current" title="'+esc(current.name)+'">'+iconMarkup(current.icon)+'<span>'+esc(current.name)+'</span></span></div>';
}
export function mountToolNavigation(doc,loc){
 const markup=toolNavigationMarkup(loc);
 if(!markup||doc.querySelector('.ve-tool-nav')||doc.querySelector('#ve-workspace'))return;
 const header=doc.querySelector('body > header');
 if(!header)return;
 if(!doc.querySelector('link[href="workspace-tool-nav.css"]')){
  const style=doc.createElement('link');style.rel='stylesheet';style.href='workspace-tool-nav.css';doc.head.append(style);
 }
 const nav=doc.createElement('nav');nav.className='ve-tool-nav';nav.setAttribute('aria-label','All management tools');nav.innerHTML=markup;
 header.after(nav);
 // Older page headers used "All tools" or "Dashboard" for the workspace-home
 // link. Keep the destination and icons, but avoid two misleading same labels.
 for(const link of header.querySelectorAll('a[href]')){
  if(!/^(?:\/|\/?index(?:\.html)?|\/?workspace-preview(?:\.html)?)$/.test(link.getAttribute('href')))continue;
  const old=/^(?:←\s*)?(?:All tools|Dashboard)$/i;
  if(!old.test(link.textContent.trim()))continue;
  const textNode=[...link.childNodes].find(n=>n.nodeType===3&&old.test(n.textContent.trim()));
  const textSpan=[...link.querySelectorAll('span')].find(n=>!n.children.length&&old.test(n.textContent.trim()));
  if(textNode)textNode.textContent='Workspace home';
  else if(textSpan)textSpan.textContent='Workspace home';
 }

 const details=[...nav.querySelectorAll('details')];
 const close=except=>details.forEach(d=>{if(d!==except)d.open=false});
 for(const d of details)d.addEventListener('toggle',()=>{if(d.open)close(d)});
 doc.addEventListener('click',event=>{if(!nav.contains(event.target))close()});
 doc.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const open=details.find(d=>d.open);
  if(open){close();open.querySelector('summary')?.focus();}
 });
}
if(typeof document!=='undefined'){
 const start=()=>mountToolNavigation(document,location);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
 else start();
}
