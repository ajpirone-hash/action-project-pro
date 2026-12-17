/* v0.32 appearance switch + phone tab bar */
(function(){
  var root=document.documentElement, mq=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):null;
  function apply(m){ var d=m==='dark'||(m==='system'&&mq&&mq.matches); root.classList.toggle('dark',d); root.dataset.appear=m;
    document.querySelectorAll('#appear button').forEach(function(b){b.classList.toggle('on',b.dataset.ap===m)});
    var tc=document.querySelector('meta[name=theme-color]'); if(tc) tc.content=d?'#000000':'#0d1b2e'; }
  function cur(){ try{return localStorage.getItem('apAppearance')||'system'}catch(e){return 'system'} }
  document.querySelectorAll('#appear button').forEach(function(b){ b.onclick=function(){ try{localStorage.setItem('apAppearance',b.dataset.ap)}catch(e){} apply(b.dataset.ap); }; });
  if(mq){ var f=function(){ if(cur()==='system') apply('system'); }; mq.addEventListener?mq.addEventListener('change',f):mq.addListener(f); }
  apply(cur());
  var go={jobs:function(){ if(typeof closeJob==='function') closeJob(); window.scrollTo({top:0,behavior:'smooth'}); },
          new:function(){ document.getElementById('btnNew').click(); }, newco:function(){ document.getElementById('btnNewCO').click(); }, intake:function(){ document.getElementById('btnIntake').click(); },
          settings:function(){ document.getElementById('btnSettings').click(); }};
  document.querySelectorAll('#iostab button').forEach(function(b){ b.onclick=function(){ go[b.dataset.t]&&go[b.dataset.t](); }; });
  var bi=document.getElementById('btnIntake'), ti=document.querySelector('#iostab [data-t=intake]');
  function badge(){ var s=bi.querySelector('.ibadge'), o=ti.querySelector('.ibadge'); if(o) o.remove(); if(s) ti.appendChild(s.cloneNode(true)); }
  if(bi&&ti&&window.MutationObserver){ new MutationObserver(badge).observe(bi,{childList:true,subtree:true}); badge(); }
})();
