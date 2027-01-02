
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const ctx=vm.createContext({console});
vm.runInContext(fs.readFileSync(new URL('../invoice-archive-production/Code.gs',import.meta.url),'utf8'),ctx);
const call=(name,...args)=>ctx[name](...args);
const row=(staff=false)=>['VE-000101',101,'VE-ABCDEFGH',new Date('2027-01-02T00:00:00Z'),'','Amit Example','', 'pickup','','',120,0,20,100,0,100,'','UNCONFIRMED',JSON.stringify([{name:'Pipe',unit:'pc',brand:'',size:'',quantity:2,unitMrpPaise:6000,amountPaise:12000,...(staff?{staffActor:'Amitbhai-2152',priceSource:'STAFF_OVERRIDE',sellingPricePaise:6000}: {})}]),'',''];
const act=[['VE-000101','VE-ABCDEFGH',1,'2027-01-02T00:01:00Z','CONFIRMED',10000,0,10000,'Shop sale confirmed at checkout']];
const ack=(paid,mode,alloc)=>[['VE-000101','VE-ABCDEFGH','2027-01-02T00:02:00.000Z',10000,paid,mode,JSON.stringify(alloc)]];
test('registered estimate uses original quote, no payment guess',()=>{const p=call('vaSnapshot_',row(),[],[]);assert.equal(p.kind,'ESTIMATE');assert.equal(p.totalPaise,10000);assert.equal(p.paidPaise,null);});
test('staff must await explicit acknowledgement, including zero payment',()=>{assert.equal(call('vaSnapshot_',row(true),act,[]),null);const p=call('vaSnapshot_',row(true),act,ack(0,'unpaid',[]));assert.equal(p.paidPaise,0);assert.equal(p.duePaise,10000);});
test('partial and full payments reconcile',()=>{for(const n of [2500,10000]){const p=call('vaSnapshot_',row(true),act,ack(n,n===10000?'full':'partial',[{method:'CASH',amount:n}]));assert.equal(p.duePaise,10000-n);}});
test('disagreeing ledger or source rejected',()=>{assert.throws(()=>call('vaSnapshot_',row(true),act,ack(2500,'full',[{method:'CASH',amount:2500}])));const r=row();r[15]=200;assert.throws(()=>call('vaSnapshot_',r,[],[]));});
test('archive HTML escapes buyer and does not label as TEST',()=>{const r=row();r[5]='<script>';const s=call('vaSnapshot_',r,[],[]);const html=call('veArchiveLiveHtml_',s,'iVBORw0KGgoAAAA');assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/TEST SAMPLE/);assert.equal(call('veArchiveFilename_','VE-000101',''),'VE-000101_Walk-in-Customer.pdf');});
test('disabled worker never calls Drive or spreadsheet',()=>{let reads=0;ctx.PropertiesService={getScriptProperties:()=>({getProperty:()=>{reads++;return 'false';}})};call('processProductionInvoiceArchive');assert.equal(reads,1);});

test('acknowledgement disabled or unavailable does not alter checkout response',()=>{const c=vm.createContext({console:{warn(){}}});vm.runInContext(fs.readFileSync(new URL('../apps-script/PaymentRegister.gs',import.meta.url),'utf8'),c);let mode='false';c.PropertiesService={getScriptProperties:()=>({getProperty:()=>mode})};const result={summary:{net:0,id:'VE-000101',reference:'VE-ABCDEFGH',revision:0,total:null}};const req={id:'VE-000101',reference:'VE-ABCDEFGH',order:{totalPaise:10000},mode:'unpaid',allocations:[]};assert.doesNotThrow(()=>c.payArchiveAcknowledge_(req,null,result));mode='true';assert.doesNotThrow(()=>c.payArchiveAcknowledge_(req,null,result));});
test('reserved Drive ID reused on retry',()=>{const map=new Map(),props={getProperty:k=>map.get(k),setProperty:(k,v)=>map.set(k,v)};let calls=0;ctx.veDriveRequest_=()=>{calls++;return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({ids:['reserved123456789']})}};assert.equal(call('veDriveReserve_',props,'one'),'reserved123456789');assert.equal(call('veDriveReserve_',props,'one'),'reserved123456789');assert.equal(calls,1);});

test('real public register pending-confirmation sentinel preserves unknown total and fee',()=>{
 const r=row();r[14]='Pending confirmation';r[15]='Pending confirmation';r[7]='delivery';
 const p=call('vaSnapshot_',r,[],[]);assert.equal(p.deliveryPaise,null);assert.equal(p.totalPaise,null);
 r[14]='unknown';assert.throws(()=>call('vaSnapshot_',r,[],[]));
 const m=row();const i=JSON.parse(m[18]);i[0].unitMrpPaise=null;i[0].amountPaise=null;m[18]=JSON.stringify(i);
 m[10]=0;m[11]=1;m[12]=0;m[13]=0;m[15]='Pending confirmation';
 const q=call('vaSnapshot_',m,[],[]);assert.equal(q.totalPaise,null);assert.equal(q.items[0].unitPaise,null);
});
test('source adapter opens exact schemas, setup and two ticks commit once without modifying source',()=>{
 const c=vm.createContext({console:{log(){},warn(s){throw Error(s)}}});
 vm.runInContext(fs.readFileSync(new URL('../invoice-archive-production/Code.gs',import.meta.url),'utf8'),c);
 const h=expr=>JSON.parse(vm.runInContext('JSON.stringify('+expr+')',c));
 const tabs=(id,name)=>({id,name,lists:new Map(),getId(){return id},getName(){return name},getSheetByName(n){return this.lists.get(n)},insertSheet(n){return makeSheet(this,n,77,[])}});
 const makeSheet=(book,name,id,data)=>{const s={data,getSheetId:()=>id,getLastRow:()=>data.length,getMaxRows:()=>100,getRange(row,col,n,w){return {getValues:()=>data.slice(row-1,row-1+n).map(r=>r.slice(col-1,col-1+w)),setValues(v){assert.equal(name,'Invoice Archive');for(let i=0;i<v.length;i++)data[row-1+i]=v[i].slice();return this},setNumberFormat(){return this}}},setFrozenRows(){},insertRowsAfter(){throw Error('unexpected expansion')}};book.lists.set(name,s);return s};
 const orders=tabs('o'.repeat(25),'Vishwakarma Enterprises – Estimate Register'),payment=tabs('p'.repeat(25),'Vishwakarma Enterprises – Private Payments');
 const reg=makeSheet(orders,'Estimate Register',1,[h('VA_ORDER_HEADERS')]),activity=makeSheet(orders,'Order Activity',2,[h('VA_ACTIVITY_HEADERS')]),acks=makeSheet(payment,'Invoice Archive Confirmations',3,[h('VA_ACK_HEADERS')]);
 const map=new Map([['VA_ORDERS_SHEET_ID',orders.id],['VA_PAYMENTS_SHEET_ID',payment.id],['VA_ACK_TAB_ID','3']]);
 const props={getProperty:k=>map.get(k)??null,setProperty:(k,v)=>map.set(k,v),setProperties:o=>Object.entries(o).forEach(([k,v])=>map.set(k,v)),deleteProperty:k=>map.delete(k)};
 c.PropertiesService={getScriptProperties:()=>props};c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
 c.SpreadsheetApp={openById:id=>id===orders.id?orders:id===payment.id?payment:null,flush(){}};
 c.veDriveFolder_=()=>{props.setProperty('VE_ARCHIVE_PROD_FOLDER_ID','folder123456789');return 'folder123456789'};
 c.veDriveOwnerOnly_=()=>{};c.veDriveGet_=()=>({name:'Vishwakarma Enterprises - Invoice Archive',mimeType:'application/vnd.google-apps.folder',trashed:false,appProperties:{archive:'ve-archive-prod-v1'}});
 c.veDriveLiveLogo_=()=>'';let saves=0;c.veDriveSaveLive_=()=>{saves++;return ['file123456789','VE-000101_Amit-Example.pdf','a'.repeat(64)]};
 c.setupProductionInvoiceArchive();assert.equal(orders.getSheetByName('Invoice Archive').data.length,1);
 const r=row();r[3]=new Date(Date.now()+1000);reg.data.push(r);
 props.setProperty('VA_ENABLED','true');c.processProductionInvoiceArchive();c.processProductionInvoiceArchive();
 assert.equal(saves,1);assert.equal(orders.getSheetByName('Invoice Archive').data.length,2);
 assert.equal(reg.data.length,2);assert.equal(activity.data.length,1);assert.equal(acks.data.length,1);
});

test('service-only and mixed archive use canonical service rate and existing payment acknowledgement',()=>{
 const svc={kind:'service',serviceId:'SVC-BOREWELL',unit:'foot',quantity:10,unitPricePaise:1000,amountPaise:10000,name:'Borewell service',nameHi:'बोरिंग सेवा',priceSource:'STAFF_SERVICE',staffActor:'Amitbhai-2152'};
 const r=row(true);r[10]=100;r[12]=0;r[18]=JSON.stringify([svc]);assert.equal(call('vaSnapshot_',r,act,[]),null);
 for(const n of [0,2500,10000]){
  const p=call('vaSnapshot_',r,act,ack(n,n===0?'unpaid':n===10000?'full':'partial',n?[{method:'UPI',amount:n}]:[]));
  assert.equal(p.kind,'SHOP_BILL');assert.equal(p.items[0].kind,'service');assert.equal(p.items[0].unitPaise,1000);assert.equal(p.totalPaise,10000);assert.equal(p.duePaise,10000-n);
  const html=call('veArchiveLiveHtml_',p,'iVBORw0KGgoAAAA');assert.match(html,/Borewell service/);assert.match(html,/सामान \/ सेवा/);assert.match(html,/10 foot/);
 }
 const product={kind:'product',productId:'P001',name:'Pipe',brand:'Mock',size:'25 mm',unit:'piece',quantity:1,amountPaise:5000,sellingPricePaise:5000,catalogueMrpPaise:6000,priceSource:'STAFF_OVERRIDE',staffActor:'Amitbhai-2152'};
 r[18]=JSON.stringify([product,{...svc,quantity:5,amountPaise:5000}]);const mixed=call('vaSnapshot_',r,act,ack(0,'unpaid',[]));assert.equal(mixed.items.length,2);assert.equal(mixed.items[0].unitPaise,5000);assert.equal(mixed.items[1].unitPaise,1000);
 r[18]=JSON.stringify([product,{...svc,quantity:5,amountPaise:5000,productId:'P002'}]);assert.throws(()=>call('vaSnapshot_',r,act,ack(0,'unpaid',[])));
 r[18]=JSON.stringify([svc]);r[12]=1;r[13]=99;r[15]=99;assert.throws(()=>call('vaSnapshot_',r,act,ack(0,'unpaid',[])));
});
