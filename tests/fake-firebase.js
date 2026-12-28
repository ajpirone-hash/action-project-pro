/* A stand-in for the Firebase SDK, used only by the tests (tests/cloud.spec.js serves it in place of sdk/firebase-app-compat.js).
   It lets the signed-in app run against made-up data, with no real Firebase anywhere.
   window.__fb (set by the test before the page loads):
     user    'someone@example.com' or null (signed out)
     cache   {'ws/main/jobs': {id: {json, by}}, ...}   what this device saved on an earlier visit
     server  same shape: what the server holds
     delay   ms until the server answers; -1 = no signal (it never answers)
   window.__fb.writes collects every write the app sends: {path, id, data|null}.
   window.__fb.reads collects every place the app asks to read (a collection path, or collection/doc for one doc).
   window.__fb.deny: collection paths the "rules" refuse, e.g. ['ws/main/jobs']. Reading one fails with permission-denied.
   A read with .where(field, '==' | 'array-contains', value) gets only the matching docs and is recorded as 'path?field op value'.
   window.__fb.must: {'ws/main/field': 'who array-contains sam@example.com'} = the "rules" refuse that collection unless asked that way. */
(function(){
  const F = window.__fb = Object.assign({user:null, cache:{}, server:{}, delay:0, writes:[], reads:[], deny:[]}, window.__fb || {});
  const deniedBy = (path, asked) => (F.deny||[]).includes(path) || !!((F.must||{})[path] && (F.must||{})[path]!==asked), no = () => Object.assign(new Error('Missing or insufficient permissions.'), {code:'permission-denied'});
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const docSnap = (id, data, pending) => ({id, exists: data!==undefined, data: () => data, metadata: {hasPendingWrites: !!pending}, ref: null});
  const listeners = {};          // path -> [fn]
  function colSnap(path, from, to, fromCache){
    const ch = [];
    Object.keys(to).forEach(id=>{ if(!(id in from)) ch.push({type:'added', doc:docSnap(id, to[id])}); else if(JSON.stringify(from[id])!==JSON.stringify(to[id])) ch.push({type:'modified', doc:docSnap(id, to[id])}); });
    Object.keys(from).forEach(id=>{ if(!(id in to)) ch.push({type:'removed', doc:docSnap(id, from[id])}); });
    return {metadata:{fromCache}, docs:Object.keys(to).map(id=>docSnap(id, to[id])), docChanges:()=>ch, forEach(fn){ this.docs.forEach(fn); }, size:Object.keys(to).length, empty:!Object.keys(to).length};
  }
  function query(path, wh){
    wh = wh || [];
    const asked = wh.map(w=>w.join(' ')).join('&'), name = path + (asked ? '?' + asked : '');
    const ok = d => wh.every(([f, op, v])=> op==='array-contains' ? Array.isArray(d[f]) && d[f].includes(v) : op==='==' ? d[f]===v : true);
    const clone = o => { const c = JSON.parse(JSON.stringify(o || {})); if(wh.length) Object.keys(c).forEach(id=>{ if(!ok(c[id])) delete c[id]; }); return c; };
    const denied = p => deniedBy(p, asked);
    const q = {
      orderBy: () => q, limit: () => q, limitToLast: () => q, where: (f, op, v) => query(path, wh.concat([[f, op, v]])),
      onSnapshot(a, b, c){
        const next = typeof a==='function' ? a : b, fail = typeof a==='function' ? b : c;
        F.reads.push(name);
        if(denied(path)){ setTimeout(()=>{ if(fail) fail(no()); }, 10); return ()=>{}; }
        const cached = clone(F.cache[path]), has = Object.keys(cached).length > 0;
        let shown = {}, off = false;
        if(has) setTimeout(()=>{ if(off) return; shown = cached; next(colSnap(path, {}, cached, true)); }, 5);
        else if(F.delay < 0) setTimeout(()=>{ if(!off) next(colSnap(path, {}, {}, true)); }, 20);   // no signal and nothing saved: an empty saved copy
        const live = ()=>{ if(off) return; const srv = clone(F.server[path]); next(colSnap(path, shown, srv, false)); shown = srv; };
        if(F.delay >= 0) setTimeout(live, F.delay + 10);
        (listeners[path] = listeners[path] || []).push(live);
        return ()=>{ off = true; };
      },
      async get(){ F.reads.push(name); if(denied(path)) throw no(); if(F.delay < 0) return colSnap(path, {}, clone(F.cache[path]), true); return colSnap(path, {}, clone(F.server[path]), false); },
      doc(id){ return docRef(path, id || ('auto' + Math.random().toString(36).slice(2))); },
      async add(data){ const r = this.doc(); await r.set(data); return r; }
    };
    return q;
  }
  function docRef(path, id){
    const full = path + '/' + id;
    const r = {
      id, path: full,
      collection: name => query(full + '/' + name),
      async get(opts){
        F.reads.push(full); if(deniedBy(path)) throw no();
        const src = opts && opts.source, c = (F.cache[path]||{})[id], s = (F.server[path]||{})[id];
        if(src==='cache'){ if(c===undefined) throw Object.assign(new Error('not in cache'), {code:'unavailable'}); return Object.assign(docSnap(id, c), {ref:r}); }
        if(F.delay < 0){ if(src==='server' || c===undefined) throw Object.assign(new Error('offline'), {code:'unavailable'}); return Object.assign(docSnap(id, c), {ref:r}); }
        return Object.assign(docSnap(id, s), {ref:r});
      },
      onSnapshot(a, b){ F.reads.push(full); const next = typeof a==='function' ? a : b; setTimeout(()=>next(docSnap(id, (F.server[path]||F.cache[path]||{})[id])), 15); return ()=>{}; },
      async set(data){ write(path, id, data); }, async update(data){ write(path, id, Object.assign({}, (F.server[path]||{})[id], data)); }, async delete(){ write(path, id, null); }
    };
    return r;
  }
  function write(path, id, data){
    F.writes.push({path, id, data: data===null ? null : clone(data)});
    const col = F.server[path] = F.server[path] || {};
    if(data===null) delete col[id]; else col[id] = clone(data);
  }
  const db = {
    collection: name => query(name),
    async enablePersistence(){}, useEmulator(){},
    batch(){ const ops = []; return {
      set(ref, data){ ops.push([ref, data]); }, delete(ref){ ops.push([ref, null]); }, update(ref, data){ ops.push([ref, data]); },
      async commit(){ ops.forEach(([ref, data])=>{ const i = ref.path.lastIndexOf('/'); write(ref.path.slice(0, i), ref.path.slice(i+1), data); }); } }; }
  };
  const auth = {
    get currentUser(){ return F.user ? {email:F.user, getIdToken: async()=>'fake-token-for-'+F.user} : null; },   // v1.18: what the Google Drive script is sent
    onAuthStateChanged(cb){ setTimeout(()=>cb(F.user ? {email:F.user, updatePassword: async()=>{}} : null), 5); return ()=>{}; },
    async signOut(){}, useEmulator(){}, async signInWithEmailAndPassword(){ throw {code:'auth/wrong-password'}; }, async sendPasswordResetEmail(){},
    async verifyPasswordResetCode(){ throw {code:'auth/expired-action-code'}; }
  };
  const firestore = () => db; firestore.FieldValue = {serverTimestamp: () => ({_ts:true})};
  window.firebase = {apps:[], initializeApp(){ const a = {name:'[DEFAULT]', auth:()=>auth}; this.apps.push(a); return a; }, auth: () => auth, firestore};
})();
