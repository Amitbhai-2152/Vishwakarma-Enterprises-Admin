import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
const PROD='https://leafy-panda-558fad.netlify.app',TEST='https://ve-test-workspace--leafy-panda-558fad.netlify.app';
const here=location.origin===PROD?'PRODUCTION':location.origin===TEST?'TEST':'PREVIEW';
const $=id=>document.getElementById(id);
const customerRoots={TEST:'https://vishwakarma-enterprises-test.netlify.app/',PRODUCTION:'https://amitbhai-2152.github.io/Vishwakarma-Enterprises/'};
const destinationRows=[['Customer website','Browse catalogue and products',''],['Checkout & estimates','Review and register orders','cart.html'],['Order tracking','Customer order status','track.html'],['Complaint form','Customer complaint submission','complaint.html']];
function driveSearch(name){return 'https://drive.google.com/drive/search?q='+encodeURIComponent('title:"'+name+'"');}
function renderDestinations(){
 const root=$('destinations'),test=selected==='TEST',url=customerRoots[selected];root.replaceChildren();
 const links=destinationRows.map(([title,desc,path])=>[title,desc,new URL(path,url).href]);
 const suffix=test?' (TEST)':'';
 links.push(['Estimate register','Find the private sheet in Google Drive',driveSearch('Vishwakarma Enterprises – Estimate Register'+suffix)],['Complaint register','Find the private sheet in Google Drive',driveSearch('Vishwakarma Enterprises – Customer Complaints'+suffix)]);
 for(const [title,desc,href] of links){const a=document.createElement('a');a.className='destination-link';a.href=href;a.target='_blank';a.rel='noopener noreferrer';const copy=document.createElement('span'),name=document.createElement('strong'),sub=document.createElement('small');name.textContent=title;sub.textContent=desc;copy.append(name,sub);const mark=document.createElement('span');mark.className='destination-arrow';mark.textContent='↗';a.append(copy,mark);root.append(a)}
 root.dataset.mode=selected;
 $('destinationDescription').textContent=test?'TEST destinations · Use fictional information only.':'PRODUCTION destinations · Real business records.';
}

const services=[
 ['github','GitHub access','Authenticated repository access','setup.html','↗'],
 ['catalogue','Product catalogue','Published product data · basic format','products.html','▦'],
 ['orders','Orders & estimates','Private register · signed read','orders.html','▤'],
 ['tracking','Order tracking page','Customer tracking page only','track.html','⌖'],
 ['complaints','Complaints','Private register · signed read','complaints.html','◉'],
 ['restrictions','Customer restrictions','Private register · signed read','restriction-manager.html','◇'],
 ['offers','Discounts & offers','Published offer rules · validation','cart.html','%'],
 ['settings','Website settings','Workspace configuration · read','control-center.html','⚙']
];
const labels={CONNECTED:'Confirmed',CONFIGURATION:'Setup needed',GITHUB_AUTH:'GitHub access needed',AUTH:'Sign in needed',SCHEMA:'Format issue',RESTRICTED:'Access restricted',UNAVAILABLE:'Not confirmed',CONTEXT:'Workspace restricted',DENIED:'Key mismatch',BUSY:'Register busy',CAPACITY:'Register limit',RATE_LIMIT:'Rate limited'};
const issueHelp={
 CONFIGURATION:'Check this workspace’s existing environment variables. Never copy production keys into TEST.',
 GITHUB_AUTH:'Reconnect the authorized GitHub account in production, or verify the existing TEST token in TEST.',
 AUTH:'Sign in to this workspace and try again.',
 SCHEMA:'The source did not match its expected format. Review its latest change before editing anything.',
 RESTRICTED:'Check the approved deployment and access permissions.',
 UNAVAILABLE:'Check your internet connection and the service deployment. Retry after a short wait.',
 CONTEXT:'Open the approved workspace. Do not use a review preview for live checks.',
 DENIED:'Verify the matching script key and server configuration for this workspace.',
 BUSY:'The register is temporarily busy. Wait and try again.',
 CAPACITY:'The register reported a capacity limit. Review it before accepting more records.',
 RATE_LIMIT:'Too many requests. Wait before trying again.'
};
const successHelp={github:'Repository access confirmed; write access was not tested.',catalogue:'Published product data was readable in the expected basic format.',orders:'The existing private order read returned successfully.',tracking:'The public tracking page responded. No customer lookup was attempted.',complaints:'The existing private complaint read returned successfully.',restrictions:'The existing private restriction read returned successfully.',offers:'Published offer rules passed their existing validator.',settings:'The selected workspace configuration was read successfully.'};
const cooldownKey='ve-health-cooldown-v1:'+here;
function storedCooldown(){try{const n=Number(sessionStorage.getItem(cooldownKey));return Number.isFinite(n)&&n>Date.now()&&n<=Date.now()+60000?n:0}catch{return 0}}
let selected=here==='PRODUCTION'?'PRODUCTION':'TEST',busy=false,cooldownUntil=storedCooldown(),timer;
$('current').textContent=here==='PREVIEW'?'Review preview':here==='TEST'?'TEST workspace':'Production workspace';
$('currentBadge').textContent=here==='PREVIEW'?'Preview only':here==='TEST'?'Fictional data only':'Live business';
$('currentBadge').classList.add(here==='TEST'?'test':here==='PRODUCTION'?'prod':'preview');
const rows=new Map(),results=new Map();
const stampKey=id=>'ve-health-last-v1:'+here+':'+id;
const formatTime=n=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(n)+' IST';
function lastSuccess(id){try{const n=Number(sessionStorage.getItem(stampKey(id)));return Number.isFinite(n)&&n>0&&n<=Date.now()?n:null}catch{return null}}
function saveSuccess(id){try{sessionStorage.setItem(stampKey(id),String(Date.now()))}catch{}}
function node(tag,cls,content=''){const e=document.createElement(tag);e.className=cls;writeUI(e,content);return e}
function targetLink(id,path){
 if(['catalogue','tracking','offers'].includes(id))return new URL(path,customerRoots[selected]).href;
 if(id==='github'&&selected==='TEST')return TEST+'/control-center.html';
 return (selected==='TEST'?TEST:PROD)+'/'+path;
}
for(const [id,name,sub,path,icon] of services){
 const row=node('article','service health-card');
 const top=node('div','service-top'),marker=node('span','service-icon',icon);marker.setAttribute('aria-hidden','true');
 const state=node('span','connection',ui('Not checked'));state.setAttribute('aria-live','polite');top.append(marker,state);
 const copy=node('div','service-copy');copy.append(node('h3','',name),node('p','service-scope',sub));
 const detail=node('p','service-detail','Run a check to see the result.');
 const bottom=node('div','service-bottom'),time=node('small','service-time','No successful check in this tab');
 const a=node('a','service-link','Open tool ↗');a.href=targetLink(id,path);a.onclick=e=>{
  if(!['catalogue','tracking','offers'].includes(id)&&(selected!==here||here==='PREVIEW')){
   e.preventDefault();navigate(id==='github'&&selected==='TEST'?'control-center.html':path)
  }
 };
 bottom.append(time,a);row.append(top,copy,detail,bottom);$('services').append(row);rows.set(id,{row,state,detail,time,a,path});
}
let pending='environment-manager.html';
function navigate(path='environment-manager.html'){
 pending=path;
 if(selected==='PRODUCTION'&&here!=='PRODUCTION'){$('confirm').showModal();return}
 location.assign((selected==='TEST'?TEST:PROD)+'/'+path);
}
function buttons(){
 const active=selected===here,seconds=Math.max(0,Math.ceil((cooldownUntil-Date.now())/1000));
 $('check').disabled=!active||busy||seconds>0;
 $('check').textContent=busy?'Checking…':active&&seconds?'Wait '+seconds+'s':results.size?'Check all again':'Check all services';
 const failed=[...results.values()].some(c=>c!=='CONNECTED'&&c!=='WORKING');
 $('retry').hidden=!active||!failed;$('retry').disabled=busy||seconds>0;
 if(seconds>0&&!timer){timer=setInterval(()=>{if(Date.now()>=cooldownUntil){clearInterval(timer);timer=null}buttons()},1000)}
}
function renderHealth(){
 const active=selected===here;
 let good=0,issues=0,working=0,unchecked=0,auth=false;
 for(const [id,{row,state,detail,time,a,path}] of rows){
  const code=active?results.get(id):null;
  const tone=code==='CONNECTED'?'good':code==='WORKING'?'working':code?'bad':'idle';
  if(code==='CONNECTED')good++;else if(code==='WORKING')working++;else if(code){issues++;if(code==='AUTH')auth=true}else unchecked++;
  state.className='connection '+tone;row.dataset.tone=tone;
  setUI(state,code==='WORKING'?'Checking…':code?(id==='tracking'&&code==='CONNECTED'?'Page reachable':labels[code]):active?'Not checked':'Open workspace');
  setUI(detail,code==='CONNECTED'?successHelp[id]:code==='WORKING'?'Waiting for a read-only response…':code?issueHelp[code]:active?'Run a check to see the result.':'Open this workspace to check securely.');
  const last=active?lastSuccess(id):null;
  time.textContent=last?'Last success: '+formatTime(last):'No successful check in this tab';
  a.href=targetLink(id,path);a.textContent=['catalogue','tracking','offers'].includes(id)?'Open customer page ↗':'Open tool ↗';
 }
 $('healthMode').textContent=selected+' WORKSPACE';
 $('goodCount').textContent=active&&results.size?String(good):'—';$('issueCount').textContent=active&&results.size?String(issues):'—';$('pendingCount').textContent=String(unchecked+working);
 $('healthProgress').value=good+issues;
 $('healthOverview').dataset.tone=working?'working':issues?'bad':good===rows.size?'good':'idle';
 $('healthTitle').textContent=!active?'Open workspace to check':working?'Checking your services':issues?'Some checks need attention':good===rows.size?'All checks confirmed':'Ready to check';
 $('summary').textContent=!active?'No live requests sent from this view.':working?good+issues+' of '+rows.size+' checks finished.':auth?'Sign in to this workspace and retry.':good+issues?good+' of '+rows.size+' checks confirmed. No records changed.':'No connections checked.';
 $('signIn').hidden=!auth;
 buttons();
}
function render(){
 const test=selected==='TEST',active=selected===here;
 renderDestinations();
 $('chooseTest').setAttribute('aria-pressed',String(test));$('chooseProd').setAttribute('aria-pressed',String(!test));
 $('modePanel').className='mode '+(test?'test':'prod');setUI($('modeTitle'),test?'Test workspace':'Production workspace');
 $('modeText').textContent=test?'Use fictional orders and practice changes safely. Live customer records stay separate.':'Manage real orders, complaints, restrictions and website settings.';
 $('target').textContent=(test?TEST:PROD).replace('https://','');
 setUI($('open'),active?'Workspace is open':test?'Open TEST workspace ↗':'Open production ↗');$('open').disabled=active;
 $('checkDescription').textContent=active?'Read-only checks of this workspace. No customer details are returned.':here==='PREVIEW'?'Review preview — open the approved workspace for real checks.':'Open this workspace first to check its connections securely.';
 renderHealth();
}
$('chooseTest').onclick=()=>{if(!busy){selected='TEST';render()}};$('chooseProd').onclick=()=>{if(!busy){selected='PRODUCTION';render()}};
$('open').onclick=()=>navigate();$('cancel').onclick=()=>$('confirm').close();$('confirmOpen').onclick=()=>location.assign(PROD+'/'+pending);
async function run(ids){
 if(busy||selected!==here||here==='PREVIEW'||Date.now()<cooldownUntil||!ids.length)return;
 busy=true;cooldownUntil=Date.now()+60000;try{sessionStorage.setItem(cooldownKey,String(cooldownUntil))}catch{};$('chooseTest').disabled=true;$('chooseProd').disabled=true;
 for(const id of ids)results.set(id,'WORKING');renderHealth();
 await Promise.all(ids.map(async service=>{
  let code='UNAVAILABLE';
  try{
   const res=await fetch('/api/admin-environment',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({service}),signal:AbortSignal.timeout(27000)});
   if(res.status===429)code='RATE_LIMIT';
   else if(res.status===401)code='AUTH';
   else if(res.status===403)code='CONTEXT';
   else if(res.ok){const d=await res.json();if(d.mode===here){if(d.ok===true&&d.code==='CONNECTED')code='CONNECTED';else if(d.ok===false&&Object.hasOwn(labels,d.code)&&d.code!=='CONNECTED')code=d.code}}
  }catch{}
  results.set(service,code);if(code==='CONNECTED')saveSuccess(service);renderHealth();
 }));
 busy=false;$('chooseTest').disabled=false;$('chooseProd').disabled=false;renderHealth();
}
$('check').onclick=()=>run([...rows.keys()]);
$('retry').onclick=()=>run([...results].filter(([,code])=>code!=='CONNECTED'&&code!=='WORKING').map(([id])=>id));
render();
