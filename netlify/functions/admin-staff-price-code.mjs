import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import {currentStaffCode} from './lib/staff-price-code.mjs';
export const config={path:'/api/admin-staff-price-code',method:['POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const headers={'Cache-Control':'no-store, private, max-age=0','Pragma':'no-cache','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(status,data)=>jsonResponse(data,status,headers);
const blocked=['ORDERS_PROD_REGISTER_URL','ORDERS_PROD_API_KEY','ORDERS_REGISTER_URL','ORDERS_API_KEY','RESTRICTIONS_PROD_URL','RESTRICTIONS_PROD_KEY','COMPLAINTS_PROD_URL','COMPLAINTS_PROD_KEY','STAFF_PRICE_PROD_CODE_KEY'];
export function staffCodeTestAllowed(origin,context,env){
  if(env.STAFF_PRICE_CODE_TEST_ENABLED!=='true'||env.CONTROLS_PRODUCTION_ENABLED==='true'||blocked.some(k=>env[k]))return false;
  if(approvedTestWorkspace(origin,context,env))return true;
  // Explicitly approve one PR preview, never arbitrary preview hosts or production.
  return /^https:\/\/deploy-preview-[1-9]\d*--leafy-panda-558fad\.netlify\.app$/.test(origin)&&origin===env.STAFF_PRICE_TEST_PREVIEW_ORIGIN&&
    context?.deploy?.context==='deploy-preview'&&(!env.CONTEXT||env.CONTEXT==='deploy-preview');
}
async function exactRead(req){
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return false;
  const reader=req.body?.getReader();if(!reader)return false;
  let raw='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128){await reader.cancel();return false;}raw+=decoder.decode(value,{stream:true});}
    const body=JSON.parse(raw+decoder.decode());return body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===1&&body.action==='current';
  }catch{return false;}finally{reader.releaseLock();}
}
export function createStaffCodeHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,clock=Date.now}={}){
  return async(req,context)=>{
    if(req.method!=='POST')return reply(405,{ok:false,code:'METHOD'});
    if(!staffCodeTestAllowed(new URL(req.url).origin,context,env))return reply(403,{ok:false,code:'TEST_ONLY'});
    if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
    if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
    const owner=await readOwner(req);const now=clock();
    if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||
       (owner.accessExpiresAt!==0&&(!Number.isFinite(owner.accessExpiresAt)||owner.accessExpiresAt<=now)))return reply(403,{ok:false,code:'GITHUB_AUTH'});
    if(!await exactRead(req))return reply(400,{ok:false,code:'BAD_REQUEST'});
    try{return reply(200,{ok:true,mode:'TEST',...currentStaffCode(env.STAFF_PRICE_TEST_CODE_KEY,clock())});}
    catch{return reply(503,{ok:false,code:'UNCONFIGURED'});}
  };
}
export default createStaffCodeHandler();
