// Browser memory only. Every finalized price is independently validated by the server.
export const STAFF_CODE=/^STAFF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
export const staffPageAllowed=page=>page?.origin==='https://vishwakarma-enterprises.navodaya2152.workers.dev'&&page.pathname==='/cart.html';
export const staffIdentity=r=>JSON.stringify([r.id,r.brand,r.size,r.occurrence??0,r.unit]);
export function parseStaffPrice(raw){
  if(typeof raw!=='string'||!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw.trim()))return null;
  const [whole,fraction='']=raw.trim().split('.'),p=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return p>0&&p<=99999999?p:null;
}
export function createStaffMode(){
  let active=false;const values=new Map();
  return {get active(){return active;},enable(){active=true;},lock(){active=false;values.clear();},
    set(row,raw,verified){const value=parseStaffPrice(raw);if(!active||!verified||!row||row.blocked||row.invalidAmount||value===null||!(row.latest===null||Number.isSafeInteger(row.latest)&&row.latest>0))return false;
      if(value===row.latest)values.delete(staffIdentity(row));else values.set(staffIdentity(row),{expectedMrpPaise:row.latest,sellingPaise:value});return true;},
    get(row){return active?values.get(staffIdentity(row))??null:null;},
    reset(row){if(row)values.delete(staffIdentity(row));},
    price(row,verified){const v=this.get(row);if(!v||!verified||row.blocked)return row;
      if(v.expectedMrpPaise!==row.latest)return {...row,changed:true,staffStale:true};
      const amount=v.sellingPaise*row.qty;return {...row,rate:v.sellingPaise,amount:Number.isSafeInteger(amount)?amount:null,invalidAmount:!Number.isSafeInteger(amount)};},
    overrides(rows){return rows.flatMap(row=>{const v=this.get(row);return v?[{productId:row.id,brand:row.brand,size:row.size,occurrence:row.occurrence??0,unit:row.unit,...v}]:[];});}
  };
}

