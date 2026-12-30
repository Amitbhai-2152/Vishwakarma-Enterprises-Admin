/* Dedicated scope /fid-pilot/push/ only; never replace the original 35G/H pilot, OneSignal or shop PWA worker. */
importScripts('../enrollment-config.js');
const c=self.veFidPilotConfig(self.location.origin,self.location.pathname);
if(c){
 importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
 importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');
 firebase.initializeApp(c.firebase);
 firebase.messaging();
}
