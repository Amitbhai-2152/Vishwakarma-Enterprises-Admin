import {createHmac,createCipheriv,randomBytes} from 'node:crypto';
const DAY=86400000;
export const CONSENT='shop-offers-v1';
export const TTL=30*DAY;
export const ORIGIN='https://ve-push-pilot-2152.web.app';
const SITE='https://leafy-panda-558fad.netlify.app';
export const ENDPOINT=SITE+'/api/fcm-enrollment';
export const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function model(p){
 if(!p||typeof p.capability!=='string'||!/^[a-f0-9]{64}$/.test(p.capability))throw Error('BAD_REQUEST');
 if(exact(p,['action','capability'])&&['status','revoke'].includes(p.action))return p;
 if(!exact(p,['action','capability','token','consent'])||p.action!=='register'||p.consent!==CONSENT||typeof p.token!=='string'||!/^[-A-Za-z0-9_:]{40,4096}$/.test(p.token))throw Error('BAD_REQUEST');
 return p;
}
export function keyFrom(env){
 const value=env.FCM_ENROLLMENT_STORAGE_KEY;
 if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('CONFIG');
 return Buffer.from(value,'hex');
}
const derive=(key,label)=>createHmac('sha256',key).update('ve-fcm-enrollment-v1:'+label).digest();
export const deviceKey=(key,capability)=>'device/'+createHmac('sha256',derive(key,'device-index')).update(capability).digest('hex');
function seal(key,id,token){
 const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',derive(key,'token-encryption'),iv);
 cipher.setAAD(Buffer.from(id));
 const ct=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
 return {iv:iv.toString('base64url'),ciphertext:ct.toString('base64url'),tag:cipher.getAuthTag().toString('base64url')};
}
const state=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':r.state==='pending_verification'&&r.expires>now?'pending_verification':'expired';
export async function registrationOperation(db,key,p,now){
 const id=deviceKey(key,p.capability);
 for(let attempt=0;attempt<4;attempt++){
  const existing=await db.getWithMetadata(id,{type:'json',consistency:'strong'});
  const current=existing?.data??null;
  if(current&&(!existing.etag||!['pending_verification','revoked'].includes(current.state)))throw Error('STORE');
  if(p.action==='status')return {state:state(current,now),eligible:false};
  // A capability is single-use after revocation. Fresh explicit consent needs a new capability.
  if(current?.state==='revoked')return {state:'revoked',eligible:false};
  const next=p.action==='revoke'?{state:'revoked',at:now,eligible:false}:{
   state:'pending_verification',consent:CONSENT,at:now,expires:now+TTL,eligible:false,
   encryptedToken:seal(key,id,p.token)
  };
  const result=await db.setJSON(id,next,existing?{onlyIfMatch:existing.etag}:{onlyIfNew:true});
  if(result.modified===true)return {state:next.state,eligible:false};
 }
 throw Error('STORE');
}
