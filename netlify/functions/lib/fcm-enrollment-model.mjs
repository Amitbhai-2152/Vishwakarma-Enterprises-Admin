import {createHmac,createCipheriv,createDecipheriv,createHash,timingSafeEqual,randomBytes} from 'node:crypto';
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
 if(exact(p,['action','capability','nonce'])&&p.action==='verify'&&typeof p.nonce==='string'&&/^[a-f0-9]{64}$/.test(p.nonce))return p;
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
export function openEnrollmentToken(key,id,r){
 const e=r.encryptedToken;if(!e||typeof e.iv!=='string'||typeof e.tag!=='string'||typeof e.ciphertext!=='string')throw Error('STORE');
 const d=createDecipheriv('aes-256-gcm',derive(key,'token-encryption'),Buffer.from(e.iv,'base64url'));
 d.setAAD(Buffer.from(id));d.setAuthTag(Buffer.from(e.tag,'base64url'));
 const token=Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64url')),d.final()]).toString('utf8');
 if(!/^[-A-Za-z0-9_:]{40,4096}$/.test(token))throw Error('STORE');
 return token;
}
export const nonceHash=nonce=>createHash('sha256').update(nonce).digest('hex');
export const registryState=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':(['pending_verification','verified_pilot'].includes(r.state)&&r.expires>now)?r.state:'expired';
export const state=registryState;
export async function registrationOperation(db,key,p,now){
 const id=deviceKey(key,p.capability);
 for(let attempt=0;attempt<4;attempt++){
  const existing=await db.getWithMetadata(id,{type:'json',consistency:'strong'});
  const current=existing?.data??null;
  if(current&&(!existing.etag||!['pending_verification','verified_pilot','revoked'].includes(current.state)))throw Error('STORE');
  if(p.action==='status')return {state:state(current,now),eligible:false};
  // A capability is single-use after revocation. Fresh explicit consent needs a new capability.
  if(current?.state==='revoked')return {state:'revoked',eligible:false};
  let verified;
  if(p.action==='verify'){
   const challenge=current?.challenge;
   if(!current||state(current,now)!=='pending_verification'||!challenge||challenge.expires<=now||typeof challenge.hash!=='string'||!/^[a-f0-9]{64}$/.test(challenge.hash)||!timingSafeEqual(Buffer.from(challenge.hash,'hex'),Buffer.from(nonceHash(p.nonce),'hex')))throw Error('PROOF_INVALID');
   const {challenge:_,...rest}=current;
   verified={...rest,state:'verified_pilot',verifiedAt:now,eligible:false};
  }
  const next=verified|| (p.action==='revoke'?{state:'revoked',at:now,eligible:false}:{
   state:'pending_verification',consent:CONSENT,at:now,expires:now+TTL,eligible:false,
   encryptedToken:seal(key,id,p.token)
  });
  const result=await db.setJSON(id,next,existing?{onlyIfMatch:existing.etag}:{onlyIfNew:true});
  if(result.modified===true)return {state:next.state,eligible:false};
 }
 throw Error('STORE');
}
