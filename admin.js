const $ = id => document.getElementById(id);
let products=[];
let editingId=null;
let selectedImageData='';
let catalogueBaseSha='';
let catalogueFallback=false;
$('publishBtn').disabled=true;
const fallbackImage='https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises/main/images/shop3.jpeg';
const fallbackProducts=[{id:'P001',category:'plumbing',brand:'Supreme',image:fallbackImage,name:{hi:'PVC पाइप',en:'PVC Pipe'},description:{hi:'मजबूत और भरोसेमंद प्लंबिंग पाइप।',en:'Strong and reliable plumbing pipe.'},mrp:0,unit:'piece',features:{hi:[],en:[]},featured:true},{id:'P002',category:'water',brand:'Your Brand',image:fallbackImage,name:{hi:'पानी की टंकी',en:'Water Tank'},description:{hi:'घर और व्यवसाय के लिए मजबूत पानी भंडारण समाधान।',en:'Durable water storage solution for home and business.'},mrp:0,unit:'piece',features:{hi:[],en:[]},featured:true}];
function clearLegacyTokens(){
  localStorage.removeItem('ve-admin-password-token');
  localStorage.removeItem('ve-github-auth');
  localStorage.removeItem('ve-github-token');
}
function toast(m){const e=$('toast');e.textContent=m;e.classList.add('show');clearTimeout(window.__t);window.__t=setTimeout(()=>e.classList.remove('show'),3200)}
function stats(){const plumbing=products.filter(p=>p.category==='plumbing').length;$('totalCount').textContent=products.length;$('popularCount').textContent=products.filter(p=>p.featured).length;$('plumbingCount').textContent=plumbing;$('otherCount').textContent=Math.max(0,products.length-plumbing)}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function formatMrp(v){const n=Number(v);return Number.isFinite(n)&&n>0?`₹${n.toLocaleString('en-IN',{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})}`:''}
function unitLabel(unit){return({piece:'Piece',meter:'Meter',kg:'Kg',litre:'Litre',box:'Box'})[unit]||'Piece'}
function render(){const q=$('searchInput').value.trim().toLowerCase(),cat=$('categoryFilter').value,pop=$('popularOnly').checked;const list=products.filter(p=>{const t=[p.id,p.brand,p.category,p.name?.hi,p.name?.en,p.description?.hi,p.description?.en,String(p.mrp||''),unitLabel(p.unit),(p.features?.hi||[]).join(' '),(p.features?.en||[]).join(' ')].join(' ').toLowerCase();return(!q||t.includes(q))&&(cat==='all'||p.category===cat)&&(!pop||p.featured)});$('productsGrid').innerHTML=list.map(p=>`<article class="product-item"><img src="${esc(p.image||fallbackImage)}" alt="${esc(p.name?.en||'Product')}" onerror="this.onerror=null;this.src='${fallbackImage}'"><div class="product-body"><div class="product-meta"><span>${esc(p.category||'—')}</span>${p.featured?'<span class="badge">Popular</span>':''}</div><h3>${esc(p.name?.en||p.name?.hi||p.id)}</h3><p>${esc(p.description?.en||p.description?.hi||'')}</p>${formatMrp(p.mrp)?`<div class="product-mrp">MRP / ${esc(unitLabel(p.unit))} <strong>${formatMrp(p.mrp)}</strong></div>`:''}<div class="item-actions"><button class="edit" data-edit="${esc(p.id)}">Edit</button><button data-delete="${esc(p.id)}">Delete</button></div></div></article>`).join('');$('emptyState').hidden=list.length!==0;stats()}
function lines(v){return Array.isArray(v)?v.join('\n'):String(v||'')}
function parseLines(v){return String(v||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}
function nextProductId(){const ids=products.map(p=>String(p.id||'').trim().toUpperCase());let max=0;ids.forEach(id=>{const match=id.match(/^P(\d+)$/);if(match)max=Math.max(max,Number(match[1])||0)});let candidate=max+1;while(ids.includes(`P${String(candidate).padStart(3,'0')}`))candidate++;return `P${String(candidate).padStart(3,'0')}`}
function openEditor(p=null){editingId=p?.id||null;$('dialogTitle').textContent=editingId?'Edit Product':'Add Product';const idField=$('productId');idField.value=p?.id||nextProductId();idField.readOnly=true;idField.setAttribute('aria-readonly','true');idField.title='Product ID is automatic and cannot be changed.';$('brand').value=p?.brand||'';$('nameHi').value=p?.name?.hi||'';$('nameEn').value=p?.name?.en||'';$('category').value=p?.category||'plumbing';$('sizes').value=Array.isArray(p?.sizes)?p.sizes.map(s=>typeof s==='object'?s.name||s.size||'':s).join(', '):p?.sizes||'';$('mrp').value=p?.mrp??'';$('unit').value=['piece','meter','kg','litre','box'].includes(p?.unit)?p.unit:'piece';$('descriptionHi').value=p?.description?.hi||'';$('descriptionEn').value=p?.description?.en||'';$('featuresHi').value=lines(p?.features?.hi);$('featuresEn').value=lines(p?.features?.en);$('featured').checked=!!p?.featured;selectedImageData='';$('imageInput').value='';$('imagePreview').src=p?.image||'';$('imagePreview').hidden=!p?.image;$('imageHint').textContent=p?.image?'Current image kept unless you select a new one.':'Choose a product photo.';$('productDialog').showModal()}
function imageData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=()=>{const max=1200,s=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.82))};img.onerror=reject;img.src=r.result};r.onerror=reject;r.readAsDataURL(file)})}
$('imageInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>12*1024*1024){toast('Please choose an image smaller than 12 MB.');e.target.value='';return}try{selectedImageData=await imageData(f);$('imagePreview').src=selectedImageData;$('imagePreview').hidden=false;$('imageHint').textContent='Image prepared and resized. Publish to send it to GitHub.'}catch{toast('Could not read that image.')}});
$('newProductBtn').onclick=()=>openEditor();$('closeDialog').onclick=()=>$('productDialog').close();$('cancelBtn').onclick=()=>$('productDialog').close();
$('productsGrid').addEventListener('click',e=>{const ed=e.target.closest('[data-edit]'),dl=e.target.closest('[data-delete]');if(ed){const p=products.find(x=>x.id===ed.dataset.edit);if(p)openEditor(p)}if(dl){const id=dl.dataset.delete;if(!confirm(`Delete ${id} from the catalogue draft?`))return;products=products.filter(x=>x.id!==id);saveDraft();render();toast('Removed from the current draft. Publish to make it live.')}});
$('searchInput').oninput=render;$('categoryFilter').onchange=render;$('popularOnly').onchange=render;$('refreshBtn').onclick=async()=>{if(localStorage.getItem('ve-admin-draft')&&!confirm('Discard the current unsaved product draft and reload the latest catalogue?'))return;localStorage.removeItem('ve-admin-draft');localStorage.removeItem('ve-admin-base-sha');catalogueBaseSha='';await loadCatalogue()};
$('exportDraftBtn').onclick=()=>{
  const backup={schemaVersion:1,exportedAt:new Date().toISOString(),baseSha:catalogueBaseSha||null,products};
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='vishwakarma-products-draft-backup.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('Product draft backup downloaded.');
};
$('productForm').addEventListener('submit',e=>{e.preventDefault();const previous=products.find(p=>p.id===editingId);const rawMrp=$('mrp').value.trim();const mrp=rawMrp===''?0:Number(rawMrp);if(rawMrp!==''&&(!Number.isFinite(mrp)||mrp<0)){toast('Please enter a valid MRP.');$('mrp').focus();return}const product={id:editingId||$('productId').value.trim()||nextProductId(),brand:$('brand').value.trim(),category:$('category').value,name:{hi:$('nameHi').value.trim(),en:$('nameEn').value.trim()},description:{hi:$('descriptionHi').value.trim(),en:$('descriptionEn').value.trim()},features:{hi:parseLines($('featuresHi').value),en:parseLines($('featuresEn').value)},specifications:previous?.specifications||{hi:{},en:{}},sizes:$('sizes').value.split(',').map(x=>x.trim()).filter(Boolean),mrp,unit:['piece','meter','kg','litre','box'].includes($('unit').value)?$('unit').value:'piece', image:selectedImageData||previous?.image||fallbackImage,featured:$('featured').checked};if(!product.name.hi||!product.name.en){toast('Please fill both names.');return}if(products.some(p=>p.id===product.id&&p.id!==editingId)){toast('That Product ID already exists.');return}products=editingId?products.map(p=>p.id===editingId?product:p):[product,...products];saveDraft();render();$('productDialog').close();toast('Draft saved. Click Publish to update the public catalogue.')});
function saveDraft(){localStorage.setItem('ve-admin-draft',JSON.stringify(products));if(catalogueBaseSha)localStorage.setItem('ve-admin-base-sha',catalogueBaseSha)}
function updatePublishAvailability(){const valid=/^[a-f0-9]{40}$/i.test(String(catalogueBaseSha||''))&&!catalogueFallback;$('publishBtn').disabled=!valid;$('publishBtn').title=valid?'Publish against the catalogue version this draft was based on.':'Publishing is disabled until a verified catalogue version is loaded.'}
async function publish(){
  if(!products.length){toast('Publishing an empty catalogue is blocked to protect the public product list.');return}
  if(!/^[a-f0-9]{40}$/i.test(String(catalogueBaseSha||''))||catalogueFallback){toast('Publishing is blocked because this draft has no verified source catalogue version. Reload the latest catalogue first.');return}
  const button=$('publishBtn');
  button.disabled=true;
  button.textContent='Publishing…';
  try{
    const next=JSON.parse(JSON.stringify(products));
    const images=[];
    if(selectedImageData?.startsWith('data:image/')){
      const target=editingId?next.find(product=>product.id===editingId):next.find(product=>product.image===selectedImageData);
      if(target){
        images.push({productId:target.id,base64:selectedImageData.split(',')[1]});
        const url=`https://raw.githubusercontent.com/${window.ADMIN_CONFIG.repoOwner}/${window.ADMIN_CONFIG.repoName}/main/images/products/${target.id}.jpg`;
        target.image=url;
        if(Array.isArray(target.gallery)&&target.gallery.length)target.gallery[0]=url;
        if(Array.isArray(target.images)&&target.images.length)target.images[0]=url;
      }
    }

    const response=await fetch('/api/admin-publish',{
      method:'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'publish-all',products:next,images,baseSha:catalogueBaseSha}),
      cache:'no-store'
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.ok){
      const error=new Error(result.error||'Publishing failed.');
      error.code=result.code||(response.status===401?'GITHUB_AUTH_REQUIRED':'ADMIN_API_ERROR');
      error.status=response.status;
      throw error;
    }

    products=next;
    catalogueBaseSha=result.catalogueSha||'';
    if(catalogueBaseSha)localStorage.setItem('ve-admin-base-sha',catalogueBaseSha);
    selectedImageData='';
    localStorage.removeItem('ve-admin-draft');
    sessionStorage.setItem('ve-github-connected','true');
    $('connectionStatus').textContent='Connected';
    $('connectionStatus').className='status-pill online';
    render();
    toast(`Published ${result.productCount} product${result.productCount===1?'':'s'} successfully.`);
  }catch(error){
    if(error?.code==='ADMIN_AUTH_REQUIRED'){
      location.href='admin-login.html?return=products.html';
      return;
    }
    if(error?.code==='GITHUB_AUTH_REQUIRED'){
      sessionStorage.removeItem('ve-github-connected');
      location.href='setup.html?return=products';
      return;
    }
    $('connectionStatus').textContent='Publish failed';
    $('connectionStatus').className='status-pill offline';
    toast(error.message||'Publish failed. No change was confirmed.');
  }finally{
    button.disabled=false;
    button.textContent='Publish Changes';
  }
}
$('publishBtn')?.addEventListener('click',publish);
async function loadCatalogue(){
  catalogueFallback=false;
  try{
    const draft=localStorage.getItem('ve-admin-draft');
    if(draft){
      const saved=JSON.parse(draft);
      if(!Array.isArray(saved))throw new Error('The saved draft format is invalid. The original draft has been preserved.');
      products=saved;
      catalogueBaseSha=localStorage.getItem('ve-admin-base-sha')||'';
      const verified=/^[a-f0-9]{40}$/i.test(catalogueBaseSha);
      $('connectionStatus').textContent=verified?'Draft ready':'Old draft — publishing disabled';
      $('connectionStatus').className=verified?'status-pill online':'status-pill offline';
      render();
      updatePublishAvailability();
      if(!verified)toast('This draft was created before version protection. It is preserved, but cannot be published until you reload the latest catalogue.');
      return;
    }

    const cataloguePath=window.ADMIN_CONFIG.dataPath.split('/').map(encodeURIComponent).join('/');
    const metadataResponse=await fetch(
      `https://api.github.com/repos/${window.ADMIN_CONFIG.repoOwner}/${window.ADMIN_CONFIG.repoName}/contents/${cataloguePath}?ref=main`,
      {headers:{Accept:'application/vnd.github+json'},cache:'no-store'}
    );
    if(!metadataResponse.ok)throw new Error('Could not load and verify the live catalogue from GitHub.');
    const metadata=await metadataResponse.json();
    if(metadata.encoding!=='base64'||typeof metadata.content!=='string')throw new Error('GitHub did not return readable catalogue content.');
    if(!/^[a-f0-9]{40}$/i.test(String(metadata.sha||'')))throw new Error('GitHub did not return a valid catalogue version.');
    const binary=atob(metadata.content.replace(/\s/g,''));
    const bytes=Uint8Array.from(binary,char=>char.charCodeAt(0));
    const data=JSON.parse(new TextDecoder().decode(bytes));
    if(!Array.isArray(data))throw new Error('The live product catalogue is not a valid JSON array.');
    products=data;
    catalogueBaseSha=metadata.sha;
    localStorage.setItem('ve-admin-base-sha',catalogueBaseSha);
    const connected=sessionStorage.getItem('ve-github-connected')==='true';
    $('connectionStatus').textContent=connected?'Connected':'Connect GitHub to publish';
    $('connectionStatus').className='status-pill online';
    render();
    updatePublishAvailability();
  }catch(error){
    catalogueFallback=true;
    catalogueBaseSha='';
    if(!localStorage.getItem('ve-admin-draft')){
      products=[...fallbackProducts];
      catalogueFallback=true;
      catalogueBaseSha='';
      $('connectionStatus').textContent='Read-only fallback';
      $('connectionStatus').className='status-pill offline';
      render();
    }else{
      $('connectionStatus').textContent='Draft could not be verified';
      $('connectionStatus').className='status-pill offline';
    }
    updatePublishAvailability();
    toast(error.message||'Catalogue could not be verified. Publishing is disabled.');
  }
}
loadCatalogue();
