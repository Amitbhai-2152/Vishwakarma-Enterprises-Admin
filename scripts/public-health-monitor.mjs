import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {fetchPublicHomepage} from '../netlify/functions/lib/public-homepage.mjs';
const CUSTOMER='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const ADMIN='https://leafy-panda-558fad.netlify.app';
const RAW='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/data/products.json';
const html=(...markers)=>body=>markers.every(s=>body.includes(s))&&!body.includes('REVIEW ONLY — no real orders.');
const json=fn=>body=>{try{return fn(JSON.parse(body));}catch{return false;}};
const catalogue=json(v=>Array.isArray(v)&&v.every(p=>p&&typeof p==='object'&&!Array.isArray(p)&&typeof p.id==='string'&&p.id.trim())&&new Set(v.map(p=>p.id)).size===v.length);
const controls=json(v=>v&&typeof v==='object'&&[1,2].includes(v.schemaVersion)&&['inquire','disable','hide'].includes(v.mrpMode)&&(v.schemaVersion===1||['orders','delivery','pickup','offers','install','tracking','announcement'].every(k=>typeof v[k]==='boolean')));
const manifest=json(v=>v?.name==='Vishwakarma Enterprises'&&v.display==='standalone'&&Array.isArray(v.icons)&&v.icons.some(i=>i.sizes==='192x192')&&v.icons.some(i=>i.sizes==='512x512'));
export const checks=Object.freeze([
 {id:'home',name:'Customer homepage',url:CUSTOMER+'/',type:'html',validate:html('id="ve-home-refresh"','id="home-search"')},
 {id:'catalogue',name:'Catalogue page',url:CUSTOMER+'/products.html',type:'html',validate:html('id="searchInput"','id="products-grid"')},
 {id:'cart',name:'Parchi / checkout page',url:CUSTOMER+'/cart.html',type:'html',validate:html('id="paper"','id="actions"')},
 {id:'tracking',name:'My Orders page',url:CUSTOMER+'/track.html',type:'html',validate:html('id="saved-page"','id="saved-list"')},
 {id:'complaints',name:'Complaint page',url:CUSTOMER+'/complaint.html',type:'html',validate:html('id="formCard"','id="issue"')},
 {id:'manifest',name:'App manifest',url:CUSTOMER+'/manifest.json',type:'json',validate:manifest},
 {id:'products',name:'Public catalogue data',url:RAW,type:'json',validate:catalogue,max:6000000},
 {id:'controls',name:'Public store settings',url:CUSTOMER+'/data/catalogue-controls.json',type:'json',validate:controls},
 {id:'admin',name:'Admin login page',url:ADMIN+'/',type:'html',validate:html('id="loginForm"','id="password"')}
]);
async function bounded(r,max){
 const reader=r.body?.getReader();if(!reader)throw Error('BODY');const decoder=new TextDecoder('utf-8',{fatal:true});let n=0,s='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('SIZE');}s+=decoder.decode(value,{stream:true});}return s+decoder.decode();}
 finally{reader.releaseLock();}
}
const discard=async r=>{try{await r.body?.cancel();}catch{}};
async function probe(check,fetcher,clock){
 const start=clock();
 try{
  const opts={method:'GET',redirect:'error',cache:'no-store',headers:{Accept:check.type==='html'?'text/html':'application/json, application/manifest+json, text/plain'},signal:AbortSignal.timeout(10000)};
  const r=await (check.id==='home'?fetchPublicHomepage(fetcher,opts):fetcher(check.url,opts));
  if(!r.ok){await discard(r);return {status:'failure',reason:r.status===429?'RATE_LIMIT':'HTTP',ms:Math.max(0,clock()-start),retry:r.status>=500||r.status===429};}
  const type=r.headers.get('content-type')||'';
  if(check.type==='html'?!type.includes('text/html'):!(/application\/(?:json|manifest\+json)|text\/plain/.test(type))){await discard(r);return {status:'failure',reason:'CONTENT_TYPE',ms:Math.max(0,clock()-start),retry:false};}
  const body=await bounded(r,check.max||512000);
  return check.validate(body)?{status:'success',reason:'OK',ms:Math.max(0,clock()-start),retry:false}:{status:'failure',reason:'CONTENT',ms:Math.max(0,clock()-start),retry:false};
 }catch(e){return {status:'failure',reason:e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':e?.message==='SIZE'?'SIZE':e?.message==='UNEXPECTED_REDIRECT'?'REDIRECT':'NETWORK',ms:Math.max(0,clock()-start),retry:!['SIZE','BODY','UNEXPECTED_REDIRECT'].includes(e?.message)};}
}
export async function runMonitor({fetcher=fetch,clock=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const results=[];
 for(let i=0;i<checks.length;i+=3){
  const group=await Promise.all(checks.slice(i,i+3).map(async check=>{let r=await probe(check,fetcher,clock),attempts=1;if(r.retry){await pause(1500);r=await probe(check,fetcher,clock);attempts=2;}return {id:check.id,name:check.name,status:r.status,reason:r.reason,ms:r.ms,attempts};}));
  results.push(...group);
 }
 return results;
}
export function summary(rows){return ['## Public website monitoring','', 'Only public HTTP/content checks; no order, payment, complaint, notification or other private operation is submitted.','', '| Check | Result | Reason | Last attempt |','|---|---|---|---|',...rows.map(r=>'| '+r.name+' | '+(r.status==='success'?'PASS':'FAIL')+' | '+r.reason+' | '+r.ms+' ms · '+r.attempts+' attempt(s) |'),'','A failure is a diagnostic signal, not proof of a complete outage.'].join('\n');}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=await runMonitor(),output=summary(rows);console.log(output);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,output+'\n');
 if(rows.some(r=>r.status!=='success'))process.exitCode=1;
}
