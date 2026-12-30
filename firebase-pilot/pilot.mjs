const $=id=>document.getElementById(id);
const cfg=globalThis.vePilotConfig(location.origin);
const SDK='https://www.gstatic.com/firebasejs/13.5.1/';
let token='',messaging=null,sdk=null,registration=null,unsubscribe=null,busy=false;
const setStatus=text=>{$('status').textContent=text;};
function update(){
 $('register').disabled=!cfg||busy||!!token;
 $('copy').disabled=busy||!token;
 $('remove').disabled=busy||!messaging;
}
if(!cfg){
 $('mode').textContent='Review only. No Firebase project configured on this origin. No registration or provider request is possible.';
}else{
 $('back').hidden=true;
 $('mode').textContent='Isolated Firebase Hosting pilot. Registration requires your explicit permission.';
}
update();
$('register').addEventListener('click',async()=>{
 if(!cfg||busy||token)return;
 if(!window.isSecureContext||!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)){setStatus('This browser does not support web push in this context.');return;}
 busy=true;update();
 try{
  const permission=await Notification.requestPermission();
  if(permission!=='granted'){setStatus('Notification permission not granted. Nothing registered.');return;}
  const [appSdk,msgSdk]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-messaging.js')]);
  if(!await msgSdk.isSupported()){setStatus('Firebase Messaging is not supported by this browser.');return;}
  sdk=msgSdk;
  const app=appSdk.getApps().length?appSdk.getApp():appSdk.initializeApp(cfg.firebase);
  // Never use the default worker on the admin/public origins. The guard above
  // allows this isolated Firebase Hosting project's canonical origin only.
  registration=await navigator.serviceWorker.register('./firebase-messaging-sw.js',{scope:'./'});
  if(!registration.active){
   const ready=await navigator.serviceWorker.ready;
   if(ready.scope!==registration.scope)throw Error('scope');
   registration=ready;
  }
  messaging=sdk.getMessaging(app);
  unsubscribe?.();
  unsubscribe=sdk.onMessage(messaging,()=>{$('foreground').textContent='Test received · '+new Date().toLocaleTimeString();});
  token=await sdk.getToken(messaging,{vapidKey:cfg.vapidKey,serviceWorkerRegistration:registration});
  if(typeof token!=='string'||!token)throw Error('token');
  setStatus('Test device registered. Copy token to the Firebase Console test dialog.');
 }catch{token='';setStatus('Registration failed. Check the project configuration, permission, and browser support. No token is shown.');}
 finally{busy=false;update();}
});
$('copy').addEventListener('click',async()=>{
 if(!cfg||!token||busy)return;
 try{await navigator.clipboard.writeText(token);setStatus('Registration token copied. Paste only into your Firebase Console.');}
 catch{setStatus('Clipboard unavailable. Use a browser that supports secure clipboard access.');}
});
$('remove').addEventListener('click',async()=>{
 if(!cfg||!messaging||busy)return;
 busy=true;update();
 try{
  if(!await sdk.deleteToken(messaging))throw Error('delete');
  token='';unsubscribe?.();unsubscribe=null;
  if(registration)await registration.unregister();
  messaging=null;registration=null;
  setStatus('Test registration removed. Revoke website notification permissions in your browser if desired.');
 }catch{setStatus('Removal could not be verified. Check Firebase and browser site settings before reusing the device.');}
 finally{busy=false;update();}
});
addEventListener('pagehide',()=>{token='';unsubscribe?.();unsubscribe=null;});
