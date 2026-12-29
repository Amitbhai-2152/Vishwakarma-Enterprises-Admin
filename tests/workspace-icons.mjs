import assert from 'node:assert/strict';
import {groups,tools,iconMarkup} from '../workspace-model.mjs';
import {routeIcon,iconKeys} from '../workspace-icons.mjs';
assert.equal(tools.length,21);
assert.equal(new Set(tools.map(t=>t.icon)).size,21);
for(const t of tools){
 assert.equal(routeIcon(t.path),t.icon,t.id);
 assert.equal(routeIcon('/'+t.path.replace('.html','')),t.icon,t.id);
 const svg=iconMarkup(t.icon);
 assert.match(svg,/viewBox="0 0 24 24"/);
 assert.match(svg,/aria-hidden="true" focusable="false"/);
 assert.match(svg,/<path d="[^"]+"/);
 assert.doesNotMatch(svg,/<script|https?:|on[a-z]+=/i);
}
for(const g of groups)assert.ok(iconKeys.includes(g.id));
for(const invalid of ['__proto__','constructor','https://evil.example/orders.html','//evil.example','orders.html?bad','<img>'])assert.equal(routeIcon(invalid),'');
assert.equal(iconMarkup('<img>'),'');
assert.equal(routeIcon('#history'),'clock');
console.log('PASS: 21 unique semantically mapped icons, five group icons, decorative SVG semantics, fixed route matching and invalid input rejection.');
