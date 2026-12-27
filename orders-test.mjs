import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {createHmac} from 'node:crypto';
import {createOrdersHandler} from './netlify/functions/admin-orders.mjs';
import {makeAdminCookie} from './netlify/functions/lib/session.mjs';
const headers=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
const row=(n,method)=>['VE-'+String(n).padStart(6,'0'),n,'VE-ABCDEFG'+n,new Date('2026-12-18T00:00:00Z'),new Date('2026-12-18T00:00:00Z'),'Test Buyer '+n,'900000000'+n,method,method==='delivery'?'Test village':'','',1000,0,100,900,method==='pickup'?0:'Pending confirmation',method==='pickup'?900:'Pending confirmation','SAVE','UNCONFIRMED',JSON.stringify([{name:'Pipe',brand:'Sample',size:'20 mm',unit:'piece',quantity:2,amountPaise:100000}]),'hash','hash'];
function fakeSheet(data){
 const o={data,getLastRow:()=>data.length,getMaxRows:()=>1000,insertRowsAfter:()=>{},setFrozenRows:()=>{},setColumnWidths:()=>{},setColumnWidth:()=>{},getRange(r,c,n=1,w=1){
  const a={getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>data[r+i-1]?.[c+j-1]??'')),getValue:()=>data[r-1]?.[c-1]??'',setValues:(v)=>{for(let i=0;i<n;i++){data[r+i-1]??=[];for(let j=0;j<w;j++)data[r+i-1][c+j-1]=v[i][j]}return a},setBackground:()=>a,setFontColor:()=>a,setFontWeight:()=>a,setNumberFormat:()=>a};return a;
 }};return o;
}
const key='a'.repeat(64),register=fakeSheet([headers,row(1,'pickup'),row(2,'delivery')]),original=JSON.stringify(register.data),activity=fakeSheet([]),props={ORDERS_PROD_SHEET_ID:'prod-abcdefghijklmnopqrstuvw',ORDERS_PROD_API_KEY:key},used=new Set();
let opens=0,locks=0,bookName='Vishwakarma Enterprises – Estimate Register';
const ctx=vm.createContext({Date,console,SpreadsheetApp:{openById:()=>{opens++;return {getId:()=>props.ORDERS_PROD_SHEET_ID,getName:()=>bookName,getSheetByName:n=>n==='Estimate Register'?register:n==='Order Activity'?activity:null,insertSheet:()=>activity}},flush:()=>{}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>{props[k]=v}})},LockService:{getScriptLock:()=>({tryLock:()=>{locks++;return true},releaseLock:()=>{locks--}})},CacheService:{getScriptCache:()=>({get:k=>used.has(k)?'1':null,put:k=>used.add(k)})},Utilities:{Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(v,k)=>Array.from(createHmac('sha256',k).update(v).digest())},ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})}});
vm.runInContext(fs.readFileSync('apps-script/OrdersProduction.gs','utf8'),ctx);
let tests=0;
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);tests++},ok=(a,m)=>{assert.ok(a,m);tests++};
const call=(body)=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(body)}}));
let counter=0;
function envelope(p,overrides={}){const issuedAt=Date.now(),nonce=(++counter).toString(16).padStart(32,'0'),payload=JSON.stringify(p);return {version:1,mode:'PRODUCTION',issuedAt,nonce,payload,signature:createHmac('sha256',key).update('PRODUCTION\n'+issuedAt+'\n'+nonce+'\n'+payload).digest('hex'),...overrides}}
const list={action:'list',page:1,status:'ALL',query:''},detail={action:'detail',id:'VE-000001',reference:'VE-ABCDEFG1'},other={action:'detail',id:'VE-000002',reference:'VE-ABCDEFG2'};
eq(JSON.parse(ctx.doGet()),{ok:true,service:'orders-bridge',version:1,mode:'PRODUCTION'},'public health only');
eq(call(list).code,'DENIED','unsigned request');eq(opens,0,'unsigned cannot read sheet');
eq(call(envelope(list,{signature:'0'.repeat(64)})).code,'DENIED','wrong signature');
eq(call(envelope(list,{issuedAt:Date.now()-200000})).code,'DENIED','expired signature');
eq(call(envelope(list,{payload:JSON.stringify(detail)})).code,'DENIED','tampered action');
const beforeMode=opens;eq(call(envelope(list,{mode:'TEST'})).code,'DENIED','wrong mode rejected before sheet read');eq(opens,beforeMode,'mode guard pre-read');
bookName='Vishwakarma Enterprises – Estimate Register (TEST)';assert.throws(()=>ctx.setupOrders());bookName='Vishwakarma Enterprises – Estimate Register';eq(activity.data.length,0,'wrong book did not create or write history');
ctx.setupOrders();ctx.setupOrders();eq(props.ORDERS_BOUND_PROD_SHEET_ID,props.ORDERS_PROD_SHEET_ID,'bound production book');eq(activity.data.length,1,'idempotent setup');eq(JSON.stringify(register.data),original,'setup leaves original unchanged');
const beforeAnalyticsMissing=opens;
eq(call(envelope({action:'analytics',from:'2026-12-18',to:'2026-12-18'})).code,'BAD_REQUEST','analytics unavailable without helper');
eq(opens,beforeAnalyticsMissing,'missing helper rejects analytics before sheet read');
let d=call(envelope(list));eq(d.total,2,'list total');eq(d.count.UNCONFIRMED,2,'initial requests');ok(!('mobile'in d.orders[0])&&!('address'in d.orders[0])&&!('items'in d.orders[0]),'masked list');
eq(call(envelope({...list,query:'Buyer 2'})).total,1,'search');eq(call(envelope({...list,status:'COMPLETED'})).total,0,'filter');
let a=call(envelope(detail));eq(a.order.mobile,'9000000001','private detail');eq(a.order.status,'UNCONFIRMED','initial state');eq(a.order.allowed,['CONFIRMED','CANCELLED'],'allowed');
eq(call(envelope({...detail,reference:'VE-ABCDEFG2'})).code,'NOT_FOUND','wrong reference');
const change=(detail,revision,status,itemsPaise=null,deliveryPaise=null,note='')=>({...detail,action:'update',revision,status,itemsPaise,deliveryPaise,note});
eq(call(envelope(change(detail,0,'COMPLETED'))).code,'INVALID_TRANSITION','skip rejected');
eq(call(envelope(change(detail,0,'CONFIRMED',90000,1000))).code,'INVALID_AMOUNT','pickup fee rejected');
eq(call(envelope(change(detail,0,'CONFIRMED',null,0))).code,'INVALID_AMOUNT','pending amount rejected');
eq(call(envelope(change(detail,0,'CANCELLED'))).code,'NOTE_REQUIRED','cancel reason required');
const signed=envelope(change(detail,0,'CONFIRMED',90000,0,'=SUM(1+1)'));
a=call(signed);eq(a.order.status,'CONFIRMED','confirmed');eq(a.order.totalPaise,90000,'confirmed amount');eq(a.order.estimatePaise,90000,'original estimate unchanged');eq(activity.data[1][8],"'=SUM(1+1)",'formula-safe note');
eq(call(signed).code,'REPLAY','signed replay denied');
eq(call(envelope(change(detail,0,'CONFIRMED',90000,0))).code,'STALE','stale CAS');
eq(call(envelope(change(detail,1,'OUT_FOR_DELIVERY'))).code,'INVALID_TRANSITION','pickup cannot dispatch');
eq(call(envelope(change(detail,1,'READY',90000,0))).code,'INVALID_AMOUNT','cannot change totals after confirmation');
a=call(envelope(change(detail,1,'READY')));eq(a.order.status,'READY','pickup ready');
a=call(envelope(change(detail,2,'COMPLETED')));eq(a.order.status,'COMPLETED','completed');
eq(call(envelope(change(detail,3,'CANCELLED',null,null,'late'))).code,'INVALID_TRANSITION','terminal status');
a=call(envelope(change(other,0,'CONFIRMED',85000,5000)));eq(a.order.totalPaise,90000,'delivery explicit total');
a=call(envelope(change(other,1,'OUT_FOR_DELIVERY')));eq(a.order.status,'OUT_FOR_DELIVERY','dispatch');
a=call(envelope(change(other,2,'CANCELLED',null,null,'Buyer cancelled')));eq(a.order.status,'CANCELLED','cancelled');eq(a.order.totalPaise,90000,'confirmed historical amount preserved');
eq(call(envelope(list)).count.CANCELLED,1,'status persisted');eq(JSON.stringify(register.data),original,'order changes never write original register');eq(locks,0,'all locks released');

// Real signed admin cookie + real HMAC relay into mocked Google endpoint.
process.env.ADMIN_PASSWORD='only-test-password';process.env.GITHUB_CLIENT_SECRET='test-only';
const site='https://leafy-panda-558fad.netlify.app',url=site+'/api/admin-orders',env={CONTEXT:'production',ORDERS_PROD_REGISTER_URL:'https://script.google.com/macros/s/'+('A'.repeat(40))+'/exec',ORDERS_PROD_API_KEY:key};
const cookie=(await makeAdminCookie(new Request(url),process.env.ADMIN_PASSWORD)).split(';')[0];
let calls=0,scenario='normal',pending;
const handler=createOrdersHandler({env,requestFetch:async(u,o)=>{
 calls++;if(o.method==='POST'){eq(u,env.ORDERS_PROD_REGISTER_URL,'fixed endpoint');eq(o.redirect,'manual','manual redirect');pending=call(JSON.parse(o.body));if(scenario==='redirect')return new Response(null,{status:302,headers:{location:'https://evil.invalid/result'}});return new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/echo?user_content_key=fake'}})}
 eq(o.method,'GET','redirect GET not signed POST');eq(new URL(u).hostname,'script.googleusercontent.com','allowed redirect host');if(scenario==='nonce')pending.nonce='wrong';if(scenario==='mode')pending.mode='TEST';return Response.json(pending);
}});
const req=(p=list,opts={})=>handler(new Request(opts.url||url,{method:'POST',headers:{origin:site,'sec-fetch-site':'same-origin','content-type':'application/json',cookie,...opts.headers},body:JSON.stringify(p)}));
eq((await req(list,{headers:{cookie:''}})).status,401,'admin authentication');eq((await req(list,{headers:{origin:'https://evil.invalid'}})).status,403,'origin guard');eq((await req(list,{url:'https://deploy-preview-12--leafy-panda-558fad.netlify.app/api/admin-orders'})).status,403,'preview guard');
env.CONTEXT='deploy-preview';eq((await req()).status,403,'preview context blocked');env.CONTEXT='production';
eq((await req({...list,secret:'x'})).status,400,'unexpected keys');eq(calls,0,'no upstream on rejects');
const result=await req();eq(result.status,200,'valid signed relay');eq((await result.json()).count.COMPLETED,1,'verified relay list');eq(result.headers.get('cache-control'),'no-store','no cache');
scenario='redirect';eq((await req()).status,502,'external redirect denied');scenario='nonce';eq((await req()).status,502,'wrong response nonce denied');scenario='mode';eq((await req()).status,502,'wrong production response mode rejected');scenario='normal';
env.ORDERS_PROD_REGISTER_URL='https://evil.invalid';eq((await req()).status,503,'arbitrary endpoint rejected');
// Verify the owner's diagnostic can complete without returning/logging customer data.
props.ORDERS_PROD_BRIDGE_URL='https://script.google.com/macros/s/'+('X'.repeat(40))+'/exec';
ctx.Utilities.getUuid=()=> '12345678-1234-1234-1234-123456789abc';
let bridgeReply;ctx.UrlFetchApp={fetch:(u,o)=>{if(o.method==='post'){bridgeReply=call(JSON.parse(o.payload));return {getResponseCode:()=>302,getAllHeaders:()=>({Location:'https://script.googleusercontent.com/macros/echo?fake=1'})}}return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(bridgeReply)}}};
ctx.verifyOrdersBridge();eq(bridgeReply.orders.length,0,'diagnostic returns no customer rows');eq(JSON.stringify(register.data),original,'diagnostic is read only');
console.log(tests+' assertions passed: private register, immutable estimates, status transitions, HMAC and authenticated relay.');

// TEST integration is bound to exactly PR #12 and the already verified TEST bridge.
const preview='https://deploy-preview-12--leafy-panda-558fad.netlify.app';
const previewEndpoint='https://script.google.com/macros/s/AKfycbzPoQSJDzkrcrDnpO90JtMvnkXqSm_SfaiSk7nYtqlt2HYllYfF1L2kxe-PutTGfz5xxg/exec';
const pEnv={CONTEXT:'deploy-preview'};
let previewCalls=0;
const testHandler=createOrdersHandler({env:pEnv,requestFetch:async(u,o)=>{
 previewCalls++;eq(u,previewEndpoint,'preview can contact only fixed TEST endpoint');
 ok(o.method==='POST','preview POST');
 const envelope=JSON.parse(o.body);
 eq(envelope.signature,createHmac('sha256',key).update(envelope.issuedAt+'\n'+envelope.nonce+'\n'+envelope.payload).digest('hex'),'preview uses dedicated test key');
 eq(envelope.mode,undefined,'TEST envelope has no production mode');
 // Mock the legacy TEST read-only bridge, using a separate response contract.
 const d=call({version:1,mode:'PRODUCTION',issuedAt:envelope.issuedAt,nonce:envelope.nonce,payload:envelope.payload,signature:createHmac('sha256',key).update('PRODUCTION\n'+envelope.issuedAt+'\n'+envelope.nonce+'\n'+envelope.payload).digest('hex')});delete d.mode;return Response.json(d);
}});
const preq=(origin=preview,requestOrigin=origin,auth=cookie,action=list)=>testHandler(new Request(origin+'/api/admin-orders',{method:'POST',headers:{origin:requestOrigin,'sec-fetch-site':'same-origin','content-type':'application/json',cookie:auth},body:JSON.stringify(action)}));
eq((await preq()).status,503,'no preview key: fail closed; never use prod key');
pEnv.ORDERS_TEST_API_KEY=key;
pEnv.ORDERS_PROD_REGISTER_URL=env.ORDERS_PROD_REGISTER_URL;pEnv.ORDERS_PROD_API_KEY='b'.repeat(64);
eq((await preq()).status,503,'mixed deployment credentials rejected');
delete pEnv.ORDERS_PROD_REGISTER_URL;delete pEnv.ORDERS_PROD_API_KEY;
eq((await preq(preview,preview,'')).status,401,'preview requires admin session');
eq((await preq(preview,'https://evil.invalid')).status,403,'preview denies cross-origin');
eq((await preq('https://deploy-preview-13--leafy-panda-558fad.netlify.app')).status,403,'other previews denied');
eq((await preq(site)).status,403,'deploy preview context cannot use production hostname');
pEnv.CONTEXT='production';
eq((await preq()).status,403,'production context cannot use preview host');
eq((await preq(site)).status,503,'production cannot use TEST secret');
delete pEnv.ORDERS_TEST_API_KEY;
pEnv.ORDERS_PROD_REGISTER_URL=previewEndpoint;pEnv.ORDERS_PROD_API_KEY=key;
eq((await preq(site)).status,503,'production cannot use TEST endpoint');
delete pEnv.ORDERS_PROD_REGISTER_URL;delete pEnv.ORDERS_PROD_API_KEY;pEnv.ORDERS_TEST_API_KEY=key;
eq(previewCalls,0,'rejected preview requests never contact Google');
pEnv.CONTEXT='deploy-preview';
const previewResult=await preq();eq(previewResult.status,200,'authenticated TEST list via fixed endpoint');eq((await previewResult.json()).count.COMPLETED,1,'TEST authenticated results');
// Real Netlify Functions runtime need not expose build-time CONTEXT.
delete pEnv.CONTEXT;
eq((await preq()).status,200,'TEST succeeds without build-time CONTEXT');
eq((await preq(site)).status,503,'TEST secret cannot service production even without CONTEXT');
eq((await preq('https://deploy-preview-99--leafy-panda-558fad.netlify.app')).status,403,'other preview rejected without CONTEXT');
eq((await preq(preview,preview,'')).status,401,'authentication still required without CONTEXT');
delete env.CONTEXT;env.ORDERS_PROD_REGISTER_URL='https://script.google.com/macros/s/'+('A'.repeat(40))+'/exec';
eq((await req()).status,200,'production succeeds without build-time CONTEXT');
env.ORDERS_TEST_API_KEY=key;eq((await req()).status,503,'production mixed secrets rejected without CONTEXT');
console.log(tests+' total assertions passed including actual runtime and isolation.');


// Installing the optional analytics helper enables only its signed read-only action.
vm.runInContext(fs.readFileSync('apps-script/SalesAnalytics.gs','utf8'),ctx);
const reportDay=new Date(Date.parse(activity.data[3][3])+19800000).toISOString().slice(0,10);
const historyBeforeReport=JSON.stringify(activity.data);
const report=call(envelope({action:'analytics',from:reportDay,to:reportDay}));
eq(report.ok,true,'signed analytics succeeds after helper install');
eq(report.analytics.current.orders,1,'only completed orders count');
eq(report.analytics.current.value,90000,'completed order value');
eq(JSON.stringify(activity.data),historyBeforeReport,'analytics never writes activity');
eq(JSON.stringify(register.data),original,'analytics never writes register');
eq(call(envelope(list)).total,2,'legacy list still works after helper install');
console.log('PASS: optional analytics helper installed or absent, signed report remains read-only and existing orders unaffected.');
