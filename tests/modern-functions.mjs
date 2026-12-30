import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import translate from '../netlify/functions/translate.mjs';

const base='https://deploy-preview.invalid/.netlify/functions/translate';
const request=(query='',method='GET')=>new Request(base+query,{method});
const originalFetch=globalThis.fetch;
let calls=[],mode='google';
globalThis.fetch=async url=>{
 const u=new URL(url);calls.push(u);
 if(mode==='failed')throw Error('offline');
 if(u.hostname==='translate.googleapis.com'){
  if(mode==='memory'||mode==='roman')return new Response('',{status:503});
  return Response.json([[['मिट्टी','soil']]]);
 }
 if(u.hostname==='api.mymemory.translated.net')return Response.json({responseData:{translatedText:'पानी'}});
 if(u.hostname==='inputtools.google.com')return Response.json(['SUCCESS',[['namaste',['नमस्ते']]]]);
 throw Error('unexpected upstream');
};
async function check(req,status,payload){
 const result=await translate(req);
 assert.ok(result instanceof Response);
 assert.equal(result.status,status);
 assert.equal(result.headers.get('access-control-allow-origin'),'*');
 assert.equal(result.headers.get('access-control-allow-methods'),'GET,OPTIONS');
 assert.equal(result.headers.get('access-control-allow-headers'),'Content-Type');
 if(status===204){assert.equal(await result.text(),'');return;}
 assert.equal(result.headers.get('content-type'),'application/json');
 assert.equal(result.headers.get('cache-control'),'no-store');
 assert.deepEqual(await result.json(),payload);
}
try{
 await check(request('','OPTIONS'),204);
 await check(request(),400,{success:false,error:'Text is required.'});
 await check(request('?text=soil&source=fr'),400,{success:false,error:'Only en and hi are supported.'});
 await check(request('?text=soil&source=en&target=en'),200,{success:true,translated:'soil'});
 assert.equal(calls.length,0,'validation and preflight must not call providers');
 await check(request('?text=soil&source=EN&target=HI'),200,{success:true,translated:'मिट्टी'});
 assert.equal(calls.at(-1).searchParams.get('q'),'soil');
 assert.equal(calls.at(-1).searchParams.get('tl'),'hi');
 await check(request('?text=first&text=a%2Bb%20%26%20c'),200,{success:true,translated:'मिट्टी'});
 assert.equal(calls.at(-1).searchParams.get('q'),'a+b & c');
 mode='memory';
 await check(request('?text=water'),200,{success:true,translated:'पानी'});
 assert.equal(calls.at(-1).hostname,'api.mymemory.translated.net');
 mode='roman';
 await check(request('?text=namaste%20hai&source=en&target=hi'),200,{success:true,translated:'नमस्ते'});
 assert.equal(calls.at(-1).hostname,'inputtools.google.com');
 mode='failed';
 await check(request('?text=soil'),502,{success:false,error:'Translation service returned no translation.'});
}finally{globalThis.fetch=originalFetch;}

// Guard against reintroducing a legacy top-level Lambda handler.
const root=new URL('../netlify/functions/',import.meta.url);
const entries=readdirSync(root,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(?:[cm]?js|[cm]?ts)$/.test(e.name));
assert.ok(entries.length>0);
for(const entry of entries){
 const source=readFileSync(new URL(entry.name,root),'utf8');
 assert.match(source,/\bexport\s+default\b/,entry.name+' must use the modern default handler');
 assert.doesNotMatch(source,/\b(?:exports\.handler|module\.exports\s*=|export\s+(?:async\s+function|function|const|let|var)\s+handler\b)/,entry.name+' must not export a Lambda handler');
}
console.log('Modern translation contract and '+entries.length+' function entry points passed.');
