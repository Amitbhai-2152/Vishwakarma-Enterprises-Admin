import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createCatalogueRead} from '../netlify/functions/admin-catalogue-read.mjs';
const commit='a'.repeat(40),product={id:'P001',name:{hi:'Test',en:'Fictional'}},products=[product];
const blob=value=>{const b=Buffer.from(JSON.stringify(value));return {sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),encoding:'base64',content:b.toString('base64')}};
const cat=blob(products),counter=blob({schemaVersion:1,lastIssuedProductNumber:9});
const request=()=>new Request('https://review.example/api/admin-catalogue-read',{method:'POST',headers:{origin:'https://review.example'}});
let paths=[];
const handler=(override={},bad=false)=>createCatalogueRead({verifyAdmin:async()=>true,readOwner:async()=>({login:'Amitbhai-2152',accessToken:'fictional-token'}),fetcher:async(url,options)=>{paths.push(url);assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer fictional-token');if(url.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:commit}});assert.ok(url.endsWith('?ref='+commit));return Response.json(url.includes('product-id-counter')?counter:bad?{...cat,content:counter.content}:cat)},...override});
let r=await handler()(request());assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,catalogueSha:cat.sha,highWater:9,products});assert.equal(paths.length,3);
paths=[];r=await handler({verifyAdmin:async()=>false})(request());assert.equal(r.status,401);assert.equal(paths.length,0);
r=await handler()(new Request('https://review.example/api/admin-catalogue-read',{method:'POST',headers:{origin:'https://other.example'}}));assert.equal(r.status,403);assert.equal(paths.length,0);
r=await handler({},true)(request());assert.equal(r.status,503);
const source=readFileSync(new URL('../admin.js',import.meta.url),'utf8');const code=source.slice(source.indexOf('async function loadCatalogue('),source.indexOf('\nloadCatalogue();'));
const draft=JSON.stringify([{id:'P002'}]),base='b'.repeat(40),newSha='c'.repeat(40);
function scenario({response,confirm=false,refresh=false,initial=true,setFails=false,getFails=false}){const data=new Map(initial?[['ve-admin-draft',draft],['ve-admin-base-sha',base]]:[]),nodes={},messages=[],s={localStorage:{getItem:k=>{if(getFails)throw Error('storage access');return data.get(k)??null},setItem:(k,v)=>{if(setFails)throw Error('storage quota');data.set(k,v)},removeItem:k=>data.delete(k)},catalogueLoading:false,verifiedLiveSha:'',productIdCounterVerified:false,catalogueBaseSha:'',catalogueFallback:false,lastIssuedProductNumber:0,products:[],fetch:async()=>response,$:id=>nodes[id]??=( {click(){messages.push('backup')}}),updatePublishAvailability(){},render(){},toast:m=>messages.push(m),confirm:()=>confirm,maxProductNumber:()=>1};vm.createContext(s);vm.runInContext(code,s);return s.loadCatalogue({refresh}).then(()=>({s,data,messages}));}
const snapshot=sha=>Response.json({ok:true,catalogueSha:sha,products,highWater:9});
let x=await scenario({response:Response.json({ok:false,error:'unavailable'},{status:503}),refresh:true,confirm:true});assert.equal(x.data.get('ve-admin-draft'),draft);assert.equal(x.data.get('ve-admin-base-sha'),base);assert.equal(x.s.verifiedLiveSha,'');
x=await scenario({response:snapshot(newSha)});assert.equal(x.data.get('ve-admin-draft'),draft);assert.equal(x.s.catalogueBaseSha,base);assert.equal(x.s.productIdCounterVerified,false);
x=await scenario({response:snapshot(base)});assert.equal(x.s.productIdCounterVerified,true);assert.equal(x.s.verifiedLiveSha,base);
x=await scenario({response:snapshot(newSha),refresh:true,confirm:false});assert.equal(x.data.get('ve-admin-draft'),draft);assert.ok(x.messages.includes('backup'));
x=await scenario({response:snapshot(newSha),refresh:true,confirm:true});assert.equal(x.data.has('ve-admin-draft'),false);assert.equal(x.data.get('ve-admin-base-sha'),newSha);assert.ok(x.messages.includes('backup'));
x=await scenario({response:snapshot(newSha),initial:false});assert.equal(x.s.verifiedLiveSha,newSha);assert.equal(x.s.products.length,1);
for(const opts of [{setFails:true},{getFails:true}]){x=await scenario({response:snapshot(newSha),initial:false,...opts});assert.equal(x.s.products.length,1);assert.equal(x.s.verifiedLiveSha,'');assert.equal(x.s.productIdCounterVerified,false);assert.ok(x.messages.some(m=>m.includes('could not save its version marker')));}
console.log('PASS: authenticated commit-pinned read, blob integrity, origin/auth guards, failed refresh preserves draft, stale draft blocked, explicit backed-up replacement, valid load.');
