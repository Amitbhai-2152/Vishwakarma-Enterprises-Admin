// Fictional examples only. No usable phone numbers, URLs, messages or production identifiers.
const input=[
 ['Sample household A','0001',4,3,0,3285000,3],
 ['Sample household B','0002',2,2,0,1658000,15],
 ['Sample buyer C','0003',1,1,0,127500,7],
 ['Sample buyer D','0004',3,2,1,2448000,106],
 ['Sample buyer E','0005',1,0,0,0,1],
 ['Sample buyer F',null,1,0,1,0,31],
 ['Sample household G','0007',2,1,0,485500,118]
];
const day=(n)=>new Date(Date.UTC(2026,11,29)-86400000*n).toISOString();
const rows=input.map(([buyer,mask,requests,completed,cancelled,completedValuePaise,days],i)=>({id:'VE-'+String(i+1).padStart(6,'0'),reference:'VE-0000000'+(i+1),buyer,mobileMasked:mask?'•••• '+mask:null,firstAt:day(days+(requests-1)*3),lastAt:day(days),requests,completed,cancelled,completedValuePaise}));
const segments=['ALL','REPEAT','ONE_REQUEST','INACTIVE','NO_COMPLETED','NO_VALID_MOBILE','VIP','NEW'];
function match(r,s){return s==='ALL'||s==='REPEAT'&&r.completed>=2||s==='ONE_REQUEST'&&r.requests===1||s==='INACTIVE'&&Date.parse(day(0))-Date.parse(r.lastAt)>=90*86400000||s==='NO_COMPLETED'&&r.completed===0||s==='NO_VALID_MOBILE'&&!r.mobileMasked||s==='VIP'&&(r.completed>=5||r.completedValuePaise>=2500000)||s==='NEW'&&Date.parse(day(0))-Date.parse(r.firstAt)<=30*86400000;}
const sampleRecords=new Map();
const makeContact=(n,name,mask,village,role,linked=null)=>({id:'CC-'+String(n).padStart(32,'0'),name,mobile:'000000'+mask,mobileMasked:'•••• '+mask,village,role,createdAt:day(n),linked,address:'Sample address',revision:1,writable:true});
const initialContacts=()=>[makeContact(1,'Sample plumber','1101','Sample village A','PLUMBER'),makeContact(2,'Sample contractor','1102','Sample village B','CONTRACTOR'),makeContact(3,'Sample household A','0001','Sample village A','HOUSEHOLD',{id:rows[0].id,reference:rows[0].reference})];
let sampleContacts=initialContacts();
function sampleContactRow(c){const {mobile,address,revision,writable,...r}=c;return r;}
function sampleContactAction(p){
 if(p.action==='customerContacts'){
 const q=p.query.trim().toLowerCase(),found=sampleContacts.filter(c=>(p.filter==='ALL'||p.filter==='OFFLINE'&&!c.linked||p.filter==='LINKED'&&c.linked||p.filter===c.role)&&(!q||[c.name,c.mobile,c.village].some(v=>v.toLowerCase().includes(q)))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 const total=found.length,page=Math.min(p.page,Math.max(1,Math.ceil(total/25))),offlineOnly=sampleContacts.filter(c=>!c.linked).length;
 return {total,page,pageSize:25,rows:found.slice((page-1)*25,page*25).map(sampleContactRow),saved:sampleContacts.length,offlineOnly,linkedCount:sampleContacts.length-offlineOnly,registered:rows.length,writable:true};
 }
 if(p.action==='createCustomerContact'){
 if(sampleContacts.some(c=>c.mobile===p.mobile))throw Error('This mobile already exists. Search the customer directories instead.');
 const c={id:'CC-'+String(sampleContacts.length+1).padStart(32,'0'),name:p.name,mobile:p.mobile,mobileMasked:'•••• '+p.mobile.slice(-4),village:p.village,address:p.address,role:p.role,createdAt:day(0),linked:null,revision:1,writable:true};sampleContacts.push(c);return {...c};
 }
 const c=sampleContacts.find(c=>c.id===p.id);if(!c)throw Error('Customer record has changed. Refresh customers.');
 if(p.action==='customerContact')return {...c};
 if(p.action==='updateCustomerContact'){
 if(c.revision!==p.revision)throw Error('Customer record changed. Reopen the profile before saving.');
 Object.assign(c,{name:p.name,village:p.village,address:p.address,role:p.role,revision:c.revision+1});return {...c};
 }
 const key=c.linked?.id||c.id;let r=sampleRecords.get(key)||{revision:0,tags:'',notes:'',consent:'UNKNOWN',source:'',consentAt:null,writable:true};
 if(p.action==='saveContactRecord'){
 if(r.revision!==p.revision)throw Error('Customer record changed. Reopen the profile before saving.');
 if(p.consent==='OPT_IN'&&(!p.attested||!p.source.trim()))throw Error('Opt-in requires explicit permission and evidence.');
 r={...r,revision:r.revision+1,tags:p.tags.trim(),notes:p.notes.trim(),consent:p.consent,source:p.consent==='UNKNOWN'?'':p.source.trim(),consentAt:p.consent==='UNKNOWN'?null:day(0)};sampleRecords.set(key,r);
 }
 return {...r,id:c.id,reference:null};
}

function sampleFinance(p){
 const groups=rows.map(r=>{
 const {id,reference,buyer,mobileMasked}=r,g={id,reference,buyer,mobileMasked,net:0,paid:0,due:0,refund:0,dueOrders:0,refundOrders:0,confirmedOrders:0,orders:[]};
 for(const o of sampleCustomers({action:'customerProfile',id,reference,page:1}).history.rows){
  const totalPaise=o.status==='CANCELLED'&&r.mobileMasked?500000:o.totalPaise;
  const net=o.status==='COMPLETED'?(r.id==='VE-000001'?Math.floor(totalPaise*.7):r.id==='VE-000004'?Math.floor(totalPaise*.5):totalPaise):o.status==='CANCELLED'&&totalPaise?120000:0;
  const outstanding=o.status==='CANCELLED'?0:totalPaise===null?null:totalPaise-net,refundDue=o.status==='CANCELLED'?net:0;
  const state=o.status==='CANCELLED'?(net?'REFUND_DUE':'CANCELLED'):totalPaise===null?'AWAITING_CONFIRMATION':outstanding?(net?'PARTIAL':'UNPAID'):'PAID';
  const reference='VE-'+String(Number(o.id.slice(3))).padStart(8,'0');
  g.orders.push({id:o.id,reference,status:o.status,totalPaise,revision:net?1:0,net,outstanding,refundDue,state});
  g.net+=net;if(o.status==='COMPLETED'){g.paid+=net;g.due+=outstanding;g.confirmedOrders++;if(outstanding)g.dueOrders++;}g.refund+=refundDue;if(refundDue)g.refundOrders++;
 }
 return g;
 });
 const totals={net:0,paid:0,due:0,refund:0,dueCustomers:0,refundCustomers:0,paidCustomers:0,orders:0};for(const g of groups){for(const k of ['net','paid','due','refund'])totals[k]+=g[k];totals.dueCustomers+=g.due>0;totals.refundCustomers+=g.refund>0;totals.paidCustomers+=g.paid>0;totals.orders+=g.orders.length;}
 const publicGroup=({orders,...g})=>g,stamp={ordersAt:day(0),paymentsAt:day(0)};
 if(p.action==='customerFinanceHistory'){const order=groups.flatMap(g=>g.orders).find(o=>o.id===p.id&&o.reference===p.reference);if(!order)throw Error('NOT_FOUND');return {order,entries:order.net?[{at:day(1),kind:'RECEIPT',method:'CASH',delta:order.net,voided:false}]:[]};}
 if(p.action==='customerFinanceProfile'){const g=groups.find(g=>g.id===p.id&&g.reference===p.reference);if(!g)throw Error('NOT_FOUND');return {customer:publicGroup(g),rows:g.orders,total:g.orders.length,page:1,pageSize:25,...stamp};}
 const key={PAID:'paid',DUE:'due',REFUND:'refund'}[p.mode],q=p.query.toLowerCase(),found=groups.filter(g=>g[key]>0&&[g.buyer,g.id,g.reference,g.mobileMasked||''].some(s=>s.toLowerCase().includes(q))).sort((a,b)=>b[key]-a[key]||a.id.localeCompare(b.id));
 return {rows:found.map(publicGroup),total:found.length,page:1,pageSize:25,totals,mode:p.mode,...stamp};
}
export function sampleCustomers(p){
 if(['customerFinance','customerFinanceProfile','customerFinanceHistory'].includes(p.action))return sampleFinance(p);
 if(['customerContacts','customerContact','createCustomerContact','updateCustomerContact','contactRecord','saveContactRecord'].includes(p.action))return sampleContactAction(p);
 if(p.action==='customerLeaderboard'){
 const cutoff=p.period==='ALL'?-Infinity:Date.parse(day(0))-Number(p.period)*86400000;
 const ranked=rows.map(r=>{
 const orders=sampleCustomers({action:'customerProfile',id:r.id,reference:r.reference,page:1}).history.rows.filter(o=>o.status==='COMPLETED'&&Date.parse(o.created)>=cutoff);
 const {id,reference,buyer,mobileMasked}=r;return {id,reference,buyer,mobileMasked,completed:orders.length,completedValuePaise:orders.reduce((n,o)=>n+o.totalPaise,0)};
 }).filter(r=>r.completed).sort((a,b)=>p.mode==='VALUE'?b.completedValuePaise-a.completedValuePaise||b.completed-a.completed||a.id.localeCompare(b.id):b.completed-a.completed||b.completedValuePaise-a.completedValuePaise||a.id.localeCompare(b.id));
 return {mode:p.mode,period:p.period,total:ranked.length,rows:ranked.slice(0,10),asOf:day(0)};
 }
 if(['customerRecord','saveCustomerRecord'].includes(p.action)){
 const c=rows.find(r=>r.id===p.id&&r.reference===p.reference);if(!c)throw Error('NOT_FOUND');
 let r=sampleRecords.get(p.id)||{revision:0,tags:'',notes:'',consent:'UNKNOWN',source:'',consentAt:null,writable:true};
 if(p.action==='saveCustomerRecord'){
 if(r.revision!==p.revision)throw Error('Customer record changed. Reopen the profile before saving.');
 if(p.consent==='OPT_IN'&&(!c.mobileMasked||!p.attested||!p.source.trim()))throw Error('Opt-in requires explicit permission and evidence.');
 r={...r,revision:r.revision+1,tags:p.tags.trim(),notes:p.notes.trim(),consent:p.consent,source:p.consent==='UNKNOWN'?'':p.source.trim(),consentAt:p.consent==='UNKNOWN'?null:day(0)};sampleRecords.set(p.id,r);
 }return {...r,id:p.id,reference:p.reference};
 }

 if(p.action==='customerDirectory'){
  const found=rows.filter(r=>match(r,p.segment)&&[r.buyer,r.id,r.reference,r.mobileMasked||''].some(v=>v.toLowerCase().includes(p.query.trim().toLowerCase()))).sort((a,b)=>b.lastAt.localeCompare(a.lastAt));
  return {total:found.length,page:1,pageSize:25,rows:found,counts:Object.fromEntries(segments.map(s=>[s,rows.filter(r=>match(r,s)).length])),completedValuePaise:rows.reduce((n,r)=>n+r.completedValuePaise,0),asOf:day(0)};
 }
 const customer=rows.find(r=>r.id===p.id&&r.reference===p.reference);if(!customer)throw Error('NOT_FOUND');
 const orders=Array.from({length:customer.requests},(_,i)=>({id:'VE-'+String(100+Number(customer.id.slice(3))*10+i).padStart(6,'0'),reference:'Sample order '+(i+1),created:new Date(Date.parse(customer.lastAt)-i*3*86400000).toISOString(),method:i%2?'delivery':'pickup',status:i<customer.completed?'COMPLETED':i<customer.completed+customer.cancelled?'CANCELLED':'UNCONFIRMED',totalPaise:i<customer.completed?Math.floor(customer.completedValuePaise/customer.completed)+(i===0?customer.completedValuePaise%customer.completed:0):null}));
 return {customer,mobile:null,address:'Sample delivery address',addressAt:customer.lastAt,aliases:[customer.buyer],history:{total:orders.length,page:1,pageSize:25,rows:orders}};
}

export function clearSampleRecords(){sampleRecords.clear();sampleContacts=initialContacts();}
