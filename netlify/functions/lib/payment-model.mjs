export const STATUSES=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
export const METHODS=['CASH','UPI','BANK','OTHER'];
export const MAX=100000000000;
export const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export const id=v=>typeof v==='string'&&/^VE-\d{6,14}$/.test(v);
export const ref=v=>typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);
export const token=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
export const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX;
export const rev=v=>Number.isInteger(v)&&v>=0&&v<=200;
export const txt=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export const identity=o=>id(o?.id)&&ref(o?.reference);
export const orderKey=o=>o.id+'|'+o.reference;
export function clientAction(p){
 if(exact(p,['action','page','query'])&&p.action==='list'&&Number.isInteger(p.page)&&p.page>=1&&p.page<=1000&&txt(p.query,80))return p;
 if(exact(p,['action','id','reference'])&&['history','reminder'].includes(p.action)&&identity(p))return p;
 if(exact(p,['action','id','reference','revision','requestId','kind','amount','method','target','note'])&&p.action==='save'&&identity(p)&&rev(p.revision)&&token(p.requestId)&&txt(p.note,200)){
  if(['RECEIPT','REFUND'].includes(p.kind)&&amount(p.amount)&&p.amount>0&&METHODS.includes(p.method)&&p.target===''&&(p.kind==='RECEIPT'||p.note.trim()))return p;
  if(p.kind==='VOID'&&p.amount===null&&p.method===''&&token(p.target)&&p.note.trim())return p;
 }
 throw Error('BAD_REQUEST');
}
export function verifiedOrder(o){
 if(!identity(o)||!STATUSES.includes(o.status)||!(o.totalPaise===null||amount(o.totalPaise))||(!['UNCONFIRMED','CANCELLED'].includes(o.status)&&o.totalPaise===null))throw Error('ORDER_RESPONSE');
 return {id:o.id,reference:o.reference,status:o.status,totalPaise:o.totalPaise};
}
export function checkedSummary(s){
 if(!identity(s)||!rev(s.revision)||!amount(s.net)||!(s.total===null||amount(s.total))||s.total===null&&(s.revision!==0||s.net!==0)||s.total!==null&&s.net>s.total)throw Error('PAY_RESPONSE');
 return {id:s.id,reference:s.reference,revision:s.revision,net:s.net,total:s.total};
}
export function paymentState(o,s){
 const mismatch=s.total!==null&&o.totalPaise!==s.total;
 const outstanding=o.status==='CANCELLED'?0:o.totalPaise===null?null:Math.max(0,o.totalPaise-s.net);
 return {...o,revision:s.revision,net:s.net,outstanding,refundDue:o.status==='CANCELLED'?s.net:0,state:mismatch?'REVIEW':o.status==='CANCELLED'?(s.net?'REFUND_DUE':'CANCELLED'):o.totalPaise===null?'AWAITING_CONFIRMATION':s.net===0&&o.totalPaise!==0?'UNPAID':outstanding===0?'PAID':'PARTIAL'};
}
export function checkedEntry(e){
 if(!token(e?.eventId)||!rev(e.revision)||e.revision<1||!['RECEIPT','REFUND','VOID'].includes(e.kind)||!amount(e.amount)||e.amount===0||!Number.isSafeInteger(e.delta)||Math.abs(e.delta)!==e.amount||!METHODS.includes(e.method)||!txt(e.note,200)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||new Date(e.at).toISOString()!==e.at||!(e.target===''||token(e.target))||typeof e.voided!=='boolean'||(e.kind==='RECEIPT'&&(e.delta!==e.amount||e.target!==''))||(e.kind==='REFUND'&&(e.delta!==-e.amount||e.target!==''))||(e.kind==='VOID'&&(!token(e.target)||!e.note.trim())))throw Error('PAY_RESPONSE');
 return {eventId:e.eventId,revision:e.revision,kind:e.kind,amount:e.amount,delta:e.delta,method:e.method,note:e.note,at:e.at,target:e.target,voided:e.voided};
}

// Only exact Indian mobile numbers from the freshly verified source order.
export function reminderMobile(v){
 if(typeof v!=='string'||v.length>24||!/^[+0-9 ()-]+$/.test(v))return null;
 const compact=v.replace(/[ ()-]/g,'');
 const local=compact.replace(/^(?:[+]91|91|0)(?=[6-9][0-9]{9}$)/,'');
 return /^[6-9][0-9]{9}$/.test(local)?'91'+local:null;
}
