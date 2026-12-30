import {translateLabel} from './admin-language-dictionary.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id);
const labels={pending_verification:'Pending verification',verified_pilot:'Verified pilot',expired:'Expired',revoked:'Withdrawn'};
const errors={DISABLED:'Pilot enrollment is not activated.',CONFIG:'Private registry setup is incomplete.',OWNER:'Owner GitHub connection required.',AUTH:'Admin sign-in required.',NOT_PENDING:'Device is no longer pending or a challenge is already active.',RATE_LIMIT:'Wait one minute before another verification.',APPROVAL_EXPIRED:'Approval expired. Review again.',SEND_UNCERTAIN:'Challenge outcome is unknown. Check the test device before retrying.',CAPACITY:'Pilot capacity exceeded. Review registry before continuing.'};
const translation=s=>translateLabel(s,document.documentElement.lang);
const statuses=new Map();
function put(id,value){statuses.set(id,value);$(id).textContent=value?translation(value):'';}
let current=null,busy=false,approval=null;
const id=n=>'device/'+String(n).padStart(64,'0');
const now=Date.now(),sampleRows=[{id:id(1),state:'pending_verification',at:now-840000,challengePending:false},{id:id(2),state:'verified_pilot',at:now-3600000,verifiedAt:now-3500000},{id:id(3),state:'expired',at:now-31*86400000},{id:id(4),state:'revoked',at:now-3*86400000}];
const sample={rows:sampleRows,counts:{pending:1,verified:1,expired:1,revoked:1,eligible:0},canVerify:true,campaignsEnabled:false,history:[{state:'accepted',at:now-1800000},{state:'uncertain',at:now-7200000}]};
async function api(action,extra={}){
 if(!live){if(action==='status')return structuredClone(sample);if(action==='prepare')return {approval:{token:'sample',expires:Date.now()+300000}};return {ok:true,state:'challenge_requested'};}
 const r=await fetch('/api/admin-fcm-enrollment',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.code||'UNKNOWN');return d;
}
const short=id=>'Device · '+id.slice(-8).toUpperCase();
function cell(title,body){let e=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('small');a.textContent=title;b.textContent=body;e.append(a,b);return e;}
function date(ts){return Number.isSafeInteger(ts)?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(ts)):'—';}
function render(){
 const c=current?.counts;
 $('regPending').textContent=c?.pending??'—';$('regVerified').textContent=c?.verified??'—';$('regInactive').textContent=c?c.expired+c.revoked:'—';$('regEligible').textContent=c?.eligible??'—';
 const list=$('regList');list.replaceChildren();
 const rows=current?.rows?.filter(r=>$('regFilter').value==='all'||$('regFilter').value===r.state)||[];
 if(!rows.length){const p=document.createElement('p');p.className='crm-muted';p.textContent=translation(current?'No matching devices.':'Registry unavailable.');list.append(p);}
 for(const r of rows){
  const row=document.createElement('article');row.className='nc-registry-row';row.dataset.state=r.state;
  row.append(cell(short(r.id),date(r.at)),cell(translation(labels[r.state]||'Unknown'),r.challengePending?translation('Challenge active'):r.verifiedAt?date(r.verifiedAt):'—'));
  const b=document.createElement('button');b.type='button';b.textContent=translation(r.challengePending?'Waiting for device':'Verify test device');
  b.disabled=busy||!current.canVerify||r.state!=='pending_verification'||r.challengePending;b.hidden=r.state!=='pending_verification';b.addEventListener('click',()=>prepare(r));row.append(b);list.append(row);
 }
 const history=$('fcmActivity');history.replaceChildren();
 if(!current?.history?.length){const p=document.createElement('p');p.className='crm-muted';p.textContent=translation(current?.history?'No test activity.':'Test activity unavailable.');history.append(p);}
 else for(const r of current.history){const row=document.createElement('article');row.className='nc-registry-row';row.append(cell(translation('Owner device test'),date(r.at)),cell(translation(({accepted:'Accepted by provider',claimed:'Attempt reserved',uncertain:'Outcome unknown',unregistered:'Device unregistered'})[r.state]||'Unknown'),'—'));history.append(row);}
 $('regRefresh').disabled=busy;
}
async function refresh(){if(busy)return;busy=true;current=null;render();try{current=await api('status');put('registryMode',live?'Isolated pilot only. Campaigns disabled.':'Preview only — fictional device records.');}catch(e){put('registryMode',errors[e.message]||'Registry unavailable.');}finally{busy=false;render();}}
async function prepare(r){if(busy)return;busy=true;render();try{
 const d=await api('prepare',{id:r.id});approval={id:r.id,...d.approval};$('regApprovalDevice').textContent=short(r.id);put('regApprovalNote',live?'Keep the selected owner test page open. A one-time verification challenge is sent only to this device.':'Simulation only. No message is sent.');put('regResult','');$('regConfirm').disabled=false;$('regDialog').showModal();
 }catch(e){put('registryMode',errors[e.message]||'Registry unavailable.');}finally{busy=false;render();}}
$('regConfirm').addEventListener('click',async()=>{if(!approval||busy||$('regConfirm').disabled)return;const a=approval;approval=null;busy=true;$('regConfirm').disabled=true;$('regClose').disabled=true;
 try{if(Date.now()>=a.expires)throw Error('APPROVAL_EXPIRED');await api('challenge',{id:a.id,approval:a.token});
 if(!live){const row=sampleRows.find(r=>r.id===a.id);if(row?.state==='pending_verification'){row.state='verified_pilot';row.verifiedAt=Date.now();sample.counts.pending--;sample.counts.verified++;}}
 put('regResult',live?'Challenge requested. Refresh devices after receipt.':'Sample verification complete. No message sent.');
 }catch(e){put('regResult',errors[e.message]||'Challenge outcome is unknown. Check the test device before retrying.');}
 finally{busy=false;$('regClose').disabled=false;}
});
$('regClose').addEventListener('click',()=>{if(!busy)$('regDialog').close();});
$('regDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('regDialog').addEventListener('close',()=>{approval=null;refresh();});
$('regFilter').addEventListener('change',render);$('regRefresh').addEventListener('click',refresh);
new MutationObserver(()=>{for(const [k,v] of statuses)put(k,v);render();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
refresh();
