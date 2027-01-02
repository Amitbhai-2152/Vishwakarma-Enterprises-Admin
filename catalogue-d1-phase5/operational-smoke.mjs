import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {signature,PATH,WORKER_ORIGIN} from '../catalogue-d1-phase4/protocol.mjs';
import {OP_PATH,OP_ORIGIN,opSignature} from './operational-protocol.mjs';
import {fields,photos} from './operational-fixture-data.mjs';
export async function runSmoke(send,secret,resume=null){
 let count=0;
 async function call(p,status=200,{legacy=false,invalid=false}={}){
  const raw=JSON.stringify(p),stamp=String(Date.now()),sig=invalid?'0'.repeat(64):await (legacy?signature:opSignature)(secret,stamp,raw);
  const req=new Request(legacy?WORKER_ORIGIN+PATH:OP_ORIGIN+OP_PATH,{method:'POST',headers:{'Content-Type':'application/json','X-VE-Review-Time':stamp,'X-VE-Review-Signature':sig},body:raw});
  const r=await send(req,invalid),body=await r.text();let b;
  try{b=JSON.parse(body)}catch{throw Error('HTTP '+r.status+'; non-JSON response; CF-Ray '+(r.headers.get('cf-ray')||'none'));}
  assert.equal(r.status,status,p.action+(p.operation?.action?' '+p.operation.action:'')+': '+JSON.stringify({code:b.code,detail:b.detail}));count++;
  if(status===200){assert.equal(b.reviewOnly,true);if(!legacy)assert.equal(b.operationalFixture,true);}
  return legacy?b:b.data;
 }
 await call({action:'view'},401,{invalid:true});
 const legacy=await call({action:'list'},200,{legacy:true});assert.deepEqual(legacy.products.slice(0,2),['P901','P902']);await call({action:'open'});
 const initial=await call({action:'view'}),original=await call({action:'read'});
 assert.equal(original.products.length,3);assert.equal(initial.baseVersion,original.version);
 const id=()=>randomBytes(16).toString('hex'),op=(action,revision,extra)=>({action,expectedRevision:revision,requestId:id(),...extra});
 const edit=(operation,status=200)=>call({action:'edit',operation},status);
 let startRevision=initial.revision,startHighWater=initial.highWater,create;
 if(initial.pendingCount===0){assert.equal(resume,null,'Unexpected recovery receipt');create=op('create',startRevision,{fields,photo:photos[0]});}
 else{
  assert.equal(initial.pendingCount,1,'Multiple pending events preserved; stop');
  assert.ok(resume&&resume.kind==='create'&&resume.revision===initial.revision&&resume.epoch===initial.epoch&&resume.base_version===original.version&&/^[a-f0-9]{32}$/.test(resume.request_id),'Unrecognized pending draft; stop without overwriting');
  assert.equal(resume.product_id,'P'+String(initial.highWater).padStart(3,'0'));assert.equal(initial.products.length,4);assert.ok(initial.products.some(p=>p.id===resume.product_id));assert.ok(!original.products.some(p=>p.id===resume.product_id));
  startRevision=initial.revision-1;startHighWater=initial.highWater-1;
  create={action:'create',expectedRevision:startRevision,requestId:resume.request_id,fields,photo:photos[0]};
  assert.equal(createHash('sha256').update(JSON.stringify(create)).digest('hex'),resume.operation_hash,'Pending draft does not match exact earlier smoke request; preserved');
 }
 const a=await edit(create);assert.equal(a.productId,'P'+String(startHighWater+1).padStart(3,'0'));assert.deepEqual(await edit(create),a);
 await edit({...create,fields:{...fields,mrp:99}},409);await edit(op('save',startRevision,{productId:a.productId,changes:{mrp:33}}),409);
 const b=await edit(op('save',a.revision,{productId:a.productId,changes:{mrp:33,sizes:[{name:'1 inch',mrp:33},{name:'2 inch',mrp:44}]}}));
 const c=await edit(op('replace-image',b.revision,{productId:a.productId,photo:photos[1]}));const d=await edit(op('hide',c.revision,{productId:a.productId}));assert.equal((await call({action:'view'})).products.find(x=>x.id===a.productId).status,'hidden');
 const e=await edit(op('restore',d.revision,{productId:a.productId,targetRevision:b.revision}));assert.deepEqual(await call({action:'read'}),original);
 const publish={requestId:id(),expectedRevision:e.revision,confirmation:'RELEASE VERIFIED REHEARSAL'};
 await call({action:'publish',operation:{...publish,confirmation:'YES'}},400);const released=await call({action:'publish',operation:publish});assert.deepEqual(await call({action:'publish',operation:publish}),released);
 const live=await call({action:'read'});assert.equal(live.version,released.version);assert.equal(live.products.length,4);assert.deepEqual(live.products.filter(p=>p.id!==a.productId),original.products);const p=live.products.find(x=>x.id===a.productId);assert.equal(p.mrp,33);assert.equal(p.sizes.length,2);
 const photo=Buffer.from(photos[0],'base64'),imageSha=createHash('sha256').update(photo).digest('hex');assert.ok(p.image.includes(imageSha));assert.deepEqual(await call({action:'image',imageSha}),{sha:imageSha,length:photo.length});
 const h=await call({action:'view'}),rollback={requestId:id(),expectedRevision:h.revision,targetVersion:original.version,confirmation:'ROLLBACK VERIFIED REHEARSAL'};assert.equal(h.pendingCount,0);const undone=await call({action:'rollback',operation:rollback});assert.deepEqual(await call({action:'rollback',operation:rollback}),undone);assert.deepEqual(await call({action:'read'}),original);
 const final=await call({action:'view'});assert.equal(final.highWater,startHighWater+1);assert.equal(final.pendingCount,0);assert.deepEqual(await call({action:'list'},200,{legacy:true}),legacy);
 return count;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const secret=process.env.VE_REVIEW_TEST_SECRET;if(!secret||secret.length<32)throw Error('Missing local review secret');
 const resume=process.env.VE_OPERATIONAL_RESUME?JSON.parse(process.env.VE_OPERATIONAL_RESUME):null;
 const n=await runSmoke(async(req,probe)=>{for(let i=0;;i++){const r=await fetch(req.clone(),{redirect:'manual',signal:AbortSignal.timeout(15000)});let transient=false;if(r.status===404){try{transient=(await r.clone().json()).code==='DISABLED'}catch{transient=true}}else if(probe)transient=[429,500,502,503,504,520,522,523,524,530].includes(r.status);if(i>=3||!transient)return r;console.log('Review edge not ready (HTTP '+r.status+'); retrying exact signed request in 5 seconds.');await new Promise(x=>setTimeout(x,5000));}},secret,resume);
 console.log('PASS: '+n+' actual Cloudflare requests; fictional create, stale/replay rejection, image recovery, publish, rollback, legacy fixture unchanged. No production activation.');
}
