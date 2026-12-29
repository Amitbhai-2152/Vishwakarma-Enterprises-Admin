// Owner-only CRM metadata. Never writes to Estimate Register or Order Activity.
const CRM_TAB='Customer CRM',CRM_HEADER=['Customer key','Record JSON','Revision','Updated at'];
function crmRecordAction(p){
  if(keys(p,['action','id','reference'])&&p.action==='customerRecord'&&validId(p.id)&&validRef(p.reference))return true;
  return keys(p,['action','id','reference','revision','tags','notes','consent','source','attested'])&&p.action==='saveCustomerRecord'&&validId(p.id)&&validRef(p.reference)&&integer(p.revision,0,1e9)&&textValue(p.tags,120)&&textValue(p.notes,500)&&['UNKNOWN','OPT_IN','OPT_OUT'].includes(p.consent)&&textValue(p.source,120)&&typeof p.attested==='boolean'&&(p.consent!=='OPT_IN'||p.attested&&p.source.trim());
}
// Run manually from the private production Orders project only; never enable writes automatically.
function setupCustomerRecords(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Retry setup.');
  try{
    openOrders();const ss=productionBook();let sheet=ss.getSheetByName(CRM_TAB);
    if(!sheet)sheet=ss.insertSheet(CRM_TAB);
    if(sheet.getLastRow()===0){sheet.getRange(1,1,1,4).setValues([CRM_HEADER]);sheet.setFrozenRows(1);}
    if(!matchesHeader(sheet,CRM_HEADER))fail('SCHEMA');
    SpreadsheetApp.flush();console.log('PASS: private CRM metadata tab ready; writes remain controlled by CRM_WRITE_ENABLED.');
  }finally{lock.releaseLock();}
}
function crmRecordProcess(p,g,now){
  if(!crmRecordAction(p))fail('BAD_REQUEST');
  return crmRecordForKey(p,g,now);
}
function crmRecordForKey(p,g,now){
  const sheet=productionBook().getSheetByName(CRM_TAB);
  const writable=!!sheet&&prop('CRM_WRITE_ENABLED')==='true';
  const key=g.mobile?'M:'+g.mobile:'O:'+g.summary.id;
  let revision=0,record={tags:'',notes:'',consent:'UNKNOWN',source:'',consentAt:null},index=0;
  if(!sheet)fail('UNCONFIGURED');
  if(!matchesHeader(sheet,CRM_HEADER)||sheet.getLastRow()>10001)fail('SCHEMA');
  const rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,4).getValues():[];
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(r[0]!==key)continue;if(index||!integer(r[2],1,1e9))fail('SCHEMA');
    try{record=JSON.parse(r[1]);}catch{fail('SCHEMA');}
    if(!keys(record,['tags','notes','consent','source','consentAt'])||!textValue(record.tags,120)||!textValue(record.notes,500)||!['UNKNOWN','OPT_IN','OPT_OUT'].includes(record.consent)||!textValue(record.source,120)||!(record.consentAt===null||typeof record.consentAt==='string'&&Number.isFinite(Date.parse(record.consentAt))&&new Date(record.consentAt).toISOString()===record.consentAt)||record.consent==='UNKNOWN'&&(record.source!==''||record.consentAt!==null)||record.consent!=='UNKNOWN'&&record.consentAt===null||record.consent==='OPT_IN'&&!record.source.trim())fail('SCHEMA');
    revision=r[2];index=i+2;
  }
  if(p.action==='saveCustomerRecord'){
    if(!writable)fail('UNCONFIGURED');if(revision!==p.revision)fail('STALE');
    if(p.consent==='OPT_IN'&&!g.mobile)fail('BAD_REQUEST');
    const source=p.consent==='UNKNOWN'?'':p.source.trim();
    record={tags:p.tags.trim(),notes:p.notes.trim(),consent:p.consent,source,consentAt:p.consent==='UNKNOWN'?null:record.consent===p.consent&&record.source===source?record.consentAt:new Date(now).toISOString()};
    if(!index&&rows.length>=10000)fail('CAPACITY');
    // Key starts M:/O:, JSON starts {, date starts a digit; user strings cannot become formulas.
    sheet.getRange(index||sheet.getLastRow()+1,1,1,4).setValues([[key,JSON.stringify(record),++revision,new Date(now).toISOString()]]);
    SpreadsheetApp.flush();
  }
  return {record:{id:p.id,reference:p.reference,revision,...record,writable}};
}
