// Initial staff checkout collections only. Existing Orders/Payments endpoints remain authoritative.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {exact,amount,ref,token,verifiedOrder,checkedSummary,checkedEntry,txt} from './payment-model.mjs';
import {sendPaymentBridge} from '../admin-payments.mjs';
const METHODS=['CASH','UPI','BANK'];
const URL_RE=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
const hex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hmac=(key,text)=>createHmac('sha256',key).update(text).digest('hex');
const deny=code=>{throw Error(code);};
export const staffPaymentEnabled=env=>env.STAFF_PAYMENT_PROD_ENABLED==='true'&&env.PAYMENTS_PROD_ENABLED==='true';
const walkInHash=(payment,key)=>createHmac('sha256',key).update('VE_WALK_IN_PAYMENT_V1\n'+JSON.stringify(payment)).digest('hex');
export function ticketForRegistration(request,grant,key,walkInPayment=null,serviceBilling=false){
 const e=request?.estimate,items=e?.netItemsPaise,delivery=e?.delivery?.feePaise;
 if(!ref(e?.reference)||!token(request?.requestId)||!amount(items)||!amount(delivery)||!amount(items+delivery))return null;
 let proof={reference:e.reference,requestId:request.requestId,items,delivery};
 if(request.version===4){try{const payment=cleanInitialPayment(walkInPayment,items+delivery);if(payment.mode!=='full'||delivery!==0)return null;proof.walkInHash=walkInHash(payment,key);}catch{return null;}}
 if(serviceBilling===true)proof.serviceBilling=true;
 const payload=Buffer.from(JSON.stringify(proof)).toString('base64url');
 return payload+'.'+hmac(key,'VE_STAFF_PAYMENT_TICKET_V1\n'+grant+'\n'+payload);
}
export function readPaymentTicket(ticket,grant,key){
 if(typeof ticket!=='string'||ticket.length>512)return null;
 const parts=ticket.split('.');if(parts.length!==2||! /^[A-Za-z0-9_-]+$/.test(parts[0])||!hex64(parts[1]))return null;
 const expected=hmac(key,'VE_STAFF_PAYMENT_TICKET_V1\n'+grant+'\n'+parts[0]);
 if(!timingSafeEqual(Buffer.from(expected),Buffer.from(parts[1])))return null;
 try{const p=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));return exact(p,['reference','requestId','items','delivery',...(Object.hasOwn(p,'walkInHash')?['walkInHash']:[]),...(Object.hasOwn(p,'serviceBilling')?['serviceBilling']:[])])&&(!Object.hasOwn(p,'walkInHash')||hex64(p.walkInHash)&&p.delivery===0)&&(!Object.hasOwn(p,'serviceBilling')||p.serviceBilling===true&&p.delivery===0)&&ref(p.reference)&&token(p.requestId)&&amount(p.items)&&amount(p.delivery)&&amount(p.items+p.delivery)?p:null;}catch{return null;}
}
export function cleanInitialPayment(p,total){
 if(!exact(p,['mode','allocations','note'])||!['full','partial','unpaid'].includes(p.mode)||!txt(p.note,180)||!Array.isArray(p.allocations)||p.allocations.length>3||!amount(total))deny('BAD_REQUEST');
 const seen=new Set();
 const allocations=p.allocations.map(a=>{
  if(!exact(a,['method','amount'])||!METHODS.includes(a.method)||seen.has(a.method)||!amount(a.amount)||a.amount<=0)deny('BAD_REQUEST');seen.add(a.method);return {method:a.method,amount:a.amount};
 }).sort((a,b)=>METHODS.indexOf(a.method)-METHODS.indexOf(b.method));
 const paid=allocations.reduce((sum,a)=>sum+a.amount,0);
 if(!amount(paid)||paid>total||p.mode==='full'&&(paid!==total||paid===0)||p.mode==='partial'&&(paid===0||paid>=total)||p.mode==='unpaid'&&paid!==0)deny('AMOUNT');
 return {mode:p.mode,allocations,note:p.note.trim()};
}
function config(env){
 if(!staffPaymentEnabled(env))deny('STAFF_PAYMENT_DISABLED');
 const pk=env.PAYMENTS_PROD_KEY,pu=env.PAYMENTS_PROD_URL,ok=env.ORDERS_PROD_API_KEY,ou=env.ORDERS_PROD_REGISTER_URL;
 if(!hex64(pk)||!hex64(ok)||!URL_RE.test(pu||'')||!URL_RE.test(ou||'')||pu===ou||pk===ok||env.ORDERS_TEST_API_KEY||
 [env.COSTS_PROD_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY,env.STAFF_PRICE_TEST_BRIDGE_KEY,env.PAYMENTS_TEST_KEY].includes(pk)||
 [env.COSTS_PROD_URL,env.ORDERS_TEST_REGISTER_URL,env.PAYMENTS_TEST_URL].includes(pu))deny('CONFIG');
 return {pk,pu,ok,ou};
}
export function initialEventId(order,method){
 return hmac('VE_STAFF_INITIAL_RECEIPT_V1',order.id+'\n'+order.reference+'\n'+method).slice(0,32);
}
export async function recordStaffInitialPayment({env,fetcher,clock,proof,payment,confirm=false}){
 const {pk,pu,ok,ou}=config(env),total=proof.items+proof.delivery,p=cleanInitialPayment(payment,total);
 if(proof.walkInHash&&(p.mode!=='full'||walkInHash(p,env.STAFF_PRICE_PROD_BRIDGE_KEY)!==proof.walkInHash))deny('AMOUNT');
 const signal=AbortSignal.timeout(24000);
 const list=await sendPaymentBridge(fetcher,ou,ok,'PRODUCTION',{action:'list',page:1,status:'ALL',query:proof.reference},clock,signal);
 if(!Array.isArray(list.orders)||list.total!==1||list.orders.length!==1||list.orders[0]?.reference!==proof.reference)deny('ORDER_NOT_FOUND');
 const match=verifiedOrder(list.orders[0]);
 const detail=await sendPaymentBridge(fetcher,ou,ok,'PRODUCTION',{action:'detail',id:match.id,reference:proof.reference},clock,signal);
 let raw=detail.order,o=verifiedOrder(raw);
 if(o.id!==match.id||o.reference!==proof.reference||raw.staffOrder!==true||Boolean(proof.serviceBilling)!==(raw.serviceOrder===true))deny('ORDER_NOT_STAFF');
 if(raw.estimatePaise!==proof.items)deny('TOTAL_CHANGED');
 const anonymous=String(raw.buyer??'').replace(/^'/,'')==='Walk-in Customer'&&raw.mobile===''&&raw.method==='pickup';
 if(anonymous!==Boolean(proof.walkInHash))deny('ORDER_NOT_STAFF');
 if(o.status==='UNCONFIRMED'&&confirm===true){
  if(raw.revision!==0||!Array.isArray(raw.allowed)||!raw.allowed.includes('CONFIRMED')||!['pickup','delivery'].includes(raw.method)||raw.method==='pickup'&&proof.delivery!==0)deny('ORDER_STATUS');
  // Read-only ledger preflight before any confirmation. No confirmation while the
  // existing Payments script is disabled, unreachable, or already has history.
  const probe=await sendPaymentBridge(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'staffInitialProbe',id:o.id,reference:o.reference},clock,signal);
  const prior=checkedSummary(probe.summary);
  if(prior.id!==o.id||prior.reference!==o.reference||prior.revision!==0||prior.net!==0||prior.total!==null)deny('INITIAL_CONFLICT');
  await sendPaymentBridge(fetcher,ou,ok,'PRODUCTION',{action:'update',id:o.id,reference:o.reference,revision:raw.revision,status:'CONFIRMED',itemsPaise:proof.items,deliveryPaise:proof.delivery,note:'Shop sale confirmed at checkout'},clock,signal);
  const checked=await sendPaymentBridge(fetcher,ou,ok,'PRODUCTION',{action:'detail',id:o.id,reference:o.reference},clock,signal);
  const next=verifiedOrder(checked.order);
  if(next.id!==o.id||next.reference!==o.reference||checked.order.staffOrder!==true||Boolean(proof.serviceBilling)!==(checked.order.serviceOrder===true))deny('ORDER_NOT_STAFF');
  raw=checked.order;o=next;
 }
 if(o.status!=='CONFIRMED')deny('ORDER_STATUS');
 if(o.totalPaise!==total||raw.itemsPaise!==proof.items||raw.deliveryPaise!==proof.delivery||raw.estimatePaise!==proof.items)deny('TOTAL_CHANGED');
 const data=await sendPaymentBridge(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'staffInitial',id:o.id,reference:o.reference,order:o,...p},clock,signal);
 const summary=checkedSummary(data.summary),paid=p.allocations.reduce((n,a)=>n+a.amount,0);
 if(summary.id!==o.id||summary.reference!==o.reference||summary.revision!==p.allocations.length||summary.net!==paid||summary.total!==(paid?total:null)||!Array.isArray(data.entries)||data.entries.length!==p.allocations.length)deny('RESPONSE');
 for(let i=0;i<p.allocations.length;i++){const a=p.allocations[i],e=checkedEntry(data.entries[i]);if(e.eventId!==initialEventId(o,a.method)||e.revision!==i+1||e.kind!=='RECEIPT'||e.amount!==a.amount||e.method!==a.method||e.note!==(i===0?p.note:'')||e.voided)deny('RESPONSE');}
 return {ok:true,reference:o.reference,totalPaise:total,paidPaise:paid,duePaise:total-paid};
}
