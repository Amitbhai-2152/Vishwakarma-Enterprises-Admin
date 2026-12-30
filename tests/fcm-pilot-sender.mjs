import assert from 'node:assert/strict';
import {generateKeyPairSync,verify as signatureVerify} from 'node:crypto';
import {createFcmHandler} from '../netlify/functions/admin-fcm-pilot.mjs';
import {PROJECT,PILOT} from '../netlify/functions/lib/fcm-pilot-sender.mjs';
const SITE='https://leafy-panda-558fad.netlify.app',ctx={deploy:{context:'production'}};
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const env={FCM_PILOT_OWNER_SEND_ENABLED:'true',FCM_PILOT_OWNER_TOKEN:'fake:owner-test-device-token-'.padEnd(80,'x'),FCM_PILOT_APPROVAL_SECRET:'test-only-secret-'.padEnd(64,'x'),FCM_PILOT_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',project_id:PROJECT,client_email:'pilot-sender@'+PROJECT+'.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})})};
let now=1798590000000;const calls=[],entries=new Map();
const db={setJSON:async(k,v,o)=>{if(o?.onlyIfNew&&entries.has(k))return {modified:false};entries.set(k,v);return {modified:true};}};
let provider='ok',oauth=true;
const fetcher=async(url,opt)=>{
 assert.equal(opt.redirect,'error');calls.push(url);
 if(url==='https://oauth2.googleapis.com/token'){
  const jwt=opt.body.get('assertion').split('.');
  assert(signatureVerify('RSA-SHA256',Buffer.from(jwt.slice(0,2).join('.')),publicKey,Buffer.from(jwt[2],'base64url')));
  const claims=JSON.parse(Buffer.from(jwt[1],'base64url'));
  assert.equal(claims.scope,'https://www.googleapis.com/auth/firebase.messaging');
  assert.equal(claims.aud,url);assert.equal(claims.exp-claims.iat,300);
  return oauth?Response.json({access_token:'mock-bearer',token_type:'Bearer'}):new Response('private',{status:401});
 }
 assert.equal(url,'https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send');
 assert.equal(opt.headers.Authorization,'Bearer mock-bearer');
 const msg=JSON.parse(opt.body).message;assert.equal(msg.token,env.FCM_PILOT_OWNER_TOKEN);
 assert.deepEqual(Object.keys(msg).sort(),['notification','token','webpush']);
 assert.equal(msg.webpush.fcm_options.link,PILOT);
 if(provider==='throw')throw Error('private provider response');
 if(provider==='unregistered')return Response.json({error:{details:[{'@type':'type.googleapis.com/google.firebase.fcm.v1.FcmError',errorCode:'UNREGISTERED'}]}},{status:404});
 return Response.json({name:'projects/'+PROJECT+'/messages/mock-123'});
};
const make=(o={})=>createFcmHandler({env,verifyAdmin:async()=>true,readOwner:async()=>({login:'Amitbhai-2152',sessionExp:now+1000000,accessExpiresAt:0}),clock:()=>now,fetcher,store:async()=>db,...o});
const req=(p,origin=SITE,cookie='ve_admin_session=abc; ve_github_session=xyz',headerOrigin=origin)=>new Request(origin+'/api/admin-fcm-pilot',{method:'POST',headers:{'Content-Type':'application/json',Origin:headerOrigin,'Sec-Fetch-Site':'same-origin',Cookie:cookie},body:JSON.stringify(p)});
const run=async(p,h=make(),r=req(p),c=ctx)=>{const response=await h(r,c);assert.match(response.headers.get('Cache-Control'),/no-store/);const result=await response.json();assert(!JSON.stringify(result).includes(env.FCM_PILOT_OWNER_TOKEN));assert(!JSON.stringify(result).includes('mock-bearer'));return {...result,status:response.status};};
const draft={title:'VE test',body:'परीक्षण'};
for(const [h,r,c,code] of [
 [make(),req({action:'status'},'https://deploy-preview-45--leafy-panda-558fad.netlify.app'),ctx,'PREVIEW'],
 [make(),req({action:'status'}),{deploy:{context:'deploy-preview'}},'PREVIEW'],
 [make(),req({action:'status'},SITE,'abc','https://evil.test'),ctx,'ORIGIN'],
 [make({verifyAdmin:async()=>false}),req({action:'status'}),ctx,'AUTH'],
 [make({readOwner:async()=>({login:'not-owner'})}),req({action:'status'}),ctx,'OWNER'],
 [make({env:{}}),req({action:'status'}),ctx,'DISABLED'],
 [make({env:{...env,FCM_PILOT_SERVICE_ACCOUNT_JSON:'{}'}}),req({action:'status'}),ctx,'CONFIG']
])assert.equal((await run(null,h,r,c)).code,code);
assert.equal((await run({action:'status'})).configured,true);
for(const d of [{...draft,target:'ALL'},{...draft,token:'override'},{...draft,body:'a\nb'},{...draft,title:'x'.repeat(49)}])assert.equal((await run({action:'prepare',draft:d})).code,'BAD_REQUEST');
const prepare=async()=>({action:'send',draft,approval:(await run({action:'prepare',draft})).approval.token});
let send=await prepare();assert.equal(calls.length,0);
assert.equal((await run({...send,draft:{...draft,body:'altered'}})).code,'APPROVAL_EXPIRED');
assert.equal((await run(send,make(),req(send,SITE,'ve_admin_session=other; ve_github_session=xyz'))).code,'APPROVAL_EXPIRED');
assert.equal((await run(send,make({env:{...env,FCM_PILOT_OWNER_TOKEN:'y'.repeat(80)}}))).code,'APPROVAL_EXPIRED');
assert.equal(calls.length,0);
oauth=false;assert.equal((await run(send)).code,'AUTH_PROVIDER');assert.equal(entries.size,0);oauth=true;
const results=await Promise.all([run(send),run(send)]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(results.filter(r=>r.code==='ALREADY_ATTEMPTED').length,1);
const posts=()=>calls.filter(x=>x.includes('messages:send')).length;assert.equal(posts(),1);
assert.equal((await run(await prepare())).code,'RATE_LIMIT');assert.equal(posts(),1);
now+=60001;send=await prepare();assert.equal((await run(send,make({store:async()=>{throw Error('private');}}))).code,'STORE');assert.equal(posts(),1);
provider='throw';assert.equal((await run(send)).code,'SEND_UNCERTAIN');assert.equal((await run(send)).code,'ALREADY_ATTEMPTED');assert.equal(posts(),2);
now+=60001;provider='unregistered';send=await prepare();assert.equal((await run(send)).code,'UNREGISTERED');assert.equal(posts(),3);
now+=300001;assert.equal((await run(send)).code,'APPROVAL_EXPIRED');assert.equal(posts(),3);
assert(!JSON.stringify([...entries]).includes(env.FCM_PILOT_OWNER_TOKEN));assert(!JSON.stringify([...entries]).includes(draft.body));
console.log('PASS: FCM pilot server JWT, owner/preview/flag checks, exact single recipient, session/draft/recipient binding, atomic replay claim, rate limit, expiry, uncertain send, unregistered token and no secrets in response/storage; mocked provider only.');
