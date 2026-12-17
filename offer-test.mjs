import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateOffers,evaluateOffers} from './offer-model.mjs';
const a={id:'SAVE',active:true,mode:'code',code:'SAVE',kind:'percent',value:1000,minSubtotalPaise:10000,maxDiscountPaise:12500,startAt:'2026-12-01T00:00:00.000Z',endAt:'2027-01-01T00:00:00.000Z'};
const doc={schemaVersion:1,offers:[a]};
assert.throws(()=>validateOffers({...doc,offers:[a,a]}));
const quote=(n,t=a.startAt)=>evaluateOffers(validateOffers(doc),'save',{subtotalPaise:n},true,Date.parse(t));
assert.equal(quote(9999).status,'minimum');
assert.equal(quote(200000).discountPaise,12500);
assert.equal(quote(200000,a.endAt).status,'expired');
assert.equal(quote(10000).netPaise,9000);
const src=fs.readFileSync('netlify/functions/admin-publish.mjs','utf8').replace(/import \{[\s\S]*?from ".\/lib\/session.mjs";/,`
const {validateOffers}=globalThis.mock;
const sameOrigin=()=>true,validAdminSession=()=>globalThis.mock.auth,readGithubSession=()=>globalThis.mock.session,jsonResponse=(data,status)=>({data,status});
`);
globalThis.mock={validateOffers,auth:true,session:{accessToken:'mock'}};
const handler=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).default;
let writes=0;
const sha='a'.repeat(40);
globalThis.fetch=async (url,opt)=>{
 assert.equal(url.split('?')[0],'https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/data/offers.json');
 if(opt.method==='PUT'){writes++;const body=JSON.parse(opt.body);assert.equal(body.sha,sha);assert.deepEqual(JSON.parse(atob(body.content)),doc);return Response.json({content:{sha:'b'.repeat(40)}})}
 return Response.json({sha});
};
const post=(overrides={},prefix='')=>handler(new Request('https://'+prefix+'leafy-panda-558fad.netlify.app/api/admin-publish',{method:'POST',body:JSON.stringify({action:'publish-offers',document:doc,confirm:true,baseSha:sha,...overrides})}));
process.env.CONTEXT='production';
assert.equal((await post({},'deploy-preview-22--')).status,403);
mock.auth=false;assert.equal((await post()).status,401);mock.auth=true;
assert.equal((await post({confirm:false})).status,400);
assert.equal((await post({baseSha:'b'.repeat(40)})).status,409);
assert.equal((await post({document:{...doc,offers:[a,a]}})).status,400);
assert.equal(writes,0);assert.equal((await post()).status,200);assert.equal(writes,1);
console.log('Offer calculations, expiry, preview, auth, stale draft, validation and mocked publish passed');
