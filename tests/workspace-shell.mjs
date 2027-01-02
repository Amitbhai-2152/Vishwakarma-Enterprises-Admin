import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from '../workspace-model.mjs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
assert.equal(model.tools.length,22);
assert.equal(new Set(model.tools.map(t=>t.path)).size,22);
assert(model.tools.every(t=>/^[a-z-]+\.html$/.test(t.path)));
assert.deepEqual(model.searchTools('बाकी भुगतान').map(t=>t.id),['payments']);
assert.deepEqual(model.searchTools('मार्केटिंग').map(t=>t.id),['customers']);
assert.deepEqual(model.searchTools('stock count').map(t=>t.id),['inventory']);
assert.deepEqual(model.searchTools('GitHub').map(t=>t.id),['setup']);
assert.deepEqual(model.searchTools('नहीं मिला'),[]);
assert.deepEqual(model.normalizeFavorites(['orders','orders','x','https://bad.example','inventory']),['orders','inventory']);
assert.deepEqual(model.normalizeFavorites(null),model.defaults);
assert.equal(model.normalizeFavorites(model.tools.map(t=>t.id)).length,6);
assert(model.previewAllowed('deploy-preview-44--leafy-panda-558fad.netlify.app'));
for(const host of ['leafy-panda-558fad.netlify.app','deploy-preview-44--leafy-panda-558fad.netlify.app.example.com','admin.example.com','ve-test-workspace--leafy-panda-558fad.netlify.app'])assert(!model.previewAllowed(host));
const index=read('index.html'),preview=read('workspace-preview.html'),style=read('workspace-shell.css'),config=read('netlify.toml');
assert.match(index,/<html lang="en" class="ve-auth-pending">/);
assert.match(index,/html\.ve-auth-pending body\{visibility:hidden\}/);
assert.match(index,/<script src="admin-auth\.js"><\/script>/);
assert.equal((index.match(/id="logoutBtn"/g)||[]).length,1);
assert(!preview.includes('admin-auth.js'));assert(!preview.includes('logoutBtn'));
for(const t of model.tools)assert(index.includes('href="'+t.path+'"'),t.path+' fallback');
assert(!/href="(?:https?:|\/\/)/.test(preview));
assert(!/animation:[^;{}]*infinite/.test(style));assert(style.includes('prefers-reduced-motion:reduce'));assert(style.includes('env(safe-area-inset-bottom'));
assert(style.includes('@media(max-width:959px)'));assert(style.includes('@media(max-width:600px)'));
assert.equal((config.split('# Firebase pilot is a static disabled review')[0].match(/connect-src 'none'/g)||[]).length,2);
assert.equal((config.match(/font-src 'self'; connect-src 'none'/g)||[]).length,2);
assert.match(style,/font-family:Manrope/);
for(const name of ['regular','bold']){
  const font=fs.readFileSync(new URL('../workspace-fonts/manrope-'+name+'.woff',import.meta.url));
  assert.equal(font.subarray(0,4).toString(),'wOFF');
  assert(font.length<30000);
}
assert.match(read('workspace-fonts/OFL.txt'),/SIL OPEN FONT LICENSE/);
assert.match(style,/\.ve-tool-copy strong\{font-size:17px/);
assert.match(style,/\.ve-tool-copy small\{font-size:15px/);
assert(!index.includes('<kbd>')&&!preview.includes('<kbd>'));

const dashboardHtml=read('financial-overview.html');
assert.match(dashboardHtml,/data-workspace-page="dashboard"/);
assert.match(dashboardHtml,/id="ve-main" class="ve-report"/);
for(const page of [index,preview,dashboardHtml])assert(page.includes('src="business-logo-original.png"'));
assert.equal(fs.readFileSync(new URL('../business-logo-original.png',import.meta.url)).subarray(1,4).toString(),'PNG');
for (const path of ['../workspace-assets/business-logo.png','../firebase-enrollment/business-logo.png','../firebase-enrollment/business-logo-original.png']) assert.deepEqual(fs.readFileSync(new URL(path,import.meta.url)),fs.readFileSync(new URL('../business-logo-original.png',import.meta.url)),path);
const source=read('workspace-shell.mjs').replace(/^import .*;\n/m,'');
assert(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\.innerHTML\s*=\s*value/.test(source));
function run({host='leafy-panda-558fad.netlify.app',isPreview=false,saved=null,page='',search=''}={}){
 const ids=new Map(),events={},storage=new Map(saved===null?[]:[['ve-workspace-favorites-v1',JSON.stringify(saved)]]);let reads=0,writes=0;const navigations=[];
 class El {
  constructor(id){this.id=id;this.html='';this.textContent='';this.dataset={};this.open=false;this.isConnected=true;this.attrs={};this.events={};this.firstElementChild={textContent:''}}
  set innerHTML(s){this.html=s}get innerHTML(){return this.html}
  querySelector(sel){return sel.includes('dashboard')?get('dashboard-pin'):get('focus')}
  querySelectorAll(){return []}
  addEventListener(k,fn){this.events[k]=fn}
  setAttribute(k,v){this.attrs[k]=v}
  hasAttribute(k){return this.attrs[k]!==undefined}getAttribute(k){return this.attrs[k]??null}
  closest(){return null}
  showModal(){this.open=true}close(){this.open=false;this.events.close?.()}
  focus(){this.focused=true}remove(){this.removed=true}replaceChildren(){this.html='';this.replaced=true}append(el){this.appended=el}
 }
 const get=id=>{if(!ids.has(id))ids.set(id,new El(id));return ids.get(id)};
 const root=get('ve-workspace');
 const doc={body:{dataset:{workspacePreview:isPreview?'true':'false',workspacePage:page}},documentElement:{classList:{contains:()=>false}},querySelector:()=>root,getElementById:get,activeElement:get('focus'),createElement:()=>new El('new'),addEventListener:(n,fn)=>events[n]=fn};
 const env={...model,document:doc,location:{hostname:host,search,assign:path=>navigations.push(path),replace:path=>navigations.push(path)},URLSearchParams,window:{matchMedia:()=>({addEventListener(){}})},Intl,Date,Set,Map,clearTimeout(){},setTimeout(){return 1},
 localStorage:{getItem(k){reads++;return storage.get(k)??null},setItem(k,v){writes++;storage.set(k,v)}},fetch(){throw Error('unexpected network')}};
 vm.runInNewContext(source,env);
 function click(dataset={},attrs={}){const button=new El('button');button.dataset=dataset;button.attrs=attrs;root.events.click({target:{closest:selector=>selector==='button'?button:null}})}
 function clickLink(href){let prevented=false;const link=new El('link');link.setAttribute('href',href);root.events.click({target:{closest:selector=>selector==='a[href]'?link:null},preventDefault(){prevented=true}});return prevented}
 return{root,get,click,clickLink,events,storage,navigations,get reads(){return reads},get writes(){return writes}};
}
const live=run({saved:['orders','orders','fake','inventory']});
assert.equal(live.reads,1);assert.match(live.get('ve-pinned').html,/href="orders.html"/);assert(!live.get('ve-pinned').html.includes('fake'));
assert.match(live.get('ve-main').html,/href="financial-overview.html"/);assert.match(live.get('ve-side-nav').html,/href="delivery-manager.html"/);
live.click({vePin:'payments'});assert.equal(live.writes,1);assert.deepEqual(JSON.parse(live.storage.get('ve-workspace-favorites-v1')),['orders','inventory','payments']);
live.click({}, {'data-ve-search':''});assert(live.get('ve-search-dialog').open);
live.get('ve-search-input').value='payments';live.get('ve-search-input').events.input();assert.match(live.get('ve-search-results').html,/payments.html/);
live.click({}, {'data-ve-close-search':''});assert(!live.get('ve-search-dialog').open);
live.click({}, {'data-ve-menu':''});assert(live.get('ve-mobile-menu').open);live.click({}, {'data-ve-close-menu':''});assert(!live.get('ve-mobile-menu').open);
const sample=run({host:'deploy-preview-44--leafy-panda-558fad.netlify.app',isPreview:true});
assert.equal(sample.reads,0);assert.match(sample.get('ve-main').html,/Design preview only/);
const reviewHost='deploy-preview-44--leafy-panda-558fad.netlify.app';
for(const t of model.tools){
 const target=model.previewDestination(t.id,reviewHost);
 assert(sample.get('ve-side-nav').html.includes('href="'+target+'"'),t.id);
 assert(sample.get('ve-drawer-nav').html.includes('href="'+target+'"'),t.id);
 assert(sample.get('ve-main').html.includes('href="'+target+'"'),t.id);
 assert.equal(model.previewLinkTarget('/'+t.path.slice(0,-5),reviewHost),target);
 assert.equal(model.previewDestination(t.id,'leafy-panda-558fad.netlify.app'),null);
}
for(const id of ['products','billing','offers','setup'])assert.equal(model.previewDestination(id,reviewHost),model.byId(id).path);
for(const id of ['orders','controls','restrictions'])assert.match(model.previewDestination(id,reviewHost),/\?sample=1$/);
for(const h of ['https://evil.example/orders.html','//evil.example/orders','orders.html?test=1','workspace-preview.html?tool=products','javascript:alert(1)'])assert.equal(model.previewLinkTarget(h,reviewHost),null);
assert.equal(model.previewLinkTarget('/index',reviewHost),'workspace-preview.html');
assert.equal(model.previewDestination('inventory','localhost'),'workspace-preview.html?tool=inventory');
assert.equal(model.previewDestination('unknown',reviewHost),null);
const locked=run({host:reviewHost,isPreview:true,search:'?tool=products'});
assert.equal(locked.navigations.at(-1),'products.html');
const links=['/index','orders.html','restriction-manager.html','products.html','https://example.com/'].map(h=>({href:h,getAttribute(){return this.href},setAttribute(k,v){this.href=v}}));
model.mountPreviewNavigation({querySelectorAll:()=>links},reviewHost);
assert.deepEqual(links.map(l=>l.href),['workspace-preview.html','orders.html?sample=1','restriction-manager.html?sample=1','products.html','https://example.com/']);
sample.click({}, {'data-ve-search':''});sample.get('ve-search-input').value='dashboard';sample.get('ve-search-input').events.input();assert.match(sample.get('ve-search-results').html,/href="financial-overview.html\?sample=1"/);sample.click({}, {'data-ve-close-search':''});
sample.click({vePin:'orders'});assert.equal(sample.writes,0);
sample.click({veRoute:'billing'});assert.equal(sample.navigations.at(-1),'staff-price-code.html');sample.click({veRoute:'orders'});assert.equal(sample.navigations.at(-1),'orders.html?sample=1');
const dash=run({page:'dashboard'});
assert.equal(dash.reads,0);assert.equal(dash.get('ve-main').html,'');assert.match(dash.get('ve-side-nav').html,/href="financial-overview.html" aria-current="page"/);
assert.match(dash.get('ve-drawer-nav').html,/href="orders.html"/);
dash.click({}, {'data-ve-search':''});assert(dash.get('ve-search-dialog').open);
const dashReview=run({host:reviewHost,page:'dashboard',search:'?sample=1'});
assert.equal(dashReview.reads,0);assert.equal(dashReview.get('ve-main').html,'');assert.match(dashReview.get('ve-side-nav').html,/href="workspace-preview.html"/);assert.match(dashReview.get('ve-side-nav').html,/href="orders.html\?sample=1"/);
assert(!dashReview.clickLink('orders.html?sample=1'));assert(!dashReview.clickLink('payments.html'));assert(!dashReview.clickLink('workspace-preview.html'));assert(!dash.clickLink('/orders'));
dashReview.click({veRoute:'billing'});assert.equal(dashReview.navigations.at(-1),'staff-price-code.html');assert.equal(dashReview.writes,0);
// Independent baseline transcribed from the original main index and its linked
// control/maintenance tools; verify actual names and destinations, not only self-consistency.
const expected={
 dashboard:['Smart Business Dashboard','financial-overview.html'],
 orders:['Orders','orders.html'],payments:['Payments & Collections','payments.html'],
 products:['Manage Products','products.html'],costs:['Purchase Price Manager','costs.html'],
 expenses:['Expense Manager','expenses.html'],inventory:['Inventory','inventory.html'],
 profit:['Financial Foundation','finance.html'],sales:['Business Analytics','sales.html'],
 complaints:['Complaints','complaints.html'],customers:['Customer Management','customers.html'],notifications:['Notification Centre','notifications.html'],offers:['Discounts & Offers','offers.html'],
 controls:['Website Control Center','control-center.html'],billing:['Shop Price Code','staff-price-code.html'],
 setup:['Connection Setup','setup.html'],health:['System Health','system-health.html'],
 backup:['Backup & Recovery','backup-center.html'],delivery:['Delivery Manager','delivery-manager.html'],
 restrictions:['Customer Restrictions','restriction-manager.html'],monitoring:['Automated Monitoring','monitoring.html'],
 environment:['Environment Manager','environment-manager.html']
};
const authenticatedReview=run({host:reviewHost});
const directDashboard=run({host:reviewHost,page:'dashboard'});
const protectedIds=['products','billing','offers','setup'];
for(const [id,[name,path]] of Object.entries(expected)){
 const t=model.byId(id);assert.equal(t.name,name);assert.equal(t.path,path);
 const samplePath=path+(protectedIds.includes(id)?'':'?sample=1');
 assert.equal(model.previewDestination(id,reviewHost),samplePath);
 for(const view of [live,authenticatedReview,directDashboard]){
  assert(view.get('ve-side-nav').html.includes('href="'+path+'"'),id);
  assert(view.get('ve-drawer-nav').html.includes('href="'+path+'"'),id);
 }
 for(const view of [sample,dashReview]){
  assert(view.get('ve-side-nav').html.includes('href="'+(view===dashReview&&id==='dashboard'?path:samplePath)+'"'),id);
 }
 assert.equal(model.sampleReviewContext(reviewHost,'/'+path,'?sample=1'),!protectedIds.includes(id));
 assert.equal(model.sampleReviewContext(reviewHost,'/'+path,''),false);
 assert.equal(model.sampleReviewContext('leafy-panda-558fad.netlify.app','/'+path,'?sample=1'),false);
}
for(const path of ['/','/index','/index.html','/products.html','/setup.html','/offers.html','/staff-price-code.html'])assert.equal(model.sampleReviewContext(reviewHost,path,'?sample=1'),false);
assert.equal(model.sampleReviewContext(reviewHost,'/complaints','?sample=1&test=1'),false);
assert.equal(model.sampleReviewContext(reviewHost,'/workspace-preview.html',''),true);
console.log('PASS: original main navigation labels/targets, all 22 authenticated and sample routes, protected pages direct, explicit sample-only routing.');
const denied=run({host:'leafy-panda-558fad.netlify.app',isPreview:true});assert(denied.root.replaced);assert.equal(denied.reads,0);assert.equal(denied.writes,0);assert.match(denied.root.appended.textContent,/only available/);
console.log('PASS: 22 fixed route links, localized search, favorites allowlist/cap, keyboard/modal contracts, navigation, preview no data/network/storage, production-preview denial, auth/Logout preservation and reduced-motion CSS.');

// Exercise the unchanged auth gate with a mocked server, including direct logout binding.
async function authRun(ok){
 const classes=new Set(['ve-auth-pending']),events={},calls=[],redirects=[],button={disabled:false,textContent:'Sign out',addEventListener(n,fn,opts){this.handler=fn;assert.equal(opts.capture,true)}};
 const doc={readyState:'loading',body:{},documentElement:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}},getElementById:id=>id==='logoutBtn'?button:null,addEventListener:(n,fn)=>events[n]=fn};
 vm.runInNewContext(read('admin-auth.js'),{location:{pathname:'/index.html',replace:url=>redirects.push(url)},document:doc,localStorage:{removeItem(){}},sessionStorage:{removeItem(){}},fetch:async(url,opts)=>{const action=JSON.parse(opts.body).action;calls.push({url,action});return {ok:action==='logout'||ok,json:async()=>({ok})}},alert(){throw Error('unexpected alert')}});
 events.DOMContentLoaded();
 await new Promise(r=>setImmediate(r));
 if(ok){assert(!classes.has('ve-auth-pending'));button.handler({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.equal(calls.at(-1).action,'logout');assert.equal(redirects.at(-1),'admin-login.html')}
 else{assert(classes.has('ve-auth-pending'));assert.match(redirects[0],/admin-login.html\?return=index.html/)}
 assert.equal(calls[0].action,'verify');assert.equal(calls[0].url,'/api/admin-auth');
}
await authRun(true);await authRun(false);
console.log('PASS: mocked real admin verification and logout remain unchanged; unauthorized home stays hidden.');

// Execute the actual mode declarations to ensure sample opt-in cannot alter PROD or TEST.
for(const file of ['control-center.js','restriction-manager.js']){
 const declaration=read(file).split('\n').find(line=>line.startsWith(file==='control-center.js'?'const live=':'const host='));
 for(const [hostname,search,expected] of [[reviewHost,'?sample=1',false],[reviewHost,'',true],['leafy-panda-558fad.netlify.app','?sample=1',true],['ve-test-workspace--leafy-panda-558fad.netlify.app','?sample=1',true],['evil.example','?sample=1',false]]){
  assert.equal(vm.runInNewContext(declaration+';live',{location:{protocol:'https:',hostname,search},URLSearchParams}),expected,file+' '+hostname+search);
 }
}
console.log('PASS: review sample-mode switches preserve production and dedicated TEST.');
