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
