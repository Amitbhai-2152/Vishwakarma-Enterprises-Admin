/* Phase 33A — original, consistent 24-unit line icons. Fixed trusted markup, no requests. */
const paths=Object.freeze({
 home:'M3 10 12 3l9 7v10H4V10 M9 20v-7h6v7',
 dashboard:'M3 3h8v8H3z M15 3h6v5h-6z M3 15h8v6H3z M15 12h6v9h-6z',
 orders:'M7 4H5v17h14V4h-2 M9 3h6v4H9z M8 11h8 M8 15h8 M8 18h5',
 payments:'M3 6h18v14H3z M3 10h18 M15 15h3 M6 15h4 M7 6V3h10v3',
 billing:'M9 3h6v5H9z M5 11h14v10H5z M8 15h1m3 0h1m3 0h1 M8 18h1m3 0h1m3 0h1',
 complaints:'M3 4h18v12H10l-6 5v-5H3z M8 9h8 M8 12h5',
 notifications:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
 customers:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-3a7 7 0 0 1 14 0v3 M16 4a4 4 0 0 1 0 8 M19 14c2 1 3 3 3 5v2',
 products:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',
 inventory:'M3 8 12 3l9 5v12H3z M3 8h18 M7 12h10 M7 16h10',
 costs:'M6 3h12l3 5v13H3V8z M3 8h18 M8 12h8 M9 12c4 0 4 4 0 4l5 3 M8 14h8',
 offers:'M3 3h9l9 9-9 9-9-9z M7 7h.1 M9 15l6-6 M9 10h.1 M15 14h.1',
 sales:'M3 3v18h18 M7 16v-4 M12 16V8 M17 16V5',
 profit:'M3 18 9 12l4 4 8-10 M15 6h6v6 M3 21h18',
 expenses:'M5 3h14v18l-4-2-3 2-3-2-4 2z M8 8h8 M8 12h8 M8 15h4',
 controls:'M3 5h18 M3 12h18 M3 19h18 M8 3v4 M16 10v4 M10 17v4',
 delivery:'M2 5h13v13H2z M15 10h4l3 4v4h-7 M5 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0 M17 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
 restrictions:'M12 3 3 7v5c0 5 5 8 9 10 4-2 9-5 9-10V7z M8 12h8',
 health:'M3 12h4l3-6 4 12 3-6h4 M3 4h18v16H3z',
 monitoring:'M3 4h18v13H3z M8 21h8 M12 17v4 M6 12l3-3 3 4 5-6',
 backup:'M4 6c0-2 4-3 8-3s8 1 8 3-4 3-8 3-8-1-8-3z M4 6v12c0 2 4 3 8 3s8-1 8-3V6 M4 12c0 2 4 3 8 3 M15 13l3 3 4-4',
 environment:'M12 3 3 8l9 5 9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
 setup:'M10 3h4l1 4 4 1 2 4-2 4-4 1-1 4h-4l-1-4-4-1-2-4 2-4 4-1z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
 daily:'M4 5h16v16H4z M4 9h16 M8 3v4 M16 3v4 M8 14l3 3 5-5',
 finance:'M3 9l9-6 9 6z M5 10v8 M10 10v8 M14 10v8 M19 10v8 M3 21h18',
 website:'M3 4h18v16H3z M3 9h18 M6 6.5h.1 M9 6.5h.1',
 system:'M5 4h14v6H5z M5 14h14v6H5z M8 7h.1 M8 17h.1 M12 7h4 M12 17h4',
 search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
 menu:'M4 6h16 M4 12h16 M4 18h16',
 close:'M6 6l12 12 M18 6 6 18',
 arrow:'M6 18 18 6 M8 6h10v10',
 chevron:'m6 9 6 6 6-6',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
 star:'m12 3 2.7 5.7 6.3.8-4.6 4.5 1.1 6.3L12 17.4l-5.5 2.9 1.1-6.3L3 9.5l6.3-.8z',
 experience:'M12 21s-9-5-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 11-9 11'
});
export const iconKeys=Object.freeze(Object.keys(paths));
export function iconMarkup(key){
 const path=Object.hasOwn(paths,key)?paths[key]:null;
 return path?'<svg class="ve-line-icon" data-ve-icon="'+key+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>':'';
}
const routes=Object.freeze({'index':'home','workspace-preview':'home','financial-overview':'dashboard','orders':'orders','payments':'payments','staff-price-code':'billing','complaints':'complaints','customers':'customers','notifications':'notifications','products':'products','inventory':'inventory','costs':'costs','offers':'offers','sales':'sales','finance':'profit','expenses':'expenses','control-center':'controls','delivery-manager':'delivery','restriction-manager':'restrictions','system-health':'health','monitoring':'monitoring','backup-center':'backup','environment-manager':'environment','setup':'setup'});
const sections=Object.freeze({'#catalogue':'products','#ordering':'delivery','#experience':'experience','#restrictions':'restrictions','#history':'clock','#stock-list':'inventory','#inboxPanel':'orders','#recovery-guide':'backup'});
export function routeIcon(href){
 if(typeof href!=='string')return '';
 if(Object.hasOwn(sections,href))return sections[href];
 href=href.replace(/\?sample=1$/,'');
 const match=href.match(/^\/?([a-z-]+)(?:\.html)?$/);
 return match&&Object.hasOwn(routes,match[1])?routes[match[1]]:'';
}
function put(node,key,replace=false){
 if(!node||!key||node.querySelector('.ve-line-icon'))return;
 if(replace)node.innerHTML=iconMarkup(key);
 else{node.insertAdjacentHTML('afterbegin',iconMarkup(key));node.classList.add('ve-icon-link');}
}
// Only explicit navigation surfaces; leave business controls and all handlers untouched.
export function mountNavigationIcons(doc=document){
 const body=doc.body;
 if(!body?.matches('.ve-operations,.ve-inventory,.ve-finance-studio,.ve-management,.ve-maintenance,[data-workspace-page],[data-workspace-preview]')&&!doc.querySelector('#ve-workspace'))return;
 for(const link of doc.querySelectorAll('body:not(:has(#ve-workspace)) > header a[href],body:not(:has(#ve-workspace)) .section-nav a[href]')){
  if(link.classList.contains('brand')||link.querySelector('img,svg'))continue;
  put(link,routeIcon(link.getAttribute('href')));
 }
 for(const btn of doc.querySelectorAll('.ve-bottom > a,.ve-bottom > button')){
  const key=btn.dataset.veRoute||(btn.hasAttribute('data-ve-home')?'home':btn.hasAttribute('data-ve-menu')?'menu':routeIcon(btn.getAttribute('href')));
  put(btn.querySelector('span[aria-hidden]'),key,true);
 }
 for(const [selector,key] of [['.ve-menu-btn','menu'],['.ve-search-trigger span[aria-hidden]','search'],['[data-ve-close-menu]','close'],['[data-ve-close-search]','close']]){
  for(const n of doc.querySelectorAll(selector))put(n,key,true);
 }
 for(const link of doc.querySelectorAll('.ve-report .quick a')){
  const icon=link.querySelector('.quick-icon');if(icon)icon.setAttribute('aria-hidden','true');
  put(icon,routeIcon(link.getAttribute('href')),true);
 }
 const metrics=doc.querySelectorAll('.ve-report .metric-icon');
 ['sales','payments','clock','profit'].forEach((key,i)=>put(metrics[i],key,true));
}
