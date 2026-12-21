// Fixed, read-only destinations. Never forward an admin cookie or token to public sources.
import {readGithubSession,REPO_OWNER} from './session.mjs';
import {validateOffers} from '../../../offer-model.mjs';
import {validateOfferDisplay} from '../../../offer-visibility.mjs';
const RAW='https://raw.githubusercontent.com/Amitbhai-2152/';
const ROOT='https://api.github.com/repos/Amitbhai-2152/';
const tracking={
 TEST:'https://vishwakarma-enterprises-test.netlify.app/track.html',
 PRODUCTION:'https://amitbhai-2152.github.io/Vishwakarma-Enterprises/track.html'
};
export const publicServices=Object.freeze(['github','catalogue','offers','tracking']);
async function boundedText(response,limit){
 if(!response.body)throw Error('Missing body');
 const r=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let n=0,s='';
 try{while(true){const {done,value}=await r.read();if(done)break;n+=value.byteLength;if(n>limit){await r.cancel();throw Error('Limit')}s+=decoder.decode(value,{stream:true})}return s+decoder.decode()}
 finally{r.releaseLock()}
}
export function createProbes({env=process.env,fetcher=fetch,github=readGithubSession,clock=Date.now}={}){
 return async(service,req,mode)=>{
  try{
   const opts={method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)};
   if(service==='github'){
    let token,repo;
    if(mode==='TEST'){
     if(!/^github_pat_[A-Za-z0-9_]{30,250}$/.test(env.CONTROLS_TEST_TOKEN||''))return 'CONFIGURATION';
     token=env.CONTROLS_TEST_TOKEN;repo='Vishwakarma-Enterprises';
    }else{
     const session=await github(req);
     if(!session||session.login!==REPO_OWNER||!session.accessToken||(session.accessExpiresAt&&session.accessExpiresAt<=clock()+30000))return 'GITHUB_AUTH';
     token=session.accessToken;repo='Vishwakarma-Enterprises-Admin';
    }
    const r=await fetcher(ROOT+repo,{...opts,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}});
    if(r.status===429||r.status===403&&r.headers.get('x-ratelimit-remaining')==='0')return 'RATE_LIMIT';
    if([401,403,404].includes(r.status))return 'GITHUB_AUTH';
    if(!r.ok)return 'UNAVAILABLE';
    const data=JSON.parse(await boundedText(r,128000));
    return data?.full_name===REPO_OWNER+'/'+repo?'CONNECTED':'UNAVAILABLE';
   }
   if(service==='tracking'){
    const r=await fetcher(tracking[mode],{...opts,headers:{Accept:'text/html'}});
    if(!r.ok)return r.status===429?'RATE_LIMIT':'UNAVAILABLE';
    const html=await boundedText(r,512000);
    return /id=["']saved-page["']/.test(html)&&/order-tracking\.js/.test(html)?'CONNECTED':'SCHEMA';
   }
   if(service!=='catalogue'&&service!=='offers')return 'UNAVAILABLE';
   const url=RAW+(service==='catalogue'?'Vishwakarma-Enterprises-Admin/main/data/products.json':'Vishwakarma-Enterprises/main/data/offers.json');
   const r=await fetcher(url,{...opts,headers:{Accept:'application/json'}});
   if(!r.ok)return r.status===429?'RATE_LIMIT':'UNAVAILABLE';
   const raw=await boundedText(r,4000000);
   try{
    const data=JSON.parse(raw);
    if(service==='catalogue'){
     // Same top-level array contract used by the storefront. Empty catalogue and unset MRP are valid.
     if(!Array.isArray(data)||data.some(p=>!p||typeof p!=='object'||Array.isArray(p)))return 'SCHEMA';
    }else validateOfferDisplay(data,validateOffers);
   }catch{return 'SCHEMA'}
   return 'CONNECTED';
  }catch{return 'UNAVAILABLE'}
 };
}
