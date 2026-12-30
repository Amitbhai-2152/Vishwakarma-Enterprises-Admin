import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages=['index','workspace-preview','financial-overview','orders','payments','inventory'];
for(const page of pages){
  const html=read(page+'.html');
  assert.equal((html.match(/data-ve-theme-toggle/g)||[]).length,1,page);
  assert.match(html,/aria-label="Dark mode" aria-pressed="false" hidden/);
  assert.match(html,/admin-theme\.css\?v=32d1/);
  assert.match(html,/admin-theme\.js\?v=32d1/);
}
const html=read('inventory.html');
for(const id of ['disabled','disabledMessage','workspace','reset','notice','automationPanel','automationHint','automationState','autoPending','autoSaved','autoTime','autoMessage','autoReview','pauseAuto','tracked','low','unknown','recount','search','filter','stocks','prev','page','next','entry','variant','kind','entryHelp','unit','quantity','note','purchaseFields','supplier','invoice','save','addBatch','batchPanel','batchCount','batchRows','saveBatch','clearBatch','message','autoPanel','complete','autoStatus','replenish','history','historyTitle','recent']){
 assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
}
assert.match(html,/workspace-assets\/business-logo\.png/);
assert.match(html,/inventory\.mjs/);
assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
const motion=read('inventory-motion.mjs');
assert.match(motion,/gsap\.timeline/);assert.match(motion,/gsap\.quickTo/);assert.match(motion,/IntersectionObserver/);assert.match(motion,/ctx\.revert/);assert.doesNotMatch(motion,/\b(fetch|localStorage|sessionStorage|XMLHttpRequest)\b/);
const css=read('admin-theme.css');assert.match(css,/@media screen/);assert.match(css,/prefers-reduced-motion/);
function mount({path='/inventory',saved=null,system=false,blocked=false}={}){
 const root={dataset:{}},attrs={},handlers={},winHandlers={},mediaHandlers={};let gets=0,sets=0,stored=saved;
 const btn={hidden:true,setAttribute:(k,v)=>attrs[k]=v,addEventListener:(k,v)=>handlers[k]=v};
 const media={matches:system,addEventListener:(k,v)=>mediaHandlers[k]=v};
 vm.runInNewContext(read('admin-theme.js'),{
  document:{documentElement:root,readyState:'complete',querySelectorAll:()=>[btn]},
  location:{pathname:path},window:{matchMedia:()=>media,addEventListener:(k,v)=>winHandlers[k]=v},
  localStorage:{getItem:()=>{gets++;if(blocked)throw Error('blocked');return stored},setItem:(k,v)=>{sets++;if(blocked)throw Error('blocked');stored=v}}
 });
 return {root,attrs,btn,click:()=>handlers.click(),get stored(){return stored},get gets(){return gets},get sets(){return sets},system:(value)=>{media.matches=value;mediaHandlers.change()},storage:value=>winHandlers.storage({key:'ve-admin-theme-v1',newValue:value}),resume:(value,persisted=true)=>{stored=value;winHandlers.pageshow?.({persisted})}};
}
let a=mount();assert.equal(a.root.dataset.veTheme,'light');assert.equal(a.btn.hidden,false);a.system(true);assert.equal(a.root.dataset.veTheme,'dark');a.click();assert.equal(a.stored,'light');assert.equal(a.attrs['aria-pressed'],'false');a.system(true);assert.equal(a.root.dataset.veTheme,'light');a.storage('dark');assert.equal(a.root.dataset.veTheme,'dark');
let b=mount({saved:'dark'});assert.equal(b.root.dataset.veTheme,'dark');b.click();assert.equal(b.stored,'light');
let c=mount({path:'/workspace-preview.html',saved:'dark'});c.click();assert.equal(c.gets,0);assert.equal(c.sets,0);assert.equal(c.root.dataset.veTheme,'dark');
let d=mount({blocked:true,system:true});d.click();assert.equal(d.root.dataset.veTheme,'light');d.resume('dark');assert.equal(d.root.dataset.veTheme,'light');
let e=mount({saved:'light'});e.resume('dark',false);assert.equal(e.root.dataset.veTheme,'light');e.resume('dark');assert.equal(e.root.dataset.veTheme,'dark');assert.equal(e.sets,0);
c.resume('light');assert.equal(c.gets,0);assert.equal(c.root.dataset.veTheme,'dark');
console.log('PASS: six opt-in pages, stock form contracts, GSAP motion isolation, system preference, persistent theme, storage sync, blocked storage and storage-free home sample.');
