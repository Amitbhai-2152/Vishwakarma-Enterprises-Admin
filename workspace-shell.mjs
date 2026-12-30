import {groups,tools,dashboard,byId,defaults,normalizeFavorites,searchTools,contextFor,previewAllowed,previewDestination,mountPreviewNavigation,sampleReviewContext,iconMarkup} from './workspace-model.mjs';

const root=document.querySelector('#ve-workspace');
const dashboardPage=document.body.dataset.workspacePage==='dashboard';
const dashboardReview=dashboardPage&&sampleReviewContext(location.hostname,'/financial-overview.html',location.search||'');
const preview=document.body.dataset.workspacePreview==='true'||dashboardReview;
const allowed=!preview||previewAllowed(location.hostname);
const $=id=>document.getElementById(id);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey='ve-workspace-favorites-v1';
let favorites=[...defaults],lastSearchFocus=null,lastMenuFocus=null,noticeTimer;
const glyph=t=>'<span aria-hidden="true" class="ve-glyph ve-tone-'+t.tone+'">'+iconMarkup(t.icon)+'</span>';
const route=(t,content,cls='')=>'<a class="'+cls+'" href="'+(preview?previewDestination(t.id,location.hostname):t.path)+'">'+content+'</a>';
const homeLink=content=>'<a class="ve-nav-link'+(dashboardPage?'':' ve-current')+'" href="'+(preview?'workspace-preview.html':'index.html')+'"'+(dashboardPage?'':' aria-current="page"')+'>'+content+'</a>';
function navMarkup(){
 return homeLink('<span class="ve-nav-icon" aria-hidden="true">'+iconMarkup('home')+'</span><span>Workspace home</span>')+
 (dashboardPage?'<a class="ve-nav-link ve-current" href="financial-overview.html" aria-current="page"><span class="ve-nav-icon" aria-hidden="true">'+iconMarkup('dashboard')+'</span><span>Smart Business Dashboard</span></a>':route(dashboard,'<span class="ve-nav-icon" aria-hidden="true">'+iconMarkup('dashboard')+'</span><span>Smart Business Dashboard</span>','ve-nav-link'))+
 groups.map((g,i)=>'<details class="ve-nav-group" '+(i<2?'open':'')+'><summary>'+'<i class="ve-group-icon" aria-hidden="true">'+iconMarkup(g.id)+'</i><b>'+esc(g.name)+'</b><span aria-hidden="true">'+iconMarkup('chevron')+'</span></summary><div>'+g.tools.map(t=>route(t,'<span class="ve-nav-icon" aria-hidden="true">'+iconMarkup(t.icon)+'</span><span>'+esc(t.name)+'</span>','ve-nav-link')).join('')+'</div></details>').join('');
}
function card(t){return '<article class="ve-tool-card">'+route(t,glyph(t)+'<span class="ve-tool-copy"><strong>'+esc(t.name)+'</strong><small>'+esc(t.description)+'</small></span><span class="ve-arrow" aria-hidden="true">'+iconMarkup('arrow')+'</span>','ve-tool-link')+'<button type="button" class="ve-pin" data-ve-pin="'+t.id+'" aria-label="Pin '+esc(t.name)+'" aria-pressed="'+favorites.includes(t.id)+'" title="Pin or unpin '+esc(t.name)+'"><span aria-hidden="true">'+iconMarkup('star')+'</span></button></article>'}
function renderPins(){
 const host=$('ve-pinned');
 host.innerHTML=favorites.length?favorites.map(id=>card(byId(id))).join(''):'<p class="ve-empty">Pin any tool with its star to keep it here.</p>';
 // Synchronize all instances without regenerating the directory or losing focus.
 root.querySelectorAll('[data-ve-pin]').forEach(btn=>{const yes=favorites.includes(btn.dataset.vePin);btn.setAttribute('aria-pressed',String(yes));});
}
function readPins(){if(preview)return;try{const raw=localStorage.getItem(storageKey);if(raw!==null)favorites=normalizeFavorites(JSON.parse(raw))}catch{/* optional local preferences */}}
function writePins(){if(preview)return;try{localStorage.setItem(storageKey,JSON.stringify(favorites))}catch{/* no functional dependence on storage */}}
function announce(message){clearTimeout(noticeTimer);$('ve-live').textContent=message;noticeTimer=setTimeout(()=>{$('ve-live').textContent=''},4200)}
function togglePin(id,button){
 if(!byId(id))return;
 const pinned=favorites.includes(id);
 if(!pinned&&favorites.length>=6){announce('You can pin up to six tools. Unpin one first.');return}
 const wasPinned=button.closest('#ve-pinned')!==null;
 favorites=pinned?favorites.filter(value=>value!==id):[...favorites,id];
 writePins();renderPins();
 announce(byId(id).name+(pinned?' unpinned.':' pinned.'));
 if(wasPinned){const next=[...$('ve-directory').querySelectorAll('[data-ve-pin]')].find(b=>b.dataset.vePin===id)||$('ve-dashboard-pin');next?.focus()}
}
function renderSearch(){
 const value=$('ve-search-input').value.slice(0,120),matches=searchTools(value);
 $('ve-search-count').textContent=matches.length+' '+(matches.length===1?'tool':'tools')+' found';
 $('ve-search-results').innerHTML=matches.length?matches.map(t=>route(t,glyph(t)+'<span><strong>'+esc(t.name)+'</strong><small>'+esc(t.group)+' · '+esc(t.description)+'</small></span><span class="ve-arrow" aria-hidden="true">'+iconMarkup('arrow')+'</span>','ve-search-row')).join(''):'<p class="ve-empty">No matching tools. Try orders, stock or payments.</p>';
}
function openSearch(){lastSearchFocus=document.activeElement?.closest('#ve-mobile-menu')?root.querySelector('.ve-search-trigger'):document.activeElement;$('ve-search-dialog').showModal();$('ve-search-input').value='';renderSearch();$('ve-search-input').focus()}
function closeSearch(){$('ve-search-dialog').close()}
function openMenu(){lastMenuFocus=document.activeElement;$('ve-mobile-menu').showModal();$('ve-close-menu').focus()}
function closeMenu(){$('ve-mobile-menu').close()}
function shell(){
 const requested=preview?byId(new URLSearchParams(location.search||'').get('tool')):null;
 const restricted=requested&&previewDestination(requested.id,location.hostname)==='workspace-preview.html?tool='+requested.id;
 const heading=restricted?esc(requested.name):preview?'Workspace design preview':'Business workspace';
 $('ve-environment').textContent=preview?'Review only':contextFor(location.hostname);
 $('ve-main').innerHTML='<section class="ve-hero"><div class="ve-hero-content"><p class="ve-kicker">Vishwakarma Enterprises</p><h1>'+heading+'</h1><p>'+ (restricted?'This tool needs the hosted review or authenticated admin workspace.':'Manage your shop, customers and website from one place.') +'</p><div class="ve-hero-actions">'+route(dashboard,'Open business dashboard <span aria-hidden="true">'+iconMarkup('arrow')+'</span>','ve-primary')+'<button type="button" class="ve-secondary" data-ve-search>Find a tool <span aria-hidden="true">'+iconMarkup('search')+'</span></button></div></div><div class="ve-hero-side"><div class="ve-date"><span aria-hidden="true">'+iconMarkup('clock')+'</span><span id="ve-date"></span></div><div class="ve-hero-summary"><span class="ve-summary-icon" aria-hidden="true">'+iconMarkup('dashboard')+'</span><div><strong>Sales, payments & stock</strong><small>Open your dashboard for verified business figures.</small></div></div>'+route(byId('billing'),'Shop Price Code <span aria-hidden="true">'+iconMarkup('arrow')+'</span>','ve-hero-shortcut')+'</div></section>'+
 (preview?'<p class="ve-preview-note">Design preview only. Sample tools use fictional records. Manage Products, Discounts &amp; Offers and Connection Setup open their original authenticated pages. Shop Price Code opens its existing production-only access screen. <a href="admin-login.html?return=index.html">Sign in to the full admin workspace</a>.</p>':'')+
 '<section class="ve-section"><div class="ve-section-heading"><div><h2>Your pinned tools</h2><p>Star up to six tools for faster access.</p></div><a class="ve-text-link" href="#ve-directory">All tools ↓</a></div><div id="ve-pinned" class="ve-tool-grid"></div></section>'+
 '<section class="ve-section" id="ve-directory"><div class="ve-section-heading"><div><h2>All management tools</h2><p>Find everything by business function.</p></div><button type="button" class="ve-outline" data-ve-search>Search tools</button></div><div class="ve-dashboard-row">'+card(dashboard)+'</div>'+groups.map(g=>'<section class="ve-group" aria-label="'+esc(g.name)+'"><h3>'+iconMarkup(g.id)+'<span>'+esc(g.name)+'</span></h3><div class="ve-tool-grid">'+g.tools.map(card).join('')+'</div></section>').join('')+'</section>'+
 '<footer class="ve-footer"><span>Vishwakarma Enterprises · Private management workspace</span><span>Billing, publishing and configuration remain protected in their own tools.</span></footer>';
 $('ve-side-nav').innerHTML=navMarkup();$('ve-drawer-nav').innerHTML=navMarkup();
 $('ve-date').textContent=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date());
 const dashboardPin=$('ve-directory').querySelector('[data-ve-pin="dashboard"]');if(dashboardPin)dashboardPin.id='ve-dashboard-pin';
 renderPins();
}
function mount(){
 // Repair old bookmarked review-placeholder links without changing the editor.
 if(preview&&!dashboardPage&&contextFor(location.hostname)==='Review preview'){
  const oldTool=byId(new URLSearchParams(location.search||'').get('tool'));
  if(oldTool){location.replace(previewDestination(oldTool.id,location.hostname));return;}
 }
 if(!allowed){root.replaceChildren();const p=document.createElement('p');p.className='ve-unavailable';p.textContent='The design preview is only available on a review deployment.';root.append(p);return}
 if(dashboardPage){
  $('ve-environment').textContent=contextFor(location.hostname);
  root.querySelectorAll('a[href="index.html"],a[href="/index.html"],a[href="/index"],a[href="/"]').forEach(link=>link.setAttribute('href',dashboardReview?'workspace-preview.html':'index.html'));
  $('ve-side-nav').innerHTML=navMarkup();$('ve-drawer-nav').innerHTML=navMarkup();
 }else{readPins();shell();$('ve-fallback')?.remove();if(!preview)root.querySelectorAll('a[href="/"]').forEach(link=>link.setAttribute('href','index.html'))}
 if(preview)mountPreviewNavigation(root,location.hostname);
 root.addEventListener('click',event=>{
  const btn=event.target.closest('button');if(!btn)return;
  if(btn.hasAttribute('data-ve-search')){if($('ve-mobile-menu').open)closeMenu();openSearch();return}
  if(btn.hasAttribute('data-ve-menu')){openMenu();return}
  if(btn.hasAttribute('data-ve-close-menu')){closeMenu();return}
  if(btn.hasAttribute('data-ve-close-search')){closeSearch();return}
  const pin=btn.dataset.vePin;if(pin&&!dashboardPage){togglePin(pin,btn);return}
  if(preview&&(btn.dataset.veRoute||btn.hasAttribute('data-ve-home'))){
   const destination=btn.hasAttribute('data-ve-home')?'workspace-preview.html':previewDestination(btn.dataset.veRoute,location.hostname);
   if(destination)location.assign(destination);
  }
 });
 $('ve-search-input').addEventListener('input',renderSearch);
 $('ve-search-dialog').addEventListener('close',()=>{if(lastSearchFocus?.isConnected)lastSearchFocus.focus()});
 $('ve-mobile-menu').addEventListener('close',()=>{if(!$('ve-search-dialog').open&&lastMenuFocus?.isConnected)lastMenuFocus.focus()});
 for(const dialog of [$('ve-search-dialog'),$('ve-mobile-menu')])dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'||document.documentElement.classList.contains('ve-auth-pending'))return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!$('ve-search-dialog').open){event.preventDefault();if($('ve-mobile-menu').open)closeMenu();openSearch()}
 });
 window.matchMedia?.('(min-width: 960px)').addEventListener?.('change',e=>{if(e.matches&&$('ve-mobile-menu').open)closeMenu()});
}
if(root)mount();
