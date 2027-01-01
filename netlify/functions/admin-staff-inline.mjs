import {createStaffProductionHandler} from './admin-staff-production.mjs';
import {staffCodeProductionAllowed} from './admin-staff-price-code.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
export const config={path:'/api/admin-staff-inline',method:['POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const ADMIN='https://leafy-panda-558fad.netlify.app';
const SHOP='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const CATALOGUE='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/data/products.json';
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Cookie, Origin'});
async function boundedJSON(req,max){
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))throw Error('BAD_REQUEST');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');let n=0,s='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error('BAD_REQUEST');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}
}
async function readPublic(url,fetcher,max){
 const r=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8500),headers:{Accept:'application/json'}});
 if(!r.ok||!r.body)throw Error('DATA_UNAVAILABLE');
 const reader=r.body.getReader();let bytes=0,s='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max){await reader.cancel();throw Error('DATA_UNAVAILABLE');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}
}
export function createStaffInlineHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,clock=Date.now,fetcher=fetch,delegate=createStaffProductionHandler({env,verifyAdmin,readOwner,clock,fetcher})}={}){
 return async(req,context)=>{
  // Additional release gate. Existing popup endpoint is untouched.
  if(req.method!=='POST')return reply(405,{ok:false,code:'METHOD'});
  const url=new URL(req.url);
  if(url.origin!==ADMIN||url.pathname!=='/api/admin-staff-inline'||env.STAFF_INLINE_CHECKOUT_ENABLED!=='true'||!staffCodeProductionAllowed(url.origin,context,env)||env.STAFF_PRICE_PROD_BRIDGE_ENABLED!=='true')return reply(403,{ok:false,code:'STAFF_DISABLED'});
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
  if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||(owner.accessExpiresAt!==0&&(!Number.isFinite(owner.accessExpiresAt)||owner.accessExpiresAt<=now)))return reply(403,{ok:false,code:'GITHUB_AUTH'});
  let body;try{body=await boundedJSON(req,65000);}catch{return reply(400,{ok:false,code:'BAD_REQUEST'});}
  if(body?.action==='snapshot'){
   if(Object.keys(body).length!==1)return reply(400,{ok:false,code:'BAD_REQUEST'});
   try{
    const [products,controls,offers,delivery]=await Promise.all([readPublic(CATALOGUE,fetcher,4*1024*1024),readPublic(SHOP+'/data/catalogue-controls.json',fetcher,16384),readPublic(SHOP+'/data/offers.json',fetcher,512*1024),readPublic(SHOP+'/data/delivery-settings.json',fetcher,512*1024)]);
    if(!Array.isArray(products)||!controls||!offers||!delivery)return reply(503,{ok:false,code:'DATA_UNAVAILABLE'});
    return reply(200,{ok:true,products,controls,offers,delivery});
   }catch{return reply(503,{ok:false,code:'DATA_UNAVAILABLE'});}
  }
  if(!['unlock','submit','completeSale'].includes(body?.action))return reply(400,{ok:false,code:'BAD_REQUEST'});
  // Delegate the same parsed payload and request headers; existing handler rechecks owner, exact origin,
  // session-bound grant, signed register, authoritative prices and payment ticket.
  const headers=new Headers(req.headers);headers.delete('content-length');
  return delegate(new Request(req.url,{method:'POST',headers,body:JSON.stringify(body)}),context);
 };
}
export default createStaffInlineHandler();
