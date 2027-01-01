// Monetary calculations and the future private register use integer paise.
// A missing/unverified MRP is null, not a zero-price product.
export function mrpPaise(value) {
  if(typeof value!=='number' || !Number.isFinite(value) || value<=0) return null;
  const paise=Math.round(value*100);
  return Number.isSafeInteger(paise) && paise>0 ? paise : null;
}

export function priceRow(row,catalogue,verified) {
  const product=verified ? catalogue.find(p=>p.id===row.id && String(p.brand||'')===row.brand) : null;
  const size=product?.sizes.filter(s=>s.name===row.size)[row.occurrence];
  let blocked=verified && (!product || product.availability==='unavailable' ||
    product.unit!==row.unit || (row.size ? !size : product.sizes.length!==0));
  const previous=mrpPaise(row.price);
  const source=verified ? (blocked ? null : mrpPaise(size ? size.mrp : product.mrp)) : previous;
  if(verified && !blocked && source===null && ['disable','hide'].includes(product.mrpMode))blocked=true;
  const extended=source===null ? null : source*row.qty;
  const invalidAmount=source!==null && !Number.isSafeInteger(extended);
  return {...row,name:product?.name || row.name,blocked,previous,latest:source,rate:invalidAmount?null:source,
    amount:invalidAmount?null:extended,invalidAmount,changed:verified && !blocked && previous!==source};
}

export function estimateTotals(rows) {
  let subtotal=0,overflow=rows.some(r=>r.invalidAmount);
  for(const r of rows) if(r.amount!==null){
    if(!Number.isSafeInteger(subtotal+r.amount)){overflow=true;break;}
    subtotal+=r.amount;
  }
  return {subtotalPaise:overflow?null:subtotal,missing:rows.filter(r=>r.rate===null&&!r.blocked).length,
    blocked:rows.some(r=>r.blocked),changed:rows.some(r=>r.changed),overflow};
}

// Canonical, language-neutral record for a future server-side register.
// No private customer details are placed in this record or transmitted now.
export function estimateRecord(reference,rows,method,offer) {
  const summary=estimateTotals(rows);
  return {schemaVersion:2,reference:reference.number,createdAt:reference.createdAt,currency:'INR',
    items:rows.map(r=>({productId:r.id,brand:r.brand,size:r.size,occurrence:r.occurrence??0,
      unit:r.unit,quantity:r.qty,unitMrpPaise:r.rate,amountPaise:r.amount})),
    knownSubtotalPaise:summary.subtotalPaise,unpricedItems:summary.missing,
    discountPaise:offer?.discountPaise??0,netItemsPaise:offer?.netPaise??summary.subtotalPaise,
    offer:offer?.selected??null,
    delivery:{method,feePaise:method==='pickup'?0:null},status:'unconfirmed'};
}


// Customer details are validated locally; a valid-looking mobile number is
// not proof of ownership (no OTP/account required).
export function normalizeMobile(value) {
  if(typeof value!=='string')return null;
  const text=value.normalize('NFKC').trim()
    .replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x0966))
    .replace(/[\s()-]/g,'');
  const national=text.replace(/^(?:\+91|91(?=\d{10}$)|0(?=\d{10}$))/,'');
  return /^[6-9]\d{9}$/.test(national)?national:null;
}
export function contactIssues(details) {
  const issues=[];
  if(typeof details?.name!=='string'||!details.name.trim()||details.name.trim().length>72)issues.push('name');
  if(!normalizeMobile(details?.mobile))issues.push('mobile');
  if(details?.method!=='pickup'&&details?.method!=='delivery')issues.push('method');
  if(details?.method==='delivery'&&(typeof details.address!=='string'||!details.address.trim()||details.address.trim().length>280))issues.push('address');
  return issues;
}

