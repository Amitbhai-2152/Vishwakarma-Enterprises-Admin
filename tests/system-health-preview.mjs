import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../system-health.html',import.meta.url),'utf8'),source=fs.readFileSync(new URL('../system-health.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,'');
function boot(origin,fetcher){
 const nodes=new Map();
 class Elem{removeAttribute(){}constructor(){this.children=[];this.textContent='';this.hidden=false;this.events={};}append(...x){this.children.push(...x);}setAttribute(){}addEventListener(n,f){this.events[n]=f;}}
 for(const m of html.matchAll(/id="([^"]+)"/g)){assert(!nodes.has(m[1]));nodes.set(m[1],new Elem());}
 const ctx=vm.createContext({...languageUI,document:{getElementById:id=>{assert(nodes.has(id),id);return nodes.get(id);},createElement:()=>new Elem()},location:{origin},Intl,Date,AbortSignal,fetch:fetcher});
 vm.runInContext(source,ctx);return {ctx,nodes};
}
const p=boot('https://deploy-preview-99--leafy-panda-558fad.netlify.app',()=>{throw Error('Preview must never fetch');});assert.equal(p.nodes.get('preview').hidden,false);assert.equal(p.nodes.get('total').textContent,'7 / 7');await vm.runInContext("run(definitions.map(x=>x[0]))",p.ctx);assert.equal(p.nodes.get('attention').textContent,2);assert.match(p.nodes.get('scanMessage').textContent,/No production requests/);
let calls=[],mode='normal',active=0,max=0;
const live=boot('https://leafy-panda-558fad.netlify.app',async(path,opts)=>{assert.equal(path,'/api/admin-system-health');assert.equal(opts.method,'POST');assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');let b=JSON.parse(opts.body);assert.deepEqual(Object.keys(b),['check']);calls.push(b.check);active++;max=Math.max(max,active);await new Promise(r=>setImmediate(r));active--;if(mode==='denied')return Response.json({ok:false,code:'OWNER'},{status:403});if(mode==='rate')return new Response('',{status:429});if(mode==='bad')return Response.json({ok:true,check:b.check,state:'healthy',reason:'UNTRUSTED',checkedAt:new Date().toISOString()});return Response.json({ok:true,check:b.check,state:'healthy',reason:'READ_OK',checkedAt:new Date().toISOString()});});
assert.equal(calls.length,0);assert.equal(live.nodes.get('total').textContent,'0 / 7');assert.equal(live.nodes.get('preview').hidden,true);
await vm.runInContext("run(definitions.map(x=>x[0]))",live.ctx);assert.equal(calls.length,7);assert.equal(new Set(calls).size,7);assert.equal(max,2);assert.equal(live.nodes.get('healthy').textContent,7);
mode='bad';await vm.runInContext("run(['orders'])",live.ctx);assert.equal(live.nodes.get('attention').textContent,1);
mode='rate';await vm.runInContext("run(['orders'])",live.ctx);assert.match(vm.runInContext("els.get('orders').message.textContent",live.ctx),/Wait one minute/);
mode='denied';calls=[];await vm.runInContext("run(definitions.map(x=>x[0]))",live.ctx);assert.equal(calls.length,2);assert.equal(live.nodes.get('access').hidden,false);assert.equal(live.nodes.get('total').textContent,'0 / 7');assert.equal(live.nodes.get('healthy').textContent,0);assert.equal(live.nodes.get('scan').disabled,false);
console.log('PASS: zero-network preview, explicit live scan, bounded two-at-a-time requests, failure and rate-limit display, owner reauthentication clears prior results.');
