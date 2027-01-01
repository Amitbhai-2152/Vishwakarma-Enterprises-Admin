import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,REPO_OWNER} from './lib/session.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const API='https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises-Admin/actions/workflows/public-health-monitor.yml';
const codes=['completed','queued','in_progress','waiting','requested','pending'];
const outcomes=['success','failure','cancelled','timed_out','skipped','neutral','action_required','stale','startup_failure'];
const workflowStates=['active','disabled_manually','disabled_inactivity','disabled_fork','deleted'];
export const config={path:'/api/admin-monitor-status',method:['POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
async function bounded(r,max){
 const reader=r.body?.getReader();if(!reader)throw Error('RESPONSE');const d=new TextDecoder('utf-8',{fatal:true});let n=0,s='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('RESPONSE');}s+=d.decode(value,{stream:true});}return JSON.parse(s+d.decode());}finally{reader.releaseLock();}
}
const iso=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
function run(v){
 if(!v||v.head_branch!=='main'||!['schedule','workflow_dispatch'].includes(v.event)||!Number.isSafeInteger(v.id)||v.id<=0||!codes.includes(v.status)||!iso(v.created_at)||!iso(v.updated_at)||!(v.conclusion===null||outcomes.includes(v.conclusion))||v.status==='completed'&&v.conclusion===null)throw Error('RESPONSE');
 return {id:v.id,event:v.event,status:v.status,conclusion:v.conclusion,createdAt:v.created_at,updatedAt:v.updated_at};
}
export function createMonitorStatus({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,ctx)=>{
  if(req.method!=='POST')return reply(405,{ok:false,code:'METHOD'});
  if(new URL(req.url).origin!==SITE||ctx?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return reply(403,{ok:false,code:'PREVIEW'});
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return reply(415,{ok:false,code:'TYPE'});
  let p;try{p=await bounded(req,128);if(!p||Array.isArray(p)||Object.keys(p).length!==1||p.action!=='status')throw Error();}catch{return reply(400,{ok:false,code:'BAD_REQUEST'});}
  if(!await verifyAdmin(req))return reply(401,{ok:false,code:'AUTH'});
  const owner=await readOwner(req),now=clock();if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return reply(403,{ok:false,code:'OWNER'});
  try{
   const opts={method:'GET',redirect:'error',cache:'no-store',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)};
   // Separate schedule-only query means manual runs cannot hide a stale scheduler.
   const urls=[API,API+'/runs?branch=main&per_page=5',API+'/runs?branch=main&event=schedule&per_page=1'];
   const rs=await Promise.all(urls.map(url=>fetcher(url,opts)));
   if(rs.some(r=>r.status===429||r.status===403&&r.headers.get('x-ratelimit-remaining')==='0'))return reply(503,{ok:false,code:'RATE_LIMIT'});
   if(rs[0].status===404)return reply(200,{ok:true,workflow:'not_found',runs:[],scheduled:null,checkedAt:new Date(clock()).toISOString()});
   if(rs.some(r=>!r.ok))return reply(502,{ok:false,code:'UNAVAILABLE'});
   const [meta,list,scheduled]=await Promise.all(rs.map(r=>bounded(r,1000000)));
   if(meta?.path!=='.github/workflows/public-health-monitor.yml'||!workflowStates.includes(meta.state)||!Array.isArray(list?.workflow_runs)||list.workflow_runs.length>5||!Array.isArray(scheduled?.workflow_runs)||scheduled.workflow_runs.length>1)throw Error('RESPONSE');
   const runs=list.workflow_runs.map(run),last=scheduled.workflow_runs.length?run(scheduled.workflow_runs[0]):null;
   if(last&&last.event!=='schedule')throw Error('RESPONSE');if(new Set(runs.map(v=>v.id)).size!==runs.length)throw Error('RESPONSE');
   return reply(200,{ok:true,workflow:meta.state,runs,scheduled:last,checkedAt:new Date(clock()).toISOString()});
  }catch{return reply(502,{ok:false,code:'UNAVAILABLE'});}
 };
}
export default withGithubRenewal(createMonitorStatus());
