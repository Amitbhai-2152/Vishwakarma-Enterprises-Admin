// Explicitly labelled isolated preview. This never changes live catalogue prices,
// real carts, real references, or the shop's active offer configuration.
const sample=[
  {id:'DEMO-01',brand:'Sample',name:{hi:'यूपीवीसी पाइप',en:'UPVC pipe'},size:'1"',price:450,qty:4},
  {id:'DEMO-02',brand:'Sample',name:{hi:'यूपीवीसी एल्बो',en:'UPVC elbow'},size:'1"',price:50,qty:4}
];
export const demoList=()=>sample.map(r=>({...r,occurrence:0,unit:'piece'}));
export const demoProducts=()=>sample.map(r=>({...r,unit:'piece',availability:'available',sizes:[{name:r.size,mrp:r.price}]}));
const common={active:true,startAt:null,endAt:null};
export const demoOffers={schemaVersion:1,offers:[
  {...common,id:'DEMO-AUTO',mode:'automatic',code:null,kind:'percent',value:500,minSubtotalPaise:100000,maxDiscountPaise:15000},
  {...common,id:'DEMO-TEN',mode:'code',code:'DEMO10',visibility:'public',kind:'percent',value:1000,minSubtotalPaise:150000,maxDiscountPaise:30000},
  {...common,id:'DEMO-FLAT',mode:'code',code:'DEMO150',visibility:'unlisted',kind:'fixed',value:15000,minSubtotalPaise:100000,maxDiscountPaise:null}
]};
export function createDemoStorage(storage,referenceKey){
  const prefix='ve-inline-review-';
  const adapter={getItem:k=>storage.getItem(prefix+k),setItem:(k,v)=>storage.setItem(prefix+k,v),removeItem:k=>storage.removeItem(prefix+k)};
  const key='list';
  if(adapter.getItem(key)===null)adapter.setItem(key,JSON.stringify(demoList()));
  return {storage:adapter,key,read:()=>JSON.parse(adapter.getItem(key)||'[]'),
    write:list=>{if(!list.length||!JSON.parse(adapter.getItem(key)||'[]').length)adapter.removeItem(referenceKey);adapter.setItem(key,JSON.stringify(list));}};
}

