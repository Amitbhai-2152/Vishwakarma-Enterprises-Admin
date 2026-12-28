import {validAnalytics} from './sales-report.mjs';
import {exact} from './payment-model.mjs';
export const day=now=>new Date(now+19800000).toISOString().slice(0,10);
export function range(p,now){if(!exact(p,['from','to'])||!validAnalytics({action:'analytics',...p})||p.to>day(now))throw Error('BAD_REQUEST');return p;}
const nat=v=>Number.isSafeInteger(v)&&v>=0,signed=v=>Number.isSafeInteger(v);
export function checkedOverview(x,p,sales){
 if(!exact(x,['from','to','finance','payments','paymentStatus'])||x.from!==p.from||x.to!==p.to)throw Error('RESPONSE');
 const f=x.finance,keys=['orders','items','covered','estimated','verified','missing','coveredRevenue','coveredCost','estimatedCost','verifiedCost','coveredGross','drift'];
 if(!exact(f,keys)||!keys.filter(k=>k!=='coveredGross').every(k=>nat(f[k]))||!signed(f.coveredGross)||f.orders!==sales.current.orders||f.items!==sales.current.items||f.estimated+f.verified!==f.covered||f.covered+f.missing!==f.orders||f.coveredRevenue>f.items||f.coveredGross!==f.coveredRevenue-f.coveredCost||f.estimatedCost+f.verifiedCost!==f.coveredCost||f.drift>f.missing||f.covered===0&&(f.coveredCost!==0||f.coveredRevenue!==0)||f.covered===f.orders&&f.coveredRevenue!==f.items)throw Error('RESPONSE');
 if(!['READY','NOT_CONFIGURED','UNAVAILABLE'].includes(x.paymentStatus))throw Error('RESPONSE');
 const b=x.payments,bk=['allNet','periodNet','periodReceipts','periodRefunds','periodCorrections','outstanding','refundDue','confirmedTotal','confirmedNet'];
 if(x.paymentStatus==='READY'){if(!exact(b,bk)||!bk.filter(k=>!['periodNet','periodCorrections'].includes(k)).every(k=>nat(b[k]))||!signed(b.periodNet)||!signed(b.periodCorrections)||b.periodNet!==b.periodReceipts-b.periodRefunds+b.periodCorrections||b.outstanding!==b.confirmedTotal-b.confirmedNet||b.allNet!==b.confirmedNet+b.refundDue)throw Error('RESPONSE');}
 else if(b!==null)throw Error('RESPONSE');
 return {finance:f,payments:b,paymentStatus:x.paymentStatus};
}
