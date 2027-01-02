import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureSQL} from './fixture-seed.mjs';
import {photos,fixtureProduct} from '../catalogue-d1-phase4/fixture.mjs';
import {createFixtureHandler} from './fixture-worker.mjs';
import {runSmoke} from './operational-smoke.mjs';
const db=new DatabaseSync(':memory:'),hash=b=>createHash('sha256').update(b).digest('hex');
db.exec(readFileSync(new URL('../catalogue-d1-phase3/schema.sql',import.meta.url),'utf8'));
db.prepare('INSERT INTO catalogue_versions VALUES(?,?,?,?,?)').run('candidate-fixture-only','migration_candidate','fixture','0'.repeat(64),2);
const image=Buffer.from(photos[0],'base64'),im=hash(image);db.prepare('INSERT INTO catalogue_assets VALUES(?,?,?,?,?,?)').run(im,'image/jpeg',image.length,4,4,image);
for(let i=0;i<2;i++){const id='P'+(901+i),b=Buffer.from(JSON.stringify({...fixtureProduct,id,status:'active'}));db.prepare('INSERT INTO catalogue_products VALUES(?,?,?,?,?,?,?)').run('candidate-fixture-only',id,i,hash(b),b.length,b,im);}
db.exec("INSERT INTO catalogue_state VALUES(1,NULL,'candidate-fixture-only',902);");db.exec(readFileSync(new URL('../catalogue-d1-phase4/draft-schema.sql',import.meta.url),'utf8'));db.exec("CREATE TABLE catalogue_review_fixture(marker TEXT PRIMARY KEY); INSERT INTO catalogue_review_fixture VALUES('FICTIONAL_ONLY');");db.exec(fixtureSQL);
function statement(sql,args=[]){const p=args.map(x=>x instanceof ArrayBuffer?Buffer.from(x):x);return {bind(...x){return statement(sql,x)},async first(){return db.prepare(sql).get(...p)||null},async all(){return {results:db.prepare(sql).all(...p)}},async run(){return {meta:db.prepare(sql).run(...p)}},execute(){return db.prepare(sql).run(...p)}}}
const D1={prepare:sql=>statement(sql),async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const r=stmts.map(s=>s.execute());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
const secret='fictional-'.repeat(8),env={REVIEW_CATALOGUE_DB:D1,CATALOGUE_REVIEW_MODE:'ISOLATED_TEST_ONLY',CATALOGUE_REVIEW_DATASET:'FICTIONAL_ONLY',OPERATIONAL_REVIEW_ENABLED:'FICTIONAL_ONLY',CATALOGUE_REVIEW_HMAC_SECRET:secret};
const handler=createFixtureHandler();const n=await runSmoke(req=>handler(req,env),secret);
// Reproduce the reported failure: first create committed, replay reached an old edge.
let creates=0;await assert.rejects(()=>runSmoke(async req=>{const p=await req.clone().json();if(p.action==='edit'&&p.operation.action==='create'&&++creates===2)return new Response(JSON.stringify({ok:false,code:'DISABLED'}),{status:404});return handler(req,env)},secret),/DISABLED/);
const pending=db.prepare('SELECT e.revision,e.epoch,e.base_version,e.product_id,e.request_id,e.operation_hash,e.kind FROM catalogue_draft_event e JOIN catalogue_draft_head h ON h.epoch=e.epoch WHERE h.singleton=1').all();assert.equal(pending.length,1);
await assert.rejects(()=>runSmoke(req=>handler(req,env),secret,{...pending[0],operation_hash:'0'.repeat(64)}),/does not match exact earlier smoke request/);
const h=db.prepare('SELECT high_water FROM catalogue_pointer').get().high_water;const recovered=await runSmoke(req=>handler(req,env),secret,pending[0]);assert.equal(db.prepare('SELECT high_water FROM catalogue_pointer').get().high_water,h);
// Simulate a timeout after every remaining draft mutation commits.
const eventSql='SELECT e.revision,e.epoch,e.base_version,e.product_id,e.request_id,e.operation_hash,e.kind FROM catalogue_draft_event e JOIN catalogue_draft_head h ON h.epoch=e.epoch WHERE h.singleton=1 ORDER BY e.revision';
for(const action of ['save','replace-image','hide','restore']){
 await assert.rejects(()=>runSmoke(async req=>{const p=await req.clone().json();const r=await handler(req,env);if(p.action==='edit'&&p.operation.action===action&&r.ok)throw Error('simulated timeout after commit');return r},secret),/simulated timeout/);
 const events=db.prepare(eventSql).all();assert.equal(events.at(-1).kind,action);const high=db.prepare('SELECT high_water FROM catalogue_pointer').get().high_water;await runSmoke(req=>handler(req,env),secret,{events});assert.equal(db.prepare('SELECT high_water FROM catalogue_pointer').get().high_water,high);
}
await assert.rejects(()=>runSmoke(async req=>{const p=await req.clone().json(),r=await handler(req,env);if(p.action==='publish'&&r.ok)throw Error('simulated timeout after publication');return r},secret),/simulated timeout/);
const publication=db.prepare('SELECT e.* FROM catalogue_publish_event e JOIN catalogue_draft_head h ON e.epoch=h.epoch-1 AND e.expected_revision=h.revision-1 JOIN catalogue_pointer p ON p.active_version=e.target_version').get();const events=db.prepare('SELECT e.* FROM catalogue_draft_event e JOIN catalogue_draft_head h ON e.epoch=h.epoch-1 ORDER BY e.revision').all();const seed=db.prepare('SELECT s.version_id,CAST(s.body AS TEXT) AS body FROM catalogue_snapshot s JOIN catalogue_operational_fixture o ON o.seed_version=s.version_id').get();await runSmoke(req=>handler(req,env),secret,{events,publication,seed});assert.equal(db.prepare('SELECT active_version FROM catalogue_pointer').get().active_version,seed.version_id);
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(db.prepare('SELECT active_version FROM catalogue_state').get().active_version,null);db.close();console.log('PASS: '+n+' normal and '+recovered+' recovered signed Worker requests; mismatched receipt rejected; no duplicate product; release and rollback isolated.');
