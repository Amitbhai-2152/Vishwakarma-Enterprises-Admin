import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac,createCipheriv,randomBytes,generateKeyPairSync,createHash,verify as verifySig} from 'node:crypto';
import vm from 'node:vm';
import {createCampaignWorker} from './worker-five-daily-release.mjs';
import {createWorker as createEnrollment} from '../cloudflare-customer-enrollment/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../cloudflare-customer-enrollment/schema.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('migration-001-batched-campaigns.sql',import.meta.url),'utf8'));
const normalize=v=>v instanceof ArrayBuffer?Buffer.from(v):v;
function stmt(sql,args=[]){return {bind(...a){return stmt(sql,a.map(normalize));},async first(){return db.prepare(sql).get(...args)??null;},async all(){return {success:true,results:db.prepare(sql).all(...args)};},runSync(){if(/\bRETURNING approval_hash\b/i.test(sql)){const results=db.prepare(sql).all(...args);return {success:true,results,meta:{changes:0}};}return {success:true,meta:{changes:db.prepare(sql).run(...args).changes}};},async run(){return this.runSync();}};}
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
const approve=(a,offset=0)=>({action:'send',...draft,approval:a.approval,confirm:a.confirm,offset});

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

assert.equal((await call(status,{noCookie:true})).code,'OWNER');
sessionCookie=await signIn();
for(let id=1;id<=24;id++)normal(id);
assert.equal((await call(status)).sendEnabled,false);
db.exec("UPDATE customer_campaign_control SET enabled=1");
let p=await call(prepare);assert.equal(p.count,24);assert.equal(p.confirm,'SEND FIREBASE 24');
assert.equal((await call({...approve(p),offset:10})).code,'APPROVAL_INVALID');
assert.equal((await call({...approve(p),confirm:'SEND FIREBASE 23'})).code,'APPROVAL_INVALID');
assert.equal((await call(approve(p),{env:{...env,FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED:'false'}})).code,'CAMPAIGNS_DISABLED');
normal(25);assert.equal((await call(approve(p))).code,'AUDIENCE_CHANGED');assert.equal(sends.length,0);
db.prepare("DELETE FROM customer_devices WHERE device_key=?").run((25).toString(16).padStart(64,'0'));
afterOAuth=()=>normal(25);assert.equal((await call(approve(p))).code,'CLAIM_UNAVAILABLE');assert.equal(sends.length,0);
db.prepare("DELETE FROM customer_devices WHERE device_key=?").run((25).toString(16).padStart(64,'0'));
let r=await call(approve(p));assert.equal(r.nextOffset,10);assert.equal(r.accepted,10);assert.equal(r.complete,false);
assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');
assert.equal((await call(approve(p,20))).code,'APPROVAL_INVALID');
normal(25);revoke((15).toString(16).padStart(64,'0'));
let both=await Promise.all([call(approve(p,10)),call(approve(p,10))]);assert.equal(both.filter(x=>x.ok).length,1);assert.equal(both.filter(x=>!x.ok).length,1);assert.equal(sends.length,19);
r=await call(approve(p,20));assert.equal(r.complete,true);assert.equal(r.nextOffset,24);assert.equal(r.accepted,23);assert.equal(r.skipped,1);assert.equal(r.uncertain,0);
assert.equal(new Set(sends.map(x=>x.fid)).size,23);assert(!sends.some(x=>x.fid==='fake-campaign-fid-25'||x.fid==='fake-campaign-fid-15'));
assert.equal(db.prepare("SELECT snapshot FROM customer_campaign_batch_runs").get().snapshot,'[]');
assert.equal((await call(approve(p,20))).code,'APPROVAL_INVALID');
let s=await call(status);assert.equal(s.dailyUsed,false);assert.equal(s.dailyCount,1);assert.equal(s.dailyRemaining,4);assert.equal(s.dailyLimit,5);assert.equal(s.history[0].accepted,23);assert.equal(s.history[0].count,24);
// Existing successful run consumes one slot, despite its duplicate legacy lock.
async function nextPrepare(){now+=15001;const p=await call(prepare);assert.equal(p.ok,true,JSON.stringify(p));return p;}
async function finishCampaign(p){for(let off=0;off<p.count;off+=10){const r=await call(approve(p,off));assert.equal(r.ok,true,JSON.stringify(r));}}
for(let i=0;i<3;i++)await finishCampaign(await nextPrepare());
assert.equal((await call(status)).dailyRemaining,1);
const a5=await nextPrepare(),a6=await nextPrepare(),beforeRace=sends.length;
const competing=await Promise.all([call(approve(a5)),call(approve(a6))]);
assert.equal(competing.filter(r=>r.ok).length,1);assert.equal(competing.filter(r=>r.code==='CLAIM_UNAVAILABLE').length,1);assert.equal(sends.length-beforeRace,10);
const winner=competing[0].ok?a5:a6;for(let off=10;off<winner.count;off+=10)assert.equal((await call(approve(winner,off))).ok,true);
s=await call(status);assert.equal(s.dailyCount,5);assert.equal(s.dailyRemaining,0);assert.equal(s.dailyUsed,true);assert.equal(s.canPrepare,false);assert.equal((await call(prepare)).code,'DAILY_CAP');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM customer_campaign_daily_claims").get().n,1);
// Test-only fixture reset for a full 500-device campaign. No network.
db.exec("DELETE FROM customer_devices; DELETE FROM customer_campaign_batch_runs; DELETE FROM customer_campaign_daily_claims;");
now+=86400000;sessionCookie=await signIn();sends=[];for(let id=1;id<=500;id++)normal(id);
s=await call(status);assert.equal(s.counts.eligible,500);assert.equal(s.canPrepare,true);
p=await call(prepare);assert.equal(p.count,500);for(let offset=0;offset<500;offset+=10){const before=sends.length;r=await call(approve(p,offset));assert.equal(r.nextOffset,offset+10);assert.equal(sends.length-before,10);assert.equal(r.accepted,offset+10);}
assert.equal(r.complete,true);assert.equal(sends.length,500);assert.equal(new Set(sends.map(x=>x.fid)).size,500);
assert.equal(db.prepare("SELECT snapshot FROM customer_campaign_batch_runs").get().snapshot,'[]');
// Interrupted/incomplete batch consumes a slot; a legacy-only lock also consumes one.
db.exec("DELETE FROM customer_devices; DELETE FROM customer_campaign_batch_runs; DELETE FROM customer_campaign_daily_claims;");
now+=86400000;sessionCookie=await signIn();sends=[];for(let id=1;id<=12;id++)normal(id);
p=await call(prepare);mode='uncertain';r=await call(approve(p));assert.equal(r.uncertain,10);assert.equal(r.complete,false);assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');
db.exec("UPDATE customer_campaign_control SET enabled=0");assert.equal((await call(approve(p,10))).code,'CAMPAIGNS_DISABLED');assert.equal(sends.length,10);
db.exec("UPDATE customer_campaign_control SET enabled=1");assert.equal((await call(status)).dailyCount,1);assert.equal((await call(status)).dailyRemaining,4);
// Legacy-only day lock, e.g. pre-batch version or ambiguous first claim, is counted.
now+=86400000;sessionCookie=await signIn();mode='accepted';sends=[];
db.prepare("INSERT INTO customer_campaign_daily_claims(day_bucket,approval_hash,claimed_at_ms) VALUES(?,?,?)").run(Math.floor(now/86400000),'a'.repeat(64),now);
s=await call(status);assert.equal(s.dailyCount,1);assert.equal(s.dailyRemaining,4);
for(let i=0;i<4;i++)await finishCampaign(await nextPrepare());
s=await call(status);assert.equal(s.dailyCount,5);assert.equal(s.dailyUsed,true);assert.equal((await call(prepare)).code,'DAILY_CAP');
now+=86400000;sessionCookie=await signIn();s=await call(status);assert.equal(s.dailyCount,0);assert.equal(s.dailyRemaining,5);
console.log('PASS: five UTC daily campaigns, prior and legacy claims counted, concurrent final-slot race, sixth blocked, next-day reset, 500-device batching, consent race, duplicate prevention, pause and interrupted history.');
