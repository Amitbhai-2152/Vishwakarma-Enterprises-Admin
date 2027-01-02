import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';import vm from 'node:vm';
import * as model from '../backup-model.mjs';
const html=fs.readFileSync(new URL('../backup-center.html',import.meta.url),'utf8'),source=fs.readFileSync(new URL('../backup-center.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,'').replace(/^import .*\n/,'');
function boot(origin,fetch,localStorage){
 const nodes=new Map();class Elem{removeAttribute(){}constructor(){this.children=[];this.events={};this.textContent='';this.hidden=false;this.checked=false;this.disabled=false;this.open=false;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}addEventListener(n,f){this.events[n]=f;}showModal(){this.open=true;}close(){this.open=false;}}
 for(const m of html.matchAll(/id="([^"]+)"/g)){assert(!nodes.has(m[1]));nodes.set(m[1],new Elem());}
 const ctx=vm.createContext({...languageUI,...model,document:{getElementById:id=>{assert(nodes.has(id),id);return nodes.get(id);},createElement:()=>new Elem()},location:{origin},window:{addEventListener(){}},fetch,localStorage,AbortSignal,Date,Intl});vm.runInContext(source,ctx);return {ctx,nodes};
}
const forbidden=()=>{throw Error('Preview must not access network or storage');},preview=boot('https://deploy-preview-99--leafy-panda-558fad.netlify.app',forbidden,{getItem:forbidden,setItem:forbidden});
await new Promise(r=>setImmediate(r));assert.equal(preview.nodes.get('preview').hidden,false);assert.equal(preview.nodes.get('workspace').hidden,false);assert.equal(preview.nodes.get('cards').children.length,7);
vm.runInContext("open(tasks.find(t=>t.id==='finance'),'mark')",preview.ctx);assert.equal(preview.nodes.get('save').disabled,true);await preview.nodes.get('save').events.click();assert.equal(vm.runInContext('history.finance',preview.ctx),undefined);
preview.nodes.get('attest').checked=true;preview.nodes.get('attest').events.change();await preview.nodes.get('save').events.click();assert.equal(vm.runInContext('history.finance[0]',preview.ctx),model.todayIST());assert.match(preview.nodes.get('feedback').textContent,/not saved/);
let calls=0,stored=null,denied=false,failWrite=false;
const storage={getItem:key=>{assert.equal(key,model.STORAGE_KEY);return stored;},setItem:(key,val)=>{assert.equal(key,model.STORAGE_KEY);if(failWrite)throw Error();stored=val;}};
const fetcher=async(path,opts)=>{assert.equal(path,'/api/admin-backup-access');assert.equal(opts.method,'POST');assert.equal(opts.credentials,'same-origin');assert.deepEqual(JSON.parse(opts.body),{action:'verify'});calls++;return Response.json(denied?{ok:false,code:'OWNER'}:{ok:true},{status:denied?403:200});};
const live=boot('https://leafy-panda-558fad.netlify.app',fetcher,storage);await new Promise(r=>setImmediate(r));assert.equal(calls,1);assert.equal(live.nodes.get('total').textContent,'0 / 9');
async function action(id,op='mark'){vm.runInContext("open(tasks.find(t=>t.id==="+JSON.stringify(id)+"),"+JSON.stringify(op)+")",live.ctx);live.nodes.get('attest').checked=true;live.nodes.get('attest').events.change();await live.nodes.get('save').events.click();}
await action('orders');assert.equal(calls,2);assert.deepEqual(JSON.parse(stored),{version:1,history:{orders:[model.todayIST()]}});assert.equal(live.nodes.get('current').textContent,1);
live.nodes.get('dueOnly').checked=true;live.nodes.get('dueOnly').events.change();assert.equal(live.nodes.get('cards').children.length,6);
failWrite=true;await action('payments');assert.equal(live.nodes.get('current').textContent,1);assert.match(live.nodes.get('feedback').textContent,/Could not save/);failWrite=false;
await action('orders','undo');assert.deepEqual(JSON.parse(stored),{version:1,history:{}});assert.equal(live.nodes.get('current').textContent,0);
denied=true;await action('payments');assert.equal(live.nodes.get('workspace').hidden,true);assert.equal(live.nodes.get('cards').children.length,0);assert.equal(live.nodes.get('access').hidden,false);assert.deepEqual(JSON.parse(stored),{version:1,history:{}});
console.log('PASS: zero-network/storage preview, live access gate, attestation, local-only save, due filter, undo, storage failure and expired owner.');
