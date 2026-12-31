import {staffPaymentEnabled,cleanInitialPayment,ticketForRegistration,readPaymentTicket,recordStaffInitialPayment} from './lib/staff-payment.mjs';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {verifyStaffCode} from './lib/staff-price-code.mjs';
import {staffCodeProductionAllowed} from './admin-staff-price-code.mjs';
export const config={path:'/api/admin-staff-production',method:['POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hmac=(key,s)=>createHmac('sha256',key).update(s).digest('hex');
const equal=(a,b)=>hex(a,64)&&hex(b,64)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const origin='https://vishwakarma-enterprises.navodaya2152.workers.dev';
// Pinned to the existing production estimate endpoint, never a caller or TEST URL.
const url='https://script.google.com/macros/s/AKfycbyS_TyC3UeD6q8qKuU-cPwBNnjFibHpZRyaj1Utz2b3l4hKbcHF-J6oP6rrzLoId9c/exec';
function realOrderOnly(request,overrides){
  const e=request?.estimate,c=request?.contact,d=request?.deliveryLocation;
  const walkIn=request?.version===4;
  return [1,2,3,4].includes(request?.version)&&hex(request.requestId,32)&&typeof e?.reference==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(e.reference)&&
    (walkIn?c?.name===''&&c.mobile===''&&c.address===''&&e.delivery?.method==='pickup'&&e.delivery?.feePaise===0&&d===undefined:typeof c?.name==='string'&&c.name.trim()!==''&&!/^TEST STAFF$/i.test(c.name.trim())&&c.mobile!=='9000000000')&&d?.pin!=='123456'&&!['काल्पनिक गाँव','Fictional TEST village'].includes(d?.village)&&
    Array.isArray(e.items)&&e.items.length>0&&e.items.length<=100&&e.items.every(i=>typeof i?.productId==='string'&&!i.productId.startsWith('DEMO-'))&&
    e.unpricedItems===0&&Number.isSafeInteger(e.delivery?.feePaise)&&e.delivery.feePaise>=0&&
    Array.isArray(overrides)&&overrides.length<=100&&overrides.every(i=>typeof i?.productId==='string'&&!i.productId.startsWith('DEMO-'));
}
function signedEnvelope(key,epoch,bridge,body,now){
  const e={bridge,epoch,issuedAt:now,nonce:randomBytes(16).toString('hex'),payload:JSON.stringify(body)};
  e.signature=hmac(key,['STAFF_PRICE_PROD_V1',e.bridge,e.epoch,e.issuedAt,e.nonce,e.payload].join('\n'));
  return e;
}
async function read(req){
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))throw Error();
  const reader=req.body?.getReader();if(!reader)throw Error();let n=0,s='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>65000){await reader.cancel();throw Error();}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}
}
async function send(url,envelope,fetcher){
  const signal=AbortSignal.timeout(15000);
  let r=await fetcher(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(envelope),redirect:'manual',signal});
  if([302,303].includes(r.status)){
    const u=new URL(r.headers.get('location')||'');
    if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error('REGISTER_RESPONSE');
    r=await fetcher(u.href,{redirect:'error',signal});
  }
  if(!r.ok)throw Error('REGISTER_HTTP');
  try{return await r.json();}catch{throw Error('REGISTER_RESPONSE');}
}
export function createStaffProductionHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,clock=Date.now,fetcher=fetch}={}){
  return async(req,context)=>{
    if(req.method!=='POST')return reply(405,{ok:false,code:'METHOD'});
    const key=env.STAFF_PRICE_PROD_BRIDGE_KEY,epoch=env.STAFF_PRICE_PROD_EPOCH;
    if(!staffCodeProductionAllowed(new URL(req.url).origin,context,env)||env.STAFF_PRICE_PROD_BRIDGE_ENABLED!=='true')return reply(403,{ok:false,code:'STAFF_DISABLED'});
    if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
    if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
    const owner=await readOwner(req),now=clock();
    if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||(owner.accessExpiresAt!==0&&(!Number.isFinite(owner.accessExpiresAt)||owner.accessExpiresAt<=now)))return reply(403,{ok:false,code:'GITHUB_AUTH'});
    // Configuration details are classified only for an authenticated owner; values never returned.
    if(!hex(key,64)||!hex(epoch,32)||key===env.STAFF_PRICE_PROD_CODE_KEY||key===env.STAFF_PRICE_TEST_BRIDGE_KEY||epoch===env.STAFF_PRICE_TEST_EPOCH)return reply(403,{ok:false,code:'STAFF_KEY_CONFIG'});
    let b;try{b=await read(req);}catch{return reply(400,{ok:false,code:'BAD_REQUEST'});}
    if(b?.origin!==origin||!hex(b?.channel,32))return reply(403,{ok:false,code:'ORIGIN'});
    const binding=hmac(key,'VE_STAFF_PROD_SESSION_V1\n'+(req.headers.get('cookie')||''));
    const grantSig=exp=>hmac(key,['VE_STAFF_PROD_GRANT_V1',epoch,origin,b.channel,binding,exp].join('\n'));
    if(b.action==='unlock'){
      if(!exact(b,['action','origin','channel','code'])||!verifyStaffCode(env.STAFF_PRICE_PROD_CODE_KEY,b.code,now))return reply(403,{ok:false,code:'CODE'});
      // Read-only signed handshake: do not unlock unless the exact bound production register is ready.
      let walkInAvailable=false;
      try{const probe=await send(url,signedEnvelope(key,epoch,'staff-price-prod-probe',{actor:REPO_OWNER},now),fetcher);
        if(probe?.ok!==true||probe.service!=='staff-price-prod'||probe.version!==1){
          const code=probe?.code==='STAFF_DENIED'?'REGISTER_DENIED':probe?.code==='BAD_REQUEST'||probe?.ok===true?'REGISTER_VERSION':'REGISTER_UNAVAILABLE';
          return reply(503,{ok:false,code});
        }
        walkInAvailable=probe.walkInAvailable===true&&staffPaymentEnabled(env);
      }catch(e){return reply(503,{ok:false,code:['REGISTER_HTTP','REGISTER_RESPONSE'].includes(e?.message)?e.message:'REGISTER_UNAVAILABLE'});}
      const expiresAt=Math.min(clock()+10*60*1000,owner.sessionExp,owner.accessExpiresAt||Infinity);
      return reply(200,{ok:true,expiresAt,grant:grantSig(expiresAt),...(staffPaymentEnabled(env)?{paymentAvailable:true}:{}),...(walkInAvailable?{walkInAvailable:true}:{})});
    }
    if(['payment','completeSale'].includes(b.action)){
      if(!staffPaymentEnabled(env))return reply(403,{ok:false,code:'STAFF_PAYMENT_DISABLED'});
      if(!exact(b,['action','origin','channel','grant','expiresAt','ticket','payment',...(b.action==='completeSale'?['confirm']:[])])||(b.action==='completeSale'&&b.confirm!==true)||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000||!equal(b.grant,grantSig(b.expiresAt)))return reply(403,{ok:false,code:'STAFF_DENIED'});
      const proof=readPaymentTicket(b.ticket,b.grant,key);if(!proof)return reply(403,{ok:false,code:'STAFF_DENIED'});
      try{return reply(200,await recordStaffInitialPayment({env,fetcher,clock,proof,payment:b.payment,confirm:b.action==='completeSale'}));}
      catch(e){const allowed=['STAFF_PAYMENT_DISABLED','CONFIG','BAD_REQUEST','AMOUNT','ORDER_NOT_FOUND','ORDER_NOT_STAFF','ORDER_STATUS','TOTAL_CHANGED','INITIAL_CONFLICT','CAPACITY','BUSY','SCHEMA','NOT_BOUND','STALE','INVALID_TRANSITION','INVALID_AMOUNT'];return reply(409,{ok:false,code:allowed.includes(e?.message)?e.message:'PAYMENT_RETRY'});}
    }
    const walkIn=b?.request?.version===4;
    if(!exact(b,['action','origin','channel','grant','expiresAt','request','overrides',...(walkIn?['walkInPayment']:[])])||b.action!=='submit'||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000||!equal(b.grant,grantSig(b.expiresAt)))return reply(403,{ok:false,code:'STAFF_DENIED'});
    if(!realOrderOnly(b.request,b.overrides))return reply(400,{ok:false,code:'BAD_REQUEST'});
    let walkInPayment=null;
    if(walkIn){if(!staffPaymentEnabled(env))return reply(403,{ok:false,code:'STAFF_PAYMENT_DISABLED'});try{walkInPayment=cleanInitialPayment(b.walkInPayment,b.request.estimate.netItemsPaise);if(walkInPayment.mode!=='full')throw Error('AMOUNT');}catch{return reply(400,{ok:false,code:'BAD_CONTACT'});}}
    const e=signedEnvelope(key,epoch,'staff-price-prod',{actor:REPO_OWNER,request:b.request,overrides:b.overrides,...(walkIn?{walkInPayment}:{})},now);
    if(JSON.stringify(e).length>65000)return reply(400,{ok:false,code:'BAD_REQUEST'});
    try{
      const data=await send(url,e,fetcher);
      if(data?.ok===true&&data.reference===b.request.estimate.reference&&data.requestId===b.request.requestId&&data.version===1&&data.status==='registered'&&(!walkIn||data.walkInSaved===true)){const paymentTicket=staffPaymentEnabled(env)?ticketForRegistration(b.request,b.grant,key,walkInPayment):null;if(walkIn&&!paymentTicket)return reply(503,{ok:false,code:'RETRY'});return reply(200,{ok:true,version:1,status:'registered',reference:data.reference,requestId:data.requestId,...(data.pickupAddressSaved===true?{pickupAddressSaved:true}:{}),...(data.deliveryPricingSaved===true?{deliveryPricingSaved:true}:{}),...(walkIn?{walkInSaved:true}:{}),...(paymentTicket?{paymentTicket}:{})});}
      const allowed=['BAD_REQUEST','BAD_CONTACT','PRICE_CHANGED','DELIVERY_CHANGED','PIN_MISMATCH','REQUEST_CONFLICT','REFERENCE_CONFLICT','RATE_LIMIT','ORDER_UNAVAILABLE','QUANTITY_LIMIT','FULFILMENT_UNAVAILABLE','DELIVERY_MINIMUM','RETRY','REGISTER_UNAVAILABLE','DATA_UNAVAILABLE','STAFF_DENIED','STAFF_INCOMPLETE'];
      return reply(200,{ok:false,code:allowed.includes(data?.code)?data.code:'RETRY'});
    }catch{return reply(503,{ok:false,code:'RETRY'});}
  };
}
export default createStaffProductionHandler();
