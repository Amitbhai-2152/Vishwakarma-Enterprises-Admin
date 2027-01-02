import {normalizeArchive} from '../../invoice-archive-meta.mjs';
import {validAnalytics,checkedReport} from './lib/sales-report.mjs';
import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession} from './lib/session.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const TEST_SITE='https://deploy-preview-12--leafy-panda-558fad.netlify.app';
const TEST_ENDPOINT='https://script.google.com/macros/s/AKfycbzPoQSJDzkrcrDnpO90JtMvnkXqSm_SfaiSk7nYtqlt2HYllYfF1L2kxe-PutTGfz5xxg/exec';
const statuses=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
const maxAmount=100000000000;
export const config={path:'/api/admin-orders',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const keys=(o,k)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const txt=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const id=v=>typeof v==='string'&&/^VE-\d{6,14}$/.test(v);
const ref=v=>typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);
const money=v=>v===null||int(v,0,maxAmount);
export function validateAction(p){
 if(validAnalytics(p))return p;
 if(keys(p,['action','page','status','query'])&&p.action==='list'&&int(p.page,1,1000)&&(p.status==='ALL'||statuses.includes(p.status))&&txt(p.query,80))return p;
 if(keys(p,['action','id','reference'])&&p.action==='detail'&&id(p.id)&&ref(p.reference))return p;
 if(keys(p,['action','id','reference','revision','status','itemsPaise','deliveryPaise','note'])&&p.action==='update'&&id(p.id)&&ref(p.reference)&&int(p.revision,0,50000)&&statuses.includes(p.status)&&money(p.itemsPaise)&&money(p.deliveryPaise)&&txt(p.note,240))return p;
 throw Error('Invalid order request');
}
async function readJSON(stream,limit){
 if(!stream)throw Error('Missing body');const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let count=0,raw='';
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();throw Error('Too large');}raw+=decoder.decode(value,{stream:true});}return JSON.parse(raw+decoder.decode());}finally{reader.releaseLock();}
}
const messages={UNCONFIGURED:[503,'The private order register is not configured. Complete the owner setup.'],SCHEMA:[503,'The register format needs attention. No edits were attempted.'],CAPACITY:[503,'The order register has reached its supported capacity. Contact the owner.'],BAD_REQUEST:[400,'Invalid order request.'],NOT_FOUND:[404,'This estimate no longer exists. Reload the list.'],STALE:[409,'Another update changed this order. Reload it before trying again.'],INVALID_TRANSITION:[409,'This status change is no longer allowed. Reload the order.'],INVALID_AMOUNT:[400,'Check the item amount and delivery fee.'],NOTE_REQUIRED:[400,'Enter a reason for cancellation.'],BUSY:[503,'The register is busy. Please try again.'],REPLAY:[409,'This request was already used. Reload to confirm the current status.'],DENIED:[503,'The private register authorization needs attention. Check the matching server key.'],UNAVAILABLE:[502,'The register did not confirm the request. Reload before retrying.']};
const reply=(b,status=200)=>jsonResponse(b,status,{'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(code,status,message)=>reply({ok:false,code,error:message},status);
export function createOrdersHandler({env=process.env,requestFetch=fetch,clock=Date.now}={}){
 return async (request,runtime)=>{
  if(request.method!=='POST')return fail('METHOD',405,'Method not allowed.');
  const origin=new URL(request.url).origin;
  // Netlify CONTEXT is a build-time variable, not a guaranteed Function runtime variable.
  // At runtime isolate the exact request host and mutually exclusive context-scoped credentials.
  const context=env.CONTEXT;
  const contextMatches=expected=>context===undefined||context===''||context===expected;
  const production=origin===SITE&&contextMatches('production');
  const test=origin===TEST_SITE&&contextMatches('deploy-preview')||approvedTestWorkspace(origin,runtime,env);
  if(!production&&!test)return fail('PREVIEW',403,'Order access is restricted to the approved site and context.');
  if(!sameOrigin(request)||!['','same-origin'].includes(request.headers.get('sec-fetch-site')||''))return fail('ORIGIN',403,'Request origin is not allowed.');
  if(!await validAdminSession(request))return fail('AUTH',401,'Sign in again to manage orders.');
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||request.headers.has('content-encoding'))return fail('TYPE',415,'Invalid request format.');
  let p;try{p=validateAction(await readJSON(request.body,9000));}catch{return fail('BAD_REQUEST',400,'Invalid order request.');}
  if(p.action==='analytics'&&!production)return fail('PREVIEW',403,'Analytics preview uses sample data only.');
  // Never permit credentials from both environments in one deployment.
  if(test&&(env.ORDERS_PROD_REGISTER_URL||env.ORDERS_PROD_API_KEY||env.ORDERS_REGISTER_URL||env.ORDERS_API_KEY)||production&&env.ORDERS_TEST_API_KEY)return fail('UNCONFIGURED',503,'Order credentials must be scoped separately to Production and Deploy Previews.');
  const endpoint=test?TEST_ENDPOINT:env.ORDERS_PROD_REGISTER_URL,key=test?env.ORDERS_TEST_API_KEY:env.ORDERS_PROD_API_KEY;
  if(production&&endpoint===TEST_ENDPOINT)return fail('UNCONFIGURED',503,messages.UNCONFIGURED[1]);
  if(test&&(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)))return fail('UNCONFIGURED',503,'TEST register not configured. Set ORDERS_TEST_API_KEY for Deploy Previews.');
  if(typeof endpoint!=='string'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/.test(endpoint)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return fail('UNCONFIGURED',503,messages.UNCONFIGURED[1]);
  const issuedAt=clock(),nonce=randomBytes(16).toString('hex'),payload=JSON.stringify(p);
  const signature=createHmac('sha256',key).update((production?'PRODUCTION\n':'')+issuedAt+'\n'+nonce+'\n'+payload).digest('hex');
  try{
   const signal=AbortSignal.timeout(22000);
   let result=await requestFetch(endpoint,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({version:1,...(production?{mode:'PRODUCTION'}:{}),issuedAt,nonce,payload,signature})});
   if([301,302,303].includes(result.status)){
    const u=new URL(result.headers.get('location')||'');
    if(u.protocol!=='https:'||u.hostname!=='script.googleusercontent.com'||u.port||u.username||u.password)throw Error('Unexpected redirect');
    result=await requestFetch(u.href,{method:'GET',redirect:'error',signal,headers:{Accept:'application/json'}});
   }
   if(!result.ok)throw Error('Upstream failure');
   const d=await readJSON(result.body,550000);
   if(d?.ok===false&&d.code==='DENIED')return fail('DENIED',503,messages.DENIED[1]);
   if(d?.version!==1||d.nonce!==nonce||(production?d.mode!=='PRODUCTION':d.mode!==undefined))throw Error('Mismatched response');
   if(d.ok!==true){const code=Object.hasOwn(messages,d.code)?d.code:'UNAVAILABLE';return fail(code,...messages[code]);}
   if(p.action==='analytics')return reply({ok:true,analytics:checkedReport(d.analytics,p)});
   if(p.action==='list'){
    if(!Array.isArray(d.orders)||d.orders.length>25||!int(d.total,0,10000)||!int(d.page,1,1000)||d.pageSize!==25||!d.count||!statuses.every(k=>int(d.count[k],0,10000)))throw Error('Invalid list');
    return reply({ok:true,orders:d.orders,count:d.count,total:d.total,page:d.page,pageSize:25});
   }
   if(d.order?.id!==p.id||d.order?.reference!==p.reference||!statuses.includes(d.order.status)||!int(d.order.revision,0,50000)||!Array.isArray(d.order.items)||d.order.items.length>100||!Array.isArray(d.order.history)||d.order.history.length>20)throw Error('Invalid order');
   if(p.action==='update'&&(d.order.revision!==p.revision+1||d.order.status!==p.status))throw Error('Unconfirmed update');
   return reply({ok:true,order:{...d.order,archive:normalizeArchive(d.order.archive,d.order)}});
  }catch{return fail('UNAVAILABLE',502,messages.UNAVAILABLE[1]);}
 };
}
export default createOrdersHandler();


