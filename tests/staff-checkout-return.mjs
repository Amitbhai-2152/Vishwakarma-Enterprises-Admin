import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../staff-price-production.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../staff-price-production.html',import.meta.url),'utf8');
assert.match(html,/aria-describedby="return-hint"/);
assert.match(html,/id="return-hint"/);
const origin='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const channel='a'.repeat(32);
function harness({allowed=true,focusThrows=false,closed=false}={}){
  const nodes=new Map(),listeners={},posted=[],requests=[];
  let focusCount=0;
  const opener={closed,focus(){focusCount++;if(focusThrows)throw Error('Focus blocked');},postMessage(message,target){posted.push({message,target});}};
  const window={opener,addEventListener(type,fn){listeners[type]=fn;}};
  window.top=window;
  vm.runInNewContext(source,{
    window,location:{hash:'#'+new URLSearchParams({origin:allowed?origin:'https://invalid.example',channel}),pathname:'/staff-price-production.html'},
    history:{replaceState(){}},URLSearchParams,Date,
    document:{querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{textContent:'',addEventListener(type,fn){this[type]=fn;}});return nodes.get(selector);}},
    fetch:async(url,options)=>{const p=JSON.parse(options.body);requests.push(p);
      let response=p.action==='unlock'?{ok:true,grant:'mock-only',expiresAt:Date.now()+60000,paymentAvailable:true,walkInAvailable:true}:p.action==='submit'?{ok:true,reference:'VE-MOCK',paymentTicket:'mock-ticket'}:{ok:true,reference:'VE-MOCK',totalPaise:100,paidPaise:100,duePaise:0};
      return {json:async()=>response};}
  });
  return {nodes,posted,requests,opener,get focusCount(){return focusCount;},message(action,extra={}){return listeners.message?.({origin,source:opener,data:{channel,id:'b'.repeat(32),action,...extra}});},click(){nodes.get('#back').click();}};
}
const blocked=harness({focusThrows:true});
assert.equal(blocked.posted.length,1);
await blocked.message('unlock',{code:'mock'});
assert.equal(blocked.posted.length,2,'focus failure must not post a second error');
assert.equal(blocked.posted[1].message.ok,true);
assert.equal(blocked.posted[1].message.walkInAvailable,true);
blocked.click();
assert.match(blocked.nodes.get('#return-hint').textContent,/original checkout tab/);
await blocked.message('submit',{request:{version:3},overrides:[]});
assert.equal(blocked.posted.length,3);
assert.equal(blocked.posted[2].message.ok,true);
assert.equal(blocked.posted[2].message.paymentTicket,undefined,'ticket must not leak');
await blocked.message('completeSale',{reference:'VE-MOCK',payment:{},confirm:true});
assert.equal(blocked.posted.length,4);
assert.equal(blocked.posted[3].message.ok,true);
assert.equal(blocked.requests.length,3);
assert.equal(blocked.requests[2].ticket,'mock-ticket');
const ignored=harness();ignored.click();
assert.equal(ignored.focusCount,1);
assert.match(ignored.nodes.get('#return-hint').textContent,/Keep this authorization tab open/);
const closed=harness({closed:true});closed.click();
assert.equal(closed.focusCount,0);
assert.match(closed.nodes.get('#return-hint').textContent,/Check Orders and Payments/);
const invalid=harness({allowed:false});invalid.click();
assert.equal(invalid.focusCount,0);
assert.equal(invalid.posted.length,0);
assert.equal(invalid.requests.length,0);
console.log('PASS: focus ignored/throws, manual fallback, closed opener, invalid origin, success acknowledgements and payment ticket isolation (mocked; no network).');
