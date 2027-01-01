import {withGithubRenewal} from './lib/github-renewal.mjs';
import {
  jsonResponse, makeGithubCookie, readGithubSession, sameOrigin,
  validAdminSession, clearGithubCookie, REPO_OWNER
} from "./lib/session.mjs";
import {validateOffers} from "../../offer-model.mjs";
import {validateOfferDisplay} from "../../offer-visibility.mjs";

export const config = {
  path: "/api/admin-offers-publish",
  method: ["POST"],
  rateLimit: {windowLimit: 15, windowSize: 60, aggregateBy: ["ip", "domain"]}
};
const SITE = "https://leafy-panda-558fad.netlify.app";
const FILE = "https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/data/offers.json";
const MAX_BYTES = 128 * 1024;
const SHA = /^[a-f0-9]{40}$/;
const expectedKeys = (obj, keys) => !!obj && typeof obj === "object" && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(obj, key));
const OFFER_KEYS = ["id","mode","code","kind","value","active","minSubtotalPaise","maxDiscountPaise","startAt","endAt"];
const validSha = value => typeof value === "string" && SHA.test(value);
const failure = (status, code, error, headers = {}) => jsonResponse({ok:false, code, error}, status, {
  "X-Content-Type-Options": "nosniff", ...headers
});
const success = (data, headers = {}) => jsonResponse({ok:true, ...data}, 200, {
  "X-Content-Type-Options": "nosniff", ...headers
});

class TooLarge extends Error {}
async function readBoundedJSON(request) {
  const size = request.headers.get("content-length");
  if (size && (!/^\d+$/.test(size) || Number(size) > MAX_BYTES)) throw new TooLarge();
  if (!request.body) throw new Error("Missing body");
  const reader = request.body.getReader(), decoder = new TextDecoder("utf-8", {fatal:true});
  let total = 0, raw = "";
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if(total > MAX_BYTES) {await reader.cancel(); throw new TooLarge();}
      raw += decoder.decode(value,{stream:true});
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } finally {reader.releaseLock();}
}
export function validatePublish(body) {
  if(!expectedKeys(body,["baseSha","document","confirm"]) || body.confirm !== true || !validSha(body.baseSha))
    throw new Error("Review and confirm the draft before publishing.");
  if(!expectedKeys(body.document,["schemaVersion","offers"]) ||
    !Array.isArray(body.document.offers) || body.document.offers.length>200 ||
    !body.document.offers.every(o=>expectedKeys(o,OFFER_KEYS)||expectedKeys(o,[...OFFER_KEYS,"visibility"])))
    throw new Error("Invalid offer document.");
  const offers = validateOfferDisplay(body.document,validateOffers);
  return {schemaVersion:1,offers};
}
function toBase64(text) {
  return Buffer.from(text,"utf8").toString("base64");
}
async function refresh(request,session,requestFetch,env,makeCookie) {
  if (!session.accessExpiresAt || session.accessExpiresAt > Date.now() + 120000)
    return {session,cookie:null};
  if (!session.refreshToken || (session.refreshExpiresAt && session.refreshExpiresAt <= Date.now()) ||
      !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return {session:null,cookie:null};
  const result=await requestFetch("https://github.com/login/oauth/access_token", {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(12000),
    headers:{Accept:"application/json","Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,
      grant_type:"refresh_token",refresh_token:session.refreshToken})
  });
  const data=await result.json();
  if(!result.ok || typeof data.access_token!=="string" || !data.access_token) return {session:null,cookie:null};
  const now=Date.now(), updated={...session,accessToken:data.access_token,
    refreshToken:data.refresh_token||session.refreshToken,
    accessExpiresAt:data.expires_in ? now+Number(data.expires_in)*1000 : 0,
    refreshExpiresAt:data.refresh_token_expires_in ? now+Number(data.refresh_token_expires_in)*1000 : session.refreshExpiresAt};
  return {session:updated,cookie:await makeCookie(request,updated)};
}

export function createOfferHandler(deps={}) {
  const requestFetch=deps.fetch||globalThis.fetch, env=deps.env||process.env;
  const adminCheck=deps.validAdminSession||validAdminSession, githubSession=deps.readGithubSession||readGithubSession;
  const makeCookie=deps.makeGithubCookie||makeGithubCookie;
  return async request=>{
    if(request.method!=="POST") return failure(405,"METHOD","Use POST.",{Allow:"POST"});
    if(new URL(request.url).origin!==SITE || (env.CONTEXT && env.CONTEXT!=="production"))
      return failure(403,"PREVIEW","Publishing is available through the production admin only.");
    if(!sameOrigin(request) || (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site")!=="same-origin"))
      return failure(403,"ORIGIN","Request origin is not allowed.");
    if(!(await adminCheck(request))) return failure(401,"ADMIN_AUTH_REQUIRED","Sign in to the admin panel again.");
    if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")
      return failure(415,"CONTENT_TYPE","Send JSON.");
    if (request.headers.has("content-encoding") && request.headers.get("content-encoding")!=="identity")
      return failure(415,"CONTENT_ENCODING","Unsupported encoding.");
    let body, doc;
    try{body=await readBoundedJSON(request);doc=validatePublish(body);}
    catch(error){return error instanceof TooLarge ? failure(413,"SIZE","The offer document is too large.") : failure(400,"INVALID","Invalid offer data or unconfirmed draft. Check the editor.");}
    let session=await githubSession(request);
    if(!session || session.login!==REPO_OWNER || !session.accessToken)
      return failure(401,"GITHUB_AUTH_REQUIRED","Connect the authorized GitHub account before publishing.");
    let sessionHeaders={};
    try{
      const refreshed=await refresh(request,session,requestFetch,env,makeCookie);
      session=refreshed.session;
      if(!session)return failure(401,"GITHUB_AUTH_REQUIRED","GitHub authorization expired. Reconnect GitHub.",
        {"Set-Cookie":clearGithubCookie(request)});
      if(refreshed.cookie)sessionHeaders={"Set-Cookie":refreshed.cookie};
      const headers={Authorization:"Bearer "+session.accessToken,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};
      const options={headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)};
      const current=await requestFetch(FILE+"?ref=main",{...options,method:"GET"});
      if(current.status===401||current.status===403)return failure(401,"GITHUB_AUTH_REQUIRED","GitHub authorization needs attention. Reconnect and check repository access.",sessionHeaders);
      if(!current.ok)return failure(502,"READ_FAILED","Could not verify the published offers. Try reloading.",sessionHeaders);
      const file=await current.json();
      if(file.path!=="data/offers.json"||file.type!=="file"||!validSha(file.sha))
        return failure(502,"READ_FAILED","The expected offer file could not be verified.",sessionHeaders);
      if(file.sha!==body.baseSha)return failure(409,"STALE","Live offers have changed. Export your draft and reload before publishing.",sessionHeaders);
      const content=toBase64(JSON.stringify(doc,null,2)+"\n");
      if(typeof file.content==="string" && file.content.replace(/\s/g,"")===content)
        return success({sha:file.sha,unchanged:true},sessionHeaders);
      const saved=await requestFetch(FILE,{...options,method:"PUT",headers:{...headers,"Content-Type":"application/json"},
        signal:AbortSignal.timeout(15000),body:JSON.stringify({branch:"main",message:"Update storefront offers",sha:file.sha,content})});
      if(saved.status===409||saved.status===422)return failure(409,"STALE","The update conflicted with GitHub. Reload before retrying.",sessionHeaders);
      if(saved.status===401||saved.status===403)return failure(401,"GITHUB_AUTH_REQUIRED","GitHub did not authorize this update. Check repository access.",sessionHeaders);
      if(saved.status!==200)return failure(502,"PUBLISH_UNCONFIRMED","GitHub did not confirm the update. Reload before retrying.",sessionHeaders);
      const result=await saved.json();
      if(!validSha(result.content?.sha)||result.content?.path!=="data/offers.json"||!validSha(result.commit?.sha))
        return failure(502,"PUBLISH_UNCONFIRMED","Could not confirm the update. Reload before retrying.",sessionHeaders);
      return success({sha:result.content.sha,commit:result.commit.sha},sessionHeaders);
    }catch {
      return failure(502,"PUBLISH_UNCONFIRMED","The server could not confirm publishing. Reload before retrying.",sessionHeaders);
    }
  };
}
export default withGithubRenewal(createOfferHandler());
