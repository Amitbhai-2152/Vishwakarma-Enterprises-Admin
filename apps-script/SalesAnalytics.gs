// Service snapshot contract v1 — identical in standalone Inventory, Orders analytics, and Finance projects.
// Typed service records are never catalogue variants. Reject corrupt mixed records as a whole.
function veServiceType(id){
 const types={'SVC-BOREWELL':['Borewell service','बोरिंग सेवा',['job','foot']],'SVC-RENTAL':['Machine rental','मशीन किराया',['job','day','hour']],'SVC-PLUMBING':['Plumbing service','प्लंबिंग सेवा',['job','hour']],'SVC-LABOUR':['Labour charge','मजदूरी',['job','day','hour']],'SVC-OTHER':['Other service','अन्य सेवा',['job']]};
 return Object.prototype.hasOwnProperty.call(types,id)?types[id]:null;
}
function veServiceMoney(v){return Number.isSafeInteger(v)&&v>=0&&v<=100000000000;}
function veServiceLine(i){
 const keys=['kind','serviceId','unit','quantity','unitPricePaise','amountPaise','name','nameHi','priceSource','staffActor'],t=veServiceType(i?.serviceId);
 return !!t&&i.kind==='service'&&Object.keys(i).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(i,k))&&i.name===t[0]&&i.nameHi===t[1]&&t[2].includes(i.unit)&&Number.isSafeInteger(i.quantity)&&i.quantity>=1&&i.quantity<=9999&&(i.unit!=='job'||i.quantity===1)&&Number.isSafeInteger(i.unitPricePaise)&&i.unitPricePaise>=1&&i.unitPricePaise<=99999999&&veServiceMoney(i.amountPaise)&&i.amountPaise===i.quantity*i.unitPricePaise&&i.staffActor==='Amitbhai-2152'&&i.priceSource==='STAFF_SERVICE';
}
function veServiceAudit(items,total,delivery,method){
 const typed=items.some(i=>i&&(Object.prototype.hasOwnProperty.call(i,'kind')||Object.prototype.hasOwnProperty.call(i,'serviceId')||i.priceSource==='STAFF_SERVICE'||typeof i.productId==='string'&&i.productId.startsWith('SVC-')));
 if(!typed)return null;
 const products=[],services=[],ids=new Set();let sum=0,serviceRevenue=0;
 for(const i of items){
  if(!i||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>9999||!veServiceMoney(i.amountPaise)||i.amountPaise<=0)throw Error('SERVICE_SCHEMA');
  if(i.kind==='service'){
   if(!veServiceLine(i)||ids.has(i.serviceId))throw Error('SERVICE_SCHEMA');
   ids.add(i.serviceId);services.push(i);serviceRevenue+=i.amountPaise;
  }else{
   if(i.kind!=='product'||typeof i.productId!=='string'||!i.productId||i.productId.startsWith('SVC-')||Object.prototype.hasOwnProperty.call(i,'serviceId')||i.staffActor!=='Amitbhai-2152'||!['STAFF_OVERRIDE','CATALOGUE'].includes(i.priceSource)||!(i.catalogueMrpPaise===null||veServiceMoney(i.catalogueMrpPaise))||!veServiceMoney(i.sellingPricePaise)||i.sellingPricePaise<=0||i.sellingPricePaise*i.quantity!==i.amountPaise)throw Error('SERVICE_SCHEMA');
   products.push(i);
  }
  sum+=i.amountPaise;
 }
 if(!services.length||!veServiceMoney(sum)||sum!==total||delivery!==0||method!=='pickup')throw Error('SERVICE_SCHEMA');
 return {products,services,serviceRevenue};
}

// Phase 25: read-only reporting. Dates are inclusive IST calendar dates.
function analyticsDay(value){return new Date(new Date(value).getTime()+19800000).toISOString().slice(0,10);}
function analyticsDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='2000-01-01'&&s<='2099-12-31'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function analyticsRange(p){return keys(p,['action','from','to'])&&p.action==='analytics'&&analyticsDate(p.from)&&analyticsDate(p.to)&&p.from<=p.to&&p.to<=analyticsDay(new Date())&&Date.parse(p.to)-Date.parse(p.from)<=365*86400000;}
function analyticsShift(day,n){return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);}
function analyticsReport(p,register,orders,history){
 const length=(Date.parse(p.to)-Date.parse(p.from))/86400000+1,prevFrom=analyticsShift(p.from,-length),prevTo=analyticsShift(p.from,-1);
 const zero=()=>({orders:0,value:0,items:0,delivery:0,discount:0});
 const current=zero(),previous=zero(),status=Object.fromEntries(STATUS.map(s=>[s,0])),channels={shop:zero(),standard:zero(),unknown:zero()},methods={pickup:0,delivery:0};
 const daily=Array.from({length},(_,i)=>({day:analyticsShift(p.from,i),value:0,completed:0,requests:0}));
 const requested={current:0,previous:0},products=new Map();let missingItems=0;const serviceTotals={orders:0,revenue:0,unclassifiedOrders:0,byService:[]},serviceStats=new Map();
 const active=[];const inside=(d,a,b)=>d>=a&&d<=b;
 for(const source of orders.values()){
  const r=source.row,h=history.get(r[0])||[],s=currentState(h),created=analyticsDay(toISO(r[3]));
  if(inside(created,p.from,p.to)){requested.current++;status[s.status]++;daily[(Date.parse(created)-Date.parse(p.from))/86400000].requests++;}
  if(inside(created,prevFrom,prevTo))requested.previous++;
  if(s.status!=='COMPLETED')continue;
  const day=analyticsDay(s.at),now=inside(day,p.from,p.to),prior=inside(day,prevFrom,prevTo);
  if(!now&&!prior)continue;
  const bucket=now?current:previous;
  bucket.orders++;bucket.value+=s.totalPaise;bucket.items+=s.itemsPaise;bucket.delivery+=s.deliveryPaise;bucket.discount+=rupeesToPaise(r[12])||0;
  if(now){const d=daily[(Date.parse(day)-Date.parse(p.from))/86400000];d.value+=s.totalPaise;d.completed++;methods[r[7]]++;active.push({source,s});}
 }
 // One bounded column read for selected completed orders, no per-order network calls.
 let itemCells=[],first=0;
 if(active.length){first=Math.min(...active.map(x=>x.source.index));const last=Math.max(...active.map(x=>x.source.index));itemCells=register.getRange(first,19,last-first+1,1).getValues();}
 for(const {source,s} of active){
  let items;try{items=JSON.parse(String(itemCells[source.index-first][0]));}catch{}
  let channel='unknown';
  if(Array.isArray(items)&&items.length>=1&&items.length<=100&&items.every(i=>i&&typeof i==='object')){
   let audit;try{audit=veServiceAudit(items,s.itemsPaise,s.deliveryPaise,source.row[7]);}catch{serviceTotals.unclassifiedOrders++;missingItems++;}
   const staff=i=>i.staffActor==='Amitbhai-2152'&&['STAFF_OVERRIDE','CATALOGUE'].includes(i.priceSource)&&amount(i.sellingPricePaise)&&i.sellingPricePaise>0&&(i.catalogueMrpPaise===null||amount(i.catalogueMrpPaise));
   channel=audit?'shop':items.some(i=>i.kind||i.priceSource==='STAFF_SERVICE'||Object.prototype.hasOwnProperty.call(i,'serviceId')||String(i.productId||'').startsWith('SVC-'))?'unknown':items.every(staff)?'shop':items.every(i=>!Object.prototype.hasOwnProperty.call(i,'staffActor')&&!Object.prototype.hasOwnProperty.call(i,'priceSource'))?'standard':'unknown';
   if(audit){serviceTotals.orders++;serviceTotals.revenue+=audit.serviceRevenue;for(const i of audit.services){const x=serviceStats.get(i.serviceId)||{serviceId:i.serviceId,name:i.name,orders:0,revenue:0};x.orders++;x.revenue+=i.amountPaise;serviceStats.set(i.serviceId,x);}}
   const seen=new Set();
   for(const i of (audit?audit.products:items.some(i=>Object.prototype.hasOwnProperty.call(i,'kind')||Object.prototype.hasOwnProperty.call(i,'serviceId')||i.priceSource==='STAFF_SERVICE'||String(i.productId||'').startsWith('SVC-'))?[]:items)){if(!textValue(i.productId,80)||!i.productId||!integer(i.quantity,1,9999)){missingItems++;continue;}
    const name=cleanCell(i.name||i.productId,180),brand=cleanCell(i.brand,120),key=JSON.stringify([i.productId,brand]);
    const record=products.get(key)||{name,brand,orders:0};
    if(!seen.has(key)){record.orders++;seen.add(key);}products.set(key,record);
   }
  }else missingItems++;
  const b=channels[channel];b.orders++;b.value+=s.totalPaise;b.items+=s.itemsPaise;b.delivery+=s.deliveryPaise;b.discount+=rupeesToPaise(source.row[12])||0;
 }
 serviceTotals.byService=[...serviceStats.values()].sort((a,b)=>b.revenue-a.revenue||a.serviceId.localeCompare(b.serviceId));
 return {analytics:{schema:1,from:p.from,to:p.to,prevFrom,prevTo,current,previous,requested,status,channels,methods,daily,products:[...products.values()].sort((a,b)=>b.orders-a.orders||a.name.localeCompare(b.name)||a.brand.localeCompare(b.brand)).slice(0,12),missingItems,serviceTotals,generatedAt:new Date().toISOString()}};
}
