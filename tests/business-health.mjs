import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createHealthHandler} from '../netlify/functions/admin-system-health.mjs';
import {makeAdminCookie,makeGithubCookie,REPO_OWNER} from '../netlify/functions/lib/session.mjs';
globalThis.crypto??=webcrypto;
const site='https://leafy-panda-558fad.netlify.app',context={deploy:{context:'production'}}, now=Date.now(), clock=()=>now;
const env={CONTEXT:'production',STAFF_PRICE_CODE_PROD_ENABLED:'true',STAFF_PRICE_PROD_BRIDGE_ENABLED:'true',STAFF_PRICE_PROD_CODE_KEY:'a'.repeat(64),STAFF_PRICE_PROD_BRIDGE_KEY:'b'.repeat(64),STAFF_PRICE_PROD_EPOCH:'c'.repeat(32)};
const owner={login:REPO_OWNER,sessionExp:now+100000,accessExpiresAt:0};
const calls=[],sensitive='DO_NOT_RETURN_PRIVATE_CUSTOMER_OR_SECRET',results={
 orders:{ok:true,orders:[{buyer:sensitive}]},complaints:{ok:true,records:[{issue:sensitive}]},payments:{ok:true,rows:[{mobile:sensitive}]},finance:{ok:true,financeStatus:'READY',overview:{paymentStatus:'READY'},expensesStatus:'READY',sales:{private:sensitive}},inventory:{ok:true,automation:{enabled:true,bound:true,report:{at:new Date(now).toISOString(),error:null,pending:0,review:[]}}}
};
const probes=Object.fromEntries(Object.keys(results).map(id=>[id,async(req,ctx)=>{assert.equal(ctx,context);assert.equal(req.method,'POST');assert.equal(req.headers.get('origin'),site);const b=await req.json();calls.push([id,b]);return Response.json(results[id]);}]));
let fetchCalls=0;
const fetcher=async(url,opts)=>{fetchCalls++;assert.equal(url,'https://vishwakarma-enterprises.navodaya2152.workers.dev/');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.headers,undefined);return new Response('<html></html>',{headers:{'Content-Type':'text/html'}});};
const options={env,verifyAdmin:async()=>true,readOwner:async()=>owner,clock,probes,fetcher};
const h=createHealthHandler(options);
function request(body={check:'orders'},opts={}){return new Request((opts.originUrl||site)+'/api/admin-system-health',{method:opts.method||'POST',headers:{'Origin':opts.origin||site,'Content-Type':opts.type||'application/json',...(opts.headers||{})},...((opts.method||'POST')==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});}
async function expect(code,state,reason,handler=h,ctx=context){const r=await handler(request({check:code}),ctx),d=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store, private');assert.deepEqual(Object.keys(d).sort(),['check','checkedAt','ok','reason','state']);assert.equal(d.state,state);assert.equal(d.reason,reason);assert.equal(d.check,code);assert(!JSON.stringify(d).includes(sensitive));return d;}
for(const [body,opts,ctx,status] of [[{check:'orders'},{originUrl:'https://deploy-preview-99--leafy-panda-558fad.netlify.app'},context,403],[{check:'orders'},{},{deploy:{context:'deploy-preview'}},403],[{check:'orders'},{origin:'https://attacker.example'},context,403],[{check:'orders'},{headers:{'Sec-Fetch-Site':'cross-site'}},context,403],[{check:'orders'},{method:'GET'},context,405],[{check:'orders'},{type:'text/plain'},context,415],[{check:'orders',action:'update'},{},context,400],[{check:'orders',url:'https://evil.example'},{},context,400],[{check:'__proto__'},{},context,400],['x'.repeat(200),{},context,400]])assert.equal((await h(request(body,opts),ctx)).status,status);
assert.equal((await createHealthHandler({...options,verifyAdmin:async()=>false})(request(),context)).status,401);
for(const o of [null,{...owner,login:'other'},{...owner,sessionExp:0},{...owner,accessExpiresAt:now-1}])assert.equal((await createHealthHandler({...options,readOwner:async()=>o})(request(),context)).status,403);
assert.equal(calls.length+fetchCalls,0);
await expect('website','healthy','WEBSITE_HTTP');
for(const id of ['orders','payments','complaints'])await expect(id,'healthy','READ_OK');
await expect('finance','healthy','FINANCE_READ');
await expect('inventory','healthy','SCAN_RECENT');
await expect('billing','configured','BILLING_CONFIG');
assert.equal(fetchCalls,1);
assert.deepEqual(calls,[['orders',{action:'list',page:1,status:'ALL',query:''}],['payments',{action:'list',page:1,query:''}],['complaints',{action:'list',page:1,status:'ALL',query:''}],['finance',{from:new Date(now+19800000).toISOString().slice(0,10),to:new Date(now+19800000).toISOString().slice(0,10)}],['inventory',{action:'automation'}]]);
for(const [code,reason,state] of [['DENIED','AUTHORIZATION','attention'],['CONFIG','CONFIG','attention'],['SCHEMA','REGISTER','attention'],['DISABLED','DISABLED','paused'],['PAY_TIMEOUT','TIMEOUT','unavailable'],[sensitive,'READ_FAILED','unavailable']]){results.orders={ok:false,code,private:sensitive};await expect('orders',state,reason);}
results.finance.overview.paymentStatus='UNAVAILABLE';await expect('finance','attention','FINANCE_PARTIAL');results.finance.overview.paymentStatus='READY';results.finance.expensesStatus='UNAVAILABLE';await expect('finance','attention','EXPENSES_UNAVAILABLE');results.finance.expensesStatus='DISABLED';await expect('finance','healthy','FINANCE_EXPENSES_PAUSED');
const a=results.inventory.automation;a.enabled=false;await expect('inventory','paused','AUTO_PAUSED');a.enabled=true;a.bound=false;await expect('inventory','attention','CONFIG');a.bound=true;const report=a.report;a.report=null;await expect('inventory','attention','NO_SCAN');a.report=report;report.at=new Date(now-3600001).toISOString();await expect('inventory','attention','SCAN_STALE');report.at=new Date(now+120000).toISOString();await expect('inventory','attention','SCAN_STALE');report.at=new Date(now).toISOString();report.error='SOURCE_SCHEMA';await expect('inventory','attention','SCAN_ERROR');report.error=null;report.pending=1;await expect('inventory','attention','SCAN_PENDING');report.pending=null;await expect('inventory','attention','SCAN_PENDING');report.pending=0;report.review=[{order:sensitive}];await expect('inventory','attention','SCAN_PENDING');
await expect('billing','attention','CONFIG',createHealthHandler({...options,env:{...env,STAFF_PRICE_PROD_BRIDGE_KEY:env.STAFF_PRICE_PROD_CODE_KEY}}));await expect('billing','paused','DISABLED',createHealthHandler({...options,env:{...env,STAFF_PRICE_CODE_PROD_ENABLED:'false'}}));
await expect('website','unavailable','WEBSITE_HTTP_ERROR',createHealthHandler({...options,fetcher:async()=>new Response('error',{status:503})}));
let homepageVisits=[];const root='https://vishwakarma-enterprises.navodaya2152.workers.dev/';
await expect('website','healthy','WEBSITE_HTTP',createHealthHandler({...options,fetcher:async(url,opts)=>{homepageVisits.push(url);assert.equal(opts.redirect,url===root?'manual':'error');assert.equal(opts.headers,undefined);return url===root?new Response(null,{status:302,headers:{Location:'/index.html'}}):new Response('<html></html>',{headers:{'Content-Type':'text/html'}});}}));
assert.deepEqual(homepageVisits,[root,root+'index.html']);homepageVisits=[];
await expect('website','unavailable','WEBSITE_HTTP_ERROR',createHealthHandler({...options,fetcher:async(url)=>{homepageVisits.push(url);return new Response(null,{status:302,headers:{Location:'https://evil.example/'}});}}));assert.deepEqual(homepageVisits,[root]);
await expect('website','unavailable','TIMEOUT',createHealthHandler({...options,fetcher:async()=>{throw new DOMException('private','TimeoutError')}}));
// Integration: genuine signed admin/GitHub cookies and actual register handler; all upstream traffic mocked.
process.env.ADMIN_PASSWORD='fictional-local-test-password';process.env.GITHUB_CLIENT_SECRET='fictional-local-test-secret';
const base=new Request(site),cookie=(await makeAdminCookie(base,process.env.ADMIN_PASSWORD)).split(';')[0]+'; '+(await makeGithubCookie(base,owner)).split(';')[0];
const orderURL='https://script.google.com/macros/s/'+'z'.repeat(40)+'/exec',orderKey='d'.repeat(64);
let readCount=0;
const integrated=createHealthHandler({env:{...env,ORDERS_PROD_REGISTER_URL:orderURL,ORDERS_PROD_API_KEY:orderKey},clock,fetcher:async(url,options)=>{readCount++;assert.equal(url,orderURL);const d=JSON.parse(options.body);assert.equal(d.mode,'PRODUCTION');assert.deepEqual(JSON.parse(d.payload),{action:'list',page:1,status:'ALL',query:''});assert.match(d.signature,/^[a-f0-9]{64}$/);return Response.json({ok:true,version:1,mode:'PRODUCTION',nonce:d.nonce,orders:[{buyer:sensitive}],total:1,page:1,pageSize:25,count:Object.fromEntries(['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'].map(k=>[k,0]))});}});
const rr=await integrated(request({check:'orders'},{headers:{cookie}}),context);assert.equal(rr.status,200);assert.equal((await rr.json()).state,'healthy');assert.equal(readCount,1);assert.equal((await integrated(request(),context)).status,401);assert.equal(readCount,1);
console.log('PASS: owner auth, preview isolation, fixed read-only actions, privacy, service classification and actual signed Orders handler (mock upstream).');
