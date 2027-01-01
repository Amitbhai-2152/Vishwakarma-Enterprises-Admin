import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
import {currentStaffCode} from './lib/staff-price-code.mjs';
export const config={path:'/api/admin-staff-price-code',method:['POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const headers={'Cache-Control':'no-store, private, max-age=0','Pragma':'no-cache','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(status,data)=>jsonResponse(data,status,headers);
const productionOrigin='https://leafy-panda-558fad.netlify.app';
export function staffCodeProductionAllowed(origin,context,env){
  // Exact host, deploy context and separate switch. Never generate on a PR preview.
  return origin===productionOrigin&&context?.deploy?.context==='production'&&
    (!env.CONTEXT||env.CONTEXT==='production')&&env.STAFF_PRICE_CODE_PROD_ENABLED==='true'&&
    env.STAFF_PRICE_CODE_TEST_ENABLED!=='true'&&!env.STAFF_PRICE_TEST_CODE_KEY&&!env.STAFF_PRICE_TEST_PREVIEW_ORIGIN;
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
    if(!staffCodeProductionAllowed(new URL(req.url).origin,context,env))return reply(403,{ok:false,code:'PRODUCTION_ONLY'});
    if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
    if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
    const owner=await readOwner(req);const now=clock();
    if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||
       (owner.accessExpiresAt!==0&&(!Number.isFinite(owner.accessExpiresAt)||owner.accessExpiresAt<=now)))return reply(403,{ok:false,code:'GITHUB_AUTH'});
    if(!await exactRead(req))return reply(400,{ok:false,code:'BAD_REQUEST'});
    try{return reply(200,{ok:true,mode:'PRODUCTION',...currentStaffCode(env.STAFF_PRICE_PROD_CODE_KEY,clock())});}
    catch{return reply(503,{ok:false,code:'UNCONFIGURED'});}
  };
}
export default withGithubRenewal(createStaffCodeHandler());
