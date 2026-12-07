const $ = id => document.getElementById(id);
let products=[];
let editingId=null;
let editorImage='';
let editorImageKey='';
let editorSession=0;
let imageProcessing=false;
let catalogueBaseSha='';
let catalogueFallback=false;
let lastIssuedProductNumber=0;
let productIdCounterVerified=false;
$('publishBtn').disabled=true;
const fallbackImage='images/product-placeholder.svg';
const fallbackProducts=[];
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
function productImage(p){const legacy=Array.isArray(p?.gallery)&&p.gallery.length?p.gallery:Array.isArray(p?.images)&&p.images.length?p.images:[];return typeof p?.image==='string'&&p.image.trim()?p.image:legacy.find(value=>typeof value==='string'&&value.trim())||''}
function createImageKey(){if(!window.crypto?.getRandomValues)throw new Error('Secure image IDs are unavailable in this browser. Please use an updated browser.');const bytes=new Uint8Array(16);window.crypto.getRandomValues(bytes);return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('')}
function getEditorImage(){return editorImage}
function getEditorImageKey(){return editorImageKey}
function isImageProcessing(){return imageProcessing}
function renderEditorImage(){const preview=$('imagePreview'),hint=$('imageHint'),remove=$('removeImageBtn');preview.src=editorImage;preview.hidden=!editorImage;remove.hidden=!editorImage;hint.textContent=editorImage?'One image selected. Choose another image to replace it, or remove it. Changes are saved when you click Save Product.':'No product image selected. Choose one image.'}
function discardEditorState(){editorSession++;imageProcessing=false;$('saveBtn').disabled=false;$('imageInput').disabled=false;editorImage='';editorImageKey='';$('imageInput').value='';renderEditorImage();}
function discardEditor(){discardEditorState();editingId=null;window.veDuplicateSourceId='';window.veDuplicateAutoFamilyId='';if($('productDialog').open)$('productDialog').close()}
function render(){const q=$('searchInput').value.trim().toLowerCase(),cat=$('categoryFilter').value,pop=$('popularOnly').checked;const list=products.filter(p=>{const t=[p.id,p.brand,p.familyId,p.category,p.name?.hi,p.name?.en,p.description?.hi,p.description?.en,String(p.mrp||''),unitLabel(p.unit),(p.features?.hi||[]).join(' '),(p.features?.en||[]).join(' ')].join(' ').toLowerCase();return(!q||t.includes(q))&&(cat==='all'||p.category===cat)&&(!pop||p.featured)});$('productsGrid').innerHTML=list.map(p=>`<article class="product-item"><img src="${esc(productImage(p)||fallbackImage)}" alt="${esc(p.name?.en||'Product')}" onerror="this.onerror=null;this.src='${fallbackImage}'"><div class="product-body"><div class="product-meta"><span>${esc(p.category||'—')}</span>${p.featured?'<span class="badge">Popular</span>':''}${p.familyId?`<span class="family-badge">Family ${esc(p.familyId)}</span>`:''}</div><h3>${esc(p.name?.en||p.name?.hi||p.id)}</h3><p>${esc(p.description?.en||p.description?.hi||'')}</p>${formatMrp(p.mrp)?`<div class="product-mrp">MRP / ${esc(unitLabel(p.unit))} <strong>${formatMrp(p.mrp)}</strong></div>`:''}<div class="item-actions"><button class="edit" data-edit="${esc(p.id)}">Edit</button><button class="duplicate" data-duplicate="${esc(p.id)}" aria-label="Duplicate ${esc(p.name?.en||p.id)}" title="Create a new product from this one">Duplicate</button><button data-delete="${esc(p.id)}">Delete</button></div></div></article>`).join('');$('emptyState').hidden=list.length!==0;stats()}
function lines(v){return Array.isArray(v)?v.join('\n'):String(v||'')}
function parseLines(v){return String(v||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}
function maxProductNumber(items=products){return items.reduce((max,p)=>{const match=String(p?.id||'').trim().match(/^P(\d+)$/i);if(!match)return max;const number=Number(match[1]);if(!Number.isSafeInteger(number)||number<0)throw new Error('A product ID is outside the supported P-series number range. Correct that ID before generating new products.');return Math.max(max,number)},0)}
function nextProductId(){if(!productIdCounterVerified)throw new Error('Product IDs are not verified yet. Refresh the live catalogue before adding a product.');const used=new Set(products.map(p=>String(p?.id||'').trim().toUpperCase()));let candidate=lastIssuedProductNumber+1;if(!Number.isSafeInteger(candidate))throw new Error('No safe product ID is available.');while(used.has('P'+String(candidate).padStart(3,'0'))){candidate++;if(!Number.isSafeInteger(candidate))throw new Error('No safe product ID is available.')}return 'P'+String(candidate).padStart(3,'0')}
function normalizeFamilyId(value){
  const raw=String(value??'').trim().toUpperCase();
  if(!raw)return '';
  const match=raw.match(/^F(\d{1,16})$/);
  if(!match)throw new Error('Family ID must use the format F001, F002, and so on.');
  const number=Number(match[1]);
  if(!Number.isSafeInteger(number)||number<1)throw new Error('Family ID must contain a valid positive number.');
  return 'F'+String(number).padStart(3,'0');
}
function familyValidationMessage(product,familyId,excludeId=''){
  if(!familyId)return '';
  const members=products.filter(item=>{
    if(String(item?.id||'')===String(excludeId||''))return false;
    try{return normalizeFamilyId(item?.familyId)===familyId}catch{return false}
  });
  if(!members.length)return '';
  const name=String(product?.name?.en||'').trim().toLowerCase();
  const category=String(product?.category||'').trim();
  if(members.some(item=>String(item?.name?.en||'').trim().toLowerCase()!==name||String(item?.category||'').trim()!==category)){
    return 'Products sharing a Family ID must have the same English product name and category. Use a new Family ID for a different product.';
  }
  return '';
}
function refreshFamilyIdOptions(){
  const list=$('familyIdOptions');
  if(!list)return;
  const groups=new Map();
  products.forEach(item=>{
    let familyId='';
    try{familyId=normalizeFamilyId(item?.familyId)}catch{return}
    if(!familyId)return;
    if(!groups.has(familyId))groups.set(familyId,{name:String(item?.name?.en||item?.name?.hi||'Product'),brands:new Set()});
    const brand=String(item?.brand||'').trim();
    if(brand)groups.get(familyId).brands.add(brand);
  });
  list.innerHTML=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true})).map(([id,info])=>{
    const label=info.name+(info.brands.size?' — '+[...info.brands].join(', '):'');
    return '<option value="'+esc(id)+'" label="'+esc(label)+'"></option>';
  }).join('');
}
function nextFamilyId(){
  let max=0;
  for(const item of products){
    const match=String(item?.familyId||'').trim().match(/^F(\d{1,16})$/i);
    if(!match)continue;
    const number=Number(match[1]);
    if(Number.isSafeInteger(number))max=Math.max(max,number);
  }
  if(max>=Number.MAX_SAFE_INTEGER)throw new Error('No safe Family ID is available.');
  return 'F'+String(max+1).padStart(3,'0');
}
function prepareProductDuplicate(source){
  if(!source||typeof source!=='object'||Array.isArray(source))throw new Error('Choose a valid product to duplicate.');
  const copy=JSON.parse(JSON.stringify(source));
  const sourceId=String(copy.id||'').trim();
  if(!sourceId)throw new Error('This product has no valid Product ID.');
  const existingFamilyId=normalizeFamilyId(copy.familyId);
  const familyId=existingFamilyId||nextFamilyId();
  delete copy.id;
  copy.brand='';
  copy.familyId=familyId;
  copy.featured=false;
  copy._veDuplicateSourceId=sourceId;
  copy._veAutoFamilyId=existingFamilyId?'':familyId;
  return copy;
}
function openEditor(p=null){editorSession++;imageProcessing=false;$('saveBtn').disabled=false;$('imageInput').disabled=false;editingId=p?.id||null;const isDuplicate=Boolean(p?._veDuplicateSourceId);window.veDuplicateSourceId=isDuplicate?String(p._veDuplicateSourceId):'';window.veDuplicateAutoFamilyId=isDuplicate?String(p?._veAutoFamilyId||''):'';$('dialogTitle').textContent=editingId?'Edit Product':isDuplicate?'Duplicate Product':'Add Product';const idField=$('productId');try{idField.value=p?.id||nextProductId()}catch(error){window.veDuplicateSourceId='';window.veDuplicateAutoFamilyId='';toast(error.message||'Could not reserve a product ID.');return}idField.readOnly=true;idField.setAttribute('aria-readonly','true');idField.title='Product ID is automatic and cannot be changed.';$('brand').value=p?.brand||'';$('familyId').value=p?.familyId||'';refreshFamilyIdOptions();$('nameHi').value=p?.name?.hi||'';$('nameEn').value=p?.name?.en||'';$('category').value=p?.category||'plumbing';$('sizes').value=Array.isArray(p?.sizes)?p.sizes.map(s=>typeof s==='object'?s.name||s.size||'':s).join(', '):p?.sizes||'';$('mrp').value=p?.mrp??'';$('unit').value=['piece','meter','kg','litre','box'].includes(p?.unit)?p.unit:'piece';$('descriptionHi').value=p?.description?.hi||'';$('descriptionEn').value=p?.description?.en||'';$('featuresHi').value=lines(p?.features?.hi);$('featuresEn').value=lines(p?.features?.en);$('featured').checked=!!p?.featured;$('productAvailability').value=['confirm','available','on_order','unavailable'].includes(p?.availability)?p.availability:'confirm';window.veLoadProductSpecifications?.(p);editorImage=productImage(p);editorImageKey=typeof p?.imageKey==='string'?p.imageKey:(Array.isArray(p?.galleryKeys)&&typeof p.galleryKeys[0]==='string'?p.galleryKeys[0]:'');$('imageInput').value='';renderEditorImage();$('productDialog').showModal();if(isDuplicate)$('brand').focus()}
$('newFamilyIdBtn')?.addEventListener('click',()=>{
  try{$('familyId').value=nextFamilyId();$('familyId').focus()}
  catch(error){toast(error.message||'Could not create a Family ID.')}
});
function imageData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const max=1400,scale=Math.min(1,max/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const context=canvas.getContext('2d');if(!context){reject(new Error('Image processing is unavailable.'));return}context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);try{resolve(canvas.toDataURL('image/jpeg',.82))}catch(error){reject(new Error('This image could not be safely converted. Choose a JPG, PNG or WebP image.'))}};image.onerror=()=>reject(new Error('This image could not be opened.'));image.src=reader.result};reader.onerror=()=>reject(new Error('This image could not be read.'));reader.readAsDataURL(file)})}
$('imageInput').addEventListener('change',async e=>{const input=e.target,file=input.files?.[0];if(!file)return;const session=editorSession,productId=editingId;if(!file.type.startsWith('image/')||file.size>12*1024*1024){toast('Choose one image file smaller than 12 MB.');input.value='';return}imageProcessing=true;$('saveBtn').disabled=true;input.disabled=true;try{const prepared=await imageData(file);if(session!==editorSession||productId!==editingId||!$('productDialog').open)return;const key=createImageKey();if(session!==editorSession||productId!==editingId||!$('productDialog').open)return;editorImage=prepared;editorImageKey=key;renderEditorImage();toast('Image prepared. Save Product to keep the replacement.')}catch(error){if(session===editorSession)toast(error.message||'Could not prepare the selected image. The previous image is unchanged.')}finally{if(session===editorSession){imageProcessing=false;input.disabled=false;$('saveBtn').disabled=false;input.value=''}}});
$('removeImageBtn').addEventListener('click',()=>{editorImage='';editorImageKey='';renderEditorImage()});
$('newProductBtn').onclick=()=>openEditor();$('closeDialog').onclick=discardEditor;$('cancelBtn').onclick=discardEditor;$('productDialog').addEventListener('cancel',()=>{discardEditorState();editingId=null});$('productDialog').addEventListener('close',()=>{discardEditorState();editingId=null;window.veDuplicateSourceId='';window.veDuplicateAutoFamilyId=''});
$('productsGrid').addEventListener('click',e=>{const du=e.target.closest('[data-duplicate]');if(du){const source=products.find(x=>x.id===du.dataset.duplicate);if(!source)return;try{const duplicate=prepareProductDuplicate(source);openEditor(duplicate);if($('productDialog').open)toast(duplicate._veAutoFamilyId?'Copy ready. A new Family ID will link this copy with the original when saved. Enter the new brand.':'Copy ready. Existing Family ID retained. Enter the new brand.')}catch(error){toast(error.message||'Could not duplicate this product.')}return}const ed=e.target.closest('[data-edit]'),dl=e.target.closest('[data-delete]');if(ed){const p=products.find(x=>x.id===ed.dataset.edit);if(p)openEditor(p)}if(dl){const id=dl.dataset.delete;if(!confirm(`Delete ${id} from the catalogue draft?`))return;const previousProducts=products;products=products.filter(x=>x.id!==id);if(!saveDraft()){products=previousProducts;return}render();toast('Removed from the current draft. Publish to make it live.')}});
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
  if(!Array.isArray(items)||items.length===0||items.length>2000)return {error:'Backup must contain between 1 and 2,000 products.',products:[]};
  const ids=new Set(),normalized=[];
  for(const product of items){
    if(!product||typeof product!=='object'||Array.isArray(product))return {error:'Backup contains an invalid product record.',products:[]};
    const id=String(product.id||'').trim();
    if(!/^[A-Za-z0-9_-]{1,50}$/.test(id)||ids.has(id))return {error:'Backup contains a missing or duplicate product ID.',products:[]};
    ids.add(id);
    const numericId=id.match(/^P(\d+)$/i);
    if(numericId&&!Number.isSafeInteger(Number(numericId[1])))return {error:'A product ID is outside the supported P-series number range.',products:[]};
    if(!product.name||typeof product.name!=='object'||Array.isArray(product.name)||typeof product.name.hi!=='string'||!product.name.hi.trim()||typeof product.name.en!=='string'||!product.name.en.trim())return {error:'Every product must have both Hindi and English names.',products:[]};
    const imageCandidates=[];
    if(product.image!==undefined&&product.image!==null&&product.image!==''){
      if(typeof product.image!=='string')return {error:'A product contains an invalid image.',products:[]};
      if(product.image.trim())imageCandidates.push(product.image.trim());
    }
    for(const field of ['gallery','images']){
      if(product[field]!==undefined&&!Array.isArray(product[field]))return {error:'A product contains an invalid legacy image field.',products:[]};
      const legacy=Array.isArray(product[field])?product[field]:[];
      if(legacy.length>1)return {error:'A product contains more than one image. Keep at most one image per product.',products:[]};
      if(legacy.length===1){
        if(typeof legacy[0]!=='string'||!legacy[0].trim())return {error:'A product contains an invalid image.',products:[]};
        imageCandidates.push(legacy[0].trim());
      }
    }
    const uniqueImages=[...new Set(imageCandidates)];
    if(uniqueImages.length>1)return {error:'A product contains conflicting image values.',products:[]};
    const image=uniqueImages[0]||'';
    const availability=product.availability??'confirm';
    if(!['confirm','available','on_order','unavailable'].includes(availability))return {error:'A product contains an invalid availability status.',products:[]};
    const sourceSpecs=product.specifications===undefined?{hi:{},en:{}}:product.specifications;
    if(!sourceSpecs||typeof sourceSpecs!=='object'||Array.isArray(sourceSpecs))return {error:'A product contains invalid technical specifications.',products:[]};
    const specifications={...sourceSpecs};
    for(const language of ['hi','en']){
      const values=sourceSpecs[language]??{};
      if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length>40)return {error:'A product contains invalid technical specifications.',products:[]};
      for(const [label,value] of Object.entries(values))if(!label.trim()||label.length>80||typeof value!=='string'||!value.trim()||value.length>200)return {error:'A product contains an invalid technical specification.',products:[]};
      specifications[language]=values;
    }
    if(sourceSpecs.rows!==undefined){
      if(!Array.isArray(sourceSpecs.rows)||sourceSpecs.rows.length>40)return {error:'A product contains invalid technical specification rows.',products:[]};
      for(const row of sourceSpecs.rows){
        if(!row||typeof row!=='object'||Array.isArray(row))return {error:'A product contains an invalid technical specification row.',products:[]};
        for(const language of ['hi','en']){
          const entry=row[language]||{},label=String(entry.label??''),value=String(entry.value??'');
          if(label.length>80||value.length>200||Boolean(label.trim())!==Boolean(value.trim()))return {error:'A product contains an invalid technical specification row.',products:[]};
        }
      }
    }
    if(image){
      if(image.length>8*1024*1024)return {error:'A product contains an invalid or oversized image.',products:[]};
      if(/^data:/i.test(image)){
        if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/i.test(image))return {error:'A product contains an invalid image. Only prepared JPEG images are supported.',products:[]};
      }else{
        try{
          const parsed=new URL(image);
          if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password||image.length>2048)return {error:'A product contains an invalid image URL.',products:[]};
        }catch{return {error:'A product contains an invalid image URL.',products:[]};}
      }
    }
    if(product.galleryKeys!==undefined&&!Array.isArray(product.galleryKeys))return {error:'A product contains invalid image reference data.',products:[]};
    const legacyKeys=Array.isArray(product.galleryKeys)?product.galleryKeys:[];
    if(legacyKeys.length>1)return {error:'A product contains more than one image reference.',products:[]};
    const suppliedKey=product.imageKey||legacyKeys[0]||'';
    if(typeof suppliedKey!=='string'||(suppliedKey&&!/^[a-f0-9]{32}$/i.test(suppliedKey)))return {error:'A product contains an invalid image reference.',products:[]};
    if(suppliedKey&&!image)return {error:'A product has an image reference but no image.',products:[]};
    if(product.imageKey&&legacyKeys[0]&&product.imageKey!==legacyKeys[0])return {error:'A product contains conflicting image references.',products:[]};
    const clean={...product,image,imageKey:image?suppliedKey:'',availability,specifications};
    delete clean.gallery;
    delete clean.galleryKeys;
    delete clean.images;
    normalized.push(clean);
  }
  const familyGroups=new Map();
  for(const product of normalized){
    let familyId='';
    try{familyId=normalizeFamilyId(product.familyId)}catch{return {error:'Backup contains an invalid Family ID. Use IDs such as F001 or leave the field blank.',products:[]}}
    if(!familyId){delete product.familyId;continue}
    product.familyId=familyId;
    const prior=familyGroups.get(familyId);
    const signature={name:String(product.name?.en||'').trim().toLowerCase(),category:String(product.category||'').trim()};
    if(prior&&(prior.name!==signature.name||prior.category!==signature.category))return {error:'Backup contains products grouped under one Family ID with different English names or categories.',products:[]};
    familyGroups.set(familyId,signature);
  }
  return {error:'',products:normalized};
}
$('importBackupBtn').onclick=()=>$('importBackupInput').click();
$('importBackupInput').addEventListener('change',async event=>{
  const file=event.target.files?.[0];
  if(!file)return;
  try{
    if(file.size>8*1024*1024)throw new Error('Backup file is too large. Choose a file smaller than 8 MB.');
    const backup=JSON.parse(await file.text());
    if(backup?.schemaVersion!==1)throw new Error('Unsupported backup format. Use a backup downloaded from this admin panel.');
    const validation=validateBackupProducts(backup.products);
    if(validation.error)throw new Error(validation.error);
    if(!confirm('Restore '+validation.products.length+' products from this backup? The current unsaved draft will be replaced.'))return;
    const previousProducts=products,previousSha=catalogueBaseSha,previousFallback=catalogueFallback;
    products=validation.products;
    catalogueBaseSha=/^[a-f0-9]{40}$/i.test(String(backup.baseSha||''))?backup.baseSha:'';
    catalogueFallback=false;
    if(!saveDraft()){
      products=previousProducts;catalogueBaseSha=previousSha;catalogueFallback=previousFallback;
      return;
    }
    render();
    updatePublishAvailability();
    toast(catalogueBaseSha?'Backup restored as a draft. Publishing will verify that its source version is still current.':'Backup restored as a draft, but it has no valid source version. Download a backup, refresh the live catalogue, and reconcile before publishing.');
  }catch(error){
    toast(error.message||'Could not restore this backup. Your current draft was not changed.');
  }finally{
    event.target.value='';
  }
});
$('productForm').addEventListener('submit',e=>{e.preventDefault();if(imageProcessing){toast('Please wait until image preparation finishes before saving this product.');return}const previous=products.find(p=>p.id===editingId);let familyId='';try{familyId=normalizeFamilyId($('familyId').value)}catch(error){toast(error.message||'Invalid Family ID.');$('familyId').focus();return}const rawMrp=$('mrp').value.trim();const mrp=rawMrp===''?0:Number(rawMrp);if(rawMrp!==''&&(!Number.isFinite(mrp)||mrp<0)){toast('Please enter a valid MRP.');$('mrp').focus();return}const product={...(previous||{}),id:editingId||$('productId').value.trim()||nextProductId(),familyId:familyId||undefined,brand:$('brand').value.trim(),category:$('category').value,name:{hi:$('nameHi').value.trim(),en:$('nameEn').value.trim()},description:{hi:$('descriptionHi').value.trim(),en:$('descriptionEn').value.trim()},features:{hi:parseLines($('featuresHi').value),en:parseLines($('featuresEn').value)},specifications:previous?.specifications||{hi:{},en:{}},sizes:$('sizes').value.split(',').map(x=>x.trim()).filter(Boolean),mrp,unit:['piece','meter','kg','litre','box'].includes($('unit').value)?$('unit').value:'piece',image:getEditorImage(),imageKey:getEditorImage()?getEditorImageKey(): '',featured:$('featured').checked};delete product.gallery;delete product.galleryKeys;delete product.images;if(!product.name.hi||!product.name.en){toast('Please fill both names.');return}if(products.some(p=>p.id===product.id&&p.id!==editingId)){toast('That Product ID already exists.');return}const familyError=familyValidationMessage(product,familyId,product.id);if(familyError){toast(familyError);$('familyId').focus();return}const previousProducts=products;products=editingId?products.map(p=>p.id===editingId?product:p):[product,...products];if(!saveDraft()){products=previousProducts;return}render();$('productDialog').close();toast('Draft saved. Click Publish to update the public catalogue.')});
function saveDraft(){let previousDraft=null,previousSha=null;try{previousDraft=localStorage.getItem('ve-admin-draft');previousSha=localStorage.getItem('ve-admin-base-sha');localStorage.setItem('ve-admin-draft',JSON.stringify(products));if(/^[a-f0-9]{40}$/i.test(String(catalogueBaseSha||'')))localStorage.setItem('ve-admin-base-sha',catalogueBaseSha);else localStorage.removeItem('ve-admin-base-sha');return true}catch(error){try{if(previousDraft===null)localStorage.removeItem('ve-admin-draft');else localStorage.setItem('ve-admin-draft',previousDraft);if(previousSha===null)localStorage.removeItem('ve-admin-base-sha');else localStorage.setItem('ve-admin-base-sha',previousSha)}catch{}toast('The browser could not save this draft because its local storage is full or unavailable. Your existing saved draft was preserved. Remove the selected image or download a backup, then try again.');return false}}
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
      for(const legacy of [product.gallery,product.images]){
        if(Array.isArray(legacy)&&legacy.length>1)throw new Error(`Product ${product.id} has multiple legacy images. Keep one image in the product editor before publishing.`);
      }
      const source=String(product.image||'');
      let imageKey=typeof product.imageKey==='string'?product.imageKey:'';
      if(source.startsWith('data:')){
        const match=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(source);
        if(!match)throw new Error(`The image for ${product.id} is not in the supported JPEG format. Re-select it.`);
        if(!/^[a-f0-9]{32}$/i.test(imageKey))imageKey=createImageKey();
        const imageUrl=`https://raw.githubusercontent.com/${window.ADMIN_CONFIG.repoOwner}/${window.ADMIN_CONFIG.repoName}/main/images/products/${product.id}/${imageKey}.jpg`;
        const base64=match[1];
        if(base64.length>2*1024*1024)throw new Error(`The image for product ${product.id} is too large after resizing. Choose a smaller photo.`);
        totalImageBytes+=base64.length;
        images.push({productId:product.id,imageKey,base64});
        product.image=imageUrl;
      }
      product.imageKey=product.image?imageKey:'';
      delete product.gallery;
      delete product.galleryKeys;
      delete product.images;
    }
    if(images.length>8)throw new Error('A maximum of 8 product images can be uploaded in one publish. Publish this draft in smaller batches.');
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
    if(Number.isSafeInteger(result.lastIssuedProductNumber))lastIssuedProductNumber=Math.max(lastIssuedProductNumber,result.lastIssuedProductNumber);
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
async function loadProductIdCounter(){
  productIdCounterVerified=false;
  const apiBase='https://api.github.com/repos/'+window.ADMIN_CONFIG.repoOwner+'/'+window.ADMIN_CONFIG.repoName+'/contents/';
  const path=window.ADMIN_CONFIG.dataPath.split('/').map(encodeURIComponent).join('/');
  const liveResponse=await fetch(apiBase+path+'?ref=main',{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});
  if(!liveResponse.ok)throw new Error('Could not verify the current catalogue before generating a product ID.');
  const liveFile=await liveResponse.json();
  const liveDecoded=atob(String(liveFile.content||'').replace(/\s/g,''));
  const liveProducts=JSON.parse(new TextDecoder().decode(Uint8Array.from(liveDecoded,ch=>ch.charCodeAt(0))));
  if(!Array.isArray(liveProducts))throw new Error('The live catalogue is invalid; new product IDs are disabled.');
  const counterResponse=await fetch(apiBase+'data/product-id-counter.json?ref=main',{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});
  let remoteLastIssued=maxProductNumber(liveProducts);
  if(counterResponse.status!==404){
    if(!counterResponse.ok)throw new Error('Could not read the permanent product ID registry. New product IDs are disabled until it can be verified.');
    const counterFile=await counterResponse.json();
    const decoded=atob(String(counterFile.content||'').replace(/\s/g,''));
    const counter=JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded,ch=>ch.charCodeAt(0))));
    if(counter?.schemaVersion!==1||!Number.isSafeInteger(counter.lastIssuedProductNumber)||counter.lastIssuedProductNumber<0)throw new Error('The permanent product ID registry is invalid. New product IDs are disabled.');
    remoteLastIssued=Math.max(remoteLastIssued,counter.lastIssuedProductNumber);
  }
  lastIssuedProductNumber=remoteLastIssued;
  productIdCounterVerified=true;
}
async function loadCatalogue(){
  catalogueFallback=false;
  try{
    let draft='';
    try{draft=localStorage.getItem('ve-admin-draft')||''}catch(storageError){}
    if(draft){
      const saved=JSON.parse(draft);
      if(!Array.isArray(saved))throw new Error('The saved draft format is invalid. The original draft has been preserved.');
      products=saved;
      try{catalogueBaseSha=localStorage.getItem('ve-admin-base-sha')||''}catch(storageError){catalogueBaseSha=''}
      try{await loadProductIdCounter()}catch(counterError){productIdCounterVerified=false;toast(counterError.message||'Product ID generation is temporarily disabled.')}
      const verified=/^[a-f0-9]{40}$/i.test(catalogueBaseSha);
      $('connectionStatus').textContent=verified?'Draft ready':'Old draft — publishing disabled';
      $('connectionStatus').className=verified?'status-pill online':'status-pill offline';
      render();
      updatePublishAvailability();
      if(!verified)toast('This draft is preserved, but cannot be published until it has a verified source catalogue version.');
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
    try{await loadProductIdCounter()}catch(counterError){productIdCounterVerified=false;toast(counterError.message||'Product ID generation is temporarily disabled.')}
    catalogueBaseSha=metadata.sha;
    try{localStorage.setItem('ve-admin-base-sha',catalogueBaseSha)}catch(storageError){toast('The live catalogue loaded, but this browser could not save its version marker. Publishing is disabled until storage is available.');catalogueBaseSha=''}
    let connected=false;
    try{connected=sessionStorage.getItem('ve-github-connected')==='true'}catch(storageError){}
    $('connectionStatus').textContent=connected?'Connected':'Connect GitHub to publish';
    $('connectionStatus').className='status-pill online';
    render();
    updatePublishAvailability();
  }catch(error){
    catalogueFallback=true;
    catalogueBaseSha='';
    let hasSavedDraft=false;
    try{hasSavedDraft=!!localStorage.getItem('ve-admin-draft')}catch(storageError){}
    if(!hasSavedDraft){
      products=[];
      productIdCounterVerified=false;
      $('connectionStatus').textContent='Catalogue unavailable — read only';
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

function bindMobileNavigation(){
  const toggle=$('mobileMenuToggle');
  const actions=$('topActions');
  if(!toggle||!actions)return;
  const setOpen=open=>{
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Close navigation menu':'Open navigation menu');
    actions.classList.toggle('is-open',open);
  };
  toggle.addEventListener('click',()=>setOpen(toggle.getAttribute('aria-expanded')!=='true'));
  document.addEventListener('click',event=>{
    if(toggle.getAttribute('aria-expanded')==='true'&&!actions.contains(event.target)&&!toggle.contains(event.target))setOpen(false);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')setOpen(false);
  });
  actions.querySelectorAll('a,button').forEach(control=>{
    if(control.id!=='logoutBtn')control.addEventListener('click',()=>setOpen(false));
  });
}
bindMobileNavigation();
