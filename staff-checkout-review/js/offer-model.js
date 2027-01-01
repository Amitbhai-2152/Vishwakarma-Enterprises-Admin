// Published rules are public, not secret credentials. Never trust a client
// estimate as an approved sale: the future shop backend must recalculate it.
export function normalizeCode(value) {
  if (typeof value!=='string') return '';
  const code=value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{0,23}$/.test(code)?code:'';
}
const positive=v=>Number.isSafeInteger(v)&&v>0;
const nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v.replace(/Z$/,v.includes('.')?'Z':'.000Z');
export function validateOffers(doc) {
  if(doc?.schemaVersion!==1||!Array.isArray(doc.offers)||doc.offers.length>200)throw Error('Invalid offer configuration');
  const ids=new Set(),codes=new Set();
  return doc.offers.map(o=>{
    if(!o||typeof o!=='object'||!normalizeCode(o.id)||ids.has(o.id)||typeof o.active!=='boolean'||
      !['automatic','code'].includes(o.mode)||!['percent','fixed'].includes(o.kind)||
      !positive(o.value)||(o.kind==='percent'&&o.value>10000)||!nonnegative(o.minSubtotalPaise)||
      !(o.maxDiscountPaise===null||positive(o.maxDiscountPaise))||
      !(o.startAt===null||time(o.startAt))||!(o.endAt===null||time(o.endAt))||
      (o.startAt&&o.endAt&&Date.parse(o.startAt)>=Date.parse(o.endAt)))throw Error('Invalid offer rule');
    if(o.mode==='code'){
      if(!normalizeCode(o.code)||o.code!==normalizeCode(o.code)||codes.has(o.code))throw Error('Invalid or duplicate code');
      codes.add(o.code);
    } else if(o.code!==null)throw Error('Automatic offers must not require codes');
    ids.add(o.id);
    return {id:o.id,mode:o.mode,code:o.code,kind:o.kind,value:o.value,active:o.active,
      minSubtotalPaise:o.minSubtotalPaise,maxDiscountPaise:o.maxDiscountPaise,startAt:o.startAt,endAt:o.endAt};
  });
}
export function evaluateOffers(rules,requestedCode,summary,verified,now=Date.now()) {
  const code=normalizeCode(requestedCode);
  const subtotal=summary.subtotalPaise;
  const noOffer={discountPaise:0,netPaise:subtotal,selected:null,status:requestedCode?'invalid':'none',minimumPaise:null};
  if(!verified||summary.blocked||summary.changed||summary.overflow||summary.missing||!positive(subtotal))
    return {...noOffer,status:requestedCode?'unavailable':'none'};
  function eligibility(o){
    if(!o.active||o.endAt&&now>=Date.parse(o.endAt))return 'expired';
    if(o.startAt&&now<Date.parse(o.startAt))return 'early';
    if(subtotal<o.minSubtotalPaise)return 'minimum';
    return 'ok';
  }
  function discount(o){
    // Exact half-up rounding on paise, even close to MAX_SAFE_INTEGER.
    const raw=o.kind==='fixed'?o.value:Math.floor(subtotal/10000)*o.value+Math.floor(((subtotal%10000)*o.value+5000)/10000);
    return Math.min(raw,subtotal,o.maxDiscountPaise??subtotal);
  }
  const auto=rules.filter(o=>o.mode==='automatic'&&eligibility(o)==='ok')
    .map(o=>({rule:o,paise:discount(o)})).filter(o=>o.paise>0)
    .sort((a,b)=>b.paise-a.paise||a.rule.id.localeCompare(b.rule.id))[0];
  const match=code?rules.find(o=>o.mode==='code'&&o.code===code):null;
  let status=requestedCode?'invalid':'none',minimumPaise=null,chosen=auto;
  if(match){
    status=eligibility(match);
    if(status==='minimum')minimumPaise=match.minSubtotalPaise;
    if(status==='ok'){
      const paise=discount(match);
      if(paise>0&&(!auto||paise>=auto.paise)){chosen={rule:match,paise};status='applied';}
      else status=auto?'better-auto':'no-saving';
    }
  }
  return {discountPaise:chosen?.paise??0,netPaise:subtotal-(chosen?.paise??0),
    selected:chosen?{id:chosen.rule.id,mode:chosen.rule.mode,code:chosen.rule.code,kind:chosen.rule.kind,value:chosen.rule.value}:null,
    status,minimumPaise};
}

