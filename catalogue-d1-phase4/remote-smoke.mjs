import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {signature,PATH,WORKER_ORIGIN,sha} from './protocol.mjs';
import {photos,fixtureProduct} from './fixture.mjs';
const secret=process.env.VE_REVIEW_TEST_SECRET;
if(!secret||secret.length<32)throw Error('Missing local smoke secret');
let count=0;
async function call(p,expected=200,sigOverride=null,attempt=0){
 const raw=JSON.stringify(p),stamp=String(Date.now());
 const r=await fetch(WORKER_ORIGIN+PATH,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','X-VE-Review-Time':stamp,'X-VE-Review-Signature':sigOverride??await signature(secret,stamp,raw)},body:raw,signal:AbortSignal.timeout(20000)});
 const type=r.headers.get('content-type')||'missing',body=await r.text();
 let b;
 try{b=JSON.parse(body)}catch{
  // Never echo the HTML, redirects, credentials or request body into the terminal.
  const title=(/<title[^>]*>([^<]{1,150})<\/title>/i.exec(body)?.[1]||'No HTML title').replace(/[\x00-\x1f\x7f]/g,' ');
  const code=/(?:error code|error)\s*[:#]?\s*(1[01]\d\d|5\d\d)/i.exec(body)?.[1]||'none';
  const info='HTTP '+r.status+'; content-type '+type+'; page title '+title+'; Cloudflare error '+code+'; CF-Ray '+(r.headers.get('cf-ray')||'none');
  // A just-deployed edge route can take time to become reachable. Retry only
  // the deliberately invalid-signature probe; never retry a mutation here.
  if(sigOverride&&p.action==='list'&&attempt<3&&[404,429,500,502,503,504,520,521,522,523,524,525,526,527,530].includes(r.status)){
   console.log('Review probe not ready: '+info+'; retrying in 5 seconds');
   await new Promise(resolve=>setTimeout(resolve,5000));return call(p,expected,sigOverride,attempt+1);
  }
  throw Error('Review request '+p.action+' returned non-JSON: '+info);
 }
 assert.equal(r.status,expected,'Review '+p.action+': '+JSON.stringify(b));if(expected===200)assert.equal(b.reviewOnly,true);count++;return b;
}
const id=()=>randomBytes(16).toString('hex');
const v=p=>call({action:'view',productId:p});
const op=(action,productId,expectedRevision,extra={})=>({action,productId,expectedRevision,requestId:id(),...extra});
await call({action:'list'},401,'0'.repeat(64));
const ids=await call({action:'list'});assert.deepEqual(ids.products.slice(0,2),['P901','P902']);
const original=await v('P901');assert.equal(original.product.id,'P901');
const create={action:'create',requestId:id(),product:fixtureProduct,image:photos[0]};
const a=await call(create);assert.deepEqual(await call(create),a);
await call({...create,product:{...fixtureProduct,mrp:22}},409);
const p=a.productId;assert.match(p,/^P\d+$/);assert.equal((await v(p)).imageSha,await sha(Buffer.from(photos[0],'base64')));
const b=await call(op('replace-image',p,a.revision,{image:photos[1]}));assert.equal((await call({action:'image',productId:p})).image,photos[1]);
await call(op('save',p,a.revision,{changes:{mrp:99}}),409);
const c=await call(op('restore',p,b.revision,{targetRevision:a.revision}));assert.equal((await call({action:'image',productId:p})).image,photos[0]);
const d=await call(op('hide',p,c.revision));assert.equal((await v(p)).product.status,'hidden');
await call(op('restore',p,d.revision,{targetRevision:a.revision}));assert.equal((await v(p)).product.status,'active');
assert.deepEqual(await v('P901'),original);
await call(op('publish',p,d.revision),400);
console.log('PASS: '+count+' real Cloudflare Worker/D1 requests; authentication, create/replay, photo restore, stale rejection, hide/recover, original unchanged and publishing disabled.');
