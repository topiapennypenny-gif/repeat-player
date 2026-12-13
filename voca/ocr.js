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
