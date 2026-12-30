import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages={
  complaints:['chat','complaints.js','new','mode','draft'],
  offers:['ticket','offers.js','workspace','publish','editor','preview','confirm'],
  'delivery-manager':['route','delivery-manager.js','pricingBadge','workspace','confirmPhraseLabel'],
  'restriction-manager':['shield','restriction-manager.js','refresh','context','notice'],
  'control-center':['switch','control-center.js','reset','modeBadge','modeNotice','apply'],
};
for(const [page,[art,script,...ids]] of Object.entries(pages)){
  const html=read(page+'.html');
  assert.match(html,/workspace-assets\/business-logo\.png/);
  assert.match(html,/admin-theme\.js\?v=32d1/);
  assert.match(html,/data-ve-theme-toggle/);
  assert.match(html,/management-studio\.mjs\?v=32f1/);
  assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
  assert.ok(html.includes('src="'+script),page);
  assert.ok(html.includes('class="management-art art-'+art+'" aria-hidden="true"'),page);
  for(const id of ids)assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,page+':'+id);
}
const css=read('management-studio.css'),js=read('management-studio.mjs'),toml=read('netlify.toml');
assert.match(css,/data-ve-theme=dark/);
assert.match(css,/prefers-reduced-motion:reduce/);
assert.match(css,/max-width:570px/);
assert.match(css,/pointer-events:none/);
assert.match(js,/gsap\.timeline/);
assert.doesNotMatch(js,/workspace-preview\.html/);
assert.match(js,/gsap\.matchMedia/);
assert.match(js,/prefers-reduced-motion: no-preference/);
assert.match(js,/observer\.disconnect/);
assert.match(js,/events\.abort/);
assert.doesNotMatch(js,/\b(fetch|localStorage|sessionStorage|XMLHttpRequest)\b/);
for(const page of Object.keys(pages))for(const suffix of ['.html','']){
  const block=toml.split('for = "/'+page+suffix+'"')[1].split('[[headers]]')[0];
  assert.match(block,/font-src 'self'/);
  assert.match(block,/form-action 'none'/);
}
console.log('PASS: five management routes, existing control IDs, original logo, local motion, dark and reduced motion, existing security directives.');
