import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {customerAction,checkedDirectory,checkedProfile} from '../netlify/functions/lib/customer-model.mjs';
import {createCustomerHandler} from '../netlify/functions/admin-customers.mjs';
import {sampleCustomers} from '../customers-demo.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ctx=vm.createContext({console,Date,Map,Set,Object,Number,JSON});
vm.runInContext(read('apps-script/OrdersProduction.gs')+'\n'+read('apps-script/CustomerDirectory.gs'),ctx);
const now=Date.parse('2026-12-29T00:00:00.000Z');
const at=n=>new Date(now-n*86400000);
const row=(i,buyer,mobile,days,address='')=>({row:['VE-'+String(i).padStart(6,'0'),i,'VE-0000000'+i,at(days),at(days),buyer,mobile,address?'delivery':'pickup',address,'',100,0,0,100,0,100,'','UNCONFIRMED'],index:i+1});
const sources=[row(1,'Older name','+91 90000 00001',100,'Old address'),row(2,'Current name','9000000001',1,'New address'),row(3,'Other buyer','9000000002',100),row(4,'Same name','123',2),row(5,'Same name','123',3),row(6,'Cancelled customer','9000000003',4)];
const orders=new Map(sources.map(r=>[r.row[0],r]));
const done={revision:3,status:'COMPLETED',itemsPaise:10000,deliveryPaise:0,totalPaise:10000};
const cancelled={revision:1,status:'CANCELLED',itemsPaise:null,deliveryPaise:null,totalPaise:null};
const history=new Map([[sources[0].row[0],[done]],[sources[1].row[0],[done]],[sources[5].row[0],[cancelled]]]);
ctx.orders=orders;ctx.history=history;ctx.now=now;
const evaluate=p=>{ctx.p=p;return JSON.parse(vm.runInContext('JSON.stringify(crmProcess(p,orders,history,now))',ctx));};
const list={action:'customerDirectory',page:1,query:'',segment:'ALL'};
const d=evaluate(list).directory;
assert.equal(d.total,5);assert.equal(d.counts.REPEAT,1);assert.equal(d.counts.NO_VALID_MOBILE,2);assert.equal(d.counts.NO_COMPLETED,4);assert.equal(d.counts.INACTIVE,1);
assert.equal(d.completedValuePaise,20000);assert.equal(d.rows[0].requests,2);assert.equal(d.rows[0].buyer,'Current name');assert.equal(d.rows[0].mobileMasked,'•••• 0001');
assert.equal(evaluate({...list,query:'+91 90000 00001'}).directory.total,1);assert.equal(evaluate({...list,query:'Older name'}).directory.total,1);assert.equal(evaluate({...list,segment:'REPEAT'}).directory.total,1);
assert.equal(evaluate({...list,segment:'NO_VALID_MOBILE'}).directory.total,2);
assert(!JSON.stringify(d).includes('9000000001'));assert(!JSON.stringify(d).includes('New address'));
const profileReq={action:'customerProfile',id:d.rows[0].id,reference:d.rows[0].reference,page:1};
const profile=evaluate(profileReq).profile;
assert.equal(profile.mobile,'9000000001');assert.equal(profile.address,'New address');assert.equal(profile.history.total,2);assert.equal(profile.customer.completed,2);assert.deepEqual(profile.aliases,['Current name','Older name']);
assert.throws(()=>evaluate({...profileReq,reference:'VE-00000009'}),/NOT_FOUND/);
assert.throws(()=>customerAction({action:'update',id:'VE-000001'}));assert.throws(()=>customerAction({...list,url:'https://example.com'}));assert.throws(()=>customerAction({...list,segment:'bad'}));
assert.deepEqual(checkedDirectory(d,list),d);assert.deepEqual(checkedProfile(profile,profileReq),profile);
assert.throws(()=>checkedDirectory({...d,rows:[{...d.rows[0],mobile:'9000000001'},...d.rows.slice(1)]},list));
assert.throws(()=>checkedProfile({...profile,mobile:'9000000008'},profileReq));
assert.throws(()=>checkedProfile({...profile,customer:{...profile.customer,id:'VE-000009'}},profileReq));
const SITE='https://leafy-panda-558fad.netlify.app',validContext={deploy:{context:'production'}};
const env={CUSTOMERS_PROD_ENABLED:'true',ORDERS_PROD_REGISTER_URL:'https://script.google.com/macros/s/'+'A'.repeat(35)+'/exec',ORDERS_PROD_API_KEY:'a'.repeat(64)};
let calls=0;
const opts={env,clock:()=>now,verifyAdmin:async()=>true,readOwner:async()=>({login:'Amitbhai-2152',sessionExp:now+60000,accessExpiresAt:0}),bridge:async(_fetch,url,key,mode,p)=>{calls++;assert.equal(url,env.ORDERS_PROD_REGISTER_URL);assert.equal(mode,'PRODUCTION');return evaluate(p);}};
const req=(payload=list,origin=SITE,headerOrigin=origin)=>new Request(origin+'/api/admin-customers',{method:'POST',headers:{'Content-Type':'application/json',Origin:headerOrigin,'Sec-Fetch-Site':'same-origin'},body:JSON.stringify(payload)});
const handler=createCustomerHandler(opts);
let r=await handler(req(),validContext);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal((await r.json()).directory.total,5);
r=await handler(req(profileReq),validContext);assert.equal(r.status,200);assert.equal((await r.json()).profile.history.total,2);assert.equal(calls,2);
for(const [override,request,context,status] of [
 [{},req(list,'https://deploy-preview-99--leafy-panda-558fad.netlify.app'),validContext,403],
 [{},req(),{deploy:{context:'deploy-preview'}},403],
 [{},req(list,SITE,'https://evil.example'),validContext,403],
 [{verifyAdmin:async()=>false},req(),validContext,401],
 [{readOwner:async()=>({login:'other',sessionExp:now+1,accessExpiresAt:0})},req(),validContext,403],
 [{readOwner:async()=>({login:'Amitbhai-2152',sessionExp:now-1,accessExpiresAt:0})},req(),validContext,403],
 [{env:{...env,CUSTOMERS_PROD_ENABLED:'false'}},req(),validContext,403],
 [{env:{...env,ORDERS_TEST_API_KEY:'b'.repeat(64)}},req(),validContext,503],
 [{},req({action:'sendMarketing'}),validContext,400],
 [{},req({...list,query:'x'.repeat(1600)}),validContext,400]
])assert.equal((await createCustomerHandler({...opts,...override})(request,context)).status,status);
assert.equal(calls,2);
const sample=sampleCustomers(list);assert(sample.total>0);assert(sample.rows.every(x=>!Object.hasOwn(x,'mobile')));assert.match(read('customers.mjs'),/if\(!live\)return sampleCustomers/);assert.doesNotMatch(read('customers.mjs'),/localStorage|sessionStorage|sendBeacon|wa\.me|onesignal/i);
assert.match(read('customers.html'),/Sending and contact export are disabled/);
assert.match(read('netlify.toml'),/for = "\/customers\.html"[\s\S]*?Cache-Control = "no-store"/);
assert.match(read('apps-script/OrdersProduction.gs'),/crmCleanAction\(p\)/);assert.match(read('apps-script/OrdersProduction.gs'),/return crmProcess\(p,orders,history\)/);
console.log('PASS: read-only grouping, shared/invalid phone handling, address/history, segments, signed owner production gate, preview denial, bounded inputs, no marketing send, masked directory and private no-store.');

// Global rankings use actual completion dates and do not depend on the directory page.
const rankReq={action:'customerLeaderboard',mode:'VALUE',period:'ALL'};
const {checkedLeaderboard,checkedRecord}=await import('../netlify/functions/lib/customer-model.mjs');
history.get(sources[0].row[0])[0]={...done,at:at(100).toISOString()};history.get(sources[1].row[0])[0]={...done,at:at(1).toISOString()};
assert.equal(checkedLeaderboard(evaluate(rankReq).leaderboard,rankReq).rows[0].completed,2);
assert.equal(evaluate({...rankReq,period:'7'}).leaderboard.rows[0].completed,1);
for(let i=10;i<40;i++){const r=row(i,'Fixture '+i,'90000000'+String(i).padStart(2,'0'),2);r.row[2]='VE-000000'+String(i).padStart(2,'0');orders.set(r.row[0],r);history.set(r.row[0],[{...done,at:at(1).toISOString(),totalPaise:i*10000}]);}
const global=evaluate(rankReq).leaderboard;assert.equal(global.total,31);assert.equal(global.rows[0].id,'VE-000039');assert.equal(global.rows.length,10);assert.equal(evaluate({...rankReq,mode:'ORDERS'}).leaderboard.rows[0].id,'VE-000002');
assert.throws(()=>checkedLeaderboard({...global,rows:[...global.rows].reverse()},rankReq));assert.throws(()=>customerAction({...rankReq,period:'FOREVER'}));
assert.equal((await handler(req(rankReq),validContext)).status,200);
// Mock dedicated sheet only; registered order fixtures are not written.
const cells=[['Customer key','Record JSON','Revision','Updated at']];let writes=0;
const sheet={getLastRow:()=>cells.length,getRange:(r,c,n,w)=>({getValues:()=>cells.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w)),setValues:v=>{writes++;cells[r-1]=v[0];}})};
ctx.SpreadsheetApp={flush:()=>{}};ctx.sheet=sheet;ctx.enabled=true;
vm.runInContext(read('apps-script/CustomerRecords.gs')+'\nproductionBook=()=>({getSheetByName:()=>sheet});prop=()=>enabled?"true":"";',ctx);
const recordReq={action:'customerRecord',id:profileReq.id,reference:profileReq.reference};
const initial=evaluate(recordReq).record;assert.equal(initial.revision,0);assert.equal(initial.consent,'UNKNOWN');
const save={...recordReq,action:'saveCustomerRecord',revision:0,tags:'=fixture',notes:'@fixture',consent:'OPT_IN',source:'Fictional explicit consent',attested:true};
const saved=checkedRecord(evaluate(save).record,save);assert.equal(saved.revision,1);assert.equal(writes,1);assert(cells[1][1].startsWith('{'));assert.equal(evaluate(recordReq).record.notes,'@fixture');
assert.throws(()=>evaluate(save),/STALE/);assert.throws(()=>evaluate({...save,revision:1,attested:false}),/BAD_REQUEST/);assert.equal(writes,1);
ctx.enabled=false;assert.throws(()=>evaluate({...save,revision:1}),/UNCONFIGURED/);assert.equal(writes,1);
assert.equal((await handler(req({...save,revision:1}),validContext)).status,403);
assert.equal((await handler(req(recordReq),validContext)).status,200);
assert.equal(sampleCustomers(rankReq).rows[0].buyer,'Sample household A');
console.log('PASS: global rank beyond 25, period, frequency/value tie order, strict rank response, dedicated metadata, revision conflict, formula-safe JSON, explicit opt-in and disabled write gates.');

// Phase 35C: contact-only writes, duplicate prevention and shared metadata after later orders.
const {checkedContacts,checkedContact}=await import('../netlify/functions/lib/customer-model.mjs');
const contactCells=[['Contact ID','Contact JSON','Revision','Updated at']];let contactWrites=0;
const contactSheet={getLastRow:()=>contactCells.length,getRange:(r,c,n,w)=>({getValues:()=>contactCells.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w)),setValues:v=>{contactWrites++;contactCells[r-1]=v[0];}})};
ctx.contactSheet=contactSheet;ctx.contactEnabled=true;ctx.enabled=true;
ctx.Utilities={getUuid:()=> 'abcdefab-cdef-abcd-efab-cdefabcdefab'};
vm.runInContext(read('apps-script/CustomerContacts.gs')+'\nproductionBook=()=>({getSheetByName:n=>n===CRM_CONTACT_TAB?contactSheet:sheet});prop=n=>n==="CRM_CONTACTS_WRITE_ENABLED"?(contactEnabled?"true":""):(enabled?"true":"");',ctx);
const contactList={action:'customerContacts',page:1,query:'',filter:'ALL'};
const create={action:'createCustomerContact',name:'=Fixture name',mobile:'9000000099',village:'Fixture village',address:'@Fixture address',role:'PLUMBER'};
assert.equal(evaluate(contactList).contacts.saved,0);
const countBefore=orders.size,eventsBefore=history.size;
const c=checkedContact(evaluate(create).contact,create);
assert.equal(contactWrites,1);assert.equal(orders.size,countBefore);assert.equal(history.size,eventsBefore);
assert(contactCells[1][1].startsWith('{'));
assert.throws(()=>evaluate(create),/CONFLICT/);
assert.throws(()=>evaluate({...create,mobile:'9000000001'}),/CONFLICT/);
const contactsResult=checkedContacts(evaluate(contactList).contacts,contactList);
assert.equal(contactsResult.offlineOnly,1);assert.equal(contactsResult.linkedCount,0);
assert(!JSON.stringify(contactsResult).includes('9000000099'));assert(!JSON.stringify(contactsResult).includes('@Fixture address'));
assert.equal(evaluate({...contactList,filter:'PLUMBER'}).contacts.total,1);
assert.equal(evaluate({...contactList,query:'fixture village'}).contacts.total,1);
const update={action:'updateCustomerContact',id:c.id,revision:1,name:'Fixture updated',village:'Village B',address:'',role:'CONTRACTOR'};
assert.equal(checkedContact(evaluate(update).contact,update).revision,2);
assert.throws(()=>evaluate(update),/STALE/);assert.throws(()=>customerAction({...update,mobile:'9000000098'}),/BAD_REQUEST/);
const cr={action:'contactRecord',id:c.id};assert.equal(checkedRecord(evaluate(cr).record,cr).consent,'UNKNOWN');
const cs={action:'saveContactRecord',id:c.id,revision:0,tags:'Walk-in',notes:'Fixture note',consent:'OPT_OUT',source:'Fixture preference',attested:false};
assert.equal(checkedRecord(evaluate(cs).record,cs).consent,'OPT_OUT');
const later=row(99,'Later order','9000000099',0);later.row[2]='VE-00000099';orders.set(later.row[0],later);
const linked=evaluate(contactList).contacts;assert.equal(linked.offlineOnly,0);assert.equal(linked.linkedCount,1);assert.equal(linked.rows[0].linked.id,'VE-000099');
assert.equal(evaluate({action:'customerRecord',id:'VE-000099',reference:'VE-00000099'}).record.consent,'OPT_OUT');
assert.equal(evaluate({...contactList,filter:'OFFLINE'}).contacts.total,0);
ctx.contactEnabled=false;assert.throws(()=>evaluate({...update,revision:2}),/UNCONFIGURED/);
assert.throws(()=>evaluate({...cs,revision:1}),/UNCONFIGURED/);
assert.equal((await handler(req(create),validContext)).status,403);
assert.equal((await handler(req(cs),validContext)).status,403);
assert.equal((await handler(req(contactList),validContext)).status,200);
const previewContacts=sampleCustomers(contactList);assert.equal(previewContacts.offlineOnly,2);assert(previewContacts.rows.every(x=>!Object.hasOwn(x,'mobile')));
assert.equal(sampleCustomers({...list,segment:'VIP'}).total,1);assert(sampleCustomers({...list,segment:'NEW'}).total>0);
console.log('PASS: separate offline contact registration, masking, duplicates, immutable phone, filtering, optimistic revision, automatic order linking, shared opt-out, separate write gates, VIP/new segmentation.');

// Phase 35D: read-only full-register reconciliation with the original payment model.
const {reconcileFinance,financeView,financeHistory}=await import('../netlify/functions/lib/customer-finance.mjs');
const stamp=new Date(now).toISOString();
const cust=[{id:'VE-000001',reference:'VE-00000001',buyer:'Fixture A',mobileMasked:'•••• 0001'},{id:'VE-000003',reference:'VE-00000003',buyer:'Fixture B',mobileMasked:'•••• 0002'},{id:'VE-000004',reference:'VE-00000004',buyer:'Fixture C',mobileMasked:null}];
const os={customers:cust,rows:[['VE-000001','VE-00000001','COMPLETED',100000,0],['VE-000002','VE-00000002','CONFIRMED',50000,0],['VE-000003','VE-00000003','CANCELLED',30000,1],['VE-000004','VE-00000004','UNCONFIRMED',null,2]],asOf:stamp};
const ps={summaries:[{id:'VE-000001',reference:'VE-00000001',revision:3,net:60000,total:100000},{id:'VE-000003',reference:'VE-00000003',revision:1,net:10000,total:30000}],allNet:70000,asOf:stamp};
const f=reconcileFinance(os,ps,now);assert.equal(f.totals.net,70000);assert.equal(f.totals.paid,60000);assert.equal(f.totals.due,90000);assert.equal(f.totals.refund,10000);assert.equal(f.totals.dueCustomers,1);assert.equal(f.groups[0].dueOrders,2);
const fp={action:'customerFinance',mode:'DUE',page:1,query:''};
assert.equal(financeView(f,fp).finance.rows[0].due,90000);assert.equal(financeView(f,{...fp,mode:'REFUND'}).finance.rows[0].refund,10000);assert.equal(financeView(f,{...fp,mode:'PAID'}).finance.total,1);
assert.equal(financeView(f,{action:'customerFinanceProfile',id:cust[0].id,reference:cust[0].reference,page:1}).financialProfile.total,2);
assert.throws(()=>reconcileFinance(os,{...ps,allNet:0},now));
assert.throws(()=>reconcileFinance(os,{...ps,summaries:[...ps.summaries,{id:'VE-000010',reference:'VE-00000010',revision:1,net:10,total:100}],allNet:70010},now));
assert.throws(()=>reconcileFinance(os,{...ps,summaries:[{...ps.summaries[0],total:99999},ps.summaries[1]]},now));
assert.throws(()=>reconcileFinance({...os,rows:[...os.rows,os.rows[0]]},ps,now));
assert.throws(()=>reconcileFinance({...os,asOf:'2020-01-01T00:00:00.000Z'},ps,now));
assert.throws(()=>customerAction({action:'customerFinancialSnapshot'}));assert.throws(()=>customerAction({...fp,mode:'SAVE'}));
const payCtx=vm.createContext({Date,Map,Set,Object,Number,JSON});
vm.runInContext(read('apps-script/PaymentRegister.gs'),payCtx);
payCtx.sheet={getLastRow:()=>4,getRange:(r,c,n,w)=>({getValues:()=>r===1?[['Request ID','Private estimate no.','Public reference','Recorded at (UTC)','Event','Amount (paise)','Signed change (paise)','Method','Revision','Reversed entry ID','Reason (JSON text)','Confirmed total (paise)']]:[
 ['a'.repeat(32),'VE-000001','VE-00000001',stamp,'RECEIPT',80000,80000,'CASH',1,'','"fixture"',100000],
 ['b'.repeat(32),'VE-000001','VE-00000001',stamp,'REFUND',20000,-20000,'CASH',2,'','"fixture"',100000],
 ['c'.repeat(32),'VE-000001','VE-00000001',stamp,'VOID',20000,20000,'CASH',3,'b'.repeat(32),'"fixture correction"',100000]
 ]})};
const snap=JSON.parse(vm.runInContext('JSON.stringify(payProcess(payAction({action:"customerFinancialSnapshot"}),sheet))',payCtx)).snapshot;
assert.equal(snap.allNet,80000);assert.deepEqual(Object.keys(snap.summaries[0]).sort(),['id','reference','revision','net','total'].sort());
const h=JSON.parse(vm.runInContext('JSON.stringify(payProcess({action:"history",id:"VE-000001",reference:"VE-00000001"},sheet))',payCtx));
const hist=financeHistory({id:'VE-000001',reference:'VE-00000001',status:'COMPLETED',totalPaise:100000},h,{id:'VE-000001',reference:'VE-00000001'}).financialHistory;
assert.equal(hist.order.net,80000);assert.equal(hist.entries.length,3);assert(hist.entries.some(e=>e.voided));assert(!JSON.stringify(hist).includes('fixture'));
let finCalls=0;
const financeEnv={...env,CUSTOMERS_FINANCE_ENABLED:'true',PAYMENTS_PROD_ENABLED:'true',PAYMENTS_PROD_KEY:'b'.repeat(64),PAYMENTS_PROD_URL:'https://script.google.com/macros/s/'+'B'.repeat(35)+'/exec'};
const finHandler=createCustomerHandler({...opts,env:financeEnv,bridge:async(_fetch,url,key,mode,p)=>{finCalls++;assert.equal(p.action,'customerFinancialSnapshot');return {snapshot:mode==='PRODUCTION'?os:ps};}});
assert.equal((await finHandler(req(fp),validContext)).status,200);assert.equal(finCalls,2);
assert.equal((await handler(req(fp),validContext)).status,403);assert.equal((await finHandler(req(fp,'https://deploy-preview-45--leafy-panda-558fad.netlify.app'),validContext)).status,403);assert.equal(finCalls,2);
const badFin=createCustomerHandler({...opts,env:financeEnv,bridge:async(_f,_u,_k,mode)=>({snapshot:mode==='PRODUCTION'?os:{...ps,allNet:0}})});
assert.equal((await badFin(req(fp),validContext)).status,502);
const sampleFin=sampleCustomers(fp);assert(sampleFin.totals.due>0);assert(sampleFin.totals.refund>0);
console.log('PASS: read-only payment snapshot, refund and void net, all-register debt, orphan/mismatch rejection, customer profile and history, finance activation and preview isolation.');

await import('./notification-centre.mjs');

await import('./firebase-pilot.mjs');
