/* Pilot only. Never deploy this worker on the customer or admin site. */
importScripts('./pilot-config.js');
const cfg=self.vePilotConfig(self.location.origin);
if(cfg){
 importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
 importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');
 firebase.initializeApp(cfg.firebase);
 // Notification messages are displayed automatically by the Firebase SDK.
 // No custom click handler, private payload, automatic message, or tracking.
 firebase.messaging();
}
