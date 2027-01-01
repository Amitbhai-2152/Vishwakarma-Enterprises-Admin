const status=document.querySelector('#status'),q=new URLSearchParams(location.hash.slice(1)),origin=q.get('origin'),channel=q.get('channel'),parent=window.opener;
history.replaceState(null,'',location.pathname);
const valid=parent&&origin==='https://vishwakarma-enterprises.navodaya2152.workers.dev'&&/^[a-f0-9]{32}$/.test(channel||'')&&window.top===window;
const post=(message)=>parent.postMessage({...message,channel},origin);
let grant=null,expiresAt=0,busy=false,paymentTicket=null,ticketReference=null,returnPending=null,returned=false;
let visibleCode='';
const detail=document.querySelector('#diagnostic-code'),copyError=document.querySelector('#copy-error');
const messages={
  STAFF_DISABLED:'Production shop mode is disabled. Check STAFF_PRICE_PROD_BRIDGE_ENABLED=true in Netlify Production Functions, and redeploy.',
  STAFF_KEY_CONFIG:'Production security key or epoch configuration is invalid. Check their lengths (64 and 32 lowercase hex characters) and that they are different from the TEST and generator keys.',
  REGISTER_DENIED:'The production register rejected its signed verification. In the production Estimate Register Apps Script, check STAFF_PRICE_PROD_REGISTER_ENABLED=true, the bound ID, and that bridge key and epoch exactly match Netlify. Do not change the register ID or use TEST keys.',
  REGISTER_VERSION:'The register did not recognize the production verification. Check that you updated the existing PRODUCTION Estimate Register deployment with the reviewed Code.gs, not the Orders or TEST deployment.',
  REGISTER_HTTP:'The configured Apps Script endpoint returned an HTTP error. Check the existing production Estimate Register deployment and access settings.',
  REGISTER_RESPONSE:'The Apps Script endpoint did not return the expected response. Check that the existing production Estimate Register deployment is accessible and still uses its original web-app URL.',
  REGISTER_UNAVAILABLE:'The production estimate register could not be verified. Check Apps Script Executions, the exact bound spreadsheet and the existing register header. Do not create a new deployment or change sheet IDs.',
  AUTH:'Sign into the production admin panel, then return to checkout and apply a fresh code.',
  GITHUB_AUTH:'Reconnect the authorized GitHub account in the production admin, then apply a fresh code.',
  CODE:'The rotating code is incorrect or expired. Copy a new code from Shop Price Code and try again.',
  ORIGIN:'Open the production Cloudflare storefront, not a preview or the old GitHub Pages site.',
  BAD_REQUEST:'The request was not valid. Return to checkout, reload and apply a fresh code.',
  STAFF_DENIED:'Shop authorization expired. Return to the first checkout step, enter a fresh code and keep this window open.',
  SERVICE_RESPONSE:'The admin endpoint did not return a valid response. Check the latest Netlify production deployment.',
  RETRY:'The connection failed. Retry from checkout. If a registration was attempted, check the order register before starting a new estimate.'
};
function clearDiagnostic(){visibleCode='';detail.hidden=true;copyError.hidden=true;detail.textContent='';}
function showDiagnostic(code){
  visibleCode=Object.hasOwn(messages,code)?code:'RETRY';
  status.textContent=messages[visibleCode];detail.textContent='Error code: '+visibleCode;detail.hidden=false;copyError.hidden=false;
}
copyError.addEventListener('click',async()=>{if(!visibleCode)return;try{await navigator.clipboard.writeText(visibleCode);copyError.textContent='Copied';}catch{copyError.textContent='Select the error code above';}});

const returnButton=document.querySelector('#back'),returnHint=document.querySelector('#return-hint');
// Browser focus is advisory. Never close or navigate the authorization window:
// its in-memory grant and payment ticket are required by the original checkout.
function returnToCheckout(clicked=false){
  if(returned){try{window.close();}catch{}if(clicked)returnHint.textContent='Authorization transferred. Switch to the original checkout if this tab stays open.';return;}
  if(!valid){if(clicked)returnHint.textContent='Open shop mode from the original production checkout.';return;}
  try{
    if(parent.closed){returnHint.textContent='The original checkout was closed. Do not start another sale if its outcome is uncertain. Check Orders and Payments first.';return;}
    parent.focus();
  }catch{}
  if(clicked)returnHint.textContent='If you are still on this page, switch to the original checkout tab (or use Alt+Tab for a separate window). Keep this authorization tab open.';
}
returnButton.addEventListener('click',()=>returnToCheckout(true));
if(!valid){status.textContent='Open this window from the production checkout.';}
else{
  window.addEventListener('message',async e=>{
    const b=e.data;if(e.origin!==origin||e.source!==parent||b?.channel!==channel||!/^[a-f0-9]{32}$/.test(b.id||''))return;
    if(b.action==='returnAck'&&returnPending?.id===b.id&&!returned){
      returned=true;returnPending=null;grant=null;expiresAt=0;paymentTicket=null;
      status.textContent='Authorization transferred. Closing this tab…';returnHint.textContent='If this tab stays open, switch to the original checkout. You may close this tab now.';
      try{parent.focus();window.close();}catch{}return;
    }
    if(b.action==='returnReject'&&returnPending?.id===b.id&&!returned&&!busy){
      const old=returnPending;returnPending=null;busy=true;
      try{const r=await fetch('/api/admin-staff-production',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'unlock',origin,channel,code:old.code}),...(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(18000)}:{})});const data=await r.json();
       if(!data.ok){showDiagnostic(data.code);post({id:b.id,ok:false,code:visibleCode});return;}
       grant=data.grant;expiresAt=data.expiresAt;status.textContent='Shop mode authorized. Keep this tab open; automatic return unavailable.';post({id:b.id,ok:true,paymentAvailable:data.paymentAvailable===true,walkInAvailable:data.walkInAvailable===true});returnToCheckout();
      }catch{post({id:b.id,ok:false,code:'RETRY'});showDiagnostic('RETRY');}finally{busy=false;}return;
    }
    if(returned||returnPending||busy||!['unlock','submit','completeSale'].includes(b.action))return;
    if(b.action!=='unlock'&&(!grant||Date.now()>=expiresAt)){showDiagnostic('STAFF_DENIED');post({id:b.id,ok:false,code:'STAFF_DENIED'});return;}
    if(b.action==='completeSale'&&(!paymentTicket||b.reference!==ticketReference||b.confirm!==true)){post({id:b.id,ok:false,code:'STAFF_DENIED'});return;}
    busy=true;clearDiagnostic();
    try{
      const wantReturn=b.action==='unlock'&&typeof b.reference==='string'&&b.publicKey;
      let payload=b.action==='unlock'?(wantReturn?{action:'unlockReturn',origin,channel,code:b.code,reference:b.reference,publicKey:b.publicKey}:{action:'unlock',origin,channel,code:b.code}):b.action==='completeSale'?{action:'completeSale',origin,channel,grant,expiresAt,ticket:paymentTicket,payment:b.payment,confirm:true}:{action:'submit',origin,channel,grant,expiresAt,request:b.request,overrides:b.overrides,...(b.request?.version===4?{walkInPayment:b.walkInPayment}:{})};
      const call=payload=>fetch('/api/admin-staff-production',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),...(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(18000)}:{})});
      let r=await call(payload);
      let data;try{data=await r.json();if(wantReturn&&data.code==='RETURN_DISABLED'){payload={action:'unlock',origin,channel,code:b.code};r=await call(payload);data=await r.json();}}catch{showDiagnostic('SERVICE_RESPONSE');post({id:b.id,ok:false,code:'RETRY'});return;}
      if(b.action==='unlock'&&data.ok&&payload.action==='unlockReturn'){
        returnPending={id:b.id,code:b.code};status.textContent='Authorized. Checking secure return to checkout…';
        post({id:b.id,ok:true,returnOffer:{grant:data.grant,expiresAt:data.expiresAt,reference:b.reference},paymentAvailable:data.paymentAvailable===true,walkInAvailable:data.walkInAvailable===true});return;
      }
      if(b.action==='unlock'&&data.ok){grant=data.grant;expiresAt=data.expiresAt;paymentTicket=null;ticketReference=null;status.textContent='Shop mode authorized. Return to checkout; leave this window open.';post({id:b.id,ok:true,paymentAvailable:data.paymentAvailable===true,walkInAvailable:data.walkInAvailable===true});returnToCheckout();}
      else if(b.action==='unlock'){grant=null;showDiagnostic(data.code);post({id:b.id,ok:false,code:visibleCode});}
      else if(b.action==='completeSale'){
        status.textContent=data.ok?'Shop sale confirmed and recorded. Return to checkout.':'Payment not acknowledged. Retry the exact same sale; check Orders and Payments before starting a new one.';
        post({id:b.id,...(data.ok?{ok:true,reference:data.reference,totalPaise:data.totalPaise,paidPaise:data.paidPaise,duePaise:data.duePaise}:{ok:false,code:data.code||'PAYMENT_RETRY'})});returnToCheckout();
      }
      else{paymentTicket=data.ok&&typeof data.paymentTicket==='string'?data.paymentTicket:null;ticketReference=paymentTicket?data.reference:null;delete data.paymentTicket;status.textContent=data.ok?'Shop estimate saved. Return to checkout.':'Shop estimate was not confirmed. Return to checkout and retry.';post({id:b.id,...data});returnToCheckout();}
    }catch{post({id:b.id,ok:false,code:'RETRY'});showDiagnostic('RETRY');}finally{busy=false;}
  });
  post({ready:true,selfClose:true});
}
