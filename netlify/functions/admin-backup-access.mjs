import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
export const config={path:'/api/admin-backup-access',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
export function createBackupAccess({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return reply(405,{ok:false,code:'METHOD'});
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return reply(403,{ok:false,code:'PREVIEW'});
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return reply(415,{ok:false,code:'TYPE'});
  const reader=req.body?.getReader();if(!reader)return reply(400,{ok:false,code:'BAD_REQUEST'});
  try{let s='',n=0;const d=new TextDecoder('utf-8',{fatal:true});while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>128){await reader.cancel();throw Error();}s+=d.decode(value,{stream:true});}const p=JSON.parse(s+d.decode());if(!p||Array.isArray(p)||Object.keys(p).length!==1||p.action!=='verify')throw Error();}
  catch{return reply(400,{ok:false,code:'BAD_REQUEST'});}finally{reader.releaseLock();}
  if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return reply(403,{ok:false,code:'OWNER'});
  // Access verification only. No external calls, data sources, backup IDs or secrets.
  return reply(200,{ok:true});
 };
}
export default withGithubRenewal(createBackupAccess());
