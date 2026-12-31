import {hindiLabels} from './admin-language-dictionary.mjs';
export {iconMarkup} from './workspace-icons.mjs?v=33a1';
/* Fixed, same-origin navigation only. No private business data or service traffic. */
export const groups=Object.freeze([
 {id:'daily',name:'Daily operations',tools:[
  ['orders','Orders','Review orders and fulfilment','orders.html','orders','blue','order ऑर्डर'],
  ['payments','Payments & Collections','Receipts, refunds and outstanding balances','payments.html','payments','mint','payment dues बाकी भुगतान'],
  ['billing','Shop Price Code','Open the private rotating price code','staff-price-code.html','billing','gold','billing code shop price bill पर्ची'],
  ['complaints','Complaints','Review customer concerns','complaints.html','complaints','rose','help शिकायत'],
  ['customers','Customer Management','Customer directory, purchase history and segment planning','customers.html','customers','mint','customer ग्राहक marketing मार्केटिंग प्रचार repeat consent'],
  ['notifications','Notification Centre','Approved push campaigns and delivery activity','notifications.html','notifications','blue','notification push सूचना संदेश consent']
 ]},
 {id:'products',name:'Products & stock',tools:[
  ['products','Manage Products','Add, edit and organize catalogue items','products.html','products','blue','catalogue product उत्पाद'],
  ['inventory','Inventory','Stock counts, receipts and low-stock alerts','inventory.html','inventory','mint','stock inventory स्टॉक'],
  ['costs','Purchase Price Manager','Private buying rates and cost history','costs.html','costs','gold','purchase prices costs खरीद'],
  ['offers','Discounts & Offers','Manage coupon codes and promotions','offers.html','offers','rose','coupon offer छूट']
 ]},
 {id:'finance',name:'Business finance',tools:[
  ['sales','Business Analytics','Sales trends, performance and reports','sales.html','sales','blue','sales analytics report बिक्री'],
  ['profit','Financial Foundation','Historical buying costs and merchandise profit','finance.html','profit','mint','profit finance order profitability मुनाफा'],
  ['expenses','Expense Manager','Record and review operating expenses','expenses.html','expenses','gold','expense खर्च']
 ]},
 {id:'website',name:'Website management',tools:[
  ['controls','Website Control Center','Availability, ordering and customer experience','control-center.html','controls','blue','website controls settings'],
  ['delivery','Delivery Manager','Delivery fees, service areas and rules','delivery-manager.html','delivery','mint','delivery डिलीवरी'],
  ['restrictions','Customer Restrictions','Review order-access restrictions','restriction-manager.html','restrictions','rose','restriction customer']
 ]},
 {id:'system',name:'System & maintenance',tools:[
  ['health','System Health','Check services and identify problems','system-health.html','health','mint','health system'],
  ['monitoring','Automated Monitoring','View public website monitoring results','monitoring.html','monitoring','blue','monitor uptime'],
  ['backup','Backup & Recovery','Private backup checklist and recovery guide','backup-center.html','backup','gold','backup recovery'],
  ['environment','Environment Manager','Review test and production environments','environment-manager.html','environment','rose','test production environment'],
  ['setup','Connection Setup','Manage your authorized GitHub connection','setup.html','setup','blue','github settings connection']
 ]}
].map(g=>Object.freeze({...g,tools:Object.freeze(g.tools.map(([id,name,description,path,icon,tone,keywords])=>Object.freeze({id,name,description,path,icon,tone,keywords,group:g.name})))})));
export const dashboard=Object.freeze({id:'dashboard',name:'Smart Business Dashboard',description:'Sales, outstanding payments, profit and stock alerts',path:'financial-overview.html',icon:'dashboard',tone:'mint',keywords:'dashboard statistics overview व्यवसाय',group:'Overview'});
export const tools=Object.freeze([dashboard,...groups.flatMap(g=>g.tools)]);
export const defaults=Object.freeze(['orders','payments','inventory','billing']);
export const byId=id=>tools.find(t=>t.id===id);
export function normalizeFavorites(value){
 if(!Array.isArray(value))return [...defaults];
 return [...new Set(value.filter(id=>typeof id==='string'&&byId(id)))].slice(0,6);
}
export function searchTools(query){
 const words=value=>String(value??'').normalize('NFKC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
 const tokens=words(query).slice(0,12);
 return tools.filter(t=>{const hay=words([t.name,t.description,t.keywords,t.group,hindiLabels[t.name],hindiLabels[t.group]].join(' '));return tokens.every(term=>hay.some(word=>word.startsWith(term)))});
}
export function contextFor(host){
 if(host==='leafy-panda-558fad.netlify.app')return 'Production site';
 if(/^deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(host))return 'Review preview';
 if(host==='localhost'||host==='127.0.0.1')return 'Local preview';
 return 'Other environment';
}
export const previewAllowed=host=>['Review preview','Local preview'].includes(contextFor(host));

// Preserve each original destination. Sample-safe tools opt into preview
// context; protected tools use their existing page and authentication gate.
const privateTools=new Set(['products','billing','offers','setup']);
const sampleTools=new Set(tools.filter(t=>!privateTools.has(t.id)).map(t=>t.id));
export function previewDestination(id,host){
 const t=byId(id);
 if(!t||!previewAllowed(host))return null;
 if(contextFor(host)==='Local preview'&&id!=='dashboard')return 'workspace-preview.html?tool='+id;
 return t.path+(sampleTools.has(id)?'?sample=1':'');
}
export function previewLinkTarget(href,host){
 if(!previewAllowed(host)||typeof href!=='string')return null;
 if(/^(?:\/|\/?index(?:\.html)?|\/?workspace-preview(?:\.html)?)$/.test(href))return 'workspace-preview.html';
 const t=tools.find(t=>[t.path,'/'+t.path,t.path.slice(0,-5),'/'+t.path.slice(0,-5)].some(p=>href===p||href===p+'?sample=1'));
 return t?previewDestination(t.id,host):null;
}
export function mountPreviewNavigation(root,host){
 if(!previewAllowed(host))return;
 for(const link of root.querySelectorAll('a[href]')){
  const target=previewLinkTarget(link.getAttribute('href'),host);
  if(target)link.setAttribute('href',target);
 }
}

// Never apply demo navigation to the real index, authenticated private tools,
// or a direct TEST/production session. Only explicitly entered sample routes.
export function sampleReviewContext(host,pathname,search=''){
 if(!previewAllowed(host))return false;
 const path=String(pathname).replace(/^\//,'').replace(/\.html$/,'');
 if(path==='workspace-preview')return true;
 const tool=tools.find(t=>t.path.slice(0,-5)===path);
 const query=new URLSearchParams(search);
 return !!tool&&sampleTools.has(tool.id)&&query.get('sample')==='1'&&query.get('test')!=='1'&&(contextFor(host)!=='Local preview'||tool.id==='dashboard');
}

// Netlify pretty URLs may rewrite an index anchor to root (the login rewrite).
// Normalize only existing internal home anchors, never tools or external links.
export function mountAdminHomeNavigation(root){
 for(const link of root.querySelectorAll('header a[href],main>a.back[href]')){
  if(/^(?:\/|\/?index(?:\.html)?)$/.test(link.getAttribute('href')))link.setAttribute('href','index.html');
 }
}
