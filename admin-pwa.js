/* Online-only admin installation UI. No service worker, credentials, API or business data storage. */
(()=>{
  'use strict';
  const origin=location.origin;
  const production=origin==='https://leafy-panda-558fad.netlify.app';
  const preview=/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(origin);
  if(!production&&!preview)return;
  if(production){
    const manifest=document.createElement('link');
    manifest.rel='manifest';manifest.href='/admin-manifest.webmanifest';
    document.head.append(manifest);
    const touchIcon=document.createElement('link');
    touchIcon.rel='apple-touch-icon';touchIcon.href='/admin-pwa-icons/apple-touch-icon.png';
    document.head.append(touchIcon);
  }
  const card=document.querySelector('[data-admin-install]');
  if(!card)return;
  const button=card.querySelector('[data-install-action]');
  const label=card.querySelector('[data-install-button]');
  const title=card.querySelector('[data-install-title]');
  const description=card.querySelector('[data-install-description]');
  const status=card.querySelector('[data-install-status]');
  const standalone=window.matchMedia('(display-mode: standalone)');
  const installed=()=>standalone.matches||navigator.standalone===true||window.matchMedia('(display-mode: window-controls-overlay)').matches;
  const words={
    en:{title:'Install VE Admin',description:'Open your private workspace directly from your home screen.',install:'Install app',preview:'Preview only',manual:'Open your browser menu and choose Install app or Add to Home Screen. On iPhone/iPad, use Safari’s Share menu → Add to Home Screen.',dismissed:'Installation cancelled. You can install whenever you are ready.',offline:'Connect to the internet to install. Your private workspace requires an online connection.',pending:'Confirm installation in your browser.',previewInfo:'Installation is available on the production admin website.'},
    hi:{title:'VE Admin ऐप इंस्टॉल करें',description:'होम स्क्रीन से अपना निजी एडमिन पैनल सीधे खोलें।',install:'ऐप इंस्टॉल करें',preview:'केवल पूर्वावलोकन',manual:'ब्राउज़र के मेनू से Install app या Add to Home Screen चुनें। iPhone/iPad पर Safari के Share मेनू से Add to Home Screen चुनें।',dismissed:'इंस्टॉल नहीं हुआ। आप बाद में कभी भी इंस्टॉल कर सकते हैं।',offline:'इंस्टॉल करने के लिए इंटरनेट से जुड़ें। निजी एडमिन पैनल ऑनलाइन चलता है।',pending:'ब्राउज़र में इंस्टॉल करने की पुष्टि करें।',previewInfo:'इंस्टॉल केवल मुख्य एडमिन वेबसाइट पर उपलब्ध है।'}
  };
  const copy=()=>words[(document.documentElement.dataset.veLanguage||document.documentElement.lang)==='hi'?'hi':'en'];
  let deferred=null,busy=false,done=false,message=preview?'previewInfo':'';
  function render(){
    const c=copy();
    card.hidden=done||installed();
    title.textContent=c.title;description.textContent=c.description;
    label.textContent=preview?c.preview:c.install;
    button.disabled=preview||busy||!navigator.onLine;
    const key=!navigator.onLine&&!preview?'offline':message;
    status.hidden=!key;status.textContent=key?c[key]:'';
  }
  if(production){
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;render();});
    window.addEventListener('appinstalled',()=>{done=true;deferred=null;render();});
  }
  button.addEventListener('click',async()=>{
    if(!production||busy||installed()||!navigator.onLine)return;
    if(!deferred){message='manual';render();return;}
    const prompt=deferred;deferred=null;busy=true;message='pending';render();
    try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==='accepted'){done=true;message='';}else message='dismissed';}
    catch{message='manual';}
    finally{busy=false;render();}
  });
  standalone.addEventListener?.('change',render);
  window.addEventListener('online',render);window.addEventListener('offline',render);
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang','data-ve-language']});
  render();
})();
