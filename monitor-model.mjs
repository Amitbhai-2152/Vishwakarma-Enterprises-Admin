const HOUR=3600000;
const completed=r=>r?.status==='completed';
const success=r=>completed(r)&&r.conclusion==='success';
const isRun=r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&['schedule','workflow_dispatch'].includes(r.event)&&['completed','queued','in_progress','waiting','requested','pending'].includes(r.status)&&Number.isFinite(Date.parse(r.createdAt))&&Number.isFinite(Date.parse(r.updatedAt))&&[null,'success','failure','cancelled','timed_out','skipped','neutral','action_required','stale','startup_failure'].includes(r.conclusion)&&!(completed(r)&&r.conclusion===null);
export function validateReport(d){
 if(!d||d.ok!==true||!['active','disabled_manually','disabled_inactivity','disabled_fork','deleted','not_found'].includes(d.workflow)||!Array.isArray(d.runs)||d.runs.length>5||d.runs.some(r=>!isRun(r))||new Set(d.runs.map(r=>r.id)).size!==d.runs.length||!(d.scheduled===null||isRun(d.scheduled)&&d.scheduled.event==='schedule')||!Number.isFinite(Date.parse(d.checkedAt)))throw Error('RESPONSE');
 return d;
}
export function monitorStatus(d,now=Date.now()){
 const latest=d.runs[0]||null,s=d.scheduled;
 if(d.workflow==='not_found'||d.workflow==='deleted')return {kind:'waiting',label:'Not installed',message:'The monitor is not available on the default branch yet.'};
 if(d.workflow!=='active')return {kind:'paused',label:'Monitoring paused',message:d.workflow==='disabled_inactivity'?'GitHub paused the schedule because the repository was inactive. Re-enable the workflow in GitHub.':'The workflow is not active. Open GitHub Actions to review.'};
 if(!s)return {kind:'waiting',label:'Awaiting first scheduled run',message:latest?'A manual run does not verify the automatic schedule.':'Run the workflow manually once, then wait for its first automatic run.'};
 const age=now-Date.parse(s.createdAt);
 if(age>12*HOUR||age< -5*60000)return {kind:'attention',label:'Schedule overdue',message:'No recent scheduled run is confirmed. Check workflow state and GitHub Actions; manual runs do not clear this warning.'};
 if(!completed(s))return {kind:'waiting',label:'Scheduled check running',message:'Waiting for the scheduled run to complete.'};
 if(!success(s))return {kind:'attention',label:'Scheduled check needs attention',message:'The last scheduled run did not pass. Open its run summary to see the failing check or execution issue.'};
 if(latest&&Date.parse(latest.createdAt)>=Date.parse(s.createdAt)&&completed(latest)&&!success(latest))return {kind:'attention',label:'Latest check needs attention',message:'A newer check did not pass. Open its run summary.'};
 if(latest&&!completed(latest))return {kind:'waiting',label:'Check in progress',message:'The previous scheduled run passed; wait for the newer check.'};
 return {kind:'healthy',label:'Latest scheduled check passed',message:'All nine public checks passed in the last scheduled run. This is not continuous uptime or proof of live checkout or private registers.'};
}
export function runLabel(r){if(!completed(r))return 'In progress';return r.conclusion==='success'?'Passed':r.conclusion==='failure'?'Failed':({cancelled:'Cancelled',timed_out:'Timed out',skipped:'Skipped',neutral:'Neutral',action_required:'Action needed',stale:'Stale',startup_failure:'Startup failure'}[r.conclusion]||'Not confirmed');}
