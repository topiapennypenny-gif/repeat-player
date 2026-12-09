/* 판서 펜 (Grammar Rally와 같은 기능)
   - 오른쪽 아래 동그란 버튼으로 켜고 꺼요. 켜면 색 팔레트와 "지우기" 버튼이 나와요.
   - 애플펜슬로만 써져요. 손가락은 펜이 꺼진 것처럼 버튼을 누르고 스크롤해요.
   - 글씨는 "지우기"를 누르거나 펜을 끌 때까지 남아요.
   - 동그라미 + 돼지꼬리를 그리면 동그라미 안이나 동그라미에 닿은 글씨만 지워져요.
   다른 페이지에 넣으려면 </body> 바로 앞에 <script src="(경로)/pen.js"></script> 한 줄만 추가하면 돼요. */
(function(){
  'use strict';
  if(window.__penLoaded) return; window.__penLoaded=true;
  const COLORS=[['#CF3A20','빨강'],['#F2AE3D','주황'],['#FDFB67','노랑'],['#729B44','초록'],['#285FF4','파랑'],['#ADADAD','회색'],['#474747','진회색'],['rainbow','무지개']];

  const css=document.createElement('style');
  css.textContent=
    '.pen-b{position:fixed;right:max(16px,env(safe-area-inset-right,0px));z-index:2147483001;width:56px;height:56px;border-radius:50%;border:2px solid #fff;background:#14213D;box-shadow:0 6px 18px rgba(0,0,0,.3);cursor:pointer;display:grid;place-items:center;padding:0}'+
    '.pen-b span{width:18px;height:18px;border-radius:50%;background:#ff2a2a;box-shadow:0 0 10px #ff2a2a}'+
    '.pen-b[aria-pressed="true"]{background:#E0242B}.pen-b[aria-pressed="true"] span{background:#fff;box-shadow:0 0 10px #fff}'+
    '.pen-c{position:fixed;right:max(16px,env(safe-area-inset-right,0px));z-index:2147483001;width:56px;height:36px;border-radius:99px;border:1.5px solid #fff;background:#14213D;color:#fff;font:700 12px/1 system-ui,-apple-system,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);cursor:pointer;padding:0}'+
    '.pen-c:active{background:#E0242B}'+
    '.pen-p{position:fixed;right:max(16px,env(safe-area-inset-right,0px));z-index:2147483001;display:flex;flex-direction:column;align-items:center;gap:8px;width:56px;padding:10px 0;border-radius:16px;background:rgba(20,33,61,.9);box-shadow:0 4px 12px rgba(0,0,0,.25)}'+
    '.pen-p:not(.open) button[aria-pressed="false"]{display:none}'+
    '.pen-p button{width:36px;height:36px;border-radius:8px;border:2px solid rgba(255,255,255,.6);cursor:pointer;padding:0}'+
    '.pen-p button[aria-pressed="true"]{outline:3px solid #fff;outline-offset:2px;border-color:#14213D}'+
    '.pen-l{position:fixed;inset:0;z-index:2147483000;pointer-events:none}.pen-l canvas{width:100%;height:100%;display:block}'+
    '[hidden].pen-b,[hidden].pen-c,[hidden].pen-p,[hidden].pen-l{display:none!important}'+
    'html.pen-on,html.pen-on *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}';
  document.head.appendChild(css);

  function el(tag,attrs){ const e=document.createElement(tag); for(const k in attrs) e.setAttribute(k,attrs[k]); return e; }
  const layer=el('div',{class:'pen-l',hidden:''}), cv=document.createElement('canvas'); layer.appendChild(cv);
  const pal=el('div',{class:'pen-p',role:'group','aria-label':'펜 색',hidden:''});
  const btn=el('button',{type:'button',class:'pen-b','aria-pressed':'false','aria-label':'펜 켜기',title:'펜'}); btn.appendChild(document.createElement('span'));
  const clr=el('button',{type:'button',class:'pen-c','aria-label':'쓴 글씨 전부 지우기',hidden:''}); clr.textContent='지우기';
  document.body.append(layer,pal,btn,clr);
  const cx=cv.getContext('2d');

  /* 화면 아래에 고정된 조작 막대(.controls) 위로 버튼을 올려요 */
  function place(){
    let base=16;
    const bar=document.querySelector('.controls');
    if(bar){ const r=bar.getBoundingClientRect(); if(r.height&&r.bottom>=innerHeight-2) base=Math.round(innerHeight-r.top)+12; }
    clr.style.bottom='calc('+base+'px + env(safe-area-inset-bottom,0px))';
    btn.style.bottom='calc('+(base+46)+'px + env(safe-area-inset-bottom,0px))';
    pal.style.bottom='calc('+(base+112)+'px + env(safe-area-inset-bottom,0px))';
  }
  place(); addEventListener('resize',place); setTimeout(place,500); setTimeout(place,2000);
  try{ const bar=document.querySelector('.controls'); if(bar&&window.ResizeObserver) new ResizeObserver(place).observe(bar); }catch(e){}

  let on=false, strokes=[], cur=null, raf=0, hov=null, col=COLORS[0][0], block=0;
  COLORS.forEach(function(c){
    const b=el('button',{type:'button','aria-label':c[1],title:c[1],'aria-pressed':String(c[0]===col)});
    b.style.background=c[0]==='rainbow'?'linear-gradient(135deg,#ff3b30,#ff9500,#ffcc00,#34c759,#007aff,#af52de)':c[0];
    b.addEventListener('click',function(){
      if(!pal.classList.contains('open')){ pal.classList.add('open'); return; }
      col=c[0];
      pal.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed',String(x===b)); });
      pal.classList.remove('open');
    });
    pal.appendChild(b);
  });

  function size(){ const d=window.devicePixelRatio||1; cv.width=Math.round(innerWidth*d); cv.height=Math.round(innerHeight*d); cx.setTransform(d,0,0,d,0,0); draw(); }
  function draw(){
    raf=0;
    cx.clearRect(0,0,innerWidth,innerHeight);
    cx.lineCap='round'; cx.lineJoin='round';
    strokes.forEach(function(s){
      if(!s.pts.length) return;
      /* 무지개: 그은 길이에 따라 색이 빨→주→노→초→파→보로 계속 바뀌어요 */
      if(s.c==='rainbow'){
        cx.lineWidth=3.5; let d=0;
        if(s.pts.length===1){ cx.strokeStyle='hsl(0 90% 55%)'; cx.beginPath(); cx.moveTo(s.pts[0].x,s.pts[0].y); cx.lineTo(s.pts[0].x+.1,s.pts[0].y); cx.stroke(); return; }
        for(let i=1;i<s.pts.length;i++){
          const a=s.pts[i-1], b=s.pts[i];
          cx.strokeStyle='hsl('+Math.round(d*0.8%360)+' 90% 55%)';
          cx.beginPath(); cx.moveTo(a.x,a.y); cx.lineTo(b.x,b.y); cx.stroke();
          d+=Math.hypot(b.x-a.x,b.y-a.y);
        }
        return;
      }
      cx.strokeStyle=s.c; cx.lineWidth=3.5; cx.beginPath();
      s.pts.forEach(function(p,i){ if(i) cx.lineTo(p.x,p.y); else cx.moveTo(p.x,p.y); });
      if(s.pts.length===1) cx.lineTo(s.pts[0].x+.1,s.pts[0].y);
      cx.stroke();
    });
    /* 펜을 화면에 대고 쓰는 중에는 점을 안 보여요. 살짝 띄웠을 때만 작은 점으로 위치를 알려줘요 */
    if(hov&&!cur){
      cx.fillStyle=col==='rainbow'?'hsl(280 80% 60%)':col; cx.strokeStyle=col==='#474747'?'#fff':'rgba(0,0,0,.35)'; cx.lineWidth=1;
      cx.beginPath(); cx.arc(hov.x,hov.y,3,0,Math.PI*2); cx.fill(); cx.stroke();
    }
  }
  function loop(){ if(!raf) raf=requestAnimationFrame(draw); }
  function add(e){
    let list=[];
    try{ list=e.getCoalescedEvents?e.getCoalescedEvents():[]; }catch(x){ list=[]; }
    if(!list.length) list=[e];
    list.forEach(function(c){ cur.pts.push({x:c.clientX,y:c.clientY}); });
  }
  /* 펜을 떼면 획이 끝나요. 아이패드가 선을 중간에 끊었을 때만(0.25초 안) 같은 획으로 이어요 */
  function begin(){
    const last=strokes[strokes.length-1];
    if(last&&last.cx&&last.end&&last.c===col&&performance.now()-last.end<250){ cur=last; cur.end=0; cur.cx=0; }
    else { cur={pts:[],end:0,c:col}; strokes.push(cur); }
  }
  /* 지우기 표시: 동그라미를 그리고 끝에 돼지꼬리(작은 고리)를 붙이면, 동그라미에 겹치거나 안에 든 글씨가 지워져요.
     동그라미가 아무 글씨에도 안 닿으면 그냥 그린 선으로 남아요. */
  function lassoErase(s,all){
    const P=s.pts; if(P.length<12) return null;
    const R=[P[0]]; P.forEach(function(p){ const l=R[R.length-1]; if(Math.hypot(p.x-l.x,p.y-l.y)>=4) R.push(p); });
    const n=R.length; if(n<14) return null;
    function cr(a,b,c){ return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x); }
    function hitSeg(a,b,c,d){ const d1=cr(c,d,a),d2=cr(c,d,b),d3=cr(a,b,c),d4=cr(a,b,d); return ((d1>0)!==(d2>0))&&((d3>0)!==(d4>0)); }
    function area(q){ let t=0; for(let i=0;i<q.length;i++){ const a=q[i],b=q[(i+1)%q.length]; t+=a.x*b.y-b.x*a.y; } return Math.abs(t)/2; }
    const loops=[];
    for(let j=2;j<n-1;j++) for(let i=0;i<j-1;i++){ if(hitSeg(R[i],R[i+1],R[j],R[j+1])) loops.push({i:i,j:j,a:area(R.slice(i+1,j+1))}); }
    let big=null; for(const L of loops){ if(L.a>=2500){ big=L; break; } }
    if(!big) return null;
    const tail=loops.some(function(L){ return L.i>=big.j&&L.a>=15&&L.a<big.a*0.3; });
    if(!tail) return null;
    const poly=R.slice(big.i+1,big.j+1);
    function inside(p){ let c=false; for(let i=0,k=poly.length-1;i<poly.length;k=i++){ const a=poly[i],b=poly[k]; if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)) c=!c; } return c; }
    function near(p){ for(let i=0;i<poly.length;i++){ const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy; let t=l?((p.x-a.x)*dx+(p.y-a.y)*dy)/l:0; t=Math.max(0,Math.min(1,t)); if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<6) return true; } return false; }
    const gone=all.filter(function(o){ return o!==s&&o.pts.some(function(p){ return inside(p)||near(p); }); });
    if(!gone.length) return null;
    return all.filter(function(o){ return o!==s&&gone.indexOf(o)<0; });
  }
  function end(){ if(cur){ const s=cur; cur.end=performance.now(); cur=null; if(!s.cx){ const r=lassoErase(s,strokes); if(r) strokes=r; } } }
  function set(v){
    on=v; layer.hidden=!on; clr.hidden=!on; pal.hidden=!on; pal.classList.toggle('open',on);
    document.documentElement.classList.toggle('pen-on',on);
    btn.setAttribute('aria-pressed',String(on));
    btn.setAttribute('aria-label',on?'펜 끄기':'펜 켜기');
    strokes=[]; cur=null; hov=null;
    if(on){ place(); size(); } else cx.clearRect(0,0,innerWidth,innerHeight);
  }
  btn.addEventListener('click',function(){ set(!on); });
  clr.addEventListener('click',function(){ strokes=[]; cur=null; loop(); });
  addEventListener('resize',function(){ if(on) size(); });
  document.addEventListener('keydown',function(e){ if(on&&e.key==='Escape') set(false); });

  function ctl(e){ return e.target&&e.target.closest&&e.target.closest('.pen-b,.pen-c,.pen-p'); }
  function isPen(e){ return on&&e.pointerType==='pen'&&!ctl(e); }
  document.addEventListener('pointerdown',function(e){
    if(!isPen(e)) return;
    e.stopPropagation(); e.preventDefault(); block=Date.now()+700;
    pal.classList.remove('open');
    begin(); add(e); hov={x:e.clientX,y:e.clientY}; loop();
  },true);
  document.addEventListener('pointermove',function(e){
    if(!isPen(e)) return;
    e.stopPropagation(); e.preventDefault();
    if(e.buttons){ if(!cur) begin(); add(e); }
    hov={x:e.clientX,y:e.clientY}; loop();
  },true);
  document.addEventListener('pointerup',function(e){
    if(!isPen(e)) return;
    e.stopPropagation(); e.preventDefault(); block=Date.now()+700;
    end(); loop();
  },true);
  document.addEventListener('pointercancel',function(e){ if(on&&e.pointerType==='pen'){ if(cur) cur.cx=1; end(); loop(); } },true);
  document.addEventListener('pointerout',function(e){ if(on&&e.pointerType==='pen'&&!e.relatedTarget&&!e.buttons){ end(); hov=null; loop(); } },true);
  ['click','dblclick','mousedown','mouseup','contextmenu'].forEach(function(t){
    document.addEventListener(t,function(e){ if(on&&Date.now()<block&&!ctl(e)){ e.preventDefault(); e.stopPropagation(); } },true);
  });
  function stylus(e){ const t=e.changedTouches||e.touches; if(!t) return false; for(let i=0;i<t.length;i++){ if(t[i].touchType==='stylus') return true; } return false; }
  ['touchstart','touchmove','touchend'].forEach(function(t){
    document.addEventListener(t,function(e){ if(on&&stylus(e)&&!ctl(e)) e.preventDefault(); },{capture:true,passive:false});
  });
  document.addEventListener('selectstart',function(e){ if(on) e.preventDefault(); },true);
})();
