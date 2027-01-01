// Executes the actual review checkout module, not merely the authorization adapter.
import assert from 'node:assert/strict';
const values=new Map();
Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
  getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)
}});
const nodes=new Map();
function element(){
  return {hidden:false,innerHTML:'',textContent:'',dataset:{},classList:{add(){},remove(){},toggle(){}},
    setAttribute(){},scrollIntoView(){},focus(){},querySelector(){return element();}};
}
const get=selector=>{if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector);};
const events=new Map();
globalThis.document={documentElement:{lang:'en'},body:element(),querySelector:get,querySelectorAll:()=>[],
 addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);}};
globalThis.window={addEventListener(){},matchMedia:()=>({matches:true})};
globalThis.location={search:'',origin:'https://preview.invalid',pathname:'/staff-checkout-review/index.html'};
globalThis.matchMedia=()=>({matches:true});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(_name,fn)=>fn()}}});
globalThis.fetch=()=>{throw Error('Unexpected network request in fictional preview');};
await import('../staff-checkout-review/js/cart.js');
// Let the async reference allocation and mock settings finish.
for(let i=0;i<50&&!get('#paper').innerHTML;i++)await new Promise(r=>setTimeout(r,10));
assert.ok(get('#paper').innerHTML.includes('DEMO-01'),'sample products render; alert: '+get('#alerts').textContent);
assert.ok(get('#actions').innerHTML.includes('offer-code'),'offer-code field renders');
assert.equal(get('#desk').hidden,false);
assert.doesNotMatch(get('#steps').innerHTML,/data-retry/);
globalThis.FormData=class{get(key){return key==='code'?'STAFF-23456789':null;}};
for(const fn of events.get('submit')||[])await fn({target:{id:'offer-form',matches:()=>false},preventDefault(){}});
for(let i=0;i<50&&!get('#paper').innerHTML.includes('data-staff-line');i++)await new Promise(r=>setTimeout(r,10));
assert.ok(get('#paper').innerHTML.includes('data-staff-line'),'sample authorization enables selling price controls');
assert.match(get('#alerts').textContent,/shop mode unlocked|दुकान मोड चालू/i);
console.log('PASS: real checkout module initializes and renders sample cart and offer-code field.');
