// Phase 12A.1 only: deterministic draft schema and quote simulation.
// Money is stored in integer paise. No network, customer data or publishing.
const MAX=100000000, MAX_VILLAGES=200;
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX;
const bool=v=>typeof v==='boolean';
const name=v=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=72&&!/[\x00-\x1f\x7f<>]/.test(v);
const pin=v=>typeof v==='string'&&/^[1-9][0-9]{5}$/.test(v);
const identifier=v=>typeof v==='string'&&/^v-[a-f0-9]{32}$/.test(v);
const fail=message=>{throw new Error(message)};
export function defaults(){return {schemaVersion:1,enabled:false,unknownVillage:'request',freeDeliveryEnabled:false,freeDeliveryMinPaise:null,villages:[]}}
export function parseRupees(v){
 if(typeof v!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(v.trim()))return null;
 const [r,p='']=v.trim().split('.'),n=Number(r)*100+Number(p.padEnd(2,'0'));
 return amount(n)?n:null;
}
export function validateDraft(d){
 if(!exact(d,['schemaVersion','enabled','unknownVillage','freeDeliveryEnabled','freeDeliveryMinPaise','villages'])||d.schemaVersion!==1||!bool(d.enabled)||!['request','block'].includes(d.unknownVillage)||!bool(d.freeDeliveryEnabled)||!(d.freeDeliveryMinPaise===null||amount(d.freeDeliveryMinPaise)&&d.freeDeliveryMinPaise>0)||d.freeDeliveryEnabled&&d.freeDeliveryMinPaise===null||!Array.isArray(d.villages)||d.villages.length>MAX_VILLAGES)fail('Invalid delivery settings. Free delivery requires a positive threshold.');
 const ids=new Set(),aliases=new Set();
 const villages=d.villages.map(v=>{
  if(!exact(v,['id','nameEn','nameHi','pin','available','pricing','feePaise','minPaise'])||!identifier(v.id)||!name(v.nameEn)||!name(v.nameHi)||!pin(v.pin)||!bool(v.available)||!['fixed','manual'].includes(v.pricing)||!(v.pricing==='fixed'?amount(v.feePaise):v.feePaise===null)||!amount(v.minPaise))fail('Each village needs two names, a valid six-digit PIN and valid pricing and minimum.');
  const ek=v.nameEn.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()+'|'+v.pin,hk=v.nameHi.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()+'|'+v.pin;
  if(ids.has(v.id)||aliases.has(ek)||aliases.has(hk))fail('Duplicate village or PIN/name combination.');
  ids.add(v.id);aliases.add(ek);aliases.add(hk);
  return {id:v.id,nameEn:v.nameEn,nameHi:v.nameHi,pin:v.pin,available:v.available,pricing:v.pricing,feePaise:v.feePaise,minPaise:v.minPaise};
 });
 return {schemaVersion:1,enabled:d.enabled,unknownVillage:d.unknownVillage,freeDeliveryEnabled:d.freeDeliveryEnabled,freeDeliveryMinPaise:d.freeDeliveryMinPaise,villages};
}
export function quote(d,{method='delivery',villageId='',pinCode='',subtotalPaise=null,manual=false,globalMinPaise=0}={}){
 d=validateDraft(d);
 if(method==='pickup')return {code:'PICKUP',feePaise:0};
 if(method!=='delivery'||!bool(manual)||!(subtotalPaise===null||amount(subtotalPaise))||!amount(globalMinPaise))fail('Invalid simulation inputs.');
 if(!d.enabled)return {code:'LEGACY',feePaise:null};
 if(!pin(pinCode))return {code:'PIN_REQUIRED',feePaise:null};
 const v=d.villages.find(v=>v.id===villageId);
 if(v&&v.pin!==pinCode)return {code:'PIN_MISMATCH',feePaise:null};
 if(v&&!v.available||!v&&d.unknownVillage==='block')return {code:'UNAVAILABLE',feePaise:null};
 const min=Math.max(globalMinPaise,v?.minPaise??0);
 if(subtotalPaise!==null&&subtotalPaise<min)return {code:'MINIMUM',feePaise:null,minPaise:min};
 if(!v||manual||subtotalPaise===null||v.pricing==='manual')return {code:'MANUAL',feePaise:null};
 if(d.freeDeliveryEnabled&&subtotalPaise>=d.freeDeliveryMinPaise)return {code:'FREE',feePaise:0};
 return {code:'FIXED',feePaise:v.feePaise};
}
