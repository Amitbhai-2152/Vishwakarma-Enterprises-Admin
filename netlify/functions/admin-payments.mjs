import {withGithubRenewal} from './lib/github-renewal.mjs';
import {randomBytes,createHmac} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {clientAction,verifiedOrder,checkedSummary,checkedEntry,paymentState,orderKey,MAX,reminderMobile} from './lib/payment-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const APP_URL=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
export const config={path:'/api/admin-payments',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function readJSON(r,max){const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');const decoder=new TextDecoder('utf-8',{fatal:true});let n=0,s='';try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('RESPONSE');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}}
async function send(fetcher,url,key,mode,body,clock,signal){
 const issuedAt=clock(),nonce=randomBytes(16).toString('hex'),payload=JSON.stringify(body),prefix=mode==='PRODUCTION'?'PRODUCTION':'VE_PAYMENTS_PROD_V1',signature=createHmac('sha256',key).update([prefix,issuedAt,nonce,payload].join('\n')).digest('hex');
 let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,mode,issuedAt,nonce,payload,signature})});
 if([302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error('RESPONSE');r=await fetcher(u.href,{method:'GET',redirect:'error',signal});}
 if(!r.ok)throw Error('HTTP');const d=await readJSON(r,1400000);if(d?.ok===false&&d.code==='DENIED')throw Error('DENIED');if(d?.version!==1||d.mode!==mode||d.nonce!==nonce)throw Error('RESPONSE');if(d.ok!==true)throw Error(typeof d.code==='string'&&['CONFLICT','REQUEST_CONFLICT','SCHEMA','CAPACITY','BUSY','NOT_BOUND','BAD_REQUEST','REPLAY','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED','NOT_FOUND','INITIAL_CONFLICT','STAFF_PAYMENT_DISABLED','STALE','INVALID_TRANSITION','INVALID_AMOUNT'].includes(d.code)?d.code:'UNAVAILABLE');return d;
}
export function createPaymentsHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.PAYMENTS_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const pk=env.PAYMENTS_PROD_KEY,pu=env.PAYMENTS_PROD_URL,ok=env.ORDERS_PROD_API_KEY,ou=env.ORDERS_PROD_REGISTER_URL;
  if(!/^[a-f0-9]{64}$/.test(pk||'')||!APP_URL.test(pu||'')||!(/^[a-f0-9]{64}$/.test(ok||''))||!APP_URL.test(ou||'')||pk===ok||pu===ou||env.ORDERS_TEST_API_KEY||[env.COSTS_PROD_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY].includes(pk)||[env.COSTS_PROD_URL,env.ORDERS_TEST_REGISTER_URL].includes(pu))return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=clientAction(await readJSON(req,5000));}catch{return fail(400,'BAD_REQUEST');}
  let stage='ORDERS';
  try{
   const signal=AbortSignal.timeout(24000);
   if(p.action==='list'){
    const d=await send(fetcher,ou,ok,'PRODUCTION',{action:'list',page:p.page,status:'ALL',query:p.query},clock,signal);
    if(!Array.isArray(d.orders)||d.orders.length>25||d.pageSize!==25||!Number.isInteger(d.page)||d.page<1||!Number.isInteger(d.total)||d.total<0||d.total>10000)throw Error('RESPONSE');
    const orders=d.orders.map(o=>({...verifiedOrder(o),buyer:String(o.buyer??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,72),created:typeof o.created==='string'&&Number.isFinite(Date.parse(o.created))?new Date(o.created).toISOString():null}));
    if(new Set(orders.map(orderKey)).size!==orders.length)throw Error('RESPONSE');stage='PAY';
    const q=await send(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'summary',orders:orders.map(o=>({id:o.id,reference:o.reference}))},clock,signal);
    if(!Array.isArray(q.summaries)||q.summaries.length!==orders.length||!Number.isSafeInteger(q.allNet)||q.allNet<0||q.allNet>MAX*10000)throw Error('RESPONSE');
    const map=new Map(q.summaries.map(s=>{const x=checkedSummary(s);return [orderKey(x),x];}));if(map.size!==orders.length)throw Error('RESPONSE');
    return reply(200,{ok:true,page:d.page,total:d.total,pageSize:25,allNet:q.allNet,rows:orders.map(o=>paymentState(o,map.get(orderKey(o))||(()=>{throw Error('RESPONSE')})()))});
   }
   const d=await send(fetcher,ou,ok,'PRODUCTION',{action:'detail',id:p.id,reference:p.reference},clock,signal),o=verifiedOrder(d.order);
   if(o.id!==p.id||o.reference!==p.reference)throw Error('RESPONSE');stage='PAY';
   if(p.action==='reminder'){
    const q=await send(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'summary',orders:[{id:o.id,reference:o.reference}]},clock,signal);
    if(!Array.isArray(q.summaries)||q.summaries.length!==1)throw Error('RESPONSE');
    const s=checkedSummary(q.summaries[0]);if(orderKey(s)!==orderKey(o))throw Error('RESPONSE');
    const state=paymentState(o,s);if(!['PARTIAL','UNPAID'].includes(state.state)||!state.outstanding)return fail(409,'NO_DUE');
    const mobile=reminderMobile(d.order.mobile);if(!mobile)return fail(409,'NO_MOBILE');
    return reply(200,{ok:true,reference:o.reference,outstanding:state.outstanding,mobile});
   }
   const body=p.action==='history'?{action:'history',id:o.id,reference:o.reference}:{...p,order:o};
   const q=await send(fetcher,pu,pk,'PAYMENTS_PRODUCTION',body,clock,signal),s=checkedSummary(q.summary);
   if(s.id!==o.id||s.reference!==o.reference)throw Error('RESPONSE');
   if(p.action==='history'){if(!Array.isArray(q.entries)||q.entries.length>200||q.entries.length!==s.revision)throw Error('RESPONSE');const entries=q.entries.map(checkedEntry);if(entries.reduce((n,e)=>n+e.delta,0)!==s.net)throw Error('RESPONSE');return reply(200,{ok:true,order:paymentState(o,s),entries});}
   const e=checkedEntry(q.entry);if(e.eventId!==p.requestId||e.revision!==p.revision+1||e.kind!==p.kind||e.target!==p.target||(p.kind!=='VOID'&&(e.amount!==p.amount||e.method!==p.method)))throw Error('RESPONSE');
   return reply(200,{ok:true,order:paymentState(o,s),entry:e});
  }catch(e){const code=e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':e.message;const safe=['CONFLICT','REQUEST_CONFLICT','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED','CAPACITY','BUSY','SCHEMA','NOT_BOUND','REPLAY','BAD_REQUEST'];if(stage==='PAY'&&safe.includes(code))return fail(['CONFLICT','REQUEST_CONFLICT','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED'].includes(code)?409:503,code);return fail(502,stage+'_'+(['DENIED','TIMEOUT','HTTP','NOT_FOUND'].includes(code)?code:'RESPONSE'));}
 };
}
export {send as sendPaymentBridge};
export default withGithubRenewal(createPaymentsHandler());
