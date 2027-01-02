import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const base=fileURLToPath(new URL('../',import.meta.url));
if (!process.env.VE_DRAFT_TEST_CASE) {for(const scenario of ['clean','local','delay','prod-locked','prod-active-locked','prod-unlocked','preview']){const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,VE_DRAFT_TEST_CASE:scenario},stdio:'inherit'});assert.equal(result.status,0);}process.exit(0);}
const localCase=process.env.VE_DRAFT_TEST_CASE==='local',delayCase=process.env.VE_DRAFT_TEST_CASE==='delay';
const scenario=process.env.VE_DRAFT_TEST_CASE,prod=scenario.startsWith('prod-'),preview=scenario==='preview',allowed=scenario!=='prod-locked'&&scenario!=='prod-active-locked';
const defaults={schemaVersion:1,enabled:false,unknownVillage:'request',freeDeliveryEnabled:false,freeDeliveryMinPaise:null,villages:[]};
const saved={...defaults,freeDeliveryEnabled:true,freeDeliveryMinPaise:200000,villages:[{id:'v-'+'a'.repeat(32),nameEn:'Fictional TEST village',nameHi:'काल्पनिक गाँव',pin:'123456',available:true,pricing:'fixed',feePaise:5000,minPaise:0}]};
const raw=fs.readFileSync(base+'/delivery-manager.html','utf8');
class Node{
 constructor(tag='div'){this.tag=tag;this.value='';this.dataset={};this.checked=false;this.hidden=false;this.disabled=false;this.open=false;this.children=[];this.textContent='';this.events={}}
 addEventListener(t,f){this.events[t]=f}
 append(...n){this.children.push(...n)}
 replaceChildren(...n){this.children=n}
 setAttribute(){}
 removeAttribute(){}
 showModal(){this.open=true}
 close(){this.open=false}
 click(){if(!this.disabled)return this.onclick?.()}
}
const ids=Array.from(raw.matchAll(/id="([^"]+)"/g),m=>m[1]),nodes=Object.fromEntries(ids.map(id=>[id,new Node()]));
nodes.method.value='delivery';nodes.simGlobalMin.value='0';nodes.simSubtotal.value='1000';
globalThis.document={getElementById:id=>{assert.ok(nodes[id],id);return nodes[id]},createElement:t=>new Node(t)};
globalThis.Option=class extends Node{constructor(text,value){super();this.textContent=text;this.value=value}};
globalThis.window={addEventListener(){}};
globalThis.location={origin:prod?'https://leafy-panda-558fad.netlify.app':preview?'https://deploy-preview-99--leafy-panda-558fad.netlify.app':'https://ve-test-workspace--leafy-panda-558fad.netlify.app'};
const memory=new Map();globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
if(localCase)memory.set('ve-delivery-draft-v1',JSON.stringify({...defaults,unknownVillage:'block'}));
let remote={...saved,enabled:scenario==='prod-active-locked'},requests=[],resolveRequest;
globalThis.fetch=async(url,opts)=>{const body=JSON.parse(opts.body);requests.push(body);if(delayCase&&requests.length===1)await new Promise(r=>resolveRequest=r);
 if(body.action==='activate')remote=body.document;if(body.action==='deactivate')remote={...remote,enabled:false};
 return {ok:true,json:async()=>({ok:true,mode:prod?'PRODUCTION':'TEST',sha:'a'.repeat(40),document:remote,activationAllowed:allowed,history:[]})}};
const source=fs.readFileSync(base+'/delivery-manager.js','utf8').replace("'./delivery-model.mjs'",JSON.stringify(pathToFileURL(path.resolve(base,'delivery-model.mjs')).href)).replace("'./delivery-draft-sync.mjs'",JSON.stringify(pathToFileURL(path.resolve(base,'delivery-draft-sync.mjs')).href)).replace("'./admin-language-dynamic.mjs'",JSON.stringify(pathToFileURL(path.resolve(base,'admin-language-dynamic.mjs')).href));
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
if(delayCase){nodes.freeMin.value='1500';nodes.freeMin.events.input();resolveRequest();}
await new Promise(r=>setTimeout(r,0));
if(preview){assert.equal(requests.length,0);assert.equal(nodes.syncActivate.disabled,true);assert.equal(nodes.syncDeactivate.disabled,true);console.log('PASS manager DOM mock preview');process.exit(0);}
assert.equal(requests.length,1);assert.equal(requests[0].action,'load');
if(localCase){assert.equal(nodes.count.textContent,'0');assert.equal(nodes.unknown.value,'block');assert.equal(nodes.draftNotice.hidden,false);}
else if(delayCase){assert.equal(nodes.freeMin.value,'1500');assert.equal(nodes.draftNotice.hidden,false);}
else if(prod){
 assert.equal(nodes.count.textContent,'1');assert.equal(nodes.activationPanel.hidden,false);
 if(scenario==='prod-locked'){assert.equal(nodes.syncActivate.disabled,true);assert.equal(nodes.syncDeactivate.disabled,true);}
 else if(scenario==='prod-active-locked'){assert.equal(nodes.syncActivate.disabled,true);assert.equal(nodes.syncDeactivate.disabled,false);nodes.syncDeactivate.click();nodes.acceptConfirm.click();await new Promise(r=>setTimeout(r,0));assert.equal(requests.at(-1).action,'deactivate');assert.equal(nodes.pricingBadge.textContent,'PRODUCTION pricing OFF');}
 else{
  assert.equal(nodes.syncActivate.disabled,false);
  nodes.freeMin.value='3000';nodes.freeMin.events.input();nodes.syncActivate.click();assert.equal(requests.length,1);assert.equal(nodes.confirm.open,false);assert.match(nodes.toast.textContent,/Save inactive/);
  nodes.freeMin.value='2000';nodes.freeMin.events.input();nodes.syncActivate.click();assert.equal(nodes.confirm.open,true);assert.equal(nodes.acceptConfirm.disabled,true);nodes.acceptConfirm.click();assert.equal(requests.length,1);
  nodes.confirmPhrase.value='PUBLISH LIVE RATES';nodes.confirmPhrase.oninput();assert.equal(nodes.acceptConfirm.disabled,false);nodes.acceptConfirm.click();await new Promise(r=>setTimeout(r,0));assert.equal(requests.at(-1).confirm,'PUBLISH LIVE RATES');assert.equal(nodes.pricingBadge.textContent,'PRODUCTION pricing ON');
  nodes.syncDeactivate.click();assert.equal(nodes.confirmPhraseField.hidden,true);nodes.acceptConfirm.click();await new Promise(r=>setTimeout(r,0));assert.equal(nodes.pricingBadge.textContent,'PRODUCTION pricing OFF');
 }
}
else{
 assert.equal(nodes.count.textContent,'1');assert.equal(nodes.freeMin.value,'2000');assert.equal(nodes.draftNotice.hidden,true);assert.equal(nodes.pricingBadge.textContent,'TEST pricing OFF');
 nodes.syncActivate.click();assert.equal(nodes.confirm.open,true);nodes.acceptConfirm.click();await new Promise(r=>setTimeout(r,0));assert.equal(nodes.pricingBadge.textContent,'TEST pricing ON');assert.equal(nodes.count.textContent,'1');assert.equal(nodes.enabled.checked,true);
 nodes.syncDeactivate.click();nodes.acceptConfirm.click();await new Promise(r=>setTimeout(r,0));assert.equal(nodes.pricingBadge.textContent,'TEST pricing OFF');assert.equal(nodes.count.textContent,'1');assert.equal(nodes.enabled.checked,false);assert.equal(nodes.freeMin.value,'2000');
}
console.log('PASS manager DOM mock',process.env.VE_DRAFT_TEST_CASE);process.exit(0);
