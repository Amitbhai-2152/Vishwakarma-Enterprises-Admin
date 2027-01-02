import {hasFidApi,registerFid,unregisterFid,validFid} from './fid-adapter.mjs';
import {ORIGIN,STORAGE,capability,readRecord,saveRecord,api} from './client-core.mjs';
const $=id=>document.getElementById(id),config=globalThis.veFidPilotConfig(location.origin,location.pathname);
const SDK='https://www.gstatic.com/firebasejs/13.5.1/';
const SCOPE=ORIGIN+'/fid-pilot/push/',WORKER=SCOPE+'firebase-messaging-sw.js';
let key='',busy=false,state='not_registered',canRegister=false,lastAuto=0,localRecord=null,listener=null,identityListeners=[],observedFid='';
const messages={
 ENROLLMENT_DISABLED:'Pilot API disabled. Do not change flags until approved.',
 ENROLLMENT_PAUSED:'New enrollment is paused.',
 PILOT_ACCESS:'Access denied. Check the owner pilot key.',
 RATE_LIMIT:'Request limit reached. Wait at least one minute before retrying.',
 RECONSENT_REQUIRED:'Fresh consent required. Withdraw the old registration first.',
 REGISTRATION_UNAVAILABLE:'Registration unavailable. Do not retry automatically.',
 FID_UNSUPPORTED:'This Firebase SDK does not expose the required FID APIs. Stop; no legacy fallback.',
 FID_TIMEOUT:'FID callback or unregistration timed out. Check status or withdraw; no automatic retry.',
 FID_INVALID:'Invalid FID callback. Stop and withdraw.',
 LOCAL_STATE:'Local consent state cannot be read safely. Stop before making changes.',
 NETWORK:'Request outcome unknown. Check status before retrying.',
 CONFIG:'Backend configuration unavailable. Stop and review.',
 STORE:'Storage unavailable. Check status before retrying.'
};
const show=x=>{$('status').textContent=x;};
const error=e=>show(messages[e?.message]||'Operation incomplete. Check status before retrying.');
function render(){
 $('unlock').disabled=busy||!config||!!key;
 $('access').disabled=busy||!config||!!key;
 $('allow').disabled=busy||!key||!canRegister||localRecord?.intent==='off'||state!=='not_registered';
 $('stop').disabled=busy||!key||!localRecord;
 $('check').disabled=busy||!key;
 $('later').disabled=busy||!!localRecord;
}
function read(){localRecord=readRecord(localStorage);return localRecord;}
function save(r){saveRecord(localStorage,r);localRecord=r;}
function lock(fn){if(!navigator.locks)throw Error('LOCAL_STATE');return navigator.locks.request(STORAGE,fn);}
function request(action,r,fid,nonce){return api({origin:location.origin,key,action,record:r,fid,nonce});}
function fromStatus(s){
 state=s.state;canRegister=s.canRegister;
 show(state==='verified_pilot'?'FID device ownership verified for the pilot only. Sending ineligible.':state==='pending_verification'?'Consent saved. Device reference: '+(s.deviceRef||'unavailable')+'. Keep this page open for the owner verification challenge. Sending ineligible.':state==='expired'?'Registration expired. Withdraw before starting again.':state==='revoked'?'Revoked. Finish local withdrawal before enrolling again.':canRegister?'Test unlocked. No registration yet. Choose Allow notifications.':'Test unlocked. New registration is paused.');
}
async function waitActive(reg){
 if(reg.active?.state==='activated')return reg;
 const sw=reg.installing||reg.waiting||reg.active;if(!sw)throw Error('WORKER');
 await new Promise((resolve,reject)=>{
 const check=()=>{if(sw.state==='activated'){clearTimeout(timer);sw.removeEventListener('statechange',check);resolve();}else if(sw.state==='redundant'){clearTimeout(timer);sw.removeEventListener('statechange',check);reject(Error('WORKER'));}};
 const timer=setTimeout(()=>{sw.removeEventListener('statechange',check);reject(Error('WORKER'));},10000);sw.addEventListener('statechange',check);check();
 });return reg;
}
async function messaging(){
 const [a,m]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-messaging.js')]);
 if(!hasFidApi(m)||!await m.isSupported())throw Error('FID_UNSUPPORTED');
 const app=a.getApps().find(x=>x.name==='ve-cf-fid-owner-enrollment')||a.initializeApp(config.firebase,'ve-cf-fid-owner-enrollment');
 return {m,instance:m.getMessaging(app)};
}
function stopListeners(){if(listener){listener();listener=null;}for(const stop of identityListeners)stop();identityListeners=[];observedFid='';}
function identityChanged(){try{const r=read();if(r?.intent==='on'){save({capability:r.capability,intent:'off'});show('FID changed or unregistered. Withdrawal required; no automatic registration.');maybeWithdraw();}}catch(e){error(e);}}
async function listen(){
 if(listener)return;
 const {m,instance}=await messaging();
 listener=m.onMessage(instance,p=>{
  const nonce=p?.data?.ve_fid_verify;
  if(!key||busy||document.visibilityState!=='visible'||Notification.permission!=='granted'||state!=='pending_verification'||typeof nonce!=='string'||!/^[0-9a-f]{64}$/.test(nonce))return;
  run(async()=>{const r=read();if(!r||r.intent!=='on'||Notification.permission!=='granted'||document.visibilityState!=='visible'||!key)return;
   fromStatus(await request('verify',r,undefined,nonce));
  });
 });
 identityListeners=[m.onUnregistered(instance,()=>identityChanged()),m.onRegistered(instance,fid=>{if(!validFid(fid)||!observedFid||fid!==observedFid)identityChanged();})];
}
async function obtain(){
 const {m,instance}=await messaging();
 const reg=await waitActive(await navigator.serviceWorker.register(WORKER,{scope:SCOPE,updateViaCache:'none'}));
 if(reg.scope!==SCOPE||reg.active?.scriptURL!==WORKER||Notification.permission!=='granted')throw Error('WORKER');
 return registerFid(m,instance,reg,config.vapidKey);
}
async function localStop(){
 stopListeners();
 const reg=await navigator.serviceWorker.getRegistration(SCOPE);
 if(reg?.scope!==SCOPE)return; // Never act on the 35H or root worker.
 const sw=reg.active||reg.waiting||reg.installing;
 if(sw?.scriptURL!==WORKER)throw Error('WORKER');
 let unregistered=false;try{const {m,instance}=await messaging();await unregisterFid(m,instance);unregistered=true;}catch{}
 const sub=await reg.pushManager.getSubscription();
 if(sub&&!await sub.unsubscribe())throw Error('UNSUBSCRIBE');
 if(!unregistered)throw Error('UNSUBSCRIBE');
}
async function finishWithdrawal(){
 const r=read();if(!r)return;
 const off={capability:r.capability,intent:'off'};save(off);
 let server=false,local=false;
 try{server=(await request('revoke',off)).state==='revoked';}catch{}
 try{await localStop();local=true;}catch{}
 if(server&&local){save(null);state='not_registered';canRegister=false;show('Withdrawal complete. Server FID removed and local subscription stopped. Check status to start a new test.');}
 else{show('Withdrawal pending. Off preference retained. Reconnect, unlock if needed, and finish withdrawal.');}
}
async function refresh(){
 const r=read();
 if(r?.intent==='off'||r&&Notification.permission!=='granted'){await finishWithdrawal();return;}
 const s=await request('status',r||{capability:capability(),intent:'on'});fromStatus(s);
 if(r&&['pending_verification','verified_pilot'].includes(s.state))await listen();
 if(r&&s.state==='revoked'){await finishWithdrawal();}
}
async function run(fn){if(busy||!key)return;busy=true;render();try{await lock(fn);}catch(e){error(e);}finally{busy=false;render();queueMicrotask(maybeWithdraw);}}
$('unlock').addEventListener('click',async()=>{
 if(busy||key||!config)return;
 const value=$('access').value.trim();$('access').value='';
 if(!/^[0-9a-f]{64}$/.test(value)){show('Enter the 64-character owner pilot access key.');return;}
 if(!window.isSecureContext||!navigator.locks||!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)){show('This browser does not support the isolated test.');return;}
 key=value;busy=true;render();
 try{await lock(async()=>{localStorage.setItem(STORAGE+'-check','1');localStorage.removeItem(STORAGE+'-check');await refresh();});}
 catch(e){key='';canRegister=false;error(e);}finally{busy=false;render();queueMicrotask(maybeWithdraw);}
});
$('allow').addEventListener('click',async()=>{
 if(busy||!key||!canRegister||state!=='not_registered')return;
 busy=true;render();
 try{
  // Only this explicit click may request native permission; no automatic prompt or register.
  if(await Notification.requestPermission()!=='granted'||Notification.permission!=='granted'){show('Permission not granted. No FID registered.');return;}
  await lock(async()=>{
   let r=read();if(r?.intent==='off')throw Error('LOCAL_STATE');
   if(!r){r={capability:capability(),intent:'on'};save(r);}
   const pre=await request('status',r);fromStatus(pre);
   if(pre.state!=='not_registered'||!pre.canRegister)return;
   const fid=await obtain();
   if(read()?.capability!==r.capability||localRecord.intent!=='on'||Notification.permission!=='granted')throw Error('LOCAL_STATE');
   observedFid=fid;
   const result=await request('register',r,fid);fromStatus(result);
   if(result.state==='pending_verification')await listen();
   if(result.state==='revoked')await finishWithdrawal();
  });
 }catch(e){error(e);}finally{busy=false;render();queueMicrotask(maybeWithdraw);}
});
$('stop').addEventListener('click',()=>run(finishWithdrawal));
$('check').addEventListener('click',()=>run(refresh));
$('later').addEventListener('click',()=>show('Not registered. You can choose Allow later.'));
function maybeWithdraw(){
 if(!key||busy||Date.now()-lastAuto<15000)return;
 try{const r=read();if(r&&(r.intent==='off'||Notification.permission!=='granted')){lastAuto=Date.now();run(finishWithdrawal);}}catch(e){error(e);}
}
addEventListener('online',maybeWithdraw);addEventListener('focus',maybeWithdraw);
addEventListener('storage',e=>{if(e.key===STORAGE)maybeWithdraw();});
addEventListener('pagehide',()=>{key='';stopListeners();$('access').value='';});
addEventListener('pageshow',()=>{if(!key){canRegister=false;render();}});
if(config){try{read();show('Enter the owner pilot access key. No registration is automatic.');}catch(e){error(e);}}else show('Test page not configured or wrong origin. No network access.');
render();
