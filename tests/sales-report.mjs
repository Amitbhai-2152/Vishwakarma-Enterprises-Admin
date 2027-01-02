import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {checkedReport,validAnalytics} from '../netlify/functions/lib/sales-report.mjs';
import {validateAction,createOrdersHandler} from '../netlify/functions/admin-orders.mjs';
import {makeAdminCookie} from '../netlify/functions/lib/session.mjs';
const ctx=vm.createContext({console});vm.runInContext(fs.readFileSync(new URL('../apps-script/OrdersProduction.gs',import.meta.url),'utf8')+'\n'+fs.readFileSync(new URL('../apps-script/SalesAnalytics.gs',import.meta.url),'utf8'),ctx);
const p={action:'analytics',from:'2026-12-26',to:'2026-12-27'};
assert.equal(validAnalytics(p),true);assert.equal(validAnalytics({...p,from:'2026-02-30'}),false);assert.equal(validAnalytics({...p,from:'2020-01-01'}),false);assert.equal(validAnalytics({...p,write:true}),false);assert.deepEqual(validateAction(p),p);
const rows=new Map(),history=new Map(),items=[];function order(id,created,method,status,at,amount,staff=false){
 const row=[];row[0]=id;row[3]=created;row[5]='PRIVATE BUYER';row[6]='PRIVATE MOBILE';row[7]=method;row[12]=5;rows.set(id,{row,index:items.length+2});items.push([JSON.stringify([{productId:'P1',name:'Pipe',brand:'Brand',quantity:2,...(staff?{staffActor:'Amitbhai-2152',priceSource:'STAFF_OVERRIDE',catalogueMrpPaise:9000,sellingPricePaise:8000}:{})},{productId:'P1',name:'Pipe',brand:'Brand',quantity:3,...(staff?{staffActor:'Amitbhai-2152',priceSource:'CATALOGUE',catalogueMrpPaise:9000,sellingPricePaise:9000}:{})}])]);if(status!=='UNCONFIRMED')history.set(id,[{status,at,totalPaise:amount,itemsPaise:amount-(method==='delivery'?100:0),deliveryPaise:method==='delivery'?100:0}]);}
order('a','2026-12-23T00:00:00Z','delivery','COMPLETED','2026-12-25T18:45:00Z',10000,true);
order('b','2026-12-26T04:00:00Z','pickup','COMPLETED','2026-12-27T14:00:00Z',20000);
order('c','2026-12-26T05:00:00Z','pickup','CANCELLED','2026-12-26T09:00:00Z',50000);
order('d','2026-12-27T05:00:00Z','pickup','UNCONFIRMED',null,0);
order('e','2026-12-23T00:00:00Z','pickup','COMPLETED','2026-12-25T04:00:00Z',7000);
const register={getRange(i,col,n,w){assert.equal(col,19);assert.equal(w,1);return {getValues:()=>items.slice(i-2,i-2+n)};}};
Object.assign(ctx,{p,register,rows,history});const raw=JSON.parse(vm.runInContext('JSON.stringify(analyticsReport(p,register,rows,history).analytics)',ctx));const a=checkedReport(raw,p);
assert.equal(a.current.value,30000);assert.equal(a.current.orders,2);assert.equal(a.previous.value,7000);assert.equal(a.requested.current,3);assert.equal(a.status.COMPLETED,1);assert.equal(a.status.CANCELLED,1);assert.equal(a.daily[0].value,10000);assert.equal(a.channels.shop.value,10000);assert.equal(a.channels.standard.value,20000);assert.equal(a.methods.delivery,1);assert.equal(a.products[0].orders,2);assert.equal(a.current.discount,1000);assert(!JSON.stringify(a).includes('PRIVATE'));
assert.throws(()=>checkedReport({...raw,current:{...raw.current,value:60000}},p));assert.throws(()=>checkedReport({...raw,daily:[]},p));
const empty=JSON.parse(vm.runInContext('JSON.stringify(analyticsReport(p,register,new Map(),new Map()).analytics)',ctx));assert.equal(checkedReport(empty,p).current.value,0);
process.env.ADMIN_PASSWORD='test-password-only';process.env.GITHUB_CLIENT_SECRET='test-secret-only';
const site='https://leafy-panda-558fad.netlify.app',url=site+'/api/admin-orders',cookie=(await makeAdminCookie(new Request(url),process.env.ADMIN_PASSWORD)).split(';')[0];
let calls=0;const handler=createOrdersHandler({env:{ORDERS_PROD_API_KEY:'a'.repeat(64),ORDERS_PROD_REGISTER_URL:'https://script.google.com/macros/s/'+ 'a'.repeat(40)+'/exec'},requestFetch:async(u,opts)=>{calls++;const env=JSON.parse(opts.body);assert.equal(JSON.parse(env.payload).action,'analytics');return Response.json({ok:true,version:1,mode:'PRODUCTION',nonce:env.nonce,analytics:raw});}});
const req=(origin,auth=true)=>new Request(origin+'/api/admin-orders',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(auth?{Cookie:cookie}:{})},body:JSON.stringify(p)});
assert.equal((await handler(req(site,false),{})).status,401);assert.equal((await handler(req('https://deploy-preview-12--leafy-panda-558fad.netlify.app'),{})).status,403);assert.equal(calls,0);const res=await handler(req(site),{});assert.equal(res.status,200);assert.equal((await res.json()).analytics.current.value,30000);assert.equal(calls,1);
console.log('PASS: IST completion boundaries, cancellations excluded, request cohorts, comparison, product dedupe, channel separation, empty report, strict sums, signed production-only read, auth and preview denial.');

const service={kind:'service',serviceId:'SVC-BOREWELL',unit:'foot',quantity:10,unitPricePaise:500,amountPaise:5000,name:'Borewell service',nameHi:'बोरिंग सेवा',priceSource:'STAFF_SERVICE',staffActor:'Amitbhai-2152'};
order('f','2026-12-26T04:00:00Z','pickup','COMPLETED','2026-12-26T12:00:00Z',5000);items.at(-1)[0]=JSON.stringify([service]);rows.get('f').row[12]=0;
order('g','2026-12-26T04:00:00Z','pickup','COMPLETED','2026-12-26T12:00:00Z',7000);items.at(-1)[0]=JSON.stringify([service,{kind:'product',productId:'P1',name:'Pipe',brand:'Brand',quantity:1,amountPaise:2000,sellingPricePaise:2000,catalogueMrpPaise:3000,priceSource:'STAFF_OVERRIDE',staffActor:'Amitbhai-2152'}]);rows.get('g').row[12]=0;
order('h','2026-12-26T04:00:00Z','pickup','COMPLETED','2026-12-26T12:00:00Z',5000);items.at(-1)[0]=JSON.stringify([{...service,quantity:11}]);rows.get('h').row[12]=0;
const serviceReport=checkedReport(JSON.parse(vm.runInContext('JSON.stringify(analyticsReport(p,register,rows,history).analytics)',ctx)),p);
assert.equal(serviceReport.current.value,47000);assert.equal(serviceReport.channels.shop.value,22000);assert.equal(serviceReport.channels.unknown.value,5000);assert.equal(serviceReport.serviceTotals.orders,2);assert.equal(serviceReport.serviceTotals.revenue,10000);assert.equal(serviceReport.serviceTotals.unclassifiedOrders,1);assert.equal(serviceReport.products[0].orders,3);assert.equal(serviceReport.products.length,1);assert.equal(serviceReport.serviceTotals.byService[0].orders,2);
assert.throws(()=>checkedReport({...serviceReport,serviceTotals:{...serviceReport.serviceTotals,revenue:1}},p));
console.log('PASS: service revenue separated, mixed sales counted once, services excluded from product rankings and corrupt rows isolated.');
