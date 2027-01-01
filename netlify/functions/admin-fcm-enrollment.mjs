import {withGithubRenewal} from './lib/github-renewal.mjs';
import {randomBytes} from 'node:crypto';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,readCookie,ADMIN_COOKIE,GITHUB_COOKIE,REPO_OWNER} from './lib/session.mjs';
import {configFrom,approve,verify,accessToken,PROJECT} from './lib/fcm-pilot-sender.mjs';
import {exact,keyFrom,registryState,openEnrollmentToken,nonceHash} from './lib/fcm-enrollment-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app',ENDPOINT=SITE+'/api/admin-fcm-enrollment',MAX=50;
export const config={path:'/api/admin-fcm-enrollment',method:['POST'],rateLimit:{windowLimit:15,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(status,data)=>jsonResponse(data,status,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code)=>reply(status,{ok:false,code});
const idOk=id=>typeof id==='string'&&/^device\/[a-f0-9]{64}$/.test(id);
function parse(p){
 if(exact(p,['action'])&&p.action==='status')return p;
 if(!idOk(p?.id))throw Error('BAD_REQUEST');
 if(exact(p,['action','id'])&&p.action==='prepare')return p;
 if(exact(p,['action','id','approval'])&&p.action==='challenge'&&typeof p.approval==='string'&&p.approval.length<1200)return p;
 throw Error('BAD_REQUEST');
}
async function body(req){const reader=req.body?.getReader();if(!reader)throw Error();let raw='',bytes=0;const d=new TextDecoder('utf-8',{fatal:true});try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2048){await reader.cancel();throw Error();}raw+=d.decode(value,{stream:true});}return parse(JSON.parse(raw+d.decode()));}finally{reader.releaseLock();}}
async function openStore(){const {getStore}=await import('@netlify/blobs');return getStore({name:'ve-fcm-pilot-enrollment-v1',consistency:'strong'});}
async function openHistory(){const {getStore}=await import('@netlify/blobs');return getStore({name:'ve-fcm-owner-pilot-v1',consistency:'strong'});}
async function historyView(db){
 const ids=[];
 for await(const page of db.list({prefix:'approval/',paginate:true})){
  for(const b of page.blobs){if(!/^approval\/[0-9a-f-]{36}$/.test(b.key)||ids.includes(b.key))throw Error('STORE');ids.push(b.key);if(ids.length>100)throw Error('CAPACITY');}
 }
 const history=[];
 for(let i=0;i<ids.length;i+=8)await Promise.all(ids.slice(i,i+8).map(async id=>{
  const x=await db.getWithMetadata(id,{type:'json',consistency:'strong'}),r=x?.data;
  if(!r||!['claimed','accepted','uncertain','unregistered'].includes(r.state)||!Number.isSafeInteger(r.at))throw Error('STORE');
  history.push({state:r.state,at:r.at});
 }));
 return history.sort((a,b)=>b.at-a.at).slice(0,10);
}
async function view(db,now){
 const ids=[];
 for await(const page of db.list({prefix:'device/',paginate:true})){
  for(const blob of page.blobs){if(!idOk(blob.key)||ids.includes(blob.key))throw Error('STORE');ids.push(blob.key);if(ids.length>MAX)throw Error('CAPACITY');}
 }
 const rows=[];
 for(let i=0;i<ids.length;i+=8){await Promise.all(ids.slice(i,i+8).map(async id=>{
  const x=await db.getWithMetadata(id,{type:'json',consistency:'strong'});const r=x?.data;
  if(!r||!['pending_verification','verified_pilot','revoked'].includes(r.state)||!Number.isSafeInteger(r.at)||r.eligible!==false)throw Error('STORE');
  rows.push({id,state:registryState(r,now),at:r.at,verifiedAt:r.verifiedAt??null,challengeAt:r.challenge?.at??null,challengePending:!!(r.challenge?.expires>now)});
 }));}
 rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 const counts={pending:0,verified:0,expired:0,revoked:0,eligible:0};
 for(const r of rows){counts[{pending_verification:'pending',verified_pilot:'verified',expired:'expired',revoked:'revoked'}[r.state]]++;}
 return {rows,counts};
}
const active=(r,now)=>r?.eligible===false&&r.state==='pending_verification'&&r.expires>now&&!(r.challenge?.expires>now);
export function createEnrollmentAdmin({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now,store=openStore,historyStore=openHistory}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(req.url!==ENDPOINT||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.FCM_ENROLLMENT_PILOT_ENABLED!=='true')return fail(403,'DISABLED');
  const a=readCookie(req,ADMIN_COOKIE),g=readCookie(req,GITHUB_COOKIE);if(!a||!g)return fail(401,'AUTH');
  const session=JSON.stringify([a,g]);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p,key,db;try{p=await body(req);}catch{return fail(400,'BAD_REQUEST');}
  try{key=keyFrom(env);db=await store();}catch{return fail(503,'CONFIG');}
  const enabled=env.FCM_ENROLLMENT_VERIFICATION_ENABLED==='true'&&env.FCM_PILOT_OWNER_SEND_ENABLED==='true';
  if(p.action==='status'){
   try{const registry=await view(db,now);let history=null;try{history=await historyView(await historyStore());}catch{}return reply(200,{ok:true,...registry,history,canVerify:enabled,campaignsEnabled:false});}catch(e){return fail(503,e.message==='CAPACITY'?'CAPACITY':'STORE');}
  }
  if(!enabled)return fail(403,'DISABLED');
  let creds,entry;try{creds=configFrom(env);entry=await db.getWithMetadata(p.id,{type:'json',consistency:'strong'});}catch{return fail(503,'CONFIG');}
  if(!entry?.etag||!active(entry.data,now))return fail(409,'NOT_PENDING');
  const binding={purpose:'verify-pilot-device-v1',id:p.id,etag:entry.etag};
  if(p.action==='prepare')return reply(200,{ok:true,approval:approve(creds,session,binding,now)});
  let approved;try{approved=verify(creds,session,binding,p.approval,now);}catch{return fail(409,'APPROVAL_EXPIRED');}
  let bearer,token;try{token=openEnrollmentToken(key,p.id,entry.data);bearer=await accessToken(creds,fetcher,clock());}catch{return fail(502,'AUTH_PROVIDER');}
  if(clock()>=approved.exp)return fail(409,'APPROVAL_EXPIRED');
  const nonce=randomBytes(32).toString('hex'),at=clock();
  const next={...entry.data,challenge:{hash:nonceHash(nonce),at,expires:Math.min(at+120000,entry.data.expires)}};
  try{
   if((await db.setJSON('verify-minute/'+Math.floor(at/60000),{at},{onlyIfNew:true})).modified!==true)return fail(429,'RATE_LIMIT');
   if((await db.setJSON(p.id,next,{onlyIfMatch:entry.etag})).modified!==true)return fail(409,'NOT_PENDING');
   // Re-check revoke before issuing the one-time data-only challenge. Even a later
   // concurrent revoke permanently prevents the proof from making a device eligible.
   const fresh=await db.getWithMetadata(p.id,{type:'json',consistency:'strong'});
   if(fresh?.data?.state!=='pending_verification'||fresh.data.challenge?.hash!==next.challenge.hash||fresh.data.expires<=clock()||next.challenge.expires<=clock())return fail(409,'NOT_PENDING');
  }catch{return fail(503,'STORE');}
  try{
   const r=await fetcher('https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify({message:{token,data:{ve_verify:nonce},webpush:{headers:{TTL:'120'}}}}),signal:AbortSignal.timeout(7000)});
   const result=await r.json();if(!r.ok||typeof result.name!=='string'||!result.name.startsWith('projects/'+PROJECT+'/messages/'))throw Error('UNCERTAIN');
   return reply(200,{ok:true,state:'challenge_requested'});
  }catch{return fail(502,'SEND_UNCERTAIN');} // no automatic replay; proof can still arrive after timeout.
 };
}
export default withGithubRenewal(createEnrollmentAdmin());
