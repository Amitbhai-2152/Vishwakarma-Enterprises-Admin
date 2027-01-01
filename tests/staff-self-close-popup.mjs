import assert from 'node:assert/strict';
const origin='https://vishwakarma-enterprises.navodaya2152.workers.dev',channel='a'.repeat(32),reference='VE-ABCDEFGH',id='b'.repeat(32);
let listener,closed=false,posted=[],focus=0,requests=[];
const parent={closed:false,focus(){focus++},postMessage(b,target){assert.equal(target,origin);posted.push(b);}};
globalThis.location={hash:'#'+new URLSearchParams({origin,channel}),pathname:'/staff-price-production.html'};
globalThis.history={replaceState(){}};
const els=new Map();globalThis.document={querySelector(k){if(!els.has(k))els.set(k,{textContent:'',hidden:false,addEventListener(){}});return els.get(k);}};
globalThis.window={opener:parent,addEventListener(n,fn){listener=fn;},close(){closed=true;}};window.top=window;
globalThis.fetch=async(u,o)=>{assert.equal(u,'/api/admin-staff-production');assert.equal(o.credentials,'same-origin');const b=JSON.parse(o.body);requests.push(b);return Response.json({ok:true,grant:'c'.repeat(64),expiresAt:Date.now()+300000,paymentAvailable:true,walkInAvailable:true});};
await import('../staff-price-production.js');
assert(posted[0].selfClose);
const msg=(b,source=parent,from=origin)=>listener({origin:from,source,data:{channel,id,...b}});
await msg({action:'unlock',code:'STAFF-23456789',reference,publicKey:{x:'a'.repeat(43),y:'b'.repeat(43)}});
assert.equal(requests[0].action,'unlockReturn');assert.equal(posted.at(-1).returnOffer.reference,reference);assert.equal(closed,false);
await msg({action:'returnAck',id:'c'.repeat(32)});assert.equal(closed,false);
await msg({action:'returnAck'},{});assert.equal(closed,false);
await msg({action:'returnAck'});assert.equal(closed,true);
console.log('PASS: actual authorization tab never closes before matching parent acknowledgement.');

