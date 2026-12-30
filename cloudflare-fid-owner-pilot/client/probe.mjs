import {hasFidApi} from './fid-adapter.mjs';
const button=document.getElementById('probe'),result=document.getElementById('result');
const valid=location.origin==='https://ve-push-pilot-2152.web.app'&&location.pathname==='/fid-pilot/probe.html';
button.disabled=!valid;button.onclick=async()=>{
 if(!valid||button.disabled)return;button.disabled=true;result.textContent='Checking…';
 try{const m=await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js');result.textContent=hasFidApi(m)&&await m.isSupported()?'FID SDK APIs available. No registration performed.':'FID SDK unsupported on this browser. Stop; no legacy fallback.';}
 catch{result.textContent='SDK check failed. No registration performed.';}
 finally{button.disabled=false;}
};
