import {withGithubRenewal} from './lib/github-renewal.mjs';
import {randomBytes,createHmac} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {checkedReport} from './lib/sales-report.mjs';
import {range,checkedOverview,checkedExpenses,afterRecorded} from './lib/overview-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const APP_URL=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
export const config={path:'/api/admin-financial-overview',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function readJSON(r,max){const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');const decoder=new TextDecoder('utf-8',{fatal:true});let n=0,s='';try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('RESPONSE');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}}
async function send(fetcher,url,key,mode,body,clock,signal){
 const issuedAt=clock(),nonce=randomBytes(16).toString('hex'),payload=JSON.stringify(body),prefix=mode==='PRODUCTION'?'PRODUCTION':mode==='EXPENSES_PRODUCTION'?'VE_EXPENSES_PROD_V1':'VE_FINANCE_PROD_V1',signature=createHmac('sha256',key).update([prefix,issuedAt,nonce,payload].join('\n')).digest('hex');
 let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,mode,issuedAt,nonce,payload,signature})});
 if([302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo'||u.username||u.password)throw Error('RESPONSE');r=await fetcher(u.href,{method:'GET',redirect:'error',signal});}
 if(!r.ok)throw Error('HTTP');const d=await readJSON(r,1400000);if(d?.ok===false&&d.code==='DENIED')throw Error('DENIED');if(d?.version!==1||d.mode!==mode||d.nonce!==nonce)throw Error('RESPONSE');if(d.ok!==true)throw Error(typeof d.code==='string'&&['CONFLICT','REQUEST_CONFLICT','FINGERPRINT','SOURCE_SCHEMA','SOURCES_NOT_CONFIGURED','SCHEMA','CAPACITY','BUSY','NOT_BOUND','BAD_REQUEST','REPLAY','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED','NOT_FOUND'].includes(d.code)?d.code:'UNAVAILABLE');return d;
}
export function createOverviewHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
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
  let p;try{p=range(await readJSON(req,5000),now);}catch{return fail(400,'BAD_REQUEST');}
  const salesRequest={action:'analytics',...p},financeRequest={action:'overview',...p},signal=AbortSignal.timeout(24000);
  const ek=env.EXPENSES_PROD_KEY,eu=env.EXPENSES_PROD_URL,expenseEnabled=env.EXPENSES_PROD_ENABLED==='true';
  const expenseConfig=expenseEnabled&&/^[a-f0-9]{64}$/.test(ek||'')&&APP_URL.test(eu||'')&&![fk,ok,env.ORDERS_TEST_API_KEY,env.COSTS_PROD_KEY,env.PAYMENTS_PROD_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY].includes(ek)&&![fu,ou,env.ORDERS_TEST_REGISTER_URL,env.COSTS_PROD_URL,env.PAYMENTS_PROD_URL].includes(eu);
  const results=await Promise.allSettled([send(fetcher,ou,ok,'PRODUCTION',salesRequest,clock,signal),send(fetcher,fu,fk,'FINANCE_PRODUCTION',financeRequest,clock,signal),expenseConfig?send(fetcher,eu,ek,'EXPENSES_PRODUCTION',{action:'summary',...p},clock,signal):Promise.resolve(null)]);
  let sales;try{if(results[0].status!=='fulfilled')throw Error();sales=checkedReport(results[0].value.analytics,salesRequest);}catch{return fail(502,'SALES_UNAVAILABLE');}
  let overview=null;try{if(results[1].status==='fulfilled')overview=checkedOverview(results[1].value.overview,p,sales);}catch{}
  let expenses=null;try{if(results[2].status==='fulfilled'&&results[2].value)expenses=checkedExpenses(results[2].value.summary,p);}catch{}
  return reply(200,{ok:true,sales,overview,financeStatus:overview?'READY':'UNAVAILABLE',expenses,expensesStatus:expenses?'READY':expenseEnabled?'UNAVAILABLE':'DISABLED',afterRecorded:afterRecorded(overview,expenses)});
 };
}
export default withGithubRenewal(createOverviewHandler());
