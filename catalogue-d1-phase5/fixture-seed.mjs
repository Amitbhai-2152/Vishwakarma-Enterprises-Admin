// Generate additive SQL for the existing FICTIONAL Phase 4C D1 only.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare} from './prepare.mjs';
import {photos,fields} from './operational-fixture-data.mjs';
const source=new DatabaseSync(':memory:'),dest=new DatabaseSync(':memory:');
source.exec(readFileSync(new URL('../catalogue-d1-phase3/schema.sql',import.meta.url),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const b=Buffer.from(photos[0],'base64'),im=hash(b);source.prepare('INSERT INTO catalogue_assets VALUES(?,?,?,?,?,?)').run(im,'image/jpeg',b.length,4,4,b);
for(const [v,kind,n] of [['baseline-operational-fixture','published_baseline',2],['candidate-operational-fixture','migration_candidate',3]]){
 source.prepare('INSERT INTO catalogue_versions VALUES(?,?,?,?,?)').run(v,kind,'fictional-operational','0'.repeat(64),n);
 for(let i=0;i<n;i++){const id='P'+(951+i),payload=Buffer.from(JSON.stringify({...fields,id,status:'active',image:'https://example.invalid/fictional.jpg',imageKey:'fixture'}));source.prepare('INSERT INTO catalogue_products VALUES(?,?,?,?,?,?,?)').run(v,id,i,hash(payload),payload.length,payload,im)}
}
source.prepare("INSERT INTO catalogue_state VALUES(1,NULL,'candidate-operational-fixture',955)").run();
const report=prepare(source,dest),candidate=report.snapshots.find(v=>v.kind==='migration_candidate').snapshotHash;
const escape=v=>v===null?'NULL':typeof v==='number'?String(v):v instanceof Uint8Array?"X'"+Buffer.from(v).toString('hex')+"'":"'"+String(v).replaceAll("'","''")+"'";
const insert=(table,row)=>'INSERT INTO '+table+' VALUES ('+Object.values(row).map(escape).join(',')+');';
const pieces=[readFileSync(new URL('./schema.sql',import.meta.url),'utf8')];
for(const table of ['catalogue_image','catalogue_record','catalogue_snapshot','catalogue_snapshot_product'])for(const row of dest.prepare('SELECT * FROM '+table).all())pieces.push(insert(table,row));
// This release exists only in the separate fictional fixture. No production activation path.
pieces.push(insert('catalogue_release',{version_id:candidate,released_at:1}),insert('catalogue_pointer',{singleton:1,active_version:candidate,high_water:955}),readFileSync(new URL('./draft-schema.sql',import.meta.url),'utf8'),"CREATE TABLE catalogue_operational_fixture(marker TEXT PRIMARY KEY CHECK(marker='FICTIONAL_OPERATIONAL_ONLY'),seed_version TEXT NOT NULL REFERENCES catalogue_release(version_id));",insert('catalogue_operational_fixture',{marker:'FICTIONAL_OPERATIONAL_ONLY',seed_version:candidate}));
export const fixtureSQL=pieces.join('\n');
const proof=new DatabaseSync(':memory:');proof.exec(fixtureSQL);assert.equal(proof.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(proof.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(proof.prepare('SELECT active_version FROM catalogue_pointer').get().active_version,candidate);proof.close();source.close();dest.close();
if(process.argv[2]){writeFileSync(process.argv[2],fixtureSQL,{flag:'wx'});console.log('PASS: additive operational fixture SQL validated; 2 baseline and 3 fictional candidate products.')}

