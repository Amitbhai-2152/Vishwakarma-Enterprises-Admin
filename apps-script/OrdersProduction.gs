// Vishwakarma Enterprises — PRODUCTION-only private order management bridge (new standalone project).
// This project NEVER writes to Estimate Register or touches its sequence properties.
const ORDERS_MODE='PRODUCTION', ORDERS_PROD_NAME='Vishwakarma Enterprises – Estimate Register';
const ORDERS_REGISTER='Estimate Register', ORDERS_HISTORY='Order Activity';
const ORDER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
const ACTIVITY_HEADERS=['Private estimate no.','Public reference','Revision','Changed at (IST)','Status','Confirmed items (paise)','Delivery fee (paise)','Final amount (paise)','Internal note'];
const STATUS=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
const MAX_RECORDS=10000, MAX_EVENTS=50000, MAX_AMOUNT=100000000000;
function fail(code){const e=new Error(code);e.code=code;throw e;}
function prop(name){return PropertiesService.getScriptProperties().getProperty(name)||'';}
function configured(){return /^[a-f0-9]{64}$/.test(prop('ORDERS_PROD_API_KEY'))&&/^[A-Za-z0-9_-]{20,150}$/.test(prop('ORDERS_PROD_SHEET_ID'));}
function matchesHeader(sheet,headers){return sheet&&sheet.getLastRow()>=1&&JSON.stringify(sheet.getRange(1,1,1,headers.length).getValues()[0])===JSON.stringify(headers);}
function productionBook(configure=false){if(!configured())fail('UNCONFIGURED');const id=prop('ORDERS_PROD_SHEET_ID'),bound=prop('ORDERS_BOUND_PROD_SHEET_ID');if((bound&&bound!==id)||(!configure&&bound!==id))fail('UNCONFIGURED');const ss=SpreadsheetApp.openById(id);if(ss.getId()!==id||ss.getName()!==ORDERS_PROD_NAME)fail('UNCONFIGURED');return ss;}
function openOrders(){const ss=productionBook();const register=ss.getSheetByName(ORDERS_REGISTER),activity=ss.getSheetByName(ORDERS_HISTORY);if(!matchesHeader(register,ORDER_HEADERS)||!matchesHeader(activity,ACTIVITY_HEADERS))fail('SCHEMA');return {register,activity};}
// Run manually from script editor once. Existing Estimate Register is read only.
function setupOrders(){
  if(!configured())throw Error('Set ORDERS_PROD_SHEET_ID and ORDERS_PROD_API_KEY in Script Properties first.');
  const ss=productionBook(true);
  if(!matchesHeader(ss.getSheetByName(ORDERS_REGISTER),ORDER_HEADERS))throw Error('Estimate Register headers do not match. Stop; do not change them.');
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Retry setup.');
  try{
    let sheet=ss.getSheetByName(ORDERS_HISTORY);if(!sheet)sheet=ss.insertSheet(ORDERS_HISTORY);
    if(sheet.getLastRow()===0){sheet.getRange(1,1,1,ACTIVITY_HEADERS.length).setValues([ACTIVITY_HEADERS]).setBackground('#173b60').setFontColor('#ffffff').setFontWeight('bold');sheet.setFrozenRows(1);sheet.setColumnWidths(1,9,170);sheet.setColumnWidth(9,320);}
    if(!matchesHeader(sheet,ACTIVITY_HEADERS))throw Error('Order Activity already exists with incompatible headers. Stop.');
    SpreadsheetApp.flush();
    PropertiesService.getScriptProperties().setProperty('ORDERS_BOUND_PROD_SHEET_ID',ss.getId());
    console.log('PASS: PRODUCTION Order Activity ready. Existing Estimate Register unchanged.');
  }finally{lock.releaseLock();}
}
function output(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return output({ok:true,service:'orders-bridge',version:1,mode:ORDERS_MODE});}
function keys(o,allowed){return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===allowed.length&&allowed.every(k=>Object.prototype.hasOwnProperty.call(o,k));}
function textValue(v,n){return typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);}
function cleanCell(v,max){return String(v==null?'':v).slice(0,max).replace(/^'(?=[=+\-@])/, '');}
function safely(v){return /^[\s]*[=+\-@]/.test(v)?"'"+v:v;}
function integer(v,min,max){return Number.isSafeInteger(v)&&v>=min&&v<=max;}
function amount(v){return integer(v,0,MAX_AMOUNT);}
function rupeesToPaise(v){return typeof v==='number'&&Number.isFinite(v)&&amount(Math.round(v*100))?Math.round(v*100):null;}
function validId(v){return typeof v==='string'&&/^VE-\d{6,14}$/.test(v);}
function validRef(v){return typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);}
function toISO(v){const d=new Date(v);if(!Number.isFinite(d.getTime()))fail('SCHEMA');return d.toISOString();}
function signedMessage(e){return ORDERS_MODE+'\n'+e.issuedAt+'\n'+e.nonce+'\n'+e.payload;}
function verifiedEnvelope(e,now){
  if(!configured()||!keys(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!==ORDERS_MODE||
    !integer(e.issuedAt,0,Number.MAX_SAFE_INTEGER)||Math.abs(now-e.issuedAt)>120000||
    typeof e.nonce!=='string'||!/^[a-f0-9]{32}$/.test(e.nonce)||typeof e.payload!=='string'||e.payload.length>8000||
    typeof e.signature!=='string'||!/^[a-f0-9]{64}$/.test(e.signature))return false;
  const expected=Utilities.computeHmacSha256Signature(signedMessage(e),prop('ORDERS_PROD_API_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');
  let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;
}
function cleanAction(p){
  if(typeof crmCleanAction==='function'&&crmCleanAction(p))return p;
  if(p?.action==='analytics'&&typeof analyticsRange==='function'&&typeof analyticsReport==='function'&&analyticsRange(p))return p;
  if(keys(p,['action','page','status','query'])&&p.action==='list'&&integer(p.page,1,1000)&&(p.status==='ALL'||STATUS.includes(p.status))&&textValue(p.query,80))return p;
  if(keys(p,['action','id','reference'])&&p.action==='detail'&&validId(p.id)&&validRef(p.reference))return p;
  if(keys(p,['action','id','reference','revision','status','itemsPaise','deliveryPaise','note'])&&p.action==='update'&&validId(p.id)&&validRef(p.reference)&&integer(p.revision,0,MAX_EVENTS)&&STATUS.includes(p.status)&&
     (p.itemsPaise===null||amount(p.itemsPaise))&&(p.deliveryPaise===null||amount(p.deliveryPaise))&&textValue(p.note,240))return p;
  fail('BAD_REQUEST');
}
function readRows(sheet,width,limit){
  const n=sheet.getLastRow()-1;if(n<0||n>limit)fail('CAPACITY');
  return n?sheet.getRange(2,1,n,width).getValues():[];
}
function readState(register,activity){
  const rows=readRows(register,18,MAX_RECORDS),events=readRows(activity,ACTIVITY_HEADERS.length,MAX_EVENTS);
  const orders=new Map(),history=new Map(),refs=new Set();
  for(let i=0;i<rows.length;i++){
    const r=rows[i],id=r[0],ref=r[2],sequence=r[1];
    if(!validId(id)||!integer(sequence,1,Number.MAX_SAFE_INTEGER)||id!=='VE-'+String(sequence).padStart(6,'0')||!validRef(ref)||orders.has(id)||refs.has(ref)||!['pickup','delivery'].includes(r[7])||r[17]!=='UNCONFIRMED')fail('SCHEMA');
    refs.add(ref);orders.set(id,{row:r,index:i+2});
  }
  for(const e of events){
    const source=orders.get(e[0]),prior=history.get(e[0])||[];
    if(!source||source.row[2]!==e[1]||e[2]!==prior.length+1||!STATUS.includes(e[4]))fail('SCHEMA');
    const at=toISO(e[3]);if(at<(prior.at(-1)?.at||toISO(source.row[3]))||Date.parse(at)>Date.now())fail('SCHEMA');const items=e[5]===''?null:e[5],delivery=e[6]===''?null:e[6],total=e[7]===''?null:e[7];
    if((items===null)!==(delivery===null)||(items===null?total!==null:!amount(items)||!amount(delivery)||items+delivery!==total||!amount(total)))fail('SCHEMA');
    const previous=prior.length?prior[prior.length-1]:{status:'UNCONFIRMED',revision:0,itemsPaise:null,deliveryPaise:null,totalPaise:null};
    if(!allowedNext(previous.status,source.row[7]).includes(e[4]))fail('SCHEMA');
    if(e[4]==='CONFIRMED'?(items===null||(source.row[7]==='pickup'&&delivery!==0)):(items!==previous.itemsPaise||delivery!==previous.deliveryPaise||total!==previous.totalPaise))fail('SCHEMA');
    prior.push({revision:e[2],at,status:e[4],itemsPaise:items,deliveryPaise:delivery,totalPaise:total,note:cleanCell(e[8],240)});history.set(e[0],prior);
  }
  return {orders,history};
}
function allowedNext(status,method){
  if(status==='UNCONFIRMED')return ['CONFIRMED','CANCELLED'];
  if(status==='CONFIRMED')return [method==='pickup'?'READY':'OUT_FOR_DELIVERY','CANCELLED'];
  if(status==='READY'||status==='OUT_FOR_DELIVERY')return ['COMPLETED','CANCELLED'];
  return [];
}
function currentState(history){return history.length?history[history.length-1]:{revision:0,status:'UNCONFIRMED',at:null,itemsPaise:null,deliveryPaise:null,totalPaise:null};}
// Original customer quote (columns N/O/P). Never replace the confirmed activity amounts.
function originalQuote(r){
  const net=rupeesToPaise(r[13]),fee=rupeesToPaise(r[14]),total=rupeesToPaise(r[15]);
  const complete=integer(r[11],0,0)&&net!==null&&fee!==null&&total!==null&&net+fee===total&&(r[7]!=='pickup'||fee===0);
  return {estimatedDeliveryPaise:r[7]==='pickup'?0:complete?fee:null,estimatedTotalPaise:complete?total:null};
}
function summary(source,history){
  const r=source.row,s=currentState(history),mobile=cleanCell(r[6],24);
  return {id:r[0],reference:r[2],created:toISO(r[3]),buyer:cleanCell(r[5],72),mobileMasked:mobile?'•••• '+mobile.slice(-4):'—',method:r[7],missing:Number(r[11])||0,estimatePaise:rupeesToPaise(r[13]),...originalQuote(r),status:s.status,revision:s.revision,totalPaise:s.totalPaise};
}
// Read-only committed archive index. Separate tab; no changes to the register.
// A writer must prove the private file and digest before indexing it.
const INVOICE_ARCHIVE_TAB='Invoice Archive';
const INVOICE_ARCHIVE_HEADERS=['Private estimate no.','Public reference','PDF file ID','Filename','PDF SHA256','Archived at (ISO)','Document type'];
function orderInvoiceArchive(register,id,reference,staffOrder){
  try{
    if(prop('INVOICE_ARCHIVE_READER_ENABLED')!=='true')return {state:'DISABLED'};
    const bound=prop('INVOICE_ARCHIVE_INDEX_TAB_ID');
    if(!/^\d+$/.test(bound))return {state:'UNAVAILABLE'};
    const sheet=register.getParent().getSheetByName(INVOICE_ARCHIVE_TAB);
    if(!sheet||String(sheet.getSheetId())!==bound||!matchesHeader(sheet,INVOICE_ARCHIVE_HEADERS)||sheet.getLastRow()>MAX_RECORDS+1)return {state:'UNAVAILABLE'};
    const count=sheet.getLastRow()-1;
    if(!count)return {state:'PENDING'};
    const rows=sheet.getRange(2,1,count,2).getValues();
    const matches=[];for(let n=0;n<rows.length;n++)if(rows[n][0]===id)matches.push(n+2);
    if(!matches.length)return {state:'PENDING'};
    if(matches.length!==1)return {state:'UNAVAILABLE'};
    const r=sheet.getRange(matches[0],1,1,INVOICE_ARCHIVE_HEADERS.length).getValues()[0];
    const [rid,ref,fileId,filename,sha,archivedAt,kind]=r;
    if(rid!==id||ref!==reference||!validId(id)||!validRef(reference)||typeof fileId!=='string'||! /^[A-Za-z0-9_-]{10,200}$/.test(fileId)||typeof filename!=='string'||!filename.startsWith(id+'_')||!filename.endsWith('.pdf')||! /^[\p{L}\p{M}\p{N}-]{1,72}$/u.test(filename.slice(id.length+1,-4))||typeof sha!=='string'||! /^[a-f0-9]{64}$/.test(sha)||typeof archivedAt!=='string'||!Number.isFinite(Date.parse(archivedAt))||new Date(archivedAt).toISOString()!==archivedAt||kind!==(staffOrder?'SHOP_BILL':'ESTIMATE'))return {state:'UNAVAILABLE'};
    return {state:'AVAILABLE',id,reference,fileId,filename,archivedAt,kind};
  }catch(_){return {state:'UNAVAILABLE'};}
}

function detail(source,history,register){
  const r=source.row,s=currentState(history);let items;
  try{items=JSON.parse(String(register.getRange(source.index,19).getValue()));}catch{fail('SCHEMA');}
  if(!Array.isArray(items)||items.length<1||items.length>100)fail('SCHEMA');
  const hasStaffAudit=i=>i&&i.staffActor==='Amitbhai-2152'&&['STAFF_OVERRIDE','CATALOGUE'].includes(i.priceSource)&&
    (i.catalogueMrpPaise===null||amount(i.catalogueMrpPaise))&&amount(i.sellingPricePaise)&&i.sellingPricePaise>0;
  const serviceOrder=items.some(i=>i&&(i.kind==='service'||i.priceSource==='STAFF_SERVICE'||Object.prototype.hasOwnProperty.call(i,'serviceId')));
  const serviceTypes={
    'SVC-BOREWELL':['Borewell service','बोरिंग सेवा',['job','foot']],
    'SVC-RENTAL':['Machine rental','मशीन किराया',['job','day','hour']],
    'SVC-PLUMBING':['Plumbing service','प्लंबिंग सेवा',['job','hour']],
    'SVC-LABOUR':['Labour charge','मजदूरी',['job','day','hour']],
    'SVC-OTHER':['Other service','अन्य सेवा',['job']]
  };
  if(serviceOrder){
    let sum=0;const seen=new Set();
    for(const i of items){
      if(!i||!integer(i.quantity,1,9999)||!amount(i.amountPaise)||i.amountPaise<=0)fail('SCHEMA');
      if(i.kind==='service'){
        const keys=['kind','serviceId','unit','quantity','unitPricePaise','amountPaise','name','nameHi','priceSource','staffActor'];
        const t=Object.prototype.hasOwnProperty.call(serviceTypes,i.serviceId)?serviceTypes[i.serviceId]:null;
        if(!t||Object.keys(i).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(i,k))||
          seen.has(i.serviceId)||i.name!==t[0]||i.nameHi!==t[1]||!t[2].includes(i.unit)||i.unit==='job'&&i.quantity!==1||
          i.priceSource!=='STAFF_SERVICE'||i.staffActor!=='Amitbhai-2152'||!integer(i.unitPricePaise,1,99999999)||i.quantity*i.unitPricePaise!==i.amountPaise)fail('SCHEMA');
        seen.add(i.serviceId);
      }else if(i.kind!=='product'||!hasStaffAudit(i)||Object.prototype.hasOwnProperty.call(i,'serviceId')||!i.productId||typeof i.productId!=='string'||i.productId.startsWith('SVC-')||i.quantity*i.sellingPricePaise!==i.amountPaise)fail('SCHEMA');
      sum+=i.amountPaise;
    }
    if(!amount(sum)||r[7]!=='pickup'||r[11]!==0||rupeesToPaise(r[10])!==sum||rupeesToPaise(r[12])!==0||rupeesToPaise(r[13])!==sum||rupeesToPaise(r[14])!==0||rupeesToPaise(r[15])!==sum)fail('SCHEMA');
  }
  const staffOrder=serviceOrder||items.every(hasStaffAudit);
  const safeItems=items.map(i=>({name:cleanCell(i.name||i.productId,180),brand:cleanCell(i.brand,120),size:cleanCell(i.size,120),unit:cleanCell(i.unit,20),quantity:integer(i.quantity,1,9999)?i.quantity:0,amountPaise:amount(i.amountPaise)?i.amountPaise:null,
    ...(i.kind==='service'&&serviceOrder?{kind:'service',serviceId:i.serviceId,unitPricePaise:i.unitPricePaise,priceSource:i.priceSource}:staffOrder?{...(serviceOrder?{kind:'product'}:{}),priceSource:i.priceSource,catalogueMrpPaise:i.catalogueMrpPaise,sellingPricePaise:i.sellingPricePaise}:{} )}));
  return {...summary(source,history),mobile:cleanCell(r[6],24),address:cleanCell(r[8],280),instructions:cleanCell(r[9],180),mrpPaise:rupeesToPaise(r[10]),discountPaise:rupeesToPaise(r[12]),offer:cleanCell(r[16],40),items:safeItems,...(staffOrder?{staffOrder:true}:{}),...(serviceOrder?{serviceOrder:true}:{}),archive:orderInvoiceArchive(register,r[0],r[2],staffOrder),
    itemsPaise:s.itemsPaise,deliveryPaise:s.deliveryPaise,allowed:allowedNext(s.status,r[7]),history:history.slice(-20).reverse()};
}
function processAction(p,tables){
  const {register,activity}=tables,{orders,history}=readState(register,activity);
  if(['customerDirectory','customerProfile','customerLeaderboard','customerRecord','saveCustomerRecord','customerContacts','customerContact','createCustomerContact','updateCustomerContact','contactRecord','saveContactRecord','customerFinancialSnapshot'].includes(p.action))return crmProcess(p,orders,history);
  if(p.action==='analytics')return analyticsReport(p,register,orders,history);
  if(p.action==='list'){
    const count=Object.fromEntries(STATUS.map(s=>[s,0])),search=p.query.trim().toLowerCase();let matches=[];
    for(const source of orders.values()){
      const h=history.get(source.row[0])||[],s=summary(source,h);count[s.status]++;
      if((p.status==='ALL'||s.status===p.status)&&(!search||[s.id,s.reference,s.buyer,String(source.row[6])].some(v=>v.toLowerCase().includes(search))))matches.push(s);
    }
    matches.sort((a,b)=>b.created.localeCompare(a.created)||Number(b.id.slice(3))-Number(a.id.slice(3)));
    const total=matches.length,page=Math.min(p.page,Math.max(1,Math.ceil(total/25)));
    return {orders:matches.slice((page-1)*25,page*25),count,total,page,pageSize:25};
  }
  const source=orders.get(p.id);
  if(!source||source.row[2]!==p.reference)fail('NOT_FOUND');
  const h=history.get(p.id)||[],s=currentState(h);
  const original=detail(source,h,register);
  if(p.action==='detail')return {order:original};
  if(s.revision!==p.revision)fail('STALE');
  if(!allowedNext(s.status,source.row[7]).includes(p.status))fail('INVALID_TRANSITION');
  let items=s.itemsPaise,delivery=s.deliveryPaise,total=s.totalPaise;
  if(p.status==='CONFIRMED'){
    if(!amount(p.itemsPaise)||!amount(p.deliveryPaise)||!amount(p.itemsPaise+p.deliveryPaise)||(source.row[7]==='pickup'&&p.deliveryPaise!==0))fail('INVALID_AMOUNT');
    items=p.itemsPaise;delivery=p.deliveryPaise;total=items+delivery;
  }else if(p.itemsPaise!==null||p.deliveryPaise!==null)fail('INVALID_AMOUNT');
  if(p.status==='CANCELLED'&&!p.note.trim())fail('NOTE_REQUIRED');
  const at=new Date().toISOString();if(at<(s.at||toISO(source.row[3])))fail('SCHEMA');
  const e={revision:s.revision+1,at,status:p.status,itemsPaise:items,deliveryPaise:delivery,totalPaise:total,note:p.note.trim()};
  const next=activity.getLastRow()+1;if(next-1>MAX_EVENTS)fail('CAPACITY');
  if(next>activity.getMaxRows())activity.insertRowsAfter(activity.getMaxRows(),100);
  activity.getRange(next,1,1,2).setNumberFormat('@');
  activity.getRange(next,4).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  activity.getRange(next,9).setNumberFormat('@');
  activity.getRange(next,1,1,9).setValues([[p.id,p.reference,e.revision,new Date(e.at),e.status,items===null?'':items,delivery===null?'':delivery,total===null?'':total,safely(e.note)]]);
  SpreadsheetApp.flush();h.push(e);
  return {order:{...original,status:e.status,revision:e.revision,itemsPaise:items,deliveryPaise:delivery,totalPaise:total,allowed:allowedNext(e.status,source.row[7]),history:h.slice(-20).reverse()}};
}
function doPost(event){
  let nonce='';
  try{
    const raw=event?.postData?.contents;
    if(event?.queryString||typeof raw!=='string'||raw.length>12000)return output({ok:false,code:'DENIED'});
    let envelope;try{envelope=JSON.parse(raw);}catch{return output({ok:false,code:'DENIED'});}
    if(!verifiedEnvelope(envelope,Date.now()))return output({ok:false,code:'DENIED'});
    nonce=envelope.nonce;const p=cleanAction(JSON.parse(envelope.payload));
    const lock=LockService.getScriptLock();if(!lock.tryLock(10000))fail('BUSY');
    try{
      const cache=CacheService.getScriptCache(),key='order-request:'+nonce;
      if(cache.get(key))fail('REPLAY');cache.put(key,'1',240);
      const data=processAction(p,openOrders());return output({ok:true,version:1,mode:ORDERS_MODE,nonce,...data});
    }finally{lock.releaseLock();}
  }catch(err){
    const codes=['UNCONFIGURED','SCHEMA','CAPACITY','BAD_REQUEST','NOT_FOUND','STALE','INVALID_TRANSITION','INVALID_AMOUNT','NOTE_REQUIRED','BUSY','REPLAY','CONFLICT'];
    return output({ok:false,version:1,mode:ORDERS_MODE,nonce,code:codes.includes(err?.code)?err.code:'UNAVAILABLE'});
  }
}

// Owner-only editor diagnostic. Read-only signed request, no customer rows logged.
// Set ORDERS_PROD_BRIDGE_URL to this project's deployed /exec URL before Run.
function verifyOrdersBridge(){
  const url=prop('ORDERS_PROD_BRIDGE_URL');
  if(!configured()||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/.test(url))throw Error('Set the correct Orders bridge URL and script properties.');
  const env={version:1,mode:ORDERS_MODE,issuedAt:Date.now(),nonce:Utilities.getUuid().replace(/-/g,'').toLowerCase(),payload:JSON.stringify({action:'list',page:1,status:'ALL',query:'__VE_BRIDGE_CHECK_NO_MATCH__'})};
  env.signature=Utilities.computeHmacSha256Signature(signedMessage(env),prop('ORDERS_PROD_API_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');
  let response=UrlFetchApp.fetch(url,{method:'post',contentType:'application/json',payload:JSON.stringify(env),followRedirects:false,muteHttpExceptions:true});
  if([301,302,303].includes(response.getResponseCode())){
    const headers=response.getAllHeaders(),location=String(headers.Location||headers.location||'');
    if(!/^https:\/\/script\.googleusercontent\.com\//.test(location))throw Error('Unexpected response redirect.');
    response=UrlFetchApp.fetch(location,{method:'get',followRedirects:false,muteHttpExceptions:true});
  }
  if(response.getResponseCode()!==200)throw Error('Private bridge could not be reached.');
  let data;try{data=JSON.parse(response.getContentText());}catch{throw Error('Private bridge did not return JSON.');}
  if(data.ok!==true||data.version!==1||data.mode!==ORDERS_MODE||data.nonce!==env.nonce||!Array.isArray(data.orders)||data.orders.length!==0)throw Error('Bridge verification failed. Check the deployment and properties.');
  console.log('PASS: Signed read-only bridge request confirmed. No customer rows or values logged; no status changes made.');
}

