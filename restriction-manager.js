import {ui,parts,writeUI,setUI} from './admin-language-dynamic.mjs';
const $=id=>document.getElementById(id),reasons={spam:'Repeated spam',fake:'Repeated fake orders',cancel:'Repeated misleading cancellations',other:'Other misuse'},durationText={'1':'24 hours','7':'7 days','30':'30 days',permanent:'Until removed'};
const host=location.hostname,live=location.protocol==='https:'&&(host==='leafy-panda-558fad.netlify.app'||host==='ve-test-workspace--leafy-panda-558fad.netlify.app'||/^deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(host))&&!(/^deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(host)&&new URLSearchParams(location.search).get('sample')==='1');
const mode=host==='leafy-panda-558fad.netlify.app'?'PRODUCTION':'TEST';
let sampleRecords=[],page=1,total=0,query='',filter='ALL',busy=false,ready=false,displayed=[],pendingAction=null,toastTimer;
const fmt=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)writeUI(node,text);return node;};
const masked=m=>live?'+91 ••••••'+m.slice(-4):m+' · ••••000'+m.slice(-1);
const date=n=>fmt.format(new Date(n));
function motion(nodes){if(window.gsap&&!matchMedia('(prefers-reduced-motion: reduce)').matches)try{window.gsap.fromTo(nodes,{opacity:.3,y:8},{opacity:1,y:0,duration:.35,stagger:.045,ease:'power3.out',clearProps:'transform,opacity'});}catch{}}
function toast(message,error=false){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').className='toast'+(error?' error':'');$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
function notice(message,error=false){$('notice').textContent=message;$('notice').className='notice'+(error?' error':'');}
function controls(){ $('create').disabled=!ready||busy;$('refresh').disabled=busy;$('prev').disabled=busy||!ready||page<=1;$('next').disabled=busy||!ready||page*25>=total;for(const b of $('list').querySelectorAll('button[data-remove]'))b.disabled=busy||!ready; }
function simulate(p){
  const now=Date.now();sampleRecords=sampleRecords.map(r=>r.status==='ACTIVE'&&r.expiresAt!==null&&r.expiresAt<=now?{...r,status:'EXPIRED'}:r);
  if(p.action==='list'){const all=sampleRecords.filter(r=>(p.status==='ALL'||r.status===p.status)&&(!p.query||('000'+r.mobile.slice(-1)).includes(p.query))).sort((a,b)=>(a.status!=='ACTIVE')-(b.status!=='ACTIVE')||b.changedAt-a.changedAt);return {ok:true,records:all.slice((p.page-1)*25,p.page*25),total:all.length,active:sampleRecords.filter(r=>r.status==='ACTIVE').length,expired:sampleRecords.filter(r=>r.status==='EXPIRED').length,removed:sampleRecords.filter(r=>r.status==='REMOVED').length};}
  if(!/^DEMO-0[1-3]$/.test(p.mobile))throw Error('Only sample customers are permitted.');
  const old=sampleRecords.find(r=>r.mobile===p.mobile);let r;
  if(p.action==='restrict'){if(old?.status==='ACTIVE')throw Error('This sample already has an active restriction.');r={mobile:p.mobile,revision:(old?.revision||0)+1,reason:p.reason,changedAt:now,expiresAt:p.duration==='permanent'?null:now+Number(p.duration)*86400000,status:'ACTIVE'};}
  else{if(old?.status!=='ACTIVE'||old.revision!==p.revision)throw Error('Restriction changed. Refresh.');r={...old,revision:old.revision+1,changedAt:now,expiresAt:null,status:'REMOVED'};}
  sampleRecords=sampleRecords.filter(x=>x.mobile!==p.mobile);sampleRecords.push(r);return {ok:true,record:r};
}
async function request(p){
  if(!live)return simulate(p);
  const r=await fetch('/api/admin-restrictions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),cache:'no-store',signal:AbortSignal.timeout(27000)});
  let data;try{data=await r.json();}catch{throw Error('Register response unavailable. Refresh and try again.');}
  if(!r.ok||data.ok!==true)throw Error(data.error||'Register did not confirm the request.');return data;
}
function render(data){
  total=data.total;displayed=data.records;$('active').textContent=data.active;$('expired').textContent=data.expired;$('removed').textContent=data.removed;
  const root=$('list');root.replaceChildren();
  if(!displayed.length)root.append(el('p','empty',query||filter!=='ALL'?'No matching restrictions.':'No restrictions yet. New orders are unaffected by this feature.'));
  for(const r of displayed){
    const row=el('article','record'),info=el('div'),name=el('strong','',masked(r.mobile)),reason=el('small','',ui(reasons[r.reason])),updated=el('small','',parts(ui('Updated'),' ',date(r.changedAt))),expiry=el('small','',r.status==='REMOVED'?ui('Access restored'):r.expiresAt===null?ui('Until removed'):parts(ui(r.status==='EXPIRED'?'Expired':'Expires'),' ',date(r.expiresAt))),actions=el('div','record-actions'),tag=el('span','tag '+r.status.toLowerCase(),ui(r.status[0]+r.status.slice(1).toLowerCase()));
    info.append(name,reason,updated,expiry);actions.append(tag);
    if(live){const show=el('button','button secondary',ui('Show number'));show.type='button';let revealed=false;show.onclick=()=>{revealed=!revealed;name.textContent=revealed?'+91 '+r.mobile:masked(r.mobile);setUI(show,revealed?'Hide number':'Show number');};actions.append(show);}
    if(r.status==='ACTIVE'){const lift=el('button','button secondary','Restore access');lift.type='button';lift.dataset.remove='1';lift.onclick=()=>review({action:'remove',mobile:r.mobile,revision:r.revision});actions.append(lift);}
    row.append(info,actions);root.append(row);
  }
  $('pageInfo').textContent=total?((page-1)*25+1)+'–'+Math.min(page*25,total)+' of '+total:'0 records';motion(root.children);controls();
}
async function load(){
  if(busy)return;busy=true;ready=false;controls();
  try{const data=await request({action:'list',query,status:filter,page});if(!data.records.length&&page>1){page=1;const fresh=await request({action:'list',query,status:filter,page});render(fresh);}else render(data);ready=true;notice(live?mode+' · Private restriction register connected.':'INTERACTIVE PREVIEW · Fictional customers only. No live changes or customer data.');}
  catch(e){displayed=[];$('list').replaceChildren(el('p','empty',e.message));notice(e.message,true);for(const id of ['active','expired','removed'])$(id).textContent='—';}
  finally{busy=false;controls();}
}
function review(p){
  if(!ready||busy)return;pendingAction=p;const name=live?'+91 '+p.mobile:masked(p.mobile);
  setUI($('dialogTitle'),p.action==='remove'?'Restore order access?':'Confirm order restriction');
  $('dialogText').textContent=p.action==='remove'?name+' will be allowed to make new order requests again, subject to normal order rules.':name+' · '+reasons[p.reason]+' · '+durationText[p.duration]+'. Only new online orders are blocked.';
  setUI($('confirmAction'),p.action==='remove'?'Restore access':'Restrict new orders');$('confirmAction').className='button '+(p.action==='remove'?'secondary':'danger');$('confirm').showModal();
}
$('cancel').onclick=()=>$('confirm').close();$('confirm').addEventListener('close',()=>pendingAction=null);
$('confirmAction').onclick=async()=>{
  if(!pendingAction||busy)return;const p=pendingAction;pendingAction=null;$('confirm').close();busy=true;ready=false;controls();
  try{await request(p);if(p.action==='restrict'&&live)$('mobile').value='';toast((live?'':'Sample ')+(p.action==='remove'?'order access restored.':'restriction saved.'));page=1;query='';filter='ALL';$('query').value='';$('filter').value='ALL';}
  catch(e){toast(e.message,true);}
  finally{busy=false;await load();}
};
$('addForm').onsubmit=e=>{e.preventDefault();const mobile=live?$('mobile').value.trim():$('sample').value;if(live&&!/^[6-9]\d{9}$/.test(mobile)){toast('Enter a valid 10-digit Indian mobile number.',true);$('mobile').focus();return;}review({action:'restrict',mobile,reason:$('reason').value,duration:document.querySelector('[name=duration]:checked').value});};
$('filterForm').onsubmit=e=>{e.preventDefault();const q=$('query').value.trim();if(!/^\d{0,10}$/.test(q)){toast('Search using digits only.',true);return;}query=q;filter=$('filter').value;page=1;load();};
$('refresh').onclick=load;$('prev').onclick=()=>{if(page>1){page--;load();}};$('next').onclick=()=>{if(page*25<total){page++;load();}};
$('privateInput').hidden=!live;$('sampleInput').hidden=live;$('context').textContent=live?mode+' · PRIVATE ADMIN':'SAMPLE-ONLY INTERACTIVE PREVIEW';$('mobile').required=live;load();motion(document.querySelectorAll('.hero,.notice,.stats article,.panel'));

