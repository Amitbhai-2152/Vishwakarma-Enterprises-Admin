// Persist the exact operation before sending it. No production editor storage keys are used.
const PREFIX='ve-catalogue-fictional-pending-v1:';
export function pending(storage){
 return Object.keys(storage).filter(k=>k.startsWith(PREFIX)).map(k=>({key:k,raw:storage.getItem(k)}));
}
export function stage(storage,operation){
 const raw=JSON.stringify(operation),key=PREFIX+operation.requestId;
 const existing=storage.getItem(key);
 if(existing!==null&&existing!==raw)throw Error('Request ID already exists');
 storage.setItem(key,raw);
 if(storage.getItem(key)!==raw)throw Error('Could not preserve draft');
 return {key,raw};
}
export async function retry(storage,item,send){
 if(storage.getItem(item.key)!==item.raw)throw Error('Stored draft changed; reload before retrying');
 const p=JSON.parse(item.raw),r=await send(item.raw);
 if(r?.ok===true&&r.reviewOnly===true&&r.kind===p.action&&typeof r.productId==='string'&&(!p.productId||p.productId===r.productId)&&Number.isInteger(r.revision)&&r.revision>0){
  if(storage.getItem(item.key)===item.raw)storage.removeItem(item.key);
  return r;
 }
 throw Error(r?.code||'No confirmed result');
}
