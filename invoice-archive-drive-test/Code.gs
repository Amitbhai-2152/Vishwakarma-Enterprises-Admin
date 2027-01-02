// Phase 1: isolated, fixture-only processor. No live services, web endpoint,
// trigger, spreadsheet, Drive folder, credentials or production activation path.
const VE_ARCHIVE_PROTOTYPE_MODE = 'TEST_FIXTURE_ONLY';
const VE_ARCHIVE_TEMPLATE = 'fixture-v1';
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
function veArchiveSnapshot_(record) {
  if (!record || record.mode !== VE_ARCHIVE_PROTOTYPE_MODE || !/^VE-\d{6,14}$/.test(record.id) || !['ESTIMATE', 'SHOP_BILL'].includes(record.kind)) veArchiveFail_('INVALID_FIXTURE');
  const {id, kind} = record;
  const buyer = veArchiveText_(record.buyer, 72), reference = veArchiveText_(record.reference, 32);
  if (!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(reference) || typeof record.registeredAt !== 'string' || !Number.isFinite(Date.parse(record.registeredAt)) || new Date(record.registeredAt).toISOString() !== record.registeredAt) veArchiveFail_('INVALID_FIXTURE');
  if (!Array.isArray(record.items) || !record.items.length || record.items.length > 100) veArchiveFail_('INVALID_ITEMS');
  const items = record.items.map(item => {
    const name = veArchiveText_(item.name, 180), unit = veArchiveText_(item.unit, 20), size = veArchiveText_(item.size, 120), brand = veArchiveText_(item.brand, 120);
    const q = item.quantity, price = item.unitPaise;
    if (!name || !unit || !Number.isInteger(q) || q < 1 || q > 9999 || !(price === null || veArchiveAmount_(price))) veArchiveFail_('INVALID_ITEMS');
    const amount = price === null ? null : q * price;
    if (amount !== null && !veArchiveAmount_(amount)) veArchiveFail_('INVALID_AMOUNT');
    return {name, brand, size, unit, quantity:q, unitPaise:price, amountPaise:amount};
  });
  const subtotalPaise = items.reduce((sum, i) => sum + (i.amountPaise ?? 0), 0);
  const discountPaise = record.discountPaise, deliveryPaise = record.deliveryPaise;
  const missing = items.some(i => i.amountPaise === null);
  if (!veArchiveAmount_(subtotalPaise) || !veArchiveAmount_(discountPaise) || discountPaise > subtotalPaise || !(deliveryPaise === null || veArchiveAmount_(deliveryPaise))) veArchiveFail_('INVALID_AMOUNT');
  const totalPaise = missing || deliveryPaise === null ? null : subtotalPaise - discountPaise + deliveryPaise;
  if (totalPaise !== null && !veArchiveAmount_(totalPaise)) veArchiveFail_('INVALID_AMOUNT');
  // Never infer payment from registration or from a client-provided status.
  // Fixtures simulate the acknowledged initial payment snapshot; production
  // authoritative payment lookup and reconciliation belong to a later stage.
  let paidPaise = null, duePaise = null;
  if (kind === 'SHOP_BILL') {
    if (record.paymentAcknowledged !== true || totalPaise === null || !veArchiveAmount_(record.paidPaise) || record.paidPaise > totalPaise) veArchiveFail_('PAYMENT_NOT_VERIFIED');
    paidPaise = record.paidPaise; duePaise = totalPaise - paidPaise;
  } else if (record.paymentAcknowledged !== false || record.paidPaise !== null) veArchiveFail_('INVALID_ESTIMATE_PAYMENT');
  return {template:VE_ARCHIVE_TEMPLATE, mode:VE_ARCHIVE_PROTOTYPE_MODE, id, reference, kind, registeredAt:record.registeredAt, buyer, items, subtotalPaise, discountPaise, deliveryPaise, totalPaise, paidPaise, duePaise};
}
function veArchiveEsc_(s) { return String(s).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])); }
function veArchiveMoney_(paise) { return paise === null ? 'Pending confirmation' : 'INR ' + (paise / 100).toFixed(2); }
function veArchiveHtml_(snapshot) {
  const s = snapshot, esc = veArchiveEsc_, money = veArchiveMoney_;
  const rows = s.items.map(i => '<tr><td>'+esc(i.name)+'<small>'+esc([i.brand,i.size].filter(Boolean).join(' · '))+'</small></td><td>'+esc(i.quantity+' '+i.unit)+'</td><td>'+money(i.unitPaise)+'</td><td>'+money(i.amountPaise)+'</td></tr>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="UTF-8"><style>@page{size:A4;margin:15mm}body{font:13px Arial,sans-serif;color:#17324d}h1{font-size:22px}table{width:100%;border-collapse:collapse}td,th{padding:8px;border:1px solid #ccc;text-align:left}small{display:block}.warning{color:#a01919;font-weight:bold}</style></head><body><p class="warning">TEST FIXTURE ONLY — NOT A REAL INVOICE OR RECEIPT</p><h1>Vishwakarma Enterprises</h1><h2>'+ (s.kind === 'ESTIMATE' ? 'Registered estimate — awaiting confirmation' : 'Shop bill — initial payment record')+'</h2><p>Archive reference: '+esc(s.id)+' · '+esc(s.reference)+'</p><p>Registered: '+esc(s.registeredAt)+'</p><p>Customer: '+esc(s.buyer||'Walk-in Customer')+'</p><table><thead><tr><th>Item</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+rows+'</tbody></table><p>Items: '+money(s.subtotalPaise)+' · Discount: '+money(s.discountPaise)+'</p><p>Delivery: '+money(s.deliveryPaise)+' · Total: '+money(s.totalPaise)+'</p>'+(s.kind==='SHOP_BILL'?'<p>Paid: '+money(s.paidPaise)+' · Due: '+money(s.duePaise)+'</p>':'')+'<p>Sample document. Not a tax invoice.</p></body></html>';
}
// This adapter is intentionally not invoked by any live runtime. Its actual
// Google conversion, typography and page layout require separate preview tests.
function veArchiveConvertFixtureHtml_(html) {
  return Utilities.newBlob(html, 'text/html', 'fixture.html').getAs('application/pdf').getBytes().map(n => n & 255);
}
function veArchiveValidPdf_(bytes) {
  if (!Array.isArray(bytes) || bytes.length < 32 || bytes.length > VE_ARCHIVE_PDF_LIMIT || bytes.some(b => !Number.isInteger(b) || b < 0 || b > 255)) return false;
  return String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-' && /%%EOF\s*$/.test(String.fromCharCode(...bytes.slice(-64)));
}
// Required fake store contract: synchronously lock this invoice, find all
// matches by immutable invoice ID and create without overwriting anything.
// A future Drive adapter must prove these guarantees; names alone are not IDs.
function veArchivePrototypeProcess(config, fixture, deps) {
  if (!config || config.enabled !== true || config.mode !== VE_ARCHIVE_PROTOTYPE_MODE) return {state:'DISABLED'};
  let snapshot;
  try { snapshot = veArchiveSnapshot_(fixture); } catch (e) { return {state:'REJECTED', code:e.message}; }
  try {
    const filename = veArchiveFilename_(snapshot.id, snapshot.buyer);
    const snapshotHash = deps.sha256Text(JSON.stringify(snapshot));
    const same = file => file.invoiceId === snapshot.id && file.filename === filename && file.snapshotHash === snapshotHash && veArchiveValidPdf_(file.bytes) && file.pdfHash === deps.sha256Bytes(file.bytes);
    if (!/^[a-f0-9]{64}$/.test(snapshotHash)) return {state:'UNAVAILABLE'};
    return deps.store.withLock(snapshot.id, () => {
      const existing = deps.store.find(snapshot.id);
      if (!Array.isArray(existing)) return {state:'UNAVAILABLE'};
      if (existing.length) return {state:existing.length === 1 && same(existing[0]) ? 'ALREADY_ARCHIVED' : 'CONFLICT'};
      let bytes;
      try { bytes = deps.render(veArchiveHtml_(snapshot)); } catch (_) { return {state:'RENDER_FAILED'}; }
      if (!veArchiveValidPdf_(bytes)) return {state:'INVALID_PDF'};
      const pdfHash = deps.sha256Bytes(bytes);
      if (!/^[a-f0-9]{64}$/.test(pdfHash)) return {state:'UNAVAILABLE'};
      try { deps.store.create({invoiceId:snapshot.id, filename, snapshotHash, pdfHash, bytes:bytes.slice()}); }
      catch (_) { return {state:'OUTCOME_UNKNOWN'}; }
      const saved = deps.store.find(snapshot.id);
      return {state:Array.isArray(saved) && saved.length === 1 && same(saved[0]) && saved[0].pdfHash === pdfHash ? 'ARCHIVED' : 'OUTCOME_UNKNOWN'};
    });
  } catch (_) { return {state:'UNAVAILABLE'}; }
}


// Phase 2 review only. This is a printable representation of validated TEST
// snapshots, not a production renderer or a public invoice delivery endpoint.
const VE_ARCHIVE_LAYOUT_VERSION = 'archive-layout-review-v2';

function veArchiveReviewHtml_(fixture, logoBase64) {
  const s = veArchiveSnapshot_(fixture), e = veArchiveEsc_;
  // Only a bounded embedded PNG, never an external URL or customer input.
  if (typeof logoBase64 !== 'string' || logoBase64.length > 1800000 || !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(logoBase64)) veArchiveFail_('INVALID_LOGO');
  const money = n => n === null ? 'पुष्टि बाकी' : '₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const summary = (label,value,cls='') => '<tr class="'+cls+'"><th>'+label+'</th><td>'+value+'</td></tr>';
  const date = new Date(Date.parse(s.registeredAt)+330*60000).toISOString().replace('T',' ').slice(0,16)+' IST';
  const rows = s.items.map((i,n) => '<tr><td class="seq">'+(n+1)+'</td><td><strong>'+e(i.name)+'</strong><small>'+e([i.brand,i.size].filter(Boolean).join(' · '))+'</small></td><td class="num">'+money(i.unitPaise)+'</td><td class="num">'+e(i.quantity+' '+i.unit)+'</td><td class="num amount">'+money(i.amountPaise)+'</td></tr>').join('');
  const sums = summary('सामान का जोड़',money(s.subtotalPaise))+summary('छूट','−'+money(s.discountPaise))+summary('डिलीवरी शुल्क',money(s.deliveryPaise))+summary('कुल राशि',money(s.totalPaise),'total')+(s.kind==='SHOP_BILL'?summary('दर्ज भुगतान',money(s.paidPaise),'paid')+summary('बकाया',money(s.duePaise),'total'):'');
  return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"><meta name="robots" content="noindex,nofollow"><title>TEST archive ${e(s.id)}</title><style>
@page{size:A4;margin:12mm 12mm 13mm}*{box-sizing:border-box}body{margin:0;font-family:"Nirmala UI","Noto Sans Devanagari",Arial,sans-serif;font-size:11pt;color:#30232b;line-height:1.35}header{border-top:3px solid #542038;padding-top:12px;border-bottom:1px solid #c9beb7;padding-bottom:10px;display:table;width:100%}.logo{display:table-cell;width:72px;vertical-align:middle}.logo img{width:64px;height:64px;object-fit:contain}.brand{display:table-cell;vertical-align:middle;padding-left:12px}.brand h1{font-size:20pt;color:#542038;margin:0;line-height:1.15}.brand p{margin:2px 0;font-size:10pt}.stamp{text-align:center;font-size:9pt;font-weight:bold;color:#a01919;border:1px solid #d8a0a0;margin:11px 0;padding:5px;background:#fff6f4}.title{display:table;width:100%;margin:12px 0}.title>div{display:table-cell;vertical-align:top}.title h2{margin:0;color:#542038;font-size:17pt}.title p{margin:3px 0;font-size:10pt}.ref{text-align:right;overflow-wrap:anywhere}.buyer{padding:9px 11px;background:#edf5ef;border-left:3px solid #426e50;margin:0 0 12px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}th,td{padding:6px 7px;border-bottom:1px solid #c9beb7;text-align:left;vertical-align:top;overflow-wrap:anywhere;word-wrap:break-word}thead th{background:#f8f4ee;color:#542038;font-size:10pt}tr{break-inside:avoid;page-break-inside:avoid}td strong{display:block;font-size:11pt}td small{display:block;color:#51464b;font-size:9pt}.seq{color:#51464b}.num{text-align:right;font-variant-numeric:tabular-nums}.amount{font-weight:bold}.summary{margin-top:12px;break-inside:avoid;page-break-inside:avoid}.summary th{width:60%;font-weight:normal}.summary td{text-align:right}.summary .total{background:#f8f4ee;color:#542038;font-weight:bold}.summary .total th{font-weight:bold;border-left:3px solid #542038}.summary .paid{background:#edf5ef;color:#215941}.terms{margin-top:14px;padding-top:8px;border-top:1px solid #c9beb7;font-size:9pt;color:#51464b;break-inside:avoid;page-break-inside:avoid}.terms p{margin:2px 0}.thanks{text-align:right;color:#542038;font-weight:bold}.notice{color:#774b20;font-size:10pt;margin:8px 0}.repeat{font-size:8pt;color:#a01919;text-align:left;padding:3px 7px}
@media screen{body{max-width:190mm;margin:20px auto;padding:8px} }@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><header><div class="logo"><img alt="VE" src="data:image/png;base64,${logoBase64}"></div><div class="brand"><h1>विश्वकर्मा एंटरप्राइजेज</h1><p><strong>प्रो: जितेंद्र कुमार</strong></p><p>शिव मंदिर के पास, कजपा, जाखिम · रफीगंज, औरंगाबाद, बिहार</p><p>+91 90060 73802</p></div></header><div class="stamp">TEST SAMPLE ONLY · केवल नमूना — असली बिल नहीं</div><div class="title"><div><h2>${s.kind==='ESTIMATE'?'अनुमानित बिल':'दुकान बिल'}</h2><p>${s.kind==='ESTIMATE'?'दर्ज · पुष्टि बाकी':'प्रारंभिक भुगतान दर्ज (नमूना)'}</p></div><div class="ref"><p><strong>पर्ची नं. ${e(s.id)}</strong></p><p>संदर्भ: ${e(s.reference)}</p><p>दिनांक: ${e(date)}</p></div></div><div class="buyer"><strong>ग्राहक:</strong> ${e(s.buyer||'Walk-in Customer')}</div><table aria-label="Items"><colgroup><col style="width:6%"><col style="width:40%"><col style="width:18%"><col style="width:16%"><col style="width:20%"></colgroup><thead><tr><th colspan="5" class="repeat">TEST SAMPLE · ${e(s.id)} · ${e(s.reference)}</th></tr><tr><th>#</th><th>सामान</th><th class="num">प्रति यूनिट दाम</th><th class="num">मात्रा</th><th class="num">राशि</th></tr></thead><tbody>${rows}</tbody></table><table class="summary" aria-label="Totals"><tbody>${sums}</tbody></table>${s.totalPaise===null?'<p class="notice">दाम या डिलीवरी शुल्क की पुष्टि दुकान से करें।</p>':''}<div class="terms"><p>केवल काल्पनिक रिकॉर्ड — टैक्स इनवॉइस या भुगतान का प्रमाण नहीं।</p><p>नियम व शर्तें लागू · T&amp;C apply</p><p class="thanks">धन्यवाद!</p></div></body></html>`;
}

// Google rendering parity is NOT established by local browser print tests.
// Deliberately no calls to Drive, Sheets, public web handlers or triggers.
function veArchiveReviewConvert_(fixture, logoBase64) {
  return Utilities.newBlob(veArchiveReviewHtml_(fixture, logoBase64),'text/html','archive-review.html').getAs('application/pdf');
}


// Separate private Apps Script, manually run. Only the built-in fictional
// records below are accepted. No spreadsheet, production code, web endpoint,
// trigger, access-sharing changes, or public data upload is implemented here.
const VE_DRIVE_TEST_FOLDER='Vishwakarma Enterprises - Invoice Archive (TEST)';
const VE_DRIVE_TEST_MARK='ve-archive-fixture-v1';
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
  const id=veDriveReserve_(props,'VE_ARCHIVE_TEST_FOLDER_ID');let f=veDriveGet_(id);
  if(!f){const meta={id,name:VE_DRIVE_TEST_FOLDER,mimeType:'application/vnd.google-apps.folder',appProperties:{fixture:VE_DRIVE_TEST_MARK}};const r=veDriveRequest_(VE_DRIVE_API+'files?fields=id','post','application/json',JSON.stringify(meta));if(![200,201,409].includes(r.getResponseCode()))throw Error('FOLDER_OUTCOME_UNKNOWN');f=veDriveGet_(id);}
  if(!f||f.id!==id||f.name!==VE_DRIVE_TEST_FOLDER||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||f.appProperties?.fixture!==VE_DRIVE_TEST_MARK)throw Error('FOLDER_CONFLICT');
  veDriveOwnerOnly_(id);return id;
}
function veDriveFixtureLogo_(){const r=UrlFetchApp.fetch(VE_DRIVE_LOGO,{muteHttpExceptions:true,followRedirects:false});if(r.getResponseCode()!==200)throw Error('LOGO_UNAVAILABLE');const bytes=r.getBlob().getBytes();if(bytes.length>1300000||veDriveHash_(bytes)!==VE_DRIVE_LOGO_HASH)throw Error('LOGO_MISMATCH');return Utilities.base64Encode(bytes);}
function veDriveCheckFile_(f,id,folder,filename,snapshot){
  if(!f||f.id!==id||f.name!==filename||f.mimeType!=='application/pdf'||f.trashed!==false||!Array.isArray(f.parents)||f.parents.length!==1||f.parents[0]!==folder||f.appProperties?.fixture!==VE_DRIVE_TEST_MARK||f.appProperties?.snapshot!==snapshot||! /^[a-f0-9]{64}$/.test(f.appProperties?.sha256||''))throw Error('FILE_CONFLICT');
  if(!/^\d+$/.test(String(f.size))||Number(f.size)<32||Number(f.size)>VE_ARCHIVE_PDF_LIMIT)throw Error('INVALID_FILE_SIZE');
  veDriveOwnerOnly_(id);const r=veDriveRequest_(VE_DRIVE_API+'files/'+id+'?alt=media');if(r.getResponseCode()!==200)throw Error('READBACK_UNAVAILABLE');const bytes=r.getBlob().getBytes();if(bytes.length!==Number(f.size)||!veArchiveValidPdf_(bytes.map(n=>n&255))||veDriveHash_(bytes)!==f.appProperties.sha256)throw Error('PDF_INTEGRITY_FAILED');
}
function veDriveSaveFixture_(props,folder,fixture,logo){
  const s=veArchiveSnapshot_(fixture),filename=veArchiveFilename_(s.id,s.buyer),snapshot=veDriveHash_(veDriveBytes_(JSON.stringify({layout:VE_ARCHIVE_LAYOUT_VERSION,snapshot:s,logo:VE_DRIVE_LOGO_HASH}))),id=veDriveReserve_(props,'VE_ARCHIVE_TEST_FILE_'+s.id);
  veDriveOwnerOnly_(folder);let f=veDriveGet_(id);
  if(f){veDriveCheckFile_(f,id,folder,filename,snapshot);return 'ALREADY_ARCHIVED';}
  const pdf=veArchiveReviewConvert_(fixture,logo),bytes=pdf.getBytes();if(!veArchiveValidPdf_(bytes.map(n=>n&255)))throw Error('INVALID_PDF');
  const sha256=veDriveHash_(bytes),meta={id,name:filename,mimeType:'application/pdf',parents:[folder],appProperties:{fixture:VE_DRIVE_TEST_MARK,snapshot,sha256}};
  const boundary='vefixture'+Utilities.getUuid().replace(/-/g,'');
  // Binary multipart: no base64 upload inflation. A reserved Drive ID ties
  // every later retry to the original creation, never a second filename.
  const payload=veDriveBytes_('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/pdf\r\n\r\n').concat(bytes,veDriveBytes_('\r\n--'+boundary+'--\r\n'));
  const r=veDriveRequest_(VE_DRIVE_UPLOAD,'post','multipart/related; boundary='+boundary,payload);if(![200,201,409].includes(r.getResponseCode()))throw Error('FILE_OUTCOME_UNKNOWN');
  f=veDriveGet_(id);veDriveCheckFile_(f,id,folder,filename,snapshot);return r.getResponseCode()===409?'ALREADY_ARCHIVED':'ARCHIVED';
}
function veDriveFixtures_(){
  const base={mode:'TEST_FIXTURE_ONLY',id:'VE-900002',reference:'VE-ABCDEFGH',kind:'SHOP_BILL',registeredAt:'2027-01-02T00:00:00.000Z',buyer:'काल्पनिक ग्राहक (TEST)',items:[{name:'यूपीवीसी पाइप',brand:'Sample Brand',size:'20 mm',unit:'pc',quantity:4,unitPaise:12000},{name:'एल्बो फिटिंग',brand:'Sample Brand',size:'25 mm',unit:'pc',quantity:5,unitPaise:3500},{name:'बॉल वाल्व',brand:'Sample Brand',size:'15 mm',unit:'pc',quantity:2,unitPaise:12500}],discountPaise:5500,deliveryPaise:0,paymentAcknowledged:true,paidPaise:50000};
  return [base,{...base,id:'VE-900003',reference:'VE-ABCDEFGJ',kind:'ESTIMATE',paymentAcknowledged:false,paidPaise:null,deliveryPaise:null},{...base,id:'VE-900004',reference:'VE-ABCDEFGK',buyer:'',paidPaise:0,items:Array.from({length:60},(_,i)=>({...base.items[i%3],name:'लंबा उत्पाद विवरण क्रम '+(i+1)+' · Long product example with fittings',size:'20 mm / 90 degree / demonstration item'}))}];
}
function runInvoiceArchiveDriveTest(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000)){console.log('BUSY — no new action');return;}
  try{const props=PropertiesService.getScriptProperties(),logo=veDriveFixtureLogo_(),folder=veDriveFolder_(props);
    for(const fixture of veDriveFixtures_()){const state=veDriveSaveFixture_(props,folder,fixture,logo);console.log(fixture.id+' '+state);}
    console.log('PASS: Three TEST PDFs verified by readback; inspect the private TEST folder visually. No production connection.');
  }catch(e){const safe=['INVALID_ID','INVALID_DESTINATION','DRIVE_UNAVAILABLE','SHARING_NOT_PRIVATE','RESERVATION_FAILED','FOLDER_OUTCOME_UNKNOWN','FOLDER_CONFLICT','LOGO_UNAVAILABLE','LOGO_MISMATCH','FILE_CONFLICT','INVALID_FILE_SIZE','READBACK_UNAVAILABLE','PDF_INTEGRITY_FAILED','INVALID_PDF','FILE_OUTCOME_UNKNOWN'];console.log('STOP: '+(safe.includes(e?.message)?e.message:'TEST_UNAVAILABLE')+'; do not clear Script Properties or manually retry a new folder.');}
  finally{lock.releaseLock();}
}
