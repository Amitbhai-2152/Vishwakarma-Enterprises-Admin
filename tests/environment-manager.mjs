import assert from 'node:assert/strict';
import {approvedTestWorkspace,WORKSPACE_ORIGIN as test} from '../netlify/functions/lib/test-workspace.mjs';
import {createHandler} from '../netlify/functions/admin-environment.mjs';
import {createHandler as controls} from '../netlify/functions/admin-controls.mjs';
import {createHandler as restrictions} from '../netlify/functions/admin-restrictions.mjs';
import {createHandler as complaints} from '../netlify/functions/admin-complaints.mjs';
import {createOrdersHandler} from '../netlify/functions/admin-orders.mjs';
const prod='https://leafy-panda-558fad.netlify.app',context={deploy:{context:'branch-deploy'}},production={deploy:{context:'production'}},env={VE_TEST_WORKSPACE_ENABLED:'true'};
assert.equal(approvedTestWorkspace(test,context,env),true);
for(const [origin,ctx,e] of [[prod,context,env],[test,production,env],[test,undefined,env],[test,context,{}],[test,context,{...env,CONTEXT:'production'}],[test,context,{...env,ORDERS_PROD_API_KEY:'x'}],[test,context,{...env,CONTROLS_PRODUCTION_ENABLED:'true'}],[test,context,{...env,COMPLAINTS_PROD_URL:'x'}],[test,context,{...env,RESTRICTIONS_PROD_KEY:'x'}]])assert.equal(approvedTestWorkspace(origin,ctx,e),false);
let calls=0;
const handlers={};
for(const service of ['settings','orders','complaints','restrictions']){
 const body=service==='settings'?{action:'load'}:{action:'list',query:'',status:'ALL',page:1};
 handlers[service]=[async(req,ctx)=>{calls++;assert.deepEqual(await req.json(),body);assert.equal(req.headers.get('cookie'),'test-cookie');return Response.json({ok:true,mode:new URL(req.url).origin===test?'TEST':'PRODUCTION',records:[{mobile:'PRIVATE',name:'PRIVATE'}],document:{private:'PRIVATE'}})},body];
}
const make=(opts={})=>createHandler({env,verify:async()=>true,handlers,...opts});
const req=(origin,p,source=origin)=>new Request(origin+'/api/admin-environment',{method:'POST',headers:{'content-type':'application/json',origin:source,cookie:'test-cookie'},body:JSON.stringify(p)});
for(const service of Object.keys(handlers)){
 const r=await make()(req(test,{service}),context);assert.deepEqual(await r.json(),{ok:true,mode:'TEST',code:'CONNECTED'});
 const q=await make()(req(prod,{service}),production);assert.deepEqual(await q.json(),{ok:true,mode:'PRODUCTION',code:'CONNECTED'});
}
const before=calls;
for(const p of [{service:'settings',action:'publish'},{service:'https://evil.test'},{service:'__proto__'},{service:'orders',mode:'PRODUCTION'},{service:'x'.repeat(140)}])assert.equal((await make()(req(test,p),context)).status,400);
assert.equal((await make()(req(test,{service:'orders'},'https://evil.test'),context)).status,403);
assert.equal((await make()(req(test,{service:'orders'}),production)).status,403);
assert.equal((await make({env:{}})(req(test,{service:'orders'}),context)).status,403);
assert.equal((await make({verify:async()=>false})(req(test,{service:'orders'}),context)).status,401);
assert.equal(calls,before);
for(const factory of [controls,restrictions,complaints,createOrdersHandler]){
 const handler=factory({env:{...env,COMPLAINTS_PROD_URL:'bad'},verify:async()=>true});
 assert.equal((await handler(req(test,{action:'load'}),context)).status,403);
}
console.log('PASS: exact workspace, runtime context, explicit opt-in, mixed credentials blocked; health request allowlist, authentication and redaction.');
