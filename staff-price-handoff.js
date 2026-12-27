const status=document.querySelector('#status'),q=new URLSearchParams(location.hash.slice(1)),origin=q.get('origin'),channel=q.get('channel'),parent=window.opener;
history.replaceState(null,'',location.pathname);
const valid=parent&&/^https:\/\/[a-f0-9]{8}-vishwakarma-enterprises\.navodaya2152\.workers\.dev$/.test(origin||'')&&/^[a-f0-9]{32}$/.test(channel||'')&&window.top===window;
const post=(message)=>parent.postMessage({...message,channel},origin);
let grant=null,expiresAt=0,busy=false;
document.querySelector('#back').addEventListener('click',()=>parent?.focus());
if(!valid){status.textContent='Open this window from the approved TEST checkout.';}
else{
  window.addEventListener('message',async e=>{
    const b=e.data;if(e.origin!==origin||e.source!==parent||b?.channel!==channel||busy||!['unlock','submit'].includes(b.action)||!/^[a-f0-9]{32}$/.test(b.id||''))return;
    if(b.action==='submit'&&(!grant||Date.now()>=expiresAt)){post({id:b.id,ok:false,code:'STAFF_DENIED'});return;}
    busy=true;
    try{
      const payload=b.action==='unlock'?{action:'unlock',origin,channel,code:b.code}:{action:'submit',origin,channel,grant,expiresAt,request:b.request,overrides:b.overrides};
      const r=await fetch('/api/admin-staff-test',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await r.json();
      if(b.action==='unlock'&&data.ok){grant=data.grant;expiresAt=data.expiresAt;status.textContent='TEST shop mode authorized. Return to checkout; leave this window open.';post({id:b.id,ok:true});parent.focus();}
      else if(b.action==='unlock'){grant=null;status.textContent='Authorization failed. Check admin login and the current code.';post({id:b.id,ok:false,code:data.code});}
      else{status.textContent=data.ok?'TEST estimate saved. Return to checkout.':'TEST estimate was not confirmed. Return to checkout and retry.';post({id:b.id,...data});parent.focus();}
    }catch{post({id:b.id,ok:false,code:'RETRY'});status.textContent='Connection failed. Try again from checkout.';}finally{busy=false;}
  });
  post({ready:true});
}
