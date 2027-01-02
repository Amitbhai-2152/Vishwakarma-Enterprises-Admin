import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(new URL('../financial-overview.html',import.meta.url),'utf8'),source=fs.readFileSync(new URL('../financial-overview.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,''),nodes=new Map(),calls=[];
class Elem{removeAttribute(){}constructor(){this.children=[];this.textContent='';this.hidden=false;this.value='';this.classList={toggle(){}};}append(...x){this.children.push(...x);}replaceChildren(){this.children=[];}setAttribute(){}addEventListener(){}querySelectorAll(){return [];}getContext(){return null;}}
for(const m of html.matchAll(/id="([^"]+)"/g)){assert(!nodes.has(m[1]));nodes.set(m[1],new Elem());}
const $=id=>{assert(nodes.has(id),id);return nodes.get(id);};
let financeFail=false,inventoryFail=false,ctx;
const response=(body,status=200)=>Response.json(body,{status});
const fetchMock=async(url,options)=>{const p=JSON.parse(options.body);calls.push({url,p});assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');if(url==='/api/admin-inventory'){assert.deepEqual(p,{action:'list'});return inventoryFail?response({ok:false,code:'DISABLED'},403):response({ok:true,...vm.runInContext('demoStock()',ctx)});}assert.equal(url,'/api/admin-financial-overview');assert.deepEqual(Object.keys(p).sort(),['from','to']);if(financeFail)return response({ok:false,code:'SALES_UNAVAILABLE'},502);return response({ok:true,...vm.runInContext('demo('+JSON.stringify(p)+')',ctx)});};
ctx=vm.createContext({...languageUI,document:{getElementById:$,createElement:()=>new Elem()},location:{origin:'https://leafy-panda-558fad.netlify.app'},window:{addEventListener(){}},Intl,Date,Blob,URL,AbortSignal,setTimeout,fetch:fetchMock});
// Initial fetches resolve asynchronously after the script defines helpers.
vm.runInContext(source,ctx);await new Promise(r=>setImmediate(r));assert.equal($('report').hidden,false);assert.equal($('stockData').hidden,false);assert.equal(calls.filter(x=>x.url.includes('inventory')).length,1);assert.equal(calls.filter(x=>x.url.includes('overview')).length,1);
await vm.runInContext("preset('week')",ctx);await new Promise(r=>setImmediate(r));assert.equal(calls.filter(x=>x.url.includes('inventory')).length,1,'date change must not query stock');assert.match($('quickDue').textContent,/4,750/);
inventoryFail=true;await vm.runInContext('loadStock()',ctx);assert.equal($('stockData').hidden,true);assert.equal($('report').hidden,false);assert.match($('stockStatus').textContent,/disabled/);
financeFail=true;await vm.runInContext('load()',ctx);assert.equal($('report').hidden,true);assert.match($('updated').textContent,/unavailable/);assert.equal($('export').disabled,true);
inventoryFail=false;await vm.runInContext('loadStock()',ctx);assert.equal($('stockData').hidden,false);assert.equal($('report').hidden,true);
assert(calls.every(c=>['/api/admin-inventory','/api/admin-financial-overview'].includes(c.url)));console.log('PASS: live-origin mock, read-only requests, date-independent inventory, independently unavailable sections, stale values hidden, existing data isolation.');
