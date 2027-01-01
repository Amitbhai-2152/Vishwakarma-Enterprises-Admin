export const requestId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
export function matchingAck(ack,payload){
  return ack?.ok===true&&ack.version===1&&(payload.version!==2||ack.pickupAddressSaved===true)&&(payload.version!==3||ack.deliveryPricingSaved===true)&&(payload.version!==4||ack.walkInSaved===true)&&ack.status==='registered'&&ack.reference===payload.estimate.reference&&ack.requestId===payload.requestId;
}
export async function digest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
