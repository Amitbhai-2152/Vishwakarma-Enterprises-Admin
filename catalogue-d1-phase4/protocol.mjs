// Shared read-only protocol helpers. No network or embedded credentials.
export const MODE='ISOLATED_TEST_ONLY';
export const PATH='/internal/catalogue-review';
export const WORKER_ORIGIN='https://ve-catalogue-review.navodaya2152.workers.dev';
export const LIMIT=420000;
const enc=new TextEncoder();
export const bytes=s=>enc.encode(s);
export const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export async function sha(s){return hex(await crypto.subtle.digest('SHA-256',typeof s==='string'?bytes(s):s))}
export const secretOk=s=>typeof s==='string'&&s.length>=32&&s.length<=256;
export async function signature(secret,stamp,raw){
 const k=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,bytes('VE-CATALOGUE-REVIEW-v1\nPOST\n'+PATH+'\n'+stamp+'\n'+await sha(raw))));
}
export function sameHex(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==64||b.length!==64||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))return false;
 let n=0;for(let i=0;i<64;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;
}
export async function boundedText(req){
 const len=req.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>LIMIT))throw Error('SIZE');
 if(!req.body)throw Error('BODY');
 const r=req.body.getReader(),parts=[];let total=0;
 try{while(true){const {done,value}=await r.read();if(done)break;total+=value.byteLength;if(total>LIMIT){await r.cancel();throw Error('SIZE')}parts.push(value)}}
 finally{r.releaseLock()}
 const result=new Uint8Array(total);let i=0;for(const p of parts){result.set(p,i);i+=p.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(result);
}
export const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const fail=(status,code)=>reply({ok:false,code},status);
export function exact(o,keys){return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))}
export const validId=s=>typeof s==='string'&&/^P[0-9]{3,15}$/.test(s)&&Number.isSafeInteger(Number(s.slice(1)));
export const rev=n=>Number.isInteger(n)&&n>=0&&n<=5000;
export function parseRequest(raw){
 const p=JSON.parse(raw);if(!p||typeof p!=='object')throw Error('BAD_REQUEST');
 if(p.action==='list'&&exact(p,['action']))return p;
 if(p.action==='create'&&exact(p,['action','requestId','product','image'])&&typeof p.requestId==='string'&&/^[a-f0-9]{32}$/.test(p.requestId))return p;
 if(!validId(p.productId))throw Error('BAD_REQUEST');
 if(['view','history','image'].includes(p.action)&&exact(p,['action','productId']))return p;
 const common=['action','productId','expectedRevision','requestId'];
 if(!rev(p.expectedRevision)||typeof p.requestId!=='string'||!/^[a-f0-9]{32}$/.test(p.requestId))throw Error('BAD_REQUEST');
 if(p.action==='save'&&exact(p,[...common,'changes'])&&p.changes&&typeof p.changes==='object'&&!Array.isArray(p.changes)&&Object.keys(p.changes).length>0)return p;
 if(p.action==='replace-image'&&exact(p,[...common,'image']))return p;
 if(p.action==='hide'&&exact(p,common))return p;
 if(p.action==='restore'&&exact(p,[...common,'targetRevision'])&&rev(p.targetRevision)&&p.targetRevision<p.expectedRevision)return p;
 throw Error('BAD_REQUEST');
}
