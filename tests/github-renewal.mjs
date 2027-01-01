import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {withGithubRenewal} from '../netlify/functions/lib/github-renewal.mjs';
import {makeAdminCookie,makeGithubCookie,readGithubSession,REPO_OWNER} from '../netlify/functions/lib/session.mjs';
globalThis.crypto??=webcrypto;
process.env.ADMIN_PASSWORD='fixture-admin-only';
process.env.GITHUB_CLIENT_SECRET='fixture-oauth-secret';
const env={CONTEXT:'production',GITHUB_CLIENT_ID:'fixture-id',GITHUB_CLIENT_SECRET:'fixture-oauth-secret'};
const site='https://leafy-panda-558fad.netlify.app',ctx={deploy:{context:'production'}};
const now=Date.now(),session={login:REPO_OWNER,sessionExp:now+7*86400000,accessExpiresAt:now-1000,refreshExpiresAt:now+86400000,accessToken:'fixture-expired',refreshToken:'fixture-old-refresh'};
const template=new Request(site+'/api/admin-test');
const admin=(await makeAdminCookie(template,process.env.ADMIN_PASSWORD)).split(';')[0];
async function req(s=session,origin=site,includeAdmin=true){
 const old=(await makeGithubCookie(template,s)).split(';')[0];
 return new Request(site+'/api/admin-test',{method:'POST',headers:{origin,cookie:(includeAdmin?admin+'; ':'')+old,'content-type':'application/json'},body:'{"action":"fixture"}'});
}
const keys=new Set();
let rotations=0,calls=0;
const claims=async()=>({async setJSON(key,value,{onlyIfNew}){
 assert.equal(onlyIfNew,true);assert.match(key,/^rotation\/[a-f0-9]{64}$/);assert.deepEqual(Object.keys(value),['expiresAt']);
 if(keys.has(key))return {modified:false};keys.add(key);return {modified:true};
}});
const fetcher=async(url,o)=>{
 if(url.includes('/login/oauth/')){
  rotations++;assert.equal(o.body.get('refresh_token'),session.refreshToken);
  return Response.json({access_token:'fixture-renewed',refresh_token:'fixture-new-refresh',expires_in:28800,refresh_token_expires_in:15897600});
 }
 assert.equal(o.headers.Authorization,'Bearer fixture-renewed');
 return Response.json(url.endsWith('/user')?{login:REPO_OWNER}:{permissions:{push:true}});
};
const handler=async request=>{
 calls++;const s=await readGithubSession(request);assert.equal((await request.json()).action,'fixture');
 return Response.json({ok:true,renewed:s?.accessToken==='fixture-renewed',absoluteExpiry:s?.sessionExp});
};
const wrap=withGithubRenewal(handler,{env,claims,fetcher});
const valid=await wrap(await req({...session,accessExpiresAt:now+3600000}),ctx);
assert.equal((await valid.json()).renewed,false);assert.equal(rotations,0);
await wrap(await req(session,site,false),ctx);assert.equal(rotations,0);
await wrap(await req(session,'https://other.example'),ctx);assert.equal(rotations,0);
await wrap(await req(session),{deploy:{context:'deploy-preview'}});assert.equal(rotations,0);
const before=calls;
const [a,b]=await Promise.all([wrap(await req(),ctx),wrap(await req(),ctx)]);
const good=a.status===200?a:b,blocked=a.status===409?a:b;
assert.equal(good.status,200);assert.equal(blocked.status,409);assert.equal(rotations,1);assert.equal(calls,before+1);
const result=await good.json();assert.equal(result.renewed,true);assert.equal(result.absoluteExpiry,session.sessionExp);
const cookie=good.headers.get('set-cookie');assert.ok(cookie.includes('HttpOnly'));assert.ok(cookie.includes('Secure'));assert.ok(!cookie.includes('fixture-renewed'));
const renewed=await readGithubSession(new Request(site,{headers:{cookie:cookie.split(';')[0]}}));assert.equal(renewed.refreshToken,'fixture-new-refresh');assert.equal(renewed.sessionExp,session.sessionExp);
assert.equal(blocked.headers.has('set-cookie'),false);
const unavailable=withGithubRenewal(handler,{env,claims:async()=>{throw Error('fixture')},fetcher});
assert.equal((await unavailable(await req(),ctx)).status,503);assert.equal(calls,before+1);
const denied=withGithubRenewal(handler,{env,claims:async()=>({setJSON:async()=>({modified:true})}),fetcher:async(u,o)=>u.endsWith('/user')?Response.json({login:'wrong'}):fetcher(u,o)});
assert.equal((await denied(await req(),ctx)).status,401);assert.equal(calls,before+1);
const uncertain=withGithubRenewal(async()=>{throw Error('fixture');},{env,claims:async()=>({setJSON:async()=>({modified:true})}),fetcher});
const failed=await uncertain(await req(),ctx);assert.equal(failed.status,503);assert.ok(failed.headers.has('set-cookie'));
console.log('PASS: expiration, auth and origin boundaries, one rotation, unchanged absolute expiry, no automatic action retry.');
