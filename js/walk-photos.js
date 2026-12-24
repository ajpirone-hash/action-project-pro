/* v1.18 Walkthrough photos. Used by the app (index.html) and by the crew page (walk.html), so it leans on nothing else.
   A photo is shrunk on the phone, kept in a small waiting list on the phone (so no signal loses nothing), and sent to
   the Google script that saves it in the job's folder in Google Drive. The app keeps only the Drive file id and a
   tiny preview, never the photo itself. The script's address is not in this code: the owner saves it in Rates & settings.
   A waiting photo: {k, scope ('job:<id>' or 'link:<code>'), qid, label, by, b64, at, err, plus what the caller adds}. */
window.WalkPhotos = (function(){
  var DB = 'apWalkPhotos', ST = 'q', MAX_SIDE = 1600, QUALITY = 0.72, PREVIEW = 64;
  var mem = null;                                  // used when the phone won't give us a database (private tabs)
  function open(){ return new Promise(function(res, rej){ try{ var r = indexedDB.open(DB, 1);
    r.onupgradeneeded = function(){ r.result.createObjectStore(ST, {keyPath:'k'}); };
    r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }catch(e){ rej(e); } }); }
  function run(mode, fn){
    if(mem) return Promise.resolve(fn(null));
    return open().then(function(db){ return new Promise(function(res, rej){ var t = db.transaction(ST, mode), out = fn(t.objectStore(ST));
      t.oncomplete = function(){ db.close(); res(out && 'result' in out ? out.result : out); }; t.onerror = t.onabort = function(){ db.close(); rej(t.error); }; }); })
      .catch(function(){ mem = mem || {}; return fn(null); });
  }
  function put(rec){ return run('readwrite', function(s){ if(s) return s.put(rec); mem[rec.k] = rec; }); }
  function del(k){ return run('readwrite', function(s){ if(s) return s.delete(k); delete mem[k]; }); }
  function all(scope){ return run('readonly', function(s){ return s ? s.getAll() : Object.keys(mem).map(function(k){ return mem[k]; }); })
    .then(function(L){ return (L||[]).filter(function(r){ return !scope || r.scope===scope; }).sort(function(a, b){ return a.at - b.at; }); }); }

  function draw(img, side, q){
    var k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth*k)); c.height = Math.max(1, Math.round(img.naturalHeight*k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
  }
  /* a picture file -> {b64 (the shrunk JPEG), bytes, before, v (tiny preview as a data: address)} */
  function shrink(file){
    var src = URL.createObjectURL(file), img = new Image();
    return new Promise(function(res, rej){ img.onload = res; img.onerror = function(){ rej(new Error('That file is not a picture this phone can read.')); }; img.src = src; })
      .then(function(){ var big = draw(img, MAX_SIDE, QUALITY), b64 = big.slice(big.indexOf(',')+1);
        return {b64: b64, bytes: Math.floor(b64.length*3/4), before: file.size, v: draw(img, PREVIEW, 0.5)}; })
      .finally(function(){ URL.revokeObjectURL(src); });
  }
  /* one call to the Google script. Sent as plain text so the browser doesn't ask the script for permission first. */
  function call(url, body){
    return fetch(url, {method:'POST', body: JSON.stringify(body), redirect:'follow'}).then(function(r){ if(!r.ok) throw new Error('Google answered ' + r.status); return r.json(); });
  }
  function okUrl(u){ return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(String(u||'').trim()); }
  function key(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  /* shrink a picture and put it on the waiting list. Gives back what the answer keeps: {k, v}, plus sizes for the screen. */
  function add(o){
    return shrink(o.file).then(function(s){ var rec = Object.assign({}, o.extra || {}, {k: key(), scope: o.scope, qid: o.qid, label: String(o.label||'').slice(0, 80), by: String(o.by||'').slice(0, 80), b64: s.b64, at: Date.now()});
      return put(rec).then(function(){ return {k: rec.k, v: s.v, before: s.before, after: s.bytes}; }); });
  }
  /* send what is waiting for one scope. who() gives the part that says who is asking ({t} or {idToken, jobId, name, sv}).
     done(rec, answer) is called for each one saved. A photo the script refuses stays, with the reason, until it is removed. */
  var busy = {};
  function drain(o){
    if(busy[o.scope] || !okUrl(o.url) || navigator.onLine===false) return Promise.resolve(0);
    busy[o.scope] = true; var n = 0;
    return all(o.scope).then(function(L){
      return L.reduce(function(p, rec){ return p.then(function(stop){ if(stop) return true;
        if(rec.err && !o.again && Date.now() - (rec.errAt||0) < 600000) return false;   // Google said no a moment ago: don't send the same photo over and over
        return Promise.resolve(o.who(rec)).then(function(who){ return call(o.url, Object.assign({do:'photo', q: rec.qid, label: rec.label, by: rec.by, data: rec.b64}, who)); })
          .then(function(a){ if(a && a.ok){ n++; return del(rec.k).then(function(){ o.done(rec, a); return false; }); }
            rec.err = String(a && a.why || 'Google did not take it').slice(0, 160); rec.errAt = Date.now(); return put(rec).then(function(){ if(o.refused) o.refused(rec); return false; }); },
            function(){ return true; });               // no signal or Google is down: stop, try again later
      }); }, Promise.resolve(false));
    }).then(function(){ return n; }, function(){ return n; }).finally(function(){ busy[o.scope] = false; });
  }
  function size(n){ return n >= 1e6 ? (n/1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n/1e3)) + ' KB'; }
  return {add: add, drain: drain, all: all, del: del, call: call, okUrl: okUrl, size: size, shrink: shrink,
    link: function(id){ return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }};
})();
