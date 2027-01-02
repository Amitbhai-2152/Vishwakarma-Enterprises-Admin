// Run against pinned public source files and private local rehearsal DB. No network or writes.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const [localDb,browserPath,estimatePath,serverPath]=process.argv.slice(2);
if(!localDb||!browserPath||!estimatePath||!serverPath)throw Error('Usage: node compatibility-check.mjs <local rehearsal.sqlite> <product-repository.js> <estimate-model.js> <Code.gs>');
const browser=readFileSync(browserPath,'utf8'),estimate=readFileSync(estimatePath,'utf8'),server=readFileSync(serverPath,'utf8');
const browserEnd=browser.indexOf('/* BROWSER_ONLY */'),serverEnd=server.indexOf('function mrpPaise('),priceEnd=estimate.indexOf('export function estimateTotals('),serverPriceEnd=server.indexOf('function estimateTotals(');
assert(browserEnd>0&&serverEnd>0&&priceEnd>0&&serverPriceEnd>serverEnd,'Pinned source shape changed; review extraction before testing');
const context=(normal,pricing)=>runInNewContext(normal+'\n'+pricing+'\n({normalizeProduct,applyCatalogueControls,priceRow})',Object.create(null),{timeout:1000});
const client=context(browser.slice(0,browserEnd),estimate.slice(0,priceEnd).replaceAll('export function ','function '));
const backend=context(server.slice(0,serverEnd),server.slice(serverEnd,serverPriceEnd));
const db=new DatabaseSync(localDb,{readOnly:true});
const stable=v=>JSON.stringify(v),strip=p=>{const {image,gallery,...rest}=p;return rest};
let checks=0,products=0,variants=0;
for(const v of db.prepare('SELECT * FROM catalogue_snapshot ORDER BY source_version').all()){
 const original=db.prepare('SELECT r.payload FROM catalogue_snapshot_product p JOIN catalogue_record r ON r.sha256=p.source_payload_sha256 WHERE p.version_id=? ORDER BY p.ordinal').all(v.version_id).map(r=>JSON.parse(Buffer.from(r.payload)));
 const projected=JSON.parse(Buffer.from(v.body));assert.equal(original.length,projected.length);products+=original.length;variants+=original.reduce((n,p)=>n+p.sizes.length,0);
 for(const api of [client,backend]){
  const a=original.map(p=>api.normalizeProduct(p.id,p)).filter(p=>p.status!=='hidden');
  const b=projected.map(p=>api.normalizeProduct(p.id,p)).filter(p=>p.status!=='hidden');
  assert.equal(stable(a.map(strip)),stable(b.map(strip)));
  for(const mode of ['inquire','disable','hide']){
   const aa=api.applyCatalogueControls(a,mode),bb=api.applyCatalogueControls(b,mode);
   assert.equal(stable(aa.map(strip)),stable(bb.map(strip)));
   for(const p of a){
    const occurrences=new Map(),sizes=p.sizes.length?p.sizes:[{name:'',mrp:p.mrp}];
    for(const size of sizes){const occurrence=occurrences.get(size.name)||0;occurrences.set(size.name,occurrence+1);
     const row={id:p.id,brand:String(p.brand||''),size:size.name,occurrence,unit:p.unit,qty:2,price:size.mrp,name:p.name};
     assert.equal(stable(api.priceRow(row,aa,true)),stable(api.priceRow(row,bb,true)));checks++;
    }
   }
  }
 }
}
db.close();console.log('PASS: '+checks+' actual browser and generated Apps Script price comparisons across all three catalogue-control modes; '+products+' versioned product rows, '+variants+' size rows. Only image URLs changed. No remote operations.');
