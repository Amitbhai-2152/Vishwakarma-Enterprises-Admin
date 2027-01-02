import {SERVICE_CATALOGUE} from './service-billing-model.mjs';
const statuses=['UNCONFIRMED','CONFIRMED','READY','OUT_FOR_DELIVERY','COMPLETED','CANCELLED'];
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='2000-01-01'&&s<='2099-12-31'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export const validAnalytics=p=>exact(p,['action','from','to'])&&p.action==='analytics'&&validDate(p.from)&&validDate(p.to)&&p.from<=p.to&&Date.parse(p.to)-Date.parse(p.from)<=365*86400000;
function int(v,max=1000000000000000){if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('Invalid report');return v;}
function counts(v,ks){if(!exact(v,ks))throw Error('Invalid counts');return Object.fromEntries(ks.map(k=>[k,int(v[k],10000)]));}
const sum=(xs)=>xs.reduce((a,b)=>a+b,0);
function bucket(v){if(!exact(v,['orders','value','items','delivery','discount']))throw Error('Invalid bucket');const b={orders:int(v.orders,10000),value:int(v.value),items:int(v.items),delivery:int(v.delivery),discount:int(v.discount)};if(b.items+b.delivery!==b.value)throw Error('Invalid sum');return b;}
function text(v,max){if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw Error('Invalid product');return v;}
export function checkedReport(a,p){
 if(!a||a.schema!==1||a.from!==p.from||a.to!==p.to||!validAnalytics(p))throw Error('Invalid report');
 const n=(Date.parse(p.to)-Date.parse(p.from))/86400000+1,prevFrom=shift(p.from,-n),prevTo=shift(p.from,-1);
 if(a.prevFrom!==prevFrom||a.prevTo!==prevTo)throw Error('Invalid comparison');
 const current=bucket(a.current),previous=bucket(a.previous),requested=counts(a.requested,['current','previous']),status=counts(a.status,statuses),methods=counts(a.methods,['pickup','delivery']);
 const channels=Object.fromEntries(['shop','standard','unknown'].map(k=>[k,bucket(a.channels?.[k])]));
 if(sum(Object.values(status))!==requested.current||sum(Object.values(methods))!==current.orders||Object.keys(current).some(k=>sum(Object.values(channels).map(b=>b[k]))!==current[k]))throw Error('Invalid breakdown');
 if(!Array.isArray(a.daily)||a.daily.length!==n||!Array.isArray(a.products)||a.products.length>12)throw Error('Invalid series');
 const daily=a.daily.map((d,i)=>{if(d.day!==shift(p.from,i))throw Error('Invalid day');return {day:d.day,value:int(d.value),completed:int(d.completed,10000),requests:int(d.requests,10000)};});
 if(sum(daily.map(d=>d.value))!==current.value||sum(daily.map(d=>d.completed))!==current.orders||sum(daily.map(d=>d.requests))!==requested.current)throw Error('Invalid series totals');
 const products=a.products.map(x=>({name:text(x.name,180),brand:text(x.brand,120),orders:int(x.orders,current.orders)}));
 let serviceTotals=null;
 if(a.serviceTotals!==undefined){const t=a.serviceTotals;if(!exact(t,['orders','revenue','unclassifiedOrders','byService'])||!Array.isArray(t.byService)||t.byService.length>5)throw Error('Invalid services');const ids=new Set();const byService=t.byService.map(x=>{if(!exact(x,['serviceId','name','orders','revenue'])||SERVICE_CATALOGUE.find(s=>s.id===x.serviceId)?.name.en!==x.name||ids.has(x.serviceId))throw Error('Invalid services');ids.add(x.serviceId);return {serviceId:x.serviceId,name:text(x.name,180),orders:int(x.orders,t.orders),revenue:int(x.revenue,t.revenue)};});serviceTotals={orders:int(t.orders,current.orders),revenue:int(t.revenue,current.items),unclassifiedOrders:int(t.unclassifiedOrders,current.orders),byService};if(t.orders+t.unclassifiedOrders>current.orders||sum(byService.map(x=>x.revenue))!==t.revenue||t.orders>sum(byService.map(x=>x.orders))||byService.some(x=>x.orders===0||x.revenue===0))throw Error('Invalid services');}
 if(typeof a.generatedAt!=='string'||!Number.isFinite(Date.parse(a.generatedAt)))throw Error('Invalid time');
 return {schema:1,from:p.from,to:p.to,prevFrom,prevTo,current,previous,requested,status,channels,methods,daily,products,missingItems:int(a.missingItems,1000000),...(serviceTotals?{serviceTotals}:{}),generatedAt:new Date(a.generatedAt).toISOString()};
}
