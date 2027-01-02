import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync,readdirSync} from 'node:fs';
import {resolve,relative,isAbsolute,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';

const here=dirname(fileURLToPath(import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
const hex64=/^[a-f0-9]{64}$/;
const hex40=/^[a-f0-9]{40}$/;
const idPattern=/^P[0-9]{3,}$/;
const utf8=v=>Buffer.from(JSON.stringify(v),'utf8');
const q=v=>"'"+String(v).replaceAll("'","''")+"'";
const CHUNK=32000;
const MAX_ROW=1900000;
const MAX_SQL=100000;
const sourceNames=['published/data/products.json','published/data/product-id-counter.json','draft/reconciled-backup.json','manifest.json','SHA256SUMS.txt'];
const prefix='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/';
function safePath(root,name){
  assert(typeof name==='string'&&/^[A-Za-z0-9._/-]+$/.test(name)&&!name.startsWith('/')&&!name.split('/').includes('..'));
  const p=resolve(root,name),r=relative(root,p);
  assert(r&&!r.startsWith('..')&&!isAbsolute(r),'Unexpected archive path');
  return p;
}
function read(root,name){return readFileSync(safePath(root,name))}
function parse(buf){return JSON.parse(buf.toString('utf8'))}
function inventory(root,path=root){
  return readdirSync(path,{withFileTypes:true}).flatMap(e=>{
    const p=join(path,e.name);
    assert(!e.isSymbolicLink(),'Symlink not allowed');
    return e.isDirectory()?inventory(root,p):[relative(root,p).replaceAll('\\','/')];
  });
}
function uniqueProducts(rows){
  assert(Array.isArray(rows)&&rows.length>0&&rows.length<=2000);
  const m=new Map();
  for(const p of rows){assert(p&&typeof p==='object'&&!Array.isArray(p)&&idPattern.test(p.id)&&!m.has(p.id),'Duplicate or invalid ID');m.set(p.id,p);}
  return m;
}
function prepare(root){
  const sums=new Map();
  for(const line of read(root,'SHA256SUMS.txt').toString('utf8').trimEnd().split(/\r?\n/)){
    const match=/^([a-f0-9]{64})  (.+)$/.exec(line);assert(match&&!sums.has(match[2]),'Invalid integrity manifest');
    const [,hash,name]=match;assert.equal(sha(read(root,name)),hash,'Archive checksum '+name);sums.set(name,hash);
  }
  assert.deepEqual(inventory(root).filter(p=>p!=='SHA256SUMS.txt').sort(),[...sums.keys()].sort(),'Unexpected or missing archive files');
  const docs=new Map(sourceNames.map(name=>[name,read(root,name)]));
  const manifest=parse(docs.get('manifest.json'));
  const published=parse(docs.get(sourceNames[0]));
  const counter=parse(docs.get(sourceNames[1]));
  const backup=parse(docs.get(sourceNames[2]));
  assert.equal(manifest.schemaVersion,1);
  assert.equal(manifest.repository,'Amitbhai-2152/Vishwakarma-Enterprises-Admin');
  assert(hex40.test(manifest.sourceCommit));
  assert.equal(gitBlob(docs.get(sourceNames[0])),manifest.publishedCatalogueGitBlob);
  assert.equal(gitBlob(docs.get(sourceNames[1])),manifest.publishedCounterGitBlob);
  assert.equal(sha(docs.get(sourceNames[2])),manifest.reconciledDraftSha256);
  assert.equal(backup.baseSha,manifest.publishedCatalogueGitBlob);
  assert.equal(backup.schemaVersion,1);
  assert.equal(counter.schemaVersion,1);
  assert(Number.isSafeInteger(counter.lastIssuedProductNumber)&&counter.lastIssuedProductNumber>=0);
  assert.equal(counter.lastIssuedProductNumber,manifest.publishedHighWater);
  const pub=uniqueProducts(published),draft=uniqueProducts(backup.products);
  assert.equal(pub.size,manifest.publishedCount);assert.equal(draft.size,manifest.draftCount);
  for(const [id,p] of pub){assert(isDeepStrictEqual(draft.get(id),p),'Existing record differs: '+id);}
  const maxId=Math.max(counter.lastIssuedProductNumber,...[...draft.keys()].map(id=>Number(id.slice(1))));
  assert(Number.isSafeInteger(maxId));assert.equal(maxId,manifest.minimumMigratedHighWater);
  assert(Array.isArray(manifest.images)&&manifest.images.length===draft.size);
  const byId=new Map(),assets=new Map();
  for(const m of manifest.images){
    assert(draft.has(m.id)&&!byId.has(m.id)&&hex64.test(m.sha256)&&sums.get(m.archivePath)===m.sha256);
    const bytes=read(root,m.archivePath);
    assert(bytes.length===m.bytes&&bytes.length>4&&bytes.length<MAX_ROW&&sha(bytes)===m.sha256);
    assert(bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217,'Invalid JPEG');
    assert(Number.isSafeInteger(m.width)&&m.width>0&&Number.isSafeInteger(m.height)&&m.height>0);
    if(pub.has(m.id)){
      assert.equal(pub.get(m.id).image,m.sourceUrl);
      assert.equal(m.sourceUrl,prefix+m.archivePath.slice('published/'.length));
      assert.equal(gitBlob(bytes),m.gitBlobSha);
    }else{
      assert.equal(draft.get(m.id).image,'data:image/jpeg;base64,'+bytes.toString('base64'));
    }
    if(assets.has(m.sha256)){const a=assets.get(m.sha256);assert(a.bytes.equals(bytes)&&a.width===m.width&&a.height===m.height);}
    else assets.set(m.sha256,{bytes,width:m.width,height:m.height});
    byId.set(m.id,m.sha256);
  }
  const versions=[
    {id:'baseline-'+sha(docs.get(sourceNames[0])),kind:'published_baseline',doc:sourceNames[0],rows:published},
    {id:'candidate-'+sha(docs.get(sourceNames[2])),kind:'migration_candidate',doc:sourceNames[2],rows:backup.products}
  ];
  return {manifest,docs,versions,assets,byId,maxId,sums};
}
function statements(plan){
  const a=[readFileSync(join(here,'schema.sql'),'utf8')];
  const push=s=>{assert(Buffer.byteLength(s,'utf8')<MAX_SQL,'SQL statement too large');a.push(s+';')};
  // Append fixed-size hex chunks to BLOBs so each SQL statement stays below D1's 100 KB cap.
  const blob=(table,column,where,bytes)=>{
    assert(bytes.length>0&&bytes.length<MAX_ROW);
    for(let i=0;i<bytes.length;i+=CHUNK){
      const hex=bytes.subarray(i,i+CHUNK).toString('hex');
      push("UPDATE "+table+" SET "+column+"=CAST("+column+" || X'"+hex+"' AS BLOB) WHERE "+where);
    }
  };
  for(const v of plan.versions)push('INSERT INTO catalogue_versions VALUES ('+[q(v.id),q(v.kind),q(plan.manifest.sourceCommit),q(sha(plan.docs.get(v.doc))),v.rows.length].join(',')+')');
  for(const [hash,asset] of plan.assets){
    push('INSERT INTO catalogue_assets VALUES ('+[q(hash),q('image/jpeg'),asset.bytes.length,asset.width,asset.height,"X''"].join(',')+')');
    blob('catalogue_assets','image_bytes','sha256='+q(hash),asset.bytes);
  }
  for(const v of plan.versions)for(const [i,p] of v.rows.entries()){
    const bytes=utf8(p);
    push('INSERT INTO catalogue_products VALUES ('+[q(v.id),q(p.id),i,q(sha(bytes)),bytes.length,"X''",q(plan.byId.get(p.id))].join(',')+')');
    blob('catalogue_products','product_json','version_id='+q(v.id)+' AND product_id='+q(p.id),bytes);
  }
  for(const [name,bytes] of plan.docs){
    push('INSERT INTO catalogue_recovery_documents VALUES ('+[q(name),q(sha(bytes)),bytes.length,"X''"].join(',')+')');
    blob('catalogue_recovery_documents','document_bytes','name='+q(name),bytes);
  }
  // No activation statement exists. Database-level constraint also forbids an active pointer.
  push('INSERT INTO catalogue_state VALUES (1,NULL,'+q(plan.versions[1].id)+','+plan.maxId+')');
  return a.join('\n')+'\n';
}
function verify(db,plan){
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const versions=db.prepare('SELECT * FROM catalogue_versions ORDER BY kind').all();
  assert.equal(versions.length,2);
  for(const v of plan.versions){
    const meta=versions.find(x=>x.version_id===v.id);
    assert(meta&&meta.kind===v.kind&&meta.product_count===v.rows.length&&meta.source_commit===plan.manifest.sourceCommit&&meta.source_document_sha256===sha(plan.docs.get(v.doc)));
    const rows=db.prepare('SELECT * FROM catalogue_products WHERE version_id=? ORDER BY ordinal').all(v.id);
    assert.equal(rows.length,v.rows.length);
    rows.forEach((r,i)=>{
      const p=v.rows[i],bytes=Buffer.from(r.product_json);
      assert.equal(r.product_id,p.id);assert.equal(r.ordinal,i);
      assert.equal(r.image_sha256,plan.byId.get(p.id));
      assert.equal(r.byte_length,bytes.length);assert.equal(sha(bytes),r.payload_sha256);
      assert(bytes.equals(utf8(p)));assert(isDeepStrictEqual(parse(bytes),p));
    });
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM catalogue_products').get().n,plan.versions.reduce((n,v)=>n+v.rows.length,0));
  const assets=db.prepare('SELECT * FROM catalogue_assets').all();
  assert.equal(assets.length,plan.assets.size);
  for(const r of assets){const a=plan.assets.get(r.sha256),bytes=Buffer.from(r.image_bytes);assert(a&&bytes.equals(a.bytes)&&r.byte_length===bytes.length&&sha(bytes)===r.sha256&&r.width===a.width&&r.height===a.height&&r.media_type==='image/jpeg');}
  const docs=db.prepare('SELECT * FROM catalogue_recovery_documents').all();
  assert.equal(docs.length,plan.docs.size);
  for(const r of docs){const b=Buffer.from(r.document_bytes);assert(plan.docs.has(r.name)&&b.equals(plan.docs.get(r.name))&&sha(b)===r.sha256&&r.byte_length===b.length);}
  const state=db.prepare('SELECT * FROM catalogue_state').all();
  assert.equal(state.length,1);assert.equal(state[0].active_version,null);assert.equal(state[0].candidate_version,plan.versions[1].id);assert.equal(state[0].product_high_water,plan.maxId);
  assert.throws(()=>db.prepare('UPDATE catalogue_state SET active_version=candidate_version').run());
  return {published:plan.versions[0].rows.length,candidate:plan.versions[1].rows.length,productImageReferences:plan.byId.size,uniqueImageBlobs:assets.length,variants:plan.versions.map(v=>v.rows.reduce((n,p)=>n+(p.sizes?.length||0),0)),recoveryDocuments:docs.length,highWater:plan.maxId,activeVersion:null,verifiedArchiveFiles:plan.sums.size,sqliteIntegrity:'ok'};
}
const [mode,rootArg,arg]=process.argv.slice(2);
if(!['generate','verify-export'].includes(mode)||!rootArg||!arg)throw Error('Usage: node migrate.mjs generate <extracted-recovery-folder> <new-output-folder> OR verify-export <extracted-recovery-folder> <export.sql>');
const plan=prepare(resolve(rootArg));
if(mode==='generate'){
  const out=resolve(arg);assert(!existsSync(out),'Refusing to overwrite existing migration output');mkdirSync(out,{recursive:true});
  const sql=statements(plan),dbPath=join(out,'catalogue-shadow.sqlite');
  const db=new DatabaseSync(dbPath);
  try{db.exec('PRAGMA foreign_keys=ON; BEGIN;');db.exec(sql);db.exec('COMMIT;');const report=verify(db,plan);
    assert.throws(()=>db.exec(sql),'A repeated import must fail, not replace existing tables');
    verify(db,plan);
    writeFileSync(join(out,'catalogue-shadow-import.sql'),sql,{flag:'wx'});
    writeFileSync(join(out,'verification.json'),JSON.stringify({...report,sqlBytes:Buffer.byteLength(sql),sqlSha256:sha(Buffer.from(sql)),dataBytes:statSync(dbPath).size,remoteVerified:false},null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({...report,sqlBytes:Buffer.byteLength(sql),sqlSha256:sha(Buffer.from(sql)),dataBytes:statSync(dbPath).size,remoteVerified:false},null,2));
  }finally{db.close();}
}else{
  const db=new DatabaseSync(':memory:');
  try{db.exec(readFileSync(resolve(arg),'utf8'));console.log(JSON.stringify(verify(db,plan),null,2))}finally{db.close()}
}
