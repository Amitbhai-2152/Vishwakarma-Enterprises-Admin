// Standalone private archive processor. Never deploy as a web app.
const VE_ARCHIVE_PDF_LIMIT = 3 * 1024 * 1024;

function veArchiveFail_(code) { throw new Error(code); }
function veArchiveAmount_(n) { return Number.isSafeInteger(n) && n >= 0 && n <= 100000000000; }
function veArchiveText_(s, limit) {
  if (typeof s !== 'string' || Array.from(s).length > limit || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s)) veArchiveFail_('INVALID_TEXT');
  return s.normalize('NFC').trim();
}
function veArchiveFilename_(id, buyer) {
  if (!/^VE-\d{6,14}$/.test(id)) veArchiveFail_('INVALID_ID');
  const name = veArchiveText_(buyer, 72).normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return id + '_' + (Array.from(name).slice(0, 72).join('').replace(/-+$/g, '') || 'Walk-in-Customer') + '.pdf';
}
function veArchiveEsc_(s) { return String(s).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])); }
function veArchiveValidPdf_(bytes) {
  if (!Array.isArray(bytes) || bytes.length < 32 || bytes.length > VE_ARCHIVE_PDF_LIMIT || bytes.some(b => !Number.isInteger(b) || b < 0 || b > 255)) return false;
  return String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-' && /%%EOF\s*$/.test(String.fromCharCode(...bytes.slice(-64)));
}
function veArchiveLiveHtml_(s, logoBase64) {
  const e = veArchiveEsc_;
  // Only a bounded embedded PNG, never an external URL or customer input.
  if (typeof logoBase64 !== 'string' || logoBase64.length > 1800000 || !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(logoBase64)) veArchiveFail_('INVALID_LOGO');
  const money = n => n === null ? 'पुष्टि बाकी' : '₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const summary = (label,value,cls='') => '<tr class="'+cls+'"><th>'+label+'</th><td>'+value+'</td></tr>';
  const date = new Date(Date.parse(s.registeredAt)+330*60000).toISOString().replace('T',' ').slice(0,16)+' IST';
  const rows = s.items.map((i,n) => '<tr><td class="seq">'+(n+1)+'</td><td><strong>'+e(i.name)+'</strong><small>'+e(i.kind==='service'?'सेवा / Service':[i.brand,i.size].filter(Boolean).join(' · '))+'</small></td><td class="num">'+money(i.unitPaise)+'</td><td class="num">'+e(i.quantity+' '+i.unit)+'</td><td class="num amount">'+money(i.amountPaise)+'</td></tr>').join('');
  const sums = summary(s.items.some(i=>i.kind==='service')?'सामान और सेवा का जोड़':'सामान का जोड़',money(s.subtotalPaise))+summary('छूट','−'+money(s.discountPaise))+summary('डिलीवरी शुल्क',money(s.deliveryPaise))+summary('कुल राशि',money(s.totalPaise),'total')+(s.kind==='SHOP_BILL'?summary('दर्ज भुगतान',money(s.paidPaise),'paid')+summary('बकाया',money(s.duePaise),'total')+s.allocations.map(a=>summary(({CASH:'नकद',UPI:'यूपीआई',BANK:'बैंक'})[a.method],money(a.amount))).join(''):'');
  return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"><meta name="robots" content="noindex,nofollow"><title>Private archive ${e(s.id)}</title><style>
@page{size:A4;margin:12mm 12mm 13mm}*{box-sizing:border-box}body{margin:0;font-family:"Nirmala UI","Noto Sans Devanagari",Arial,sans-serif;font-size:11pt;color:#30232b;line-height:1.35}header{border-top:3px solid #542038;padding-top:12px;border-bottom:1px solid #c9beb7;padding-bottom:10px;display:table;width:100%}.logo{display:table-cell;width:72px;vertical-align:middle}.logo img{width:64px;height:64px;object-fit:contain}.brand{display:table-cell;vertical-align:middle;padding-left:12px}.brand h1{font-size:20pt;color:#542038;margin:0;line-height:1.15}.brand p{margin:2px 0;font-size:10pt}.stamp{text-align:center;font-size:9pt;font-weight:bold;color:#a01919;border:1px solid #d8a0a0;margin:11px 0;padding:5px;background:#fff6f4}.title{display:table;width:100%;margin:12px 0}.title>div{display:table-cell;vertical-align:top}.title h2{margin:0;color:#542038;font-size:17pt}.title p{margin:3px 0;font-size:10pt}.ref{text-align:right;overflow-wrap:anywhere}.buyer{padding:9px 11px;background:#edf5ef;border-left:3px solid #426e50;margin:0 0 12px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}th,td{padding:6px 7px;border-bottom:1px solid #c9beb7;text-align:left;vertical-align:top;overflow-wrap:anywhere;word-wrap:break-word}thead th{background:#f8f4ee;color:#542038;font-size:10pt}tr{break-inside:avoid;page-break-inside:avoid}td strong{display:block;font-size:11pt}td small{display:block;color:#51464b;font-size:9pt}.seq{color:#51464b}.num{text-align:right;font-variant-numeric:tabular-nums}.amount{font-weight:bold}.summary{margin-top:12px;break-inside:avoid;page-break-inside:avoid}.summary th{width:60%;font-weight:normal}.summary td{text-align:right}.summary .total{background:#f8f4ee;color:#542038;font-weight:bold}.summary .total th{font-weight:bold;border-left:3px solid #542038}.summary .paid{background:#edf5ef;color:#215941}.terms{margin-top:14px;padding-top:8px;border-top:1px solid #c9beb7;font-size:9pt;color:#51464b;break-inside:avoid;page-break-inside:avoid}.terms p{margin:2px 0}.thanks{text-align:right;color:#542038;font-weight:bold}.notice{color:#774b20;font-size:10pt;margin:8px 0}.repeat{font-size:8pt;color:#a01919;text-align:left;padding:3px 7px}
@media screen{body{max-width:190mm;margin:20px auto;padding:8px} }@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><header><div class="logo"><img alt="VE" src="data:image/png;base64,${logoBase64}"></div><div class="brand"><h1>विश्वकर्मा एंटरप्राइजेज</h1><p><strong>प्रो: जितेंद्र कुमार</strong></p><p>शिव मंदिर के पास, कजपा, जाखिम · रफीगंज, औरंगाबाद, बिहार</p><p>+91 90060 73802</p></div></header><div class="stamp">निजी संग्रह · मूल पर्ची की प्रति</div><div class="title"><div><h2>${s.kind==='ESTIMATE'?'अनुमानित बिल':'दुकान बिल'}</h2><p>${s.kind==='ESTIMATE'?'दर्ज · पुष्टि बाकी':'प्रारंभिक भुगतान दर्ज'}</p></div><div class="ref"><p><strong>पर्ची नं. ${e(s.id)}</strong></p><p>संदर्भ: ${e(s.reference)}</p><p>दिनांक: ${e(date)}</p></div></div><div class="buyer"><strong>ग्राहक:</strong> ${e(s.buyer||'Walk-in Customer')}${s.mobile?'<br>मोबाइल: '+e(s.mobile):''}${s.address?'<br>पता: '+e(s.address):''}<br>प्राप्ति: ${s.method==='pickup'?'दुकान से':'डिलीवरी'}${s.offer?'<br>ऑफ़र: '+e(s.offer):''}${s.instructions?'<br>निर्देश: '+e(s.instructions):''}</div><table aria-label="Items"><colgroup><col style="width:6%"><col style="width:40%"><col style="width:18%"><col style="width:16%"><col style="width:20%"></colgroup><thead><tr><th colspan="5" class="repeat">पर्ची · ${e(s.id)} · ${e(s.reference)}</th></tr><tr><th>#</th><th>${s.items.some(i=>i.kind==='service')?'सामान / सेवा':'सामान'}</th><th class="num">प्रति यूनिट दाम</th><th class="num">मात्रा</th><th class="num">राशि</th></tr></thead><tbody>${rows}</tbody></table><table class="summary" aria-label="Totals"><tbody>${sums}</tbody></table>${s.totalPaise===null?'<p class="notice">दाम या डिलीवरी शुल्क की पुष्टि दुकान से करें।</p>':''}<div class="terms"><p>निजी संग्रह प्रति — टैक्स इनवॉइस नहीं। बाद के भुगतान अलग रजिस्टर में देखें।</p><p>नियम व शर्तें लागू · T&amp;C apply</p><p class="thanks">धन्यवाद!</p></div></body></html>`;
}


const VE_DRIVE_PROD_FOLDER='Vishwakarma Enterprises - Invoice Archive';
const VE_DRIVE_PROD_MARK='ve-archive-prod-v1';
const VE_DRIVE_API='https://www.googleapis.com/drive/v3/';
const VE_DRIVE_UPLOAD='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const VE_DRIVE_FIELDS='id,name,mimeType,parents,appProperties,trashed,size,md5Checksum';
const VE_DRIVE_LOGO='https://vishwakarma-enterprises.navodaya2152.workers.dev/images/business-logo-original.png';
const VE_DRIVE_LOGO_HASH='e6b4696aa35d32d80be2f1e57a4cc3323f0ee427c4d8361537068c6fef1f6433';
function veDriveHex_(bytes){return bytes.map(n=>(n&255).toString(16).padStart(2,'0')).join('');}
function veDriveHash_(bytes){return veDriveHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes));}
function veDriveBytes_(s){return Utilities.newBlob(s,'text/plain').getBytes();}
function veDriveId_(s){if(typeof s!=='string'||! /^[A-Za-z0-9_-]{10,200}$/.test(s))throw Error('INVALID_ID');return s;}
function veDriveRequest_(url,method='get',contentType,payload){
  if(!(url.startsWith(VE_DRIVE_API)||url===VE_DRIVE_UPLOAD))throw Error('INVALID_DESTINATION');
  const options={method,headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false};
  if(contentType)options.contentType=contentType;if(payload!==undefined)options.payload=payload;
  return UrlFetchApp.fetch(url,options);
}
function veDriveJson_(r){if(r.getResponseCode()!==200&&r.getResponseCode()!==201)throw Error('DRIVE_UNAVAILABLE');return JSON.parse(r.getContentText());}
function veDriveGet_(id){const r=veDriveRequest_(VE_DRIVE_API+'files/'+veDriveId_(id)+'?fields='+encodeURIComponent(VE_DRIVE_FIELDS));if(r.getResponseCode()===404)return null;return veDriveJson_(r);}
function veDriveOwnerOnly_(id){const d=veDriveJson_(veDriveRequest_(VE_DRIVE_API+'files/'+veDriveId_(id)+'/permissions?fields=nextPageToken,permissions(type,role)'));if(d.nextPageToken||!Array.isArray(d.permissions)||d.permissions.length!==1||d.permissions[0].type!=='user'||d.permissions[0].role!=='owner')throw Error('SHARING_NOT_PRIVATE');}
function veDriveReserve_(props,key){const prior=props.getProperty(key);if(prior)return veDriveId_(prior);const d=veDriveJson_(veDriveRequest_(VE_DRIVE_API+'files/generateIds?count=1&space=drive&type=files'));const id=veDriveId_(d.ids?.[0]);props.setProperty(key,id);if(props.getProperty(key)!==id)throw Error('RESERVATION_FAILED');return id;}
function veDriveFolder_(props){
  const id=veDriveReserve_(props,'VE_ARCHIVE_PROD_FOLDER_ID');let f=veDriveGet_(id);
  if(!f){const meta={id,name:VE_DRIVE_PROD_FOLDER,mimeType:'application/vnd.google-apps.folder',appProperties:{archive:VE_DRIVE_PROD_MARK}};const r=veDriveRequest_(VE_DRIVE_API+'files?fields=id','post','application/json',JSON.stringify(meta));if(![200,201,409].includes(r.getResponseCode()))throw Error('FOLDER_OUTCOME_UNKNOWN');f=veDriveGet_(id);}
  if(!f||f.id!==id||f.name!==VE_DRIVE_PROD_FOLDER||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||f.appProperties?.archive!==VE_DRIVE_PROD_MARK)throw Error('FOLDER_CONFLICT');
  veDriveOwnerOnly_(id);return id;
}
function veDriveLiveLogo_(){const r=UrlFetchApp.fetch(VE_DRIVE_LOGO,{muteHttpExceptions:true,followRedirects:false});if(r.getResponseCode()!==200)throw Error('LOGO_UNAVAILABLE');const bytes=r.getBlob().getBytes();if(bytes.length>1300000||veDriveHash_(bytes)!==VE_DRIVE_LOGO_HASH)throw Error('LOGO_MISMATCH');return Utilities.base64Encode(bytes);}
function veDriveCheckFile_(f,id,folder,filename,snapshot){
  if(!f||f.id!==id||f.name!==filename||f.mimeType!=='application/pdf'||f.trashed!==false||!Array.isArray(f.parents)||f.parents.length!==1||f.parents[0]!==folder||f.appProperties?.archive!==VE_DRIVE_PROD_MARK||f.appProperties?.snapshot!==snapshot||! /^[a-f0-9]{64}$/.test(f.appProperties?.sha256||''))throw Error('FILE_CONFLICT');
  if(!/^\d+$/.test(String(f.size))||Number(f.size)<32||Number(f.size)>VE_ARCHIVE_PDF_LIMIT)throw Error('INVALID_FILE_SIZE');
  veDriveOwnerOnly_(id);const r=veDriveRequest_(VE_DRIVE_API+'files/'+id+'?alt=media');if(r.getResponseCode()!==200)throw Error('READBACK_UNAVAILABLE');const bytes=r.getBlob().getBytes();if(bytes.length!==Number(f.size)||!veArchiveValidPdf_(bytes.map(n=>n&255))||veDriveHash_(bytes)!==f.appProperties.sha256)throw Error('PDF_INTEGRITY_FAILED');
}
function veDriveSaveLive_(props,folder,s,logo){
  const filename=veArchiveFilename_(s.id,s.buyer),snapshot=veDriveHash_(veDriveBytes_(JSON.stringify({layout:'production-archive-v1',snapshot:s,logo:VE_DRIVE_LOGO_HASH}))),id=veDriveReserve_(props,'VE_ARCHIVE_PROD_FILE_'+s.id);
  veDriveOwnerOnly_(folder);let f=veDriveGet_(id);
  if(f){veDriveCheckFile_(f,id,folder,filename,snapshot);return [id,filename,f.appProperties.sha256];}
  const pdf=Utilities.newBlob(veArchiveLiveHtml_(s,logo),'text/html','archive.html').getAs('application/pdf'),bytes=pdf.getBytes();if(!veArchiveValidPdf_(bytes.map(n=>n&255)))throw Error('INVALID_PDF');
  const sha256=veDriveHash_(bytes),meta={id,name:filename,mimeType:'application/pdf',parents:[folder],appProperties:{archive:VE_DRIVE_PROD_MARK,snapshot,sha256}};
  const boundary='vearchive'+Utilities.getUuid().replace(/-/g,'');
  // Binary multipart: no base64 upload inflation. A reserved Drive ID ties
  // every later retry to the original creation, never a second filename.
  const payload=veDriveBytes_('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/pdf\r\n\r\n').concat(bytes,veDriveBytes_('\r\n--'+boundary+'--\r\n'));
  const r=veDriveRequest_(VE_DRIVE_UPLOAD,'post','multipart/related; boundary='+boundary,payload);if(![200,201,409].includes(r.getResponseCode()))throw Error('FILE_OUTCOME_UNKNOWN');
  f=veDriveGet_(id);veDriveCheckFile_(f,id,folder,filename,snapshot);return [id,filename,f.appProperties.sha256];
}

const VA_ORDER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
const VA_ACTIVITY_HEADERS=['Private estimate no.','Public reference','Revision','Changed at (IST)','Status','Confirmed items (paise)','Delivery fee (paise)','Final amount (paise)','Internal note'];
const VA_INDEX_HEADERS=['Private estimate no.','Public reference','PDF file ID','Filename','PDF SHA256','Archived at (ISO)','Document type'];
const VA_ACK_HEADERS=['Private estimate no.','Public reference','Acknowledged at (ISO)','Confirmed total (paise)','Initial paid (paise)','Mode','Allocations JSON'];
function vaAssert_(ok,code='SOURCE_INVALID'){if(!ok)throw Error(code);}
function vaText_(x,n){return veArchiveText_(String(x??'').replace(/^'(?=[=+\-@])/,'').replace(/\r?\n/g,' '),n);}
function vaDate_(x){const d=new Date(x);vaAssert_(Number.isFinite(d.getTime()));return d.toISOString();}
function vaMoney_(x){if(x==='')return null;vaAssert_(typeof x==='number'&&veArchiveAmount_(Math.round(x*100))&&Math.abs(x*100-Math.round(x*100))<0.001);return Math.round(x*100);}
function vaIdentity_(r){vaAssert_(typeof r[0]==='string'&&/^VE-\d{6,14}$/.test(r[0])&&typeof r[1]==='string'&&/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(r[1]));}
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

function vaSnapshot_(r,activity,acks){
 const id=r[0],reference=r[2];vaIdentity_([id,reference]);vaAssert_(Number.isSafeInteger(r[1])&&r[1]>0&&id==='VE-'+String(r[1]).padStart(6,'0')&&r[17]==='UNCONFIRMED'&&['pickup','delivery'].includes(r[7]));
 const registeredAt=vaDate_(r[3]),raw=JSON.parse(r[18]);vaAssert_(Array.isArray(raw)&&raw.length>=1&&raw.length<=100);
 const staff=i=>i&&i.staffActor==='Amitbhai-2152'&&['STAFF_OVERRIDE','CATALOGUE'].includes(i.priceSource)&&veArchiveAmount_(i.sellingPricePaise)&&i.sellingPricePaise>0;
 let audit;try{audit=veServiceAudit(raw,vaMoney_(r[13]),r[14]==='Pending confirmation'?null:vaMoney_(r[14]),r[7]);}catch{vaAssert_(false);}
 const isStaff=!!audit||raw.every(staff);vaAssert_(isStaff||!raw.some(i=>i?.staffActor||i?.priceSource==='STAFF_OVERRIDE'||Object.prototype.hasOwnProperty.call(i||{},'sellingPricePaise')));
 const items=raw.map(i=>{const quantity=i.quantity,unitPaise=audit&&i.kind==='service'?i.unitPricePaise:isStaff?i.sellingPricePaise:i.unitMrpPaise,amountPaise=unitPaise===null?null:unitPaise*quantity;
 const name=vaText_(i.name||i.productId,180),unit=vaText_(i.unit,20);vaAssert_(name&&unit&&Number.isInteger(quantity)&&quantity>=1&&quantity<=9999&&(unitPaise===null||veArchiveAmount_(unitPaise))&&(amountPaise===null||veArchiveAmount_(amountPaise))&&i.amountPaise===amountPaise);
 return {name,brand:vaText_(i.brand,120),size:vaText_(i.size,120),unit,quantity,unitPaise,amountPaise,...(audit&&i.kind==='service'?{kind:'service',serviceId:i.serviceId}: {})};});
 const subtotalPaise=items.reduce((n,i)=>n+(i.amountPaise??0),0),missing=items.filter(i=>i.amountPaise===null).length,discountPaise=vaMoney_(r[12]),net=vaMoney_(r[13]);
 vaAssert_(veArchiveAmount_(subtotalPaise)&&vaMoney_(r[10])===subtotalPaise&&missing===r[11]&&veArchiveAmount_(discountPaise)&&discountPaise<=subtotalPaise&&net===subtotalPaise-discountPaise);
 let deliveryPaise=r[14]==='Pending confirmation'?null:vaMoney_(r[14]),totalPaise=r[15]==='Pending confirmation'?null:vaMoney_(r[15]),paidPaise=null,duePaise=null,allocations=[];
 vaAssert_(r[7]!=='pickup'||deliveryPaise===0);
 if(audit)vaAssert_(discountPaise===0&&missing===0&&totalPaise===subtotalPaise&&r[16]==='');
 if(isStaff){
 const h=activity.filter(e=>e[0]===id||e[1]===reference),a=acks.filter(e=>e[0]===id||e[1]===reference);
 if(!a.length)return null;
 vaAssert_(a.length===1&&h.length>0&&h.every((e,i)=>e[0]===id&&e[1]===reference&&e[2]===i+1));
 const first=h[0],ack=a[0];vaAssert_(first[4]==='CONFIRMED'&&first[8]==='Shop sale confirmed at checkout'&&first[5]===net&&missing===0&&veArchiveAmount_(first[6])&&veArchiveAmount_(first[7])&&first[5]+first[6]===first[7]&&ack[0]===id&&ack[1]===reference&&vaDate_(ack[2])>=vaDate_(first[3]));
 if(audit)vaAssert_(first[6]===0&&first[7]===subtotalPaise);
 deliveryPaise=first[6];totalPaise=first[7];paidPaise=ack[4];duePaise=totalPaise-paidPaise;
 allocations=JSON.parse(ack[6]);vaAssert_(ack[3]===totalPaise&&veArchiveAmount_(paidPaise)&&paidPaise<=totalPaise&&Array.isArray(allocations)&&allocations.length<=3&&new Set(allocations.map(x=>x.method)).size===allocations.length&&allocations.every(x=>['CASH','UPI','BANK'].includes(x.method)&&veArchiveAmount_(x.amount)&&x.amount>0)&&allocations.reduce((n,x)=>n+x.amount,0)===paidPaise&&ack[5]===(paidPaise===0?'unpaid':paidPaise===totalPaise?'full':'partial'));
 }else{vaAssert_(totalPaise===null?missing>0||deliveryPaise===null:missing===0&&deliveryPaise!==null&&net+deliveryPaise===totalPaise);}
 return {id,reference,registeredAt,kind:isStaff?'SHOP_BILL':'ESTIMATE',buyer:vaText_(r[5],72),mobile:vaText_(r[6],24),method:r[7],address:vaText_(r[8],280),instructions:vaText_(r[9],180),offer:vaText_(r[16],40),items,subtotalPaise,discountPaise,deliveryPaise,totalPaise,paidPaise,duePaise,allocations};
}
function vaRead_(s,headers,max){
 vaAssert_(s&&s.getLastRow()>=1&&s.getLastRow()<=max+1&&JSON.stringify(s.getRange(1,1,1,headers.length).getValues()[0])===JSON.stringify(headers),'SCHEMA');
 const n=s.getLastRow()-1;return n?s.getRange(2,1,n,headers.length).getValues():[];
}
function vaBook_(props,key,name){
 const id=props.getProperty(key);vaAssert_(/^[A-Za-z0-9_-]{20,150}$/.test(id||''),'CONFIG');const b=SpreadsheetApp.openById(id);vaAssert_(b.getId()===id&&b.getName()===name,'CONFIG');return b;
}
function vaSource_(props){
 const orders=vaBook_(props,'VA_ORDERS_SHEET_ID','Vishwakarma Enterprises – Estimate Register'),payments=vaBook_(props,'VA_PAYMENTS_SHEET_ID','Vishwakarma Enterprises – Private Payments');
 vaAssert_(orders.getId()!==payments.getId(),'CONFIG');
 const register=orders.getSheetByName('Estimate Register'),activity=orders.getSheetByName('Order Activity'),ack=payments.getSheetByName('Invoice Archive Confirmations');
 vaAssert_(ack&&String(ack.getSheetId())===props.getProperty('VA_ACK_TAB_ID'),'CONFIG');
 return {orders,rows:vaRead_(register,VA_ORDER_HEADERS,10000),activity:vaRead_(activity,VA_ACTIVITY_HEADERS,50000),acks:vaRead_(ack,VA_ACK_HEADERS,20000)};
}
// Run only after reviewing scopes and confirming the two private workbook IDs.
function setupProductionInvoiceArchive(){
 const lock=LockService.getScriptLock();vaAssert_(lock.tryLock(10000),'BUSY');
 try{const p=PropertiesService.getScriptProperties();vaAssert_(p.getProperty('VA_ENABLED')!=='true','DISABLE_FIRST');const source=vaSource_(p);
 const prior=p.getProperty('VA_INDEX_TAB_ID'),cutoff=p.getProperty('VA_START_ISO');
 let s=source.orders.getSheetByName('Invoice Archive');if(!s){vaAssert_(!prior&&!cutoff,'CONFIG');s=source.orders.insertSheet('Invoice Archive');}
 if(!s.getLastRow()){vaAssert_(!prior&&!cutoff,'CONFIG');s.getRange(1,1,1,7).setValues([VA_INDEX_HEADERS]);s.setFrozenRows(1);}
 const rows=vaRead_(s,VA_INDEX_HEADERS,10000);vaAssert_((!prior&&!cutoff&&!rows.length)||(prior===String(s.getSheetId())&&vaDate_(cutoff)===cutoff),'CONFIG');
 const folder=veDriveFolder_(p);veDriveOwnerOnly_(folder);
 // Existing invoices are deliberately excluded. Do not reset this boundary.
 if(!prior)p.setProperties({VA_INDEX_TAB_ID:String(s.getSheetId()),VA_START_ISO:new Date().toISOString(),VA_BOUND_ORDERS:source.orders.getId(),VA_BOUND_PAYMENTS:p.getProperty('VA_PAYMENTS_SHEET_ID'),VA_BOUND_ACK:p.getProperty('VA_ACK_TAB_ID')});
 SpreadsheetApp.flush();console.log('PASS: private archive index and folder ready; writer remains disabled. Existing orders untouched.');
 }finally{lock.releaseLock();}
}
function processProductionInvoiceArchive(){
 const p=PropertiesService.getScriptProperties();if(p.getProperty('VA_ENABLED')!=='true'){console.log('ARCHIVE_DISABLED');return;}
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{const cutoff=p.getProperty('VA_START_ISO');vaAssert_(cutoff&&vaDate_(cutoff)===cutoff&&p.getProperty('VA_BOUND_ORDERS')===p.getProperty('VA_ORDERS_SHEET_ID')&&p.getProperty('VA_BOUND_PAYMENTS')===p.getProperty('VA_PAYMENTS_SHEET_ID')&&p.getProperty('VA_BOUND_ACK')===p.getProperty('VA_ACK_TAB_ID'),'CONFIG');
 const src=vaSource_(p),index=src.orders.getSheetByName('Invoice Archive');vaAssert_(index&&String(index.getSheetId())===p.getProperty('VA_INDEX_TAB_ID'),'CONFIG');
 const done=vaRead_(index,VA_INDEX_HEADERS,10000),seen=new Set(),refs=new Set();for(const r of done){vaIdentity_(r);vaAssert_(!seen.has(r[0])&&!refs.has(r[1])&&/^[a-f0-9]{64}$/.test(r[4]),'INDEX_CONFLICT');seen.add(r[0]);refs.add(r[1]);}
 const allIds=new Set(),allRefs=new Set();for(const r of src.rows){vaIdentity_([r[0],r[2]]);vaAssert_(!allIds.has(r[0])&&!allRefs.has(r[2]),'SOURCE_INVALID');allIds.add(r[0]);allRefs.add(r[2]);}
 let saved=0,pending=0,invalid=0,folder=null,logo=null;
 for(const r of src.rows){
 if(vaDate_(r[3])<cutoff)continue;
 if(seen.has(r[0])){vaAssert_(done.some(d=>d[0]===r[0]&&d[1]===r[2]),'INDEX_CONFLICT');p.deleteProperty('VE_ARCHIVE_PROD_FILE_'+r[0]);continue;}
 vaAssert_(!refs.has(r[2]),'INDEX_CONFLICT');
 let s;try{s=vaSnapshot_(r,src.activity,src.acks);}catch(_){invalid++;continue;}if(!s){pending++;continue;}
 if(saved>=5)break;
 if(!folder){folder=veDriveId_(p.getProperty('VE_ARCHIVE_PROD_FOLDER_ID'));const f=veDriveGet_(folder);vaAssert_(f&&f.name===VE_DRIVE_PROD_FOLDER&&f.mimeType==='application/vnd.google-apps.folder'&&f.trashed===false&&f.appProperties?.archive===VE_DRIVE_PROD_MARK,'FOLDER_CONFLICT');veDriveOwnerOnly_(folder);logo=veDriveLiveLogo_();}
 const [id,filename,sha]=veDriveSaveLive_(p,folder,s,logo),row=index.getLastRow()+1;vaAssert_(row<=10001,'CAPACITY');
 if(row>index.getMaxRows())index.insertRowsAfter(index.getMaxRows(),100);
 const values=[s.id,s.reference,id,filename,sha,new Date().toISOString(),s.kind];
 index.getRange(row,1,1,7).setNumberFormat('@');index.getRange(row,1,1,7).setValues([values]);SpreadsheetApp.flush();
 vaAssert_(JSON.stringify(index.getRange(row,1,1,7).getValues()[0])===JSON.stringify(values),'INDEX_OUTCOME_UNKNOWN');
 p.deleteProperty('VE_ARCHIVE_PROD_FILE_'+s.id);saved++;seen.add(s.id);refs.add(s.reference);
 }
 console.log('ARCHIVE: saved='+saved+' pending='+pending+' invalid='+invalid+' (bounded run; no details logged)');
 }catch(_){console.warn('ARCHIVE_STOPPED: check private configuration and index; do not clear reservations or recreate folder.');}
 finally{lock.releaseLock();}
}
