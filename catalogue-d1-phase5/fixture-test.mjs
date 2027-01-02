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
const handler=createFixtureHandler();const n=await runSmoke(req=>handler(req,env),secret);assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(db.prepare('SELECT active_version FROM catalogue_state').get().active_version,null);db.close();console.log('PASS: '+n+' signed Worker requests through local SQLite D1 adapter; release and rollback isolated.');
