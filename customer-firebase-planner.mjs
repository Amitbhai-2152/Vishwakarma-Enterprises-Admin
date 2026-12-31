import {composerURL} from './notification-draft-handoff.mjs';
import {translateLabel} from './admin-language-dictionary.mjs';
export const LIVE_ADMIN='https://leafy-panda-558fad.netlify.app',COMPOSER='https://ve-fcm-customer-admin.navodaya2152.workers.dev/';
export const canOpen=origin=>origin===LIVE_ADMIN;
export const limit=(v,n)=>Array.from(String(v)).slice(0,n).join('');
export const valid=(v,n)=>typeof v==='string'&&v===v.trim()&&v.length>0&&Array.from(v).length<=n&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(v)&&!/(https?:\/\/|www\.)/i.test(v);
const examples={en:['New stock available','New pipes, fittings and hardware are available at Vishwakarma Enterprises. Visit the shop for prices and availability.'],hi:['नया स्टॉक उपलब्ध है','विश्वकर्मा एंटरप्राइजेज में नए पाइप, फिटिंग और हार्डवेयर उपलब्ध हैं। कीमत और जानकारी के लिए दुकान पर आएँ।']};
export function mountPushPlanner(doc,win){
 const $=id=>doc.getElementById(id),title=$('pushTitle'),body=$('pushBody'),feedback=$('pushFeedback'),open=$('pushOpen');
 if(!title||!body||!open)return;
 const tr=s=>translateLabel(s,doc.documentElement.lang),sample=()=>examples[doc.documentElement.lang==='hi'?'hi':'en'],live=canOpen(win.location.origin);
 const say=s=>{feedback.textContent=tr(s);};
 function render(){
  title.value=limit(title.value,48);body.value=limit(body.value,160);
  $('pushTitleCount').textContent=Array.from(title.value).length+'/48';$('pushBodyCount').textContent=Array.from(body.value).length+'/160';
  $('pushPreviewTitle').textContent=title.value||sample()[0];$('pushPreviewBody').textContent=body.value||sample()[1];
  $('pushCopyTitle').disabled=!valid(title.value.trim(),48);$('pushCopyBody').disabled=!valid(body.value.trim(),160);
  open.disabled=!composerURL(win.location.origin,'firebase',title.value.trim(),body.value.trim()); $('pushLaunchNote').textContent=tr(live?'Your draft opens prefilled in the protected composer. Sign in and approve before sending.':'Review preview only. Live sending and composer access are disabled.');
 }
 for(const field of [title,body])field.addEventListener('input',render);
 $('pushTemplate').addEventListener('click',()=>{[title.value,body.value]=sample();render();say('Draft prepared. No message sent.');});
 async function copy(field,n){const v=field.value.trim();if(!valid(v,n)){say('Use a short message without links or line breaks.');return;}try{await win.navigator.clipboard.writeText(v);say('Draft copied. No message sent.');}catch{field.focus();field.select();say('Select and copy the draft manually.');}}
 $('pushCopyTitle').addEventListener('click',()=>copy(title,48));$('pushCopyBody').addEventListener('click',()=>copy(body,160));
 open.addEventListener('click',()=>{const url=composerURL(win.location.origin,'firebase',title.value.trim(),body.value.trim());if(url)win.open(url,'_blank','noopener,noreferrer');});
 new MutationObserver(render).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
 win.addEventListener('pagehide',()=>{title.value='';body.value='';render();say('');});
 render();
}
if(typeof document!=='undefined')mountPushPlanner(document,window);
