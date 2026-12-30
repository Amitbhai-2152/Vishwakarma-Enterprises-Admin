import {model,keyFrom,registrationOperation,ORIGIN,ENDPOINT} from './lib/fcm-enrollment-model.mjs';
export const config={path:'/api/fcm-enrollment',method:['OPTIONS','POST'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const headers={'Cache-Control':'no-store, private','Vary':'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'300'};
const reply=(status,data)=>new Response(data===null?null:JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const fail=(status,code)=>reply(status,{ok:false,code});
async function read(req){
 const reader=req.body?.getReader();if(!reader)throw Error();let raw='',bytes=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>6144){await reader.cancel();throw Error();}raw+=decoder.decode(value,{stream:true});}return model(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
async function openStore(){const {getStore}=await import('@netlify/blobs');return getStore({name:'ve-fcm-pilot-enrollment-v1',consistency:'strong'});}
export function createEnrollmentHandler({env=process.env,store=openStore,clock=Date.now}={}){
 return async(req,context)=>{
  // Only the isolated Firebase Hosting pilot may exercise this API. Never admin review,
  // customer production or TEST origins. No sender dependency or Firebase provider network call.
  if(req.url!==ENDPOINT||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production')||req.headers.get('origin')!==ORIGIN)return new Response(null,{status:403,headers:{'Cache-Control':'no-store','Vary':'Origin'}});
  if(env.FCM_ENROLLMENT_PILOT_ENABLED!=='true')return fail(403,'DISABLED');
  if(req.method==='OPTIONS')return reply(204,null);
  if(req.method!=='POST')return fail(405,'METHOD');
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE');
  let p,key;try{p=await read(req);}catch{return fail(400,'BAD_REQUEST');}
  try{key=keyFrom(env);}catch{return fail(503,'CONFIG');}
  const canRegister=env.FCM_ENROLLMENT_ACCEPT_NEW==='true';
  if(p.action==='register'&&!canRegister)return fail(403,'ENROLLMENT_PAUSED');
  if(p.action==='verify'&&env.FCM_ENROLLMENT_VERIFICATION_ENABLED!=='true')return fail(403,'VERIFICATION_PAUSED');
  try{return reply(200,{ok:true,...await registrationOperation(await store(),key,p,clock()),canRegister});}catch(e){return e.message==='PROOF_INVALID'?fail(409,'PROOF_INVALID'):fail(503,'STORE');}
 };
}
export default createEnrollmentHandler();
