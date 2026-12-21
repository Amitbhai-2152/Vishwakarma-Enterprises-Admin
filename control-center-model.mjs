// UI preview model only. Nothing in this module contacts a server.
export const DEFAULTS=Object.freeze({mrpMode:'disable',orders:true,delivery:true,pickup:true,offers:true,install:true,tracking:true,announcement:false,announcementText:'',maxQuantity:100,minDelivery:0,restrictions:[]});
export const LABELS={mrpMode:'Unpriced variants',orders:'Online orders',delivery:'Home delivery',pickup:'Shop pickup',offers:'Public offers',install:'App installation',tracking:'Order tracking',announcement:'Store announcement',announcementText:'Announcement text',maxQuantity:'Maximum quantity',minDelivery:'Minimum delivery order',restrictions:'Sample restrictions'};
export const MODES={inquire:'Allow price inquiries',disable:'Disable ordering',hide:'Hide unpriced variants'};
export const REASONS={spam:'Repeated spam',fake:'Repeated fake orders',cancel:'Repeated cancellations',other:'Other misuse'};
const fields=Object.keys(DEFAULTS),bools=['orders','delivery','pickup','offers','install','tracking','announcement'];
export const fresh=()=>structuredClone(DEFAULTS);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function validate(s){
 if(!exact(s,fields))return 'Invalid settings format.';
 if(!Object.hasOwn(MODES,s.mrpMode)||!bools.every(k=>typeof s[k]==='boolean'))return 'Invalid availability or feature setting.';
 if(!Number.isInteger(s.maxQuantity)||s.maxQuantity<1||s.maxQuantity>10000)return 'Maximum quantity must be a whole number from 1 to 10,000.';
 if(!Number.isInteger(s.minDelivery)||s.minDelivery<0||s.minDelivery>1000000)return 'Minimum delivery order must be a whole rupee amount from ₹0 to ₹10,00,000.';
 if(typeof s.announcementText!=='string'||s.announcementText.length>180||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s.announcementText))return 'Announcement text is invalid.';
 if(s.announcement&&!s.announcementText.trim())return 'Enter an announcement or turn the announcement off.';
 if(s.orders&&!s.delivery&&!s.pickup)return 'Enable at least one fulfilment option, or pause online orders.';
 if(!Array.isArray(s.restrictions)||s.restrictions.length>3||new Set(s.restrictions.map(x=>x?.sample)).size!==s.restrictions.length)return 'Invalid sample restrictions.';
 for(const r of s.restrictions)if(!exact(r,['sample','reason','duration','created'])||!/^DEMO-0[1-3]$/.test(r.sample)||!Object.hasOwn(REASONS,r.reason)||!['1','7','30','permanent'].includes(r.duration)||!Number.isSafeInteger(r.created)||r.created<0)return 'Invalid sample restriction.';
 return '';
}
export function changes(a,b){return fields.filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));}
export function restrict(s,sample,reason,duration,now=Date.now()){
 const next=structuredClone(s);next.restrictions=next.restrictions.filter(r=>r.sample!==sample);next.restrictions.push({sample,reason,duration,created:now});if(validate(next))throw Error(validate(next));return next;
}
export function unrestrict(s,sample){const next=structuredClone(s);next.restrictions=next.restrictions.filter(r=>r.sample!==sample);return next;}
export function activeRestriction(r,now=Date.now()){return r.duration==='permanent'||now<r.created+Number(r.duration)*86400000;}
export function availability(s,price){if(price===null&&s.mrpMode==='hide')return 'hidden';if(!s.orders)return 'paused';if(price===null)return s.mrpMode==='inquire'?'inquiry':'pending';return 'available';}
export function applyDraft(state,now=Date.now()){
 const err=validate(state.draft);if(err)throw Error(err);if(!changes(state.applied,state.draft).length)return state;
 const snap={at:now,settings:structuredClone(state.applied)};
 return {draft:structuredClone(state.draft),applied:structuredClone(state.draft),history:[snap,...state.history].slice(0,10),updated:now};
}
export function newState(){return {draft:fresh(),applied:fresh(),history:[],updated:null};}
export function restore(state,index){const h=state.history[index];if(!h||validate(h.settings))throw Error('Snapshot unavailable.');return {...state,draft:structuredClone(h.settings)};}
export function decode(raw){try{const s=JSON.parse(raw);if(!exact(s,['draft','applied','history','updated'])||validate(s.draft)||validate(s.applied)||!Array.isArray(s.history)||s.history.length>10||!(s.updated===null||Number.isSafeInteger(s.updated))||s.history.some(h=>!exact(h,['at','settings'])||!Number.isSafeInteger(h.at)||validate(h.settings)))return newState();return s;}catch{return newState();}}
