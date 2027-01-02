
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
