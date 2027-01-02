import * as languageUI from '../admin-language-dynamic.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(new URL('../financial-overview.html',import.meta.url),'utf8'),elements=new Map();
class Elem{removeAttribute(){}constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.hidden=false;this.classList={toggle(){}};}append(...c){this.children.push(...c);}replaceChildren(){this.children=[];}setAttribute(){}addEventListener(){}querySelectorAll(){return [];}getContext(){return null;}click(){}}
for(const m of html.matchAll(/id="([^"]+)"/g)){assert(!elements.has(m[1]));elements.set(m[1],new Elem());}
let network=0,exported;
const $=id=>{assert(elements.has(id),id);return elements.get(id);},ctx=vm.createContext({...languageUI,document:{getElementById:$,createElement:t=>new Elem(t)},location:{origin:'https://example.invalid'},window:{addEventListener(){}},Intl,Date,Blob,URL:{createObjectURL:b=>{exported=b;return 'blob:fixture';},revokeObjectURL(){}},setTimeout(){},fetch(){network++;throw Error('preview cannot call network');}});
vm.runInContext(fs.readFileSync(new URL('../financial-overview.mjs',import.meta.url),'utf8').replace(/^import \{ui,parts,writeUI,setUI,localText\} from '\.\/admin-language-dynamic\.mjs';\r?\n/m,''),ctx);
await new Promise(r=>setImmediate(r));assert.equal($('demo').hidden,false);assert.equal($('report').hidden,false);assert.equal($('expenseWarning').hidden,true);assert.notEqual($('expenseTotal').textContent,'—');assert($('expenseCategories').children.length>0);assert($('expenseMonths').children.length>0);assert.equal($('stockData').hidden,false);assert.equal($('stockLow').textContent,'2');assert.equal($('stockOut').textContent,'1');assert.equal($('stockUnknown').textContent,'2');assert.equal($('stockRecount').textContent,'1');assert.match($('quickStock').textContent,/3 low/);assert.equal($('orderBreakdown').children.length,6);assert.equal($('collectionPercent').textContent,'71%');assert($('trendData').children.length>0);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),range:{from:'2025-12-01',to:'2025-12-26'}})",ctx);
assert.notEqual($('afterExpenses').textContent,'—');assert.match($('afterHint').textContent,/Estimated product profit/);assert.equal($('marginSplit').children.length,2);
vm.runInContext("{const d=demo({from:'2025-12-01',to:'2025-12-26'});d.sales.serviceTotals={orders:1,revenue:10000,unclassifiedOrders:0,byService:[]};render(d);}",ctx);assert.match($('afterHint').textContent,/Estimated profit/);assert.doesNotMatch($('afterHint').textContent,/product profit/);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),range:{from:'2025-12-01',to:'2025-12-26'}})",ctx);
$('export').onclick();const csv=await exported.text();assert.match(csv,/FICTIONAL PREVIEW/);assert.match(csv,/Actual net profit/);assert.match(csv,/Operating expenses/i);
vm.runInContext("render(demo({from:'2025-12-26',to:'2025-12-26'}))",ctx);
assert.equal($('afterExpenses').textContent,'—');assert.match($('afterHint').textContent,/complete buying costs/);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),expenses:null,expensesStatus:'DISABLED',afterRecorded:null})",ctx);
assert.equal($('expenseTotal').textContent,'—');assert.equal($('expenseWarning').textContent,'This website is disabled for now.');assert.equal($('afterExpenses').textContent,'—');
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),expenses:null,expensesStatus:'UNAVAILABLE',afterRecorded:null})",ctx);
assert.match($('expenseWarning').textContent,/unavailable/);assert.equal($('expenseCategories').children.length,0);assert.equal(network,0);
assert.equal(vm.runInContext("stockSummary(demoStock().rows.concat([{...demoStock().rows[0],variant:['ARCHIVED','Demo','25 mm',0,'piece'],archived:true}])).total",ctx),12);
assert.throws(()=>vm.runInContext("stockSummary([demoStock().rows[0],demoStock().rows[0]])",ctx));
assert.equal(vm.runInContext("trendSeries(demo({from:'2025-01-01',to:'2025-12-31'}).sales.daily).length",ctx),12);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),overview:null,expenses:null,afterRecorded:null})",ctx);
assert.equal($('profit').textContent,'—');assert.equal($('outstanding').textContent,'—');assert.equal($('collectionVisual').hidden,true);assert.equal($('stockData').hidden,false);
vm.runInContext("render({...demo({from:'2025-12-01',to:'2025-12-26'}),overview:{...demo({from:'2025-12-01',to:'2025-12-26'}).overview,payments:{confirmedTotal:0,confirmedNet:0,allNet:0,outstanding:0,periodNet:0,periodReceipts:0,periodRefunds:0,periodCorrections:0,refundDue:0}}})",ctx);
assert.equal($('collectionPercent').textContent,'No confirmed amount');assert.match($('outstanding').textContent,/₹0/);
console.log('PASS: preview zero network calls, complete/partial margins, expense bars, disabled/failed states, net-profit warning and aggregate CSV.');
