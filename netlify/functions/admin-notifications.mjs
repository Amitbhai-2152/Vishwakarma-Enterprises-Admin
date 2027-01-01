import {withGithubRenewal} from './lib/github-renewal.mjs';
import {jsonResponse,sameOrigin,validAdminSession,readGithubSession,readCookie,ADMIN_COOKIE,GITHUB_COOKIE,REPO_OWNER} from './lib/session.mjs';
import {APP,SEGMENT,UUID,actionModel,checkSegment,historyModel,confirmation,makeApproval,verifyApproval,providerPayload} from './lib/notification-model.mjs';
const SITE='https://leafy-panda-558fad.netlify.app';
const API='https://api.onesignal.com';
export const config={path:'/api/admin-notifications',method:['POST'],rateLimit:{windowLimit:15,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(s,d)=>jsonResponse(d,s,{'Cache-Control':'no-store, private','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(s,code)=>reply(s,{ok:false,code});
async function body(req){
 const reader=req.body?.getReader();if(!reader)throw Error();let raw='',total=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>4096){await reader.cancel();throw Error();}raw+=decoder.decode(value,{stream:true});}return actionModel(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
export function createNotificationHandler({env=process.env,verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch,clock=Date.now}={}){
 return async(req,context)=>{
  if(req.method!=='POST')return fail(405,'METHOD');
  if(new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production'))return fail(403,'PREVIEW');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN');
  if(!await verifyAdmin(req))return fail(401,'AUTH');
  const owner=await readOwner(req),now=clock();
  if(!owner||owner.login!==REPO_OWNER||!Number.isFinite(owner.sessionExp)||owner.sessionExp<=now||!(owner.accessExpiresAt===0||Number.isFinite(owner.accessExpiresAt)&&owner.accessExpiresAt>now))return fail(403,'OWNER');
  if(env.NOTIFICATIONS_PROD_ENABLED!=='true')return fail(403,'DISABLED');
  const key=env.NOTIFICATIONS_PROD_REST_KEY;
  if(typeof key!=='string'||key.length<32||key.length>512||!/^[-A-Za-z0-9_=.]+$/.test(key))return fail(503,'CONFIG');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p;try{p=await body(req);}catch{return fail(400,'BAD_REQUEST');}
  const enabled=env.NOTIFICATIONS_SEND_ENABLED==='true',canSend=enabled&&env.NOTIFICATIONS_PROMOTIONS_ENABLED==='true',ownerId=env.NOTIFICATIONS_OWNER_TEST_SUBSCRIPTION_ID||'',canTest=enabled&&env.NOTIFICATIONS_OWNER_TEST_ENABLED==='true'&&UUID.test(ownerId);
  const call=async(path,payload)=>{
    const r=await fetcher(API+path,{method:payload?'POST':'GET',redirect:'error',headers:{Authorization:'Key '+key,Accept:'application/json',...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(9000)});
    if(!r.ok)throw Error('PROVIDER');return r.json();
  };
  const audience=async()=>checkSegment(await call('/apps/'+APP+'/segments/'+SEGMENT+'?include_segment_detail=true'));
  if(p.action==='status'){
    try{
      const [n,h]=await Promise.allSettled([audience(),call('/notifications?app_id='+APP+'&limit=25&offset=0')]);
      if(h.status!=='fulfilled')return fail(502,'PROVIDER');
      return reply(200,{ok:true,consentVerified:n.status==='fulfilled',count:n.status==='fulfilled'?n.value:null,canSend:canSend&&n.status==='fulfilled',canTest,history:historyModel(h.value)});
    }catch{return fail(502,'PROVIDER');}
  }
  const d=p.draft,test=d.target==='OWNER_TEST',recipient=test?ownerId:'ve_marketing=1';
  if(test?!canTest:!canSend)return fail(403,'SEND_DISABLED');
  const session=readCookie(req,ADMIN_COOKIE)+'|'+readCookie(req,GITHUB_COOKIE);
  if(!readCookie(req,ADMIN_COOKIE)||!readCookie(req,GITHUB_COOKIE))return fail(401,'AUTH');
  try{
    if(p.action==='prepare'){
      const n=test?1:await audience();if(!n)return fail(409,'NO_AUDIENCE');
      return reply(200,{ok:true,approval:makeApproval(key,session,d,recipient,n,now)});
    }
    if(p.confirm!==confirmation(d))return fail(400,'CONFIRM');
    const m=verifyApproval(key,session,d,recipient,p.approval,now);
    const n=test?1:await audience();if(!n||n!==m.n)return fail(409,'AUDIENCE_CHANGED');
    if(clock()>=m.exp)return fail(409,'APPROVAL_EXPIRED');
    // No autonomous dispatch, delayed send, broad segment, user-supplied URL, recipient or app.
    const result=await call('/notifications?c=push',providerPayload(d,m.id,ownerId));
    if(!UUID.test(result?.id||''))return fail(409,'NOT_ACCEPTED');
    return reply(200,{ok:true,id:result.id});
  }catch(e){const code=['APPROVAL_EXPIRED','CONSENT_UNVERIFIED'].includes(e.message)?e.message:p.action==='send'?'SEND_UNCERTAIN':'PROVIDER';return fail(code==='SEND_UNCERTAIN'||code==='PROVIDER'?502:409,code);}
 };
}
export default withGithubRenewal(createNotificationHandler());
