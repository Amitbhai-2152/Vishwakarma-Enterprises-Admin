const $ = id => document.getElementById(id);
let products=[];
let editingId=null;
let editorGallery=[];
let editorGalleryKeys=[];
let editorSession=0;
let imageProcessing=false;
const MAX_GALLERY_IMAGES=8;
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
function primaryImage(p){const gallery=Array.isArray(p?.gallery)&&p.gallery.length?p.gallery:Array.isArray(p?.images)&&p.images.length?p.images:p?.image?[p.image]:[];return gallery.find(value=>typeof value==='string'&&value.trim())||''}
function productGallery(p){const gallery=Array.isArray(p?.gallery)&&p.gallery.length?p.gallery:Array.isArray(p?.images)&&p.images.length?p.images:p?.image?[p.image]:[];return gallery.filter(value=>typeof value==='string'&&value.trim())}
function createImageKey(){if(!window.crypto?.getRandomValues)throw new Error('Secure image IDs are unavailable in this browser. Please use an updated browser.');const bytes=new Uint8Array(16);window.crypto.getRandomValues(bytes);return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('')}
function getEditorGallery(){return editorGallery.slice()}
function getEditorGalleryKeys(){return editorGalleryKeys.slice()}
function isImageProcessing(){return imageProcessing}
function renderEditorGallery(){const preview=$('imagePreview'),hint=$('imageHint'),list=$('imageGalleryPreview');const cover=editorGallery[0]||'';preview.src=cover;preview.hidden=!cover;list.innerHTML=editorGallery.map((src,index)=>`<div class="image-preview-card"><img src="${esc(src)}" alt="Product image ${index+1}"><div class="image-preview-meta"><strong>${index===0?'Cover image':'Image '+(index+1)}</strong><div class="image-preview-actions">${index>0?`<button type="button" class="mini-btn" data-image-primary="${index}">Make cover</button>`:''}<button type="button" class="mini-btn image-remove-btn" data-image-remove="${index}">Remove</button></div></div></div>`).join('');hint.textContent=editorGallery.length?`${editorGallery.length} image${editorGallery.length===1?'':'s'} selected. Changes are saved to the draft when you click Save Product.`:'No product images selected. Choose one or more images.'}
function discardEditorState(){editorSession++;imageProcessing=false;$('saveBtn').disabled=false;$('imageInput').disabled=false;editorGallery=[];editorGalleryKeys=[];$('imageInput').value='';renderEditorGallery();}
function discardEditor(){discardEditorState();editingId=null;if($('productDialog').open)$('productDialog').close()}
function render(){const q=$('searchInput').value.trim().toLowerCase(),cat=$('categoryFilter').value,pop=$('popularOnly').checked;const list=products.filter(p=>{const t=[p.id,p.brand,p.category,p.name?.hi,p.name?.en,p.description?.hi,p.description?.en,String(p.mrp||''),unitLabel(p.unit),(p.features?.hi||[]).join(' '),(p.features?.en||[]).join(' ')].join(' ').toLowerCase();return(!q||t.includes(q))&&(cat==='all'||p.category===cat)&&(!pop||p.featured)});$('productsGrid').innerHTML=list.map(p=>`<article class="product-item"><img src="${esc(primaryImage(p)||fallbackImage)}" alt="${esc(p.name?.en||'Product')}" onerror="this.onerror=null;this.src='${fallbackImage}'"><div class="product-body"><div class="product-meta"><span>${esc(p.category||'—')}</span>${p.featured?'<span class="badge">Popular</span>':''}</div><h3>${esc(p.name?.en||p.name?.hi||p.id)}</h3><p>${esc(p.description?.en||p.description?.hi||'')}</p>${formatMrp(p.mrp)?`<div class="product-mrp">MRP / ${esc(unitLabel(p.unit))} <strong>${formatMrp(p.mrp)}</strong></div>`:''}<div class="item-actions"><button class="edit" data-edit="${esc(p.id)}">Edit</button><button data-delete="${esc(p.id)}">Delete</button></div></div></article>`).join('');$('emptyState').hidden=list.length!==0;stats()}
function lines(v){return Array.isArray(v)?v.join('\n'):String(v||'')}
function parseLines(v){return String(v||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}
function nextProductId(){const ids=products.map(p=>String(p.id||'').trim().toUpperCase());let max=0;ids.forEach(id=>{const match=id.match(/^P(\d+)$/);if(match)max=Math.max(max,Number(match[1])||0)});let candidate=max+1;while(ids.includes(`P${String(candidate).padStart(3,'0')}`))candidate++;return `P${String(candidate).padStart(3,'0')}`}
function openEditor(p=null){editorSession++;imageProcessing=false;$('saveBtn').disabled=false;$('imageInput').disabled=false;editingId=p?.id||null;$('dialogTitle').textContent=editingId?'Edit Product':'Add Product';const idField=$('productId');idField.value=p?.id||nextProductId();idField.readOnly=true;idField.setAttribute('aria-readonly','true');idField.title='Product ID is automatic and cannot be changed.';$('brand').value=p?.brand||'';$('nameHi').value=p?.name?.hi||'';$('nameEn').value=p?.name?.en||'';$('category').value=p?.category||'plumbing';$('sizes').value=Array.isArray(p?.sizes)?p.sizes.map(s=>typeof s==='object'?s.name||s.size||'':s).join(', '):p?.sizes||'';$('mrp').value=p?.mrp??'';$('unit').value=['piece','meter','kg','litre','box'].includes(p?.unit)?p.unit:'piece';$('descriptionHi').value=p?.description?.hi||'';$('descriptionEn').value=p?.description?.en||'';$('featuresHi').value=lines(p?.features?.hi);$('featuresEn').value=lines(p?.features?.en);$('featured').checked=!!p?.featured;editorGallery=productGallery(p);const savedKeys=Array.isArray(p?.galleryKeys)?p.galleryKeys:[];editorGalleryKeys=editorGallery.map((_,index)=>typeof savedKeys[index]==='string'?savedKeys[index]:'');$('imageInput').value='';renderEditorGallery();$('productDialog').showModal()}
function imageData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const max=1400,scale=Math.min(1,max/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const context=canvas.getContext('2d');if(!context){reject(new Error('Image processing is unavailable.'));return}context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);try{resolve(canvas.toDataURL('image/jpeg',.82))}catch(error){reject(new Error('This image could not be safely converted. Choose a JPG, PNG or WebP image.'))}};image.onerror=()=>reject(new Error('This image could not be opened.'));image.src=reader.result};reader.onerror=()=>reject(new Error('This image could not be read.'));reader.readAsDataURL(file)})}
$('imageInput').addEventListener('change',async e=>{const input=e.target,files=Array.from(input.files||[]);if(!files.length)return;const session=editorSession,productId=editingId;const available=MAX_GALLERY_IMAGES-editorGallery.length;if(files.length>available){toast(`A product can have up to ${MAX_GALLERY_IMAGES} images. Remove an image before adding more.`);input.value='';return}const invalid=files.find(file=>!file.type.startsWith('image/')||file.size>12*1024*1024);if(invalid){toast('Choose image files smaller than 12 MB each.');input.value='';return}imageProcessing=true;$('saveBtn').disabled=true;input.disabled=true;try{const prepared=[];for(const file of files){prepared.push(await imageData(file));if(session!==editorSession||productId!==editingId||!$('productDialog').open)return}const keys=prepared.map(()=>createImageKey());if(session!==editorSession||productId!==editingId||!$('productDialog').open)return;editorGallery.push(...prepared);editorGalleryKeys.push(...keys);renderEditorGallery();toast(`${prepared.length} image${prepared.length===1?'':'s'} added to this product. Save Product to keep the changes.`)}catch(error){if(session===editorSession)toast(error.message||'Could not prepare the selected images. No images were added.')}finally{if(session===editorSession){imageProcessing=false;input.disabled=false;$('saveBtn').disabled=false;input.value=''}}});
$('imageGalleryPreview').addEventListener('click',e=>{const makePrimary=e.target.closest('[data-image-primary]'),remove=e.target.closest('[data-image-remove]');if(makePrimary){const index=Number(makePrimary.dataset.imagePrimary);if(Number.isInteger(index)&&index>0&&index<editorGallery.length){const image=editorGallery.splice(index,1)[0],key=editorGalleryKeys.splice(index,1)[0];editorGallery.unshift(image);editorGalleryKeys.unshift(key);renderEditorGallery()}}if(remove){const index=Number(remove.dataset.imageRemove);if(Number.isInteger(index)&&index>=0&&index<editorGallery.length){editorGallery.splice(index,1);editorGalleryKeys.splice(index,1);renderEditorGallery()}}});
$('newProductBtn').onclick=()=>openEditor();$('closeDialog').onclick=discardEditor;$('cancelBtn').onclick=discardEditor;$('productDialog').addEventListener('cancel',()=>{discardEditorState();editingId=null});$('productDialog').addEventListener('close',()=>{discardEditorState();editingId=null});
$('productsGrid').addEventListener('click',e=>{const ed=e.target.closest('[data-edit]'),dl=e.target.closest('[data-delete]');if(ed){const p=products.find(x=>x.id===ed.dataset.edit);if(p)openEditor(p)}if(dl){const id=dl.dataset.delete;if(!confirm(`Delete ${id} from the catalogue draft?`))return;const previousProducts=products;products=products.filter(x=>x.id!==id);if(!saveDraft()){products=previousProducts;return}render();toast('Removed from the current draft. Publish to make it live.')}});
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
function validateBackupProducts(items){
  if(!Array.isArray(items)||items.length===0||items.length>2000)return 'Backup must contain between 1 and 2,000 products.';
  const ids=new Set();
  for(const product of items){
    const id=String(product?.id||'').trim();
    if(!/^[A-Za-z0-9_-]{1,50}$/.test(id)||ids.has(id))return 'Backup contains a missing or duplicate product ID.';
    ids.add(id);
    if(!product||typeof product!=='object'||Array.isArray(product)||!product.name||typeof product.name!=='object'||typeof product.name.hi!=='string'||!product.name.hi.trim()||typeof product.name.en!=='string'||!product.name.en.trim())return 'Every product must have both Hindi and English names.';
    const gallery=Array.isArray(product.gallery)&&product.gallery.length?product.gallery:Array.isArray(product.images)&&product.images.length?product.images:(product.image?[product.image]:[]);
    if(gallery.length>MAX_GALLERY_IMAGES||gallery.some(src=>typeof src!=='string'||!src.trim()||(src.startsWith('data:')?(!/^data:image\\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/i.test(src)||src.length>8*1024*1024):src.length>2048)))return 'A product contains an invalid image gallery.';
  }
  return '';
}
$('importBackupBtn').onclick=()=>$('importBackupInput').click();
$('importBackupInput').addEventListener('change',async event=>{
  const file=event.target.files?.[0];
  if(!file)return;
  try{
    if(file.size>8*1024*1024)throw new Error('Backup file is too large. Choose a file smaller than 8 MB.');
    const backup=JSON.parse(await file.text());
    if(backup?.schemaVersion!==1)throw new Error('Unsupported backup format. Use a backup downloaded from this admin panel.');
    const validationError=validateBackupProducts(backup.products);
    if(validationError)throw new Error(validationError);
    if(!confirm('Restore '+backup.products.length+' products from this backup? The current unsaved draft will be replaced.'))return;
    const previousProducts=products,previousSha=catalogueBaseSha,previousFallback=catalogueFallback;
    products=backup.products;
    catalogueBaseSha=/^[a-f0-9]{40}$/i.test(String(backup.baseSha||''))?backup.baseSha:'';
    catalogueFallback=false;
    if(!saveDraft()){
      products=previousProducts;catalogueBaseSha=previousSha;catalogueFallback=previousFallback;
      return;
    }
    render();
    updatePublishAvailability();
    toast(catalogueBaseSha?'Backup restored as a draft. Publish will still verify that its source version is current.':'Backup restored, but it has no valid source version. Refresh the live catalogue and reconcile before publishing.');
  }catch(error){
    toast(error.message||'Could not restore this backup. Your current draft was not changed.');
  }finally{
    event.target.value='';
  }
});
$('productForm').addEventListener('submit',e=>{e.preventDefault();if(imageProcessing){toast('Please wait until image preparation finishes before saving this product.');return}const previous=products.find(p=>p.id===editingId);const rawMrp=$('mrp').value.trim();const mrp=rawMrp===''?0:Number(rawMrp);if(rawMrp!==''&&(!Number.isFinite(mrp)||mrp<0)){toast('Please enter a valid MRP.');$('mrp').focus();return}const gallery=getEditorGallery(),galleryKeys=getEditorGalleryKeys();const product={...(previous||{}),id:editingId||$('productId').value.trim()||nextProductId(),brand:$('brand').value.trim(),category:$('category').value,name:{hi:$('nameHi').value.trim(),en:$('nameEn').value.trim()},description:{hi:$('descriptionHi').value.trim(),en:$('descriptionEn').value.trim()},features:{hi:parseLines($('featuresHi').value),en:parseLines($('featuresEn').value)},specifications:previous?.specifications||{hi:{},en:{}},sizes:$('sizes').value.split(',').map(x=>x.trim()).filter(Boolean),mrp,unit:['piece','meter','kg','litre','box'].includes($('unit').value)?$('unit').value:'piece',image:gallery[0]||'',gallery,galleryKeys,featured:$('featured').checked};if(Array.isArray(previous?.images))product.images=gallery.slice();if(!product.name.hi||!product.name.en){toast('Please fill both names.');return}if(products.some(p=>p.id===product.id&&p.id!==editingId)){toast('That Product ID already exists.');return}const previousProducts=products;products=editingId?products.map(p=>p.id===editingId?product:p):[product,...products];if(!saveDraft()){products=previousProducts;return}render();$('productDialog').close();toast('Draft saved. Click Publish to update the public catalogue.')});
function saveDraft(){let previousDraft=null,previousSha=null;try{previousDraft=localStorage.getItem('ve-admin-draft');previousSha=localStorage.getItem('ve-admin-base-sha');localStorage.setItem('ve-admin-draft',JSON.stringify(products));if(/^[a-f0-9]{40}$/i.test(String(catalogueBaseSha||'')))localStorage.setItem('ve-admin-base-sha',catalogueBaseSha);else localStorage.removeItem('ve-admin-base-sha');return true}catch(error){try{if(previousDraft===null)localStorage.removeItem('ve-admin-draft');else localStorage.setItem('ve-admin-draft',previousDraft);if(previousSha===null)localStorage.removeItem('ve-admin-base-sha');else localStorage.setItem('ve-admin-base-sha',previousSha)}catch{}toast('The browser could not save this draft because its local storage is full. Your existing saved draft was preserved. Remove some newly selected images or download a backup, then try again.');return false}}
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
    let totalImageBytes=0;
    for(const product of next){
      const gallery=productGallery(product);
      const existingKeys=Array.isArray(product.galleryKeys)?product.galleryKeys:[];
      const keys=gallery.map((_,index)=>typeof existingKeys[index]==='string'?existingKeys[index]:'');
      for(let index=0;index<gallery.length;index++){
        const source=gallery[index];
        if(source.startsWith('data:')){
          const match=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(source);
          if(!match)throw new Error(`An image for ${product.id} is not in the supported JPEG format. Re-select that image.`);
          if(!/^[a-f0-9]{32}$/i.test(keys[index]))keys[index]=createImageKey();
          const imageUrl=`https://raw.githubusercontent.com/${window.ADMIN_CONFIG.repoOwner}/${window.ADMIN_CONFIG.repoName}/main/images/products/${product.id}/${keys[index]}.jpg`;
          const base64=match[1];
          if(base64.length>2*1024*1024)throw new Error(`The image for product ${product.id} is too large after resizing. Choose a smaller photo.`);
          totalImageBytes+=base64.length;
          images.push({productId:product.id,imageIndex:index,imageKey:keys[index],base64});
          gallery[index]=imageUrl;
        }
      }
      product.gallery=gallery;
      product.galleryKeys=keys;
      product.image=gallery[0]||'';
      if(Array.isArray(product.images))product.images=gallery.slice();
    }
    if(images.length>8)throw new Error('A maximum of 8 new images can be uploaded in one publish. Publish this draft in smaller batches.');
    if(totalImageBytes>3*1024*1024)throw new Error('The selected images are too large to upload together. Publish fewer images at a time.');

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
    if(Number(result.uploadedImageCount)!==images.length){
      throw new Error('The server did not confirm every image upload. The catalogue was not marked as successfully published. Please refresh the catalogue status before retrying.');
    }

    products=next;
    catalogueBaseSha=result.catalogueSha||'';
    let localStateWarning=false;
    try{
      if(catalogueBaseSha)localStorage.setItem('ve-admin-base-sha',catalogueBaseSha);
      localStorage.removeItem('ve-admin-draft');
    }catch(error){
      localStateWarning=true;
    }
    try{sessionStorage.setItem('ve-github-connected','true')}catch(error){localStateWarning=true}
    $('connectionStatus').textContent=localStateWarning?'Published — reload recommended':'Connected';
    $('connectionStatus').className='status-pill online';
    render();
    const successMessage=`Published ${result.productCount} product${result.productCount===1?'':'s'} and ${images.length} image${images.length===1?'':'s'} successfully.`;
    toast(localStateWarning?successMessage+' However, browser storage could not be updated. Reload the latest catalogue before making another edit.':successMessage);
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
    if(error?.status===409){
      $('connectionStatus').textContent='Catalogue conflict';
      $('connectionStatus').className='status-pill offline';
      toast((error.message||'The catalogue changed since this draft was loaded.')+' Your draft is preserved. Download a backup before refreshing the latest catalogue.');
    }else{
      $('connectionStatus').textContent='Publish failed';
      $('connectionStatus').className='status-pill offline';
      toast(error.message||'Publish failed. Your draft has been preserved; no change was confirmed.');
    }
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
    try{localStorage.setItem('ve-admin-base-sha',catalogueBaseSha)}catch(storageError){toast('The live catalogue loaded, but this browser could not save its version marker. Publishing is disabled until storage is available.');catalogueBaseSha='';}
    let connected=false;try{connected=sessionStorage.getItem('ve-github-connected')==='true'}catch(storageError){}
    $('connectionStatus').textContent=connected?'Connected':'Connect GitHub to publish';
    $('connectionStatus').className='status-pill online';
    render();
    updatePublishAvailability();
  }catch(error){
    catalogueFallback=true;
    catalogueBaseSha='';
    let hasSavedDraft=false;try{hasSavedDraft=!!localStorage.getItem('ve-admin-draft')}catch(storageError){}
    if(!hasSavedDraft){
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
