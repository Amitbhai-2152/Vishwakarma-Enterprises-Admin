import assert from 'node:assert/strict';
import {checks,runMonitor,summary} from '../scripts/public-health-monitor.mjs';
const content={
 home:'<main id="ve-home-refresh"><input id="home-search"></main>',
 catalogue:'<input id="searchInput"><div id="products-grid"></div>',
 cart:'<div id="paper"></div><div id="actions"></div>',
 tracking:'<div id="saved-page"><div id="saved-list"></div></div>',
 complaints:'<div id="formCard"><textarea id="issue"></textarea></div>',
 manifest:JSON.stringify({name:'Vishwakarma Enterprises',display:'standalone',icons:[{sizes:'192x192'},{sizes:'512x512'}]}),
 products:JSON.stringify([{id:'P1'},{id:'P2'}]),
 controls:JSON.stringify({schemaVersion:2,mrpMode:'inquire',orders:false,delivery:false,pickup:false,offers:false,install:true,tracking:false,announcement:false}),
 admin:'<form id="loginForm"><input id="password"></form>'
};
assert.equal(checks.length,9);assert.equal(new Set(checks.map(c=>c.url)).size,9);
const resp=(c,body=content[c.id])=>new Response(body,{headers:{'Content-Type':c.type==='html'?'text/html':'application/json'}});
let visits=[],active=0,max=0,attempts=new Map(),mode='normal';
const f=async(url,opts)=>{const c=checks.find(x=>x.url===url);assert(c);assert.equal(opts.method,'GET');assert.equal(opts.redirect,c.id==='home'?'manual':'error');assert.equal(opts.cache,'no-store');assert(!opts.headers.Cookie&&!opts.headers.Authorization&&!opts.body);visits.push(c.id);attempts.set(c.id,(attempts.get(c.id)||0)+1);active++;max=Math.max(max,active);await new Promise(r=>setImmediate(r));active--;
 if(mode==='errors'&&c.id==='home'&&attempts.get(c.id)===1)return new Response('PRIVATE CONTENT',{status:503});
 if(mode==='errors'&&c.id==='cart')return resp(c,content.cart+' REVIEW ONLY — no real orders.');
 if(mode==='errors'&&c.id==='products')return resp(c,'[{"id":"P1"},{"id":"P1"}]');
 if(mode==='errors'&&c.id==='controls')return new Response('PRIVATE CONTENT',{status:429});
 if(mode==='errors'&&c.id==='admin')return new Response('PRIVATE CONTENT',{headers:{'Content-Type':'application/json'}});
 if(mode==='large'&&c.id==='home')return resp(c,'x'.repeat(512001));
 return resp(c);};
let r=await runMonitor({fetcher:f,pause:async()=>{}});assert(r.every(x=>x.status==='success'));assert.equal(visits.length,9);assert.equal(max,3);assert(!summary(r).includes('PRIVATE CONTENT'));
mode='errors';visits=[];attempts.clear();r=await runMonitor({fetcher:f,pause:async()=>{}});const by=id=>r.find(x=>x.id===id);
assert.equal(by('home').status,'success');assert.equal(by('home').attempts,2);assert.equal(by('cart').reason,'CONTENT');assert.equal(by('cart').attempts,1);assert.equal(by('products').reason,'CONTENT');assert.equal(by('controls').reason,'RATE_LIMIT');assert.equal(by('controls').attempts,2);assert.equal(by('admin').reason,'CONTENT_TYPE');assert(!summary(r).includes('PRIVATE CONTENT'));assert.equal(visits.length,11);
mode='large';r=await runMonitor({fetcher:f,pause:async()=>{}});assert.equal(by('home').reason,'SIZE');assert.equal(by('home').attempts,1);
// Exercise the real production redirect and reject external or chained redirects.
const root=checks[0].url,index=root+'index.html';
let redirectVisits=[];
const redirectRun=async location=>runMonitor({pause:async()=>{},fetcher:async(url,opts)=>{
 if(url===root){assert.equal(opts.redirect,'manual');redirectVisits.push(url);return new Response(null,{status:302,headers:{Location:location}});}
 if(url===index){assert.equal(opts.redirect,'error');redirectVisits.push(url);return resp(checks[0]);}
 return resp(checks.find(c=>c.url===url));
}});
let redirected=await redirectRun('/index.html');assert.equal(redirected[0].status,'success');assert.deepEqual(redirectVisits,[root,index]);
for(const bad of ['https://evil.example/index.html','/cart.html','/index.html?x=1','/']){redirectVisits=[];redirected=await redirectRun(bad);assert.equal(redirected[0].reason,'REDIRECT');assert.deepEqual(redirectVisits,[root]);}
console.log('PASS: nine fixed public GET targets, content shape, intended disabled setting accepted, bounded concurrency/body, transient retry, preview banner and privacy.');
