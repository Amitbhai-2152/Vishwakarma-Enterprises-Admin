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

const realTimeout=globalThis.setTimeout;let pendingTimer=null,timerId=0,opened=[],calls=[];
const row=i=>({id:'VE-'+String(i+1).padStart(6,'0'),reference:'VE-ABCDEFGH',buyer:'Fixture buyer '+i,status:'CONFIRMED',totalPaise:10000,net:i%3===0?10000:i%3===1?0:3000,outstanding:i%3===0?0:i%3===1?10000:7000,refundDue:0,state:i%3===0?'PAID':i%3===1?'UNPAID':'PARTIAL',revision:0});
const all=Array.from({length:105},(_,i)=>row(i));
let reminderError=false,blocked=false;
Object.assign(globalThis,{document:{getElementById:$,createElement:t=>new Element(t)},location:{origin:'https://leafy-panda-558fad.netlify.app'},window:{addEventListener(){},scrollTo(){},open(){if(blocked)return null;const popup={opener:window,closed:false,location:{replace(url){opened.push(url);}},close(){this.closed=true;}};return popup;}},matchMedia:()=>({matches:true}),ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>fn(),devicePixelRatio:1,
setTimeout:(fn,ms)=>{assert.equal(ms,10000);pendingTimer={fn,id:++timerId};return timerId;},clearTimeout:id=>{if(pendingTimer?.id===id)pendingTimer=null;},
fetch:async(url,options)=>{assert.equal(url,'/api/admin-payments');const p=JSON.parse(options.body);calls.push(p);if(p.action==='list'){const found=p.query?all.filter(o=>o.buyer===p.query):all;return Response.json({ok:true,page:p.page,total:found.length,pageSize:25,allNet:0,rows:found.slice((p.page-1)*25,p.page*25)});}assert.equal(p.action,'reminder');assert(!Object.hasOwn(p,'mobile'));assert(!Object.hasOwn(p,'outstanding'));return reminderError?Response.json({ok:false,code:'NO_DUE'},{status:409}):Response.json({ok:true,reference:p.reference,outstanding:12345,mobile:'919876543210'});}
});
const flush=()=>new Promise(resolve=>realTimeout(resolve,0));
await import('../payments.mjs');await flush();
assert.equal(calls.filter(p=>p.action==='list').length,3);assert.match($('scanStatus').textContent,/75 of 105/);assert.match($('scanStatus').textContent,/automatically/);assert(pendingTimer);
const timer=pendingTimer;pendingTimer=null;timer.fn();await flush();
assert.equal(calls.filter(p=>p.action==='list').length,5);assert.equal($('list').children.length,70);assert.match($('scanStatus').textContent,/Scan complete.*105 of 105/);assert.equal(pendingTimer,null);
const first=$('list').children[0].children.at(-1),button=first.children[1],feedback=first.children[2];
await button.onclick();assert.equal(opened.length,1);assert.equal(new URL(opened[0]).pathname,'/919876543210');assert.match(new URL(opened[0]).searchParams.get('text'),/123.45/);assert.match(feedback.textContent,/Check and send/);
reminderError=true;await button.onclick();assert.equal(opened.length,1);assert.match(feedback.textContent,/no longer/);
reminderError=false;blocked=true;await button.onclick();assert.equal(opened.length,1);assert.match(feedback.children[0].href,/^https:\/\/wa.me\/919876543210/);
$('query').value='Fixture buyer 104';$('searchForm').onsubmit({preventDefault(){}});await flush();assert.equal($('list').children.length,1);assert.match($('scanStatus').textContent,/1 of 1/);
console.log('PASS: auto-scan 105 orders through 5 pages; all 70 outstanding visible without manual continuation; direct fresh reminder, paid-denial, blocked popup fallback and search.');
