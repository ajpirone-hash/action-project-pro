/* ==========================================================================
   v1.16 VIEW AS  (owner only)
   The owner taps their name and picks a view: the app then runs as that title would see it (Plumbing manager,
   Plumbing estimator, Plumbing project manager, Plumbing department, or a foreman). "Back to Owner" ends it.

   How:
   1 THE PICK  sessionStorage 'apViewAs' {role, who}. Picking a view saves it and reloads the page; Cloud.signedIn calls
     ViewAs.enter() right after it has worked out that the signed-in login is the owner, and nowhere else. So no other
     login can get a view, and a view never gives more access than the login already has: Firebase still sees the owner.
     Closing the tab ends the view.
   2 THE APP RUNS AS THAT TITLE  every screen asks Cloud.role (canEdit, canEditPM, Foreman.on ...), so enter() sets
     Cloud.role to the picked title. A foreman view loads what a foreman's phone loads: the field copies of the jobs
     assigned to that foreman (js/foreman.js), never the jobs themselves. So the owner sees exactly what was copied
     for the field, with no prices. "All foreman jobs" shows every field copy.
   3 NOTHING IS SAVED  while a view is on, every write is stopped before it reaches Firebase: Cloud.db and
     Cloud.storage are swapped for guarded stand-ins (guard() below) that let reads through and answer "done" to
     set / update / delete / add / batch / put without sending anything. A file added in a view is kept in memory
     for that visit only. The things this device keeps (drafts and settings in browser storage, saved blank forms,
     the PC job folder) are held in memory or left alone too, so a try-out never shows up later in a real session.
     The office app's own housekeeping (filing foreman entries, field copies, files the Claude login added) is
     switched off in a view.
   Nothing here changes how a job is stored, and no Firebase rules change.
   ========================================================================== */
(function(){
const KEY = 'apViewAs';
const VIEWS = [
  ['manager',   'Edits everything. No Estimating page'],
  ['estimator', 'Edits everything, with the Estimating page'],
  ['pm',        'Edits the Project Manager page, views jobs'],
  ['dept',      'Views everything, changes nothing'],
  ['foreman',   'Only their jobs, with no prices']
];
const esc = s => String(s==null ? '' : s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isEmail = s => /^[^\s@]{1,80}@[^\s@]{1,120}$/.test(s);

/* ---------- the guard: reads go through, writes stop here ---------- */
const real = new WeakMap(), made = new WeakMap();      // stand-in -> real object, real object -> its stand-in
const unwrap = v => (v && real.get(v)) || v;
const tried = new Map();                               // storage path -> local link of a file added in this view (null = deleted in this view)
const STOP = {fs: new Set(['set','update','delete','add','runTransaction','clearPersistence','terminate']), st: new Set(['put','putString','delete','updateMetadata'])};
const PLAIN = new Set(['data','getMetadata','getDownloadURL','toString','toJSON','isEqual','valueOf']);   // these hand back plain values, never something that can write
const isSnap = t => 'exists' in t || 'docs' in t;      // a document or a query result: its get(field) is a plain read
const notFound = () => Object.assign(new Error('Object does not exist (deleted in this view).'), {code:'storage/object-not-found'});
function fakeBatch(){ const b = {set(){ return b; }, update(){ return b; }, delete(){ return b; }, commit(){ VA.hit(); return Promise.resolve(); }}; return b; }
function fakeUpload(t, kind, data, meta){
  const size = data && (data.size || data.byteLength || data.length) || 0;
  let url = ''; try{ if(typeof Blob!=='undefined' && data instanceof Blob) url = URL.createObjectURL(data); else if(typeof data==='string' && /^data:/.test(data)) url = data; }catch(_){}
  tried.set(String(t.fullPath), url);
  const snap = {ref: guard(t, kind), state:'success', bytesTransferred:size, totalBytes:size, metadata:Object.assign({fullPath:t.fullPath, name:t.name, size}, meta||{})};
  const p = Promise.resolve(snap);
  return {snapshot:snap, then:(a,b)=>p.then(a,b), catch:a=>p.catch(a), finally:a=>p.finally(a), cancel:()=>false, pause:()=>false, resume:()=>false,
    on(_ev, next, _err, done){ const o = next && typeof next==='object' ? next : {next, complete:done}; setTimeout(()=>{ try{ if(o.next) o.next(snap); if(o.complete) o.complete(); }catch(e){ console.warn(e); } }, 0); return ()=>{}; }};
}
function stopped(t, p, args, kind){
  VA.hit();
  if(kind==='st'){
    if(p==='put' || p==='putString') return fakeUpload(t, kind, args[0], args[1]);
    if(p==='delete'){ tried.set(String(t.fullPath), null); return Promise.resolve(); }
    return Promise.resolve({});                                               // updateMetadata
  }
  if(p==='add') return Promise.resolve(guard(t.doc(), kind));                 // a new id made on this device; nothing is sent
  if(p==='runTransaction') return Promise.reject(Object.assign(new Error('Nothing is saved while you are viewing as someone else.'), {code:'view-only'}));
  return Promise.resolve();
}
/* a function the app hands in (a live-update callback) gets guarded results; anything else goes to Firebase as the real object */
const arg = (a, kind) => typeof a==='function' ? (...x)=>a(...x.map(y=>guard(y, kind))) : unwrap(a);
function guard(t, kind){
  if(t===null || typeof t!=='object') return t;                               // plain values, and functions (the "stop listening" one)
  if(real.has(t)) return t;
  if(made.has(t)) return made.get(t);
  if(Array.isArray(t)) return t.map(x=>guard(x, kind));
  if(t instanceof Promise) return t.then(v=>guard(v, kind));
  if(t instanceof Error || t instanceof Date) return t;
  const px = new Proxy(t, {
    get(o, p){
      const v = Reflect.get(o, p, o);
      if(typeof p==='symbol') return v;
      if(typeof v!=='function') return p==='metadata' ? v : guard(v, kind);
      if(p==='batch') return ()=>fakeBatch();
      if(STOP[kind].has(p) && !isSnap(o)) return (...a)=>stopped(o, p, a, kind);
      if(kind==='st' && (p==='getDownloadURL' || p==='getMetadata') && tried.has(String(o.fullPath))){
        const u = tried.get(String(o.fullPath));
        return ()=> u===null ? Promise.reject(notFound()) : Promise.resolve(p==='getDownloadURL' ? u : {fullPath:o.fullPath, name:o.name});
      }
      if(PLAIN.has(p) || (p==='get' && isSnap(o))) return (...a)=>v.apply(o, a.map(unwrap));
      return (...a)=>guard(v.apply(o, a.map(x=>arg(x, kind))), kind);
    }
  });
  real.set(px, t); made.set(t, px);
  return px;
}

/* what this device keeps: held in memory while a view is on, so a draft typed in a view never shows up in a real session */
const KEEP = /^(apAppearance|apCloseSide|apHowTour:|apHowLater$|aa\.)/;      // look and one-time hints: fine to remember
function holdDevice(){
  try{
    const LS = window.localStorage, P = Storage.prototype, g = P.getItem, s = P.setItem, r = P.removeItem, mem = new Map();
    P.getItem = function(k){ k = String(k); return this===LS && mem.has(k) ? mem.get(k) : g.call(this, k); };
    P.setItem = function(k, v){ k = String(k); if(this===LS && !KEEP.test(k)) mem.set(k, String(v)); else s.call(this, k, v); };
    P.removeItem = function(k){ k = String(k); if(this===LS && !KEEP.test(k)) mem.set(k, null); else r.call(this, k); };
  }catch(_){}
  if(typeof IDB!=='undefined'){ const g = IDB.get.bind(IDB), mem = new Map(); IDB.set = async (k, v)=>{ mem.set(k, v); }; IDB.get = async k => mem.has(k) ? mem.get(k) : g(k); }
  if(typeof FileLayer!=='undefined'){                                         // the job folder on the PC is never touched from a view
    FileLayer.init = async function(){ this.state = this.supported() ? 'off' : 'unsupported'; };
    FileLayer.connect = FileLayer.changeFolder = async ()=>{ toast('The PC job folder is not connected while you are viewing as someone else.'); return false; };
  }
}
/* housekeeping an office app does by itself. In a view it would only shuffle things on screen that can't be saved. */
function quietOffice(C){
  C.adoptUploads = function(){};
  if(window.Field){ Field.sync = function(){}; Field.adopt = async function(){}; }
}

const VA = window.ViewAs = {
  VIEWS, pick: null, guard,
  on(){ return !!this.pick; },
  all(){ return !!this.pick && this.pick.role==='foreman' && !this.pick.who; },        // "All foreman jobs": every field copy
  stored(){
    try{
      const v = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if(!v || !VIEWS.some(([k])=>k===v.role)) return null;
      const who = v.role==='foreman' && isEmail(String(v.who||'')) ? String(v.who).toLowerCase() : '';
      return {role:v.role, who};
    }catch(_){ return null; }
  },
  /* Called by Cloud.signedIn for the owner login only, before anything is read. If the guard can't be put in place the view is dropped. */
  enter(C){
    if(C.role!=='owner'){ this.clear(); return false; }
    const v = this.stored(); if(!v) return false;
    try{
      C.db = guard(C.db, 'fs');
      if(C.storage) C.storage = guard(C.storage, 'st');
      holdDevice(); quietOffice(C);
    }catch(e){ console.warn('view as:', e); this.clear(); location.reload(); return false; }
    this.pick = v;
    C.realRole = 'owner'; C.realEmail = C.email;
    C.role = v.role; if(v.who) C.email = v.who;
    document.documentElement.classList.add('viewing');
    this.bar();
    return true;
  },
  clear(){ try{ sessionStorage.removeItem(KEY); }catch(_){} },
  go(role, who){
    if(role==='owner') this.clear();
    else { try{ sessionStorage.setItem(KEY, JSON.stringify({role, who:who||''})); }catch(_){ return toast('This browser would not remember the view. Try again.'); } }
    try{ history.replaceState(null, '', location.pathname + location.search); }catch(_){}     // each view starts on its own first screen, not on a page or job the last one had open
    location.reload();
  },
  label(v){ v = v || this.pick; if(!v) return 'Owner'; const r = ROLES[v.role]; return v.role==='foreman' ? 'Foreman · ' + (v.who ? Cloud.nameOf(v.who) : 'all foreman jobs') : r.label; },

  /* ---------- the yellow bar ---------- */
  hit(){ const b = document.getElementById('vxBar'); if(!b) return; b.classList.add('hit'); clearTimeout(this._h); this._h = setTimeout(()=>b.classList.remove('hit'), 1600); },
  bar(){
    if(document.getElementById('vxBar')) return;
    const b = document.createElement('div'); b.id = 'vxBar'; b.setAttribute('role', 'status');
    b.innerHTML = `<span class="vxeye" aria-hidden="true">👁</span><span class="vxtxt"><b>Viewing as ${esc(this.label())}</b><small><span class="vxidle">Try anything. Nothing is saved.</span><span class="vxhit">Not saved. You are only viewing.</span></small></span><button type="button" id="vxBack">Back to Owner</button>`;
    document.body.prepend(b);
    b.querySelector('#vxBack').onclick = ()=>this.go('owner');
    const fit = ()=>document.documentElement.style.setProperty('--vxh', b.offsetHeight + 'px');
    fit(); window.addEventListener('resize', fit); if(window.ResizeObserver) new ResizeObserver(fit).observe(b);
  },

  /* ---------- the menu under the owner's name ---------- */
  owner(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready && (Cloud.role==='owner' || Cloud.realRole==='owner'); },
  async foremen(){
    try{ const s = await Cloud.db.collection('members').get(); return s.docs.filter(d=>roleKey(d.data().role)==='foreman').map(d=>String(d.id).toLowerCase()).sort(); }
    catch(_){ return null; }
  },
  close(){ document.querySelectorAll('.vxscrim,.vxmenu').forEach(e=>e.remove()); document.removeEventListener('keydown', this._esc); const a = document.getElementById('btnAccount'); if(a) a.setAttribute('aria-expanded', 'false'); },
  menu(){
    this.close();
    const cur = this.pick || {role:'owner', who:''}, me = Cloud.realEmail || Cloud.email, btn = document.getElementById('btnAccount');
    const row = (k, name, what, extra='')=>{ const on = cur.role===k;
      return k==='foreman' ? `<div class="vxrow vxgroup ${on?'on':''}"><i class="vxdot" aria-hidden="true"></i><div><span class="vxn">${name}</span><small>${what}</small></div></div><div class="vxsub" id="vxFm">${extra}</div>`
        : `<button type="button" class="vxrow ${on?'on':''}" data-vx="${k}" aria-pressed="${on}"><i class="vxdot" aria-hidden="true"></i><div><span class="vxn">${name}</span><small>${what}</small></div></button>`; };
    const m = document.createElement('div'); m.className = 'vxmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Account and views');
    m.innerHTML = `<div class="vxhead"><div><h4>Signed in as</h4><div class="vxem">${esc(me)} · Owner</div></div><button type="button" class="vxx" aria-label="Close">✕</button></div>
      <div class="vxlab">See the app as</div>
      ${row('owner', 'Owner (you)', 'Everything, and changes are saved')}
      ${VIEWS.map(([k, what])=>row(k, ROLES[k].label, what, '<span class="vxnote">Looking up your foremen…</span>')).join('')}
      <div class="vxfoot"><span class="vxnote">In a view you can try anything. Nothing is saved.</span><button type="button" class="vxout" id="vxOut">Sign out</button></div>`;
    const s = document.createElement('div'); s.className = 'vxscrim';
    document.body.append(s, m);
    /* phone: a sheet from the bottom. Wider screens: a box beside the name, kept on screen. */
    if(window.innerWidth > 700 && btn){
      const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, top0 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vxh')) || 0;
      m.classList.add('box');
      m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
      m.style.top = Math.max(top0 + 8, Math.min(r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8, innerHeight - h - 8)) + 'px';
    } else m.classList.add('sheet');
    if(btn) btn.setAttribute('aria-expanded', 'true');
    s.onclick = ()=>this.close(); m.querySelector('.vxx').onclick = ()=>this.close();
    this._esc = e=>{ if(e.key==='Escape') this.close(); }; document.addEventListener('keydown', this._esc);
    const pickIt = (role, who)=>{ if(role===cur.role && (who||'')===(cur.who||'')) return this.close(); this.go(role, who); };
    m.querySelectorAll('[data-vx]').forEach(b=>b.onclick = ()=>pickIt(b.dataset.vx));
    m.querySelector('#vxOut').onclick = async ()=>{ this.close(); if(await askSure('Sign out?', `You're signed in as ${me}.`, 'Sign out')){ this.clear(); Cloud.auth.signOut(); } };
    const chip = (who, text)=>{ const on = cur.role==='foreman' && (cur.who||'')===who; return `<button type="button" class="vxchip ${on?'on':''}" data-vxf="${esc(who)}" aria-pressed="${on}">${esc(text)}</button>`; };
    this.foremen().then(L=>{
      const box = m.querySelector('#vxFm'); if(!box || !m.isConnected) return;
      box.innerHTML = (L||[]).map(e=>chip(e, Cloud.nameOf(e))).join('') + chip('', 'All foreman jobs')
        + (L===null ? '<span class="vxnote">Could not load the list of foremen.</span>' : !L.length ? '<span class="vxnote">No foremen added yet. Add one in Rates &amp; settings, People.</span>' : '');
      box.querySelectorAll('[data-vxf]').forEach(b=>b.onclick = ()=>pickIt('foreman', b.dataset.vxf));
    });
    const first = m.querySelector('.vxrow.on, .vxrow'); if(first && first.focus) first.focus({preventScroll:true});
  }
};
})();
