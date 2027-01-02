// Separate path/domain separation for the signed fictional operational rehearsal API.
import {bytes,hex,sha} from '../catalogue-d1-phase4/protocol.mjs';
export const OP_PATH='/internal/catalogue-operational-review';
export const OP_ORIGIN='https://ve-catalogue-review.navodaya2152.workers.dev';
export async function opSignature(secret,stamp,raw){
 const k=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,bytes('VE-CATALOGUE-OPERATIONAL-REVIEW-v1\nPOST\n'+OP_PATH+'\n'+stamp+'\n'+await sha(raw))));
}

