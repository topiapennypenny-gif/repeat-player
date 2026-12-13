// VOCA 탄탄 본책: find "001 gold 명 금" entries from PDF.js text items
export function pageEntries(items, pageHeight){
  const it=items.filter(i=>i.str.trim()).map(i=>({s:i.str.trim(),x:i.transform[4],y:pageHeight-i.transform[5],w:i.width,h:i.height}));
  const out=[];
  for(const n of it){
    if(!/^\d{3}$/.test(n.s)) continue;
    const head=it.filter(i=>i.h>=13&&i.x-n.x>15&&i.x-n.x<50&&i.y-n.y>-4&&i.y-n.y<18&&/^[A-Za-z]/.test(i.s)).sort((a,b)=>a.x-b.x);
    if(!head.length) continue;
    const first=head[0];
    const word=it.filter(i=>i.h>=13&&Math.abs(i.y-first.y)<3&&i.x>=first.x&&i.x-first.x<100&&/^[A-Za-z]/.test(i.s)).sort((a,b)=>a.x-b.x).map(i=>i.s).join(' ').replace(/\s+/g,' ');
    const line=it.filter(i=>i.x-n.x>110&&i.y-first.y>-10&&i.y-first.y<2&&i.h<13).sort((a,b)=>a.x-b.x);
    let ko='',end=0;
    for(const i of line){
      if(end&&i.x-end>30) break;
      ko+=(ko&&i.x-end>1?' ':'')+i.s; end=i.x+i.w;
    }
    if(ko) out.push({n:Number(n.s),word,ko:ko.replace(/\[[^\]]*\]/g,'').replace(/\s+/g,' ').trim()});
  }
  return out;
}
export async function readBook(pdfjs, data, progress, options={}){
  const doc=await pdfjs.getDocument({data,...options}).promise, found=new Map();
  for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p), t=await page.getTextContent();
    for(const e of pageEntries(t.items,page.view[3])) if(!found.has(e.n)) found.set(e.n,e);
    if(progress) progress(p,doc.numPages);
  }
  return [...found.values()].sort((a,b)=>a.n-b.n);
}
