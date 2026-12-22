// Backwards compatible with older bridge responses; never imply a missing fee is free.
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000000;
export function originalEstimate(o){
 const net=amount(o.estimatePaise)?o.estimatePaise:null;
 const fee=o.method==='pickup'?0:amount(o.estimatedDeliveryPaise)?o.estimatedDeliveryPaise:null;
 const complete=o.missing===0&&net!==null&&fee!==null&&amount(o.estimatedTotalPaise)&&net+fee===o.estimatedTotalPaise;
 const legacyPickup=o.method==='pickup'&&o.missing===0&&net!==null&&o.estimatedTotalPaise===undefined;
 return {net,fee:o.method==='pickup'?0:complete?fee:null,total:complete?o.estimatedTotalPaise:legacyPickup?net:null};
}
export function confirmationAmounts(o){
 const q=originalEstimate(o);
 return {items:o.missing||q.net===null?'':(q.net/100).toFixed(2),delivery:q.fee===null?'':(q.fee/100).toFixed(2)};
}
