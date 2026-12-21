// Public configuration only. Private restrictions and customer records never belong here.
import {DEFAULTS,validate} from './control-center-model.mjs';
const {restrictions,...base}=DEFAULTS;
export const PUBLIC_DEFAULTS=Object.freeze({schemaVersion:2,...base});
export const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export const validSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
export function normalizePublic(raw,legacy=false){
 if(legacy&&exact(raw,['schemaVersion','mrpMode'])&&raw.schemaVersion===1)raw={...PUBLIC_DEFAULTS,mrpMode:raw.mrpMode};
 if(!exact(raw,Object.keys(PUBLIC_DEFAULTS))||raw.schemaVersion!==2)throw Error('Invalid public settings format.');
 const {schemaVersion,...settings}=raw;
 const err=validate({...settings,restrictions:[]});if(err)throw Error(err);
 return Object.fromEntries(Object.keys(PUBLIC_DEFAULTS).map(k=>[k,raw[k]]));
}
export function toPublic(draft){
 const {restrictions,...settings}=draft;
 if(!Array.isArray(restrictions)||restrictions.length)throw Error('Private restrictions must be managed separately.');
 return normalizePublic({schemaVersion:2,...settings});
}
export function toDraft(doc){const {schemaVersion,...settings}=normalizePublic(doc);return {...settings,restrictions:[]};}
