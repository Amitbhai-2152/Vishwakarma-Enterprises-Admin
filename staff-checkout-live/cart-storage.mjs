// Only public product selections and non-PII request-reference/hash markers are
// retained. Staff grants, tickets and customer details stay in page memory.
const prefix='ve-admin-inline-v1:';
export const key=prefix+'cart';
const ref='ve-estimate-reference-v3';
export function makeCartStorage(storage){
 const referenceStorage={getItem:k=>storage.getItem(prefix+k),setItem:(k,v)=>storage.setItem(prefix+k,v),removeItem:k=>storage.removeItem(prefix+k)};
 const read=()=>{const rows=JSON.parse(storage.getItem(key)||'[]');if(!Array.isArray(rows)||rows.length>100||rows.some(r=>!r||typeof r.id!=='string'||typeof r.brand!=='string'||typeof r.size!=='string'||!Number.isSafeInteger(r.occurrence)||r.occurrence<0||!Number.isSafeInteger(r.qty)||r.qty<1||r.qty>9999))throw Error('CART');return rows;};
 const write=rows=>{if(!rows.length||!read().length)referenceStorage.removeItem(ref);storage.setItem(key,JSON.stringify(rows));};
 return {read,write,key,referenceStorage,referenceEvent:prefix+ref};
}
export function addProduct(rows,product,variantIndex,qty,limit){
 if(!product||product.status==='hidden'||product.availability==='unavailable'||!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(limit)||limit<1||qty>limit)throw Error('CART');
 const sizes=product.sizes||[],v=sizes[variantIndex];if(sizes.length&&!v)throw Error('CART');
 const price=v?v.mrp:product.mrp;if(!(price>0)&&['hide','disable'].includes(product.mrpMode))throw Error('CART');
 const size=v?.name||'',occurrence=sizes.slice(0,variantIndex).filter(x=>x.name===size).length;
 const row={id:String(product.id),brand:String(product.brand||''),size,occurrence,unit:product.unit,name:product.name,qty,price};
 const next=rows.map(x=>({...x})),m=next.find(x=>['id','brand','size','occurrence','unit'].every(k=>x[k]===row[k]));
 if(m){if(m.qty+qty>limit)throw Error('CART');m.qty+=qty;}else{if(next.length>=100)throw Error('CART');next.push(row);}return next;
}
