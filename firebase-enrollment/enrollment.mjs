const $=id=>document.getElementById(id);
const config=globalThis.veEnrollmentConfig(location.origin,location.pathname);
const preview=!config;
const base='https://leafy-panda-558fad.netlify.app/api/fcm-enrollment';
const SDK='https://www.gstatic.com/firebasejs/13.5.1/';
const storageKey='ve-fcm-enrollment-capability-v1';
const scope=new URL('./push/',location.href).href;
const worker=new URL('./push/firebase-messaging-sw.js',location.href).href;
const copy={
 hi:{subhead:'नोटिफिकेशन सेटिंग्स',mode:preview?'केवल प्रीव्यू · कोई असली रजिस्ट्रेशन नहीं।':'अलग Firebase टेस्ट · ग्राहकों को संदेश नहीं भेजे जाएंगे।',heading:'दुकान की नई खबरें पाएं',summary:'नए ऑफ़र और सामान की जानकारी अपने फोन पर पाएं। अनुमति देना आपकी पसंद है।',offers:'ऑफ़र और दुकान की खबरें',offersInfo:'सिर्फ आपकी अनुमति से। नाम या मोबाइल नंबर नहीं लिया जाएगा।',orders:'ऑर्डर की सूचनाएँ',ordersInfo:'पहले वाली सेवा अलग है। इस टेस्ट से उसमें बदलाव नहीं होगा।',separate:'अलग',allow:'सूचनाएँ चालू करें',stop:'बंद करें',later:'अभी नहीं',privacy:'गोपनीयता और अनुमति',privacyCopy:'Firebase को डिवाइस का Push Token मिलता है। अनुमति बंद करने का विकल्प यहाँ और ब्राउज़र सेटिंग्स में है। यह टेस्ट ग्राहकों को संदेश नहीं भेजता।',foot:'यह अलग परीक्षण है; असली दुकान और ऑर्डर सेवा से नहीं जुड़ा है।',idle:'आप कभी भी अनुमति बदल सकते हैं।',busy:'सेटिंग बदल रहे हैं…',pending:'रजिस्ट्रेशन दर्ज हुआ। डिवाइस की पुष्टि बाकी है; प्रचार नहीं भेजा जाएगा।',revoked:'सूचनाओं की अनुमति वापस ली गई।',expired:'पुरानी अनुमति की अवधि समाप्त। चाहें तो फिर चालू करें।',denied:'ब्राउज़र में अनुमति नहीं मिली। साइट सेटिंग्स जाँचें।',dismissed:'कोई रजिस्ट्रेशन नहीं हुआ। बाद में चालू कर सकते हैं।',error:'सेटअप पूरा नहीं हुआ। दोबारा कोशिश करें या बंद करें।',offline:'बंद करने का अनुरोध सुरक्षित है। इंटरनेट जुड़ने पर फिर कोशिश होगी।',unsupported:'इस ब्राउज़र में Web Push उपलब्ध नहीं है।'},
 en:{subhead:'Notification settings',mode:preview?'Preview only · no real registration.':'Isolated Firebase test · no customer messages.',heading:'Get shop updates',summary:'Get new offers and product updates on your phone. It is your choice.',offers:'Offers and shop updates',offersInfo:'Only with your permission. No name or mobile number is collected.',orders:'Order notifications',ordersInfo:'The existing service is separate. This test does not change it.',separate:'Separate',allow:'Allow notifications',stop:'Turn off notifications',later:'Not now',privacy:'Privacy and consent',privacyCopy:'Firebase receives a device push token. You can withdraw consent here and in browser settings. This test sends no customer messages.',foot:'This is separate from the real shop and order service.',idle:'You can change your choice whenever you want.',busy:'Updating preferences…',pending:'Registration recorded. Device verification pending; no promotions will be sent.',revoked:'Notification consent withdrawn.',expired:'The previous consent expired. Enable again if desired.',denied:'Browser permission not granted. Check site settings.',dismissed:'No registration was created. Enable whenever you want.',error:'Setup incomplete. Retry or turn off notifications.',offline:'Stop request saved. We will retry when online.',unsupported:'Web Push is not available in this browser.'}
};
let lang='hi',state='idle',busy=false,record=null;
const valid=r=>r&&/^[a-f0-9]{64}$/.test(r.capability)&&['on','off'].includes(r.intent);
function read(){if(preview)return record;try{const r=JSON.parse(localStorage.getItem(storageKey)||'null');return valid(r)?r:null;}catch{return null;}}
function save(r){
 if(!preview){if(r)localStorage.setItem(storageKey,JSON.stringify(r));else localStorage.removeItem(storageKey);}
 record=r;
}
const capability=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
function render(){
 const c=copy[lang];document.documentElement.lang=lang;$('language').textContent=lang==='hi'?'EN':'हिंदी';$('language').setAttribute('aria-label',lang==='hi'?'Switch to English':'हिंदी में बदलें');
 for(const id of ['subhead','mode','heading','summary','offers','offersInfo','orders','ordersInfo','separate','allow','stop','later','privacy','privacyCopy','foot'])$(id).textContent=c[id];
 $('status').textContent=c[busy?'busy':state];$('indicator').dataset.on=String(state==='pending'&&!busy);
 $('allow').hidden=state==='pending'||record?.intent==='off';$('allow').disabled=busy;
 $('stop').hidden=!record;$('stop').disabled=busy;
 $('later').hidden=!!record||state==='pending';$('later').disabled=busy;
}
async function api(action,r,token){
 if(preview)return {state:action==='revoke'?'revoked':action==='status'?'pending_verification':'pending_verification'};
 const body={action,capability:r.capability,...(action==='register'?{token,consent:'shop-offers-v1'}:{})};
 const response=await fetch(base,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 const data=await response.json();if(!response.ok||!data.ok||data.eligible!==false)throw Error('registry');
 return data;
}
async function waitActive(reg){
 if(reg.active?.state==='activated')return reg;
 const sw=reg.installing||reg.waiting||reg.active;if(!sw)throw Error('worker');
 await new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);sw.removeEventListener('statechange',check);};
  const check=()=>{if(sw.state==='activated'){cleanup();resolve();}else if(sw.state==='redundant'){cleanup();reject(Error('worker'));}};
  const timer=setTimeout(()=>{cleanup();reject(Error('worker'));},10000);
  sw.addEventListener('statechange',check);check();
 });
 return reg;
}
async function obtain(){
 const [a,m]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-messaging.js')]);
 if(!await m.isSupported())throw Error('unsupported');
 const app=a.getApps().find(x=>x.name==='ve-enrollment')||a.initializeApp(config.firebase,'ve-enrollment');
 const reg=await waitActive(await navigator.serviceWorker.register(worker,{scope,updateViaCache:'none'}));
 if(reg.scope!==scope||reg.active?.scriptURL!==worker)throw Error('scope');
 if(Notification.permission!=='granted')throw Error('permission');
 return m.getToken(m.getMessaging(app),{vapidKey:config.vapidKey,serviceWorkerRegistration:reg});
}
async function localStop(){
 if(preview)return;
 if(!('serviceWorker' in navigator))return;
 const reg=await navigator.serviceWorker.getRegistration(scope);
 if(reg?.scope!==scope)return; // May return the parent PWA; never touch that worker.
 const sw=reg.active||reg.waiting||reg.installing;
 if(sw?.scriptURL!==worker)throw Error('worker');
 const sub=await reg.pushManager.getSubscription();
 if(sub&&!await sub.unsubscribe())throw Error('unsubscribe');
 // Keep known worker scope; future explicit registration can safely renew it.
}
async function enable(){
 if(busy||state==='pending'||record?.intent==='off')return;
 busy=true;render();
 try{
  if(!preview){
   if(!window.isSecureContext||!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)){state='unsupported';return;}
   // Check persistence before native permission. No SDK or registry request without explicit consent.
   localStorage.setItem(storageKey+'-check','1');localStorage.removeItem(storageKey+'-check');
   if(await Notification.requestPermission()!=='granted'||Notification.permission!=='granted'){state='denied';return;}
  }
  // Persist the revocation capability BEFORE acquiring a token; never display or store raw FCM token.
  record=read();if(record?.intent==='off'){state='offline';return;}
  if(!record){save({capability:capability(),intent:'on'});}
  const r=record;
  if(!preview){const check=await api('status',r);if(check.state==='revoked'){save(null);state='revoked';return;}if(check.canRegister!==true)throw Error('paused');}
  const token=preview?'sample-token-not-sent':await obtain();
  if(!token||read()?.capability!==r.capability||read()?.intent!=='on'||(!preview&&Notification.permission!=='granted'))throw Error('changed');
  const outcome=await api('register',r,token);
  if(outcome.state==='revoked'){save(null);state='revoked';return;}
  if(outcome.state!=='pending_verification')throw Error('registry');
  state='pending';
 }catch{state='error';}finally{busy=false;render();}
}
async function stop(){
 if(busy||!record)return;
 busy=true;render();
 try{
  const r=read()||record;
  save({...r,intent:'off'}); // Tombstone preference before any network action; retain it on failure.
  let server=false,local=false;
  try{server=(await api('revoke',r)).state==='revoked';}catch{}
  try{await localStop();local=true;}catch{}
  if(server&&local){save(null);state='revoked';}else state='offline';
 }catch{state='error';}finally{busy=false;render();}
}
async function restore(){
 if(preview||busy)return;
 record=read();if(!record){state='idle';render();return;}
 if(record.intent==='off'||!('Notification' in window)||Notification.permission!=='granted'){await stop();return;}
 busy=true;render();
 try{
  const r=await api('status',record);
  state=r.state==='pending_verification'?'pending':r.state==='expired'?'expired':r.state==='revoked'?'revoked':'error';
  if(state==='revoked'){await localStop();save(null);}
 }catch{state='error';}finally{busy=false;render();}
}
$('language').addEventListener('click',()=>{lang=lang==='hi'?'en':'hi';render();});
$('allow').addEventListener('click',enable);$('stop').addEventListener('click',stop);
$('later').addEventListener('click',()=>{state='dismissed';render();});
if(!preview){
 addEventListener('online',restore);addEventListener('storage',e=>{if(e.key===storageKey)restore();});
 addEventListener('focus',restore);
}
render();restore();
