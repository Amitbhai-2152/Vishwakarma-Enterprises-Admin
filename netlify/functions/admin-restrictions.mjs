import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession} from './lib/session.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
export const config={path:'/api/admin-restrictions',method:['POST'],rateLimit:{windowLimit:35,windowSize:60,aggregateBy:['ip','domain']}};
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const mobile=x=>typeof x==='string'&&/^[6-9]\d{9}$/.test(x);
const reasons=['spam','fake','cancel','other'],statuses=['ACTIVE','EXPIRED','REMOVED'];
export const valid=p=>!!(exact(p,['action','query','status','page'])&&p.action==='list'&&typeof p.query==='string'&&/^\d{0,10}$/.test(p.query)&&['ALL',...statuses].includes(p.status)&&Number.isInteger(p.page)&&p.page>=1&&p.page<=200||
  exact(p,['action','mobile','reason','duration'])&&p.action==='restrict'&&mobile(p.mobile)&&reasons.includes(p.reason)&&['1','7','30','permanent'].includes(p.duration)||
  exact(p,['action','mobile','revision'])&&p.action==='remove'&&mobile(p.mobile)&&Number.isSafeInteger(p.revision)&&p.revision>=1);
const record=r=>exact(r,['mobile','revision','reason','changedAt','expiresAt','status'])&&mobile(r.mobile)&&Number.isSafeInteger(r.revision)&&r.revision>=1&&reasons.includes(r.reason)&&Number.isSafeInteger(r.changedAt)&&r.changedAt>=0&&(r.expiresAt===null||Number.isSafeInteger(r.expiresAt)&&r.expiresAt>=r.changedAt)&&statuses.includes(r.status);
async function read(stream,limit){if(!stream)throw Error();const r=stream.getReader(),d=new TextDecoder('utf-8',{fatal:true});let n=0,s='';try{while(true){const v=await r.read();if(v.done)break;n+=v.value.byteLength;if(n>limit){await r.cancel();throw Error();}s+=d.decode(v.value,{stream:true});}return JSON.parse(s+d.decode());}finally{r.releaseLock();}}
const errors={UNCONFIGURED:[503,'Restriction register is not configured.'],SCHEMA:[503,'Restriction register needs attention.'],CAPACITY:[503,'Restriction register is full.'],ALREADY_RESTRICTED:[409,'This number already has an active restriction.'],STALE:[409,'Restriction changed or expired. Refresh and try again.'],REPLAY:[409,'Request already processed. Refresh.'],BAD_REQUEST:[400,'Check the details.'],RETRY:[503,'Register busy. Try again.'],DENIED:[503,'Private register authorization failed.'],UNAVAILABLE:[502,'Register did not confirm the change. Refresh before retrying.']};
const response=(data,status=200)=>jsonResponse(data,status,{'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(code,status,message)=>response({ok:false,code,error:message},status);
export function createHandler({env=process.env,fetcher=fetch,verify=validAdminSession,clock=Date.now}={}){return async (req,runtime)=>{
  if(req.method!=='POST')return fail('METHOD',405,'Method not allowed.');
  const origin=new URL(req.url).origin,context=env.CONTEXT,prod=origin===SITE&&(!context||context==='production'),test=origin===env.RESTRICTIONS_TEST_ORIGIN&&/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(origin)&&(!context||context==='deploy-preview')||approvedTestWorkspace(origin,runtime,env);
  if(!prod&&!test)return fail('CONTEXT',403,'Restriction access is restricted to the approved admin site.');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail('ORIGIN',403,'Request origin not allowed.');
  if(!await verify(req))return fail('AUTH',401,'Sign in again.');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail('TYPE',415,'Invalid request format.');
  let p;try{p=await read(req.body,4000);if(!valid(p))throw Error();}catch{return fail('BAD_REQUEST',400,'Check the details.');}
  if(prod&&(env.RESTRICTIONS_TEST_URL||env.RESTRICTIONS_TEST_KEY||env.RESTRICTIONS_TEST_ORIGIN)||test&&(env.RESTRICTIONS_PROD_URL||env.RESTRICTIONS_PROD_KEY))return fail('UNCONFIGURED',503,'Keep TEST and PRODUCTION variables separate.');
  const mode=prod?'PRODUCTION':'TEST',url=prod?env.RESTRICTIONS_PROD_URL:env.RESTRICTIONS_TEST_URL,key=prod?env.RESTRICTIONS_PROD_KEY:env.RESTRICTIONS_TEST_KEY;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/.test(url||'')||!/^[a-f0-9]{64}$/.test(key||''))return fail('UNCONFIGURED',503,mode+' restriction register is not configured.');
  const issuedAt=clock(),nonce=randomBytes(16).toString('hex'),payload=JSON.stringify(p),signature=createHmac('sha256',key).update('RESTRICTIONS\n'+mode+'\n'+issuedAt+'\n'+nonce+'\n'+payload).digest('hex');
  try{
    const signal=AbortSignal.timeout(22000);let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({bridge:'restrictions',mode,issuedAt,nonce,payload,signature})});
    if([301,302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.protocol!=='https:'||u.hostname!=='script.googleusercontent.com'||u.port||u.username||u.password)throw Error();r=await fetcher(u.href,{method:'GET',redirect:'error',signal,headers:{Accept:'application/json'}});}
    if(!r.ok)throw Error();const d=await read(r.body,75000);
    if(d?.ok===false&&d.code==='DENIED')return fail('DENIED',...errors.DENIED);
    if(d?.nonce!==nonce||d.mode!==mode)throw Error();
    if(d.ok!==true){const k=Object.hasOwn(errors,d.code)?d.code:'UNAVAILABLE';return fail(k,...errors[k]);}
    if(p.action==='list'){
      if(!Array.isArray(d.records)||d.records.length>25||!d.records.every(record)||!['total','active','expired','removed'].every(k=>Number.isInteger(d[k])&&d[k]>=0&&d[k]<=5000))throw Error();
      return response({ok:true,records:d.records,total:d.total,active:d.active,expired:d.expired,removed:d.removed});
    }
    if(!record(d.record)||d.record.mobile!==p.mobile||d.record.status!==(p.action==='remove'?'REMOVED':'ACTIVE'))throw Error();
    return response({ok:true,record:d.record});
  }catch{return fail('UNAVAILABLE',...errors.UNAVAILABLE);}
};}
export default createHandler();

