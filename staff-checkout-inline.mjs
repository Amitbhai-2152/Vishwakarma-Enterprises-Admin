// Staff authorization transport for an admin-origin checkout. No popup, cross-origin
// fetch, persisted grant, automatic retries, or credentials returned to checkout UI.
const ADMIN='https://leafy-panda-558fad.netlify.app';
const STOREFRONT='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const CODE=/^STAFF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
const HEX=/^[a-f0-9]{32}$/;
const GRANT=/^[a-f0-9]{64}$/;
const REF=/^VE-[0-9A-HJKMNP-TV-Z]{8}$/;
const failures=new Set(['AUTH','GITHUB_AUTH','CODE','STAFF_DISABLED','STAFF_KEY_CONFIG','ORIGIN','REGISTER_DENIED','REGISTER_VERSION','REGISTER_HTTP','REGISTER_RESPONSE','REGISTER_UNAVAILABLE','STAFF_DENIED','BAD_REQUEST','BAD_CONTACT','PRICE_CHANGED','DELIVERY_CHANGED','PIN_MISMATCH','REQUEST_CONFLICT','REFERENCE_CONFLICT','RATE_LIMIT','ORDER_UNAVAILABLE','QUANTITY_LIMIT','FULFILMENT_UNAVAILABLE','DELIVERY_MINIMUM','DATA_UNAVAILABLE','STAFF_INCOMPLETE','STAFF_PAYMENT_DISABLED','PAYMENT_RETRY','CONFIG','AMOUNT','ORDER_NOT_FOUND','ORDER_NOT_STAFF','ORDER_STATUS','TOTAL_CHANGED','INITIAL_CONFLICT','CAPACITY','BUSY','SCHEMA','NOT_BOUND','STALE','INVALID_TRANSITION','INVALID_AMOUNT','RETRY']);
const fail=code=>({ok:false,code:failures.has(code)?code:'RETRY'});
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
export function createInlineStaffHandoff({transport,clock=Date.now,random=nonce}={}){
  if(typeof transport!=='function')throw Error('Transport required');
  let channel='',grant='',expiresAt=0,ticket='',reference='',busy=false,generation=0;
  function close(){generation++;channel='';grant='';expiresAt=0;ticket='';reference='';}
  const active=()=>!!grant&&clock()<expiresAt;
  async function exchange(body,validate){
    if(busy)return fail('BUSY');
    busy=true;const epoch=generation;
    try{
      const result=await transport(body);
      if(epoch!==generation)return fail('STAFF_DENIED');
      if(!result||result.ok!==true){
        const code=result?.code;if(['AUTH','GITHUB_AUTH','STAFF_DENIED','STAFF_DISABLED'].includes(code))close();
        return fail(code);
      }
      return validate(result);
    }catch{return fail('RETRY');}finally{busy=false;}
  }
  function unlock(code){
    if(busy)return Promise.resolve(fail('BUSY'));
    close();
    if(!CODE.test(code||''))return Promise.resolve(fail('CODE'));
    channel=random();if(!HEX.test(channel))return Promise.resolve(fail('STAFF_DENIED'));
    return exchange({action:'unlock',origin:STOREFRONT,channel,code},r=>{
      if(!GRANT.test(r.grant||'')||!Number.isSafeInteger(r.expiresAt)||r.expiresAt<=clock()||r.expiresAt>clock()+600000)return fail('RETRY');
      grant=r.grant;expiresAt=r.expiresAt;
      return {ok:true,paymentAvailable:r.paymentAvailable===true,walkInAvailable:r.walkInAvailable===true};
    });
  }
  function submit(request,overrides,walkInPayment){
    if(busy)return Promise.resolve(fail('BUSY'));
    if(!active()){close();return Promise.resolve(fail('STAFF_DENIED'));}
    // Never use a previous registration's payment ticket after a new submission.
    ticket='';reference='';
    return exchange({action:'submit',origin:STOREFRONT,channel,grant,expiresAt,request,overrides,...(request?.version===4?{walkInPayment}:{})},r=>{
      if(!REF.test(r.reference||'')||r.reference!==request?.estimate?.reference||r.requestId!==request?.requestId||r.version!==1||r.status!=='registered'||request?.version===4&&r.walkInSaved!==true)return fail('RETRY');
      if(typeof r.paymentTicket==='string'&&r.paymentTicket.length>0&&r.paymentTicket.length<=8192){ticket=r.paymentTicket;reference=r.reference;}
      return {ok:true,version:1,status:'registered',reference:r.reference,requestId:r.requestId,...(r.pickupAddressSaved===true?{pickupAddressSaved:true}:{}),...(r.deliveryPricingSaved===true?{deliveryPricingSaved:true}:{}),...(r.walkInSaved===true?{walkInSaved:true}:{})};
    });
  }
  function completeSale(ref,payment){
    if(busy)return Promise.resolve(fail('BUSY'));
    if(!active()||!ticket||ref!==reference)return Promise.resolve(fail('STAFF_DENIED'));
    return exchange({action:'completeSale',origin:STOREFRONT,channel,grant,expiresAt,ticket,payment,confirm:true},r=>{
      if(r.reference!==reference||!Number.isSafeInteger(r.totalPaise)||r.totalPaise<=0||!Number.isSafeInteger(r.paidPaise)||r.paidPaise<0||r.paidPaise>r.totalPaise||r.duePaise!==r.totalPaise-r.paidPaise)return fail('RETRY');
      return {ok:true,reference:r.reference,totalPaise:r.totalPaise,paidPaise:r.paidPaise,duePaise:r.duePaise};
    });
  }
  return {unlock,submit,completeSale,close};
}
// Not wired to a live checkout in the review. Exact host/path, same-origin
// cookies, and existing backend checks are required; no fallback or CORS.
export function createProductionInlineHandoff(page=globalThis.location){
  const transport=async body=>{
    if(page?.origin!==ADMIN||page.pathname!=='/staff-checkout.html')return fail('STAFF_DISABLED');
    const r=await fetch('/api/admin-staff-production',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
    const d=await r.json();return r.ok||d?.ok===false?d:fail('RETRY');
  };
  return createInlineStaffHandoff({transport});
}
