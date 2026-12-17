import {validateOffers,evaluateOffers,normalizeCode} from './offer-model.mjs';
const $=id=>document.getElementById(id), val=id=>$(id).value.trim();
const live=location.origin==='https://leafy-panda-558fad.netlify.app';
const key='ve-offer-draft-v1';
const doc=offers=>({schemaVersion:1,offers});
const amount=n=>'₹'+(n/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const local=s=>s?new Date(Date.parse(s)+19800000).toISOString().slice(0,16):'';
const utc=id=>val(id)?new Date(val(id)+'+05:30').toISOString():null;
let rules=[],base=[],sha='',editing='',changed=false,busy=false;
$('preview').hidden=live;
function number(id){
  const s=val(id);
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(s))throw Error('सही रकम भरें। दशमलव के बाद दो अंक तक लिखें।');
  return Math.round(Number(s)*100);
}
function status(o){
  if(!o.active)return 'बंद';
  if(o.endAt&&Date.parse(o.endAt)<=Date.now())return 'समाप्त';
  if(o.startAt&&Date.parse(o.startAt)>Date.now())return 'आने वाला';
  return 'चालू';
}
const name=o=>o.code||'ऑटो · '+o.id;
const info=o=>[o.kind==='fixed'?amount(o.value):o.value/100+'%', 'न्यूनतम '+amount(o.minSubtotalPaise),
  o.maxDiscountPaise?'अधिकतम '+amount(o.maxDiscountPaise):'',
  ...[o.startAt,o.endAt].map((s,i)=>s?(i?'तक ':'से ')+local(s).replace('T',' ')+' IST':'')].filter(Boolean).join(' · ');
function elem(tag,txt,cls=''){const e=document.createElement(tag);e.textContent=txt;e.className=cls;return e}
function calculate(){
  const out=$('result');
  try{
    const subtotalPaise=number('subtotal');
    const r=evaluateOffers(rules,val('trial'),{subtotalPaise},true);
    const reasons={invalid:'कोड नहीं मिला',expired:'कोड बंद या समाप्त है',early:'कोड शुरू नहीं हुआ',minimum:'न्यूनतम खरीद पूरी नहीं हुई','better-auto':'ऑटो छूट अधिक है',unavailable:'रकम जाँचें','no-saving':'कोई बचत नहीं'};
    out.textContent='';out.append(elem('div','छूट '+amount(r.discountPaise)+(r.selected?' · '+name(r.selected):'')),elem('strong',amount(r.netPaise)),elem('div',reasons[r.status]||'छूट के बाद कुल'));
  }catch(e){out.textContent=e.message}
}
function sync(){
  $('codeBox').hidden=val('mode')==='automatic';
  $('unit').textContent=val('kind')==='percent'?'छूट (%)':'छूट (₹)';
  $('publish').disabled=!live||busy||changed||!sha||JSON.stringify(base)===JSON.stringify(rules);
}
function clear(){
  editing='';changed=false;$('editor').reset();$('issue').textContent='';
  $('heading').textContent='नया ऑफर';$('save').textContent='ड्राफ्ट में जोड़ें';sync();
}
function edit(o){
  if(changed&&!confirm('फॉर्म में किए बदलाव छोड़ें?'))return;
  clear();editing=o.id;
  for(const [k,v] of Object.entries({mode:o.mode,code:o.code||'',kind:o.kind,amount:o.value/100,minimum:o.minSubtotalPaise/100,cap:o.maxDiscountPaise?o.maxDiscountPaise/100:'',start:local(o.startAt),end:local(o.endAt)}))$(k).value=v;
  $('active').checked=o.active;$('heading').textContent='ऑफर बदलें';$('save').textContent='ड्राफ्ट सेव करें';sync();$('mode').focus();
}
function render(){
  $('count').textContent='ऑफर ('+rules.length+')';
  $('list').textContent='';
  if(!rules.length)$('list').append(elem('p','अभी कोई ऑफर नहीं है।','hint'));
  for(const o of rules){
    const box=elem('article',''), buttons=elem('div','','buttons');
    box.append(elem('b',name(o)),elem('span',status(o),'tag '+(status(o)==='चालू'?'':'off')),elem('p',info(o),'hint'),buttons);
    const add=(text,fn,cls)=>{const b=elem('button',text,cls);b.onclick=fn;buttons.append(b)};
    add('बदलें',()=>edit(o));
    add(o.active?'बंद करें':'चालू करें',()=>{if(editing===o.id||changed)return alert('पहले फॉर्म सेव या साफ़ करें।');save(rules.map(x=>x===o?{...o,active:!o.active}:x))});
    add('हटाएँ',()=>{if(editing===o.id||changed)return alert('पहले फॉर्म सेव या साफ़ करें।');if(confirm(name(o)+' हटाएँ?'))save(rules.filter(x=>x!==o))},'danger');
    $('list').append(box);
  }
  calculate();sync();
}
function save(next){
  rules=validateOffers(doc(next));
  try{localStorage.setItem(key,JSON.stringify({sha,document:doc(rules)}));$('status').textContent='ड्राफ्ट इस डिवाइस पर सेव है। लाइव बदलाव के लिए Publish करें।'}
  catch{$('status').textContent='ड्राफ्ट केवल इस टैब में है।'}
  render();
}
$('editor').oninput=()=>{changed=true;sync()};
$('editor').onsubmit=e=>{
  e.preventDefault();
  try{
    const mode=val('mode'),code=mode==='code'?normalizeCode(val('code')):null;
    if(mode==='code'&&!code)throw Error('कोड में 1–24 अक्षर (A–Z), अंक या बीच में हाइफ़न रखें।');
    if(code&&rules.some(o=>o.id!==editing&&o.code===code))throw Error('यह कोड पहले से मौजूद है।');
    const kind=val('kind'),value=number('amount');
    if(!value||kind==='percent'&&value>10000)throw Error('छूट शून्य से अधिक और प्रतिशत 100 तक रखें।');
    const startAt=utc('start'),endAt=utc('end');
    if(startAt&&endAt&&startAt>=endAt)throw Error('समाप्ति का समय शुरुआत के बाद रखें।');
    const item={id:editing||'VE-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase(),mode,code,kind,value,active:$('active').checked,
      minSubtotalPaise:number('minimum'),maxDiscountPaise:val('cap')?number('cap'):null,startAt,endAt};
    if(item.maxDiscountPaise===0)throw Error('अधिकतम छूट शून्य से अधिक रखें या खाली छोड़ें।');
    save(editing?rules.map(o=>o.id===editing?item:o):[...rules,item]);
    $('trial').value=code||'';clear();calculate();
    $('status').scrollIntoView({block:'nearest'});
  }catch(err){$('issue').textContent=err.message}
};
$('cancel').onclick=clear;
$('subtotal').oninput=$('trial').oninput=calculate;
function lock(flag){busy=flag;$('workspace').disabled=busy||!sha;$('reload').disabled=busy;sync()}
async function load(discard=false){
  if(discard&&!confirm('स्थानीय ड्राफ्ट छोड़कर लाइव ऑफर लोड करें?'))return;
  lock(true);$('error').textContent='';
  try{
    const res=await fetch('https://api.github.com/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/data/offers.json?ref=main',{cache:'no-store'});
    if(!res.ok)throw Error();
    const file=await res.json();
    const next=validateOffers(JSON.parse(atob(file.content)));
    if(!/^[0-9a-f]{40}$/.test(file.sha))throw Error();
    base=next;sha=file.sha;rules=base;clear();
    $('status').textContent='लाइव ऑफर लोड हो गए।';
    try{
      if(discard)localStorage.removeItem(key);
      const draft=JSON.parse(localStorage.getItem(key));
      if(draft?.sha===sha){rules=validateOffers(draft.document);$('status').textContent='इस डिवाइस का ड्राफ्ट लोड हो गया।'}
      else if(draft)$('status').textContent='लाइव ऑफर बदल गए हैं। पुराना ड्राफ्ट लागू नहीं हुआ।';
    }catch{$('error').textContent='स्थानीय ड्राफ्ट नहीं पढ़ पाए।'}
    render();
  }catch{$('error').textContent='लाइव ऑफर लोड नहीं हुए। कनेक्शन जाँचकर फिर लोड करें।';$('status').textContent=''}
  finally{lock(false)}
}
$('reload').onclick=()=>load(true);
$('publish').onclick=()=>{
  $('review').textContent=rules.map(o=>name(o)+' · '+status(o)+'\n'+info(o)).join('\n\n')||'सभी ऑफर हट जाएँगे।';
  const removed=base.filter(o=>!rules.some(r=>r.id===o.id));
  if(removed.length)$('review').textContent+='\n\nहटेंगे · '+removed.map(name).join(', ');
  $('confirm').showModal();
};
$('back').onclick=()=>$('confirm').close();
$('yes').onclick=async()=>{
  if($('publish').disabled)return;
  $('confirm').close();lock(true);$('error').textContent='';$('status').textContent='Publish हो रहा है…';
  try{
    const res=await fetch('/api/admin-publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'publish-offers',confirm:true,baseSha:sha,document:doc(rules)})});
    const data=await res.json();
    if(!res.ok||!data.ok||!/^[a-f0-9]{40}$/.test(data.sha))throw Error(data.error||'Publish failed');
    base=rules;sha=data.sha;
    $('status').textContent='ऑफर Publish हो गए। वेबसाइट पर दिखने में कुछ समय लग सकता है।';
    try{localStorage.removeItem(key)}catch{}
  }catch(e){$('status').textContent='';$('error').textContent='Publish की पुष्टि नहीं हुई। '+e.message}
  finally{lock(false)}
};
load();
