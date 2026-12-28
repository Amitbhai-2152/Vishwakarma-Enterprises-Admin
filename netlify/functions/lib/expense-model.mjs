import {exact,amount,token,txt,METHODS} from './payment-model.mjs';
export const categories=['TRANSPORT','ELECTRICITY','WAGES','RENT','MAINTENANCE','MARKETING','FUEL','OTHER'];
export const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='2000-01-01'&&v<='2099-12-31'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export const month=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)&&v>='2000-01'&&v<='2099-12';
export const istDay=now=>new Date(now+19800000).toISOString().slice(0,10);
export const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function action(p,now=Date.now()){
 if(exact(p,['action','month','page'])&&p.action==='list'&&month(p.month)&&p.month<=istDay(now).slice(0,7)&&Number.isInteger(p.page)&&p.page>=1&&p.page<=1000)return p;
 if(exact(p,['action','requestId','date','category','amount','method','note'])&&p.action==='record'&&token(p.requestId)&&day(p.date)&&p.date<=istDay(now)&&categories.includes(p.category)&&amount(p.amount)&&p.amount>0&&METHODS.includes(p.method)&&txt(p.note,200))return p;
 if(exact(p,['action','requestId','target','reason'])&&p.action==='reverse'&&token(p.requestId)&&token(p.target)&&txt(p.reason,200)&&p.reason.trim())return p;
 throw Error('BAD_REQUEST');
}
export function entry(e){
 if(!exact(e,['id','date','category','amount','method','note','at','voided','correction'])||!token(e.id)||!day(e.date)||!categories.includes(e.category)||!amount(e.amount)||e.amount<=0||!METHODS.includes(e.method)||!txt(e.note,200)||!iso(e.at)||typeof e.voided!=='boolean')throw Error('RESPONSE');
 if(e.voided){if(!exact(e.correction,['id','at','reason'])||!token(e.correction.id)||e.correction.id===e.id||!iso(e.correction.at)||e.correction.at<e.at||!txt(e.correction.reason,200)||!e.correction.reason.trim())throw Error('RESPONSE');}
 else if(e.correction!==null)throw Error('RESPONSE');
 return e;
}
export function report(d,p){
 if(!Array.isArray(d.rows)||d.rows.length>25||!Number.isInteger(d.count)||d.count<0||d.count>10000||!Number.isInteger(d.active)||d.active<0||d.active>d.count||!Number.isInteger(d.page)||d.page!==Math.min(p.page,Math.max(1,Math.ceil(d.count/25)))||d.rows.length!==Math.max(0,Math.min(25,d.count-(d.page-1)*25))||d.month!==p.month||!Number.isSafeInteger(d.total)||d.total<0||d.total>100000000000*10000||!exact(d.categories,categories))throw Error('RESPONSE');
 const rows=d.rows.map(entry);
 if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!r.date.startsWith(p.month))||!categories.every(k=>Number.isSafeInteger(d.categories[k])&&d.categories[k]>=0)||categories.reduce((n,k)=>n+d.categories[k],0)!==d.total)throw Error('RESPONSE');
 for(const k of categories)if(rows.filter(r=>!r.voided&&r.category===k).reduce((n,r)=>n+r.amount,0)>d.categories[k])throw Error('RESPONSE');
 return {month:d.month,page:d.page,count:d.count,active:d.active,total:d.total,categories:d.categories,rows};
}
