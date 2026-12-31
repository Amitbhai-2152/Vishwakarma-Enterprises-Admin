const ADMIN='https://leafy-panda-558fad.netlify.app',HOST='https://ve-fcm-customer-admin.navodaya2152.workers.dev';
export const validDraftText=(s,n)=>typeof s==='string'&&s===s.trim()&&s.length>0&&Array.from(s).length<=n&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s)&&!/(https?:\/\/|www\.)/i.test(s);
export function composerURL(origin,provider,title='',body='',target='PROMOTIONS'){
 if(origin!==ADMIN||!['firebase','onesignal'].includes(provider)||!['PROMOTIONS','OWNER_TEST'].includes(target)||provider==='firebase'&&target!=='PROMOTIONS')return null;
 const url=HOST+(provider==='firebase'?'/':'/onesignal');
 if(title===''&&body==='')return url;
 if(!validDraftText(title,48)||!validDraftText(body,160))return null;
 return url+'#ve-draft='+encodeURIComponent(JSON.stringify({v:1,provider,title,body,target}));
}
