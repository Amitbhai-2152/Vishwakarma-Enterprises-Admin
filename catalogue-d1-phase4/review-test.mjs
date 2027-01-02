import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {createReviewHandler} from './worker.mjs';
import {signature,PATH,WORKER_ORIGIN,MODE} from './protocol.mjs';
import {createHandler as createBridge} from '../netlify/functions/admin-catalogue-review.mjs';
const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON;');
db.exec(readFileSync(new URL('../catalogue-d1-phase3/schema.sql',import.meta.url),'utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
const blob=Buffer.from([255,216,255,217]), imageSha=digest(blob), version='candidate-fixture-only';
db.prepare('INSERT INTO catalogue_versions VALUES (?,?,?,?,?)').run(version,'migration_candidate','fixture','0'.repeat(64),2);
db.prepare('INSERT INTO catalogue_assets VALUES (?,?,?,?,?,?)').run(imageSha,'image/jpeg',blob.length,1,1,blob);
const base=id=>({id,name:{hi:'परीक्षण',en:'Fixture only'},description:{hi:'',en:''},features:{hi:[],en:[]},featured:false,mrp:18,availability:'confirm',category:'Fixture',brand:'Fixture',unit:'piece',status:'active',sizes:[{name:'1 inch',mrp:18},{name:'2 inch',mrp:22}],image:'https://example.invalid/fixture.jpg',imageKey:'fixture',unknownField:{preserve:true}});
for(const [i,id] of ['P901','P902'].entries()){
 const b=Buffer.from(JSON.stringify(base(id)));db.prepare('INSERT INTO catalogue_products VALUES (?,?,?,?,?,?,?)').run(version,id,i,digest(b),b.length,b,imageSha);
}
db.prepare('INSERT INTO catalogue_state VALUES (1,NULL,?,?)').run(version,902);
db.exec(readFileSync(new URL('./draft-schema.sql',import.meta.url),'utf8'));
db.exec("CREATE TABLE catalogue_review_fixture(marker TEXT PRIMARY KEY CHECK(marker='FICTIONAL_ONLY')); INSERT INTO catalogue_review_fixture VALUES ('FICTIONAL_ONLY');");
function statement(sql,args=[]){
 return {bind(...v){return statement(sql,v)},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:db.prepare(sql).run(...args)}}};
}
const D1={prepare(sql){return statement(sql)}};
const now=1798890000000,secret='fictional-test-key-'.repeat(3);
const env={CATALOGUE_REVIEW_MODE:MODE,CATALOGUE_REVIEW_DATASET:'FICTIONAL_ONLY',REVIEW_CATALOGUE_DB:D1,CATALOGUE_REVIEW_HMAC_SECRET:secret};
const worker=createReviewHandler({clock:()=>now});
let tests=0;
async function call(p,{stamp=String(now),key=secret,raw=JSON.stringify(p),sent=raw,host=WORKER_ORIGIN,path=PATH,runEnv=env}={}){
 const r=await worker(new Request(host+path,{method:'POST',headers:{'Content-Type':'application/json','X-VE-Review-Time':stamp,'X-VE-Review-Signature':await signature(key,stamp,raw)},body:sent}),runEnv);
 return {status:r.status,body:await r.json()};
}
function status(result,n,code){assert.equal(result.status,n,JSON.stringify(result));if(code)assert.equal(result.body.code,code);tests++}
const view=id=>({action:'view',productId:id});
const event=(action,productId,expectedRevision,n,extra={})=>({action,productId,expectedRevision,requestId:n.toString(16).padStart(32,'0'),...extra});
status(await call(view('P901'),{runEnv:{}}),404,'DISABLED');
status(await call(view('P901'),{host:'https://example.invalid'}),404,'DISABLED');
status(await call(view('P901'),{key:'wrong-'.repeat(10)}),401,'AUTH');
status(await call(view('P901'),{stamp:String(now-61000)}),401,'AUTH');
status(await call(view('P901'),{sent:JSON.stringify(view('P902'))}),401,'AUTH');
status(await call(view('P901'),{runEnv:{...env,CATALOGUE_REVIEW_DATASET:'OWNER'}}),404,'DISABLED');
db.exec('DROP TABLE catalogue_review_fixture');
status(await call(view('P901')),503,'REVIEW_UNAVAILABLE');
db.exec("CREATE TABLE catalogue_review_fixture(marker TEXT PRIMARY KEY); INSERT INTO catalogue_review_fixture VALUES ('FICTIONAL_ONLY')");
db.prepare("UPDATE catalogue_versions SET source_commit=? WHERE version_id=?").run('1'.repeat(40),version);
status(await call(view('P901')),503,'REVIEW_UNAVAILABLE');
db.prepare("UPDATE catalogue_versions SET source_commit=? WHERE version_id=?").run('fixture',version);
const original=await call(view('P901'));status(original,200);assert.deepEqual(original.body.product,base('P901'));assert.equal(original.body.imageSha,imageSha);
status(await call(view('P999')),404,'NOT_FOUND');
const save=event('save','P901',0,1,{changes:{name:{hi:'परीक्षण नया',en:'Edited fixture'},sizeMrps:[19,23]}});
const a=await call(save);status(a,200);assert.equal(a.body.revision,1);
assert.deepEqual((await call(save)).body,a.body);tests++;
let v=await call(view('P901'));assert.equal(v.body.revision,1);assert.equal(v.body.product.name.en,'Edited fixture');assert.deepEqual(v.body.product.sizes,[{name:'1 inch',mrp:19},{name:'2 inch',mrp:23}]);assert.equal(v.body.product.image,base('P901').image);assert.deepEqual(v.body.product.unknownField,{preserve:true});tests++;
status(await call(event('save','P901',0,2,{changes:{mrp:20}})),409,'STALE_DRAFT');
status(await call({...save,changes:{mrp:21}}),409,'REQUEST_ID_REUSED');
status(await call(event('save','P901',1,3,{changes:{id:'P990'}})),400,'BAD_CHANGE');
status(await call(event('save','P901',1,4,{changes:{image:'https://example.invalid/other.jpg'}})),400,'BAD_CHANGE');
status(await call(event('save','P901',1,5,{changes:{sizes:[{name:'new',mrp:1}]}})),400,'BAD_CHANGE');
status(await call(event('save','P901',1,6,{changes:{sizeMrps:[1]}})),400,'BAD_CHANGE');
status(await call(event('save','P901',1,7,{changes:{mrp:-1}})),400,'BAD_CHANGE');
status(await call(event('publish','P901',1,8)),400,'BAD_REQUEST');
status(await call({action:'delete',productId:'P901'}),400,'BAD_REQUEST');
const b=await call(event('save','P902',0,9,{changes:{mrp:25}}));status(b,200);assert.equal(b.body.revision,2);
const h=await call(event('hide','P901',1,10));status(h,200);assert.equal(h.body.revision,3);
assert.equal((await call(view('P901'))).body.product.status,'hidden');
status(await call(event('restore','P901',3,11,{targetRevision:2})),404,'REVISION_NOT_FOUND');
const u=await call(event('restore','P901',3,12,{targetRevision:1}));status(u,200);assert.equal(u.body.revision,4);
v=await call(view('P901'));assert.equal(v.body.product.status,'active');assert.equal(v.body.product.name.en,'Edited fixture');tests++;
const back=await call(event('restore','P901',4,13,{targetRevision:0}));status(back,200);
v=await call(view('P901'));assert.deepEqual(v.body.product,base('P901'));assert.equal(v.body.revision,5);tests++;
const history=await call({action:'history',productId:'P901'});status(history,200);assert.deepEqual(history.body.events.map(e=>e.revision),[5,4,3,1]);
assert.throws(()=>db.exec("DELETE FROM catalogue_review_events"));assert.throws(()=>db.exec("UPDATE catalogue_review_events SET kind='hide'"));tests++;
assert.equal(db.prepare('SELECT revision FROM catalogue_review_head').get().revision,5);
assert.equal(db.prepare('SELECT active_version FROM catalogue_state').get().active_version,null);
assert.equal(db.prepare('SELECT product_high_water FROM catalogue_state').get().product_high_water,902);
assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_products').get().n,2);tests++;
const concurrent=await Promise.all([
 call(event('save','P902',2,14,{changes:{mrp:30}})),
 call(event('save','P902',2,15,{changes:{mrp:31}}))
]);
assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);assert.equal(db.prepare('SELECT revision FROM catalogue_review_head').get().revision,6);tests++;
const preview='https://deploy-preview-999--leafy-panda-558fad.netlify.app';
const bridgeEnv={CATALOGUE_REVIEW_ENABLED:MODE,CATALOGUE_REVIEW_NETLIFY_ORIGIN:preview,CATALOGUE_REVIEW_HMAC_SECRET:secret};
let forwarded=0;
const bridge=createBridge({env:bridgeEnv,verify:async()=>true,clock:()=>now,fetcher:async(url,options)=>{forwarded++;assert.equal(url,WORKER_ORIGIN+PATH);return worker(new Request(url,options),env)}});
const request=(p,origin=preview)=>new Request(preview+'/api/admin-catalogue-review',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(p)});
const context={deploy:{context:'deploy-preview'}};
let r=await bridge(request(view('P901')),{deploy:{context:'production'}});assert.equal(r.status,404);tests++;
r=await bridge(request(view('P901'),'https://example.invalid'),context);assert.equal(r.status,403);tests++;
const denied=createBridge({env:bridgeEnv,verify:async()=>false,fetcher:async()=>{throw Error('must not forward')}});
r=await denied(request(view('P901')),context);assert.equal(r.status,403);tests++;
assert.equal(forwarded,0);
r=await bridge(request(view('P901')),context);assert.equal(r.status,200);assert.equal((await r.json()).reviewOnly,true);assert.equal(forwarded,1);tests++;
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
db.close();console.log('PASS: '+tests+' review-only assertions; real SQLite isolation, immutable history, per-product conflicts, replay, safe restore, signed bridge and fail-closed production gate.');
