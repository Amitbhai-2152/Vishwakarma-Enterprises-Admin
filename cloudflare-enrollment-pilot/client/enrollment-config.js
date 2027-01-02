/* Review source stays null. Only an isolated, separately registered pilot Web App may be configured. */
globalThis.VE_FCM_ENROLLMENT=null;
globalThis.veEnrollmentConfig=function(origin,path){
 const c=globalThis.VE_FCM_ENROLLMENT;
 if(origin!=='https://ve-push-pilot-2152.web.app'||!['/enrollment/','/enrollment/index.html','/enrollment/push/firebase-messaging-sw.js'].includes(path)||!c||c.enabled!==true)return null;
 const f=c.firebase;
 if(!f||f.projectId!=='ve-push-pilot-2152'||f.appId==='1:91701592045:web:b18ad31327c9930bb6b1e4'||f.messagingSenderId!=='91701592045'||typeof f.apiKey!=='string'||!/^AIza[\w-]{30,50}$/.test(f.apiKey)||typeof f.appId!=='string'||!/^1:91701592045:web:[a-f0-9]+$/.test(f.appId)||typeof c.vapidKey!=='string'||!/^B[A-Za-z0-9_-]{86}$/.test(c.vapidKey))return null;
 return {firebase:{apiKey:f.apiKey,projectId:f.projectId,messagingSenderId:f.messagingSenderId,appId:f.appId},vapidKey:c.vapidKey};
};
