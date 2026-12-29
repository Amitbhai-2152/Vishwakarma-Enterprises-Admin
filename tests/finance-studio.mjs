import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const contracts={
 costs:'refresh demo error loading workspace total recorded missing search filter resultCount archived list prev pageLabel next editor editForm editName editVariant close current amount unknown editError save history',
 expenses:'month demo status workspace total period count largest largestAmount form amount category date method note save chart refresh history prev page next correct correctForm correctLabel correctionStatus reason cancel confirm',
 sales:'export demo range from to error loading report period fresh metrics group trend trendSummary trendTable donut statuses channels methods subtotal products missing'
};
for(const [page,ids] of Object.entries(contracts)){
 const html=read(page+'.html');
 for(const id of ids.split(' '))assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,page+':'+id);
 assert.match(html,/workspace-assets\/business-logo\.png/);
 assert.match(html,/admin-theme\.js\?v=32d1/);
 assert.match(html,/data-ve-theme-toggle/);
 assert.match(html,/finance-studio\.mjs\?v=32e1/);
 assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
 assert.match(html,new RegExp('src="'+page+'\\.mjs"'));
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
}
const js=read('finance-studio.mjs'),css=read('finance-studio.css'),sales=read('sales.mjs'),toml=read('netlify.toml');
assert.match(js,/gsap\.timeline/);assert.match(js,/IntersectionObserver/);assert.match(js,/ctx\.revert/);assert.match(js,/pref\.matches/);assert.doesNotMatch(js,/\b(fetch|localStorage|sessionStorage|XMLHttpRequest)\b/);
assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-ve-theme=dark/);assert.match(css,/animation-timeline:view/);
assert.match(sales,/data-ve-theme/);assert.match(sales,/chartTheme\(\)\.label/);
for(const page of Object.keys(contracts))for(const suffix of ['.html','']){
 const block=toml.split('for = "/'+page+suffix+'"')[1].split('[[headers]]')[0];
 assert.match(block,/font-src 'self'/);assert.match(block,/connect-src 'self'/);assert.match(block,/form-action 'none'/);
}
console.log('PASS: three finance studio routes, form IDs, original logo, theme, isolated GSAP, responsive/reduced motion and existing same-origin restrictions.');
