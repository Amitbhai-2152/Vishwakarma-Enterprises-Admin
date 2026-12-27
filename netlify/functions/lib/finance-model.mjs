import {createHash} from 'node:crypto';
import {identity,exact,amount,txt,token,MAX} from './payment-model.mjs';
export const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function client(p){
 if(exact(p,['action','page','query'])&&p.action==='list'&&Number.isInteger(p.page)&&p.page>=1&&p.page<=1000&&txt(p.query,80))return p;
 if(exact(p,['action','id','reference'])&&p.action==='detail'&&identity(p))return p;
 if(exact(p,['action','id','reference','fingerprint','revision','requestId','costs','evidence','reason','reviewed'])&&p.action==='save'&&identity(p)&&/^[a-f0-9]{64}$/.test(p.fingerprint)&&Number.isInteger(p.revision)&&p.revision>=0&&p.revision<100&&token(p.requestId)&&Array.isArray(p.costs)&&p.costs.length>=1&&p.costs.length<=100&&p.costs.every(v=>v===null||amount(v))&&txt(p.evidence,160)&&p.evidence.trim()&&txt(p.reason,200)&&p.reason.trim()&&p.reviewed===true)return p;
 throw Error('BAD_REQUEST');
}
export function order(o){
 if(!identity(o)||o.status!=='COMPLETED'||!amount(o.itemsPaise)||!amount(o.deliveryPaise)||!amount(o.totalPaise)||o.itemsPaise+o.deliveryPaise!==o.totalPaise||!Array.isArray(o.items)||!o.items.length||o.items.length>100||!Array.isArray(o.history)||!iso(o.history[0]?.at)||o.history[0].status!=='COMPLETED'||o.history[0].itemsPaise!==o.itemsPaise||o.history[0].totalPaise!==o.totalPaise||o.history[0].deliveryPaise!==o.deliveryPaise)throw Error('ORDER_RESPONSE');
 const lines=o.items.map(i=>{
  if(!txt(i.name,180)||!i.name||!txt(i.brand,120)||!txt(i.size,120)||!txt(i.unit,20)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>9999)throw Error('ORDER_RESPONSE');
  return {name:i.name,brand:i.brand,size:i.size,unit:i.unit,quantity:i.quantity};
 });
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
 if(!exact(s,['id','reference','fingerprint','revision','requestId','at','costs','evidence','reason'])||s.id!==o.id||s.reference!==o.reference||s.fingerprint!==o.fingerprint||!Number.isInteger(s.revision)||s.revision<1||s.revision>100||!token(s.requestId)||!iso(s.at)||s.at<o.completedAt||!txt(s.evidence,160)||!s.evidence.trim()||!txt(s.reason,200)||!s.reason.trim())throw Error('SNAPSHOT_RESPONSE');
 return {...s,...calculate(o,s.costs)};
}
