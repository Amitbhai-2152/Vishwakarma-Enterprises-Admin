import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession} from './lib/session.mjs';
import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import orders from './admin-orders.mjs';
import restrictions from './admin-restrictions.mjs';
import complaints from './admin-complaints.mjs';
import controls from './admin-controls.mjs';
import {createProbes,publicServices} from './lib/health-probes.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const list={action:'list',query:'',status:'ALL',page:1};
const services=Object.freeze({orders:[orders,list],restrictions:[restrictions,list],complaints:[complaints,list],settings:[controls,{action:'load'}]});
export const config={path:'/api/admin-environment',method:['POST'],rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,body)=>jsonResponse(body,status,{'Cache-Control':'no-store'});
export function createHandler({env=process.env,verify=validAdminSession,handlers=services,probe=createProbes({env})}={}){
 return async (req,context)=>{
  if(req.method!=='POST')return reply(405,{ok:false});
  const origin=new URL(req.url).origin;
  const prod=origin===SITE&&context?.deploy?.context==='production';
  const test=approvedTestWorkspace(origin,context,env);
  if(!prod&&!test)return reply(403,{ok:false,code:'CONTEXT'});
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return reply(403,{ok:false,code:'ORIGIN'});
  if(!await verify(req))return reply(401,{ok:false,code:'AUTH'});
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return reply(415,{ok:false});
  // Small, exact allowlist; callers cannot submit URLs, actions, IDs or writes.
  const reader=req.body?.getReader();let raw='',size=0;
  if(!reader)return reply(400,{ok:false});
  try{const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128){await reader.cancel();return reply(400,{ok:false})}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}catch{return reply(400,{ok:false})}finally{reader.releaseLock()}
  let p;try{p=JSON.parse(raw)}catch{return reply(400,{ok:false})}
  if(!p||Object.keys(p).length!==1||typeof p.service!=='string'||(!Object.hasOwn(services,p.service)&&!publicServices.includes(p.service)))return reply(400,{ok:false});
  const mode=prod?'PRODUCTION':'TEST';
  if(publicServices.includes(p.service)){
   let code='UNAVAILABLE';
   try{const value=await probe(p.service,req,mode);if(['CONNECTED','CONFIGURATION','GITHUB_AUTH','SCHEMA','RATE_LIMIT','UNAVAILABLE'].includes(value))code=value}catch{}
   return reply(200,{ok:code==='CONNECTED',mode,code});
  }
  const [handler,body]=handlers[p.service];
  const headers=new Headers({'Content-Type':'application/json',Origin:origin,'Sec-Fetch-Site':'same-origin'});
  if(req.headers.has('cookie'))headers.set('cookie',req.headers.get('cookie'));
  try{
   const result=await handler(new Request(origin+'/api/admin-'+(p.service==='settings'?'controls':p.service),{method:'POST',headers,body:JSON.stringify(body)}),context);
   const data=await result.json();
   // Intentionally never return any customer rows, settings or upstream diagnostics.
   const connected=result.ok&&data?.ok===true&&(p.service!=='settings'||data.mode===(prod?'PRODUCTION':'TEST'));
   const code=connected?'CONNECTED':data?.code==='GITHUB_AUTH'?'GITHUB_AUTH':result.status===401?'AUTH':['UNCONFIGURED','DISABLED'].includes(data?.code)?'CONFIGURATION':data?.code==='SCHEMA'?'SCHEMA':data?.code==='DENIED'?'DENIED':data?.code==='BUSY'?'BUSY':data?.code==='CAPACITY'?'CAPACITY':result.status===403?'RESTRICTED':'UNAVAILABLE';
   return reply(200,{ok:connected,mode:prod?'PRODUCTION':'TEST',code});
  }catch{return reply(200,{ok:false,mode:prod?'PRODUCTION':'TEST',code:'UNAVAILABLE'})}
 };
}
export default withGithubRenewal(createHandler());
