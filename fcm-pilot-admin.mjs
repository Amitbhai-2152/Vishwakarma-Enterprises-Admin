import {translateLabel} from './admin-language-dictionary.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id);
const statusIds=new Set(['fcmStatus','fcmFeedback','fcmNotice','fcmResult']);
const messages=new Map();
const put=(id,value)=>{if(statusIds.has(id)){messages.set(id,value);$(id).textContent=value?translateLabel(value,document.documentElement.lang):'';}else $(id).textContent=value;};
new MutationObserver(()=>{for(const [id,value] of messages)put(id,value);}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
let ready=false,busy=false,approval=null,uncertain=false;
const draft=()=>({title:$('fcmTitle').value.trim(),body:$('fcmBody').value.trim()});
const errors={DISABLED:'Firebase owner sending has not been activated.',CONFIG:'Secure server setup is incomplete.',AUTH:'Admin sign-in required.',OWNER:'Owner GitHub connection required.',AUTH_PROVIDER:'Firebase server authentication failed. No send attempted.',STORE:'Persistent send lock unavailable. No send attempted.',ALREADY_ATTEMPTED:'This approved test was already attempted. Check your device before another test.',RATE_LIMIT:'Only one owner test per minute. Review again later.',APPROVAL_EXPIRED:'Approval expired. Review again.',UNREGISTERED:'The owner device is no longer registered. Update the secure setup.',SEND_UNCERTAIN:'Send outcome is unknown. Check your device before another test.',BAD_REQUEST:'Check the message.'};
async function api(action,extra={}){
 if(!live){if(action==='status')return {ok:true,configured:true};if(action==='prepare')return {approval:{token:'simulation',expires:Date.now()+300000}};return {ok:true,state:'simulation'};}
 const r=await fetch('/api/admin-fcm-pilot',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
 const data=await r.json();if(!r.ok||!data.ok)throw Error(data.code||'UNKNOWN');return data;
}
function update(){const d=draft();put('fcmPreviewTitle',d.title||'Vishwakarma Enterprises');put('fcmPreviewBody',d.body||'Your message appears here.');$('fcmPrepare').disabled=!ready||busy||uncertain||!d.title||!d.body;}
function error(e){return errors[e.message]||'Request could not be verified.';}
$('fcmComposer').addEventListener('input',update);
$('fcmComposer').addEventListener('submit',async e=>{
 e.preventDefault();if($('fcmPrepare').disabled)return;busy=true;update();const d=draft();
 try{const r=await api('prepare',{draft:d});if(JSON.stringify(d)!==JSON.stringify(draft()))throw Error('BAD_REQUEST');
 approval={draft:d,...r.approval};put('fcmReviewTitle',d.title);put('fcmReviewBody',d.body);put('fcmNotice',live?'Only your configured pilot device will receive this test.':'Simulation only — no real message will be sent.');put('fcmResult','');put('fcmFeedback','');$('fcmSend').disabled=false;$('fcmDialog').showModal();
 }catch(e){put('fcmFeedback',error(e));}finally{busy=false;update();}
});
$('fcmClose').addEventListener('click',()=>{if(!busy)$('fcmDialog').close();});
$('fcmDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('fcmDialog').addEventListener('close',()=>{approval=null;});
$('fcmSend').addEventListener('click',async()=>{
 if(!approval||busy||$('fcmSend').disabled)return;const a=approval;approval=null;busy=true;$('fcmSend').disabled=true;$('fcmClose').disabled=true;
 try{if(Date.now()>=a.expires)throw Error('APPROVAL_EXPIRED');await api('send',{draft:a.draft,approval:a.token});put('fcmResult',live?'Accepted by Firebase. Check your device; acceptance is not receipt.':'Simulation complete. No message sent.');}
 catch(e){if(live&&(['SEND_UNCERTAIN','ALREADY_ATTEMPTED'].includes(e.message)||!Object.hasOwn(errors,e.message)))uncertain=true;put('fcmResult',uncertain?'Send outcome may be unknown. Check your device before reopening this tool.':error(e));}
 finally{busy=false;$('fcmClose').disabled=false;update();}
});
try{const s=await api('status');ready=s.configured===true;put('fcmStatus',live?'Owner-only pilot configured. No customer sending.':'Preview only — simulated owner test. No Firebase requests.');}
catch(e){put('fcmStatus',error(e));}
update();
