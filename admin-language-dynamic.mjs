// Presentation only. Explicit UI labels are separate from record values and input fields.
// No network, persistence, record mutation or automatic action is performed here.
import {translateLabel} from './admin-language-dictionary.mjs';
const token=Symbol('ui-text'),tracked=new WeakMap(),mark='data-ve-ui-text';
export const ui=value=>({[token]:true,en:String(value??''),hi:translateLabel(String(value??''),'hi')});
export const parts=(...values)=>({[token]:true,en:values.map(v=>v?.[token]?v.en:String(v??'')).join(''),hi:values.map(v=>v?.[token]?v.hi:String(v??'')).join('')});
export const localText=(value,doc=globalThis.document)=>translateLabel(value,doc?.documentElement?.lang==='hi'?'hi':'en');
export function writeUI(element,value){
 if(!value?.[token]){
  if(tracked.has(element)){tracked.delete(element);element.removeAttribute(mark);}
  element.textContent=value??'';return element;
 }
 const lang=element.ownerDocument?.documentElement?.lang==='hi'?'hi':'en',last=value[lang];
 tracked.set(element,{...value,last});element.setAttribute(mark,'');element.textContent=last;return element;
}
export const setUI=(element,value)=>writeUI(element,ui(value));
export function renderMarkedUI(doc,lang){
 for(const element of doc.querySelectorAll?.('['+mark+']')||[]){
  const entry=tracked.get(element);
  // A subsequent unmarked renderer owns the current text. Never overwrite it.
  if(!entry||element.textContent!==entry.last){tracked.delete(element);element.removeAttribute(mark);continue;}
  const next=entry[lang==='hi'?'hi':'en'];if(element.textContent!==next)element.textContent=next;entry.last=next;
 }
}
