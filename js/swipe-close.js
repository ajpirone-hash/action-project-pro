/* v0.34 swipe down to close an open job (touch devices) */
(function(){
  var dr=document.getElementById('drawer'); if(!dr) return;
  var mq=window.matchMedia?matchMedia('(hover: none) and (pointer: coarse)'):null;
  function setTouch(){ document.documentElement.classList.toggle('touch',!!(mq&&mq.matches)); }
  if(mq){ mq.addEventListener?mq.addEventListener('change',setTouch):mq.addListener(setTouch); }
  var y0=0,x0=0,dy=0,t0=0,active=false,decided=false,fromTop=false;
  function scroller(t){ var db=dr.querySelector('.db'); return db; }
  dr.addEventListener('touchstart',function(e){
    if(!document.documentElement.classList.contains('touch')||!dr.classList.contains('open')||e.touches.length!==1) return;
    var t=e.target, db=scroller();
    if(t.closest('input,select,textarea,button:not(#dClose),a,.tabs,.seg,.jscroll,.tscroll,table')&&!t.closest('.dh')) { if(!(db&&db.scrollTop<=0)) return; }
    fromTop = !!t.closest('.dh,.swipezone,.jtabs') || (e.touches[0].clientY - dr.getBoundingClientRect().top) < 30;
    if(!fromTop && !(db&&db.scrollTop<=0)) return;
    y0=e.touches[0].clientY; x0=e.touches[0].clientX; dy=0; t0=Date.now(); active=true; decided=false;
  },{passive:true});
  dr.addEventListener('touchmove',function(e){
    if(!active) return;
    var y=e.touches[0].clientY, x=e.touches[0].clientX, d=y-y0;
    if(!decided){ if(Math.abs(d)<8&&Math.abs(x-x0)<8) return; decided=true;
      if(d<=0||Math.abs(x-x0)>Math.abs(d)){ active=false; return; }
      var db=scroller(); if(!fromTop&&db&&db.scrollTop>0){ active=false; return; }
      dr.classList.add('dragging'); }
    dy=Math.max(0,d); dr.style.transform='translateY('+dy+'px)';
    if(e.cancelable) e.preventDefault();
  },{passive:false});
  function end(){
    if(!active) return; active=false;
    if(!decided){ return; }
    dr.classList.remove('dragging');
    var v=dy/Math.max(1,Date.now()-t0);
    if(dy>Math.min(160,window.innerHeight*0.22)||v>0.6){ dr.style.transform=''; if(typeof closeJob==='function') closeJob(); }
    else { dr.style.transform=''; }
    dy=0;
  }
  dr.addEventListener('touchend',end); dr.addEventListener('touchcancel',end);
  // tap the grab handle to close
  dr.addEventListener('click',function(e){ if(document.documentElement.classList.contains('touch')&&e.target===dr&&e.clientY-dr.getBoundingClientRect().top<26&&typeof closeJob==='function') closeJob(); });
})();
