import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createHandler} from '../netlify/functions/admin-delivery-settings.mjs';
import {defaults,validateDraft} from '../delivery-model.mjs';
const PUBLIC_DEFAULTS=defaults();
const testOrigin='https://ve-test-workspace--leafy-panda-558fad.netlify.app',prodOrigin='https://leafy-panda-558fad.netlify.app';
const branch='ve-test-customer',path='data/delivery-settings.json',old='a'.repeat(40),latest='b'.repeat(40);
const env={VE_TEST_WORKSPACE_ENABLED:'true',CONTROLS_TEST_TOKEN:'github_pat_'+ 'X'.repeat(70)};
const file=doc=>{const buf=Buffer.from(JSON.stringify(doc,null,2)+'\n');return {path,type:'file',encoding:'base64',size:buf.length,content:buf.toString('base64'),sha:createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex')}};
let current=file(PUBLIC_DEFAULTS),calls=[],forceStatus=0,wrongHash=false;
const data=(x,status=200)=>new Response(JSON.stringify(x),{status});
const fetcher=async(url,opts)=>{
 const u=new URL(url);calls.push({url,opts});assert.equal(u.host,'api.github.com');assert.equal(opts.redirect,'error');
 if(u.pathname.endsWith('/commits')){assert.equal(u.searchParams.get('path'),path);assert.ok([branch,'main'].includes(u.searchParams.get('sha')));return data([{sha:old,commit:{committer:{date:'2026-12-21T00:00:00Z'}}}]);}
 assert.ok(u.pathname.endsWith('/contents/'+path));
 if(opts.method==='PUT'){const p=JSON.parse(opts.body);assert.ok([branch,'main'].includes(p.branch));assert.equal(p.sha,current.sha);if(forceStatus)return data({},forceStatus);current=file(JSON.parse(Buffer.from(p.content,'base64')));return data({content:{path,sha:wrongHash?'f'.repeat(40):current.sha},commit:{sha:latest}});}
 if(u.searchParams.get('ref')===old)return data(file(PUBLIC_DEFAULTS));assert.ok([branch,'main'].includes(u.searchParams.get('ref')));return data(current);
};
const handler=createHandler({env,verify:async()=>true,fetcher});
const send=async(p,{h=handler,origin=testOrigin,requestOrigin=origin,headers={},method='POST',context={deploy:{context:origin===prodOrigin?'production':'branch-deploy'}}}={})=>{const r=await h(new Request(origin+'/api/admin-delivery-settings',{method,headers:{origin:requestOrigin,'content-type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(p)}:{})}),context);return {status:r.status,...await r.json()};};
const load=await send({action:'load'});assert.equal(load.mode,'TEST');assert.equal(load.ok,true);assert.equal(load.history.length,1);
const initial=current.sha,doc={...PUBLIC_DEFAULTS,villages:[{id:'v-'+'a'.repeat(32),nameEn:'Fictional village',nameHi:'नमूना गाँव',pin:'123456',available:true,pricing:'fixed',feePaise:5000,minPaise:0}]};
const pub={action:'publish',baseSha:initial,document:doc,confirm:true};
for(const p of [{...pub,document:{...doc,mobile:'123'}},{...pub,document:{...doc,restrictions:[]}},{...pub,branch:'main'},{...pub,confirm:false},{...pub,document:{...doc,enabled:true}}, {action:'snapshot',commit:'z'.repeat(40)}]){
 const count=calls.length;assert.equal((await send(p)).status,400);assert.equal(calls.length,count);
}
assert.equal((await send(pub,{requestOrigin:'https://evil.invalid'})).status,403);
assert.equal((await send(pub,{origin:prodOrigin,context:{deploy:{context:'deploy-preview'}}})).status,403);
assert.equal((await send(pub,{context:{deploy:{context:'production'}}})).status,403);
assert.equal((await send(pub,{context:null})).status,403);
assert.equal((await send(pub,{context:{deploy:{context:'deploy-preview'}}})).status,403);
assert.equal((await send(pub,{origin:'https://deploy-preview-99--leafy-panda-558fad.netlify.app'})).status,403);
assert.equal((await send(pub,{h:createHandler({env,verify:async()=>false,fetcher})})).status,401);
assert.equal((await send(pub,{h:createHandler({env:{...env,CONTROLS_PRODUCTION_ENABLED:'true'},verify:async()=>true,fetcher})})).status,403);
assert.equal((await send(pub)).ok,true);assert.equal(JSON.parse(calls.at(-1).opts.body).branch,branch);
 const enable={action:'activate',baseSha:current.sha,document:{...doc,enabled:true},confirm:true};
 for(const p of [{...enable,confirm:false},{...enable,document:{...doc,enabled:false}},{...enable,document:{...PUBLIC_DEFAULTS,enabled:true}},{...enable,branch:'main'}]){const n=calls.length;assert.equal((await send(p)).status,400);assert.equal(calls.length,n);}
 assert.equal((await send(enable,{requestOrigin:'https://evil.invalid'})).status,403);
 assert.equal((await send(enable)).document.enabled,true);
 assert.equal(JSON.parse(calls.at(-1).opts.body).branch,branch);
 assert.equal((await send({action:'load'})).document.enabled,true);
 assert.equal((await send({...pub,baseSha:current.sha})).status,409);
 assert.equal((await send(enable)).status,409);
 const activeUpdate={...enable,baseSha:current.sha,document:{...enable.document,freeDeliveryEnabled:true,freeDeliveryMinPaise:200000}};
 assert.equal((await send(activeUpdate)).document.freeDeliveryMinPaise,200000);
 const disable={action:'deactivate',baseSha:current.sha,confirm:true};
 assert.equal((await send({...disable,document:doc})).status,400);
 const off=await send(disable);assert.deepEqual(off.document,{...activeUpdate.document,enabled:false});
 assert.equal((await send(disable)).status,409);
 assert.equal((await send({action:'load'})).document.enabled,false);
assert.equal((await send(pub)).status,409);
const count=calls.length;assert.equal((await send({...pub,baseSha:current.sha,document:off.document})).unchanged,true);assert.equal(calls.length,count+1);
const snap=await send({action:'snapshot',commit:old});assert.deepEqual(snap.document,PUBLIC_DEFAULTS);
assert.equal((await send({action:'snapshot',commit:'c'.repeat(40)})).status,400);
const restore={...pub,baseSha:current.sha,document:snap.document};forceStatus=409;assert.equal((await send(restore)).status,409);forceStatus=0;
assert.equal((await send(restore)).ok,true);
const prod=createHandler({env:{CONTROLS_PRODUCTION_ENABLED:'true'},verify:async()=>true,github:async()=>({login:'Amitbhai-2152',accessToken:'fake-test-token'}),fetcher});
assert.equal((await send({action:'load'},{h:prod,origin:prodOrigin})).mode,'PRODUCTION');
 for(const p of [enable,disable,{...pub,document:{...doc,enabled:true}}]){const n=calls.length;assert.equal((await send(p,{h:prod,origin:prodOrigin})).status,400);assert.equal(calls.length,n);}
 
assert.equal((await send({...pub,baseSha:current.sha},{h:prod,origin:prodOrigin})).ok,true);assert.equal(JSON.parse(calls.at(-1).opts.body).branch,'main');
assert.equal((await send({action:'load'},{h:createHandler({env:{},verify:async()=>true,fetcher}),origin:prodOrigin})).status,503);
wrongHash=true;assert.equal((await send({...restore,baseSha:current.sha},{h:prod,origin:prodOrigin})).status,502);

assert.equal((await send(pub,{h:createHandler({env:{...env,VE_TEST_WORKSPACE_ENABLED:'false'},verify:async()=>true,fetcher})})).status,403);
assert.equal((await send(pub,{h:createHandler({env:{...env,ORDERS_PROD_API_KEY:'blocked'},verify:async()=>true,fetcher})})).status,403);
assert.throws(()=>validateDraft({...doc,clientMobile:'0000'}));
console.log('PASS: explicit TEST activation/update/deactivation, production activation rejection, same-origin authentication, exact TEST and production branch routing, no private fields, optimistic SHA, history, rollback, no-op, conflict and unconfirmed write handling.');
