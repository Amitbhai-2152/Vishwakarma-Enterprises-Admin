import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id);
const definitions=[
 ['website','↗','Customer website','Homepage availability','https://vishwakarma-enterprises.navodaya2152.workers.dev/','Open website'],
 ['orders','▤','Orders','Private order register','orders.html','Manage orders'],
 ['payments','₹','Payments','Payment and order registers','payments.html','Manage payments'],
 ['finance','≈','Financial overview','Sales, profit and collections','financial-overview.html','Open dashboard'],
 ['complaints','◉','Complaints','Private complaint register','complaints.html','Manage complaints'],
 ['inventory','▦','Stock automation','Latest stock deduction scan','inventory.html','Manage stock'],
 ['billing','⌁','Shop billing','Configuration only','staff-price-code.html','Open billing code']
];
const text={
 READ_OK:'The authenticated read returned successfully. No business records changed.',
 WEBSITE_HTTP:'The production homepage returned an HTML response. Checkout and delivery are not tested.',
 WEBSITE_HTTP_ERROR:'The homepage did not return a successful HTML response. Open the customer website to investigate.',
 FINANCE_READ:'Today’s financial report and payment summary responded.',
 FINANCE_EXPENSES_PAUSED:'Today’s financial report responded. Expense management is disabled.',
 FINANCE_PARTIAL:'Sales responded, but finance or payment totals are incomplete. Open the detailed report.',
 EXPENSES_UNAVAILABLE:'Finance responded but the enabled expenses report is unavailable.',
 SCAN_RECENT:'Stock automation is enabled and its last recorded scan is less than one hour old, with no reported pending work.',
 AUTO_PAUSED:'Stock automation is paused. Existing stock records are unchanged.',
 NO_SCAN:'Automation is enabled, but no completed scan has been recorded. Check the Apps Script trigger.',
 SCAN_ERROR:'The latest stock scan reports an error. Open Inventory Manager to investigate.',
 SCAN_STALE:'The latest scan is over one hour old or has an invalid timestamp. Check the Apps Script trigger.',
 SCAN_PENDING:'The latest stock scan reports pending work or items for review. Check Inventory Manager.',
 BILLING_CONFIG:'The production billing switches and key formats passed. No code was generated; billing authorization and sales were not tested.',
 CONFIG:'Configuration needs attention. Check the appropriate production setup; do not copy secrets here.',
 AUTHORIZATION:'The private register rejected its signed request. Check the matching server configuration.',
 SESSION:'Your admin or GitHub owner connection needs attention. Sign in or reconnect.',
 REGISTER:'The register reported a schema or capacity issue. Review its setup before attempting changes.',
 BUSY:'The register is busy. Retry later.',
 DISABLED:'This feature is disabled. No activation was attempted.',
 TIMEOUT:'The service did not reply in time. Retry later.',
 READ_FAILED:'The service could not confirm a read. Open its manager to investigate.',
 NETWORK:'The check could not reach the admin diagnostic endpoint. Check your connection and retry.',
 RATE_LIMIT:'Too many checks in a short period. Wait one minute before trying again.',
 UNCHECKED:'Not checked in this session.',
 CHECKING:'Checking the service…'
};
const states={healthy:'Responding',attention:'Needs attention',unavailable:'Unavailable',paused:'Paused',configured:'Config checked',unchecked:'Not checked',checking:'Checking'};
const samples={
 website:['healthy','WEBSITE_HTTP'],orders:['healthy','READ_OK'],payments:['healthy','READ_OK'],finance:['attention','FINANCE_PARTIAL'],complaints:['healthy','READ_OK'],inventory:['attention','SCAN_STALE'],billing:['configured','BILLING_CONFIG']
};
const data=new Map(),els=new Map();
let running=false,blocked=false;
const node=(tag,content='',cls='')=>{const e=document.createElement(tag);writeUI(e,content);if(cls)e.className=cls;return e;};
function set(id,state,reason,at=null){data.set(id,{state,reason,at});const e=els.get(id);e.badge.className='status '+state;setUI(e.badge,states[state]);setUI(e.message,text[reason]);e.time.textContent=at?(live?'Checked '+new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit'}).format(new Date(at)):'Example result'):'—';summarize();}
function summarize(){
 const v=[...data.values()],done=v.filter(x=>!['unchecked','checking'].includes(x.state)).length, count=s=>v.filter(x=>x.state===s).length,attention=count('attention')+count('unavailable');
 $('total').textContent=done+' / '+definitions.length;$('progress').value=done;$('healthy').textContent=count('healthy');$('attention').textContent=attention;$('paused').textContent=count('paused');$('configured').textContent=count('configured');
 $('summaryText').textContent=done===0?'No checks run yet.':attention?attention+' service'+(attention===1?' needs':'s need')+' attention.':done<definitions.length?'Some checks are still pending.':'No issues reported by completed checks. Read-only scope applies.';
}
function showAccess(code){blocked=true;for(const id of els.keys())set(id,'unchecked','UNCHECKED');$('access').hidden=false;$('accessText').textContent=code==='OWNER'?'Connect your authorized GitHub owner account in Connection Setup.':'Sign in to the admin panel before checking production services.';}
function setBusy(value){running=value;$('scan').disabled=value;for(const e of els.values())e.button.disabled=value;}
async function check(id){
 if(blocked)return;
 set(id,'checking','CHECKING');
 if(!live){const [state,reason]=samples[id];set(id,state,reason,new Date().toISOString());return;}
 try{
  const r=await fetch('/api/admin-system-health',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({check:id}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
  if(blocked)return;
  if(r.status===429){set(id,'attention','RATE_LIMIT');return;}
  const d=await r.json();
  if(blocked)return;
  if(r.status===401||r.status===403&&d.code==='OWNER'){showAccess(d.code);set(id,'unchecked','UNCHECKED');return;}
  if(!r.ok||d.ok!==true||d.check!==id||!['healthy','attention','unavailable','paused','configured'].includes(d.state)||!Object.hasOwn(text,d.reason)||!Number.isFinite(Date.parse(d.checkedAt)))throw Error();
  set(id,d.state,d.reason,d.checkedAt);
 }catch{if(!blocked)set(id,'unavailable','NETWORK');}
}
async function run(ids){
 if(running)return;blocked=false;$('access').hidden=true;setBusy(true);for(const id of ids)set(id,'unchecked','UNCHECKED');
 $('scanMessage').textContent=live?'Checking selected services…':'Showing fictional example results…';
 try{for(let i=0;i<ids.length&&!blocked;i+=2)await Promise.all(ids.slice(i,i+2).map(check));}
 finally{setBusy(false);$('scanMessage').textContent=blocked?'Access required. Reconnect, then retry.':live?'Check finished. Results are not continuously monitored.':'Example results shown. No production requests sent.';}
}
for(const [id,symbol,name,kind,href,linkText] of definitions){
 const card=node('article','','service'),head=node('div','','service-head'),symbolEl=node('span',symbol,'symbol');symbolEl.setAttribute('aria-hidden','true');
 const nameEl=node('div','','service-name'),badge=node('span',ui('Not checked'),'status'),message=node('p','','message'),foot=node('div','','service-footer'),time=node('small','—'),actions=node('div','','service-actions'),link=node('a',linkText+' ↗'),button=node('button','Check');button.type='button';button.setAttribute('aria-label','Check '+name);link.href=href; if(!live){link.href='#';link.addEventListener('click',e=>{e.preventDefault();$('scanMessage').textContent='Example only — open the manager from your production admin panel.';});}
 nameEl.append(node('h3',name),node('p',kind,'service-kind'));head.append(symbolEl,nameEl,badge);actions.append(link,button);foot.append(time,actions);card.append(head,message,foot);$('cards').append(card);els.set(id,{badge,message,time,button});button.addEventListener('click',()=>run([id]));set(id,'unchecked','UNCHECKED');
}
$('scan').addEventListener('click',()=>run(definitions.map(x=>x[0])));
$('preview').hidden=live;
if(!live){$('scope').textContent='Example health report — no live connections.';for(const id of Object.keys(samples))set(id,...samples[id],new Date().toISOString());$('scanMessage').textContent='Sample results shown. Run a demonstration check.';}
