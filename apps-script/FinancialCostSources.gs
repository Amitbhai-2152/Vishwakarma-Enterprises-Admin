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

// Add this file only to the NEW FinancialSnapshots project. Existing Orders and Costs sheets are read-only here.
const F_ORDER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
const F_COST_HEADERS=['Request ID','Variant JSON','Recorded at (UTC)','Cost (paise)','Revision'];
function finSource(name,title,tab,headers,bind){
 const id=finProp('FINANCE_SOURCE_'+name+'_ID'),old=finProp('FINANCE_SOURCE_'+name+'_BOUND');
 if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||id===finProp('FINANCE_SHEET_ID')||finProp('FINANCE_SOURCE_ORDERS_ID')===finProp('FINANCE_SOURCE_COSTS_ID')||(old&&old!==id)||(!bind&&old!==id))finFail('SOURCES_NOT_CONFIGURED');
 const b=SpreadsheetApp.openById(id),s=b.getSheetByName(tab);
 if(b.getId()!==id||b.getName()!==title||!s||s.getLastRow()<1||JSON.stringify(s.getRange(1,1,1,headers.length).getValues()[0])!==JSON.stringify(headers))finFail('SOURCE_SCHEMA');
 return {id,s,book:b};
}
function finSources(bind=false){
 return {orders:finSource('ORDERS','Vishwakarma Enterprises – Estimate Register','Estimate Register',F_ORDER_HEADERS,bind),costs:finSource('COSTS','Vishwakarma Enterprises – Private Purchase Costs','Cost History',F_COST_HEADERS,bind)};
}
function setupFinanceSources(){finBook(false);const x=finSources(true),p=PropertiesService.getScriptProperties();p.setProperty('FINANCE_SOURCE_ORDERS_BOUND',x.orders.id);p.setProperty('FINANCE_SOURCE_COSTS_BOUND',x.costs.id);console.log('PASS: read-only production Orders and Purchase Costs sources bound. No source rows changed.');}
function finVariant(v){return Array.isArray(v)&&v.length===5&&finText(v[0],80)&&v[0].length>0&&finText(v[1],120)&&finText(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&['piece','meter','kg','litre','box'].includes(v[4]);}
function finClean(v,max){return String(v==null?'':v).slice(0,max).replace(/^'(?=[=+\-@])/,'');}
function finRawVariants(o,s){
 const n=s.getLastRow()-1;if(n<1||n>10000)finFail('SOURCE_SCHEMA');
 const rows=s.getRange(2,1,n,3).getValues(),matches=[];
 rows.forEach((r,i)=>{if(r[0]===o.id||r[2]===o.reference)matches.push({r,i});});
 if(matches.length!==1||matches[0].r[0]!==o.id||matches[0].r[2]!==o.reference)finFail('SOURCE_SCHEMA');
 let items;try{items=JSON.parse(String(s.getRange(matches[0].i+2,19,1,1).getValues()[0][0]));}catch{finFail('SOURCE_SCHEMA');}
 if(!Array.isArray(items)||items.length!==o.lines.length)finFail('SOURCE_SCHEMA');
 let audit;try{audit=veServiceAudit(items,o.itemsPaise,o.deliveryPaise,'pickup');}catch{finFail('SOURCE_SCHEMA');}
 return items.map((i,j)=>{
  const l=o.lines[j];
  if(!i||finClean(i.name||i.productId,180)!==l.name||finClean(i.brand,120)!==l.brand||finClean(i.size,120)!==l.size||finClean(i.unit,20)!==l.unit||i.quantity!==l.quantity)finFail('FINGERPRINT');
  if(audit&&i.kind==='service'){if(l.kind!=='service'||l.serviceId!==i.serviceId||l.unitPricePaise!==i.unitPricePaise||l.amountPaise!==i.amountPaise)finFail('FINGERPRINT');return null;}
  if(l.kind==='service')finFail('FINGERPRINT');
  const v=[i.productId,i.brand,i.size,i.occurrence,i.unit];
  return finVariant(v)?v:null;
 });
}
function finRateHistory(s){
 const n=s.getLastRow()-1;if(n<0||n>20000)finFail('SOURCE_SCHEMA');
 const rows=n?s.getRange(2,1,n,5).getValues():[],latest=new Map(),history=new Map(),requests=new Set();
 for(const r of rows){
  let v;try{v=JSON.parse(r[1]);}catch{finFail('SOURCE_SCHEMA');}
  const k=JSON.stringify(v),cost=r[3]===''?null:r[3],at=new Date(r[2]),prev=latest.get(k);
  if(!finToken(r[0])||requests.has(r[0])||!finVariant(v)||!(cost===null||finAmount(cost))||!Number.isFinite(at.getTime())||r[4]!==((prev?.revision||0)+1)||r[4]>20000||(prev&&at.toISOString()<prev.at))finFail('SOURCE_SCHEMA');
  const e={at:at.toISOString(),revision:r[4],unitCost:cost};requests.add(r[0]);latest.set(k,e);const list=history.get(k)||[];list.push(e);history.set(k,list);
 }
 return history;
}
function finRateAt(history,k,cutoff){const list=history.get(k)||[];let lo=0,hi=list.length;while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].at<=cutoff)lo=mid+1;else hi=mid;}return lo?list[lo-1]:null;}
function finRates(s,cutoff){const h=finRateHistory(s),r=new Map();for(const k of h.keys()){const e=finRateAt(h,k,cutoff);if(e)r.set(k,e);}return r;}
function finEstimate(o,prepared){
 const sources=prepared?null:finSources(),variants=prepared?prepared.variants:finRawVariants(o,sources.orders.s),history=prepared?prepared.history:finRateHistory(sources.costs.s);
 const provenance=variants.map((v,i)=>{
  if(o.lines[i].kind==='service')return {variant:null,rate:null,status:'SERVICE_COST_UNRECORDED'};
  if(!v)return {variant:null,rate:null,status:'IDENTITY_UNAVAILABLE'};
  const r=finRateAt(history,JSON.stringify(v),o.completedAt);if(!r)return {variant:v,rate:null,status:'NO_HISTORICAL_RATE'};
  if(r.unitCost===null)return {variant:v,rate:r,status:'RATE_CLEARED'};
  if(!finAmount(r.unitCost*o.lines[i].quantity))return {variant:v,rate:r,status:'COST_LIMIT'};
  return {variant:v,rate:r,status:'ESTIMATED'};
 });
 return {costs:provenance.map((p,i)=>p.status==='ESTIMATED'?p.rate.unitCost*o.lines[i].quantity:null),evidence:'Recorded Purchase Cost rates as of order completion',reason:'Automatic historical rate estimate; not actual inventory-lot COGS',kind:'ESTIMATED',provenance};
}
function finEstimateProof(x,o){
 if(!Array.isArray(x.provenance)||x.provenance.length!==o.lines.length)return false;
 return x.provenance.every((p,i)=>{
  if(!finExact(p,['variant','rate','status'])||!['SERVICE_COST_UNRECORDED','IDENTITY_UNAVAILABLE','NO_HISTORICAL_RATE','RATE_CLEARED','COST_LIMIT','ESTIMATED'].includes(p.status))return false;
  if(o.lines[i].kind==='service')return p.status==='SERVICE_COST_UNRECORDED'&&p.variant===null&&p.rate===null&&x.costs[i]===null;
  if(p.status==='SERVICE_COST_UNRECORDED')return false;
  if(p.status==='IDENTITY_UNAVAILABLE')return p.variant===null&&p.rate===null&&x.costs[i]===null;
  if(!finVariant(p.variant)||p.variant[1]!==o.lines[i].brand||p.variant[2]!==o.lines[i].size||p.variant[4]!==o.lines[i].unit)return false;
  if(p.status==='NO_HISTORICAL_RATE')return p.rate===null&&x.costs[i]===null;
  const r=p.rate;if(!finExact(r,['at','revision','unitCost'])||!finIso(r.at)||r.at>o.completedAt||!Number.isInteger(r.revision)||r.revision<1||r.revision>20000||!(r.unitCost===null||finAmount(r.unitCost)))return false;
  if(p.status==='RATE_CLEARED')return r.unitCost===null&&x.costs[i]===null;
  if(r.unitCost===null)return false;
  const total=r.unitCost*o.lines[i].quantity;
  return p.status==='ESTIMATED'?finAmount(total)&&x.costs[i]===total:!finAmount(total)&&x.costs[i]===null;
 });
}

// Isolated scheduled capture. No source sheet writes, no order status changes.
// Enabled ONLY by owner in this new standalone finance project.
const F_ACTIVITY_HEADERS=['Private estimate no.','Public reference','Revision','Changed at (IST)','Status','Confirmed items (paise)','Delivery fee (paise)','Final amount (paise)','Internal note'];
function finActivity(source){
 const s=source.book.getSheetByName('Order Activity');
 if(!s||s.getLastRow()<1||JSON.stringify(s.getRange(1,1,1,9).getValues()[0])!==JSON.stringify(F_ACTIVITY_HEADERS))finFail('SOURCE_SCHEMA');
 return s;
}
function finCompleted(s,activity,includeAll=false){
 const n=s.getLastRow()-1,m=activity.getLastRow()-1;
 if(n<0||n>10000||m<0||m>50000)finFail('SOURCE_SCHEMA');
 // Only order identifiers, registration date, fulfilment and status are needed. No buyer/contact fields.
 const rows=n?s.getRange(2,1,n,4).getValues():[],methods=n?s.getRange(2,8,n,1).getValues():[],statuses=n?s.getRange(2,18,n,1).getValues():[];
 const map=new Map(),refs=new Set(),states=new Map();
 for(let i=0;i<n;i++){
  const r=rows[i],method=methods[i][0],at=new Date(r[3]);
  if(!finIdentity({id:r[0],reference:r[2]})||!Number.isSafeInteger(r[1])||r[1]<1||r[0]!=='VE-'+String(r[1]).padStart(6,'0')||refs.has(r[2])||map.has(r[0])||!Number.isFinite(at.getTime())||!['pickup','delivery'].includes(method)||statuses[i][0]!=='UNCONFIRMED')finFail('SOURCE_SCHEMA');
  map.set(r[0],{id:r[0],reference:r[2],row:i+2,registeredAt:at.toISOString(),method});refs.add(r[2]);
 }
 for(const r of m?activity.getRange(2,1,m,8).getValues():[]){
  const o=map.get(r[0]),old=states.get(r[0])||{revision:0,status:'UNCONFIRMED',at:o?.registeredAt,items:null,delivery:null,total:null},at=new Date(r[3]),status=r[4],items=r[5]===''?null:r[5],delivery=r[6]===''?null:r[6],total=r[7]===''?null:r[7];
  const allowed=old.status==='UNCONFIRMED'?['CONFIRMED','CANCELLED']:old.status==='CONFIRMED'?[o?.method==='pickup'?'READY':'OUT_FOR_DELIVERY','CANCELLED']:['READY','OUT_FOR_DELIVERY'].includes(old.status)?['COMPLETED','CANCELLED']:[];
  if(!o||o.reference!==r[1]||r[2]!==old.revision+1||!Number.isFinite(at.getTime())||at.toISOString()<old.at||at.getTime()>Date.now()||!allowed.includes(status))finFail('SOURCE_SCHEMA');
  if(status==='CONFIRMED'){if(!finAmount(items)||!finAmount(delivery)||!finAmount(total)||items+delivery!==total||o.method==='pickup'&&delivery!==0)finFail('SOURCE_SCHEMA');}
  else if(items!==old.items||delivery!==old.delivery||total!==old.total)finFail('SOURCE_SCHEMA');
  states.set(o.id,{revision:r[2],status,at:at.toISOString(),items,delivery,total});
 }
 return [...map.values()].filter(o=>includeAll||states.get(o.id)?.status==='COMPLETED').map(o=>({...o,state:states.get(o.id)||{status:'UNCONFIRMED',items:null,delivery:null,total:null}}));
}
function finBackgroundOrder(source,s){
 let items;try{items=JSON.parse(String(s.getRange(source.row,19,1,1).getValues()[0][0]));}catch{finFail('SOURCE_SCHEMA');}
 if(!Array.isArray(items)||!items.length||items.length>100)finFail('SOURCE_SCHEMA');
 let audit;try{audit=veServiceAudit(items,source.state.items,source.state.delivery,source.method);}catch{finFail('SOURCE_SCHEMA');}
 const lines=items.map(i=>{if(!i||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>9999)finFail('SOURCE_SCHEMA');return {name:finClean(i.name||i.productId,180),brand:finClean(i.brand,120),size:finClean(i.size,120),unit:finClean(i.unit,20),quantity:i.quantity,...(audit&&i.kind==='service'?{kind:'service',serviceId:i.serviceId,unitPricePaise:i.unitPricePaise,amountPaise:i.amountPaise}:{})};});
 const a={id:source.id,reference:source.reference,completedAt:source.state.at,itemsPaise:source.state.items,deliveryPaise:source.state.delivery,lines};
 const o=finOrder({...a,fingerprint:finHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(a),Utilities.Charset.UTF_8))});
 const variants=items.map((i,j)=>{const v=[i.productId,i.brand,i.size,i.occurrence,i.unit];return finVariant(v)&&v[1]===lines[j].brand&&v[2]===lines[j].size&&v[4]===lines[j].unit?v:null;});
 return {o,variants};
}
function financeAutoCaptureTick(){
 if(finProp('FINANCE_AUTO_ENABLED')!=='true')return {captured:0,disabled:true};
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return {captured:0,busy:true};
 try{
  const sources=finSources(),s=finBook(false).getSheetByName(FIN_TAB),a=finRead(s);
  const candidates=finCompleted(sources.orders.s,finActivity(sources.orders)).filter(o=>!a.orders.has(o.id)).sort((a,b)=>Number(a.id.slice(3))-Number(b.id.slice(3)));
  if(!candidates.length)return {captured:0,remaining:0};
  const history=finRateHistory(sources.costs.s),cursor=finProp('FINANCE_AUTO_CURSOR'),index=candidates.findIndex(o=>Number(o.id.slice(3))>Number(cursor.slice(3))),start=index<0?0:index,batch=candidates.slice(start,start+5);let captured=0,skipped=0;
  for(const source of batch){
   if(a.n>=FIN_LIMIT)break;
   try{
    const {o,variants}=finBackgroundOrder(source,sources.orders.s);
    const x=finEvidence(finEstimate(o,{variants,history}),o);
    const requestId=finHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,'FINANCE-AUTO:'+o.fingerprint,Utilities.Charset.UTF_8)).slice(0,32);
    finAppend(s,a,o,x,0,requestId);captured++;
   }catch(e){if(!['SOURCE_SCHEMA','BAD_REQUEST','FINGERPRINT'].includes(e?.code))throw e;skipped++;}
   PropertiesService.getScriptProperties().setProperty('FINANCE_AUTO_CURSOR',source.id);
  }
  console.log('Financial auto capture: '+captured+' saved, '+skipped+' need source review.');
  return {captured,skipped,remaining:candidates.length-captured};
 }finally{lock.releaseLock();}
}
function installFinanceAutoCapture(){
 if(finProp('FINANCE_AUTO_ENABLED')!=='true')finFail('AUTO_DISABLED');
 const sources=finSources();finActivity(sources.orders);finRead(finBook(false).getSheetByName(FIN_TAB));
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))finFail('BUSY');
 try{const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='financeAutoCaptureTick');if(triggers.length>1)finFail('DUPLICATE_TRIGGER');if(!triggers.length)ScriptApp.newTrigger('financeAutoCaptureTick').timeBased().everyMinutes(15).create();console.log('PASS: isolated financial auto capture installed.');}finally{lock.releaseLock();}
}
function stopFinanceAutoCapture(){PropertiesService.getScriptProperties().setProperty('FINANCE_AUTO_ENABLED','false');for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='financeAutoCaptureTick')ScriptApp.deleteTrigger(t);}


// Read-only payment ledger validation for financial overview (same event rules as PaymentRegister).
const FIN_REPORT_PAY_BOOK='Vishwakarma Enterprises – Private Payments',FIN_REPORT_PAY_TAB='Payment History',FIN_REPORT_PAY_HEADERS=['Request ID','Private estimate no.','Public reference','Recorded at (UTC)','Event','Amount (paise)','Signed change (paise)','Method','Revision','Reversed entry ID','Reason (JSON text)','Confirmed total (paise)'],FIN_REPORT_PAY_LIMIT=20000,FIN_REPORT_PAY_MAX=100000000000;
const FIN_REPORT_PAY_METHODS=['CASH','UPI','BANK','OTHER'],FIN_REPORT_PAY_STATES=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
function finPayFail(code){const e=new Error(code);e.code=code;throw e;}
function finPayExact(v,ks){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(v,k));}
function finPayId(v){return typeof v==='string'&&/^VE-\d{6,14}$/.test(v);}
function finPayRef(v){return typeof v==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(v);}
function finPayIdentity(v){return finPayId(v?.id)&&finPayRef(v?.reference);}
function finPayToken(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function finPayMoney(v){return Number.isSafeInteger(v)&&v>=0&&v<=FIN_REPORT_PAY_MAX;}
function finPayRev(v){return Number.isInteger(v)&&v>=0&&v<=200;}
function finPayNote(v){return typeof v==='string'&&v.length<=200&&!/[\x00-\x1f\x7f]/.test(v);}
function finPayKey(o){return o.id+'|'+o.reference;}
function finPayHeader(s){return s&&s.getLastRow()>=1&&JSON.stringify(s.getRange(1,1,1,FIN_REPORT_PAY_HEADERS.length).getValues()[0])===JSON.stringify(FIN_REPORT_PAY_HEADERS);}
function finPayBlank(o){return {id:o.id,reference:o.reference,revision:0,net:0,total:null,events:[],byId:new Map(),voided:new Set()};}
function finPayApplyEvent(a,e,total){
 if(!finPayMoney(total)||a.total!==null&&a.total!==total||!finPayRev(e.revision)||e.revision!==a.revision+1||!finPayMoney(e.amount)||e.amount<1||!FIN_REPORT_PAY_METHODS.includes(e.method)||!finPayNote(e.note)||!Number.isSafeInteger(e.delta)||!['RECEIPT','REFUND','VOID'].includes(e.kind)||!finPayToken(e.eventId)||a.byId.has(e.eventId)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||new Date(e.at).toISOString()!==e.at||a.events.length&&e.at<a.events[a.events.length-1].at)finPayFail('SCHEMA');
 if(e.kind==='RECEIPT'){if(e.delta!==e.amount||e.target!=='')finPayFail('SCHEMA');}
 if(e.kind==='REFUND'){if(e.delta!==-e.amount||e.target!==''||!e.note.trim())finPayFail('SCHEMA');}
 if(e.kind==='VOID'){const original=a.byId.get(e.target);if(!original||original.kind==='VOID'||a.voided.has(e.target)||e.delta!==-original.delta||e.amount!==original.amount||e.method!==original.method||!e.note.trim())finPayFail('SCHEMA');a.voided.add(e.target);}
 const net=a.net+e.delta;if(!finPayMoney(net)||net>total)finPayFail('SCHEMA');
 a.net=net;a.total=total;a.revision=e.revision;a.events.push(e);a.byId.set(e.eventId,e);
}
function finPayRead(s){if(!finPayHeader(s))finPayFail('SCHEMA');const n=s.getLastRow()-1;if(n>FIN_REPORT_PAY_LIMIT)finPayFail('CAPACITY');const all=new Map(),requests=new Map();for(const r of n?s.getRange(2,1,n,FIN_REPORT_PAY_HEADERS.length).getValues():[]){let note;try{note=JSON.parse(r[10]);}catch{finPayFail('SCHEMA');}const data={revision:r[8],kind:r[4],amount:r[5],delta:r[6],method:r[7],target:r[9],note,total:r[11]};const o={id:r[1],reference:r[2]},k=finPayKey(o);if(!finPayIdentity(o)||!finPayToken(r[0])||requests.has(r[0])||!finPayExact(data,['revision','kind','amount','delta','method','target','note','total']))finPayFail('SCHEMA');let at;try{at=new Date(r[3]).toISOString();}catch{finPayFail('SCHEMA');}const e={eventId:r[0],revision:data.revision,kind:data.kind,amount:data.amount,delta:data.delta,method:data.method,target:data.target,note:data.note,at};const a=all.get(k)||finPayBlank(o);finPayApplyEvent(a,e,data.total);all.set(k,a);requests.set(r[0],{k,e});}return {n,all,requests};}
function setupFinancePaymentSource(){
 finBook(false);const x=finSources(),id=finProp('FINANCE_SOURCE_PAYMENTS_ID');
 if(id===x.orders.id||id===x.costs.id)finFail('SOURCES_NOT_CONFIGURED');
 const p=finSource('PAYMENTS',FIN_REPORT_PAY_BOOK,FIN_REPORT_PAY_TAB,FIN_REPORT_PAY_HEADERS,true);finPayRead(p.s);
 PropertiesService.getScriptProperties().setProperty('FINANCE_SOURCE_PAYMENTS_BOUND',id);
 console.log('PASS: read-only Payments source bound. No payment rows changed.');
}
function finReportDay(at){return new Date(new Date(at).getTime()+19800000).toISOString().slice(0,10);}
function finReportDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='2000-01-01'&&v<='2099-12-31'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function finOverviewRequest(p){return finExact(p,['action','from','to'])&&p.action==='overview'&&finReportDate(p.from)&&finReportDate(p.to)&&p.from<=p.to&&p.to<=finReportDay(new Date())&&Date.parse(p.to)-Date.parse(p.from)<=365*86400000;}
function finOverview(p,a){
 const sources=finSources(),orders=finCompleted(sources.orders.s,finActivity(sources.orders),true),inside=at=>{const d=finReportDay(at);return d>=p.from&&d<=p.to;};
 const f={orders:0,items:0,covered:0,estimated:0,verified:0,missing:0,coveredRevenue:0,coveredCost:0,estimatedCost:0,verifiedCost:0,estimatedRevenue:0,verifiedRevenue:0,coveredGross:0,drift:0};
 for(const o of orders){if(o.state.status!=='COMPLETED'||!inside(o.state.at))continue;f.orders++;f.items+=o.state.items;
  const r=a.orders.get(o.id)?.at(-1),snap=a.snapshots.get(o.id);
  if(!r){f.missing++;continue;}
  if(!snap||snap.reference!==o.reference||snap.completedAt!==o.state.at||snap.itemsPaise!==o.state.items||snap.deliveryPaise!==o.state.delivery){f.missing++;f.drift++;continue;}
  if(r.costs.some(v=>v===null)){f.missing++;continue;}
  const cost=r.costs.reduce((n,v)=>n+v,0);f.covered++;f.coveredRevenue+=o.state.items;f.coveredCost+=cost;
  if(r.kind==='ESTIMATED'){f.estimated++;f.estimatedCost+=cost;f.estimatedRevenue+=o.state.items;}else{f.verified++;f.verifiedCost+=cost;f.verifiedRevenue+=o.state.items;}
 }
 f.coveredGross=f.coveredRevenue-f.coveredCost;
 let payments=null,paymentStatus='NOT_CONFIGURED';
 if(finProp('FINANCE_SOURCE_PAYMENTS_BOUND')){
  try{
   const id=finProp('FINANCE_SOURCE_PAYMENTS_ID');if(id===sources.orders.id||id===sources.costs.id)finFail('SOURCES_NOT_CONFIGURED');
   const src=finSource('PAYMENTS',FIN_REPORT_PAY_BOOK,FIN_REPORT_PAY_TAB,FIN_REPORT_PAY_HEADERS,false),ledger=finPayRead(src.s),byKey=new Map(orders.map(o=>[o.id+'|'+o.reference,o]));
   const b={allNet:0,periodNet:0,periodReceipts:0,periodRefunds:0,periodCorrections:0,outstanding:0,refundDue:0,confirmedTotal:0,confirmedNet:0};
   for(const [key,e] of ledger.all){const o=byKey.get(key);if(!o||o.state.total!==e.total)finFail('SOURCE_SCHEMA');b.allNet+=e.net;for(const evt of e.events)if(inside(evt.at)){b.periodNet+=evt.delta;if(evt.kind==='RECEIPT')b.periodReceipts+=evt.amount;else if(evt.kind==='REFUND')b.periodRefunds+=evt.amount;else b.periodCorrections+=evt.delta;}}
   for(const o of orders){const e=ledger.all.get(o.id+'|'+o.reference),net=e?.net||0;if(o.state.status==='CANCELLED'){b.refundDue+=net;continue;}if(o.state.total===null)continue;b.confirmedTotal+=o.state.total;b.confirmedNet+=net;b.outstanding+=o.state.total-net;}
   payments=b;paymentStatus='READY';
  }catch{paymentStatus='UNAVAILABLE';}
 }
 return {overview:{from:p.from,to:p.to,finance:f,payments,paymentStatus}};
}
