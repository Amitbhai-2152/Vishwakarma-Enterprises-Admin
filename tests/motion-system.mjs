import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {groups,tools,sampleReviewContext,mountPreviewNavigation,mountAdminHomeNavigation} from '../workspace-model.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const script=read('motion-system.mjs');
const shared=['operations-motion','inventory-motion','finance-studio','management-studio','maintenance-studio'];
for(const module of shared){assert.ok(read(module+'.mjs').includes("import './motion-system.mjs?v=32h1'"));assert.doesNotMatch(read(module+'.mjs'),/workspace-preview\.html/);}
for(const path of ['index.html','workspace-preview.html','financial-overview.html',...tools.filter(t=>t.path!=='products.html').map(t=>t.path)]){
 const html=read(path);
 assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
 assert.equal((html.match(/vendor\/gsap-3\.13\.0\.min\.js/g)||[]).length,1,path);
 assert.ok(html.includes('motion-system.mjs?v=32h1')||shared.some(m=>html.includes(m+'.mjs')),path);
 assert.match(html,/data-ve-theme-toggle/);
}
assert.match(script,/gsap\.timeline/);assert.match(script,/gsap\.matchMedia/);assert.match(script,/IntersectionObserver/);
assert.match(script,/progress:entry\.intersectionRatio/);assert.match(script,/authPending/);
assert.match(script,/controller\.abort\(\)/);assert.match(script,/observers\.forEach/);assert.match(script,/aria-hidden/);
assert.doesNotMatch(script,/\b(fetch|localStorage|sessionStorage|XMLHttpRequest|clipboard|preventDefault|setInterval|requestAnimationFrame)\b/);
assert.doesNotMatch(script,/addEventListener\(['"]scroll/);
assert.ok(Buffer.byteLength(script)<14000);
const css=read('admin-theme.css');
assert.match(css,/ve-motion-orbit/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/@media print\{\.ve-motion-orbit/);
// Motion is optional: when the runtime is missing or reduced motion is active, no DOM mutation or listeners.
for(const reduced of [true,false]){
 let changes=0,mediaCalls=0;
 const context={document:{readyState:'complete',documentElement:{classList:{contains:()=>false}},body:{querySelector:()=>({})},querySelector:()=>null,createElement:()=>{changes++;throw Error('unexpected DOM write')},addEventListener:()=>{changes++;throw Error('unexpected listener')}},window:{gsap:reduced?{matchMedia:()=>({add:(conditions,fn)=>{mediaCalls++;fn({conditions:{motion:false,fine:false}})}})}:null}};
 vm.runInNewContext(script.replace(/^import .*;\n/gm,''),{...context,mountNavigationIcons(){},mountAdminHomeNavigation(){},sampleReviewContext(){return false},location:{hostname:'leafy-panda-558fad.netlify.app'}});assert.equal(changes,0);assert.equal(mediaCalls,reduced?1:0);
}
console.log('PASS: shared GSAP coverage of 20 eligible routes plus workspace home/sample; no extra runtime copies, optional motion, reduced-motion fallback, scroll scrub and cleanup contracts.');

const reviewHost='deploy-preview-44--leafy-panda-558fad.netlify.app';
for(const [pathname,search,expected] of [
 ['/index.html','',false],['/index','?sample=1',false],['/products.html','',false],
 ['/offers.html','',false],['/setup.html','',false],['/financial-overview.html','',false],
 ['/control-center','',false],['/orders','?sample=1',true],['/control-center','?sample=1',true],
 ['/complaints','?sample=1&test=1',false],['/workspace-preview.html','',true]
]){
 const links=['/','products.html','offers.html','orders.html','control-center.html'].map(href=>({href,getAttribute(){return this.href},setAttribute(k,v){this.href=v}}));
 const document={readyState:'complete',documentElement:{},querySelectorAll:()=>links};
 vm.runInNewContext(script.replace(/^import .*;\n/gm,''),{document,window:{},mountNavigationIcons(){},sampleReviewContext,mountPreviewNavigation,mountAdminHomeNavigation,location:{hostname:reviewHost,pathname,search}});
 assert.deepEqual(links.map(l=>l.href),expected?['workspace-preview.html','products.html','offers.html','orders.html?sample=1','control-center.html?sample=1']:['index.html','products.html','offers.html','orders.html','control-center.html'],pathname+search);
}
console.log('PASS: actual motion startup never redirects authenticated home/private pages; explicit sample flow preserves original tools.');

// Exact sibling route parity from the original workspace categories.
const {toolNavigationMarkup,toolForPath,mountToolNavigation,isLegacyNavigation}=await import('../workspace-tool-nav.mjs');
const expectedGroups=[
 ['orders','payments','billing','complaints','customers','notifications'],
 ['products','inventory','costs','offers'],
 ['sales','profit','expenses'],
 ['controls','delivery','restrictions'],
 ['health','monitoring','backup','environment','setup']
];
assert.deepEqual(groups.map(g=>g.tools.map(t=>t.id)),expectedGroups);
for(const current of tools){
 for(const hostname of ['leafy-panda-558fad.netlify.app','deploy-preview-44--leafy-panda-558fad.netlify.app','ve-test-workspace--leafy-panda-558fad.netlify.app']){
  for(const search of ['', '?sample=1','?sample=1&test=1']){
   for(const pathname of ['/'+current.path,'/'+current.path.slice(0,-5)]){
    const html=toolNavigationMarkup({hostname,pathname,search});
    assert.equal(toolForPath(pathname)?.id,current.id);
    if(current.id==='dashboard'){assert.equal(html,'');continue;}
    const sample=sampleReviewContext(hostname,pathname,search);
    const expected=expectedGroups.find(g=>g.includes(current.id)).filter(id=>id!==current.id).map(id=>{
     const t=tools.find(t=>t.id===id);
     return sample&&!['products','billing','offers','setup'].includes(id)?t.path+'?sample=1':t.path;
    });
    assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),[sample?'workspace-preview.html':'index.html',...expected],current.id+' '+hostname+search);
    assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
    assert.doesNotMatch(html,/All tools|ve-tn-groups|<details|workspace-preview\.html\?tool=/);
   }
  }
 }
}
for(const route of ['/','/index.html','/admin-login.html','/not-a-tool.html'])assert.equal(toolNavigationMarkup({hostname:'leafy-panda-558fad.netlify.app',pathname:route}),'');
const protectedEditor=read('products.html');
assert.match(protectedEditor,/<script type="module" src="workspace-tool-nav\.mjs"><\/script>/);
assert.match(protectedEditor,/<script src="admin-auth\.js"><\/script>/);
assert.match(protectedEditor,/src="admin\.js\?v=7"/);
assert.match(read('workspace-tool-nav.css'),/@media\(max-width:630px\)/);
assert.match(read('workspace-tool-nav.css'),/@media print/);
assert.match(read('workspace-tool-nav.css'),/prefers-reduced-motion:reduce/);
assert.match(script,/import '\.\/workspace-tool-nav\.mjs'/);
assert.doesNotMatch(read('workspace-tool-nav.mjs'),/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|preventDefault|sendBeacon)\b/);
let inserted,style;
const doc={querySelector:()=>null,head:{append(el){style=el}},createElement(tag){return {tag,setAttribute(k,v){this[k]=v}}}};
const makeLink=(href,text,id='')=>({href,textContent:text,id,hidden:false,classes:[],getAttribute(){return this.href},classList:{contains(){return false},add(c){this.owner.classes.push(c)} }});
const links=[makeLink('index.html','All tools'),makeLink('offers.html','Offers'),makeLink('payments.html','Payments'),makeLink('setup.html','GitHub Login','setupLink'),makeLink('setup.html','GitHub connection'),makeLink('https://example.com','Orders'),makeLink('orders.html','Orders','workflowAction'),makeLink('index.html','Vishwakarma Enterprises Admin workspace')];
for(const link of links)link.classList.owner=link;
const header={after(el){inserted=el},querySelectorAll(){return links}};
doc.querySelector=selector=>selector==='body > header'?header:null;
mountToolNavigation(doc,{hostname:'leafy-panda-558fad.netlify.app',pathname:'/orders.html',search:''});
assert.deepEqual(links.map(l=>l.hidden),[true,true,true,false,false,false,false,false]);
assert.equal(inserted.tag,'nav');assert.equal(inserted['aria-label'],'Daily operations navigation');assert.equal(style.href,'workspace-tool-nav.css');
assert.match(inserted.innerHTML,/href="payments.html"/);assert.doesNotMatch(inserted.innerHTML,/href="(?:orders|offers|finance)\.html"/);
assert.equal(isLegacyNavigation('control-center.html','← Controls'),true);
assert.equal(isLegacyNavigation('/system-health?sample=1','System health ↗'),true);
console.log('PASS: exact original category siblings only (current tool excluded), expanded route/context cases, protected editor integration, legacy shortcut suppression, GitHub action preservation, mobile and print rules.');

// The reviewed non-protected tool pages suppress legacy links in the source,
// before JavaScript, GSAP, data requests, or translated labels can affect them.
for(const tool of tools.filter(t=>!['dashboard','products'].includes(t.id))){
 const html=read(tool.path);
 const head=html.slice(0,html.indexOf('</head>'));
 assert.match(head,/<link rel="stylesheet" href="workspace-tool-nav\.css">/);
 assert.match(head,/<link rel="stylesheet" href="admin-language\.css">/);
 assert.match(head,/<script type="module" src="workspace-tool-nav\.mjs"><\/script>/);
 const header=html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0]||'';
 for(const a of header.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)){
  const attrs=a[1],href=attrs.match(/\bhref="([^"]+)"/)?.[1];
  const label=a[2].replace(/<[^>]+>/g,'').trim();
  const legacy=!/\bid="/.test(attrs)&&isLegacyNavigation(href,label);
  assert.equal(/\bve-tn-superseded\b/.test(attrs),legacy,tool.path+' '+label);
  if(legacy)assert.match(attrs,/\bhidden\b/,tool.path+' '+label);
 }
}
const stableCSS=read('workspace-tool-nav.css');
assert.match(stableCSS,/body>header a\.ve-tn-superseded\[hidden\]\{display:none!important\}/);
assert.match(stableCSS,/grid-auto-columns:minmax\(0,1fr\)/);
assert.match(stableCSS,/@media\(max-width:1179px\)/);
for(const selector of ['.ve-ops-nav','.chip.unconfirmed','.chip.confirmed','.chip.ready','.chip.out_for_delivery','.chip.completed','.chip.cancelled','.notice-toast','.total-preview','.empty-symbol','.wa-reminder']){
 assert.ok(css.includes(selector),'Missing dark-mode surface '+selector);
}
console.log('PASS: first-paint legacy navigation suppression on reviewed tool pages, responsive aligned category nav, and dark order state surface rules.');
for(const selector of ['.ve-payments .row-actions button:not(.wa-reminder)','.ve-inventory .pill.LOW','.ve-complaints :is(.title-row,.filters,.paging) button','.ve-delivery-manager .draft-badge','.status.healthy','.monitor-badge.attention','.ve-backup-center .recovery-warning','.ve-environment-manager .health-card .connection','.ve-report .stock-chip']){
 assert.ok(css.includes(selector),'Missing audited dark surface '+selector);
}
console.log('PASS: additional audited dark state surfaces in inventory, complaints, monitoring, delivery, finance, backups, environment and dashboard.');
