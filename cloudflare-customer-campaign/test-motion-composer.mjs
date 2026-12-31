import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createCampaignWorker} from './worker-motion-composer-release.mjs';
const host='https://ve-fcm-customer-admin.navodaya2152.workers.dev';
const now=1798690000000,env={FCM_CUSTOMER_CAMPAIGN_ADMIN_ENABLED:'true',FCM_CUSTOMER_GITHUB_CLIENT_ID:'mockGitHubClient1234',FCM_CUSTOMER_GITHUB_CLIENT_SECRET:'mockGitHubSecretNeverReal123456',FCM_CUSTOMER_ADMIN_SESSION_KEY:'ab'.repeat(32)};
const payload={client:env.FCM_CUSTOMER_GITHUB_CLIENT_ID,iat:now-1,exp:now-1+900000,sid:'01'.repeat(32),owner:217868949};
const part=Buffer.from(JSON.stringify(payload)).toString('base64url'),mac=createHmac('sha256',Buffer.from(env.FCM_CUSTOMER_ADMIN_SESSION_KEY,'hex')).update('ve-fcm-admin-auth-v1:session:'+part).digest('hex'),cookie='__Host-ve-fcm-session='+part+'.'+mac;
const worker=createCampaignWorker({releaseApproved:true,sendApproved:true,clock:()=>now,fetcher:async()=>assert.fail('No live calls during UI testing')});
const get=(path,auth=false)=>worker.fetch(new Request(host+path,{headers:auth?{Cookie:cookie}:{}}),env,{});
for(const path of ['/','/onesignal']){
 const res=await get(path,true),html=await res.text();
 assert.equal(res.status,200);assert.match(res.headers.get('Content-Security-Policy'),/script-src 'self'; style-src 'self'/);
 assert(!res.headers.get('Content-Security-Policy').includes('unsafe-inline'));
 for(const id of ['title','body','prepare','review','confirm','phrase','send','previewTitle','previewBody','refresh','state','history','result'])assert.equal(html.split('id="'+id+'"').length,2,id);
 assert.match(html,/id="send" type="button" disabled/);
 assert.match(html,/id="prepare" type="button" disabled/);
 assert.match(html,/src="\/gsap-core.js"/);assert.match(html,/src="\/gsap-scroll.js"/);
 assert.match(html,/src="\/console-motion.js"/);
 assert(!/src="https?:/i.test(html));assert.match(html,/data-draft-provider="(?:firebase|onesignal)"/);
}
for(const path of ['/gsap-core.js','/gsap-scroll.js','/console-motion.js','/console.js','/onesignal.js']){
 assert.equal((await get(path)).status,403);
 const res=await get(path,true);assert.equal(res.status,200);const js=await res.text();new Function(js);
 if(path.startsWith('/gsap-'))assert.match(js,/3\.13\.0/);
}
const login=await (await get('/')).text();assert.match(login,/Sign in with GitHub/);assert.doesNotMatch(login,/id="send"/);
console.log('PASS: both owner-only composers, secure same-origin GSAP routes, no CSP relaxation, exact review and send controls, login protection, and draft provider markers.');
