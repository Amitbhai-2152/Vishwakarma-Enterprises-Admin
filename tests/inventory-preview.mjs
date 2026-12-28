import assert from 'node:assert/strict';import fs from 'node:fs';
const elements=new Map(),html=fs.readFileSync(new URL('../inventory.html',import.meta.url),'utf8');
class Elem{constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.hidden=false;this.events={};}set textContent(v){this._text=String(v);}get textContent(){return this._text;}append(...c){this.children.push(...c);if(this.tag==='select'&&!this.value&&c.length)this.value=c[0].value;}replaceChildren(){this.children=[];}focus(){}addEventListener(n,fn){this.events[n]=fn;}}
for(const m of html.matchAll(/id="([^"]+)"/g))elements.set(m[1],new Elem());
const $=id=>{assert(elements.has(id),id);return elements.get(id);};
globalThis.document={getElementById:$,createElement:tag=>new Elem(tag)};globalThis.location={origin:'https://leafy-panda-558fad.netlify.app'};globalThis.fetch=()=>{throw Error('No preview network allowed');};
$('workspace').hidden=true;await import('../inventory.mjs?production');assert.equal($('workspace').hidden,true);assert.equal($('disabled').hidden,false);
globalThis.location.origin='https://deploy-preview-36--leafy-panda-558fad.netlify.app';$('filter').value='ALL';$('kind').value='COUNT';await import('../inventory.mjs?preview');
assert.equal($('workspace').hidden,false);assert.equal($('tracked').textContent,'4 / 6');assert.equal($('unknown').textContent,'2');assert.equal($('low').textContent,'2');assert.equal($('stocks').children.length,6);
$('complete').onclick();assert.match($('autoStatus').textContent,/1 sample/);assert.match($('message').textContent,/deducted once/);
$('complete').onclick();assert.match($('message').textContent,/Already processed/);
$('variant').value=JSON.stringify(['DEMO-P04','Example','500 L',0,'piece']);$('kind').value='COUNT';$('quantity').value='5';$('entry').onsubmit({preventDefault(){}});assert.equal($('tracked').textContent,'5 / 6');assert.equal($('unknown').textContent,'1');
$('search').value='Astral';$('search').events.input();assert.equal($('stocks').children.length,1);
$('reset').onclick();assert.equal($('tracked').textContent,'4 / 6');assert.equal($('stocks').children.length,6);assert.equal($('unknown').textContent,'2');
console.log('PASS: production disabled, fictional preview, stock update, exact variant search, order repeat, reset and zero network calls.');
