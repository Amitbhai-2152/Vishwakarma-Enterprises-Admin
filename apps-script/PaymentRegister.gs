// Standalone private Payments bridge. Never install in Orders/Estimate/Tracking or Costs.
const PAY_BOOK='Vishwakarma Enterprises – Private Payments',PAY_TAB='Payment History',PAY_HEADERS=['Request ID','Private estimate no.','Public reference','Recorded at (UTC)','Event','Amount (paise)','Signed change (paise)','Method','Revision','Reversed entry ID','Reason (JSON text)','Confirmed total (paise)'],PAY_LIMIT=20000,PAY_MAX=100000000000;
const PAY_METHODS=['CASH','UPI','BANK','OTHER'],PAY_STATES=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
function payFail(code){const e=new Error(code);e.code=code;throw e;}
function payProp(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function payExact(v,ks){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(v,k));}
function payId(v){return typeof v==='string'&&/^VE-\d{6,14}$/.test(v);}
function payRef(v){return typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);}
function payIdentity(v){return payId(v?.id)&&payRef(v?.reference);}
function payToken(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function payMoney(v){return Number.isSafeInteger(v)&&v>=0&&v<=PAY_MAX;}
function payRev(v){return Number.isInteger(v)&&v>=0&&v<=200;}
function payNote(v){return typeof v==='string'&&v.length<=200&&!/[\x00-\x1f\x7f]/.test(v);}
function payOrder(v){return payExact(v,['id','reference','status','totalPaise'])&&payIdentity(v)&&PAY_STATES.includes(v.status)&&(v.totalPaise===null||payMoney(v.totalPaise))&&(['UNCONFIRMED','CANCELLED'].includes(v.status)||v.totalPaise!==null);}
function payKey(o){return o.id+'|'+o.reference;}
function payBook(bind){const id=payProp('PAYMENTS_SHEET_ID'),bound=payProp('PAYMENTS_BOUND_ID');if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||!/^[a-f0-9]{64}$/.test(payProp('PAYMENTS_KEY'))||(bound&&bound!==id)||(!bind&&bound!==id))payFail('NOT_BOUND');const b=SpreadsheetApp.openById(id);if(b.getId()!==id||b.getName()!==PAY_BOOK)payFail('NOT_BOUND');return b;}
function payHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,PAY_HEADERS.length).getValues()[0])===JSON.stringify(PAY_HEADERS);}
function setupPayments(){const lock=LockService.getScriptLock();if(!lock.tryLock(10000))payFail('BUSY');try{const b=payBook(true);if(b.getSheets().some(x=>x.getName()!==PAY_TAB&&!(x.getName()===PAY_ARCHIVE_TAB&&String(x.getSheetId())===payProp('INVOICE_ARCHIVE_ACK_TAB_ID'))&&x.getLastRow()>0))payFail('SCHEMA');let s=b.getSheetByName(PAY_TAB);if(!s)s=b.insertSheet(PAY_TAB);if(!s.getLastRow()){s.getRange(1,1,1,PAY_HEADERS.length).setValues([PAY_HEADERS]);s.setFrozenRows(1);}if(!payHeader(s))payFail('SCHEMA');PropertiesService.getScriptProperties().setProperty('PAYMENTS_BOUND_ID',b.getId());SpreadsheetApp.flush();console.log('PASS: dedicated private payment register bound.');}finally{lock.releaseLock();}}
// Initial shop collection, strictly separate from ordinary receipt/refund/void actions.
const PAY_INITIAL_METHODS=['CASH','UPI','BANK'];
function payInitialAction(p){
 if(!payExact(p,['action','id','reference','order','mode','allocations','note'])||!payIdentity(p)||!payOrder(p.order)||p.id!==p.order.id||p.reference!==p.order.reference||!['full','partial','unpaid'].includes(p.mode)||!payNote(p.note)||p.note.length>180||!Array.isArray(p.allocations)||p.allocations.length>3)payFail('BAD_REQUEST');
 let prev=-1,paid=0;
 for(const a of p.allocations){const i=PAY_INITIAL_METHODS.indexOf(a?.method);if(!payExact(a,['method','amount'])||i<=prev||!payMoney(a.amount)||a.amount<=0)payFail('BAD_REQUEST');prev=i;paid+=a.amount;}
 const total=p.order.totalPaise;if(p.order.status!=='CONFIRMED'||total===null)payFail('ORDER_STATUS');
 if(!payMoney(paid)||paid>total||p.mode==='full'&&(paid!==total||paid===0)||p.mode==='partial'&&(paid===0||paid>=total)||p.mode==='unpaid'&&paid!==0)payFail('AMOUNT');
 return p;
}
function payInitialId(o,method){
 return Utilities.computeHmacSha256Signature(o.id+'\n'+o.reference+'\n'+method,'VE_STAFF_INITIAL_RECEIPT_V1',Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('').slice(0,32);
}
function payInitialProcess(p,s,state,a){
 if(payProp('STAFF_INITIAL_PAYMENT_ENABLED')!=='true')payFail('STAFF_PAYMENT_DISABLED');
 const total=p.order.totalPaise,expected=p.allocations.map((v,i)=>({eventId:payInitialId(p,v.method),revision:i+1,kind:'RECEIPT',amount:v.amount,delta:v.amount,method:v.method,target:'',note:i===0?p.note:''}));
 // A single initial checkout collection per order. Only an exact full batch retry
 // may succeed once ledger history exists; never overwrite or append a second initial payment.
 if(a.revision!==0){
  if(a.total!==total||a.events.length!==expected.length||!expected.length)payFail('INITIAL_CONFLICT');
  for(let i=0;i<expected.length;i++){const prior=a.events[i],e=expected[i];if(Object.keys(e).some(k=>e[k]!==prior[k])||a.voided.has(prior.eventId))payFail('INITIAL_CONFLICT');}
  return {summary:paySummary(a),entries:a.events.map(e=>payPublic(e,a))};
 }
 if(!expected.length)return {summary:paySummary(a),entries:[]}; // no fictional zero receipt
 if(state.n+expected.length>PAY_LIMIT||expected.some(e=>state.requests.has(e.eventId)))payFail('CAPACITY');
 const at=new Date().toISOString(),entries=expected.map(e=>({...e,at}));
 for(const e of entries)payApplyEvent(a,e,total); // validate all before touching rows
 const row=state.n+2,last=row+entries.length-1;
 if(last>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),Math.max(500,last-s.getMaxRows()));
 s.getRange(row,1,entries.length,4).setNumberFormat('@');s.getRange(row,10,entries.length,2).setNumberFormat('@');
 // One locked rectangular append. If the response is lost, exact retry finds the same entries.
 s.getRange(row,1,entries.length,PAY_HEADERS.length).setValues(entries.map(e=>[e.eventId,p.id,p.reference,e.at,e.kind,e.amount,e.delta,e.method,e.revision,e.target,JSON.stringify(e.note),total]));
 SpreadsheetApp.flush();return {summary:paySummary(a),entries:entries.map(e=>payPublic(e,a))};
}
function payAction(p){
 if(payExact(p,['action'])&&p.action==='customerFinancialSnapshot')return p;
 if(p?.action==='staffInitialProbe'){if(payProp('STAFF_INITIAL_PAYMENT_ENABLED')!=='true')payFail('STAFF_PAYMENT_DISABLED');if(!payExact(p,['action','id','reference'])||!payIdentity(p))payFail('BAD_REQUEST');return p;}
 if(p?.action==='staffInitial'){if(payProp('STAFF_INITIAL_PAYMENT_ENABLED')!=='true')payFail('STAFF_PAYMENT_DISABLED');return payInitialAction(p);}
 if(payExact(p,['action','orders'])&&p.action==='summary'&&Array.isArray(p.orders)&&p.orders.length<=25&&p.orders.every(o=>payExact(o,['id','reference'])&&payIdentity(o))&&new Set(p.orders.map(payKey)).size===p.orders.length)return p;
 if(payExact(p,['action','id','reference'])&&p.action==='history'&&payIdentity(p))return p;
 if(payExact(p,['action','id','reference','revision','requestId','kind','amount','method','target','note','order'])&&p.action==='save'&&payIdentity(p)&&payRev(p.revision)&&payToken(p.requestId)&&payNote(p.note)&&payOrder(p.order)&&p.id===p.order.id&&p.reference===p.order.reference){
  if(['RECEIPT','REFUND'].includes(p.kind)&&payMoney(p.amount)&&p.amount>0&&PAY_METHODS.includes(p.method)&&p.target===''&&(p.kind==='RECEIPT'||p.note.trim()))return p;
  if(p.kind==='VOID'&&p.amount===null&&p.method===''&&payToken(p.target)&&p.note.trim())return p;
 }payFail('BAD_REQUEST');
}
function payBlank(o){return {id:o.id,reference:o.reference,revision:0,net:0,total:null,events:[],byId:new Map(),voided:new Set()};}
function paySummary(a){return {id:a.id,reference:a.reference,revision:a.revision,net:a.net,total:a.total};}
function payPublic(e,a){return {...e,voided:a.voided.has(e.eventId)};}
function payApplyEvent(a,e,total){
 if(!payMoney(total)||a.total!==null&&a.total!==total||!payRev(e.revision)||e.revision!==a.revision+1||!payMoney(e.amount)||e.amount<1||!PAY_METHODS.includes(e.method)||!payNote(e.note)||!Number.isSafeInteger(e.delta)||!['RECEIPT','REFUND','VOID'].includes(e.kind)||!payToken(e.eventId)||a.byId.has(e.eventId)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||new Date(e.at).toISOString()!==e.at||a.events.length&&e.at<a.events[a.events.length-1].at)payFail('SCHEMA');
 if(e.kind==='RECEIPT'){if(e.delta!==e.amount||e.target!=='')payFail('SCHEMA');}
 if(e.kind==='REFUND'){if(e.delta!==-e.amount||e.target!==''||!e.note.trim())payFail('SCHEMA');}
 if(e.kind==='VOID'){const original=a.byId.get(e.target);if(!original||original.kind==='VOID'||a.voided.has(e.target)||e.delta!==-original.delta||e.amount!==original.amount||e.method!==original.method||!e.note.trim())payFail('SCHEMA');a.voided.add(e.target);}
 const net=a.net+e.delta;if(!payMoney(net)||net>total)payFail('SCHEMA');
 a.net=net;a.total=total;a.revision=e.revision;a.events.push(e);a.byId.set(e.eventId,e);
}
function payRead(s){if(!payHeader(s))payFail('SCHEMA');const n=s.getLastRow()-1;if(n>PAY_LIMIT)payFail('CAPACITY');const all=new Map(),requests=new Map();for(const r of n?s.getRange(2,1,n,PAY_HEADERS.length).getValues():[]){let note;try{note=JSON.parse(r[10]);}catch{payFail('SCHEMA');}const data={revision:r[8],kind:r[4],amount:r[5],delta:r[6],method:r[7],target:r[9],note,total:r[11]};const o={id:r[1],reference:r[2]},k=payKey(o);if(!payIdentity(o)||!payToken(r[0])||requests.has(r[0])||!payExact(data,['revision','kind','amount','delta','method','target','note','total']))payFail('SCHEMA');let at;try{at=new Date(r[3]).toISOString();}catch{payFail('SCHEMA');}const e={eventId:r[0],revision:data.revision,kind:data.kind,amount:data.amount,delta:data.delta,method:data.method,target:data.target,note:data.note,at};const a=all.get(k)||payBlank(o);payApplyEvent(a,e,data.total);all.set(k,a);requests.set(r[0],{k,e});}return {n,all,requests};}
function payProcess(p,s){
 const state=payRead(s);
 if(p.action==='customerFinancialSnapshot'){
  if(state.all.size>2500)payFail('CAPACITY');
  const summaries=[...state.all.values()].map(paySummary),allNet=summaries.reduce((n,a)=>n+a.net,0);
  if(!Number.isSafeInteger(allNet))payFail('SCHEMA');
  return {snapshot:{summaries,allNet,asOf:new Date().toISOString()}};
 }
 if(p.action==='summary')return {summaries:p.orders.map(o=>paySummary(state.all.get(payKey(o))||payBlank(o))),allNet:[...state.all.values()].reduce((n,a)=>n+a.net,0)};
 const k=payKey(p),a=state.all.get(k)||payBlank(p);
 if(p.action==='staffInitialProbe')return {summary:paySummary(a)};
 if(p.action==='staffInitial'){const result=payInitialProcess(p,s,state,a);payArchiveAcknowledge_(p,s,result);return result;}
 if(p.action==='history')return {summary:paySummary(a),entries:a.events.slice().reverse().map(e=>payPublic(e,a))};
 const old=state.requests.get(p.requestId);if(old){const e=old.e;if(old.k!==k||e.revision!==p.revision+1||e.kind!==p.kind||e.target!==p.target||e.note!==p.note||(p.kind!=='VOID'&&(e.amount!==p.amount||e.method!==p.method)))payFail('REQUEST_CONFLICT');return {summary:paySummary(a),entry:payPublic(e,a)};}
 if(a.revision!==p.revision)payFail('CONFLICT');if(state.n>=PAY_LIMIT||a.revision>=200)payFail('CAPACITY');
 const total=p.order.totalPaise;if(total===null||p.order.status==='UNCONFIRMED')payFail('ORDER_STATUS');if(a.total!==null&&a.total!==total)payFail('TOTAL_CHANGED');
 let amount=p.amount,method=p.method,delta=p.kind==='REFUND'?-amount:amount;
 if(p.kind==='RECEIPT'&&p.order.status==='CANCELLED')payFail('ORDER_STATUS');
 if(p.kind==='VOID'){const original=a.byId.get(p.target);if(!original||original.kind==='VOID'||a.voided.has(p.target))payFail('TARGET');amount=original.amount;method=original.method;delta=-original.delta;}
 if(a.net+delta<0||a.net+delta>total)payFail('AMOUNT');
 const e={eventId:p.requestId,revision:a.revision+1,kind:p.kind,amount,delta,method,target:p.target,note:p.note,at:new Date().toISOString()};payApplyEvent(a,e,total);
 const row=state.n+2;if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),500);s.getRange(row,1,1,4).setNumberFormat('@');s.getRange(row,10,1,2).setNumberFormat('@');s.getRange(row,1,1,PAY_HEADERS.length).setValues([[e.eventId,p.id,p.reference,e.at,e.kind,e.amount,e.delta,e.method,e.revision,e.target,JSON.stringify(e.note),total]]);SpreadsheetApp.flush();return {summary:paySummary(a),entry:payPublic(e,a)};
}
function payOutput(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return payOutput({ok:true,service:'private-payments',mode:'PAYMENTS_PRODUCTION',version:1});}
function payVerified(e){if(!payExact(e,['version','mode','issuedAt','nonce','payload','signature'])||e.version!==1||e.mode!=='PAYMENTS_PRODUCTION'||!Number.isSafeInteger(e.issuedAt)||Math.abs(Date.now()-e.issuedAt)>120000||!payToken(e.nonce)||typeof e.payload!=='string'||e.payload.length>6000||typeof e.signature!=='string'||!/^[a-f0-9]{64}$/.test(e.signature)||!/^[a-f0-9]{64}$/.test(payProp('PAYMENTS_KEY')))return false;const expected=Utilities.computeHmacSha256Signature(['VE_PAYMENTS_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n'),payProp('PAYMENTS_KEY'),Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^e.signature.charCodeAt(i);return diff===0;}
function doPost(event){let nonce='';try{const raw=event?.postData?.contents;if(event?.queryString||typeof raw!=='string'||raw.length>12000)return payOutput({ok:false,code:'DENIED'});let env;try{env=JSON.parse(raw);}catch{return payOutput({ok:false,code:'DENIED'});}if(!payVerified(env))return payOutput({ok:false,code:'DENIED'});nonce=env.nonce;const p=payAction(JSON.parse(env.payload)),lock=LockService.getScriptLock();if(!lock.tryLock(10000))payFail('BUSY');try{const cache=CacheService.getScriptCache(),k='pay:'+nonce;if(cache.get(k))payFail('REPLAY');cache.put(k,'1',240);const s=payBook(false).getSheetByName(PAY_TAB);return payOutput({ok:true,version:1,mode:'PAYMENTS_PRODUCTION',nonce,...payProcess(p,s)});}finally{lock.releaseLock();}}catch(e){const codes=['NOT_BOUND','SCHEMA','CAPACITY','BUSY','BAD_REQUEST','REPLAY','CONFLICT','REQUEST_CONFLICT','AMOUNT','ORDER_STATUS','TARGET','TOTAL_CHANGED','INITIAL_CONFLICT','STAFF_PAYMENT_DISABLED'];return payOutput({ok:false,version:1,mode:'PAYMENTS_PRODUCTION',nonce,code:codes.includes(e?.code)?e.code:'UNAVAILABLE'});}}

 // Archive acknowledgement is additive; never changes payment amounts or ledger.
const PAY_ARCHIVE_TAB='Invoice Archive Confirmations';
const PAY_ARCHIVE_HEADERS=['Private estimate no.','Public reference','Acknowledged at (ISO)','Confirmed total (paise)','Initial paid (paise)','Mode','Allocations JSON'];
function setupInvoiceArchiveConfirmations(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))payFail('BUSY');
 try{if(payProp('INVOICE_ARCHIVE_ACK_ENABLED')==='true')payFail('BUSY');
 const b=payBook(false);if(!payHeader(b.getSheetByName(PAY_TAB)))payFail('SCHEMA');
 let s=b.getSheetByName(PAY_ARCHIVE_TAB);if(!s)s=b.insertSheet(PAY_ARCHIVE_TAB);
 if(!s.getLastRow()){s.getRange(1,1,1,7).setValues([PAY_ARCHIVE_HEADERS]);s.setFrozenRows(1);}
 if(JSON.stringify(s.getRange(1,1,1,7).getValues()[0])!==JSON.stringify(PAY_ARCHIVE_HEADERS))payFail('SCHEMA');
 const props=PropertiesService.getScriptProperties(),id=String(s.getSheetId()),prior=payProp('INVOICE_ARCHIVE_ACK_TAB_ID');
 if(prior&&prior!==id)payFail('SCHEMA');
 props.setProperty('INVOICE_ARCHIVE_ACK_TAB_ID',id);SpreadsheetApp.flush();console.log('PASS: archive confirmation tab ready; capture remains disabled.');
 }finally{lock.releaseLock();}
}
function payArchiveAcknowledge_(p,s,result){
 try{
 if(payProp('INVOICE_ARCHIVE_ACK_ENABLED')!=='true')return;
 const tab=s.getParent().getSheetByName(PAY_ARCHIVE_TAB),id=payProp('INVOICE_ARCHIVE_ACK_TAB_ID');
 if(!tab||!/^\d+$/.test(id)||String(tab.getSheetId())!==id||tab.getLastRow()<1||tab.getLastRow()>PAY_LIMIT+1||JSON.stringify(tab.getRange(1,1,1,7).getValues()[0])!==JSON.stringify(PAY_ARCHIVE_HEADERS))payFail('SCHEMA');
 const paid=p.allocations.reduce((n,x)=>n+x.amount,0),total=p.order.totalPaise,alloc=JSON.stringify(p.allocations);
 if(result.summary.net!==paid||result.summary.id!==p.id||result.summary.reference!==p.reference||result.summary.revision!==p.allocations.length||result.summary.total!==(paid?total:null))payFail('SCHEMA');
 const n=tab.getLastRow()-1,rows=n?tab.getRange(2,1,n,7).getValues():[],matches=rows.filter(r=>r[0]===p.id||r[1]===p.reference);
 if(matches.length){if(matches.length!==1||matches[0][0]!==p.id||matches[0][1]!==p.reference||matches[0][3]!==total||matches[0][4]!==paid||matches[0][5]!==p.mode||matches[0][6]!==alloc)payFail('CONFLICT');return;}
 if(n>=PAY_LIMIT)payFail('CAPACITY');
 if(n+2>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),100);
 tab.getRange(n+2,1,1,3).setNumberFormat('@');tab.getRange(n+2,7).setNumberFormat('@');
 tab.getRange(n+2,1,1,7).setValues([[p.id,p.reference,new Date().toISOString(),total,paid,p.mode,alloc]]);SpreadsheetApp.flush();
 }catch(_){console.warn('INVOICE_ARCHIVE_ACK_PENDING');} // Never fail a genuine payment because the archive is unavailable.
}
