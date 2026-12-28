import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
const html=fs.readFileSync(new URL('../payments.html',import.meta.url),'utf8');
class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.events={};this.hidden=false;this.disabled=false;this.value='';this._text='';}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=[...nodes];}
 setAttribute(k,v){this[k]=v;}removeAttribute(k){delete this[k];}addEventListener(k,fn){this.events[k]=fn;}
 showModal(){this.open=true;}close(){this.open=false;this.events.close?.();}scrollIntoView(){}focus(){}
 getBoundingClientRect(){return {width:300,height:200};}
 getContext(){return {scale(){},beginPath(){},arc(){},stroke(){},fillText(){}};}
}
const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const $=id=>{assert(nodes.has(id),'Missing HTML element '+id);return nodes.get(id);};
Object.assign(globalThis,{document:{getElementById:$,createElement:t=>new Element(t)},location:{origin:'https://deploy-preview.example.test'},window:{addEventListener(){},scrollTo(){},print(){printed=$('printStatement').textContent;}},matchMedia:()=>({matches:true}),ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>fn(),devicePixelRatio:1,fetch:()=>{throw Error('Preview must not make requests');}});
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
let printed='';const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
await import('../payments.mjs');await flush();
assert.equal($('list').children.length,2);assert.match($('due').textContent,/1,030.00/);assert.match($('refundDue').textContent,/300.00/);assert.match($('scanStatus').textContent,/Scan complete/);
const item=$('list').children.find(x=>x.textContent.includes('Sample Buyer C'));const actions=item.children.at(-1);await actions.children[1].onclick();assert.match(actions.children[2].textContent,/550.00/);assert.match(actions.children[2].textContent,/Sample only/);assert.equal(actions.children[2].children.length,0);await actions.children[0].onclick();await flush();
await $('reminder').onclick();assert.match($('reminderText').textContent,/550.00/);assert.equal($('reminderLink').hidden,true);assert.equal($('reminderLink').href,undefined);
$('receive').onclick();$('amount').value='100';$('method').value='CASH';$('note').value='PRIVATE fixture note';$('ack').checked=true;
await $('entryForm').onsubmit({preventDefault(){}});assert.match($('balances').textContent,/450.00/);assert.match($('detailNotice').textContent,/saved/);
await $('statement').onclick();assert.match(printed,/450.00/);assert.match(printed,/SAMPLE ONLY/);assert(!printed.includes('PRIVATE fixture note'));assert.equal($('printStatement').children.length,0);
$('allView').onclick();await flush();assert.equal($('list').children.length,5);
$('query').value='9000000002';$('searchForm').onsubmit({preventDefault(){}});await flush();assert.equal($('list').children.length,1);assert.match($('list').textContent,/Sample Buyer B/);
console.log('PASS: DOM-mock preview outstanding list, mobile search, no external request or real reminder, instalment, fresh history and print privacy.');
