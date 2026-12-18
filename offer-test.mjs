import assert from 'node:assert/strict';
import {validateOffers,evaluateOffers} from './offer-model.mjs';
import {validateOfferDisplay,publicCouponRules} from './offer-visibility.mjs';
import {createOfferHandler,validatePublish} from './netlify/functions/admin-offers-publish.mjs';
import {makeAdminCookie,makeGithubCookie} from './netlify/functions/lib/session.mjs';

const site='https://leafy-panda-558fad.netlify.app',endpoint=site+'/api/admin-offers-publish';
const path='data/offers.json',file='https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/'+path;
const a={id:'SAVE',active:true,mode:'code',code:'SAVE',kind:'percent',value:1000,minSubtotalPaise:10000,maxDiscountPaise:12500,startAt:'2026-12-01T00:00:00.000Z',endAt:'2027-01-01T00:00:00.000Z',visibility:'public'};
const auto={...a,id:'AUTO',mode:'automatic',code:null,kind:'fixed',value:15000,maxDiscountPaise:null,startAt:null,endAt:null,visibility:'unlisted'};
const doc={schemaVersion:1,offers:[a]};
const sha='a'.repeat(40),next='b'.repeat(40),commit='c'.repeat(40);
let count=0;
function check(condition,label){assert.ok(condition,label);count++}
function equal(actual,expected,label){assert.deepEqual(actual,expected,label);count++}
const quote=(rules,n,code='SAVE',time=a.startAt,flags={})=>evaluateOffers(validateOffers({schemaVersion:1,offers:rules}),code,{subtotalPaise:n,...flags},true,Date.parse(time));
equal(quote([a],9999).status,'minimum','minimum');
equal(quote([a],200000).discountPaise,12500,'cap');
equal(quote([a],200000,'SAVE',a.endAt).status,'expired','expiry');
equal(quote([a],200000,'SAVE','2026-11-30T23:59:59.999Z').status,'early','scheduled');
equal(quote([a],10000,'save').netPaise,9000,'normalized code');
equal(quote([a],200000,'invalid').discountPaise,0,'invalid');
equal(quote([a,auto],200000).discountPaise,15000,'best offer, no stacking');
equal(quote([a,auto],200000).status,'better-auto','automatic winner');
equal(quote([auto],10000,'').netPaise,0,'no negative total');
equal(quote([{...a,active:false}],200000).discountPaise,0,'disabled');
for(const f of ['blocked','changed','overflow','missing'])equal(quote([a,auto],200000,'SAVE',a.startAt,{[f]:true}).discountPaise,0,f);
for(const invalid of [[a,a],[{...a,value:10001}],[{...a,value:0}],[{...a,maxDiscountPaise:0}],[{...a,startAt:a.endAt}],[{...a,active:'true'}],[{...a,code:'<img>'}],[{...a,id:'BAD ID'}],[{...a,code:'save'}],[{...a,startAt:'2026-02-30T00:00:00.000Z'}]]){
  assert.throws(()=>validateOffers({schemaVersion:1,offers:invalid}));count++;
}
assert.throws(()=>validatePublish({baseSha:sha,confirm:true,document:{...doc,offers:[{...a,secret:'x'}]}}));count++;
assert.throws(()=>validatePublish({baseSha:sha,confirm:true,document:doc,repository:'another'}));count++;
equal(validatePublish({baseSha:sha,confirm:true,document:doc}),doc,'valid document');
const {visibility:omitted,...legacy}=a;
equal(validatePublish({baseSha:sha,confirm:true,document:{schemaVersion:1,offers:[legacy]}}).offers[0].visibility,'unlisted','old data stays unlisted');
equal(publicCouponRules(validateOfferDisplay(doc,validateOffers),Date.parse(a.startAt)).length,1,'public scheduled code');
equal(publicCouponRules(validateOfferDisplay({schemaVersion:1,offers:[{...a,visibility:'unlisted'}]},validateOffers),Date.parse(a.startAt)).length,0,'not listed');
equal(publicCouponRules(validateOfferDisplay(doc,validateOffers),Date.parse(a.endAt)).length,0,'expired not listed');
for(const offer of [{...a,visibility:'secret'},{...a,visibility:'<img>'},{...auto,visibility:'public'}]){
  assert.throws(()=>validatePublish({baseSha:sha,confirm:true,document:{schemaVersion:1,offers:[offer]}}));count++;
}

process.env.ADMIN_PASSWORD='test-only-password';
process.env.GITHUB_CLIENT_SECRET='test-only-client-secret';
const seed=new Request(endpoint);
const signed=(await makeAdminCookie(seed,process.env.ADMIN_PASSWORD)).split(';')[0];
const session=await makeGithubCookie(seed,{login:'Amitbhai-2152',sessionExp:Date.now()+60000,accessToken:'test-token'});
const github=session.split(';')[0],cookies=signed+'; '+github;
check(session.includes('HttpOnly')&&session.includes('Secure')&&session.includes('SameSite=Lax'),'cookie properties');
const env={CONTEXT:'production'};
let reads=0,writes=0,scenario='normal';
const handler=createOfferHandler({env,fetch:async(url,options)=>{
  check(url===file+'?ref=main'||url===file,'fixed repository and path');
  equal(options.headers.Authorization,'Bearer test-token','server credential');
  equal(options.redirect,'error','no redirects');
  if(options.method==='GET'){
    reads++;
    if(scenario==='denied')return Response.json({message:'private error'}, {status:403});
    return Response.json({type:'file',path,sha,encoding:'base64',content:scenario==='noop'?Buffer.from(JSON.stringify(validatePublish({baseSha:sha,confirm:true,document:doc}),null,2)+'\n').toString('base64'):'e30='});
  }
  equal(options.method,'PUT','only contents PUT');
  writes++;
  const b=JSON.parse(options.body);
  equal(b.branch,'main','fixed branch');equal(b.sha,sha,'compare-and-swap');equal(JSON.parse(Buffer.from(b.content,'base64').toString()),doc,'validated document');
  if(scenario==='race')return Response.json({message:'secret internal error'}, {status:409});
  if(scenario==='unknown')return Response.json({content:{sha:next,path}}, {status:200});
  return Response.json({content:{sha:next,path},commit:{sha:commit}});
}});
const good={confirm:true,baseSha:sha,document:doc};
const post=(opts={})=>handler(new Request(opts.url||endpoint,{method:opts.method||'POST',headers:{'Content-Type':'application/json',origin:site,'sec-fetch-site':'same-origin',cookie:cookies,...opts.headers},...(opts.method==='GET'?{}:{body:opts.raw??JSON.stringify(opts.body??good)})}));
equal((await post({method:'GET'})).status,405,'method');
equal((await post({url:'https://deploy-preview-11--leafy-panda-558fad.netlify.app/api/admin-offers-publish'})).status,403,'preview');
env.CONTEXT='branch-deploy';equal((await post()).status,403,'context');env.CONTEXT='production';
equal((await post({headers:{origin:'https://example.org'}})).status,403,'CSRF origin');
equal((await post({headers:{origin:''}})).status,403,'missing origin');
equal((await post({headers:{'sec-fetch-site':'cross-site'}})).status,403,'cross-site');
equal((await post({headers:{cookie:github}})).status,401,'no admin');
equal((await post({headers:{cookie:signed+'x; '+github}})).status,401,'modified admin cookie');
equal((await post({headers:{cookie:signed}})).status,401,'no GitHub');
equal((await post({headers:{cookie:signed+'; '+github+'x'}})).status,401,'modified GitHub cookie');
equal((await post({headers:{'Content-Type':'text/plain'}})).status,415,'content type');
equal((await post({headers:{'content-encoding':'gzip'}})).status,415,'encoding');
equal((await post({raw:'x'.repeat(132000)})).status,413,'bounded stream');
for(const body of [{...good,confirm:false},{...good,baseSha:['a'.repeat(40)]},{...good,document:{...doc,offers:[a,a]}},{...good,document:{...doc,offers:Array(201).fill(a)}}]){
  equal((await post({body})).status,400,'invalid payload');
}
equal(reads,0,'invalid requests cause no upstream reads');equal(writes,0,'invalid requests cause no writes');
equal((await post({body:{...good,baseSha:next}})).status,409,'stale file');
equal(writes,0,'stale file cannot write');
scenario='denied';let response=await post();equal(response.status,401,'permission rejected');check(!(await response.text()).includes('private error'),'upstream details hidden');equal(writes,0,'denied cannot write');
scenario='noop';response=await post();equal(response.status,200,'unchanged');check((await response.json()).unchanged,'no-op marker');equal(writes,0,'no-op cannot write');
scenario='race';response=await post();equal(response.status,409,'concurrent update conflict');check(!(await response.text()).includes('secret internal error'),'upstream details hidden');
scenario='unknown';response=await post();equal(response.status,502,'uncertain commit response');
scenario='normal';response=await post();equal(response.status,200,'confirmed commit');equal((await response.json()).sha,next,'verified SHA');equal(response.headers.get('cache-control'),'no-store','no caching');equal(response.headers.get('x-content-type-options'),'nosniff','no MIME guessing');
console.log(count+' assertions passed, with real signed/encrypted test cookies and mocked GitHub writes.');
