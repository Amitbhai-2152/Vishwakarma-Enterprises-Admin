import {ui,parts,writeUI,setUI} from './admin-language-dynamic.mjs';
import {defaults,validateDraft,parseRupees,quote} from './delivery-model.mjs';
import {shouldLoadSavedCopy,shouldAdoptWrite} from './delivery-draft-sync.mjs';
const $=id=>document.getElementById(id);
const currency=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0}).format(n/100);
const stringAmount=n=>n===null?'':(n/100).toFixed(2).replace(/\.00$/,'');
const legacyKey='ve-delivery-draft-v1',key='ve-delivery-draft-v2';
const env=location.origin==='https://leafy-panda-558fad.netlify.app'?'PRODUCTION':location.origin==='https://ve-test-workspace--leafy-panda-558fad.netlify.app'?'TEST':'PREVIEW';
$('workspace').textContent=env+' · LOCAL DRAFT';
let villages=[],baseline=JSON.stringify(defaults()),source='default',editing=null,confirmAction=null,toastTimer,loading=false,savedRemote=null,syncBusy=false;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500)}
function node(tag,cls,text=''){const n=document.createElement(tag);n.className=cls;writeUI(n,text);return n}
function writeForm(d){
 villages=d.villages.map(v=>({...v}));$('enabled').checked=d.enabled;$('unknown').value=d.unknownVillage;$('freeEnabled').checked=d.freeDeliveryEnabled;$('freeMin').value=stringAmount(d.freeDeliveryMinPaise);$('freeMin').disabled=!d.freeDeliveryEnabled;
}
function readDraft(){
 const text=$('freeMin').value.trim(),free=$('freeEnabled').checked,threshold=text?parseRupees(text):null;
 if(free&&(threshold===null||threshold===0))throw Error('Enter a positive free-delivery threshold.');
 return validateDraft({schemaVersion:1,enabled:$('enabled').checked,unknownVillage:$('unknown').value,freeDeliveryEnabled:free,freeDeliveryMinPaise:threshold&&threshold>0?threshold:null,villages});
}
function currentJSON(){try{return JSON.stringify(readDraft())}catch{return null}}
function dirty(){const json=currentJSON();return json===null||json!==(baseline??JSON.stringify(defaults()))}
function updateStatus(){
 const json=currentJSON(),changed=dirty();
 setUI($('saveState'),json===null?'Needs input':changed?'Unsaved':source==='repository'?'Saved settings':source==='local'?'Draft saved':'Not saved');
 $('footerState').textContent=json===null?'Complete the invalid settings':changed?'Unsaved changes':source==='repository'?'Showing saved repository settings':source==='local'?'Draft saved on this browser':'Draft not saved';
 const differs=savedRemote&&json!==JSON.stringify(savedRemote.document);
 $('draftNotice').hidden=!differs;
 $('draftNotice').textContent=differs?'Your draft differs from the saved settings. It was kept unchanged. Use Load saved copy to replace it, or review before publishing.':'';
 $('count').textContent=String(villages.length);$('activeCount').textContent=String(villages.filter(v=>v.available).length);$('fixedCount').textContent=String(villages.filter(v=>v.pricing==='fixed').length);
}
function readLocalCopy(){
 const raw=localStorage.getItem(key);
 if(raw!==null){const entry=JSON.parse(raw);if(!entry||!['local','repository'].includes(entry.source))throw Error('Invalid local draft');return {document:validateDraft(entry.document),source:entry.source};}
 const old=localStorage.getItem(legacyKey);return old===null?null:{document:validateDraft(JSON.parse(old)),source:'local'};
}
function persistCopy(document,kind){
 const raw=JSON.stringify({source:kind,document:validateDraft(document)});localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error('Storage did not confirm the save. Export a backup instead.');
}
function adoptRepository(document){writeForm(document);baseline=JSON.stringify(document);source='repository';render();}
function editorBusy(){return loading||$('editor').open||$('confirm').open;}
function applyRead(document){
 const remote=JSON.stringify(document);
 if(shouldLoadSavedCopy({current:currentJSON(),baseline,source,remote,busy:editorBusy()}))adoptRepository(document);
 else updateStatus();
}
function applyWrite(document,submitted){
 // The confirmed write can only replace the exact submitted view, never newer edits.
 if(shouldAdoptWrite({current:currentJSON(),submitted,busy:editorBusy()})){
  adoptRepository(document);
  try{const local=readLocalCopy();if(!local||local.source==='repository'||JSON.stringify(local.document)===submitted)persistCopy(document,'repository');}
  catch{/* A browser storage failure cannot invalidate a confirmed GitHub write. */}
 }else updateStatus();
}
function confirmChange(title,message,action,label='Confirm',phrase=''){
 $('confirmPhraseField').hidden=!phrase;$('confirmPhraseLabel').textContent=phrase;$('confirmPhrase').value='';$('acceptConfirm').disabled=!!phrase;
 $('confirmPhrase').oninput=()=>{$('acceptConfirm').disabled=$('confirmPhrase').value!==phrase};
 confirmAction=()=>{if(!phrase||$('confirmPhrase').value===phrase)action()};$('confirmTitle').textContent=title;$('confirmText').textContent=message;$('acceptConfirm').textContent=label;$('confirm').showModal();
}
function renderList(){
 const list=$('list'),search=$('search').value.trim().toLowerCase();list.replaceChildren();
 const shown=villages.filter(v=>[v.nameEn,v.nameHi,v.pin].some(x=>x.toLowerCase().includes(search)));
 if(!shown.length){const empty=node('div','empty');empty.append(node('strong','',ui(villages.length?'No matching villages':'No villages added yet')),node('span','',ui(villages.length?'Try a different name or PIN code.':'Start by adding a village you serve. No sample prices are invented.')));list.append(empty);return}
 for(const v of shown){
  const row=node('article','village-row'),copy=node('div','');copy.append(node('h3','',v.nameEn),node('p','',v.nameHi+' · PIN '+v.pin));
  const meta=node('div','row-meta');meta.append(node('span','pill'+(v.available?'':' off'),ui(v.available?'Available':'Unavailable')),node('span','rate',v.pricing==='fixed'?parts(currency(v.feePaise),' · ',ui('Delivery fee')):ui('Manual quote')),node('span','small',parts(ui('Minimum'),' ',currency(v.minPaise))));copy.append(meta);
  const actions=node('div','row-actions'),edit=node('button','btn secondary','Edit'),remove=node('button','btn secondary delete','Remove');edit.type=remove.type='button';edit.setAttribute('aria-label','Edit '+v.nameEn);remove.setAttribute('aria-label','Remove '+v.nameEn);
  edit.onclick=()=>openEditor(v);remove.onclick=()=>confirmChange('Remove village?',v.nameEn+' will be removed from this local draft. Your live site is unchanged.',()=>{villages=villages.filter(x=>x.id!==v.id);render();toast('Village removed from draft. Save to keep this change.')},'Remove');
  actions.append(edit,remove);row.append(copy,actions);list.append(row);
 }
}
function renderOptions(){
 const select=$('simVillage'),old=select.value;select.replaceChildren();const option=node('option','','Unlisted village');option.value='';select.append(option);
 for(const v of villages){const o=node('option','',v.nameEn+' · '+v.pin+(v.available?'':' (unavailable)'));o.value=v.id;select.append(o)}
 select.value=villages.some(v=>v.id===old)?old:'';
 if(select.value){const v=villages.find(v=>v.id===select.value);$('simPin').value=v.pin}
 else if(old)$('simPin').value='';
}
const messages={
 PICKUP:['Shop pickup has no delivery charge.','दुकान से सामान लेने पर डिलीवरी शुल्क नहीं।'],
 LEGACY:['Village pricing is disabled. Shop confirms delivery separately.','डिलीवरी शुल्क की पुष्टि दुकान से करें।'],
 PIN_REQUIRED:['Enter a valid six-digit PIN code.','कृपया सही पिन कोड लिखें।'],
 PIN_MISMATCH:['PIN does not match the selected village.','चुने हुए गाँव का पिन कोड जाँचें।'],
 UNAVAILABLE:['Home delivery is unavailable for this area.','इस क्षेत्र में होम डिलीवरी उपलब्ध नहीं है।'],
 MINIMUM:['The order is below the required minimum.','होम डिलीवरी के लिए सामान की न्यूनतम राशि पूरी करें।'],
 MANUAL:['The shop must confirm the delivery charge.','डिलीवरी शुल्क दुकान से तय होगा।'],
 FREE:['This eligible order qualifies for free delivery.','इस ऑर्डर पर डिलीवरी मुफ्त है।'],
 FIXED:['Configured village rate applies.','आपके गाँव के लिए निर्धारित डिलीवरी शुल्क।']
};
function renderQuote(){
 const pickup=$('method').value==='pickup';$('deliveryInputs').hidden=pickup;$('bulkyLabel').hidden=pickup;
 let result,subtotal=null;
 try{
  const d=readDraft();const st=$('simSubtotal').value.trim();subtotal=st?parseRupees(st):null;const gm=parseRupees($('simGlobalMin').value.trim());
  if(st&&subtotal===null||gm===null)throw Error('Enter valid simulation amounts.');
  result=quote(d,{method:$('method').value,villageId:$('simVillage').value,pinCode:$('simPin').value.trim(),subtotalPaise:subtotal,manual:$('bulky').checked,globalMinPaise:gm});
 }catch(e){$('quote').dataset.tone='bad';$('quoteAmount').textContent='Check input';$('quoteReason').textContent=e.message;$('quoteTotal').textContent='Pending';$('customerText').textContent='कृपया जानकारी जाँचें।';return}
 const [en,hi]=messages[result.code];$('quote').dataset.tone=result.feePaise!==null?'good':['PIN_REQUIRED','PIN_MISMATCH','MINIMUM','UNAVAILABLE'].includes(result.code)?'bad':'idle';
 writeUI($('quoteAmount'),result.feePaise!==null?currency(result.feePaise):ui(result.code==='UNAVAILABLE'?'Unavailable':'Pending'));
 $('quoteReason').textContent=result.code==='MINIMUM'?en+' Minimum: '+currency(result.minPaise)+'.':en;
 writeUI($('quoteTotal'),subtotal!==null&&result.feePaise!==null?currency(subtotal+result.feePaise):ui('Pending'));$('customerText').textContent=hi;
}
function render(){renderList();renderOptions();updateStatus();renderQuote()}
function updatePolicy(){$('freeMin').disabled=!$('freeEnabled').checked;updateStatus();renderQuote()}
function openEditor(v=null){
 editing=v?.id??null;setUI($('editorTitle'),v?'Edit village':'Add village');$('editorError').hidden=true;
 $('nameEn').value=v?.nameEn??'';$('nameHi').value=v?.nameHi??'';$('pin').value=v?.pin??'';$('available').value=String(v?.available??true);$('pricing').value=v?.pricing??'fixed';$('fee').value=stringAmount(v?.feePaise??null);$('min').value=stringAmount(v?.minPaise??0);$('fee').disabled=$('pricing').value==='manual';$('editor').showModal();
}
$('villageForm').onsubmit=e=>{
 e.preventDefault();$('editorError').hidden=true;
 try{
  const pricing=$('pricing').value,fee=pricing==='manual'?null:parseRupees($('fee').value),min=parseRupees($('min').value);
  if(pricing==='fixed'&&fee===null||min===null)throw Error('Enter a valid delivery charge and minimum order (0 is allowed).');
  const v={id:editing??'v-'+crypto.randomUUID().replaceAll('-',''),nameEn:$('nameEn').value.trim(),nameHi:$('nameHi').value.trim(),pin:$('pin').value.trim(),available:$('available').value==='true',pricing,feePaise:fee,minPaise:min};
  const next=editing?villages.map(x=>x.id===editing?v:x):[...villages,v];
  // Village validation does not require unrelated policy form edits to be completed.
  villages=validateDraft({...defaults(),villages:next}).villages;$('editor').close();render();toast('Village saved to draft. Click Save draft to keep it.');
 }catch(err){$('editorError').textContent=err.message;$('editorError').hidden=false}
};
$('add').onclick=()=>openEditor();$('closeEditor').onclick=$('cancelEditor').onclick=()=>$('editor').close();
$('pricing').onchange=()=>{$('fee').disabled=$('pricing').value==='manual'};
$('cancelConfirm').onclick=()=>$('confirm').close();$('confirm').addEventListener('close',()=>confirmAction=null);
$('acceptConfirm').onclick=()=>{if($('acceptConfirm').disabled)return;const a=confirmAction;confirmAction=null;$('confirm').close();if(a)a()};
for(const id of ['enabled','unknown','freeEnabled','freeMin'])$(id).addEventListener('input',updatePolicy);
$('search').oninput=renderList;
$('simVillage').onchange=()=>{const v=villages.find(x=>x.id===$('simVillage').value);$('simPin').value=v?.pin??'';renderQuote()};
for(const id of ['method','simPin','simSubtotal','simGlobalMin','bulky'])$(id).addEventListener('input',renderQuote);
$('save').onclick=()=>{
 try{const document=readDraft();persistCopy(document,'local');baseline=JSON.stringify(document);source='local';updateStatus();toast('Draft saved on this browser. No live settings changed.')}
 catch(e){toast(e.message||'Could not save. Export a backup instead.')}
};
$('export').onclick=()=>{
 try{const text=JSON.stringify(readDraft(),null,2)+'\n',url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='VE-delivery-draft-'+env.toLowerCase()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Draft export prepared.')}
 catch(e){toast(e.message)}
};
$('import').onclick=()=>{if(!loading)$('file').click()};
$('file').onchange=async()=>{
 const f=$('file').files?.[0];$('file').value='';if(!f||loading)return;loading=true;$('import').disabled=true;
 try{if(f.size>100000)throw Error('File is too large. Select a delivery draft JSON backup.');const d=validateDraft(JSON.parse(await f.text()));confirmChange('Replace this draft?','The imported configuration will replace the current in-memory draft. Saved browser data will remain until you click Save draft.',()=>{writeForm(d);render();toast('Draft imported. Review and save when ready.')},'Import draft')}
 catch(e){toast('Import rejected: '+e.message)}finally{loading=false;$('import').disabled=false}
};
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
let initial=defaults();
try{const entry=readLocalCopy();if(entry){initial=entry.document;baseline=JSON.stringify(initial);source=entry.source}}catch{source='local';toast('Saved draft could not be read. No saved data was modified.')}
writeForm(initial);render();

// Draft simulator is separate from explicit TEST activation.
const syncButtons=['syncLoad','syncRestore','syncPublish','syncSnapshot'];
function setSync(state){
 $('syncState').textContent=state;
 const active=savedRemote?.document.enabled===true;
 $('pricingBadge').textContent=!savedRemote?'Not verified':active?env+' pricing ON':env+' pricing OFF';
 $('pricingBadge').dataset.active=String(active);
 $('activationTitle').textContent=env==='TEST'?'TEST delivery pricing':env==='PRODUCTION'?'Production delivery pricing':'Production control preview';
 $('activationNotice').textContent=env==='TEST'?'Use fictional rates only. Publishing active rules requires a separate confirmation; disabling keeps your saved villages and fees.':(savedRemote?.activationAllowed?'Live pricing changes affect real customers. Save inactive rates first; confirm each activation or active update. The ON/OFF badge shows repository state, not deployment readiness.':'Production activation is locked. You can save and review inactive rates; an active configuration can always be disabled.');
 $('activationPanel').hidden=false;
 if(env==='PREVIEW')$('activationNotice').textContent='Visual preview only. No repository access or live activation is available here.';
 for(const id of syncButtons)$(id).disabled=syncBusy||(id!=='syncLoad'&&!savedRemote)||(id==='syncSnapshot'&&!$('syncHistory').value)||(id==='syncPublish'&&active);
 $('syncHistory').disabled=syncBusy||!savedRemote;
 $('syncActivate').disabled=syncBusy||!savedRemote?.activationAllowed||env==='PREVIEW';
 $('syncActivate').textContent=env==='PREVIEW'?'Activate production pricing':active?'Update active '+env+' rates':'Activate '+env+' pricing';
 $('syncDeactivate').disabled=syncBusy||!active||env==='PREVIEW';
 $('syncDeactivate').textContent='Disable '+(env==='PREVIEW'?'production':env)+' pricing';
 updateStatus();
}
async function api(body){
 const r=await fetch('/api/admin-delivery-settings',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'Settings request failed.');
 if(data.mode!==env||!/^[a-f0-9]{40}$/.test(data.sha)||typeof data.activationAllowed!=='boolean')throw Error('Unexpected environment or activation configuration.');
 data.document=validateDraft(data.document);
 return data;
}
function historyOptions(rows){$('syncHistory').replaceChildren(new Option('Select a version',''));for(const row of rows||[])if(/^[a-f0-9]{40}$/.test(row.commit))$('syncHistory').append(new Option(row.label+' · '+new Date(row.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),row.commit));}
async function syncTask(action){if(syncBusy)return;syncBusy=true;setSync('Checking '+env+' settings…');try{await action();}catch(e){savedRemote=null;historyOptions([]);setSync((e.message||'Could not confirm settings.')+' Refresh to verify.');}finally{syncBusy=false;setSync($('syncState').textContent)}}
$('syncLoad').onclick=()=>syncTask(async()=>{savedRemote=null;historyOptions([]);const r=await api({action:'load'});savedRemote=r;historyOptions(r.history);applyRead(r.document);setSync(env+' · '+(r.document.enabled?'Active pricing loaded':'Inactive settings loaded'))});
$('syncRestore').onclick=()=>{if(!savedRemote)return;confirmChange('Load saved copy?','This replaces the current draft in memory. Export or save your draft first if needed.',()=>{adoptRepository(savedRemote.document);toast('Repository copy loaded into draft only.')},'Load copy')};
$('syncHistory').onchange=()=>setSync($('syncState').textContent);
$('syncSnapshot').onclick=()=>syncTask(async()=>{const r=await api({action:'snapshot',commit:$('syncHistory').value});confirmChange('Review this version?','The historical copy will replace the draft; the repository remains unchanged.',()=>{writeForm(r.document);render();toast('Historical version loaded into draft.')},'Review copy');setSync('Version verified · published settings unchanged')});
$('syncPublish').onclick=()=>{if(!savedRemote||syncBusy||savedRemote.document.enabled)return;let document;try{document=validateDraft({...readDraft(),enabled:false})}catch(e){toast(e.message);return}const baseSha=savedRemote.sha,submitted=currentJSON();confirmChange('Save inactive '+env+' settings?','Your village list and rates will be saved in GitHub, with automatic delivery pricing explicitly OFF. No customer rate changes.',()=>syncTask(async()=>{const r=await api({action:'publish',baseSha,document,confirm:true});savedRemote=r;applyWrite(r.document,submitted);setSync('Inactive '+env+' configuration saved. Refresh for latest history.');toast('Saved in GitHub · pricing remains off.') }),'Save inactive settings')};
$('syncActivate').onclick=()=>{
 if(env==='PREVIEW'||!savedRemote?.activationAllowed||syncBusy)return;
 let document;try{document=validateDraft({...readDraft(),enabled:true});if(!document.villages.some(v=>v.available))throw Error('Add at least one available village.')}catch(e){toast(e.message);return}
 const baseSha=savedRemote.sha,submitted=currentJSON();
 const production=env==='PRODUCTION';
 if(production&&!savedRemote.document.enabled&&JSON.stringify({...document,enabled:false})!==JSON.stringify(savedRemote.document)){toast('Save inactive settings first, then review and activate.');return;}
 const title=savedRemote.document.enabled?'Update active '+env+' rates?':'Activate '+env+' delivery pricing?';
 const summary=document.villages.filter(v=>v.available).length+' available village(s); '+(document.freeDeliveryEnabled?'free delivery from '+currency(document.freeDeliveryMinPaise)+' after discounts':'free delivery threshold OFF')+'; unlisted villages: '+(document.unknownVillage==='block'?'blocked':'shop quote')+'.';
 const message=production?'REAL CUSTOMERS: new delivery estimates will use these rates after propagation. '+summary+' Confirm actual village names, PINs, rates and minimums. Existing orders are unchanged.':'These draft rates will apply to new fictional TEST orders only. '+summary+' Production is unchanged.';
 const phrase=production?'PUBLISH LIVE RATES':'';
 confirmChange(title,message,()=>syncTask(async()=>{const r=await api({action:'activate',baseSha,document,confirm:production?phrase:true});savedRemote=r;applyWrite(r.document,submitted);historyOptions([]);setSync(env+' · Active pricing saved. Refresh for latest history.');toast(env+' pricing enabled in repository. Allow the customer website deployment and settings propagation to finish.') }),'Publish active '+env+' rates',phrase);
};
$('syncDeactivate').onclick=()=>{
 if(env==='PREVIEW'||!savedRemote?.document.enabled||syncBusy)return;
 const baseSha=savedRemote.sha,submitted=JSON.stringify(savedRemote.document);
 confirmChange('Disable '+env+' delivery pricing?','Automatic '+env+' charges will turn OFF. The published villages and rates are preserved. Unsaved draft changes and existing orders are not changed.',()=>syncTask(async()=>{const r=await api({action:'deactivate',baseSha,confirm:true});savedRemote=r;applyWrite(r.document,submitted);historyOptions([]);setSync(env+' · Pricing disabled. Refresh for latest history.');toast(env+' pricing disabled in repository. Allow the customer website deployment and settings propagation to finish.') }),'Disable '+env+' pricing');
};
setSync('Not connected');
if(env==='PREVIEW'){ $('syncLoad').disabled=true;$('syncState').textContent='Connect in the dedicated TEST workspace or production admin only.'; }

if(env!=='PREVIEW')$('syncLoad').click(); // read only: no automatic publication or activation.
