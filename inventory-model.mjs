// Preview-only inventory model. Integer thousandths of the catalogue unit, never inferred stock.
const units=new Set(['piece','meter','kg','litre','box']);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const text=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export const variantValid=v=>Array.isArray(v)&&v.length===5&&text(v[0],80)&&v[0].length>0&&text(v[1],120)&&text(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&units.has(v[4]);
export const key=v=>JSON.stringify(v);
const MAX=1000000000;
const whole=v=>['piece','box'].includes(v[4]);
const qtyValid=(q,v)=>Number.isSafeInteger(q)&&q>=0&&q<=MAX&&(!whole(v)||q%1000===0);
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const fail=code=>{throw Error(code);};
export function parseQuantity(value,variant){if(!variantValid(variant)||typeof value!=='string'||!/^\d{1,7}(\.\d{1,3})?$/.test(value))fail('QUANTITY');const [a,b='']=value.split('.'),q=Number(a)*1000+Number(b.padEnd(3,'0'));if(!qtyValid(q,variant))fail('QUANTITY');return q;}
export function status(r){if(r.stock===null)return 'UNKNOWN';if(r.stock<0)return 'RECOUNT';if(r.stock===0)return 'OUT';if(r.limit>0&&r.stock<=r.limit)return 'LOW';return 'OK';}
function canonical(e){return JSON.stringify(e);}
export function inventory(catalog,events=[]){
 const rows=new Map(),ids=new Map(),orders=new Map(),history=[];
 for(const p of catalog){if(!variantValid(p.variant)||!text(p.name,180)||!qtyValid(p.limit,p.variant)||rows.has(key(p.variant)))fail('CATALOGUE');rows.set(key(p.variant),{...p,stock:null,countedAt:null,sold:0});}
 let last='';
 for(const e of events){
  if(!e||!text(e.id,100)||!e.id||!iso(e.at)||!text(e.note,200))fail('EVENT');
  const prior=ids.get(e.id);if(prior){if(canonical(prior)!==canonical(e))fail('CONFLICT');continue;}
  if(e.at<last)fail('EVENT');
  if(e.type==='COMPLETE'){
   if(!exact(e,['id','type','at','note','order','completedAt','lines'])||!/^VE-[A-Z0-9]{6,20}$/.test(e.order)||!iso(e.completedAt)||e.completedAt>e.at||!Array.isArray(e.lines)||!e.lines.length||e.lines.length>100)fail('ORDER');
   if(orders.has(e.order)){const old=orders.get(e.order);if(canonical(old)!==canonical({completedAt:e.completedAt,lines:e.lines}))fail('ORDER_CONFLICT');ids.set(e.id,e);last=e.at;continue;}
   const byVariant=new Map();
   for(const l of e.lines){if(!exact(l,['variant','quantity'])||!variantValid(l.variant)||!qtyValid(l.quantity,l.variant)||l.quantity<=0)fail('ORDER');const k=key(l.variant),r=rows.get(k);if(!r)fail('UNRESOLVED_VARIANT');const sum=(byVariant.get(k)||0)+l.quantity;if(!qtyValid(sum,r.variant))fail('QUANTITY');byVariant.set(k,sum);}
   // Atomic: an unknown baseline blocks the whole order until resolved. No partial deductions.
   if([...byVariant.keys()].some(k=>rows.get(k).stock===null))fail('COUNT_REQUIRED');
   for(const [k,q] of byVariant){const r=rows.get(k);if(e.completedAt<=r.countedAt)continue;if(!Number.isSafeInteger(r.stock-q)||Math.abs(r.stock-q)>MAX||r.sold+q>MAX)fail('QUANTITY');}
   for(const [k,q] of byVariant){const r=rows.get(k);if(e.completedAt<=r.countedAt)continue;r.stock-=q;r.sold+=q;}
   orders.set(e.order,{completedAt:e.completedAt,lines:e.lines});
  }else{
   if(!exact(e,['id','type','at','note','variant','quantity'])||!variantValid(e.variant)||!qtyValid(e.quantity,e.variant)||!['COUNT','RECEIVE','OFFLINE','LIMIT'].includes(e.type))fail('EVENT');
   const r=rows.get(key(e.variant));if(!r)fail('UNRESOLVED_VARIANT');const q=e.quantity;
   if(e.type==='LIMIT')r.limit=q;
   else if(e.type==='COUNT'){r.stock=q;r.countedAt=e.at;}
   else{if(r.stock===null)fail('COUNT_REQUIRED');if(q<=0)fail('QUANTITY');const next=r.stock+(e.type==='RECEIVE'?q:-q);if(!Number.isSafeInteger(next)||Math.abs(next)>MAX||e.type==='OFFLINE'&&r.sold+q>MAX)fail('QUANTITY');r.stock=next;if(e.type==='OFFLINE')r.sold+=q;}
  }
  last=e.at;ids.set(e.id,e);history.push(e);
 }
 return {rows:[...rows.values()].map(r=>({...r,status:status(r)})),history,completed:orders.size};
}
