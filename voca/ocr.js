// Scanned (picture) PDFs: read the letters with Tesseract, then feed the same rules as text PDFs.
const HAN=/[가-힣]/;

// Tesseract words of one page -> segments like parse.js makes (scale = image px per PDF point)
export function ocrSegments(words, scale){
  const out=[];
  for(const w of words){
    const s=w.text.trim();
    if(!s||w.confidence<(HAN.test(s)?35:55)||!/[A-Za-z0-9가-힣]/.test(s)) continue;
    const {x0,x1,y0}=w.bbox, base=w.baseline?(w.baseline.y0+w.baseline.y1)/2:w.bbox.y1;
    // letter size: English from the word's width (box heights are unreliable), Korean from its height
    const wide=[...s].reduce((n,c)=>n+(/[ijlI.,;:'!|]/.test(c)?.27:/[ft()\[\]\-]/.test(c)?.34:c==='r'?.39:/[mwMW]/.test(c)?.84:/[A-Z]/.test(c)?.67:.56),0);
    const h=(HAN.test(s)||s.length<3?(w.bbox.y1-y0)/0.9:(x1-x0)/wide)/scale;
    const i={s,x:x0/scale,y:base/scale,w:(x1-x0)/scale,h,f:HAN.test(s)?'ko':'en'};
    const p=out[out.length-1];
    if(p&&p.f===i.f&&Math.abs(p.y-i.y)<p.h*0.4&&i.x-(p.x+p.w)>-2&&i.x-(p.x+p.w)<p.h*0.5){p.s+=(i.x-(p.x+p.w)>p.h*(i.f==='ko'?0.32:0.15)?' ':'')+i.s;p.w=i.x+i.w-p.x;p.h=Math.max(p.h,i.h)}
    else out.push(i);
  }
  return out;
}
const lineOrder=(a,b)=>Math.abs(a.baseline.y0-b.baseline.y0)<(a.bbox.y1-a.bbox.y0)*0.4?a.bbox.x0-b.bbox.x0:a.baseline.y0-b.baseline.y0;

// "Day 03" out of a title banner read in negative (letters are often slightly off: O/Q for 0)
export function titleSegment(words, scale){
  const text=words.map(w=>w.text).join(' ');
  const m=text.match(/\b(day|lesson|unit|chapter)\W{0,3}([0-9OQ]{1,3})(?![A-Za-z0-9])/i);
  if(!m) return null;
  const w=words.find(w=>w.text.toLowerCase().includes(m[1].toLowerCase()));
  return {s:m[1][0].toUpperCase()+m[1].slice(1).toLowerCase()+' '+m[2].replace(/[OQ]/gi,'0'),x:w.bbox.x0/scale,y:w.bbox.y1/scale,w:80,h:20,f:'title'};
}

// measured sizes jitter, so snap English text to the few sizes the book really uses
export function snapSizes(pages){
  const all=pages.flat().filter(i=>i.f==='en'), count=new Map();
  for(const i of all) count.set(Math.round(i.h),(count.get(Math.round(i.h))||0)+1);
  const centres=[];
  for(const [h] of [...count].sort((a,b)=>b[1]-a[1])) if(!centres.some(c=>Math.abs(c-h)<=c*0.17)) centres.push(h);
  for(const i of all) i.h=centres.reduce((a,c)=>Math.abs(c-i.h)<Math.abs(a-i.h)?c:a,centres[0]);
  return pages;
}

export async function ocrBook(Tesseract, doc, from, to, progress, stopped){
  const worker=await Tesseract.createWorker(['eng','kor']), titles=await Tesseract.createWorker(['eng']);
  const pages=Array.from({length:doc.numPages},()=>[]), canvas=document.createElement('canvas');
  try{
    // "sparse text": keeps each word apart from the line under it (pronunciations etc.)
    for(const w of [worker,titles]) await w.setParameters({tessedit_pageseg_mode:'11'});
    for(let p=from;p<=to&&!stopped();p++){
      progress(p-from+1,to-from+1);
      const page=await doc.getPage(p), scale=1700/page.getViewport({scale:1}).width, view=page.getViewport({scale});
      canvas.width=view.width;canvas.height=view.height;
      await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
      const {data}=await worker.recognize(canvas);
      const segs=ocrSegments([...data.words].sort(lineOrder),scale);
      // white titles on a coloured banner: read the top of the page once more in negative
      if(!segs.some(i=>/^(day|lesson|unit|chapter) ?\d/i.test(i.s))){
        const top=document.createElement('canvas'), c=top.getContext('2d');
        top.width=canvas.width;top.height=Math.round(canvas.height/4);
        c.drawImage(canvas,0,0);c.globalCompositeOperation='difference';c.fillStyle='#fff';c.fillRect(0,0,top.width,top.height);
        const t=titleSegment((await titles.recognize(top)).data.words,scale);
        if(t) segs.unshift(t);
      }
      pages[p-1]=segs;
    }
  }finally{await worker.terminate();await titles.terminate()}
  return snapSizes(pages);
}

// read doubtful meanings once more, zoomed in on just that line
export async function rereadMeanings(Tesseract, doc, items, stopped){
  const worker=await Tesseract.createWorker(['kor','eng']), canvas=document.createElement('canvas');
  try{
    await worker.setParameters({tessedit_pageseg_mode:'7'});
    for(const w of items){
      if(stopped()) break;
      const [p,x,y,h]=w.at, page=await doc.getPage(p), scale=4200/page.getViewport({scale:1}).width, size=Math.min(Math.max(h,8),12);
      canvas.width=Math.round(230*scale);canvas.height=Math.round(size*1.8*scale);
      await page.render({canvasContext:canvas.getContext('2d'),viewport:page.getViewport({scale}),transform:[1,0,0,1,-(x-4)*scale,-(y-size*1.3)*scale]}).promise;
      const text=(await worker.recognize(canvas)).data.text.replace(/\s+/g,' ').trim();
      const count=s=>(s.match(/[가-힣]/g)||[]).length;
      if(count(text)>count(w.ko)) w.ko=text;
    }
  }finally{await worker.terminate()}
}

/* ---- printed page numbers: book page = step * sheet + shift (step 2 = two book pages per sheet) ---- */
export function fitNumbers(samples){ // [{sheet, n, left}]
  const votes=new Map();
  for(const {sheet,n,left} of samples) for(const step of [1,2]){
    if(step===2&&!left) continue;
    const k=step+':'+(n-step*sheet);
    if(!votes.has(k)) votes.set(k,new Set());
    votes.get(k).add(sheet);
  }
  const best=[...votes].sort((a,b)=>b[1].size-a[1].size||a[0][0]-b[0][0])[0];
  if(!best||best[1].size<3) return null;
  const [step,shift]=best[0].split(':').map(Number);
  return {step,shift};
}
export const bookPage=(fit,sheet)=>fit.step*sheet+fit.shift;
export const sheetOf=(fit,page)=>Math.floor((page-fit.shift)/fit.step);

export async function findNumbers(Tesseract, doc){
  const worker=await Tesseract.createWorker(['eng']), samples=[], n=doc.numPages;
  try{
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    const sheets=[...new Set(Array.from({length:Math.min(n,8)},(_,i)=>1+Math.floor((i+0.5)*n/Math.min(n,8))))];
    for(const sheet of sheets){
      const page=await doc.getPage(sheet), view=page.getViewport({scale:1700/page.getViewport({scale:1}).width});
      const canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;
      await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
      const foot=document.createElement('canvas');foot.width=canvas.width;foot.height=Math.round(canvas.height*0.15);
      foot.getContext('2d').drawImage(canvas,0,foot.height-canvas.height);
      const {data}=await worker.recognize(foot);
      for(const w of data.words) if(/^\d{1,3}$/.test(w.text)) samples.push({sheet,n:Number(w.text),left:w.bbox.x0<foot.width/2});
      if(fitNumbers(samples)&&samples.length>=8) break;
    }
  }finally{await worker.terminate()}
  return fitNumbers(samples);
}

/* ---- table of contents: "Day 01 ...... 10" ---- */
export function parseContents(rows){ // rows of text -> [{label,page}]
  for(const name of ['day','lesson','unit','chapter']){
    const re=new RegExp('\\b'+name+'\\s*\\.?\\s*(\\d{1,3})[^0-9A-Za-z가-힣]+(\\d{1,3})(?![0-9])','gi'), found=new Map();
    for(const row of rows) for(const m of row.matchAll(re)) if(!found.has(+m[1])) found.set(+m[1],+m[2]);
    // drop misread numbers: pages must rise with the chapter number
    const list=[...found].sort((a,b)=>a[0]-b[0]), best=[];
    for(let i=0;i<list.length;i++){
      let chain=[list[i]];
      for(let j=0;j<i;j++) if(best[j][best[j].length-1][1]<list[i][1]&&best[j].length+1>chain.length) chain=[...best[j],list[i]];
      best.push(chain);
    }
    const chain=best.sort((a,b)=>b.length-a.length)[0];
    if(chain&&chain.length>=3){
      // a misread line leaves a hole: count back from the next chapter by the usual length
      const gaps=chain.slice(1).map((c,i)=>(c[1]-chain[i][1])/(c[0]-chain[i][0])).sort((a,b)=>a-b), usual=Math.round(gaps[gaps.length>>1]);
      const full=[chain[0]];
      for(const [n,page] of chain.slice(1)){
        const [pn,pp]=full[full.length-1];
        for(let k=pn+1;k<n;k++) if(page-(n-k)*usual>pp) full.push([k,page-(n-k)*usual]);
        full.push([n,page]);
      }
      return full.map(([n,page])=>({label:name[0].toUpperCase()+name.slice(1)+' '+String(n).padStart(2,'0'),page}));
    }
  }
  return [];
}
// words -> lines of text, left to right
export function textRows(words){
  const rows=[];
  for(const w of [...words].sort((a,b)=>a.bbox.y0+a.bbox.y1-b.bbox.y0-b.bbox.y1)){
    const mid=(w.bbox.y0+w.bbox.y1)/2, row=rows[rows.length-1];
    if(row&&Math.abs(mid-row.mid)<(w.bbox.y1-w.bbox.y0)*0.6) row.words.push(w); else rows.push({mid,words:[w]});
  }
  return rows.map(r=>r.words.sort((a,b)=>a.bbox.x0-b.bbox.x0).map(w=>w.text).join(' '));
}
export async function findContents(Tesseract, doc, stopped){
  const worker=await Tesseract.createWorker(['eng']), rows=[];
  try{
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    let count=0, quiet=0;
    for(let sheet=1;sheet<=Math.min(doc.numPages,12)&&!stopped();sheet++){
      const page=await doc.getPage(sheet), view=page.getViewport({scale:1700/page.getViewport({scale:1}).width});
      const canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;
      await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
      rows.push(...textRows((await worker.recognize(canvas)).data.words));
      const now=parseContents(rows).length;
      quiet=now>count?0:quiet+1;count=now;
      if(count&&quiet>=2) break;
    }
  }finally{await worker.terminate()}
  return parseContents(rows);
}
