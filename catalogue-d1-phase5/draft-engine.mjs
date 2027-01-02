// Portable D1-shaped rehearsal engine. No HTTP route, credentials, deployment or production activation.
const ORIGIN='https://ve-product-catalogue.navodaya2152.workers.dev';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const bytes=x=>x instanceof ArrayBuffer?new Uint8Array(x):Uint8Array.from(x);
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof b==='string'?enc.encode(b):b)),x=>x.toString(16).padStart(2,'0')).join('');
const binary=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const text=(s,n,required=false)=>typeof s==='string'&&s.length<=n&&(!required||!!s.trim())&&!/[\x00-\x1f\x7f]/.test(s);
const lang=(v,n,required=false)=>obj(v)&&text(v.hi,n,required)&&text(v.en,n,required);
const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000000&&Math.abs(Math.round(v*100)-v*100)<0.00001;
const editable=new Set(['name','description','features','specifications','availability','sizes','mrp','unit','brand','category','familyId','featured']);
const exact=(o,keys)=>obj(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const idOk=s=>typeof s==='string'&&/^P[0-9]{3,15}$/.test(s)&&Number.isSafeInteger(Number(s.slice(1)));
const requestOk=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const check=(condition,code)=>{if(!condition)throw Error(code)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function normalizePatch(base,changes,creating=false){
 check(obj(changes)&&Object.keys(changes).length&&Object.keys(changes).every(k=>editable.has(k)),'INVALID_FIELDS');
 const p={...base,...changes};
 for(const key of ['name','description','features','specifications'])if(Object.hasOwn(changes,key)&&obj(changes[key]))p[key]={...base[key],...changes[key]};
 if(Object.hasOwn(changes,'familyId')){if(changes.familyId===null||changes.familyId==='')delete p.familyId;else{check(typeof changes.familyId==='string','BAD_FAMILY');p.familyId=changes.familyId.trim().toUpperCase()}}
 if(Object.hasOwn(changes,'sizes')){
  check(Array.isArray(changes.sizes)&&changes.sizes.length<=1000,'BAD_SIZES');
  const old=base.sizes||[],names=new Set(old.map(s=>String(s.name).trim().toLowerCase()));
  check(creating||changes.sizes.length>=old.length,'VARIANT_IDENTITY');
  p.sizes=changes.sizes.map((s,i)=>{
   check(obj(s)&&text(s.name,160,true)&&money(s.mrp),'BAD_SIZES');
   if(i<old.length){check(s.name===old[i].name,'VARIANT_IDENTITY');return {...old[i],mrp:s.mrp}}
   const n=s.name.trim().toLowerCase();check(!names.has(n),'DUPLICATE_SIZE');names.add(n);return {name:s.name,mrp:s.mrp};
  });
 }
 validate(p);return p;
}
function validate(p){
 check(obj(p)&&idOk(p.id)&&lang(p.name,300,true)&&lang(p.description,6000)&&text(p.brand,200)&&text(p.category,200,true)&&money(p.mrp)&&typeof p.featured==='boolean','BAD_PRODUCT');
 check(['piece','meter','kg','litre','box'].includes(p.unit)&&['confirm','available','on_order','unavailable'].includes(p.availability)&&['active','hidden'].includes(p.status),'BAD_PRODUCT_STATUS');
 check(Array.isArray(p.sizes)&&p.sizes.length<=1000&&p.sizes.every(s=>obj(s)&&text(s.name,160,true)&&money(s.mrp)),'BAD_SIZES');
 check(obj(p.features)&&['hi','en'].every(k=>Array.isArray(p.features[k])&&p.features[k].length<=100&&p.features[k].every(s=>text(s,1000))),'BAD_FEATURES');
 const spec=p.specifications;check(obj(spec)&&['hi','en'].every(k=>obj(spec[k])&&Object.keys(spec[k]).length<=40&&Object.entries(spec[k]).every(([l,v])=>text(l,80,true)&&text(v,200,true))),'BAD_SPECIFICATIONS');
 if(spec.rows!==undefined)check(Array.isArray(spec.rows)&&spec.rows.length<=40&&spec.rows.every(r=>obj(r)&&['hi','en'].every(k=>{const q=r[k]??{};return obj(q)&&text(q.label??'',80)&&text(q.value??'',200)&&Boolean((q.label??'').trim())===Boolean((q.value??'').trim())})),'BAD_SPECIFICATIONS');
 if(p.familyId!==undefined){check(typeof p.familyId==='string'&&/^F\d{3,}$/.test(p.familyId)&&Number.isSafeInteger(Number(p.familyId.slice(1)))&&Number(p.familyId.slice(1))>0,'BAD_FAMILY')}
 check(typeof p.image==='string'&&typeof p.imageKey==='string','BAD_IMAGE_REF');
}
async function photo(s){
 check(typeof s==='string'&&s.length<=1398104&&/^[A-Za-z0-9+/]+={0,2}$/.test(s),'BAD_IMAGE');
 const raw=atob(s);check(btoa(raw)===s&&raw.length<=1048576,'BAD_IMAGE');
 const b=Uint8Array.from(raw,c=>c.charCodeAt(0));check(b.length>=16&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217,'BAD_IMAGE');
 let i=2,w=0,h=0,scan=false;
 while(i<b.length-2){check(b[i++]===255,'BAD_IMAGE');while(b[i]===255)i++;const m=b[i++],n=b[i]*256+b[i+1];check(n>=2&&i+n<=b.length-2,'BAD_IMAGE');if([192,193,194].includes(m)){check(n>=8,'BAD_IMAGE');h=b[i+3]*256+b[i+4];w=b[i+5]*256+b[i+6]}if(m===218){scan=true;break}i+=n}
 check(scan&&w>0&&h>0&&w<=2048&&h<=2048,'BAD_IMAGE');
 return {sha:await hash(b),b,w,h};
}
const HEAD='SELECT h.*,p.active_version,p.high_water FROM catalogue_draft_head h JOIN catalogue_pointer p ON p.singleton=1 AND p.active_version=h.base_version WHERE h.singleton=1';
const ROWS='SELECT e.*,r.payload,r.byte_length FROM catalogue_draft_effective e JOIN catalogue_record r ON r.sha256=e.record_sha ORDER BY e.ordinal';
async function decode(row){const b=bytes(row.payload);check(b.length===row.byte_length&&await hash(b)===row.record_sha,'RECORD_INTEGRITY');const p=JSON.parse(dec.decode(b));check(p.id===row.product_id,'RECORD_INTEGRITY');return p}
export function createDraftEngine(db,{mode,clock=Date.now}={}){
 check(mode==='LOCAL_REHEARSAL_ONLY'&&db?.prepare&&db?.batch,'DISABLED');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>stmt(sql,...args).first();
 const all=async(sql,...args)=>(await stmt(sql,...args).all()).results;
 async function head(){const h=await first(HEAD);check(h,'NO_ACTIVE_DRAFT');return h}
 async function receipt(id,op){
  const e=await first('SELECT revision,product_id,kind,operation_hash FROM catalogue_draft_event WHERE request_id=?',id);
  const p=await first('SELECT target_version,expected_revision,operation_hash FROM catalogue_publish_event WHERE request_id=?',id);
  const r=await first('SELECT target_version,expected_revision,operation_hash FROM catalogue_rollback_event WHERE request_id=?',id);
  if(e||p||r){check([e,p,r].filter(Boolean).length===1&&(e||p||r).operation_hash===op,'REQUEST_ID_REUSED');return e?{kind:e.kind,revision:e.revision,productId:e.product_id}:{kind:p?'publish':'rollback',revision:(p||r).expected_revision+1,version:(p||r).target_version}}return null;
 }
 async function open(){await stmt('INSERT INTO catalogue_draft_head SELECT 1,active_version,1,0 FROM catalogue_pointer WHERE singleton=1 AND active_version IS NOT NULL ON CONFLICT(singleton) DO NOTHING').run();return head()}
 async function view(){const h=await head(),rows=await all(ROWS);const products=await Promise.all(rows.map(decode));check((await head()).revision===h.revision,'STALE_DRAFT');return {revision:h.revision,epoch:h.epoch,baseVersion:h.base_version,highWater:h.high_water,products}}
 async function edit(q){
  check(obj(q)&&requestOk(q.requestId)&&Number.isInteger(q.expectedRevision)&&['create','save','hide','restore','replace-image'].includes(q.action),'BAD_REQUEST');
  const keys=['action','requestId','expectedRevision',...(q.action==='create'?['fields','photo']:['productId',...(q.action==='save'?['changes']:q.action==='restore'?['targetRevision']:q.action==='replace-image'?['photo']:[])])];check(exact(q,keys),'BAD_REQUEST');
  const op=await hash(JSON.stringify(q)),oldReceipt=await receipt(q.requestId,op);if(oldReceipt)return oldReceipt;
  const h=await head();check(h.revision===q.expectedRevision,'STALE_DRAFT');
  let p,imageSha,ordinal,photoRecord=null,id=q.productId;
  if(q.action==='create'){
   id='P'+String(h.high_water+1).padStart(3,'0');check(idOk(id),'ID_LIMIT');
   const max=await first('SELECT COALESCE(MAX(ordinal),-1) AS n FROM catalogue_draft_effective');ordinal=max.n+1;
   const base={id,name:{hi:'',en:''},description:{hi:'',en:''},features:{hi:[],en:[]},specifications:{hi:{},en:{}},brand:'',category:'',mrp:0,sizes:[],unit:'piece',availability:'confirm',featured:false,status:'active',image:'',imageKey:''};
   p=normalizePatch(base,q.fields,true);imageSha=null;
   if(q.photo!==null){photoRecord=await photo(q.photo);imageSha=photoRecord.sha;p={...p,image:ORIGIN+'/catalogue/images/'+imageSha+'.jpg',imageKey:imageSha.slice(0,32)}}
  }else{
   check(idOk(id),'BAD_ID');const row=await first(ROWS.replace(' ORDER BY e.ordinal',' WHERE e.product_id=?'),id);check(row,'NOT_FOUND');p=await decode(row);ordinal=row.ordinal;imageSha=row.image_sha;
   if(q.action==='save')p=normalizePatch(p,q.changes);
   else if(q.action==='hide')p={...p,status:'hidden'};
   else if(q.action==='replace-image'){photoRecord=await photo(q.photo);if(imageSha!==photoRecord.sha){imageSha=photoRecord.sha;p={...p,image:ORIGIN+'/catalogue/images/'+imageSha+'.jpg',imageKey:imageSha.slice(0,32)}}}
   else{
    check(Number.isInteger(q.targetRevision)&&q.targetRevision>=0&&q.targetRevision<row.revision,'BAD_RESTORE');
    const target=q.targetRevision===0?await first('SELECT p.product_id,p.source_payload_sha256 AS record_sha,p.image_sha256 AS image_sha,r.payload,r.byte_length FROM catalogue_snapshot_product p JOIN catalogue_record r ON r.sha256=p.source_payload_sha256 WHERE p.version_id=? AND p.product_id=?',h.base_version,id):await first('SELECT e.product_id,e.record_sha,e.image_sha,r.payload,r.byte_length FROM catalogue_draft_event e JOIN catalogue_record r ON r.sha256=e.record_sha WHERE e.epoch=? AND e.product_id=? AND e.revision=?',h.epoch,id,q.targetRevision);
    // Restoring a newly created product to its first event requires that revision, not revision zero.
    check(target,'REVISION_NOT_FOUND');p=await decode(target);imageSha=target.image_sha;
   }
  }
  validate(p);const b=enc.encode(JSON.stringify(p)),record=await hash(b);check(b.length<=1900000,'RECORD_LIMIT');
  const batch=[];if(photoRecord)batch.push(stmt('INSERT OR IGNORE INTO catalogue_image VALUES(?,?,?,?,?)',photoRecord.sha,photoRecord.b.length,photoRecord.w,photoRecord.h,binary(photoRecord.b)));
  batch.push(stmt('INSERT OR IGNORE INTO catalogue_record VALUES(?,?,?)',record,b.length,binary(b)),stmt('INSERT INTO catalogue_draft_event VALUES(?,?,?,?,?,?,?,?,?,?,?)',h.revision+1,h.epoch,h.base_version,id,ordinal,q.requestId,op,q.action,record,imageSha,clock()));
  try{await db.batch(batch)}catch(e){const r=await receipt(q.requestId,op);if(r)return r;if((await head()).revision!==h.revision)throw Error('STALE_DRAFT');throw e}
  const saved=await receipt(q.requestId,op);check(saved,'UNCONFIRMED_DRAFT');return saved;
 }
 async function publish(q){
  check(exact(q,['requestId','expectedRevision','confirmation'])&&requestOk(q.requestId)&&Number.isInteger(q.expectedRevision)&&q.confirmation==='RELEASE VERIFIED REHEARSAL','PUBLISH_NOT_APPROVED');
  const op=await hash(JSON.stringify(q)),oldReceipt=await receipt(q.requestId,op);if(oldReceipt)return oldReceipt;
  const h=await head();check(h.revision===q.expectedRevision,'STALE_DRAFT');
  const rows=await all(ROWS);check(rows.length>0&&rows.length<=2000,'EMPTY_OR_CAPACITY');const projected=[],families=new Map();
  for(const row of rows){const p=await decode(row);validate(p);if(p.familyId){const sig=p.name.en.trim().toLowerCase()+'\n'+p.category.trim();check(!families.has(p.familyId)||families.get(p.familyId)===sig,'FAMILY_CONFLICT');families.set(p.familyId,sig)}
   projected.push({...p,image:row.image_sha?ORIGIN+'/catalogue/images/'+row.image_sha+'.jpg':''});
  }
  check(projected.some(p=>p.status==='active'),'ALL_PRODUCTS_HIDDEN');
  const body=enc.encode(JSON.stringify(projected));check(body.length<=1900000,'SNAPSHOT_LIMIT');const version=await hash(body),manifest=await hash(JSON.stringify(rows.map(r=>[r.product_id,r.ordinal,r.record_sha,r.image_sha])));
  const existing=await first('SELECT body,byte_length,product_count FROM catalogue_snapshot WHERE version_id=?',version),batch=[];
  if(existing){
   check(existing.byte_length===body.length&&existing.product_count===rows.length&&await hash(bytes(existing.body))===version,'SNAPSHOT_INTEGRITY');
   const stored=await all('SELECT product_id,ordinal,source_payload_sha256 AS record_sha,image_sha256 AS image_sha FROM catalogue_snapshot_product WHERE version_id=? ORDER BY ordinal',version);
   check(eq(stored.map(r=>[r.product_id,r.ordinal,r.record_sha,r.image_sha]),rows.map(r=>[r.product_id,r.ordinal,r.record_sha,r.image_sha])),'SNAPSHOT_RECORD_CONFLICT');
  }else{
   batch.push(stmt('INSERT INTO catalogue_snapshot VALUES(?,?,?,?,?,?)',version,'draft-'+h.epoch+'-'+h.revision,manifest,rows.length,body.length,binary(body)));
   for(const r of rows)batch.push(stmt('INSERT INTO catalogue_snapshot_product VALUES(?,?,?,?,?)',version,r.product_id,r.ordinal,r.record_sha,r.image_sha));
  }
  batch.push(stmt('INSERT INTO catalogue_publish_event VALUES(?,?,?,?,?,?,?)',q.requestId,op,h.epoch,h.revision,h.base_version,version,clock()));
  try{await db.batch(batch)}catch(e){const r=await receipt(q.requestId,op);if(r)return r;if((await head()).revision!==h.revision)throw Error('STALE_DRAFT');throw e}
  const saved=await receipt(q.requestId,op);check(saved,'UNCONFIRMED_PUBLICATION');return saved;
 }
 async function rollback(q){
  check(exact(q,['requestId','expectedRevision','targetVersion','confirmation'])&&requestOk(q.requestId)&&Number.isInteger(q.expectedRevision)&&typeof q.targetVersion==='string'&&/^[a-f0-9]{64}$/.test(q.targetVersion)&&q.confirmation==='ROLLBACK VERIFIED REHEARSAL','ROLLBACK_NOT_APPROVED');
  const op=await hash(JSON.stringify(q)),oldReceipt=await receipt(q.requestId,op);if(oldReceipt)return oldReceipt;
  const h=await head();check(h.revision===q.expectedRevision,'STALE_DRAFT');check(!(await first('SELECT revision FROM catalogue_draft_event WHERE epoch=? LIMIT 1',h.epoch)),'PENDING_DRAFT_PRESERVED');
  check(q.targetVersion!==h.base_version&&await first('SELECT version_id FROM catalogue_release WHERE version_id=?',q.targetVersion),'UNKNOWN_RELEASE');
  try{await db.batch([stmt('INSERT INTO catalogue_rollback_event VALUES(?,?,?,?,?,?,?)',q.requestId,op,h.epoch,h.revision,h.base_version,q.targetVersion,clock())])}catch(e){const r=await receipt(q.requestId,op);if(r)return r;if((await head()).revision!==h.revision)throw Error('STALE_DRAFT');throw e}
  const saved=await receipt(q.requestId,op);check(saved,'UNCONFIRMED_ROLLBACK');return saved;
 }
 return {open,view,edit,publish,rollback};
}
