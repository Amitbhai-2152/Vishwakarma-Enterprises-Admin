import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
const $=id=>document.getElementById('billing-device-'+id);
let busy=false,review=null,ready=false;
const list=$('list'),status=$('status'),controls=$('controls');
const reset=()=>{review=null;$('review-summary').textContent='';$('approve').disabled=true;};
function lock(v){busy=v;$('refresh').disabled=v;$('review').disabled=v||!ready;$('approve').disabled=v||!review||!ready;for(const b of list.querySelectorAll('button'))b.disabled=v;}
async function api(body){
 const r=await fetch('/api/admin-staff-devices',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok||d?.ok!==true)throw Error(d?.code||'DEVICE_UNAVAILABLE');return d;
}
const messages={DEVICE_DISABLED:'Approved billing devices are not activated here.',AUTH:'Sign in to the admin panel.',GITHUB_AUTH:'Connect the authorized GitHub account.',DEVICE_DENIED:'Device could not be changed. Refresh the list.',DEVICE_UNAVAILABLE:'Device management is temporarily unavailable.'};
async function refresh(){
 if(busy)return;reset();ready=false;controls.hidden=true;lock(true);
 try{const d=await api({action:'list'});list.replaceChildren();
 for(const x of d.devices){const li=document.createElement('li');li.className='bd-row';const info=document.createElement('div');info.className='bd-row-info';const name=document.createElement('strong');name.textContent=x.label;const meta=document.createElement('small');writeUI(meta,parts(ui('Device ending'),' ',x.id.slice(-8)));const state=document.createElement('span');state.className='bd-state';state.dataset.state=x.state==='approved'?'approved':'revoked';setUI(state,x.state==='approved'?'Approved':'Revoked');info.append(name,meta,state);li.append(info);
  if(x.state==='approved'){const b=document.createElement('button');b.type='button';b.className='bd-revoke';setUI(b,'Revoke');b.setAttribute('aria-label','Revoke '+x.label);b.addEventListener('click',async()=>{if(busy||!ready||!window.confirm('Revoke '+x.label+'? This blocks new staff authorization on that device.'))return;lock(true);try{await api({action:'revoke',id:x.id,confirm:'REVOKE BILLING DEVICE'});}catch(e){setUI(status,messages[e.message]||messages.DEVICE_UNAVAILABLE);}finally{lock(false);await refresh();}});li.append(b);}list.append(li);}
 ready=true;controls.hidden=false;writeUI(status,d.devices.length?parts(d.devices.filter(x=>x.state==='approved').length,' ',ui('approved'),' · ',d.devices.filter(x=>x.state==='revoked').length,' ',ui('revoked')):ui('No devices approved.'));
 }catch(e){setUI(status,messages[e.message]||messages.DEVICE_UNAVAILABLE);}finally{lock(false);}
}
for(const id of ['label','pairing'])$(id).addEventListener('input',reset);
$('review').addEventListener('click',async()=>{if(busy||!ready)return;reset();try{const raw=$('pairing').value,label=$('label').value.trim(),key=JSON.parse(raw);if(!/^[\p{L}\p{N} ._-]{1,40}$/u.test(label)||!key||Object.keys(key).length!==2||![key.x,key.y].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)))throw Error();await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:key.x,y:key.y},{name:'ECDSA',namedCurve:'P-256'},false,['verify']);const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key.x+'.'+key.y))),b=>b.toString(16).padStart(2,'0')).join('');
 if($('pairing').value!==raw||$('label').value.trim()!==label||!ready)return;
 review={publicKey:{x:key.x,y:key.y},label};$('review-summary').textContent='Review '+label+' · device ending '+id.slice(-8)+'. Verify this matches the shop device before approving.';$('approve').disabled=false;
 }catch{setUI(status,'Enter a valid pairing key and device name.');}});
$('approve').addEventListener('click',async()=>{if(!review||busy||!ready)return;const selected=review;reset();lock(true);try{await api({action:'approve',...selected,confirm:'APPROVE BILLING DEVICE'});$('pairing').value='';$('label').value='';}catch(e){setUI(status,messages[e.message]||messages.DEVICE_UNAVAILABLE);}finally{lock(false);await refresh();}});
$('refresh').addEventListener('click',refresh);document.getElementById('billing-devices').addEventListener('toggle',e=>{if(e.target.open)void refresh();});

