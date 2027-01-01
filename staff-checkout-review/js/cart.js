import {refreshCatalogueSnapshot,getStoreControls,storeOrderIssue} from './product-repository.js?v=phase11a4';

import {ensureReference, readReference, referenceKey, renewReference} from './estimate-reference.js?v=20261217-13';
import {priceRow,estimateTotals,estimateRecord,normalizeMobile,contactIssues} from './estimate-model.js?v=phase11a2';
import {normalizeCode,validateOffers,evaluateOffers} from './offer-model.js?v=20261217-11';
import {validateOfferDisplay,publicCouponRules} from './offer-visibility.js?v=20261217-4';
import {demoList,demoProducts,demoOffers,createDemoStorage} from './offer-demo-review.js';
import {REGISTER_ENDPOINT,isProductionRegisterPage} from './register-config.js?v=20261217-17';
import {validRegisterEndpoint,requestId,matchingAck,sendRegistration,demoRegistration,digest} from './register-client.js?v=phase12a3b';
import {trackingEnabled} from './tracking-config.js';
import {createTrackingStore,createTransport,trackingLink,savedListLink,finishTrackingBeforeWhatsApp} from './tracking-client.js';
import {illustration, storefront} from './bill-art.js?v=20261217-3';
import {normalizePin,deliveryAddress,deliveryFieldIssues,clearInactiveAddress,registrationVersion,legacyExactDelivery} from './delivery-contact.js?v=phase12pickup';
import {deliveryDefaults,validateDeliverySettings,authoritativeDeliveryQuote,validDeliveryQuote} from './delivery-pricing.js?v=phase12a3b';
import {createStaffMode,staffPageAllowed,STAFF_CODE} from './staff-price-mode.js?v=24e1';
import {createInlineStaffHandoff} from '../../staff-checkout-inline.mjs';
const createStaffHandoff=()=>createInlineStaffHandoff({transport:async b=>{
  if(b.action==='unlock')return b.code==='STAFF-23456789'?{ok:true,grant:'a'.repeat(64),expiresAt:Date.now()+600000,paymentAvailable:true,walkInAvailable:true}:{ok:false,code:'CODE'};
  if(b.action==='submit'){
    const sampleCatalogue=catalogue.map(p=>({...p,sizes:p.sizes.map((s,i)=>{const occurrence=p.sizes.slice(0,i).filter(x=>x.name===s.name).length;const v=b.overrides.find(x=>x.productId===p.id&&x.brand===p.brand&&x.size===s.name&&x.occurrence===occurrence&&x.unit===p.unit);return v?{...s,mrp:v.sellingPaise/100}:s;})}));
    const ack=await demoRegistration(b.request,sampleCatalogue,rules,deliverySettings,(storeControls?.minDelivery??0)*100,b.walkInPayment);
    return {...ack,paymentTicket:'fictional-preview-only'};
  }
  if(b.action==='completeSale'){const total=saleTotal(),paid=b.payment.allocations.reduce((n,a)=>n+a.amount,0);return {ok:true,reference:estimate.number,totalPaise:total,paidPaise:paid,duePaise:total-paid};}
  return {ok:false,code:'BAD_REQUEST'};
}});
const $ = selector => document.querySelector(selector);
const query=new URLSearchParams(location.search);
const demo=true;
const staging=!demo&&!isProductionRegisterPage(location);
const staffAllowed=true; // sample only
const staff=createStaffMode(),handoff=staffAllowed?createStaffHandoff():null;
let unlocking=false,staffReference=null;
function lockStaff(){handoff?.close();staff.lock();staffReference=null;clearSale();}
function staffRecovery(){try{const a=JSON.parse(refStorage.getItem(attemptKey));return staffAllowed&&a?.reference===estimate?.number&&a?.staff===true;}catch{return false;}}
let trackingStore=null;

const trackingJobs=new Map();
const registerDemo=true;
const registryEnabled=registerDemo||!demo&&!staging&&REGISTER_ENDPOINT!=='';
let registration=null;
let orderInFlight=false;
const attemptKey='ve-register-attempt-v1';
const demoAdapter=demo?createDemoStorage(sessionStorage,referenceKey):null;
const {read,write,key}=demo?demoAdapter:window.veSlip;
const refStorage=demo?demoAdapter.storage:sessionStorage;
let rules=[],offerVerified=false,requestedCode='',displayedOffer='';
async function fetchRules(){return {rules:validateOfferDisplay(demoOffers,validateOffers),verified:true};}
let storeControls=null,deliverySettings=null;
async function fetchDeliverySettings(){
if(demo){const d=deliveryDefaults();if(true)return {...d,enabled:true,freeDeliveryEnabled:true,freeDeliveryMinPaise:500000,villages:[{id:'v-'+'a'.repeat(32),nameEn:'Fictional TEST village',nameHi:'काल्पनिक गाँव',pin:'123456',available:true,pricing:'fixed',feePaise:5000,minPaise:0}]};return d;}
return null;
}
function deliveryLocation(){return {village:details.village.trim(),pin:normalizePin(details.pin),address:details.address.trim()};}
function currentDeliveryQuote(info=totals()){
  if(!delivery())return {code:'PICKUP',feePaise:0};
  if(!deliverySettings)return {code:'DATA_UNAVAILABLE',feePaise:null};
  return authoritativeDeliveryQuote(deliverySettings,deliveryLocation(),info.offer.netPaise,info.missing,(storeControls?.minDelivery??0)*100);
}
function deliveryQuoteAllowed(info=totals()){return !delivery()||validDeliveryQuote(currentDeliveryQuote(info));}
function quotedEstimate(info,method=details.method){
  const record=estimateRecord(estimate,info.rows,method,info.offer);
  if(method==='delivery'&&deliverySettings?.enabled)record.delivery.feePaise=currentDeliveryQuote(info).feePaise;
  return record;
}
function feeCopy(q){return q.feePaise===null?t('दुकान से पुष्टि के बाद तय होगा।','To be confirmed by the shop.'):q.feePaise===0?t('मुफ्त डिलीवरी','Free delivery'):money(q.feePaise);}
function updateDeliveryFeeFeedback(){
  const el=$('#delivery-fee-feedback');if(!el)return;
  const q=currentDeliveryQuote();el.textContent=validDeliveryQuote(q)?feeCopy(q):q.code==='BAD_CONTACT'?t('गाँव, पिन और पता भरें।','Enter village, PIN and address.'):registerMessage(q.code);
}
const fetchCatalogue=async()=>({products:demoProducts(),controls:{schemaVersion:2,mrpMode:'inquire',orders:true,delivery:true,pickup:true,offers:true,install:false,tracking:false,announcement:false,announcementText:'',maxQuantity:9999,minDelivery:0}});
let list = [], catalogue = [], stage = 0, undo, estimate, busy = false;
let confirmingNew = false, loadSequence=0, catalogueVerified=false;
const sessionKey=demo?'ve-inline-review-form-v1':'ve-estimate-form-v1';
const details = {method:'pickup', name:'', mobile:'', village:'', pin:'', pickupAddress:'', address:'', note:''};
const lang = () => document.documentElement.lang;
const t = (hi,en) => lang() === 'en' ? en : hi;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = paise => '₹' + (paise/100).toLocaleString('en-IN',{minimumFractionDigits:paise%100===0?0:2,maximumFractionDigits:2});
const issueDate = () => new Date(estimate.createdAt).toLocaleDateString('en-IN',{
  day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Kolkata'
});
const paths = {
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  down:'M12 4v16m-7-7 7 7 7-7',
  print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  truck:'M3 17V5h11v12H8m6-9h4l3 5v4h-2M3 17h1m10 0h1M6 15a2 2 0 1 0 .01 0M17 15a2 2 0 1 0 .01 0',
  store:'M4 11v10h16V11M2 9l3-6h14l3 6q-2 5-5 1-2 4-5 0-3 4-5 0-3 4-5-1M9 21v-6h6v6',
  next:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7 7-7-7 7-7',
  chat:'M5 17 3 21l5-1a9 9 0 1 0-3-3M8 10h8M8 14h5',
  edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  copy:'M9 9h11v12H9zM15 9V3H3v12h6',
  check:'M4 12l5 5L20 6',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2',ticket:'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v3m0 2v2m0 2v3',phone:'M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4Q4 23 3 4Z'
};
const icon = k => '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const unit = k => ({piece:t('पीस','pc'),box:t('बॉक्स','box'),kg:t('किलो','kg'),litre:t('लीटर','L'),meter:t('मीटर','m')})[k] || t('पीस','pc');
const productName = n => n?.[lang()] || n?.en || n?.hi || (typeof n === 'string' ? n : '');
const delivery = () => details.method === 'delivery';
const methodLabel = () => delivery() ? t('घर पर डिलीवरी','Home delivery') : t('दुकान से प्राप्ति','Store pickup');

function priced(row) {
  const r=priceRow(row,catalogue,catalogueVerified);
  return {...staff.price(r,catalogueVerified),title:productName(r.name)||row.id};
}
function totals() {
  const rows=list.map(priced);
  const info=estimateTotals(rows);
  const label=!catalogueVerified?t('सेव किए दामों का जोड़','Saved-price subtotal'):
    info.missing || info.blocked?t('उपलब्ध दामों का जोड़','Priced items only'):(staff.active?t('सामान की कुल राशि','Items selling total'):t('सामान की कुल MRP','Items total MRP'));
  const total=info.overflow?t('दुकान से पूछें','Ask shop'):info.subtotalPaise>0?money(info.subtotalPaise):
    t('दुकान से पूछें','Ask shop');
  const offer=evaluateOffers(staff.active&&storeControls?.offers===false?[]:rules,requestedCode,info,catalogueVerified&&offerVerified);
  return {rows,...info,label,total,offer};
}
const quantityLimit=()=>storeControls?.maxQuantity??9999;
function methodIssue(method,info=totals()){if(!storeControls)return 'ORDER_UNAVAILABLE';return storeOrderIssue({...storeControls,orders:true,maxQuantity:9999},[],method,info.offer.netPaise);}
function orderIssue(info=totals()){const issue=storeOrderIssue(storeControls,info.rows.map(r=>({quantity:r.qty})),details.method,info.offer.netPaise);return issue||(!deliveryQuoteAllowed(info)?currentDeliveryQuote(info).code:'');}
function pendingExactAttempt(){return registryEnabled&&!!registration?.requestId&&registration.fingerprint===registrationFingerprint();}
const canProceed=info=>catalogueVerified&&!info.blocked&&!info.changed&&!info.overflow;
// Only an unchanged, previously attempted legacy delivery may resume without new fields.
function checkoutIssues(allowLegacy=false){
  const base=walkInSale()?[]:contactIssues(details);
  if(allowLegacy&&legacyExactDelivery(details,registration,registrationFingerprint()))return base;
  return [...new Set([...base.filter(k=>k!=='address'),...deliveryFieldIssues(details),...base.filter(k=>k==='address')])];
}
const canIssue=()=>list.length>0&&stage===2&&checkoutIssues(true).length===0&&deliveryQuoteAllowed(totals())&&canProceed(totals());
const clearDetails=()=>{lockStaff();requestedCode='';registration=null;Object.assign(details,{method:'pickup',name:'',mobile:'',village:'',pin:'',pickupAddress:'',address:'',note:''});};
function rememberSession() {
  try {
    if(!estimate || !list.length){sessionStorage.removeItem(sessionKey);return;}
    sessionStorage.setItem(sessionKey,JSON.stringify({reference:estimate.number,
      staffMode:staff.active,list:JSON.stringify(list),stage,details:{...details},requestedCode,offerFingerprint:displayedOffer,registration:staff.active?null:registration}));
  } catch {} // Private-mode browsers can still use the saved shopping list.
}
function restoreSession() {
  try {
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if(saved?.reference!==estimate?.number){clearDetails();return;}
    requestedCode=normalizeCode(saved.requestedCode);
    registration=registryEnabled&&!saved.staffMode&&!staffRecovery()&&saved.registration&&typeof saved.registration==='object'?saved.registration:null;
    const d=saved.details;
    if(d&&typeof d==='object'){
      details.method=d.method==='delivery'?'delivery':'pickup';
      for(const [key,limit] of [['name',72],['mobile',24],['village',72],['pin',12],['pickupAddress',280],['address',280],['note',180]])
        details[key]=typeof d[key]==='string'?d[key].slice(0,limit):'';
      clearInactiveAddress(details);
    }
    if(!saved.staffMode&&!staffRecovery()&&saved.list===JSON.stringify(list)&&canProceed(totals())){
      if(saved.stage===1)stage=1;
      if(saved.stage===2 && (saved.offerFingerprint===offerFingerprint(totals())||!saved.offerFingerprint&&!totals().offer.discountPaise))stage=checkoutIssues(true).length===0?2:1;
    }
  } catch {clearDetails();}
}
function deliveryLines(compact=false) {
  if(walkInSale())return [t('ग्राहक','Billed to'),t('दुकान ग्राहक','Walk-in Customer'),...(details.note.trim()?[t('खास बात – ','Note – ')+details.note.trim()]:[])];
  const mobile=normalizeMobile(details.mobile);
  const nameLine=details.name.trim() && t('नाम – ','Name – ')+details.name.trim();
  const mobileLine=mobile && t('मोबाइल – ','Mobile – ')+'+91 '+mobile;
  const contact=compact && nameLine && mobileLine ? [nameLine+'  |  '+mobileLine] : [nameLine,mobileLine];
  return [t('ग्राहक का विवरण','Billed to'),...contact,
          deliveryAddress(details) && t('पता – ','Address – ')+deliveryAddress(details),
          details.note.trim() && t('खास बात – ','Note – ')+details.note.trim()].filter(Boolean);
}
function line(r,i) {
  const unknown = r.blocked ? t('उपलब्ध नहीं','Unavailable') : r.invalidAmount?t('राशि जाँचें','Check amount'):t('दाम पूछें','Ask shop');
  const extra = [r.brand,r.size,r.id].filter(Boolean).join(' · ');
  const previous=r.previous===null?t('दाम उपलब्ध नहीं','No price'):money(r.previous);
  const latest=r.latest===null?t('दाम पूछें','Ask shop'):money(r.latest);
  return `<div class="line">
    <span class="serial">${String(i+1).padStart(2,'0')}</span>
    <div class="item"><strong>${esc(r.title)}</strong><small>${esc(extra)}</small>
    ${r.changed ? '<small class="price-change">'+t('पहले: ','Previously: ')+esc(previous)+' → '+t('अब: ','Now: ')+esc(latest)+'</small>' : ''}</div>
    <span class="rate" data-price="${!!r.rate}">${r.rate ? money(r.rate) : '—'}</span>
    ${staff.active&&stage===0&&!r.blocked?`<form class="staff-rate-editor" data-staff-line="${i}"><label for="staff-rate-${i}">${t('बिक्री का दाम ₹','Selling price ₹')} <small>MRP ${r.latest===null?'—':money(r.latest)}</small></label><div><input id="staff-rate-${i}" name="rate" inputmode="decimal" autocomplete="off" maxlength="9" value="${staff.get(r)?.sellingPaise/100||r.rate/100||''}" required><button type="submit">${t('सेव','Save')}</button>${staff.get(r)?'<button type="button" data-staff-reset="'+i+'">'+t('मूल दाम','Reset')+'</button>':''}</div><small class="staff-save-feedback" role="status">${r.staffStale?t('मूल दाम बदल गया। नया दाम फिर सेव करें।','Catalogue price changed. Save the selling price again.'):''}</small></form>`:''}
    <span class="count">${r.qty} ${unit(r.unit)}</span>
    <strong class="amount ${r.rate?'':'warning'}">${r.rate ? money(r.amount) : unknown}</strong>
    ${stage === 0 ? `<div class="adjust">
      <button data-remove="${i}" aria-label="${t('हटाएँ','Remove')} ${esc(r.title)}">${t('हटाएँ','Remove')}</button>
      <div class="stepper">
        <button data-minus="${i}" aria-label="${t('कम करें','Decrease')} ${esc(r.title)}" ${r.qty===1?'disabled':''}>−</button>
        <input data-qty="${i}" aria-label="${t('मात्रा','Quantity')} ${esc(r.title)}" type="text" inputmode="numeric" maxlength="4" value="${r.qty}">
        <button data-plus="${i}" aria-label="${t('बढ़ाएँ','Increase')} ${esc(r.title)}" ${r.qty>=quantityLimit()?'disabled':''}>+</button>
      </div></div>` : ''}
    </div>`;
}
function billData(info) {
  const record=quotedEstimate(info,stage===2?details.method:'pickup');
  const waiting=record.unpricedItems;
  const shipping=record.delivery.method==='delivery';
  return {
    ...info, paymentLines:saleLines(), reference:record.reference, date:issueDate(), shipping, waiting,
    numberLabel:t('पर्ची नंबर','Estimate no.'), dateLabel:t('दिनांक','Date'),
    shop:t('विश्वकर्मा एंटरप्राइजेज','Vishwakarma Enterprises'),
    proprietor:t('प्रो: जितेंद्र कुमार','Proprietor: Jitendra Kumar'),
    addressLines:[t('शिव मंदिर के पास, कजपा, जाखिम','Near Shiv Temple, Kajpa, Jakhim'),t('रफीगंज, औरंगाबाद, बिहार','Rafiganj, Aurangabad, Bihar')],
    phone:'+91 90060 73802', title:demo?t('नमूना अनुमानित बिल','Sample price estimate'):t('अनुमानित बिल','Price estimate'),
    status:saleConfirmed()?t('बिक्री पक्की · भुगतान दर्ज','Sale confirmed · payment recorded'):demo?t('केवल नमूना — असली ऑफर नहीं','DEMO — not a real offer'):!catalogueVerified?t('दाम सत्यापित नहीं','Prices not verified'):registryEnabled&&stage===2&&registered()?t('दर्ज · पुष्टि बाकी','Registered · awaiting confirmation'):t('पुष्टि बाकी','Awaiting confirmation'),
    countText:t(`${info.rows.length} तरह के सामान`,`${info.rows.length} ${info.rows.length===1?'item':'items'}`),
    buyer:stage===2 ? deliveryLines() : [],
    columns:['#',t('सामान','Item'),(staff.active?t('प्रति यूनिट दाम','Unit price'):t('प्रति यूनिट MRP','Unit MRP')),t('मात्रा','Qty'),t('राशि','Amount')],
    pending:waiting ? t(`${waiting} सामान के दाम दुकान से पूछें।`,`Ask the shop for ${waiting} missing ${waiting===1?'price':'prices'}.`) : '',
    discount:info.offer.discountPaise?offerLabel(info.offer):'',
    discountValue:info.offer.discountPaise?'−'+money(info.offer.discountPaise):'',
    netLabel:shipping?t('छूट के बाद सामान का जोड़','Items after discount'):t('छूट के बाद कुल राशि','Total after discount'),
    netValue:info.offer.discountPaise?money(info.offer.netPaise):'',
    freight:shipping ? t('डिलीवरी शुल्क','Delivery charge') : '',
    freightValue:record.delivery.feePaise===null?t('तय होना बाकी','To be confirmed'):record.delivery.feePaise===0?t('मुफ्त','Free'):money(record.delivery.feePaise),
    finalLabel:shipping&&record.delivery.feePaise!==null?t('अनुमानित कुल','Estimated total'):t('अंतिम राशि','Final amount'),
    finalValue:record.delivery.feePaise!==null&&!waiting?money(record.netItemsPaise+record.delivery.feePaise):t('दुकान से पुष्टि के बाद','After shop confirmation'),
    note:t('दाम और उपलब्धता दुकान से पक्की करें।','Confirm prices and stock with the shop.'),
    termsTitle:t('नियम व शर्तें','Terms & conditions'),
    terms:[
      t('दुकान की पुष्टि और आपकी सहमति से ही ऑर्डर पक्का होगा।','Orders are confirmed only by the shop and with your agreement.'),
      t('दाम, छूट और स्टॉक दुकान से पक्के करें।','Confirm prices, discounts and stock with the shop.'),
      t('डिलीवरी शुल्क और समय पहले तय करें।','Confirm delivery charges and timing before ordering.'),
      t('सामान का साइज़, मात्रा और हालत जाँचें। समस्या, वापसी या बदलाव पर दुकान से संपर्क करें।','Check size, quantity and condition. Contact the shop for problems, returns or exchanges.')
    ],
    legal:saleConfirmed()&&!demo?t('दुकान में दर्ज बिक्री का विवरण। यह टैक्स इनवॉइस नहीं है।','Shop-recorded sale statement. Not a tax invoice.'):demo?t('केवल नमूना — खरीदारी के लिए मान्य नहीं।','DEMO ONLY — not valid for purchase.'):t('यह टैक्स इनवॉइस या भुगतान की रसीद नहीं है।','Estimate only. Not a tax invoice or proof of payment.'),
    thanks:t('धन्यवाद','Thank you'),
    ask:t('दाम पूछें','Ask shop')
  };
}
function receipt(info) {
  const b=billData(info);
  return `<div class="mast">
    ${storefront}
    <div class="brand"><img crossorigin="anonymous" alt="" width="72" height="64" src="../business-logo-original.png">
      <div><h1>${b.shop}</h1><p class="proprietor">${b.proprietor}</p><p class="shop-address">${b.addressLines.join('<br>')}</p>
      <a href="#cart-preview-note">${icon('phone')}${b.phone}</a></div></div>
    </div>
    <div class="meta">
      <div><h2>${b.title}</h2><span class="estimate-status">${b.status}</span><span>${b.countText}</span></div>
      <div class="number"><span class="number-label">${b.numberLabel}</span>
        <div class="id-row"><b id="estimate-number">${esc(b.reference)}</b><button type="button" class="copy-number" data-copy-number aria-label="${t('पर्ची नंबर कॉपी करें','Copy estimate number')}" title="${t('पर्ची नंबर कॉपी करें','Copy estimate number')}">${icon('copy')}</button></div>
        <span>${b.dateLabel} · ${b.date}</span></div>
    </div>
    ${!catalogueVerified?`<div class="paper-notice" role="note">${t('ये पिछली बार सेव हुए दाम हैं। नए दाम जाँचने के लिए इंटरनेट चाहिए।','These are the saved prices. Connect to the internet to verify current prices.')}</div>`:''}
    ${info.changed?`<div class="paper-notice" role="note">${t('कुछ दाम बदले हैं। पहले और नए दाम देखकर स्वीकार करें।','Some prices have changed. Review the previous and new prices before accepting.')}</div>`:''}
    ${info.overflow?`<div class="paper-notice" role="note">${t('राशि की सुरक्षित गणना नहीं हो पाई। मात्रा जाँचें या दुकान से पूछें।','The amount could not be calculated safely. Check quantities or ask the shop.')}</div>`:''}
    ${stage!==2||!registered()?`<p class="print-draft">${t('अधूरी पर्ची — ज़रूरी जानकारी और दर्ज करने की प्रक्रिया पूरी करें।','Incomplete estimate — complete details and any required registration before exporting.')}</p>`:''}
    ${b.buyer.length ? `<section class="buyer">${icon('person')}<div><b>${esc(b.buyer[0])}</b>
      ${b.buyer.length>1?`<p>${b.buyer.slice(1).map(esc).join('<br>')}</p>`:''}</div></section>` : ''}
    <div class="line heads">${b.columns.map(x=>'<span>'+x+'</span>').join('')}</div>
    ${b.rows.map(line).join('')}
    <div class="summary">
      <div id="price-breakdown">${priceBreakdown(b)}</div><section id="sale-paper" class="payment-paper" ${b.paymentLines.length?'':'hidden'}>${b.paymentLines.map(line=>'<p>'+esc(line)+'</p>').join('')}</section>
      ${stage!==2?`<p class="cart-draft-terms"><a href="#cart-preview-note" aria-label="${t('पूरी नियम व शर्तें और ग्राहक नीतियाँ','Full terms and customer policies')}">T&amp;C apply</a></p>`:''}
      <section class="estimate-terms"><h3>${b.termsTitle}</h3><ol>${b.terms.map(term=>'<li>'+esc(term)+'</li>').join('')}</ol></section>
      <div class="stamp"><span>${b.legal}</span><b>${b.thanks}</b></div>
    </div>`;
}
function offerFingerprint(info) {
  return JSON.stringify(info.offer);
}
function registrationPayload(id=''){
  const info=totals();
  const pricedDelivery=delivery()&&deliverySettings?.enabled;
  return {version:walkInSale()?4:pricedDelivery?3:registrationVersion(details),requestId:id,estimate:quotedEstimate(info),
    contact:{name:details.name.trim(),mobile:walkInSale()?'':normalizeMobile(details.mobile),address:walkInSale()?'':deliveryAddress(details),note:details.note.trim()},requestedCode,...(pricedDelivery?{deliveryLocation:deliveryLocation()}:{})};
}
function registrationFingerprint(){
  if(!estimate)return '';
  const payload=registrationPayload();
  return JSON.stringify(staff.active?{source:'STAFF_PRODUCTION',payload,overrides:staff.overrides(list)}:payload);
}
function registered(){
  if(!registryEnabled)return true;
  return !!registration?.ack&&registration.fingerprint===registrationFingerprint()&&matchingAck(registration.ack,registrationPayload(registration.requestId));
}
function revisionNeeded(){
  return !!registration&&(registration.conflict===true||registration.fingerprint!==registrationFingerprint());
}
function canExport(){return (!saleEnabled()||saleConfirmed())&&canIssue()&&!revisionNeeded()&&(!(staff.active||staffRecovery())||registered());}
function orderButton(){
  if(saleEnabled())return "";
  // The normal site retains its WhatsApp button when the register is disabled.
  // In the register demo, the same click simulates order preparation locally.
  if(demo&&!registerDemo)return '';
  if(staffRecovery()&&!staff.active)return '<p class="ve-store-notice">'+t('इस दुकान पर्ची के लिए नया एडमिन कोड लगाएँ।','Reauthorize this shop estimate before continuing.')+'</p>';
  if(staff.active&&registered())return '<p class="ve-store-notice">'+t('✓ दुकान के रजिस्टर में दर्ज है। अब प्रिंट या PDF लें।','✓ Saved to the shop register. Print or save the PDF.')+'</p>';
  const issue=orderIssue();
  if(issue&&!pendingExactAttempt()&&(!registryEnabled||!registered()))return `<p class="ve-store-notice" role="status">${esc(registerMessage(issue))}</p><button class="primary send" disabled>${t('अभी ऑनलाइन ऑर्डर नहीं कर सकते','Online ordering unavailable')}</button>`;
  return staff.active?`<button class="primary send" data-send>${icon('check')}${t('पर्ची दर्ज करें','Register shop estimate')}</button>`:`<button class="primary send" data-send>${icon('chat')}${t('WhatsApp पर ऑर्डर भेजें','Order on WhatsApp')}</button>`;
}
function trackingPanel(){
  if(staff.active||staffRecovery()||!trackingStore||!registered()||revisionNeeded()||stage!==2)return '';
  const ref=estimate.number,entry=trackingStore.read(ref),job=trackingJobs.get(ref);
  const ready=entry?.state==='ready',pending=!!job;
  return `<div id="tracking-panel" class="tracking-panel" data-state="${ready?'ready':'pending'}" aria-live="polite">
    <strong>${ready?icon('check')+t('आपका अनुरोध दर्ज है','Your request is registered'):pending?'<span class="tracking-dot" aria-hidden="true"></span>'+t('ट्रैकिंग लिंक बन रहा है…','Preparing tracking link…'):t('ट्रैकिंग लिंक','Tracking link')}</strong>
    <p>${ready?t('WhatsApp पर संदेश भेजें। दुकान की पुष्टि और डिलीवरी की स्थिति मेरे ऑर्डर में देखें।','Send your WhatsApp message. Follow shop confirmation and delivery updates in My orders.'):pending?t('आपकी पर्ची दर्ज हो चुकी है। लिंक अलग से तैयार हो रहा है।','Your estimate is registered. Tracking is being prepared separately.'):t('पर्ची दर्ज है। लिंक के लिए दोबारा कोशिश करें।','Your estimate is registered. Retry the tracking link separately.')}</p>
    ${ready?`<button class="primary" data-track-open>${t('ऑर्डर की स्थिति देखें','Track my order')}${icon('next')}</button>`:`<button class="plain" data-track-retry ${pending?'disabled':''}>${t('लिंक फिर बनाएँ','Retry tracking link')}</button>`}
  </div>`;
}
function updateTrackingPanel(ref){
  if(estimate?.number!==ref||stage!==2||!registered()||revisionNeeded())return;
  const panel=$('#tracking-panel');if(panel)panel.outerHTML=trackingPanel();
}
function beginTracking(){
  if(staff.active||staffRecovery()||!trackingStore||!registered()||revisionNeeded()||!registration?.ack)return;
  const ref=estimate.number,ack=registration.ack,proof=registration.requestId;
  if(trackingJobs.has(ref))return trackingJobs.get(ref);
  if(trackingStore.read(ref)?.state==='ready')return Promise.resolve();
  // Independent from registration and message preview. The same proof and
  // token are reserved first; a lost response can never rotate the token.
  const work=trackingStore.provision(ack,ref,proof).finally(()=>{trackingJobs.delete(ref);updateTrackingPanel(ref);});
  trackingJobs.set(ref,work);updateTrackingPanel(ref);return work;
}
function sampleRegistrationPanel(){
  if(!registerDemo||!registered())return '';
  return `<div class="register-panel registered"><div class="register-heading">${icon('check')}<strong>${t('नमूना पर्ची दर्ज हो गई','Sample registered')}</strong></div></div>`;
}

function offerLabel(o) {
  if(!o.selected)return '';
  const value=o.selected.kind==='percent'?(o.selected.value/100)+'%':money(o.selected.value);
  return (o.selected.code?t('ऑफर ','Offer ')+o.selected.code:t('दुकान की छूट','Shop discount'))+' · '+value;
}
function priceBreakdown(b) {
  return `<div class="sum ${b.discount?'mrp-before':''}"><b>${b.label}</b><strong>${b.total}</strong></div>
    ${b.discount?`<div class="discount-row"><span>${icon('ticket')}<span>${esc(b.discount)}</span></span><b>${b.discountValue}</b></div>
      <div class="net-row"><div><span>${b.netLabel}</span><small>${t('आपकी बचत','You save')} ${money(b.offer.discountPaise)}</small></div><strong>${b.netValue}</strong></div>`:''}
    ${b.freight?`<div class="fee charge-row"><span>${icon('truck')}${b.freight}</span><b>${b.freightValue}</b></div>`:''}
    ${b.freight || b.pending?`<div class="charge-row final-row"><span>${b.finalLabel}</span><b>${b.finalValue}</b></div>`:''}
    ${b.pending?`<p class="pending">${b.pending}</p>`:''}`;
}
function offerFeedback(info) {
  const o=info.offer;
  if(!offerVerified)return t('ऑफर जाँच नहीं पाए। अभी कोई छूट नहीं जोड़ी गई।','Could not verify offers. No discount has been applied.');
  if(!canProceed(info)||info.missing)return t('सभी दाम पक्के होने पर ही छूट लगेगी।','Offers apply only after all item prices are confirmed.');
  const status=o.status;
  if(status==='applied')return t('ऑफर लग गया! आपकी बचत ','Offer applied! You save ')+money(o.discountPaise)+' · '+t('छूट के बाद ','After discount ')+money(o.netPaise);
  if(status==='better-auto')return t('दुकान की छूट में ज़्यादा बचत है। वही रखी गई है।','The shop discount saves more, so it has been kept.');
  if(status==='minimum')return t('इस ऑफर के लिए सामान कम से कम ','This offer requires at least ')+money(o.minimumPaise)+t(' का होना चाहिए।',' in items.');
  if(status==='expired')return t('यह ऑफर अब चालू नहीं है।','This offer is no longer active.');
  if(status==='early')return t('यह ऑफर अभी शुरू नहीं हुआ है।','This offer has not started yet.');
  if(status==='invalid'||status==='no-saving')return t('यह कोड मान्य नहीं है।','This code is not valid for your list.');
  if(o.discountPaise)return t('दुकान की छूट अपने आप जुड़ गई। बचत ','Shop discount applied. Save ')+money(o.discountPaise)+' · '+t('छूट के बाद ','After discount ')+money(o.netPaise);
  return rules.length?t('एक बार में सबसे अच्छी एक छूट मिलेगी।','The best eligible single discount applies.'):t('फिलहाल कोई ऑफर चालू नहीं है।','No offers are currently active.');
}
function publicOffersPanel() {
  const available=offerVerified&&storeControls?.offers!==false?publicCouponRules(rules):[];
  if(!available.length)return '';
  return `<details class="public-offers"${available.length<=3?' open':''}><summary>${t('उपलब्ध ऑफर','Available offers')} <span class="public-offer-count">${available.length}</span></summary>
    <div class="public-offer-list">${available.map(rule=>{
      const discount=rule.kind==='percent'?String(rule.value/100)+'%':money(rule.value);
      const conditions=[
        rule.minSubtotalPaise?t('न्यूनतम ','Minimum ')+money(rule.minSubtotalPaise):t('कोई न्यूनतम खरीद नहीं','No minimum purchase'),
        rule.maxDiscountPaise!==null?t('अधिकतम छूट ','Max saving ')+money(rule.maxDiscountPaise):''
      ].filter(Boolean).join(' · ');
      return `<div class="public-offer-card"><div><strong>${esc(discount)} ${t('की छूट','off')}</strong><span class="public-code">${esc(rule.code)}</span><small>${esc(conditions)}</small></div>
        <button type="button" data-public-code="${esc(rule.code)}" aria-label="${esc(t('ऑफर कोड लगाएँ ','Apply offer code ')+rule.code)}">${t('लगाएँ','Apply')}</button></div>`;
    }).join('')}</div></details>`;
}
function offerPanel(info) {
  const o=info.offer;
  const panel=staff.active?`<section class="staff-panel"><div class="staff-state"><span aria-hidden="true">✓</span><div><strong>${t('दुकान मोड चालू','Shop mode active')}</strong><small>${t('केवल इस पर्ची के दाम बदलें।','Change prices for this estimate only.')}</small></div></div><p>${t('छूट बिक्री के दाम पर लगेगी।','Offers apply to selling prices.')}</p><button type="button" class="staff-lock" data-staff-lock>${t('दुकान मोड बंद करें','Lock shop mode')}</button></section>`:staffRecovery()?'<p class="ve-store-notice">'+t('पिछली दुकान पर्ची की जाँच करें। नया कोड लगाकर वही दाम भरें।','Check the earlier shop estimate. Reauthorize and enter the same prices.')+'</p>':'';
  return `${panel}<div class="offer-panel"><div class="offer-title">${icon('ticket')}<div><h3>${t('छूट और ऑफर','Discounts & offers')}</h3><small>${t('कोड है तो यहाँ डालें','Have an offer code?')}</small></div></div>
    <form id="offer-form"><label class="sr-only" for="offer-code">${t('ऑफर कोड','Offer code')}</label><div class="offer-input"><input id="offer-code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="${t('ऑफर कोड','Offer code')}" value="${esc(requestedCode)}"><button type="submit">${t('लगाएँ','Apply')}</button></div></form>
    <div class="offer-feedback ${o.discountPaise?'has-saving':''}" role="status">${esc(offerFeedback(info))}</div>
    ${requestedCode?`<button class="offer-remove" data-remove-offer>${t('कोड हटाएँ','Remove code')}</button>`:''}
    ${publicOffersPanel()}
  </div>`;
}
const newButton = () => confirmingNew ? `<div class="new-confirm"><p>${(staffRecovery()?t('पिछली दुकान पर्ची रजिस्टर में जाँच लें। फिर नई पर्ची बनाएँ।','Check the earlier shop estimate in the register before starting a new one.'):t('नई पर्ची बनाने पर यह सामान हट जाएगा।','Starting a new list will clear these items.'))}</p>
    <button class="plain danger" data-confirm-new>${t('हाँ, नई पर्ची','Yes, start new')}</button>
    <button class="plain" data-cancel-new>${t('रहने दें','Keep this list')}</button></div>` :
    `<button class="new-list" data-new>${t('नई पर्ची बनाएँ','Start a new list')}</button>`;
const printButton = () => (staff.active||staffRecovery())&&!registered()?'<p class="ve-store-notice">'+t('प्रिंट से पहले पर्ची दर्ज करें।','Register this shop estimate before printing.')+'</p>':`<div class="exports">
  <button class="plain" data-pdf>${icon('download')}${t('PDF डाउनलोड','Save PDF')}</button>
  <button class="plain" data-print>${icon('print')}${t('प्रिंट','Print')}</button>
</div>`;
function highlight(index) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const field=$(`[data-qty="${index}"]`);
  if (!field) return;
  const line=field.closest('.line');
  const target=line.querySelector('.rate').dataset.price==='true' ? line.querySelector('.amount') : line.querySelector('.count');
  for(const el of [target,$('.sum strong')]) {
    if (el!==target && target.classList.contains('count')) continue;
    el.classList.remove('updated');
    void el.offsetWidth;
    el.classList.add('updated');
  }
}
function options(info) {
  const {blocked,changed,overflow}=info;
  const ready=canProceed(info);
  const generalIssue=storeOrderIssue(storeControls,info.rows.map(r=>({quantity:r.qty})),null,info.offer.netPaise);
  const head = (i,title) => `<div class="intro"><div><span class="kicker">${t('चरण','Step')} ${i} / 3</span><h2 id="heading" tabindex="-1">${title}</h2></div>${illustration(stage)}</div>`;
  const edit = `<button class="plain" data-stage="0">${icon('edit')}${t('पर्ची बदलें','Edit list')}</button>`;
  if (stage===0) return `${head(1,t('आगे बढ़ें','Continue'))}
    <p>${!catalogueVerified?t('पर्ची सुरक्षित है। इंटरनेट आने पर दाम फिर जाँचें।','Your saved list is safe. Recheck prices when connected.'):blocked?t('जो सामान उपलब्ध नहीं है उसे हटाएँ, फिर आगे बढ़ें।','Remove unavailable items to continue.'):overflow?t('मात्रा जाँचें या दुकान से पूछें।','Check quantities or contact the shop.'):changed?t('बदले हुए दाम देखें, फिर उन्हें स्वीकार करें।','Review and accept the updated prices.'):t('ऑफर कोड हो तो लगाएँ, फिर डिलीवरी चुनें।','Apply an offer code if you have one, then choose delivery.')}</p>
    ${!catalogueVerified?`<button class="primary" data-retry>${t('दाम फिर जाँचें','Retry price check')}${icon('next')}</button>`:''}
    ${catalogueVerified&&changed?`<button class="primary accept-price" data-accept-prices>${icon('check')}${t('नए दाम स्वीकार करें','Accept updated prices')}</button>`:''}
    ${generalIssue&&catalogueVerified?`<p class="ve-store-notice" role="status">${esc(registerMessage(generalIssue))}</p>`: ''}
    ${offerPanel(info)}
    <button class="primary" data-stage="1" ${ready?'':'disabled'}>${t('डिलीवरी चुनें','Choose delivery')}${icon('next')}</button>
    ${demo?`<button class="plain" data-reset-demo>${t('नमूना फिर शुरू करें','Reset sample')}</button>`:`<a class="plain" href="products.html">＋ ${t('और सामान जोड़ें','Add more items')}</a>`}
    ${ready?`<p class="draft-export-note">${t('नाम और मोबाइल भरकर बिल डाउनलोड या प्रिंट करें।','Complete your name and mobile number to download or print the estimate.')}</p>`:''}${demo?'':newButton()}`;
  if(stage===1&&methodIssue('pickup',info)&&methodIssue('delivery',info)){
    const minimum=storeControls?.delivery&&storeControls.minDelivery>0&&methodIssue('delivery',info)==='DELIVERY_MINIMUM';
    return `${head(2,t('सामान कैसे लेंगे?','How will you get it?'))}<p class="ve-store-notice" role="status">${minimum?t('होम डिलीवरी के लिए छूट के बाद सामान का जोड़ कम से कम ','For home delivery, your items total after discounts must be at least ')+money(storeControls.minDelivery*100)+'. '+t('और सामान जोड़ें या दुकान से पूछें।','Add more items or contact the shop.'):t('अभी डिलीवरी या पिकअप उपलब्ध नहीं है। दुकान से संपर्क करें।','Delivery and pickup are currently unavailable. Contact the shop.')}</p>${edit}`;
  }
  if (stage===1) return `${head(2,t('सामान कैसे लेंगे?','How will you get it?'))}
    <form id="delivery" novalidate>
    ${storeControls?.delivery&&storeControls.minDelivery>0?`<p class="ve-store-notice">${t('होम डिलीवरी के लिए छूट के बाद सामान का न्यूनतम जोड़ ' ,'Minimum items total after discounts for home delivery: ')}${money(storeControls.minDelivery*100)}</p>`: ''}
    ${[['pickup','store',t('दुकान से प्राप्ति','Store pickup')],['delivery','truck',t('होम डिलीवरी','Home delivery')]].map(([type,k,label])=>
      `<label class="choice ${methodIssue(type,info)?'choice-unavailable':''}">${icon(k)}${label}${methodIssue(type,info)?`<small> · ${t('अभी उपलब्ध नहीं','Not available')}</small>`: ''}<input type="radio" name="method" value="${type}" ${details.method===type&&!methodIssue(type,info)?'checked':''} ${methodIssue(type,info)?'disabled':''}></label>`).join('')}
    <div class="contact-fields">
      <h3>${t('आपकी जानकारी','Your details')}</h3>
      <p data-walk-in-required class="required-hint">${t('* ज़रूरी जानकारी','* Required information')}</p><p id="walk-in-hint" class="field-hint" hidden>${t('पूरा भुगतान और दुकान से सामान लेने पर नाम और मोबाइल दोनों खाली छोड़ सकते हैं। उधार या डिलीवरी के लिए दोनों भरें।','For fully paid walk-in sales, leave both name and mobile blank. For delivery or credit, enter both.')}</p>
      <label for="customer-name">${t('पूरा नाम','Full name')} <span data-walk-in-required class="required-mark" aria-hidden="true">*</span></label>
      <input id="customer-name" name="name" autocomplete="name" maxlength="72" required aria-describedby="name-error" placeholder="${t('अपना नाम लिखें','Enter your name')}" value="${esc(details.name)}">
      <small class="field-error" id="name-error" hidden></small>
      <label for="customer-mobile">${t('मोबाइल नंबर','Mobile number')} <span data-walk-in-required class="required-mark" aria-hidden="true">*</span></label>
      <input id="customer-mobile" type="tel" inputmode="tel" name="mobile" autocomplete="tel" maxlength="24" required aria-describedby="mobile-error mobile-hint" placeholder="${t('10 अंकों का मोबाइल नंबर','10-digit mobile number')}" value="${esc(details.mobile)}">
      <small class="field-hint" id="mobile-hint">${t('दुकान आपसे इसी नंबर पर संपर्क करेगी।','The shop will use this number to contact you.')}</small>
      <small class="field-error" id="mobile-error" hidden></small>
      <div id="pickup-place" class="pickup-location" ${delivery()?'hidden':''}>
        <label for="pickup-address">${t('पूरा पता (वैकल्पिक)','Full address (optional)')}</label>
        <textarea id="pickup-address" name="pickupAddress" maxlength="280" rows="2" autocomplete="street-address" aria-describedby="pickupAddress-error pickup-address-hint" ${delivery()?'disabled':''} placeholder="${t('गाँव या अपना पता लिखें','Enter your village or address')}">${esc(details.pickupAddress)}</textarea>
        <small class="field-error" id="pickupAddress-error" hidden></small>
        <small class="field-hint" id="pickup-address-hint">${t('चाहें तो लिखें, खाली भी छोड़ सकते हैं।','You may leave this blank.')}</small>
      </div>
      <div id="place" class="delivery-location" ${delivery()?'':'hidden'}>
        <div class="delivery-location-head">${icon('truck')}<div><strong>${t('डिलीवरी का पता','Delivery address')}</strong><small>${t('गाँव और पिन कोड सही भरें।','Enter your village and correct PIN code.')}</small></div></div>
        <label for="customer-village">${t('गाँव का नाम','Village name')} <span class="required-mark" aria-hidden="true">*</span></label>
        <input id="customer-village" name="village" maxlength="72" autocomplete="address-level3" aria-describedby="village-error" ${deliverySettings?.enabled?'list="delivery-villages"':''} ${delivery()?'required':'disabled'} placeholder="${t('अपना गाँव लिखें','Enter your village')}" value="${esc(details.village)}">
        <small class="field-error" id="village-error" hidden></small>
        ${deliverySettings?.enabled?'<datalist id="delivery-villages">'+deliverySettings.villages.map(v=>'<option value="'+esc(lang()==='en'?v.nameEn:v.nameHi)+'">'+esc(v.pin)+'</option>').join('')+'</datalist>':''}
        <label for="customer-pin">${t('पिन कोड','PIN code')} <span class="required-mark" aria-hidden="true">*</span></label>
        <input id="customer-pin" name="pin" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="6" aria-describedby="pin-error pin-hint" ${delivery()?'required':'disabled'} placeholder="${t('6 अंकों का पिन कोड','6-digit PIN code')}" value="${esc(details.pin)}">
        <small class="field-hint" id="pin-hint">${t('डिलीवरी का सही क्षेत्र बताने में मदद मिलेगी।','Use the PIN code of your delivery address.')}</small>
        <small class="field-error" id="pin-error" hidden></small>
        <label for="customer-address">${t('पूरा पता और पास की पहचान','Full address and nearby landmark')} <span class="required-mark" aria-hidden="true">*</span></label>
        <textarea id="customer-address" name="address" maxlength="280" rows="3" autocomplete="street-address" aria-describedby="address-error address-hint" ${delivery()?'required':'disabled'} placeholder="${t('मोहल्ला, मकान या पास का मंदिर','Locality, house or nearby landmark')}">${esc(details.address)}</textarea>
        <small class="field-error" id="address-error" hidden></small>
        <small class="field-hint" id="address-hint">${t('गाँव, पिन और पता कुल 280 अक्षरों के भीतर रखें।','Keep the combined village, PIN and address within 280 characters.')}</small>
        <div class="delivery-fee-note">${icon('check')}<div><strong>${t('डिलीवरी शुल्क','Delivery charge')}</strong><small id="delivery-fee-feedback">${esc(deliverySettings?.enabled?t('गाँव, पिन और पता भरें।','Enter village, PIN and address.'):t('दुकान से पुष्टि के बाद तय होगा।','To be confirmed by the shop.'))}</small></div></div>
      </div>
    </div>
    <label>${t('समय या खास बात (ज़रूरी नहीं)','Time or instructions (optional)')}
      <textarea name="note" rows="2" maxlength="180" placeholder="${t('जैसे, दोपहर बाद','For example, after 2 pm')}">${esc(details.note)}</textarea></label>
    ${demo||staging?`<p class="form-privacy">${t('केवल काल्पनिक जानकारी भरें।','Use fictional details only.')}</p>`:''}
    <button type="submit" class="primary">${t('बिल जाँचें','Review estimate')}${icon('next')}</button>
    </form>${edit}`;
  return `${head(3,t('बिल जाँच लें','Review your estimate'))}
    <p>${demo||staging?t('केवल परीक्षण — असली WhatsApp मैसेज नहीं भेजा जाएगा।','Test only — no real WhatsApp message will be sent.'):registryEnabled?t('पर्ची दर्ज होगी और WhatsApp खुलेगा। वहाँ भेजें दबाएँ।','Your estimate will be registered and WhatsApp will open. Tap Send.'):t('WhatsApp में भेजें दबाएँ। दुकान की पुष्टि के बाद ही ऑर्डर पक्का होगा।','Tap Send in WhatsApp. Your order is confirmed by the shop.')}</p>
    ${salePanel(info)}
    ${orderButton()}
    <p class="checkout-policy"><a href="#cart-preview-note" aria-label="${t('पूरी नियम व शर्तें और ग्राहक नीतियाँ','Full terms and customer policies')}">T&amp;C apply</a></p>
    ${trackingPanel()}
    ${sampleRegistrationPanel()}
    ${saleSharePanel()}
    ${saleEnabled()&&!saleConfirmed()?'<p class="ve-store-notice">'+t('भुगतान दर्ज होने पर बिल उपलब्ध होगा।','Bill export is available after acknowledgement.')+'</p>':printButton()}<button class="plain" data-stage="1">${icon('truck')}${t('डिलीवरी बदलें','Edit delivery')}</button>${edit}
    ${!staff.active&&!staffRecovery()&&registered()&&(!demo||registerDemo)?`<details id="message"><summary>${demo||staging?t('नमूना WhatsApp मैसेज देखें','View sample WhatsApp message'):t('मैसेज देखें या कॉपी करें','View or copy message')}</summary>
    <textarea rows="8" readonly aria-label="WhatsApp">${esc(message())}</textarea>${demo||staging?'':`<button class="plain" data-copy>${t('कॉपी करें','Copy')}</button>`}</details>`:''}${newButton()}`;
}
function message() {
  const {rows,label,total,offer} = totals();
  return [t('नमस्ते, कृपया दाम और उपलब्धता बताएं।','Please confirm prices and stock.'),
    'Vishwakarma Enterprises · '+estimate.number+' · '+issueDate(),'',
    ...rows.map((r,i) => (i+1)+'. '+[r.title,r.brand,r.size,r.id].filter(Boolean).join(' · ')+' — '+r.qty+' '+unit(r.unit)+(r.rate ? ' × '+money(r.rate)+' = '+money(r.amount) : t(' · दाम पूछें',' · Ask for price'))),
    '',label+' — '+total,
    ...(offer.discountPaise?[offerLabel(offer)+' — −'+money(offer.discountPaise),(delivery()?t('छूट के बाद सामान का जोड़','Items after discount'):t('छूट के बाद कुल राशि','Total after discount'))+' — '+money(offer.netPaise)]:[]),
    ...deliveryLines(),t('सामान प्राप्ति','Fulfilment')+' — '+methodLabel(),
    delivery()?(currentDeliveryQuote().feePaise===null?t('डिलीवरी शुल्क व अंतिम राशि की पुष्टि करें।','Please confirm delivery charges and final amount.'):t('अनुमानित डिलीवरी शुल्क – ','Estimated delivery fee – ')+money(currentDeliveryQuote().feePaise)+'\n'+t('अनुमानित कुल – ','Estimated total – ')+money(offer.netPaise+currentDeliveryQuote().feePaise)):''].join('\n');
}
function notice(msg='') {
  $('#alerts').textContent = msg;
  if(msg && !$('#desk').hidden) $('#alerts').scrollIntoView({block:'nearest'});
}
function show() {
  $('#desk').classList.remove('enter');
  displayedOffer=offerFingerprint(totals());
  rememberSession();
  $('#back').innerHTML = icon('back')+(demo?t('नमूने से बाहर','Exit demo'):t('सामान देखें','Browse products'));
  $('#back').href='../index.html';
  $('#locale').textContent = t('English','हिन्दी');
  $('#my-orders').hidden=!trackingStore||storeControls?.tracking===false;if(trackingStore){$('#my-orders').textContent=t('मेरे ऑर्डर','My orders');$('#my-orders').href=savedListLink();}
  document.title = t('मेरी पर्ची','My list')+' · Vishwakarma Enterprises';
  $('#cart-intro').hidden=false;
  $('#cart-title').textContent=t('मेरी पर्ची','My list');
  $('#cart-description').textContent=!list.length?t('अपनी खरीदारी की सूची बनाएँ।','Build your shopping list.'):[
    t('सामान और मात्रा जाँचें।','Check your items and quantities.'),
    t('डिलीवरी या दुकान से सामान लेने का विकल्प चुनें।','Choose delivery or store pickup.'),
    t('बिल जाँचें, फिर दुकान को भेजें।','Review your estimate, then send it to the shop.')
  ][stage];
  $('#steps').innerHTML = list.length ? [t('पर्ची','My list'),t('डिलीवरी','Delivery'),t('बिल','Review')].map((s,i)=>
    `<div ${i===stage?'aria-current="step"':''} class="${i<=stage?'on':''}"><span>${i<stage?icon('check'):i+1}</span>${s}</div>`).join('') : '';
  $('#steps').setAttribute('aria-label',t('आपका चरण','Progress'));
  const announcement=$('#store-announcement');announcement.hidden=!storeControls?.announcement;announcement.textContent=storeControls?.announcement?storeControls.announcementText:'';
  $('#desk').hidden = !list.length;
  $('#jump').hidden = !list.length || stage===1;
  $('#jump').innerHTML = (stage===0?t('आगे बढ़ें · छूट और डिलीवरी','Continue · offers & delivery'):(demo?t('नमूना बिल देखें','Review sample estimate'):t('बिल सेव करें या भेजें','Save or send')))+icon('down');
  document.body.dataset.stage=String(stage);
  $('#steps').classList.remove('progress');
  if(!list.length) {
    document.body.classList.remove('below');
    $('#steps').innerHTML = `<div class="empty"><div class="cart-empty-art" aria-hidden="true">${illustration(0)}</div><h2>${t('पर्ची अभी खाली है','Your list is empty')}</h2><p>${t('उत्पादों में से अपना सामान चुनकर पर्ची में जोड़ें।','Choose items from the catalogue to add to your list.')}</p> ${demo?`<button class="primary" data-reset-demo>${t('नमूना फिर शुरू करें','Reset sample')}</button>`:`<a class="primary" href="products.html">${t('सामान जोड़ें','Add items')}</a>`}</div>`;
    $('#paper').textContent='';
    $('#actions').textContent='';
    return;
  }
  const info = totals();
  syncSale();
  $('#paper').innerHTML = (demo?`<div class="demo-banner">${t('केवल नमूना · कीमतें और छूट उदाहरण हैं','DEMO ONLY · Sample prices and discounts')}</div>`:'')+receipt(info);
  $('#actions').innerHTML = `<section>${options(info)}</section>
     ${demo?'':`<a class="help" href="#cart-preview-note">${icon('phone')}${t('दुकान पर कॉल करें','Call the shop')}</a>`}`;
  syncWalkInFields();
  updateSaleUI();
}
// The mobile shortcut only moves focus. It never opens WhatsApp or submits a form.
const actions = $('#actions');
const actionObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  const entry = entries[entries.length-1];
  if (entry.isIntersecting) actions.classList.remove('waiting');
  document.body.classList.toggle('below', !entry.isIntersecting && entry.boundingClientRect.top>0);
}) : null;
function reveal(target) {
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start'});
}
function animateStep() {
  const root=$('#desk');
  root.classList.remove('enter');
  if (actionObserver) {
    // Start the illustration when it first comes into view on a small phone.
    actionObserver.disconnect();
    actions.classList.add('waiting');
    actionObserver.observe(actions);
  }
  // Apply animations only to deliberate stage changes, never to a quantity re-render.
  void root.offsetWidth;
  root.classList.add('enter');
}
function move(next) {
  stage = next;
  if(next===1&&methodIssue(details.method)&&!methodIssue(delivery()?'pickup':'delivery')){details.method=delivery()?'pickup':'delivery';clearInactiveAddress(details);}
  undo = null;
  confirmingNew = false;
  notice();
  show();
  animateStep();
  $('#steps').classList.add('progress');
  reveal(stage===1 && matchMedia('(max-width:930px)').matches ? $('#actions') : $('#steps'));
}
function save(next, restoreEstimate = null) {
  try {
    write(next);
    list = next;
    if (restoreEstimate) refStorage.setItem(referenceKey,JSON.stringify(restoreEstimate));
    estimate = list.length ? readReference(refStorage) : null;
    if(list.length && !estimate){load();return false;}
    show();
    notice();
    return true;
  } catch {
    if(!list.length || estimate) show(); else load();
    notice(t('बदलाव सेव नहीं हुआ।','Changes could not be saved.'));
    return false;
  }
}
function update(index,qty) {
  if(!Number.isInteger(qty) || qty < 1 || qty>9999 || qty>quantityLimit()&&qty>list[index].qty) {
    show();
    notice(t('1 से '+quantityLimit()+' तक गिनती भरें।','Enter a quantity from 1 to '+quantityLimit()+'.'));
    return;
  }
  const next = list.slice();
  next[index] = {...next[index],qty};
  if (save(next)) highlight(index);
}
async function refresh() {
  if (busy) return false;
  busy=true;
  const operationalKey=c=>JSON.stringify(c&&[c.mrpMode,c.orders,c.delivery,c.pickup,c.maxQuantity,c.minDelivery]);
  const previousDelivery=JSON.stringify(deliverySettings),previousControls=operationalKey(storeControls),before=JSON.stringify(totals()),old=JSON.stringify(list),prior=estimate?.number,seen=displayedOffer;
  try {
    const [snapshot,promos,fees]=await Promise.all([fetchCatalogue(),fetchRules(),fetchDeliverySettings()]);
    deliverySettings=fees;catalogue=snapshot.products;storeControls=snapshot.controls;catalogueVerified=true;rules=promos.rules;offerVerified=promos.verified;list=read();
    estimate=list.length?await ensureReference(refStorage):null;
    if(prior!==estimate?.number||staff.active&&staffReference!==estimate?.number)clearDetails();
    const info=totals();
    if(previousDelivery!==JSON.stringify(deliverySettings)||previousControls!==operationalKey(storeControls)||prior!==estimate?.number || old!==JSON.stringify(list) || before!==JSON.stringify(info) || seen!==offerFingerprint(info) || !canProceed(info)){
      move(0);
      notice(t('पर्ची, दाम, छूट या डिलीवरी बदली है। फिर जाँचें।','Your list, prices, offers or delivery settings changed. Review them again.'));
      return false;
    }
    return true;
  }catch{
    catalogueVerified=false;storeControls=null;
    move(0);
    notice(t('दाम नहीं जाँच पाए। पर्ची सुरक्षित है; फिर कोशिश करें।','Could not verify prices. Your list is saved; retry the price check.'));
    return false;
  }finally{busy=false;}
}
async function load() {
  const seq=++loadSequence;
  try{
    list=read();
    if(list.length){
      const prior=estimate?.number;
      const nextEstimate=await ensureReference(refStorage);
      if(seq!==loadSequence)return;
      estimate=nextEstimate;
      if(prior&&prior!==estimate.number)clearDetails();
      notice(t('दाम जाँच रहे हैं…','Checking prices…'));
      try{
        const [snapshot,promos,fees]=await Promise.all([fetchCatalogue(),fetchRules(),fetchDeliverySettings()]);
        if(seq!==loadSequence)return;
        deliverySettings=fees;catalogue=snapshot.products;storeControls=snapshot.controls;catalogueVerified=true;rules=promos.rules;offerVerified=promos.verified;
      }catch{
        if(seq!==loadSequence)return;
        catalogueVerified=false;storeControls=null;catalogue=[];
      }
      list=read();
      if(!list.length)estimate=null;
      else {
        const current=await ensureReference(refStorage);
        if(seq!==loadSequence)return;
        estimate=current;
      }
    } else {estimate=null;catalogueVerified=false;clearDetails();}
    stage=0;
    if(estimate)restoreSession();
    if(stage!==2&&methodIssue(details.method)&&!methodIssue(delivery()?'pickup':'delivery')){details.method=delivery()?'pickup':'delivery';clearInactiveAddress(details);}
    notice();
    show();
    if(list.length&&!catalogueVerified)
      notice(t('दाम नहीं जाँच पाए। पर्ची सुरक्षित है।','Could not verify prices. Your list is saved.'));
    animateStep();
  }catch(error){
    if(seq!==loadSequence)return;
    console.error('Staff checkout review initialization failed:', error?.name || 'Error');
    $('#desk').hidden=true;
    notice(t('पर्ची नहीं खुली। ब्राउज़र स्टोरेज जाँचें।','Unable to open your list. Check browser storage.'));
    $('#steps').innerHTML='<button class="plain" data-retry>'+t('फिर कोशिश करें','Retry')+'</button>';
  }
}
function fieldError(field,message=''){
  const input=$('#delivery [name="'+field+'"]');
  const feedback=$('#'+field+'-error');
  if(!input||!feedback)return;
  feedback.textContent=message;
  feedback.hidden=!message;
  if(message){input.setAttribute('aria-invalid','true');}
  else{input.removeAttribute('aria-invalid');}
}
function showContactErrors(){
  const issues=checkoutIssues();
  const messages={
    name:t('कृपया अपना पूरा नाम लिखें।','Enter your full name.'),
    mobile:t('कृपया सही 10 अंकों का भारतीय मोबाइल नंबर लिखें।','Enter a valid 10-digit Indian mobile number.'),
    pickupAddress:t('पता 280 अक्षरों के भीतर और सही रूप में लिखें।','Use a valid address of up to 280 characters.'),
    village:t('कृपया गाँव का सही नाम लिखें।','Enter your village name.'),
    pin:t('कृपया सही 6 अंकों का पिन कोड लिखें।','Enter a valid 6-digit PIN code.'),
    address:t('पूरा पता लिखें और गाँव, पिन व पता कुल 280 अक्षरों के भीतर रखें।','Enter the full address and keep the combined address within 280 characters.')
  };
  for(const field of ['name','mobile','village','pin','address','pickupAddress'])fieldError(field,issues.includes(field)?messages[field]:'');
  if(issues.length){
    const first=$('#delivery [name="'+issues[0]+'"]');
    first?.focus();
    return false;
  }
  return true;
}
function requireCompleteEstimate(){
  if(canIssue())return true;
  if(list.length && canProceed(totals()) && stage!==1){
    move(1);
    notice(t('बिल बनाने के लिए नाम, मोबाइल और डिलीवरी का ज़रूरी पता भरें।','Complete your name, mobile number and required delivery details to generate the estimate.'));
  }
  return false;
}
function requireRegistered(){
  if(!requireCompleteEstimate())return false;
  if(!registered()){notice(t('पहले पर्ची दर्ज करें।','Register your estimate first.'));return false;}
  return true;
}
function registerMessage(code){
  const dictionary={
    STAFF_DENIED:t('दुकान मोड की अनुमति खत्म हुई। नया कोड लगाएँ।','Shop authorization expired. Apply a current code.'),
    STAFF_INCOMPLETE:t('सभी दाम और डिलीवरी शुल्क तय करें।','Complete all prices and delivery fee.'),
    STAFF_CONFLICT:t('पिछली पर्ची पहले रजिस्टर में जाँचें। नई बिक्री के लिए नई पर्ची बनाएँ।','Check the earlier estimate in the register before starting a new sale.'),
    DELIVERY_CHANGED:t('डिलीवरी शुल्क बदल गया है। पर्ची फिर जाँचें।','Delivery settings changed. Review the estimate again.'),
    PIN_MISMATCH:t('इस गाँव का सही पिन कोड लिखें।','Enter the correct PIN code for this village.'),
    PRICE_CHANGED:t('दाम, सामान या ऑफर बदले हैं। फिर जाँचें।','Prices, items or offers changed. Review them again.'),
    REQUEST_CONFLICT:t('पुरानी पर्ची से जानकारी मेल नहीं खाती। नया नंबर बनाएँ।','The earlier request differs. Create a new reference.'),
    REFERENCE_CONFLICT:t('यह पर्ची नंबर पहले से दर्ज है। नया नंबर बनाएँ।','This reference is already registered. Create a new reference.'),
    QUANTITY_LIMIT:t('एक साइज़ की अधिकतम मात्रा '+quantityLimit()+' है।','Maximum quantity per variant: '+quantityLimit()+'.'),
    FULFILMENT_UNAVAILABLE:t('यह डिलीवरी विकल्प अभी उपलब्ध नहीं है।','This fulfilment option is currently unavailable.'),
    DELIVERY_MINIMUM:t('होम डिलीवरी के लिए सामान का न्यूनतम जोड़ पूरा नहीं है।','The minimum items total for home delivery has not been met.'),
    ORDER_UNAVAILABLE:t('अभी ऑनलाइन ऑर्डर नहीं हो पा रहा है। कृपया दुकान से संपर्क करें। आपकी पर्ची सुरक्षित है।','Online ordering is currently unavailable. Please contact the shop. Your list is saved.'),
    RATE_LIMIT:t('अभी नए ऑर्डर की सीमा पूरी हो गई है। आपका सामान सूची में सुरक्षित है। कुछ देर बाद फिर कोशिश करें, या दुकान से संपर्क करें।','The order limit has been reached. Your items are still in your list. Please try again later or contact the shop.'),
    BAD_REQUEST:t('पर्ची की जानकारी जाँचें।','Check the estimate details.'),
    BAD_CONTACT:t('नाम, मोबाइल और पता जाँचें।','Check your contact details.'),
    DATA_UNAVAILABLE:t('दुकान के दाम या ऑफर अभी नहीं जाँच पाए।','Shop prices or offers could not be verified.'),
    PICKUP_ADDRESS_UNAVAILABLE:t('वैकल्पिक पता अभी दर्ज नहीं हो सका। फिर कोशिश करें या दुकान से संपर्क करें।','The optional pickup address could not be registered yet. Retry or contact the shop.'),
    REGISTER_UNAVAILABLE:t('दुकान का रजिस्टर अभी उपलब्ध नहीं है।','The shop register is temporarily unavailable.')
  };
  return dictionary[code]||t('पर्ची दर्ज होने की पुष्टि नहीं मिली। फिर कोशिश करें; डुप्लिकेट नहीं बनना चाहिए।','Registration could not be confirmed. Retry the same request; it will not create a second record.');
}
async function registerCurrent(button,autoRetryConflict=false){
  if(!registryEnabled||!requireCompleteEstimate()||revisionNeeded())return false;
  if(staffRecovery()&&!staff.active){notice(registerMessage('STAFF_DENIED'));return false;}
  if(staff.active&&(!offerVerified||totals().missing||currentDeliveryQuote().feePaise===null)){notice(registerMessage('STAFF_INCOMPLETE'));return false;}
  if(registered())return true;
  if(!registerDemo&&!validRegisterEndpoint(REGISTER_ENDPOINT)){notice(registerMessage('REGISTER_UNAVAILABLE'));return;}
  const done=waitingButton(button,t('ऑर्डर तैयार हो रहा है…','Preparing order…'));
  if(!await refresh()||!canIssue()){done();return;}
  const issue=orderIssue();if(issue&&!pendingExactAttempt()&&!registered()){done();notice(registerMessage(issue));return;}
  if(revisionNeeded()){done();show();return false;}
  const fingerprint=registrationFingerprint(),reference=estimate.number;
  busy=true;
  let response,code,active;
  try{
    // Persist only the opaque key and a salted payload hash across tab closure,
    // never the name, phone, or address. Re-entering exactly the same details
    // after a lost connection recovers the same idempotency key.
    if(!registration){
      let previous=null;try{previous=JSON.parse(refStorage.getItem(attemptKey));}catch{}
      if(previous?.reference===reference&&/^[a-f0-9]{32}$/.test(previous.requestId)){
        const same=await digest(previous.requestId+'|'+fingerprint)===previous.hash;
        registration={fingerprint,requestId:previous.requestId,ack:null,conflict:!same};
        if(!same){code='REQUEST_CONFLICT';return;}
      }else registration={fingerprint,requestId:requestId(),ack:null,conflict:false};
    }
    active=registration;
    const payload=registrationPayload(active.requestId);
    const hash=await digest(active.requestId+'|'+fingerprint);
    refStorage.setItem(attemptKey,JSON.stringify({reference,requestId:active.requestId,hash,...(staff.active?{staff:true}:{})}));
    rememberSession();
    const sampleCatalogue=catalogue.map(p=>({...p,sizes:p.sizes.map((s,i)=>{const occurrence=p.sizes.slice(0,i).filter(x=>x.name===s.name).length;const v=staff.overrides(list).find(x=>x.productId===p.id&&x.brand===p.brand&&x.size===s.name&&x.occurrence===occurrence&&x.unit===p.unit);return v?{...s,mrp:v.sellingPaise/100}:s;})}));
    response=staff.active?await handoff.submit(payload,staff.overrides(list),walkInSale()?saleAttempt?.payment:undefined):await demoRegistration(payload,sampleCatalogue,rules,deliverySettings,(storeControls?.minDelivery??0)*100);
    if(registration!==active||estimate?.number!==reference)return;
    if(matchingAck(response,payload)){active.ack=response;}
    else {code=response?.code||'RETRY';if(!staff.active&&payload.version===2&&code==='BAD_REQUEST')code='PICKUP_ADDRESS_UNAVAILABLE';if(['REFERENCE_CONFLICT','REQUEST_CONFLICT'].includes(code))active.conflict=true;}
  }catch(err){
    code=err?.code||err?.message||'RETRY';
    if(active&&['REFERENCE_CONFLICT','REQUEST_CONFLICT'].includes(code))active.conflict=true;
  }
  finally{
    busy=false;done();
    if(estimate?.number===reference){
      show();
      if(code&&!(autoRetryConflict&&registration?.conflict))notice(registerMessage(code));else if(registration?.ack)notice(registerDemo?t('नमूना पर्ची सुरक्षित दर्ज हुई।','Sample estimate registered.'):t('पर्ची दुकान के रजिस्टर में सुरक्षित दर्ज हुई।','Estimate registered with the shop.'));
    }
  }
  return registered()&&canIssue()&&readReference(refStorage)?.number===reference&&JSON.stringify(read())===JSON.stringify(list);
}
async function reviseReference(button,label=t('पर्ची तैयार हो रही है…','Preparing estimate…')){
  if(!registryEnabled||!canIssue()||!revisionNeeded())return false;
  if(readReference(refStorage)?.number!==estimate.number){await load();return false;}
  const done=button?waitingButton(button,label):()=>{};
  busy=true;
  try{
    const previous=estimate.number;
    estimate=await renewReference(refStorage,previous);
    // Delete only the abandoned attempt, not a newer attempt made by another tab.
    try{if(JSON.parse(refStorage.getItem(attemptKey))?.reference===previous)refStorage.removeItem(attemptKey);}catch{}
    registration=null;notice();show();
    return canIssue()&&readReference(refStorage)?.number===estimate.number&&JSON.stringify(read())===JSON.stringify(list);
  }catch{await load();notice(t('पर्ची फिर तैयार नहीं हो पाई। कोशिश करें।','Could not prepare a fresh estimate. Try again.'));return false;}
  finally{busy=false;done();}
}

async function prepareExportReference(button){
  if(saleEnabled()&&!saleConfirmed()){notice(t('पहले बिक्री और भुगतान दर्ज करें।','Record the sale and payment first.'));return false;}
  if(!requireCompleteEstimate())return false;
  if((staff.active||staffRecovery())&&!registered()){notice(t('पहले पर्ची दर्ज करें।','Register the shop estimate first.'));return false;}
  if(!registryEnabled)return true;
  if(!registration){
    let previous;try{previous=JSON.parse(refStorage.getItem(attemptKey));}catch{}
    // A freshly opened tab may recover an old attempt even without contact
    // details in session storage. Never export different details under its ID.
    if(previous?.reference===estimate.number&&/^[a-f0-9]{32}$/.test(previous.requestId)){
      busy=true;
      try{
        const fingerprint=registrationFingerprint();
        const same=await digest(previous.requestId+'|'+fingerprint)===previous.hash;
        if(!same&&canIssue()&&estimate?.number===previous.reference)
          registration={fingerprint,requestId:previous.requestId,ack:null,conflict:true};
      }catch{notice(t('पर्ची की जाँच नहीं हो पाई। फिर कोशिश करें।','Could not check the estimate. Try again.'));return false;}
      finally{busy=false;}
    }
  }
  if(revisionNeeded())return reviseReference(button);
  return canIssue();
}

document.addEventListener('input', ({target:f}) => {
  if (f.matches('[data-qty]')) {
    if(busy || !f.isConnected)return;
    const n = Number(f.dataset.qty);
    if (/^[1-9]\d{0,3}$/.test(f.value)) {
      if(Number(f.value)>quantityLimit()&&Number(f.value)>list[n].qty){f.value=list[n].qty;notice(registerMessage('QUANTITY_LIMIT'));return;}
      const next = list.slice();
      next[n] = {...next[n],qty:Number(f.value)};
      try {write(next);} catch {notice(t('बदलाव सेव नहीं हुआ।','Could not save changes.'));return;}
      list = next;
      const info = totals();
      const row = info.rows[n];
      const amount=f.closest('.line').querySelector('.amount');
      amount.textContent=row.rate?money(row.amount):row.blocked?t('उपलब्ध नहीं','Unavailable'):row.invalidAmount?t('राशि जाँचें','Check amount'):t('दाम पूछें','Ask shop');
      amount.classList.toggle('warning',!row.rate);
      f.closest('.line').querySelector('.count').textContent = row.qty+' '+unit(row.unit);
      f.closest('.line').querySelector('[data-minus]').disabled = row.qty===1;
      f.closest('.line').querySelector('[data-plus]').disabled = row.qty>=quantityLimit();
      $('#price-breakdown').innerHTML=priceBreakdown(billData(info));
      const feedback=$('.offer-feedback');if(feedback){feedback.textContent=offerFeedback(info);feedback.classList.toggle('has-saving',!!info.offer.discountPaise);}
      displayedOffer=offerFingerprint(info);
      rememberSession();
      if(info.overflow||f.closest('.line').querySelector('.rate').dataset.price!==String(!!row.rate))show();
      highlight(n);
    }
    return;
  }
  if(!f.closest('#delivery')) return;
  if(!['method','name','mobile','village','pin','address','pickupAddress','note'].includes(f.name))return;
  details[f.name] = f.value;
  if(f.name === 'method') {
    syncWalkInFields();
    $('#place').hidden = !delivery();
    $('#pickup-place').hidden = delivery();
    clearInactiveAddress(details);
    const pickupInput=$('#pickup-address');pickupInput.disabled=delivery();
    if(delivery()){pickupInput.value='';fieldError('pickupAddress');}
    for(const key of ['village','pin','address']){
      const input=$('#delivery [name="'+key+'"]');
      input.disabled=!delivery();input.required=delivery();
      if(!delivery()){input.value='';fieldError(key);}
    }
  }
  if(['name','mobile','village','pin','address','pickupAddress'].includes(f.name))fieldError(f.name);
  if(['village','pin'].includes(f.name))fieldError('address');
  updateDeliveryFeeFeedback();
  rememberSession();
});
function waitingButton(button, label) {
  const previous=button.innerHTML;
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  button.innerHTML='<span class="spinner" aria-hidden="true"></span>'+label;
  return ()=>{
    button.disabled=false;
    button.removeAttribute('aria-busy');
    button.innerHTML=previous;
  };
}
function applyCode(raw) {
  const code=normalizeCode(raw);
  if(typeof raw==='string'&&raw.trim().toUpperCase().startsWith('STAFF-')){
    const field=$('#offer-code');if(field)field.value=requestedCode;
    if(!staffAllowed){notice(t('दुकान मोड केवल असली ऐप में उपलब्ध है।','Shop mode is available only in the production app.'));return;}
    if(!STAFF_CODE.test(code||'')){notice(t('नया एडमिन कोड जाँचें।','Check the current admin code.'));return;}
    if(unlocking||busy||orderInFlight)return;
    const reference=estimate?.number;unlocking=true;
    handoff.unlock(code).then(r=>{if(r.ok&&estimate?.number===reference){staff.enable();saleCapable=r.paymentAvailable===true;walkInCapable=r.walkInAvailable===true;staffReference=reference;move(0);notice(t('दुकान मोड चालू।','Shop mode unlocked.'));}else{if(r.ok)handoff.close();notice(t('दुकान मोड नहीं खुला। नया कोड, नमूना कोड जाँचें।','Shop mode unavailable. Check current code, the sample code.'));}}).finally(()=>{unlocking=false;});return;
  }
  if(!code){
    const feedback=$('.offer-feedback');
    feedback.textContent=t('सही ऑफर कोड डालें।','Enter a valid offer code.');
    feedback.classList.remove('has-saving');
    return;
  }
  requestedCode=code;
  show();
  const field=$('#offer-code');field?.focus({preventScroll:true});
  if(totals().offer.status==='applied'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('.net-row')?.classList.add('updated');
}
function staffFeedback(index,message,error=false){
  const form=$('[data-staff-line="'+index+'"]');if(!form)return;
  const status=form.querySelector('.staff-save-feedback');status.textContent=message;status.classList.toggle('is-error',error);
  form.querySelector('input').setAttribute('aria-invalid',String(error));
}
function staffRenderAt(index,message){const selector='#staff-rate-'+index,before=$(selector)?.getBoundingClientRect().top;show();const field=$(selector);
  if(field){field.closest('form').querySelector('button[type=submit]').focus({preventScroll:true});if(Number.isFinite(before))window.scrollBy({top:field.getBoundingClientRect().top-before,behavior:'instant'});staffFeedback(index,message);}
}
document.addEventListener('submit',async e=>{
  e.preventDefault();
  if(e.target.matches('[data-staff-line]')){
    if(busy||orderInFlight||stage!==0||!staff.active)return;
    const index=Number(e.target.dataset.staffLine),row=list[index];
    if(!row||!staff.set(priceRow(row,catalogue,catalogueVerified),new FormData(e.target).get('rate'),catalogueVerified)){staffFeedback(index,t('सही दाम भरें।','Enter a valid price.'),true);return;}
    staffRenderAt(index,t('✓ दाम सेव हो गया','✓ Price saved'));return;
  }
  if(e.target.id==='offer-form'){if(!busy&&stage===0)applyCode(new FormData(e.target).get('code'));return;}
  if (busy || e.target.id!=='delivery' || stage!==1) return;
  const data = new FormData(e.target);
  for (const k of ['name','mobile','village','pin','address','pickupAddress','note','method']) {
    if (data.has(k)) details[k]=String(data.get(k));
  }
  clearInactiveAddress(details);
  if(methodIssue(details.method)||!data.has('method')){notice(registerMessage(methodIssue(details.method)||'FULFILMENT_UNAVAILABLE'));return;}
  if(!showContactErrors())return;
  if(!deliveryQuoteAllowed()){notice(registerMessage(currentDeliveryQuote().code));updateDeliveryFeeFeedback();return;}
  details.name=details.name.trim();
  details.mobile=normalizeMobile(details.mobile)||'';
  details.address=details.address.trim();details.pickupAddress=details.pickupAddress.trim();
  if(delivery()){details.village=details.village.trim();details.pin=normalizePin(details.pin);}
  rememberSession();
  const form = e.target;
  const done=waitingButton(form.querySelector('[type=submit]'),t('जाँच रहे हैं…','Checking…'));
  const inputs = form.querySelectorAll(':enabled');
  inputs.forEach(f=>{ f.disabled=true; });
  const verified = await refresh();
  inputs.forEach(f=>{ f.disabled=false; });
  done();
  if(verified && stage===1 && !methodIssue(details.method) && checkoutIssues().length===0&&deliveryQuoteAllowed()) move(2);
});
document.addEventListener('change',({target:f})=>{
  if (f.matches('[data-qty]') && f.isConnected && !busy) {
    const n = Number(f.dataset.qty);
    if (!list[n])return;
    if (+f.value !== list[n].qty) update(n, /^\d+$/.test(f.value)? Number(f.value):0);
    else f.value = list[n].qty;
  }
});
document.addEventListener('click',async e=>{
  const b = e.target.closest('button');
  if (!b || b.type==='submit' && b.form) return;
  const d = b.dataset;
  if (b.id==='jump') return reveal($('#actions'));
  if (busy||orderInFlight) return;
  if ('trackRetry' in d&&trackingStore){void beginTracking()?.catch(()=>{});return;}
  if ('trackOpen' in d&&trackingStore&&registered()&&!revisionNeeded()){const entry=trackingStore.read(estimate.number);if(entry?.state==='ready')location.assign(trackingLink(entry.token));return;}
  if('staffLock' in d&&stage===0){lockStaff();move(0);return;}
  if('staffReset' in d&&stage===0&&staff.active){const i=Number(d.staffReset);staff.reset(list[i]);staffRenderAt(i,t('मूल दाम लागू','Original price restored'));return;}
  if ('removeOffer' in d && stage===0){requestedCode='';show();return;}
  if ('publicCode' in d && stage===0){
    if(offerVerified&&storeControls?.offers!==false&&publicCouponRules(rules).some(rule=>rule.code===d.publicCode))applyCode(d.publicCode);
    else {show();notice(t('यह ऑफर अब चालू नहीं है।','This offer is no longer active.'));}
    return;
  }
  if ('resetDemo' in d && demo){write([]);clearDetails();write(demoList());load();return;}
  if ('retry' in d) {const done=waitingButton(b,t('जाँच रहे हैं…','Checking…'));await load();done();return;}
  if ('acceptPrices' in d) {
    if(!catalogueVerified)return;
    const next=list.map((row,i)=>{const pricedRow=priced(row);return pricedRow.changed?{...row,price:pricedRow.latest===null?0:pricedRow.latest/100}:row;});
    if(save(next))notice(t('नए दाम सेव हो गए।','Updated prices saved.'));
    return;
  }
  if (b.id==='locale') {
    const language = t('en','hi');
    document.documentElement.lang = language;
    try {sessionStorage.setItem('ve-inline-review-language', language);} catch {}
    if(estimate || !list.length){notice();show();} else location.reload();
  }
  if ('stage' in d) {const next=Number(d.stage);if(next===0||next===1&&canProceed(totals()))move(next);}
  if ('plus' in d || 'minus' in d) {
    const i = Number(d.plus ?? d.minus);
    update(i,list[i].qty+('plus' in d?1:-1));
    $(`[data-${'plus' in d?'plus':'minus'}="${i}"]`)?.focus({preventScroll:true});
  }
  if ('remove' in d) {
    staff.reset(list[Number(d.remove)]);
    const old = list, oldEstimate = estimate;
    confirmingNew=false;
    if(save(list.filter((r,i)=>i!==Number(d.remove)))) {
      undo = {list:old,estimate:oldEstimate};
      $('#alerts').innerHTML = t('सामान हटा दिया।','Item removed.')+' <button data-undo>'+t('वापस जोड़ें','Undo')+'</button>';
      $('#alerts').scrollIntoView({block:'nearest'});
    }
  }
  if ('undo' in d && undo) {save(undo.list,undo.estimate);undo=null;}
  if ('new' in d || 'cancelNew' in d) {
    confirmingNew='new' in d;
    const section=$('#actions section');
    const panel=section.querySelector('.new-list,.new-confirm');
    panel.outerHTML=newButton();
    section.querySelector(confirmingNew?'[data-cancel-new]':'[data-new]').focus({preventScroll:true});
    return;
  }
  if ('confirmNew' in d) {
    confirmingNew=false;
    if (save([])) {
      lockStaff();stage=0;undo=null;
      clearDetails();
      if(demo){write(demoList());load();return;}
      show();
      notice(t('नई पर्ची तैयार है। सामान जोड़ें।','Your new list is ready. Add items.'));
      reveal($('#steps'));
    }
    return;
  }
  if ('copyNumber' in d) {
    try {
      await navigator.clipboard.writeText(estimate.number);
      b.innerHTML=icon('check');
      b.setAttribute('aria-label',t('नंबर कॉपी हो गया','Number copied'));
      setTimeout(()=>{if(b.isConnected){b.innerHTML=icon('copy');b.setAttribute('aria-label',t('पर्ची नंबर कॉपी करें','Copy estimate number'));}},1400);
    } catch {
      const range=document.createRange();
      range.selectNodeContents($('#estimate-number'));
      const selection=window.getSelection();
      selection.removeAllRanges();selection.addRange(range);
      notice(t('नंबर चुन दिया गया है। इसे कॉपी करें।','Number selected. Copy it now.'));
    }
    return;
  }
  if ('pdf' in d) {
    if (b.disabled || !await prepareExportReference(b)) return;
    const button=$('[data-pdf]')||b;
    const done=waitingButton(button,t('बन रहा है…','Preparing…'));
    try {
      if (!await refresh() || !canExport()) return;
      const data=billData(totals());
      // Keep short A4 estimates compact while wrapping long names naturally.
      data.buyer=deliveryLines(true);
      const snapshot=JSON.stringify(list),salePrintKey=JSON.stringify(saleLines());
      const logo=$('.brand img');
      data.rows=data.rows.map(r=>({...r,qtyText:r.qty+' '+unit(r.unit),
        priceText:r.rate?money(r.rate):'—',amountText:r.rate?money(r.amount):data.ask}));
      const {makePDF}=await import('./bill-sale-pdf.js');
      const blob=await makePDF(data,logo);
      if (!button.isConnected || salePrintKey!==JSON.stringify(saleLines()) || !canExport() || offerFingerprint(totals())!==displayedOffer || JSON.stringify(list)!==snapshot ||
          readReference(refStorage)?.number!==data.reference || JSON.stringify(read())!==snapshot) return;
      notice();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=data.reference+(demo?'-DEMO':'')+'.pdf';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    } catch (error) {
      console.warn('Estimate PDF export failed', error.name, error.message);
      notice(t('PDF नहीं बना। प्रिंट से सेव करने की कोशिश करें।','PDF unavailable. Try saving through Print.'));
    } finally {
      done();
    }
    return;
  }
  if ('print' in d) {
    if(!await prepareExportReference(b))return;
    const done=waitingButton($('[data-print]')||b,t('जाँच रहे हैं…','Checking…'));
    const ready = await refresh();
    done();
    if (ready && canExport()) {notice();show();window.print();}
  }
  if ('copy' in d) {
    if(demo||staging||!requireRegistered())return;
    if(!await refresh()||!canExport())return;
    const f = $('#message textarea');
    f.select();
    try {await navigator.clipboard.writeText(f.value);b.textContent=t('कॉपी हो गया','Copied');}
    catch {b.textContent=t('चुना हुआ मैसेज कॉपी करें','Copy the selected text');}
  }
  if ('send' in d) {
    if(staging){notice(t('यह प्रीव्यू है। ऑर्डर के लिए दुकान की असली वेबसाइट खोलें।','This is a preview. Use the shop’s live website to place an order.'));return;}
    if((demo&&!registerDemo)||!requireCompleteEstimate())return;
    if(staffRecovery()&&!staff.active){notice(registerMessage('STAFF_DENIED'));return;}
    const shopOrder=staff.active;
    if(shopOrder&&revisionNeeded()){notice(registerMessage('STAFF_CONFLICT'));return;}
    if(shopOrder&&(!offerVerified||totals().missing||currentDeliveryQuote().feePaise===null)){notice(registerMessage('STAFF_INCOMPLETE'));return;}
    const policyIssue=orderIssue();if(policyIssue&&!pendingExactAttempt()&&(!registryEnabled||!registered())){notice(registerMessage(policyIssue));return;}
    orderInFlight=true;
    try{
      // Explicit order click authorizes a new public reference if this estimate
      // was previously used or edited. No extra action required from the buyer.
      if(revisionNeeded()&&!await reviseReference(b))return;
      if(registryEnabled&&!registered()){
        let acknowledged=await registerCurrent($('[data-send]')||b,!shopOrder);
        // Only a definite reference/request conflict permits one automatic
        // renewal and retry. Timeouts, unavailable data and other failures
        // retain the exact reference and idempotency key to prevent duplicates.
        if(!shopOrder&&!acknowledged&&registration?.conflict&&canIssue()){
          if(!await reviseReference($('[data-send]')||b))return;
          acknowledged=await registerCurrent($('[data-send]')||b,false);
        }
        if(!acknowledged)return;
      }else{
        const done=waitingButton($('[data-send]')||b,t('ऑर्डर तैयार हो रहा है…','Preparing order…'));
        const ready=await refresh();
        done();
        if(!ready||!canIssue())return;
        const issue=orderIssue();if(issue&&(!registryEnabled||!registered())){notice(registerMessage(issue));return;}
      }
    if(!registered()||!canIssue()||revisionNeeded()||readReference(refStorage)?.number!==estimate?.number||JSON.stringify(read())!==JSON.stringify(list))return;
    if(shopOrder){notice(t('पर्ची दर्ज हो गई। अब प्रिंट या PDF लें।','Shop estimate saved. Print or save the PDF.'));return;}
    if(demo||staging){
      notice(t('टेस्ट पर्ची दर्ज हुई। WhatsApp मैसेज नीचे देखें।','Test estimate registered. Preview the WhatsApp message below.'));
      const preview=$('#message');if(preview){preview.open=true;preview.scrollIntoView({block:'nearest'});}
      return;
    }
    if(trackingStore&&registration?.ack){
      const ref=estimate.number;
      const done=waitingButton($('[data-send]')||b,t('ऑर्डर तैयार हो रहा है…','Preparing order…'));
      try{await finishTrackingBeforeWhatsApp(()=>beginTracking(),3500);}finally{done();}
      if(estimate?.number!==ref||!registered()||!canIssue()||revisionNeeded()||readReference(refStorage)?.number!==ref||JSON.stringify(read())!==JSON.stringify(list))return;
    }
    notice();
    const url = '#cart-preview-note?text='+encodeURIComponent(message());
    if(url.length>7500) {
      $('#message').open = true;
      if (!$('#message a')) $('#message').insertAdjacentHTML('beforeend','<a class="plain" href="#cart-preview-note">WhatsApp →</a>');
      notice(t('लंबी पर्ची है। मैसेज कॉपी करके WhatsApp में पेस्ट करें।','Long list. Copy the message and paste it in WhatsApp.'));
      $('#message summary').textContent = t('मैसेज कॉपी करके WhatsApp में पेस्ट करें।','Copy and paste the message in WhatsApp.');
      $('#message').scrollIntoView();
    } else return;
    }finally{orderInFlight=false;}
  }
});
try {document.documentElement.lang = sessionStorage.getItem('ve-inline-review-language') === 'en'?'en':'hi';} catch {}
window.addEventListener('storage',e=>{if(!demo&&(e.key===key || e.key===referenceKey || !e.key)) {lockStaff();stage=0;undo=null;confirmingNew=false;load();}});
window.addEventListener('pageshow',e=>{if(e.persisted){lockStaff();stage=0;load();}});
const paymentMethods=["cash","upi","bank"];
function blankPayment(){return {mode:'',amounts:{cash:'',upi:'',bank:''},note:'',printNote:false};}
function parsePaymentAmount(raw){
  if(typeof raw!=='string')return null;
  const s=raw.trim();if(s==='')return 0;
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(s))return null;
  const [whole,fraction='']=s.split('.');
  const value=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(value)?value:null;
}
function evaluatePayment(total,draft){
  if(!Number.isSafeInteger(total)||total<=0)return {ok:false,error:'total'};
  if(!['full','partial','unpaid'].includes(draft.mode))return {ok:false,error:'mode'};
  const entries=paymentMethods.map(method=>({method,paise:parsePaymentAmount(draft.amounts[method])}));
  if(entries.some(e=>e.paise===null))return {ok:false,error:'amount'};
  const paid=entries.reduce((s,e)=>s+e.paise,0);
  if(!Number.isSafeInteger(paid)||paid>total)return {ok:false,error:'excess'};
  if(draft.mode==='unpaid'&&paid!==0||draft.mode==='full'&&paid!==total||draft.mode==='partial'&&(paid<=0||paid>=total))return {ok:false,error:'modeAmount'};
  const note=typeof draft.note==='string'?draft.note.trim():'';
  if(note.length>180||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))return {ok:false,error:'note'};
  return {ok:true,paid,due:total-paid,entries:entries.filter(e=>e.paise>0),printNote:draft.printNote===true?note:''};
}
function salePaymentPayload(total,draft){
 const r=evaluatePayment(total,draft);if(!r.ok)return null;
 return {mode:draft.mode,allocations:r.entries.map(e=>({method:e.method.toUpperCase(),amount:e.paise})),note:draft.note.trim().replace(/[\r\n\t]/g,' ')};
}
function validSaleAck(a,reference,total,paid){
 return a?.ok===true&&a.reference===reference&&Number.isSafeInteger(total)&&Number.isSafeInteger(paid)&&paid>=0&&paid<=total&&
 a.totalPaise===total&&a.paidPaise===paid&&a.duePaise===total-paid;
}
function saleFileNames(ref,format,count,sample){
 if(!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(ref)||!Number.isSafeInteger(count)||count<1||count>100)throw Error('FILE');
 const stem=ref+(sample?'-DEMO':'');
 if(format==='pdf'&&count===1)return [stem+'.pdf'];
 if(format==='jpg')return Array.from({length:count},(_,i)=>stem+(count>1?'-page-'+(i+1):'')+'.jpg');
 throw Error('FILE');
}
function shareCustomerNumber(mobile){
  return typeof mobile==='string'&&/^[6-9]\d{9}$/.test(mobile)?'+91'+mobile:null;
}

 let saleCapable=false,walkInCapable=false,saleDraft=blankPayment(),saleAttempt=null,saleAck=null,saleBusy=false,saleKey='',saleMessage='',shareReady=null,shareBusy=false,shareMessage='';
 function clearSale(){saleCapable=false;walkInCapable=false;saleDraft=blankPayment();saleAttempt=null;saleAck=null;saleKey='';saleMessage='';shareReady=null;shareMessage='';}
 function saleEnabled(){return staff.active&&staffAllowed&&saleCapable;}
 function walkInAllowed(){return saleEnabled()&&walkInCapable&&!delivery();}
 function walkInSale(){return walkInAllowed()&&!details.name.trim()&&!String(details.mobile||'').trim()&&!details.pickupAddress.trim();}
 function syncWalkInFields(){if(stage!==1)return;const optional=walkInAllowed();for(const id of ['customer-name','customer-mobile']){const el=$('#'+id);if(el)el.required=!optional;}for(const el of document.querySelectorAll('[data-walk-in-required]'))el.hidden=optional;const hint=$('#walk-in-hint');if(hint)hint.hidden=!optional;}
 function saleTotal(info=totals()){
  const fee=currentDeliveryQuote(info).feePaise,total=info.offer.netPaise+fee;
  return canProceed(info)&&!info.missing&&Number.isSafeInteger(fee)&&Number.isSafeInteger(total)&&total>0?total:null;
 }
 function saleFingerprint(){return saleEnabled()&&stage===2&&estimate?registrationFingerprint():'';}
 function sameCart(){try{return readReference(refStorage)?.number===estimate?.number&&JSON.stringify(read())===JSON.stringify(list);}catch{return false;}}
 function saleConfirmed(){return !!saleAck&&saleAttempt?.key===saleFingerprint()&&registered()&&sameCart();}
 function syncSale(){
  const key=saleFingerprint();
  if(key!==saleKey&&!saleAttempt){saleDraft=blankPayment();saleMessage='';shareReady=null;}
  saleKey=key;
  if(shareReady&&shareReady.key!==shareSnapshot())shareReady=null;
 }
 function saleLines(){
  if(!saleConfirmed())return [];
  const p=saleAttempt.payment,n={CASH:t('नकद','Cash'),UPI:'UPI',BANK:t('बैंक','Bank')};
  return [demo?t('नमूना भुगतान — असली रसीद नहीं','SAMPLE PAYMENT — NOT A REAL RECEIPT'):t('दुकान में दर्ज भुगतान','Payment recorded by shop'),
    t('कुल','Total')+' '+money(saleAck.totalPaise)+' · '+t('जमा','Paid')+' '+money(saleAck.paidPaise)+' · '+t('बाकी','Due')+' '+money(saleAck.duePaise),
    ...(p.allocations.length?[p.allocations.map(a=>n[a.method]+' '+money(a.amount)).join(' · ')]:[]),
    ...(saleDraft.printNote&&p.note?[t('नोट: ','Note: ')+p.note]:[])];
 }
 function salePanel(info){
  if(!saleEnabled()||stage!==2)return '';
  const total=saleTotal(info),locked=!!saleAttempt||saleBusy,confirmed=saleConfirmed(),r=evaluatePayment(total,saleDraft);
  if(total===null)return '<p class="ve-store-notice">'+t('पहले सभी दाम व डिलीवरी शुल्क तय करें।','Complete all prices and delivery charges first.')+'</p>';
  const dis=locked?' disabled':'',names={cash:t('नकद','Cash'),upi:'UPI',bank:t('बैंक','Bank')};
  return '<section class="payment-review" aria-label="'+t('भुगतान','Payment')+'">'+
   '<div class="payment-head"><span class="payment-mark" aria-hidden="true">₹</span><div><h3>'+t('भुगतान','Payment')+'</h3><p>'+(confirmed?t('✓ बिक्री और भुगतान दर्ज','✓ Sale and payment recorded'):demo?t('केवल नमूना','Sample only'):t('ग्राहक की सहमति और वास्तविक जमा राशि','Customer agreement and actual amount received'))+'</p></div></div>'+
   (walkInSale()?'<p class="payment-private">'+t('बिना ग्राहक विवरण केवल पूरा भुगतान। उधार के लिए नाम और मोबाइल भरें।','Walk-in sale: full payment only. For credit, enter name and mobile.')+'</p>':'')+'<label for="sale-mode">'+t('भुगतान की स्थिति','Payment status')+'</label><select id="sale-mode"'+dis+'><option value="">'+t('चुनें','Choose')+'</option>'+
   [['full',t('पूरा भुगतान','Fully paid')],['partial',t('कुछ भुगतान','Partially paid')],['unpaid',t('पूरा बाकी','Unpaid')]].filter(([v])=>!walkInSale()||v==='full').map(([v,label])=>'<option value="'+v+'" '+(saleDraft.mode===v?'selected':'')+'>'+label+'</option>').join('')+'</select>'+
   '<div id="payment-methods" '+(['full','partial'].includes(saleDraft.mode)?'':'hidden')+'><p>'+t('एक या अधिक तरीकों से जमा राशि भरें।','Enter actual amounts by method.')+'</p>'+
   paymentMethods.map(m=>'<label class="payment-method">'+names[m]+'<input data-sale-method="'+m+'" inputmode="decimal" maxlength="12" placeholder="₹ 0" value="'+esc(saleDraft.amounts[m])+'"'+dis+'></label>').join('')+'</div>'+
   '<div class="payment-totals"><div><small>'+t('कुल राशि','Total')+'</small><strong>'+money(total)+'</strong></div><div><small>'+t('जमा','Paid')+'</small><strong id="sale-paid">'+(r.ok?money(r.paid):'—')+'</strong></div><div><small>'+t('बाकी','Due')+'</small><strong id="sale-due">'+(r.ok?money(r.due):'—')+'</strong></div></div>'+
   '<label for="sale-note">'+t('नोट (वैकल्पिक)','Note (optional)')+'</label><textarea id="sale-note" maxlength="180" rows="2"'+dis+'>'+esc(saleDraft.note)+'</textarea>'+
   '<label class="payment-print-choice"><input id="sale-print-note" type="checkbox" '+(saleDraft.printNote?'checked':'')+(saleBusy?' disabled':'')+'>'+t('नोट बिल पर भी छापें','Print note on bill')+'</label>'+
   '<p class="payment-private">'+t('नोट बिना चुने बिल पर नहीं छपेगा। बिना भुगतान का नोट सिर्फ बिल के लिए है।','Note is not printed unless selected. An unpaid note is bill-only.')+'</p>'+
   '<p id="sale-feedback" role="status">'+esc(saleMessage)+'</p>'+
   (confirmed?'':'<button type="button" class="primary" data-sale-submit '+(saleBusy||!r.ok?'disabled':'')+'>'+(saleBusy?t('दर्ज हो रहा है…','Recording…'):saleAttempt?t('वही भुगतान फिर जाँचें','Retry the same sale'):t('बिक्री पक्की करें और भुगतान दर्ज करें','Confirm sale & record payment'))+'</button>')+
   '</section>';
 }
 function updateSaleUI(){
  if(!saleEnabled()||stage!==2)return;
  const r=evaluatePayment(saleTotal(),saleDraft);
  if($('#sale-paid'))$('#sale-paid').textContent=r.ok?money(r.paid):'—';
  if($('#sale-due'))$('#sale-due').textContent=r.ok?money(r.due):'—';
  const btn=$('[data-sale-submit]');if(btn)btn.disabled=saleBusy||!r.ok||(walkInSale()&&saleDraft.mode!=='full');
  const feedback=$('#sale-feedback');if(feedback)feedback.textContent=saleMessage||(!r.ok&&saleDraft.mode?t('भुगतान की स्थिति और राशि जाँचें।','Check payment status and amount.'):'');
  const paper=$('#sale-paper');if(paper){const lines=saleLines();paper.replaceChildren(...lines.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));paper.hidden=!lines.length;}
  updateShareUI();
 }
 async function saveSale(){
  if(saleBusy||!saleEnabled()||stage!==2||saleConfirmed()||!canIssue()||!sameCart())return;
  const key=saleFingerprint(),total=saleTotal(),payload=salePaymentPayload(total,saleDraft);
  if(!key||!payload||walkInSale()&&payload.mode!=='full')return;
  if(saleAttempt&&(saleAttempt.key!==key||JSON.stringify(saleAttempt.payment)!==JSON.stringify(payload))){saleMessage=t('पहली बिक्री रजिस्टर में जाँचें।','Check the earlier sale in Orders and Payments.');updateSaleUI();return;}
  if(!saleAttempt&&!window.confirm(saleDraft.mode==='unpaid'?t('ग्राहक सहमत है और कोई भुगतान नहीं मिला है?','Confirm customer agreement and that no payment was received.'):t('ग्राहक सहमत है और आपने दिखाई गई जमा राशि वास्तव में प्राप्त की है?','Confirm that the customer agrees and the shown amount has actually been received.')))return;
  saleAttempt={key,payment:payload,total};saleBusy=true;orderInFlight=true;saleMessage=t('वही बिक्री दर्ज की जा रही है…','Recording the same sale…');show();
  try{
   if(!registered()&&!await registerCurrent($('[data-sale-submit]'),false))throw Error('REGISTER_RETRY');
   if(saleFingerprint()!==key||!registered()||!sameCart())throw Error('STALE');
   const paid=payload.allocations.reduce((n,a)=>n+a.amount,0);
   const result=await handoff.completeSale(estimate.number,payload);
   if(saleFingerprint()!==key||!sameCart())throw Error('STALE');
   if(!validSaleAck(result,estimate.number,total,paid))throw Error(result?.code||'PAYMENT_RETRY');
   saleAck={ok:true,reference:result.reference,totalPaise:result.totalPaise,paidPaise:result.paidPaise,duePaise:result.duePaise};saleMessage=t('✓ बिक्री दर्ज है। अब बिल भेजें या प्रिंट करें।','✓ Sale recorded. You can now share or print the bill.');
  }catch(error){
   const message=error?.message;
   saleMessage=(message==='INITIAL_CONFLICT'||message==='TOTAL_CHANGED')?t('रजिस्टर में पहले की रकम जाँचें। नया भुगतान न बनाएँ।','Review the existing order and payments. Do not create another payment.'):
    t('पुष्टि नहीं मिली। वही बिक्री फिर जाँचें; नया बिल बनाने से पहले रजिस्टर देखें।','Not acknowledged. Retry the same sale; check Orders and Payments before starting a new bill.');
  }finally{saleBusy=false;orderInFlight=false;show();}
 }
 function shareSnapshot(){
  const number=shareCustomerNumber(normalizeMobile(details.mobile));
  if(!saleConfirmed()||!number||!canIssue())return '';
  return JSON.stringify([saleFingerprint(),number,saleLines()]);
 }
 function saleSharePanel(){
  if(!saleConfirmed())return '';
  const number=shareCustomerNumber(normalizeMobile(details.mobile));
  if(!number)return '';
  return '<section class="payment-review bill-share"><div class="payment-head"><span class="payment-mark" aria-hidden="true">↗</span><div><h3>'+t('बिल भेजें','Send bill')+'</h3><p>'+t('ग्राहक का मोबाइल','Customer mobile')+': <strong>'+esc(number)+'</strong></p></div></div>'+
   '<div class="bill-share-actions"><button class="plain" type="button" data-sale-format="pdf">PDF</button><button class="plain" type="button" data-sale-format="jpg">'+t('तस्वीर (JPG)','Image (JPG)')+'</button></div>'+
   '<p id="sale-share-status" role="status"></p><div id="sale-share-files" hidden><button type="button" class="primary" data-sale-share>'+t('फ़ाइल शेयर करें','Share file')+'</button><div id="sale-downloads"></div></div>'+
   (demo?'<button type="button" class="plain" disabled>'+t('ग्राहक का WhatsApp · TEST में बंद','Customer WhatsApp · disabled in TEST')+'</button>':'')+
   '<p>'+t('WhatsApp में डाउनलोड किया बिल लगाएँ या शेयर में ग्राहक चुनें।','Attach the downloaded bill in the chat, or choose the customer in Share.')+'</p></section>';
 }
 function updateShareUI(){
  const key=shareSnapshot();if(shareReady&&shareReady.key!==key){shareReady=null;shareMessage='';}
  const status=$('#sale-share-status'),files=$('#sale-share-files');if(!status||!files)return;
  for(const b of document.querySelectorAll('[data-sale-format]'))b.disabled=shareBusy||!key;
  status.textContent=shareMessage;files.hidden=!shareReady;
  if(!shareReady)return;
  const native=$('[data-sale-share]');try{native.disabled=typeof navigator.canShare!=='function'||typeof navigator.share!=='function'||!navigator.canShare({files:shareReady.files});}catch{native.disabled=true;}
  if(native.disabled)status.textContent=t('फ़ाइल डाउनलोड करके भेजें।','Download the file to send it.');
  $('#sale-downloads').replaceChildren(...shareReady.files.map((file,i)=>{const b=document.createElement('button');b.type='button';b.className='plain';b.dataset.saleDownload=String(i);b.textContent=t('डाउनलोड ','Download ')+file.name;return b;}));
 }
 async function makeSaleShare(format){
  const key=shareSnapshot();if(!key||shareBusy||!['pdf','jpg'].includes(format))return;
  shareBusy=true;shareReady=null;shareMessage=t('बिल बन रहा है…','Preparing bill…');updateShareUI();
  try{
   if(!await refresh()||shareSnapshot()!==key)return;
   const data=billData(totals());data.buyer=deliveryLines(true);data.rows=data.rows.map(r=>({...r,qtyText:r.qty+' '+unit(r.unit),priceText:r.rate?money(r.rate):'—',amountText:r.rate?money(r.amount):data.ask}));
   const {makePDF}=await import('./bill-sale-pdf.js');
   const output=await makePDF(data,$('.brand img'),format),blobs=format==='pdf'?[output]:output,names=saleFileNames(data.reference,format,blobs.length,demo);
   if(shareSnapshot()!==key)return;
   shareReady={key,files:blobs.map((b,i)=>new File([b],names[i],{type:b.type}))};shareMessage=t('बिल तैयार है।','Bill ready.');
  }catch{shareMessage=t('बिल नहीं बना। फिर कोशिश करें।','Could not prepare bill. Try again.');}
  finally{shareBusy=false;updateShareUI();}
 }
 document.addEventListener('input',e=>{
  if(!saleEnabled()||stage!==2||saleAttempt||saleBusy)return;
  const m=e.target.dataset?.saleMethod;
  if(paymentMethods.includes(m))saleDraft.amounts[m]=e.target.value;
  else if(e.target.id==='sale-note')saleDraft.note=e.target.value;else return;
  updateSaleUI();
 });
 document.addEventListener('change',e=>{
  if(!saleEnabled()||stage!==2||saleBusy)return;
  if(e.target.id==='sale-print-note'){saleDraft.printNote=e.target.checked;updateSaleUI();return;}
  if(saleAttempt||e.target.id!=='sale-mode')return;
  saleDraft.mode=e.target.value;saleDraft.amounts={cash:'',upi:'',bank:''};
  if(saleDraft.mode==='full')saleDraft.amounts.cash=(saleTotal()/100).toFixed(2);
  $('#payment-methods').hidden=!['full','partial'].includes(saleDraft.mode);
  for(const m of paymentMethods)$('[data-sale-method="'+m+'"]').value=saleDraft.amounts[m];
  updateSaleUI();
 });
 document.addEventListener('click',async e=>{
  const b=e.target.closest?.('button');if(!b||b.disabled)return;
  if('saleSubmit' in b.dataset){e.stopImmediatePropagation();await saveSale();return;}
  if(saleBusy||(saleAttempt&&stage===2&&'stage' in b.dataset)){
   e.stopImmediatePropagation();notice(t('इस बिक्री को पहले रजिस्टर में जाँचें या नई पर्ची बनाएँ।','Check this sale in the register or start a new bill.'));return;
  }
  if(saleAttempt&&!saleAck&&'confirmNew' in b.dataset&&!window.confirm(t('क्या आपने पुराने ऑर्डर और जमा राशि रजिस्टर में जाँच ली है?','Have you checked the previous order and collection in the register?'))){e.stopImmediatePropagation();return;}
  if(b.dataset.saleFormat){e.stopImmediatePropagation();await makeSaleShare(b.dataset.saleFormat);return;}
  if(!('saleShare' in b.dataset)&&!('saleDownload' in b.dataset))return;
  e.stopImmediatePropagation();if(!shareReady||shareReady.key!==shareSnapshot()){updateShareUI();return;}
  if('saleShare' in b.dataset){try{await navigator.share({files:shareReady.files,title:demo?'Vishwakarma Enterprises — DEMO':'Vishwakarma Enterprises'});shareMessage=t('शेयर अनुरोध पूरा हुआ।','Share request completed.');}catch(error){if(error.name!=='AbortError')shareMessage=t('फ़ाइल डाउनलोड करके भेजें।','Download the file to send it.');}updateShareUI();return;}
  const file=shareReady.files[Number(b.dataset.saleDownload)];if(!file)return;
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 },true);

load();

