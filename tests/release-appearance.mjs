import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const [file,paletteFn,scheduleFn,drawFn] of [
 ['financial-overview.mjs','overviewChartPalette','scheduleChartDraw','drawChart'],
 ['payments.mjs','paymentChartPalette','schedulePaymentDraw','draw']
]){
 const source=read(file),begin=source.indexOf('function '+paletteFn+'('),end=source.indexOf('function '+drawFn+'(',begin);
 assert(begin>=0&&end>begin);
 let paints=0;const frames=[],root={dataset:{veTheme:'light'}};
 const ctx=vm.createContext({document:{documentElement:root},window:{requestAnimationFrame:fn=>frames.push(fn)},[drawFn]:()=>paints++});
 vm.runInContext(source.slice(begin,end),ctx);
 const light=vm.runInContext(paletteFn+'()',ctx);
 root.dataset.veTheme='dark';const dark=vm.runInContext(paletteFn+'()',ctx);
 assert.notEqual(light.label,dark.label);assert.equal(dark.label,'#c4cdd8');
 for(let i=0;i<20;i++)vm.runInContext(scheduleFn+'()',ctx);
 assert.equal(frames.length,1);frames.shift()();assert.equal(paints,1);
 vm.runInContext(scheduleFn+'()',ctx);frames.shift()();assert.equal(paints,2);
 ctx.window.requestAnimationFrame=null;vm.runInContext(scheduleFn+'()',ctx);assert.equal(paints,3);
 assert.match(source,/attributeFilter:\['data-ve-theme'(?:,'lang')?\]/);
 if(file==='payments.mjs')assert.match(source,/attributeFilter:\['data-ve-theme','lang'\]/);
}
assert.match(read('motion-system.mjs'),/ctx\.conditions\.fine&&'IntersectionObserver'in window\)observe\(hero/);
assert.match(read('workspace-shell.mjs'),/preview\?previewDestination\(t\.id,location\.hostname\)/);
assert.match(read('admin-theme.css'),/touch-action:manipulation/);
assert.match(read('admin-theme.css'),/@media\(hover:none\) and \(pointer:coarse\)/);
const overview=read('financial-overview.mjs');
const buttons=['today','week','month','year'].map(range=>({dataset:{range},classList:{toggle(name,active){assert.equal(name,'active');this.active=active;}},setAttribute(name,value){assert.equal(name,'aria-pressed');this.pressed=value;}}));
const start=overview.indexOf('function selectReportPreset('),end=overview.indexOf('function preset(',start);
const presetVM=vm.createContext({$:()=>({querySelectorAll:()=>buttons})});
vm.runInContext(overview.slice(start,end),presetVM);
vm.runInContext("selectReportPreset('week')",presetVM);assert.deepEqual(buttons.map(b=>b.pressed),['false','true','false','false']);
vm.runInContext('selectReportPreset(null)',presetVM);assert(buttons.every(b=>b.pressed==='false'&&!b.classList.active));
console.log('PASS: theme-aware chart palettes, one redraw per frame, no-runtime fallback, touch motion budget, isolated review navigation and touch CSS.');
