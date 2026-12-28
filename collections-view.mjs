// Read-only view helpers. No contact data is persisted; amounts use integer paise.
export const isOutstanding=o=>['PARTIAL','UNPAID'].includes(o?.state)&&Number.isSafeInteger(o.outstanding)&&o.outstanding>0;
export const key=o=>o.id+'|'+o.reference;
export const sortedDue=rows=>rows.filter(isOutstanding).sort((a,b)=>b.outstanding-a.outstanding||a.id.localeCompare(b.id));
export function appendPage(scan,d,expectedPage){
 if(d.page!==expectedPage||d.pageSize!==25||!Number.isSafeInteger(d.total)||d.total<0||d.total>10000||!Array.isArray(d.rows)||d.rows.length!==Math.max(0,Math.min(25,d.total-(expectedPage-1)*25)))throw Error('Order list changed. Refresh before continuing.');
 if(scan.total!==null&&scan.total!==d.total)throw Error('Order list changed. Refresh before continuing.');
 const next=new Map(scan.items);for(const row of d.rows){if(next.has(key(row)))throw Error('Order list changed. Refresh before continuing.');next.set(key(row),row);}
 return {items:next,total:d.total,page:expectedPage,allNet:d.allNet};
}
export function reminderMessage(reference,outstanding,money){
 if(!/^VE-[0-9A-HJKMNP-TV-Z]{8}$/.test(reference)||!Number.isSafeInteger(outstanding)||outstanding<=0)throw Error('Invalid reminder');
 return 'नमस्ते, विश्वकर्मा एंटरप्राइजेज, कजपा से। आपके बिल '+reference+' की बाकी राशि '+money(outstanding)+' है। यदि भुगतान कर चुके हैं तो कृपया हमें बताएं। धन्यवाद।';
}
export function reminderURL(mobile,message){
 if(!/^91[6-9][0-9]{9}$/.test(mobile))throw Error('Invalid phone number');
 return 'https://wa.me/'+mobile+'?text='+encodeURIComponent(message);
}
// Private notes and customer contact never appear in a printable statement.
export function statementData(o,entries){
 if(o.state==='REVIEW'||o.totalPaise===null||o.status==='UNCONFIRMED')throw Error('Amount not verified');
 return {id:o.id,reference:o.reference,total:o.totalPaise,net:o.net,outstanding:o.outstanding,refundDue:o.refundDue,status:o.status,entries:entries.map(({kind,method,at,delta,voided})=>({kind,method,at,delta,voided}))};
}
