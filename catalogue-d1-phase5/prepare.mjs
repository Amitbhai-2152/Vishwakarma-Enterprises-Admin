// Local only: reconstruct an exported recovery checkpoint into a NEW operational rehearsal SQLite file.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export const ORIGIN='https://ve-product-catalogue.navodaya2152.workers.dev';
const digest=x=>createHash('sha256').update(x).digest('hex');
const data=x=>Buffer.from(x);
const countSizes=ps=>ps.reduce((n,p)=>n+(Array.isArray(p.sizes)?p.sizes.length:0),0);
const requireHash=(b,h)=>assert.equal(digest(b),h,'SHA-256 mismatch');
export function prepare(source,dest){
 source.exec('PRAGMA foreign_keys=ON');
 assert.equal(source.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(source.prepare('PRAGMA foreign_key_check').all().length,0);
 const state=source.prepare('SELECT * FROM catalogue_state').all();assert.equal(state.length,1);assert.equal(state[0].active_version,null);
 const versions=source.prepare('SELECT * FROM catalogue_versions ORDER BY kind DESC').all();assert.equal(versions.length,2);assert.equal(state[0].candidate_version,versions.find(v=>v.kind==='migration_candidate')?.version_id);
 const images=source.prepare('SELECT * FROM catalogue_assets').all();
 const imageIds=new Set();
 for(const row of images){const b=data(row.image_bytes);assert.equal(b.length,row.byte_length);requireHash(b,row.sha256);assert.equal(row.media_type,'image/jpeg');assert.equal(b[0],255);assert.equal(b[1],216);assert.equal(b.at(-2),255);assert.equal(b.at(-1),217);imageIds.add(row.sha256)}
 dest.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 dest.exec('BEGIN IMMEDIATE');
 try{
  for(const a of images)dest.prepare('INSERT INTO catalogue_image VALUES(?,?,?,?,?)').run(a.sha256,a.byte_length,a.width,a.height,data(a.image_bytes));
  let max=0;const report=[],sets={};
  for(const v of versions){
   const rows=source.prepare('SELECT * FROM catalogue_products WHERE version_id=? ORDER BY ordinal').all(v.version_id);
   assert.equal(rows.length,v.product_count);const raw=[],projected=[],ids=new Set();
   for(const [i,r] of rows.entries()){
    assert.equal(r.ordinal,i);const b=data(r.product_json);assert.equal(b.length,r.byte_length);requireHash(b,r.payload_sha256);
    const p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));assert.equal(p.id,r.product_id);assert.match(p.id,/^P\d{3,15}$/);assert(!ids.has(p.id));ids.add(p.id);
    assert(imageIds.has(r.image_sha256));assert(typeof p.image==='string'&&p.image.length>0);max=Math.max(max,Number(p.id.slice(1)));
    const output={...p,image:ORIGIN+'/catalogue/images/'+r.image_sha256+'.jpg'};
    const {image:old,...originalFields}=p,{image:newImage,...outputFields}=output;
    assert.deepEqual(outputFields,originalFields);raw.push(p);projected.push(output);
   }
   const body=Buffer.from(JSON.stringify(projected)),version=digest(body);assert(body.length<1900000);
   dest.prepare('INSERT INTO catalogue_snapshot VALUES(?,?,?,?,?,?)').run(version,v.version_id,v.source_document_sha256,rows.length,body.length,body);
   for(const r of rows){
    dest.prepare('INSERT OR IGNORE INTO catalogue_record VALUES(?,?,?)').run(r.payload_sha256,r.byte_length,data(r.product_json));
    dest.prepare('INSERT INTO catalogue_snapshot_product VALUES(?,?,?,?,?)').run(version,r.product_id,r.ordinal,r.payload_sha256,r.image_sha256);
   }
   sets[v.kind]={raw,rows};report.push({kind:v.kind,sourceVersion:v.version_id,snapshotHash:version,products:rows.length,sizes:countSizes(raw),jsonBytes:body.length});
  }
  const baseline=sets.published_baseline,candidate=sets.migration_candidate;
  assert(baseline&&candidate);
  const candidateById=new Map(candidate.rows.map((r,i)=>[r.product_id,{row:r,p:candidate.raw[i]}]));
  let changed=0;for(const [i,r] of baseline.rows.entries()){const c=candidateById.get(r.product_id);assert(c,'Baseline product missing from candidate');if(c.row.payload_sha256!==r.payload_sha256||c.row.image_sha256!==r.image_sha256){assert.deepEqual(c.p,baseline.raw[i],'Existing product differs; explicit reconciliation required');assert.equal(c.row.image_sha256,r.image_sha256);changed++}}
  assert(Number.isSafeInteger(state[0].product_high_water)&&state[0].product_high_water>=max);
  dest.prepare('INSERT INTO catalogue_pointer VALUES(1,NULL,?)').run(state[0].product_high_water);
  assert.equal(dest.prepare('SELECT COUNT(*) n FROM catalogue_release').get().n,0);
  assert.equal(dest.prepare('PRAGMA foreign_key_check').all().length,0);dest.exec('COMMIT');
  assert.equal(dest.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  return {snapshots:report,uniqueImages:images.length,highWater:state[0].product_high_water,existingPayloadFormattingDifferences:changed,activeVersion:null,releasedVersions:0};
 }catch(e){try{dest.exec('ROLLBACK')}catch{}throw e}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [sourcePath,outputPath]=process.argv.slice(2);
 if(!sourcePath||!outputPath||resolve(sourcePath)===resolve(outputPath)||existsSync(outputPath))throw Error('Usage: node prepare.mjs <verified-remote-export.sql> <new-rehearsal.sqlite>; existing output refused');
 const src=new DatabaseSync(':memory:');src.exec(readFileSync(sourcePath,'utf8'));
 const dest=new DatabaseSync(outputPath);try{const r=prepare(src,dest);console.log(JSON.stringify(r,null,2));}finally{src.close();dest.close()}
}
