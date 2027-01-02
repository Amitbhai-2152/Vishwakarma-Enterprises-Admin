// Pure, testable bridge for the FID-only public SDK contract. No legacy token fallback.
export const validFid=v=>typeof v==='string'&&v.length>0&&new TextEncoder().encode(v).length<=1024&&!/[\s\u0000-\u001f\u007f]/u.test(v);
export const hasFidApi=m=>['register','onRegistered','unregister','onUnregistered','onMessage','isSupported','getMessaging'].every(k=>typeof m?.[k]==='function');
export async function registerFid(m,instance,reg,vapidKey,{timeoutMs=15000}={}){
 if(!hasFidApi(m)||!reg||typeof vapidKey!=='string'||!vapidKey)throw Error('FID_UNSUPPORTED');
 let off,timer;
 try{
  const event=new Promise((resolve,reject)=>{
   off=m.onRegistered(instance,fid=>{if(validFid(fid))resolve(fid);else reject(Error('FID_INVALID'));});
  });
  const initiated=Promise.resolve().then(()=>m.register(instance,{serviceWorkerRegistration:reg,vapidKey}));
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('FID_TIMEOUT')),timeoutMs);});
  const [fid]=await Promise.race([Promise.all([event,initiated]),deadline]);
  return fid;
 }finally{clearTimeout(timer);if(typeof off==='function')off();}
}
export async function unregisterFid(m,instance,{timeoutMs=15000}={}){
 if(!hasFidApi(m))throw Error('FID_UNSUPPORTED');
 let timer;try{await Promise.race([Promise.resolve().then(()=>m.unregister(instance)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('FID_TIMEOUT')),timeoutMs);})]);}
 finally{clearTimeout(timer);}
}
