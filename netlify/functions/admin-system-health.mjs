import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {createOrdersHandler} from './admin-orders.mjs';
import {createHandler as createComplaintsHandler} from './admin-complaints.mjs';
import {createPaymentsHandler} from './admin-payments.mjs';
import {createOverviewHandler} from './admin-financial-overview.mjs';
import {createInventoryHandler} from './admin-inventory.mjs';
import {day as indiaDay} from './lib/overview-model.mjs';
import {staffCodeProductionAllowed} from './admin-staff-price-code.mjs';
import {fetchPublicHomepage} from './lib/public-homepage.mjs';

const SITE='https://leafy-panda-558fad.netlify.app';

const ids=['website','orders','payments','finance','complaints','inventory','billing'];
export const config={path:'/api/admin-system-health',method:['POST'],rateLimit:{windowLimit:18,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
const result=(state,reason)=>({state,reason});
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
async function readCheck(req){
 const r=req.body?.getReader();if(!r)throw Error();
 let raw='',n=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>128){await r.cancel();throw Error();}raw+=decoder.decode(value,{stream:true});}
 const p=JSON.parse(raw+decoder.decode());if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==1||!ids.includes(p.check))throw Error();return p.check;
 }finally{r.releaseLock();}
}
function failure(code){
 if(['AUTH','OWNER','GITHUB_AUTH'].includes(code))return result('attention','SESSION');
 if(code==='DISABLED')return result('paused','DISABLED');
 if(['UNCONFIGURED','CONFIG','NOT_BOUND','SOURCE_NOT_BOUND','SOURCES_NOT_CONFIGURED','STAFF_KEY_CONFIG'].includes(code))return result('attention','CONFIG');
 if(['DENIED','BRIDGE_DENIED','PAY_DENIED','ORDERS_DENIED'].includes(code))return result('attention','AUTHORIZATION');
 if(['SCHEMA','SOURCE_SCHEMA','CAPACITY'].includes(code))return result('attention','REGISTER');
 if(code==='BUSY')return result('attention','BUSY');
 if(['TIMEOUT','PAY_TIMEOUT','ORDERS_TIMEOUT'].includes(code))return result('unavailable','TIMEOUT');
 return result('unavailable','READ_FAILED');
}
function classify(id,d,now){
 if(id==='finance'){
  if(d.financeStatus!=='READY'||!d.overview||d.overview.paymentStatus!=='READY')return result('attention','FINANCE_PARTIAL');
  if(d.expensesStatus!=='READY'&&d.expensesStatus!=='DISABLED')return result('attention','EXPENSES_UNAVAILABLE');
  return result('healthy',d.expensesStatus==='DISABLED'?'FINANCE_EXPENSES_PAUSED':'FINANCE_READ');
 }
 if(id==='inventory'){
  const a=d.automation;
  if(!a||typeof a.enabled!=='boolean'||typeof a.bound!=='boolean')return result('unavailable','READ_FAILED');
  if(!a.enabled)return result('paused','AUTO_PAUSED');
  if(!a.bound)return result('attention','CONFIG');
  if(!a.report||!Number.isFinite(Date.parse(a.report.at)))return result('attention','NO_SCAN');
  if(a.report.error)return result('attention','SCAN_ERROR');
  if(Date.parse(a.report.at)>now+60000||now-Date.parse(a.report.at)>60*60*1000)return result('attention','SCAN_STALE');
  if(a.report.pending===null||a.report.pending>0||a.report.review?.length)return result('attention','SCAN_PENDING');
  return result('healthy','SCAN_RECENT');
 }
 return result('healthy','READ_OK');
}
export function createHealthHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now,probes}={}){
 const reads=probes||{
  orders:createOrdersHandler({env,requestFetch:fetcher,clock}),
  complaints:createComplaintsHandler({env,fetcher,verify:verifyAdmin,clock}),
  payments:createPaymentsHandler({env,verifyAdmin,readOwner,fetcher,clock}),
  finance:createOverviewHandler({env,verifyAdmin,readOwner,fetcher,clock}),
  inventory:createInventoryHandler({env,verifyAdmin,readOwner,fetcher,clock})
 };
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let id;try{id=await readCheck(req);}catch{return fail(400,'BAD_REQUEST');}
  let status;
  try{
   if(id==='website'){
    const r=await fetchPublicHomepage(fetcher,{method:'GET',cache:'no-store',signal:AbortSignal.timeout(8000)});
    const ok=r.ok&&r.headers.get('content-type')?.includes('text/html');
    if(r.body)await r.body.cancel();
    status=ok?result('healthy','WEBSITE_HTTP'):result('unavailable','WEBSITE_HTTP_ERROR');
   }else if(id==='billing'){
    if(env.STAFF_PRICE_CODE_PROD_ENABLED!=='true'||env.STAFF_PRICE_PROD_BRIDGE_ENABLED!=='true')status=result('paused','DISABLED');
    else if(!staffCodeProductionAllowed(SITE,context,env)||!hex(env.STAFF_PRICE_PROD_CODE_KEY,64)||!hex(env.STAFF_PRICE_PROD_BRIDGE_KEY,64)||!hex(env.STAFF_PRICE_PROD_EPOCH,32)||env.STAFF_PRICE_PROD_CODE_KEY===env.STAFF_PRICE_PROD_BRIDGE_KEY||env.STAFF_PRICE_PROD_BRIDGE_KEY===env.STAFF_PRICE_TEST_BRIDGE_KEY||env.STAFF_PRICE_PROD_EPOCH===env.STAFF_PRICE_TEST_EPOCH)status=result('attention','CONFIG');
    else status=result('configured','BILLING_CONFIG');
   }else{
    const day=indiaDay(now);
    const actions={orders:{action:'list',page:1,status:'ALL',query:''},complaints:{action:'list',page:1,status:'ALL',query:''},payments:{action:'list',page:1,query:''},finance:{from:day,to:day},inventory:{action:'automation'}};
    // Construct a new fixed, read-only request. Never forward caller-supplied action/URL/body.
    const r=await reads[id](new Request(SITE+'/api/admin-'+(id==='finance'?'financial-overview':id),{method:'POST',headers:{'Content-Type':'application/json','Origin':SITE,'Sec-Fetch-Site':'same-origin','Cookie':req.headers.get('cookie')||''},body:JSON.stringify(actions[id])}),context);
    const d=await r.json();
    status=r.ok&&d?.ok===true?classify(id,d,clock()):failure(d?.code);
   }
  }catch(e){status=result('unavailable',e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':e?.message==='UNEXPECTED_REDIRECT'&&id==='website'?'WEBSITE_HTTP_ERROR':'READ_FAILED');}
  // Never return upstream response, arbitrary errors, records, identifiers, URLs or secrets.
  return reply(200,{ok:true,check:id,...status,checkedAt:new Date(clock()).toISOString()});
 };
}
export default withGithubRenewal(createHealthHandler());
