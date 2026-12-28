import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(new URL('../financial-overview.html',import.meta.url),'utf8'),elements=new Map();
class Elem{constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.hidden=false;this.classList={toggle(){}};}append(...c){this.children.push(...c);}replaceChildren(){this.children=[];}setAttribute(){}addEventListener(){}querySelectorAll(){return [];}getContext(){return null;}click(){}}
for(const m of html.matchAll(/id="([^"]+)"/g)){assert(!elements.has(m[1]));elements.set(m[1],new Elem());}
let network=0,exported;
const $=id=>{assert(elements.has(id),id);return elements.get(id);},ctx=vm.createContext({document:{getElementById:$,createElement:t=>new Elem(t)},location:{origin:'https://example.invalid'},window:{addEventListener(){}},Intl,Date,Blob,URL:{createObjectURL:b=>{exported=b;return 'blob:fixture';},revokeObjectURL(){}},setTimeout(){},fetch(){network++;throw Error('preview cannot call network');}});
vm.runInContext(fs.readFileSync(new URL('../financial-overview.mjs',import.meta.url),'utf8'),ctx);
await new Promise(r=>setImmediate(r));assert.equal($('demo').hidden,false);assert.equal($('report').hidden,false);assert.equal($('expenseWarning').hidden,true);assert.notEqual($('expenseTotal').textContent,'—');assert($('expenseCategories').children.length>0);assert($('expenseMonths').children.length>0);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),range:{from:'2025-12-01',to:'2025-12-26'}})",ctx);
assert.notEqual($('afterExpenses').textContent,'—');assert.match($('afterHint').textContent,/Estimated product profit/);assert.equal($('marginSplit').children.length,2);
$('export').onclick();const csv=await exported.text();assert.match(csv,/FICTIONAL PREVIEW/);assert.match(csv,/Actual net profit/);assert.match(csv,/Operating expenses/i);
vm.runInContext("render(demo({from:'2025-12-26',to:'2025-12-26'}))",ctx);
assert.equal($('afterExpenses').textContent,'—');assert.match($('afterHint').textContent,/complete buying costs/);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),expenses:null,expensesStatus:'DISABLED',afterRecorded:null})",ctx);
assert.equal($('expenseTotal').textContent,'—');assert.equal($('expenseWarning').textContent,'This website is disabled for now.');assert.equal($('afterExpenses').textContent,'—');
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),expenses:null,expensesStatus:'UNAVAILABLE',afterRecorded:null})",ctx);
assert.match($('expenseWarning').textContent,/unavailable/);assert.equal($('expenseCategories').children.length,0);assert.equal(network,0);
console.log('PASS: preview zero network calls, complete/partial margins, expense bars, disabled/failed states, net-profit warning and aggregate CSV.');
