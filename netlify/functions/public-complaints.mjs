import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import {createHmac,randomBytes} from 'node:crypto';
export const config={path:'/api/public-complaints',method:['POST','OPTIONS'],rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
const SITE='https://leafy-panda-558fad.netlify.app',PUBLIC=new Set(['https://amitbhai-2152.github.io','https://vishwakarma-enterprises.navodaya2152.workers.dev']),TEST_CUSTOMER='https://vishwakarma-enterprises-test.netlify.app';
const txt=(v,n,req=false)=>typeof v==='string'&&v===v.trim()&&v.length<=n&&(!req||!!v)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
export function good(p){return p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===6&&['key','name','mobile','order','issue','website'].every(k=>Object.hasOwn(p,k))&&typeof p.key==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(p.key)&&txt(p.name,100,true)&&typeof p.mobile==='string'&&/^[6-9]\d{9}$/.test(p.mobile)&&txt(p.order,80)&&txt(p.issue,1500,true)&&p.website===''}
async function read(s,limit){if(!s)throw Error();const r=s.getReader(),d=new TextDecoder('utf-8',{fatal:true});let n=0,t='';try{while(true){const x=await r.read();if(x.done)break;n+=x.value.byteLength;if(n>limit){await r.cancel();throw Error()}t+=d.decode(x.value,{stream:true})}return JSON.parse(t+d.decode())}finally{r.releaseLock()}}
export function createPublicHandler({env=process.env,fetcher=fetch,clock=Date.now}={}){return async (req,runtime)=>{
 const origin=req.headers.get('origin'),host=new URL(req.url).origin,ctx=env.CONTEXT,prod=host===SITE&&(!ctx||ctx==='production')&&PUBLIC.has(origin),test=host===env.COMPLAINTS_TEST_ORIGIN&&/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(host)&&(!ctx||ctx==='deploy-preview')&&origin===host;
 const dedicated=origin===TEST_CUSTOMER&&approvedTestWorkspace(host,runtime,env),allowedTest=test||dedicated;
 const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin',...(prod||allowedTest?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}:{})};
 const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(!prod&&!allowedTest)return response({ok:false,code:'ORIGIN'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return response({ok:false,code:'BAD_REQUEST'},400);
 if(!dedicated&&env.COMPLAINTS_PUBLIC_ENABLED!=='1'||prod&&(env.COMPLAINTS_TEST_URL||env.COMPLAINTS_TEST_KEY||env.COMPLAINTS_TEST_ORIGIN)||allowedTest&&(env.COMPLAINTS_PROD_URL||env.COMPLAINTS_PROD_KEY))return response({ok:false,code:'UNCONFIGURED'},503);
 const mode=prod?'PRODUCTION':'TEST',url=prod?env.COMPLAINTS_PROD_URL:env.COMPLAINTS_TEST_URL,key=prod?env.COMPLAINTS_PROD_KEY:env.COMPLAINTS_TEST_KEY;
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,200}\/exec$/.test(url||'')||!/^[a-f0-9]{64}$/.test(key||''))return response({ok:false,code:'UNCONFIGURED'},503);
 let p;try{p=await read(req.body,10000);if(!good(p)||dedicated&&(!p.name.startsWith('TEST ')||!p.issue.startsWith('TEST ONLY - DO NOT FULFIL. ')))throw Error()}catch{return response({ok:false,code:'BAD_REQUEST'},400)}
 const payload=JSON.stringify({action:'publicCreate',key:p.key,name:p.name,mobile:p.mobile,order:p.order,issue:p.issue}),nonce=randomBytes(16).toString('hex'),issuedAt=clock(),signature=createHmac('sha256',key).update('COMPLAINTS\n'+mode+'\n'+issuedAt+'\n'+nonce+'\n'+payload).digest('hex');
 try{const signal=AbortSignal.timeout(22000);let r=await fetcher(url,{method:'POST',redirect:'manual',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,issuedAt,nonce,payload,signature})});if([301,302,303].includes(r.status)){const u=new URL(r.headers.get('location')||'');if(u.protocol!=='https:'||u.hostname!=='script.googleusercontent.com'||u.port||u.username||u.password)throw Error();r=await fetcher(u.href,{method:'GET',redirect:'error',signal})}if(!r.ok)throw Error();const d=await read(r.body,20000);if(d?.nonce!==nonce||d.mode!==mode)throw Error();if(d.ok===false){const k=['RATE_LIMIT','CONFLICT','BAD_REQUEST'].includes(d.code)?d.code:'UNAVAILABLE';return response({ok:false,code:k},k==='RATE_LIMIT'?429:k==='CONFLICT'?409:k==='BAD_REQUEST'?400:503)}if(d.ok!==true||!/^VE-C\d{5,8}$/.test(d.receipt||''))throw Error();return response({ok:true,reference:d.receipt,requestKey:p.key})}catch{return response({ok:false,code:'UNAVAILABLE'},502)}
}}
export default createPublicHandler();

