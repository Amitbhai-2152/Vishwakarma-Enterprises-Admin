// Existing fictional Phase 4 preview plus a separately signed operational rehearsal route.
// No production route, no public access, no owner recovery DB binding.
import previous from '../catalogue-d1-phase4/worker.mjs';
import {MODE,secretOk,boundedText,exact,sameHex,sha,reply,fail} from '../catalogue-d1-phase4/protocol.mjs';
import {OP_PATH,OP_ORIGIN,opSignature} from './operational-protocol.mjs';
import {createDraftEngine} from './draft-engine.mjs';
import {createReadHandler} from './read-worker.mjs';
const READ_ORIGIN='https://ve-product-catalogue.navodaya2152.workers.dev';
const conflicts=new Set(['STALE_DRAFT','REQUEST_ID_REUSED','PENDING_DRAFT_PRESERVED','NO_ACTIVE_DRAFT','SNAPSHOT_RECORD_CONFLICT']);
const bad=new Set(['BAD_REQUEST','BAD_ID','BAD_PRODUCT','BAD_PRODUCT_STATUS','BAD_SIZES','BAD_FEATURES','BAD_SPECIFICATIONS','BAD_FAMILY','BAD_IMAGE','BAD_IMAGE_REF','INVALID_FIELDS','VARIANT_IDENTITY','DUPLICATE_SIZE','BAD_RESTORE','REVISION_NOT_FOUND','NOT_FOUND','ID_LIMIT','RECORD_LIMIT','PUBLISH_NOT_APPROVED','ROLLBACK_NOT_APPROVED','UNKNOWN_RELEASE','ALL_PRODUCTS_HIDDEN','FAMILY_CONFLICT','EMPTY_OR_CAPACITY','SNAPSHOT_LIMIT']);
export function createFixtureHandler({clock=Date.now}={}){
 return async function handler(req,env){
  const url=new URL(req.url);
  if(url.pathname!==OP_PATH)return previous.fetch(req,env);
  if(url.origin!==OP_ORIGIN||url.search||req.method!=='POST'||env?.CATALOGUE_REVIEW_MODE!==MODE||env?.CATALOGUE_REVIEW_DATASET!=='FICTIONAL_ONLY'||env?.OPERATIONAL_REVIEW_ENABLED!=='FICTIONAL_ONLY'||!env.REVIEW_CATALOGUE_DB||!secretOk(env.CATALOGUE_REVIEW_HMAC_SECRET))return fail(404,'DISABLED');
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return fail(400,'BAD_REQUEST');
  const stamp=req.headers.get('x-ve-review-time')||'',sig=req.headers.get('x-ve-review-signature')||'';
  if(!/^\d{13}$/.test(stamp)||Math.abs(clock()-Number(stamp))>60000)return fail(401,'AUTH');
  let raw;try{raw=await boundedText(req)}catch{return fail(413,'BODY')}
  if(!sameHex(sig,await opSignature(env.CATALOGUE_REVIEW_HMAC_SECRET,stamp,raw)))return fail(401,'AUTH');
  let p;try{p=JSON.parse(raw)}catch{return fail(400,'BAD_REQUEST')}
  const db=env.REVIEW_CATALOGUE_DB;
  try{
   const marker=await db.prepare("SELECT o.seed_version FROM catalogue_operational_fixture o JOIN catalogue_review_fixture f ON f.marker='FICTIONAL_ONLY' JOIN catalogue_state s ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version='candidate-fixture-only' JOIN catalogue_versions v ON v.version_id=s.candidate_version AND v.source_commit='fixture' JOIN catalogue_snapshot q ON q.version_id=o.seed_version AND q.source_version='candidate-operational-fixture' AND q.product_count=3 WHERE o.marker='FICTIONAL_OPERATIONAL_ONLY'").first();
   if(!marker)return fail(503,'NOT_READY');
   const engine=createDraftEngine(db,{mode:'LOCAL_REHEARSAL_ONLY',clock});
   let data;
   if(exact(p,['action'])&&p.action==='open')data=await engine.open();
   else if(exact(p,['action'])&&p.action==='view'){data=await engine.view();data.pendingCount=(await db.prepare('SELECT COUNT(*) AS n FROM catalogue_draft_event WHERE epoch=?').bind(data.epoch).first()).n;}
   else if(exact(p,['action','operation'])&&p.action==='edit')data=await engine.edit(p.operation);
   else if(exact(p,['action','operation'])&&p.action==='publish')data=await engine.publish(p.operation);
   else if(exact(p,['action','operation'])&&p.action==='rollback')data=await engine.rollback(p.operation);
   else if(exact(p,['action'])&&p.action==='read'){
    const r=await createReadHandler()(new Request(READ_ORIGIN+'/catalogue/products.json'),{CATALOGUE_READ_MODE:'REHEARSAL_ONLY',CATALOGUE_READ_DB:db});
    if(!r.ok)return fail(503,'READ_UNAVAILABLE');data={version:r.headers.get('x-catalogue-version'),products:await r.json()};
   }else if(exact(p,['action','imageSha'])&&p.action==='image'&&/^[a-f0-9]{64}$/.test(p.imageSha)){
    const r=await createReadHandler()(new Request(READ_ORIGIN+'/catalogue/images/'+p.imageSha+'.jpg'),{CATALOGUE_READ_MODE:'REHEARSAL_ONLY',CATALOGUE_READ_DB:db});if(!r.ok)return fail(r.status,'IMAGE_UNAVAILABLE');
    const b=await r.arrayBuffer();data={sha:await sha(b),length:b.byteLength};
   }else return fail(400,'BAD_REQUEST');
   return reply({ok:true,reviewOnly:true,operationalFixture:true,data});
  }catch(e){const msg=String(e?.message||'');if(conflicts.has(msg))return fail(409,msg);if(bad.has(msg))return fail(400,msg);return reply({ok:false,code:'REHEARSAL_UNAVAILABLE',detail:msg.replace(/[^a-zA-Z0-9_ .:;()/-]/g,' ').slice(0,180)},503)}
 };
}
export default {fetch:createFixtureHandler()};

