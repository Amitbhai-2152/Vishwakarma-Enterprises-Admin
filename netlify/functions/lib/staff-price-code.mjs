// Server only. Purpose-separated production generator code; never use a client-supplied key or store codes in Git.
import {createHmac,timingSafeEqual} from 'node:crypto';
export const STAFF_CODE_PERIOD_MS=10*60*1000;
export const STAFF_CODE_PATTERN=/^STAFF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
const ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const keyValid=key=>typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);
export function currentStaffCode(key,now=Date.now()){
  if(!keyValid(key)||!Number.isSafeInteger(now)||now<0)throw Error('UNCONFIGURED');
  const window=Math.floor(now/STAFF_CODE_PERIOD_MS),expiresAt=(window+1)*STAFF_CODE_PERIOD_MS;
  const digest=createHmac('sha256',Buffer.from(key,'hex')).update('VE_STAFF_PRICE_CODE_V1\0PRODUCTION\0'+window).digest();
  // 40 uniformly distributed bits, encoded as eight non-ambiguous base32 symbols.
  let n=digest.readUIntBE(0,5),suffix='';
  for(let i=0;i<8;i++){suffix=ALPHABET[n%32]+suffix;n=Math.floor(n/32);}
  return {code:'STAFF-'+suffix,expiresAt,serverNow:now};
}
// For the future authenticated signing bridge only. No public verification endpoint.
export function verifyStaffCode(key,supplied,now=Date.now()){
  if(typeof supplied!=='string'||!STAFF_CODE_PATTERN.test(supplied))return false;
  try{return timingSafeEqual(Buffer.from(supplied),Buffer.from(currentStaffCode(key,now).code));}catch{return false;}
}
