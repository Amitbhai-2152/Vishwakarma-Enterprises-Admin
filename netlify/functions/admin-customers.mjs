import {withGithubRenewal} from './lib/github-renewal.mjs';
import {financeAction,reconcileFinance,financeView,financeHistory} from './lib/customer-finance.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {sendPaymentBridge} from './admin-payments.mjs';
import {customerAction,checkedDirectory,checkedProfile,checkedLeaderboard,checkedRecord,checkedContacts,checkedContact} from './lib/customer-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const TEST_ENDPOINT='https://script.google.com/macros/s/AKfycbzPoQSJDzkrcrDnpO90JtMvnkXqSm_SfaiSk7nYtqlt2HYllYfF1L2kxe-PutTGfz5xxg/exec';
const URL_PATTERN=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/;
export const config={path:'/api/admin-customers',method:['POST'],rateLimit:{windowLimit:24,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
async function body(req){
 const reader=req.body?.getReader();if(!reader)throw Error();let raw='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>5000){await reader.cancel();throw Error();}raw+=decoder.decode(value,{stream:true});}return customerAction(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
export function createCustomerHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,bridge=sendPaymentBridge,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  // No access until owner deliberately enables this read-only feature in production.
  if(env.CUSTOMERS_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const url=env.ORDERS_PROD_REGISTER_URL,key=env.ORDERS_PROD_API_KEY;
  if(!URL_PATTERN.test(url||'')||!/^[a-f0-9]{64}$/.test(key||'')||env.ORDERS_TEST_API_KEY||url===TEST_ENDPOINT||url===env.ORDERS_TEST_REGISTER_URL||key===env.PAYMENTS_PROD_KEY||url===env.PAYMENTS_PROD_URL)return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=await body(req);}catch{return fail(400,'BAD_REQUEST');}
  if((['createCustomerContact','updateCustomerContact','saveContactRecord'].includes(p.action)&&env.CUSTOMERS_CONTACT_WRITE_ENABLED!=='true')||(['saveCustomerRecord','saveContactRecord'].includes(p.action)&&env.CUSTOMERS_PROFILE_WRITE_ENABLED!=='true'))return fail(403,'WRITE_DISABLED');
  if(financeAction(p)){
    const pk=env.PAYMENTS_PROD_KEY,pu=env.PAYMENTS_PROD_URL;
    if(env.CUSTOMERS_FINANCE_ENABLED!=='true'||env.PAYMENTS_PROD_ENABLED!=='true')return fail(403,'FINANCE_DISABLED');
    if(!/^[a-f0-9]{64}$/.test(pk||'')||!URL_PATTERN.test(pu||'')||pu===TEST_ENDPOINT||pk===key||pu===url||[env.COSTS_PROD_KEY,env.STAFF_PRICE_PROD_BRIDGE_KEY,env.STAFF_PRICE_PROD_CODE_KEY].includes(pk)||[env.COSTS_PROD_URL,env.ORDERS_TEST_REGISTER_URL].includes(pu))return fail(503,'FINANCE_CONFIG');
    try{
      const signal=AbortSignal.timeout(22000);
      if(p.action==='customerFinanceHistory'){
        const [o,s]=await Promise.all([bridge(fetcher,url,key,'PRODUCTION',{action:'detail',id:p.id,reference:p.reference},clock,signal),bridge(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'history',id:p.id,reference:p.reference},clock,signal)]);
        return reply(200,{ok:true,...financeHistory(o.order,s,p)});
      }
      const [o,s]=await Promise.all([bridge(fetcher,url,key,'PRODUCTION',{action:'customerFinancialSnapshot'},clock,signal),bridge(fetcher,pu,pk,'PAYMENTS_PRODUCTION',{action:'customerFinancialSnapshot'},clock,signal)]);
      return reply(200,{ok:true,...financeView(reconcileFinance(o.snapshot,s.snapshot,clock()),p)});
    }catch(e){return fail(e.message==='STALE'?409:e.message==='CAPACITY'?503:502,e.message==='STALE'?'STALE':e.message==='CAPACITY'?'FINANCE_CAPACITY':'FINANCE_UNAVAILABLE');}
  }
  try{
    const d=await bridge(fetcher,url,key,'PRODUCTION',p,clock,AbortSignal.timeout(22000));
    if(p.action==='customerContacts'){const contacts=checkedContacts(d.contacts,p);return reply(200,{ok:true,contacts:{...contacts,writable:contacts.writable&&env.CUSTOMERS_CONTACT_WRITE_ENABLED==='true'}});}
    if(['customerContact','createCustomerContact','updateCustomerContact'].includes(p.action)){const contact=checkedContact(d.contact,p);return reply(200,{ok:true,contact:{...contact,writable:contact.writable&&env.CUSTOMERS_CONTACT_WRITE_ENABLED==='true'}});}
    if(p.action==='customerLeaderboard')return reply(200,{ok:true,leaderboard:checkedLeaderboard(d.leaderboard,p)});
    if(['customerRecord','saveCustomerRecord','contactRecord','saveContactRecord'].includes(p.action)){const record=checkedRecord(d.record,p);return reply(200,{ok:true,record:{...record,writable:record.writable&&env.CUSTOMERS_PROFILE_WRITE_ENABLED==='true'&&(!['contactRecord','saveContactRecord'].includes(p.action)||env.CUSTOMERS_CONTACT_WRITE_ENABLED==='true')}});}
    return p.action==='customerDirectory'?reply(200,{ok:true,directory:checkedDirectory(d.directory,p)}):reply(200,{ok:true,profile:checkedProfile(d.profile,p)});
  }catch(e){if(e?.message==='CONFLICT')return fail(409,'DUPLICATE_CONTACT');if(e?.message==='STALE')return fail(409,'STALE');return fail(e?.message==='BAD_REQUEST'?503:e?.message==='NOT_FOUND'?404:502,e?.message==='BAD_REQUEST'?'BRIDGE_UPGRADE_REQUIRED':e?.message==='NOT_FOUND'?'NOT_FOUND':'READ_FAILED');}
 };
}
export default withGithubRenewal(createCustomerHandler());
