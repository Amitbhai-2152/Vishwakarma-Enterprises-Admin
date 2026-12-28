import {inventory,key,parseQuantity} from './inventory-model.mjs';
const $=id=>document.getElementById(id);
const preview=/^https:\/\/deploy-preview-\d+--leafy-panda-558fad\.netlify\.app$/.test(location.origin);
if(preview)start();
function start(){
 $('disabled').hidden=true;$('workspace').hidden=false;
 const catalog=[
  {variant:['DEMO-P01','Prince','25 mm',0,'piece'],name:'UPVC elbow',limit:10000},
  {variant:['DEMO-P01','Astral','25 mm',0,'piece'],name:'UPVC elbow',limit:10000},
  {variant:['DEMO-P02','Usha','110 mm',0,'meter'],name:'PVC pipe',limit:15000},
  {variant:['DEMO-P03','Watertec','15 mm',0,'piece'],name:'Water tap',limit:5000},
  {variant:['DEMO-P04','Example','500 L',0,'piece'],name:'Water tank',limit:3000},
  {variant:['DEMO-P05','Example','1 kg',0,'kg'],name:'Pipe sealant',limit:2000}
 ];
 const initial=catalog.slice(0,4).map((p,i)=>({id:'seed-'+i,type:'COUNT',at:'2025-12-01T00:00:00.000Z',note:'Sample physical count',variant:p.variant,quantity:[32000,6000,48000,0][i]}));
 let events=[...initial],serial=0,completion=null;
 const labels={COUNT:'Physical count',RECEIVE:'Stock received',OFFLINE:'Unbilled counter sale',LIMIT:'Minimum changed',COMPLETE:'Completed order'};
 const states={UNKNOWN:'Count required',LOW:'Low stock',OUT:'Out of stock',RECOUNT:'Recount needed',OK:'In stock'};
 const qty=v=>v==null?'—':new Intl.NumberFormat('en-IN',{maximumFractionDigits:3}).format(v/1000);
 const title=p=>p.name+' · '+p.variant[1]+' · '+p.variant[2];
 const elem=(tag,t='',cls='')=>{const n=document.createElement(tag);n.textContent=t;if(cls)n.className=cls;return n;};
 function msg(t,error=false){$('message').textContent=t;$('message').className='message'+(error?' error':'');}
 function add(e){try{const next=[...events,e];inventory(catalog,next);events=next;render();return true;}catch(err){msg(({COUNT_REQUIRED:'Count the physical stock first.',UNRESOLVED_VARIANT:'The exact product variant could not be identified.',QUANTITY:'Enter a valid quantity for this unit.',ORDER_CONFLICT:'This order does not match the previous event.',CONFLICT:'The update conflicts with an existing entry.'})[err.message]||'Update could not be saved.',true);return false;}}
 const opts=$('variant');for(const p of catalog){const o=elem('option',title(p));o.value=key(p.variant);opts.append(o);}
 function selected(){return catalog.find(p=>key(p.variant)===opts.value)||catalog[0];}
 function help(){const p=selected(),mode=$('kind').value;$('unit').textContent='('+p.variant[4]+')';$('entryHelp').textContent=({COUNT:'Enter the actual physical quantity. A new count reconciles the recorded balance.',RECEIVE:'Add the quantity actually received. Count stock first if it is unknown.',OFFLINE:'Only use for sales not already in the billing/order system. Billed orders must not be entered twice.',LIMIT:'Alert at or below this minimum. Enter 0 to turn off the low-stock threshold.'})[mode];$('quantity').inputMode=['piece','box'].includes(p.variant[4])?'numeric':'decimal';}
 function movement(parent,left,right,sub=''){const r=elem('div','','movement'),a=elem('div');a.append(elem('strong',left),elem('small',sub));r.append(a,elem('strong',right));parent.append(r);}
 function render(){
  const d=inventory(catalog,events),all=d.rows;
  $('tracked').textContent=all.filter(x=>x.stock!==null).length+' / '+all.length;
  $('low').textContent=all.filter(x=>['LOW','OUT'].includes(x.status)).length;
  $('unknown').textContent=all.filter(x=>x.status==='UNKNOWN').length;$('recount').textContent=all.filter(x=>x.status==='RECOUNT').length;
  const query=$('search').value.toLowerCase().trim(),filter=$('filter').value,rows=all.filter(x=>(!query||title(x).toLowerCase().includes(query))&&(filter==='ALL'||filter===x.status||filter==='LOW'&&x.status==='OUT'));
  const target=$('stocks');target.replaceChildren();
  for(const p of rows){const line=elem('div','','stock'),a=elem('div'),b=elem('div','','amount'),edit=elem('button','Update','secondary');edit.type='button';a.append(elem('strong',p.name),elem('small',p.variant[1]+' · '+p.variant[2]),elem('span',states[p.status],'pill '+p.status));b.append(elem('div',qty(p.stock)),elem('small',p.variant[4]));edit.onclick=()=>{opts.value=key(p.variant);$('kind').value=p.stock===null||p.stock<0?'COUNT':'RECEIVE';help();$('quantity').focus();};line.append(a,b,edit);target.append(line);}
  if(!rows.length)target.append(elem('p','No matching variants.','empty'));
  const replenish=$('replenish');replenish.replaceChildren();for(const p of all.filter(x=>['LOW','OUT'].includes(x.status)))movement(replenish,title(p),p.limit===0?'Set minimum':p.stock===p.limit?'At minimum':qty(Math.max(0,p.limit-p.stock))+' '+p.variant[4], 'Minimum '+qty(p.limit)+' · current '+qty(p.stock));
  if(!replenish.children.length)replenish.append(elem('p','No low-stock variants.','empty'));
  const hist=$('history');hist.replaceChildren();for(const e of d.history.slice(-5).reverse()){const p=catalog.find(p=>key(p.variant)===key(e.variant));movement(hist,labels[e.type],e.type==='COMPLETE'?'Order '+e.order:qty(e.quantity)+' '+p.variant[4],e.type==='COMPLETE'?'Order processed once':title(p)+(e.note?' · '+e.note:''));}
  $('autoStatus').textContent=d.completed?d.completed+' sample completed order processed.':'No completed order processed yet.';
 }
 $('search').addEventListener('input',render);$('filter').addEventListener('change',render);opts.addEventListener('change',help);$('kind').addEventListener('change',help);
 $('entry').onsubmit=e=>{e.preventDefault();try{const p=selected(),q=parseQuantity($('quantity').value,p.variant),event={id:'manual-'+(++serial),type:$('kind').value,at:new Date().toISOString(),note:$('note').value.trim(),variant:p.variant,quantity:q};if(add(event)){msg('Sample update saved.');$('quantity').value='';$('note').value='';}}catch{msg('Enter a valid quantity: whole pieces or up to 3 decimal places for lengths/weights.',true);}};
 $('complete').onclick=()=>{if(completion){msg('Already processed. No additional stock deducted.');return;}const at=new Date().toISOString(),event={id:'sample-completion',type:'COMPLETE',at,note:'Sample order only',order:'VE-DEMO0001',completedAt:at,lines:[{variant:catalog[0].variant,quantity:3000},{variant:catalog[2].variant,quantity:2000}]};if(add(event)){completion=event;msg('Completed sample order deducted once.');}};
 $('reset').onclick=()=>{events=[...initial];completion=null;serial=0;$('search').value='';$('filter').value='ALL';$('quantity').value='';$('note').value='';msg('Sample workspace reset.');help();render();};
 if(!opts.value)opts.value=key(catalog[0].variant);help();render();
}
