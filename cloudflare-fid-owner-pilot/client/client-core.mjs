export const ORIGIN='https://ve-push-pilot-2152.web.app';
export const ENDPOINT='https://ve-fcm-fid-pilot.navodaya2152.workers.dev/api/fid-enrollment';
export const STORAGE='ve-cf-fid-owner-enrollment-v1';
const hex64=/^[0-9a-f]{64}$/;
const validStates=new Set(['not_registered','pending_verification','verified_pilot','revoked','expired']);
const safeCodes=new Set(['ENROLLMENT_DISABLED','ENROLLMENT_PAUSED','PILOT_ACCESS','RATE_LIMIT','RECONSENT_REQUIRED','REGISTRATION_UNAVAILABLE','CONFIG','STORE','BAD_REQUEST','ORIGIN','PROOF_INVALID','VERIFICATION_PAUSED']);
export const validRecord=r=>r&&Object.keys(r).length===2&&typeof r.capability==='string'&&hex64.test(r.capability)&&['on','off'].includes(r.intent);
export const capability=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export function readRecord(storage){const raw=storage.getItem(STORAGE);if(raw===null)return null;const r=JSON.parse(raw);if(!validRecord(r))throw Error('LOCAL_STATE');return r;}
export function saveRecord(storage,r){if(r===null)storage.removeItem(STORAGE);else{if(!validRecord(r))throw Error('LOCAL_STATE');storage.setItem(STORAGE,JSON.stringify(r));}}
export async function api({origin,key,action,record,fid,nonce,fetcher=fetch}){
 if(origin!==ORIGIN||typeof key!=='string'||!hex64.test(key)||!validRecord(record)||!['status','register','revoke','verify'].includes(action))throw Error('CLIENT_CONFIG');
 if(action==='register'&&(record.intent!=='on'||typeof fid!=='string'||!fid||new TextEncoder().encode(fid).length>1024||/[\s\u0000-\u001f\u007f]/u.test(fid)))throw Error('CLIENT_CONFIG');
 if(action==='verify'&&(record.intent!=='on'||typeof nonce!=='string'||!hex64.test(nonce)))throw Error('CLIENT_CONFIG');
 const body={action,capability:record.capability,...(action==='register'?{identifierKind:'fid',fid,consent:'fid-owner-test-v1'}:action==='verify'?{nonce}:{})};
 const res=await fetcher(ENDPOINT,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 let d;try{d=await res.json();}catch{throw Error('NETWORK');}
 if(!res.ok||d?.ok!==true)throw Error(safeCodes.has(d?.code)?d.code:'NETWORK');
 if(!validStates.has(d.state)||d.eligible!==false||typeof d.canRegister!=='boolean')throw Error('NETWORK');
 return {state:d.state,canRegister:d.canRegister,eligible:false,...(typeof d.deviceRef==='string'&&/^[0-9a-f]{12}$/.test(d.deviceRef)?{deviceRef:d.deviceRef}:{})};
}
