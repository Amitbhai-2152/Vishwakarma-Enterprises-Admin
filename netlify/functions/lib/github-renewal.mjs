import {readGithubSession,validAdminSession,makeGithubCookie,jsonResponse,sameOrigin,GITHUB_COOKIE,REPO_OWNER,REPO_NAME} from './session.mjs';

const SITE='https://leafy-panda-558fad.netlify.app';
const WINDOW=300000;
const reply=(status,code,error)=>jsonResponse({ok:false,code,error},status);
const authRequired=()=>reply(401,'GITHUB_AUTH','GitHub authorization needs attention. Connect GitHub again.');
const unavailable=()=>reply(503,'GITHUB_RENEWAL_UNAVAILABLE','GitHub renewal could not be confirmed. Check status or reconnect; do not repeat a pending operation.');
async function openClaims(){
  const {getStore}=await import('@netlify/blobs');
  return getStore({name:'ve-github-renewal-claims',consistency:'strong'});
}
async function claimKey(token){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return 'rotation/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
const positive=n=>Number.isSafeInteger(n)&&n>0;
function replaceOwnerCookie(req,cookie){
  const headers=new Headers(req.headers);
  const value=cookie.split(';',1)[0];
  const others=(headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s&&s.split('=',1)[0]!==GITHUB_COOKIE);
  headers.set('cookie',[...others,value].join('; '));
  return new Request(req,{headers});
}
function attachCookie(result,cookie){
  const headers=new Headers(result.headers);
  // Preserve an explicit downstream session cookie (including logout/clear).
  if(!headers.getSetCookie().some(c=>c.startsWith(GITHUB_COOKIE+'=')))headers.append('Set-Cookie',cookie);
  return new Response(result.body,{status:result.status,statusText:result.statusText,headers});
}
// Only production authenticated owner requests can rotate a token. The original handler
// still performs ALL its own authorization, validation and business rules exactly once.
export function withGithubRenewal(handler,{env=process.env,clock=Date.now,readSession=readGithubSession,verifyAdmin=validAdminSession,makeCookie=makeGithubCookie,fetcher=fetch,claims=openClaims}={}){
  return async(req,context)=>{
    if(req.method!=='POST'||new URL(req.url).origin!==SITE||context?.deploy?.context!=='production'||(env.CONTEXT&&env.CONTEXT!=='production')||!sameOrigin(req)||!['','same-origin'].includes(req.headers.get('sec-fetch-site')||'')||!await verifyAdmin(req))return handler(req,context);
    const old=await readSession(req),now=clock();
    if(!old||old.login!==REPO_OWNER||!positive(old.sessionExp)||old.sessionExp<=now||!positive(old.accessExpiresAt)||old.accessExpiresAt>now+WINDOW)return handler(req,context);
    if(!old.refreshToken||typeof old.refreshToken!=='string'||!positive(old.refreshExpiresAt)||old.refreshExpiresAt<=now||!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET)return authRequired();
    let cookie,updated;
    try{
      // Store only a SHA-256 fingerprint and timestamp, not tokens or user/customer data.
      // Never retry a consumed or uncertain rotating credential from a different invocation.
      const db=await claims();
      const claim=await db.setJSON(await claimKey(old.refreshToken),{expiresAt:old.sessionExp},{onlyIfNew:true});
      if(claim.modified!==true)return reply(409,'GITHUB_RENEWAL_PENDING','GitHub renewal was already attempted. Refresh status; do not repeat a pending operation.');
      const response=await fetcher('https://github.com/login/oauth/access_token',{
        method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,grant_type:'refresh_token',refresh_token:old.refreshToken}),
        redirect:'error',signal:AbortSignal.timeout(8000)
      });
      const data=await response.json().catch(()=>({}));
      if(data.error==='bad_refresh_token')return authRequired();
      if(!response.ok||typeof data.access_token!=='string'||!data.access_token||typeof data.refresh_token!=='string'||!data.refresh_token||data.refresh_token===old.refreshToken||!positive(data.expires_in)||!positive(data.refresh_token_expires_in))return unavailable();
      const at=clock();
      updated={...old,accessToken:data.access_token,refreshToken:data.refresh_token,accessExpiresAt:at+data.expires_in*1000,refreshExpiresAt:at+data.refresh_token_expires_in*1000};
      // Recheck the same owner and repository write permission before using the new grant.
      const opts={headers:{Authorization:'Bearer '+updated.accessToken,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(8000)};
      const [user,repo]=await Promise.all([fetcher('https://api.github.com/user',opts),fetcher('https://api.github.com/repos/'+REPO_OWNER+'/'+REPO_NAME,opts)]);
      if(!user.ok||!repo.ok||(await user.json()).login!==REPO_OWNER||(await repo.json()).permissions?.push!==true)return authRequired();
      if(old.sessionExp<=clock()||!await verifyAdmin(req))return authRequired();
      cookie=await makeCookie(req,updated);
    }catch{return unavailable();}
    // Forward the original request exactly once with the renewed encrypted cookie.
    // Existing approval bindings are NOT rewritten; a stale approval is rejected as before.
    let response;
    try{response=await handler(replaceOwnerCookie(req,cookie),context);}
    catch{return attachCookie(reply(503,'OPERATION_UNCONFIRMED','The operation could not be confirmed. Refresh status; do not retry automatically.'),cookie);}
    return attachCookie(response,cookie);
  };
}
