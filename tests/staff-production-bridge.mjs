import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createStaffProductionHandler} from '../netlify/functions/admin-staff-production.mjs';
import {currentStaffCode} from '../netlify/functions/lib/staff-price-code.mjs';
const admin='https://leafy-panda-558fad.netlify.app',origin='https://vishwakarma-enterprises.navodaya2152.workers.dev',channel='a'.repeat(32);
const key='a'.repeat(64),codeKey='b'.repeat(64),epoch='c'.repeat(32);
const env={STAFF_PRICE_CODE_PROD_ENABLED:'true',STAFF_PRICE_PROD_CODE_KEY:codeKey,STAFF_PRICE_PROD_BRIDGE_ENABLED:'true',STAFF_PRICE_PROD_BRIDGE_KEY:key,STAFF_PRICE_PROD_EPOCH:epoch,STAFF_PRICE_TEST_BRIDGE_KEY:'d'.repeat(64),STAFF_PRICE_TEST_EPOCH:'e'.repeat(32)};
const production={deploy:{context:'production'}};let now=1800000000000,auth=true,actor='Amitbhai-2152',calls=0,probeReady=true;
const request={version:1,requestId:'e'.repeat(32),estimate:{reference:'VE-ABCDEFGH',unpricedItems:0,delivery:{method:'pickup',feePaise:0},items:[{productId:'P001',brand:'Sample fixture'}]},contact:{name:'Mock buyer',mobile:'9876543210',address:'',note:''}};
const overrides=[{productId:'P001',brand:'Sample fixture'}];
const fetcher=async(u,options)=>{calls++;assert.equal(u,'https://script.google.com/macros/s/AKfycbyS_TyC3UeD6q8qKuU-cPwBNnjFibHpZRyaj1Utz2b3l4hKbcHF-J6oP6rrzLoId9c/exec');const e=JSON.parse(options.body);assert.equal(e.signature,createHmac('sha256',key).update(['STAFF_PRICE_PROD_V1',e.bridge,epoch,e.issuedAt,e.nonce,e.payload].join('\n')).digest('hex'));
  if(e.bridge==='staff-price-prod-probe'){assert.deepEqual(JSON.parse(e.payload),{actor});return Response.json(probeReady?{ok:true,version:1,service:'staff-price-prod'}:{ok:false,code:'STAFF_DENIED'});}
  assert.equal(e.bridge,'staff-price-prod');assert.equal(JSON.parse(e.payload).actor,actor);assert.deepEqual(JSON.parse(e.payload).request,request);return Response.json({ok:true,version:1,status:'registered',reference:request.estimate.reference,requestId:request.requestId,private:'never returned'});};
const make=env=>createStaffProductionHandler({env,verifyAdmin:async()=>auth,readOwner:async()=>({login:actor,sessionExp:now+3600000,accessExpiresAt:0}),clock:()=>now,fetcher});
const handler=make(env);
const post=async(body,{h=handler,context=production,cookie='session=mock',site=admin,from=admin}={})=>{const r=await h(new Request(site+'/api/admin-staff-production',{method:'POST',headers:{Origin:from,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)}),context);return r.json();};
const unlock={action:'unlock',origin,channel,code:currentStaffCode(codeKey,now).code};
assert.equal((await post(unlock,{h:make({...env,STAFF_PRICE_PROD_BRIDGE_ENABLED:'false'})})).code,'STAFF_DISABLED');
assert.equal((await post(unlock,{h:make({...env,STAFF_PRICE_PROD_BRIDGE_KEY:env.STAFF_PRICE_TEST_BRIDGE_KEY})})).code,'STAFF_KEY_CONFIG');
assert.equal((await post(unlock,{h:make({...env,STAFF_PRICE_PROD_EPOCH:env.STAFF_PRICE_TEST_EPOCH})})).code,'STAFF_KEY_CONFIG');
assert.equal((await post(unlock,{context:{deploy:{context:'deploy-preview'}}})).code,'STAFF_DISABLED');
assert.equal((await post(unlock,{from:'https://other.example'})).code,'ORIGIN');
auth=false;assert.equal((await post(unlock)).code,'AUTH');auth=true;
actor='other';assert.equal((await post(unlock)).code,'GITHUB_AUTH');actor='Amitbhai-2152';
assert.equal((await post({...unlock,code:'STAFF-DEMO'})).code,'CODE');
assert.equal((await post({...unlock,origin:'https://f7cc587a-vishwakarma-enterprises.navodaya2152.workers.dev'})).code,'ORIGIN');
assert.equal(calls,0);
probeReady=false;assert.equal((await post(unlock)).code,'REGISTER_DENIED');probeReady=true;
const diagnosticHandler=fetcher=>createStaffProductionHandler({env,verifyAdmin:async()=>true,readOwner:async()=>({login:'Amitbhai-2152',sessionExp:now+3600000,accessExpiresAt:0}),clock:()=>now,fetcher});
assert.equal((await post(unlock,{h:diagnosticHandler(async()=>Response.json({ok:false,code:'BAD_REQUEST'}))})).code,'REGISTER_VERSION');
assert.equal((await post(unlock,{h:diagnosticHandler(async()=>new Response('<html>not json</html>'))})).code,'REGISTER_RESPONSE');
assert.equal((await post(unlock,{h:diagnosticHandler(async()=>new Response('',{status:403}))})).code,'REGISTER_HTTP');
assert.equal((await post(unlock,{h:diagnosticHandler(async()=>{throw Error('private upstream error');})})).code,'REGISTER_UNAVAILABLE');
const g=await post(unlock);assert(g.ok);assert.equal(calls,2);assert(!JSON.stringify(g).includes(key));
const submit={action:'submit',origin,channel,grant:g.grant,expiresAt:g.expiresAt,request,overrides};
assert.equal((await post(submit,{cookie:'session=different'})).code,'STAFF_DENIED');
assert.equal((await post({...submit,channel:'b'.repeat(32)})).code,'STAFF_DENIED');
assert.equal((await post({...submit,grant:'f'.repeat(64)})).code,'STAFF_DENIED');
assert.equal((await post({...submit,request:{...request,contact:{...request.contact,name:'TEST STAFF'}}})).code,'BAD_REQUEST');
assert.equal((await post({...submit,request:{...request,estimate:{...request.estimate,items:[{productId:'DEMO-01'}]}}})).code,'BAD_REQUEST');
const ack=await post(submit);assert(ack.ok);assert(!Object.hasOwn(ack,'private'));assert.equal(calls,3);
assert((await post({...submit,overrides:[]})).ok);assert.equal(calls,4);
now+=600001;assert.equal((await post(submit)).code,'STAFF_DENIED');assert.equal(calls,4);
console.log('PASS: production-only owner authorization, separate secrets/epoch, preflight, session-bound grant, fixture rejection, HMAC and no private acknowledgement');
for(const script of ['Orders.gs','OrdersProduction.gs']){
const code=readFileSync(new URL('../apps-script/'+script,import.meta.url),'utf8'),ctx=vm.createContext({Date,JSON,Number,String,Math,Array,Map,Set,Error});
vm.runInContext(code,ctx);
const row=['VE-000001',1,'VE-ABCDEFGH',new Date().toISOString(),null,'Mock','9876543210','pickup','','',800,0,0,800,0,800,'','UNCONFIRMED'];
const item={name:'Mock pipe',brand:'Fixture',size:'25 mm',unit:'piece',quantity:2,amountPaise:80000};
ctx.source={row,index:2};ctx.items=[item];ctx.register={getRange:()=>({getValue:()=>JSON.stringify(ctx.items)})};
const detail=()=>vm.runInContext('detail(source,[],register)',ctx);
assert.equal(detail().staffOrder,undefined);assert(!Object.hasOwn(detail().items[0],'sellingPricePaise'));
ctx.items=[{...item,staffActor:'Amitbhai-2152',priceSource:'STAFF_OVERRIDE',catalogueMrpPaise:45000,sellingPricePaise:40000}];
const d=detail();assert.equal(d.staffOrder,true);assert.equal(d.items[0].sellingPricePaise,40000);assert.equal(d.items[0].catalogueMrpPaise,45000);assert.equal(d.mrpPaise,80000);
assert(!Object.hasOwn(d.items[0],'staffActor'));
if(script==='OrdersProduction.gs'){
 const svc={kind:'service',serviceId:'SVC-RENTAL',unit:'day',quantity:2,unitPricePaise:40000,amountPaise:80000,name:'Machine rental',nameHi:'मशीन किराया',priceSource:'STAFF_SERVICE',staffActor:'Amitbhai-2152'};
 ctx.items=[svc];const solo=detail();assert.equal(solo.staffOrder,true);assert.equal(solo.serviceOrder,true);assert.equal(solo.items[0].unitPricePaise,40000);assert(!Object.hasOwn(solo.items[0],'catalogueMrpPaise'));
 const product={...item,kind:'product',productId:'P001',staffActor:'Amitbhai-2152',priceSource:'STAFF_OVERRIDE',catalogueMrpPaise:45000,sellingPricePaise:40000};
 row[10]=row[13]=row[15]=1600;ctx.items=[product,svc];assert.equal(detail().items[0].kind,'product');assert.equal(detail().items[1].kind,'service');
 ctx.items=[product,{...svc,amountPaise:80001}];assert.throws(detail);
 ctx.items=[product,{...svc,productId:'P001'}];assert.throws(detail);
 ctx.items=[product,{...svc,serviceId:'SVC-FAKE'}];assert.throws(detail);
 ctx.items=[product,svc];row[15]=1599;assert.throws(detail);
 console.log('PASS: service-only and mixed order details, typed rate, invalid service and totals rejected (mock).');
}
}
const ui=readFileSync(new URL('../orders.js',import.meta.url),'utf8');
assert.match(ui,/Items selling subtotal/);assert.match(ui,/Catalogue MRP:/);
console.log('PASS: existing order details compatible; staff audit privately labelled as selling rate and unchanged catalogue MRP.');

const popup=readFileSync(new URL('../staff-price-production.js',import.meta.url),'utf8');
const markup=readFileSync(new URL('../staff-price-production.html',import.meta.url),'utf8');
assert.match(popup,/REGISTER_DENIED:/);assert.match(popup,/REGISTER_VERSION:/);assert.match(popup,/STAFF_KEY_CONFIG:/);
assert.match(popup,/Object.hasOwn\(messages,code\)/);assert.match(popup,/writeText\(visibleCode\)/);assert.match(markup,/id="diagnostic-code"/);
console.log('PASS: owner-only diagnostic codes and whitelisted popup text; no credential values displayed.');

