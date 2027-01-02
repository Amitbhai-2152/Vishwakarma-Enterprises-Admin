// Pure shared service contract. No authentication, registration, or network.
// Used in the isolated preview and release-locked register verifier.
export const SERVICE_SCHEMA_VERSION=1;
export const SERVICE_LIMITS=Object.freeze({lines:100,ratePaise:99999999,subtotalPaise:100000000000});
const services=[
  ['SVC-BOREWELL','बोरिंग सेवा','Borewell service'],
  ['SVC-RENTAL','मशीन किराया','Machine rental'],
  ['SVC-PLUMBING','प्लंबिंग सेवा','Plumbing service'],
  ['SVC-LABOUR','मजदूरी','Labour charge'],
  ['SVC-OTHER','अन्य सेवा','Other service']
];
export const SERVICE_CATALOGUE=Object.freeze(services.map(([id,hi,en])=>Object.freeze({id,name:Object.freeze({hi,en}),unit:'job'})));
const exact=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const fail=code=>{const e=new Error(code);e.code=code;throw e;};

// Same positive paise limit as existing staff selling prices. No rounding.
export function parseServiceRate(raw){
  if(typeof raw!=='string'||!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw.trim()))return null;
  const [whole,frac='']=raw.trim().split('.');
  const p=Number(whole)*100+Number(frac.padEnd(2,'0'));
  return p>0&&p<=SERVICE_LIMITS.ratePaise?p:null;
}

// v1 deliberately accepts only a single agreed charge per service. Duration,
// footage, fractional quantities and arbitrary service names are not enabled.
// Inputs are allowlisted; the canonical labels and amount are computed here.
export function cleanServiceLine(line){
  if(!exact(line,['kind','serviceId','unit','quantity','unitPricePaise'])||
    line.kind!=='service'||line.unit!=='job'||line.quantity!==1||
    !Number.isSafeInteger(line.unitPricePaise)||line.unitPricePaise<1||
    line.unitPricePaise>SERVICE_LIMITS.ratePaise)fail('BAD_SERVICE');
  const service=SERVICE_CATALOGUE.find(s=>s.id===line.serviceId);
  if(!service)fail('BAD_SERVICE');
  return {kind:'service',serviceId:service.id,unit:service.unit,quantity:1,
    unitPricePaise:line.unitPricePaise,amountPaise:line.unitPricePaise};
}

// Caller must separately authenticate the staff request and validate products.
// This only checks the service subset and combined line count. Fixed charges
// cannot be merged/repriced implicitly; duplicate service IDs are rejected.
export function cleanServiceLines(lines,productLineCount=0){
  if(!Array.isArray(lines)||!Number.isSafeInteger(productLineCount)||productLineCount<0||
    productLineCount+lines.length>SERVICE_LIMITS.lines)fail('BAD_SERVICE');
  const seen=new Set(),items=[];let subtotalPaise=0;
  for(const input of lines){
    const line=cleanServiceLine(input);
    if(seen.has(line.serviceId))fail('DUPLICATE_SERVICE');
    seen.add(line.serviceId);items.push(line);
    subtotalPaise+=line.amountPaise;
    if(!Number.isSafeInteger(subtotalPaise)||subtotalPaise>SERVICE_LIMITS.subtotalPaise)fail('BAD_SERVICE');
  }
  return {schemaVersion:SERVICE_SCHEMA_VERSION,items,subtotalPaise};
}

// Canonical display snapshot: never accepts caller-provided names, inventory
// flags, source labels or amounts. Later readers must distinguish kind.
export function serviceDisplaySnapshot(line){
  if(!exact(line,['kind','serviceId','unit','quantity','unitPricePaise','amountPaise']))fail('BAD_SERVICE');
  const {amountPaise,...input}=line;
  const canonical=cleanServiceLine(input);
  if(amountPaise!==canonical.amountPaise)fail('BAD_SERVICE');
  const service=SERVICE_CATALOGUE.find(s=>s.id===canonical.serviceId);
  return {...canonical,name:service.name.en,nameHi:service.name.hi};
}

// Metered contract for the separately signed service protocol. Whole units
// only; fractional amounts, arbitrary service names and free lines are rejected.
const serviceUnitMap=Object.freeze({
  'SVC-BOREWELL':Object.freeze(['job','foot']),
  'SVC-RENTAL':Object.freeze(['job','day','hour']),
  'SVC-PLUMBING':Object.freeze(['job','hour']),
  'SVC-LABOUR':Object.freeze(['job','day','hour']),
  'SVC-OTHER':Object.freeze(['job'])
});
export function serviceUnitsFor(id){
  return Object.prototype.hasOwnProperty.call(serviceUnitMap,id)?[...serviceUnitMap[id]]:[];
}
export function cleanMeteredServiceLine(line){
  if(!exact(line,['kind','serviceId','unit','quantity','unitPricePaise'])||
    line.kind!=='service'||!serviceUnitsFor(line.serviceId).includes(line.unit)||
    !Number.isInteger(line.quantity)||line.quantity<1||line.quantity>9999||
    !Number.isSafeInteger(line.unitPricePaise)||line.unitPricePaise<1||line.unitPricePaise>SERVICE_LIMITS.ratePaise)fail('BAD_SERVICE');
  if(line.unit==='job')return cleanServiceLine(line);
  const amountPaise=line.quantity*line.unitPricePaise;
  if(!Number.isSafeInteger(amountPaise)||amountPaise>SERVICE_LIMITS.subtotalPaise)fail('BAD_SERVICE');
  return {kind:'service',serviceId:line.serviceId,unit:line.unit,quantity:line.quantity,unitPricePaise:line.unitPricePaise,amountPaise};
}
export function cleanMeteredServiceLines(lines,productLineCount){
  if(!Array.isArray(lines)||!lines.length||!Number.isSafeInteger(productLineCount)||productLineCount<0||
    productLineCount+lines.length>SERVICE_LIMITS.lines)fail('BAD_SERVICE');
  const seen=new Set(),items=[];let subtotalPaise=0;
  for(const raw of lines){
    const line=cleanMeteredServiceLine(raw);
    if(seen.has(line.serviceId))fail('DUPLICATE_SERVICE');seen.add(line.serviceId);
    items.push(line);subtotalPaise+=line.amountPaise;
    if(!Number.isSafeInteger(subtotalPaise)||subtotalPaise>SERVICE_LIMITS.subtotalPaise)fail('BAD_SERVICE');
  }
  return {items,subtotalPaise};
}
