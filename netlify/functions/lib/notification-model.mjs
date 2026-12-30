import {createHmac, timingSafeEqual, randomUUID} from 'node:crypto';
export const APP='25d16bf7-106c-49c4-a728-ea011b943504';
export const SEGMENT='8a63377a-f07d-42a6-b8fd-2e308d1a3fab';
export const PUBLIC='https://vishwakarma-enterprises.navodaya2152.workers.dev/';
export const FILTER=Object.freeze({field:'tag',key:'ve_marketing',relation:'=',value:'1'});
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
export function draftModel(d){
 if(!exact(d,['title','body','target'])||!['PROMOTIONS','OWNER_TEST'].includes(d.target))throw Error('BAD_REQUEST');
 const clean=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('BAD_REQUEST');return s.trim();};
 return {title:clean(d.title,48),body:clean(d.body,160),target:d.target};
}
export function actionModel(p){
 if(exact(p,['action'])&&p.action==='status')return p;
 if(exact(p,['action','draft'])&&p.action==='prepare')return {action:p.action,draft:draftModel(p.draft)};
 if(exact(p,['action','draft','approval','confirm'])&&p.action==='send'&&typeof p.approval==='string'&&p.approval.length<1500&&typeof p.confirm==='string')return {...p,draft:draftModel(p.draft)};
 throw Error('BAD_REQUEST');
}
export function checkSegment(s){
 const p=s?.payload,f=p?.filters;
 if(p?.id!==SEGMENT||p.name!=='Promotions - opted in'||p.status!=='active'||!Array.isArray(f)||f.length!==1||!exact(f[0],Object.keys(FILTER))||!Object.entries(FILTER).every(([k,v])=>f[0][k]===v))throw Error('CONSENT_UNVERIFIED');
 const n=count(s.user_count_by_push);if(n===null)throw Error('CONSENT_UNVERIFIED');
 return n;
}
export function historyModel(d){
 if(!Array.isArray(d?.notifications)||d.notifications.length>25)throw Error('PROVIDER');
 return d.notifications.filter(x=>UUID.test(x?.id||'')&&(!x.app_id||x.app_id===APP)).map(x=>({
  id:x.id,kind:x.name==='VE_PROMOTION'?'Promotion':x.name==='VE_OWNER_TEST'?'Owner test':'Existing notification',
  date:count(x.queued_at),status:x.canceled===true?'Cancelled':x.completed_at?'Completed':'Queued',
  delivered:count(x.successful),failed:count(x.failed),clicks:count(x.converted)
 }));
}
const mac=(key,str)=>createHmac('sha256',key).update(str).digest('base64url');
export const confirmation=d=>d.target==='OWNER_TEST'?'SEND OWNER TEST':'SEND APPROVED CAMPAIGN';
export function makeApproval(key,session,draft,recipient,n,now){
 const meta={id:randomUUID(),exp:now+300000,n};
 const part=Buffer.from(JSON.stringify(meta)).toString('base64url');
 return {token:part+'.'+mac(key,JSON.stringify([APP,session,draft,recipient,part])),expires:meta.exp,count:n};
}
export function verifyApproval(key,session,draft,recipient,token,now){
 try{
  const parts=token.split('.');if(parts.length!==2)throw Error();
  const [part,sig]=parts; const expected=mac(key,JSON.stringify([APP,session,draft,recipient,part]));
  const a=Buffer.from(sig),b=Buffer.from(expected);if(a.length!==b.length||!timingSafeEqual(a,b))throw Error();
  const m=JSON.parse(Buffer.from(part,'base64url').toString());if(!UUID.test(m.id)||!Number.isSafeInteger(m.exp)||m.exp<=now||m.exp>now+300000||count(m.n)===null)throw Error();
  return m;
 }catch{throw Error('APPROVAL_EXPIRED');}
}
export function providerPayload(d,id,owner){
 return {app_id:APP,target_channel:'push',headings:{en:d.title},contents:{en:d.body},url:PUBLIC,name:d.target==='OWNER_TEST'?'VE_OWNER_TEST':'VE_PROMOTION',idempotency_key:id,...(d.target==='OWNER_TEST'?{include_subscription_ids:[owner]}:{filters:[{...FILTER}]})};
}
