import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac,createCipheriv,randomBytes,generateKeyPairSync,createHash,verify as verifySig} from 'node:crypto';
import vm from 'node:vm';
import live,{createCampaignWorker} from './worker.mjs';
import loginRelease from './worker-owner-login.mjs';
import ownerTestRelease from './worker-owner-test.mjs';
import {createWorker as createEnrollment} from '../cloudflare-customer-enrollment/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../cloudflare-customer-enrollment/schema.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
const normalize=v=>v instanceof ArrayBuffer?Buffer.from(v):v;
function stmt(sql,args=[]){return {bind(...a){return stmt(sql,a.map(normalize));},async first(){return db.prepare(sql).get(...args)??null;},async all(){return {success:true,results:db.prepare(sql).all(...args)};},runSync(){return {success:true,meta:{changes:db.prepare(sql).run(...args).changes}};},async run(){return this.runSync();}};}
const d1={prepare:stmt,async batch(list){db.exec('BEGIN');try{const r=list.map(x=>x.runSync());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
const host='https://ve-fcm-customer-admin.navodaya2152.workers.dev',url=host+'/api/campaigns',shop='https://vishwakarma-enterprises.navodaya2152.workers.dev/';
const client='mockGitHubClientId1234',oauthSecret='mockGitHubOAuthSecretNeverReal123456',sessionKey='ab'.repeat(32),storage='11'.repeat(32),project='ve-push-pilot-2152',sender='customer-fcm-campaign-sender@'+project+'.iam.gserviceaccount.com';
const callbackURL=host+'/auth/callback',stateName='__Host-ve-fcm-oauth',sessionName='__Host-ve-fcm-session';
let sessionCookie=null,githubExchanges=0,githubProfiles=0,githubMode='owner';const pendingCodes=new Map(),usedCodes=new Set();let codeIndex=0;
let now=1798590000000,ready=true,mode='accepted',oauthCalls=0,sends=[],afterOAuth=null,afterSend=null;
const kp=generateKeyPairSync('rsa',{modulusLength:2048});
const credential=JSON.stringify({type:'service_account',project_id:project,client_email:sender,private_key:kp.privateKey.export({type:'pkcs8',format:'pem'})});
const enrollment=createEnrollment({releaseApproved:true,clock:()=>now,fetcher:async()=>assert.fail('No enrollment provider calls')});
const env={CUSTOMER_ENROLLMENT_DB:d1,FCM_CUSTOMER_CAMPAIGN_ADMIN_ENABLED:'true',FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED:'true',FCM_CUSTOMER_GITHUB_CLIENT_ID:client,FCM_CUSTOMER_GITHUB_CLIENT_SECRET:oauthSecret,FCM_CUSTOMER_ADMIN_SESSION_KEY:sessionKey,FCM_CUSTOMER_STORAGE_KEY:storage,FCM_CUSTOMER_CAMPAIGN_SERVICE_ACCOUNT_JSON:credential,CUSTOMER_ENROLLMENT_SERVICE:{fetch:req=>enrollment.fetch(req,{CUSTOMER_ENROLLMENT_DB:d1,FCM_CUSTOMER_API_ENABLED:ready?'true':'false',FCM_CUSTOMER_STORAGE_KEY:storage,FCM_CUSTOMER_TURNSTILE_SECRET:'mock-captcha-secret-long'})}};
const fetcher=async(u,o)=>{
 assert.equal(o.redirect,'error');
 if(u==='https://github.com/login/oauth/access_token'){
  githubExchanges++;assert.equal(o.method,'POST');const params=new URLSearchParams(o.body),code=params.get('code');
  if(usedCodes.has(code)||!pendingCodes.has(code))return Response.json({error:'bad_verification_code'});
  usedCodes.add(code);assert.equal(params.get('client_id'),client);assert.equal(params.get('client_secret'),oauthSecret);assert.equal(params.get('redirect_uri'),callbackURL);assert(!params.has('flogin'));assert(!params.has('iss'));
  assert.equal(createHash('sha256').update(params.get('code_verifier')).digest('base64url'),pendingCodes.get(code));
  return Response.json({access_token:'mock-github-access-token-not-real',token_type:'bearer',scope:githubMode==='scope'?'repo':'',refresh_token:'mock-refresh-token-never-retained'});
 }
 if(u==='https://api.github.com/user'){githubProfiles++;assert.equal(o.headers.Authorization,'Bearer mock-github-access-token-not-real');
  return Response.json({id:githubMode==='wrong'?123:217868949,login:githubMode==='renamed'?'wrong-login':'Amitbhai-2152',type:'User'},{headers:{'X-OAuth-Scopes':githubMode==='header-scope'?'repo':''}});
 }
 if(u==='https://oauth2.googleapis.com/token'){
  oauthCalls++;const [h,b,s]=new URLSearchParams(o.body).get('assertion').split('.'),claims=JSON.parse(Buffer.from(b,'base64url'));
  assert.equal(claims.iss,sender);assert.equal(claims.scope,'https://www.googleapis.com/auth/firebase.messaging');assert(verifySig('RSA-SHA256',Buffer.from(h+'.'+b),kp.publicKey,Buffer.from(s,'base64url')));
  if(afterOAuth){const fn=afterOAuth;afterOAuth=null;fn();}
  return Response.json({access_token:'mock-access-token',token_type:'Bearer'});
 }
 assert.equal(u,'https://fcm.googleapis.com/v1/projects/'+project+'/messages:send');assert.equal(o.headers.Authorization,'Bearer mock-access-token');
 const p=JSON.parse(o.body);assert.deepEqual(Object.keys(p),['message']);assert.deepEqual(Object.keys(p.message).sort(),['fid','notification','webpush']);assert.equal(p.message.webpush.fcm_options.link,shop);assert.equal(p.message.webpush.headers.TTL,'300');assert.match(p.message.fid,/^fake-campaign-fid-/);
 sends.push(p.message);if(afterSend){const fn=afterSend;afterSend=null;fn();}
 return mode==='uncertain'?new Response('',{status:503}):Response.json({name:'projects/'+project+'/messages/mock'});
};
const worker=createCampaignWorker({releaseApproved:true,sendApproved:true,clock:()=>now,fetcher});
const readOnly=createCampaignWorker({releaseApproved:true,sendApproved:false,clock:()=>now,fetcher});
const req=(p,opts={})=>new Request(opts.url??url,{method:opts.method??'POST',headers:{Origin:opts.origin??host,'Sec-Fetch-Site':opts.site??'same-origin','Content-Type':'application/json',...((opts.noCookie?null:opts.cookie??sessionCookie)?{Cookie:opts.cookie??sessionCookie}:{})},body:(opts.method??'POST')==='POST'?JSON.stringify(p):undefined});
async function call(p,opts={}){
 const r=await (opts.worker??worker).fetch(req(p,opts),opts.env??env,opts.ctx??{});assert.equal(r.headers.get('cache-control'),'no-store, private');
 const x=await r.json(),serialized=JSON.stringify(x);for(const secret of [storage,credential,oauthSecret,sessionKey,'fake-campaign-fid-','mock-access-token','mock-github-access-token-not-real','mock-refresh-token-never-retained'])assert(!serialized.includes(secret));
 return {http:r.status,...x};
}
const hash=(label,s)=>createHmac('sha256',Buffer.from(storage,'hex')).update('ve-customer-fcm-v1:'+label).digest();
const normal=(id,state='verified',expired=false)=>{
 const device_key=id.toString(16).padStart(64,'0'),fid='fake-campaign-fid-'+id,created=now-(expired?32:1)*86400000,consented=created+1000,verified=consented+1000,expiry=expired?now-1:now+20*86400000;
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',hash('encryption'),iv);c.setAAD(Buffer.from('ve-customer-fcm-v1:'+device_key));const ct=Buffer.concat([c.update(fid),c.final(),c.getAuthTag()]);const fingerprint=createHmac('sha256',hash('fid')).update(fid).digest('hex');
 if(state==='revoked'||state==='reserved'){db.prepare('INSERT INTO customer_devices(device_key,state,revision,created_at_ms,updated_at_ms,expires_at_ms) VALUES(?,?,?,?,?,?)').run(device_key,state,1,created,created,expiry);return device_key;}
 db.prepare('INSERT INTO customer_devices(device_key,state,revision,consent_version,consented_at_ms,fid_fingerprint,fid_iv,fid_ciphertext,challenge_requested_at_ms,verified_at_ms,created_at_ms,updated_at_ms,expires_at_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(device_key,state,state==='verified'?3:2,'shop-offers-fcm-v1',consented,fingerprint,iv,ct,state==='verified'?consented:null,state==='verified'?verified:null,created,state==='verified'?verified:consented,expiry);return device_key;
};
const revoke=id=>db.prepare("UPDATE customer_devices SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,challenge_hash=NULL,challenge_requested_at_ms=NULL,challenge_expires_at_ms=NULL,verified_at_ms=NULL,updated_at_ms=?,expires_at_ms=? WHERE device_key=?").run(now,now+30*86400000,id);
const status={action:'status'},draft={title:'New stock',body:'New pipe fittings are available.'},prepare={action:'prepare',...draft};
const approve=a=>({action:'send',...draft,approval:a.approval,confirm:a.confirm});

const requestFor=(path,opts={})=>req(null,{url:host+path,...opts});
async function start(){
 const r=await worker.fetch(requestFor('/auth/login',{method:'POST',noCookie:true}),env,{});
 assert.equal(r.status,303);const url=new URL(r.headers.get('location'));assert.equal(url.origin,'https://github.com');assert.equal(url.pathname,'/login/oauth/authorize');assert.equal(url.searchParams.get('scope'),'');assert.equal(url.searchParams.get('client_id'),client);assert.equal(url.searchParams.get('redirect_uri'),callbackURL);assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(url.searchParams.get('allow_signup'),'false');assert.match(url.searchParams.get('code_challenge'),/^[A-Za-z0-9_-]{43}$/);
 const state=url.searchParams.get('state');assert.match(state,/^[a-f0-9]{64}$/);
 const set=r.headers.getSetCookie().find(s=>s.startsWith(stateName+'='));assert(set.includes('Secure')&&set.includes('HttpOnly')&&set.includes('SameSite=Lax')&&set.includes('Path=/'));const cookie=set.split(';')[0];
 const code='mock-code-'+(++codeIndex);pendingCodes.set(code,url.searchParams.get('code_challenge'));return {state,code,cookie};
}
async function finish(flow,over={}){
 const url=new URL(callbackURL);url.search=new URLSearchParams({state:over.state??flow.state,code:flow.code}).toString();
 if(!over.noIssuer)url.searchParams.append('iss',over.issuer??'https://github.com/login/oauth');if(over.duplicateIssuer)url.searchParams.append('iss','https://github.com/login/oauth');
 if(Object.hasOwn(over,'flogin'))url.searchParams.append('flogin',over.flogin);if(over.duplicateFlogin)url.searchParams.append('flogin','duplicate');if(over.extra)url.searchParams.append('extra','1');
 return worker.fetch(req(null,{url:url.toString(),method:'GET',cookie:flow.cookie}),env,{});
}
async function signIn(){
 const r=await finish(await start());assert.equal(r.status,303);assert.equal(r.headers.get('location'),host+'/');
 const cookies=r.headers.getSetCookie(),set=cookies.find(s=>s.startsWith(sessionName+'='));assert(set.includes('Secure')&&set.includes('HttpOnly')&&set.includes('SameSite=Lax')&&set.includes('Max-Age=900'));
 assert(cookies.some(x=>x.startsWith(stateName+'=;')&&x.includes('Max-Age=0')));assert(!set.includes('mock-github-access-token-not-real'));return set.split(';')[0];
}
assert.equal((await call(status,{worker:live})).code,'ADMIN_DISABLED');
const canonicalSource=readFileSync(new URL('worker.mjs',import.meta.url),'utf8');
assert.equal(readFileSync(new URL('worker-owner-login.mjs',import.meta.url),'utf8'),canonicalSource.replace('export default createCampaignWorker();','// Owner-login-only review build: no campaign dispatch and no scheduled maintenance.\nexport default {fetch:createCampaignWorker({releaseApproved:true,sendApproved:false}).fetch};'));
assert.equal(typeof loginRelease.scheduled,'undefined');
assert.equal((await call(status,{worker:loginRelease,env:{...env,FCM_CUSTOMER_CAMPAIGN_ADMIN_ENABLED:'false'}})).code,'ADMIN_DISABLED');
assert.equal((await call(status,{worker:loginRelease,noCookie:true})).code,'OWNER');
const loginReleasePage=await loginRelease.fetch(requestFor('/',{method:'GET',noCookie:true}),env,{});assert.equal(loginReleasePage.status,200);assert.match(await loginReleasePage.text(),/Sign in with GitHub/);
assert.equal(loginReleasePage.headers.get('referrer-policy'),'same-origin');
const decorated=await loginRelease.fetch(requestFor('/?utm_source=chatgpt.com',{method:'GET',noCookie:true}),env,{});assert.equal(decorated.status,303);assert.equal(decorated.headers.get('location'),host+'/');assert.equal(decorated.headers.get('referrer-policy'),'no-referrer');
for(const path of ['/?utm_source=chatgpt.com&x=1','/?x=1','/auth/login?utm_source=chatgpt.com'])assert.equal((await loginRelease.fetch(requestFor(path,{method:'GET',noCookie:true}),env,{})).status,403);
assert.equal((await loginRelease.fetch(requestFor('/auth/login',{method:'POST',origin:'null',noCookie:true}),env,{})).status,403);
assert.equal((await loginRelease.fetch(requestFor('/auth/login',{method:'POST',origin:'https://wrong.invalid',site:'cross-site',noCookie:true}),env,{})).status,403);

const loginReleaseRedirect=await loginRelease.fetch(requestFor('/auth/login',{method:'POST',noCookie:true}),env,{});assert.equal(loginReleaseRedirect.status,303);assert.equal(loginReleaseRedirect.headers.get('referrer-policy'),'no-referrer');assert.equal(new URL(loginReleaseRedirect.headers.get('location')).origin,'https://github.com');

assert.equal((await call(status,{noCookie:true,ctx:{access:{aud:'forged',getIdentity:async()=>({email:'owner'})}}})).code,'OWNER');
assert.equal((await call(status,{env:{...env,FCM_CUSTOMER_ADMIN_SESSION_KEY:storage}})).code,'AUTH_CONFIG');
const loginPage=await worker.fetch(requestFor('/',{method:'GET',noCookie:true}),env,{});assert.equal(loginPage.status,200);assert.match(await loginPage.text(),/Sign in with GitHub/);
assert.equal((await worker.fetch(requestFor('/auth/login',{method:'POST',origin:'https://wrong.invalid',site:'cross-site',noCookie:true}),env,{})).status,403);
async function denied(response,code){assert.equal(response.status,403);assert.deepEqual(await response.json(),{ok:false,code});assert(response.headers.getSetCookie().some(c=>c.startsWith(stateName+'=;')));assert(!response.headers.getSetCookie().some(c=>c.startsWith(sessionName+'=')));}
let flow=await start(),bad=await finish(flow,{state:'0'.repeat(64)});await denied(bad,'AUTH_STATE_MISMATCH');assert.equal(githubExchanges,0);
await denied(await worker.fetch(requestFor('/auth/callback',{method:'GET',noCookie:true}),env,{}),'AUTH_SESSION_INVALID');
flow=await start();await denied(await worker.fetch(requestFor('/auth/callback?code=mock-code-123&state='+flow.state+'&extra=1',{method:'GET',cookie:flow.cookie}),env,{}),'AUTH_CALLBACK_INVALID');assert.equal(githubExchanges,0);
flow=await start();githubMode='scope';bad=await finish(flow);await denied(bad,'AUTH_SCOPE_REJECTED');assert.equal(githubProfiles,0);
githubMode='wrong';bad=await finish(await start());await denied(bad,'AUTH_OWNER_REJECTED');
githubMode='renamed';bad=await finish(await start());await denied(bad,'AUTH_OWNER_REJECTED');
githubMode='header-scope';bad=await finish(await start());await denied(bad,'AUTH_SCOPE_REJECTED');
githubMode='owner';flow=await start();const ok=await finish(flow,{flogin:'untrusted-display-metadata'});assert.equal(ok.status,303);bad=await finish(flow);await denied(bad,'AUTH_TOKEN_REJECTED'); // GitHub one-time code replay.
const priorExchanges=githubExchanges;
await denied(await finish(await start(),{noIssuer:true}),'AUTH_ISSUER_REJECTED');
await denied(await finish(await start(),{issuer:'https://github.com'}),'AUTH_ISSUER_REJECTED');
await denied(await finish(await start(),{issuer:'https://github.com/login/oauth/'}),'AUTH_ISSUER_REJECTED');
await denied(await finish(await start(),{issuer:'https://other.invalid/login/oauth'}),'AUTH_ISSUER_REJECTED');
await denied(await finish(await start(),{duplicateIssuer:true}),'AUTH_ISSUER_REJECTED');
assert.equal(githubExchanges,priorExchanges);

await denied(await finish(await start(),{flogin:'x',duplicateFlogin:true}),'AUTH_CALLBACK_INVALID');
await denied(await finish(await start(),{flogin:'x',extra:true}),'AUTH_CALLBACK_INVALID');
await denied(await finish(await start(),{flogin:'x'.repeat(257)}),'AUTH_CALLBACK_INVALID');
await denied(await finish(await start(),{flogin:'x',state:'0'.repeat(64)}),'AUTH_STATE_MISMATCH');
assert.equal(githubExchanges,priorExchanges);
githubMode='wrong';await denied(await finish(await start(),{flogin:'Amitbhai-2152'}),'AUTH_OWNER_REJECTED');
githubMode='scope';await denied(await finish(await start(),{flogin:'Amitbhai-2152'}),'AUTH_SCOPE_REJECTED');
githubMode='owner';
sessionCookie=await signIn();
const stale=sessionCookie;now+=900001;assert.equal((await call(status,{cookie:stale})).code,'OWNER');
sessionCookie=await signIn();
const tamper=sessionCookie.slice(0,-1)+(sessionCookie.endsWith('a')?'b':'a');assert.equal((await call(status,{cookie:tamper})).code,'OWNER');
assert.equal((await call(status,{env:{...env,FCM_CUSTOMER_ADMIN_SESSION_KEY:'dc'.repeat(32)}})).code,'OWNER');
assert.equal((await call(status,{origin:'https://wrong.invalid'})).code,'ORIGIN');assert.equal((await call(status,{site:'cross-site'})).code,'ORIGIN');assert.equal((await call(status,{url:url+'?x=1'})).code,'ORIGIN');
const page=await worker.fetch(req(null,{url:host+'/',method:'GET'}),env,{});assert.equal(page.status,200);assert.equal(page.headers.get('referrer-policy'),'same-origin');assert.match(await page.text(),/Firebase customer notifications/);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
const script=await worker.fetch(req(null,{url:host+'/console.js',method:'GET'}),env,{});new vm.Script(await script.text());
assert.equal((await worker.fetch(requestFor('/auth/logout',{method:'POST',origin:'https://wrong.invalid',site:'cross-site'}),env,{})).status,403);
const logout=await worker.fetch(requestFor('/auth/logout',{method:'POST'}),env,{});assert.equal(logout.status,303);assert(logout.headers.getSetCookie().some(x=>x.startsWith(sessionName+'=;')&&x.includes('Max-Age=0')));
sessionCookie=await signIn();
// Isolated owner-test path in the same ephemeral DB before general regression data.
assert.equal(readFileSync(new URL('worker-owner-test.mjs',import.meta.url),'utf8'),readFileSync(new URL('worker.mjs',import.meta.url),'utf8').replace('export default createCampaignWorker();','// Standalone owner-only one-device campaign acceptance; no public campaigns or scheduled maintenance.\nexport default {fetch:createCampaignWorker({releaseApproved:true,sendApproved:true,ownerAcceptance:true}).fetch};'));
assert.equal(typeof ownerTestRelease.scheduled,'undefined');
const ownerTest=createCampaignWorker({releaseApproved:true,sendApproved:true,ownerAcceptance:true,clock:()=>now,fetcher});
const ownerEnv={...env,FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED:'false',FCM_CUSTOMER_CAMPAIGN_OWNER_TEST_ENABLED:'true'};
const testDraft={title:'Vishwakarma Firebase Test',body:'Owner-only delivery verification.'},testPrepare={action:'prepare',...testDraft},testApprove=p=>({action:'send',...testDraft,approval:p.approval,confirm:p.confirm});
const oc=(p,e=ownerEnv)=>call(p,{worker:ownerTest,env:e});
assert.equal((await oc(testPrepare)).code,'CAMPAIGNS_DISABLED'); // empty DB
normal(90);
assert.equal((await oc(testPrepare,{...ownerEnv,FCM_CUSTOMER_CAMPAIGN_OWNER_TEST_ENABLED:'false'})).code,'CAMPAIGNS_DISABLED');
assert.equal((await oc(testPrepare,{...ownerEnv,FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED:'true'})).code,'CAMPAIGNS_DISABLED');
db.exec('UPDATE customer_campaign_control SET enabled=1');assert.equal((await oc(testPrepare)).code,'CAMPAIGNS_DISABLED');db.exec('UPDATE customer_campaign_control SET enabled=0');
normal(91,'revoked');assert.equal((await oc(testPrepare)).code,'CAMPAIGNS_DISABLED');db.prepare("DELETE FROM customer_devices WHERE state='revoked'").run();
assert.equal((await oc(prepare)).code,'OWNER_TEST_MESSAGE_ONLY');
const os=await oc(status);assert.equal(os.maxAudience,1);assert.equal(os.counts.eligible,1);
const ownerPage=await ownerTest.fetch(requestFor('/',{method:'GET'}),ownerEnv,{});const ownerHTML=await ownerPage.text();assert.match(ownerHTML,/OWNER TEST ONLY/);assert.match(ownerHTML,/value="Vishwakarma Firebase Test" readonly/);assert.match(ownerHTML,/readonly>Owner-only delivery verification\.<\/textarea>/);
const op=await oc(testPrepare);assert.equal(op.count,1);assert.equal(op.confirm,'SEND FIREBASE 1');
normal(92,'revoked');assert.equal((await oc(testApprove(op))).code,'CAMPAIGNS_DISABLED');db.prepare("DELETE FROM customer_devices WHERE state='revoked'").run();
afterOAuth=()=>normal(93,'revoked');assert.equal((await oc(testApprove(op))).code,'CLAIM_UNAVAILABLE');assert.equal(sends.length,0);db.prepare("DELETE FROM customer_devices WHERE state='revoked'").run();
const deliveredTest=await oc(testApprove(op));assert.deepEqual({accepted:deliveredTest.accepted,uncertain:deliveredTest.uncertain,skipped:deliveredTest.skipped},{accepted:1,uncertain:0,skipped:0});assert.equal(sends.length,1);assert.equal(sends[0].fid,'fake-campaign-fid-90');assert.deepEqual(sends[0].notification,testDraft);
assert.equal((await oc(testApprove(op))).code,'APPROVAL_INVALID');assert.equal((await oc(testPrepare)).code,'DAILY_CAP');assert.equal(sends.length,1);
db.exec('DELETE FROM customer_campaign_daily_claims; DELETE FROM customer_campaign_approvals; DELETE FROM customer_devices;');sends=[];oauthCalls=0;
const a=normal(1),b=normal(2),pending=normal(3,'pending_verification'),expired=normal(4,'verified',true),revoked=normal(5,'revoked');
let s=await call(status);assert.deepEqual(s.counts,{pending:1,verified:2,revoked:1,expired:1,eligible:0});assert.equal(s.sendEnabled,false);assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');
db.exec('UPDATE customer_campaign_control SET enabled=1');
assert.equal((await call(prepare,{worker:readOnly})).code,'CAMPAIGNS_DISABLED');
ready=false;assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');ready=true;
s=await call(status);assert.equal(s.counts.eligible,2);assert(s.canPrepare);
assert.equal((await call({...prepare,title:'https://example.invalid'})).code,'BAD_REQUEST');assert.equal((await call({...prepare,fid:'x'})).code,'BAD_REQUEST');
let p=await call(prepare);assert.equal(p.count,2);assert.equal(p.confirm,'SEND FIREBASE 2');assert.match(p.approval,/^[a-f0-9]{64}$/);assert(!JSON.stringify(db.prepare('SELECT * FROM customer_campaign_approvals').get()).includes(p.approval));
// Exercise the exact deployment artifact with a synthetic valid current-time session.
const issued=Date.now(),encoded=Buffer.from(JSON.stringify({client,iat:issued,exp:issued+900000,sid:'ab'.repeat(32),owner:217868949})).toString('base64url');
const releaseCookie=sessionName+'='+encoded+'.'+createHmac('sha256',Buffer.from(sessionKey,'hex')).update('ve-fcm-admin-auth-v1:session:'+encoded).digest('hex');
const countersBefore={oauthCalls,sends:sends.length};
const strictDB={prepare(sql){assert.match(sql,/^SELECT /i);return d1.prepare(sql);}};
const releaseEnv={...env,CUSTOMER_ENROLLMENT_DB:strictDB,FCM_CUSTOMER_CAMPAIGN_MAINTENANCE_ENABLED:'true',CUSTOMER_ENROLLMENT_SERVICE:{fetch(){assert.fail('No service binding calls in login-only release');}}};
const releaseStatus=await call(status,{worker:loginRelease,cookie:releaseCookie,env:releaseEnv});
assert.equal(releaseStatus.http,200);assert.equal(releaseStatus.sendEnabled,false);assert.equal(releaseStatus.canPrepare,false);assert.equal(releaseStatus.counts.eligible,0);
assert.equal((await call(prepare,{worker:loginRelease,cookie:releaseCookie,env:releaseEnv})).code,'CAMPAIGNS_DISABLED');
assert.equal((await call(approve(p),{worker:loginRelease,cookie:releaseCookie,env:releaseEnv})).code,'CAMPAIGNS_DISABLED');
assert.deepEqual({oauthCalls,sends:sends.length},countersBefore);
assert.equal((await call({...approve(p),body:'changed'})).code,'APPROVAL_INVALID');assert.equal((await call({...approve(p),confirm:'SEND FIREBASE 1'})).code,'APPROVAL_INVALID');
const otherSession=await signIn();assert.equal((await call(approve(p),{cookie:otherSession})).code,'APPROVAL_INVALID');
db.prepare('UPDATE customer_devices SET revision=revision+1 WHERE device_key=?').run(b);
assert.equal((await call(approve(p))).code,'AUDIENCE_CHANGED');assert.equal(oauthCalls,0);assert.equal(sends.length,0);
now+=16000;p=await call(prepare);assert.equal(p.count,2);afterOAuth=()=>revoke(b);
assert.equal((await call(approve(p))).code,'CLAIM_UNAVAILABLE');assert.equal(sends.length,0);
now+=16000;const c=normal(6);p=await call(prepare);assert.equal(p.count,2);afterSend=()=>revoke(c);
let result=await call(approve(p));assert.deepEqual({accepted:result.accepted,uncertain:result.uncertain,skipped:result.skipped},{accepted:1,uncertain:0,skipped:1});assert.equal(sends.length,1);assert.equal(sends[0].fid,'fake-campaign-fid-1');assert.deepEqual(sends[0].notification,draft);
assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');assert.equal(sends.length,1);now+=16000;assert.equal((await call(prepare)).code,'DAILY_CAP');
now+=86400000;sessionCookie=await signIn();p=await call(prepare);assert.equal(p.count,1);mode='uncertain';result=await call(approve(p));assert.equal(result.uncertain,1);assert.equal(result.accepted,0);assert.equal(sends.length,2);assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');assert.equal(sends.length,2);
s=await call(status);assert.equal(s.history.length,2);assert(s.history.every(x=>Object.keys(x).every(k=>['state','count','accepted','uncertain','skipped','at'].includes(k))));
now+=86400000;sessionCookie=await signIn();for(let i=10;i<20;i++)normal(i);s=await call(status);assert.equal(s.counts.eligible,11);assert.equal(s.canPrepare,false);assert.equal((await call(prepare)).code,'AUDIENCE_UNAVAILABLE');
assert.equal(sends.length,2);db.exec('UPDATE customer_campaign_control SET enabled=0');assert.equal((await call(status)).sendEnabled,false);assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');
const notificationHTML=readFileSync(new URL('../notifications.html',import.meta.url),'utf8');assert.ok(notificationHTML.includes('id="customerFirebaseConsole" href="https://ve-fcm-customer-admin.navodaya2152.workers.dev/"'));assert.match(notificationHTML,/id="composer"/);
console.log('PASS: GitHub OAuth owner gates, PKCE, signed cookies, no scopes, expiry, logout, exact consent/revision snapshot, owner assertion and draft approval, atomic daily claim, withdrawal race, bounded audience, no retry, fixed FID destination, aggregate history, disabled admin integration; no network.');

assert.equal(readFileSync(new URL('worker-customer-release.mjs',import.meta.url),'utf8'),readFileSync(new URL('worker.mjs',import.meta.url),'utf8').replace('export default createCampaignWorker();',"export default createCampaignWorker({releaseApproved:true,sendApproved:true});"));
