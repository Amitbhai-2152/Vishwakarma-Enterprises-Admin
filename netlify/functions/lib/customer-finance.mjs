// Read-only reconciliation; never derives cash from order status.
import {exact,id,ref,txt,verifiedOrder,checkedSummary,checkedEntry,paymentState,orderKey,MAX} from './payment-model.mjs';
const CAP=2500, states=['CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED'];
const datetime=s=>typeof s==='string'&&s.length===24&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const ensure=x=>{if(!x)throw Error('FINANCE_RECONCILIATION');};
const bounded=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const money=n=>bounded(n,0,MAX*CAP);
const rowKeys=['id','reference','buyer','mobileMasked'];
const checkedCustomer=c=>{
 ensure(exact(c,rowKeys)&&id(c.id)&&ref(c.reference)&&txt(c.buyer,72)&&(c.mobileMasked===null||typeof c.mobileMasked==='string'&&/^•••• \d{4}$/.test(c.mobileMasked)));return {...c};
};
export function financeAction(p){
 if(exact(p,['action','mode','page','query'])&&p.action==='customerFinance'&&['PAID','DUE','REFUND'].includes(p.mode)&&bounded(p.page,1,1000)&&txt(p.query,80))return p;
 if(exact(p,['action','id','reference','page'])&&p.action==='customerFinanceProfile'&&id(p.id)&&ref(p.reference)&&bounded(p.page,1,1000))return p;
 if(exact(p,['action','id','reference'])&&p.action==='customerFinanceHistory'&&id(p.id)&&ref(p.reference))return p;
 return null;
}
function freshStamp(s,now){return datetime(s)&&Math.abs(Date.parse(s)-now)<=120000;}
export function reconcileFinance(orders,payments,now=Date.now()){
 ensure(exact(orders,['customers','rows','asOf'])&&freshStamp(orders.asOf,now)&&Array.isArray(orders.customers)&&Array.isArray(orders.rows)&&orders.rows.length<=CAP&&orders.customers.length<=orders.rows.length);
 ensure(exact(payments,['summaries','allNet','asOf'])&&freshStamp(payments.asOf,now)&&Array.isArray(payments.summaries)&&payments.summaries.length<=CAP&&money(payments.allNet));
 const groups=orders.customers.map(c=>({...checkedCustomer(c),net:0,paid:0,due:0,refund:0,dueOrders:0,refundOrders:0,confirmedOrders:0,orders:[]}));
 ensure(new Set(groups.map(c=>c.id)).size===groups.length&&new Set(groups.map(c=>c.reference)).size===groups.length);
 const ledger=new Map();
 for(const raw of payments.summaries){
  ensure(exact(raw,['id','reference','revision','net','total']));const s=checkedSummary(raw),k=orderKey(s);ensure(s.revision>0&&s.total!==null&&!ledger.has(k));ledger.set(k,s);
 }
 const ids=new Set(),refs=new Set(),totals={net:0,paid:0,due:0,refund:0,dueCustomers:0,refundCustomers:0,paidCustomers:0,orders:orders.rows.length};
 for(const raw of orders.rows){
  ensure(Array.isArray(raw)&&raw.length===5&&bounded(raw[4],0,groups.length-1));
  const [id,reference,status,totalPaise,index]=raw,o=verifiedOrder({id,reference,status,totalPaise});
  ensure(!ids.has(id)&&!refs.has(reference));ids.add(id);refs.add(reference);
  const k=orderKey(o),s=ledger.get(k)||{id,reference,revision:0,net:0,total:null};ledger.delete(k);
  ensure(status!=='UNCONFIRMED'||totalPaise===null&&s.revision===0);
  const state=paymentState(o,s);ensure(state.state!=='REVIEW');
  const g=groups[index];g.orders.push(state);g.net+=s.net;
  if(states.includes(status)){g.confirmedOrders++;g.paid+=s.net;g.due+=state.outstanding;if(state.outstanding>0)g.dueOrders++;}
  else if(status==='CANCELLED'){g.refund+=state.refundDue;if(state.refundDue>0)g.refundOrders++;}
 }
 ensure(ledger.size===0);
 for(const g of groups){
  ensure(g.orders.some(o=>o.id===g.id&&o.reference===g.reference)&&g.net===g.paid+g.refund);
  for(const k of ['net','paid','due','refund']){ensure(money(g[k]));totals[k]+=g[k];}
  if(g.due>0)totals.dueCustomers++;if(g.refund>0)totals.refundCustomers++;if(g.paid>0)totals.paidCustomers++;
 }
 ensure(totals.net===payments.allNet&&totals.net===totals.paid+totals.refund&&['net','paid','due','refund'].every(k=>money(totals[k])));
 return {groups,totals,ordersAt:orders.asOf,paymentsAt:payments.asOf};
}
const publicGroup=({orders,...g})=>g;
function pageRows(rows,page){const total=rows.length,p=Math.min(page,Math.max(1,Math.ceil(total/25)));return {total,page:p,pageSize:25,rows:rows.slice((p-1)*25,p*25)};}
export function financeView(snapshot,p){
 const {groups,totals,ordersAt,paymentsAt}=snapshot;
 if(p.action==='customerFinanceProfile'){
  const g=groups.find(c=>c.id===p.id&&c.reference===p.reference);if(!g)throw Error('STALE');
  const sorted=[...g.orders].sort((a,b)=>Number(b.outstanding>0)-Number(a.outstanding>0)||b.id.localeCompare(a.id));
  return {financialProfile:{customer:publicGroup(g),...pageRows(sorted,p.page),ordersAt,paymentsAt}};
 }
 const key={PAID:'paid',DUE:'due',REFUND:'refund'}[p.mode],q=p.query.trim().toLowerCase();
 const rows=groups.filter(g=>g[key]>0&&(!q||[g.buyer,g.mobileMasked||'',g.id,g.reference].some(v=>v.toLowerCase().includes(q)))).sort((a,b)=>b[key]-a[key]||a.id.localeCompare(b.id));
 return {finance:{...pageRows(rows.map(publicGroup),p.page),totals,mode:p.mode,ordersAt,paymentsAt}};
}
export function financeHistory(order,ledger,p){
 const o=verifiedOrder(order),s=checkedSummary(ledger.summary);ensure(o.id===p.id&&o.reference===p.reference&&orderKey(o)===orderKey(s)&&Array.isArray(ledger.entries)&&ledger.entries.length===s.revision&&ledger.entries.length<=200);
 const state=paymentState(o,s);ensure(state.state!=='REVIEW');
 const entries=ledger.entries.map(checkedEntry).sort((a,b)=>a.revision-b.revision);
 ensure(entries.every((e,i)=>e.revision===i+1)&&new Set(entries.map(e=>e.eventId)).size===entries.length&&entries.reduce((n,e)=>n+e.delta,0)===s.net);
 // Private payment notes/event IDs never enter this CRM view.
 return {financialHistory:{order:state,entries:entries.reverse().map(({at,kind,method,delta,voided})=>({at,kind,method,delta,voided}))}};
}
