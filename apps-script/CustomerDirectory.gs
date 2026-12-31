// Read-only production CRM helpers, invoked only after OrdersProduction's signed/replay guard.
// No writes, consent inference, contact exports, or messages.
const CRM_SEGMENTS=['ALL','REPEAT','ONE_REQUEST','INACTIVE','NO_COMPLETED','NO_VALID_MOBILE','VIP','NEW'];
const CRM_PAGE_SIZE=25;
const CRM_PERIODS=["ALL","7","30","90","365"];
function crmCleanAction(p){
  return keys(p,['action'])&&p.action==='customerFinancialSnapshot' ||
    keys(p,['action','mode','period'])&&p.action==='customerLeaderboard'&&['ORDERS','VALUE'].includes(p.mode)&&CRM_PERIODS.includes(p.period) ||
    (typeof crmContactAction==='function'&&crmContactAction(p)) ||
    (typeof crmRecordAction==='function'&&crmRecordAction(p)) ||
    keys(p,['action','page','query','segment'])&&p.action==='customerDirectory'&&integer(p.page,1,1000)&&textValue(p.query,80)&&CRM_SEGMENTS.includes(p.segment) ||
    keys(p,['action','id','reference','page'])&&p.action==='customerProfile'&&validId(p.id)&&validRef(p.reference)&&integer(p.page,1,1000);
}
function crmMobile(raw){
  const value=cleanCell(raw,24).trim().replace(/[\s()-]/g,'');
  const digits=value.replace(/^(?:\+91|91)(?=[6-9]\d{9}$)/,'');
  return /^[6-9]\d{9}$/.test(digits)?digits:null;
}
function crmText(raw,n){return cleanCell(raw,n).replace(/[\x00-\x1f\x7f]/g,' ').trim();}
function crmGroups(orders,history){
  const groups=new Map();
  for(const source of orders.values()){
    const r=source.row;
    // Anonymous shop receipts belong in Orders and Sales, never in customer profiles.
    if(String(r[5]).replace(/^'/,'')==='Walk-in Customer'&&String(r[6]??'')===''&&r[7]==='pickup')continue;
    const mobile=crmMobile(r[6]),groupKey=mobile?'m:'+mobile:'o:'+r[0],s=summary(source,history.get(r[0])||[]);
    const entry={id:s.id,reference:s.reference,created:s.created,status:s.status,completedAt:s.status==='COMPLETED'?currentState(history.get(r[0])||[]).at:null,totalPaise:s.totalPaise,method:s.method,buyer:crmText(r[5],72),address:crmText(r[8],280)};
    if(!groups.has(groupKey))groups.set(groupKey,{mobile,entries:[]});
    groups.get(groupKey).entries.push(entry);
  }
  for(const g of groups.values()){
    g.entries.sort((a,b)=>b.created.localeCompare(a.created)||b.id.localeCompare(a.id));
    const newest=g.entries[0],completed=g.entries.filter(e=>e.status==='COMPLETED');
    const value=completed.reduce((n,e)=>{if(!amount(e.totalPaise))fail('SCHEMA');return n+e.totalPaise;},0);
    if(!Number.isSafeInteger(value))fail('SCHEMA');
    g.summary={id:newest.id,reference:newest.reference,buyer:newest.buyer,mobileMasked:g.mobile?'•••• '+g.mobile.slice(-4):null,firstAt:g.entries[g.entries.length-1].created,lastAt:newest.created,requests:g.entries.length,completed:completed.length,cancelled:g.entries.filter(e=>e.status==='CANCELLED').length,completedValuePaise:value};
  }
  return [...groups.values()].sort((a,b)=>b.summary.lastAt.localeCompare(a.summary.lastAt)||b.summary.id.localeCompare(a.summary.id));
}
function crmMatches(g,segment,now){
  const s=g.summary;
  return segment==='ALL'||segment==='REPEAT'&&s.completed>=2||segment==='ONE_REQUEST'&&s.requests===1||segment==='INACTIVE'&&now-Date.parse(s.lastAt)>=90*86400000||segment==='NO_COMPLETED'&&s.completed===0||segment==='NO_VALID_MOBILE'&&!g.mobile||segment==='VIP'&&(s.completed>=5||s.completedValuePaise>=2500000)||segment==='NEW'&&now-Date.parse(s.firstAt)<=30*86400000;
}
function crmPage(rows,page){const total=rows.length,actual=Math.min(page,Math.max(1,Math.ceil(total/CRM_PAGE_SIZE)));return {total,page:actual,pageSize:CRM_PAGE_SIZE,rows:rows.slice((actual-1)*CRM_PAGE_SIZE,actual*CRM_PAGE_SIZE)};}
function crmProcess(p,orders,history,now=Date.now()){
  if(!crmCleanAction(p))fail('BAD_REQUEST');
  if(p.action==='customerFinancialSnapshot'&&orders.size>2500)fail('CAPACITY');
  const groups=crmGroups(orders,history);
  if(p.action==='customerFinancialSnapshot'){
    const customers=groups.map(g=>{const {id,reference,buyer,mobileMasked}=g.summary;return {id,reference,buyer,mobileMasked};});
    const rows=groups.flatMap((g,i)=>g.entries.map(e=>[e.id,e.reference,e.status,e.totalPaise,i]));
    return {snapshot:{customers,rows,asOf:new Date(now).toISOString()}};
  }
  if(typeof crmContactAction==='function'&&crmContactAction(p))return crmContactProcess(p,groups,now);
  if(p.action==='customerLeaderboard'){
    const cutoff=p.period==='ALL'?-Infinity:now-Number(p.period)*86400000;
    const rows=groups.map(g=>{const completed=g.entries.filter(e=>e.status==='COMPLETED'&&(p.period==='ALL'||Date.parse(e.completedAt)>=cutoff&&Date.parse(e.completedAt)<=now));
      const {id,reference,buyer,mobileMasked}=g.summary;return {id,reference,buyer,mobileMasked,completed:completed.length,completedValuePaise:completed.reduce((n,e)=>n+e.totalPaise,0)};}).filter(r=>r.completed>0);
    rows.sort((a,b)=>p.mode==='VALUE'?b.completedValuePaise-a.completedValuePaise||b.completed-a.completed||a.id.localeCompare(b.id):b.completed-a.completed||b.completedValuePaise-a.completedValuePaise||a.id.localeCompare(b.id));
    return {leaderboard:{mode:p.mode,period:p.period,total:rows.length,rows:rows.slice(0,10),asOf:new Date(now).toISOString()}};
  }
  if(p.action==='customerDirectory'){
    const counts=Object.fromEntries(CRM_SEGMENTS.map(seg=>[seg,groups.filter(g=>crmMatches(g,seg,now)).length]));
    const query=p.query.trim().toLowerCase(),digits=crmMobile(query)||query.replace(/[\s()+-]/g,'');
    const found=groups.filter(g=>crmMatches(g,p.segment,now)&&(!query||g.entries.some(e=>e.buyer.toLowerCase().includes(query)||e.id.toLowerCase().includes(query)||e.reference.toLowerCase().includes(query))||g.mobile&&/^\d+$/.test(digits)&&g.mobile.includes(digits)));
    return {directory:{...crmPage(found.map(g=>g.summary),p.page),counts,completedValuePaise:groups.reduce((n,g)=>n+g.summary.completedValuePaise,0),asOf:new Date(now).toISOString()}};
  }
  const source=orders.get(p.id);
  if(!source||source.row[2]!==p.reference)fail('NOT_FOUND');
  const mobile=crmMobile(source.row[6]),g=groups.find(x=>mobile?x.mobile===mobile:x.entries.some(e=>e.id===p.id&&e.reference===p.reference));
  if(!g)fail('NOT_FOUND');
  if(p.action==='customerRecord'||p.action==='saveCustomerRecord'){if(g.summary.id!==p.id||g.summary.reference!==p.reference)fail('STALE');return crmRecordProcess(p,g,now);}
  const location=g.entries.find(e=>e.address);
  const rows=g.entries.map(({id,reference,created,status,totalPaise,method})=>({id,reference,created,status,totalPaise,method}));
  return {profile:{customer:g.summary,mobile:g.mobile,address:location?.address||'',addressAt:location?.created||null,aliases:[...new Set(g.entries.map(e=>e.buyer).filter(Boolean))].slice(0,10),history:crmPage(rows,p.page)}};
}
