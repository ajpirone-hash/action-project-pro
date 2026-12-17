/* v1.09 Offline field mode. Registers sw.js (see that file for what it saves) and shows an "Offline" card in Rates & settings:
   whether the app is saved on this device, how many opened files are saved, and a button to clear them. */
(function(){
  if(!('serviceWorker' in navigator) || !window.isSecureContext) return;
  var meta = document.querySelector('meta[name="app-version"]'), v = meta ? meta.content : 'dev';
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('sw.js?v=' + encodeURIComponent(v)).catch(function(){});
  });
  async function fileCount(){ try{ var c = await caches.open('ap-files'); return (await c.keys()).length; }catch(_){ return 0; } }
  function card(){
    var box = document.getElementById('settingsBox'); if(!box || document.getElementById('offCard')) return;
    var row = box.lastElementChild, d = document.createElement('div'); d.id = 'offCard';
    d.innerHTML = '<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Working with no signal</h4>' +
      '<div class="note" id="offTxt">Checking…</div><div style="margin-top:8px"><button type="button" class="btn sm" id="offClear" style="display:none">Clear saved files</button></div>';
    box.insertBefore(d, row);
    async function paint(){
      var ready = !!navigator.serviceWorker.controller, n = await fileCount(), t = document.getElementById('offTxt'); if(!t) return;
      t.innerHTML = (ready ? '<b style="color:var(--won)">✓ Saved on this device.</b> The app opens with no signal, and your jobs and material lists show from the copy this device keeps. Changes you make offline sync when the signal is back.'
                           : '<b>Not saved on this device yet.</b> Open the app once with a signal, then close and reopen it.')
        + ' Quote letters, prints and PDFs you have opened (' + n + ' saved) also open offline. Open one while you have a signal to save it.';
      document.getElementById('offClear').style.display = n ? '' : 'none';
    }
    document.getElementById('offClear').onclick = async function(){ try{ await caches.delete('ap-files'); }catch(_){} paint(); };
    paint();
  }
  var b = document.getElementById('btnSettings');
  if(b){ var s = b.onclick; b.onclick = function(){ if(s) s.apply(this, arguments); setTimeout(card, 0); }; }
})();
