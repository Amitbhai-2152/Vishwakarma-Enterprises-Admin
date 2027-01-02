import {cleanMeteredServiceLines,SERVICE_LIMITS} from './service-billing-model.mjs';
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const fail=()=>{throw Error('BAD_REQUEST');};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=SERVICE_LIMITS.subtotalPaise;
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
// Release is deliberately impossible until all downstream consumers are tested.
export const staffServiceReleaseReady=()=>false;
export function prepareServiceSubmission(b,reference){
 const r=b?.request,e=r?.estimate,c=r?.contact,w=r?.version===4;
 if(!exact(b,['action','origin','channel','grant','expiresAt','request','overrides','services',...(w?['walkInPayment']:[])])||
 !exact(r,['version','requestId','estimate','contact','requestedCode'])||![1,2,4].includes(r.version)||! /^[a-f0-9]{32}$/.test(r.requestId)||r.requestedCode!==''||
 !exact(e,['schemaVersion','reference','createdAt','currency','items','knownSubtotalPaise','unpricedItems','discountPaise','netItemsPaise','offer','delivery','status'])||e.reference!==reference||e.schemaVersion!==2||!text(e.createdAt,30)||!Number.isFinite(Date.parse(e.createdAt))||
 e.currency!=='INR'||e.status!=='unconfirmed'||e.unpricedItems!==0||e.discountPaise!==0||e.offer!==null||
 !exact(e.delivery,['method','feePaise'])||e.delivery.method!=='pickup'||e.delivery.feePaise!==0||
 !exact(c,['name','mobile','address','note'])||!text(c.note,180)||!text(c.address,280)||r.version===2&&!c.address.trim()||
 (w?c.name!==''||c.mobile!==''||c.address!=='':!text(c.name,72)||!c.name.trim()||/^TEST STAFF$/i.test(c.name.trim())||typeof c.mobile!=='string'||! /^[6-9][0-9]{9}$/.test(c.mobile)||c.mobile==='9000000000')||
 !Array.isArray(e.items)||!Array.isArray(b.overrides)||b.overrides.length>e.items.length)fail();
 const seen=new Map();let subtotal=0;
 for(const i of e.items){
  if(!exact(i,['productId','brand','size','occurrence','unit','quantity','unitMrpPaise','amountPaise'])||!text(i.productId,80)||!i.productId||!text(i.brand,120)||!text(i.size,120)||!Number.isInteger(i.occurrence)||i.occurrence<0||i.occurrence>100||!['piece','meter','kg','litre','box'].includes(i.unit)||/^(DEMO-|SVC-)/.test(i.productId)||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>9999||!positive(i.unitMrpPaise)||!positive(i.amountPaise)||i.amountPaise!==i.unitMrpPaise*i.quantity)fail();
  const k=JSON.stringify([i.productId,i.brand,i.size,i.occurrence,i.unit]);if(seen.has(k))fail();seen.set(k,i);subtotal+=i.amountPaise;
 }
 const overridden=new Set();
 for(const o of b.overrides){
  if(!exact(o,['productId','brand','size','occurrence','unit','expectedMrpPaise','sellingPaise'])||!(o.expectedMrpPaise===null||positive(o.expectedMrpPaise))||!positive(o.sellingPaise)||o.sellingPaise>SERVICE_LIMITS.ratePaise||o.expectedMrpPaise===o.sellingPaise)fail();
  const k=JSON.stringify([o.productId,o.brand,o.size,o.occurrence,o.unit]);
  if(overridden.has(k)||seen.get(k)?.unitMrpPaise!==o.sellingPaise)fail();overridden.add(k);
 }
 subtotal+=cleanMeteredServiceLines(b.services,e.items.length).subtotalPaise;
 if(!positive(subtotal)||e.knownSubtotalPaise!==subtotal||e.netItemsPaise!==subtotal)fail();
 return {request:r,overrides:b.overrides,services:b.services};
}
