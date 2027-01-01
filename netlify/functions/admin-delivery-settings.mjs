import {withGithubRenewal} from './lib/github-renewal.mjs';
import {approvedTestWorkspace} from './lib/test-workspace.mjs';
import {jsonResponse, validAdminSession, readGithubSession, sameOrigin, REPO_OWNER} from './lib/session.mjs';
import {validateDraft} from '../../delivery-model.mjs';
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
function normalizePublic(v,allowActive=false){const doc=validateDraft(v);if(doc.enabled&&!allowActive)throw Error('Use the explicit activation action.');return doc;}
import {createHash} from 'node:crypto';
const SITE='https://leafy-panda-558fad.netlify.app';
const ROOT='https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises';
const PATH='data/delivery-settings.json',FILE=ROOT+'/contents/'+PATH;
export const config={path:'/api/admin-delivery-settings',method:['POST'],rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
const respond=(body,status=200)=>jsonResponse(body,status,{'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
const fail=(status,code,error)=>respond({ok:false,code,error},status);
async function bounded(stream,limit){
 if(!stream)throw Error();const r=stream.getReader(),d=new TextDecoder('utf-8',{fatal:true});let n=0,s='';
 try{while(true){const v=await r.read();if(v.done)break;n+=v.value.byteLength;if(n>limit){await r.cancel();throw Error();}s+=d.decode(v.value,{stream:true});}return JSON.parse(s+d.decode());}finally{r.releaseLock();}
}
// Reject the known TEST fixture if accidentally imported into the production draft.
const normalizedName=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
function productionDocument(doc){
 if(doc.villages.some(v=>v.pin==='123456'||['fictional test village','fictional village','काल्पनिक गाँव'].includes(normalizedName(v.nameEn))||['fictional test village','fictional village','काल्पनिक गाँव'].includes(normalizedName(v.nameHi))))throw Error('Remove TEST fixture first.');
 return doc;
}
function validateRequest(p,test){
 if(exact(p,['action'])&&p.action==='load')return p;
 if(exact(p,['action','commit'])&&p.action==='snapshot'&&validSha(p.commit))return p;
 if(exact(p,['action','baseSha','document','confirm'])&&p.action==='publish'&&p.confirm===true&&validSha(p.baseSha))return {...p,document:test?normalizePublic(p.document):productionDocument(normalizePublic(p.document))};
 if(exact(p,['action','baseSha','document','confirm'])&&p.action==='activate'&&p.confirm===(test?true:'PUBLISH LIVE RATES')&&validSha(p.baseSha)){const document=normalizePublic(p.document,true);if(!document.enabled||!document.villages.some(v=>v.available))throw Error();return {...p,document:test?document:productionDocument(document)};}
 if(exact(p,['action','baseSha','confirm'])&&p.action==='deactivate'&&p.confirm===true&&validSha(p.baseSha))return p;
 throw Error();
}
function checkedFile(f){
 if(f?.path!==PATH||f.type!=='file'||!validSha(f.sha)||f.encoding!=='base64'||!Number.isInteger(f.size)||f.size<1||f.size>200000||typeof f.content!=='string'||f.content.length>300000)throw Error();
 const bytes=Buffer.from(f.content.replace(/\s/g,''),'base64');
 if(bytes.length!==f.size||createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==f.sha)throw Error();
 return {sha:f.sha,document:normalizePublic(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),true)};
}
export function createHandler({env=process.env,fetcher=fetch,verify=validAdminSession,github=readGithubSession}={}){return async (req,context)=>{
 if(req.method!=='POST')return fail(405,'METHOD','Use POST.');
 const origin=new URL(req.url).origin;
 // Use Netlify's server-provided deployment metadata, not a build-time environment variable.
 const deployContext=context?.deploy?.context;
 const prod=origin===SITE&&deployContext==='production';
 const test=approvedTestWorkspace(origin,context,env);
 if(!prod&&!test)return fail(403,'CONTEXT','This deployment is not approved for settings access.');
 if(!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||''))return fail(403,'ORIGIN','Request origin not allowed.');
 if(!await verify(req))return fail(401,'AUTH','Sign in to the admin panel again.');
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||req.headers.has('content-encoding'))return fail(415,'TYPE','Send JSON.');
 let p;try{p=validateRequest(await bounded(req.body,200000),test);}catch(e){if(e.message==='Remove TEST fixture first.')return fail(400,'TEST_FIXTURE','Remove the known TEST village/PIN before saving production settings.');return fail(400,'INVALID','Invalid or unconfirmed settings request.');}
 const mode=prod?'PRODUCTION':'TEST',branch=prod?'main':'ve-test-customer',activationAllowed=test||env.DELIVERY_PRODUCTION_ACTIVATION_ENABLED==='true';
 let token;
 if(prod){
   if(env.CONTROLS_PRODUCTION_ENABLED!=='true'||env.CONTROLS_TEST_TOKEN)return fail(503,'DISABLED','Production settings publishing is not enabled.');
   const session=await github(req);
   if(!session||session.login!==REPO_OWNER||!session.accessToken||(session.accessExpiresAt&&session.accessExpiresAt<=Date.now()+30000))return fail(401,'GITHUB_AUTH','Connect or reconnect the authorized GitHub account.');
   token=session.accessToken;
   if(p.action==='activate'&&!activationAllowed)return fail(403,'ACTIVATION_LOCKED','Production activation is locked. Enable the production-only activation setting after review.');
 }else{
   if(env.CONTROLS_PRODUCTION_ENABLED==='true'||!/^github_pat_[A-Za-z0-9_]{30,250}$/.test(env.CONTROLS_TEST_TOKEN||''))return fail(503,'DISABLED','TEST settings credential is not configured.');
   token=env.CONTROLS_TEST_TOKEN;
 }
 const options={headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',cache:'no-store'};
 async function api(url,body){
   const r=await fetcher(url,{...options,signal:AbortSignal.timeout(10000),...(body?{method:'PUT',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(body)}:{method:'GET'})});
   if(!r.ok){const e=Error();e.status=r.status;throw e;}
   return bounded(r.body,500000);
 }
 const read=async ref=>checkedFile(await api(FILE+'?ref='+encodeURIComponent(ref)));
 async function history(){
   const data=await api(ROOT+'/commits?'+new URLSearchParams({sha:branch,path:PATH,per_page:'10'}));
   if(!Array.isArray(data)||data.length>10||data.some(c=>!validSha(c?.sha)||!Number.isFinite(Date.parse(c?.commit?.committer?.date))))throw Error();
   return data.map(c=>({commit:c.sha,at:new Date(c.commit.committer.date).toISOString(),label:'Delivery version '+c.sha.slice(0,7)}));
 }
 try{
   if(p.action==='snapshot'){
     if(!(await history()).some(h=>h.commit===p.commit))return fail(400,'VERSION','Version no longer in recent settings history.');
     return respond({ok:true,mode,activationAllowed,...await read(p.commit)});
   }
   const current=await read(branch);
   if(p.action==='load')return respond({ok:true,mode,activationAllowed,...current,history:await history()});
   if(current.sha!==p.baseSha)return fail(409,'STALE','Settings changed elsewhere. Reload and review before publishing.');
   if(p.action==='publish'&&current.document.enabled)return fail(409,'ACTIVE','Disable pricing first or use the explicit active update action.');
   const document=p.action==='deactivate'?{...current.document,enabled:false}:p.document;
   // The first production activation must exactly match the previously saved inactive configuration.
   // An active update is still explicit and requires the typed confirmation and current SHA.
   if(prod&&p.action==='activate'&&!current.document.enabled&&JSON.stringify({...document,enabled:false})!==JSON.stringify(current.document))return fail(409,'SAVE_FIRST','Save and review the inactive production settings before activation.');
   if(JSON.stringify(current.document)===JSON.stringify(document))return respond({ok:true,mode,activationAllowed,...current,unchanged:true});
   const raw=JSON.stringify(document,null,2)+'\n',content=Buffer.from(raw).toString('base64');
   const saved=await api(FILE,{branch,sha:current.sha,content,message:(p.action==='activate'?'Activate/update '+mode+' delivery pricing':p.action==='deactivate'?'Deactivate '+mode+' delivery pricing':'Save inactive delivery settings ('+mode+')')});
   const expected=createHash('sha1').update('blob '+Buffer.byteLength(raw)+'\0').update(raw).digest('hex');
   if(saved.content?.path!==PATH||saved.content.sha!==expected||!validSha(saved.commit?.sha))throw Error();
   return respond({ok:true,mode,activationAllowed,sha:expected,commit:saved.commit.sha,document});
 }catch(e){
   if(e.status===409||e.status===422)return fail(409,'STALE','GitHub rejected or conflicted with the update. Reload before retrying.');
   if(e.status===401||e.status===403)return fail(403,'GITHUB_AUTH','GitHub did not authorize settings access. Check the connection.');
   return fail(502,'UNCONFIRMED','Settings access was not confirmed. Reload before retrying.');
 }
};}
export default withGithubRenewal(createHandler());
