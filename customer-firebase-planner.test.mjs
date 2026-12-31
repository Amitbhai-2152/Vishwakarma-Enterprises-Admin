import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canOpen,limit,valid,COMPOSER,LIVE_ADMIN} from './customer-firebase-planner.mjs';
assert.equal(canOpen(LIVE_ADMIN),true);for(const origin of ['https://deploy-preview-53--leafy-panda-558fad.netlify.app','https://leafy-panda-558fad.netlify.app.evil.invalid','null','http://leafy-panda-558fad.netlify.app'])assert.equal(canOpen(origin),false);
assert.equal(COMPOSER,'https://ve-fcm-customer-admin.navodaya2152.workers.dev/');
assert.equal(Array.from(limit('💬'.repeat(60),48)).length,48);assert.equal(valid('New stock',48),true);for(const text of ['',' hi ','a\nb','https://example.com','www.example.com','x'.repeat(161)])assert.equal(valid(text,160),false);
const crm=readFileSync(new URL('customers.html',import.meta.url),'utf8'),html=readFileSync(new URL('notifications.html',import.meta.url),'utf8'),src=readFileSync(new URL('customer-firebase-planner.mjs',import.meta.url),'utf8');
for(const id of ['pushTitle','pushBody','pushPreviewTitle','pushPreviewBody','pushOpen']){assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);assert(!crm.includes('id="'+id+'"'));}
for(const id of ['audience','draft','recordConsent','financeDialog'])assert.equal((crm.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
for(const id of ['customerFirebaseConsole','composer','approvalDialog','fcmDialog','regDialog','registryMode','fcmStatus','history'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
assert(!crm.includes('customer-firebase-planner.mjs'));assert(html.includes('src="customer-firebase-planner.mjs"'));assert(crm.includes('href="notifications.html"'));assert.match(html,/<details class="crm-panel nc-pilot-archive"><summary>/);
assert.match(html,/id="pushOpen"[^>]*disabled/);assert.doesNotMatch(src,/\bfetch\(|localStorage|sessionStorage|postMessage|innerHTML|\/api\//);assert.match(src,/composerURL\(win.location.origin,'firebase',title.value.trim\(\),body.value.trim\(\)\)/);assert.match(src,/win.open\(url,'_blank','noopener,noreferrer'\)/);
assert.match(crm,/Order contact details are not marketing permission/);
console.log('PASS: isolated notification planner; preview cannot access live composer, caps and text validation, old CRM consent controls intact.');
