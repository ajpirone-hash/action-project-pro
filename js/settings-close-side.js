/* v0.35 close side: "This device" option in Rates & settings */
(function(){
  var btn=document.getElementById('btnSettings'); if(!btn) return;
  var orig=btn.onclick;
  btn.onclick=function(){ var r=orig&&orig.apply(this,arguments);
    var box=document.getElementById('settingsBox'); if(box&&!box.querySelector('.devopt')){
      var left=document.documentElement.classList.contains('closeleft');
      var d=document.createElement('div'); d.className='devopt';
      d.innerHTML='<h4>This device only</h4><label><input type="checkbox" id="optCloseLeft"'+(left?' checked':'')+'> Put the job close button (✕) on the left</label><div class="note" style="margin-top:4px">Use this if something on your screen covers the top-right corner, like the Control Center button on an ASUS Zenbook Duo. Phones and tablets close a job by swiping down, so this only changes computers.</div>';
      var h3=box.querySelector('h3'); if(h3&&h3.nextSibling) box.insertBefore(d,h3.nextSibling); else box.appendChild(d);
      d.querySelector('input').onchange=function(e){ var on=e.target.checked; document.documentElement.classList.toggle('closeleft',on);
        try{ on?localStorage.setItem('apCloseSide','left'):localStorage.removeItem('apCloseSide'); }catch(_){} };
    }
    return r; };
})();
