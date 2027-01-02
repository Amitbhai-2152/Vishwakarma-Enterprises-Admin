import {MODE,PATH,WORKER_ORIGIN,secretOk,signature,sameHex,sha,boundedText,reply,fail,parseRequest,exact,bytes} from './protocol.mjs';
// No deployment configuration is supplied. Only a distinct fictional review DB may be bound.
const HEAD=`SELECT h.candidate_version,h.revision FROM catalogue_review_head h JOIN catalogue_state s
 ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only' WHERE h.singleton=1`;
const BASE=`SELECT p.payload_sha256,p.byte_length,CAST(p.product_json AS TEXT) AS payload,p.image_sha256
 FROM catalogue_products p JOIN catalogue_assets a ON a.sha256=p.image_sha256
 WHERE p.version_id=? AND p.product_id=? AND length(a.image_bytes)=a.byte_length`;
const LATEST='SELECT revision,kind,overlay_json FROM catalogue_review_events WHERE product_id=? ORDER BY revision DESC LIMIT 1';
const BY_REQUEST='SELECT revision,product_id,operation_hash,kind FROM catalogue_review_events WHERE request_id=?';
const INSERT=`INSERT INTO catalogue_review_events(revision,product_id,request_id,operation_hash,kind,overlay_json,created_at)
 SELECT h.revision+1,?,?,?,?,?,? FROM catalogue_review_head h JOIN catalogue_state s
 ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version
 JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only'
 WHERE h.singleton=1 AND h.revision<5000 AND COALESCE((SELECT MAX(revision) FROM catalogue_review_events WHERE product_id=?),0)=?`;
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
 if(!row)return null;
 if(typeof row.payload!=='string'||bytes(row.payload).length!==row.byte_length||await sha(row.payload)!==row.payload_sha256)throw Error('INTEGRITY');
 const base=JSON.parse(row.payload);if(base.id!==id)throw Error('INTEGRITY');
 const prev=await db.prepare(LATEST).bind(id).first();
 return {base,prev,head,changes:overlay(base,prev),imageSha:row.image_sha256};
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
   const state=await current(db,p.productId);if(!state)return fail(404,'NOT_FOUND');
   const currentRevision=state.prev?.revision??0;
   if(p.action==='view')return reply({ok:true,reviewOnly:true,revision:currentRevision,product:apply(state.base,state.changes),imageSha:state.imageSha});
   if(p.action==='history'){
    const rs=await db.prepare('SELECT revision,kind,created_at FROM catalogue_review_events WHERE product_id=? ORDER BY revision DESC LIMIT 100').bind(p.productId).all();
    return reply({ok:true,reviewOnly:true,baseRevision:0,revision:currentRevision,events:rs.results});
   }
   const operation=await sha(raw);
   const prior=await db.prepare(BY_REQUEST).bind(p.requestId).first();
   if(prior)return prior.operation_hash===operation?receipt(prior):fail(409,'REQUEST_ID_REUSED');
   if(currentRevision!==p.expectedRevision)return fail(409,'STALE_DRAFT');
   let changes;
   if(p.action==='save'){
    try{changes={...state.changes,...validChanges(state.base,p.changes)}}catch{return fail(400,'BAD_CHANGE')}
   }else if(p.action==='hide')changes={...state.changes,status:'hidden'};
   else if(p.targetRevision===0)changes={};
   else{
    const target=await db.prepare('SELECT overlay_json FROM catalogue_review_events WHERE product_id=? AND revision=?').bind(p.productId,p.targetRevision).first();
    if(!target)return fail(404,'REVISION_NOT_FOUND');
    changes=overlay(state.base,target);
   }
   const data=JSON.stringify(changes);if(bytes(data).length>50000)return fail(400,'BAD_CHANGE');
   // Single atomic SQLite statement: candidate pointer untouched; per-product compare-and-swap.
   // Trigger advances global revision in the same statement, eliminating a two-query commit window.
   await db.prepare(INSERT).bind(p.productId,p.requestId,operation,p.action,data,clock(),p.productId,p.expectedRevision).run();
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
