import {ui,parts,writeUI,setUI,localText} from './admin-language-dynamic.mjs';
import {tasks,STORAGE_KEY,todayIST,dayNumber,sanitize,state,mark,undo,formatDate} from './backup-model.mjs';
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const $=id=>document.getElementById(id);
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);writeUI(n,text);if(cls)n.className=cls;return n;};
let history={},authorized=false,busy=false,selected=null,operation='mark';
const examples=()=>{const d=todayIST(),old=n=>new Date((dayNumber(d)-n)*86400000).toISOString().slice(0,10);return {orders:[d,old(1)],payments:[old(1),old(3)],inventory:[d],complaints:[old(2)],costs:[old(8)],repositories:[old(3)],configuration:[old(10)]};};
function clearView(){authorized=false;history={};$('workspace').hidden=true;$('cards').replaceChildren();$('recoveryCards').replaceChildren();$('total').textContent='— / '+tasks.length;$('progress').value=0;}
function showAccess(reason){clearView();$('access').hidden=false;$('accessText').textContent=reason==='OWNER'?'Reconnect your authorized GitHub account.':reason==='AUTH'?'Sign in to the admin panel first.':'Could not verify owner access. Check your connection and retry.';$('summaryText').textContent='Owner access required.';}
async function verify(){
 if(!live)return true;
 try{const r=await fetch('/api/admin-backup-access',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify'}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)}),d=await r.json();if(!r.ok||d.ok!==true){showAccess(d.code);return false;}return true;}
 catch{showAccess('NETWORK');return false;}
}
function readLocal(){if(!live)return history;try{const raw=localStorage.getItem(STORAGE_KEY);return sanitize(raw?JSON.parse(raw):null,todayIST());}catch{$('feedback').textContent='Local verification history could not be loaded. Check browser storage.';return {};}}
function writeLocal(next){if(!live){history=next;return true;}try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,history:next}));history=next;return true;}catch{$('feedback').textContent='Could not save the verification date on this device. No saved confirmation was recorded.';return false;}}
function sourceLink(label,href){const a=el('a',label+' ↗');a.href=live?href:'#';a.target=live?'_blank':'_self';a.rel='noopener noreferrer';if(!live)a.addEventListener('click',e=>{e.preventDefault();$('feedback').textContent='Preview only — production destinations are disabled.';});return a;}
function makeCard(task,today){
 const s=state(task,history,today),a=el('article','','service backup-card'),head=el('div','','service-head'),icon=el('span',task.icon,'symbol'),title=el('div','','service-name');icon.setAttribute('aria-hidden','true');title.append(el('h3',ui(task.name)),el('p',ui(task.days===1?'Daily suggested':task.days===7?'Weekly suggested':'Monthly suggested'),'service-kind'));head.append(icon,title,el('span',ui(s.kind==='current'?'Within schedule':s.kind==='due'?'Due now':'Not recorded'),'status '+s.kind));a.append(head,el('p',task.detail,'detail'));
 const dates=el('div','','date-row'),last=el('div'),next=el('div');last.append(el('small','Last recorded'),el('strong',formatDate(s.last)));next.append(el('small','Next suggested'),el('strong',s.due?formatDate(s.due):'Make first backup'));dates.append(last,next);a.append(dates);
 const links=el('div','','source-links');for(const [label,href] of task.links)links.append(sourceLink(label,href));a.append(links);
 const footer=el('div','','service-footer'),source=el('small',task.source),button=el('button',s.last===today?'Verified today':'Record verification','solid');button.type='button';button.disabled=busy||s.last===today;button.setAttribute('aria-label','Record verification for '+task.name);button.addEventListener('click',()=>open(task,'mark'));footer.append(source,button);a.append(footer);
 const items=history[task.id]||[];if(items.length){const details=el('details','','history'),summary=el('summary','Verification history ('+items.length+')'),ul=el('ul');for(const d of items)ul.append(el('li',formatDate(d)+' · owner recorded'));const remove=el('button','Remove latest verification mark');remove.type='button';remove.disabled=busy;remove.addEventListener('click',()=>open(task,'undo'));details.append(summary,ul,remove);a.append(details);}
 return a;
}
function render(){
 if(!authorized)return;const today=todayIST(),states=tasks.map(t=>state(t,history,today)),counts={current:0,due:0,unknown:0};for(const s of states)counts[s.kind]++;
 for(const k of Object.keys(counts))$(k).textContent=counts[k];$('total').textContent=counts.current+' / '+tasks.length;$('progress').value=counts.current;
 $('summaryText').textContent=counts.due+counts.unknown? (counts.due+counts.unknown)+' tasks to review.':'All tasks within suggested schedule (owner recorded).';
 for(const [group,node] of [['records',$('cards')],['recovery',$('recoveryCards')]]){node.replaceChildren();let n=0;for(const t of tasks.filter(t=>t.group===group)){if($('dueOnly').checked&&state(t,history,today).kind==='current')continue;node.append(makeCard(t,today));n++;}if(!n)node.append(el('p','No tasks need attention in this section.','detail'));}
}
function open(task,op){
 if(busy||!authorized)return;selected=task;operation=op;$('dialogTitle').textContent=op==='mark'?'Record backup verification':'Remove verification mark';$('dialogText').textContent=task.name+' — '+task.source+'.';
 $('attestText').textContent=op==='undo'?'I want to remove the latest checklist date only. No real backup file will be deleted.':task.id==='configuration'?'I checked current private recovery notes today, including deployment versions, bindings and triggers. Secret values are not stored here.':task.id==='repositories'?'I made or updated private independent backups of both repositories today, including Git history, and checked that they are readable.':'I made or updated a dated backup today, opened it, checked its contents and confirmed that access is private.';
 $('attest').checked=false;$('save').disabled=true;setUI($('save'),op==='mark'?'Record verification':'Remove mark');$('confirm').showModal();
}
$('attest').addEventListener('change',()=>{$('save').disabled=!$('attest').checked||busy;});
$('cancel').addEventListener('click',()=>{if(!busy)$('confirm').close();});
$('confirm').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('save').addEventListener('click',async()=>{
 if(busy||!authorized||!selected||!$('attest').checked)return;busy=true;$('save').disabled=true;$('cancel').disabled=true;
 const task=selected,op=operation;
 try{
  if(!await verify()){ $('confirm').close();return; }
  if(live)history=readLocal();
  const next=op==='mark'?mark(history,task.id,todayIST()):undo(history,task.id);
  if(writeLocal(next)){$('feedback').textContent=op==='mark'?(live?'Verification date saved on this device.':'Example verification recorded; not saved.'):'Latest checklist mark removed; backup files are unchanged.';$('confirm').close();}
 }finally{busy=false;$('cancel').disabled=false;$('save').disabled=!$('attest').checked;render();}
});
$('dueOnly').addEventListener('change',render);
async function init(){
 if(busy)return;busy=true;$('retry').disabled=true;
 try{if(!await verify())return;authorized=true;$('access').hidden=true;$('workspace').hidden=false;history=live?readLocal():examples();render();}
 finally{busy=false;$('retry').disabled=false;render();}
}
$('retry').addEventListener('click',init);$('preview').hidden=live;
window.addEventListener('storage',e=>{if(live&&authorized&&e.key===STORAGE_KEY&&!busy){history=readLocal();render();}});
window.addEventListener('focus',()=>{if(authorized&&!busy){if(live)history=readLocal();render();}});
void init();
