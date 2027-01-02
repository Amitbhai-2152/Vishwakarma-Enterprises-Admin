import {withGithubRenewal} from './lib/github-renewal.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {catalogRows} from './lib/cost-model.mjs';
import {invAction,invEmpty,invEvent,invKey,invRecord,invStatus,invOrderId} from '../../inventory-ledger.mjs';
const SITE='https://leafy-panda-558fad.netlify.app',CAT='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/data/products.json';
export const config={path:'/api/admin-inventory',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,body)=>jsonResponse(body,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function json(r,limit){const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');let size=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('RESPONSE');}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}finally{reader.releaseLock();}}
const APP=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
const checkedEvents=(arr,n)=>{if(!Array.isArray(arr)||arr.length>n)throw Error();const out=arr.map(invEvent);if(new Set(out.map(x=>x.id)).size!==out.length||out.some((x,i)=>i>0&&x.at>out[i-1].at))throw Error();return out;};
const ISO=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function automation(v){
 if(v==null)return {enabled:false,bound:false,from:null,report:null,legacy:true};
 if(typeof v.enabled!=='boolean'||typeof v.bound!=='boolean'||!(v.from===null||ISO(v.from)))throw Error();
 let report=null;const r=v.report;if(r!==null){const codes=['SOURCE_SCHEMA','SOURCE_NOT_BOUND','AUTO_NOT_PREPARED','SCHEMA','CAPACITY','UNAVAILABLE'],reasons=['COUNT_REQUIRED','COUNT_OVERLAP','CUTOFF_OVERLAP','UNRESOLVED_VARIANT','QUANTITY','CAPACITY'];if(!r||!ISO(r.at)||!(r.pending===null||Number.isInteger(r.pending)&&r.pending>=0&&r.pending<=10000)||!Number.isInteger(r.saved)||r.saved<0||r.saved>10||!Array.isArray(r.review)||r.review.length>10||!(r.error===null||codes.includes(r.error)))throw Error();if(r.serviceOnly!==undefined&&(!Number.isInteger(r.serviceOnly)||r.serviceOnly<0||r.serviceOnly+r.saved>10))throw Error();report={at:r.at,pending:r.pending,saved:r.saved,...(r.serviceOnly===undefined?{}:{serviceOnly:r.serviceOnly}),error:r.error,review:r.review.map(x=>{if(!invOrderId(x.order)||!reasons.includes(x.reason)||typeof x.canReconcile!=='boolean')throw Error();return {order:x.order,reason:x.reason,canReconcile:x.canReconcile};})};}
 return {enabled:v.enabled,bound:v.bound,from:v.from,report};
}
export function createInventoryHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.INVENTORY_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const key=env.INVENTORY_PROD_KEY,url=env.INVENTORY_PROD_URL;
  if(!/^[a-f0-9]{64}$/.test(key||'')||!APP.test(url||'')||Object.entries(env).some(([k,v])=>k!=='INVENTORY_PROD_KEY'&&/(KEY|TOKEN|SECRET)$/.test(k)&&v===key)||Object.entries(env).some(([k,v])=>k!=='INVENTORY_PROD_URL'&&/URL$/.test(k)&&v===url))return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=invAction(await json(req,35000));}catch{return fail(400,'BAD_REQUEST');}
  let rows;
  if(p.action==='list'||p.action==='save'){
   try{const r=await fetcher(CAT,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();rows=catalogRows(await json(r,6000000));}catch{return fail(503,'CATALOGUE');}
   const active=new Set(rows.map(r=>invKey(r.variant)));if(p.action==='save'&&p.lines.some(l=>!active.has(invKey(l.variant))))return fail(409,'VARIANT_CHANGED');
  }
  const payload=JSON.stringify(p),issuedAt=clock(),nonce=randomBytes(16).toString('hex'),signature=createHmac('sha256',key).update(['VE_INVENTORY_PROD_V1',issuedAt,nonce,payload].join('\n')).digest('hex');
  try{
   const signal=AbortSignal.timeout(18000);let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,mode:'INVENTORY_PRODUCTION',issuedAt,nonce,payload,signature})});
   if([302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error();r=await fetcher(u.href,{redirect:'error',signal});}
   if(!r.ok)return fail(502,'BRIDGE_HTTP');const d=await json(r,5500000);
   if(d?.ok===false&&d.code==='DENIED')return fail(503,'BRIDGE_DENIED');
   if(d?.version!==1||d.mode!=='INVENTORY_PRODUCTION'||d.nonce!==nonce)throw Error();
   if(d.ok!==true){const conflicts=['CONFLICT','REQUEST_CONFLICT','COUNT_REQUIRED','REASON_REQUIRED','QUANTITY','COUNT_OVERLAP','NOT_FOUND','UNRESOLVED_VARIANT','ORDER_CONFLICT'],safe=[...conflicts,'SCHEMA','CAPACITY','BUSY','NOT_BOUND','BAD_REQUEST','REPLAY','SOURCE_SCHEMA','SOURCE_NOT_BOUND','AUTO_NOT_PREPARED'];return fail(conflicts.includes(d.code)?409:503,safe.includes(d.code)?d.code:'BRIDGE_FAILURE');}
   if(p.action==='list'){
    if(!Array.isArray(d.records)||d.records.length>12000)throw Error();const records=d.records.map(invRecord),map=new Map(records.map(e=>[invKey(e.variant),e]));if(map.size!==records.length)throw Error();
    const active=new Set(rows.map(r=>invKey(r.variant))),archived=records.filter(e=>!active.has(invKey(e.variant)));const recent=checkedEvents(d.recent,10);
    const live=rows.map(r=>{const current=map.get(invKey(r.variant))||invEmpty(r.variant);return {...current,name:r.name,english:r.english,category:r.category,archived:false,status:invStatus(current)};});
    return reply(200,{ok:true,rows:live.concat(archived.map(r=>({...r,name:'Archived variant '+r.variant[0],english:'',category:'',archived:true,status:invStatus(r)}))),recent,archived:archived.length,automation:automation(d.automation)});
   }
   if(p.action==='history'){const history=checkedEvents(d.history,20);if(history.some(e=>!e.command.lines.some(l=>invKey(l.variant)===invKey(p.variant))))throw Error();return reply(200,{ok:true,history});}
   if(p.action==='automation'||p.action==='pause'){if(!d.automation)throw Error();const a=automation(d.automation);if(p.action==='pause'&&a.enabled)throw Error();return reply(200,{ok:true,automation:a});}
   const e=invEvent(d.event);if(p.action==='reconcile'){if(e.command.action!=='auto'||e.command.order!==p.order)throw Error();return reply(200,{ok:true,event:e});}if(JSON.stringify(e.command)!==JSON.stringify(p))throw Error();return reply(200,{ok:true,event:e});
  }catch(e){return fail(502,e?.name==='TimeoutError'?'TIMEOUT':'BRIDGE_RESPONSE');}
 };
}
export default withGithubRenewal(createInventoryHandler());
