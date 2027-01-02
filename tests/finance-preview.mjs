import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
const html=fs.readFileSync(new URL('../finance.html',import.meta.url),'utf8');
const elements=new Map();
class Elem{setAttribute(){}removeAttribute(){}
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.hidden=false;this.open=false;this.classList={toggle(){}};}
 append(...children){this.children.push(...children);for(const c of children)if(c.id)elements.set(c.id,c);}
 replaceChildren(){this.children=[];}
 scrollIntoView(){}
}
for(const m of html.matchAll(/id="([^"]+)"/g))elements.set(m[1],new Elem());
const context=vm.createContext({...languageUI,document:{getElementById:id=>elements.get(id),createElement:tag=>new Elem(tag)},location:{origin:'https://example.invalid'},Intl,Date,structuredClone,crypto:{randomUUID},fetch(){throw Error('preview network forbidden');}});
vm.runInContext(fs.readFileSync(new URL('../finance.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,''),context);
await new Promise(r=>setImmediate(r));
const $=id=>elements.get(id);
assert.equal($('captured').textContent,1);assert.equal($('exceptions').textContent,1);
await $('orders').children[0].children[1].onclick();
assert.match($('profit').textContent,/250/);assert.equal($('advanced').open,false);assert.equal($('history').children.length,1);
await $('orders').children[1].children[1].onclick();assert.equal($('profit').textContent,'—');assert.equal($('estimate').children[0].children[0].textContent,'PVC pipe');
$('line-0').value='150';$('line-1').value='500';$('evidence').value='Fixture invoice';$('reason').value='Correction';$('reviewed').checked=true;
await $('snapshot').onsubmit({preventDefault(){}});
assert.match($('profit').textContent,/250/);assert.equal($('history').children.length,2);assert.equal($('exceptions').textContent,0);
await $('orders').children[1].children[1].onclick();assert.equal($('history').children.length,2);
console.log('PASS: preview complete and missing order, simple view, manual correction, exact history counts, reopening, zero network calls.');
