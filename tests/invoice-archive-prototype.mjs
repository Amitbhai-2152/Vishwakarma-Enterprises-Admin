import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

const source = fs.readFileSync(new URL('../apps-script/InvoiceArchivePrototype.gs', import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(source, context);
const run = context.veArchivePrototypeProcess;
const mode = 'TEST_FIXTURE_ONLY', config = {mode, enabled:true};
const fixture = {mode, id:'VE-900001', reference:'VE-ABCDEFGH', kind:'ESTIMATE', registeredAt:'2027-01-02T00:00:00.000Z', buyer:'काल्पनिक ग्राहक / Sample', items:[{name:'<test pipe>',brand:'Sample',size:'20 mm',unit:'pc',quantity:2,unitPaise:12345}], discountPaise:1000, deliveryPaise:0, paymentAcknowledged:false, paidPaise:null};
const hash = value => createHash('sha256').update(value).digest('hex');
// Well-formed minimal PDF fixture; this exercises storage, not Google rendering.
function samplePdf() {
  let data = '%PDF-1.4\n', offsets = [0];
  const stream = 'BT /F1 14 Tf 20 120 Td (TEST FIXTURE ONLY) Tj ET\n';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
  for (const [i,obj] of objects.entries()) { offsets.push(Buffer.byteLength(data)); data += `${i+1} 0 obj\n${obj}\nendobj\n`; }
  const start = Buffer.byteLength(data);
  data += 'xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  return Array.from(Buffer.from(data));
}
function memory() {
  const files = [], counts = {lock:0,render:0,create:0};
  let locked=false, lost=false, failRender=false, badPdf=false;
  const deps = {
    sha256Text:hash, sha256Bytes:b=>hash(Buffer.from(b)),
    render(html) {counts.render++; assert.match(html,/TEST FIXTURE ONLY/); assert.match(html,/&lt;test pipe&gt;/); assert(!html.includes('<test pipe>')); assert.match(html,/INR 236\.90|Pending confirmation/); if(failRender)throw Error('offline'); return badPdf?[1,2,3]:samplePdf();},
    store:{withLock(id,fn){assert(!locked); counts.lock++; locked=true;try{return fn();}finally{locked=false;}},find(id){assert(locked);return files.filter(f=>f.invoiceId===id);},create(file){assert(locked);counts.create++;files.push(file);if(lost){lost=false;throw Error('lost response');}}}
  };
  return {deps,files,counts,lose(){lost=true;},fail(){failRender=true;},invalid(){badPdf=true;}};
}
let m=memory();
assert.equal(run({},fixture,m.deps).state,'DISABLED');
assert.equal(run({mode:'PRODUCTION',enabled:true},fixture,m.deps).state,'DISABLED');
assert.equal(run(config,{...fixture,mode:'PRODUCTION'},m.deps).state,'REJECTED');
assert.deepEqual(m.counts,{lock:0,render:0,create:0});
assert.equal(run(config,fixture,m.deps).state,'ARCHIVED');
assert.equal(m.files.length,1); assert.equal(m.files[0].filename,'VE-900001_काल्पनिक-ग्राहक-Sample.pdf');
assert.equal(run(config,fixture,m.deps).state,'ALREADY_ARCHIVED'); assert.equal(m.counts.create,1); assert.equal(m.counts.render,1);
assert.equal(run(config,{...fixture,buyer:'Different fake name'},m.deps).state,'CONFLICT'); assert.equal(m.files.length,1);
m.files[0].bytes[10]^=1; assert.equal(run(config,fixture,m.deps).state,'CONFLICT');
m=memory();m.lose();assert.equal(run(config,fixture,m.deps).state,'OUTCOME_UNKNOWN');assert.equal(run(config,fixture,m.deps).state,'ALREADY_ARCHIVED');assert.equal(m.counts.create,1);
m=memory();m.fail();assert.equal(run(config,fixture,m.deps).state,'RENDER_FAILED');assert.equal(m.files.length,0);
m=memory();m.invalid();assert.equal(run(config,fixture,m.deps).state,'INVALID_PDF');assert.equal(m.files.length,0);
m=memory();assert.equal(run(config,{...fixture,discountPaise:999999},m.deps).state,'REJECTED');assert.equal(run(config,{...fixture,kind:'SHOP_BILL'},m.deps).state,'REJECTED');
assert.equal(run(config,{...fixture,kind:'SHOP_BILL',paymentAcknowledged:true,paidPaise:23691},m.deps).state,'REJECTED');
assert.equal(run(config,{...fixture,kind:'SHOP_BILL',paymentAcknowledged:true,paidPaise:10000,buyer:''},m.deps).state,'ARCHIVED'); assert.equal(m.files[0].filename,'VE-900001_Walk-in-Customer.pdf');
assert.equal(context.veArchiveSnapshot_({...fixture,kind:'SHOP_BILL',paymentAcknowledged:true,paidPaise:10000}).duePaise,13690);
assert.equal(context.veArchiveSnapshot_({...fixture,kind:'SHOP_BILL',paymentAcknowledged:true,paidPaise:23690}).duePaise,0);
assert.equal(context.veArchiveSnapshot_({...fixture,kind:'SHOP_BILL',paymentAcknowledged:true,paidPaise:0}).duePaise,23690);
assert.equal(context.veArchiveSnapshot_({...fixture,deliveryPaise:null}).totalPaise,null);
assert.equal(context.veArchiveSnapshot_({...fixture,discountPaise:0,items:[{...fixture.items[0],unitPaise:null}]}).totalPaise,null);
assert.equal(context.veArchiveFilename_('VE-900001','../a\\b : c'),'VE-900001_a-b-c.pdf');
assert.throws(()=>context.veArchiveFilename_('VE-900001','a\u202Eb'));
m=memory();run(config,fixture,m.deps);m.files.push({...m.files[0]});assert.equal(run(config,fixture,m.deps).state,'CONFLICT');assert.equal(m.counts.create,1);
assert(!/\b(?:DriveApp|SpreadsheetApp|ScriptApp|doPost|doGet)\b/.test(source));
console.log('PASS: isolated archive fixture; no production mode, sanitized filenames, payment gate, PDF validation, immutable duplicates, integrity conflicts and lost-write recovery. Google conversion is not exercised.');
