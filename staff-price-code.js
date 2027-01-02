import {setUI} from './admin-language-dynamic.mjs';
const $=id=>document.getElementById(id);
const period=600000,pattern=/^STAFF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
let expires=0,base=0,loaded=0,busy=false,timer=0,requestSeq=0;
const now=()=>base+Math.max(0,performance.now()-loaded);
function clearCode(){
  $('code').value='';$('copy').disabled=true;$('secret-panel').hidden=true;expires=0;
}
function hideActions(){for(const id of ['retry','login','connect'])$(id).hidden=true;}
function fail(code){
  clearCode();hideActions();
  const messages={AUTH:'Sign in to your admin account.',GITHUB_AUTH:'Connect your authorized GitHub account to see the code.',PRODUCTION_ONLY:'Code generator is disabled here. Open the production admin after activation.',UNCONFIGURED:'Production code generator has not been configured yet.',NETWORK:'Unable to check the code. Check your connection and try again.'};
  setUI($('status'),messages[code]||'Code unavailable. Try again.');
  $(code==='AUTH'?'login':code==='GITHUB_AUTH'?'connect':'retry').hidden=false;
}
async function refresh(){
  if(busy||document.hidden)return;
  busy=true;const seq=++requestSeq;clearCode();hideActions();setUI($('status'),'Checking secure code…');
  try{
    const start=performance.now();
    const response=await fetch('/api/admin-staff-price-code',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'current'})});
    const data=await response.json();
    if(seq!==requestSeq||document.hidden)return;
    if(!response.ok||data?.ok!==true){fail(data?.code);return;}
    if(data.mode!=='PRODUCTION'||!pattern.test(data.code)||!Number.isSafeInteger(data.serverNow)||!Number.isSafeInteger(data.expiresAt)||data.expiresAt<=data.serverNow||data.expiresAt-data.serverNow>period){fail('NETWORK');return;}
    // Conservatively subtract the full round-trip from remaining validity.
    loaded=performance.now();base=data.serverNow+Math.max(0,loaded-start);expires=data.expiresAt;
    if(now()>=expires){clearCode();setUI($('status'),'Code just expired. Getting the next code…');setTimeout(refresh,1000);return;}
    $('code').value=data.code;$('secret-panel').hidden=false;$('copy').disabled=false;setUI($('copy').querySelector('span'),'Copy code');setUI($('status'),'Verified admin · code ready');
    tick();
  }catch{if(seq===requestSeq&&!document.hidden)fail('NETWORK');}
  finally{if(seq===requestSeq)busy=false;}
}
function tick(){
  if(!expires||document.hidden)return;
  const seconds=Math.max(0,Math.ceil((expires-now())/1000));
  $('remaining').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');$('progress').value=seconds;
  if(!seconds){clearCode();void refresh();}
}
$('copy').addEventListener('click',async()=>{
  if(!expires||now()>=expires||!pattern.test($('code').value)){clearCode();void refresh();return;}
  const code=$('code').value;
  try{await navigator.clipboard.writeText(code);if($('code').value===code)setUI($('copy').querySelector('span'),'Copied ✓');}
  catch{if($('code').value===code){$('code').focus();$('code').select();setUI($('status'),'Selected. Use your device’s Copy command.');}}
});
$('retry').addEventListener('click',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden){requestSeq++;busy=false;clearCode();}else void refresh();});
window.addEventListener('pagehide',()=>{requestSeq++;busy=false;clearCode();clearInterval(timer);});
window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);timer=setInterval(tick,250);void refresh();}});
timer=setInterval(tick,250);void refresh();
