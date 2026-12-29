import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const contracts={
 orders:['refresh','logout','previewBanner','error','notice','noticeText','dismissNotice','loading','workspace','metrics','inboxPanel','resultCount','sourceLabel','searchForm','search','statusFilter','list','prev','next','pageLabel','detailPanel','details','review','reviewForm','reviewTitle','closeReview','reviewInfo','amountFields','itemAmount','deliveryAmount','totalPreview','ack','internalNote','noteLabel','noteCount','dialogError','cancelReview','saveReview'],
 payments:['refresh','demo','error','loading','workspace','allNet','due','dueScope','refundDue','refundScope','listHeading','results','searchForm','query','dueView','allView','scanStatus','list','pageControls','prev','pageLabel','next','chartScope','donut','legend','detail','detailTitle','detailRef','close','balances','detailError','paymentActions','receive','refund','statement','reminder','reminderBox','reminderText','reminderLink','detailNotice','entryForm','entryTitle','amountLabel','amount','methodLabel','method','note','entryHint','ack','entryError','cancelEntry','save','history','printStatement']
};
for(const [name,ids] of Object.entries(contracts)){
 const html=read(name+'.html'),found=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(found.length,new Set(found).size);
 for(const id of ids)assert(found.includes(id),name+' missing '+id);
 assert.match(html,/workspace-assets\/business-logo\.png/);
 assert.match(html,/operations-design\.css\?v=32c2/);
 assert.match(html,/operations-motion\.mjs\?v=32c2/);
 assert.match(html,/vendor\/gsap-3\.13\.0\.min\.js/);
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
}
const css=read('operations-design.css'),motion=read('operations-motion.mjs'),toml=read('netlify.toml');
assert.match(css,/@media screen/);
assert.match(css,/prefers-reduced-motion:reduce/);
assert.match(css,/max-width:420px/);
assert.match(css,/overflow-x:auto/);
assert.match(motion,/window\.gsap\.fromTo/);
assert.match(motion,/gsap\.timeline/);
assert.match(motion,/gsap\.quickTo/);
assert.match(motion,/IntersectionObserver/);
assert.match(motion,/controller\.abort/);
assert.match(css,/animation-timeline:view/);
assert.match(css,/grid-template-columns:repeat\(12,minmax\(0,1fr\)\)/);
assert.match(css,/ve-gallery-hero/);
assert.match(motion,/preference\.matches/);
assert.match(motion,/previewAllowed\(location\.hostname\)/);
assert.doesNotMatch(motion,/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon)\b/);
for(const route of ['/orders.html','/orders','/payments.html','/payments']){
 const block=toml.split('for = "'+route+'"')[1].split('[[headers]]')[0];
 assert.match(block,/font-src 'self'/);
 assert.match(block,/connect-src 'self'/);
 assert.match(block,/script-src 'self'/);
 assert.match(block,/form-action 'none'/);
}
console.log('PASS: both operations contracts, original logo, self-hosted GSAP and fonts, reduced motion, print isolation, same-origin policy and no network in presentation module.');
