// Word-book reader. 1) VOCA 탄탄 numbered layout  2) any layout, guessed from repeating text style  3) taught by tapping
const HAN=/[가-힣]/, WORD=/^[A-Za-z][A-Za-z'’\-]*(?: [A-Za-z(~][A-Za-z'’\-)~.]*){0,3}$/;
const clean=s=>s.replace(/\[[^\]]*\]/g,'').replace(/\s+/g,' ').trim();

// PDF.js items -> segments {s,x,y(baseline from top),w,h,f}
export function segments(items, pageHeight){
  const raw=[];
  for(const i of items){
    let s=i.str.trim(); if(!s) continue;
    const o={s,x:i.transform[4],y:pageHeight-i.transform[5],w:i.width,h:i.height,f:i.fontName};
    // "apple 사과", "apple - 사과", "12. apple" arrive as one run: split them
    const num=s.match(/^(\d{1,4}[.)]?\s+)(?=[A-Za-z])/);
    if(num){const k=o.w*num[1].length/s.length;o.x+=k;o.w-=k;o.s=s=s.slice(num[1].length)}
    const m=s.match(/^([A-Za-z][A-Za-z'’\- ]*?)\s*[:=\-–—]?\s*((?:[①(~\[]\s*)*[가-힣].*)$/);
    if(m){const k=o.w*(s.length-m[2].length)/s.length;raw.push({...o,s:m[1].trim(),w:k*0.8},{...o,s:m[2],x:o.x+k,w:o.w-k})}
    else raw.push(o);
  }
  raw.sort((a,b)=>Math.abs(a.y-b.y)<2?a.x-b.x:a.y-b.y);
  const out=[];
  for(const i of raw){
    const p=out.find(p=>p.f===i.f&&Math.abs(p.h-i.h)<0.6&&Math.abs(p.y-i.y)<2&&i.x-(p.x+p.w)>-1&&i.x-(p.x+p.w)<p.h*0.35&&HAN.test(p.s)===HAN.test(i.s));
    if(p){p.s+=(i.x-(p.x+p.w)>p.h*0.15?' ':'')+i.s;p.w=i.x+i.w-p.x} else out.push({...i});
  }
  return out;
}

/* ---- VOCA 탄탄: "001 gold 명 금" ---- */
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
    if(ko) out.push({n:Number(n.s),word,ko:clean(ko)});
  }
  return out;
}

/* ---- any layout ---- */
// the rest of a meaning line, starting at segment m
function lineFrom(segs, m){
  const lead=segs.filter(i=>/^[①(]$/.test(i.s)&&Math.abs(i.y-m.y)<3&&m.x-i.x>0&&m.x-(i.x+i.w)<8)[0];
  if(lead) m=lead;
  const line=segs.filter(i=>Math.abs(i.y-m.y)<3&&i.x>=m.x).sort((a,b)=>a.x-b.x);
  let text='',end=m.x;
  for(const i of line){
    const gap=i.x-end;
    if(text&&(gap>30||(gap>6&&!HAN.test(i.s)&&/[A-Za-z]{3}/.test(i.s)))) break;
    text+=(text&&gap>1?' ':'')+(i.h<7&&/^[명동형부전접대]$/.test(i.s)?'('+i.s+')':i.s); end=i.x+i.w;
  }
  return clean(text);
}
const isMeaning=i=>HAN.test(i.s)&&i.s.replace(/[^가-힣A-Za-z]/g,'').length+(i.h>=8?1:0)>1; // skips tiny 명/동 badges
// Korean beside the word (right), else under it, else on its left
function meaning(segs, w){
  const H=Math.max(w.h,8), end=w.x+w.w, han=segs.filter(i=>i!==w&&isMeaning(i));
  const row=i=>i.y-w.y>-H*0.9&&i.y-w.y<H*0.6;
  const pick=(list,key)=>list.sort((a,b)=>key(a)-key(b))[0];
  let right=han.filter(i=>row(i)&&i.x>=end-2&&i.x-end<320);
  if(right.length){
    const top=Math.min(...right.map(i=>i.y));
    return {m:pick(right.filter(i=>i.y-top<3),i=>i.x)};
  }
  const under=pick(han.filter(i=>i.y-w.y>2&&i.y-w.y<H*2.6&&Math.abs(i.x-w.x)<Math.max(40,w.w*0.6)),i=>i.y);
  if(under) return {m:under};
  const left=pick(han.filter(i=>row(i)&&i.x+i.w<=w.x+2&&w.x-(i.x+i.w)<200),i=>-i.x);
  return left?{m:left}:null;
}
const styleKey=i=>i.f+'|'+Math.round(i.h);
const wordOk=s=>s.length>1&&s.length<30&&WORD.test(s);

export function headStyle(pages){
  const stat=new Map();
  for(const segs of pages) for(const i of segs){
    if(!wordOk(i.s)) continue;
    let s=stat.get(styleKey(i));
    if(!s) stat.set(styleKey(i),s={h:i.h,total:0,words:new Set(),hit:0,xs:new Map()});
    s.total++;
    if(meaning(segs,i)){s.hit++;s.words.add(i.s.toLowerCase());const x=Math.round(i.x/6);s.xs.set(x,(s.xs.get(x)||0)+1)}
  }
  let best=null,score=0;
  for(const [k,s] of stat){
    if(s.words.size<3) continue;
    const aligned=[...s.xs.values()].sort((a,b)=>b-a).slice(0,4).reduce((a,b)=>a+b,0)/s.hit;
    const v=s.words.size*(s.hit/s.total)**2*(0.2+aligned)*(s.h/10)**3;
    if(v>score){score=v;best=k}
  }
  return best;
}

// "Day 02", "UNIT 3", "Lesson 4" titles
function sections(pages){
  for(const name of ['day','lesson','unit','chapter']){
    const re=new RegExp('^'+name+'\\s*\\.?\\s*(\\d{1,3})$','i');
    let count=0;
    const found=pages.map(segs=>{
      const out=[];
      for(const i of segs){
        let m=i.s.match(re);
        if(!m&&i.s.toLowerCase()===name){
          const n=segs.find(j=>/^\d{1,3}$/.test(j.s)&&Math.abs(j.y-i.y)<i.h*0.6&&j.x>i.x&&j.x-(i.x+i.w)<i.h*2);
          if(n) m=[0,n.s];
        }
        if(m) out.push({y:i.y-i.h,label:name[0].toUpperCase()+name.slice(1)+' '+m[1].padStart(2,'0')});
      }
      // a page listing many titles is a table of contents
      if(out.length>2) return [];
      count+=out.length;return out.sort((a,b)=>a.y-b.y);
    });
    if(count>1) return found;
  }
  return null;
}

// teach = {style, dx, dy, mstyle} from two taps: the word, then its meaning
export function guess(pages, teach, fixed){
  const style=teach?teach.style:fixed||headStyle(pages);
  if(!style) return [];
  const [font,size]=style.split('|'), titles=sections(pages);
  const out=[], seen=new Set(); let label=null;
  pages.forEach((segs,p)=>{
    const heads=segs.filter(i=>i.f===font&&Math.abs(i.h-size)<=1.2&&(teach?/^[A-Za-z]/.test(i.s):wordOk(i.s)));
    heads.sort((a,b)=>a.y-b.y||a.x-b.x);
    let t=0; const marks=titles?titles[p]:[];
    for(const w of heads){
      while(t<marks.length&&marks[t].y<=w.y) label=marks[t++].label;
      let m;
      if(teach){
        const near=segs.filter(i=>i!==w&&styleKey(i).split('|')[0]===teach.mstyle.split('|')[0]).map(i=>[Math.abs(i.x-w.x-teach.dx)+Math.abs(i.y-w.y-teach.dy)*4,i]).sort((a,b)=>a[0]-b[0])[0];
        m=near&&near[0]<60&&near[1];
      }else m=(meaning(segs,w)||{}).m;
      const key=w.s.toLowerCase();
      if(!m||seen.has(key)) continue;
      const ko=lineFrom(segs,m);
      if(!ko) continue;
      seen.add(key);out.push({word:w.s,ko,g:label||undefined,at:[p+1,m.x,m.y,m.h]});
    }
    while(t<marks.length) label=marks[t++].label;
  });
  return out.map((e,i)=>({n:i+1,...e}));
}

export async function readBook(pdfjs, data, progress, options={}){
  const doc=await pdfjs.getDocument({data,...options}).promise, numbered=new Map(), pages=[];
  for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p), t=await page.getTextContent();
    for(const e of pageEntries(t.items,page.view[3])) if(!numbered.has(e.n)) numbered.set(e.n,e);
    pages.push(segments(t.items,page.view[3]));
    if(progress) progress(p,doc.numPages);
  }
  const sure=numbered.size>=30;
  const words=sure?[...numbered.values()].sort((a,b)=>a.n-b.n):guess(pages).map(({at,...w})=>w);
  return {words,sure,pages,doc};
}
