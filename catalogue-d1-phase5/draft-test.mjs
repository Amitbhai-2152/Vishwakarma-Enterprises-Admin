import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare,ORIGIN} from './prepare.mjs';
import {createDraftEngine} from './draft-engine.mjs';
import {createReadHandler} from './read-worker.mjs';
const db=new DatabaseSync(':memory:'),source=new DatabaseSync(':memory:');
const sha=x=>createHash('sha256').update(x).digest('hex');
const photos=['/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAEAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD896KKK/1TPhz/2Q==','/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAEAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q=='];
const model={name:{hi:'???????',en:'Fictional product'},description:{hi:'',en:''},features:{hi:[],en:[]},specifications:{hi:{},en:{}},brand:'Fictional',category:'Fixture',unit:'piece',availability:'confirm',featured:false,mrp:22,sizes:[{name:'1 inch',mrp:22}],status:'active',image:'https://example.invalid/fixture.jpg',imageKey:'fixture'};
if(process.argv[2])source.exec(readFileSync(process.argv[2],'utf8'));
else{
 source.exec(readFileSync(new URL('../catalogue-d1-phase3/schema.sql',import.meta.url),'utf8'));
 const b=Buffer.from(photos[0],'base64'),img=sha(b);source.prepare('INSERT INTO catalogue_assets VALUES(?,?,?,?,?,?)').run(img,'image/jpeg',b.length,4,4,b);
 for(const [version,kind,n] of [['baseline','published_baseline',1],['candidate','migration_candidate',2]]){
  source.prepare('INSERT INTO catalogue_versions VALUES(?,?,?,?,?)').run(version,kind,'fictional','0'.repeat(64),n);
  for(let i=0;i<n;i++){const id='P00'+(i+1),payload=Buffer.from(JSON.stringify({...model,id}));source.prepare('INSERT INTO catalogue_products VALUES(?,?,?,?,?,?,?)').run(version,id,i,sha(payload),payload.length,payload,img)}
 }
 source.prepare('INSERT INTO catalogue_state VALUES(1,NULL,?,?)').run('candidate',2);
}
const report=prepare(source,db),base=report.snapshots.find(x=>x.kind==='migration_candidate');db.exec(readFileSync(new URL('./draft-schema.sql',import.meta.url),'utf8'));
let failBatch=false,uncertain=false;
function statement(sql,args=[]){const params=args.map(x=>x instanceof ArrayBuffer?Buffer.from(x):x);return {bind(...x){return statement(sql,x)},async first(){return db.prepare(sql).get(...params)||null},async all(){return {results:db.prepare(sql).all(...params)}},async run(){return {meta:db.prepare(sql).run(...params)}},execute(){return db.prepare(sql).run(...params)}}}
const D1={prepare:sql=>statement(sql),async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const results=[];for(const [i,s] of stmts.entries()){results.push(s.execute());if(failBatch&&i===0){failBatch=false;throw Error('injected batch failure')}}db.exec('COMMIT');if(uncertain){uncertain=false;throw Error('response interrupted after commit')}return results}catch(e){try{db.exec('ROLLBACK')}catch{}throw e}}};
const engine=createDraftEngine(D1,{mode:'LOCAL_REHEARSAL_ONLY',clock:()=>123});
await assert.rejects(()=>engine.open(),/NO_ACTIVE_DRAFT/);
assert.throws(()=>createDraftEngine(D1,{mode:'PRODUCTION'}),/DISABLED/);
// Deliberate in-memory setup ONLY: no remote DB can receive these statements.
db.prepare('INSERT INTO catalogue_release VALUES (?,?)').run(base.snapshotHash,1);db.prepare('UPDATE catalogue_pointer SET active_version=?').run(base.snapshotHash);
await engine.open();let state=await engine.view(),n=state.products.length;assert.equal(n,base.products);
assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_record').get().n,base.products);
let serial=0;const req=()=>String(++serial).padStart(32,'0'),op=(action,revision,extra)=>({action,expectedRevision:revision,requestId:req(),...extra});
const {status,image,imageKey,...fields}=model;
const create=op('create',state.revision,{fields,photo:photos[0]});
failBatch=true;await assert.rejects(()=>engine.edit(create),/injected batch failure/);
assert.equal((await engine.view()).highWater,report.highWater);
uncertain=true;const a=await engine.edit(create);assert.equal(a.productId,'P'+String(report.highWater+1).padStart(3,'0'));assert.deepEqual(await engine.edit(create),a);
await assert.rejects(()=>engine.edit({...create,fields:{...fields,mrp:99}}),/REQUEST_ID_REUSED/);
await assert.rejects(()=>engine.edit(op('save',0,{productId:a.productId,changes:{mrp:33}})),/STALE_DRAFT/);
state=await engine.view();assert.equal(state.products.length,n+1);
const existing=state.products.find(x=>x.id!==a.productId&&x.sizes.length);
await assert.rejects(()=>engine.edit(op('save',state.revision,{productId:existing.id,changes:{sizes:existing.sizes.slice(1)}})),/VARIANT_IDENTITY/);
const b=await engine.edit(op('save',state.revision,{productId:a.productId,changes:{mrp:33,sizes:[{name:'1 inch',mrp:33},{name:'2 inch',mrp:44}],specifications:{hi:{},en:{'Material':'Test'}}}}));
const c=await engine.edit(op('replace-image',b.revision,{productId:a.productId,photo:photos[1]}));
const d=await engine.edit(op('hide',c.revision,{productId:a.productId}));assert.equal((await engine.view()).products.find(x=>x.id===a.productId).status,'hidden');
const e=await engine.edit(op('restore',d.revision,{productId:a.productId,targetRevision:b.revision}));state=await engine.view();const restored=state.products.find(x=>x.id===a.productId);assert.equal(restored.status,'active');assert.equal(restored.mrp,33);assert.equal(restored.sizes.length,2);
assert.equal(db.prepare('SELECT image_sha FROM catalogue_draft_effective WHERE product_id=?').get(a.productId).image_sha,sha(Buffer.from(photos[0],'base64')));
const noPhoto=await engine.edit(op('create',e.revision,{fields:{...fields,name:{hi:'??????? 2',en:'Another fictional product'}},photo:null}));
const race=await Promise.allSettled([engine.edit(op('save',noPhoto.revision,{productId:a.productId,changes:{mrp:34}})),engine.edit(op('save',noPhoto.revision,{productId:a.productId,changes:{mrp:35}}))]);assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
state=await engine.view();assert.equal(state.products.length,n+2);assert.equal(db.prepare('SELECT active_version FROM catalogue_pointer').get().active_version,base.snapshotHash);
const real=state.products.filter(p=>p.id!==a.productId&&p.id!==noPhoto.productId);
const initial=db.prepare('SELECT r.payload FROM catalogue_snapshot_product p JOIN catalogue_record r ON r.sha256=p.source_payload_sha256 WHERE p.version_id=? ORDER BY p.ordinal').all(base.snapshotHash).map(r=>JSON.parse(Buffer.from(r.payload)));assert.deepEqual(real,initial);
const publish={requestId:req(),expectedRevision:state.revision,confirmation:'RELEASE VERIFIED REHEARSAL'};
await assert.rejects(()=>engine.publish({...publish,confirmation:'YES'}),/PUBLISH_NOT_APPROVED/);
await assert.rejects(()=>engine.publish({...publish,requestId:req(),expectedRevision:state.revision-1}),/STALE_DRAFT/);
failBatch=true;await assert.rejects(()=>engine.publish(publish),/injected batch failure/);
assert.equal(db.prepare('SELECT active_version FROM catalogue_pointer').get().active_version,base.snapshotHash);
assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_snapshot').get().n,2);
uncertain=true;const released=await engine.publish(publish);assert.deepEqual(await engine.publish(publish),released);
assert.notEqual(released.version,base.snapshotHash);assert.equal((await engine.view()).baseVersion,released.version);
const read=createReadHandler(),r=await read(new Request(ORIGIN+'/catalogue/products.json'),{CATALOGUE_READ_MODE:'REHEARSAL_ONLY',CATALOGUE_READ_DB:D1});assert.equal(r.status,200);
const publicProducts=await r.json();assert.equal(publicProducts.length,n+2);assert.equal(publicProducts.find(x=>x.id===noPhoto.productId).image,'');
for(const p of publicProducts){const orig=state.products.find(x=>x.id===p.id);const {image,...rest}=p,{image:old,...expected}=orig;assert.deepEqual(rest,expected)}
assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_release').get().n,2);assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_publish_event').get().n,1);
assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_record').get().n,n+6);
assert.equal(source.prepare('SELECT active_version FROM catalogue_state').get().active_version,null);
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
const budget=db.prepare('SELECT used_bytes FROM catalogue_budget').get().used_bytes;assert.equal(budget,db.prepare('SELECT (SELECT SUM(byte_length) FROM catalogue_record)+(SELECT SUM(byte_length) FROM catalogue_snapshot)+(SELECT SUM(byte_length) FROM catalogue_image) AS n').get().n);
let before=await engine.view();
const rollback={requestId:req(),expectedRevision:before.revision,targetVersion:base.snapshotHash,confirmation:'ROLLBACK VERIFIED REHEARSAL'};
const reverted=await engine.rollback(rollback);assert.deepEqual(await engine.rollback(rollback),reverted);
before=await engine.view();assert.equal(before.products.length,n);assert.equal(before.highWater,report.highWater+2);
const oldImage=await read(new Request(ORIGIN+'/catalogue/images/'+sha(Buffer.from(photos[0],'base64'))+'.jpg'),{CATALOGUE_READ_MODE:'REHEARSAL_ONLY',CATALOGUE_READ_DB:D1});assert.equal(oldImage.status,200);
const next=await engine.edit(op('create',before.revision,{fields,photo:null}));assert.equal(next.productId,'P'+String(report.highWater+3).padStart(3,'0'));
await assert.rejects(()=>engine.rollback({requestId:req(),expectedRevision:next.revision,targetVersion:released.version,confirmation:'ROLLBACK VERIFIED REHEARSAL'}),/PENDING_DRAFT_PRESERVED/);
assert.equal(db.prepare('SELECT active_version FROM catalogue_pointer').get().active_version,base.snapshotHash);
db.exec('UPDATE catalogue_budget SET used_bytes=314572799 WHERE singleton=1');
const countBefore=db.prepare('SELECT COUNT(*) AS n FROM catalogue_record').get().n;
await assert.rejects(()=>engine.edit(op('save',next.revision,{productId:next.productId,changes:{mrp:111}})),/storage budget exceeded/);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM catalogue_record').get().n,countBefore);assert.equal((await engine.view()).revision,next.revision);
console.log('PASS: durable draft, atomic batch rollback and replay, variant safety, image/history recovery, conflict protection, full snapshot publication, record deduplication and logical storage budget; '+n+' original products preserved. In-memory only.');
db.close();source.close();
