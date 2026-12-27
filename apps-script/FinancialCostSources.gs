// Add this file only to the NEW FinancialSnapshots project. Existing Orders and Costs sheets are read-only here.
const F_ORDER_HEADERS=['Private estimate no.','Sequence','Public reference','Registered at (IST)','Draft created (IST)','Buyer name','Mobile','Fulfilment','Delivery address','Instructions','Items MRP (INR)','Missing prices','Discount (INR)','Net items (INR)','Delivery fee (INR)','Final amount (INR)','Applied offer','Status','Items JSON','Request key hash','Payload hash'];
const F_COST_HEADERS=['Request ID','Variant JSON','Recorded at (UTC)','Cost (paise)','Revision'];
function finSource(name,title,tab,headers,bind){
 const id=finProp('FINANCE_SOURCE_'+name+'_ID'),old=finProp('FINANCE_SOURCE_'+name+'_BOUND');
 if(!/^[A-Za-z0-9_-]{20,150}$/.test(id)||id===finProp('FINANCE_SHEET_ID')||finProp('FINANCE_SOURCE_ORDERS_ID')===finProp('FINANCE_SOURCE_COSTS_ID')||(old&&old!==id)||(!bind&&old!==id))finFail('SOURCES_NOT_CONFIGURED');
 const b=SpreadsheetApp.openById(id),s=b.getSheetByName(tab);
 if(b.getId()!==id||b.getName()!==title||!s||s.getLastRow()<1||JSON.stringify(s.getRange(1,1,1,headers.length).getValues()[0])!==JSON.stringify(headers))finFail('SOURCE_SCHEMA');
 return {id,s};
}
function finSources(bind=false){
 return {orders:finSource('ORDERS','Vishwakarma Enterprises – Estimate Register','Estimate Register',F_ORDER_HEADERS,bind),costs:finSource('COSTS','Vishwakarma Enterprises – Private Purchase Costs','Cost History',F_COST_HEADERS,bind)};
}
function setupFinanceSources(){finBook(false);const x=finSources(true),p=PropertiesService.getScriptProperties();p.setProperty('FINANCE_SOURCE_ORDERS_BOUND',x.orders.id);p.setProperty('FINANCE_SOURCE_COSTS_BOUND',x.costs.id);console.log('PASS: read-only production Orders and Purchase Costs sources bound. No source rows changed.');}
function finVariant(v){return Array.isArray(v)&&v.length===5&&finText(v[0],80)&&v[0].length>0&&finText(v[1],120)&&finText(v[2],120)&&Number.isInteger(v[3])&&v[3]>=0&&v[3]<=999&&(!v[2]?v[3]===0:true)&&['piece','meter','kg','litre','box'].includes(v[4]);}
function finClean(v,max){return String(v==null?'':v).slice(0,max).replace(/^'(?=[=+\-@])/,'');}
function finRawVariants(o,s){
 const n=s.getLastRow()-1;if(n<1||n>10000)finFail('SOURCE_SCHEMA');
 const rows=s.getRange(2,1,n,3).getValues(),matches=[];
 rows.forEach((r,i)=>{if(r[0]===o.id||r[2]===o.reference)matches.push({r,i});});
 if(matches.length!==1||matches[0].r[0]!==o.id||matches[0].r[2]!==o.reference)finFail('SOURCE_SCHEMA');
 let items;try{items=JSON.parse(String(s.getRange(matches[0].i+2,19,1,1).getValues()[0][0]));}catch{finFail('SOURCE_SCHEMA');}
 if(!Array.isArray(items)||items.length!==o.lines.length)finFail('SOURCE_SCHEMA');
 return items.map((i,j)=>{
  const l=o.lines[j];
  if(!i||finClean(i.name||i.productId,180)!==l.name||finClean(i.brand,120)!==l.brand||finClean(i.size,120)!==l.size||finClean(i.unit,20)!==l.unit||i.quantity!==l.quantity)finFail('FINGERPRINT');
  const v=[i.productId,i.brand,i.size,i.occurrence,i.unit];
  return finVariant(v)?v:null;
 });
}
function finRates(s,cutoff){
 const n=s.getLastRow()-1;if(n<0||n>20000)finFail('SOURCE_SCHEMA');
 const rows=n?s.getRange(2,1,n,5).getValues():[],latest=new Map(),eligible=new Map(),requests=new Set();
 for(const r of rows){
  let v;try{v=JSON.parse(r[1]);}catch{finFail('SOURCE_SCHEMA');}
  const k=JSON.stringify(v),cost=r[3]===''?null:r[3],at=new Date(r[2]),prev=latest.get(k);
  if(!finToken(r[0])||requests.has(r[0])||!finVariant(v)||!(cost===null||finAmount(cost))||!Number.isFinite(at.getTime())||r[4]!==((prev?.revision||0)+1)||r[4]>20000||(prev&&at.toISOString()<prev.at))finFail('SOURCE_SCHEMA');
  const e={at:at.toISOString(),revision:r[4],unitCost:cost};requests.add(r[0]);latest.set(k,e);if(e.at<=cutoff)eligible.set(k,e);
 }
 return eligible;
}
function finEstimate(o){
 const sources=finSources(),variants=finRawVariants(o,sources.orders.s),rates=finRates(sources.costs.s,o.completedAt);
 const provenance=variants.map((v,i)=>{
  if(!v)return {variant:null,rate:null,status:'IDENTITY_UNAVAILABLE'};
  const r=rates.get(JSON.stringify(v));if(!r)return {variant:v,rate:null,status:'NO_HISTORICAL_RATE'};
  if(r.unitCost===null)return {variant:v,rate:r,status:'RATE_CLEARED'};
  if(!finAmount(r.unitCost*o.lines[i].quantity))return {variant:v,rate:r,status:'COST_LIMIT'};
  return {variant:v,rate:r,status:'ESTIMATED'};
 });
 return {costs:provenance.map((p,i)=>p.status==='ESTIMATED'?p.rate.unitCost*o.lines[i].quantity:null),evidence:'Recorded Purchase Cost rates as of order completion',reason:'Automatic historical rate estimate; not actual inventory-lot COGS',kind:'ESTIMATED',provenance};
}
function finEstimateProof(x,o){
 if(!Array.isArray(x.provenance)||x.provenance.length!==o.lines.length)return false;
 return x.provenance.every((p,i)=>{
  if(!finExact(p,['variant','rate','status'])||!['IDENTITY_UNAVAILABLE','NO_HISTORICAL_RATE','RATE_CLEARED','COST_LIMIT','ESTIMATED'].includes(p.status))return false;
  if(p.status==='IDENTITY_UNAVAILABLE')return p.variant===null&&p.rate===null&&x.costs[i]===null;
  if(!finVariant(p.variant)||p.variant[1]!==o.lines[i].brand||p.variant[2]!==o.lines[i].size||p.variant[4]!==o.lines[i].unit)return false;
  if(p.status==='NO_HISTORICAL_RATE')return p.rate===null&&x.costs[i]===null;
  const r=p.rate;if(!finExact(r,['at','revision','unitCost'])||!finIso(r.at)||r.at>o.completedAt||!Number.isInteger(r.revision)||r.revision<1||r.revision>20000||!(r.unitCost===null||finAmount(r.unitCost)))return false;
  if(p.status==='RATE_CLEARED')return r.unitCost===null&&x.costs[i]===null;
  if(r.unitCost===null)return false;
  const total=r.unitCost*o.lines[i].quantity;
  return p.status==='ESTIMATED'?finAmount(total)&&x.costs[i]===total:!finAmount(total)&&x.costs[i]===null;
 });
}
