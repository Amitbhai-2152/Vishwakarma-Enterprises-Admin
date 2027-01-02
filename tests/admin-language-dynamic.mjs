import assert from 'node:assert/strict';
import {ui,parts,writeUI,setUI,renderMarkedUI} from '../admin-language-dynamic.mjs';
import {translateLabel} from '../admin-language-dictionary.mjs';
const nodes=[];
const doc={documentElement:{lang:'en'},querySelectorAll(){return nodes.filter(n=>n.marked)}};
function node(){const n={ownerDocument:doc,textContent:'',marked:false,setAttribute(k,v){assert.equal(k,'data-ve-ui-text');this.marked=true;},removeAttribute(){this.marked=false;}};nodes.push(n);return n;}
const status=node(),customer=node(),combined=node(),amount=node(),note=node(),button=node();
setUI(status,'Awaiting confirmation');
writeUI(customer,'Confirmed'); // Record value equal to a UI label must remain untouched.
writeUI(combined,parts('VE-000012 · ','Completed',' → ',ui('Ready for pickup')));
writeUI(amount,'₹1,250.00');
writeUI(note,'Awaiting confirmation');
setUI(button,'Confirm order');
assert.equal(status.textContent,'Awaiting confirmation');
doc.documentElement.lang='hi';renderMarkedUI(doc,'hi');
assert.equal(status.textContent,'पुष्टि बाकी');
assert.equal(customer.textContent,'Confirmed');
assert.equal(combined.textContent,'VE-000012 · Completed → दुकान से लेने के लिए तैयार');
assert.equal(amount.textContent,'₹1,250.00');
assert.equal(note.textContent,'Awaiting confirmation');
assert.equal(button.textContent,'ऑर्डर की पुष्टि करें');
setUI(status,'Completed');assert.equal(status.textContent,'पूरा हुआ');
doc.documentElement.lang='en';renderMarkedUI(doc,'en');
assert.equal(status.textContent,'Completed');assert.equal(button.textContent,'Confirm order');
writeUI(status,'Customer record');doc.documentElement.lang='hi';renderMarkedUI(doc,'hi');assert.equal(status.textContent,'Customer record');
setUI(button,'Saving…');button.textContent='Unmarked replacement';renderMarkedUI(doc,'en');assert.equal(button.textContent,'Unmarked replacement');
for(const value of ['Awaiting confirmation','Confirmed','Ready for pickup','Out for delivery','Completed','Cancelled','Partially paid','Unpaid','Settled','In stock','Count required','Pending verification','Approve this device','Secure Firebase campaigns'])assert.notEqual(translateLabel(value),value);
console.log('PASS: dynamic Hindi/English switching, new render, original data preservation, and safe unmarked replacement.');
