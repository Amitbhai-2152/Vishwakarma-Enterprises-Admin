import assert from 'node:assert/strict';
import fs from 'node:fs';
import {hindiLabels,translateLabel} from '../admin-language-dictionary.mjs';
import {staticUI} from '../admin-language-static.mjs';
import {presentationLabel,validLanguage} from '../admin-language.mjs';
import {groups,tools,searchTools} from '../workspace-model.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.equal(Object.keys(staticUI).length,23);
assert(Object.keys(hindiLabels).length>850);
for(const t of tools){assert(staticUI[t.path.replace('.html','')],t.path);assert.notEqual(translateLabel(t.name),t.name);assert.notEqual(translateLabel(t.description),t.description)}
for(const g of groups)assert.notEqual(translateLabel(g.name),g.name);
assert.equal(translateLabel(' Orders ','hi'),' ऑर्डर ');
assert.equal(translateLabel('Orders','en'),'Orders');
assert.equal(translateLabel('₹1,250.00'),'₹1,250.00');
assert.equal(translateLabel('VE-000012'),'VE-000012');
assert.equal(translateLabel('Example Customer'),'Example Customer');
assert.equal(presentationLabel('Other Daily operations tools','hi'),'रोज़ के काम के अन्य टूल');
assert.equal(presentationLabel('3 tools found','hi'),'3 टूल मिले');
assert.equal(presentationLabel('1 tool found','hi'),'1 टूल मिला');
for(const [page,english,hindi] of [['finance.html','Order profit','ऑर्डर का मुनाफ़ा'],['expenses.html','Business expenses','व्यवसाय के खर्च']]){
 const heading=read(page).match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1];
 assert.equal(heading,english);assert.equal(translateLabel(heading,'hi'),hindi);
}
assert.equal(presentationLabel('Pin Orders','hi'),'पिन करें: ऑर्डर');
assert.equal(validLanguage('evil'),'en');
assert(searchTools('उत्पाद प्रबंधन').some(t=>t.id==='products'));
assert(searchTools('बिक्री रिपोर्ट').some(t=>t.id==='sales'));
assert(staticUI.products.empty.includes('productsGrid'));
assert(staticUI.orders.empty.includes('list'));
assert.match(read('admin-language.mjs'),/#history/);
assert.match(read('workspace-tool-nav.mjs'),/mountAdminLanguage\(document,window,location\)/);
const script=read('admin-language.mjs');
assert.doesNotMatch(script,/\b(fetch|XMLHttpRequest|sendBeacon|setInterval)\b/);
assert.doesNotMatch(script,/\.value\s*=/);
assert.match(script,/sessionStorage:win\.localStorage/);
assert.match(script,/addEventListener\('pageshow'[,][\s\S]*?if\(!event.persisted\)return;[\s\S]*?synchronize\(storage\(\).getItem\(preferenceKey\)\)/);
assert.match(script,/n\.nodeValue!==t\.last/);
assert.match(script,/!element\.hasAttribute\('value'\)/);
assert.match(read('admin-language.css'),/prefers-reduced-motion/);
assert.match(read('admin-language.css'),/@media print/);
console.log('PASS: 23 pages, 850+ exact Hindi UI strings, all canonical category/tool names, bilingual search, safe interpolation, no service requests or form value writes, protected dynamic record slots.');

// Exercise preference restoration after a same-tab back/forward cache restore.
const {mountAdminLanguage}=await import('../admin-language.mjs');
function mockLanguage(sample=false){
 const saved=new Map(),session=new Map(),events={},buttonEvents={};
 const span={textContent:''};
 const toggle={setAttribute(){},querySelector(){return span},addEventListener(k,v){buttonEvents[k]=v}};
 const nav={append(){}};
 const body={closest(){return null},querySelectorAll(){return []},getAttribute(){return null},tagName:'BODY'};
 const doc={body,head:{append(){}},documentElement:{lang:'en',dataset:{}},
  querySelector(s){return s==='.ve-tool-nav .ve-tn-context'?nav:null},
  createElement(t){return t==='button'?toggle:{}},
  createTreeWalker(){return {nextNode(){return null}}}
 };
 const storage=value=>({getItem:k=>value.get(k)??null,setItem:(k,v)=>value.set(k,v)});
 const win={localStorage:storage(saved),sessionStorage:storage(session),addEventListener(k,v){events[k]=v}};
 mountAdminLanguage(doc,win,{hostname:'deploy-preview-44--leafy-panda-558fad.netlify.app',pathname:'/orders.html',search:sample?'?sample=1':''});
 const name=sample?'ve-admin-language-sample-v1':'ve-admin-language-v1';
 const chosen=sample?session:saved;
 assert.equal(doc.documentElement.lang,'en');
 buttonEvents.click();assert.equal(chosen.get(name),'hi');assert.equal(doc.documentElement.lang,'hi');
 chosen.set(name,'en');events.pageshow({persisted:false});assert.equal(doc.documentElement.lang,'hi');
 events.pageshow({persisted:true});assert.equal(doc.documentElement.lang,'en');
 assert.equal((sample?saved:session).size,0);
}
mockLanguage();mockLanguage(true);
console.log('PASS: regular and sample language preferences resynchronize on back/forward cache restoration with independent storage.');
