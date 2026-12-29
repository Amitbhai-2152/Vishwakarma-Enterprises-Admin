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
