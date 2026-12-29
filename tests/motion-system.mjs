import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {tools,sampleReviewContext,mountPreviewNavigation,mountAdminHomeNavigation} from '../workspace-model.mjs';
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
console.log('PASS: shared GSAP coverage of 19 eligible routes plus workspace home/sample; no extra runtime copies, optional motion, reduced-motion fallback, scroll scrub and cleanup contracts.');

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

// Shared nav: all 20 original tool links on every tool route, not merely the
// workspace. The dashboard keeps its full existing sidebar/drawer.
const {toolNavigationMarkup,toolForPath,mountToolNavigation}=await import('../workspace-tool-nav.mjs');
for(const current of tools){
 for(const hostname of ['leafy-panda-558fad.netlify.app','deploy-preview-44--leafy-panda-558fad.netlify.app','ve-test-workspace--leafy-panda-558fad.netlify.app']){
  for(const search of ['', '?sample=1']){
   const pathname='/'+current.path,html=toolNavigationMarkup({hostname,pathname,search});
   assert.equal(toolForPath('/'+current.path.slice(0,-5))?.id,current.id);
   if(current.id==='dashboard'){assert.equal(html,'');continue;}
   const all=html.slice(0,html.indexOf('class="ve-tn-dashboard"'));
   for(const t of tools){
    const target=sampleReviewContext(hostname,pathname,search)&&!['products','billing','offers','setup'].includes(t.id)?t.path+'?sample=1':t.path;
    assert(all.includes('href="'+target+'"'),current.id+' -> '+t.id+' '+hostname+search);
   }
   assert.match(all,/aria-current="page"/);assert.equal((all.match(/aria-current="page"/g)||[]).length,1);
   assert(!all.includes('workspace-preview.html?tool='));
   assert.match(html,/All tools/);assert.match(html,/ve-tn-groups/);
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
let inserted,style,events={};
const doc={querySelector:()=>null,head:{append(el){style=el}},createElement(tag){return {tag,setAttribute(k,v){this[k]=v},querySelectorAll(){return []}}},addEventListener(k,v){events[k]=v}};
const oldText={nodeType:3,textContent:'All tools'},oldHome={textContent:'All tools',getAttribute(){return 'index.html'},childNodes:[oldText],querySelectorAll(){return []}};
const header={after(el){inserted=el},querySelectorAll(){return [oldHome]}};
doc.querySelector=selector=>selector==='body > header'?header:null;
mountToolNavigation(doc,{hostname:'leafy-panda-558fad.netlify.app',pathname:'/products.html',search:''});
assert.equal(oldText.textContent,'Workspace home');assert.equal(inserted.tag,'nav');assert.equal(inserted['aria-label'],'All management tools');assert.equal(style.href,'workspace-tool-nav.css');assert.match(inserted.innerHTML,/href="products.html" aria-current="page"/);assert.match(inserted.innerHTML,/href="finance.html"/);
console.log('PASS: every tool has complete same-origin navigation, active state, all groups, safe sample/auth contexts, protected editor integration, mobile and print rules.');
