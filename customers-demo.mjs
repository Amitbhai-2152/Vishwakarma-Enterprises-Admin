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
const segments=['ALL','REPEAT','ONE_REQUEST','INACTIVE','NO_COMPLETED','NO_VALID_MOBILE'];
function match(r,s){return s==='ALL'||s==='REPEAT'&&r.completed>=2||s==='ONE_REQUEST'&&r.requests===1||s==='INACTIVE'&&Date.parse(day(0))-Date.parse(r.lastAt)>=90*86400000||s==='NO_COMPLETED'&&r.completed===0||s==='NO_VALID_MOBILE'&&!r.mobileMasked;}
const sampleRecords=new Map();
export function sampleCustomers(p){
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
 let r=sampleRecords.get(p.id)||{id:p.id,reference:p.reference,revision:0,tags:'',notes:'',consent:'UNKNOWN',source:'',consentAt:null,writable:true};
 if(p.action==='saveCustomerRecord'){
 if(r.revision!==p.revision)throw Error('Customer record changed. Reopen the profile before saving.');
 if(p.consent==='OPT_IN'&&(!c.mobileMasked||!p.attested||!p.source.trim()))throw Error('Opt-in requires explicit permission and evidence.');
 r={...r,revision:r.revision+1,tags:p.tags.trim(),notes:p.notes.trim(),consent:p.consent,source:p.consent==='UNKNOWN'?'':p.source.trim(),consentAt:p.consent==='UNKNOWN'?null:day(0)};sampleRecords.set(p.id,r);
 }return {...r};
 }

 if(p.action==='customerDirectory'){
  const found=rows.filter(r=>match(r,p.segment)&&[r.buyer,r.id,r.reference,r.mobileMasked||''].some(v=>v.toLowerCase().includes(p.query.trim().toLowerCase()))).sort((a,b)=>b.lastAt.localeCompare(a.lastAt));
  return {total:found.length,page:1,pageSize:25,rows:found,counts:Object.fromEntries(segments.map(s=>[s,rows.filter(r=>match(r,s)).length])),completedValuePaise:rows.reduce((n,r)=>n+r.completedValuePaise,0),asOf:day(0)};
 }
 const customer=rows.find(r=>r.id===p.id&&r.reference===p.reference);if(!customer)throw Error('NOT_FOUND');
 const orders=Array.from({length:customer.requests},(_,i)=>({id:'VE-'+String(100+Number(customer.id.slice(3))*10+i).padStart(6,'0'),reference:'Sample order '+(i+1),created:new Date(Date.parse(customer.lastAt)-i*3*86400000).toISOString(),method:i%2?'delivery':'pickup',status:i<customer.completed?'COMPLETED':i<customer.completed+customer.cancelled?'CANCELLED':'UNCONFIRMED',totalPaise:i<customer.completed?Math.floor(customer.completedValuePaise/customer.completed)+(i===0?customer.completedValuePaise%customer.completed:0):null}));
 return {customer,mobile:null,address:'Sample delivery address',addressAt:customer.lastAt,aliases:[customer.buyer],history:{total:orders.length,page:1,pageSize:25,rows:orders}};
}

export function clearSampleRecords(){sampleRecords.clear();}
