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
