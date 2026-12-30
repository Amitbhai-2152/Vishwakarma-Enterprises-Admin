import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ctx=vm.createContext({});
vm.runInContext(read('firebase-pilot/pilot-config.js'),ctx);
const config={firebase:{apiKey:'AIza'+'a'.repeat(35),projectId:'ve-push-pilot-123',messagingSenderId:'123456789012',appId:'1:123456789012:web:abcdef1234567890'},vapidKey:'a'.repeat(87)};
for(const host of ['https://leafy-panda-558fad.netlify.app','https://deploy-preview-45--leafy-panda-558fad.netlify.app','https://vishwakarma-enterprises.navodaya2152.workers.dev','https://ve-push-pilot-123.web.app.evil.test','https://ve-push-pilot-123.firebaseapp.com','http://ve-push-pilot-123.web.app','http://localhost:5000']){
 assert.equal(ctx.vePilotConfig(host,config),null,host);
}
const valid='https://ve-push-pilot-123.web.app';
assert.equal(ctx.vePilotConfig(valid),null);
assert.equal(ctx.vePilotConfig(valid,config).firebase.projectId,'ve-push-pilot-123');
assert.equal(ctx.vePilotConfig(valid,{...config,vapidKey:'bad'}),null);
assert.equal(ctx.vePilotConfig(valid,{...config,firebase:{...config.firebase,appId:'1:999:web:abcdef1234567890'}}),null);
let imports=[];
const worker=vm.createContext({self:{location:{origin:'https://leafy-panda-558fad.netlify.app'},vePilotConfig:ctx.vePilotConfig},importScripts:(url)=>imports.push(url)});
vm.runInContext(read('firebase-pilot/firebase-messaging-sw.js'),worker);
assert.deepEqual(imports,['./pilot-config.js']);
const netlify=read('netlify.toml');
assert.match(netlify,/for = "\/firebase-pilot\/\*"[\s\S]*?connect-src 'none'; worker-src 'none'/);
const client=read('firebase-pilot/pilot.mjs');
assert.match(client,/if\(!cfg\|\|busy\|\|token\)return/);
assert.match(client,/Notification.requestPermission\(\)/);
assert.doesNotMatch(client,/localStorage|sessionStorage|console\.log|fetch\(|sendMessage|api\/admin/);
const hosting=JSON.parse(read('firebase-pilot/firebase.json'));assert.equal(hosting.hosting.public,'.');
assert(hosting.hosting.ignore.includes('firebase.json'));
assert.match(read('firebase-pilot/pilot-config.js'),/VE_FCM_PILOT = null/);
console.log('PASS: Firebase pilot disabled by default, exact isolated origin, malformed configuration denied, no provider SDK on admin worker, no-connect admin CSP, registration gate and no explicit token storage or sends.');

await import("./fcm-enrollment.mjs");

await import("./fcm-enrollment-admin.mjs");
