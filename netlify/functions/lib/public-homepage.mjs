// The static-asset storefront intentionally redirects / to /index.html.
// Accept only that one exact destination; never follow arbitrary or chained redirects.
export const SHOP_ROOT='https://vishwakarma-enterprises.navodaya2152.workers.dev/';
const SHOP_INDEX=SHOP_ROOT+'index.html';
export async function fetchPublicHomepage(fetcher,options){
 const first=await fetcher(SHOP_ROOT,{...options,redirect:'manual'});
 if(![301,302,303,307,308].includes(first.status))return first;
 const location=first.headers.get('location');
 let target;
 try{target=location&&new URL(location,SHOP_ROOT).href;}catch{}
 try{await first.body?.cancel();}catch{}
 if(target!==SHOP_INDEX)throw Error('UNEXPECTED_REDIRECT');
 return fetcher(SHOP_INDEX,{...options,redirect:'error'});
}
