import {snapshot} from './snapshot.mjs';
const $=id=>document.getElementById(id);
const codes={STAFF_DISABLED:'Inline checkout is not activated. Continue using the existing shop checkout.',AUTH:'Sign in to the admin panel first.',GITHUB_AUTH:'Reconnect the authorized GitHub account first.',DATA_UNAVAILABLE:'The shop catalogue or settings could not be verified. No sale is available.'};
try{
 await snapshot();
 $('staff-gate').hidden=true;$('checkout-content').hidden=false;
 await import('./cart.mjs');
}catch(e){$('staff-gate-message').textContent=codes[e?.message]||'The checkout could not be initialized. Reload once connected. No sale was started.';$('staff-gate').hidden=false;$('checkout-content').hidden=true;}
