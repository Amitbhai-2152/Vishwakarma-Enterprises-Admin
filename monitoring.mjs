import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
import {validateReport,monitorStatus,runLabel} from './monitor-model.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id),root='https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/actions/runs/';
const node=(tag,txt='',cls='')=>{const e=document.createElement(tag);writeUI(e,txt);if(cls)e.className=cls;return e;};
let busy=false;
const fmt=s=>s?new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(s)):'—';
const sample=()=>{const now=Date.now(),make=(i,h,event,conclusion)=>({id:10000+i,event,status:'completed',conclusion,createdAt:new Date(now-h*3600000).toISOString(),updatedAt:new Date(now-h*3600000+30000).toISOString()});const s=make(3,2,'schedule','success');return {ok:true,workflow:'active',scheduled:s,runs:[s,make(2,8,'schedule','failure'),make(1,10,'workflow_dispatch','success')],checkedAt:new Date(now).toISOString()};};
function badge(kind,title,detail){$('badge').className='monitor-badge '+kind;setUI($('badge'),kind==='healthy'?'Responding':kind==='attention'?'Needs attention':kind==='paused'?'Paused':'Not confirmed');setUI($('headline'),title);setUI($('detail'),detail);}
function clear(){for(const id of ['scheduledAt','latestAt'])$(id).textContent='—';for(const id of ['scheduledResult','latestResult'])$(id).textContent='Not confirmed';$('history').replaceChildren();}
function render(d){
 clear();const s=monitorStatus(d),last=d.runs[0];badge(s.kind,s.label,s.message);
 $('scheduledAt').textContent=fmt(d.scheduled?.createdAt);setUI($('scheduledResult'),d.scheduled?runLabel(d.scheduled):'No scheduled result');
 $('latestAt').textContent=fmt(last?.createdAt);setUI($('latestResult'),last?runLabel(last):'No result');
 if(!d.runs.length)$('history').append(node('p','No recorded runs yet.','run-date'));
 for(const r of d.runs){const row=node('article','','run'),title=node('strong',ui(r.event==='schedule'?'Scheduled check':'Manual check'),'run-name'),date=node('span',fmt(r.createdAt)+' IST','run-date'),right=node('div','','run-right'),status=node('span',ui(runLabel(r)),'status '+(r.status==='completed'?r.conclusion==='success'?'healthy':'attention':'checking')),link=node('a','Run summary ↗');link.href=live?root+r.id:'#';link.target=live?'_blank':'_self';link.rel='noopener noreferrer';if(!live)link.addEventListener('click',e=>e.preventDefault());right.append(status,link);row.append(title,date,right);$('history').append(row);}
 $('statusMessage').textContent=live?'Status checked '+fmt(d.checkedAt)+' IST.':'Example history · not connected to GitHub.';
}
async function load(){if(busy)return;busy=true;$('refresh').disabled=true;$('access').hidden=true;clear();badge('waiting','Checking status','Retrieving the latest recorded monitoring status.');$('statusMessage').textContent='Checking…';
 try{
  if(!live){render(sample());return;}
  const r=await fetch('/api/admin-monitor-status',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'status'}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)}),d=await r.json();
  if(r.status===401||r.status===403&&d.code==='OWNER'){$('access').hidden=false;$('accessText').textContent=d.code==='OWNER'?'Reconnect the authorized GitHub owner account.':'Sign in to the admin panel.';badge('waiting','Owner access required','No monitoring results loaded.');$('statusMessage').textContent='Access required.';return;}
  if(!r.ok)throw Error(d.code==='RATE_LIMIT'?'RATE_LIMIT':'UNAVAILABLE');
  render(validateReport(d));
 }catch(e){clear();badge('waiting','Status unavailable',e.message==='RATE_LIMIT'?'GitHub API rate limit reached. Wait and check GitHub Actions directly.':'Could not read GitHub run metadata. Open GitHub Actions to verify.');$('statusMessage').textContent='No current result confirmed.';}
 finally{busy=false;$('refresh').disabled=false;}}
$('preview').hidden=live;if(!live){$('actions').href='#';$('actions').target='_self';$('actions').addEventListener('click',e=>e.preventDefault());}
$('refresh').addEventListener('click',load);void load();
