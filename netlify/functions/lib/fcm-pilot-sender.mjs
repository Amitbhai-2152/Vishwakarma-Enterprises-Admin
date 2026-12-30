import {createPrivateKey,sign,createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
export const PROJECT='ve-push-pilot-2152';
export const PILOT='https://'+PROJECT+'.web.app/';
const OAUTH='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/firebase.messaging';
const SEND='https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send';
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
export const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
export function configFrom(env){
 const c=JSON.parse(env.FCM_PILOT_SERVICE_ACCOUNT_JSON||'null'), token=env.FCM_PILOT_OWNER_TOKEN, secret=env.FCM_PILOT_APPROVAL_SECRET;
 if(c?.type!=='service_account'||c.project_id!==PROJECT||typeof c.client_email!=='string'||!new RegExp('^[a-z][a-z0-9-]{4,29}@'+PROJECT+'\\.iam\\.gserviceaccount\\.com$').test(c.client_email)||typeof c.private_key!=='string'||c.private_key.length>4096||typeof token!=='string'||!/^[-A-Za-z0-9_:]{40,4096}$/.test(token)||typeof secret!=='string'||secret.length<32||secret.length>256)throw Error('CONFIG');
 const key=createPrivateKey(c.private_key);if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails?.modulusLength<2048)throw Error('CONFIG');
 return {email:c.client_email,key,token,secret};
}
export function parseAction(p){
 if(exact(p,['action'])&&p.action==='status')return p;
 const prepare=exact(p,['action','draft'])&&p.action==='prepare';
 const send=exact(p,['action','draft','approval'])&&p.action==='send'&&typeof p.approval==='string'&&p.approval.length<1200;
 if(!prepare&&!send||!exact(p.draft,['title','body']))throw Error('BAD_REQUEST');
 const clean=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('BAD_REQUEST');return s.trim();};
 return {...p,draft:{title:clean(p.draft.title,48),body:clean(p.draft.body,160)}};
}
const mac=(c,session,draft,part)=>createHmac('sha256',c.secret).update(JSON.stringify(['fcm-owner-pilot-v1',PROJECT,c.token,c.email,session,draft,part])).digest('base64url');
export function approve(c,session,draft,now){
 const part=b64({id:randomUUID(),exp:now+300000});
 return {token:part+'.'+mac(c,session,draft,part),expires:now+300000};
}
export function verify(c,session,draft,token,now){
 try{
  const [part,sig,...rest]=token.split('.');if(rest.length||!part||!sig)throw Error();
  const a=Buffer.from(sig),b=Buffer.from(mac(c,session,draft,part));
  if(a.length!==b.length||!timingSafeEqual(a,b))throw Error();
  const m=JSON.parse(Buffer.from(part,'base64url').toString());
  if(!/^[0-9a-f-]{36}$/.test(m.id)||!Number.isSafeInteger(m.exp)||m.exp<=now||m.exp>now+300000)throw Error();
  return m;
 }catch{throw Error('APPROVAL_EXPIRED');}
}
export async function accessToken(c,fetcher,now){
 const iat=Math.floor(now/1000),part=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:c.email,scope:SCOPE,aud:OAUTH,iat,exp:iat+300});
 const assertion=part+'.'+sign('RSA-SHA256',Buffer.from(part),c.key).toString('base64url');
 const response=await fetcher(OAUTH,{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(7000)});
 if(!response.ok)throw Error('AUTH_PROVIDER');
 const data=await response.json();if(typeof data.access_token!=='string'||!data.access_token||data.access_token.length>4096||/[\r\n]/.test(data.access_token)||data.token_type?.toLowerCase()!=='bearer')throw Error('AUTH_PROVIDER');
 return data.access_token;
}
export async function sendOwner(c,draft,bearer,fetcher){
 // Fixed pilot project + fixed single owner device. No topics, conditions or arbitrary destinations.
 const payload={message:{token:c.token,notification:{title:draft.title,body:draft.body},webpush:{headers:{TTL:'300'},fcm_options:{link:PILOT}}}};
 const r=await fetcher(SEND,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)});
 if(!r.ok){
  // No retry even for 429/5xx; provider acceptance may be ambiguous.
  if(r.status===404||r.status===400){const e=await r.json().catch(()=>null);if(e?.error?.details?.some?.(d=>d?.['@type']==='type.googleapis.com/google.firebase.fcm.v1.FcmError'&&d.errorCode==='UNREGISTERED'))throw Error('UNREGISTERED');}
  throw Error('SEND_UNCERTAIN');
 }
 const d=await r.json();if(typeof d.name!=='string'||!d.name.startsWith('projects/'+PROJECT+'/messages/')||d.name.length>300)throw Error('SEND_UNCERTAIN');
 return true;
}
