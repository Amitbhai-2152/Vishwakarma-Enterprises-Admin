// Read-only archive view model. Never accept a URL from an index or request.
const states=new Set(['DISABLED','PENDING','UNAVAILABLE']);
const idPattern=/^VE-\d{6,14}$/;
const refPattern=/^VE-[0-9A-HJKMNP-TV-Z]{8}$/;
const filePattern=/^[A-Za-z0-9_-]{10,200}$/;
const namePattern=/^[\p{L}\p{M}\p{N}-]{1,72}$/u;
export function normalizeArchive(value,order){
 if(value==null)return {state:'DISABLED'};
 if(states.has(value.state))return {state:value.state};
 const id=order?.id,reference=order?.reference;
 if(value.state!=='AVAILABLE'||typeof id!=='string'||!idPattern.test(id)||typeof reference!=='string'||!refPattern.test(reference)||value.id!==id||value.reference!==reference||typeof value.fileId!=='string'||!filePattern.test(value.fileId)||value.kind!==(order.staffOrder===true?'SHOP_BILL':'ESTIMATE')||typeof value.filename!=='string'||!value.filename.startsWith(id+'_')||!value.filename.endsWith('.pdf')||!namePattern.test(value.filename.slice(id.length+1,-4))||typeof value.archivedAt!=='string'||!Number.isFinite(Date.parse(value.archivedAt))||new Date(value.archivedAt).toISOString()!==value.archivedAt)return {state:'UNAVAILABLE'};
 return {state:'AVAILABLE',id,reference,fileId:value.fileId,filename:value.filename,kind:value.kind,archivedAt:value.archivedAt};
}
export function archiveLinks(value,order){
 const a=normalizeArchive(value,order);
 if(a.state!=='AVAILABLE')return null;
 return {view:'https://drive.google.com/file/d/'+a.fileId+'/view',download:'https://drive.google.com/uc?export=download&id='+a.fileId};
}
