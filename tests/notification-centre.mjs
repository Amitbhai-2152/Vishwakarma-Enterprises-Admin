import assert from 'node:assert/strict';
import fs from 'node:fs';
import {APP,SEGMENT,FILTER,PUBLIC,checkSegment,historyModel} from '../netlify/functions/lib/notification-model.mjs';
import {createNotificationHandler} from '../netlify/functions/admin-notifications.mjs';
const SITE='https://leafy-panda-558fad.netlify.app',context={deploy:{context:'production'}};
const key='test-only-mock-key-not-real-123456789',ownerId='997ef1fc-9999-4999-8999-abcdef012345',msgId='aaaa1111-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const env={NOTIFICATIONS_PROD_ENABLED:'true',NOTIFICATIONS_SEND_ENABLED:'true',NOTIFICATIONS_PROMOTIONS_ENABLED:'true',NOTIFICATIONS_OWNER_TEST_ENABLED:'true',NOTIFICATIONS_OWNER_TEST_SUBSCRIPTION_ID:ownerId,NOTIFICATIONS_PROD_REST_KEY:key};
let now=1000000,calls=[],size=2,filters=[{...FILTER}],sentId=null,providerFail=false;
const segment=()=>({payload:{id:SEGMENT,name:'Promotions - opted in',status:'active',filters},user_count_by_push:size});
const history={notifications:[{id:msgId,app_id:APP,name:'VE_PROMOTION',headings:{en:'PRIVATE'},url:'https://example.com/#private',successful:2,failed:0,converted:1,queued_at:1700000000,completed_at:1700000001}]};
const mock=async(url,opts)=>{
 assert.equal(opts.headers.Authorization,'Key '+key);assert.equal(opts.redirect,'error');calls.push([url,opts.method,opts.body&&JSON.parse(opts.body)]);
 if(url.includes('/segments/'))return Response.json(segment());
 if(opts.method==='GET')return Response.json(history);
 if(providerFail)return new Response('private error',{status:500});
 return Response.json({id:sentId??msgId});
};
const make=(over={})=>createNotificationHandler({env,verifyAdmin:async()=>true,readOwner:async()=>({login:'Amitbhai-2152',sessionExp:now+999999,accessExpiresAt:0}),clock:()=>now,fetcher:mock,...over});
const req=(payload,origin=SITE,cookie='ve_admin_session=abc; ve_github_session=xyz',headerOrigin=origin)=>new Request(origin+'/api/admin-notifications',{method:'POST',headers:{'Content-Type':'application/json',Origin:headerOrigin,'Sec-Fetch-Site':'same-origin',Cookie:cookie},body:JSON.stringify(payload)});
const run=async(p,handler=make(),r=req(p),ctx=context)=>{const response=await handler(r,ctx);assert.match(response.headers.get('Cache-Control'),/no-store/);return {status:response.status,...await response.json()};};
const draft={title:'नई ऑफर',body:'दुकान की वेबसाइट देखें।',target:'PROMOTIONS'},prepare={action:'prepare',draft};
for(const [handler,r,ctx,status] of [[make(),req({action:'status'},'https://deploy-preview-45--leafy-panda-558fad.netlify.app'),context,403],[make(),req({action:'status'}),{deploy:{context:'deploy-preview'}},403],[make(),req({action:'status'},SITE,'abc','https://evil.test'),context,403],[make({verifyAdmin:async()=>false}),req({action:'status'}),context,401],[make({readOwner:async()=>null}),req({action:'status'}),context,403],[make({env:{}}),req({action:'status'}),context,403]]){
 assert.equal((await run(null,handler,r,ctx)).status,status);
}
assert.equal(calls.length,0);
const s=await run({action:'status'});assert.equal(s.count,2);assert.equal(s.history.length,1);assert(!JSON.stringify(s).includes('PRIVATE'));assert(!JSON.stringify(s).includes('example.com'));
assert.equal(checkSegment(segment()),2);assert.throws(()=>checkSegment({...segment(),payload:{...segment().payload,filters:[{...FILTER},{operator:'OR'}]}}));assert.throws(()=>checkSegment({...segment(),user_count_by_push:-1}));
assert.equal(historyModel({notifications:[{id:msgId,app_id:ownerId}]}).length,0);
for(const bad of [{...draft,target:'ALL'},{...draft,url:'https://evil.test'},{...draft,title:'a'.repeat(49)},{...draft,body:'a\nb'}])assert.equal((await run({action:'prepare',draft:bad})).status,400);
const off=make({env:{...env,NOTIFICATIONS_PROMOTIONS_ENABLED:'false'}});assert.equal((await run(prepare,off)).status,403);
const a=await run(prepare);assert(a.ok);assert.equal(a.approval.count,2);
const send={action:'send',draft,approval:a.approval.token,confirm:'SEND APPROVED CAMPAIGN'};
for(const payload of [{...send,confirm:'yes'},{...send,draft:{...draft,body:'different'}},{...send,approval:'tampered'},{...send,url:'https://evil.test'}])assert((await run(payload)).status>=400);
assert.equal((await run(send,make(),req(send,SITE,'ve_admin_session=another; ve_github_session=xyz'))).code,'APPROVAL_EXPIRED');
size=3;assert.equal((await run(send)).code,'AUDIENCE_CHANGED');size=2;
filters=[{...FILTER,value:'0'}];assert.equal((await run(send)).code,'CONSENT_UNVERIFIED');filters=[{...FILTER}];
assert.equal(calls.filter(c=>c[1]==='POST').length,0);
assert.equal((await run(send)).id,msgId);assert.equal((await run(send)).id,msgId);
const posts=calls.filter(c=>c[1]==='POST');assert.equal(posts.length,2);assert.deepEqual(posts[0],posts[1]);assert.deepEqual(posts[0][2].filters,[FILTER]);assert.equal(posts[0][2].app_id,APP);assert.equal(posts[0][2].url,PUBLIC);assert(!('included_segments' in posts[0][2]));assert(!('include_subscription_ids' in posts[0][2]));assert(!('send_after' in posts[0][2]));
providerFail=true;assert.equal((await run(send)).code,'SEND_UNCERTAIN');providerFail=false;
now+=300001;assert.equal((await run(send)).code,'APPROVAL_EXPIRED');
const testDraft={...draft,target:'OWNER_TEST'},t=await run({action:'prepare',draft:testDraft},off);assert(t.ok);const testSend={action:'send',draft:testDraft,approval:t.approval.token,confirm:'SEND OWNER TEST'};assert.equal((await run(testSend,off)).id,msgId);
const last=calls.at(-1)[2];assert.deepEqual(last.include_subscription_ids,[ownerId]);assert(!('filters' in last));assert.equal((await run(testSend,make({env:{...env,NOTIFICATIONS_OWNER_TEST_SUBSCRIPTION_ID:msgId}}))).code,'APPROVAL_EXPIRED');
const html=fs.readFileSync(new URL('../notifications.html',import.meta.url),'utf8');assert.match(html,/workspace-assets\/business-logo.png/);assert.match(html,/notifications.mjs/);
const client=fs.readFileSync(new URL('../notifications.mjs',import.meta.url),'utf8');assert.match(client,/if\(!live\).*samples/);assert.doesNotMatch(client,/innerHTML|localStorage|sessionStorage|api.onesignal.com/);
console.log('PASS: notification owner and preview isolation, opt-in filter, strict drafts, distinct send flags, session-bound approval, expiry, changed consent/count, identical idempotency, owner test isolation, provider history redaction, no live requests.');

await import("./fcm-pilot-sender.mjs");
