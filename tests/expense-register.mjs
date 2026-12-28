import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {createHmac} from 'node:crypto';
import {action,report,istDay} from '../netlify/functions/lib/expense-model.mjs';import {createExpensesHandler} from '../netlify/functions/admin-expenses.mjs';import {makeAdminCookie,makeGithubCookie} from '../netlify/functions/lib/session.mjs';
const key='a'.repeat(64),props={EXPENSES_SHEET_ID:'private-expense-fixture-id123456',EXPENSES_KEY:key},rows=[],used=new Set();let sheet=null,writes=0,bookName='Vishwakarma Enterprises – Private Expenses';
const mkSheet=()=>({getName:()=> 'Expense History',getLastRow:()=>rows.length,getMaxRows:()=>100,insertRowsAfter(){},setFrozenRows(){},getRange(r,c,n=1,w=1){const a={getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[r+i-1]?.[c+j-1]??'')),setNumberFormat:()=>a,setValues(values){writes++;for(let i=0;i<n;i++){rows[r+i-1]??=[];for(let j=0;j<w;j++)rows[r+i-1][c+j-1]=values[i][j];}return a;}};return a;}});
const ctx=vm.createContext({Date,console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,x)=>props[k]=x})},SpreadsheetApp:{openById:()=>({getId:()=>props.EXPENSES_SHEET_ID,getName:()=>bookName,getSheets:()=>sheet?[sheet]:[],getSheetByName:()=>sheet,insertSheet:()=>sheet=mkSheet()}),flush(){}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},CacheService:{getScriptCache:()=>({get:k=>used.has(k),put:k=>used.add(k)})},Utilities:{Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(v,k)=>Array.from(createHmac('sha256',k).update(v).digest())},ContentService:{MimeType:{JSON:'json'},createTextOutput:x=>({setMimeType:()=>x})}});

vm.runInContext(fs.readFileSync(new URL('../apps-script/ExpenseRegister.gs',import.meta.url),'utf8'),ctx);
bookName='Existing Orders';assert.throws(()=>ctx.setupExpenses());assert.equal(writes,0);bookName='Vishwakarma Enterprises – Private Expenses';ctx.setupExpenses();ctx.setupExpenses();assert.equal(writes,1);
let nonce=0;const sign=(p,mode='EXPENSES_PRODUCTION')=>{const issuedAt=Date.now(),n=(++nonce).toString(16).padStart(32,'0'),payload=JSON.stringify(p);return {version:1,mode,issuedAt,nonce:n,payload,signature:createHmac('sha256',key).update(['VE_EXPENSES_PROD_V1',issuedAt,n,payload].join('\n')).digest('hex')};};
const call=e=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(e)}})),write=p=>call(sign(p));
const today=istDay(Date.now()),month=today.slice(0,7),previous=new Date(Date.parse(month+'-01')-86400000).toISOString().slice(0,10),p={action:'record',requestId:'1'.repeat(32),date:today,category:'ELECTRICITY',amount:150000,method:'UPI',note:'=HYPERLINK("unsafe")'};
assert.throws(()=>action({...p,amount:0}));assert.throws(()=>action({...p,amount:-1}));assert.throws(()=>action({...p,amount:0.1}));assert.throws(()=>action({...p,date:'2099-01-01'}));assert.throws(()=>action({...p,category:'STOCK'}));
assert.equal(call(p).code,'DENIED');assert.equal(call(sign(p,'TEST')).code,'DENIED');assert.equal(write(p).ok,true);assert.equal(writes,2);const first=JSON.stringify(rows[1]);assert(rows[1][2].startsWith('{'));assert.equal(write(p).entry.id,p.requestId);assert.equal(writes,2);assert.equal(write({...p,amount:5}).code,'REQUEST_CONFLICT');
const second={...p,requestId:'2'.repeat(32),category:'FUEL',amount:80000,method:'CASH',note:''};assert.equal(write(second).ok,true);
assert.equal(write({...p,requestId:'3'.repeat(32),date:previous,amount:30000}).ok,true);
const list={action:'list',month,page:1};let q=write(list);assert.equal(q.total,230000);assert.equal(q.categories.ELECTRICITY,150000);assert.equal(q.categories.FUEL,80000);assert.equal(q.active,2);assert.equal(q.count,2);assert.equal(write({...list,month:previous.slice(0,7)}).total,30000);
assert.equal(report(q,list).total,230000);assert.throws(()=>report({...q,total:1},list));assert.throws(()=>report({...q,rows:[q.rows[0],q.rows[0]]},list));
const reverse={action:'reverse',requestId:'4'.repeat(32),target:p.requestId,reason:'Wrong entry'};assert.equal(write(reverse).entry.voided,true);assert.equal(JSON.stringify(rows[1]),first);assert.equal(write(reverse).entry.correction.id,reverse.requestId);assert.equal(writes,5);assert.equal(write({...reverse,requestId:'5'.repeat(32)}).code,'TARGET');q=write(list);assert.equal(q.total,80000);assert.equal(q.active,1);assert.equal(q.count,2);assert.equal(q.rows.find(r=>r.id===p.requestId).correction.reason,'Wrong entry');
const signed=sign(list);assert.equal(call(signed).ok,true);assert.equal(call(signed).code,'REPLAY');const tampered=rows[1][2];rows[1][2]='broken';assert.equal(write(list).code,'SCHEMA');rows[1][2]=tampered;
process.env.ADMIN_PASSWORD='fixture-password';process.env.GITHUB_CLIENT_SECRET='fixture-secret';const site='https://leafy-panda-558fad.netlify.app',url=site+'/api/admin-expenses',runtime={deploy:{context:'production'}},env={EXPENSES_PROD_ENABLED:'true',EXPENSES_PROD_KEY:key,EXPENSES_PROD_URL:'https://script.google.com/macros/s/'+'A'.repeat(40)+'/exec'};
let calls=0;const handler=createExpensesHandler({env,fetcher:async(u,opts)=>{calls++;assert.equal(u,env.EXPENSES_PROD_URL);const e=JSON.parse(opts.body);assert.equal(e.mode,'EXPENSES_PRODUCTION');assert.equal(e.signature,createHmac('sha256',key).update(['VE_EXPENSES_PROD_V1',e.issuedAt,e.nonce,e.payload].join('\n')).digest('hex'));return Response.json(call(e));}});
const r=new Request(url),admin=(await makeAdminCookie(r,process.env.ADMIN_PASSWORD)).split(';')[0],owner=(await makeGithubCookie(r,{login:'Amitbhai-2152',sessionExp:Date.now()+60000,accessExpiresAt:0})).split(';')[0],cookie=admin+'; '+owner;
const post=(p,c=cookie,origin=site,context=runtime,headerOrigin=origin)=>handler(new Request(origin+'/api/admin-expenses',{method:'POST',headers:{Origin:headerOrigin,'Content-Type':'application/json',Cookie:c},body:JSON.stringify(p)}),context);
assert.equal((await post(list,'')).status,401);assert.equal((await post(list,admin)).status,403);assert.equal((await post(list,cookie,'https://deploy-preview-99--leafy-panda-558fad.netlify.app')).status,403);assert.equal((await post(list,cookie,site,{deploy:{context:'deploy-preview'}})).status,403);assert.equal((await post(list,cookie,site,runtime,'https://example.com')).status,403);env.EXPENSES_PROD_ENABLED='false';assert.equal((await post(list)).status,403);env.EXPENSES_PROD_ENABLED='true';env.FINANCE_PROD_KEY=key;assert.equal((await post(list)).status,503);delete env.FINANCE_PROD_KEY;assert.equal(calls,0);
const d=await(await post(list)).json();assert.equal(d.total,80000);assert.equal((await post({...second,requestId:'6'.repeat(32),amount:2500})).status,200);assert.equal((await post({...second,requestId:'6'.repeat(32),amount:2500})).status,200);assert.equal(writes,6);
console.log('PASS: private bound sheet, exact amounts, dates, categories, monthly totals, correction audit, idempotency, formula-safe JSON, nonce replay, tamper detection, owner session, origin/preview/disabled/reused-key denial and no source access.');

// Read-only summary across exact paid dates, with reversals excluded and no private notes.
const beforeSummary=writes,summaryRequest={action:'summary',from:previous,to:today};
const agg=write(summaryRequest).summary;
assert.equal(agg.active,3);assert.equal(agg.total,112500);assert.equal(agg.categories.FUEL,82500);assert.equal(agg.categories.ELECTRICITY,30000);
assert.equal(agg.months[previous.slice(0,7)],30000);assert.equal(agg.months[month],82500);
assert.equal(write({action:'summary',from:today,to:today}).summary.total,82500);
const emptyDay=new Date(Date.parse(previous)-86400000).toISOString().slice(0,10);
assert.equal(write({action:'summary',from:emptyDay,to:emptyDay}).summary.total,0);
assert.equal(write({...summaryRequest,from:'2000-01-01'}).code,'BAD_REQUEST');
assert.equal(write({...summaryRequest,to:'2099-01-01'}).code,'BAD_REQUEST');
assert.equal(write({...summaryRequest,from:'2025-02-30'}).code,'BAD_REQUEST');
assert.equal(write({...summaryRequest,note:'no'}).code,'BAD_REQUEST');
assert.equal(call(summaryRequest).code,'DENIED');
const signedSummary=sign(summaryRequest);assert.equal(call(signedSummary).ok,true);assert.equal(call(signedSummary).code,'REPLAY');
assert(!JSON.stringify(agg).includes(p.requestId));assert(!JSON.stringify(agg).includes('HYPERLINK'));assert(!JSON.stringify(agg).includes('Wrong entry'));
rows[1][2]='broken';assert.equal(write(summaryRequest).code,'SCHEMA');rows[1][2]=tampered;
assert.equal(writes,beforeSummary);
// Existing expense endpoint remains list/record/reverse only; the overview signs its own aggregate call.
assert.equal((await post(summaryRequest)).status,400);
console.log('PASS: signed exact-date expense summary, monthly totals, empty range, reversal exclusion, privacy, no writes, malformed date/replay denial and original API isolation.');
