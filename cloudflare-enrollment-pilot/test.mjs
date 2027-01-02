import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac,createDecipheriv} from 'node:crypto';
import {createWorker} from './worker.mjs';

const base='https://ve-fcm-enrollment-pilot.navodaya2152.workers.dev/api/fcm-enrollment';
const origin='https://ve-push-pilot-2152.web.app';
const storage='11'.repeat(32),access='22'.repeat(32),cap='33'.repeat(32),cap2='44'.repeat(32);
const token='fake:pilot-test-token-'.padEnd(80,'x'),token2='fake:other-test-token-'.padEnd(80,'y');
const register=(capability=cap,t=token)=>({action:'register',capability,token:t,consent:'shop-offers-v1'});
let now=1798590000000;
const db=new DatabaseSync(':memory:');
for(const path of ['schema-baseline.sql','migration-002-rate-windows.sql'])db.exec(readFileSync(new URL(path,import.meta.url),'utf8'));
const normalize=v=>v instanceof ArrayBuffer?Buffer.from(v):v;
function createStatement(sql,args=[]){
 return {
  bind(...values){return createStatement(sql,values.map(normalize));},
  async first(){return db.prepare(sql).get(...args)??null;},
  async run(){const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:r.changes}};}
 };
}
const d1={prepare:createStatement,async batch(stmts){db.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await s.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}};
const worker=createWorker({clock:()=>now});
const env={FCM_ENROLLMENT_PILOT_ENABLED:'true',FCM_ENROLLMENT_ACCEPT_NEW:'true',FCM_ENROLLMENT_STORAGE_KEY:storage,FCM_ENROLLMENT_PILOT_ACCESS_KEY:access,ENROLLMENT_DB:d1};
const count=()=>db.prepare('SELECT count(*) AS n FROM pilot_enrollments').get().n;
const rateCount=()=>db.prepare('SELECT count(*) AS n FROM pilot_rate_windows').get().n;
const make=(p,{url=base,originHeader=origin,auth='Bearer '+access,method='POST',ip='203.0.113.7',contentType='application/json',raw}={})=>new Request(url,{method,headers:{Origin:originHeader,Authorization:auth,'Content-Type':contentType,'CF-Connecting-IP':ip},body:method==='POST'?(raw??JSON.stringify(p)):undefined});
async function call(p,status,code,options={},e=env){
 const r=await worker.fetch(make(p,options),e);
 assert.equal(r.status,status);
 assert.equal(r.headers.get('cache-control'),'no-store, private');
 if(status===204)return;
 const j=await r.json();
 if(code)assert.equal(j.code??j.state,code);
 if(j.ok===true)assert.equal(j.eligible,false);
 const serialized=JSON.stringify(j);
 for(const secret of [storage,access,cap,cap2,token,token2])assert.ok(!serialized.includes(secret),'secret reflected');
 return j;
}
const next=()=>{now+=60000;};
await call(register(),403,'ENROLLMENT_DISABLED',{},{});assert.equal(rateCount(),0);
await call(register(),403,'ORIGIN',{originHeader:'https://other.invalid'});
await call(register(),403,'ORIGIN',{url:base+'?x=1'});
await call(register(),403,'PILOT_ACCESS',{auth:'Bearer '+'99'.repeat(32)});
await call(register(),503,'CONFIG',{}, {...env,FCM_ENROLLMENT_PILOT_ACCESS_KEY:storage});
await call(register(),405,'METHOD',{method:'GET'});
await call(register(),204,null,{method:'OPTIONS',auth:''});
await call({...register(),unknown:true},400,'BAD_REQUEST');
await call({...register(),consent:'unrelated'},400,'BAD_REQUEST');
await call(register(),400,'BAD_REQUEST',{raw:'x'.repeat(6145)});
await call(register(),415,'TYPE',{contentType:'text/plain'});
assert.equal(rateCount(),0);assert.equal(count(),0);
await call(register(),403,'ENROLLMENT_PAUSED',{}, {...env,FCM_ENROLLMENT_ACCEPT_NEW:'false'});
await call(register(),200,'pending_verification');
const r=db.prepare('SELECT * FROM pilot_enrollments').get();
assert.equal(r.eligible,0);assert.equal(r.consent_version,'shop-offers-v1');
assert.notEqual(r.device_key,cap);assert.notEqual(r.token_fingerprint,token);
assert.equal(Buffer.from(r.token_iv).length,12);
assert.ok(!Buffer.from(r.token_ciphertext).includes(Buffer.from(token)));
const key=createHmac('sha256',Buffer.from(storage,'hex')).update('ve-cf-enrollment-pilot-v1:token-encryption').digest();
const ct=Buffer.from(r.token_ciphertext),dec=createDecipheriv('aes-256-gcm',key,Buffer.from(r.token_iv));dec.setAAD(Buffer.from('ve-cf-enrollment-pilot-v1:'+r.device_key));dec.setAuthTag(ct.subarray(-16));
assert.equal(Buffer.concat([dec.update(ct.subarray(0,-16)),dec.final()]).toString(),token);
now+=1000;
await call(register(),200,'pending_verification');
assert.equal(db.prepare('SELECT expires_at_ms FROM pilot_enrollments').get().expires_at_ms,r.expires_at_ms,'repeat must not renew consent');
await call(register(cap,token2),409,'RECONSENT_REQUIRED');
await call(register(cap2),409,'REGISTRATION_UNAVAILABLE');
assert.equal(count(),1);
await call({action:'revoke',capability:cap},200,'revoked',{}, {...env,FCM_ENROLLMENT_ACCEPT_NEW:'false'});
const tomb=db.prepare('SELECT * FROM pilot_enrollments').get();
for(const k of ['token_fingerprint','token_iv','token_ciphertext','consent_version','consented_at_ms'])assert.equal(tomb[k],null);
await call(register(),200,'revoked');assert.equal(count(),1);
next();
await Promise.all([call(register(cap2,token2),200,null),call({action:'revoke',capability:cap2},200,'revoked')]);
assert.equal(db.prepare("SELECT count(*) AS n FROM pilot_enrollments WHERE state='revoked'").get().n,2);
const cap3='55'.repeat(32);
await call(register(cap3,token2),200,'pending_verification');
assert.throws(()=>db.exec('UPDATE pilot_enrollments SET eligible=1'));
now+=2592000001;
await call({action:'status',capability:cap3},200,'expired');
await call(register(cap3,token2),409,'RECONSENT_REQUIRED');
await worker.scheduled({}, {...env,FCM_ENROLLMENT_MAINTENANCE_ENABLED:'true'}); // accepting new => no cleanup
assert.equal(db.prepare("SELECT count(*) AS n FROM pilot_enrollments WHERE state='pending_verification'").get().n,1);
await worker.scheduled({}, {...env,FCM_ENROLLMENT_MAINTENANCE_ENABLED:'true',FCM_ENROLLMENT_ACCEPT_NEW:'false'});
assert.equal(db.prepare("SELECT count(*) AS n FROM pilot_enrollments WHERE token_ciphertext IS NOT NULL").get().n,0);
assert.equal(count(),3,'tombstones must remain');
next();
for(let i=0;i<8;i++)await call({action:'status',capability:cap},200,'revoked');
await call({action:'status',capability:cap},429,'RATE_LIMIT');
next();
for(let i=1;i<=30;i++)await call({action:'status',capability:cap},200,'revoked',{ip:'198.51.100.'+i});
const before=rateCount();
await call({action:'status',capability:cap},429,'RATE_LIMIT',{ip:'198.51.100.99'});
assert.equal(rateCount(),before,'global cap must not create IP row');
next();
// Fill only with fake data, using unique test capabilities and IP addresses.
for(let i=0;i<47;i++){
 if(i===25)next();
 const c=(100+i).toString(16).padStart(64,'0'),t='fake:capacity-token-'+i+'x'.repeat(50);
 await call(register(c,t),200,'pending_verification',{ip:'192.0.2.'+(i+1)});
}
assert.equal(count(),50);
next();await call(register('66'.repeat(32),'fake:overflow-token-'.padEnd(80,'z')),409,'REGISTRATION_UNAVAILABLE');
assert.equal(count(),50);
await call(register(),503,'STORE',{}, {...env,ENROLLMENT_DB:{prepare(){throw Error('private diagnostic')}}});
db.close();
console.log('PASS: disabled/host/access/consent/body guards, real SQLite schema, AES-GCM decryption, idempotence, duplicate, revoke race, retention, rate and capacity limits, no sender or secret response.');
