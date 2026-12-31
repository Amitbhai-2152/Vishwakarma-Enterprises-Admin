// Dedicated owner-only campaign console; never deploy to the public enrollment Worker.
// Default is compile-time disabled for BOTH admin access and send. OneSignal routes are isolated from Firebase dispatch.
const HOST='ve-fcm-customer-admin.navodaya2152.workers.dev',ORIGIN='https://'+HOST;
const PROJECT='ve-push-pilot-2152',SENDER='customer-fcm-campaign-sender@'+PROJECT+'.iam.gserviceaccount.com';
const SHOP='https://vishwakarma-enterprises.navodaya2152.workers.dev/',ADMIN='https://leafy-panda-558fad.netlify.app/notifications.html';
const MAX=500,BATCH=10,LEDGER_CAP=600,DAILY_LIMIT=5,TTL=300000,DAY=86400000,CONSENT='shop-offers-fcm-v1';
const enc=new TextEncoder(),hex64=/^[0-9a-f]{64}$/,hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const SHA=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://github.com; object-src 'none'"};
const reply=(code,data)=>new Response(JSON.stringify(data),{status:code,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const fail=(code,error)=>reply(code,{ok:false,code:error});
const file=(body,type)=>new Response(body,{headers:{...headers,...(type==='text/html'?{'Referrer-Policy':'same-origin'}:{}),'Content-Type':type+'; charset=utf-8'}});
// D1 change-count metadata is not a reliable acknowledgement of a conditional write.
// Confirm only the row returned by this exact statement, never a later read.
const wroteApproval=(r,hash)=>{if(r?.success!==true||!Array.isArray(r.results)||r.results.length>1)throw Error('STORE');if(r.results.length===0)return false;if(r.results[0]?.approval_hash!==hash)throw Error('STORE');return true;};
const textField=(s,max)=>typeof s==='string'&&s===s.trim()&&s.length>0&&Array.from(s).length<=max&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s)&&!/(https?:\/\/|www\.)/i.test(s);
function parse(x){
 if(exact(x,['action'])&&x.action==='status')return x;
 if(!textField(x?.title,48)||!textField(x?.body,160))throw Error('BAD_REQUEST');
 if(exact(x,['action','title','body'])&&x.action==='prepare')return x;
 if(exact(x,['action','title','body','approval','confirm','offset'])&&x.action==='send'&&typeof x.approval==='string'&&hex64.test(x.approval)&&typeof x.confirm==='string'&&/^SEND FIREBASE (?:[1-9][0-9]{0,2})$/.test(x.confirm)&&Number.isSafeInteger(x.offset)&&x.offset>=0&&x.offset<MAX&&x.offset%BATCH===0)return x;
 throw Error('BAD_REQUEST');
}
async function read(req){
 if(req.headers.has('content-encoding')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('TYPE');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');
 let count=0,out='';const d=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>4096){await reader.cancel();throw Error('BAD_REQUEST');}out+=d.decode(value,{stream:true});}return parse(JSON.parse(out+d.decode()));}finally{reader.releaseLock();}
}
// Authentication-only GitHub OAuth app. Verified public account ID is immutable;
// username additionally pins the known owner. No repo, write, or private-profile scope.
const OWNER_ID=217868949,OWNER_LOGIN='amitbhai-2152',CALLBACK=ORIGIN+'/auth/callback';
const STATE_COOKIE='__Host-ve-fcm-oauth',SESSION_COOKIE='__Host-ve-fcm-session';
const STATE_TTL=300000,SESSION_TTL=900000;
const cookie=(name,value,seconds)=>name+'='+value+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Lax';
const clear=name=>cookie(name,'',0);
function cookieValue(req,name){
 const raw=req.headers.get('cookie')||'';if(raw.length>16000)return null;
 const values=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
 return values.length===1?values[0].slice(name.length+1):null;
}
function redirect(location,cookies=[]){
 const h=new Headers({...headers,Location:location});for(const c of cookies)h.append('Set-Cookie',c);
 return new Response(null,{status:303,headers:h});
}
function authFail(code=403,error='AUTH_FAILED'){
 const h=new Headers({...headers,'Content-Type':'application/json; charset=utf-8'});
 h.append('Set-Cookie',clear(STATE_COOKIE));
 return new Response(JSON.stringify({ok:false,code:error}),{status:code,headers:h});
}
const sameSite=req=>req.headers.get('origin')===ORIGIN&&req.headers.get('sec-fetch-site')==='same-origin';
async function authConfig(env){
 const client=env.FCM_CUSTOMER_GITHUB_CLIENT_ID,secret=env.FCM_CUSTOMER_GITHUB_CLIENT_SECRET,session=env.FCM_CUSTOMER_ADMIN_SESSION_KEY;
 if(typeof client!=='string'||!/^[A-Za-z0-9_-]{10,100}$/.test(client)||typeof secret!=='string'||!/^[A-Za-z0-9_-]{20,200}$/.test(secret)||typeof session!=='string'||!hex64.test(session)||session===env.FCM_CUSTOMER_STORAGE_KEY||session===secret)throw Error('AUTH_CONFIG');
 const key=await crypto.subtle.importKey('raw',fromHex(session),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 return {client,secret,key};
}
const authText=(kind,encoded)=>enc.encode('ve-fcm-admin-auth-v1:'+kind+':'+encoded);
async function signed(config,kind,payload){
 const encoded=b64url(enc.encode(JSON.stringify(payload)));
 const mac=hex(await crypto.subtle.sign('HMAC',config.key,authText(kind,encoded)));return encoded+'.'+mac;
}
async function openSigned(config,kind,value,now,ttl){
 if(typeof value!=='string'||value.length>2048||!Number.isSafeInteger(now)||now<=0||!/^[-A-Za-z0-9_]+\.[0-9a-f]{64}$/.test(value))return null;
 try{
  const [encoded,mac]=value.split('.');
  if(!await crypto.subtle.verify('HMAC',config.key,fromHex(mac),authText(kind,encoded)))return null;
  const b=encoded.replace(/-/g,'+').replace(/_/g,'/'),p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(b+'='.repeat((4-b.length%4)%4)),x=>x.charCodeAt(0))));
  if(!p||p.client!==config.client||!Number.isSafeInteger(p.iat)||!Number.isSafeInteger(p.exp)||p.iat<=0||p.iat>now||p.exp!==p.iat+ttl||p.exp<=now)return null;
  return p;
 }catch{return null;}
}
async function owner(req,config,now){
 const s=await openSigned(config,'session',cookieValue(req,SESSION_COOKIE),now,SESSION_TTL);
 if(!exact(s,['client','iat','exp','sid','owner'])||s.owner!==OWNER_ID||typeof s.sid!=='string'||!hex64.test(s.sid))return null;
 return {hash:await SHA(JSON.stringify(['ve-fcm-campaign-owner-v2',config.client,OWNER_ID,s.sid])),expiresAt:s.exp};
}
async function login(config,now){
 if(!Number.isSafeInteger(now)||now<=0)return authFail(503,'AUTH_UNAVAILABLE');
 const state=random(),verifier=random(),challenge=b64url(await crypto.subtle.digest('SHA-256',enc.encode(verifier)));
 const value=await signed(config,'state',{client:config.client,iat:now,exp:now+STATE_TTL,state,verifier});
 const url=new URL('https://github.com/login/oauth/authorize');
 url.search=new URLSearchParams({client_id:config.client,redirect_uri:CALLBACK,scope:'',state,code_challenge:challenge,code_challenge_method:'S256',allow_signup:'false',prompt:'select_account'}).toString();
 return redirect(url.toString(),[clear(SESSION_COOKIE),cookie(STATE_COOKIE,value,STATE_TTL/1000)]);
}
async function callback(req,url,config,clock,fetcher){
 const now=clock(),s=await openSigned(config,'state',cookieValue(req,STATE_COOKIE),now,STATE_TTL);
 const q=url.searchParams,state=q.get('state'),code=q.get('code');
 // Static diagnostic categories only: never expose query values, cookies, tokens, or provider bodies.
 if(!exact(s,['client','iat','exp','state','verifier'])||!hex64.test(s.state)||!hex64.test(s.verifier))return authFail(403,'AUTH_SESSION_INVALID');
 // The live GitHub flow was observed adding flogin. It is untrusted metadata,
 // ignored entirely for authentication, token exchange, and session creation.
 const keys=Array.from(q.keys()),flogin=q.getAll('flogin'),issuers=q.getAll('iss');
 if(keys.length!==2+issuers.length+flogin.length||flogin.length>1||(flogin.length===1&&flogin[0].length>256)||q.getAll('code').length!==1||q.getAll('state').length!==1||typeof code!=='string'||!/^[A-Za-z0-9_-]{8,256}$/.test(code))return authFail(403,'AUTH_CALLBACK_INVALID');
 // RFC 9207: GitHub's observed issuer field must match the official GitHub.com issuer exactly.
 // Never use a callback-supplied URL as a token endpoint.
 if(issuers.length!==1||issuers[0]!=='https://github.com/login/oauth')return authFail(403,'AUTH_ISSUER_REJECTED');
 if(state!==s.state)return authFail(403,'AUTH_STATE_MISMATCH');
 let stage='AUTH_TOKEN_UNAVAILABLE';
 try{
  const tokenResponse=await fetcher('https://github.com/login/oauth/access_token',{method:'POST',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'VE-Firebase-Owner'},body:new URLSearchParams({client_id:config.client,client_secret:config.secret,code,redirect_uri:CALLBACK,code_verifier:s.verifier}),signal:AbortSignal.timeout(8000)});
  if(!tokenResponse.ok)return authFail(403,'AUTH_TOKEN_REJECTED');
  const t=await tokenResponse.json();
  // A dedicated new app must grant NO additional scopes. Reject previously elevated grants.
  if(typeof t?.access_token!=='string'||!/^[A-Za-z0-9_-]{15,512}$/.test(t.access_token)||typeof t.token_type!=='string'||t.token_type.toLowerCase()!=='bearer')return authFail(403,'AUTH_TOKEN_REJECTED');
  if(t.scope!=='')return authFail(403,'AUTH_SCOPE_REJECTED');
  stage='AUTH_PROFILE_UNAVAILABLE';
  const profileResponse=await fetcher('https://api.github.com/user',{method:'GET',redirect:'error',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+t.access_token,'User-Agent':'VE-Firebase-Owner','X-GitHub-Api-Version':'2026-03-10'},signal:AbortSignal.timeout(8000)});
  if(!profileResponse.ok)return authFail(403,'AUTH_PROFILE_REJECTED');
  if((profileResponse.headers.get('x-oauth-scopes')||'').trim()!=='')return authFail(403,'AUTH_SCOPE_REJECTED');
  const profile=await profileResponse.json(),at=clock();
  if(profile?.id!==OWNER_ID||typeof profile.login!=='string'||profile.login.toLowerCase()!==OWNER_LOGIN||profile.type!=='User')return authFail(403,'AUTH_OWNER_REJECTED');
  if(!Number.isSafeInteger(at)||at<now||at>=s.exp)return authFail(403,'AUTH_SESSION_INVALID');
  stage='AUTH_SESSION_UNAVAILABLE';
  // No access token, refresh token, or profile/email data is persisted or returned.
  const session=await signed(config,'session',{client:config.client,iat:at,exp:at+SESSION_TTL,sid:random(),owner:OWNER_ID});
  return redirect(ORIGIN+'/',[clear(STATE_COOKIE),cookie(SESSION_COOKIE,session,SESSION_TTL/1000)]);
 }catch{return authFail(403,stage);}
}

const eligibleSQL="state='verified' AND consent_version='shop-offers-fcm-v1' AND eligible=0 AND revision>=3 AND verified_at_ms IS NOT NULL AND verified_at_ms<=? AND verified_at_ms>? AND expires_at_ms>? AND challenge_hash IS NULL AND fid_fingerprint IS NOT NULL AND fid_iv IS NOT NULL AND fid_ciphertext IS NOT NULL";
const timeArgs=now=>[now,now-30*DAY,now];
// Owner acceptance uses the same independent latch in its CLOSED state, and
// requires exactly one total device row (not merely one eligible row).
const gateSQL=ownerAcceptance=>ownerAcceptance?'enabled=0 AND (SELECT COUNT(*) FROM customer_devices)=1':'enabled=1';
const policy=async (db,ownerAcceptance=false)=>!!await db.prepare('SELECT 1 AS allowed FROM customer_campaign_control WHERE singleton=1 AND '+gateSQL(ownerAcceptance)).first();
const OWNER_TEST_TITLE='Vishwakarma Firebase Test',OWNER_TEST_BODY='Owner-only delivery verification.';
async function withdrawalReady(env){
 try{const r=await env.CUSTOMER_ENROLLMENT_SERVICE.fetch(new Request('https://ve-fcm-customer-enrollment.navodaya2152.workers.dev/api/customer-enrollment',{method:'OPTIONS',headers:{Origin:new URL(SHOP).origin}}));return r.status===204&&r.headers.get('access-control-allow-origin')===new URL(SHOP).origin&&r.headers.get('cache-control')==='no-store, private';}catch{return false;}
}
const canSend=(env,sendApproved,ownerAcceptance)=>sendApproved===true&&(ownerAcceptance?env.FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED==='false'&&env.FCM_CUSTOMER_CAMPAIGN_OWNER_TEST_ENABLED==='true':env.FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED==='true');
async function candidates(db,now){
 const r=await db.prepare('SELECT device_key,revision FROM customer_devices WHERE '+eligibleSQL+' ORDER BY device_key LIMIT 501').bind(...timeArgs(now)).all();
 if(r?.success!==true||!Array.isArray(r.results)||r.results.length>MAX||r.results.some(x=>typeof x.device_key!=='string'||!hex64.test(x.device_key)||!Number.isSafeInteger(x.revision)||x.revision<3))throw Error('STORE');
 return r.results;
}
const audienceHash=rows=>SHA(JSON.stringify(rows.map(x=>[x.device_key,x.revision])));
const draftHash=p=>SHA(JSON.stringify(['ve-customer-marketing-v1',p.title,p.body,SHOP]));
// Count the original daily lock and all claimed batch runs exactly once per UTC day.
// Retain the original lock as a fail-closed guard if an older Worker is restored.
const dailyCountSQL="SELECT COUNT(*) FROM (SELECT approval_hash FROM customer_campaign_daily_claims WHERE day_bucket=? UNION SELECT approval_hash FROM customer_campaign_batch_runs WHERE claimed_at_ms>=? AND claimed_at_ms<?)";
const dailyArgs=now=>{const day=Math.floor(now/DAY);return [day,day*DAY,(day+1)*DAY];};
async function dailyCount(db,now){
 const n=(await db.prepare("SELECT ("+dailyCountSQL+") AS n").bind(...dailyArgs(now)).first())?.n;
 if(!Number.isSafeInteger(n)||n<0)throw Error('STORE');
 return n;
}
async function status(db,now,enabled,ownerAcceptance=false){
 const max=ownerAcceptance?1:MAX;
 const r=await db.prepare("SELECT COALESCE(SUM(CASE WHEN state IN ('reserved','pending_verification') AND expires_at_ms>? THEN 1 ELSE 0 END),0) AS pending,COALESCE(SUM(CASE WHEN state='verified' AND expires_at_ms>? THEN 1 ELSE 0 END),0) AS verified,COALESCE(SUM(CASE WHEN state='revoked' THEN 1 ELSE 0 END),0) AS revoked,COALESCE(SUM(CASE WHEN state<>'revoked' AND expires_at_ms<=? THEN 1 ELSE 0 END),0) AS expired FROM customer_devices").bind(now,now,now).first();
 if(!r||['pending','verified','revoked','expired'].some(k=>!Number.isSafeInteger(r[k])||r[k]<0||r[k]>500))throw Error('STORE');
 const count=(await db.prepare('SELECT COUNT(*) AS n FROM customer_devices WHERE '+eligibleSQL).bind(...timeArgs(now)).first())?.n;
 if(!Number.isSafeInteger(count)||count<0||count>500)throw Error('STORE');
 const dailyLimit=ownerAcceptance?1:DAILY_LIMIT,dailyCountUsed=await dailyCount(db,now),already=dailyCountUsed>=dailyLimit;
 const hist=await db.prepare("SELECT state,count,accepted,uncertain,skipped,at FROM (SELECT state,audience_count AS count,accepted,uncertain,skipped,claimed_at_ms AS at FROM customer_campaign_approvals WHERE state IN ('claimed','completed') UNION ALL SELECT CASE WHEN state='completed' THEN 'completed' ELSE 'claimed' END AS state,audience_count AS count,accepted,uncertain,skipped,claimed_at_ms AS at FROM customer_campaign_batch_runs WHERE state<>'prepared') ORDER BY at DESC LIMIT 10").all();
 if(hist?.success!==true||!Array.isArray(hist.results)||hist.results.length>10)throw Error('STORE');
 return {ok:true,counts:{...r,eligible:enabled?count:0},sendEnabled:enabled,maxAudience:max,canPrepare:enabled&&!already&&count>0&&count<=max,dailyUsed:already,dailyLimit,dailyCount:dailyCountUsed,dailyRemaining:Math.max(0,dailyLimit-dailyCountUsed),history:hist.results};
}
async function prepare(db,p,ownerHash,now,ownerAcceptance=false){
 if(!await policy(db,ownerAcceptance))return fail(403,'CAMPAIGNS_DISABLED');
 const rows=await candidates(db,now);if(!rows.length||rows.length>(ownerAcceptance?1:MAX))return fail(409,'AUDIENCE_UNAVAILABLE');
 if(await dailyCount(db,now)>=(ownerAcceptance?1:DAILY_LIMIT))return fail(409,'DAILY_CAP');
 const approval=random(),hash=await SHA(approval),dh=await draftHash(p),snapshot=JSON.stringify(rows.map(x=>[x.device_key,x.revision]));
 const r=await db.prepare("INSERT INTO customer_campaign_batch_runs(approval_hash,owner_hash,draft_hash,snapshot,audience_count,state,created_at_ms,expires_at_ms) SELECT ?,?,?,?,?,'prepared',?,? WHERE (SELECT COUNT(*) FROM customer_campaign_batch_runs)<? AND NOT EXISTS (SELECT 1 FROM customer_campaign_batch_runs WHERE created_at_ms>?) AND EXISTS (SELECT 1 FROM customer_campaign_control WHERE singleton=1 AND enabled=1) ON CONFLICT DO NOTHING RETURNING approval_hash").bind(hash,ownerHash,dh,snapshot,rows.length,now,now+TTL,LEDGER_CAP,now-15000).run();
 if(!wroteApproval(r,hash))return fail(409,'APPROVAL_UNAVAILABLE');
 return reply(200,{ok:true,approval,count:rows.length,expiresAt:now+TTL,confirm:'SEND FIREBASE '+rows.length});
}
const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function senderConfig(env){
 const raw=env.FCM_CUSTOMER_CAMPAIGN_SERVICE_ACCOUNT_JSON;
 if(typeof raw!=='string'||raw.length>10000)throw Error('CONFIG');
 const c=JSON.parse(raw),pem=c?.private_key;
 if(c?.type!=='service_account'||c.project_id!==PROJECT||c.client_email!==SENDER||typeof pem!=='string'||pem.length>4096||!/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PRIVATE KEY-----\r?\n?$/.test(pem))throw Error('CONFIG');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),x=>x.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 if(key.algorithm.modulusLength<2048)throw Error('CONFIG');return {key,email:c.client_email};
}
async function bearer(c,fetcher,now){
 const iat=Math.floor(now/1000),jwt=b64url(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64url(enc.encode(JSON.stringify({iss:c.email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat,exp:iat+300})));
 const assertion=jwt+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',c.key,enc.encode(jwt)));
 const r=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('OAUTH');const d=await r.json();
 if(typeof d.access_token!=='string'||!d.access_token||d.access_token.length>4096||/[\r\n]/.test(d.access_token)||d.token_type?.toLowerCase()!=='bearer')throw Error('OAUTH');return d.access_token;
}
async function storageKeys(secret){
 if(typeof secret!=='string'||!hex64.test(secret))throw Error('CONFIG');
 const root=await crypto.subtle.importKey('raw',fromHex(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),derive=s=>crypto.subtle.sign('HMAC',root,enc.encode('ve-customer-fcm-v1:'+s));
 return {encryption:await crypto.subtle.importKey('raw',await derive('encryption'),'AES-GCM',false,['decrypt']),fid:await crypto.subtle.importKey('raw',await derive('fid'),{name:'HMAC',hash:'SHA-256'},false,['sign'])};
}
async function decrypt(k,row){
 const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):Uint8Array.from(v),iv=bytes(row.fid_iv),ct=bytes(row.fid_ciphertext);
 if(iv.length!==12||ct.length<17||ct.length>1040)throw Error('STORE');
 const f=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-customer-fcm-v1:'+row.device_key),tagLength:128},k.encryption,ct));
 if(!f||enc.encode(f).length>1024||/[\s\u0000-\u001f\u007f\ud800-\udfff]/u.test(f)||hex(await crypto.subtle.sign('HMAC',k.fid,enc.encode(f)))!==row.fid_fingerprint)throw Error('STORE');
 return f;
}
async function send(db,p,session,env,clock,fetcher,ownerAcceptance=false){
 if(ownerAcceptance)return fail(403,'CAMPAIGNS_DISABLED');
 const now=clock(),hash=await SHA(p.approval),dh=await draftHash(p),a=await db.prepare("SELECT * FROM customer_campaign_batch_runs WHERE approval_hash=?").bind(hash).first();
 if(!a||a.owner_hash!==session.hash||a.draft_hash!==dh||a.created_at_ms>now||p.confirm!=='SEND FIREBASE '+a.audience_count||p.offset!==a.next_offset||now>=session.expiresAt||!(p.offset===0?a.state==='prepared'&&a.expires_at_ms>now:a.state==='ready'&&a.claimed_at_ms!==null&&Math.floor(now/DAY)===Math.floor(a.claimed_at_ms/DAY)))return fail(409,'APPROVAL_INVALID');
 if(!await policy(db))return fail(403,'CAMPAIGNS_DISABLED');
 let rows;try{rows=JSON.parse(a.snapshot).map(([device_key,revision])=>({device_key,revision}));if(rows.length!==a.audience_count||rows.length>MAX||rows.some(x=>!hex64.test(x.device_key)||!Number.isSafeInteger(x.revision)||x.revision<3)||new Set(rows.map(x=>x.device_key)).size!==rows.length)throw Error('STORE');}catch{return fail(503,'OPERATION_UNAVAILABLE');}
 if(p.offset===0&&await audienceHash(await candidates(db,now))!==await audienceHash(rows))return fail(409,'AUDIENCE_CHANGED');
 let k,access;try{k=await storageKeys(env.FCM_CUSTOMER_STORAGE_KEY);access=await bearer(await senderConfig(env),fetcher,now);}catch{return fail(503,'SENDER_UNAVAILABLE');}
 if(!await withdrawalReady(env))return fail(403,'WITHDRAWAL_UNAVAILABLE');
 const at=clock();if(!Number.isSafeInteger(at)||at<now||at>=session.expiresAt||Math.floor(at/DAY)!==Math.floor(now/DAY)||(p.offset===0&&at>=a.expires_at_ms))return fail(409,'APPROVAL_INVALID');
 if(p.offset===0){
  // The conditional state transition is the sole authorization to send.
  // D1 serializes this batch transaction: the count, audience checks and claim are atomic.
  const mark=db.prepare("UPDATE customer_campaign_batch_runs SET state='processing',claimed_at_ms=? WHERE approval_hash=? AND state='prepared' AND expires_at_ms>? AND EXISTS (SELECT 1 FROM customer_campaign_control WHERE singleton=1 AND enabled=1) AND (SELECT COUNT(*) FROM customer_devices WHERE "+eligibleSQL+")=? AND (SELECT COUNT(*) FROM customer_devices WHERE "+eligibleSQL+" AND (device_key,revision) IN (SELECT json_extract(j.value,'$[0]'),json_extract(j.value,'$[1]') FROM json_each(?) j))=? AND ("+dailyCountSQL+")<? RETURNING approval_hash").bind(at,hash,at,...timeArgs(at),rows.length,...timeArgs(at),a.snapshot,rows.length,...dailyArgs(at),DAILY_LIMIT);
  // Preserve the first daily lock for rollback compatibility. Later campaigns share that lock.
  const lock=db.prepare("INSERT INTO customer_campaign_daily_claims(day_bucket,approval_hash,claimed_at_ms) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM customer_campaign_batch_runs WHERE approval_hash=? AND state='processing' AND claimed_at_ms=?) ON CONFLICT DO NOTHING RETURNING approval_hash").bind(Math.floor(at/DAY),hash,at,hash,at);
  const result=await db.batch([mark,lock]);if(result.length!==2)return fail(409,'CLAIM_UNAVAILABLE');
  const claimed=wroteApproval(result[0],hash);wroteApproval(result[1],hash);
  if(!claimed)return fail(409,'CLAIM_UNAVAILABLE');
 }else{
  // Only the next unstarted chunk can transition READY -> PROCESSING, once. Never reclaim processing.
  const mark=await db.prepare("UPDATE customer_campaign_batch_runs SET state='processing' WHERE approval_hash=? AND state='ready' AND next_offset=? AND EXISTS (SELECT 1 FROM customer_campaign_control WHERE singleton=1 AND enabled=1) AND claimed_at_ms>=? AND claimed_at_ms<? AND EXISTS (SELECT 1 FROM customer_campaign_daily_claims WHERE day_bucket=?) RETURNING approval_hash").bind(hash,p.offset,...dailyArgs(at).slice(1),Math.floor(at/DAY)).run();
  if(!wroteApproval(mark,hash))return fail(409,'CLAIM_UNAVAILABLE');
 }
 const batch=rows.slice(p.offset,p.offset+BATCH);
 // Once claimed, never retry this campaign, even on ambiguous provider/connection failure.
 let accepted=0,uncertain=0,skipped=0;
 for(const target of batch){
  const t=clock();let fid;if(!Number.isSafeInteger(t)||t>=session.expiresAt){skipped++;continue;}
  try{
   const fresh=await db.prepare("SELECT device_key,fid_fingerprint,fid_iv,fid_ciphertext FROM customer_devices WHERE device_key=? AND revision=? AND "+eligibleSQL+" AND EXISTS (SELECT 1 FROM customer_campaign_control WHERE singleton=1 AND "+gateSQL(ownerAcceptance)+")").bind(target.device_key,target.revision,...timeArgs(t)).first();
   if(fresh)fid=await decrypt(k,fresh);
   // Check withdrawal/policy once more after decryption, immediately before the external call.
   if(!fid||!await withdrawalReady(env)){skipped++;continue;}
   const last=clock();
   if(!Number.isSafeInteger(last)||last>=session.expiresAt||!await db.prepare("SELECT 1 AS allowed FROM customer_devices WHERE device_key=? AND revision=? AND "+eligibleSQL+" AND EXISTS (SELECT 1 FROM customer_campaign_control WHERE singleton=1 AND "+gateSQL(ownerAcceptance)+")").bind(target.device_key,target.revision,...timeArgs(last)).first()){skipped++;continue;}
  }catch{skipped++;continue;}
  if(clock()>=session.expiresAt){skipped++;continue;}
  try{
   const r=await fetcher('https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({message:{fid,notification:{title:p.title,body:p.body},webpush:{headers:{TTL:'300'},fcm_options:{link:SHOP}}}}),signal:AbortSignal.timeout(7000)});
   const d=await r.json();if(!r.ok||typeof d.name!=='string'||!d.name.startsWith('projects/'+PROJECT+'/messages/')||d.name.length>300)throw Error('UNCERTAIN');accepted++;
  }catch{uncertain++;}
 }
 const next=p.offset+batch.length,complete=next===rows.length;
 const saved=await db.prepare("UPDATE customer_campaign_batch_runs SET state=?,next_offset=?,accepted=accepted+?,uncertain=uncertain+?,skipped=skipped+?,snapshot=CASE WHEN ?=1 THEN '[]' ELSE snapshot END WHERE approval_hash=? AND state='processing' AND next_offset=? RETURNING approval_hash").bind(complete?'completed':'ready',next,accepted,uncertain,skipped,complete?1:0,hash,p.offset).run();
 if(!wroteApproval(saved,hash))return fail(503,'OUTCOME_UNKNOWN');
 return reply(200,{ok:true,count:rows.length,nextOffset:next,complete,accepted:a.accepted+accepted,uncertain:a.uncertain+uncertain,skipped:a.skipped+skipped});
}
export function createCampaignWorker({releaseApproved=false,sendApproved=false,ownerAcceptance=false,clock=Date.now,fetcher=fetch}={}){
 return {
  async fetch(req,env,ctx){
   if(releaseApproved!==true||env?.FCM_CUSTOMER_CAMPAIGN_ADMIN_ENABLED!=='true')return fail(403,'ADMIN_DISABLED');
   const url=new URL(req.url);if(url.protocol!=='https:'||url.host!==HOST||url.hash)return fail(403,'ORIGIN');
   // Canonicalize only the known ChatGPT link decoration on the root GET; never forward it to authentication.
   if(req.method==='GET'&&['/','/onesignal'].includes(url.pathname)&&url.search==='?utm_source=chatgpt.com')return redirect(ORIGIN+url.pathname);
   if(url.search&&url.pathname!=='/auth/callback')return fail(403,'ORIGIN');
   let config;try{config=await authConfig(env);}catch{return fail(503,'AUTH_CONFIG');}
   if(url.pathname==='/auth/callback')return req.method==='GET'?callback(req,url,config,clock,fetcher):fail(405,'METHOD');
   if(url.pathname==='/auth/login'||url.pathname==='/auth/logout'){
    if(req.method!=='POST'||!sameSite(req))return fail(403,'ORIGIN');
    try{return url.pathname==='/auth/login'?await login(config,clock()):redirect(ORIGIN+'/',[clear(STATE_COOKIE),clear(SESSION_COOKIE)]);}catch{return authFail(503,'AUTH_UNAVAILABLE');}
   }
   let session;try{session=await owner(req,config,clock());}catch{}
   if(req.method==='GET'&&url.pathname==='/console.css')return file(CSS,'text/css');
   if(req.method==='GET'&&url.pathname==='/draft.js'&&!ownerAcceptance)return file(DRAFT_JS,'text/javascript');
   if(req.method==='GET'&&url.pathname==='/onesignal'&&!ownerAcceptance)return file(draftPage(session?OS_HTML:LOGIN,session?'onesignal':'login'),'text/html');
   if(req.method==='GET'&&url.pathname==='/')return file(ownerAcceptance?(session?(ownerAcceptance?HTML.replace('Firebase customer notifications','Firebase customer notifications — OWNER TEST ONLY').replace('Compose campaign','Compose owner test').replace('id="title" maxlength="48"','id="title" value="'+OWNER_TEST_TITLE+'" readonly maxlength="48"').replace('rows="4" autocomplete="off"></textarea>','rows="4" autocomplete="off" readonly>'+OWNER_TEST_BODY+'</textarea>'):HTML):LOGIN):draftPage(session?HTML:LOGIN,session?'firebase':'login'),'text/html');
   if(!session)return fail(403,'OWNER');
   if(!ownerAcceptance&&url.pathname==='/onesignal.js'&&req.method==='GET')return file(OS_JS,'text/javascript');
   if(!ownerAcceptance&&url.pathname==='/api/onesignal')return req.method==='POST'&&sameSite(req)?osHandle(req,env,session,config,clock,fetcher):fail(403,'ORIGIN');
   if(req.method==='GET')return url.pathname==='/console.js'?file(JS,'text/javascript'):fail(404,'PATH');
   if(req.method!=='POST'||url.pathname!=='/api/campaigns')return fail(405,'METHOD');
   if(!sameSite(req))return fail(403,'ORIGIN');
   let p;try{p=await read(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
   try{
    const db=env.CUSTOMER_ENROLLMENT_DB,now=clock();if(!db||!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
    const enabled=canSend(env,sendApproved,ownerAcceptance)&&await policy(db,ownerAcceptance)&&await withdrawalReady(env);
    if(p.action==='status')return reply(200,await status(db,now,enabled,ownerAcceptance));
    if(!enabled)return fail(403,'CAMPAIGNS_DISABLED');
    if(ownerAcceptance&&(p.title!==OWNER_TEST_TITLE||p.body!==OWNER_TEST_BODY))return fail(400,'OWNER_TEST_MESSAGE_ONLY');
    // Campaign dispatch is deliberately never tied to the public verification switch.
    if(p.action==='prepare')return await prepare(db,p,session.hash,now,ownerAcceptance);
    return await send(db,p,session,env,clock,fetcher,ownerAcceptance);
   }catch{return fail(503,'OPERATION_UNAVAILABLE');}
  },
  async scheduled(_event,env){
   if(ownerAcceptance||releaseApproved!==true||env?.FCM_CUSTOMER_CAMPAIGN_MAINTENANCE_ENABLED!=='true')return;
   const db=env.CUSTOMER_ENROLLMENT_DB,now=clock();if(!db||!Number.isSafeInteger(now)||now<=0)return;
   await db.batch([db.prepare("DELETE FROM customer_campaign_batch_runs WHERE approval_hash IN (SELECT approval_hash FROM customer_campaign_batch_runs WHERE state='prepared' AND expires_at_ms<? LIMIT 50)").bind(now-DAY),db.prepare("DELETE FROM customer_campaign_batch_runs WHERE approval_hash IN (SELECT approval_hash FROM customer_campaign_batch_runs WHERE created_at_ms<? LIMIT 50)").bind(now-30*DAY),db.prepare('DELETE FROM customer_campaign_approvals WHERE approval_hash IN (SELECT approval_hash FROM customer_campaign_approvals WHERE created_at_ms<? LIMIT 50)').bind(now-30*DAY),db.prepare('DELETE FROM customer_campaign_daily_claims WHERE day_bucket IN (SELECT day_bucket FROM customer_campaign_daily_claims WHERE day_bucket<? LIMIT 50)').bind(Math.floor(now/DAY)-30)]);
  }
 };
}
export default createCampaignWorker({releaseApproved:true,sendApproved:true});
const LOGIN='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Owner sign-in · Vishwakarma Enterprises</title><link rel="stylesheet" href="/console.css"></head><body><header><strong>Vishwakarma Enterprises</strong><a href="'+ADMIN+'">← Notification Centre</a></header><main><section><h1>Campaign owner sign-in</h1><p>Only the authorized shop owner can manage notification campaigns. This login does not request access to private repositories.</p><form method="post" action="/auth/login"><button type="submit">Sign in with GitHub</button></form></section></main></body></html>';
const HTML='<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Firebase Campaigns · Vishwakarma Enterprises</title><link rel="stylesheet" href="/console.css"><script defer src="/console.js"></script></head><body><header><strong>Vishwakarma Enterprises</strong><a href="'+ADMIN+'">← Notification Centre</a></header><main><h1>Firebase customer notifications</h1><p><a href="/onesignal">Open OneSignal campaign console</a></p><p>केवल सहमति और डिवाइस की पुष्टि वाले ग्राहक। OneSignal अलग है।</p><form method="post" action="/auth/logout"><button type="submit">Sign out</button></form><div id="state" role="status">स्थिति जाँचें</div><section class="metrics"><div>Pending <strong id="pending">—</strong></div><div>Verified <strong id="verified">—</strong></div><div>Eligible <strong id="eligible">—</strong></div><div>Inactive <strong id="inactive">—</strong></div></section><button id="refresh" type="button">Refresh status</button><section><h2>Compose campaign</h2><label for="title">Title</label><input id="title" maxlength="48" autocomplete="off"><label for="body">Message</label><textarea id="body" maxlength="160" rows="4" autocomplete="off"></textarea><p>सिर्फ दुकान के ऑफ़र या नए सामान की जानकारी। निजी विवरण न लिखें। एक ही अभियान OneSignal से दोबारा न भेजें।</p><button id="prepare" type="button" disabled>Review campaign</button><div id="review" hidden><h3>Confirm the reviewed message</h3><div id="summary"></div><strong id="reviewTitle"></strong><p id="reviewBody"></p><label for="confirm">Type <code id="phrase"></code></label><input id="confirm" autocomplete="off" spellcheck="false"><button id="send" type="button" disabled>Approve and send</button></div><p id="result" role="status"></p></section><section><h2>Recent Firebase activity</h2><div id="history"></div><p>Accepted by Firebase does not mean received. An uncertain result is never automatically retried.</p></section></main></body></html>';
const CSS=':root{font:16px/1.5 system-ui,sans-serif;color:#202936;background:#f3f5f8}*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0}header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#fff;border-bottom:1px solid #dae0e8;padding:18px max(16px,calc((100% - 760px)/2))}a{color:#284b79}main{max-width:790px;padding:18px;margin:auto}h1{font-size:clamp(26px,5vw,37px);margin:8px 0}section,#state{background:#fff;border:1px solid #dbe2eb;border-radius:12px;padding:18px;margin:16px 0}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.metrics strong{display:block;font-size:26px}label,input,textarea{display:block;width:100%}label{font-weight:650;margin:12px 0 5px}input,textarea{font:inherit;border:1px solid #bac6d5;border-radius:7px;padding:11px}button{font:inherit;font-weight:650;background:#a51d20;color:#fff;border:0;border-radius:8px;padding:12px 18px;cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}#review{background:#f4f6fa;padding:15px;margin-top:18px;border-radius:9px}#history p{border-bottom:1px solid #e3e7ef;padding:9px 0}button:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible{outline:3px solid #355e9b;outline-offset:2px}@media(max-width:520px){.metrics{grid-template-columns:repeat(2,1fr)}button{width:100%}}';
const JS='(()=>{"use strict";const $=id=>document.getElementById(id);let busy=false,ready=false,approval=null;const draft=()=>({title:$("title").value.trim(),body:$("body").value.trim()});const set=(id,t)=>{$(id).textContent=t;};const reset=()=>{approval=null;$("review").hidden=true;$("confirm").value="";};const render=()=>{$("refresh").disabled=busy;$("prepare").disabled=busy||!ready||!draft().title||!draft().body;$("send").disabled=busy||!ready||!approval||Date.now()>=approval.expiresAt||$("confirm").value!==approval.confirm;};async function api(p){const r=await fetch("/api/campaigns",{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(p),signal:AbortSignal.timeout(100000)});const d=await r.json();if(!r.ok||d?.ok!==true)throw Error(typeof d?.code==="string"?d.code:"UNAVAILABLE");return d;}async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch(e){ready=false;reset();set("result",e?.message==="OWNER"?"Session expired. Reload to sign in again; never retry a send automatically.":"Operation incomplete. Refresh status; never retry a send automatically.");}finally{busy=false;render();}}function refresh(){return run(async()=>{reset();const d=await api({action:"status"});ready=d.canPrepare===true;for(const k of ["pending","verified","eligible"])set(k,String(d.counts[k]));set("inactive",String(d.counts.revoked+d.counts.expired));set("state",d.sendEnabled?(d.dailyUsed?"Daily campaign limit used ("+d.dailyCount+"/"+d.dailyLimit+").":ready?"Ready for explicit review (max "+d.maxAudience+" devices). "+d.dailyRemaining+" of "+d.dailyLimit+" campaigns remaining today.":"No eligible audience within limit."):"Firebase campaign sending disabled.");const h=$("history");h.replaceChildren();for(const x of d.history){const el=document.createElement("p");el.textContent=new Date(x.at).toLocaleString()+" · "+(x.state==="claimed"?"Incomplete · recorded accepted "+x.accepted+" · uncertain "+x.uncertain+" · skipped "+x.skipped+" · remaining or unknown "+(x.count-x.accepted-x.uncertain-x.skipped):"Accepted "+x.accepted+" · uncertain "+x.uncertain+" · skipped "+x.skipped)+" · reviewed "+x.count;h.append(el);}if(!d.history.length)set("history","No campaign activity.");});}for(const k of ["title","body"])$(k).addEventListener("input",()=>{reset();render();});$("confirm").addEventListener("input",render);$("refresh").addEventListener("click",refresh);$("prepare").addEventListener("click",()=>run(async()=>{reset();const p=draft(),d=await api({action:"prepare",...p});approval={...d,...p};set("summary","Verified eligible subscribers: "+d.count+" · opens shop homepage");set("reviewTitle",p.title);set("reviewBody",p.body);set("phrase",d.confirm);$("review").hidden=false;}));$("send").addEventListener("click",()=>run(async()=>{const a=approval;if(!ready||!a||Date.now()>=a.expiresAt||$("confirm").value!==a.confirm||draft().title!==a.title||draft().body!==a.body)return;const confirm=$("confirm").value;reset();ready=false;let offset=0;while(offset<a.count){const d=await api({action:"send",title:a.title,body:a.body,approval:a.approval,confirm,offset});if(d.count!==a.count||d.nextOffset!==Math.min(a.count,offset+10)||d.complete!==(d.nextOffset===a.count))throw Error("UNAVAILABLE");offset=d.nextOffset;set("result","Processed "+offset+" of "+a.count+" · accepted "+d.accepted+" · uncertain "+d.uncertain+" · skipped "+d.skipped+". Acceptance is not receipt.");if(d.uncertain>0&&!d.complete)throw Error("OUTCOME_UNKNOWN");} }));render();refresh();})();';


// OneSignal is isolated from Firebase and order dispatch. All calls require the existing owner session.
const OS_APP='25d16bf7-106c-49c4-a728-ea011b943504',OS_SEG='8a63377a-f07d-42a6-b8fd-2e308d1a3fab',OS_API='https://api.onesignal.com';
const OS_FILTER=Object.freeze({field:'tag',key:'ve_marketing',relation:'=',value:'1'});
const OS_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OS_COUNT=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const osPhrase=d=>d.target==='OWNER_TEST'?'SEND OWNER TEST':'SEND APPROVED CAMPAIGN';
function osParse(p){
 if(exact(p,['action'])&&p.action==='status')return p;
 const d=p?.draft;
 if(!exact(d,['title','body','target'])||!textField(d.title,48)||!textField(d.body,160)||!['PROMOTIONS','OWNER_TEST'].includes(d.target))throw Error('BAD_REQUEST');
 if(exact(p,['action','draft'])&&p.action==='prepare')return p;
 if(exact(p,['action','draft','approval','confirm'])&&p.action==='send'&&typeof p.approval==='string'&&p.approval.length<=2048&&typeof p.confirm==='string')return p;
 throw Error('BAD_REQUEST');
}
async function osRead(req){
 if(req.headers.has('content-encoding')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('TYPE');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');
 let n=0,out='';const d=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>4096){await reader.cancel();throw Error('BAD_REQUEST');}out+=d.decode(value,{stream:true});}return osParse(JSON.parse(out+d.decode()));}finally{reader.releaseLock();}
}
function osSegment(s){
 const p=s?.payload,f=p?.filters,n=OS_COUNT(s?.user_count_by_push);
 if(p?.id!==OS_SEG||p.name!=='Promotions - opted in'||p.status!=='active'||!Array.isArray(f)||f.length!==1||!exact(f[0],Object.keys(OS_FILTER))||!Object.entries(OS_FILTER).every(([k,v])=>f[0][k]===v)||n===null)throw Error('CONSENT_UNVERIFIED');
 return n;
}
function osHistory(d){
 if(!Array.isArray(d?.notifications)||d.notifications.length>25)throw Error('PROVIDER');
 return d.notifications.filter(x=>OS_UUID.test(x?.id||'')&&(!x.app_id||x.app_id===OS_APP)).map(x=>({kind:x.name==='VE_PROMOTION'?'Promotion':x.name==='VE_OWNER_TEST'?'Owner test':'Existing notification',date:OS_COUNT(x.queued_at),status:x.canceled===true?'Cancelled':x.completed_at?'Completed':'Queued',delivered:OS_COUNT(x.successful),failed:OS_COUNT(x.failed),clicks:OS_COUNT(x.converted)}));
}
async function osHandle(req,env,session,config,clock,fetcher){
 const key=env.ONESIGNAL_ADMIN_REST_KEY;
 if(typeof key!=='string'||key.length<32||key.length>512||!/^[-A-Za-z0-9_=.]+$/.test(key))return fail(503,'CONFIG');
 let p;try{p=await osRead(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
 const ownerId=env.ONESIGNAL_ADMIN_OWNER_SUBSCRIPTION_ID||'';
 const canTest=env.ONESIGNAL_ADMIN_OWNER_TEST_ENABLED==='true'&&OS_UUID.test(ownerId);
 const canSend=env.ONESIGNAL_ADMIN_PROMOTIONS_ENABLED==='true';
 const call=async(path,payload)=>{
  const r=await fetcher(OS_API+path,{method:payload?'POST':'GET',redirect:'error',headers:{Authorization:'Key '+key,Accept:'application/json',...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Error('PROVIDER');return r.json();
 };
 const audience=async()=>osSegment(await call('/apps/'+OS_APP+'/segments/'+OS_SEG+'?include_segment_detail=true'));
 try{
  if(p.action==='status'){
   const [a,h]=await Promise.allSettled([audience(),call('/notifications?app_id='+OS_APP+'&limit=25&offset=0')]);
   if(h.status!=='fulfilled')return fail(502,'PROVIDER');
   return reply(200,{ok:true,consentVerified:a.status==='fulfilled',count:a.status==='fulfilled'?a.value:null,canSend:canSend&&a.status==='fulfilled'&&a.value>0,canTest,history:osHistory(h.value)});
  }
  const d=p.draft,test=d.target==='OWNER_TEST';
  if(test?!canTest:!canSend)return fail(403,'SEND_DISABLED');
  const recipient=test?ownerId:'ve_marketing=1',binding=await SHA(JSON.stringify([OS_APP,session.hash,d,recipient]));
  if(p.action==='prepare'){
   const n=test?1:await audience();if(!n)return fail(409,'NO_AUDIENCE');
   const now=clock();if(now>=session.expiresAt)return fail(403,'OWNER');
   const meta={client:config.client,iat:now,exp:now+TTL,binding,n,id:crypto.randomUUID()};
   return reply(200,{ok:true,approval:await signed(config,'onesignal-approval',meta),expiresAt:Math.min(meta.exp,session.expiresAt),count:n,confirm:osPhrase(d)});
  }
  if(p.confirm!==osPhrase(d))return fail(400,'CONFIRM');
  const m=await openSigned(config,'onesignal-approval',p.approval,clock(),TTL);
  if(!exact(m,['client','iat','exp','binding','n','id'])||m.binding!==binding||!OS_UUID.test(m.id)||OS_COUNT(m.n)===null||m.n===0)return fail(409,'APPROVAL_EXPIRED');
  const n=test?1:await audience();if(!n||n!==m.n)return fail(409,'AUDIENCE_CHANGED');
  if(clock()>=m.exp||clock()>=session.expiresAt)return fail(409,'APPROVAL_EXPIRED');
  const payload={app_id:OS_APP,target_channel:'push',headings:{en:d.title},contents:{en:d.body},url:SHOP,name:test?'VE_OWNER_TEST':'VE_PROMOTION',idempotency_key:m.id,...(test?{include_subscription_ids:[ownerId]}:{filters:[{...OS_FILTER}]})};
  // One explicit call, no automatic retry. Provider idempotency covers replay of this approval.
  let result;try{result=await call('/notifications',payload);}catch{return fail(502,'SEND_UNCERTAIN');}
  if(!OS_UUID.test(result?.id||''))return fail(502,'SEND_UNCERTAIN');
  return reply(200,{ok:true,accepted:true});
 }catch(e){return fail(502,e?.message==='CONSENT_UNVERIFIED'?'CONSENT_UNVERIFIED':'PROVIDER');}
}
const OS_HTML='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>OneSignal · Vishwakarma Enterprises</title><link rel="stylesheet" href="/console.css"><script defer src="/onesignal.js"></script></head><body><header><strong>Vishwakarma Enterprises</strong><a href="/">Firebase campaigns</a><a href="'+ADMIN+'">← Notification Centre</a></header><main><h1>OneSignal notifications</h1><p>Promotions only for opted-in subscribers. Order notifications are managed separately. Do not send the same promotion through both providers.</p><form method="post" action="/auth/logout"><button type="submit">Sign out</button></form><div id="state" role="status">Checking connection…</div><button id="refresh" type="button">Refresh status</button><section><h2>Compose campaign</h2><label for="target">Audience</label><select id="target"><option value="PROMOTIONS">Marketing opt-in only</option><option value="OWNER_TEST">Owner device test</option></select><label for="title">Title</label><input id="title" maxlength="48" autocomplete="off"><label for="body">Message</label><textarea id="body" maxlength="160" rows="4" autocomplete="off"></textarea><p>Opens the shop homepage. Do not include private customer or order details.</p><button id="prepare" type="button" disabled>Review campaign</button><div id="review" hidden><h3>Confirm the reviewed message</h3><p id="summary"></p><strong id="reviewTitle"></strong><p id="reviewBody"></p><label for="confirm">Type <code id="phrase"></code></label><input id="confirm" autocomplete="off" spellcheck="false"><button id="send" type="button" disabled>Approve and send</button></div><p id="result" role="status"></p></section><section><h2>Recent OneSignal activity</h2><div id="history"></div><p>Provider acceptance is not proof of receipt. An uncertain send is never automatically retried.</p></section></main></body></html>';
const OS_JS=String.raw`(()=>{"use strict";
const $=id=>document.getElementById(id),set=(id,t)=>{$(id).textContent=t;};
let busy=false,state=null,approval=null,uncertain=false;
const draft=()=>({title:$("title").value.trim(),body:$("body").value.trim(),target:$("target").value});
const ready=()=>!uncertain&&(draft().target==="OWNER_TEST"?state?.canTest:state?.canSend);
const reset=()=>{approval=null;$("review").hidden=true;$("confirm").value="";};
const render=()=>{$("refresh").disabled=busy;$("prepare").disabled=busy||!ready()||!draft().title||!draft().body;$("send").disabled=busy||!ready()||!approval||Date.now()>=approval.expiresAt||$("confirm").value!==approval.confirm;};
async function api(p){const r=await fetch("/api/onesignal",{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(p),signal:AbortSignal.timeout(30000)});const d=await r.json();if(!r.ok||d?.ok!==true)throw Error(d?.code||"UNAVAILABLE");return d;}
const messages={CONFIG:"Owner connection credential not configured.",OWNER:"Session expired. Sign in again.",SEND_DISABLED:"Sending is not enabled.",CONSENT_UNVERIFIED:"Marketing consent could not be verified.",NO_AUDIENCE:"No opted-in subscribers.",AUDIENCE_CHANGED:"Audience changed. Review again.",APPROVAL_EXPIRED:"Approval expired. Review again."};
async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch(e){state=null;reset();set("result",uncertain?"Outcome may be unknown. Check provider history before reopening; do not retry.":messages[e.message]||"Operation incomplete. Refresh status.");}finally{busy=false;render();}}
function refresh(){return run(async()=>{reset();const d=await api({action:"status"});state=d;set("state",(d.consentVerified?"Marketing opt-in: "+d.count+" subscribed push devices. ":"Marketing consent unverified. ")+(d.canSend?"Promotions ready for approval.":d.canTest?"Owner test only.":"Sending disabled."));const h=$("history");h.replaceChildren();for(const x of d.history){const e=document.createElement("p");e.textContent=(x.date?new Date(x.date*1000).toLocaleString():"—")+" · "+x.kind+" · "+x.status+" · successful "+(x.delivered??"—")+" · failed "+(x.failed??"—")+" · clicks "+(x.clicks??"—");h.append(e);}if(!d.history.length)set("history","No activity.");if(!uncertain)set("result","");});}
for(const k of ["title","body","target"])$(k).addEventListener("input",()=>{reset();render();});
$("confirm").addEventListener("input",render);$("refresh").addEventListener("click",refresh);
$("prepare").addEventListener("click",()=>run(async()=>{reset();const p=draft(),d=await api({action:"prepare",draft:p});if(JSON.stringify(p)!==JSON.stringify(draft()))return;approval={...d,draft:p};set("summary",p.target==="OWNER_TEST"?"Only the configured owner device.":"Estimated opted-in push audience: "+d.count+". Audience membership may change.");set("reviewTitle",p.title);set("reviewBody",p.body);set("phrase",d.confirm);$("review").hidden=false;}));
$("send").addEventListener("click",()=>run(async()=>{const a=approval,confirm=$("confirm").value;if(!ready()||!a||Date.now()>=a.expiresAt||confirm!==a.confirm||JSON.stringify(draft())!==JSON.stringify(a.draft))return;reset();uncertain=true;await api({action:"send",draft:a.draft,approval:a.approval,confirm});uncertain=false;state=null;set("result","Accepted by OneSignal. Acceptance is not receipt. Refresh status before another campaign.");}));
render();refresh();})();`;

// Local-only draft transport: fragments never reach the server. No approval or credential imported.
function draftPage(html,provider){return html.replace('<body>','<body data-draft-provider="'+provider+'">').replace('</head>','<script defer src="/draft.js"></script></head>').replace('<main>','<main><p id="draftNotice" role="status"></p>');}
const DRAFT_JS="(()=>{\n\"use strict\";\nconst KEY=\"ve-notification-draft-v1\",TTL=600000,provider=document.body.dataset.draftProvider,notice=document.getElementById(\"draftNotice\");\nconst say=s=>{if(notice)notice.textContent=s;};\nconst validText=(s,n)=>typeof s===\"string\"&&s===s.trim()&&s.length>0&&Array.from(s).length<=n&&!/[\\u0000-\\u001f\\u007f\\u202a-\\u202e\\u2066-\\u2069\\ud800-\\udfff]/u.test(s)&&!/(https?:\\/\\/|www\\.)/i.test(s);\nconst valid=d=>d&&Object.keys(d).length===5&&d.v===1&&[\"firebase\",\"onesignal\"].includes(d.provider)&&validText(d.title,48)&&validText(d.body,160)&&[\"PROMOTIONS\",\"OWNER_TEST\"].includes(d.target)&&(d.provider!==\"firebase\"||d.target===\"PROMOTIONS\");\nlet pending=null;const now=Date.now();\nif(location.hash.startsWith(\"#ve-draft=\")){\n const fragment=location.hash.slice(10);\n try{\n  history.replaceState(null,\"\",location.pathname+location.search);\n  sessionStorage.removeItem(KEY);\n  if(fragment.length>12000)throw Error(\"LIMIT\");\n  const d=JSON.parse(decodeURIComponent(fragment));if(!valid(d))throw Error(\"INVALID\");\n  pending={draft:d,expires:now+TTL};sessionStorage.setItem(KEY,JSON.stringify(pending));\n }catch{if(!pending){say(\"Draft not imported. Return to Notification Centre and reopen the composer.\");return;}if(provider===\"login\"){say(\"Draft storage unavailable. Sign in first, then reopen your draft.\");return;}}\n}else{\n try{const stored=sessionStorage.getItem(KEY);if(stored)pending=JSON.parse(stored);}catch{}\n}\nif(!pending)return;\nif(!valid(pending.draft)||!Number.isSafeInteger(pending.expires)||pending.expires<=now||pending.expires>now+TTL){try{sessionStorage.removeItem(KEY);}catch{}say(\"Draft expired or invalid. Return to Notification Centre.\");return;}\nif(provider===\"login\"){say(\"Draft saved for this tab. Sign in to continue.\");return;}\nconst d=pending.draft;\nif(provider!==d.provider){location.replace(d.provider===\"firebase\"?\"/\":\"/onesignal\");return;}\nconst title=document.getElementById(\"title\"),body=document.getElementById(\"body\"),target=document.getElementById(\"target\");\nif(!title||!body||title.readOnly||body.readOnly||d.provider===\"onesignal\"&&!target){try{sessionStorage.removeItem(KEY);}catch{}return;}\ntry{sessionStorage.removeItem(KEY);}catch{}\ntitle.value=d.title;body.value=d.body;if(target)target.value=d.target;\nfor(const field of [title,body,target].filter(Boolean))field.dispatchEvent(new Event(\"input\",{bubbles:true}));\nsay(\"Draft imported from Notification Centre. Review the message and audience before approving. Nothing sent.\");\n})();";
