import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac,createDecipheriv} from 'node:crypto';
import live,{createWorker} from './worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
const normalize=v=>v instanceof ArrayBuffer?Buffer.from(v):v;
function stmt(sql,args=[]){return {bind(...a){return stmt(sql,a.map(normalize));},async first(){return db.prepare(sql).get(...args)??null;},runSync(){return {success:true,meta:{changes:db.prepare(sql).run(...args).changes}};},async run(){return this.runSync();}};}
const d1={prepare:stmt,async batch(list){db.exec('BEGIN');try{const r=list.map(x=>x.runSync());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
const origin='https://vishwakarma-enterprises.navodaya2152.workers.dev',url='https://ve-fcm-customer-enrollment.navodaya2152.workers.dev/api/customer-enrollment';
const storage='11'.repeat(32),captchaSecret='fake-captcha-secret-never-real',cap='22'.repeat(32),cap2='33'.repeat(32),cap3='44'.repeat(32),cap4='55'.repeat(32),cap5='66'.repeat(32);
const fid='synthetic.FID-example_1',fid2='synthetic.FID-example_2';
const consent='shop-offers-fcm-v1';let now=1798590000000,calls=0,provider='valid';
const worker=createWorker({releaseApproved:true,clock:()=>now,fetcher:async(u,o)=>{
 assert.equal(u,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(o.method,'POST');assert.equal(o.redirect,'error');const p=new URLSearchParams(o.body);assert.equal(p.get('secret'),captchaSecret);assert(!p.has('remoteip'));calls++;
 if(provider==='failure')return new Response('',{status:503});
 return Response.json({success:provider!=='incorrect',hostname:provider==='hostname'?'wrong.invalid':new URL(origin).hostname,action:provider==='action'?'wrong':'ve_fcm_enroll',challenge_ts:new Date(now-(provider==='expired'?300001:0)).toISOString()});
}});
const env={CUSTOMER_ENROLLMENT_DB:d1,FCM_CUSTOMER_API_ENABLED:'true',FCM_CUSTOMER_ACCEPT_NEW:'true',FCM_CUSTOMER_STORAGE_KEY:storage,FCM_CUSTOMER_TURNSTILE_SECRET:captchaSecret};
const next=()=>{now+=60000;};
const count=(name='customer_devices')=>db.prepare('SELECT COUNT(*) AS n FROM '+name).get().n;
const begin=(capability,captcha='synthetic-captcha-A')=>({action:'begin',capability,captcha,consent});
const reg=(capability,f=fid)=>({action:'register',capability,consent,identifierKind:'fid',fid:f});
const status=capability=>({action:'status',capability}),revoke=capability=>({action:'revoke',capability});
const make=(p,{o=origin,u=url,method='POST',ip='203.0.113.7',type='application/json',raw}={})=>new Request(u,{method,headers:{Origin:o,'Content-Type':type,'CF-Connecting-IP':ip},body:method==='POST'?(raw??JSON.stringify(p)):undefined});
async function call(p,{e=env,w=worker,...opts}={}){
 const r=await w.fetch(make(p,opts),e);
 assert.equal(r.headers.get('cache-control'),'no-store, private');
 if(r.status===204)return {http:204};
 const j=await r.json();const s=JSON.stringify(j);for(const value of [storage,captchaSecret,cap,cap2,cap3,cap4,cap5,fid,fid2,'synthetic-captcha-A'])assert(!s.includes(value),'secret reflected');
 if(j.ok)assert.equal(j.eligible,false);return {http:r.status,...j};
}
assert.equal((await call(begin(cap),{w:live})).code,'CUSTOMER_ENROLLMENT_DISABLED');assert.equal((await call(begin(cap),{e:{}})).code,'CUSTOMER_ENROLLMENT_DISABLED');
assert.equal((await call(begin(cap),{o:'https://wrong.invalid'})).code,'ORIGIN');assert.equal((await call(begin(cap),{u:url+'?x=1'})).code,'ORIGIN');
assert.equal((await call(begin(cap),{method:'GET'})).http,405);assert.equal((await call(begin(cap),{method:'OPTIONS'})).http,204);
assert.equal((await call({...begin(cap),name:'test'})).http,400);assert.equal((await call(begin(cap),{raw:'x'.repeat(6145)})).http,400);
assert.equal((await call(begin(cap),{type:'text/plain'})).http,415);
assert.equal((await call(reg(cap),{e:{...env,FCM_CUSTOMER_TURNSTILE_SECRET:storage}})).http,503);
assert.equal(count(),0);assert.equal(count('customer_rate_windows'),0);assert.equal(calls,0);
assert.equal((await call(reg(cap))).code,'RECONSENT_REQUIRED');assert.equal((await call(revoke(cap))).state,'not_registered');assert.equal(count(),0);
for(const [i,mode] of ['incorrect','hostname','action','expired','failure'].entries()){
 next();provider=mode;const r=await call(begin(cap,'synthetic-rejected-'+i));assert.equal(r.http,mode==='failure'?503:403);assert.equal(count(),0);
}
next();provider='valid';
const [a,b]=await Promise.all([call(begin(cap)),call(begin(cap2))]);assert.deepEqual([a.http,b.http].sort(),[200,409]);assert.equal(count(),1);assert.equal(count('customer_captcha_claims'),1);
const selected=a.http===200?cap:cap2,other=selected===cap?cap2:cap;
assert.equal((await call(status(selected))).state,'reserved');assert.equal((await call(reg(other))).http,409);
assert.equal((await call(reg(selected))).state,'pending_verification');
const row=db.prepare('SELECT * FROM customer_devices').get();
assert.equal(row.eligible,0);assert.equal(row.revision,2);assert.equal(row.consent_version,consent);assert.notEqual(row.fid_fingerprint,fid);assert.equal(row.fid_iv.length,12);assert(!Buffer.from(row.fid_ciphertext).includes(Buffer.from(fid)));
const key=createHmac('sha256',Buffer.from(storage,'hex')).update('ve-customer-fcm-v1:encryption').digest(),ct=Buffer.from(row.fid_ciphertext),dec=createDecipheriv('aes-256-gcm',key,row.fid_iv);
dec.setAAD(Buffer.from('ve-customer-fcm-v1:'+row.device_key));dec.setAuthTag(ct.subarray(-16));assert.equal(Buffer.concat([dec.update(ct.subarray(0,-16)),dec.final()]).toString(),fid);
next();assert.equal((await call(reg(selected))).state,'pending_verification');assert.equal(db.prepare('SELECT expires_at_ms FROM customer_devices').get().expires_at_ms,row.expires_at_ms);
assert.equal((await call(reg(selected,fid2))).code,'RECONSENT_REQUIRED');
assert.equal((await call(begin(cap3,'synthetic-captcha-B'))).state,'reserved');assert.equal((await call(reg(cap3))).code,'REGISTRATION_UNAVAILABLE');assert.equal((await call(reg(cap3,fid2))).state,'pending_verification');
assert.equal((await call(reg(cap4),{e:{...env,FCM_CUSTOMER_ACCEPT_NEW:'false'}})).code,'ENROLLMENT_PAUSED');
next();assert.equal((await call(begin(cap4,'synthetic-captcha-C'))).state,'reserved');
const race=await Promise.all([call(reg(cap4,'synthetic.FID-example_3')),call(revoke(cap4))]);assert.equal(race[1].state,'revoked');assert.equal((await call(status(cap4))).state,'revoked');assert.equal((await call(reg(cap4))).http,409);
assert.equal((await call(revoke(selected),{e:{...env,FCM_CUSTOMER_ACCEPT_NEW:'false'}})).state,'revoked');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM customer_devices WHERE state='revoked' AND fid_ciphertext IS NULL AND fid_iv IS NULL AND fid_fingerprint IS NULL").get().n,2);
assert.throws(()=>db.exec("UPDATE customer_devices SET eligible=1"));
next();assert.equal((await call(begin(cap5,'synthetic-captcha-D'))).state,'reserved');now+=600001;assert.equal((await call(status(cap5))).state,'expired');assert.equal((await call(reg(cap5))).code,'RECONSENT_REQUIRED');
next();for(let i=0;i<6;i++)assert.equal((await call(status(cap5))).http,200);assert.equal((await call(status(cap5))).http,429);
next();for(let i=0;i<24;i++)assert.equal((await call(status(cap5),{ip:'198.51.100.'+(i+1)})).http,200);assert.equal((await call(status(cap5),{ip:'198.51.100.99'})).http,429);
now+=86400001;
await live.scheduled({}, {...env,FCM_CUSTOMER_ACCEPT_NEW:'false',FCM_CUSTOMER_MAINTENANCE_ENABLED:'true'});assert.equal(db.prepare("SELECT COUNT(*) AS n FROM customer_devices WHERE state='pending_verification'").get().n,1);
await worker.scheduled({}, {...env,FCM_CUSTOMER_ACCEPT_NEW:'true',FCM_CUSTOMER_MAINTENANCE_ENABLED:'true'});assert.equal(db.prepare("SELECT COUNT(*) AS n FROM customer_devices WHERE state='pending_verification'").get().n,1);
await worker.scheduled({}, {...env,FCM_CUSTOMER_ACCEPT_NEW:'false',FCM_CUSTOMER_MAINTENANCE_ENABLED:'true'});assert.equal(db.prepare("SELECT COUNT(*) AS n FROM customer_devices WHERE state='pending_verification' OR fid_ciphertext IS NOT NULL").get().n,0);
assert.equal(count('customer_captcha_claims'),0);now+=2592000001;await worker.scheduled({}, {...env,FCM_CUSTOMER_ACCEPT_NEW:'false',FCM_CUSTOMER_MAINTENANCE_ENABLED:'true'});assert.equal(count(),0);
// Capacity limits fail closed without allocating or making unnecessary provider calls.
const ins=db.prepare("INSERT INTO customer_devices(device_key,state,created_at_ms,updated_at_ms,expires_at_ms) VALUES (?,'reserved',?,?,?)");
for(let i=0;i<500;i++)ins.run(i.toString(16).padStart(64,'0'),now,now,now+600000);
next();const before=calls;assert.equal((await call(begin(cap,'synthetic-capacity-test'))).code,'REGISTRATION_UNAVAILABLE');assert.equal(calls,before);assert.equal(count(),500);
console.log('PASS: compile-time default-off, strict origin/body, mocked CAPTCHA validation/replay, atomic reservation/capability, FID AES-GCM and uniqueness, paused/revoked races, rate caps and bounded retention; no FCM, real network or customer data.');
