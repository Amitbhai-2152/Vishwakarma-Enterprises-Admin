import {withGithubRenewal} from './lib/github-renewal.mjs';
import {randomBytes,createHmac} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {identity,amount} from './lib/payment-model.mjs';
import {client,order,calculate,checkedSnapshot} from './lib/finance-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const APP_URL=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
export const config={path:'/api/admin-finance',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function readJSON(r,max){const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');const decoder=new TextDecoder('utf-8',{fatal:true});let n=0,s='';try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('RESPONSE');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}}
async function send(fetcher,url,key,mode,body,clock,signal){
 const issuedAt=clock(),nonce=randomBytes(16).toString('hex'),payload=JSON.stringify(body),prefix=mode==='PRODUCTION'?'PRODUCTION':'VE_FINANCE_PROD_V1',signature=createHmac('sha256',key).update([prefix,issuedAt,nonce,payload].join('\n')).digest('hex');
 let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,mode,issuedAt,nonce,payload,signature})});
 if([302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error('RESPONSE');r=await fetcher(u.href,{method:'GET',redirect:'error',signal});}
 if(!r.ok)throw Error('HTTP');const d=await readJSON(r,1400000);if(d?.ok===false&&d.code==='DENIED')throw Error('DENIED');if(d?.version!==1||d.mode!==mode||d.nonce!==nonce)throw Error('RESPONSE');if(d.ok!==true)throw Error(typeof d.code==='string'&&['CONFLICT','REQUEST_CONFLICT','FINGERPRINT','SOURCE_SCHEMA','SOURCES_NOT_CONFIGURED','SCHEMA','CAPACITY','BUSY','NOT_BOUND','BAD_REQUEST','REPLAY','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED','NOT_FOUND'].includes(d.code)?d.code:'UNAVAILABLE');return d;
}
export function createFinanceHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.FINANCE_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const fk=env.FINANCE_PROD_KEY,fu=env.FINANCE_PROD_URL,ok=env.ORDERS_PROD_API_KEY,ou=env.ORDERS_PROD_REGISTER_URL;
  if(!/^[a-f0-9]{64}$/.test(fk||'')||!APP_URL.test(fu||'')||!(/^[a-f0-9]{64}$/.test(ok||''))||!APP_URL.test(ou||'')||fk===ok||fu===ou||env.ORDERS_TEST_API_KEY||[env.COSTS_PROD_KEY,env.PAYMENTS_PROD_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY].includes(fk)||[env.COSTS_PROD_URL,env.PAYMENTS_PROD_URL,env.ORDERS_TEST_REGISTER_URL].includes(fu))return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=client(await readJSON(req,16000));}catch{return fail(400,'BAD_REQUEST');}
  try{
   const signal=AbortSignal.timeout(24000);
   if(p.action==='list'){
    const d=await send(fetcher,ou,ok,'PRODUCTION',{action:'list',page:p.page,status:'COMPLETED',query:p.query},clock,signal);
    if(!Array.isArray(d.orders)||d.orders.length>25||d.pageSize!==25||!Number.isInteger(d.page)||d.page<1||!Number.isInteger(d.total)||d.total<0||d.total>10000)throw Error('RESPONSE');
    const rows=d.orders.map(o=>{if(!identity(o)||o.status!=='COMPLETED'||!amount(o.totalPaise))throw Error('RESPONSE');return {id:o.id,reference:o.reference,totalPaise:o.totalPaise};});
    const q=await send(fetcher,fu,fk,'FINANCE_PRODUCTION',{action:'listStatus',orders:rows.map(({id,reference})=>({id,reference}))},clock,signal);
    if(!Array.isArray(q.statuses)||q.statuses.length!==rows.length)throw Error('RESPONSE');
    const states=['NOT_CAPTURED','ESTIMATE_INCOMPLETE','ESTIMATED','VERIFIED_INCOMPLETE','VERIFIED'];
    const enriched=rows.map((o,i)=>{const s=q.statuses[i];if(s?.id!==o.id||s.reference!==o.reference||!states.includes(s.state))throw Error('RESPONSE');return {...o,state:s.state};});
    return reply(200,{ok:true,rows:enriched,page:d.page,total:d.total,pageSize:25});
   }
   const d=await send(fetcher,ou,ok,'PRODUCTION',{action:'detail',id:p.id,reference:p.reference},clock,signal),o=order(d.order);
   if(o.id!==p.id||o.reference!==p.reference)throw Error('RESPONSE');
   if(p.action==='save'||p.action==='capture'){
    if(p.fingerprint!==o.fingerprint)return fail(409,'ORDER_CHANGED');
    if(p.action==='save')calculate(o,p.costs);
   }
   const body=p.action==='detail'?{action:'history',id:o.id,reference:o.reference}:p.action==='capture'?{action:'capture',order:o,revision:0,requestId:p.requestId}:{action:'save',order:o,revision:p.revision,requestId:p.requestId,costs:p.costs,evidence:p.evidence,reason:p.reason};
   const q=await send(fetcher,fu,fk,'FINANCE_PRODUCTION',body,clock,signal);
   if(p.action==='save'||p.action==='capture'){
    const e=checkedSnapshot(q.record,o);
    if(e.requestId!==p.requestId||e.revision!==p.revision+1||(p.action==='capture'?e.kind!=='ESTIMATED':e.kind==='ESTIMATED'||JSON.stringify(e.costs)!==JSON.stringify(p.costs)||e.evidence!==p.evidence||e.reason!==p.reason))throw Error('RESPONSE');
    return reply(200,{ok:true,order:o,record:e});
   }
   if(!Array.isArray(q.records)||q.records.length>100)throw Error('RESPONSE');
   const records=q.records.map(r=>checkedSnapshot(r,o));if(records.some((r,i)=>r.revision!==i+1)||new Set(records.map(r=>r.requestId)).size!==records.length)throw Error('RESPONSE');
   return reply(200,{ok:true,order:o,records});
  }catch(e){const code=e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':e.message;const safe=['CONFLICT','REQUEST_CONFLICT','FINGERPRINT','SOURCE_SCHEMA','SOURCES_NOT_CONFIGURED','CAPACITY','BUSY','SCHEMA','NOT_BOUND','REPLAY','BAD_REQUEST','DENIED','TIMEOUT','NOT_FOUND'];return fail(['CONFLICT','REQUEST_CONFLICT','FINGERPRINT'].includes(code)?409:502,safe.includes(code)?code:'RESPONSE');}
 };
}
export default withGithubRenewal(createFinanceHandler());
