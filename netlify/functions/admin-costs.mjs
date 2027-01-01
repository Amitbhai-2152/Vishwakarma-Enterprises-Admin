import {withGithubRenewal} from './lib/github-renewal.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {action,catalogRows,checkedEvent,checkedEvents,variantKey} from './lib/cost-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app',CAT='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/data/products.json';
export const config={path:'/api/admin-costs',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,body)=>jsonResponse(body,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function json(r,limit){const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');let size=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('RESPONSE');}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}finally{reader.releaseLock();}}
export function createCostHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.COSTS_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const key=env.COSTS_PROD_KEY,url=env.COSTS_PROD_URL;
  if(!/^[a-f0-9]{64}$/.test(key||'')||typeof url!=='string'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/.test(url)||[env.ORDERS_PROD_API_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY,env.ORDERS_TEST_API_KEY].includes(key)||[env.ORDERS_PROD_REGISTER_URL,env.ORDERS_TEST_REGISTER_URL].includes(url))return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=action(await json(req,5000));}catch{return fail(400,'BAD_REQUEST');}
  let rows;
  if(p.action==='list'||p.action==='save'){
   try{const r=await fetcher(CAT,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();rows=catalogRows(await json(r,6000000));}catch{return fail(503,'CATALOGUE');}
   if(p.action==='save'&&!rows.some(r=>variantKey(r.variant)===variantKey(p.variant)))return fail(409,'VARIANT_CHANGED');
  }
  const payload=JSON.stringify(p),issuedAt=clock(),nonce=randomBytes(16).toString('hex'),signature=createHmac('sha256',key).update(['VE_COSTS_PROD_V1',issuedAt,nonce,payload].join('\n')).digest('hex');
  try{
   const signal=AbortSignal.timeout(18000);let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,mode:'COSTS_PRODUCTION',issuedAt,nonce,payload,signature})});
   if([302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error();r=await fetcher(u.href,{redirect:'error',signal});}
   if(!r.ok)return fail(502,'BRIDGE_HTTP');
   const d=await json(r,3500000);
   if(d?.ok===false&&d.code==='DENIED')return fail(503,'BRIDGE_DENIED');
   if(d?.version!==1||d.mode!=='COSTS_PRODUCTION'||d.nonce!==nonce)return fail(502,'BRIDGE_RESPONSE');
   if(d.ok!==true){const safe=['CONFLICT','REQUEST_CONFLICT','SCHEMA','CAPACITY','BUSY','NOT_BOUND','BAD_REQUEST','REPLAY'];return fail(d.code==='CONFLICT'||d.code==='REQUEST_CONFLICT'?409:503,safe.includes(d.code)?d.code:'BRIDGE_FAILURE');}
   if(p.action==='list'){const records=checkedEvents(d.records,20000),map=new Map();for(const e of records){const k=variantKey(e.variant);if(map.has(k))throw Error();map.set(k,e);}
    const active=new Set(rows.map(r=>variantKey(r.variant)));return reply(200,{ok:true,rows:rows.map(r=>({...r,current:map.get(variantKey(r.variant))||null})),archived:records.filter(e=>!active.has(variantKey(e.variant))).length});}
   if(p.action==='history'){const records=checkedEvents(d.records,30);if(records.some(e=>variantKey(e.variant)!==variantKey(p.variant)))throw Error();return reply(200,{ok:true,records});}
   const record=checkedEvent(d.record);if(variantKey(record.variant)!==variantKey(p.variant)||record.cost!==p.cost||record.revision!==p.revision+1)throw Error();return reply(200,{ok:true,record});
  }catch(e){return fail(502,e?.name==='TimeoutError'?'TIMEOUT':'BRIDGE_RESPONSE');}
 };
}
export default withGithubRenewal(createCostHandler());
