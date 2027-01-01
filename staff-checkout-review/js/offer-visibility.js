// Visibility controls only storefront discovery, never discount eligibility.
// Old configurations without visibility remain unlisted.
// Coupon codes are still part of the public offer document.
export function validateOfferDisplay(document, validateOffers) {
  const rules=validateOffers(document);
  return rules.map((rule,index)=>{
    const source=document.offers[index];
    const visibility=Object.prototype.hasOwnProperty.call(source,'visibility')?source.visibility:'unlisted';
    if(visibility!=='public'&&visibility!=='unlisted')throw Error('Invalid coupon visibility');
    if(rule.mode!=='code'&&visibility==='public')throw Error('Only coupon codes can be publicly listed');
    return {...rule,visibility};
  });
}
export function publicCouponRules(rules,now=Date.now()) {
  return rules.filter(rule=>rule.mode==='code'&&rule.visibility==='public'&&rule.active&&
    (!rule.startAt||Date.parse(rule.startAt)<=now)&&(!rule.endAt||now<Date.parse(rule.endAt)));
}

