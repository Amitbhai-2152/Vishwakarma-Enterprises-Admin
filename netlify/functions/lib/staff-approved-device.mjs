import {createHash,createHmac,createPublicKey,randomBytes,timingSafeEqual,verify} from 'node:crypto';
const STORE='ve-approved-billing-devices-v1',ROW='registry',MAX_ACTIVE=8,MAX_RECORDS=32,TTL=60000;
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
export const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export const refOk=v=>typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);
export function keyInfo(k){
 if(!exact(k,['x','y'])||![k.x,k.y].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)))return null;
 try{const key=createPublicKey({key:{kty:'EC',crv:'P-256',x:k.x,y:k.y},format:'jwk'}),j=key.export({format:'jwk'});if(j.x!==k.x||j.y!==k.y)return null;return {key,id:createHash('sha256').update(k.x+'.'+k.y).digest('hex')};}catch{return null;}
}
const mac=(secret,parts)=>createHmac('sha256',secret).update(parts.join('\n')).digest('hex');
const equal=(a,b)=>hex(a,64)&&hex(b,64)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export const deviceEnabled=env=>env.STAFF_APPROVED_DEVICE_ENABLED==='true';
export async function openRegistry(){const {getStore}=await import('@netlify/blobs');return getStore({name:STORE,consistency:'strong'});}
export function registry(store,clock=Date.now){
 async function load(){const r=await store.getWithMetadata(ROW,{type:'json',consistency:'strong'});if(!r)return {data:{v:1,devices:[]},etag:null};if(!r.etag||r.data?.v!==1||!Array.isArray(r.data.devices)||r.data.devices.length>MAX_RECORDS)throw Error('STORAGE');return r;}
 async function update(fn){for(let i=0;i<5;i++){const r=await load(),data=structuredClone(r.data),result=fn(data.devices);if(!result.changed)return result;const saved=await store.setJSON(ROW,data,r.etag?{onlyIfMatch:r.etag}:{onlyIfNew:true});if(saved.modified===true)return result;}throw Error('CONFLICT');}
 return {
  async status(id){if(!hex(id,64))return false;const {data}=await load();return data.devices.some(d=>d.id===id&&d.state==='approved');},
  async list(){const {data}=await load();return data.devices.map(({id,label,state,at})=>({id,label,state,at}));},
  async approve(publicKey,label){const p=keyInfo(publicKey);if(!p||typeof label!=='string'||!/^[\p{L}\p{N} ._-]{1,40}$/u.test(label))return false;const r=await update(ds=>{const d=ds.find(x=>x.id===p.id);if(d)return {changed:false,ok:d.state==='approved'};if(ds.length>=MAX_RECORDS||ds.filter(x=>x.state==='approved').length>=MAX_ACTIVE)return {changed:false,ok:false};ds.push({id:p.id,label,state:'approved',at:clock(),used:[]});return {changed:true,ok:true};});return r.ok;},
  async revoke(id){if(!hex(id,64))return false;return (await update(ds=>{const d=ds.find(x=>x.id===id);if(!d||d.state!=='approved')return {changed:false,ok:false};d.state='revoked';d.used=[];return {changed:true,ok:true};})).ok;},
  async consume(id,nonce,exp){if(!hex(id,64)||!hex(nonce,32)||!Number.isSafeInteger(exp)||exp<=clock()||exp>clock()+TTL)return false;return (await update(ds=>{const d=ds.find(x=>x.id===id&&x.state==='approved');if(!d)return {changed:false,ok:false};d.used=d.used.filter(x=>x.exp>clock());if(d.used.some(x=>x.nonce===nonce)||d.used.length>=8||exp<=clock())return {changed:false,ok:false};d.used.push({nonce,exp});return {changed:true,ok:true};})).ok;}
 };
}
export async function issueChallenge({reg,secret,epoch,publicKey,reference,channel,now}){
 const p=keyInfo(publicKey);if(!p||!refOk(reference)||!hex(channel,32)||!await reg.status(p.id))return null;
 const nonce=randomBytes(16).toString('hex'),expiresAt=now+TTL,token=mac(secret,['VE_DEVICE_CHALLENGE_V1',epoch,p.id,reference,channel,nonce,expiresAt]);
 return {nonce,expiresAt,token};
}
export async function consumeProof({reg,secret,epoch,body,now}){
 if(!exact(body,['action','publicKey','reference','channel','challenge','code','signature'])||body.action!=='unlock'||!refOk(body.reference)||!hex(body.channel,32)||typeof body.code!=='string'||!/^STAFF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(body.code)||typeof body.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(body.signature))return false;
 const p=keyInfo(body.publicKey),c=body.challenge;if(!p||!exact(c,['nonce','expiresAt','token'])||!hex(c.nonce,32)||!Number.isSafeInteger(c.expiresAt)||c.expiresAt<=now||c.expiresAt>now+TTL||!equal(c.token,mac(secret,['VE_DEVICE_CHALLENGE_V1',epoch,p.id,body.reference,body.channel,c.nonce,c.expiresAt])))return false;
 const message=['VE_DEVICE_UNLOCK_V1',p.id,body.reference,body.channel,c.nonce,c.expiresAt,c.token,body.code].join('\n');
 if(!verify('sha256',Buffer.from(message),{key:p.key,dsaEncoding:'ieee-p1363'},Buffer.from(body.signature,'base64url')))return false;
 return await reg.consume(p.id,c.nonce,c.expiresAt);
}
