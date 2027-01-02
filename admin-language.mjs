import {renderMarkedUI} from './admin-language-dynamic.mjs';
import {translateLabel} from './admin-language-dictionary.mjs';
import {staticUI} from './admin-language-static.mjs';
import {sampleReviewContext} from './workspace-model.mjs';

const key='ve-admin-language-v1',sampleKey='ve-admin-language-sample-v1';
const attributes=['placeholder','aria-label','title'];
const excluded='script,style,template,svg,code,kbd,pre,[contenteditable],[data-ve-ui-text],tbody,#list,#history,#details,#productsGrid,#specificationsPanel,#toast,.ve-language-toggle';
const workspaceDynamic='#ve-side-nav,#ve-drawer-nav,#ve-search-results,#ve-search-count,#ve-live';
const normalize=s=>String(s).trim().replace(/\s+/g,' ');
export const validLanguage=value=>value==='hi'?'hi':'en';
export function presentationLabel(value,lang){
 if(lang!=='hi')return value;
 const direct=translateLabel(value,lang);
 if(direct!==value)return direct;
 const normalized=normalize(value);
 for(const [pattern,prefix,suffix] of [
 [/^Other (.+) tools$/,'',' के अन्य टूल'],[/^(.+) navigation$/,'',' नेविगेशन'],
 [/^Pin or unpin (.+)$/,'पिन करें या हटाएँ: ',''],[/^Pin (.+)$/,'पिन करें: ','']
 ]){
  const match=normalized.match(pattern);
  if(match&&translateLabel(match[1],lang)!==match[1])return prefix+translateLabel(match[1],lang)+suffix;
 }
 const found=normalized.match(/^(\d+) tools? found$/);
 if(found)return found[1]+(found[1]==='1'?' टूल मिला':' टूल मिले');
 const pinned=normalized.match(/^(.+) (unpinned|pinned)\.$/);
 if(pinned&&translateLabel(pinned[1],lang)!==pinned[1])return translateLabel(pinned[1],lang)+(pinned[2]==='pinned'?' पिन किया गया।':' पिन हटाया गया।');
 const parts=normalized.split(' · ');
 if(parts.length===2&&parts.every(p=>translateLabel(p,lang)!==p))return parts.map(p=>translateLabel(p,lang)).join(' · ');
 return value;
}

export function mountAdminLanguage(doc=document,win=window,loc=location){
 const page=String(loc.pathname).replace(/^\//,'').replace(/\/$/,'').replace(/\.html$/,'')||'index';
 const manifest=staticUI[page];
 if(!manifest||doc.querySelector('.ve-language-toggle'))return;
 const workspace=doc.querySelector('#ve-workspace');
 const nav=doc.querySelector('.ve-tool-nav .ve-tn-context');
 const host=workspace?.querySelector('.ve-top-actions')||nav;
 if(!host)return;
 const sample=sampleReviewContext(loc.hostname,loc.pathname,loc.search);
 // Only a language choice is stored. Isolate fictional sample sessions from real admin preferences.
 const preferenceKey=sample?sampleKey:key;
 const storage=()=>sample?win.sessionStorage:win.localStorage;
 let lang='en';
 try{lang=validLanguage(storage().getItem(preferenceKey));}catch{}
 const style=doc.createElement('link');style.rel='stylesheet';style.href='admin-language.css';doc.head.append(style);
 const toggle=doc.createElement('button');
 toggle.type='button';toggle.className='ve-language-toggle';
 toggle.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2v3M12 22l5-11 5 11M14 18h6"/></svg><span></span>';
 host.append(toggle);
 const original=new Set(manifest.labels),blocked=new Set(manifest.empty);
 const dynamic=workspace?[...workspace.querySelectorAll(workspaceDynamic),...(page==='index'||page==='workspace-preview'?[workspace.querySelector('#ve-main')].filter(Boolean):[])]:page==='control-center'?[...doc.querySelectorAll('#orderSwitches,#experienceSwitches')]:[];
 const translations=new Map(),attrTranslations=new Map();
 const insideDynamic=element=>dynamic.some(region=>region===element||region.contains(element))||!!element.closest('.ve-tool-nav');
 function eligible(element){
  if(!element||element.closest(excluded))return false;
  if(element.tagName==='OPTION'&&!element.hasAttribute('value'))return false;
  if(insideDynamic(element))return true;
  for(let p=element;p&&p!==doc.body;p=p.parentElement)if(blocked.has(p.id))return false;
  return true;
 }
 function allowed(element,value){return eligible(element)&&(insideDynamic(element)||original.has(normalize(value)))}
 function collect(scope){
  if(!scope)return;
  const walk=doc.createTreeWalker(scope,4);
  for(let n=walk.nextNode();n;n=walk.nextNode()){
   if(translations.has(n)&&translations.get(n).last!==n.nodeValue)translations.delete(n);
   if(translations.has(n)||n.parentElement?.closest('textarea')||!allowed(n.parentElement,n.nodeValue))continue;
   const translated=presentationLabel(n.nodeValue,'hi');
   if(translated!==n.nodeValue)translations.set(n,{en:n.nodeValue,hi:translated,last:n.nodeValue});
  }
  for(const element of [scope,...scope.querySelectorAll('[placeholder],[aria-label],[title]')]){
   if(!eligible(element))continue;
   for(const name of attributes){
    const value=element.getAttribute(name);
    if(!value||!allowed(element,value))continue;
    const hi=presentationLabel(value,'hi');if(hi===value)continue;
    let fields=attrTranslations.get(element);if(!fields){fields=new Map();attrTranslations.set(element,fields)}
    if(!fields.has(name))fields.set(name,{en:value,hi,last:value});
   }
  }
 }
 function render(){
  for(const [n,t] of translations){
   if(!n.isConnected||n.nodeValue!==t.last){translations.delete(n);continue;}
   if(n.nodeValue!==t[lang])n.nodeValue=t[lang];t.last=t[lang];
  }
  for(const [element,fields] of attrTranslations){
   if(!element.isConnected){attrTranslations.delete(element);continue;}
   for(const [name,t] of fields){
    if(element.getAttribute(name)!==t.last){fields.delete(name);continue;}
    if(element.getAttribute(name)!==t[lang])element.setAttribute(name,t[lang]);t.last=t[lang];
   }
  }
  doc.documentElement.lang=lang;
  renderMarkedUI(doc,lang);
  doc.documentElement.dataset.veLanguage=lang;
  const name=lang==='hi'?'Switch to English':'हिंदी में बदलें';
  toggle.setAttribute('aria-label',name);toggle.title=name;
  toggle.querySelector('span').textContent=lang==='hi'?'EN':'हिंदी';
 }
 const observer=typeof win.MutationObserver==='function'&&dynamic.length?new win.MutationObserver(()=>{
  observer.disconnect();dynamic.forEach(collect);render();watch();
 }):null;
 function watch(){if(observer)dynamic.forEach(region=>observer.observe(region,{childList:true,subtree:true,characterData:true}));}
 collect(doc.body);render();watch();
 toggle.addEventListener('click',()=>{
  observer?.disconnect();
  lang=lang==='hi'?'en':'hi';
  try{storage().setItem(preferenceKey,lang);}catch{}
  // Only workspace navigation/search regions are dynamic; private records are not observed.
  dynamic.forEach(collect);render();watch();
 });
 function synchronize(next){
  observer?.disconnect();lang=validLanguage(next);dynamic.forEach(collect);render();watch();
 }
 win.addEventListener('storage',event=>{
  if(sample||event.key!==key)return;
  synchronize(event.newValue);
 });
 // Back/forward cache can restore an older language in the same tab; storage
 // events do not reliably reach a frozen document. Never reset on storage denial.
 win.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  try{synchronize(storage().getItem(preferenceKey));}catch{}
 });
}
