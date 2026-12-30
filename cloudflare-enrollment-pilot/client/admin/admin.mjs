import {ORIGIN} from '../client-core.mjs';
const $=id=>document.getElementById(id),ENDPOINT='https://ve-fcm-enrollment-pilot.navodaya2152.workers.dev/api/fcm-admin';
const valid=location.origin===ORIGIN&&['/enrollment/admin/','/enrollment/admin/index.html'].includes(location.pathname);
let key='',busy=false,devices=[],approval=null;
const say=s=>$('status').textContent=s;
const selected=()=>devices.find(d=>d.id===$('device').value&&d.state==='pending');
function render(){
 $('access').disabled=busy||!valid||!!key;$('unlock').disabled=busy||!valid||!!key;
 $('refresh').disabled=busy||!key;$('device').disabled=busy||!key;
 $('prepare').disabled=busy||!key||!selected();$('confirm').disabled=busy||!approval;
 $('send').disabled=busy||!approval||!$('confirm').checked;
}
function clearApproval(){approval=null;$('confirm').checked=false;$('review').textContent='No challenge prepared.';}
async function request(body){
 if(!valid||!/^[0-9a-f]{64}$/.test(key))throw Error('ACCESS');
 const r=await fetch(ENDPOINT,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const d=await r.json();if(!r.ok||d.ok!==true||d.eligible!==false)throw Error('UNAVAILABLE');return d;
}
async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch{clearApproval();say('Operation incomplete. Refresh status; never retry a send automatically.');}finally{busy=false;render();}}
async function refresh(){
 clearApproval();const d=await request({action:'list'});
 if(!Array.isArray(d.devices)||d.devices.length>50||d.devices.some(r=>!r||!/^[0-9a-f]{64}$/.test(r.id)||r.ref!==r.id.slice(0,12)||!Number.isSafeInteger(r.revision)||r.revision<1||!['pending','verified','revoked','expired'].includes(r.state)||r.eligible!==false))throw Error('DATA');
 devices=d.devices;$('device').replaceChildren(new Option('Select pending device',''));
 const counts={pending:0,verified:0,revoked:0,expired:0};
 $('records').replaceChildren();
 for(const r of devices){counts[r.state]++;const li=document.createElement('li');li.textContent=r.ref+' · '+r.state+' · revision '+r.revision+' · ineligible';$('records').append(li);if(r.state==='pending')$('device').append(new Option(r.ref+' · revision '+r.revision,r.id));}
 $('counts').textContent=Object.entries(counts).map(([s,n])=>s+': '+n).join(' | ');say('Owner-only status loaded. No customer sending enabled.');
}
$('unlock').onclick=()=>run(async()=>{if(!valid||key)return;const s=$('access').value.trim();$('access').value='';if(!/^[0-9a-f]{64}$/.test(s))throw Error('ACCESS');key=s;try{await refresh();}catch(e){key='';throw e;}});
$('refresh').onclick=()=>run(refresh);
$('device').onchange=()=>{clearApproval();render();};
$('prepare').onclick=()=>run(async()=>{clearApproval();const r=selected();if(!r)return;const d=await request({action:'prepare',device:r.id,revision:r.revision});if(!/^[0-9a-f]{32}\.\d{10,16}\.[0-9a-f]{64}$/.test(d.approval))throw Error('DATA');approval={device:r.id,revision:r.revision,approval:d.approval};$('review').textContent='Review '+r.ref+' · revision '+r.revision+' · one data-only verification challenge. Match the reference on the owner phone.';say('Prepared. No message sent.');});
$('confirm').onchange=render;
$('send').onclick=()=>run(async()=>{if(!approval||!$('confirm').checked)return;const p=approval;clearApproval();say('Sending one approved challenge…');const d=await request({action:'send',...p});if(d.state!=='accepted')throw Error('DATA');say('Accepted by Firebase, not proof of receipt. Keep owner page open and refresh status after proof.');});
addEventListener('pagehide',()=>{key='';devices=[];clearApproval();$('access').value='';$('records').replaceChildren();$('device').replaceChildren();$('counts').textContent='';render();});
render();
