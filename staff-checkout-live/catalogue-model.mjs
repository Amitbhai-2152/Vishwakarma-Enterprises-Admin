// One validated public setting; no customer-supplied policy.
const STORE_DEFAULTS=Object.freeze({schemaVersion:2,mrpMode:'inquire',orders:true,delivery:true,pickup:true,offers:true,install:true,tracking:true,announcement:false,announcementText:'',maxQuantity:9999,minDelivery:0});
function validateStoreControls(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!['inquire','disable','hide'].includes(raw.mrpMode))throw Error('Catalogue controls invalid');
  if(raw.schemaVersion===1&&Object.keys(raw).length===2)return {...STORE_DEFAULTS,mrpMode:raw.mrpMode};
  const keys=Object.keys(STORE_DEFAULTS);
  if(raw.schemaVersion!==2||Object.keys(raw).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(raw,k))||
    !['orders','delivery','pickup','offers','install','tracking','announcement'].every(k=>typeof raw[k]==='boolean')||
    raw.orders&&!raw.delivery&&!raw.pickup||!Number.isInteger(raw.maxQuantity)||raw.maxQuantity<1||raw.maxQuantity>9999||
    !Number.isInteger(raw.minDelivery)||raw.minDelivery<0||raw.minDelivery>1000000||
    typeof raw.announcementText!=='string'||raw.announcementText.length>180||/[\x00-\x1f\x7f]/.test(raw.announcementText)||raw.announcement&&!raw.announcementText.trim())throw Error('Catalogue controls invalid');
  return {...raw};
}
function validateCatalogueControls(raw){return validateStoreControls(raw).mrpMode;}
// Amount is verified net item amount in integer paise, excluding delivery.
function storeOrderIssue(c,items,method,net){
  if(!c||!c.orders)return 'ORDER_UNAVAILABLE';
  if(items.some(r=>r.quantity>c.maxQuantity))return 'QUANTITY_LIMIT';
  if(method!==null){
    if(method==='pickup'&&!c.pickup||method==='delivery'&&!c.delivery||!['pickup','delivery'].includes(method))return 'FULFILMENT_UNAVAILABLE';
    if(method==='delivery'&&c.minDelivery>0&&(!Number.isSafeInteger(net)||net<c.minDelivery*100))return 'DELIVERY_MINIMUM';
  }
  return '';
}
function validCatalogueMrp(value){
  if(typeof value!=='number'&&!(typeof value==='string'&&value.trim()))return 0;
  const n=Number(value),paise=Math.round(n*100);
  return Number.isFinite(n)&&n>0&&Number.isSafeInteger(paise)&&paise>0?n:0;
}
function applyCatalogueControls(products,mode){
  // Preserve original variant positions for duplicate size names and existing carts.
  return products.map(p=>({...p,mrpMode:mode})).filter(p=>mode!=='hide'||(p.sizes.length?p.sizes.some(s=>s.mrp>0):p.mrp>0));
}
const CATALOGUE_URL="https://raw.githubusercontent.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/main/data/products.json";
const DEFAULT_IMAGE="images/product-placeholder.svg";
const CATALOGUE_TTL=30000;
const VALID_UNITS=new Set(["piece","meter","kg","litre","box"]);
let catalogueCache=null;
let catalogueCacheTime=0;
let catalogueRequest=null;
function localizedValue(value,fallback=""){if(value&&typeof value==="object"&&!Array.isArray(value))return{hi:value.hi||value.en||fallback,en:value.en||value.hi||fallback};return{hi:fallback||value||"",en:value||fallback||""}}
function normalizeSizes(data){const raw=Array.isArray(data.sizes)?data.sizes:[];return raw.map(size=>size&&typeof size==="object"?{name:String(size.name??size.size??"").trim(),mrp:validCatalogueMrp(size.mrp)}:{name:String(size||"").trim(),mrp:validCatalogueMrp(data.mrp)}).filter(size=>size.name)}
function normalizeProduct(id,data){
  const legacy=Array.isArray(data.gallery)&&data.gallery.length?data.gallery:Array.isArray(data.images)&&data.images.length?data.images:[];
  const sourceImage=typeof data.image==="string"&&data.image.trim()?data.image.trim():typeof legacy[0]==="string"?legacy[0].trim():"";
  const image=sourceImage||DEFAULT_IMAGE;
  const sizes=normalizeSizes(data);
  const unit=VALID_UNITS.has(data.unit)?data.unit:"piece";
  const availability=["confirm","available","on_order","unavailable"].includes(data.availability)?data.availability:"confirm";
  const rawFamilyId=typeof data.familyId==="string"?data.familyId.trim().toUpperCase():"";
  const familyId=/^F\d{3,}$/.test(rawFamilyId)?rawFamilyId:"";
  const sourceSpecs=data.specifications&&typeof data.specifications==="object"&&!Array.isArray(data.specifications)?data.specifications:{};
  const specifications={...sourceSpecs,hi:sourceSpecs.hi&&typeof sourceSpecs.hi==="object"&&!Array.isArray(sourceSpecs.hi)?sourceSpecs.hi:{},en:sourceSpecs.en&&typeof sourceSpecs.en==="object"&&!Array.isArray(sourceSpecs.en)?sourceSpecs.en:{}};
  return{...data,id:String(data.id||id).trim(),familyId,image,gallery:[image],name:data.name||localizedValue(data.nameEn,data.nameHi),description:data.description||localizedValue(data.descriptionEn,data.descriptionHi),features:data.features||{hi:[],en:[]},specifications,sizes,mrp:validCatalogueMrp(data.mrp),unit,availability,featured:Boolean(data.featured),status:data.status==="hidden"?"hidden":"active"};
}

export {validateStoreControls,normalizeProduct,applyCatalogueControls,storeOrderIssue};
