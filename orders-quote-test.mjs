import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {originalEstimate,confirmationAmounts} from './orders-quote.mjs';
const path=fs.existsSync('apps-script/OrdersProduction.gs')?'apps-script/OrdersProduction.gs':'apps-script/Orders.gs';
const production=path.includes('Production');
const ctx=vm.createContext({Date});
vm.runInContext(fs.readFileSync(path,'utf8'),ctx);
const fixtures=[
 ['fixed','delivery',0,1900,50,1950,5000,195000,'50.00'],
 ['free','delivery',0,1900,0,1900,0,190000,'0.00'],
 ['manual','delivery',0,1900,'Pending confirmation','Pending confirmation',null,null,''],
 ['legacy blank','delivery',0,1900,'','',null,null,''],
 ['missing price','delivery',1,0,'Pending confirmation','Pending confirmation',null,null,''],
 ['pickup','pickup',0,1900,0,1900,0,190000,'0.00'],
 ['pickup incomplete','pickup',1,0,0,'Pending confirmation',0,null,'0.00'],
 ['mismatch','delivery',0,1900,50,1900,null,null,''],
 ['text amount','delivery',0,1900,'50',1950,null,null,''],
 ['negative','delivery',0,1900,-50,1850,null,null,''],
 ['pickup bad fee','pickup',0,1900,50,1950,0,null,'0.00'],
];
for(const [name,method,missing,net,fee,total,wantedFee,wantedTotal,field] of fixtures){
 const r=Array(21).fill('');Object.assign(r,{0:'VE-000001',1:1,2:'VE-ABCDEFG1',3:new Date('2026-12-18T00:00:00Z'),5:'Sample',6:'0000000000',7:method,10:net,11:missing,12:0,13:net,14:fee,15:total,17:'UNCONFIRMED',18:'[{"name":"Sample","quantity":1,"amountPaise":190000}]'});
 const source={row:r,index:2},history=[];
 const before=JSON.stringify(r);
 const list=ctx.summary(source,history);
 const detail=ctx.detail(source,history,{getRange:()=>({getValue:()=>r[18]})});
 for(const o of [list,detail]){
  assert.equal(o.estimatedDeliveryPaise,wantedFee,name+' bridge fee');
  assert.equal(o.estimatedTotalPaise,wantedTotal,name+' bridge total');
  assert.deepEqual(originalEstimate(o),{net:net*100,fee:wantedFee,total:wantedTotal},name+' UI quote');
  assert.deepEqual(confirmationAmounts(o),{items:missing?'':net.toFixed(2),delivery:field},name+' UI confirmation');
  assert.equal(o.totalPaise,null,name+' never confirmed by quote');
 }
 assert.equal(JSON.stringify(r),before,name+' immutable register');
 const actual=ctx.summary(source,[{revision:1,status:'CONFIRMED',itemsPaise:170000,deliveryPaise:method==='pickup'?0:8000,totalPaise:method==='pickup'?170000:178000}]);
 assert.equal(actual.estimatedTotalPaise,wantedTotal);
 assert.equal(actual.totalPaise,method==='pickup'?170000:178000);
}
assert.equal(confirmationAmounts({method:'delivery',missing:0,estimatePaise:100000}).delivery,'','old bridge never infers free');
assert.equal(originalEstimate({method:'pickup',missing:0,estimatePaise:100000}).total,100000,'old bridge pickup');
assert.equal(originalEstimate({method:'delivery',missing:0,estimatePaise:100000,estimatedDeliveryPaise:5000,estimatedTotalPaise:100000}).fee,null,'UI rejects inconsistent response');
if(!production){
 const props={ORDERS_API_KEY:'a'.repeat(64),ORDERS_SHEET_ID:'abc'.repeat(10)};
 ctx.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]})};
 ctx.SpreadsheetApp={openById:id=>({getId:()=>id,getName:()=> 'Vishwakarma Enterprises – Estimate Register',getSheetByName:()=>{throw Error('must not access production')}})};
 assert.throws(()=>ctx.openOrders(),/UNCONFIGURED/);
 assert.throws(()=>ctx.setupOrders(),/UNCONFIGURED/);
}
console.log('PASS: '+fixtures.length+' '+(production?'production':'TEST')+' original quote cases; old bridge compatibility, immutable source, separate confirmed values, TEST binding guard.');
