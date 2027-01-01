import {deliveryDefaults,validateDeliverySettings,validDeliveryLocation,formattedDeliveryLocation,authoritativeDeliveryQuote,validDeliveryQuote} from './delivery-pricing.js';
import {estimateRecord,priceRow,estimateTotals,normalizeMobile,contactIssues} from './estimate-model.js';
import {normalizeCode,evaluateOffers} from './offer-model.js';
// Shared with the Google Apps Script build. No browser, Sheet, or network API.
export const REGISTER_VERSION=1;
export const REGISTER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
export const REG_LIMITS={items:100,body:65000,perPhoneFiveMinutes:3,perPhoneHour:8,perPhoneDay:20,globalFiveMinutes:30,perDay:300};
export function registerError(code){const e=new Error(code);e.code=code;return e;}
const plainObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
const boundedText=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const isPaise=v=>v===null||Number.isSafeInteger(v)&&v>=0;
const dateISO=v=>typeof v==='string'&&v.length<=30&&Number.isFinite(Date.parse(v));
export function cleanRegistration(payload,{walkIn=false}={}) {
  if(!plainObject(payload)||!([REGISTER_VERSION,2,3].includes(payload.version)||walkIn===true&&payload.version===4)||typeof payload.requestId!=='string'||!/^[a-f0-9]{32}$/.test(payload.requestId))throw registerError('BAD_REQUEST');
  const e=payload.estimate,c=payload.contact;
  if(!plainObject(e)||e.schemaVersion!==2||typeof e.reference!=='string'||!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(e.reference)||
      !dateISO(e.createdAt)||!Array.isArray(e.items)||!e.items.length||e.items.length>REG_LIMITS.items||
      !plainObject(e.delivery)||!['pickup','delivery'].includes(e.delivery.method)||!plainObject(c)||
      !boundedText(c.name,72)||!boundedText(c.mobile,24)||!boundedText(c.address,280)||!boundedText(c.note,180)||
      !isPaise(e.knownSubtotalPaise)||!isPaise(e.discountPaise)||!isPaise(e.netItemsPaise)||
      !Number.isSafeInteger(e.unpricedItems)||e.unpricedItems<0||e.unpricedItems>e.items.length)throw registerError('BAD_REQUEST');
  if(payload.version===2&&(e.delivery.method!=='pickup'||!c.address.trim()))throw registerError('BAD_REQUEST');
  if(payload.version===3&&(e.delivery.method!=='delivery'||!validDeliveryLocation(payload.deliveryLocation)||c.address!==formattedDeliveryLocation(payload.deliveryLocation)||!isPaise(e.delivery.feePaise)))throw registerError('BAD_REQUEST');
  const contact={name:c.name.trim(),mobile:normalizeMobile(c.mobile),address:e.delivery.method==='delivery'||payload.version===2?c.address.trim():'',note:c.note.trim(),method:e.delivery.method};
  if(payload.version===4){
    if(walkIn!==true||e.delivery.method!=='pickup'||e.delivery.feePaise!==0||c.name!==''||c.mobile!==''||c.address!==''||payload.deliveryLocation!==undefined)throw registerError('BAD_CONTACT');
    contact.mobile='';
  }else if(contactIssues(contact).length)throw registerError('BAD_CONTACT');
  const keys=new Set();
  const items=e.items.map(r=>{
    if(!plainObject(r)||!boundedText(r.productId,80)||!r.productId||!boundedText(r.brand,120)||!boundedText(r.size,120)||
      !Number.isInteger(r.occurrence)||r.occurrence<0||r.occurrence>100||!['piece','meter','kg','litre','box'].includes(r.unit)||
      !Number.isInteger(r.quantity)||r.quantity<1||r.quantity>9999||!isPaise(r.unitMrpPaise)||!isPaise(r.amountPaise))throw registerError('BAD_REQUEST');
    const key=JSON.stringify([r.productId,r.brand,r.size,r.occurrence,r.unit]);
    if(keys.has(key))throw registerError('BAD_REQUEST');
    keys.add(key);
    return {productId:r.productId,brand:r.brand,size:r.size,occurrence:r.occurrence,unit:r.unit,quantity:r.quantity,unitMrpPaise:r.unitMrpPaise,amountPaise:r.amountPaise};
  });
  const requestedCode=payload.requestedCode===''?'':normalizeCode(payload.requestedCode);
  if(payload.requestedCode!==requestedCode)throw registerError('BAD_REQUEST');
  const offer=e.offer===null?null:plainObject(e.offer)&&boundedText(e.offer.id,24)&&['automatic','code'].includes(e.offer.mode)&&
    (e.offer.code===null||boundedText(e.offer.code,24))&&['percent','fixed'].includes(e.offer.kind)&&Number.isSafeInteger(e.offer.value)&&e.offer.value>0?
    {id:e.offer.id,mode:e.offer.mode,code:e.offer.code,kind:e.offer.kind,value:e.offer.value}:undefined;
  if(offer===undefined)throw registerError('BAD_REQUEST');
  return {version:payload.version,requestId:payload.requestId,estimate:{schemaVersion:2,reference:e.reference,createdAt:new Date(e.createdAt).toISOString(),currency:'INR',
    items,knownSubtotalPaise:e.knownSubtotalPaise,unpricedItems:e.unpricedItems,discountPaise:e.discountPaise,netItemsPaise:e.netItemsPaise,offer,
    delivery:{method:e.delivery.method,feePaise:e.delivery.method==='pickup'?0:payload.version===3?e.delivery.feePaise:null},status:'unconfirmed'},contact,requestedCode,...(payload.version===3?{deliveryLocation:{village:payload.deliveryLocation.village,pin:payload.deliveryLocation.pin,address:payload.deliveryLocation.address}}:{})};
}
export function verifyRegistration(request,catalogue,rules,now=Date.now(),deliverySettings=deliveryDefaults(),globalMinPaise=0){
  const e=request.estimate;
  const rows=e.items.map(r=>priceRow({id:r.productId,brand:r.brand,size:r.size,occurrence:r.occurrence,unit:r.unit,qty:r.quantity,price:r.unitMrpPaise===null?0:r.unitMrpPaise/100},catalogue,true));
  const summary=estimateTotals(rows);
  if(summary.blocked||summary.changed||summary.overflow)throw registerError('PRICE_CHANGED');
  const offer=evaluateOffers(rules,request.requestedCode,summary,true,now);
  const verified=estimateRecord({number:e.reference,createdAt:e.createdAt},rows,e.delivery.method,offer);
  if(e.delivery.method==='delivery'){
    let settings;try{settings=validateDeliverySettings(deliverySettings)}catch{throw registerError('DATA_UNAVAILABLE')}
    if(settings.enabled&&request.version!==3||!settings.enabled&&request.version===3)throw registerError('DELIVERY_CHANGED');
    if(request.version===3){
      const q=authoritativeDeliveryQuote(settings,request.deliveryLocation,verified.netItemsPaise,verified.unpricedItems,globalMinPaise);
      if(!validDeliveryQuote(q))throw registerError(q.code);
      if(q.feePaise!==e.delivery.feePaise)throw registerError('DELIVERY_CHANGED');
      verified.delivery.feePaise=q.feePaise;
    }
  }
  if(JSON.stringify(verified)!==JSON.stringify(e))throw registerError('PRICE_CHANGED');
  // Product description is for the private register only and taken from the catalogue.
  const displayItems=verified.items.map((r,i)=>({...r,name:rows[i].name?.en||rows[i].name?.hi||String(rows[i].name||r.productId)}));
  return {...request,estimate:verified,displayItems};
}
export function privateNumber(sequence){
  if(!Number.isSafeInteger(sequence)||sequence<1)throw registerError('REGISTER_UNAVAILABLE');
  return 'VE-'+String(sequence).padStart(6,'0');
}
// Store interface: a single locked transaction, read rows and append one row.
// The persisted rows themselves are the sequence source; no separate counter
// can get ahead of a failed append. Never delete register rows.
export function registerDecision(rows,request,keyHash,payloadHash,now,highWater=0){
  const existing=rows.find(r=>r[19]===keyHash);
  if(existing){
    if(existing[20]!==payloadHash||existing[2]!==request.estimate.reference)throw registerError('REQUEST_CONFLICT');
    return {existing:true};
  }
  if(rows.some(r=>r[2]===request.estimate.reference))throw registerError('REFERENCE_CONFLICT');
  if(rows.some(r=>!Number.isSafeInteger(r[1])||r[1]<1||r[0]!==privateNumber(r[1])))throw registerError('REGISTER_UNAVAILABLE');
  const seqs=new Set(rows.map(r=>r[1]));
  if(seqs.size!==rows.length)throw registerError('REGISTER_UNAVAILABLE');
  const refSet=new Set(rows.map(r=>r[2]));
  if(refSet.size!==rows.length)throw registerError('REGISTER_UNAVAILABLE');
  const hour=now-3600000;
  const day=new Date(now+19800000).toISOString().slice(0,10);
  const matchPhone=String(request.contact.mobile);
  const recent=rows.filter(r=>Date.parse(r[3])>=hour&&String(r[6]).replace(/^'/,'')===matchPhone);
  const today=rows.filter(r=>{const n=Date.parse(r[3]);return Number.isFinite(n)&&new Date(n+19800000).toISOString().slice(0,10)===day;});
  const fiveMinutes=now-300000;
  const burst=rows.filter(r=>Date.parse(r[3])>fiveMinutes);
  const samePhone=r=>String(r[6]).replace(/^'/,'')===matchPhone;
  if((request.version!==4&&(burst.filter(samePhone).length>=REG_LIMITS.perPhoneFiveMinutes||
     recent.length>=REG_LIMITS.perPhoneHour||
     today.filter(samePhone).length>=REG_LIMITS.perPhoneDay))||
     burst.length>=REG_LIMITS.globalFiveMinutes||
     today.length>=REG_LIMITS.perDay)throw registerError('RATE_LIMIT');
  if(!Number.isSafeInteger(highWater)||highWater<0)throw registerError('REGISTER_UNAVAILABLE');
  const sequence=rows.reduce((max,r)=>Math.max(max,r[1]),highWater)+1;
  return {existing:false,sequence};
}
export function safeCell(value){
  // Prefix all user-controlled text with an apostrophe: a literal in Sheets,
  // also protects spreadsheet formula-leading = + - @ and whitespace.
  return typeof value==='string'&&value!==''?"'"+value:'';
}
export function makeRegisterRow(request,sequence,keyHash,payloadHash,now){
  const e=request.estimate,c=request.contact;
  const rupees=n=>n===null?'':n/100;
  const final=e.delivery.feePaise!==null&&!e.unpricedItems?rupees(e.netItemsPaise+e.delivery.feePaise):'Pending confirmation';
  return [privateNumber(sequence),sequence,e.reference,new Date(now),new Date(e.createdAt),safeCell(request.version===4?'Walk-in Customer':c.name),safeCell(c.mobile),
    c.method,safeCell(c.address),safeCell(c.note),rupees(e.knownSubtotalPaise),e.unpricedItems,rupees(e.discountPaise),rupees(e.netItemsPaise),
    e.delivery.feePaise===null?'Pending confirmation':rupees(e.delivery.feePaise),final,e.offer?.code||e.offer?.id||'','UNCONFIRMED',
    JSON.stringify(request.displayItems||e.items),keyHash,payloadHash];
}
export function publicAck(request){
  return {ok:true,version:REGISTER_VERSION,status:'registered',reference:request.estimate.reference,requestId:request.requestId,...(request.version===2?{pickupAddressSaved:true}:request.version===3?{deliveryPricingSaved:true}:request.version===4?{walkInSaved:true}:{})};
}

