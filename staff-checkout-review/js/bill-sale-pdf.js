// Render one A4 sheet at a time. Browser text shaping keeps Hindi glyphs together
// without sending customer information to a PDF service or downloading fonts.


const W = 900, H = 1273, PAD = 42, RIGHT = W-PAD;
const ink = '#30232b', blue = '#542038', gray = '#51464b', gold = '#92632b';
const rule = '#c9beb7', wash = '#f8f4ee', mint = '#edf5ef';

// Each PDF page embeds a single JPEG. Use byte offsets, including binary image data.
function pdfFile(images, width, height) {
  const parts = [], offsets = [0];
  let length = 0;
  function append(part) {
    parts.push(part);
    length += typeof part==='string' ? part.length : part.size;
  }
  function object(id, dictionary, stream) {
    offsets[id] = length;
    append(id+' 0 obj\n<< '+dictionary);
    if (stream) {
      append(' /Length '+(typeof stream==='string'? stream.length : stream.size)+' >>\nstream\n');
      append(stream);
      append('\nendstream');
    } else append(' >>');
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1,'/Type /Catalog /Pages 2 0 R');
  object(2,'/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']');
  images.forEach((image,i)=>{
    const page=3+i*3;
    object(page,`/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet ${page+1} 0 R >> >> /Contents ${page+2} 0 R`);
    object(page+1,`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,image);
    object(page+2,'','q 595 0 0 842 0 0 cm /Sheet Do Q');
  });
  const xref=length;
  append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1)) append(String(offset).padStart(10,'0')+' 00000 n \n');
  append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}

// Compact A4 layout: one short letterhead, five aligned columns, variable-height
// rows, repeated table headings on continuation pages, complete totals and terms.
export async function makePDF(b, logo, format='pdf') {
  const canvas=document.createElement('canvas');
  canvas.width=W*2;canvas.height=H*2;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx) throw Error('Canvas unavailable');
  ctx.scale(2,2);
  await logo?.decode?.().catch(()=>{});
  function printable(image) {
    if(!image?.naturalWidth)return false;
    const probe=document.createElement('canvas');probe.width=probe.height=1;
    try {const c=probe.getContext('2d');c.drawImage(image,0,0,1,1);c.getImageData(0,0,1,1);return true;}catch{return false;}
  }
  const useLogo=printable(logo),sheets=[];
  const bottom=H-66, WIDTH=RIGHT-PAD, cols=[PAD+8,PAD+44,615,729,RIGHT-9], itemWidth=408;
  let y;
  // Shape Hindi runs with Devanagari fonts and Roman/number runs with Latin
  // fonts explicitly. This avoids missing Latin glyphs on canvas engines that
  // do not fall back per glyph (references, MRP, brands and sizes must survive).
  const devanagari=/[\u0900-\u097f\ua8e0-\ua8ff\u1cd0-\u1cff\u200c\u200d]/u;
  function font(size,bold=false,hi=false){
    ctx.font=(bold?'700 ':'400 ')+size+'px '+(hi?'"Noto Sans Devanagari", "Nirmala UI", sans-serif':'Arial, "Noto Sans", "DejaVu Sans", sans-serif');
  }
  function runs(value,size,bold=false){
    const groups=String(value??'').match(/[\u0900-\u097f\ua8e0-\ua8ff\u1cd0-\u1cff\u200c\u200d]+|[^\u0900-\u097f\ua8e0-\ua8ff\u1cd0-\u1cff\u200c\u200d]+/gu)||[];
    return groups.map(v=>{const hi=devanagari.test(v);font(size,bold,hi);return {v,hi,width:ctx.measureText(v).width};});
  }
  function measure(value,size,bold=false){return runs(value,size,bold).reduce((n,r)=>n+r.width,0);}
  function text(value,x,top,size,color=ink,bold=false,right=false,max=WIDTH){
    const parts=runs(value,size,bold),total=parts.reduce((n,r)=>n+r.width,0);
    if(!total)return;
    const scale=Math.min(1,max/total);let left=right?x-total*scale:x;
    ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='middle';
    for(const r of parts){font(size,bold,r.hi);if(r.width>0)ctx.fillText(r.v,left,top,r.width*scale);left+=r.width*scale;}
  }
  function box(x,top,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,top,w,h);}
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  function wrap(value,width,size,bold=false){
    const result=[];let current='';
    for(const word of String(value??'').trim().split(/\s+/).filter(Boolean)){
      const next=current?current+' '+word:word;
      if(measure(next,size,bold)<=width){current=next;continue;}
      if(current)result.push(current);current='';
      const graphemes=segmenter?Array.from(segmenter.segment(word),s=>s.segment):Array.from(word);
      for(const char of graphemes){if(current&&measure(current+char,size,bold)>width){result.push(current);current='';}current+=char;}
    }
    if(current)result.push(current);return result;
  }
  function drawLogo(x,y,w,h){if(!useLogo)return;const scale=Math.min(w/logo.naturalWidth,h/logo.naturalHeight),dw=logo.naturalWidth*scale,dh=logo.naturalHeight*scale;ctx.drawImage(logo,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}
  // Original compact line-art shop mark; no photos, network or heavy ink fill.
  function shopMark(x,top){
    ctx.save();ctx.translate(x,top);ctx.scale(.86,.86);ctx.strokeStyle=blue;ctx.lineWidth=2;ctx.lineJoin='round';ctx.lineCap='round';
    const path=points=>{ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(...p):ctx.moveTo(...p);ctx.stroke();};
    ctx.strokeRect(27,20,125,17);ctx.strokeRect(29,55,121,55);ctx.strokeRect(36,66,29,30);ctx.strokeRect(112,66,29,30);ctx.strokeRect(77,65,23,45);
    path([[26,37],[15,55],[163,55],[152,37],[26,37]]);for(let i=1;i<=7;i++)path([[26+i*15,37],[15+i*18,55]]);
    path([[10,110],[174,110]]);path([[43,66],[43,96]]);path([[126,66],[126,96]]);path([[87,75],[87,102]]);
    ctx.strokeStyle=gold;path([[70,25],[76,32],[82,25]]);path([[94,25],[88,25],[88,32],[94,32]]);path([[88,28],[94,28]]);
    ctx.strokeStyle=blue;ctx.strokeRect(3,90,19,11);ctx.strokeRect(5,102,17,8);ctx.strokeRect(156,83,16,27);
    path([[158,88],[170,88]]);path([[158,94],[170,94]]);path([[158,100],[170,100]]);ctx.restore();
  }
  function begin(){
    box(0,0,W,H,'white');box(PAD,27,WIDTH,3,blue);box(PAD,31,105,2,gold);
    if(sheets.length){
      drawLogo(PAD,40,48,45);const x=PAD+(useLogo?58:0);
      text(b.shop,x,53,22,blue,true,false,470);text(b.title,x,79,16,gray);
      text(b.reference,RIGHT,53,19,ink,true,true,245);text(b.dateLabel+' · '+b.date,RIGHT,79,15,gray,false,true,245);
      box(PAD,94,WIDTH,1,rule);y=106;return;
    }
    drawLogo(PAD,46,77,77);const x=PAD+(useLogo?92:0),end=RIGHT-176;
    text(b.shop,x,54,29,blue,true,false,end-x);
    text(b.proprietor,x,80,17,ink,true,false,end-x);
    b.addressLines.forEach((line,i)=>text(line,x,100+i*18,16,gray,false,false,end-x));
    text(b.phone,x,136,16,ink,true,false,end-x);
    shopMark(RIGHT-158,42);
    box(PAD,153,WIDTH,1,rule);
    text(b.title,PAD,174,24,blue,true,false,490);
    text(b.status+' · '+b.countText,PAD,199,15,'#774b20',true,false,490);
    text(b.numberLabel+' · '+b.reference,RIGHT,174,17,ink,true,true,316);
    text(b.dateLabel+' · '+b.date,RIGHT,199,15,gray,false,true,316);
    y=215;
    if(b.buyer.length){
      const lines=b.buyer.flatMap(v=>wrap(v,WIDTH-24,16));
      const height=lines.length*21+12;
      if(y+height+34>bottom)throw Error('Use print layout for very long customer details');
      box(PAD,y,WIDTH,height,mint);box(PAD,y,3,height,'#426e50');
      lines.forEach((v,i)=>text(v,PAD+11,y+16+i*21,16,ink,i===0));y+=height+11;
    }
  }
  function columns(){
    box(PAD,y,WIDTH,31,wash);box(PAD,y,WIDTH,1,rule);
    b.columns.forEach((v,i)=>text(v,cols[i],y+16,15,blue,true,i>1,[33,itemWidth,112,103,120][i]));y+=31;
  }
  async function end(){
    box(PAD,H-52,WIDTH,1,rule);
    text(b.legal,PAD,H-33,14,gray,false,false,WIDTH-234);
    text(b.reference+' / '+(sheets.length+1),RIGHT,H-33,14,ink,true,true,224);
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
    if(!image||image.type!=='image/jpeg')throw Error('Image encoding failed');sheets.push(image);
  }
  async function newPage(table=false){await end();begin();if(table)columns();}
  async function space(height){if(y+height>bottom)await newPage();}
  // Use actual wrapped height, never fixed-height clipped text. Typical item
  // name + brand/size/ID takes just 47 px (~11 mm in the A4 output).
  begin();columns();
  for(const [i,r] of b.rows.entries()){
    const names=wrap(r.title,itemWidth,18,true),meta=wrap([r.brand,r.size,r.id].filter(Boolean).join(' · '),itemWidth,15);
    const height=Math.max(31,8+names.length*21+meta.length*18);
    if(height>bottom-140)throw Error('Use print layout for very long product details');
    if(y+height>bottom)await newPage(true);
    const center=y+14;
    text(String(i+1).padStart(2,'0'),cols[0],center,14,gray,false,false,31);
    names.forEach((v,n)=>text(v,cols[1],center+n*21,18,ink,true,false,itemWidth));
    meta.forEach((v,n)=>text(v,cols[1],y+5+names.length*21+9+n*18,15,gray,false,false,itemWidth));
    text(r.priceText,cols[2],center,17,gray,false,true,112);
    text(r.qtyText,cols[3],center,17,ink,false,true,103);
    text(r.amountText,cols[4],center,18,r.rate?ink:'#82511c',true,true,120);
    y+=height;box(PAD,y-1,WIDTH,1,rule);
  }
  const amounts=[{label:b.label,value:b.total,kind:'mrp'}];
  if(b.discount)amounts.push({label:b.discount,value:b.discountValue,kind:'discount'},{label:b.netLabel,value:b.netValue,kind:'net'});
  if(b.freight)amounts.push({label:b.freight,value:b.freightValue,kind:'freight'});
  if(b.freight||b.pending)amounts.push({label:b.finalLabel,value:b.finalValue,kind:'final'});
  const measured=amounts.map(row=>{
    const strong=['mrp','net','final'].includes(row.kind),size=strong?18:16;
    const labels=wrap(row.label,WIDTH-330,16,strong),values=wrap(row.value,294,size,true);
    return {...row,strong,size,labels,values,height:Math.max(29,Math.max(labels.length,values.length)*21+8)};
  });
  const pending=wrap(b.pending,WIDTH,15,true);
  const summaryHeight=12+measured.reduce((h,row)=>h+row.height+3,0)+pending.length*19+6;
  await space(summaryHeight);y+=12;
  for(const row of measured){
    const saving=row.kind==='discount'||row.kind==='net';
    box(PAD,y,WIDTH,row.height,saving?mint:row.strong?wash:'#fff');
    if(row.strong)box(PAD,y,3,row.height,saving?'#426e50':blue);
    row.labels.forEach((v,i)=>text(v,PAD+10,y+14+i*21,16,saving?'#215941':ink,row.strong,false,WIDTH-330));
    row.values.forEach((v,i)=>text(v,RIGHT-10,y+14+i*21,row.size,saving?'#215941':blue,true,true,294));
    y+=row.height+3;
  }
  pending.forEach(v=>{text(v,PAD,y+10,15,'#82511c',true);y+=19;});y+=8;
  for(const line of b.paymentLines||[]){for(const part of wrap(line,WIDTH-14,14)){await space(19);text(part,PAD+6,y+10,14,ink,false,false,WIDTH-14);y+=19;}}
  const terms=b.terms.map(term=>wrap(term,WIDTH-27,14));
  const termHeight=25+terms.reduce((h,lines)=>h+lines.length*18+3,0);
  await space(termHeight);
  box(PAD,y,WIDTH,1,rule);text(b.termsTitle,PAD,y+13,16,blue,true);y+=25;
  for(const [i,lines] of terms.entries()){
    text(String(i+1)+'.',PAD,y+9,14,blue,true);
    lines.forEach((v,n)=>text(v,PAD+22,y+9+n*18,14,gray,false,false,WIDTH-27));y+=lines.length*18+3;
  }
  if(y+20<=bottom)text(b.thanks,RIGHT,y+10,15,blue,true,true);
  await end();const file=format==='jpg'?sheets:pdfFile(sheets,canvas.width,canvas.height);canvas.width=canvas.height=0;return file;
}

