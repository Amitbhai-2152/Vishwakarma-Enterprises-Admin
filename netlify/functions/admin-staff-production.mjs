import {prepareServiceSubmission,staffServiceReleaseReady} from './lib/staff-service.mjs';
import {withGithubRenewal} from './lib/github-renewal.mjs';
import {deviceEnabled,openRegistry,registry,keyInfo,issueChallenge,consumeProof} from './lib/staff-approved-device.mjs';
import {staffPaymentEnabled,cleanInitialPayment,ticketForRegistration,readPaymentTicket,recordStaffInitialPayment} from './lib/staff-payment.mjs';
import {createHmac,randomBytes,timingSafeEqual,createPublicKey,verify as verifySignature} from 'node:crypto';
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

// Self-closing checkout grant: separate purpose, exact reference and ephemeral browser key.
const returnEnabled=env=>env.STAFF_SELF_CLOSE_ENABLED==='true';
const refOk=v=>typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);
function publicKeyInfo(k){
 if(!exact(k,['x','y'])||![k.x,k.y].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)))return null;
 try{const key=createPublicKey({key:{kty:'EC',crv:'P-256',x:k.x,y:k.y},format:'jwk'});const normalized=key.export({format:'jwk'});if(normalized.x!==k.x||normalized.y!==k.y)return null;return {key,tag:k.x+'.'+k.y};}catch{return null;}
}
const returnGrant=(key,epoch,channel,reference,tag,exp)=>hmac(key,['VE_STAFF_RETURN_V1',epoch,origin,channel,reference,tag,exp].join('\n'));
const approvedGrant=(key,epoch,channel,reference,tag,exp)=>hmac(key,['VE_STAFF_APPROVED_DEVICE_V1',epoch,origin,channel,reference,tag,exp].join('\n'));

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
async function read(req,max=65000){
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))throw Error();
  const reader=req.body?.getReader();if(!reader)throw Error();let n=0,s='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error();}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}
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
    if(b.action==='unlock'||b.action==='unlockReturn'){
      const transferring=b.action==='unlockReturn';
      if(transferring&&!returnEnabled(env))return reply(403,{ok:false,code:'RETURN_DISABLED'});
      const pk=transferring?publicKeyInfo(b.publicKey):null;
      if(transferring&&(!pk||!refOk(b.reference)))return reply(400,{ok:false,code:'BAD_REQUEST'});
      if(!exact(b,transferring?['action','origin','channel','code','reference','publicKey']:['action','origin','channel','code'])||!verifyStaffCode(env.STAFF_PRICE_PROD_CODE_KEY,b.code,now))return reply(403,{ok:false,code:'CODE'});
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
      return reply(200,{ok:true,expiresAt,grant:transferring?returnGrant(key,epoch,b.channel,b.reference,pk.tag,expiresAt):grantSig(expiresAt),...(staffPaymentEnabled(env)?{paymentAvailable:true}:{}),...(walkInAvailable?{walkInAvailable:true}:{})});
    }
    return transact(b,{env,key,epoch,now,clock,fetcher,grantSig});
  };
}
async function transact(b,{env,key,epoch,now,clock,fetcher,grantSig,reference=null,serviceReady=staffServiceReleaseReady}){
    if(['payment','completeSale'].includes(b.action)){
      if(!staffPaymentEnabled(env))return reply(403,{ok:false,code:'STAFF_PAYMENT_DISABLED'});
      if(!exact(b,['action','origin','channel','grant','expiresAt','ticket','payment',...(b.action==='completeSale'?['confirm']:[])])||(b.action==='completeSale'&&b.confirm!==true)||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000||!equal(b.grant,grantSig(b.expiresAt)))return reply(403,{ok:false,code:'STAFF_DENIED'});
      const proof=readPaymentTicket(b.ticket,b.grant,key);if(!proof||(reference&&proof.reference!==reference))return reply(403,{ok:false,code:'STAFF_DENIED'});
      try{return reply(200,await recordStaffInitialPayment({env,fetcher,clock,proof,payment:b.payment,confirm:b.action==='completeSale'}));}
      catch(e){const allowed=['STAFF_PAYMENT_DISABLED','CONFIG','BAD_REQUEST','AMOUNT','ORDER_NOT_FOUND','ORDER_NOT_STAFF','ORDER_STATUS','TOTAL_CHANGED','INITIAL_CONFLICT','CAPACITY','BUSY','SCHEMA','NOT_BOUND','STALE','INVALID_TRANSITION','INVALID_AMOUNT'];return reply(409,{ok:false,code:allowed.includes(e?.message)?e.message:'PAYMENT_RETRY'});}
    }
    if(b.action==='submitService'){
      if(!reference||!serviceReady()||env.STAFF_SERVICE_PROD_BRIDGE_ENABLED!=='true'||!staffPaymentEnabled(env))return reply(403,{ok:false,code:'STAFF_SERVICE_DISABLED'});
      if(!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000||!equal(b.grant,grantSig(b.expiresAt)))return reply(403,{ok:false,code:'STAFF_DENIED'});
      const walkIn=b?.request?.version===4;let prepared,walkInPayment=null;
      try{prepared=prepareServiceSubmission(b,reference);if(walkIn){walkInPayment=cleanInitialPayment(b.walkInPayment,b.request.estimate.netItemsPaise);if(walkInPayment.mode!=='full')throw Error('AMOUNT');}}catch{return reply(400,{ok:false,code:'BAD_REQUEST'});}
      const e=signedEnvelope(key,epoch,'staff-service-prod',{actor:REPO_OWNER,...prepared,...(walkIn?{walkInPayment}:{})},now);
      if(Buffer.byteLength(JSON.stringify(e))>65000)return reply(400,{ok:false,code:'BAD_REQUEST'});
      try{
        const data=await send(url,e,fetcher);
        if(data?.ok===true&&data.version===1&&data.status==='registered'&&data.reference===reference&&data.requestId===b.request.requestId&&data.serviceBillingSaved===true&&(b.request.version!==2||data.pickupAddressSaved===true)&&(!walkIn||data.walkInSaved===true)){
          const paymentTicket=ticketForRegistration(b.request,b.grant,key,walkInPayment,true);
          if(paymentTicket)return reply(200,{ok:true,version:1,status:'registered',reference,requestId:data.requestId,serviceBillingSaved:true,...(b.request.version===2?{pickupAddressSaved:true}:{}),...(walkIn?{walkInSaved:true}:{}),paymentTicket});
        }
        const allowed=['BAD_REQUEST','BAD_CONTACT','PRICE_CHANGED','REQUEST_CONFLICT','REFERENCE_CONFLICT','RATE_LIMIT','ORDER_UNAVAILABLE','QUANTITY_LIMIT','FULFILMENT_UNAVAILABLE','RETRY','REGISTER_UNAVAILABLE','DATA_UNAVAILABLE','STAFF_DENIED'];
        return reply(200,{ok:false,code:allowed.includes(data?.code)?data.code:'RETRY'});
      }catch{return reply(503,{ok:false,code:'RETRY'});}
    }
    const walkIn=b?.request?.version===4;
    if(!exact(b,['action','origin','channel','grant','expiresAt','request','overrides',...(walkIn?['walkInPayment']:[])])||b.action!=='submit'||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000||!equal(b.grant,grantSig(b.expiresAt)))return reply(403,{ok:false,code:'STAFF_DENIED'});
    if((reference&&b.request?.estimate?.reference!==reference)||!realOrderOnly(b.request,b.overrides))return reply(400,{ok:false,code:'BAD_REQUEST'});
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

}
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'0','Vary':'Origin'};
function cross(r){const headers=new Headers(r.headers);for(const [k,v] of Object.entries(cors))headers.set(k,v);return new Response(r.body,{status:r.status,headers});}
export function createStaffReturnHandler({env=process.env,clock=Date.now,fetcher=fetch,registryStore=openRegistry,serviceReady=staffServiceReleaseReady}={}){
 return async(req,context)=>{
  const urlObj=new URL(req.url),key=env.STAFF_PRICE_PROD_BRIDGE_KEY,epoch=env.STAFF_PRICE_PROD_EPOCH;
  if(req.headers.get('origin')!==origin)return reply(403,{ok:false,code:'ORIGIN'});
  const out=(status,body)=>cross(reply(status,body));
  if(urlObj.pathname!=='/api/admin-staff-return'||!staffCodeProductionAllowed(urlObj.origin,context,env)||env.STAFF_PRICE_PROD_BRIDGE_ENABLED!=='true'||!returnEnabled(env))return out(403,{ok:false,code:'RETURN_DISABLED'});
  if(req.method==='OPTIONS'){
   if(req.headers.get('access-control-request-method')!=='POST'||(req.headers.get('access-control-request-headers')||'').toLowerCase().trim()!=='content-type')return out(403,{ok:false,code:'ORIGIN'});
   return new Response(null,{status:204,headers:cors});
  }
  if(req.method!=='POST'||req.headers.has('cookie')||req.headers.has('authorization'))return out(403,{ok:false,code:'ORIGIN'});
  if(!hex(key,64)||!hex(epoch,32)||key===env.STAFF_PRICE_PROD_CODE_KEY||key===env.STAFF_PRICE_TEST_BRIDGE_KEY||epoch===env.STAFF_PRICE_TEST_EPOCH)return out(403,{ok:false,code:'STAFF_DENIED'});
  let envelope,b;try{envelope=await read(req,128000);if(!exact(envelope,['reference','publicKey','payload','signature'])||!refOk(envelope.reference)||typeof envelope.payload!=='string'||Buffer.byteLength(envelope.payload)>65000||typeof envelope.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(envelope.signature))throw Error();b=JSON.parse(envelope.payload);}catch{return out(400,{ok:false,code:'BAD_REQUEST'});}
  const pk=publicKeyInfo(envelope.publicKey),now=clock();
  if(!pk||b?.origin!==origin||!hex(b?.channel,32)||!['check','submit','submitService','completeSale'].includes(b?.action)||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now||b.expiresAt>now+600000)return out(403,{ok:false,code:'STAFF_DENIED'});
  let grantSig=exp=>returnGrant(key,epoch,b.channel,envelope.reference,pk.tag,exp);
  if(!equal(b.grant,grantSig(b.expiresAt))){
   if(!deviceEnabled(env))return out(403,{ok:false,code:'STAFF_DENIED'});
   grantSig=exp=>approvedGrant(key,epoch,b.channel,envelope.reference,pk.tag,exp);
   if(!equal(b.grant,grantSig(b.expiresAt)))return out(403,{ok:false,code:'STAFF_DENIED'});
   try{const id=keyInfo(envelope.publicKey)?.id;if(!id||!await registry(await registryStore(),clock).status(id))return out(403,{ok:false,code:'STAFF_DENIED'});}catch{return out(503,{ok:false,code:'STAFF_DENIED'});}
  }
  if(!equal(b.grant,grantSig(b.expiresAt)))return out(403,{ok:false,code:'STAFF_DENIED'});
  try{if(!verifySignature('sha256',Buffer.from('VE_STAFF_RETURN_REQUEST_V1\n'+envelope.reference+'\n'+envelope.payload),{key:pk.key,dsaEncoding:'ieee-p1363'},Buffer.from(envelope.signature,'base64url')))return out(403,{ok:false,code:'STAFF_DENIED'});}catch{return out(403,{ok:false,code:'STAFF_DENIED'});}
  if(b.action==='check')return exact(b,['action','origin','channel','grant','expiresAt'])?out(200,{ok:true,reference:envelope.reference,...(serviceReady()&&env.STAFF_SERVICE_PROD_BRIDGE_ENABLED==='true'&&staffPaymentEnabled(env)?{serviceAvailable:true}:{})}):out(400,{ok:false,code:'BAD_REQUEST'});
  // Existing signed registration and payment checks; exact retries retain the same reference and ledger semantics.
  return cross(await transact(b,{env,key,epoch,now,clock,fetcher,grantSig,reference:envelope.reference,serviceReady}));
 };
}
// Device registry owner API and signed unlock. Inactive unless explicitly enabled on production.
export function createStaffDevicesHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,clock=Date.now,fetcher=fetch,registryStore=openRegistry}={}){
 return async(req,context)=>{
  const u=new URL(req.url),from=req.headers.get('origin'),shop=from===origin,ownerOrigin=from===u.origin;
  const out=(status,body)=>shop?cross(reply(status,body)):reply(status,body);
  if(!shop&&!ownerOrigin)return reply(403,{ok:false,code:'ORIGIN'});
  if(u.pathname!=='/api/admin-staff-devices'||!staffCodeProductionAllowed(u.origin,context,env)||env.STAFF_PRICE_PROD_BRIDGE_ENABLED!=='true'||!returnEnabled(env)||!deviceEnabled(env))return out(403,{ok:false,code:'DEVICE_DISABLED'});
  if(shop&&req.method==='OPTIONS'){
   if(req.headers.get('access-control-request-method')!=='POST'||(req.headers.get('access-control-request-headers')||'').toLowerCase().trim()!=='content-type')return out(403,{ok:false,code:'ORIGIN'});
   return new Response(null,{status:204,headers:cors});
  }
  if(req.method!=='POST')return out(405,{ok:false,code:'METHOD'});
  let b;try{b=await read(req,4096);}catch{return out(400,{ok:false,code:'BAD_REQUEST'});}
  const now=clock(),key=env.STAFF_PRICE_PROD_BRIDGE_KEY,epoch=env.STAFF_PRICE_PROD_EPOCH;
  if(!hex(key,64)||!hex(epoch,32)||key===env.STAFF_PRICE_PROD_CODE_KEY||key===env.STAFF_PRICE_TEST_BRIDGE_KEY||epoch===env.STAFF_PRICE_TEST_EPOCH)return out(403,{ok:false,code:'DEVICE_DENIED'});
  try{
   if(ownerOrigin){
    if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||'')||!await verifyAdmin(req))return out(401,{ok:false,code:'AUTH'});
    const owner=await readOwner(req);
    if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||(owner.accessExpiresAt!==0&&(!Number.isFinite(owner.accessExpiresAt)||owner.accessExpiresAt<=now)))return out(403,{ok:false,code:'GITHUB_AUTH'});
    const reg=registry(await registryStore(),clock);
    if(exact(b,['action'])&&b.action==='list')return out(200,{ok:true,devices:await reg.list()});
    if(exact(b,['action','publicKey','label','confirm'])&&b.action==='approve'&&b.confirm==='APPROVE BILLING DEVICE')return await reg.approve(b.publicKey,b.label)?out(200,{ok:true}):out(409,{ok:false,code:'DEVICE_DENIED'});
    if(exact(b,['action','id','confirm'])&&b.action==='revoke'&&b.confirm==='REVOKE BILLING DEVICE')return await reg.revoke(b.id)?out(200,{ok:true}):out(409,{ok:false,code:'DEVICE_DENIED'});
    return out(400,{ok:false,code:'BAD_REQUEST'});
   }
   if(req.headers.has('cookie')||req.headers.has('authorization'))return out(403,{ok:false,code:'ORIGIN'});
   const reg=registry(await registryStore(),clock);
   if(exact(b,['action','publicKey','reference','channel'])&&b.action==='challenge'){
    const c=await issueChallenge({reg,secret:key,epoch,publicKey:b.publicKey,reference:b.reference,channel:b.channel,now});
    return c?out(200,{ok:true,challenge:c}):out(403,{ok:false,code:'DEVICE_DENIED'});
   }
   if(!await consumeProof({reg,secret:key,epoch,body:b,now})||!verifyStaffCode(env.STAFF_PRICE_PROD_CODE_KEY,b.code,now))return out(403,{ok:false,code:'DEVICE_DENIED'});
   const pk=publicKeyInfo(b.publicKey),id=keyInfo(b.publicKey)?.id;
   if(!pk||!id||!await reg.status(id))return out(403,{ok:false,code:'DEVICE_DENIED'});
   const probe=await send(url,signedEnvelope(key,epoch,'staff-price-prod-probe',{actor:REPO_OWNER},now),fetcher);
   if(probe?.ok!==true||probe.service!=='staff-price-prod'||probe.version!==1)return out(503,{ok:false,code:'REGISTER_UNAVAILABLE'});
   if(!await reg.status(id))return out(403,{ok:false,code:'DEVICE_DENIED'});
   const expiresAt=clock()+600000;
   return out(200,{ok:true,reference:b.reference,expiresAt,grant:approvedGrant(key,epoch,b.channel,b.reference,pk.tag,expiresAt),paymentAvailable:staffPaymentEnabled(env),walkInAvailable:probe.walkInAvailable===true&&staffPaymentEnabled(env),...(staffServiceReleaseReady()&&env.STAFF_SERVICE_PROD_BRIDGE_ENABLED==='true'&&staffPaymentEnabled(env)?{serviceAvailable:true}:{})});
  }catch{return out(503,{ok:false,code:'DEVICE_UNAVAILABLE'});}
 };
}
export default withGithubRenewal(createStaffProductionHandler());
