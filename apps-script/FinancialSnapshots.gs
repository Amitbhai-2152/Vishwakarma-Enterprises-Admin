// Standalone project; do not install in existing business scripts.
const FIN_BOOK='Vishwakarma Enterprises – Private Financial Snapshots',FIN_TAB='Financial History',FIN_LIMIT=10000;
const FIN_HEADERS=['Order','Reference','Fingerprint','Revision','Request ID','Recorded UTC','Order JSON','Cost evidence JSON'];
function finFail(code){const e=Error(code);e.code=code;throw e;}
function finExact(v,k){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(v,x));}
function finText(v,n){return typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);}
function finIdentity(v){return /^VE-\d{6,14}$/.test(v?.id||'')&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v?.reference||'');}
function finToken(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function finHash(v){return typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);}
function finAmount(v){return Number.isSafeInteger(v)&&v>=0&&v<=100000000000;}
function finIso(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;}
function finHex(bytes){return bytes.map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');}
function finOrder(o){
 if(!finExact(o,['id','reference','completedAt','itemsPaise','deliveryPaise','lines','fingerprint'])||!finIdentity(o)||!finIso(o.completedAt)||!finAmount(o.itemsPaise)||!finAmount(o.deliveryPaise)||!finAmount(o.itemsPaise+o.deliveryPaise)||!Array.isArray(o.lines)||!o.lines.length||o.lines.length>100||!finHash(o.fingerprint))finFail('BAD_REQUEST');
 const ids=new Set();let serviceRevenue=0;
 const lines=o.lines.map(i=>{const service=i?.kind==='service';if(!finExact(i,['name','brand','size','unit','quantity',...(service?['kind','serviceId','unitPricePaise','amountPaise']:[])])||!finText(i.name,180)||!i.name||!finText(i.brand,120)||!finText(i.size,120)||!finText(i.unit,20)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>9999)finFail('BAD_REQUEST');if(service){const t=veServiceType(i.serviceId);if(!t||ids.has(i.serviceId)||i.brand!==''||i.size!==''||!veServiceLine({kind:'service',serviceId:i.serviceId,unit:i.unit,quantity:i.quantity,unitPricePaise:i.unitPricePaise,amountPaise:i.amountPaise,name:i.name,nameHi:t[1],priceSource:'STAFF_SERVICE',staffActor:'Amitbhai-2152'}))finFail('BAD_REQUEST');ids.add(i.serviceId);serviceRevenue+=i.amountPaise;}return {name:i.name,brand:i.brand,size:i.size,unit:i.unit,quantity:i.quantity,...(service?{kind:'service',serviceId:i.serviceId,unitPricePaise:i.unitPricePaise,amountPaise:i.amountPaise}:{})};});
 if(ids.size&&(o.deliveryPaise!==0||!finAmount(serviceRevenue)||serviceRevenue>o.itemsPaise||ids.size===lines.length&&serviceRevenue!==o.itemsPaise))finFail('BAD_REQUEST');
 const a={id:o.id,reference:o.reference,completedAt:o.completedAt,itemsPaise:o.itemsPaise,deliveryPaise:o.deliveryPaise,lines};
 if(finHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(a),Utilities.Charset.UTF_8))!==o.fingerprint||JSON.stringify(a).length>45000)finFail('FINGERPRINT');
 return {...a,fingerprint:o.fingerprint};
}
function finEvidence(x,o){
 const estimated=finExact(x,['costs','evidence','reason','kind','provenance'])&&x.kind==='ESTIMATED';
 if((!estimated&&!finExact(x,['costs','evidence','reason']))||!Array.isArray(x.costs)||x.costs.length!==o.lines.length||!x.costs.every(c=>c===null||finAmount(c))||!finText(x.evidence,160)||!x.evidence.trim()||!finText(x.reason,200)||!x.reason.trim())finFail('BAD_REQUEST');
 if(estimated&&!finEstimateProof(x,o))finFail('BAD_REQUEST');
 return x;
}
function finProp(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function finBook(bind){const id=finProp('FINANCE_SHEET_ID'),bound=finProp('FINANCE_BOUND_ID');if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||!finHash(finProp('FINANCE_KEY'))||(bound&&bound!==id)||(!bind&&bound!==id))finFail('NOT_BOUND');const b=SpreadsheetApp.openById(id);if(b.getId()!==id||b.getName()!==FIN_BOOK)finFail('NOT_BOUND');return b;}
function finHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,8).getValues()[0])===JSON.stringify(FIN_HEADERS);}
function setupFinancialSnapshots(){const lock=LockService.getScriptLock();if(!lock.tryLock(10000))finFail('BUSY');try{const b=finBook(true);if(b.getSheets().some(s=>s.getName()!==FIN_TAB&&s.getLastRow()>0))finFail('SCHEMA');let s=b.getSheetByName(FIN_TAB)||b.insertSheet(FIN_TAB);if(!s.getLastRow()){s.getRange(1,1,1,8).setValues([FIN_HEADERS]);s.setFrozenRows(1);}if(!finHeader(s))finFail('SCHEMA');PropertiesService.getScriptProperties().setProperty('FINANCE_BOUND_ID',b.getId());SpreadsheetApp.flush();console.log('PASS: dedicated financial snapshots register bound.');}finally{lock.releaseLock();}}
function finRead(s){
 if(!finHeader(s))finFail('SCHEMA');const n=s.getLastRow()-1;if(n>FIN_LIMIT)finFail('CAPACITY');const rows=n?s.getRange(2,1,n,8).getValues():[],orders=new Map(),requests=new Map(),refs=new Map(),snapshots=new Map();
 for(const r of rows){let o,x;try{o=finOrder(JSON.parse(r[6]));x=finEvidence(JSON.parse(r[7]),o);}catch{finFail('SCHEMA');}
 const prev=orders.get(o.id)||[],at=r[5];if(r[0]!==o.id||r[1]!==o.reference||r[2]!==o.fingerprint||r[3]!==prev.length+1||r[3]>100||!finToken(r[4])||requests.has(r[4])||!finIso(at)||at<o.completedAt||(prev.length&&(at<prev.at(-1).at||prev[0].fingerprint!==o.fingerprint))||(refs.has(o.reference)&&refs.get(o.reference)!==o.id))finFail('SCHEMA');
 const e={id:o.id,reference:o.reference,fingerprint:o.fingerprint,revision:r[3],requestId:r[4],at,...x};prev.push(e);orders.set(o.id,prev);requests.set(r[4],e);refs.set(o.reference,o.id);snapshots.set(o.id,o);
 }return {n,orders,requests,refs,snapshots};
}
function finApply(p,s){
 const a=finRead(s);
 if(typeof finOverviewRequest==='function'&&finOverviewRequest(p))return finOverview(p,a);
 if(finExact(p,['action','orders'])&&p.action==='listStatus'&&Array.isArray(p.orders)&&p.orders.length<=25&&p.orders.every(o=>finExact(o,['id','reference'])&&finIdentity(o))&&new Set(p.orders.map(o=>o.id)).size===p.orders.length){
  return {statuses:p.orders.map(o=>{const history=a.orders.get(o.id)||[];if(history.some(r=>r.reference!==o.reference)||a.refs.has(o.reference)&&a.refs.get(o.reference)!==o.id)finFail('FINGERPRINT');const r=history.at(-1);return {id:o.id,reference:o.reference,state:!r?'NOT_CAPTURED':r.kind==='ESTIMATED'?(r.costs.some(c=>c===null)?'ESTIMATE_INCOMPLETE':'ESTIMATED'):(r.costs.some(c=>c===null)?'VERIFIED_INCOMPLETE':'VERIFIED')};})};
 }
 if(finExact(p,['action','id','reference'])&&p.action==='history'&&finIdentity(p)){const records=a.orders.get(p.id)||[];if(records.some(r=>r.reference!==p.reference)||a.refs.has(p.reference)&&a.refs.get(p.reference)!==p.id)finFail('FINGERPRINT');return {records};}
 const auto=finExact(p,['action','order','revision','requestId'])&&p.action==='capture'&&p.revision===0;
 if((!auto&&(!finExact(p,['action','order','revision','requestId','costs','evidence','reason'])||p.action!=='save'))||!Number.isInteger(p.revision)||p.revision<0||p.revision>=100||!finToken(p.requestId))finFail('BAD_REQUEST');
 const o=finOrder(p.order),prev=a.orders.get(o.id)||[],old=a.requests.get(p.requestId);
 let x=auto?null:finEvidence({costs:p.costs,evidence:p.evidence,reason:p.reason},o);
 if(old){if(old.id!==o.id||old.reference!==o.reference||old.fingerprint!==o.fingerprint||old.revision!==p.revision+1||(auto?old.kind!=='ESTIMATED':old.kind==='ESTIMATED'||JSON.stringify(old.costs)!==JSON.stringify(x.costs)||old.evidence!==x.evidence||old.reason!==x.reason))finFail('REQUEST_CONFLICT');return {record:old};}
 if(prev.length&&prev[0].fingerprint!==o.fingerprint||a.refs.has(o.reference)&&a.refs.get(o.reference)!==o.id)finFail('FINGERPRINT');
 if(prev.length!==p.revision)finFail('CONFLICT');if(a.n>=FIN_LIMIT)finFail('CAPACITY');
 if(auto)x=finEvidence(finEstimate(o),o);
 return finAppend(s,a,o,x,p.revision,p.requestId);
}
function finAppend(s,a,o,x,revision,requestId){
 const prev=a.orders.get(o.id)||[];
 if(prev.length!==revision||a.requests.has(requestId)||a.refs.has(o.reference)&&a.refs.get(o.reference)!==o.id||a.n>=FIN_LIMIT)finFail('CONFLICT');
 const at=new Date().toISOString();if(at<o.completedAt||prev.length&&at<prev.at(-1).at)finFail('BAD_REQUEST');
 const record={id:o.id,reference:o.reference,fingerprint:o.fingerprint,revision:revision+1,requestId,at,...x},row=a.n+2;
 if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),500);
 s.getRange(row,1,1,8).setNumberFormat('@');s.getRange(row,4,1,1).setNumberFormat('0');
 s.getRange(row,1,1,8).setValues([[o.id,o.reference,o.fingerprint,record.revision,requestId,at,JSON.stringify(o),JSON.stringify(x)]]);SpreadsheetApp.flush();a.n++;prev.push(record);a.orders.set(o.id,prev);a.requests.set(requestId,record);a.refs.set(o.reference,o.id);return {record};
}
function finOut(d){return ContentService.createTextOutput(JSON.stringify(d)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return finOut({ok:true,service:'private-financial-snapshots',mode:'FINANCE_PRODUCTION',version:1});}
function finVerified(e){if(!finExact(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!=='FINANCE_PRODUCTION'||!Number.isSafeInteger(e.issuedAt)||Math.abs(Date.now()-e.issuedAt)>120000||!finToken(e.nonce)||typeof e.payload!=='string'||e.payload.length>65000||!finHash(e.signature)||!finHash(finProp('FINANCE_KEY')))return false;const expected=finHex(Utilities.computeHmacSha256Signature(['VE_FINANCE_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n'),finProp('FINANCE_KEY'),Utilities.Charset.UTF_8));let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;}
function doPost(event){let nonce='';try{const raw=event?.postData?.contents;if(event?.queryString||typeof raw!=='string'||raw.length>150000)return finOut({ok:false,code:'DENIED'});let e;try{e=JSON.parse(raw);}catch{return finOut({ok:false,code:'DENIED'});}if(!finVerified(e))return finOut({ok:false,code:'DENIED'});nonce=e.nonce;const lock=LockService.getScriptLock();if(!lock.tryLock(10000))finFail('BUSY');try{const cache=CacheService.getScriptCache(),k='fin:'+nonce;if(cache.get(k))finFail('REPLAY');cache.put(k,'1',240);return finOut({ok:true,version:1,mode:'FINANCE_PRODUCTION',nonce,...finApply(JSON.parse(e.payload),finBook(false).getSheetByName(FIN_TAB))});}finally{lock.releaseLock();}}catch(e){const codes=['NOT_BOUND','SCHEMA','CAPACITY','BUSY','BAD_REQUEST','REPLAY','CONFLICT','REQUEST_CONFLICT','FINGERPRINT','SOURCE_SCHEMA','SOURCES_NOT_CONFIGURED'];return finOut({ok:false,version:1,mode:'FINANCE_PRODUCTION',nonce,code:codes.includes(e?.code)?e.code:'UNAVAILABLE'});}}

