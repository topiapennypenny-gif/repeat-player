/* 공부 기록 기기 간 동기화 (노트북·아이패드 어디서 들어와도 이어가기)
   - 로그인: 더보카와 같은 로그인(이름 + 숫자 4자리)을 같이 써요. 한 번 하면 30일 유지.
   - 동기화 대상: 공부 달력 별, 책 단어 퀴즈 진행/고치기/책 선택, 뉴스 따라 읽기·받아쓰기 기록
   - 두 기기 기록은 "합쳐요" (한쪽이 다른 쪽을 지우지 않아요). 서버: worker/index.js 의 /ysync */
(function(){
  var URL_='https://clash-check.topiapennypenny.workers.dev';
  var AUTH='tvauth';
  var OK=/^(ck_(prog|fix|book)|(?!tv_)[a-z0-9]+_(prog|fix)(_done)?|star_log|star_manual|news_done_[a-z]+_[a-z]+|news_src)$/;
  var rawSet=Storage.prototype.setItem,rawRem=Storage.prototype.removeItem;
  var dirty=false,busy=false,timer=null,lastPush=0,au=null,pillEl=null;

  function ls(){try{return window.localStorage}catch(e){return null}}
  function getAuth(){try{var a=JSON.parse(ls().getItem(AUTH)||'null');return a&&a.token?a:null}catch(e){return null}}
  function api(path,body,keep){
    return fetch(URL_+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:!!keep})
      .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok){var e=new Error(j.error||'서버에 문제가 있어요.');e.status=r.status;throw e}return j})});
  }
  function keys(){var a=[],L=ls();if(!L)return a;for(var i=0;i<L.length;i++){var k=L.key(i);if(OK.test(k))a.push(k)}return a}

  /* ---------- 합치기 ---------- */
  function isObj(x){return x&&typeof x==='object'&&!Array.isArray(x)}
  function merge(a,b,k){                       // a=이 기기, b=서버
    if(a===undefined)return b;if(b===undefined)return a;
    if(isObj(a)&&isObj(b)){var o={},i;for(i in a)o[i]=a[i];for(i in b)o[i]=(i in a)?merge(a[i],b[i],k):b[i];return o}
    if(Array.isArray(a)&&Array.isArray(b)){var seen={},out=[];a.concat(b).forEach(function(x){var s=JSON.stringify(x);if(!seen[s]){seen[s]=1;out.push(x)}});return out}
    if(typeof a==='number'&&typeof b==='number'){
      if(/_prog$/.test(k)&&a%1===0&&b%1===0)return a|b;      // 푼 기록(비트)은 합쳐요
      return Math.max(a,b)}
    if(k==='star_manual')return a;              // 손으로 붙이고 뗀 별은 이 기기 것을 따라요
    return a;                                    // 그 밖엔 이 기기 것 (책 선택 등)
  }
  function mergeVal(k,local,server){
    if(server==null)return local;if(local==null)return server;
    if(local===server)return local;
    if(k==='ck_book'||k==='news_src')return local;
    try{return JSON.stringify(merge(JSON.parse(local),JSON.parse(server),k))}catch(e){return local}
  }

  /* ---------- 알림 표시 ---------- */
  function pill(t,click){
    if(!pillEl){
      pillEl=document.createElement('button');pillEl.type='button';pillEl.id='sy-pill';
      pillEl.style.cssText='position:fixed;left:10px;bottom:10px;z-index:9998;border:1px solid #d1d5db;background:#fff;color:#4b5563;border-radius:999px;padding:0 12px;min-height:30px;font-size:12px;box-shadow:0 1px 4px rgba(0,0,0,.12);cursor:pointer;opacity:.92';
      (document.body||document.documentElement).appendChild(pillEl);
    }
    pillEl.textContent=t;pillEl.onclick=click||null;pillEl.style.cursor=click?'pointer':'default';
  }

  /* ---------- 로그인 창 ---------- */
  function login(msg){
    var w=document.createElement('div');
    w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    w.innerHTML='<div style="background:#fff;border-radius:16px;padding:20px;width:100%;max-width:340px;font:15px/1.5 system-ui,sans-serif;color:#1f2328">'+
      '<b style="font-size:17px">☁ 기록 이어가기</b>'+
      '<p style="margin:6px 0 12px;color:#6b7280;font-size:13px">한 번만 로그인하면 노트북·아이패드 어디서 들어와도 공부 기록이 이어져요. (더보카 로그인과 같아요)</p>'+
      '<input id="sy-n" placeholder="이름" autocomplete="off" maxlength="20" style="width:100%;box-sizing:border-box;padding:10px;font-size:16px;border:1px solid #d1d5db;border-radius:10px">'+
      '<input id="sy-p" type="password" inputmode="numeric" maxlength="4" placeholder="비밀번호 숫자 4자리" autocomplete="off" style="width:100%;box-sizing:border-box;padding:10px;font-size:16px;border:1px solid #d1d5db;border-radius:10px;margin-top:8px">'+
      '<div id="sy-m" style="color:#b91c1c;font-size:13px;min-height:18px;margin-top:6px">'+(msg||'')+'</div>'+
      '<div style="display:flex;gap:8px;margin-top:6px"><button id="sy-go" style="flex:1;min-height:42px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-size:15px">들어가기</button><button id="sy-x" style="min-height:42px;border-radius:10px;border:1px solid #d1d5db;background:#fff;padding:0 14px;font-size:15px">나중에</button></div></div>';
    document.body.appendChild(w);
    var n=w.querySelector('#sy-n'),p=w.querySelector('#sy-p'),m=w.querySelector('#sy-m'),b=w.querySelector('#sy-go');
    function go(){
      var nm=n.value.trim(),pw=p.value.trim();
      if(!nm){m.textContent='이름을 써 주세요.';return}
      if(pw&&!/^\d{4}$/.test(pw)){m.textContent='비밀번호는 숫자 4자리예요.';return}
      b.disabled=true;b.textContent='확인 중…';m.textContent='';
      api('/auth',{name:nm,pin:pw}).then(function(j){
        rawSet.call(ls(),AUTH,JSON.stringify({token:j.token,name:j.name,role:j.role,ts:0,dirty:false}));
        w.remove();start(true);
      }).catch(function(e){b.disabled=false;b.textContent='들어가기';m.textContent=e.status?e.message:'인터넷 연결을 확인해 주세요.'});
    }
    b.onclick=go;w.querySelector('#sy-x').onclick=function(){w.remove()};
    [n,p].forEach(function(el){el.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go()}})});
    n.focus();
  }

  /* ---------- 받기 + 합치기 + 올리기 ---------- */
  function run(first){
    if(busy||!au)return Promise.resolve();
    busy=true;pill('☁ 맞추는 중…');
    return api('/ysync',{token:au.token}).then(function(j){
      var srv=j.data||{},L=ls(),changedLocal=false,put={},k;
      var all={};keys().forEach(function(x){all[x]=1});Object.keys(srv).forEach(function(x){if(OK.test(x))all[x]=1});
      for(k in all){
        var loc=L.getItem(k),sv=srv[k],mg=mergeVal(k,loc,sv);
        if(mg!=null&&mg!==loc){rawSet.call(L,k,mg);changedLocal=true}
        if(mg!=null&&mg!==sv)put[k]=mg;
      }
      var needPush=Object.keys(put).length>0;
      var p=needPush?api('/ysync',{token:au.token,put:put}):Promise.resolve();
      return p.then(function(){
        busy=false;dirty=false;lastPush=Date.now();
        pill('☁ '+(au.name||'')+' · 저장됨',function(){if(confirm('이 기기의 기록 동기화를 끌까요? (나중에 다시 로그인하면 돼요)')){rawRem.call(ls(),AUTH);location.reload()}});
        if(changedLocal&&first){
          var t=0;try{t=+sessionStorage.getItem('sy_rl')||0}catch(e){}
          if(Date.now()-t>30000){try{sessionStorage.setItem('sy_rl',String(Date.now()))}catch(e){}location.reload()}
        }
      });
    }).catch(function(e){
      busy=false;
      if(e.status===401){try{rawRem.call(ls(),AUTH)}catch(x){}au=null;pill('☁ 다시 로그인하기',function(){login('로그인이 풀렸어요. 다시 들어와 주세요.')});return}
      pill('☁ 저장 실패 · 인터넷 확인',function(){run(false)});
    });
  }
  function markDirty(){
    if(!au)return;dirty=true;
    clearTimeout(timer);timer=setTimeout(function(){run(false)},Math.max(4000,20000-(Date.now()-lastPush)));
  }
  Storage.prototype.setItem=function(k,v){rawSet.call(this,k,v);if(this===ls()&&OK.test(k))markDirty()};
  Storage.prototype.removeItem=function(k){rawRem.call(this,k)};
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='hidden'){if(dirty&&au){clearTimeout(timer);run(false)}}
    else if(au&&Date.now()-lastPush>60000)run(true);
  });

  function start(first){
    au=getAuth();
    if(!au){pill('☁ 로그인하고 기록 이어가기',function(){login()});return}
    run(first);
  }
  function ready(){start(true)}
  if(document.body)ready();else document.addEventListener('DOMContentLoaded',ready);
})();
