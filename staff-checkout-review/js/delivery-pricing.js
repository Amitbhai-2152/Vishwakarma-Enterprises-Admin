// Shared browser / Apps Script contract. No network or caller-provided rate.
const dpMax=100000000,dpExact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(v,x));
const dpAmount=v=>Number.isSafeInteger(v)&&v>=0&&v<=dpMax;
const dpPin=v=>typeof v==='string'&&/^[1-9][0-9]{5}$/.test(v);
const dpName=v=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=72&&!/[\x00-\x1f\x7f<>]/.test(v);
const dpNorm=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
export function deliveryDefaults(){return {schemaVersion:1,enabled:false,unknownVillage:'request',freeDeliveryEnabled:false,freeDeliveryMinPaise:null,villages:[]}}
export function validateDeliverySettings(d){
 if(!dpExact(d,['schemaVersion','enabled','unknownVillage','freeDeliveryEnabled','freeDeliveryMinPaise','villages'])||d.schemaVersion!==1||typeof d.enabled!=='boolean'||!['request','block'].includes(d.unknownVillage)||typeof d.freeDeliveryEnabled!=='boolean'||!(d.freeDeliveryMinPaise===null||dpAmount(d.freeDeliveryMinPaise)&&d.freeDeliveryMinPaise>0)||d.freeDeliveryEnabled&&d.freeDeliveryMinPaise===null||!Array.isArray(d.villages)||d.villages.length>200)throw Error('Invalid delivery settings');
 const ids=new Set(),aliases=new Set();
 for(const v of d.villages){
  if(!dpExact(v,['id','nameEn','nameHi','pin','available','pricing','feePaise','minPaise'])||typeof v.id!=='string'||!/^v-[a-f0-9]{32}$/.test(v.id)||!dpName(v.nameEn)||!dpName(v.nameHi)||!dpPin(v.pin)||typeof v.available!=='boolean'||!['fixed','manual'].includes(v.pricing)||!(v.pricing==='fixed'?dpAmount(v.feePaise):v.feePaise===null)||!dpAmount(v.minPaise)||ids.has(v.id))throw Error('Invalid delivery village');
  ids.add(v.id);
  for(const key of new Set([dpNorm(v.nameEn)+'|'+v.pin,dpNorm(v.nameHi)+'|'+v.pin])){if(aliases.has(key))throw Error('Ambiguous village name/PIN');aliases.add(key)}
 }
 return d;
}
export function validDeliveryLocation(v){return dpExact(v,['village','pin','address'])&&dpName(v.village)&&dpPin(v.pin)&&typeof v.address==='string'&&v.address===v.address.trim()&&v.address.length>0&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v.address)&&formattedDeliveryLocation(v).length<=280}
export function formattedDeliveryLocation(v){return 'Village: '+v.village+' | PIN: '+v.pin+' | Address: '+v.address}
export function authoritativeDeliveryQuote(settings,location,netPaise,missing=0,globalMinPaise=0){
 const d=validateDeliverySettings(settings);
 if(!d.enabled)return {code:'LEGACY',feePaise:null};
 if(!validDeliveryLocation(location))return {code:'BAD_CONTACT',feePaise:null};
 if(!Number.isSafeInteger(netPaise)||netPaise<0||!Number.isSafeInteger(missing)||missing<0||!Number.isSafeInteger(globalMinPaise)||globalMinPaise<0)return {code:'DATA_UNAVAILABLE',feePaise:null};
 const name=dpNorm(location.village);
 const matches=d.villages.filter(v=>dpNorm(v.nameEn)===name||dpNorm(v.nameHi)===name);
 const v=matches.find(v=>v.pin===location.pin);
 if(!v&&matches.length)return {code:'PIN_MISMATCH',feePaise:null};
 if(v&&!v.available||!v&&d.unknownVillage==='block')return {code:'FULFILMENT_UNAVAILABLE',feePaise:null};
 const min=Math.max(globalMinPaise,v?.minPaise??0);
 if(netPaise<min)return {code:'DELIVERY_MINIMUM',feePaise:null};
 if(!v||v.pricing==='manual'||missing)return {code:'MANUAL',feePaise:null};
 const fee=d.freeDeliveryEnabled&&netPaise>=d.freeDeliveryMinPaise?0:v.feePaise;
 if(!Number.isSafeInteger(netPaise+fee))return {code:'DATA_UNAVAILABLE',feePaise:null};
 return {code:fee===0?'FREE':'FIXED',feePaise:fee};
}
export function validDeliveryQuote(q){return ['LEGACY','MANUAL','FIXED','FREE'].includes(q?.code)}

