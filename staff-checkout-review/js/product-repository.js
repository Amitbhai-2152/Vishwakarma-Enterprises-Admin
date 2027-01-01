function storeOrderIssue(c,items,method,net){
  if(!c||!c.orders)return 'ORDER_UNAVAILABLE';
  if(items.some(r=>r.quantity>c.maxQuantity))return 'QUANTITY_LIMIT';
  if(method!==null){
    if(method==='pickup'&&!c.pickup||method==='delivery'&&!c.delivery||!['pickup','delivery'].includes(method))return 'FULFILMENT_UNAVAILABLE';
    if(method==='delivery'&&c.minDelivery>0&&(!Number.isSafeInteger(net)||net<c.minDelivery*100))return 'DELIVERY_MINIMUM';
  }
  return '';
}

export {storeOrderIssue};
export async function refreshCatalogueSnapshot(){throw Error("REVIEW_ONLY");}
export async function getStoreControls(){throw Error("REVIEW_ONLY");}
