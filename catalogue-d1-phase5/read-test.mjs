import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare,ORIGIN} from './prepare.mjs';
import {createReadHandler} from './read-worker.mjs';
const source=new DatabaseSync(':memory:'),db=new DatabaseSync(':memory:');
if(process.argv[2])source.exec(readFileSync(process.argv[2],'utf8'));
else{
 source.exec(readFileSync(new URL('../catalogue-d1-phase3/schema.sql',import.meta.url),'utf8'));
 const sha=b=>createHash('sha256').update(b).digest('hex');
 const one=Buffer.from([255,216,1,255,217]),two=Buffer.from([255,216,2,255,217]),a=sha(one),b=sha(two);
 for(const [hash,bytes] of [[a,one],[b,two]])source.prepare('INSERT INTO catalogue_assets VALUES(?,?,?,?,?,?)').run(hash,'image/jpeg',bytes.length,1,1,bytes);
 for(const [v,kind,n] of [['baseline','published_baseline',1],['candidate','migration_candidate',2]]){
  source.prepare('INSERT INTO catalogue_versions VALUES(?,?,?,?,?)').run(v,kind,'fictional','0'.repeat(64),n);
  for(let i=0;i<n;i++){const id='P00'+(i+1),payload=Buffer.from(JSON.stringify({id,name:{hi:'Test',en:'Fixture'},image:'https://example.invalid/image.jpg',mrp:24,sizes:[{name:'1 inch',mrp:24}],unknown:{preserve:true}}));source.prepare('INSERT INTO catalogue_products VALUES(?,?,?,?,?,?,?)').run(v,id,i,sha(payload),payload.length,payload,i?b:a)}
 }
 source.prepare('INSERT INTO catalogue_state VALUES(1,NULL,?,?)').run('candidate',2);
}
const report=prepare(source,db);const baseline=report.snapshots.find(x=>x.kind==='published_baseline'),candidate=report.snapshots.find(x=>x.kind==='migration_candidate');
const D1={prepare:sql=>{const stmt=(args=[])=>({bind(...v){return stmt(v)},async first(){return db.prepare(sql).get(...args)||null}});return stmt()}};
const env={CATALOGUE_READ_MODE:'REHEARSAL_ONLY',CATALOGUE_READ_DB:D1};
const h=createReadHandler(),call=(path,opts={},e=env)=>h(new Request(ORIGIN+path,opts),e);
const products='/catalogue/products.json';
const first=await call(products);assert.equal(first.status,503);assert.equal((await first.json()).code,'NOT_RELEASED');
assert.equal((await call(products,{},{})).status,404);assert.equal((await call(products,{method:'POST',body:'{}'})).status,405);
assert.equal((await call(products+'?other=1')).status,400);
const added=db.prepare('SELECT image_sha256 FROM catalogue_snapshot_product WHERE version_id=? AND product_id NOT IN(SELECT product_id FROM catalogue_snapshot_product WHERE version_id=?)').all(candidate.snapshotHash,baseline.snapshotHash);
for(const row of added){const r=await call('/catalogue/images/'+row.image_sha256+'.jpg');assert.equal(r.status,404)}
function release(hash,old){
 // Rehearsal ONLY, in memory. No remote activation command exists.
 db.exec('BEGIN');db.prepare('INSERT INTO catalogue_release VALUES(?,?)').run(hash,1);
 const res=db.prepare('UPDATE catalogue_pointer SET active_version=? WHERE singleton=1 AND active_version IS ?').run(hash,old);assert.equal(res.changes,1);db.exec('COMMIT');
}
release(baseline.snapshotHash,null);
async function verifyVersion(v){
 const r=await call(products+'?v=1');assert.equal(r.status,200);assert.equal(r.headers.get('x-catalogue-version'),v.snapshotHash);assert.equal(r.headers.get('access-control-allow-origin'),'*');
 const bytes=Buffer.from(await r.arrayBuffer());assert.equal(createHash('sha256').update(bytes).digest('hex'),v.snapshotHash);const ps=JSON.parse(bytes);assert.equal(ps.length,v.products);assert.equal(ps.reduce((n,p)=>n+(p.sizes?.length||0),0),v.sizes);
 const rows=db.prepare('SELECT p.*,r.payload AS source_payload FROM catalogue_snapshot_product p JOIN catalogue_record r ON r.sha256=p.source_payload_sha256 WHERE p.version_id=? ORDER BY p.ordinal').all(v.snapshotHash);
 for(const [i,p] of ps.entries()){const orig=JSON.parse(Buffer.from(rows[i].source_payload));const {image,...pRest}=p,{image:originalImage,...origRest}=orig;assert.deepEqual(pRest,origRest);assert.equal(image,ORIGIN+'/catalogue/images/'+rows[i].image_sha256+'.jpg')}
 const etag=r.headers.get('etag');assert.equal((await call(products,{headers:{'if-none-match':etag}})).status,304);
 const head=await call(products,{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.text()),'');
 return ps;
}
await verifyVersion(baseline);
release(candidate.snapshotHash,baseline.snapshotHash);const ps=await verifyVersion(candidate);
const unique=new Set(ps.map(p=>p.image));
for(const url of unique){const u=new URL(url),r=await call(u.pathname);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');assert.equal(createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'),u.pathname.split('/').at(-1).slice(0,64))}
assert.equal((await call('/catalogue/images/'+'0'.repeat(64)+'.jpg')).status,404);
assert.throws(()=>db.exec('DELETE FROM catalogue_image'));assert.throws(()=>db.exec('UPDATE catalogue_snapshot SET product_count=1'));assert.throws(()=>db.exec('UPDATE catalogue_pointer SET high_water=0'));
const rb=db.prepare('UPDATE catalogue_pointer SET active_version=? WHERE singleton=1 AND active_version=?').run(baseline.snapshotHash,candidate.snapshotHash);assert.equal(rb.changes,1);await verifyVersion(baseline);
for(const row of added){assert.equal((await call('/catalogue/images/'+row.image_sha256+'.jpg')).status,200,'Previously released image retained for cached readers')}
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
assert.equal(source.prepare('SELECT active_version FROM catalogue_state').get().active_version,null);db.close();source.close();
console.log('PASS: read-only rehearsal; '+baseline.products+' baseline, '+candidate.products+' candidate, '+unique.size+' candidate image bytes verified, sealed releases, GET/HEAD/ETag, pre-release denial and in-memory rollback. No remote operations.');
