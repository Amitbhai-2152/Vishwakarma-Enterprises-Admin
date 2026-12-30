import {financeAction} from './customer-finance.mjs';
export const SEGMENTS=Object.freeze(['ALL','REPEAT','ONE_REQUEST','INACTIVE','NO_COMPLETED','NO_VALID_MOBILE','VIP','NEW']);
export const STATUSES=Object.freeze(['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED']);
const keys=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const int=(n,min=0,max=10000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);
const id=s=>typeof s==='string'&&/^VE-\d{6,14}$/.test(s);
const ref=s=>typeof s==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(s);
const date=s=>typeof s==='string'&&s.length===24&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const ensure=v=>{if(!v)throw Error('RESPONSE');};
const money=(v,max=1e15)=>int(v,0,max);
export const PERIODS=['ALL','7','30','90','365'];
export const CONTACT_ROLES=['HOUSEHOLD','PLUMBER','CONTRACTOR','RETAILER','OTHER'];
export const CONTACT_FILTERS=['ALL','OFFLINE','LINKED',...CONTACT_ROLES];
const contactId=s=>typeof s==='string'&&/^CC-[a-f0-9]{32}$/.test(s);
const mobile=s=>typeof s==='string'&&/^[6-9]\d{9}$/.test(s);
const contactIdentity=p=>text(p.name,72)&&p.name.trim().length>0&&text(p.village,80)&&text(p.address,280)&&CONTACT_ROLES.includes(p.role);
export function customerAction(p){
  if(financeAction(p))return p;
  if(keys(p,['action','page','query','filter'])&&p.action==='customerContacts'&&int(p.page,1,1000)&&text(p.query,80)&&CONTACT_FILTERS.includes(p.filter))return p;
  if(keys(p,['action','id'])&&['customerContact','contactRecord'].includes(p.action)&&contactId(p.id))return p;
  if(keys(p,['action','name','mobile','village','address','role'])&&p.action==='createCustomerContact'&&contactIdentity(p)&&mobile(p.mobile))return p;
  if(keys(p,['action','id','revision','name','village','address','role'])&&p.action==='updateCustomerContact'&&contactId(p.id)&&int(p.revision,1,1e9)&&contactIdentity(p))return p;
  if(keys(p,['action','id','revision','tags','notes','consent','source','attested'])&&p.action==='saveContactRecord'&&contactId(p.id)&&int(p.revision,0,1e9)&&text(p.tags,120)&&text(p.notes,500)&&['UNKNOWN','OPT_IN','OPT_OUT'].includes(p.consent)&&text(p.source,120)&&typeof p.attested==='boolean'&&(p.consent!=='OPT_IN'||p.attested&&p.source.trim()))return p;
  if(keys(p,['action','mode','period'])&&p.action==='customerLeaderboard'&&['ORDERS','VALUE'].includes(p.mode)&&PERIODS.includes(p.period))return p;
  if(keys(p,['action','id','reference'])&&p.action==='customerRecord'&&id(p.id)&&ref(p.reference))return p;
  if(keys(p,['action','id','reference','revision','tags','notes','consent','source','attested'])&&p.action==='saveCustomerRecord'&&id(p.id)&&ref(p.reference)&&int(p.revision,0,1e9)&&text(p.tags,120)&&text(p.notes,500)&&['UNKNOWN','OPT_IN','OPT_OUT'].includes(p.consent)&&text(p.source,120)&&typeof p.attested==='boolean'&&(p.consent!=='OPT_IN'||p.attested&&p.source.trim()))return p;
  if(keys(p,['action','page','query','segment'])&&p.action==='customerDirectory'&&int(p.page,1,1000)&&text(p.query,80)&&SEGMENTS.includes(p.segment))return p;
  if(keys(p,['action','id','reference','page'])&&p.action==='customerProfile'&&id(p.id)&&ref(p.reference)&&int(p.page,1,1000))return p;
  throw Error('BAD_REQUEST');
}
function summary(c){
  ensure(keys(c,['id','reference','buyer','mobileMasked','firstAt','lastAt','requests','completed','cancelled','completedValuePaise'])&&id(c.id)&&ref(c.reference)&&text(c.buyer,72)&&(c.mobileMasked===null||typeof c.mobileMasked==='string'&&/^•••• \d{4}$/.test(c.mobileMasked))&&date(c.firstAt)&&date(c.lastAt)&&c.firstAt<=c.lastAt&&int(c.requests,1)&&int(c.completed,0,c.requests)&&int(c.cancelled,0,c.requests)&&c.completed+c.cancelled<=c.requests&&money(c.completedValuePaise)&&(!c.completed?c.completedValuePaise===0:true));
  return {...c};
}
function page(o,requested,check){
  ensure(int(o.total)&&int(o.page,1,1000)&&o.pageSize===25&&o.page===Math.min(requested,Math.max(1,Math.ceil(o.total/25)))&&Array.isArray(o.rows)&&o.rows.length===Math.min(25,Math.max(0,o.total-(o.page-1)*25)));
  const rows=o.rows.map(check);ensure(new Set(rows.map(r=>r.id)).size===rows.length);
  return {total:o.total,page:o.page,pageSize:25,rows};
}
export function checkedDirectory(d,p){
  ensure(keys(d,['total','page','pageSize','rows','counts','completedValuePaise','asOf'])&&keys(d.counts,SEGMENTS)&&SEGMENTS.every(k=>int(d.counts[k],0,d.counts.ALL))&&int(d.counts.ALL)&&d.total<=d.counts[p.segment]&&money(d.completedValuePaise)&&date(d.asOf));
  return {...page(d,p.page,summary),counts:{...d.counts},completedValuePaise:d.completedValuePaise,asOf:d.asOf};
}
function order(o){
  ensure(keys(o,['id','reference','created','status','totalPaise','method'])&&id(o.id)&&ref(o.reference)&&date(o.created)&&STATUSES.includes(o.status)&&['pickup','delivery'].includes(o.method)&&(o.totalPaise===null||money(o.totalPaise,1e11))&&(o.status!=='COMPLETED'||o.totalPaise!==null));
  return {...o};
}
export function checkedProfile(d,p){
  ensure(keys(d,['customer','mobile','address','addressAt','aliases','history'])&&(d.mobile===null||typeof d.mobile==='string'&&/^[6-9]\d{9}$/.test(d.mobile))&&text(d.address,280)&&(d.addressAt===null||date(d.addressAt))&&Boolean(d.address)===Boolean(d.addressAt)&&Array.isArray(d.aliases)&&d.aliases.length<=10&&d.aliases.every(x=>text(x,72)));
  const customer=summary(d.customer),history=page(d.history,p.page,order);
  ensure(customer.id===p.id&&customer.reference===p.reference&&history.total===customer.requests&&customer.mobileMasked===(d.mobile?'•••• '+d.mobile.slice(-4):null)&&(!d.addressAt||d.addressAt>=customer.firstAt&&d.addressAt<=customer.lastAt));
  return {customer,mobile:d.mobile,address:d.address,addressAt:d.addressAt,aliases:[...d.aliases],history};
}

export function checkedLeaderboard(d,p){
  ensure(keys(d,['mode','period','total','rows','asOf'])&&d.mode===p.mode&&d.period===p.period&&int(d.total)&&date(d.asOf)&&Array.isArray(d.rows)&&d.rows.length===Math.min(10,d.total));
  const rows=d.rows.map(r=>{ensure(keys(r,['id','reference','buyer','mobileMasked','completed','completedValuePaise'])&&id(r.id)&&ref(r.reference)&&text(r.buyer,72)&&(r.mobileMasked===null||typeof r.mobileMasked==='string'&&/^•••• \d{4}$/.test(r.mobileMasked))&&int(r.completed,1)&&money(r.completedValuePaise));return {...r};});
  ensure(new Set(rows.map(r=>r.id)).size===rows.length);
  const compare=(a,b)=>p.mode==='VALUE'?b.completedValuePaise-a.completedValuePaise||b.completed-a.completed||a.id.localeCompare(b.id):b.completed-a.completed||b.completedValuePaise-a.completedValuePaise||a.id.localeCompare(b.id);
  ensure(rows.every((r,i)=>!i||compare(rows[i-1],r)<=0));return {...d,rows};
}
export function checkedRecord(d,p){
  ensure(keys(d,['id','reference','revision','tags','notes','consent','source','consentAt','writable'])&&d.id===p.id&&d.reference===(p.reference??null)&&int(d.revision,0,1e9)&&text(d.tags,120)&&text(d.notes,500)&&['UNKNOWN','OPT_IN','OPT_OUT'].includes(d.consent)&&text(d.source,120)&&(d.consentAt===null||date(d.consentAt))&&typeof d.writable==='boolean'&&(d.consent==='UNKNOWN'?d.source===''&&d.consentAt===null:d.consentAt!==null)&&(d.consent!=='OPT_IN'||d.source.trim()));
  if(['saveCustomerRecord','saveContactRecord'].includes(p.action))ensure(d.revision===p.revision+1&&d.tags===p.tags.trim()&&d.notes===p.notes.trim()&&d.consent===p.consent);
  return {...d};
}

function contactRow(c){
 ensure(keys(c,['id','name','mobileMasked','village','role','createdAt','linked'])&&contactId(c.id)&&text(c.name,72)&&c.name.trim()&&typeof c.mobileMasked==='string'&&/^•••• \d{4}$/.test(c.mobileMasked)&&text(c.village,80)&&CONTACT_ROLES.includes(c.role)&&date(c.createdAt)&&(c.linked===null||keys(c.linked,['id','reference'])&&id(c.linked.id)&&ref(c.linked.reference)));
 return {...c};
}
export function checkedContacts(d,p){
 ensure(keys(d,['total','page','pageSize','rows','saved','offlineOnly','linkedCount','registered','writable'])&&int(d.saved)&&int(d.offlineOnly,0,d.saved)&&int(d.linkedCount,0,d.saved)&&d.offlineOnly+d.linkedCount===d.saved&&int(d.registered)&&d.linkedCount<=d.registered&&d.total<=d.saved&&typeof d.writable==='boolean');
 const result=page(d,p.page,contactRow);
 ensure(result.rows.every(c=>p.filter==='ALL'||p.filter==='OFFLINE'&&!c.linked||p.filter==='LINKED'&&c.linked||p.filter===c.role));
 return {...d,...result};
}
export function checkedContact(d,p){
 ensure(keys(d,['id','name','mobileMasked','village','role','createdAt','linked','mobile','address','revision','writable'])&&mobile(d.mobile)&&d.mobileMasked==='•••• '+d.mobile.slice(-4)&&text(d.address,280)&&int(d.revision,1,1e9)&&typeof d.writable==='boolean');
 const {mobile:phone,address,revision,writable,...r}=d;contactRow(r);
 if(p.id)ensure(p.id===d.id);
 if(p.action==='createCustomerContact')ensure(d.revision===1&&phone===p.mobile&&d.linked===null);
 if(p.action==='updateCustomerContact')ensure(d.revision===p.revision+1);
 if(['createCustomerContact','updateCustomerContact'].includes(p.action))ensure(d.name===p.name.trim()&&d.village===p.village.trim()&&address===p.address.trim()&&d.role===p.role);
 return {...d};
}
