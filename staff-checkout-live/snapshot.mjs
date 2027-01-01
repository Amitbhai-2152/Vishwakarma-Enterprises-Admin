import {validateStoreControls,normalizeProduct,applyCatalogueControls,storeOrderIssue} from './catalogue-model.mjs';
import {validateOffers} from '../staff-checkout-review/js/offer-model.js';
import {validateOfferDisplay} from '../staff-checkout-review/js/offer-visibility.js';
import {validateDeliverySettings} from '../staff-checkout-review/js/delivery-pricing.js';
export {storeOrderIssue};
const ADMIN='https://leafy-panda-558fad.netlify.app';
let pending=null,current=null,receivedAt=0;
export function normalizeSnapshot(raw){
 if(raw?.ok!==true||!Array.isArray(raw.products)||!raw.products.length||raw.products.length>10000)throw Error('DATA_UNAVAILABLE');
 const controls=validateStoreControls(raw.controls);
 const ids=new Set(),items=raw.products.map((v,i)=>{
  if(!v||typeof v!=='object'||typeof v.id!=='string'||!v.id.trim()||ids.has(v.id))throw Error('DATA_UNAVAILABLE');
  ids.add(v.id);return normalizeProduct(v.id,v);
 }).filter(p=>p.status!=='hidden');
 const products=applyCatalogueControls(items,controls.mrpMode).filter(p=>p.availability!=='unavailable').map(p=>({...p,maxOrderQuantity:controls.maxQuantity}));
 const rules=validateOfferDisplay(raw.offers,validateOffers),delivery=validateDeliverySettings(raw.delivery);
 return {products,controls,rules,delivery};
}
export async function snapshot(){
 if(location.origin!==ADMIN||location.pathname!=='/staff-checkout.html')throw Error('STAFF_DISABLED');
 if(pending)return pending;
 // Coalesce the initial render and its three parallel read-only requests.
 if(current&&Date.now()-receivedAt<1000)return current;
 pending=(async()=>{
  const r=await fetch('/api/admin-staff-inline',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'snapshot'}),signal:AbortSignal.timeout(15000)});
  const d=await r.json();if(!r.ok||d?.ok!==true)throw Error(typeof d?.code==='string'?d.code:'DATA_UNAVAILABLE');
  const next=normalizeSnapshot(d);receivedAt=Date.now();current=next;return next;
 })().finally(()=>{pending=null;});
 return pending;
}
export function currentSnapshot(){return current;}
