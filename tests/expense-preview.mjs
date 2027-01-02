import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {randomUUID} from 'node:crypto';
const html=fs.readFileSync(new URL('../expenses.html',import.meta.url),'utf8'),elements=new Map();
class Elem{removeAttribute(){}constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.hidden=false;this.open=false;}append(...c){this.children.push(...c);}replaceChildren(){this.children=[];}setAttribute(){}addEventListener(){}showModal(){this.open=true;}close(){this.open=false;}}
for(const m of html.matchAll(/id="([^"]+)"/g))elements.set(m[1],new Elem());
const $=id=>elements.get(id),ctx=vm.createContext({...languageUI,document:{getElementById:$,createElement:t=>new Elem(t)},location:{origin:'https://example.invalid'},Intl,Date,structuredClone,crypto:{randomUUID},fetch(){throw Error('preview cannot call network');}});
vm.runInContext(fs.readFileSync(new URL('../expenses.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,''),ctx);
await new Promise(r=>setImmediate(r));assert.match($('total').textContent,/2,300/);assert.equal($('count').textContent,2);assert.equal($('category').children.length,8);
$('amount').value='100.25';$('category').value='FUEL';$('method').value='CASH';$('note').value='sample';await $('form').onsubmit({preventDefault(){}});assert.match($('total').textContent,/2,400.25/);assert.equal($('count').textContent,3);
const current=$('history').children.find(x=>x.children[0].children[0].textContent.includes('100.25'));current.children[1].onclick();assert.equal($('correct').open,true);$('reason').value='mistake';await $('correctForm').onsubmit({preventDefault(){}});assert.match($('total').textContent,/2,300/);assert.equal($('count').textContent,2);assert.equal($('history').children.length,3);assert.equal($('correct').open,false);
console.log('PASS: preview quick expense, category totals, correction, history preservation and zero network calls.');
