// Pure, deterministic manual ledger. Identical core embedded in InventoryRegister.gs.
const INV_MAX=1000000000,INV_LIMIT=10000,INV_BATCH=25;
function invFail(code){throw Error(code);}
function invExact(v,k){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(v,x));}
function invText(v,n){return typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);}
function invId(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function invVariant(v){return Array.isArray(v)&&v.length===5&&invText(v[0],80)&&v[0].length>0&&invText(v[1],120)&&invText(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&['piece','meter','kg','litre','box'].includes(v[4]);}
function invKey(v){return JSON.stringify(v);}
function invQty(q,v,signed=false){return Number.isSafeInteger(q)&&q>=(signed?-INV_MAX:0)&&q<=INV_MAX&&(!['piece','box'].includes(v[4])||q%1000===0);}
function invIso(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;}
function invRevision(v){return Number.isInteger(v)&&v>=0&&v<=INV_LIMIT;}
function invAction(p,internal=false){
 if(internal&&p?.action==='auto')return invAutoCommand(p);
 if(invExact(p,['action'])&&['pause','automation'].includes(p.action))return p;
 if(invExact(p,['action','order','reviewed'])&&p.action==='reconcile'&&invOrderId(p.order)&&p.reviewed===true)return p;
 if(invExact(p,['action'])&&p.action==='list')return p;
 if(invExact(p,['action','variant'])&&p.action==='history'&&invVariant(p.variant))return p;
 if(!invExact(p,['action','requestId','type','note','supplier','invoice','lines'])||p.action!=='save'||!invId(p.requestId)||!['COUNT','RECEIVE','OFFLINE','LIMIT'].includes(p.type)||!invText(p.note,200)||!invText(p.supplier,120)||!invText(p.invoice,120)||p.type!=='RECEIVE'&&(p.supplier!==''||p.invoice!=='')||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>INV_BATCH)invFail('BAD_REQUEST');
 const seen=new Set();
 for(const l of p.lines){if(!invExact(l,['variant','quantity','revision'])||!invVariant(l.variant)||!invQty(l.quantity,l.variant)||!invRevision(l.revision)||((p.type==='RECEIVE'||p.type==='OFFLINE')&&l.quantity===0)||seen.has(invKey(l.variant)))invFail('BAD_REQUEST');seen.add(invKey(l.variant));}
 return {action:'save',requestId:p.requestId,type:p.type,note:p.note,supplier:p.supplier,invoice:p.invoice,lines:p.lines.map(l=>({variant:l.variant,quantity:l.quantity,revision:l.revision}))};
}
function invOrderId(v){return typeof v==='string'&&/^VE-\d{6,14}$/.test(v);}
function invAutoCommand(p){
 if(!invExact(p,['action','requestId','type','order','reference','registeredAt','completedAt','fingerprint','lines'])||p.action!=='auto'||!invId(p.requestId)||!['COMPLETE','RECONCILED','SERVICE_ONLY'].includes(p.type)||!invOrderId(p.order)||typeof p.reference!=='string'||!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(p.reference)||!invIso(p.registeredAt)||!invIso(p.completedAt)||p.completedAt<p.registeredAt||typeof p.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(p.fingerprint)||!Array.isArray(p.lines)||(p.type==='SERVICE_ONLY'?p.lines.length!==0:p.lines.length<1)||p.lines.length>100)invFail('BAD_REQUEST');
 const seen=new Set();for(const l of p.lines){if(!invExact(l,['variant','quantity','revision'])||!invVariant(l.variant)||!invQty(l.quantity,l.variant)||l.quantity<=0||!invRevision(l.revision)||seen.has(invKey(l.variant)))invFail('BAD_REQUEST');seen.add(invKey(l.variant));}return p;
}
function invAutoEligibility(state,lines,registeredAt,completedAt){
 let unknown=false,ambiguous=false,allCountedAfter=true;
 for(const l of lines){const r=state.get(invKey(l.variant));if(!r||r.stock===null){unknown=true;allCountedAfter=false;continue;}if(r.countedAt>=registeredAt)ambiguous=true;if(r.countedAt<=completedAt)allCountedAfter=false;}
 return {eligible:!unknown&&!ambiguous,reason:unknown?'COUNT_REQUIRED':ambiguous?'COUNT_OVERLAP':'READY',canReconcile:allCountedAfter};
}
function invEmpty(v){return {variant:v,stock:null,limit:0,revision:0,countedAt:null,at:null};}
function invApply(state,p,at){
 if(p.action==='auto'&&p.type==='SERVICE_ONLY'&&p.completedAt>at)invFail('BAD_REQUEST');
 const result=[];
 for(const l of p.lines){
  const prev=state.get(invKey(l.variant))||invEmpty(l.variant);
  if(prev.revision!==l.revision)invFail('CONFLICT');
  let next={...prev,revision:prev.revision+1,at};
  if(p.action==='auto'){
   if(prev.stock===null||p.completedAt>at)invFail('COUNT_REQUIRED');
   if(p.type==='RECONCILED'){if(prev.countedAt<=p.completedAt)invFail('COUNT_OVERLAP');}
   else{if(prev.countedAt>=p.registeredAt)invFail('COUNT_OVERLAP');next.stock=prev.stock-l.quantity;if(!invQty(next.stock,l.variant,true))invFail('QUANTITY');}
  }else if(p.type==='COUNT'){if(prev.stock!==null&&!p.note.trim())invFail('REASON_REQUIRED');next.stock=l.quantity;next.countedAt=at;}
  else if(p.type==='LIMIT')next.limit=l.quantity;
  else{if(prev.stock===null)invFail('COUNT_REQUIRED');next.stock=prev.stock+(p.type==='RECEIVE'?l.quantity:-l.quantity);if(!invQty(next.stock,l.variant,true))invFail('QUANTITY');}
  result.push(next);
 }
 for(const r of result)state.set(invKey(r.variant),r);
 return result;
}
function invReplay(events){
 if(!Array.isArray(events)||events.length>INV_LIMIT)invFail('CAPACITY');
 const state=new Map(),requests=new Map(),history=[],orders=new Map();let last='';
 for(const e of events){
  if(!invExact(e,['id','at','command'])||!invId(e.id)||!invIso(e.at)||e.at<last||requests.has(e.id))invFail('SCHEMA');
  const p=invAction(e.command,true);if(!['save','auto'].includes(p.action)||p.requestId!==e.id)invFail('SCHEMA');
  if(p.action==='auto'&&orders.has(p.order))invFail('SCHEMA');
  const records=invApply(state,p,e.at),item={id:e.id,at:e.at,command:p,records};requests.set(e.id,item);if(p.action==='auto')orders.set(p.order,item);history.push(item);last=e.at;
 }
 if(state.size>12000)invFail('CAPACITY');
 return {state,requests,history,last,orders};
}
function invStatus(r){return r.stock===null?'UNKNOWN':r.stock<0?'RECOUNT':r.stock===0?'OUT':r.limit>0&&r.stock<=r.limit?'LOW':'OK';}
function invRecord(r){if(!invExact(r,['variant','stock','limit','revision','countedAt','at'])||!invVariant(r.variant)||!(r.stock===null||invQty(r.stock,r.variant,true))||!invQty(r.limit,r.variant)||!invRevision(r.revision)||r.revision<1||!invIso(r.at)||!(r.countedAt===null||invIso(r.countedAt)&&r.countedAt<=r.at)||(r.stock===null)!==(r.countedAt===null))invFail('RESPONSE');return r;}
function invEvent(e){if(!invExact(e,['id','at','command','records'])||!invId(e.id)||!invIso(e.at))invFail('RESPONSE');const p=invAction(e.command,true);if(!['save','auto'].includes(p.action)||p.requestId!==e.id||!Array.isArray(e.records)||e.records.length!==p.lines.length)invFail('RESPONSE');for(let i=0;i<p.lines.length;i++){const l=p.lines[i],r=invRecord(e.records[i]);if(invKey(r.variant)!==invKey(l.variant)||r.revision!==l.revision+1||r.at!==e.at||p.type==='COUNT'&&(r.stock!==l.quantity||r.countedAt!==e.at)||p.type==='LIMIT'&&r.limit!==l.quantity)invFail('RESPONSE');}return {id:e.id,at:e.at,command:p,records:e.records};}

const INV_BOOK='Vishwakarma Enterprises – Private Inventory',INV_TAB='Stock History',INV_HEADERS=['Request ID','Recorded UTC','Command JSON'];
function invProp(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function invBook(bind){const id=invProp('INVENTORY_SHEET_ID'),bound=invProp('INVENTORY_BOUND_ID');if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||!/^[a-f0-9]{64}$/.test(invProp('INVENTORY_KEY'))||(bound&&bound!==id)||(!bind&&bound!==id))invFail('NOT_BOUND');const b=SpreadsheetApp.openById(id);if(b.getId()!==id||b.getName()!==INV_BOOK)invFail('NOT_BOUND');return b;}
function invHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,3).getValues()[0])===JSON.stringify(INV_HEADERS);}
function setupInventory(){const lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{const b=invBook(true);if(b.getSheets().some(s=>s.getName()!==INV_TAB&&s.getLastRow()>0))invFail('SCHEMA');let s=b.getSheetByName(INV_TAB)||b.insertSheet(INV_TAB);if(!s.getLastRow()){s.getRange(1,1,1,3).setValues([INV_HEADERS]);s.setFrozenRows(1);}if(!invHeader(s))invFail('SCHEMA');PropertiesService.getScriptProperties().setProperty('INVENTORY_BOUND_ID',b.getId());SpreadsheetApp.flush();console.log('PASS: dedicated private inventory register bound.');}finally{lock.releaseLock();}}
function invRead(s){if(!invHeader(s))invFail('SCHEMA');const n=s.getLastRow()-1;if(n>INV_LIMIT)invFail('CAPACITY');let events;try{events=(n?s.getRange(2,1,n,3).getValues():[]).map(r=>({id:r[0],at:r[1],command:JSON.parse(r[2])}));return {...invReplay(events),n};}catch{invFail('SCHEMA');}}
function invBridge(p,s){
 const a=invRead(s);
 if(p.action==='list')return {records:[...a.state.values()],recent:a.history.slice(-10).reverse(),automation:invAutoStatus()};
 if(p.action==='automation')return {automation:invAutoStatus()};
 if(p.action==='pause'){PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_ENABLED','false');return {automation:invAutoStatus()};}
 if(p.action==='reconcile')return invReconcile(p,s,a);
 if(p.action==='history')return {history:a.history.filter(e=>e.command.lines.some(l=>invKey(l.variant)===invKey(p.variant))).slice(-20).reverse()};
 const old=a.requests.get(p.requestId);if(old){if(JSON.stringify(old.command)!==JSON.stringify(p))invFail('REQUEST_CONFLICT');return {event:old};}
 return {event:invAppend(s,a,p)};
}
function invAppend(s,a,p){
 if(a.requests.has(p.requestId)||p.action==='auto'&&a.orders.has(p.order))invFail('REQUEST_CONFLICT');
 if(JSON.stringify(p).length>45000)invFail('CAPACITY');
 if(a.n>=INV_LIMIT)invFail('CAPACITY');const at=new Date().toISOString();if(at<a.last)invFail('SCHEMA');const records=invApply(a.state,p,at);if(a.state.size>12000)invFail('CAPACITY');
 const row=a.n+2;if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),500);
 // Single row, one atomic batch. JSON text, never spreadsheet formulas.
 s.getRange(row,1,1,3).setNumberFormat('@');s.getRange(row,1,1,3).setValues([[p.requestId,at,JSON.stringify(p)]]);SpreadsheetApp.flush();const e={id:p.requestId,at,command:p,records};a.n++;a.last=at;a.requests.set(e.id,e);if(p.action==='auto')a.orders.set(p.order,e);return e;
}
function invOut(d){return ContentService.createTextOutput(JSON.stringify(d)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return invOut({ok:true,service:'private-inventory',mode:'INVENTORY_PRODUCTION',version:1});}
function invVerified(e){if(!invExact(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!=='INVENTORY_PRODUCTION'||!Number.isSafeInteger(e.issuedAt)||Math.abs(Date.now()-e.issuedAt)>120000||!invId(e.nonce)||typeof e.payload!=='string'||e.payload.length>35000||typeof e.signature!=='string'||!/^[a-f0-9]{64}$/.test(e.signature)||!/^[a-f0-9]{64}$/.test(invProp('INVENTORY_KEY')))return false;const expected=Utilities.computeHmacSha256Signature(['VE_INVENTORY_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n'),invProp('INVENTORY_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;}
function doPost(event){let nonce='';try{const raw=event?.postData?.contents;if(event?.queryString||typeof raw!=='string'||raw.length>75000)return invOut({ok:false,code:'DENIED'});let e;try{e=JSON.parse(raw);}catch{return invOut({ok:false,code:'DENIED'});}if(!invVerified(e))return invOut({ok:false,code:'DENIED'});nonce=e.nonce;const p=invAction(JSON.parse(e.payload)),lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{const cache=CacheService.getScriptCache(),k='inv:'+nonce;if(cache.get(k))invFail('REPLAY');cache.put(k,'1',240);return invOut({ok:true,version:1,mode:'INVENTORY_PRODUCTION',nonce,...invBridge(p,invBook(false).getSheetByName(INV_TAB))});}finally{lock.releaseLock();}}catch(e){const codes=['NOT_BOUND','SCHEMA','CAPACITY','BUSY','BAD_REQUEST','REPLAY','REQUEST_CONFLICT','CONFLICT','COUNT_REQUIRED','REASON_REQUIRED','QUANTITY','SOURCE_SCHEMA','SOURCE_NOT_BOUND','AUTO_NOT_PREPARED','COUNT_OVERLAP','NOT_FOUND','UNRESOLVED_VARIANT','ORDER_CONFLICT'];return invOut({ok:false,version:1,mode:'INVENTORY_PRODUCTION',nonce,code:codes.includes(e?.message)?e.message:'UNAVAILABLE'});}}

// Production source validation, read-only.
const INV_ORDER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
function invSourceIdentity(v){return invOrderId(v?.id)&&typeof v.reference==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v.reference);}
function invSourceAmount(v){return Number.isSafeInteger(v)&&v>=0&&v<=100000000000;}
const INV_ACTIVITY_HEADERS=['Private estimate no.','Public reference','Revision','Changed at (IST)','Status','Confirmed items (paise)','Delivery fee (paise)','Final amount (paise)','Internal note'];
function invActivity(source){
 const s=source.book.getSheetByName('Order Activity');
 if(!s||s.getLastRow()<1||JSON.stringify(s.getRange(1,1,1,9).getValues()[0])!==JSON.stringify(INV_ACTIVITY_HEADERS))invFail('SOURCE_SCHEMA');
 return s;
}
function invCompleted(s,activity,includeAll=false){
 const n=s.getLastRow()-1,m=activity.getLastRow()-1;
 if(n<0||n>10000||m<0||m>50000)invFail('SOURCE_SCHEMA');
 // Only order identifiers, registration date, fulfilment and status are needed. No buyer/contact fields.
 const rows=n?s.getRange(2,1,n,4).getValues():[],methods=n?s.getRange(2,8,n,1).getValues():[],statuses=n?s.getRange(2,18,n,1).getValues():[];
 const map=new Map(),refs=new Set(),states=new Map();
 for(let i=0;i<n;i++){
  const r=rows[i],method=methods[i][0],at=new Date(r[3]);
  if(!invSourceIdentity({id:r[0],reference:r[2]})||!Number.isSafeInteger(r[1])||r[1]<1||r[0]!=='VE-'+String(r[1]).padStart(6,'0')||refs.has(r[2])||map.has(r[0])||!Number.isFinite(at.getTime())||!['pickup','delivery'].includes(method)||statuses[i][0]!=='UNCONFIRMED')invFail('SOURCE_SCHEMA');
  map.set(r[0],{id:r[0],reference:r[2],row:i+2,registeredAt:at.toISOString(),method});refs.add(r[2]);
 }
 for(const r of m?activity.getRange(2,1,m,8).getValues():[]){
  const o=map.get(r[0]),old=states.get(r[0])||{revision:0,status:'UNCONFIRMED',at:o?.registeredAt,items:null,delivery:null,total:null},at=new Date(r[3]),status=r[4],items=r[5]===''?null:r[5],delivery=r[6]===''?null:r[6],total=r[7]===''?null:r[7];
  const allowed=old.status==='UNCONFIRMED'?['CONFIRMED','CANCELLED']:old.status==='CONFIRMED'?[o?.method==='pickup'?'READY':'OUT_FOR_DELIVERY','CANCELLED']:['READY','OUT_FOR_DELIVERY'].includes(old.status)?['COMPLETED','CANCELLED']:[];
  if(!o||o.reference!==r[1]||r[2]!==old.revision+1||!Number.isFinite(at.getTime())||at.toISOString()<old.at||at.getTime()>Date.now()||!allowed.includes(status))invFail('SOURCE_SCHEMA');
  if(status==='CONFIRMED'){if(!invSourceAmount(items)||!invSourceAmount(delivery)||!invSourceAmount(total)||items+delivery!==total||o.method==='pickup'&&delivery!==0)invFail('SOURCE_SCHEMA');}
  else if(items!==old.items||delivery!==old.delivery||total!==old.total)invFail('SOURCE_SCHEMA');
  states.set(o.id,{revision:r[2],status,at:at.toISOString(),items,delivery,total});
 }
 return [...map.values()].filter(o=>includeAll||states.get(o.id)?.status==='COMPLETED').map(o=>({...o,state:states.get(o.id)||{status:'UNCONFIRMED',items:null,delivery:null,total:null}}));
}
function invOrdersSource(bind=false){
 const id=invProp('INVENTORY_SOURCE_ORDERS_ID'),old=invProp('INVENTORY_SOURCE_ORDERS_BOUND');
 if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||id===invProp('INVENTORY_SHEET_ID')||(old&&old!==id)||(!bind&&old!==id))invFail('SOURCE_NOT_BOUND');
 const book=SpreadsheetApp.openById(id),s=book.getSheetByName('Estimate Register');
 if(book.getId()!==id||book.getName()!=='Vishwakarma Enterprises – Estimate Register'||!s||s.getLastRow()<1||JSON.stringify(s.getRange(1,1,1,INV_ORDER_HEADERS.length).getValues()[0])!==JSON.stringify(INV_ORDER_HEADERS))invFail('SOURCE_SCHEMA');
 return {book,s,activity:invActivity({book})};
}
function setupInventoryOrderSource(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{invBook(false);const x=invOrdersSource(true);invCompleted(x.s,x.activity);PropertiesService.getScriptProperties().setProperty('INVENTORY_SOURCE_ORDERS_BOUND',x.book.getId());console.log('PASS: read-only production Orders source bound. No order rows changed.');}finally{lock.releaseLock();}
}
function prepareInventoryAutomation(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{
  if(invProp('INVENTORY_AUTO_ENABLED')==='true')invFail('BUSY');
  const x=invOrdersSource();invCompleted(x.s,x.activity);invRead(invBook(false).getSheetByName(INV_TAB));
  const old=invProp('INVENTORY_AUTO_FROM');if(old&&!invIso(old))invFail('SCHEMA');
  if(!old)PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_FROM',new Date().toISOString());
  console.log('PASS: one-time inventory cutoff prepared. Automation remains disabled.');
 }finally{lock.releaseLock();}
}
function invHex(bytes){return bytes.map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');}
function invDigest(value){return invHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8));}
// Service snapshot contract v1 — identical in standalone Inventory, Orders analytics, and Finance projects.
// Typed service records are never catalogue variants. Reject corrupt mixed records as a whole.
function veServiceType(id){
 const types={'SVC-BOREWELL':['Borewell service','बोरिंग सेवा',['job','foot']],'SVC-RENTAL':['Machine rental','मशीन किराया',['job','day','hour']],'SVC-PLUMBING':['Plumbing service','प्लंबिंग सेवा',['job','hour']],'SVC-LABOUR':['Labour charge','मजदूरी',['job','day','hour']],'SVC-OTHER':['Other service','अन्य सेवा',['job']]};
 return Object.prototype.hasOwnProperty.call(types,id)?types[id]:null;
}
function veServiceMoney(v){return Number.isSafeInteger(v)&&v>=0&&v<=100000000000;}
function veServiceLine(i){
 const keys=['kind','serviceId','unit','quantity','unitPricePaise','amountPaise','name','nameHi','priceSource','staffActor'],t=veServiceType(i?.serviceId);
 return !!t&&i.kind==='service'&&Object.keys(i).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(i,k))&&i.name===t[0]&&i.nameHi===t[1]&&t[2].includes(i.unit)&&Number.isSafeInteger(i.quantity)&&i.quantity>=1&&i.quantity<=9999&&(i.unit!=='job'||i.quantity===1)&&Number.isSafeInteger(i.unitPricePaise)&&i.unitPricePaise>=1&&i.unitPricePaise<=99999999&&veServiceMoney(i.amountPaise)&&i.amountPaise===i.quantity*i.unitPricePaise&&i.staffActor==='Amitbhai-2152'&&i.priceSource==='STAFF_SERVICE';
}
function veServiceAudit(items,total,delivery,method){
 const typed=items.some(i=>i&&(Object.prototype.hasOwnProperty.call(i,'kind')||Object.prototype.hasOwnProperty.call(i,'serviceId')||i.priceSource==='STAFF_SERVICE'||typeof i.productId==='string'&&i.productId.startsWith('SVC-')));
 if(!typed)return null;
 const products=[],services=[],ids=new Set();let sum=0,serviceRevenue=0;
 for(const i of items){
  if(!i||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>9999||!veServiceMoney(i.amountPaise)||i.amountPaise<=0)throw Error('SERVICE_SCHEMA');
  if(i.kind==='service'){
   if(!veServiceLine(i)||ids.has(i.serviceId))throw Error('SERVICE_SCHEMA');
   ids.add(i.serviceId);services.push(i);serviceRevenue+=i.amountPaise;
  }else{
   if(i.kind!=='product'||typeof i.productId!=='string'||!i.productId||i.productId.startsWith('SVC-')||Object.prototype.hasOwnProperty.call(i,'serviceId')||i.staffActor!=='Amitbhai-2152'||!['STAFF_OVERRIDE','CATALOGUE'].includes(i.priceSource)||!(i.catalogueMrpPaise===null||veServiceMoney(i.catalogueMrpPaise))||!veServiceMoney(i.sellingPricePaise)||i.sellingPricePaise<=0||i.sellingPricePaise*i.quantity!==i.amountPaise)throw Error('SERVICE_SCHEMA');
   products.push(i);
  }
  sum+=i.amountPaise;
 }
 if(!services.length||!veServiceMoney(sum)||sum!==total||delivery!==0||method!=='pickup')throw Error('SERVICE_SCHEMA');
 return {products,services,serviceRevenue};
}

function invOrderLines(o,s){
 let items;try{items=JSON.parse(String(s.getRange(o.row,19,1,1).getValues()[0][0]));}catch{invFail('UNRESOLVED_VARIANT');}
 if(!Array.isArray(items)||items.length<1||items.length>100)invFail('UNRESOLVED_VARIANT');
 let audit;try{audit=veServiceAudit(items,o.state.items,o.state.delivery,o.method);}catch{invFail('UNRESOLVED_VARIANT');}
 const grouped=new Map();for(const i of (audit?audit.products:items)){if(!i||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>9999)invFail('UNRESOLVED_VARIANT');const variant=[i.productId,i.brand,i.size,i.occurrence,i.unit];if(!invVariant(variant))invFail('UNRESOLVED_VARIANT');const k=invKey(variant),quantity=(grouped.get(k)?.quantity||0)+i.quantity*1000;if(!invQty(quantity,variant))invFail('QUANTITY');grouped.set(k,{variant,quantity});}
 const lines=[...grouped.values()];return {lines,serviceOnly:!!audit&&!lines.length,fingerprint:invDigest(JSON.stringify([o.id,o.reference,o.registeredAt,o.state.at,lines,...(audit?[audit.services]:[])]))};
}
function invAutoCommandFor(o,source,a,type){
 const {lines,fingerprint,serviceOnly}=invOrderLines(o,source.s),requestId=invDigest('INVENTORY-ORDER:'+o.id).slice(0,32);
 return invAutoCommand({action:'auto',requestId,type:serviceOnly?'SERVICE_ONLY':type,order:o.id,reference:o.reference,registeredAt:o.registeredAt,completedAt:o.state.at,fingerprint,lines:lines.map(l=>({...l,revision:a.state.get(invKey(l.variant))?.revision||0}))});
}
function invAutoStatus(){
 let report=null;try{const v=JSON.parse(invProp('INVENTORY_AUTO_REPORT')||'null');if(v&&invIso(v.at))report=v;}catch{}
 return {enabled:invProp('INVENTORY_AUTO_ENABLED')==='true',bound:!!invProp('INVENTORY_SOURCE_ORDERS_BOUND'),from:invIso(invProp('INVENTORY_AUTO_FROM'))?invProp('INVENTORY_AUTO_FROM'):null,report};
}
function inventoryAutoDeductTick(){
 if(invProp('INVENTORY_AUTO_ENABLED')!=='true')return {disabled:true};
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return {busy:true};
 try{
  if(invProp('INVENTORY_AUTO_ENABLED')!=='true')return {disabled:true};
  const from=invProp('INVENTORY_AUTO_FROM');if(!invIso(from))invFail('AUTO_NOT_PREPARED');
  const src=invOrdersSource(),s=invBook(false).getSheetByName(INV_TAB),a=invRead(s),all=invCompleted(src.s,src.activity),candidates=all.filter(o=>o.state.at>from&&!a.orders.has(o.id)).sort((x,y)=>Number(x.id.slice(3))-Number(y.id.slice(3)));
  const cursor=Number(invProp('INVENTORY_AUTO_CURSOR')||0),start=candidates.findIndex(o=>Number(o.id.slice(3))>cursor),batch=candidates.slice(start<0?0:start,(start<0?0:start)+10);
  let saved=0,serviceOnly=0;const review=[];
  for(const o of batch){
   if(invProp('INVENTORY_AUTO_ENABLED')!=='true')break;
   try{
    const p=invAutoCommandFor(o,src,a,'COMPLETE'),eligibility=invAutoEligibility(a.state,p.lines,o.registeredAt,o.state.at);
    if(p.type==='SERVICE_ONLY'){invAppend(s,a,p);serviceOnly++;}
    else if(o.registeredAt<=from||!eligibility.eligible){review.push({order:o.id,reason:o.registeredAt<=from?'CUTOFF_OVERLAP':eligibility.reason,canReconcile:eligibility.canReconcile});}
    else{invAppend(s,a,p);saved++;}
   }catch(e){if(!['UNRESOLVED_VARIANT','QUANTITY','COUNT_REQUIRED','COUNT_OVERLAP','CAPACITY'].includes(e.message))throw e;review.push({order:o.id,reason:e.message,canReconcile:false});}
   PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_CURSOR',String(Number(o.id.slice(3))));
  }
  const report={at:new Date().toISOString(),pending:candidates.length-saved-serviceOnly,saved,review,error:null,serviceOnly};PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_REPORT',JSON.stringify(report));console.log('Inventory: '+saved+' orders deducted; '+serviceOnly+' service-only orders acknowledged; '+report.pending+' pending.');return report;
 }catch(e){const code=['SOURCE_SCHEMA','SOURCE_NOT_BOUND','AUTO_NOT_PREPARED','SCHEMA','CAPACITY'].includes(e.message)?e.message:'UNAVAILABLE';PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_REPORT',JSON.stringify({at:new Date().toISOString(),pending:null,saved:0,review:[],error:code}));return {error:code};}finally{lock.releaseLock();}
}
function invReconcile(p,s,a){
 const from=invProp('INVENTORY_AUTO_FROM');if(!invIso(from))invFail('AUTO_NOT_PREPARED');
 const existing=a.orders.get(p.order);if(existing)return {event:existing};
 const src=invOrdersSource(),o=invCompleted(src.s,src.activity).find(x=>x.id===p.order&&x.state.at>from);if(!o)invFail('NOT_FOUND');
 const cmd=invAutoCommandFor(o,src,a,'RECONCILED');if(cmd.type!=='SERVICE_ONLY'&&!invAutoEligibility(a.state,cmd.lines,o.registeredAt,o.state.at).canReconcile)invFail('COUNT_OVERLAP');
 return {event:invAppend(s,a,cmd)};
}
function installInventoryAutomation(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{if(invProp('INVENTORY_AUTO_ENABLED')!=='true'||!invIso(invProp('INVENTORY_AUTO_FROM')))invFail('AUTO_NOT_PREPARED');invOrdersSource();invRead(invBook(false).getSheetByName(INV_TAB));const ts=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='inventoryAutoDeductTick');if(ts.length>1)invFail('SCHEMA');if(!ts.length)ScriptApp.newTrigger('inventoryAutoDeductTick').timeBased().everyMinutes(15).create();console.log('PASS: inventory deduction trigger installed.');}finally{lock.releaseLock();}
}
function stopInventoryAutomation(){PropertiesService.getScriptProperties().setProperty('INVENTORY_AUTO_ENABLED','false');for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='inventoryAutoDeductTick')ScriptApp.deleteTrigger(t);}
