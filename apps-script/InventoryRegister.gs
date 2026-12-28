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
function invAction(p){
 if(invExact(p,['action'])&&p.action==='list')return p;
 if(invExact(p,['action','variant'])&&p.action==='history'&&invVariant(p.variant))return p;
 if(!invExact(p,['action','requestId','type','note','supplier','invoice','lines'])||p.action!=='save'||!invId(p.requestId)||!['COUNT','RECEIVE','OFFLINE','LIMIT'].includes(p.type)||!invText(p.note,200)||!invText(p.supplier,120)||!invText(p.invoice,120)||p.type!=='RECEIVE'&&(p.supplier!==''||p.invoice!=='')||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>INV_BATCH)invFail('BAD_REQUEST');
 const seen=new Set();
 for(const l of p.lines){if(!invExact(l,['variant','quantity','revision'])||!invVariant(l.variant)||!invQty(l.quantity,l.variant)||!invRevision(l.revision)||((p.type==='RECEIVE'||p.type==='OFFLINE')&&l.quantity===0)||seen.has(invKey(l.variant)))invFail('BAD_REQUEST');seen.add(invKey(l.variant));}
 return {action:'save',requestId:p.requestId,type:p.type,note:p.note,supplier:p.supplier,invoice:p.invoice,lines:p.lines.map(l=>({variant:l.variant,quantity:l.quantity,revision:l.revision}))};
}
function invEmpty(v){return {variant:v,stock:null,limit:0,revision:0,countedAt:null,at:null};}
function invApply(state,p,at){
 const result=[];
 for(const l of p.lines){
  const prev=state.get(invKey(l.variant))||invEmpty(l.variant);
  if(prev.revision!==l.revision)invFail('CONFLICT');
  let next={...prev,revision:prev.revision+1,at};
  if(p.type==='COUNT'){if(prev.stock!==null&&!p.note.trim())invFail('REASON_REQUIRED');next.stock=l.quantity;next.countedAt=at;}
  else if(p.type==='LIMIT')next.limit=l.quantity;
  else{if(prev.stock===null)invFail('COUNT_REQUIRED');next.stock=prev.stock+(p.type==='RECEIVE'?l.quantity:-l.quantity);if(!invQty(next.stock,l.variant,true))invFail('QUANTITY');}
  result.push(next);
 }
 for(const r of result)state.set(invKey(r.variant),r);
 return result;
}
function invReplay(events){
 if(!Array.isArray(events)||events.length>INV_LIMIT)invFail('CAPACITY');
 const state=new Map(),requests=new Map(),history=[];let last='';
 for(const e of events){
  if(!invExact(e,['id','at','command'])||!invId(e.id)||!invIso(e.at)||e.at<last||requests.has(e.id))invFail('SCHEMA');
  const p=invAction(e.command);if(p.action!=='save'||p.requestId!==e.id)invFail('SCHEMA');
  const records=invApply(state,p,e.at),item={id:e.id,at:e.at,command:p,records};requests.set(e.id,item);history.push(item);last=e.at;
 }
 if(state.size>12000)invFail('CAPACITY');
 return {state,requests,history,last};
}
function invStatus(r){return r.stock===null?'UNKNOWN':r.stock<0?'RECOUNT':r.stock===0?'OUT':r.limit>0&&r.stock<=r.limit?'LOW':'OK';}
function invRecord(r){if(!invExact(r,['variant','stock','limit','revision','countedAt','at'])||!invVariant(r.variant)||!(r.stock===null||invQty(r.stock,r.variant,true))||!invQty(r.limit,r.variant)||!invRevision(r.revision)||r.revision<1||!invIso(r.at)||!(r.countedAt===null||invIso(r.countedAt)&&r.countedAt<=r.at)||(r.stock===null)!==(r.countedAt===null))invFail('RESPONSE');return r;}
function invEvent(e){if(!invExact(e,['id','at','command','records'])||!invId(e.id)||!invIso(e.at))invFail('RESPONSE');const p=invAction(e.command);if(p.action!=='save'||p.requestId!==e.id||!Array.isArray(e.records)||e.records.length!==p.lines.length)invFail('RESPONSE');for(let i=0;i<p.lines.length;i++){const l=p.lines[i],r=invRecord(e.records[i]);if(invKey(r.variant)!==invKey(l.variant)||r.revision!==l.revision+1||r.at!==e.at||p.type==='COUNT'&&(r.stock!==l.quantity||r.countedAt!==e.at)||p.type==='LIMIT'&&r.limit!==l.quantity)invFail('RESPONSE');}return {id:e.id,at:e.at,command:p,records:e.records};}

const INV_BOOK='Vishwakarma Enterprises – Private Inventory',INV_TAB='Stock History',INV_HEADERS=['Request ID','Recorded UTC','Command JSON'];
function invProp(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function invBook(bind){const id=invProp('INVENTORY_SHEET_ID'),bound=invProp('INVENTORY_BOUND_ID');if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||!/^[a-f0-9]{64}$/.test(invProp('INVENTORY_KEY'))||(bound&&bound!==id)||(!bind&&bound!==id))invFail('NOT_BOUND');const b=SpreadsheetApp.openById(id);if(b.getId()!==id||b.getName()!==INV_BOOK)invFail('NOT_BOUND');return b;}
function invHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,3).getValues()[0])===JSON.stringify(INV_HEADERS);}
function setupInventory(){const lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{const b=invBook(true);if(b.getSheets().some(s=>s.getName()!==INV_TAB&&s.getLastRow()>0))invFail('SCHEMA');let s=b.getSheetByName(INV_TAB)||b.insertSheet(INV_TAB);if(!s.getLastRow()){s.getRange(1,1,1,3).setValues([INV_HEADERS]);s.setFrozenRows(1);}if(!invHeader(s))invFail('SCHEMA');PropertiesService.getScriptProperties().setProperty('INVENTORY_BOUND_ID',b.getId());SpreadsheetApp.flush();console.log('PASS: dedicated private inventory register bound.');}finally{lock.releaseLock();}}
function invRead(s){if(!invHeader(s))invFail('SCHEMA');const n=s.getLastRow()-1;if(n>INV_LIMIT)invFail('CAPACITY');let events;try{events=(n?s.getRange(2,1,n,3).getValues():[]).map(r=>({id:r[0],at:r[1],command:JSON.parse(r[2])}));return {...invReplay(events),n};}catch{invFail('SCHEMA');}}
function invBridge(p,s){
 const a=invRead(s);
 if(p.action==='list')return {records:[...a.state.values()],recent:a.history.slice(-10).reverse()};
 if(p.action==='history')return {history:a.history.filter(e=>e.command.lines.some(l=>invKey(l.variant)===invKey(p.variant))).slice(-20).reverse()};
 const old=a.requests.get(p.requestId);if(old){if(JSON.stringify(old.command)!==JSON.stringify(p))invFail('REQUEST_CONFLICT');return {event:old};}
 if(a.n>=INV_LIMIT)invFail('CAPACITY');const at=new Date().toISOString();if(at<a.last)invFail('SCHEMA');const records=invApply(a.state,p,at);if(a.state.size>12000)invFail('CAPACITY');
 const row=a.n+2;if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),500);
 // Single row, one atomic batch. JSON text, never spreadsheet formulas.
 s.getRange(row,1,1,3).setNumberFormat('@');s.getRange(row,1,1,3).setValues([[p.requestId,at,JSON.stringify(p)]]);SpreadsheetApp.flush();return {event:{id:p.requestId,at,command:p,records}};
}
function invOut(d){return ContentService.createTextOutput(JSON.stringify(d)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return invOut({ok:true,service:'private-inventory',mode:'INVENTORY_PRODUCTION',version:1});}
function invVerified(e){if(!invExact(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!=='INVENTORY_PRODUCTION'||!Number.isSafeInteger(e.issuedAt)||Math.abs(Date.now()-e.issuedAt)>120000||!invId(e.nonce)||typeof e.payload!=='string'||e.payload.length>35000||typeof e.signature!=='string'||!/^[a-f0-9]{64}$/.test(e.signature)||!/^[a-f0-9]{64}$/.test(invProp('INVENTORY_KEY')))return false;const expected=Utilities.computeHmacSha256Signature(['VE_INVENTORY_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n'),invProp('INVENTORY_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;}
function doPost(event){let nonce='';try{const raw=event?.postData?.contents;if(event?.queryString||typeof raw!=='string'||raw.length>75000)return invOut({ok:false,code:'DENIED'});let e;try{e=JSON.parse(raw);}catch{return invOut({ok:false,code:'DENIED'});}if(!invVerified(e))return invOut({ok:false,code:'DENIED'});nonce=e.nonce;const p=invAction(JSON.parse(e.payload)),lock=LockService.getScriptLock();if(!lock.tryLock(10000))invFail('BUSY');try{const cache=CacheService.getScriptCache(),k='inv:'+nonce;if(cache.get(k))invFail('REPLAY');cache.put(k,'1',240);return invOut({ok:true,version:1,mode:'INVENTORY_PRODUCTION',nonce,...invBridge(p,invBook(false).getSheetByName(INV_TAB))});}finally{lock.releaseLock();}}catch(e){const codes=['NOT_BOUND','SCHEMA','CAPACITY','BUSY','BAD_REQUEST','REPLAY','REQUEST_CONFLICT','CONFLICT','COUNT_REQUIRED','REASON_REQUIRED','QUANTITY'];return invOut({ok:false,version:1,mode:'INVENTORY_PRODUCTION',nonce,code:codes.includes(e?.message)?e.message:'UNAVAILABLE'});}}
