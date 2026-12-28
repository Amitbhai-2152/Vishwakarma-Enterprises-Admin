// New standalone owner-only ledger. Do not install in existing projects.
const EXP_BOOK='Vishwakarma Enterprises – Private Expenses',EXP_TAB='Expense History',EXP_HEADERS=['Event ID','Recorded UTC','Event JSON'],EXP_LIMIT=10000;
const EXP_CATS=['TRANSPORT','ELECTRICITY','WAGES','RENT','MAINTENANCE','MARKETING','FUEL','OTHER'],EXP_METHODS=['CASH','UPI','BANK','OTHER'];
function expFail(code){const e=Error(code);e.code=code;throw e;}
function expProp(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function expExact(v,k){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(v,x));}
function expToken(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function expText(v,n){return typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);}
function expAmount(v){return Number.isSafeInteger(v)&&v>0&&v<=100000000000;}
function expIso(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;}
function expDay(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='2000-01-01'&&v<='2099-12-31'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function expToday(now){return new Date(now+19800000).toISOString().slice(0,10);}
function expAction(p,now){
 const today=expToday(now);
 if(expExact(p,['action','from','to'])&&p.action==='summary'&&expDay(p.from)&&expDay(p.to)&&p.from<=p.to&&p.to<=today&&Date.parse(p.to)-Date.parse(p.from)<=365*86400000)return p;
 if(expExact(p,['action','month','page'])&&p.action==='list'&&typeof p.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month)&&p.month>='2000-01'&&p.month<=today.slice(0,7)&&Number.isInteger(p.page)&&p.page>=1&&p.page<=1000)return p;
 if(expExact(p,['action','requestId','date','category','amount','method','note'])&&p.action==='record'&&expToken(p.requestId)&&expDay(p.date)&&p.date<=today&&EXP_CATS.includes(p.category)&&expAmount(p.amount)&&EXP_METHODS.includes(p.method)&&expText(p.note,200))return p;
 if(expExact(p,['action','requestId','target','reason'])&&p.action==='reverse'&&expToken(p.requestId)&&expToken(p.target)&&expText(p.reason,200)&&p.reason.trim())return p;expFail('BAD_REQUEST');
}
function expBook(bind){const id=expProp('EXPENSES_SHEET_ID'),bound=expProp('EXPENSES_BOUND_ID');if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||!/^[a-f0-9]{64}$/.test(expProp('EXPENSES_KEY'))||(bound&&bound!==id)||(!bind&&bound!==id))expFail('NOT_BOUND');const b=SpreadsheetApp.openById(id);if(b.getId()!==id||b.getName()!==EXP_BOOK)expFail('NOT_BOUND');return b;}
function expHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,3).getValues()[0])===JSON.stringify(EXP_HEADERS);}
function setupExpenses(){const lock=LockService.getScriptLock();if(!lock.tryLock(10000))expFail('BUSY');try{const b=expBook(true);if(b.getSheets().some(s=>s.getName()!==EXP_TAB&&s.getLastRow()>0))expFail('SCHEMA');let s=b.getSheetByName(EXP_TAB)||b.insertSheet(EXP_TAB);if(!s.getLastRow()){s.getRange(1,1,1,3).setValues([EXP_HEADERS]);s.setFrozenRows(1);}if(!expHeader(s))expFail('SCHEMA');PropertiesService.getScriptProperties().setProperty('EXPENSES_BOUND_ID',b.getId());SpreadsheetApp.flush();console.log('PASS: dedicated private expense register bound.');}finally{lock.releaseLock();}}
function expRead(s){
 if(!expHeader(s))expFail('SCHEMA');const n=s.getLastRow()-1;if(n>EXP_LIMIT)expFail('CAPACITY');const entries=new Map(),events=new Map();let last='';
 for(const r of n?s.getRange(2,1,n,3).getValues():[]){let p;try{p=JSON.parse(r[2]);expAction(p,Date.parse(r[1]));}catch{expFail('SCHEMA');}
  if(!expToken(r[0])||r[0]!==p.requestId||events.has(r[0])||!expIso(r[1])||r[1]<last||!['record','reverse'].includes(p.action))expFail('SCHEMA');last=r[1];
  if(p.action==='record')entries.set(p.requestId,{id:p.requestId,date:p.date,category:p.category,amount:p.amount,method:p.method,note:p.note,at:r[1],voided:false,correction:null});
  else{const e=entries.get(p.target);if(!e||e.voided)expFail('SCHEMA');e.voided=true;e.correction={id:p.requestId,at:r[1],reason:p.reason};}
  events.set(p.requestId,p);
 }return {n,entries,events,last};
}
function expApply(p,s){
 const a=expRead(s);
 if(p.action==='list'){const all=[...a.entries.values()].filter(e=>e.date.slice(0,7)===p.month).sort((x,y)=>y.date.localeCompare(x.date)||y.at.localeCompare(x.at)||y.id.localeCompare(x.id)),categories=Object.fromEntries(EXP_CATS.map(k=>[k,0]));let total=0,active=0;for(const e of all)if(!e.voided){total+=e.amount;active++;categories[e.category]+=e.amount;}const page=Math.min(p.page,Math.max(1,Math.ceil(all.length/25)));return {month:p.month,page,count:all.length,active,total,categories,rows:all.slice((page-1)*25,page*25)};}
 if(p.action==='summary'){
  const categories=Object.fromEntries(EXP_CATS.map(k=>[k,0])),months={};
  for(let m=p.from.slice(0,7);m<=p.to.slice(0,7);){months[m]=0;const next=new Date(m+'-01T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);m=next.toISOString().slice(0,7);}
  let total=0,active=0;for(const e of a.entries.values())if(!e.voided&&e.date>=p.from&&e.date<=p.to){total+=e.amount;active++;categories[e.category]+=e.amount;months[e.date.slice(0,7)]+=e.amount;}
  return {summary:{from:p.from,to:p.to,total,active,categories,months}};
 }
 const old=a.events.get(p.requestId);if(old){if(JSON.stringify(old)!==JSON.stringify(p))expFail('REQUEST_CONFLICT');return {entry:a.entries.get(p.action==='record'?p.requestId:p.target)};}
 if(p.action==='reverse'&&(!a.entries.has(p.target)||a.entries.get(p.target).voided))expFail('TARGET');if(a.n>=EXP_LIMIT)expFail('CAPACITY');
 const at=new Date().toISOString();if(at<a.last)expFail('SCHEMA');const row=a.n+2;
 if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),500);
 s.getRange(row,1,1,3).setNumberFormat('@');s.getRange(row,1,1,3).setValues([[p.requestId,at,JSON.stringify(p)]]);SpreadsheetApp.flush();
 if(p.action==='record')return {entry:{id:p.requestId,date:p.date,category:p.category,amount:p.amount,method:p.method,note:p.note,at,voided:false,correction:null}};
 const e=a.entries.get(p.target);return {entry:{...e,voided:true,correction:{id:p.requestId,at,reason:p.reason}}};
}
function expOut(d){return ContentService.createTextOutput(JSON.stringify(d)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return expOut({ok:true,service:'private-expenses',mode:'EXPENSES_PRODUCTION',version:1});}
function expVerified(e){if(!expExact(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!=='EXPENSES_PRODUCTION'||!Number.isSafeInteger(e.issuedAt)||Math.abs(Date.now()-e.issuedAt)>120000||!expToken(e.nonce)||typeof e.payload!=='string'||e.payload.length>4000||typeof e.signature!=='string'||!/^[a-f0-9]{64}$/.test(e.signature)||!/^[a-f0-9]{64}$/.test(expProp('EXPENSES_KEY')))return false;const expected=Utilities.computeHmacSha256Signature(['VE_EXPENSES_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n'),expProp('EXPENSES_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;}
function doPost(event){let nonce='';try{const raw=event?.postData?.contents;if(event?.queryString||typeof raw!=='string'||raw.length>8000)return expOut({ok:false,code:'DENIED'});let e;try{e=JSON.parse(raw);}catch{return expOut({ok:false,code:'DENIED'});}if(!expVerified(e))return expOut({ok:false,code:'DENIED'});nonce=e.nonce;const p=expAction(JSON.parse(e.payload),Date.now()),lock=LockService.getScriptLock();if(!lock.tryLock(10000))expFail('BUSY');try{const cache=CacheService.getScriptCache(),k='exp:'+nonce;if(cache.get(k))expFail('REPLAY');cache.put(k,'1',240);return expOut({ok:true,version:1,mode:'EXPENSES_PRODUCTION',nonce,...expApply(p,expBook(false).getSheetByName(EXP_TAB))});}finally{lock.releaseLock();}}catch(e){const codes=['NOT_BOUND','SCHEMA','CAPACITY','BUSY','BAD_REQUEST','REPLAY','REQUEST_CONFLICT','TARGET'];return expOut({ok:false,version:1,mode:'EXPENSES_PRODUCTION',nonce,code:codes.includes(e?.code)?e.code:'UNAVAILABLE'});}}
