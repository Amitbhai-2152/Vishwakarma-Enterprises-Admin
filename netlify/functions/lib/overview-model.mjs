import {validAnalytics} from './sales-report.mjs';
import {exact} from './payment-model.mjs';
import {categories} from './expense-model.mjs';
export const day=now=>new Date(now+19800000).toISOString().slice(0,10);
export function range(p,now){if(!exact(p,['from','to'])||!validAnalytics({action:'analytics',...p})||p.to>day(now))throw Error('BAD_REQUEST');return p;}
const nat=v=>Number.isSafeInteger(v)&&v>=0,signed=v=>Number.isSafeInteger(v);
export function checkedOverview(x,p,sales){
 if(!exact(x,['from','to','finance','payments','paymentStatus'])||x.from!==p.from||x.to!==p.to)throw Error('RESPONSE');
 const f=x.finance,keys=['orders','items','covered','estimated','verified','missing','coveredRevenue','coveredCost','estimatedCost','verifiedCost','estimatedRevenue','verifiedRevenue','coveredGross','drift'];
 if(!exact(f,keys)||!keys.filter(k=>k!=='coveredGross').every(k=>nat(f[k]))||!signed(f.coveredGross)||f.orders!==sales.current.orders||f.items!==sales.current.items||f.estimated+f.verified!==f.covered||f.covered+f.missing!==f.orders||f.coveredRevenue>f.items||f.coveredGross!==f.coveredRevenue-f.coveredCost||f.estimatedCost+f.verifiedCost!==f.coveredCost||f.estimatedRevenue+f.verifiedRevenue!==f.coveredRevenue||(!f.estimated&&(f.estimatedCost!==0||f.estimatedRevenue!==0))||(!f.verified&&(f.verifiedCost!==0||f.verifiedRevenue!==0))||f.drift>f.missing||f.covered===0&&(f.coveredCost!==0||f.coveredRevenue!==0)||f.covered===f.orders&&f.coveredRevenue!==f.items)throw Error('RESPONSE');
 if(!['READY','NOT_CONFIGURED','UNAVAILABLE'].includes(x.paymentStatus))throw Error('RESPONSE');
 const b=x.payments,bk=['allNet','periodNet','periodReceipts','periodRefunds','periodCorrections','outstanding','refundDue','confirmedTotal','confirmedNet'];
 if(x.paymentStatus==='READY'){if(!exact(b,bk)||!bk.filter(k=>!['periodNet','periodCorrections'].includes(k)).every(k=>nat(b[k]))||!signed(b.periodNet)||!signed(b.periodCorrections)||b.periodNet!==b.periodReceipts-b.periodRefunds+b.periodCorrections||b.outstanding!==b.confirmedTotal-b.confirmedNet||b.allNet!==b.confirmedNet+b.refundDue)throw Error('RESPONSE');}
 else if(b!==null)throw Error('RESPONSE');
 return {finance:f,payments:b,paymentStatus:x.paymentStatus};
}

export function checkedExpenses(x,p){
 const months=[];for(let m=p.from.slice(0,7);m<=p.to.slice(0,7);){months.push(m);const next=new Date(m+'-01T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);m=next.toISOString().slice(0,7);}
 if(!exact(x,['from','to','total','active','categories','months'])||x.from!==p.from||x.to!==p.to||!nat(x.total)||x.total>100000000000*10000||!nat(x.active)||x.active>10000||x.total<x.active||x.total>x.active*100000000000||!exact(x.categories,categories)||!exact(x.months,months)||![...Object.values(x.categories),...Object.values(x.months)].every(nat)||Object.values(x.categories).reduce((a,b)=>a+b,0)!==x.total||Object.values(x.months).reduce((a,b)=>a+b,0)!==x.total)throw Error('RESPONSE');
 return x;
}
// This is only the product margin for all tracked completed orders less recorded paid expenses.
// Delivery costs/revenue, other income, unrecorded expenses and off-system sales are not included.
export function afterRecorded(overview,expenses){const f=overview?.finance;if(!f||!expenses||f.covered!==f.orders)return null;const value=f.coveredGross-expenses.total;return signed(value)?value:null;}
