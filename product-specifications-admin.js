(()=>{
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let rows=[];
  let panel=null;
  const isObject=value=>value&&typeof value==='object'&&!Array.isArray(value);
  function normalizeRows(product){
    const specs=isObject(product?.specifications)?product.specifications:{};
    if(Array.isArray(specs.rows)){
      return specs.rows.slice(0,40).map(row=>({
        hiLabel:String(row?.hi?.label??row?.hiLabel??''),
        hiValue:String(row?.hi?.value??row?.hiValue??''),
        enLabel:String(row?.en?.label??row?.enLabel??''),
        enValue:String(row?.en?.value??row?.enValue??'')
      }));
    }
    const hi=isObject(specs.hi)?specs.hi:{};
    const en=isObject(specs.en)?specs.en:{};
    const hiKeys=Object.keys(hi),enKeys=Object.keys(en);
    const total=Math.min(40,Math.max(hiKeys.length,enKeys.length));
    return Array.from({length:total},(_,index)=>({
      hiLabel:hiKeys[index]||'',hiValue:hiKeys[index]?String(hi[hiKeys[index]]??''):'',
      enLabel:enKeys[index]||'',enValue:enKeys[index]?String(en[enKeys[index]]??''):''
    }));
  }
  function serialize(){
    const clean=rows.map(row=>({
      hi:{label:String(row.hiLabel||'').trim(),value:String(row.hiValue||'').trim()},
      en:{label:String(row.enLabel||'').trim(),value:String(row.enValue||'').trim()}
    })).filter(row=>Object.values(row.hi).some(Boolean)||Object.values(row.en).some(Boolean));
    const hi={},en={};
    clean.forEach(row=>{
      if(row.hi.label&&row.hi.value)hi[row.hi.label]=row.hi.value;
      if(row.en.label&&row.en.value)en[row.en.label]=row.en.value;
    });
    const hidden=$('specificationsData');
    if(hidden)hidden.value=JSON.stringify({rows:clean,hi,en});
  }
  function render(){
    if(!panel)return;
    const list=panel.querySelector('.specification-rows');
    list.innerHTML=rows.length?rows.map((row,index)=>'<div class="specification-row" data-index="'+index+'">'+
      '<input class="spec-hi-label" maxlength="80" placeholder="Hindi label (जैसे सामग्री)" aria-label="Hindi specification label" value="'+esc(row.hiLabel)+'">'+
      '<input class="spec-hi-value" maxlength="200" placeholder="Hindi value" aria-label="Hindi specification value" value="'+esc(row.hiValue)+'">'+
      '<input class="spec-en-label" maxlength="80" placeholder="English label (e.g. Material)" aria-label="English specification label" value="'+esc(row.enLabel)+'">'+
      '<input class="spec-en-value" maxlength="200" placeholder="English value" aria-label="English specification value" value="'+esc(row.enValue)+'">'+
      '<button type="button" class="icon-btn specification-remove" aria-label="Remove specification">×</button></div>').join(''):'<p class="specification-empty">No technical specifications added. This section is optional.</p>';
    serialize();
  }
  function build(){
    const host=$('specificationsPanel');
    if(!host||panel)return;
    panel=document.createElement('section');
    panel.className='specifications-editor';
    panel.innerHTML='<div class="specifications-head"><div><strong>Technical Specifications / तकनीकी जानकारी</strong><small>Add optional product details in Hindi and English. Examples: material, size, pressure rating, HP, voltage or capacity.</small></div><button type="button" class="mini-btn" id="addSpecificationBtn">＋ Add specification</button></div><div class="specification-rows"></div>';
    host.appendChild(panel);
    panel.querySelector('#addSpecificationBtn').addEventListener('click',()=>{
      if(rows.length>=40){window.toast?.('A product can have at most 40 specification rows.');return}
      rows.push({hiLabel:'',hiValue:'',enLabel:'',enValue:''});
      render();
      panel.querySelector('.specification-row:last-child input')?.focus();
    });
    panel.querySelector('.specification-rows').addEventListener('input',event=>{
      const input=event.target.closest('input');
      if(!input)return;
      const row=input.closest('.specification-row');
      const index=Number(row?.dataset.index);
      if(!Number.isInteger(index)||!rows[index])return;
      const field=Array.from(input.classList).find(name=>name.startsWith('spec-'));
      const key=field?.replace('spec-','').replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
      if(key&&Object.prototype.hasOwnProperty.call(rows[index],key)){rows[index][key]=input.value;serialize()}
    });
    panel.querySelector('.specification-rows').addEventListener('click',event=>{
      const button=event.target.closest('.specification-remove');
      if(!button)return;
      const index=Number(button.closest('.specification-row')?.dataset.index);
      if(!Number.isInteger(index))return;
      rows.splice(index,1);
      render();
    });
    const style=document.createElement('style');
    style.textContent='.specifications-editor{grid-column:1/-1;border:1px solid #dfe4ea;border-radius:14px;padding:16px;background:#fafbfc}.specifications-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}.specifications-head strong{display:block}.specifications-head small{display:block;color:#667085;line-height:1.5;margin-top:4px}.specification-rows{display:grid;gap:8px}.specification-row{display:grid;grid-template-columns:1fr 1fr 1fr 1fr 38px;gap:8px;align-items:center}.specification-row input{min-width:0}.specification-empty{color:#667085;margin:8px 0}.specifications-editor .icon-btn{height:42px}@media(max-width:800px){.specifications-head{flex-direction:column}.specification-row{grid-template-columns:1fr 1fr 36px}.specification-row .spec-en-label,.specification-row .spec-en-value{grid-row:2}.specification-row .specification-remove{grid-column:3;grid-row:1/3}}';
    document.head.appendChild(style);
    render();
  }
  window.veLoadProductSpecifications=product=>{
    build();
    rows=normalizeRows(product);
    if(!rows.length)rows=[{hiLabel:'',hiValue:'',enLabel:'',enValue:''}];
    render();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();