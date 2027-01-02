import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url), context=vm.createContext({});
for(const file of ['InvoiceArchivePrototype.gs','InvoiceArchiveTemplate.gs'])vm.runInContext(fs.readFileSync(new URL('apps-script/'+file,root),'utf8'),context);
const logo=fs.readFileSync(new URL('business-logo-original.png',root));
// Verified clean original artwork, not the old logo with the registered mark.
assert.equal(createHash('sha256').update(logo).digest('hex'),'e6b4696aa35d32d80be2f1e57a4cc3323f0ee427c4d8361537068c6fef1f6433');
const base64=logo.toString('base64'), fixture={mode:'TEST_FIXTURE_ONLY',id:'VE-900002',reference:'VE-ABCDEFGH',kind:'SHOP_BILL',registeredAt:'2027-01-02T00:00:00.000Z',buyer:'काल्पनिक ग्राहक (TEST)',items:[{name:'यूपीवीसी पाइप',brand:'Sample Brand',size:'20 mm',unit:'pc',quantity:4,unitPaise:12000},{name:'एल्बो फिटिंग',brand:'Sample Brand',size:'25 mm',unit:'pc',quantity:5,unitPaise:3500},{name:'बॉल वाल्व',brand:'Sample Brand',size:'15 mm',unit:'pc',quantity:2,unitPaise:12500}],discountPaise:5500,deliveryPaise:0,paymentAcknowledged:true,paidPaise:50000};
const make=f=>context.veArchiveReviewHtml_(f,base64), html=make(fixture);
assert(html.includes('TEST SAMPLE ONLY'));assert(html.includes('data:image/png;base64,'+base64));assert(html.includes('विश्वकर्मा एंटरप्राइजेज'));assert(html.includes('काल्पनिक ग्राहक'));assert(html.includes('₹850.00'));assert(html.includes('₹500.00'));assert(html.includes('₹350.00'));
assert(!html.includes('http:'));assert(!html.includes('https:'));
const estimate={...fixture,kind:'ESTIMATE',paymentAcknowledged:false,paidPaise:null,deliveryPaise:null};const pending=make(estimate);assert(pending.includes('पुष्टि बाकी'));assert(!pending.includes('दर्ज भुगतान'));
const walk=make({...fixture,buyer:'',paidPaise:85000});assert(walk.includes('Walk-in Customer'));assert(walk.includes('₹0.00'));
const full=make({...fixture,items:Array.from({length:60},(_,i)=>({...fixture.items[i%3],name:'लंबा उत्पाद विवरण क्रम '+(i+1)+' · Long product example with fittings',size:'20 mm / 90 degree / demonstration item'})),paidPaise:0});assert(full.includes('क्रम 60'));assert(full.includes('table-header-group'));
const escaped=make({...fixture,buyer:'<img src=x>',items:[{...fixture.items[0],name:'<script>alert(1)</script>'}],paidPaise:0,discountPaise:0});assert(escaped.includes('&lt;script&gt;'));assert(!escaped.includes('<script>'));assert(escaped.includes('&lt;img src=x&gt;'));
assert.throws(()=>make({...fixture,mode:'PRODUCTION'}));assert.throws(()=>context.veArchiveReviewHtml_(fixture,'https://invalid.example/logo.png'));assert.throws(()=>make({...fixture,paymentAcknowledged:false}));
for (const [name,rendered] of [['short',html],['multipage',full],['pending',pending]]) {
  const staticFixture=fs.readFileSync(new URL('archive-review/'+name+'.html',root),'utf8');
  assert.equal(staticFixture,rendered.replace('data:image/png;base64,'+base64,'../business-logo-original.png'),name+' review fixture drift');
}
if(process.argv[2]==='--preview'){
  const out=path.resolve(process.argv[3]||'archive-review-output');fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'archive-short.html'),html);fs.writeFileSync(path.join(out,'archive-multipage.html'),full);fs.writeFileSync(path.join(out,'archive-pending.html'),pending);
}
console.log('PASS: review template, original logo digest, Hindi, amounts, payment gate, pending estimate, walk-in, escaping, 60-line fixture and production rejection. Google conversion not exercised.');
