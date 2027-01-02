import {ui,parts,writeUI,setUI} from './admin-language-dynamic.mjs';
import {composerURL,validDraftText} from './notification-draft-handoff.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id);
const statusIds=new Set(['mode','sendState','feedback','approvalNotice','sendFeedback']);
const put=(id,text)=>{writeUI($(id),statusIds.has(id)?ui(text):text);};
const samples={ok:true,consentVerified:true,count:24,canSend:true,canTest:true,history:[
 {kind:'Promotion',date:1798502400,status:'Completed',delivered:20,failed:2,clicks:7},
 {kind:'Owner test',date:1798420000,status:'Completed',delivered:1,failed:0,clicks:1},
 {kind:'Existing notification',date:1798330000,status:'Completed',delivered:1,failed:0,clicks:0}
]};
let state=null,approved=null,pending=false,uncertain=false;
const templates={offer:['नई ऑफर की जानकारी','दुकान की नई ऑफर और उपलब्ध उत्पाद देखने के लिए हमारी वेबसाइट खोलें।'],stock:['नया स्टॉक उपलब्ध','पाइप, फिटिंग और हार्डवेयर की उपलब्धता हमारी वेबसाइट पर देखें।'],shop:['Vishwakarma Enterprises','दुकान की नई जानकारी और उत्पादों के लिए हमारी वेबसाइट देखें।']};
const errors={AUTH:'Sign in required.',OWNER:'Owner access required.',DISABLED:'Live notification connection is not activated.',CONFIG:'OneSignal status and sending are available in the protected composer.',PROVIDER:'OneSignal activity could not be verified.',SEND_DISABLED:'Sending is not activated.',NO_AUDIENCE:'No opted-in subscribed users found.',AUDIENCE_CHANGED:'Audience changed. Review again.',APPROVAL_EXPIRED:'Approval expired. Review again.',CONSENT_UNVERIFIED:'Marketing consent could not be verified.',NOT_ACCEPTED:'OneSignal did not accept the campaign.',SEND_UNCERTAIN:'Send outcome unknown. Check provider history before preparing another campaign.',BAD_REQUEST:'Check your message and try again.'};
const errorText=e=>errors[e.message]||'Request could not be completed.';
async function api(action,extra={}){
 if(!live){if(action==='status')return samples;if(action==='prepare')return {approval:{token:'sample',expires:Date.now()+300000,count:extra.draft.target==='OWNER_TEST'?1:samples.count}};return {ok:true};}
 const response=await fetch('/api/admin-notifications',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
 const data=await response.json();if(!response.ok||!data.ok)throw Error(data.code||'PROVIDER');return data;
}
const draft=()=>({title:$('title').value.trim(),body:$('body').value.trim(),target:$('target').value});
function update(){
 const d=draft();put('titleCount',d.title.length+' / 48');put('bodyCount',d.body.length+' / 160');put('previewTitle',d.title||ui('Your title'));put('previewBody',d.body||ui('Your message appears here.'));
 $('prepare').disabled=pending||uncertain||(live?(!validDraftText(d.title,48)||!validDraftText(d.body,160)):(!d.title||!d.body||!(d.target==='OWNER_TEST'?state?.canTest:state?.canSend&&state.count>0)));
 setUI($('prepare'),live?'Review in OneSignal composer':'Review campaign');
 const link=$('oneSignalOpen');if(link){const url=composerURL(location.origin,'onesignal',d.title,d.body,d.target);if(url)link.href=url;else link.removeAttribute('href');link.setAttribute('aria-disabled',String(!url));}
}
function cell(label,value){const div=document.createElement('div'),small=document.createElement('small'),strong=document.createElement('strong');writeUI(small,ui(label));writeUI(strong,value??'—');div.append(small,strong);return div;}
function renderHistory(rows){
 $('history').replaceChildren();if(!rows.length){$('history').append(cell('Recent activity',ui('No records available')));return;}
 for(const r of rows){const row=document.createElement('article');row.className='nc-history-row';
  const date=r.date?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(r.date*1000)):'—';
  row.append(cell(date,parts(ui(r.kind),' · ',ui(r.status))),cell('Successful',r.delivered),cell('Failed',r.failed),cell('Clicks',r.clicks));$('history').append(row);}
}
async function refresh(){
 $('refresh').disabled=true;state=null;update();put('mode',live?'Checking access…':'Preview only. Sample data. No real messages can be sent.');
 try{state=await api('status');put('audienceCount',state.count??'—');put('sendState',state.canSend?'Ready for approval':state.canTest?'Owner test only':'Disabled');renderHistory(state.history);
 if(live)put('mode',state.consentVerified?'OneSignal connected. Marketing opt-in verified.':'OneSignal connected. Marketing consent could not be verified.');
 }catch(e){put('mode',errorText(e));put('audienceCount','—');put('sendState',e.message==='CONFIG'?'See protected composer':'Disabled');$('history').replaceChildren();$('access').hidden=!['AUTH','OWNER'].includes(e.message);}
 finally{$('refresh').disabled=false;update();}
}
$('template').addEventListener('change',()=>{const t=templates[$('template').value];if(t){$('title').value=t[0];$('body').value=t[1];}update();});
$('composer').addEventListener('input',update);
$('refresh').addEventListener('click',refresh);
$('oneSignalOpen').addEventListener('click',e=>{const d=draft();if(!composerURL(location.origin,'onesignal',d.title,d.body,d.target)){e.preventDefault();put('feedback',live?'Complete a valid title and message, or clear them to open status.':'Preview only.');}});
$('composer').addEventListener('submit',async e=>{
 e.preventDefault();if($('prepare').disabled)return;
 if(live){const d=draft(),url=composerURL(location.origin,'onesignal',d.title,d.body,d.target);if(url){window.open(url,'_blank','noopener,noreferrer');put('feedback','Draft transferred for protected review. Nothing sent.');}return;}
 pending=true;update();const d=draft();put('feedback','Checking campaign…');
 try{const r=await api('prepare',{draft:d});if(JSON.stringify(draft())!==JSON.stringify(d))throw Error('BAD_REQUEST');
 approved={draft:d,...r.approval};put('approvalSummary',d.target==='OWNER_TEST'?'Only the configured owner device.':'Estimated audience: '+approved.count+' opted-in users.');put('approvalTitle',d.title);put('approvalBody',d.body);put('approvalNotice',live?'Approval expires in five minutes. The actual audience may change.':'Simulation only. No message will be sent.');put('phrase',d.target==='OWNER_TEST'?'SEND OWNER TEST':'SEND APPROVED CAMPAIGN');$('confirm').value='';$('send').disabled=true;put('sendFeedback','');$('approvalDialog').showModal();put('feedback','');
 }catch(e){put('feedback',errorText(e));}finally{pending=false;update();}
});
$('confirm').addEventListener('input',()=>{$('send').disabled=pending||uncertain||$('confirm').value!==$('phrase').textContent;});
$('closeApproval').addEventListener('click',()=>{if(!pending)$('approvalDialog').close();});
$('approvalDialog').addEventListener('cancel',e=>{if(pending)e.preventDefault();});
$('approvalDialog').addEventListener('close',()=>{approved=null; $('confirm').value='';});
$('send').addEventListener('click',async()=>{
 if(!approved||$('send').disabled||pending)return;pending=true;$('send').disabled=true;$('closeApproval').disabled=true;
 try{await api('send',{draft:approved.draft,approval:approved.token,confirm:$('confirm').value});put('sendFeedback',live?'Accepted by OneSignal. Delivery is not guaranteed.':'Sample approval complete. No message sent.');put('feedback',live?'Campaign accepted. Refresh activity for reporting.':'Sample approval complete. No message sent.');approved=null;$('confirm').disabled=true;$('title').value='';$('body').value='';}
 catch(e){if(live&&['SEND_UNCERTAIN','PROVIDER'].includes(e.message)||live&&!Object.hasOwn(errors,e.message))uncertain=true;put('sendFeedback',uncertain?errors.SEND_UNCERTAIN:errorText(e));approved=null;$('confirm').disabled=true;}
 finally{pending=false;$('closeApproval').disabled=false;update();}
});
$('approvalDialog').addEventListener('close',()=>{$('confirm').disabled=false;});
addEventListener('pagehide',()=>{$('title').value='';$('body').value='';$('confirm').value='';approved=null;update();});
refresh();
