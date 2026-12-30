import {translateLabel} from './admin-language-dictionary.mjs';
import {sampleCustomers,clearSampleRecords} from './customers-demo.mjs';
const $=id=>document.getElementById(id);
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const label=s=>translateLabel(s,document.documentElement.lang);
const inr=n=>n==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
const date=s=>s?new Intl.DateTimeFormat(document.documentElement.lang==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(s)):'—';
const statusLabels={UNCONFIRMED:'Awaiting confirmation',CONFIRMED:'Confirmed',READY:'Ready for pickup',OUT_FOR_DELIVERY:'Out for delivery',COMPLETED:'Completed',CANCELLED:'Cancelled'};
const message={AUTH:'Sign in again to view customers.',OWNER:'Connect your authorized GitHub account to view customers.',DISABLED:'Customer management is not activated yet.',BRIDGE_UPGRADE_REQUIRED:'The owner must update the private Orders bridge before customer records can load.',CONFIG:'Customer service configuration needs attention.',READ_FAILED:'Could not read customers. Please retry.',NOT_FOUND:'Customer record has changed. Refresh customers.',STALE:'Customer record changed. Reopen the profile before saving.',WRITE_DISABLED:'Private record editing is not activated.',RECORD_FAILED:'Private record storage is not available. Ask the owner to configure it.',DUPLICATE_CONTACT:'This mobile already exists. Search the customer directories instead.',FINANCE_DISABLED:'Customer financial intelligence is not activated.',FINANCE_CONFIG:'Check the private payment configuration.',FINANCE_CAPACITY:'The financial register exceeds the safe report capacity.',FINANCE_UNAVAILABLE:'Orders and payment ledger could not be reconciled. No financial figures shown.'};
let directory=null,profile=null,selected=null,page=1,historyPage=1,query='',segment='ALL',listToken=0,detailToken=0,controller=null,detailController=null,lastError='',busy=false,lastLang=document.documentElement.lang;
const el=(tag,value='',className='')=>{const node=document.createElement(tag);if(value!==null)node.textContent=value;if(className)node.className=className;return node;};
const button=(text,fn)=>{const b=el('button',label(text));b.type='button';b.addEventListener('click',fn);return b;};
const field=(key,value,cls='')=>{const d=el('div','','crm-cell '+cls);d.append(el('small',label(key)),el('strong',value||'—'));return d;};
function setMessage(s){lastError=s;$('message').textContent=label(s);$('message').hidden=!s;}
async function api(p,signal){
 if(!live)return sampleCustomers(p);
 const r=await fetch('/api/admin-customers',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),signal});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.ok)throw Error(message[d.code]||message.READ_FAILED);
 return d.directory||d.profile||d.leaderboard||d.record||d.contacts||d.contact||d.finance||d.financialProfile||d.financialHistory;
}
function renderMetrics(){
 if(!directory)return;
 const {counts,completedValuePaise}=directory;
 const values=[['Registered customers',counts.ALL],['Repeat buyers',counts.REPEAT],['Completed order value',inr(completedValuePaise)],['Inactive 90+ days',counts.INACTIVE]];
 $('metrics').replaceChildren(...values.map(([k,v])=>{const d=el('article','','crm-metric');d.append(el('span',label(k)),el('strong',String(v)));return d;}));
 $('asOf').textContent=label('As of')+' '+date(directory.asOf);
}
function renderAudience(){
 if(!directory)return;
 const n=directory.counts[$('audience').value]||0;
 $('audienceInfo').replaceChildren(el('strong',String(n)),el('span',label('Matching customer groups')+' · '+label('Consent not verified')));
}
function renderList(){
 if(!directory)return;
 const d=directory;$('segmentHint').hidden=!['VIP','NEW'].includes(segment);
 $('count').textContent=d.total+' '+label(d.total===1?'matching customer group':'matching customer groups');$('page').textContent=label('Page')+' '+d.page+' / '+Math.max(1,Math.ceil(d.total/25));
 $('prev').disabled=busy||d.page<=1;$('next').disabled=busy||d.page*25>=d.total;
 const rows=d.rows.map(c=>{
  const a=el('article','','crm-row'),person=el('div','','crm-person'),initial=el('span',(c.buyer.trim().slice(0,1)||'V').toUpperCase(),'crm-avatar');initial.setAttribute('aria-hidden','true');
  const identity=el('div','','crm-cell');identity.append(el('strong',c.buyer||label('Unnamed customer')),el('small',c.mobileMasked||label('Unverified mobile')));person.append(initial,identity);
  const order=field('Completed orders',String(c.completed)+' / '+String(c.requests),'crm-last');
  const value=field('Completed order value',inr(c.completedValuePaise),'crm-value');value.append(el('small',date(c.lastAt)));
  a.append(person,order,value,button('View profile',()=>openProfile(c)));return a;
 });
 $('list').replaceChildren(...(rows.length?rows:[el('p',label('No matching customers'),'crm-note')]));
}
function animateMetrics(){
 const gsap=window.gsap;
 if(!gsap||!window.matchMedia('(prefers-reduced-motion: no-preference)').matches)return;
 gsap.fromTo('#metrics .crm-metric',{y:9,opacity:.75},{y:0,opacity:1,duration:.33,stagger:.055,ease:'power2.out',clearProps:'transform,opacity',overwrite:true});
}
async function load(next=1){
 const token=++listToken;controller?.abort();controller=new AbortController();const signal=controller.signal;
 busy=true;$('refresh').disabled=true;$('prev').disabled=$('next').disabled=true;$('access').hidden=true;setMessage('Loading customers…');
 $('crmContent').hidden=true;directory=null;$('list').replaceChildren();$('metrics').replaceChildren();$('audienceInfo').replaceChildren();
 try{
  const d=await api({action:'customerDirectory',page:next,query,segment},signal);if(token!==listToken)return;
  directory=d;page=d.page;busy=false;renderMetrics();renderList();renderAudience();$('crmContent').hidden=false;setMessage('');animateMetrics();if(!ranking)loadRank();if(!contacts)loadContacts();if(!live&&!finance)loadFinance();
 }catch(e){if(token!==listToken||signal.aborted)return;busy=false;setMessage(e.message||message.READ_FAILED);$('access').hidden=!live;}
 finally{if(token===listToken){busy=false;$('refresh').disabled=false;}}
}
function renderProfile(){
 if(!profile)return;
 const p=profile,c=p.customer,header=el('div','','crm-profile-grid');
 header.append(field('Customer',c.buyer||label('Unnamed customer')),field('Mobile',live?(p.mobile||label('Unverified mobile')):(c.mobileMasked||label('Unverified mobile'))),field('Latest recorded address',p.address||'—'),field('Address recorded',date(p.addressAt)),field('First request',date(c.firstAt)),field('Latest request',date(c.lastAt)),field('Completed orders',String(c.completed)+' / '+String(c.requests)),field('Completed order value',inr(c.completedValuePaise)));
 const note=el('p',label('Marketing consent is not verified in this directory. Order contact details are not marketing permission. Sending and contact export are disabled.'),'crm-note');
 const aliases=p.aliases.length>1?field('Recorded names',p.aliases.join(' · ')):null;
 const list=el('section');list.append(el('h3',label('Order history')));
 for(const o of p.history.rows){const item=el('article','','crm-order');const title=el('div');title.append(el('strong',o.id),el('small',o.reference+' · '+date(o.created)));const state=el('div');state.append(el('strong',label(statusLabels[o.status]||o.status)),el('small',label(o.method==='pickup'?'Store pickup':'Home delivery')));item.append(title,state,el('span',inr(o.totalPaise)));list.append(item);}
 $('details').replaceChildren(header,...(aliases?[aliases]:[]),note,list);
 $('historyPage').textContent=label('Page')+' '+p.history.page+' / '+Math.max(1,Math.ceil(p.history.total/25));$('historyPrev').disabled=p.history.page<=1;$('historyNext').disabled=p.history.page*25>=p.history.total;$('historyPager').hidden=false;
}
async function openProfile(c,next=1){
 const token=++detailToken;detailController?.abort();detailController=new AbortController();const signal=detailController.signal;selected=c;profile=null;contactProfile=null;clearRecord();
 $('details').replaceChildren(el('p',label('Loading customer profile…')));$('historyPager').hidden=true;if(!$('profileDialog').open)$('profileDialog').showModal();
 try{const p=await api({action:'customerProfile',id:c.id,reference:c.reference,page:next},signal);if(token!==detailToken||!$('profileDialog').open)return;profile=p;selected=p.customer;historyPage=p.history.page;renderProfile();loadRecord(c);}
 catch(e){if(token===detailToken&&!signal.aborted)$('details').replaceChildren(el('p',label(e.message||message.READ_FAILED),'crm-note'));}
}
function clearProfile(){contactProfile=null;clearRecord();++detailToken;detailController?.abort();profile=null;selected=null;$('details').replaceChildren();$('historyPager').hidden=true;}
$('close').addEventListener('click',()=>$('profileDialog').close());$('profileDialog').addEventListener('close',clearProfile);
$('historyPrev').addEventListener('click',()=>selected&&openProfile(selected,historyPage-1));$('historyNext').addEventListener('click',()=>selected&&openProfile(selected,historyPage+1));
$('searchForm').addEventListener('submit',e=>{e.preventDefault();query=$('search').value.trim().slice(0,80);segment=$('segment').value;load(1);});
$('segment').addEventListener('change',()=>{segment=$('segment').value;query=$('search').value.trim().slice(0,80);load(1);});
$('prev').addEventListener('click',()=>load(page-1));$('next').addEventListener('click',()=>load(page+1));$('refresh').addEventListener('click',()=>{ranking=null;contacts=null;load(page);});
$('audience').addEventListener('change',renderAudience);
const templates={
 ALL:['Hello! Vishwakarma Enterprises has hardware, pipes and fittings for your next project. Contact our shop for availability and prices. If you prefer not to receive offers, let us know.','नमस्ते! विश्वकर्मा एंटरप्राइजेज में पाइप, फिटिंग और हार्डवेयर उपलब्ध हैं। कीमत और उपलब्धता के लिए दुकान से संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।'],
 REPEAT:['Thank you for choosing Vishwakarma Enterprises. Planning another plumbing or hardware project? Contact us for current availability and prices. If you prefer not to receive offers, let us know.','विश्वकर्मा एंटरप्राइजेज को चुनने के लिए धन्यवाद। नया प्लंबिंग या हार्डवेयर का काम है? कीमत और उपलब्धता के लिए संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।'],
 INACTIVE:['Hello from Vishwakarma Enterprises. If you need pipes, fittings or hardware again, we are here to help. If you prefer not to receive offers, let us know.','विश्वकर्मा एंटरप्राइजेज की ओर से नमस्ते। पाइप, फिटिंग या हार्डवेयर की जरूरत हो तो हमसे संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।']
};
$('template').addEventListener('click',()=>{$('draft').value=(templates[$('audience').value]||templates.ALL)[document.documentElement.lang==='hi'?1:0];$('draftFeedback').textContent=label('Draft prepared. No message sent.');});
$('copy').addEventListener('click',async()=>{const draft=$('draft').value.trim();if(!draft){$('draftFeedback').textContent=label('Write a draft first.');return;}try{await navigator.clipboard.writeText(draft);$('draftFeedback').textContent=label('Draft copied. No message sent.');}catch{$('draft').focus();$('draft').select();$('draftFeedback').textContent=label('Select and copy the draft manually.');}});
const observer=new MutationObserver(()=>{const lang=document.documentElement.lang;if(lang===lastLang)return;lastLang=lang;renderMetrics();renderList();renderAudience();renderProfile();renderRank();renderContacts();renderFinance();renderFinanceDetail();renderFinanceHistory();if(contactProfile)renderContactProfile();if(lastError)setMessage(lastError);});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('pagehide',()=>{clearFinance();clearContacts();clearSampleRecords();clearRecord();++rankToken;rankController?.abort();ranking=null;$('rankRows').replaceChildren();++listToken;++detailToken;controller?.abort();detailController?.abort();directory=profile=selected=null;$('list').replaceChildren();$('details').replaceChildren();$('metrics').replaceChildren();$('audienceInfo').replaceChildren();$('draft').value='';$('search').value='';query='';$('count').textContent='';$('asOf').textContent='';$('page').textContent='';$('crmContent').hidden=true;});
window.addEventListener('pageshow',e=>{if(e.persisted){if($('profileDialog').open)$('profileDialog').close();load(1);}});

let ranking=null,rankToken=0,rankController=null,record=null,recordToken=0,recordController=null;
function renderRank(){
 if(!ranking)return;
 $('rankCount').textContent=ranking.total+' '+label('Customers with completed orders');
 const max=Math.max(1,...ranking.rows.map(r=>ranking.mode==='VALUE'?r.completedValuePaise:r.completed));
 $('rankRows').replaceChildren(...(ranking.rows.length?ranking.rows.map((r,i)=>{
 const a=el('article','','crm-rank-row'),number=el('span',String(i+1),'crm-rank-number'),person=field(r.mobileMasked||'Unverified mobile',r.buyer||label('Unnamed customer')),stat=el('div','','crm-cell crm-rank-stat');
 stat.append(el('strong',ranking.mode==='VALUE'?inr(r.completedValuePaise):String(r.completed)+' '+label('Completed orders')),el('small',ranking.mode==='VALUE'?String(r.completed)+' '+label('Completed orders'):inr(r.completedValuePaise)),el('small',label('Average order value')+' · '+inr(Math.round(r.completedValuePaise/r.completed))));
 const bar=el('progress',null);bar.max=max;bar.value=ranking.mode==='VALUE'?r.completedValuePaise:r.completed;bar.setAttribute('aria-label',label('Relative rank value'));stat.append(bar);
 a.append(number,person,stat,button('View profile',()=>openProfile(r)));return a;
 }):[el('p',label('No completed orders in this period'),'crm-note')]));
}
async function loadRank(){
 const token=++rankToken;rankController?.abort();rankController=new AbortController();const signal=rankController.signal;ranking=null;$('rankCount').textContent='';$('rankRows').replaceChildren(el('p',label('Loading rankings…')));
 try{const r=await api({action:'customerLeaderboard',mode:$('rankMode').value,period:$('rankPeriod').value},signal);if(token!==rankToken)return;ranking=r;renderRank();if(window.gsap&&matchMedia('(prefers-reduced-motion: no-preference)').matches)window.gsap.fromTo('#rankRows .crm-rank-row',{y:6,opacity:.8},{y:0,opacity:1,stagger:.045,duration:.25,clearProps:'transform,opacity',overwrite:true});}
 catch(e){if(token===rankToken&&!signal.aborted)$('rankRows').replaceChildren(el('p',label(e.message||message.READ_FAILED),'crm-note'),button('Retry',loadRank));}
}
$('rankMode').addEventListener('change',loadRank);$('rankPeriod').addEventListener('change',loadRank);
function recordStatus(s){$('recordStatus').textContent=label(s);}
function clearRecord(){++recordToken;recordController?.abort();record=null;$('recordForm').reset();$('recordForm').hidden=true;$('recordPanel').hidden=true;recordStatus('');}
function showRecord(r){
 record=r;$('recordTags').value=r.tags;$('recordNotes').value=r.notes;$('recordConsent').value=r.consent;$('recordSource').value=r.source;$('recordAttest').checked=false;
 for(const item of $('recordForm').elements)item.disabled=!r.writable;
 $('recordForm').hidden=false;recordStatus(r.writable?(r.consentAt?label('Consent recorded')+' '+date(r.consentAt):'Private record ready.'):message.WRITE_DISABLED);
}
async function loadRecord(c){
 const token=++recordToken;recordController?.abort();recordController=new AbortController();const signal=recordController.signal;$('recordPanel').hidden=false;recordStatus('Loading private record…');
 try{const r=await api(c.offline?{action:'contactRecord',id:c.id}:{action:'customerRecord',id:c.id,reference:c.reference},signal);if(token===recordToken&&$('profileDialog').open)showRecord(r);}
 catch{if(token===recordToken&&!signal.aborted)recordStatus(message.RECORD_FAILED);}
}
$('recordForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!record?.writable||!selected)return;
 const consent=$('recordConsent').value,source=$('recordSource').value.trim(),attested=$('recordAttest').checked;
 if(consent==='OPT_IN'&&(!attested||!source)){recordStatus('Opt-in requires explicit permission and evidence.');return;}
 if(consent==='OPT_IN'&&!selected.mobileMasked){recordStatus('A valid mobile is required for opt-in.');return;}
 const token=++recordToken;recordController?.abort();recordController=new AbortController();const signal=recordController.signal;
 const p={action:selected.offline?'saveContactRecord':'saveCustomerRecord',id:selected.id,...(selected.offline?{}:{reference:selected.reference}),revision:record.revision,tags:$('recordTags').value.trim(),notes:$('recordNotes').value.replace(/[\x00-\x1f\x7f]/g,' ').trim(),consent,source,attested};
 for(const item of $('recordForm').elements)item.disabled=true;recordStatus('Saving private record…');
 try{const r=await api(p,signal);if(token===recordToken&&$('profileDialog').open){showRecord(r);recordStatus(live?'Private record saved. No message sent.':'Sample record saved for this visit only.');}}
 catch(e){if(token===recordToken&&!signal.aborted){for(const item of $('recordForm').elements)item.disabled=false;recordStatus(e.message||message.READ_FAILED);}}
});

let contacts=null,contactToken=0,contactController=null,contactProfile=null,contactEdit=null,formToken=0,formController=null,contactNotice='';
const roleLabel={HOUSEHOLD:'Household',PLUMBER:'Plumber',CONTRACTOR:'Contractor',RETAILER:'Retailer',OTHER:'Other'};
const tidy=(value,max)=>value.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max);
function contactMessage(s){contactNotice=s;$('contactMessage').textContent=label(s);}
function renderContacts(){
 if(contactNotice)$('contactMessage').textContent=label(contactNotice);
 if(!contacts)return;
 const stats=[['Total unique customer groups',contacts.registered+contacts.offlineOnly],['Walk-in only',contacts.offlineOnly],['Linked to orders',contacts.linkedCount]];
 $('contactStats').replaceChildren(...stats.map(([k,v])=>{const a=el('div','','crm-contact-stat');a.append(el('strong',String(v)),el('span',label(k)));return a;}));
 $('contactAdd').disabled=!contacts.writable;$('contactPager').hidden=false;$('contactPage').textContent=label('Page')+' '+contacts.page+' / '+Math.max(1,Math.ceil(contacts.total/25));
 $('contactPrev').disabled=contacts.page<=1;$('contactNext').disabled=contacts.page*25>=contacts.total;
 $('contactList').replaceChildren(...(contacts.rows.length?contacts.rows.map(c=>{
 const a=el('article','','crm-contact-row'),person=el('div','','crm-person');person.append(el('span',c.name.slice(0,1).toUpperCase(),'crm-avatar'),field(c.mobileMasked,c.name));
 a.append(person,field(roleLabel[c.role],c.village||'—','crm-contact-location'),el('span',label(c.linked?'Linked to orders':'Walk-in only'),'crm-pill'),button('View profile',()=>openContact(c)));return a;
 }):[el('p',label('No matching contacts'),'crm-note')]));
}
async function loadContacts(next=1,notice=''){
 const token=++contactToken;contactController?.abort();contactController=new AbortController();const signal=contactController.signal;
 contacts=null;$('contactStats').replaceChildren();$('contactList').replaceChildren();$('contactPager').hidden=true;$('contactAdd').disabled=true;contactMessage('Loading contacts…');
 try{const d=await api({action:'customerContacts',page:next,query:tidy($('contactSearch').value,80),filter:$('contactFilter').value},signal);if(token!==contactToken)return;contacts=d;contactMessage(notice||(!d.writable?'Contact editing is not activated.':''));renderContacts();}
 catch(e){if(token===contactToken&&!signal.aborted){contactMessage('Walk-in storage is not available. Ask the owner to configure it.');$('contactList').replaceChildren(button('Retry',()=>loadContacts()));}}
}
function renderContactProfile(){
 if(!contactProfile)return;const c=contactProfile;
 const grid=el('div','','crm-profile-grid');grid.append(field('Customer',c.name),field('Mobile',live?c.mobile:c.mobileMasked),field('Customer type',label(roleLabel[c.role])),field('Village or locality',c.village),field('Latest recorded address',c.address),field('Contact added',date(c.createdAt)));
 const actions=el('div','','crm-contact-actions');if(c.writable)actions.append(button('Edit customer',()=>{$('profileDialog').close();openContactForm(c);}));
 if(c.linked)actions.append(button('Open order profile',()=>openProfile(c.linked)));
 $('details').replaceChildren(grid,el('p',label(c.linked?'This contact is linked to the same mobile in the order register.':'No registered orders. Contact details do not create a sale.'),'crm-note'),actions);
}
async function openContact(c){
 const token=++detailToken;detailController?.abort();detailController=new AbortController();const signal=detailController.signal;selected=null;profile=null;contactProfile=null;clearRecord();
 $('details').replaceChildren(el('p',label('Loading customer profile…')));$('historyPager').hidden=true;if(!$('profileDialog').open)$('profileDialog').showModal();
 try{const d=await api({action:'customerContact',id:c.id},signal);if(token!==detailToken||!$('profileDialog').open)return;contactProfile=d;selected={...d,offline:true};renderContactProfile();loadRecord(selected);}
 catch(e){if(token===detailToken&&!signal.aborted)$('details').replaceChildren(el('p',label(e.message||message.READ_FAILED),'crm-note'));}
}
function formFeedback(s){$('contactFormMessage').textContent=label(s);}
function openContactForm(c=null){
 ++formToken;formController?.abort();contactEdit=c;$('contactForm').reset();for(const item of $('contactForm').elements)item.disabled=false;
 $('contactTitle').textContent=label(c?'Edit customer':'Add customer');$('contactMobile').disabled=!!c;
 if(c){$('contactName').value=c.name;$('contactMobile').value=live?c.mobile:c.mobileMasked;$('contactVillage').value=c.village;$('contactAddress').value=c.address;$('contactRole').value=c.role;}
 formFeedback('');$('contactDialog').showModal();
}
$('contactAdd').addEventListener('click',()=>openContactForm());
$('contactClose').addEventListener('click',()=>$('contactDialog').close());
$('contactDialog').addEventListener('close',()=>{++formToken;formController?.abort();contactEdit=null;$('contactForm').reset();formFeedback('');});
$('contactForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const name=tidy($('contactName').value,72),village=tidy($('contactVillage').value,80),address=tidy($('contactAddress').value,280),role=$('contactRole').value;
 if(!name){formFeedback('Enter a customer name.');return;}
 const mobile=$('contactMobile').value.trim().replace(/[\s()-]/g,'').replace(/^(?:\+91|91)(?=[6-9]\d{9}$)/,'');
 if(!contactEdit&&!/^[6-9]\d{9}$/.test(mobile)){formFeedback('Enter a valid 10-digit Indian mobile.');return;}
 const p=contactEdit?{action:'updateCustomerContact',id:contactEdit.id,revision:contactEdit.revision,name,village,address,role}:{action:'createCustomerContact',name,mobile,village,address,role};
 const token=++formToken;formController?.abort();formController=new AbortController();const signal=formController.signal;
 for(const item of $('contactForm').elements)item.disabled=true;formFeedback('Saving customer…');
 try{await api(p,signal);if(token!==formToken)return;$('contactDialog').close();$('contactSearch').value='';$('contactFilter').value='ALL';loadContacts(1,live?'Customer saved. No order or message created.':'Sample contact saved for this visit only.');}
 catch(e){if(token===formToken&&!signal.aborted){for(const item of $('contactForm').elements)item.disabled=false;$('contactMobile').disabled=!!contactEdit;formFeedback(e.message||message.READ_FAILED);}}
});
$('contactSearchForm').addEventListener('submit',e=>{e.preventDefault();loadContacts();});
$('contactFilter').addEventListener('change',()=>loadContacts());
$('contactPrev').addEventListener('click',()=>contacts&&loadContacts(contacts.page-1));
$('contactNext').addEventListener('click',()=>contacts&&loadContacts(contacts.page+1));
function clearContacts(){++contactToken;++formToken;contactController?.abort();formController?.abort();contacts=contactProfile=contactEdit=null;contactNotice='';$('contactStats').replaceChildren();$('contactList').replaceChildren();$('contactSearch').value='';$('contactForm').reset();if($('contactDialog').open)$('contactDialog').close();contactMessage('');}

let finance=null,financeToken=0,financeController=null,financeDetail=null,financeSelected=null,financeDetailToken=0,financeDetailController=null,financeHistory=null,financeHistoryToken=0,financeHistoryController=null,financeNotice='';
const financeState={PAID:'Settled',PARTIAL:'Partially paid',UNPAID:'Unpaid',AWAITING_CONFIRMATION:'Awaiting confirmation',CANCELLED:'Cancelled',REFUND_DUE:'Refund due',REVIEW:'Review required'};
const financeModes={PAID:['paid','Net collected on non-cancelled orders'],DUE:['due','Outstanding balance'],REFUND:['refund','Refund due']};
function financeStatus(s){financeNotice=s;$('financeStatus').textContent=label(s);}
function renderFinance(){
 if(financeNotice)$('financeStatus').textContent=label(financeNotice);
 if(!finance)return;const t=finance.totals,[key,name]=financeModes[finance.mode];
 $('financeMetrics').replaceChildren(...[['Net recorded collections',t.net],['Net collected on non-cancelled orders',t.paid],['Outstanding balances',t.due],['Refunds due',t.refund]].map(([k,v])=>{const a=el('article','','crm-finance-stat');a.append(el('span',label(k)),el('strong',inr(v)));return a;}));
 const max=Math.max(1,...finance.rows.map(r=>r[key]));
 $('financeList').replaceChildren(...(finance.rows.length?finance.rows.map((r,i)=>{
 const a=el('article','','crm-finance-row'),rank=el('span',String((finance.page-1)*25+i+1),'crm-rank-number'),value=field(name,inr(r[key]),'crm-finance-value'),bar=el('progress',null);
 bar.max=max;bar.value=r[key];bar.setAttribute('aria-label',label('Relative rank value'));value.append(bar);
 a.append(rank,field(r.mobileMasked||'Unverified mobile',r.buyer||label('Unnamed customer')),value,field(finance.mode==='DUE'?'Orders with balance':finance.mode==='REFUND'?'Orders with refund due':'Confirmed orders',String(finance.mode==='DUE'?r.dueOrders:finance.mode==='REFUND'?r.refundOrders:r.confirmedOrders),'crm-finance-extra'),button('View payment profile',()=>openFinanceDetail(r)));
 return a;}):[el('p',label('No matching financial customers'),'crm-note')]));
 $('financePage').textContent=label('Page')+' '+finance.page+' / '+Math.max(1,Math.ceil(finance.total/25));$('financePrev').disabled=finance.page<=1;$('financeNext').disabled=finance.page*25>=finance.total;
 $('financeStatus').textContent=label('Verified register snapshot')+' · '+date(finance.ordersAt)+' · '+finance.totals.orders+' '+label('Orders checked');
}
async function loadFinance(page=1){
 const token=++financeToken;financeController?.abort();financeController=new AbortController();const signal=financeController.signal;finance=null;$('financeRefresh').disabled=true;$('financeContent').hidden=true;$('financeMetrics').replaceChildren();$('financeList').replaceChildren();financeStatus('Reconciling orders and payment ledger…');
 try{const d=await api({action:'customerFinance',mode:$('financeMode').value,page,query:tidy($('financeSearch').value,80)},signal);if(token!==financeToken)return;finance=d;financeStatus('');renderFinance();$('financeContent').hidden=false;if(window.gsap&&matchMedia('(prefers-reduced-motion: no-preference)').matches)window.gsap.fromTo('#financeList .crm-finance-row',{y:6,opacity:.8},{y:0,opacity:1,stagger:.025,duration:.23,clearProps:'transform,opacity',overwrite:true});}
 catch(e){if(token===financeToken&&!signal.aborted)financeStatus(e.message||message.FINANCE_UNAVAILABLE);}
 finally{if(token===financeToken)$('financeRefresh').disabled=false;}
}
function renderFinanceDetail(){
 if(!financeDetail)return;const d=financeDetail,c=d.customer,grid=el('div','','crm-profile-grid');grid.append(field('Customer',c.buyer||label('Unnamed customer')),field('Net recorded collections',inr(c.net)),field('Outstanding balance',inr(c.due)),field('Refund due',inr(c.refund)));
 const list=el('div');list.append(el('h3',label('Order payment breakdown')));
 for(const o of d.rows){const a=el('article','','crm-finance-order'),title=el('div'),stat=field(label(financeState[o.state]||o.state),inr(o.net)+' · '+label('Net received'));title.append(el('strong',o.reference),el('small',o.id+' · '+label(statusLabels[o.status]||o.status)));stat.append(el('small',label(o.refundDue?'Refund due':'Outstanding balance')+' · '+inr(o.refundDue||o.outstanding)));a.append(title,stat,button('Payment history',()=>loadFinanceHistory(o)));list.append(a);}
 $('financeDetail').replaceChildren(grid,list);$('financeDetailPager').hidden=false;$('financeDetailPage').textContent=label('Page')+' '+d.page+' / '+Math.max(1,Math.ceil(d.total/25));$('financeDetailPrev').disabled=d.page<=1;$('financeDetailNext').disabled=d.page*25>=d.total;
}
async function openFinanceDetail(c,page=1){
 const token=++financeDetailToken;financeDetailController?.abort();financeDetailController=new AbortController();const signal=financeDetailController.signal;financeDetail=null;financeSelected=c;clearFinanceHistory();$('financeDetail').replaceChildren(el('p',label('Loading payment profile…')));$('financeDetailPager').hidden=true;if(!$('financeDialog').open)$('financeDialog').showModal();
 try{const d=await api({action:'customerFinanceProfile',id:c.id,reference:c.reference,page},signal);if(token!==financeDetailToken||!$('financeDialog').open)return;financeDetail=d;renderFinanceDetail();}
 catch(e){if(token===financeDetailToken&&!signal.aborted)$('financeDetail').replaceChildren(el('p',label(e.message||message.FINANCE_UNAVAILABLE),'crm-note'));}
}
const financeKind={RECEIPT:'Receipt',REFUND:'Refund',VOID:'Correction'},financeMethod={CASH:'Cash',UPI:'UPI',BANK:'Bank',OTHER:'Other'};
function renderFinanceHistory(){
 if(!financeHistory)return;const d=financeHistory,title=el('h3',label('Payment history')+' · '+d.order.reference);
 $('financeHistory').replaceChildren(title,el('p',label('Net received')+' · '+inr(d.order.net)),...(d.entries.length?d.entries.map(e=>{const a=el('div','','crm-history-row');a.append(el('strong',label(financeKind[e.kind])+(e.voided?' · '+label('Reversed'):'')),el('span',date(e.at)+' · '+label(financeMethod[e.method])),el('strong',(e.delta<0?'−':'+')+inr(Math.abs(e.delta))));return a;}):[el('p',label('No recorded payment.'))]));
}
async function loadFinanceHistory(o){
 clearFinanceHistory();const token=++financeHistoryToken;financeHistoryController=new AbortController();const signal=financeHistoryController.signal;$('financeHistory').hidden=false;$('financeHistory').replaceChildren(el('p',label('Loading payment history…')));
 try{const d=await api({action:'customerFinanceHistory',id:o.id,reference:o.reference},signal);if(token!==financeHistoryToken||!$('financeDialog').open)return;financeHistory=d;renderFinanceHistory();$('financeHistory').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 catch(e){if(token===financeHistoryToken&&!signal.aborted)$('financeHistory').replaceChildren(el('p',label(e.message||message.FINANCE_UNAVAILABLE),'crm-note'));}
}
function clearFinanceHistory(){++financeHistoryToken;financeHistoryController?.abort();financeHistory=null;$('financeHistory').hidden=true;$('financeHistory').replaceChildren();}
function clearFinanceDetail(){++financeDetailToken;financeDetailController?.abort();financeSelected=financeDetail=null;clearFinanceHistory();$('financeDetail').replaceChildren();$('financeDetailPager').hidden=true;}
function clearFinance(){++financeToken;financeController?.abort();finance=null;clearFinanceDetail();$('financeMetrics').replaceChildren();$('financeList').replaceChildren();$('financeSearch').value='';$('financeContent').hidden=true;financeStatus('Load the private payment ledger to compare customer balances.');if($('financeDialog').open)$('financeDialog').close();}
$('financeRefresh').addEventListener('click',()=>loadFinance());
$('financeSearchForm').addEventListener('submit',e=>{e.preventDefault();loadFinance();});
$('financeMode').addEventListener('change',()=>loadFinance());$('financePrev').addEventListener('click',()=>finance&&loadFinance(finance.page-1));$('financeNext').addEventListener('click',()=>finance&&loadFinance(finance.page+1));
$('financeClose').addEventListener('click',()=>$('financeDialog').close());$('financeDialog').addEventListener('close',clearFinanceDetail);
$('financeDetailPrev').addEventListener('click',()=>financeSelected&&financeDetail&&openFinanceDetail(financeSelected,financeDetail.page-1));$('financeDetailNext').addEventListener('click',()=>financeSelected&&financeDetail&&openFinanceDetail(financeSelected,financeDetail.page+1));
$('financePaymentsLink').href=live?'payments.html':'payments.html?sample=1';
$('sample').hidden=live;load();
