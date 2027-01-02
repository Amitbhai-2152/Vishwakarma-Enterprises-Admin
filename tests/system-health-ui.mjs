import * as languageUI from '../admin-language-dynamic.mjs';
// Dependency-free DOM/state simulation. This tests interaction logic, not rendering.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../environment-manager.html',import.meta.url),'utf8');
const script=readFileSync(new URL('../environment-manager.js',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,'');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const test='https://ve-test-workspace--leafy-panda-558fad.netlify.app',prod='https://leafy-panda-558fad.netlify.app';
class El{removeAttribute(){}
 constructor(){this.children=[];this.dataset={};this.attrs={};this.className='';this.textContent='';this.hidden=false;this.disabled=false;this.classList={add:c=>{this.className+=' '+c}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
 showModal(){this.open=true}
 close(){this.open=false}
}
function boot(origin,fail=false,storage=new Map()){
 const elements=Object.fromEntries(ids.map(id=>[id,new El()])),requests=[],assignments=[];
 let now=Date.now(),ticks=[];
 class FakeDate extends Date{static now(){return now}constructor(...a){super(...(a.length?a:[now]))}}
 const context={...languageUI,document:{getElementById:id=>elements[id],createElement:()=>new El()},location:{origin,assign:v=>assignments.push(v)},URL,Intl,Date:FakeDate,AbortSignal,sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval:fn=>{ticks.push(fn);return fn},clearInterval:fn=>{ticks=ticks.filter(x=>x!==fn)},fetch:async(path,opts)=>{
  assert.equal(path,'/api/admin-environment');const service=JSON.parse(opts.body).service;requests.push(service);
  if(fail&&service==='github')return Response.json({}, {status:401});
  const code=fail&&service==='offers'?'SCHEMA':'CONNECTED';
  return Response.json({ok:code==='CONNECTED',mode:origin===test?'TEST':'PRODUCTION',code});
 }};
 vm.runInNewContext(script,context);
 return {e:elements,requests,assignments,storage,advance:ms=>{now+=ms;for(const f of [...ticks])f()},settle:()=>new Promise(r=>setImmediate(r))};
}
const t=boot(test);assert.equal(t.e.services.children.length,8);assert.equal(t.requests.length,0);assert.equal(t.e.check.disabled,false);
t.e.check.onclick();await t.settle();assert.equal(t.requests.length,8);assert.equal(t.e.goodCount.textContent,'8');assert.equal(t.e.healthTitle.textContent,'All checks confirmed');assert.equal(t.e.check.disabled,true);
assert.equal(t.storage.size,9);t.e.chooseProd.onclick();assert.equal(t.e.check.disabled,true);assert.equal(t.e.healthTitle.textContent,'Open workspace to check');
t.e.chooseTest.onclick();assert.equal(t.e.goodCount.textContent,'8');
const reload=boot(test,false,t.storage);assert.equal(reload.e.goodCount.textContent,'—');assert.equal(reload.e.check.disabled,true);assert.match(reload.e.services.children[0].children[3].children[0].textContent,/Last success:/);
const f=boot(prod,true);f.e.check.onclick();await f.settle();assert.equal(f.e.goodCount.textContent,'6');assert.equal(f.e.issueCount.textContent,'2');assert.equal(f.e.signIn.hidden,false);assert.equal(f.e.retry.disabled,true);
f.advance(61000);assert.equal(f.e.retry.disabled,false);f.e.retry.onclick();await f.settle();assert.deepEqual(f.requests.slice(8).sort(),['github','offers']);
const preview=boot('https://deploy-preview-999--leafy-panda-558fad.netlify.app');assert.equal(preview.e.check.disabled,true);preview.e.check.onclick();assert.equal(preview.requests.length,0);preview.e.chooseProd.onclick();assert.equal(preview.e.check.disabled,true);preview.e.open.onclick();assert.equal(preview.e.confirm.open,true);
console.log('PASS: eight cards, no automatic requests, active-workspace isolation, success timestamps, mixed failure, login guidance, retry only issues, cooldown, production confirmation.');
