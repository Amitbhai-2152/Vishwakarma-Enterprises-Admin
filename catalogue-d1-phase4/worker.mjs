import {MODE,PATH,WORKER_ORIGIN,secretOk,signature,sameHex,sha,boundedText,reply,fail,parseRequest,exact,bytes} from './protocol.mjs';
// No deployment configuration is supplied. Only a distinct fictional review DB may be bound.
const HEAD=`SELECT h.candidate_version,h.revision,h.high_water FROM catalogue_review_head h JOIN catalogue_state s
 ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only' WHERE h.singleton=1`;
const BASE=`SELECT p.payload_sha256,p.byte_length,CAST(p.product_json AS TEXT) AS payload,p.image_sha256
 FROM catalogue_products p JOIN catalogue_assets a ON a.sha256=p.image_sha256
 WHERE p.version_id=? AND p.product_id=? AND length(a.image_bytes)=a.byte_length`;
const LATEST='SELECT revision,kind,overlay_json,image_revision FROM catalogue_review_events WHERE product_id=? ORDER BY revision DESC LIMIT 1';
const BY_REQUEST='SELECT revision,product_id,operation_hash,kind FROM catalogue_review_events WHERE request_id=?';
const INSERT=`INSERT INTO catalogue_review_events(revision,product_id,request_id,operation_hash,kind,overlay_json,created_at,image_data,image_sha,image_revision)
 SELECT h.revision+1,?,?,?,?,?,?,?,?,CASE WHEN ? THEN h.revision+1 ELSE ? END FROM catalogue_review_head h JOIN catalogue_state s
 ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version
 JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only'
 WHERE h.singleton=1 AND h.revision<5000 AND COALESCE((SELECT MAX(revision) FROM catalogue_review_events WHERE product_id=?),0)=?`;
const CREATE=`INSERT INTO catalogue_review_events(revision,product_id,request_id,operation_hash,kind,overlay_json,created_at,base_json,image_data,image_sha,image_revision)
 SELECT h.revision+1,printf('P%03d',h.high_water+1),?,?,'create','{}',?,?,?,?,CASE WHEN ? THEN h.revision+1 ELSE NULL END FROM catalogue_review_head h JOIN catalogue_state s ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only' WHERE h.singleton=1 AND h.revision<5000`;
const text=(v,n,required=false)=>typeof v==='string'&&v.length<=n&&(!required||!!v.trim())&&!/[\x00-\x1f\x7f]/.test(v);
const lang=(o,n,required=false)=>exact(o,['hi','en'])&&text(o.hi,n,required)&&text(o.en,n,required);
const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000000&&Math.abs(Math.round(v*100)-v*100)<0.00001;
const featureList=v=>Array.isArray(v)&&v.length<=30&&v.every(x=>text(x,300));
const editable=new Set(['name','description','features','featured','mrp','availability','sizeMrps']);
function validChanges(base,c,allowStatus=false){
 const sizes=Array.isArray(base.sizes)?base.sizes:[];
 for(const [key,v] of Object.entries(c)){
  if(!editable.has(key)&&!(allowStatus&&key==='status'))throw Error('BAD_CHANGE');
  if(key==='name'&&!lang(v,180,true)||key==='description'&&!lang(v,1800)||
   key==='features'&&(!exact(v,['hi','en'])||!featureList(v.hi)||!featureList(v.en))||
   key==='featured'&&typeof v!=='boolean'||key==='mrp'&&!money(v)||
   key==='availability'&&!['confirm','available','on_order','unavailable'].includes(v)||
   key==='status'&&v!=='hidden'||
   key==='sizeMrps'&&(!Array.isArray(v)||v.length!==sizes.length||v.length>1000||
     sizes.some(s=>!s||typeof s!=='object'||Array.isArray(s)||!Object.hasOwn(s,'mrp'))||!v.every(money)))throw Error('BAD_CHANGE');
 }
 return c;
}
function newProduct(p){
 if(!exact(p,['name','description','features','brand','category','unit','mrp','availability','featured','sizes'])||!text(p.brand,120)||!text(p.category,120,true)||!['piece','meter','kg','litre','box'].includes(p.unit)||!Array.isArray(p.sizes)||p.sizes.length>100||p.sizes.some(x=>!exact(x,['name','mrp'])||!text(x.name,120,true)||!money(x.mrp))||new Set(p.sizes.map(x=>x.name.trim().toLowerCase())).size!==p.sizes.length)throw Error('BAD_PRODUCT');
 validChanges(p,{name:p.name,description:p.description,features:p.features,mrp:p.mrp,availability:p.availability,featured:p.featured});
 return {...p,status:'active'};
}
async function imageData(s){
 if(typeof s!=='string'||s.length>349528||!s.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('BAD_IMAGE');
 const raw=atob(s);if(btoa(raw)!==s||raw.length>262144)throw Error('BAD_IMAGE');
 const b=Uint8Array.from(raw,c=>c.charCodeAt(0));
 if(b.length<16||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)throw Error('BAD_IMAGE');
 let i=2,dimensions=false,scan=false;
 while(i<b.length-2){
  if(b[i++]!==255)throw Error('BAD_IMAGE');
  while(b[i]===255)i++;
  const m=b[i++];if(i+2>b.length)throw Error('BAD_IMAGE');
  const n=b[i]*256+b[i+1];if(n<2||i+n>b.length-2)throw Error('BAD_IMAGE');
  if([192,193,194].includes(m)){if(n<8)throw Error('BAD_IMAGE');const h=b[i+3]*256+b[i+4],w=b[i+5]*256+b[i+6];if(!w||!h||w>2048||h>2048)throw Error('BAD_IMAGE');dimensions=true}
  if(m===218){scan=true;break}i+=n;
 }
 if(!dimensions||!scan)throw Error('BAD_IMAGE');
 return {data:s,sha:await sha(b)};
}
function overlay(base,e){
 if(!e)return {};
 const data=JSON.parse(e.overlay_json);
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('INTEGRITY');
 return validChanges(base,data,true);
}
function apply(base,changes){
 const out={...base};
 for(const [k,v] of Object.entries(changes)){
  if(k==='sizeMrps')out.sizes=base.sizes.map((s,i)=>({...s,mrp:v[i]}));
  else out[k]=v;
 }
 return out;
}
async function current(db,id){
 const head=await db.prepare(HEAD).first();
 if(!head||!Number.isInteger(head.revision))throw Error('NOT_READY');
 const row=await db.prepare(BASE).bind(head.candidate_version,id).first();
 const created=await db.prepare("SELECT revision,base_json,image_revision FROM catalogue_review_events WHERE product_id=? AND kind='create'").bind(id).first();
 if(!row&&!created)return null;
 if(row&&(typeof row.payload!=='string'||bytes(row.payload).length!==row.byte_length||await sha(row.payload)!==row.payload_sha256))throw Error('INTEGRITY');
 const base=row?JSON.parse(row.payload):{...JSON.parse(created.base_json),id};if(base.id!==id)throw Error('INTEGRITY');
 const prev=await db.prepare(LATEST).bind(id).first();
 const imageRevision=prev?.image_revision??null;
 const uploaded=imageRevision?await db.prepare('SELECT image_sha FROM catalogue_review_events WHERE product_id=? AND revision=? AND image_data IS NOT NULL').bind(id,imageRevision).first():null;
 if(imageRevision&&!uploaded)throw Error('INTEGRITY');
 return {base,prev,head,created,changes:overlay(base,prev),imageRevision,imageSha:uploaded?.image_sha??row?.image_sha256??null};
}
function receipt(event){return reply({ok:true,reviewOnly:true,revision:event.revision,productId:event.product_id,kind:event.kind})}
export function createReviewHandler({clock=Date.now}={}){
 return async function fetchReview(req,env){
  const url=new URL(req.url);
  if(url.origin!==WORKER_ORIGIN||url.pathname!==PATH||url.search||req.method!=='POST'||
   env?.CATALOGUE_REVIEW_MODE!==MODE||env?.CATALOGUE_REVIEW_DATASET!=='FICTIONAL_ONLY'||!env.REVIEW_CATALOGUE_DB||!secretOk(env.CATALOGUE_REVIEW_HMAC_SECRET))return fail(404,'DISABLED');
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return fail(400,'BAD_REQUEST');
  const stamp=req.headers.get('x-ve-review-time')||'',sig=req.headers.get('x-ve-review-signature')||'';
  if(!/^\d{13}$/.test(stamp)||Math.abs(clock()-Number(stamp))>60000)return fail(401,'AUTH');
  let raw;
  try{raw=await boundedText(req)}catch{return fail(413,'BODY')}
  if(!sameHex(sig,await signature(env.CATALOGUE_REVIEW_HMAC_SECRET,stamp,raw)))return fail(401,'AUTH');
  let p;try{p=parseRequest(raw)}catch{return fail(400,'BAD_REQUEST')}
  const db=env.REVIEW_CATALOGUE_DB;
  try{
   // An independent marker must be present in the fixture DB. The owner recovery DB has no such table.
   const marker=await db.prepare("SELECT marker FROM catalogue_review_fixture WHERE marker='FICTIONAL_ONLY'").first();
   if(!marker)return fail(503,'NOT_READY');
   const head=await db.prepare(HEAD).first();if(!head)throw Error('NOT_READY');
   if(p.action==='list'){
    const result=await db.prepare("SELECT product_id FROM catalogue_products WHERE version_id=? UNION SELECT product_id FROM catalogue_review_events WHERE kind='create' ORDER BY product_id").bind(head.candidate_version).all();
    return reply({ok:true,reviewOnly:true,products:result.results.map(x=>x.product_id)});
   }
   const operation=await sha(raw);
   if(p.requestId){
    const prior=await db.prepare(BY_REQUEST).bind(p.requestId).first();
    if(prior)return prior.operation_hash===operation?receipt(prior):fail(409,'REQUEST_ID_REUSED');
   }
   if(p.action==='create'){
    let base,img;try{base=newProduct(p.product);img=p.image===null?null:await imageData(p.image)}catch{return fail(400,'BAD_PRODUCT_OR_IMAGE')}
    await db.prepare(CREATE).bind(p.requestId,operation,clock(),JSON.stringify(base),img?.data??null,img?.sha??null,!!img?1:0).run();
    const saved=await db.prepare(BY_REQUEST).bind(p.requestId).first();
    return saved&&saved.operation_hash===operation?receipt(saved):fail(409,'STALE_OR_CAPACITY');
   }
   const state=await current(db,p.productId);if(!state)return fail(404,'NOT_FOUND');
   const currentRevision=state.prev?.revision??0;
   if(p.action==='view')return reply({ok:true,reviewOnly:true,revision:currentRevision,product:apply(state.base,state.changes),imageSha:state.imageSha});
   if(p.action==='image'){
    if(state.imageRevision){const img=await db.prepare('SELECT image_data,image_sha FROM catalogue_review_events WHERE product_id=? AND revision=?').bind(p.productId,state.imageRevision).first();
     if(!img||await sha(Uint8Array.from(atob(img.image_data),c=>c.charCodeAt(0)))!==img.image_sha)throw Error('INTEGRITY');
     return reply({ok:true,reviewOnly:true,image:img.image_data,imageSha:img.image_sha});}
    if(!state.imageSha)return reply({ok:true,reviewOnly:true,image:null,imageSha:null});
    const baseImage=await db.prepare('SELECT image_bytes,byte_length FROM catalogue_assets WHERE sha256=?').bind(state.imageSha).first();
    if(!baseImage||baseImage.byte_length>262144)throw Error('INTEGRITY');
    const b=baseImage.image_bytes instanceof ArrayBuffer?new Uint8Array(baseImage.image_bytes):Uint8Array.from(baseImage.image_bytes);
    if(b.length!==baseImage.byte_length||await sha(b)!==state.imageSha)throw Error('INTEGRITY');
    let bin='';for(let i=0;i<b.length;i+=8192)bin+=String.fromCharCode(...b.subarray(i,i+8192));
    return reply({ok:true,reviewOnly:true,image:btoa(bin),imageSha:state.imageSha});
   }
   if(p.action==='history'){
    const rs=await db.prepare('SELECT revision,kind,created_at FROM catalogue_review_events WHERE product_id=? ORDER BY revision DESC LIMIT 100').bind(p.productId).all();
    return reply({ok:true,reviewOnly:true,baseRevision:state.created?.revision??0,revision:currentRevision,events:rs.results});
   }
   if(currentRevision!==p.expectedRevision)return fail(409,'STALE_DRAFT');
   let changes,img=null,imageRevision=state.imageRevision;
   if(p.action==='save'){
    try{changes={...state.changes,...validChanges(state.base,p.changes)}}catch{return fail(400,'BAD_CHANGE')}
   }else if(p.action==='replace-image'){try{img=await imageData(p.image)}catch{return fail(400,'BAD_IMAGE')}changes=state.changes;
   }else if(p.action==='hide')changes={...state.changes,status:'hidden'};
   else if(p.targetRevision===0){changes={};imageRevision=state.created?.image_revision??null;}
   else{
    const target=await db.prepare('SELECT overlay_json,image_revision FROM catalogue_review_events WHERE product_id=? AND revision=?').bind(p.productId,p.targetRevision).first();
    if(!target)return fail(404,'REVISION_NOT_FOUND');
    changes=overlay(state.base,target); imageRevision=target.image_revision;
   }
   const data=JSON.stringify(changes);if(bytes(data).length>50000)return fail(400,'BAD_CHANGE');
   // Single atomic SQLite statement: candidate pointer untouched; per-product compare-and-swap.
   // Trigger advances global revision in the same statement, eliminating a two-query commit window.
   await db.prepare(INSERT).bind(p.productId,p.requestId,operation,p.action,data,clock(),img?.data??null,img?.sha??null,img?1:0,imageRevision,p.productId,p.expectedRevision).run();
   const saved=await db.prepare(BY_REQUEST).bind(p.requestId).first();
   if(!saved)return fail(409,'STALE_OR_CAPACITY');
   return saved.operation_hash===operation?receipt(saved):fail(409,'REQUEST_ID_REUSED');
  }catch{
   // A network failure after commit is ambiguous. Same request ID and body may be retried safely.
   return fail(503,'REVIEW_UNAVAILABLE');
  }
 };
}
export default {fetch:createReviewHandler()};
