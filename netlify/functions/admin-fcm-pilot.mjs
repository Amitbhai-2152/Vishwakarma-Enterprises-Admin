import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,readCookie,ADMIN_COOKIE,GITHUB_COOKIE,REPO_OWNER} from './lib/session.mjs';
import {configFrom,parseAction,approve,verify,accessToken,sendOwner} from './lib/fcm-pilot-sender.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
export const config={path:'/api/admin-fcm-pilot',method:['POST'],rateLimit:{windowLimit:10,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(s,d)=>jsonResponse(d,s,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(s,code)=>reply(s,{ok:false,code});
async function body(req){
 const reader=req.body?.getReader();if(!reader)throw Error();let total=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>4096){await reader.cancel();throw Error();}raw+=decoder.decode(value,{stream:true});}return parseAction(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
async function openStore(){
 const {getStore}=await import('@netlify/blobs');
 return getStore({name:'ve-fcm-owner-pilot-v1',consistency:'strong'});
}
export function createFcmHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now,store=openStore}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.FCM_PILOT_OWNER_SEND_ENABLED!=='true')return fail(403,'DISABLED');
  const a=readCookie(req,ADMIN_COOKIE),g=readCookie(req,GITHUB_COOKIE);if(!a||!g)return fail(401,'AUTH');
  const session=JSON.stringify([a,g]);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p,c;try{p=await body(req);}catch{return fail(400,'BAD_REQUEST');}
  try{c=configFrom(env);}catch{return fail(503,'CONFIG');}
  if(p.action==='status')return reply(200,{ok:true,configured:true,ownerOnly:true});
  if(p.action==='prepare')return reply(200,{ok:true,approval:approve(c,session,p.draft,now)});
  let m;try{m=verify(c,session,p.draft,p.approval,clock());}catch{return fail(409,'APPROVAL_EXPIRED');}
  // OAuth occurs before the durable claim; failure cannot have sent a message.
  let bearer;try{bearer=await accessToken(c,fetcher,clock());}catch{return fail(502,'AUTH_PROVIDER');}
  if(clock()>=m.exp)return fail(409,'APPROVAL_EXPIRED');
  let db;
  try{
   db=await store();
   // Atomic claim across concurrent invocations. Never remove a claim after failure.
   if((await db.setJSON('approval/'+m.id,{state:'claimed',at:clock()},{onlyIfNew:true})).modified!==true)return fail(409,'ALREADY_ATTEMPTED');
   // At most one new send per UTC minute, even with new approvals.
   if((await db.setJSON('minute/'+Math.floor(clock()/60000),{at:clock()},{onlyIfNew:true})).modified!==true)return fail(429,'RATE_LIMIT');
  }catch{return fail(503,'STORE');}
  if(clock()>=m.exp)return fail(409,'APPROVAL_EXPIRED');
  let state='accepted';
  try{await sendOwner(c,p.draft,bearer,fetcher);}catch(e){state=e.message==='UNREGISTERED'?'unregistered':'uncertain';}
  // A failed result write must not permit retry; the durable claim remains.
  try{await db.setJSON('approval/'+m.id,{state,at:clock()});}catch{}
  return state==='accepted'?reply(200,{ok:true,state}):fail(state==='unregistered'?409:502,state==='unregistered'?'UNREGISTERED':'SEND_UNCERTAIN');
 };
}
export default withGithubRenewal(createFcmHandler());
