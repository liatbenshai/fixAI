'use strict';
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_T[(c^u8[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zipStore(files){ // [{name, data:Uint8Array}] — ZIP בלי דחיסה
  const enc=new TextEncoder();const chunks=[];const central=[];let offset=0;
  const u16=n=>[n&255,(n>>>8)&255], u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
  files.forEach(f=>{
    const name=enc.encode(f.name);const crc=crc32(f.data);const size=f.data.length;
    const local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),
      ...u32(crc),...u32(size),...u32(size),...u16(name.length),...u16(0)]);
    chunks.push(local,name,f.data);
    central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),
      ...u32(crc),...u32(size),...u32(size),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]),name);
    offset+=local.length+name.length+size;
  });
  const cdSize=central.reduce((a,c)=>a+c.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cdSize),...u32(offset),...u16(0)]);
  const all=[...chunks,...central,end];const total=all.reduce((a,c)=>a+c.length,0);
  const out=new Uint8Array(total);let p=0;all.forEach(c=>{out.set(c,p);p+=c.length;});
  return out;
}
const xe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
function wRun(text,{b=false,u=false,sz=0}={}){
  const rpr='<w:rPr><w:rtl/>'+(b?'<w:b/><w:bCs/>':'')+(u?'<w:u w:val="single"/>':'')+(sz?'<w:sz w:val="'+sz+'"/><w:szCs w:val="'+sz+'"/>':'')+'</w:rPr>';
  return '<w:r>'+rpr+'<w:t xml:space="preserve">'+xe(text)+'</w:t></w:r>';
}
function wPara(runs,{jc='both',after=200}={}){
  return '<w:p><w:pPr><w:bidi/><w:spacing w:after="'+after+'"/><w:jc w:val="'+jc+'"/></w:pPr>'+runs+'</w:p>';
}
// opts: {title, meta:[[label,value]], paras:[{speaker,text}], header, footer, logo}
// גוף המסמך: כותרת, פרטי התמליל והפסקאות
function bodyXml(opts){
  let body=wPara(wRun(opts.title,{b:true,u:true,sz:32}),{jc:'center',after:160});
  opts.meta.forEach(([k,v])=>{body+=wPara(wRun(k+': '+v,{b:true,u:true}),{jc:'center',after:60});});
  body+=wPara('',{after:240});
  opts.paras.forEach(p=>{
    body+=p.speaker
      ? wPara(wRun(p.speaker+':',{b:true})+'<w:r><w:rPr><w:rtl/></w:rPr><w:tab/></w:r>'+wRun(p.text))
      : wPara(wRun(p.text));
  });
  return body;
}
function buildDocx(opts){
  const enc=new TextEncoder();
  const body=bodyXml(opts);
  const sect='<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/>'+
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="567" w:footer="567" w:gutter="0"/><w:bidi/></w:sectPr>';
  const doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document '+NS+'><w:body>'+body+sect+'</w:body></w:document>';

  let logoRun='';
  if(opts.logo){
    const maxW=4*360000,maxH=1.6*360000;
    let w=maxW,h=Math.round(maxW*opts.logo.h/opts.logo.w);
    if(h>maxH){h=maxH;w=Math.round(maxH*opts.logo.w/opts.logo.h);}
    logoRun='<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+w+'" cy="'+h+'"/><wp:docPr id="1" name="Logo"/>'+
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="logo"/><pic:cNvPicPr/></pic:nvPicPr>'+
      '<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  let hdrBody=(logoRun?wPara(logoRun,{jc:'center',after:60}):'')+(opts.header?wPara(wRun(opts.header,{b:true}),{jc:'center',after:0}):'');
  if(!hdrBody)hdrBody=wPara('',{after:0});
  const hdr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr '+NS+'>'+hdrBody+'</w:hdr>';
  const fld=f=>'<w:fldSimple w:instr=" '+f+' "><w:r><w:rPr><w:rtl/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>';
  const pageRuns=wRun('עמוד ',{sz:18})+fld('PAGE')+wRun(' מתוך ',{sz:18})+fld('NUMPAGES');
  const ftr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr '+NS+'>'+
    (opts.footer?wPara(wRun(opts.footer,{sz:18}),{jc:'center',after:0}):'')+wPara(pageRuns,{jc:'center',after:0})+'</w:ftr>';
  const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="David" w:hAnsi="David" w:cs="David" w:eastAsia="David"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="he-IL" w:bidi="he-IL"/></w:rPr></w:rPrDefault>'+
    '<w:pPrDefault><w:pPr><w:bidi/><w:spacing w:after="200" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr><w:rPr><w:rtl/></w:rPr></w:style></w:styles>';
  const ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'+
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>';
  const rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const docRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
    '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'+
    '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
  const files=[
    {name:'[Content_Types].xml',data:enc.encode(ct)},
    {name:'_rels/.rels',data:enc.encode(rootRels)},
    {name:'word/document.xml',data:enc.encode(doc)},
    {name:'word/_rels/document.xml.rels',data:enc.encode(docRels)},
    {name:'word/styles.xml',data:enc.encode(styles)},
    {name:'word/header1.xml',data:enc.encode(hdr)},
    {name:'word/footer1.xml',data:enc.encode(ftr)}
  ];
  if(opts.logo){
    const bin=atob(opts.logo.b64);const u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
    files.push({name:'word/media/logo.'+opts.logo.ext,data:u8});
    files.push({name:'word/_rels/header1.xml.rels',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
      '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.'+opts.logo.ext+'"/></Relationships>')});
  }
  return zipStore(files);
}

/* ייצוא על דף הלוגו: קובץ Word של המשרד (docx או dotx) משמש כתבנית.
   הכותרות, הלוגו, השוליים, הגופנים ומספרי העמודים נשארים כמו בתבנית.
   התמליל נכנס במקום פסקה שכתוב בה {{תמליל}}. אם אין כזו, תוכן הגוף של התבנית
   מוחלף בתמליל, חוץ מתמונות שמעוגנות בגוף (למשל לוגו או רקע). */
async function buildDocxFromTemplate(b64,opts){
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(b64,{base64:true});
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const xml=await zip.file('word/document.xml').async('string');
  const dom=new DOMParser().parseFromString(xml,'application/xml');
  const body=dom.getElementsByTagNameNS(W,'body')[0];
  const kids=[...body.childNodes].filter(n=>n.nodeType===1);
  const sect=kids.find(n=>n.localName==='sectPr'&&n.namespaceURI===W);
  const textOf=n=>[...n.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('');
  const hasPic=n=>/<w:drawing|<w:pict|AlternateContent/.test(new XMLSerializer().serializeToString(n));
  // הפסקאות שלנו, בתוך מסמך זמני עם אותם מרחבי שמות
  const frag=new DOMParser().parseFromString('<w:document '+NS+'><w:body>'+bodyXml(opts)+'</w:body></w:document>','application/xml');
  const ours=[...frag.getElementsByTagNameNS(W,'body')[0].childNodes].map(n=>dom.importNode(n,true));
  const marker=kids.find(n=>n.localName==='p'&&/\{\{\s*תמליל\s*\}\}/.test(textOf(n)));
  if(marker){
    ours.forEach(n=>body.insertBefore(n,marker));marker.remove();
  }else{
    kids.forEach(n=>{if(n!==sect&&!(hasPic(n)&&!textOf(n).trim()))n.remove();});
    ours.forEach(n=>sect?body.insertBefore(n,sect):body.appendChild(n));
  }
  let doc=new XMLSerializer().serializeToString(dom);
  if(!doc.startsWith('<?xml'))doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+doc;
  zip.file('word/document.xml',doc);
  // תבנית dotx הופכת למסמך רגיל
  const ctf=zip.file('[Content_Types].xml');
  if(ctf){
    const ct=(await ctf.async('string')).replace('application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml');
    zip.file('[Content_Types].xml',ct);
  }
  return await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}

export {buildDocx,buildDocxFromTemplate};
