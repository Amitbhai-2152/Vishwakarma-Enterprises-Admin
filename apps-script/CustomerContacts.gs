// Phase 35C: separate owner-only walk-in customer identities, no order/payment writes.
const CRM_CONTACT_TAB='Customer Contacts', CRM_CONTACT_HEADER=['Contact ID','Contact JSON','Revision','Updated at'];
const CRM_CONTACT_ROLES=['HOUSEHOLD','PLUMBER','CONTRACTOR','RETAILER','OTHER'];
const CRM_CONTACT_FILTERS=['ALL','OFFLINE','LINKED',...CRM_CONTACT_ROLES];
function crmContactId(x){return typeof x==='string'&&/^CC-[a-f0-9]{32}$/.test(x);}
function crmContactIdentity(p){return textValue(p.name,72)&&p.name.trim().length>0&&textValue(p.village,80)&&textValue(p.address,280)&&CRM_CONTACT_ROLES.includes(p.role);}
function crmContactAction(p){
 if(keys(p,['action','page','query','filter'])&&p.action==='customerContacts'&&integer(p.page,1,1000)&&textValue(p.query,80)&&CRM_CONTACT_FILTERS.includes(p.filter))return true;
 if(keys(p,['action','id'])&&['customerContact','contactRecord'].includes(p.action)&&crmContactId(p.id))return true;
 if(keys(p,['action','name','mobile','village','address','role'])&&p.action==='createCustomerContact'&&crmContactIdentity(p)&&typeof p.mobile==='string'&&/^[6-9]\d{9}$/.test(p.mobile))return true;
 if(keys(p,['action','id','revision','name','village','address','role'])&&p.action==='updateCustomerContact'&&crmContactId(p.id)&&integer(p.revision,1,1e9)&&crmContactIdentity(p))return true;
 return keys(p,['action','id','revision','tags','notes','consent','source','attested'])&&p.action==='saveContactRecord'&&crmContactId(p.id)&&integer(p.revision,0,1e9)&&textValue(p.tags,120)&&textValue(p.notes,500)&&['UNKNOWN','OPT_IN','OPT_OUT'].includes(p.consent)&&textValue(p.source,120)&&typeof p.attested==='boolean'&&(p.consent!=='OPT_IN'||p.attested&&p.source.trim());
}
function setupCustomerContacts(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Retry setup.');
 try{
  openOrders();const ss=productionBook();
  if(!matchesHeader(ss.getSheetByName(CRM_TAB),CRM_HEADER))fail('UNCONFIGURED');
  let sheet=ss.getSheetByName(CRM_CONTACT_TAB);if(!sheet)sheet=ss.insertSheet(CRM_CONTACT_TAB);
  if(sheet.getLastRow()===0){sheet.getRange(1,1,1,4).setValues([CRM_CONTACT_HEADER]);sheet.setFrozenRows(1);}
  if(!matchesHeader(sheet,CRM_CONTACT_HEADER))fail('SCHEMA');
  SpreadsheetApp.flush();console.log('PASS: private contact tab ready; contact writes remain gated.');
 }finally{lock.releaseLock();}
}
function crmContactProcess(p,groups,now){
 if(!crmContactAction(p))fail('BAD_REQUEST');
 const sheet=productionBook().getSheetByName(CRM_CONTACT_TAB);
 if(!sheet)fail('UNCONFIGURED');
 if(!matchesHeader(sheet,CRM_CONTACT_HEADER)||sheet.getLastRow()>10001)fail('SCHEMA');
 const writable=prop('CRM_CONTACTS_WRITE_ENABLED')==='true',registered=new Map(groups.filter(g=>g.mobile).map(g=>[g.mobile,g.summary]));
 const rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,4).getValues():[];
 const seen=new Set(),mobiles=new Set();
 const contacts=rows.map((r,i)=>{
  let data;try{data=JSON.parse(r[1]);}catch{fail('SCHEMA');}
  if(!crmContactId(r[0])||seen.has(r[0])||!integer(r[2],1,1e9)||!keys(data,['name','mobile','village','address','role','createdAt'])||!crmContactIdentity(data)||typeof data.mobile!=='string'||!/^[6-9]\d{9}$/.test(data.mobile)||mobiles.has(data.mobile)||typeof data.createdAt!=='string'||!Number.isFinite(Date.parse(data.createdAt))||new Date(data.createdAt).toISOString()!==data.createdAt)fail('SCHEMA');
  seen.add(r[0]);mobiles.add(data.mobile);return {id:r[0],revision:r[2],index:i+2,data};
 });
 const linked=c=>{const s=registered.get(c.data.mobile);return s?{id:s.id,reference:s.reference}:null;};
 const listRow=c=>({id:c.id,name:c.data.name,mobileMasked:'•••• '+c.data.mobile.slice(-4),village:c.data.village,role:c.data.role,createdAt:c.data.createdAt,linked:linked(c)});
 const detail=c=>({contact:{...listRow(c),mobile:c.data.mobile,address:c.data.address,revision:c.revision,writable}});
 if(p.action==='customerContacts'){
  const q=p.query.trim().toLowerCase(),digits=crmMobile(q)||q.replace(/[\s()+-]/g,'');
  const filtered=contacts.filter(c=>(p.filter==='ALL'||p.filter==='OFFLINE'&&!linked(c)||p.filter==='LINKED'&&!!linked(c)||c.data.role===p.filter)&&(!q||[c.data.name,c.data.village].some(v=>v.toLowerCase().includes(q))||/^\d+$/.test(digits)&&c.data.mobile.includes(digits)));
  filtered.sort((a,b)=>b.data.createdAt.localeCompare(a.data.createdAt)||a.id.localeCompare(b.id));
  const offlineOnly=contacts.filter(c=>!linked(c)).length;
  return {contacts:{...crmPage(filtered.map(listRow),p.page),saved:contacts.length,offlineOnly,linkedCount:contacts.length-offlineOnly,registered:groups.length,writable}};
 }
 if(p.action==='createCustomerContact'){
  if(!writable)fail('UNCONFIGURED');
  if(mobiles.has(p.mobile)||registered.has(p.mobile))fail('CONFLICT');
  if(rows.length>=10000)fail('CAPACITY');
  const id='CC-'+Utilities.getUuid().replace(/-/g,'').toLowerCase();
  if(!crmContactId(id)||seen.has(id))fail('SCHEMA');
  const data={name:p.name.trim(),mobile:p.mobile,village:p.village.trim(),address:p.address.trim(),role:p.role,createdAt:new Date(now).toISOString()};
  sheet.getRange(sheet.getLastRow()+1,1,1,4).setValues([[id,JSON.stringify(data),1,data.createdAt]]);SpreadsheetApp.flush();
  return detail({id,revision:1,data});
 }
 const c=contacts.find(c=>c.id===p.id);if(!c)fail('NOT_FOUND');
 if(p.action==='customerContact')return detail(c);
 if(p.action==='contactRecord'||p.action==='saveContactRecord'){
  // Same normalized-mobile record that registered orders use; never copy consent.
  const saving=p.action==='saveContactRecord';
  if(saving&&!writable)fail('UNCONFIGURED');
  const result=crmRecordForKey({...p,action:saving?'saveCustomerRecord':'customerRecord',reference:null}, {mobile:c.data.mobile,summary:{id:c.id}},now);
  result.record.writable=result.record.writable&&writable;
  return result;
 }
 if(!writable)fail('UNCONFIGURED');if(c.revision!==p.revision)fail('STALE');
 c.data={...c.data,name:p.name.trim(),village:p.village.trim(),address:p.address.trim(),role:p.role};c.revision++;
 sheet.getRange(c.index,1,1,4).setValues([[c.id,JSON.stringify(c.data),c.revision,new Date(now).toISOString()]]);SpreadsheetApp.flush();
 return detail(c);
}
