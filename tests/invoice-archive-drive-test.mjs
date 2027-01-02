import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url), read=p=>fs.readFileSync(new URL(p,root),'utf8');
const code=read('invoice-archive-drive-test/Code.gs');
assert(code.startsWith(read('apps-script/InvoiceArchivePrototype.gs')+'\n\n'+read('apps-script/InvoiceArchiveTemplate.gs')+'\n\n'));
const config=JSON.parse(read('invoice-archive-drive-test/appsscript.json'));
assert.deepEqual(config.oauthScopes,['https://www.googleapis.com/auth/drive.file','https://www.googleapis.com/auth/script.external_request']);
assert(!/\b(?:DriveApp|SpreadsheetApp|doPost|doGet|newTrigger)\b/.test(code));
const logo=fs.readFileSync(new URL('business-logo-original.png',root));
const pdf=Buffer.from('%PDF-1.4\nTEST MOCK ONLY — not Google conversion\n%%EOF\n');
const signed=b=>Array.from(Buffer.from(b),n=>n>127?n-256:n), hex=b=>createHash('sha256').update(Buffer.from(b)).digest('hex');
function harness(){
  const props=new Map(),files=new Map(),logs=[];let next=0,shared=false,lose=false,creates=0,conversions=0,locked=false;
  function response(status,body,bytes){return {getResponseCode:()=>status,getContentText:()=>JSON.stringify(body),getBlob:()=>({getBytes:()=>signed(bytes)})};}
  function fetch(url,o){
    if(url.startsWith('https://vishwakarma-enterprises.')){assert(!o.headers);return response(200,null,logo);}
    assert(url.startsWith('https://www.googleapis.com/'));assert.equal(o.headers.Authorization,'Bearer fake-token');assert.equal(o.followRedirects,false);
    const u=new URL(url),p=u.pathname;
    if(p.endsWith('/generateIds'))return response(200,{ids:['fixture-id-'+String(++next).padStart(8,'0')]});
    if(p.endsWith('/permissions'))return response(200,{permissions:[{type:'user',role:'owner'},...(shared?[{type:'anyone',role:'reader'}]:[])]});
    if(p==='/drive/v3/files'&&o.method==='post'){
      const m=JSON.parse(o.payload);if(files.has(m.id))return response(409,{});files.set(m.id,{...m,trashed:false});creates++;return response(200,{id:m.id});}
    if(p==='/upload/drive/v3/files'){
      assert(o.contentType.startsWith('multipart/related;'));const raw=Buffer.from(o.payload),separator=Buffer.from('\r\n\r\n'),start=raw.indexOf(separator)+4,end=raw.indexOf(Buffer.from('\r\n--'),start);const m=JSON.parse(raw.subarray(start,end).toString('utf8'));
      if(files.has(m.id))return response(409,{});const bodyStart=raw.indexOf(separator,end)+4,bodyEnd=raw.lastIndexOf(Buffer.from('\r\n--'));const b=raw.subarray(bodyStart,bodyEnd);assert.equal(hex(b),m.appProperties.sha256);files.set(m.id,{...m,trashed:false,size:String(b.length),bytes:b});creates++;if(lose){lose=false;return response(503,{});}return response(200,{id:m.id});}
    const id=p.split('/').at(-1), f=files.get(id);if(!f)return response(404,{});if(u.searchParams.get('alt')==='media')return response(200,null,f.bytes);return response(200,{...f,bytes:undefined});
  }
  const c=vm.createContext({console:{log:s=>logs.push(s)},UrlFetchApp:{fetch},ScriptApp:{getOAuthToken:()=> 'fake-token'},LockService:{getScriptLock:()=>({tryLock:()=>{assert(!locked);locked=true;return true;},releaseLock:()=>{locked=false;}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v)})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,b)=>signed(createHash('sha256').update(Buffer.from(b)).digest()),base64Encode:b=>Buffer.from(b).toString('base64'),getUuid:()=> 'fixture-uuid',newBlob:s=>({getBytes:()=>signed(Buffer.from(s)),getAs:type=>{assert.equal(type,'application/pdf');assert(s.includes('TEST SAMPLE ONLY'));conversions++;return {getBytes:()=>signed(pdf)};}})}});
  vm.runInContext(code,c);return {run:()=>c.runInvoiceArchiveDriveTest(),files,props,logs,counts:()=>({creates,conversions}),share:()=>{shared=true;},lose:()=>{lose=true;}};
}
let h=harness();h.run();assert(h.logs.at(-1).startsWith('PASS'));assert.equal(h.files.size,4);assert.deepEqual(h.counts(),{creates:4,conversions:3});assert.equal([...h.files.values()].filter(f=>f.mimeType==='application/pdf').length,3);
h.run();assert(h.logs.slice(-4,-1).every(s=>s.includes('ALREADY_ARCHIVED')));assert.deepEqual(h.counts(),{creates:4,conversions:3});
h.share();h.run();assert(h.logs.at(-1).includes('SHARING_NOT_PRIVATE'));assert.equal(h.files.size,4);
h=harness();h.lose();h.run();assert(h.logs.at(-1).includes('FILE_OUTCOME_UNKNOWN'));assert.equal(h.files.size,2);h.run();assert(h.logs.at(-1).startsWith('PASS'));assert.equal(h.files.size,4);assert.deepEqual(h.counts(),{creates:4,conversions:3});
const file=[...h.files.values()].find(f=>f.mimeType==='application/pdf');file.bytes[10]^=1;h.run();assert(h.logs.at(-1).includes('PDF_INTEGRITY_FAILED'));assert.equal(h.files.size,4);
assert(!h.logs.some(s=>s.includes('fake-token')||s.includes('fixture-id-')));
console.log('PASS: offline Drive test runner, narrow manifest, readback integrity, owner-only permissions, reserved ID recovery and three fixture files; real Google conversion/Drive not exercised.');
