// Only fixed, non-sensitive backup tasks and owner-attested calendar dates.
const DAY=86400000;
const sheet=(name)=>'https://drive.google.com/drive/search?q='+encodeURIComponent('title:"Vishwakarma Enterprises – '+name+'"');
export const tasks=Object.freeze([
 {id:'orders',name:'Orders & customer records',icon:'▤',days:1,group:'records',source:'Estimate Register',detail:'Orders, activity, tracking access, restrictions and notification ledger tabs. Copy the entire workbook.',links:[['Find in Drive',sheet('Estimate Register')]]},
 {id:'payments',name:'Payments & collections',icon:'₹',days:1,group:'records',source:'Private Payments',detail:'Receipts, refunds, corrections and outstanding balance history.',links:[['Find in Drive',sheet('Private Payments')]]},
 {id:'inventory',name:'Inventory & stock',icon:'▦',days:1,group:'records',source:'Private Inventory',detail:'Counts, purchases, stock deductions and reconciliation history.',links:[['Find in Drive',sheet('Private Inventory')]]},
 {id:'complaints',name:'Customer complaints',icon:'◉',days:7,group:'records',source:'Customer Complaints',detail:'Complaint records and resolution history.',links:[['Find in Drive',sheet('Customer Complaints')]]},
 {id:'costs',name:'Purchase costs',icon:'₹',days:7,group:'records',source:'Private Purchase Costs',detail:'Historical buying rates and variant cost history.',links:[['Find in Drive',sheet('Private Purchase Costs')]]},
 {id:'finance',name:'Historical financial snapshots',icon:'≈',days:7,group:'records',source:'Private Financial Snapshots',detail:'Estimated and verified historical merchandise cost snapshots.',links:[['Find in Drive',sheet('Private Financial Snapshots')]]},
 {id:'expenses',name:'Operating expenses',icon:'₹',days:7,group:'records',source:'Private Expenses',detail:'Expense entries, adjustments and recorded operating costs.',links:[['Find in Drive',sheet('Private Expenses')]]},
 {id:'repositories',name:'Website, catalogue & settings',icon:'⌘',days:7,group:'recovery',source:'Both GitHub repositories',detail:'Keep separate private repository backups after changes, including Git history and tracked assets. GitHub alone is not an independent backup.',links:[['Admin repository','https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin'],['Customer repository','https://github.com/Amitbhai-2152/Vishwakarma-Enterprises']]},
 {id:'configuration',name:'Service recovery notes',icon:'⚙',days:30,group:'recovery',source:'Apps Script, Netlify, Cloudflare & OneSignal',detail:'Privately record deployed versions, bindings, trigger schedules, environment scopes, recovery order and secure references to keys; update after every configuration change. Never store raw secrets here.',links:[['Apps Script','https://script.google.com/home'],['Netlify','https://app.netlify.com/'],['Cloudflare','https://dash.cloudflare.com/'],['OneSignal','https://dashboard.onesignal.com/']]}
]);
export const STORAGE_KEY='ve-backup-checklist-v1';
export const todayIST=(now=Date.now())=>new Date(now+19800000).toISOString().slice(0,10);
export const dayNumber=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/DAY:NaN;};
export function sanitize(raw,today){
 const out={};if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||!raw.history||typeof raw.history!=='object'||Array.isArray(raw.history))return out;
 for(const t of tasks){const history=raw.history[t.id];if(!Array.isArray(history))continue;const valid=[...new Set(history.slice(0,50).filter(x=>Number.isFinite(dayNumber(x))&&dayNumber(x)<=dayNumber(today)))].sort().reverse().slice(0,5);if(valid.length)out[t.id]=valid;}
 return out;
}
export function state(task,history,today){
 const last=history[task.id]?.[0];if(!last)return {kind:'unknown',last:null,due:null};
 const next=dayNumber(last)+task.days,days=next-dayNumber(today);
 return {kind:days<=0?'due':'current',last,due:new Date(next*DAY).toISOString().slice(0,10),days};
}
export function mark(history,id,today){
 if(!tasks.some(t=>t.id===id)||!Number.isFinite(dayNumber(today)))throw Error('Invalid task or date');
 return {...history,[id]:[today,...(history[id]||[]).filter(x=>x!==today)].slice(0,5)};
}
export function undo(history,id){
 if(!tasks.some(t=>t.id===id))throw Error('Invalid task');const next={...history};const dates=(history[id]||[]).slice(1);if(dates.length)next[id]=dates;else delete next[id];return next;
}
export const formatDate=s=>s?new Intl.DateTimeFormat('en-IN',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(s+'T00:00:00Z')):'Not verified';
