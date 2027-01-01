// Checkout contact fields only. Keep the existing registration payload shape
// and address column limit; do not quote or promise a delivery fee here.
export const ADDRESS_LIMIT=280;
export function normalizePin(value){
 if(typeof value!=='string')return null;
 const s=value.normalize('NFKC').trim().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x0966));
 return /^[1-9][0-9]{5}$/.test(s)?s:null;
}
const trim=v=>typeof v==='string'?v.trim():'';
const badControl=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const validVillage=v=>!!trim(v)&&trim(v).length<=72&&!/[\x00-\x1f\x7f]/.test(v);
export function deliveryAddress(d){
 if(d?.method==='pickup')return trim(d.pickupAddress);
 if(d?.method!=='delivery')return '';
 const village=trim(d.village),pin=normalizePin(d.pin),address=trim(d.address);
 // An old unchanged request needs exactly the same address bytes for its
 // existing fingerprint. New requests are gated by deliveryFieldIssues.
 if(!village&&!trim(d.pin))return address;
 return 'Village: '+village+' | PIN: '+(pin??trim(d.pin))+' | Address: '+address;
}
export function deliveryFieldIssues(d){
 if(d?.method==='pickup'){const address=trim(d.pickupAddress);return address.length>ADDRESS_LIMIT||badControl.test(address)?['pickupAddress']:[];}
 if(d?.method!=='delivery')return [];
 const issues=[];
 if(!validVillage(d.village))issues.push('village');
 if(!normalizePin(d.pin))issues.push('pin');
 const address=trim(d.address);
 if(!address||badControl.test(address)||deliveryAddress(d).length>ADDRESS_LIMIT)issues.push('address');
 return issues;
}
export function clearDeliveryFields(d){d.village='';d.pin='';d.address='';return d}
export function clearInactiveAddress(d){if(d.method==='pickup')clearDeliveryFields(d);else d.pickupAddress='';return d}
// Version 2 is deliberately limited to pickup requests with an address. Older
// deployments reject it rather than silently dropping the address.
export function registrationVersion(d){return d?.method==='pickup'&&trim(d.pickupAddress)?2:1}
export function legacyExactDelivery(d,registration,fingerprint){
 return d?.method==='delivery'&&!trim(d.village)&&!trim(d.pin)&&!!trim(d.address)&&
  typeof registration?.requestId==='string'&&/^[a-f0-9]{32}$/.test(registration.requestId)&&
  registration.conflict!==true&&typeof fingerprint==='string'&&fingerprint.length>0&&registration.fingerprint===fingerprint;
}

