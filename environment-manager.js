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

const services=[['orders','Orders & estimates','Google Sheets order register','orders.html','▤'],['complaints','Complaints','Private complaint register','complaints.html','◉'],['restrictions','Customer restrictions','Customer restriction register','restriction-manager.html','◇'],['settings','Website settings','GitHub control configuration','control-center.html','⚙']];
let selected=here==='PRODUCTION'?'PRODUCTION':'TEST',busy=false;
$('current').textContent=here==='PREVIEW'?'Review preview':here==='TEST'?'TEST workspace':'Production workspace';
$('currentBadge').textContent=here==='PREVIEW'?'Preview only':here==='TEST'?'Fictional data only':'Live business';
$('currentBadge').classList.add(here==='TEST'?'test':here==='PRODUCTION'?'prod':'preview');
const rows=new Map();
for(const [id,name,sub,path,icon] of services){
 const row=document.createElement('article');row.className='service';
 const marker=document.createElement('span');marker.className='service-icon';marker.textContent=icon;marker.setAttribute('aria-hidden','true');
 const copy=document.createElement('div');copy.className='service-copy';const h=document.createElement('h3');h.textContent=name;
 const p=document.createElement('p');p.textContent=sub;const a=document.createElement('a');a.textContent='Open tool ↗';a.href=path;
 a.onclick=e=>{if(selected!==here||here==='PREVIEW'){e.preventDefault();navigate(path)}};
 copy.append(h,p,a);const state=document.createElement('span');state.className='connection';state.setAttribute('aria-live','polite');row.append(marker,copy,state);$('services').append(row);rows.set(id,{state,a,path});
}
let pending='environment-manager.html';
function navigate(path='environment-manager.html'){
 pending=path;
 if(selected==='PRODUCTION'&&here!=='PRODUCTION'){$('confirm').showModal();return}
 location.assign((selected==='TEST'?TEST:PROD)+'/'+path);
}
function render(){
 const test=selected==='TEST',active=selected===here;
 renderDestinations();
 $('signIn').hidden=true;
 $('chooseTest').setAttribute('aria-pressed',String(test));$('chooseProd').setAttribute('aria-pressed',String(!test));
 $('modePanel').className='mode '+(test?'test':'prod');$('modeTitle').textContent=test?'Test workspace':'Production workspace';
 $('modeText').textContent=test?'Use fictional orders and practice changes safely. Live customer records stay separate.':'Manage real orders, complaints, restrictions and website settings.';
 $('target').textContent=(test?TEST:PROD).replace('https://','');
 $('open').textContent=active?'Workspace is open':test?'Open TEST workspace ↗':'Open production ↗';$('open').disabled=active;
 $('checkDescription').textContent=active?'Read-only checks of the current workspace. No customer details are returned.':here==='PREVIEW'?'Design preview — open the approved workspace to check real connections.':'Open this workspace first to check its connections securely.';
 $('check').disabled=!active||busy;$('summary').textContent=active?'Ready to check.':test?'TEST requires a separately enabled Netlify branch deployment.':'Production access requires your admin session.';
 for(const {state,a,path} of rows.values()){state.className='connection';state.textContent=active?'Not checked':'Open workspace';a.href=(test?TEST:PROD)+'/'+path}
}
$('chooseTest').onclick=()=>{if(!busy){selected='TEST';render()}};$('chooseProd').onclick=()=>{if(!busy){selected='PRODUCTION';render()}};
$('open').onclick=()=>navigate();$('cancel').onclick=()=>$('confirm').close();$('confirmOpen').onclick=()=>location.assign(PROD+'/'+pending);
const labels={CONNECTED:'Connected',CONFIGURATION:'Setup needed',GITHUB_AUTH:'GitHub login needed',AUTH:'Sign in needed',SCHEMA:'Sheet format issue',RESTRICTED:'Access restricted',UNAVAILABLE:'Unavailable',CONTEXT:'Setup needed'};
$('check').onclick=async()=>{
 if(busy||selected!==here||here==='PREVIEW')return;
 busy=true;$('check').disabled=true;$('chooseTest').disabled=true;$('chooseProd').disabled=true;$('check').textContent='Checking…';$('summary').textContent='Checking read-only connections…';
 for(const {state} of rows.values()){state.textContent='Checking…';state.className='connection working'}
 let count=0,auth=false;
 await Promise.all([...rows].map(async([service,{state}])=>{
  let code='UNAVAILABLE';
  try{
   const res=await fetch('/api/admin-environment',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({service}),signal:AbortSignal.timeout(27000)});
   const d=await res.json();code=res.status===401?'AUTH':res.status===403?'CONTEXT':d.mode===here&&d.ok===true&&d.code==='CONNECTED'?'CONNECTED':d.mode===here&&Object.hasOwn(labels,d.code)&&d.code!=='CONNECTED'?d.code:'UNAVAILABLE';
  }catch{}
  if(code==='CONNECTED')count++;if(code==='AUTH')auth=true;
  state.textContent=labels[code];state.className='connection '+(code==='CONNECTED'?'good':'bad');
 }));
 $('summary').textContent=auth?'Sign in to this workspace and retry.':count+' of '+rows.size+' connections confirmed · '+new Intl.DateTimeFormat('en-IN',{timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date())+' IST. No records changed.';
 $('signIn').hidden=!auth;$('check').textContent='Check again';busy=false;$('check').disabled=false;$('chooseTest').disabled=false;$('chooseProd').disabled=false;
};
render();

