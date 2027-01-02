import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
import {validateOffers,evaluateOffers,normalizeCode} from './offer-model.mjs';
import {validateOfferDisplay,publicCouponRules} from './offer-visibility.mjs?v=20261217-4';
const validateDisplay=document=>validateOfferDisplay(document,validateOffers);
const $=id=>document.getElementById(id);
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const DRAFT_KEY='ve-offer-draft-v1';
const FILE='https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/data/offers.json?ref=main';
const shaOk=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const doc=offers=>({schemaVersion:1,offers});
const money=n=>'₹'+(n/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const when=s=>s?new Date(Date.parse(s)+19800000).toISOString().slice(0,16):'';
const val=id=>$(id).value.trim();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let base=[],rules=[],sha='',previousDraft=null,editing='',formDirty=false,busy=false,reloadRequired=false,persistFailed=false;
let authorized=false;
const status=(message)=>{setUI($('status'),message)};
const error=message=>{$('error').hidden=!message;$('error').textContent=message||''};
const issue=message=>{$('issue').hidden=!message;$('issue').textContent=message||''};
function node(tag,text='',cls=''){const el=document.createElement(tag);writeUI(el,text);el.className=cls;return el}
function rupees(id){
  const raw=val(id);
  if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a valid number with up to two decimal places.');
  return Math.round(Number(raw)*100);
}
function timeValue(id,original){
  const value=val(id);
  if(!value)return null;
  if(original&&when(original)===value)return original;
  const date=new Date(value+'+05:30');
  if(!Number.isFinite(date.valueOf()))throw Error('Enter a valid date and time.');
  return date.toISOString();
}
function state(o,now=Date.now()){
  if(!o.active)return 'Disabled';
  if(o.endAt&&Date.parse(o.endAt)<=now)return 'Expired';
  if(o.startAt&&Date.parse(o.startAt)>now)return 'Scheduled';
  return 'Active';
}
const name=o=>o.mode==='automatic'?'Automatic offer':o.code;
const value=o=>o.kind==='percent'?(o.value/100)+'%':money(o.value);
const visibilityLabel=o=>o.mode==='automatic'?'Automatic':o.visibility==='public'?'Public code':'Unlisted code';
const summary=o=>value(o)+' off · Minimum '+money(o.minSubtotalPaise)+(o.maxDiscountPaise!==null?' · Cap '+money(o.maxDiscountPaise):' · No cap');
const schedule=o=>(o.startAt?when(o.startAt).replace('T',' '):'Immediately')+' → '+(o.endAt?when(o.endAt).replace('T',' '):'No expiry')+(o.startAt||o.endAt?' (IST)':'');
function delta(){
  const before=new Map(base.map(o=>[o.id,o]));
  const after=new Map(rules.map(o=>[o.id,o]));
  const changes=[];
  for(const o of rules){const old=before.get(o.id);if(!old||!same(old,o))changes.push({kind:old?'Updated':'Added',o,old})}
  for(const o of base)if(!after.has(o.id))changes.push({kind:'Removed',o});
  return changes;
}
async function http(url,options={},timeout=18000){
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
  try{return await fetch(url,{...options,signal:controller.signal,cache:'no-store',redirect:'error'});}
  finally{clearTimeout(timer)}
}
function sync(){
  const changes=delta().length;
  $('codeBox').hidden=val('mode')==='automatic';
  $('code').required=val('mode')==='code';
  $('visibilityBox').hidden=val('mode')==='automatic';
  $('visibility').disabled=val('mode')==='automatic';
  $('visibilityHelp').textContent=val('visibility')==='public'?'Active public codes are shown to customers in checkout.':'Unlisted codes are hidden from checkout suggestions, but remain discoverable in the public configuration. They are not secret or single-use.';
  $('unit').textContent=val('kind')==='percent'?'Discount (%)':'Discount (₹)';
  $('publish').disabled=!live||busy||formDirty||reloadRequired||!sha||!changes;
  $('workspace').disabled=busy||!sha||reloadRequired;
  $('reload').disabled=busy;
  $('backup').disabled=!authorized||(!sha&&!rules.length);
  $('staleBackup').hidden=!previousDraft;
  $('activeCount').textContent=sha?rules.filter(o=>state(o)==='Active').length:'—';
  $('scheduledCount').textContent=sha?rules.filter(o=>state(o)==='Scheduled').length:'—';
  $('publicCount').textContent=sha?publicCouponRules(rules).length:'—';
  $('changeCount').textContent=sha?changes:'—';
  setUI($('draftHint'),reloadRequired?'Reload required':formDirty?'Unsaved form changes':!sha?'Waiting for live data':changes?(persistFailed?'Draft in this tab only':'Local draft saved'):'Matches published offers');
}
function calc(animate=false){
  const receipt=document.querySelector('.receipt');
  try{
    const subtotalPaise=rupees('subtotal');
    const result=evaluateOffers(rules,val('trial'),{subtotalPaise},true);
    $('simSubtotal').textContent=money(subtotalPaise);
    $('simDiscount').textContent='-'+money(result.discountPaise);
    $('simNet').textContent=money(result.netPaise);
    const reason={invalid:'Coupon not found.',expired:'Coupon is inactive or expired.',early:'Coupon is not active yet.',minimum:'Minimum purchase not met.','better-auto':'A better automatic discount was applied.',unavailable:'Enter a valid positive subtotal.','no-saving':'Coupon provides no additional saving.'};
    $('simMessage').textContent=(result.selected?name(result.selected)+' applied. ':'')+(reason[result.status]||(!result.selected?'No eligible discount.':''));
    if(animate){receipt.classList.remove('flash');void receipt.offsetWidth;receipt.classList.add('flash');}
  }catch(e){$('simSubtotal').textContent='—';$('simDiscount').textContent='—';$('simNet').textContent='—';$('simMessage').textContent=e.message}
}
function clearForm(){
  editing='';formDirty=false;$('editor').reset();issue('');
  setUI($('heading'),'Create an offer');setUI($('editorState'),'New');setUI($('save'),'Add to draft');setUI($('cancel'),'Clear form');sync();
}
function canLeaveForm(){return !formDirty||confirm('Discard the unsaved changes in this form?')}
function edit(o){
  if(!canLeaveForm())return;
  clearForm();editing=o.id;
  for(const [k,v] of Object.entries({mode:o.mode,code:o.code||'',visibility:o.visibility||'unlisted',kind:o.kind,amount:o.value/100,minimum:o.minSubtotalPaise/100,cap:o.maxDiscountPaise===null?'':o.maxDiscountPaise/100,start:when(o.startAt),end:when(o.endAt)}))$(k).value=v;
  $('active').checked=o.active;$('heading').textContent='Edit offer';$('editorState').textContent='Editing';$('save').textContent='Save to draft';$('cancel').textContent='Cancel edit';sync();
  $('editorPanel').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});$('mode').focus({preventScroll:true});
}
function persist(){
  try{localStorage.setItem(DRAFT_KEY,JSON.stringify({sha,document:doc(rules)}));persistFailed=false;}
  catch{persistFailed=true;}
}
function change(next){
  if(busy||reloadRequired||!sha)return;
  rules=validateDisplay(doc(next));persist();
  status(persistFailed?'Draft saved in this tab only. Download a backup before leaving.':live?'Draft saved on this device. Review and publish when ready.':'Preview draft saved. No live changes.');
  render(true);
}
function render(animate=false){
  $('count').textContent=rules.length;
  const search=val('search').toUpperCase(), filter=val('filter'), discovery=val('visibilityFilter');
  const matches=rules.filter(o=>(filter==='all'||state(o)===filter)&&(discovery==='all'||(discovery==='automatic'?o.mode==='automatic':o.mode==='code'&&o.visibility===discovery))&&(!search||(name(o)+' '+o.id).toUpperCase().includes(search)));
  $('list').textContent='';
  if(!matches.length){
    const empty=node('div','','empty');empty.append(node('strong',rules.length?'No matching offers':'No offers yet'),node('span',rules.length?'Adjust your search or status filter.':'Create your first coupon or automatic discount above.'));$('list').append(empty);
  }
  for(const o of matches){
    const card=node('article','','offer-row'),identity=node('div'), discount=node('div'), timing=node('div'),actions=node('div','','actions');
    identity.append(node('div',name(o),'offer-title'),node('small',o.mode==='automatic'?o.id:'Coupon code'),node('span',state(o),'offer-state '+state(o).toLowerCase()),node('span',visibilityLabel(o),'visibility-label '+(o.visibility==='public'?'':'unlisted')));
    discount.append(node('div',value(o)+' off','offer-value'),node('small','Min. '+money(o.minSubtotalPaise)+(o.maxDiscountPaise!==null?' · Cap '+money(o.maxDiscountPaise):' · No cap')));
    timing.append(node('small',schedule(o)));
    const add=(label,fn,cls='small-button')=>{const button=node('button',label,cls);button.type='button';button.addEventListener('click',fn);actions.append(button)};
    const ready=()=>{if(formDirty||editing){issue('Save or cancel the open form before changing another offer.');$('editorPanel').scrollIntoView({block:'start'});return false}return true};
    add('Edit',()=>edit(o));
    add(o.active?'Disable':'Enable',()=>{if(ready())change(rules.map(x=>x.id===o.id?{...o,active:!o.active}:x))});
    add('Delete',()=>{if(ready()&&confirm('Remove '+name(o)+' from the draft?'))change(rules.filter(x=>x.id!==o.id))},'danger-button');
    card.append(identity,discount,timing,actions);$('list').append(card);
  }
  calc(animate);sync();
}
function nextId(){
  for(let i=0;i<12;i++){
    const bytes=crypto.getRandomValues(new Uint8Array(8));
    const id='VE-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    if(!rules.some(o=>o.id===id))return id;
  }
  throw Error('Could not generate a unique ID. Try again.');
}
$('editor').addEventListener('input',()=>{formDirty=true;issue('');sync()});
$('editor').addEventListener('change',()=>{formDirty=true;sync()});
$('editor').addEventListener('submit',event=>{
  event.preventDefault();
  if(busy||reloadRequired||!sha)return;
  try{
    const mode=val('mode'),code=mode==='code'?normalizeCode(val('code')):null;
    if(mode==='code'&&!code)throw Error('Use 1–24 letters, digits or hyphens, starting with a letter or digit.');
    if(code&&rules.some(o=>o.id!==editing&&o.code===code))throw Error('This coupon code already exists.');
    const kind=val('kind'),v=rupees('amount');
    if(v<=0||(kind==='percent'&&v>10000))throw Error('Discount must be positive. Percentage discounts cannot exceed 100%.');
    const old=rules.find(o=>o.id===editing);
    const startAt=timeValue('start',old?.startAt),endAt=timeValue('end',old?.endAt);
    if(startAt&&endAt&&startAt>=endAt)throw Error('End time must be after the start time.');
    const cap=val('cap')?rupees('cap'):null;
    if(cap===0)throw Error('Enter a positive discount cap or leave it blank.');
    const item={id:old?old.id:nextId(),mode,code,visibility:mode==='code'?val('visibility'):'unlisted',kind,value:v,active:$('active').checked,minSubtotalPaise:rupees('minimum'),maxDiscountPaise:cap,startAt,endAt};
    const next=old?rules.map(o=>o.id===old.id?item:o):[...rules,item];
    if(next.length>200)throw Error('A maximum of 200 offers is supported.');
    $('trial').value=code||'';change(next);clearForm();calc(true);$('save').focus();
  }catch(e){issue(e.message)}
});
$('cancel').onclick=()=>{if(canLeaveForm())clearForm()};
$('subtotal').oninput=$('trial').oninput=()=>calc(false);
$('search').oninput=()=>render();$('filter').onchange=$('visibilityFilter').onchange=()=>render();
function lock(flag){busy=flag;sync()}
async function load(discard=false){
  if(discard&&(formDirty||delta().length)&&!confirm('Reload published offers and discard this local draft? Download it first if you want to keep a copy.'))return;
  lock(true);error('');status('Loading published offers…');
  try{
    const res=await http(FILE,{credentials:'omit',headers:{Accept:'application/vnd.github+json'}});
    if(!res.ok)throw Error('Could not load the live offer file. Check the connection and try again.');
    const file=await res.json();
    if(!shaOk(file.sha)||file.path!=='data/offers.json'||file.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string')throw Error('Unexpected response from GitHub.');
    const bytes=Uint8Array.from(atob(file.content),ch=>ch.charCodeAt(0));
    const next=validateDisplay(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
    let draft=null;previousDraft=null;
    try{
      if(discard)localStorage.removeItem(DRAFT_KEY);
      else {
        const stored=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null');
        if(stored&&shaOk(stored.sha)){
          const clean=validateDisplay(stored.document);
          if(stored.sha===file.sha)draft=clean;else previousDraft=doc(clean);
        }
      }
    }catch{error('The local draft could not be recovered. Published offers are still available.')}
    base=next;sha=file.sha;rules=draft||base;reloadRequired=false;persistFailed=false;clearForm();
    status(previousDraft?'A previous draft is based on outdated live offers. Download it separately if needed.':draft?'Saved local draft restored.':live?'Published offers loaded.':'Published offers loaded. This preview cannot publish.');
    render();
  }catch(e){reloadRequired=true;error(e.name==='AbortError'?'Request timed out. Try reloading.':e.message||'Could not load offers.');status('Live offers could not be verified. Editing and publishing are paused.')}
  finally{lock(false)}
}
$('reload').onclick=()=>load(true);
function download(documentData,prefix){
  const blob=new Blob([JSON.stringify(documentData,null,2)+'\n'],{type:'application/json'});
  const href=URL.createObjectURL(blob),link=node('a');
  link.href=href;link.download=prefix+'-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
$('backup').onclick=()=>download(doc(rules),'VE-offer-draft');
$('staleBackup').onclick=()=>{if(previousDraft)download(previousDraft,'VE-previous-offer-draft')};
$('publish').onclick=()=>{
  if($('publish').disabled)return;
  const changes=delta();
  $('reviewSummary').textContent=changes.length+' change'+(changes.length===1?'':'s')+' will update the public storefront.';
  $('review').textContent='';
  for(const {kind,o,old} of changes){
    const box=node('div','','review-item');box.append(node('strong',kind+' · '+name(o)),node('small',summary(o)+' · '+state(o)+' · '+visibilityLabel(o)),node('small',schedule(o)));
    if(old)box.append(node('small','Previously: '+summary(old)+' · '+state(old)+' · '+visibilityLabel(old)+' · '+schedule(old)));
    $('review').append(box);
  }
  const veryLarge=rules.some(o=>o.active&&o.kind==='percent'&&o.value>=5000);
  $('risk').hidden=!veryLarge&&rules.length!==0;
  $('risk').textContent=veryLarge?'A draft offer provides a discount of 50% or more. Verify your margins and caps.':'Publishing will remove all available offers.';
  $('ack').checked=false;$('yes').disabled=true;$('confirm').showModal();
};
$('ack').onchange=()=>{$('yes').disabled=!$('ack').checked||$('publish').disabled};
$('back').onclick=()=>$('confirm').close();
$('yes').onclick=async()=>{
  if($('publish').disabled||!$('ack').checked||busy)return;
  $('confirm').close();lock(true);error('');status('Publishing confirmed changes…');
  try{
    const res=await http('/api/admin-offers-publish',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,baseSha:sha,document:doc(rules)})},45000);
    const data=await res.json();
    if(!res.ok||data.ok!==true||!shaOk(data.sha)){
      if(res.status===409||res.status>=500)reloadRequired=true;
      if(res.status===401 && data.code==='ADMIN_AUTH_REQUIRED')error('Admin session expired. Sign in again before continuing.');
      throw Error(typeof data.error==='string'?data.error:'Publishing was not confirmed.');
    }
    base=rules;sha=data.sha;persistFailed=false;
    try{localStorage.removeItem(DRAFT_KEY)}catch{}
    status(data.unchanged?'Published offers already match this draft.':'Offers published. Storefront caches may take a short time to refresh.');
    render(true);
  }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError||e instanceof SyntaxError)reloadRequired=true;
    error(e.name==='AbortError'?'Publishing timed out. Reload live offers before trying again.':e.message||'Publishing could not be confirmed.');
    status(reloadRequired?'Publishing status needs verification. Your draft remains available to download.':'Draft retained. Resolve the error before publishing.');
  }finally{lock(false)}
};
window.addEventListener('beforeunload',event=>{if(formDirty||(persistFailed&&delta().length)||busy){event.preventDefault();event.returnValue=''}});
window.addEventListener('storage',event=>{if(event.key===DRAFT_KEY && authorized && !busy)status('Another tab updated the local draft. Publishing still checks the live version. Reload if needed.')});
$('logoutBtn').onclick=async()=>{
  if(busy||!canLeaveForm())return;
  $('logoutBtn').disabled=true;
  try{
    const res=await http('/api/admin-auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});
    if(!res.ok)throw Error();
    formDirty=false;location.replace('admin-login.html');
  }catch{$('logoutBtn').disabled=false;error('Could not sign out. Try again.')}
};
async function start(){
  $('preview').hidden=live;
  try{
    const response=await http('/api/admin-auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify'})});
    const result=await response.json();
    if(!response.ok||result.ok!==true){location.replace('admin-login.html?return=offers.html');return}
    authorized=true;$('app').hidden=false;$('authState').hidden=true;$('logoutBtn').disabled=false;await load();
  }catch{$('authState').textContent='Admin access could not be verified. Reload or return to the sign-in page.';}
}
start();
