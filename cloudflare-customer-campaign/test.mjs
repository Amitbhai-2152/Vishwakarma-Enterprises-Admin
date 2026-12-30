import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac,createCipheriv,randomBytes,generateKeyPairSync,verify as verifySig} from 'node:crypto';
import vm from 'node:vm';
import live,{createCampaignWorker} from './worker.mjs';
import {createWorker as createEnrollment} from '../cloudflare-customer-enrollment/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../cloudflare-customer-enrollment/schema.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
const normalize=v=>v instanceof ArrayBuffer?Buffer.from(v):v;
function stmt(sql,args=[]){return {bind(...a){return stmt(sql,a.map(normalize));},async first(){return db.prepare(sql).get(...args)??null;},async all(){return {success:true,results:db.prepare(sql).all(...args)};},runSync(){return {success:true,meta:{changes:db.prepare(sql).run(...args).changes}};},async run(){return this.runSync();}};}
const d1={prepare:stmt,async batch(list){db.exec('BEGIN');try{const r=list.map(x=>x.runSync());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
const host='https://ve-fcm-customer-admin.navodaya2152.workers.dev',url=host+'/api/campaigns',shop='https://vishwakarma-enterprises.navodaya2152.workers.dev/';
const email='mock-owner@example.invalid',aud='mock-access-audience-12345',jwt='mockheader123456789.mockpayload123456789.mocksignature123456789';
const ctx={access:{aud,getIdentity:async()=>({email})}},storage='11'.repeat(32),project='ve-push-pilot-2152',sender='customer-fcm-campaign-sender@'+project+'.iam.gserviceaccount.com';
let now=1798590000000,ready=true,mode='accepted',oauthCalls=0,sends=[],afterOAuth=null,afterSend=null;
const kp=generateKeyPairSync('rsa',{modulusLength:2048});
const credential=JSON.stringify({type:'service_account',project_id:project,client_email:sender,private_key:kp.privateKey.export({type:'pkcs8',format:'pem'})});
const enrollment=createEnrollment({releaseApproved:true,clock:()=>now,fetcher:async()=>assert.fail('No enrollment provider calls')});
const env={CUSTOMER_ENROLLMENT_DB:d1,FCM_CUSTOMER_CAMPAIGN_ADMIN_ENABLED:'true',FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED:'true',FCM_CUSTOMER_ACCESS_AUD:aud,FCM_CUSTOMER_OWNER_EMAIL:email,FCM_CUSTOMER_STORAGE_KEY:storage,FCM_CUSTOMER_CAMPAIGN_SERVICE_ACCOUNT_JSON:credential,CUSTOMER_ENROLLMENT_SERVICE:{fetch:req=>enrollment.fetch(req,{CUSTOMER_ENROLLMENT_DB:d1,FCM_CUSTOMER_API_ENABLED:ready?'true':'false',FCM_CUSTOMER_STORAGE_KEY:storage,FCM_CUSTOMER_TURNSTILE_SECRET:'mock-captcha-secret-long'})}};
const fetcher=async(u,o)=>{
 assert.equal(o.redirect,'error');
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
const req=(p,opts={})=>new Request(opts.url??url,{method:opts.method??'POST',headers:{Origin:opts.origin??host,'Sec-Fetch-Site':opts.site??'same-origin','Content-Type':'application/json',...(opts.noJWT?{}:{'Cf-Access-Jwt-Assertion':opts.jwt??jwt})},body:(opts.method??'POST')==='POST'?JSON.stringify(p):undefined});
async function call(p,opts={}){
 const r=await (opts.worker??worker).fetch(req(p,opts),opts.env??env,opts.ctx??ctx);assert.equal(r.headers.get('cache-control'),'no-store, private');
 const x=await r.json(),serialized=JSON.stringify(x);for(const secret of [storage,credential,jwt,'fake-campaign-fid-','mock-access-token'])assert(!serialized.includes(secret));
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
assert.equal((await call(status,{worker:live})).code,'ADMIN_DISABLED');
assert.equal((await call(status,{ctx:{}})).code,'OWNER');
assert.equal((await call(status,{ctx:{access:{aud:'wrong',getIdentity:async()=>({email})}}})).code,'OWNER');
assert.equal((await call(status,{ctx:{access:{aud,getIdentity:async()=>({email:'other@example.invalid'})}}})).code,'OWNER');
assert.equal((await call(status,{noJWT:true})).code,'OWNER');
assert.equal((await call(status,{origin:'https://wrong.invalid'})).code,'ORIGIN');assert.equal((await call(status,{site:'cross-site'})).code,'ORIGIN');assert.equal((await call(status,{url:url+'?x=1'})).code,'ORIGIN');
const page=await worker.fetch(req(null,{url:host+'/',method:'GET'}),env,ctx);assert.equal(page.status,200);assert.match(await page.text(),/Firebase customer notifications/);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
const script=await worker.fetch(req(null,{url:host+'/console.js',method:'GET'}),env,ctx);new vm.Script(await script.text());
const a=normal(1),b=normal(2),pending=normal(3,'pending_verification'),expired=normal(4,'verified',true),revoked=normal(5,'revoked');
let s=await call(status);assert.deepEqual(s.counts,{pending:1,verified:2,revoked:1,expired:1,eligible:0});assert.equal(s.sendEnabled,false);assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');
db.exec('UPDATE customer_campaign_control SET enabled=1');
assert.equal((await call(prepare,{worker:readOnly})).code,'CAMPAIGNS_DISABLED');
ready=false;assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');ready=true;
s=await call(status);assert.equal(s.counts.eligible,2);assert(s.canPrepare);
assert.equal((await call({...prepare,title:'https://example.invalid'})).code,'BAD_REQUEST');assert.equal((await call({...prepare,fid:'x'})).code,'BAD_REQUEST');
let p=await call(prepare);assert.equal(p.count,2);assert.equal(p.confirm,'SEND FIREBASE 2');assert.match(p.approval,/^[a-f0-9]{64}$/);assert(!JSON.stringify(db.prepare('SELECT * FROM customer_campaign_approvals').get()).includes(p.approval));
assert.equal((await call({...approve(p),body:'changed'})).code,'APPROVAL_INVALID');assert.equal((await call({...approve(p),confirm:'SEND FIREBASE 1'})).code,'APPROVAL_INVALID');
assert.equal((await call(approve(p),{jwt:jwt+'changed'})).code,'APPROVAL_INVALID');
db.prepare('UPDATE customer_devices SET revision=revision+1 WHERE device_key=?').run(b);
assert.equal((await call(approve(p))).code,'AUDIENCE_CHANGED');assert.equal(oauthCalls,0);assert.equal(sends.length,0);
now+=16000;p=await call(prepare);assert.equal(p.count,2);afterOAuth=()=>revoke(b);
assert.equal((await call(approve(p))).code,'CLAIM_UNAVAILABLE');assert.equal(sends.length,0);
now+=16000;const c=normal(6);p=await call(prepare);assert.equal(p.count,2);afterSend=()=>revoke(c);
let result=await call(approve(p));assert.deepEqual({accepted:result.accepted,uncertain:result.uncertain,skipped:result.skipped},{accepted:1,uncertain:0,skipped:1});assert.equal(sends.length,1);assert.equal(sends[0].fid,'fake-campaign-fid-1');assert.deepEqual(sends[0].notification,draft);
assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');assert.equal(sends.length,1);now+=16000;assert.equal((await call(prepare)).code,'DAILY_CAP');
now+=86400000;p=await call(prepare);assert.equal(p.count,1);mode='uncertain';result=await call(approve(p));assert.equal(result.uncertain,1);assert.equal(result.accepted,0);assert.equal(sends.length,2);assert.equal((await call(approve(p))).code,'APPROVAL_INVALID');assert.equal(sends.length,2);
s=await call(status);assert.equal(s.history.length,2);assert(s.history.every(x=>Object.keys(x).every(k=>['state','count','accepted','uncertain','skipped','at'].includes(k))));
now+=86400000;for(let i=10;i<20;i++)normal(i);s=await call(status);assert.equal(s.counts.eligible,11);assert.equal(s.canPrepare,false);assert.equal((await call(prepare)).code,'AUDIENCE_UNAVAILABLE');
assert.equal(sends.length,2);db.exec('UPDATE customer_campaign_control SET enabled=0');assert.equal((await call(status)).sendEnabled,false);assert.equal((await call(prepare)).code,'CAMPAIGNS_DISABLED');
const notificationHTML=readFileSync(new URL('../notifications.html',import.meta.url),'utf8');assert.match(notificationHTML,/id="customerFirebaseConsole" disabled/);assert.match(notificationHTML,/id="composer"/);
console.log('PASS: Cloudflare Access gates, exact consent/revision snapshot, owner assertion and draft approval, atomic daily claim, withdrawal race, bounded audience, no retry, fixed FID destination, aggregate history, disabled admin integration; no network.');
