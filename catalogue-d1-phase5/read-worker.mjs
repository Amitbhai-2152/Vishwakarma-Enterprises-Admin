// No deployment configuration. This handler can only read explicitly released rehearsal snapshots.
const ORIGIN='https://ve-product-catalogue.navodaya2152.workers.dev';
const MODE='REHEARSAL_ONLY';
const barray=x=>x instanceof ArrayBuffer?new Uint8Array(x):Uint8Array.from(x);
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'ETag, X-Catalogue-Version','X-Content-Type-Options':'nosniff'};
const fail=(status,code)=>new Response(JSON.stringify({ok:false,code}),{status,headers:{...headers,'Content-Type':'application/json','Cache-Control':'no-store'}});
const PRODUCT_SQL='SELECT s.version_id,s.body,s.byte_length FROM catalogue_pointer p JOIN catalogue_release r ON r.version_id=p.active_version JOIN catalogue_snapshot s ON s.version_id=r.version_id WHERE p.singleton=1';
const IMAGE_SQL='SELECT a.sha256,a.image,a.byte_length FROM catalogue_image a WHERE a.sha256=? AND EXISTS(SELECT 1 FROM catalogue_snapshot_product p JOIN catalogue_release r ON r.version_id=p.version_id WHERE p.image_sha256=a.sha256)';
async function verified(row,field,hash){if(!row||!Number.isInteger(row.byte_length)||row.byte_length<1||row.byte_length>1900000)throw Error('INTEGRITY');const b=barray(row[field]);if(b.byteLength!==row.byte_length||await digest(b)!==hash)throw Error('INTEGRITY');return b}
function output(req,b,hash,type,cache,version){
 const h={...headers,'Content-Type':type,'Cache-Control':cache,ETag:'"'+hash+'"',...(version?{'X-Catalogue-Version':version}:{})};
 if(req.headers.get('if-none-match')===h.ETag)return new Response(null,{status:304,headers:h});
 return new Response(req.method==='HEAD'?null:b,{status:200,headers:{...h,'Content-Length':String(b.length)}});
}
export function createReadHandler(){return async(req,env)=>{
 const url=new URL(req.url);
 if(url.origin!==ORIGIN||env?.CATALOGUE_READ_MODE!==MODE||!env?.CATALOGUE_READ_DB)return fail(404,'DISABLED');
 if(!['GET','HEAD'].includes(req.method))return fail(405,'READ_ONLY');
 const db=env.CATALOGUE_READ_DB;
 try{
  if(url.pathname==='/catalogue/products.json'){
   if([...url.searchParams].some(([k,v])=>k!=='v'||!/^\d{1,20}$/.test(v))||url.searchParams.getAll('v').length>1)return fail(400,'QUERY');
   const row=await db.prepare(PRODUCT_SQL).first();if(!row)return fail(503,'NOT_RELEASED');
   const body=await verified(row,'body',row.version_id);
   return output(req,body,row.version_id,'application/json; charset=utf-8','public, max-age=30, must-revalidate',row.version_id);
  }
  const m=/^\/catalogue\/images\/([a-f0-9]{64})\.jpg$/.exec(url.pathname);
  if(m&&!url.search){const row=await db.prepare(IMAGE_SQL).bind(m[1]).first();if(!row)return fail(404,'NOT_FOUND');const body=await verified(row,'image',m[1]);return output(req,body,m[1],'image/jpeg','public, max-age=31536000, immutable')}
  return fail(404,'NOT_FOUND');
 }catch{return fail(503,'CATALOGUE_UNAVAILABLE')}
}}
export default {fetch:createReadHandler()};
