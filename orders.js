import {normalizeArchive,archiveLinks} from './invoice-archive-meta.mjs';
import {ui,parts,writeUI,setUI} from './admin-language-dynamic.mjs';
import {originalEstimate,confirmationAmounts} from './orders-quote.mjs?v=12a3c';
import {captureRows,animateRows as motionRows,animateMetric,animateDetail,animateReview,animateSuccess} from './orders-motion.js?v=7f';
const SITE='https://leafy-panda-558fad.netlify.app',live=location.origin===SITE;
const test=location.origin==='https://ve-test-workspace--leafy-panda-558fad.netlify.app'||location.origin==='https://deploy-preview-12--leafy-panda-558fad.netlify.app'&&new URLSearchParams(location.search).get('sample')!=='1';
const demo=!live&&!test;
const $=id=>document.getElementById(id);
const labels={UNCONFIRMED:'Awaiting confirmation',CONFIRMED:'Confirmed',READY:'Ready for pickup',OUT_FOR_DELIVERY:'Out for delivery',COMPLETED:'Completed',CANCELLED:'Cancelled'};
const actions={CONFIRMED:'Confirm order',READY:'Mark ready for pickup',OUT_FOR_DELIVERY:'Mark out for delivery',COMPLETED:'Mark completed',CANCELLED:'Cancel order'};
const money=v=>Number.isSafeInteger(v)?'₹'+(v/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}):'Pending';
const date=s=>s?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(s))+' IST':'—';
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;writeUI(e,text);return e};
const replace=(target,...nodes)=>{target.textContent='';target.append(...nodes)};
const label=(s)=>labels[s]||'Unknown status';
function badge(s){return el('span',ui(label(s)),'chip '+String(s).toLowerCase())}
let selected=null,page=1,total=0,pageSize=25,busy=false,desired='',listRows=[],counts={},activeQuery='',authorized=false,noticeTimer=null,listScroll=0,viewingDetail=false,reviewTrigger=null,lastCounts={},lastStatuses=new Map();
const filter=()=>$('statusFilter').value;
const show=(id,msg)=>{writeUI($(id),msg||'');$(id).hidden=!msg};
const compact=()=>matchMedia('(max-width: 860px)').matches;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function notify(message){
 clearTimeout(noticeTimer);writeUI($('noticeText'),message||'');$('notice').hidden=!message;
 if(message){$('notice').classList.remove('arrived');void $('notice').offsetWidth;$('notice').classList.add('arrived');animateSuccess($('notice'));noticeTimer=setTimeout(()=>{$('notice').hidden=true},5000)}
}
$('dismissNotice').onclick=()=>notify('');
function enterDetail(){
 if(compact()&&!viewingDetail)listScroll=window.scrollY||window.pageYOffset||0;
 viewingDetail=true;document.body.classList.add('detail-view');
 if(compact())requestAnimationFrame(()=>window.scrollTo(0,0));
}
function leaveDetail(restore=true){
 const was=viewingDetail;viewingDetail=false;document.body.classList.remove('detail-view');
 if(was&&compact()&&restore)requestAnimationFrame(()=>{
  window.scrollTo(0,listScroll);
  const row=Array.from(document.querySelectorAll('.order-row')).find(b=>b.getAttribute('aria-current')==='true');
  if(row)row.focus({preventScroll:true});else $('inboxPanel').focus({preventScroll:true});
 });
}
function animate(el,name){if(reduced())return;el.classList.remove(name);void el.offsetWidth;el.classList.add(name)}
function loadingDetail(){
 const skeleton=el('div','','detail-skeleton');skeleton.setAttribute('role','status');
 const text=el('p',ui('Loading order details…'),'muted');skeleton.append(text);
 for(let i=0;i<5;i++){const bar=el('span','','skeleton-line');bar.setAttribute('aria-hidden','true');skeleton.append(bar)}
 replace($('details'),skeleton);
}
function detailFocus(){const h=$('details').querySelector('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}

function allowed(status,method){return status==='UNCONFIRMED'?['CONFIRMED','CANCELLED']:status==='CONFIRMED'?[method==='pickup'?'READY':'OUT_FOR_DELIVERY','CANCELLED']:['READY','OUT_FOR_DELIVERY'].includes(status)?['COMPLETED','CANCELLED']:[]}
const fixtures=[
 ['VE-000008','VE-SAMPX001','Rajesh Kumar','delivery',190000,5000,'UNCONFIRMED',0],
 ['VE-000007','VE-SAMPX002','Sunita Devi','pickup',148500,0,'UNCONFIRMED',0],
 ['VE-000006','VE-SAMPX003','Mohan Singh','delivery',620000,50000,'CONFIRMED',1],
 ['VE-000005','VE-SAMPX004','Vikram Kumar','pickup',96500,0,'READY',2],
 ['VE-000004','VE-SAMPX005','Anita Kumari','delivery',307500,35000,'OUT_FOR_DELIVERY',2],
 ['VE-000003','VE-SAMPX006','Demo Buyer','pickup',120000,0,'COMPLETED',3],
 ['VE-000002','VE-SAMPX007','Sample Customer','pickup',77000,0,'CANCELLED',1]
];
const samples=fixtures.map(([id,reference,buyer,method,estimatePaise,fee,status,revision],i)=>{
 const created=new Date(Date.now()-i*3800000-120000).toISOString(),confirmed=!['UNCONFIRMED','CANCELLED'].includes(status),itemsPaise=confirmed?estimatePaise:null,deliveryPaise=confirmed?fee:null,totalPaise=confirmed?estimatePaise+fee:null;
 const history=revision?[{revision:1,at:created,status:status==='CANCELLED'?'CANCELLED':'CONFIRMED',note:status==='CANCELLED'?'Customer changed plans.':'Prices and stock checked.'},...(revision>1?[{revision:2,at:created,status:method==='pickup'?'READY':'OUT_FOR_DELIVERY',note:''}]:[]),...(revision>2?[{revision:3,at:created,status:'COMPLETED',note:''}]:[])].reverse():[];
 return {id,reference,buyer,method,created,mobileMasked:'•••• 0000',mobile:'9000000000',address:method==='delivery'?'Sample village, near the market':'',instructions:i===0?'Please confirm delivery time.':'',missing:0,mrpPaise:estimatePaise+10000,discountPaise:10000,estimatePaise,estimatedDeliveryPaise:fee,estimatedTotalPaise:estimatePaise+fee,status,revision,itemsPaise,deliveryPaise,totalPaise,offer:'SAMPLE',items:[{name:'UPVC Pipe',brand:'Sample brand',size:'25 mm',unit:'piece',quantity:4,amountPaise:estimatePaise-25000},{name:'UPVC Elbow',brand:'Sample brand',size:'25 mm',unit:'piece',quantity:10,amountPaise:35000}],history,allowed:allowed(status,method)};
});
function simulate(p){
 if(p.action==='list'){
  let count=Object.fromEntries(Object.keys(labels).map(k=>[k,samples.filter(o=>o.status===k).length]));
  const q=p.query.trim().toLowerCase(),orders=samples.filter(o=>(p.status==='ALL'||o.status===p.status)&&[o.buyer,o.id,o.reference,o.mobile].some(v=>v.toLowerCase().includes(q)));
  return {ok:true,count,orders,total:orders.length,page:1,pageSize:25};
 }
 const order=samples.find(s=>s.id===p.id&&s.reference===p.reference);
 if(!order)throw Error('Sample not found.');
 if(p.action==='update'){
  if(order.revision!==p.revision||!allowed(order.status,order.method).includes(p.status))throw Error('Reload the sample order.');
  if(p.status==='CONFIRMED'){order.itemsPaise=p.itemsPaise;order.deliveryPaise=p.deliveryPaise;order.totalPaise=p.itemsPaise+p.deliveryPaise}
  order.status=p.status;order.revision++;order.allowed=allowed(order.status,order.method);order.history.unshift({status:p.status,revision:order.revision,at:new Date().toISOString(),note:p.note});
 }
 return {ok:true,order:JSON.parse(JSON.stringify(order))};
}
async function api(body){
 if(demo)return simulate(body);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),26000);
 try{
  const r=await fetch('/api/admin-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
  const d=await r.json().catch(()=>({}));if(r.status===401){location.replace('admin-login.html?return=orders.html');throw Error('Sign in again.')}
  if(!r.ok||!d.ok)throw Error(d.error||'The register did not confirm the request. Reload before retrying.');
  return d;
 }finally{clearTimeout(timer)}
}
function setBusy(v){
 busy=v;document.body.classList.toggle('is-busy',v);$('list').setAttribute('aria-busy',String(v));$('details').setAttribute('aria-busy',String(v));$('refresh').disabled=v||!authorized;$('searchForm').querySelector('button').disabled=v;$('search').disabled=v;$('statusFilter').disabled=v;
 $('prev').disabled=v||page<=1;$('next').disabled=v||page*pageSize>=total;
 for(const b of document.querySelectorAll('.metric,.order-row,.flow-buttons button,.mobile-back,.detail-refresh'))b.disabled=v;
}
function metric(name,value,kind,group=[]){
 const b=el('button','','metric');b.type='button';b.dataset.metric=kind;b.setAttribute('aria-pressed',String(filter()===kind));if(filter()===kind)b.classList.add('selected');
 const number=el('strong',String(value));b.append(el('span',ui(name)),number);if(lastCounts[kind]!==undefined&&lastCounts[kind]!==value)number.classList.add('count-changed');animateMetric(b,number,lastCounts[kind],value,name);lastCounts[kind]=value;
 b.onclick=()=>{if(busy)return;$('statusFilter').value=kind;page=1;loadList()};return b;
}
function renderMetrics(){
 const n=k=>counts[k]??0;replace($('metrics'),metric('All requests',Object.keys(labels).reduce((a,k)=>a+n(k),0),'ALL'),metric('Awaiting confirmation',n('UNCONFIRMED'),'UNCONFIRMED'),metric('Confirmed',n('CONFIRMED'),'CONFIRMED'),metric('Completed',n('COMPLETED'),'COMPLETED'));
}
function renderList({animateRows=false,resetScroll=false}={}){
 const list=$('list'),positions=captureRows(list),priorScroll=resetScroll?0:list.scrollTop;replace(list);writeUI($('resultCount'),parts(total,' ',ui(total===1?'request':'requests'),(filter()!=='ALL'||activeQuery)?parts(' · ',ui('matching filters')):''));writeUI($('pageLabel'),parts(ui('Page'),' ',page,' / ',Math.max(1,Math.ceil(total/pageSize))));
 if(!listRows.length){const e=el('div','','empty');e.append(el('h3',ui('No matching requests')),el('p',ui('Try another status or search term.')));list.append(e);return}
 const nextStatuses=new Map();
 for(const r of listRows){
  const b=el('button','','order-row');b.type='button';b.dataset.motionId=r.id;if(animateRows)b.classList.add('row-enter');b.setAttribute('aria-current',String(selected?.id===r.id));b.setAttribute('aria-label','View '+r.id+' for '+r.buyer);
  const a=el('div',r.id+' · '+r.buyer,'row-head'),chip=badge(r.status),sub=el('span',parts(date(r.created),' · ',ui(r.method==='pickup'?'Store pickup':'Home delivery'),' · ',r.mobileMasked),'row-meta');
  const q=originalEstimate(r),amt=el('span','','row-amount');amt.append(el('strong',r.totalPaise!==null?money(r.totalPaise):r.missing?ui('Price pending'):money(q.total??q.net)),el('small',ui(r.totalPaise!==null?'Confirmed':q.total!==null?'Estimated total':r.missing?'Incomplete estimate':r.method==='pickup'?'Items only':'Items only · fee pending')));
  if(lastStatuses.has(r.id)&&lastStatuses.get(r.id)!==r.status){chip.classList.add('chip-changed');b.classList.add('row-updated')}
  nextStatuses.set(r.id,r.status);b.append(a,chip,sub,amt);b.onclick=()=>loadDetail(r,true);list.append(b);
 }
 lastStatuses=nextStatuses;list.scrollTop=priorScroll;motionRows(list,positions,animateRows);
}
function emptyDetail(){selected=null;leaveDetail(false);const e=el('div','','empty');e.append(el('div','VE','empty-symbol'),el('h2',ui('Select an order')),el('p',ui('See customer details, items and fulfilment actions here.')));replace($('details'),e)}
async function loadList({reopen=false}={}){
 if(busy)return;const first=$('workspace').hidden;setBusy(true);show('error','');$('loading').hidden=!first;
 try{
  const d=await api({action:'list',page,status:filter(),query:activeQuery});listRows=d.orders;counts=d.count;total=d.total;page=d.page;pageSize=d.pageSize;$('workspace').hidden=false;
  renderMetrics();renderList({animateRows:first||!reopen,resetScroll:!reopen});if(!reopen&&selected&&!listRows.some(r=>r.id===selected.id))emptyDetail();
 }catch(e){listRows=[];emptyDetail();$('workspace').hidden=true;show('error',e.message||'Could not load order requests.')}
 finally{$('loading').hidden=true;setBusy(false);}
}
function info(name,value,full=false){const a=el('div','','info'+(full?' full':''));a.append(el('span',ui(name)),el('strong',value||'—'));return a}
function section(parent,title){const s=el('section','','section');s.append(el('h3',typeof title==='string'?ui(title):title));parent.append(s);return s}
function totalLine(name,value,main=false){const a=el('div','','total-line'+(main?' main':''));a.append(el('span',ui(name)),el('strong',value==='Pending'?ui(value):value));return a}
function progressRail(o){
 if(o.status==='CANCELLED')return null;
 const steps=[['UNCONFIRMED','Requested'],['CONFIRMED','Confirmed'],[o.method==='pickup'?'READY':'OUT_FOR_DELIVERY',o.method==='pickup'?'Ready':'Dispatched'],['COMPLETED','Completed']];
 const current=steps.findIndex(step=>step[0]===o.status);const rail=el('ol','','progress-rail');rail.setAttribute('aria-label','Order progress');
 steps.forEach(([status,name],i)=>{const complete=i<current||o.status==='COMPLETED';const li=el('li','','progress-step'+(complete?' done':'')+(i===current?' current':''));if(i===current)li.setAttribute('aria-current','step');const dot=el('span',complete?'✓':String(i+1),'step-dot');dot.setAttribute('aria-hidden','true');li.append(dot,el('span',ui(name),'step-label'));rail.append(li)});return rail;
}
function renderArchive(body,order){
 const a=normalizeArchive(order.archive,order);
 if(!demo&&a.state==='DISABLED')return;
 const card=section(body,'PDF archive');
 if(demo){
  card.append(el('p',ui('Sample layout only. No actual bill or Drive file.'),'muted'));
  const link=el('a',ui('View sample layout'),'secondary');link.href='archive-review/short.html';link.target='_blank';link.rel='noopener noreferrer';card.append(link);return;
 }
 if(a.state!=='AVAILABLE'){card.append(el('p',ui(a.state==='PENDING'?'PDF not archived yet.':'PDF archive temporarily unavailable.'),'muted'));return;}
 const links=archiveLinks(a,order);if(!links)return;
 card.append(el('p',a.filename,'archive-filename'),el('p',parts(ui(a.kind==='SHOP_BILL'?'Original shop bill':'Original registered estimate'),' · ',date(a.archivedAt)),'muted'));
 const actions=el('div','','archive-actions');
 for(const [label,href] of [['View PDF',links.view],['Download PDF',links.download]]){const link=el('a',ui(label),'secondary');link.href=href;link.target='_blank';link.rel='noopener noreferrer';actions.append(link);}
 card.append(actions,el('p',ui('Private Google Drive file. Sign in to its authorized Google account.'),'muted'));
}

function renderDetail(o,{updated=false}={}){
 const body=el('div','','detail-body'+(updated?' updated-detail':''));body.dataset.status=o.status;
 const tools=el('div','','detail-toolbar'),back=el('button',ui('← Back to requests'),'secondary mobile-back');back.type='button';back.onclick=()=>leaveDetail();
 const refresh=el('button',ui('↻ Refresh'),'secondary detail-refresh');refresh.type='button';refresh.onclick=()=>$('refresh').click();tools.append(back,refresh);body.append(tools);
 const head=el('div','','detail-head'),title=el('div');const heading=el('h2',o.id);heading.tabIndex=-1;title.append(heading,el('p',parts(ui('Ref.'),' ',o.reference,' · ',date(o.created))));const state=badge(o.status);if(updated)state.classList.add('chip-changed');head.append(title,state);body.append(head);
 const rail=progressRail(o);if(rail)body.append(rail);
 const flow=section(body,'Fulfilment');flow.append(el('p',ui(o.status==='UNCONFIRMED'?'This is a registered estimate request, not a confirmed sale. Check the WhatsApp message and stock before confirming.':o.status==='COMPLETED'?'Order marked completed. This is not a payment receipt.':o.status==='CANCELLED'?'Order marked cancelled. The original request remains in the register.':'Update the order when its fulfilment status actually changes.'),'muted'));
 const buttons=el('div','','flow-buttons');
 for(const state of o.allowed){
  const b=el('button',ui(actions[state]||label(state)),state==='CANCELLED'?'danger':'primary');b.type='button';b.dataset.status=state;b.onclick=()=>openReview(state);buttons.append(b)
 }
 if(buttons.children.length)flow.append(buttons);
 const customer=section(body,'Customer & delivery'),g=el('div','','customer-grid');g.append(info('Buyer',o.buyer),info('Mobile',o.mobile),info('Fulfilment',ui(o.method==='pickup'?'Store pickup':'Home delivery')));
 if(o.method==='delivery')g.append(info('Delivery address',o.address,true));else if(o.address)g.append(info('Customer address (optional)',o.address,true));if(o.instructions)g.append(info('Customer instructions',o.instructions,true));customer.append(g);
 const mobile=String(o.mobile||'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
 if(live&&/^[6-9]\d{9}$/.test(mobile)){const a=el('a',ui('Contact on WhatsApp'),'contact');a.href='https://wa.me/91'+mobile;a.target='_blank';a.rel='noopener noreferrer';customer.append(a)}
 const items=section(body,parts(ui(o.staffOrder===true?'Shop estimate items':'Estimate items'),' · ',o.items.length));
 for(const it of o.items){const row=el('div','','item'),main=el('div');main.append(el('strong',it.name),el('small',[it.brand,it.size,it.quantity+' '+it.unit].filter(Boolean).join(' · ')));if(o.serviceOrder===true&&it.kind==='service'&&Number.isSafeInteger(it.unitPricePaise)){main.append(el('small',parts(ui('Service'),' · ',money(it.unitPricePaise),' / ',it.unit),'muted'));}else if(o.staffOrder===true&&Number.isSafeInteger(it.sellingPricePaise)){main.append(el('small',parts(ui('Catalogue MRP:'),' ',it.catalogueMrpPaise===null?ui('Not published'):money(it.catalogueMrpPaise),' · ',ui('Selling price'),': ',money(it.sellingPricePaise),it.priceSource==='STAFF_OVERRIDE'?parts(' · ',ui('Adjusted')):''),'muted'));}row.append(main,el('span',money(it.amountPaise),'number'));items.append(row)}
 const quote=section(body,'Original estimate'),totals=el('div','','totals');
 const q=originalEstimate(o);
 totals.append(totalLine(o.serviceOrder===true?'Products & services subtotal':o.staffOrder===true?'Items selling subtotal':'Items MRP',money(o.mrpPaise)),totalLine('Discount',o.discountPaise===null?'Pending':'− '+money(o.discountPaise)),totalLine('Net items',money(q.net)),totalLine('Estimated delivery',q.fee===0&&o.method==='delivery'?parts(ui('Free'),' · ',money(0)):money(q.fee)),totalLine('Estimated total',money(q.total),true));
 if(o.offer)quote.append(el('p',parts(ui('Applied offer'),': ',o.offer),'muted'));quote.append(totals,el('p',parts(o.missing?parts(o.missing,' ',ui('item price(s) pending.'),' '):'',ui(o.method==='pickup'?'Store pickup has no delivery fee.':q.fee===null?'Delivery fee requires shop confirmation.':'Original delivery quote saved with the request. Verify location and delivery before confirming.')),'total-caption'));
 if(o.totalPaise!==null){const confirmed=section(body,'Confirmed order amount'),g=el('div','','totals');g.append(totalLine('Confirmed items after discount',money(o.itemsPaise)),totalLine('Delivery fee',money(o.deliveryPaise)),totalLine('Final amount',money(o.totalPaise),true));confirmed.append(g,el('p',ui('This total is recorded separately; the original estimate is unchanged.'),'total-caption'))}
 renderArchive(body,o);
 const history=section(body,'Activity history'),timeline=el('div','','timeline');
 for(const event of [...o.history,{status:'UNCONFIRMED',at:o.created,note:'Estimate request registered.'}]){const t=el('div','','event');t.dataset.status=event.status;t.append(el('strong',ui(label(event.status))),el('small',date(event.at)));if(event.note)t.append(el('p',event.note));timeline.append(t)}history.append(timeline);replace($('details'),body);animateDetail(body,updated);
}
async function loadDetail(row,scroll=false){
 if(busy)return;if(scroll)enterDetail();setBusy(true);show('error','');loadingDetail();
 try{const d=await api({action:'detail',id:row.id,reference:row.reference});selected=d.order;renderDetail(selected);renderList();if(scroll&&compact())detailFocus()}
 catch(e){emptyDetail();show('error',e.message||'Could not open order.')}
 finally{setBusy(false)}
}
function parseMoney(s){const raw=s.trim();if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw))return null;const [whole,frac='']=raw.split('.');return Number(whole)*100+Number(frac.padEnd(2,'0'))}
function previewTotal(){const items=parseMoney($('itemAmount').value),delivery=parseMoney($('deliveryAmount').value);const value=items===null||delivery===null?'—':money(items+delivery);if($('totalPreview').textContent!==value){$('totalPreview').textContent=value;animate($('totalPreview'),'total-changed')}}
function openReview(state){
 if(!selected||busy||!selected.allowed.includes(state))return;desired=state;reviewTrigger=document.activeElement;$('reviewForm').reset();show('dialogError','');setUI($('reviewTitle'),actions[state]);writeUI($('reviewInfo'),parts(selected.id,' · ',selected.buyer,' → ',ui(label(state))));$('amountFields').hidden=state!=='CONFIRMED';setUI($('noteLabel'),state==='CANCELLED'?'Cancellation reason (required)':'Internal note (optional)');$('noteCount').textContent='0 / 240';
 if(state==='CONFIRMED'){const amounts=confirmationAmounts(selected);$('itemAmount').value=amounts.items;$('deliveryAmount').value=amounts.delivery;$('deliveryAmount').disabled=selected.method==='pickup';previewTotal()}
 setUI($('saveReview'),state==='CANCELLED'?'Cancel order':'Confirm update');$('saveReview').className=state==='CANCELLED'?'danger':'primary';$('review').showModal();document.body.classList.add('review-open');animateReview($('review'));
}
$('reviewForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!selected)return;show('dialogError','');
 const note=$('internalNote').value.replace(/[\r\n]+/g,' ').trim();if(desired==='CANCELLED'&&!note){show('dialogError',ui('Enter a cancellation reason.'));$('internalNote').focus();return}
 if(/[\x00-\x1f\x7f]/.test(note)){show('dialogError',ui('Use a single-line note.'));return}
 let itemsPaise=null,deliveryPaise=null;
 if(desired==='CONFIRMED'){
  itemsPaise=parseMoney($('itemAmount').value);deliveryPaise=parseMoney($('deliveryAmount').value);
  if(itemsPaise===null||deliveryPaise===null||itemsPaise+deliveryPaise>100000000000){show('dialogError',ui('Enter valid item and delivery amounts (up to two decimal places).'));return}
  if(!$('ack').checked){show('dialogError',ui('Confirm you verified the prices, availability and delivery fee.'));return}
 }
 const p={action:'update',id:selected.id,reference:selected.reference,revision:selected.revision,status:desired,itemsPaise,deliveryPaise,note};setBusy(true);$('saveReview').disabled=true;$('closeReview').disabled=true;$('cancelReview').disabled=true;setUI($('saveReview'),'Saving…');$('saveReview').classList.add('saving');
 try{const d=await api(p);selected=d.order;$('review').close();renderDetail(selected,{updated:true});notify(parts(selected.id,' · ',ui(label(selected.status)),demo?' (sample)':test?' (TEST)':''));detailFocus();setBusy(false);await loadList({reopen:true});}
 catch(ex){$('review').close();emptyDetail();show('error',(ex.message||'Update could not be confirmed.')+' Reload the order before trying again.');}
 finally{$('saveReview').classList.remove('saving');$('saveReview').disabled=false;$('closeReview').disabled=false;$('cancelReview').disabled=false;setBusy(false)}
});
$('closeReview').onclick=$('cancelReview').onclick=()=>{if(!busy)$('review').close()};$('review').addEventListener('cancel',e=>{if(busy)e.preventDefault()});$('review').addEventListener('close',()=>{document.body.classList.remove('review-open');if(reviewTrigger?.isConnected&&!busy)reviewTrigger.focus({preventScroll:true});reviewTrigger=null});
$('itemAmount').oninput=$('deliveryAmount').oninput=previewTotal;$('internalNote').oninput=()=>$('noteCount').textContent=$('internalNote').value.length+' / 240';
$('searchForm').onsubmit=e=>{e.preventDefault();if(busy)return;activeQuery=$('search').value.trim();page=1;loadList()};$('statusFilter').onchange=()=>{page=1;loadList()};$('prev').onclick=()=>{if(page>1){page--;loadList()}};$('next').onclick=()=>{if(page*pageSize<total){page++;loadList()}};
$('inboxPanel').tabIndex=-1;
$('refresh').onclick=async()=>{if(busy)return;const old=compact()&&!viewingDetail?null:selected;notify('');await loadList({reopen:true});if(old&&!$('workspace').hidden)await loadDetail(old)};
$('logout').onclick=async()=>{if(busy)return;try{const r=await fetch('/api/admin-auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'}),cache:'no-store'});if(!r.ok)throw Error('Could not sign out. Please retry.');location.replace('admin-login.html')}catch(e){show('error',e.message)}};
(async()=>{
 try{
  if(demo){$('previewBanner').hidden=false;setUI($('sourceLabel'),'Sample data')}
  else{
   const r=await fetch('/api/admin-auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify'}),cache:'no-store'});
   const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok){location.replace('admin-login.html?return=orders.html');return}
   $('logout').hidden=false;setUI($('sourceLabel'),test?'TEST register':'Private register');
   if(test){$('previewBanner').hidden=false;setUI($('previewBanner').querySelector('strong'),'TEST · Google Sheets');setUI($('previewBanner').querySelector('span'),'Fictional orders only. Status updates save to the TEST register, not production.');}
  }
  authorized=true;await loadList();
 }catch(e){$('loading').hidden=true;show('error',ui('Could not verify access. Refresh the page to retry.'))}
})();

