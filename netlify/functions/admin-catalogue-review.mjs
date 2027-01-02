import {validAdminSession,sameOrigin} from './lib/session.mjs';
import {MODE,PATH,WORKER_ORIGIN,signature,secretOk,boundedText,parseRequest,fail,reply} from '../../catalogue-d1-phase4/protocol.mjs';
export const config={path:'/api/admin-catalogue-review',method:'POST',rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
export function createHandler({env=process.env,verify=validAdminSession,fetcher=fetch,clock=Date.now}={}){
 return async function handler(req,context){
  const origin=new URL(req.url).origin;
  if(context?.deploy?.context!=='deploy-preview'||env.CATALOGUE_REVIEW_ENABLED!==MODE||
   !/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(origin)||
   env.CATALOGUE_REVIEW_NETLIFY_ORIGIN!==origin||!secretOk(env.CATALOGUE_REVIEW_HMAC_SECRET))return fail(404,'DISABLED');
  if(req.method!=='POST'||!sameOrigin(req)||!await verify(req))return fail(403,'AUTH');
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return fail(400,'BAD_REQUEST');
  let raw;
  try{raw=await boundedText(req);parseRequest(raw)}catch{return fail(400,'BAD_REQUEST')}
  try{
   const stamp=String(clock());
   const res=await fetcher(WORKER_ORIGIN+PATH,{method:'POST',headers:{'Content-Type':'application/json','X-VE-Review-Time':stamp,'X-VE-Review-Signature':await signature(env.CATALOGUE_REVIEW_HMAC_SECRET,stamp,raw)},body:raw,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
   const parsed=await res.json();
   if(!parsed||typeof parsed.ok!=='boolean'||parsed.ok&&parsed.reviewOnly!==true)return fail(503,'REVIEW_UNAVAILABLE');
   return reply(parsed,res.status);
  }catch{return fail(503,'REVIEW_UNAVAILABLE')}
 };
}
export default createHandler();
