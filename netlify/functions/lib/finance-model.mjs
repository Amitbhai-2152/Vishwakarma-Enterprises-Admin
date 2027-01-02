import {SERVICE_CATALOGUE,cleanMeteredServiceLine} from './service-billing-model.mjs';
import {createHash} from 'node:crypto';
import {validVariant} from './cost-model.mjs';
import {identity,exact,amount,txt,token,MAX} from './payment-model.mjs';
export const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function client(p){
 if(exact(p,['action','page','query'])&&p.action==='list'&&Number.isInteger(p.page)&&p.page>=1&&p.page<=1000&&txt(p.query,80))return p;
 if(exact(p,['action','id','reference'])&&p.action==='detail'&&identity(p))return p;
 if(exact(p,['action','id','reference','fingerprint','revision','requestId'])&&p.action==='capture'&&identity(p)&&typeof p.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(p.fingerprint)&&p.revision===0&&token(p.requestId))return p;
 if(exact(p,['action','id','reference','fingerprint','revision','requestId','costs','evidence','reason','reviewed'])&&p.action==='save'&&identity(p)&&/^[a-f0-9]{64}$/.test(p.fingerprint)&&Number.isInteger(p.revision)&&p.revision>=0&&p.revision<100&&token(p.requestId)&&Array.isArray(p.costs)&&p.costs.length>=1&&p.costs.length<=100&&p.costs.every(v=>v===null||amount(v))&&txt(p.evidence,160)&&p.evidence.trim()&&txt(p.reason,200)&&p.reason.trim()&&p.reviewed===true)return p;
 throw Error('BAD_REQUEST');
}
export function order(o){
 if(!identity(o)||o.status!=='COMPLETED'||!amount(o.itemsPaise)||!amount(o.deliveryPaise)||!amount(o.totalPaise)||o.itemsPaise+o.deliveryPaise!==o.totalPaise||!Array.isArray(o.items)||!o.items.length||o.items.length>100||!Array.isArray(o.history)||!iso(o.history[0]?.at)||o.history[0].status!=='COMPLETED'||o.history[0].itemsPaise!==o.itemsPaise||o.history[0].totalPaise!==o.totalPaise||o.history[0].deliveryPaise!==o.deliveryPaise)throw Error('ORDER_RESPONSE');
 const typed=o.serviceOrder===true,ids=new Set();let total=0;
 const lines=o.items.map(i=>{
  if(!txt(i.name,180)||!i.name||!txt(i.brand,120)||!txt(i.size,120)||!txt(i.unit,20)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>9999)throw Error('ORDER_RESPONSE');
  const service=typed&&i.kind==='service';
  if(typed){if(!amount(i.amountPaise)||i.amountPaise<=0||!['product','service'].includes(i.kind)||o.staffOrder!==true||o.deliveryPaise!==0)throw Error('ORDER_RESPONSE');total+=i.amountPaise;}
  if(service){const item=cleanMeteredServiceLine({kind:'service',serviceId:i.serviceId,unit:i.unit,quantity:i.quantity,unitPricePaise:i.unitPricePaise});if(ids.has(i.serviceId)||item.amountPaise!==i.amountPaise||SERVICE_CATALOGUE.find(s=>s.id===i.serviceId)?.name.en!==i.name||i.brand!==''||i.size!==''||i.priceSource!=='STAFF_SERVICE')throw Error('ORDER_RESPONSE');ids.add(i.serviceId);}else if(i.kind==='service'||i.priceSource==='STAFF_SERVICE'||Object.hasOwn(i,'serviceId'))throw Error('ORDER_RESPONSE');
  return {name:i.name,brand:i.brand,size:i.size,unit:i.unit,quantity:i.quantity,...(service?{kind:'service',serviceId:i.serviceId,unitPricePaise:i.unitPricePaise,amountPaise:i.amountPaise}:{})};
 });
 if(typed&&(!ids.size||total!==o.itemsPaise))throw Error('ORDER_RESPONSE');
 const a={id:o.id,reference:o.reference,completedAt:o.history[0].at,itemsPaise:o.itemsPaise,deliveryPaise:o.deliveryPaise,lines};
 return {...a,fingerprint:createHash('sha256').update(JSON.stringify(a)).digest('hex')};
}
export function calculate(o,costs){
 if(!Array.isArray(costs)||costs.length!==o.lines.length||!costs.every(c=>c===null||amount(c)))throw Error('BAD_COSTS');
 const known=costs.reduce((n,c)=>n+(c??0),0),missing=costs.filter(c=>c===null).length;
 if(!Number.isSafeInteger(known)||known>MAX*100)throw Error('BAD_COSTS');
 return {knownCostPaise:known,missing,cogsPaise:missing?null:known,merchandiseGrossPaise:missing?null:o.itemsPaise-known};
}
export function checkedSnapshot(s,o){
 const keys=['id','reference','fingerprint','revision','requestId','at','costs','evidence','reason'],estimated=exact(s,[...keys,'kind','provenance'])&&s.kind==='ESTIMATED';
 if((!estimated&&!exact(s,keys))||s.id!==o.id||s.reference!==o.reference||s.fingerprint!==o.fingerprint||!Number.isInteger(s.revision)||s.revision<1||s.revision>100||!token(s.requestId)||!iso(s.at)||s.at<o.completedAt||!txt(s.evidence,160)||!s.evidence.trim()||!txt(s.reason,200)||!s.reason.trim())throw Error('SNAPSHOT_RESPONSE');
 const totals=calculate(o,s.costs);
 if(estimated){
  if(s.revision!==1||!Array.isArray(s.provenance)||s.provenance.length!==o.lines.length||!s.provenance.every((p,i)=>{
   if(!exact(p,['variant','rate','status'])||!['SERVICE_COST_UNRECORDED','IDENTITY_UNAVAILABLE','NO_HISTORICAL_RATE','RATE_CLEARED','COST_LIMIT','ESTIMATED'].includes(p.status))return false;
   if(o.lines[i].kind==='service')return p.status==='SERVICE_COST_UNRECORDED'&&p.variant===null&&p.rate===null&&s.costs[i]===null;
   if(p.status==='SERVICE_COST_UNRECORDED')return false;
   if(p.status==='IDENTITY_UNAVAILABLE')return p.variant===null&&p.rate===null&&s.costs[i]===null;
   if(!validVariant(p.variant)||p.variant[1]!==o.lines[i].brand||p.variant[2]!==o.lines[i].size||p.variant[4]!==o.lines[i].unit)return false;
   if(p.status==='NO_HISTORICAL_RATE')return p.rate===null&&s.costs[i]===null;
   const r=p.rate;if(!exact(r,['at','revision','unitCost'])||!iso(r.at)||r.at>o.completedAt||!Number.isInteger(r.revision)||r.revision<1||r.revision>20000||!(r.unitCost===null||amount(r.unitCost)))return false;
   if(p.status==='RATE_CLEARED')return r.unitCost===null&&s.costs[i]===null;
   if(r.unitCost===null)return false;const total=r.unitCost*o.lines[i].quantity;
   return p.status==='ESTIMATED'?amount(total)&&s.costs[i]===total:!amount(total)&&s.costs[i]===null;
  }))throw Error('SNAPSHOT_RESPONSE');
  // Estimate may be incomplete; never expose an estimated number as verified COGS/profit.
  return {...s,knownCostPaise:null,missing:totals.missing,cogsPaise:null,merchandiseGrossPaise:null,estimatedKnownCostPaise:totals.knownCostPaise,estimatedCogsPaise:totals.cogsPaise,estimatedGrossPaise:totals.merchandiseGrossPaise};
 }
 return {...s,...totals};
}
