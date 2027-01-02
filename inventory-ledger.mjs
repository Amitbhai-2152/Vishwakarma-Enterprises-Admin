// Pure, deterministic manual ledger. Identical core embedded in InventoryRegister.gs.
const INV_MAX=1000000000,INV_LIMIT=10000,INV_BATCH=25;
function invFail(code){throw Error(code);}
function invExact(v,k){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(v,x));}
function invText(v,n){return typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);}
function invId(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
function invVariant(v){return Array.isArray(v)&&v.length===5&&invText(v[0],80)&&v[0].length>0&&invText(v[1],120)&&invText(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&['piece','meter','kg','litre','box'].includes(v[4]);}
function invKey(v){return JSON.stringify(v);}
function invQty(q,v,signed=false){return Number.isSafeInteger(q)&&q>=(signed?-INV_MAX:0)&&q<=INV_MAX&&(!['piece','box'].includes(v[4])||q%1000===0);}
function invIso(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;}
function invRevision(v){return Number.isInteger(v)&&v>=0&&v<=INV_LIMIT;}
function invAction(p,internal=false){
 if(internal&&p?.action==='auto')return invAutoCommand(p);
 if(invExact(p,['action'])&&['pause','automation'].includes(p.action))return p;
 if(invExact(p,['action','order','reviewed'])&&p.action==='reconcile'&&invOrderId(p.order)&&p.reviewed===true)return p;
 if(invExact(p,['action'])&&p.action==='list')return p;
 if(invExact(p,['action','variant'])&&p.action==='history'&&invVariant(p.variant))return p;
 if(!invExact(p,['action','requestId','type','note','supplier','invoice','lines'])||p.action!=='save'||!invId(p.requestId)||!['COUNT','RECEIVE','OFFLINE','LIMIT'].includes(p.type)||!invText(p.note,200)||!invText(p.supplier,120)||!invText(p.invoice,120)||p.type!=='RECEIVE'&&(p.supplier!==''||p.invoice!=='')||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>INV_BATCH)invFail('BAD_REQUEST');
 const seen=new Set();
 for(const l of p.lines){if(!invExact(l,['variant','quantity','revision'])||!invVariant(l.variant)||!invQty(l.quantity,l.variant)||!invRevision(l.revision)||((p.type==='RECEIVE'||p.type==='OFFLINE')&&l.quantity===0)||seen.has(invKey(l.variant)))invFail('BAD_REQUEST');seen.add(invKey(l.variant));}
 return {action:'save',requestId:p.requestId,type:p.type,note:p.note,supplier:p.supplier,invoice:p.invoice,lines:p.lines.map(l=>({variant:l.variant,quantity:l.quantity,revision:l.revision}))};
}
function invOrderId(v){return typeof v==='string'&&/^VE-\d{6,14}$/.test(v);}
function invAutoCommand(p){
 if(!invExact(p,['action','requestId','type','order','reference','registeredAt','completedAt','fingerprint','lines'])||p.action!=='auto'||!invId(p.requestId)||!['COMPLETE','RECONCILED','SERVICE_ONLY'].includes(p.type)||!invOrderId(p.order)||typeof p.reference!=='string'||!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(p.reference)||!invIso(p.registeredAt)||!invIso(p.completedAt)||p.completedAt<p.registeredAt||typeof p.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(p.fingerprint)||!Array.isArray(p.lines)||(p.type==='SERVICE_ONLY'?p.lines.length!==0:p.lines.length<1)||p.lines.length>100)invFail('BAD_REQUEST');
 const seen=new Set();for(const l of p.lines){if(!invExact(l,['variant','quantity','revision'])||!invVariant(l.variant)||!invQty(l.quantity,l.variant)||l.quantity<=0||!invRevision(l.revision)||seen.has(invKey(l.variant)))invFail('BAD_REQUEST');seen.add(invKey(l.variant));}return p;
}
function invAutoEligibility(state,lines,registeredAt,completedAt){
 let unknown=false,ambiguous=false,allCountedAfter=true;
 for(const l of lines){const r=state.get(invKey(l.variant));if(!r||r.stock===null){unknown=true;allCountedAfter=false;continue;}if(r.countedAt>=registeredAt)ambiguous=true;if(r.countedAt<=completedAt)allCountedAfter=false;}
 return {eligible:!unknown&&!ambiguous,reason:unknown?'COUNT_REQUIRED':ambiguous?'COUNT_OVERLAP':'READY',canReconcile:allCountedAfter};
}
function invEmpty(v){return {variant:v,stock:null,limit:0,revision:0,countedAt:null,at:null};}
function invApply(state,p,at){
 if(p.action==='auto'&&p.type==='SERVICE_ONLY'&&p.completedAt>at)invFail('BAD_REQUEST');
 const result=[];
 for(const l of p.lines){
  const prev=state.get(invKey(l.variant))||invEmpty(l.variant);
  if(prev.revision!==l.revision)invFail('CONFLICT');
  let next={...prev,revision:prev.revision+1,at};
  if(p.action==='auto'){
   if(prev.stock===null||p.completedAt>at)invFail('COUNT_REQUIRED');
   if(p.type==='RECONCILED'){if(prev.countedAt<=p.completedAt)invFail('COUNT_OVERLAP');}
   else{if(prev.countedAt>=p.registeredAt)invFail('COUNT_OVERLAP');next.stock=prev.stock-l.quantity;if(!invQty(next.stock,l.variant,true))invFail('QUANTITY');}
  }else if(p.type==='COUNT'){if(prev.stock!==null&&!p.note.trim())invFail('REASON_REQUIRED');next.stock=l.quantity;next.countedAt=at;}
  else if(p.type==='LIMIT')next.limit=l.quantity;
  else{if(prev.stock===null)invFail('COUNT_REQUIRED');next.stock=prev.stock+(p.type==='RECEIVE'?l.quantity:-l.quantity);if(!invQty(next.stock,l.variant,true))invFail('QUANTITY');}
  result.push(next);
 }
 for(const r of result)state.set(invKey(r.variant),r);
 return result;
}
function invReplay(events){
 if(!Array.isArray(events)||events.length>INV_LIMIT)invFail('CAPACITY');
 const state=new Map(),requests=new Map(),history=[],orders=new Map();let last='';
 for(const e of events){
  if(!invExact(e,['id','at','command'])||!invId(e.id)||!invIso(e.at)||e.at<last||requests.has(e.id))invFail('SCHEMA');
  const p=invAction(e.command,true);if(!['save','auto'].includes(p.action)||p.requestId!==e.id)invFail('SCHEMA');
  if(p.action==='auto'&&orders.has(p.order))invFail('SCHEMA');
  const records=invApply(state,p,e.at),item={id:e.id,at:e.at,command:p,records};requests.set(e.id,item);if(p.action==='auto')orders.set(p.order,item);history.push(item);last=e.at;
 }
 if(state.size>12000)invFail('CAPACITY');
 return {state,requests,history,last,orders};
}
function invStatus(r){return r.stock===null?'UNKNOWN':r.stock<0?'RECOUNT':r.stock===0?'OUT':r.limit>0&&r.stock<=r.limit?'LOW':'OK';}
function invRecord(r){if(!invExact(r,['variant','stock','limit','revision','countedAt','at'])||!invVariant(r.variant)||!(r.stock===null||invQty(r.stock,r.variant,true))||!invQty(r.limit,r.variant)||!invRevision(r.revision)||r.revision<1||!invIso(r.at)||!(r.countedAt===null||invIso(r.countedAt)&&r.countedAt<=r.at)||(r.stock===null)!==(r.countedAt===null))invFail('RESPONSE');return r;}
function invEvent(e){if(!invExact(e,['id','at','command','records'])||!invId(e.id)||!invIso(e.at))invFail('RESPONSE');const p=invAction(e.command,true);if(!['save','auto'].includes(p.action)||p.requestId!==e.id||!Array.isArray(e.records)||e.records.length!==p.lines.length)invFail('RESPONSE');for(let i=0;i<p.lines.length;i++){const l=p.lines[i],r=invRecord(e.records[i]);if(invKey(r.variant)!==invKey(l.variant)||r.revision!==l.revision+1||r.at!==e.at||p.type==='COUNT'&&(r.stock!==l.quantity||r.countedAt!==e.at)||p.type==='LIMIT'&&r.limit!==l.quantity)invFail('RESPONSE');}return {id:e.id,at:e.at,command:p,records:e.records};}
export {INV_MAX,INV_LIMIT,INV_BATCH,invAction,invApply,invReplay,invEmpty,invKey,invStatus,invRecord,invEvent,invVariant,invAutoEligibility,invAutoCommand,invOrderId};
