import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages={
 'backup-center':['archive','backup-center.mjs','total','progress','workspace'],
 'environment-manager':['environments','environment-manager.js','chooseTest','chooseProd','workspace'],
 'system-health':['pulse','system-health.mjs','scan','total','progress'],
 monitoring:['radar','monitoring.mjs','refresh','headline','scheduledAt'],
 setup:['connection','admin-auth.js','start','logoutBtn','status'],
 'staff-price-code':['vault','staff-price-code.js','code','copy','secret-panel','progress'],
 finance:['ledger','finance.mjs','query','workspace','captured','exceptions']
};
for(const [page,[art,script,...ids]] of Object.entries(pages)){
 const html=read(page+'.html');
 assert.match(html,/workspace-assets\/business-logo\.png/);
 assert.match(html,/admin-theme\.js\?v=32d1/);
 assert.match(html,/data-ve-theme-toggle/);
 assert.match(html,/maintenance-studio\.mjs\?v=32g1/);
 assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
 assert.ok(html.includes('src="'+script),page);
 assert.ok(html.includes('class="maint-art art-'+art+'" aria-hidden="true"'),page);
 for(const id of ids)assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,page+':'+id);
}
const css=read('maintenance-studio.css'),js=read('maintenance-studio.mjs'),toml=read('netlify.toml');
assert.match(css,/data-ve-theme=dark/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/max-width:480px/);assert.match(css,/@media print/);assert.match(css,/pointer-events:none/);
assert.match(js,/gsap\.timeline/);assert.match(js,/gsap\.matchMedia/);assert.match(js,/observer\.disconnect/);assert.match(js,/controller\.abort/);assert.doesNotMatch(js,/workspace-preview\.html/);assert.doesNotMatch(js,/\b(fetch|localStorage|sessionStorage|XMLHttpRequest|clipboard)\b/);
for(const page of Object.keys(pages).filter(p=>p!=='setup'))for(const suffix of ['.html','']){
 const block=toml.split('for = "/'+page+suffix+'"')[1].split('[[headers]]')[0];
 assert.match(block,/font-src 'self'/);assert.match(block,/form-action 'none'/);
}
assert.match(read('staff-price-code.html'),/id="secret-panel" hidden/);
assert.match(read('setup.html'),/html\.ve-auth-pending body\{visibility:hidden\}/);
console.log('PASS: seven maintenance screens, existing ID/control contracts, local logo/theme/motion, preview links, private code gate and preserved route security.');
