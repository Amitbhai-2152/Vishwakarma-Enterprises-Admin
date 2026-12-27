const units=new Set(['piece','meter','kg','litre','box']);
const plain=(v)=>v&&typeof v==='object'&&!Array.isArray(v);
export const exact=(v,ks)=>plain(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const str=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export const validVariant=v=>Array.isArray(v)&&v.length===5&&str(v[0],80)&&v[0].length>0&&str(v[1],120)&&str(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&units.has(v[4]);
export const costValid=v=>v===null||Number.isSafeInteger(v)&&v>=0&&v<=100000000000;
export const revision=v=>Number.isInteger(v)&&v>=0&&v<=20000;
export const variantKey=v=>JSON.stringify(v);
export function action(p){
 if(exact(p,['action'])&&p.action==='list')return p;
 if(exact(p,['action','variant'])&&p.action==='history'&&validVariant(p.variant))return p;
 if(exact(p,['action','variant','cost','revision','requestId'])&&p.action==='save'&&validVariant(p.variant)&&costValid(p.cost)&&revision(p.revision)&&typeof p.requestId==='string'&&/^[a-f0-9]{32}$/.test(p.requestId))return p;
 throw Error('BAD_REQUEST');
}
function mrp(v){if(typeof v!=='number'&&!(typeof v==='string'&&v.trim()))return null;const n=Math.round(Number(v)*100);return Number.isSafeInteger(n)&&n>0&&n<=100000000000?n:null;}
function label(v,n){return String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n);}
export function catalogRows(raw){
 if(!Array.isArray(raw)||raw.length>3000)throw Error('CATALOGUE');
 const rows=new Map(),ambiguous=new Set(),products=new Set(),duplicates=new Set();
 for(const p of raw){if(!plain(p)||p.status==='hidden')continue;
  const id=String(p.id??'').trim(),brand=String(p.brand||''),identity=JSON.stringify([id,brand]);if(products.has(identity))duplicates.add(identity);products.add(identity);
  const unit=units.has(p.unit)?p.unit:'piece',sizes=Array.isArray(p.sizes)?p.sizes.map(s=>({size:String(plain(s)?s.name??s.size??'':s||'').trim(),mrp:mrp(plain(s)?s.mrp:p.mrp)})).filter(s=>s.size):[];
  if(sizes.length>1000)throw Error('CATALOGUE');
  const seen=new Map(),variants=sizes.length?sizes:[{size:'',mrp:mrp(p.mrp)}],sizeCounts=new Map();for(const v of variants)sizeCounts.set(v.size,(sizeCounts.get(v.size)||0)+1);
  for(const s of variants){const occ=seen.get(s.size)||0;seen.set(s.size,occ+1);const variant=[id,brand,s.size,occ,unit];if(!validVariant(variant)||sizeCounts.get(s.size)>1)continue;const key=variantKey(variant);
   if(rows.has(key)){ambiguous.add(key);continue;}const names=plain(p.name)?p.name:{};rows.set(key,{variant,name:label(names.hi||names.en||p.nameHi||p.nameEn||id,180),english:label(names.en||p.nameEn||names.hi||id,180),category:label(p.category,80),mrp:s.mrp});
   if(rows.size>12000)throw Error('CATALOGUE');
  }
 }
 for(const [k,r] of rows){if(duplicates.has(JSON.stringify(r.variant.slice(0,2)))||ambiguous.has(k))rows.delete(k);}
 return [...rows.values()];
}
export function checkedEvent(e){
 if(!exact(e,['variant','cost','revision','at'])||!validVariant(e.variant)||!costValid(e.cost)||!revision(e.revision)||e.revision<1||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||new Date(e.at).toISOString()!==e.at)throw Error('RESPONSE');
 return {variant:e.variant,cost:e.cost,revision:e.revision,at:e.at};
}
export function checkedEvents(v,limit){if(!Array.isArray(v)||v.length>limit)throw Error('RESPONSE');return v.map(checkedEvent);}
