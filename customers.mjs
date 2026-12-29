import {translateLabel} from './admin-language-dictionary.mjs';
import {sampleCustomers} from './customers-demo.mjs';
const $=id=>document.getElementById(id);
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const label=s=>translateLabel(s,document.documentElement.lang);
const inr=n=>n==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
const date=s=>s?new Intl.DateTimeFormat(document.documentElement.lang==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(s)):'—';
const statusLabels={UNCONFIRMED:'Awaiting confirmation',CONFIRMED:'Confirmed',READY:'Ready for pickup',OUT_FOR_DELIVERY:'Out for delivery',COMPLETED:'Completed',CANCELLED:'Cancelled'};
const message={AUTH:'Sign in again to view customers.',OWNER:'Connect your authorized GitHub account to view customers.',DISABLED:'Customer management is not activated yet.',BRIDGE_UPGRADE_REQUIRED:'The owner must update the private Orders bridge before customer records can load.',CONFIG:'Customer service configuration needs attention.',READ_FAILED:'Could not read customers. Please retry.',NOT_FOUND:'Customer record has changed. Refresh customers.'};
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
 return p.action==='customerDirectory'?d.directory:d.profile;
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
 const d=directory;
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
  directory=d;page=d.page;busy=false;renderMetrics();renderList();renderAudience();$('crmContent').hidden=false;setMessage('');animateMetrics();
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
 const token=++detailToken;detailController?.abort();detailController=new AbortController();const signal=detailController.signal;selected=c;profile=null;
 $('details').replaceChildren(el('p',label('Loading customer profile…')));$('historyPager').hidden=true;if(!$('profileDialog').open)$('profileDialog').showModal();
 try{const p=await api({action:'customerProfile',id:c.id,reference:c.reference,page:next},signal);if(token!==detailToken||!$('profileDialog').open)return;profile=p;historyPage=p.history.page;renderProfile();}
 catch(e){if(token===detailToken&&!signal.aborted)$('details').replaceChildren(el('p',label(e.message||message.READ_FAILED),'crm-note'));}
}
function clearProfile(){++detailToken;detailController?.abort();profile=null;selected=null;$('details').replaceChildren();$('historyPager').hidden=true;}
$('close').addEventListener('click',()=>$('profileDialog').close());$('profileDialog').addEventListener('close',clearProfile);
$('historyPrev').addEventListener('click',()=>selected&&openProfile(selected,historyPage-1));$('historyNext').addEventListener('click',()=>selected&&openProfile(selected,historyPage+1));
$('searchForm').addEventListener('submit',e=>{e.preventDefault();query=$('search').value.trim().slice(0,80);segment=$('segment').value;load(1);});
$('segment').addEventListener('change',()=>{segment=$('segment').value;query=$('search').value.trim().slice(0,80);load(1);});
$('prev').addEventListener('click',()=>load(page-1));$('next').addEventListener('click',()=>load(page+1));$('refresh').addEventListener('click',()=>load(page));
$('audience').addEventListener('change',renderAudience);
const templates={
 ALL:['Hello! Vishwakarma Enterprises has hardware, pipes and fittings for your next project. Contact our shop for availability and prices. If you prefer not to receive offers, let us know.','नमस्ते! विश्वकर्मा एंटरप्राइजेज में पाइप, फिटिंग और हार्डवेयर उपलब्ध हैं। कीमत और उपलब्धता के लिए दुकान से संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।'],
 REPEAT:['Thank you for choosing Vishwakarma Enterprises. Planning another plumbing or hardware project? Contact us for current availability and prices. If you prefer not to receive offers, let us know.','विश्वकर्मा एंटरप्राइजेज को चुनने के लिए धन्यवाद। नया प्लंबिंग या हार्डवेयर का काम है? कीमत और उपलब्धता के लिए संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।'],
 INACTIVE:['Hello from Vishwakarma Enterprises. If you need pipes, fittings or hardware again, we are here to help. If you prefer not to receive offers, let us know.','विश्वकर्मा एंटरप्राइजेज की ओर से नमस्ते। पाइप, फिटिंग या हार्डवेयर की जरूरत हो तो हमसे संपर्क करें। ऑफ़र नहीं चाहिए तो हमें बताएं।']
};
$('template').addEventListener('click',()=>{$('draft').value=(templates[$('audience').value]||templates.ALL)[document.documentElement.lang==='hi'?1:0];$('draftFeedback').textContent=label('Draft prepared. No message sent.');});
$('copy').addEventListener('click',async()=>{const draft=$('draft').value.trim();if(!draft){$('draftFeedback').textContent=label('Write a draft first.');return;}try{await navigator.clipboard.writeText(draft);$('draftFeedback').textContent=label('Draft copied. No message sent.');}catch{$('draft').focus();$('draft').select();$('draftFeedback').textContent=label('Select and copy the draft manually.');}});
const observer=new MutationObserver(()=>{const lang=document.documentElement.lang;if(lang===lastLang)return;lastLang=lang;renderMetrics();renderList();renderAudience();renderProfile();if(lastError)setMessage(lastError);});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('pagehide',()=>{++listToken;++detailToken;controller?.abort();detailController?.abort();directory=profile=selected=null;$('list').replaceChildren();$('details').replaceChildren();$('metrics').replaceChildren();$('audienceInfo').replaceChildren();$('draft').value='';$('search').value='';query='';$('count').textContent='';$('asOf').textContent='';$('page').textContent='';$('crmContent').hidden=true;});
window.addEventListener('pageshow',e=>{if(e.persisted){if($('profileDialog').open)$('profileDialog').close();load(1);}});
$('sample').hidden=live;load();
