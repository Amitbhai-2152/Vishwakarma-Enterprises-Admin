import {createHash} from 'node:crypto';
import {jsonResponse,validAdminSession,readGithubSession,sameOrigin,REPO_OWNER,REPO_NAME} from './lib/session.mjs';
import {withGithubRenewal} from './lib/github-renewal.mjs';
export const config={path:'/api/admin-catalogue-read',method:['POST'],rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip','domain']}};
const API='https://api.github.com/repos/'+REPO_OWNER+'/'+REPO_NAME,shaOk=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const reply=(status,body)=>jsonResponse(body,status,{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'});
const fail=(status,error)=>reply(status,{ok:false,error});
async function readJson(r){const reader=r.body?.getReader();if(!reader)throw Error('empty response');const chunks=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>4*1024*1024){await reader.cancel();throw Error('response too large')}chunks.push(Buffer.from(value));}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}finally{reader.releaseLock();}}
function decodeBlob(data,sha){if(data.encoding!=='base64'||typeof data.content!=='string'||!shaOk(sha))throw Error('invalid blob');const encoded=data.content.replace(/\s/g,'');if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('invalid encoding');const bytes=Buffer.from(encoded,'base64');if(bytes.length>2*1024*1024||createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==sha)throw Error('blob hash mismatch');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
export function createCatalogueRead({verifyAdmin=validAdminSession,readOwner=readGithubSession,fetcher=fetch}={}){
 return async req=>{
  if(req.method!=='POST')return fail(405,'Method not allowed.');
  if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'Request origin is not allowed.');
  if(!await verifyAdmin(req))return fail(401,'Admin sign-in required. Your draft is preserved.');
  const session=await readOwner(req);const token=session?.login===REPO_OWNER&&typeof session.accessToken==='string'?session.accessToken:'';
  const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})};
  const get=path=>fetcher(API+path,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(12000)});
  async function json(path){const r=await get(path);if(!r.ok)throw Error('GitHub '+r.status);return readJson(r);}
  async function file(path,commit,optional=false){const r=await get('/contents/'+path+'?ref='+commit);if(optional&&r.status===404)return null;if(!r.ok)throw Error('GitHub '+r.status);const meta=await readJson(r);if(!shaOk(meta.sha))throw Error('invalid sha');const blob=meta.encoding==='base64'&&typeof meta.content==='string'&&meta.content?meta:await json('/git/blobs/'+meta.sha);return {sha:meta.sha,data:decodeBlob(blob,meta.sha)};}
  try{
   const ref=await json('/git/ref/heads/main'),commit=ref?.object?.sha;if(!shaOk(commit))throw Error('invalid commit');
   const [catalogue,counter]=await Promise.all([file('data/products.json',commit),file('data/product-id-counter.json',commit,true)]);
   const products=catalogue.data;if(!Array.isArray(products)||!products.length||products.length>2000)throw Error('invalid catalogue');
   const ids=new Set();let highWater=0;for(const p of products){const id=p?.id;if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,50}$/.test(id)||ids.has(id.toUpperCase()))throw Error('invalid product id');ids.add(id.toUpperCase());const match=/^P(\d+)$/i.exec(id);if(match){const n=Number(match[1]);if(!Number.isSafeInteger(n))throw Error('invalid numeric id');highWater=Math.max(highWater,n);}}
   if(counter){const c=counter.data;if(c?.schemaVersion!==1||!Number.isSafeInteger(c.lastIssuedProductNumber)||c.lastIssuedProductNumber<0)throw Error('invalid counter');highWater=Math.max(highWater,c.lastIssuedProductNumber);}
   return reply(200,{ok:true,catalogueSha:catalogue.sha,highWater,products});
  }catch(e){return fail(503,token?'Live catalogue could not be verified. Check GitHub connection and retry. Your draft is preserved.':'Live catalogue is unavailable. Connect GitHub and retry. Your draft is preserved.');}
 };
}
export default withGithubRenewal(createCatalogueRead());
