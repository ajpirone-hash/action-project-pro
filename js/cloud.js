/* ==========================================================================
   CLOUD (shared web app)
   When CLOUD_CONFIG is null this file runs exactly as before: data stays in
   this browser. The web build (web-app/build.py) fills CLOUD_CONFIG in, and
   then everyone signs in and shares one Firebase workspace with live updates.
   Firestore layout: ws/<workspace>/jobs/<job id>, ws/<workspace>/trash/<tid>,
   ws/<workspace>/meta/{settings,intake}, ws/<workspace>/pm/<job id>,
   members/<email> {role}.
   Each doc holds {json, by, at}. Saves only write what changed.
   v0.60: four access titles (ROLES below). A job's Project Manager data (j.pm)
   is saved in its own pm/<job id> doc, so the security rules can let a
   Plumbing project manager change billing without being able to change jobs.
   Older jobs still carry j.pm inside the job doc; a pm/ doc wins when both exist.
   ========================================================================== */
const CLOUD_CONFIG = {"firebase": {"apiKey": "AIzaSyCGvTCBJVSUc-V6655Ukbqjomnv6d_a9t0", "authDomain": "action-project-pro-d38d9.firebaseapp.com", "projectId": "action-project-pro-d38d9", "storageBucket": "action-project-pro-d38d9.firebasestorage.app", "messagingSenderId": "328180623566", "appId": "1:328180623566:web:7a9595d6477f33fbf4489f"}, "owner": "austinpironeaec1@gmail.com", "workspace": "main", "sdkBase": "sdk/"};

/* Access titles. edit: 'all' = everything, 'pm' = Project Manager page only, 'none' = view only,
   'field' = the foreman's job page (v1.15, js/foreman.js): that login never reads a job, only its field copy.
   Older member docs say 'editor' / 'viewer'; those read as Plumbing manager / Plumbing department. */
const ROLES = {
  manager:   {label:'Plumbing manager',         short:'Manager',         edit:'all',  what:'Can edit everything'},
  estimator: {label:'Plumbing estimator',       short:'Estimator',       edit:'all',  what:'Can edit everything'},
  pm:        {label:'Plumbing project manager', short:'Project manager', edit:'pm',   what:'Edits the Project Manager page (logs, RFIs, new change orders), views jobs'},
  dept:      {label:'Plumbing department',      short:'View only',       edit:'none', what:'Views everything, changes nothing'},
  foreman:   {label:'Foreman',                  short:'Foreman',         edit:'field', what:'Sees only the jobs you assign, with no prices. Fills in the weekly report, field checks, material and crew hours'},
  reader:    {label:'Read only (Claude)',       short:'Read only',       edit:'none', what:'Opens jobs and files, can add new files to a job, and can edit the Estimating page. Can\'t change or delete jobs'}
};
const roleKey = r => ROLES[r] ? r : r==='editor' ? 'manager' : 'dept';

const Cloud = {
  on: !!CLOUD_CONFIG, ready:false, role:null, email:'', db:null, auth:null, ws:null,
  synced: {jobs:new Map(), trash:new Map(), meta:new Map(), pm:new Map()},
  cmp: new Map(),                                           // job doc json with pm taken out, to spot real job changes
  pending: 0, failed: false, holdDrawer: false,
  enc: id => encodeURIComponent(String(id)).replace(/\./g,'%2E'),
  canEdit(){ return this.role==='owner' || (ROLES[this.role]||{}).edit==='all'; },
  canEditPM(){ return this.canEdit() || this.role==='pm'; },
  /* v0.95: a Plumbing project manager can also keep a job's logs: submittals, RFIs (with their files) and start a change order.
     PM_KEYS are the only parts of a job that account can change; everything else on the job stays as it is on the server. */
  canLog(){ return this.canEditPM(); },
  PM_KEYS: ['submittals','rfis','docFiles'],
  pmJob(id, json){
    const srv = this.synced.jobs.get(id), cur = JSON.parse(json);
    if(srv==null) return cur.parentId && Store.jobs.some(x=>x.id===cur.parentId && x.bidStatus==='Awarded') ? json : null;   // new: only a change order on an awarded job
    const o = JSON.parse(this.strip(srv)); this.PM_KEYS.forEach(k=>{ if(cur[k]!==undefined && !(o[k]===undefined && Array.isArray(cur[k]) && !cur[k].length)) o[k] = cur[k]; });
    return JSON.stringify(o);
  },
  /* v0.61: the read-only login for Claude. Like Plumbing department, plus no chat posts and no "seen" marks;
     the Firestore rules refuse every write from this title, so the app just doesn't try. */
  isReader(){ return this.role==='reader'; },
  /* v0.63: files the Claude login added. It can't change a job, so each new file comes as a
     ws/<ws>/uploads/<file id> doc {job, path, name, size, kind, by, at}. Everyone sees them in the
     job's Files right away (docsOf); the first editor's app moves them into j.docFiles and deletes the doc. */
  uploads: new Map(),
  watchUploads(){
    if(this.upUnsub) return;
    this.upUnsub = this.ws.collection('uploads').onSnapshot(snap=>{
      snap.docChanges().forEach(ch=>{ if(ch.type==='removed') this.uploads.delete(ch.doc.id); else this.uploads.set(ch.doc.id, ch.doc.data({serverTimestamps:'estimate'})); });
      this.adoptUploads(); render(); if(openId) renderDrawer();
    }, e=>console.warn('uploads:', e.message));
  },
  upEntry(id, u){ const at = u.at && u.at.toDate ? u.at.toDate().toISOString() : new Date().toISOString();
    return {id, path:u.path, url:'', name:u.name, size:u.size, kind:u.kind||'file', at, by:u.by||'', from:'claude'}; },
  pendingFor(j){ const k = this.enc(j.id), have = new Set((j.docFiles||[]).map(e=>e.id)), out = [];
    this.uploads.forEach((u, id)=>{ if(u.job===k && !have.has(id)) out.push(this.upEntry(id, u)); }); return out; },
  async adoptUploads(){
    if(!this.canEdit() || this.adopting || !this.uploads.size || !this.fresh) return;
    this.adopting = true;
    try{
      const done = []; let n = 0;
      this.uploads.forEach((u, id)=>{ const j = Store.jobs.find(x=>this.enc(x.id)===u.job); if(!j) return;
        if(!(j.docFiles||[]).some(e=>e.id===id)){ (j.docFiles = j.docFiles||[]).push(this.upEntry(id, u)); n++; }
        done.push(id); });
      if(n) Store.save();
      await Promise.all(done.map(id=>this.ws.collection('uploads').doc(id).delete().catch(e=>console.warn('uploads:', e.message))));
    } finally { this.adopting = false; }
  },
  roleLabel(){ return this.role==='owner' ? 'Owner' : (ROLES[this.role]||ROLES.dept).label; },
  strip(json){ if(json.indexOf('"pm":')<0) return json; const o = JSON.parse(json); delete o.pm; return JSON.stringify(o); },
  /* a job from its synced doc, with its pm/ doc on top */
  job(id, json){ const j = normalizeJob(JSON.parse(json)), pm = this.synced.pm.get(id); if(pm) j.pm = JSON.parse(pm); return j; },

  async loadSDK(){
    const base = CLOUD_CONFIG.sdkBase || 'https://www.gstatic.com/firebasejs/10.14.1/';
    for(const n of ['firebase-app-compat.js','firebase-auth-compat.js','firebase-firestore-compat.js','firebase-storage-compat.js'])
      await new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=base+n; s.onload=res;
        s.onerror=()=>n.includes('storage') ? res() : rej(new Error('Could not load '+n)); document.head.appendChild(s); });   // storage is optional: only Material Quotes needs it
  },

  async start(){
    document.body.classList.add('cloud');
    this.login('Loading…', true);
    try{ await this.loadSDK(); }
    catch(e){ return this.login('Could not reach the sign-in service. Check your internet connection and reload the page.', true); }
    firebase.initializeApp(CLOUD_CONFIG.firebase);
    this.auth = firebase.auth(); this.db = firebase.firestore();
    try{ if(firebase.storage) this.storage = firebase.storage(); }catch(_){ this.storage = null; }
    const emu = CLOUD_CONFIG.emulator;
    if(emu){ this.auth.useEmulator(emu.auth); this.db.useEmulator(emu.host, emu.port); if(this.storage && emu.storagePort) this.storage.useEmulator(emu.host, emu.storagePort); }
    else { try{ await this.db.enablePersistence({synchronizeTabs:true}); }catch(_){} }
    const qp = new URLSearchParams(location.search);
    if(qp.get('mode')==='resetPassword' && qp.get('oobCode')) return this.resetLanding(qp.get('oobCode'), /welcome/.test(qp.get('continueUrl')||''));
    let first = true;
    this.auth.onAuthStateChanged(u=>{
      if(u) this.signedIn(u).catch(e=>this.login('Something went wrong loading the data: '+(e.message||e)));
      else if(!first) location.reload();
      else { const na = sessionStorage.getItem('apNoAccess'), am = sessionStorage.getItem('apMsg'); sessionStorage.removeItem('apNoAccess'); sessionStorage.removeItem('apMsg'); if(am) return this.login(am); this.login(na ? `${na} isn't on the list of people who can open this yet. Ask the owner to add you in Rates & settings.` : ''); }
      first = false;
    });
  },

  /* ---------- set-a-password screens ---------- */
  setScreen(title, sub, email){
    $('#login').classList.add('open'); $('#lForm').style.display='none'; $('#lSetForm').style.display='';
    $('#lTitle').textContent = title; $('#lSub').textContent = sub;
    $('#lSetWho').style.display = email ? '' : 'none'; $('#lSetEmail').value = email||'';
    $('#lMsg').textContent=''; $('#lMsg').className=''; setTimeout(()=>$('#lNew1').focus(), 50);
    return new Promise(res=>{
      const go = async ()=>{
        const a = $('#lNew1').value, b = $('#lNew2').value;
        if(a.length < 8){ $('#lMsg').textContent='Use at least 8 characters.'; $('#lMsg').className='err'; return; }
        if(a !== b){ $('#lMsg').textContent="The two passwords don't match."; $('#lMsg').className='err'; return; }
        $('#lSetForm').style.display='none'; $('#lMsg').textContent='Saving…'; $('#lMsg').className='busy';
        res(a);
      };
      $('#lSetGo').onclick = go; $('#lNew2').onkeydown = e=>{ if(e.key==='Enter') go(); };
    });
  },
  setFailed(msg){ $('#lSetForm').style.display=''; $('#lMsg').textContent=msg; $('#lMsg').className='err'; },
  /* Arrived from the "set your password" email link. */
  async resetLanding(code, welcome){
    let email;
    try{ email = await this.auth.verifyPasswordResetCode(code); }
    catch(e){ sessionStorage.setItem('apMsg', 'This link has expired or was already used. Type your email below and tap "Forgot your password" for a new one.'); return location.replace(location.pathname); }
    await this.auth.signOut().catch(()=>{});
    for(;;){
      const pw = await this.setScreen(welcome ? "You're invited" : 'Set a new password', welcome ? 'Choose a password for Action Project PRO.' : 'Choose a new password for your account.', email);
      try{ await this.auth.confirmPasswordReset(code, pw); history.replaceState(null,'',location.pathname); break; }
      catch(e){ if(/weak-password/.test(e.code)){ this.setFailed('That password is too easy to guess. Try a longer one.'); continue; }
        sessionStorage.setItem('apMsg', 'That link has expired. Tap "Forgot your password" for a new one.'); return location.replace(location.pathname); }
    }
    this.login('Password saved. Signing you in…', true);
    this.auth.onAuthStateChanged(u=>{ if(u) this.signedIn(u).catch(e=>this.login('Something went wrong loading the data: '+(e.message||e))); });
    const pw = $('#lNew1').value;
    try{ await this.auth.signInWithEmailAndPassword(email, pw); }catch(e){ this.login('Password saved. Sign in with it below.'); $('#lEmail').value = email; }
  },
  /* First sign-in with the temporary password from an invite. */
  async choosePassword(u, ref){
    for(;;){
      const pw = await this.setScreen('Welcome to Action Project PRO', "You signed in with a temporary password. Choose your own to finish.", u.email);
      try{ await u.updatePassword(pw); await ref.update({mustChange:false, pwSetAt:new Date().toISOString()}); return; }
      catch(e){ this.setFailed(/weak-password/.test(e.code) ? 'That password is too easy to guess. Try a longer one.' : 'Could not save it: '+(e.message||e)); }
    }
  },

  /* ---------- sign-in screen ---------- */
  login(msg='', busy=false, kind='err'){
    $('#login').classList.add('open'); $('#lSetForm').style.display='none';
    if(!busy){ $('#lTitle').textContent='Welcome back'; $('#lSub').textContent='Sign in to see your jobs.'; }
    $('#lMsg').textContent = msg; $('#lMsg').className = msg ? (busy ? 'busy' : kind) : '';
    $('#lForm').style.display = busy ? 'none' : '';
  },
  async doSignIn(){
    const em = $('#lEmail').value.trim(), pw = $('#lPass').value;
    if(!em || !pw) return this.login('Enter your email and password.');
    this.login('Signing in…', true);
    try{ await this.auth.signInWithEmailAndPassword(em, pw); }
    catch(e){ this.login(/wrong-password|invalid-credential|user-not-found|invalid-login/.test(e.code||e.message) ? 'That email and password don\'t match. Try again, or tap "Forgot your password" below.' : 'Could not sign in: '+(e.message||e)); }
  },
  async doReset(){
    const em = $('#lEmail').value.trim(); if(!em) return this.login('Type your email first, then tap "Forgot your password" again.');
    try{ await this.auth.sendPasswordResetEmail(em); this.login('Check your email for a link to set your password. It can take a minute, and may land in spam.', false, 'ok'); }
    catch(e){ this.login('Could not send the email: '+(e.message||e)); }
  },

  /* ---------- after sign-in: check access, load everything, then listen ---------- */
  async signedIn(u){
    this.email = (u.email||'').toLowerCase();
    if(this.email === String(CLOUD_CONFIG.owner||'').toLowerCase()) this.role = 'owner';
    else {
      /* v1.15: the saved copy of your access first, so a weak signal doesn't hold up opening. The server is still asked
         in the background: someone taken off the list is signed out, and a new title takes effect right away. */
      const mref = this.db.collection('members').doc(this.email);
      let m = null; try{ m = await mref.get({source:'cache'}); }catch(_){}
      if(m && m.exists && !m.data().mustChange){
        const was = roleKey(m.data().role);
        mref.get({source:'server'}).then(s=>{
          if(!s.exists){ sessionStorage.setItem('apNoAccess', this.email); this.auth.signOut().catch(()=>{}); }
          else if(roleKey(s.data().role)!==was) location.reload();
        }).catch(()=>{});
      }
      else { m = null; try{ m = await mref.get(); }catch(_){} }
      if(!m || !m.exists){ sessionStorage.setItem('apNoAccess', this.email); await this.auth.signOut().catch(()=>{}); return; }
      this.role = roleKey(m.data().role);
      if(m.data().mustChange && this.role!=='reader') await this.choosePassword(u, m.ref);
    }
    if(window.ViewAs) ViewAs.enter(this);            // v1.16: the owner may be looking at the app as another title (js/view-as.js). From here on nothing is saved.
    this.login('Loading jobs…', true);
    this.ws = this.db.collection('ws').doc(CLOUD_CONFIG.workspace || 'main');
    if(this.role==='foreman') return Foreman.start();   // v1.15: a foreman loads the field copies only (js/foreman.js). The rules refuse everything else.
    /* v1.15: open with the jobs saved on this device, then take the server's changes as they arrive. Before this the app
       waited for the server on every open (a full 8 seconds with no signal). A device with no saved jobs still waits.
       Until the server has answered (this.fresh), nothing is sent: a change made in that moment is held, and sent only
       for jobs the server copy did not change, so an old saved copy can never overwrite newer work. */
    const cols = ['jobs','trash','meta','pm'], seen = new Set(), live = this.live = new Set();
    this.fresh = false; this.held = false;
    let started = false, go, fail; const first = new Promise((res,rej)=>{ go = res; fail = rej; });
    const start = ()=>{ if(!started){ started = true; go(); } };
    const check = ()=>{
      if(cols.every(c=>live.has(c))){ start(); return this.gotFresh(); }
      if(seen.has('jobs') && seen.has('meta') && this.synced.jobs.size && this.synced.meta.has('settings')) start();
    };
    setTimeout(()=>{ start(); this.gotFresh(); }, 8000);       // no signal: go on with what's saved
    cols.forEach(c=>this.ws.collection(c).onSnapshot({includeMetadataChanges:true}, snap=>{
      this.remote(c, snap); seen.add(c);
      if(!snap.metadata.fromCache) live.add(c);
      check();
    }, err=>{ if(!started){ started = true; fail(err); } else toast('Lost the live connection: '+err.message); }));
    await first;
    const meta = k => this.synced.meta.has(k) ? JSON.parse(this.synced.meta.get(k)) : null;
    Store.init({jobs: [...this.synced.jobs].map(([id,s])=>{ const j = JSON.parse(s), pm = this.synced.pm.get(id); if(pm) j.pm = JSON.parse(pm); return j; }),
      trash: this.sortTrash([...this.synced.trash.values()].map(s=>JSON.parse(s))),
      settings: meta('settings') || undefined, intake: meta('intake') || undefined});
    this.ready = true;
    JobChat.startBadges();
    this.watchUploads();
    if(window.Field) Field.watch();                      // v1.15: the foremen's copies of awarded jobs, and what foremen send in
    document.body.classList.toggle('viewonly', !this.canEdit());
    document.body.classList.toggle('pmrole', this.role==='pm');
    $('#login').classList.remove('open');
    this.header(); render(); renderIntakeBtn();
    this.whenFresh(()=>{ if(typeof ToolTpl!=='undefined') setTimeout(()=>ToolTpl.migrate(), 3000); });   // v1.15: blank warehouse forms move into Firebase
    this.whenFresh(()=>{ if(this.canEdit()) FileLayer.init().then(()=>{ if(FileLayer.connected) Intake.sync(); if(openId) renderDrawer(); }); });
    window.addEventListener('online', ()=>this.pill()); window.addEventListener('offline', ()=>this.pill());
    this.pill();
    if(window.JobLink) JobLink.arrive();
    if(this.fresh) this.afterFresh();
  },
  /* v1.15: the server has answered for jobs, deleted items, settings and project manager data (or 8 seconds passed with no signal). */
  fresh: false, held: false, live: new Set(), freshJobs: [],
  whenFresh(fn){ if(this.fresh && this.ready) fn(); else this.freshJobs.push(fn); },
  gotFresh(){ if(this.fresh) return; this.fresh = true; if(this.ready) this.afterFresh(); },   // not ready yet: signedIn calls afterFresh when it finishes
  afterFresh(){
    if(this.held || this.canEdit()){ this.held = false; Store.save(); }   // sends what was held; for editors it also writes settings the first time
    this.freshJobs.splice(0).forEach(fn=>{ try{ fn(); }catch(e){ console.warn(e); } });
    this.adoptUploads(); this.pill();
    if(window.Field){ Field.sync(); Field.adopt(); }
    if(window.JobLink) JobLink.arrive();
  },
  sortTrash: a => a.sort((x,y)=>y.deletedAt-x.deletedAt),

  /* ---------- incoming changes (from the other person, or a rejected save) ---------- */
  remote(c, snap){
    const out = [];
    snap.docChanges().forEach(ch=>{
      if(this.ready && ch.doc.metadata.hasPendingWrites) return;   // our own save, already applied. v1.15: while loading, a job with a change still waiting to send (made offline last time) is kept, not skipped
      const id = ch.doc.id, map = this.synced[c];
      if(ch.type==='removed'){ if(map.has(id)){ map.delete(id); if(c==='jobs') this.cmp.delete(id); out.push({id, del:true}); } return; }
      const d = ch.doc.data();
      if(map.get(id) !== d.json){ map.set(id, d.json); if(c==='jobs') this.cmp.set(id, this.strip(d.json)); out.push({id, json:d.json, by:d.by}); }
    });
    if(this.ready && out.length) this.apply(c, out);
  },
  apply(c, changes){
    let who = '', what = '';
    if(c==='jobs') changes.forEach(ch=>{
      const i = Store.jobs.findIndex(j=>this.enc(j.id)===ch.id);
      if(ch.del){ if(i>=0){ what = Store.jobs[i].name; Store.jobs.splice(i,1); } return; }
      const nj = this.job(ch.id, ch.json); what = nj.name; who = ch.by;
      if(i>=0){ const o = Store.jobs[i]; Object.keys(o).forEach(k=>delete o[k]); Object.assign(o, nj); }   // same object, so open screens keep working
      else Store.jobs.unshift(nj);
    });
    if(c==='pm') changes.forEach(ch=>{
      const j = Store.jobs.find(j=>this.enc(j.id)===ch.id); if(!j || ch.del) return;
      j.pm = JSON.parse(ch.json); what = j.name; who = ch.by;
    });
    if(c==='trash') Store.trash = this.sortTrash([...this.synced.trash.values()].map(s=>JSON.parse(s)));
    if(c==='meta') changes.forEach(ch=>{
      if(ch.del) return; const v = JSON.parse(ch.json);
      if(ch.id==='settings'){ const s = Store.settings; Object.keys(s).forEach(k=>delete s[k]); Object.assign(s, structuredClone(DEFAULT_SETTINGS), v); }
      if(ch.id==='intake'){ const s = Store.intake; Object.keys(s).forEach(k=>delete s[k]); Object.assign(s, {assign:{}, filed:[]}, v); }
    });
    render(); renderIntakeBtn();
    if(openId){ if(!Store.get(openId)) closeJob(); else if(this.typing()) this.holdDrawer = true; else renderDrawer(); }
    if((c==='jobs'||c==='pm') && who && who!==this.email && changes.length===1) toast(`${this.nameOf(who)} updated ${what}${c==='pm'?' project manager log':''}`);
  },
  typing(){ const a = document.activeElement; return !!(a && a.closest && a.closest('#drawer') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); },
  nameOf: e => String(e||'').split('@')[0],

  /* ---------- outgoing: write only what changed ---------- */
  save(){
    if(!this.ready || this.role==='foreman') return;           // v1.15: a foreman's entries go through Foreman.send, never through a job save
    if(!this.fresh){ this.held = true; return this.pill(); }   // v1.15: wait for the server's copy first (see signedIn)
    if(window.Field) Field.sync();                             // v1.15: keep the foremen's copies in step
    const ops = [];
    const diff = (c, cur, dels=true, cmp=this.synced[c])=>{
      const map = this.synced[c];
      cur.forEach((json,id)=>{ if(cmp.get(id)!==json) ops.push({c,id,json}); });
      if(dels) map.forEach((_,id)=>{ if(!cur.has(id)) ops.push({c,id,json:null}); });
    };
    const jobs = new Map(), pm = new Map();
    Store.jobs.forEach(j=>{ const id = this.enc(j.id), {pm:p, ...rest} = j; jobs.set(id, JSON.stringify(rest)); if(p) pm.set(id, JSON.stringify(p)); });
    diff('jobs', jobs, true, this.cmp);
    diff('pm', pm);
    diff('trash', new Map(Store.trash.map(t=>[this.enc(t.tid), JSON.stringify(t)])));
    // v1.15: settings and intake are only written once this device has read them (saved copy or server), so defaults can't replace them
    diff('meta', new Map([['settings', JSON.stringify(Store.settings)], ['intake', JSON.stringify(Store.intake)]].filter(([k])=>this.live.has('meta') || this.synced.meta.has(k))), false);
    if(!this.canEdit()){
      // Plumbing project manager: only the Project Manager page saves. Anything else stays as it was on the server.
      if(this.canEditPM()){
        const keep = [];
        ops.forEach(o=>{ if(o.c==='pm') return keep.push(o);
          if(o.c!=='jobs' || o.json===null) return;
          const json = this.pmJob(o.id, o.json); if(json && json!==this.cmp.get(o.id)) keep.push({c:'jobs', id:o.id, json}); });
        ops.splice(0, ops.length, ...keep);
      }
      else if(ops.length){ this.revert(); toast('You have view-only access, so changes are not saved.'); return; }
    }
    if(!ops.length) return;
    const big = ops.find(o=>o.json && o.json.length > 900000);
    if(big){ toast('That job has grown too large to save online. Ask Claude to split it up.'); this.revert(); return; }
    const by = this.email, at = firebase.firestore.FieldValue.serverTimestamp();
    for(let i=0;i<ops.length;i+=400){
      const b = this.db.batch();
      ops.slice(i,i+400).forEach(o=>{
        const ref = this.ws.collection(o.c).doc(o.id);
        if(o.json===null){ b.delete(ref); this.synced[o.c].delete(o.id); }
        else { b.set(ref, {json:o.json, by, at}); this.synced[o.c].set(o.id, o.json); }
        if(o.c==='jobs'){ if(o.json===null) this.cmp.delete(o.id); else this.cmp.set(o.id, o.json); }
      });
      this.pending++; this.pill();
      b.commit().then(()=>{ this.failed=false; }).catch(e=>{ this.failed=true; toast('Could not save: '+(e.code==='permission-denied'?(this.role==='pm'?'project manager changes need the updated Firebase rules. Ask the owner to publish them.':'your login is not allowed to edit.'):e.message)); })
        .finally(()=>{ this.pending--; this.pill(); });
    }
  },
  revert(){
    Store.jobs = [...this.synced.jobs].map(([id,s])=>this.job(id, s));
    Store.trash = this.sortTrash([...this.synced.trash.values()].map(s=>JSON.parse(s)));
    render(); if(openId){ if(Store.get(openId)) renderDrawer(); else closeJob(); }
  },

  /* ---------- header bits ---------- */
  pill(){
    const p = $('#syncPill'); if(!p) return;
    const [cls, txt] = !navigator.onLine ? ['off','Offline · will sync'] : !this.fresh ? ['busy','Checking for updates…'] : window.ViewAs && ViewAs.on() ? ['busy','Viewing · not saving'] : this.pending ? ['busy','Saving…'] : this.failed ? ['off','Not saved'] : ['ok', this.canEdit()?'Saved · live':this.canEditPM()?'Live · project manager edits':this.role==='foreman'?'Live':'Live · view only'];
    p.className = 'syncpill '+cls; p.textContent = txt;
  },
  header(){
    $('#syncPill').hidden = false; $('#btnAccount').hidden = false;
    $('#btnAccount').textContent = '👤 ' + this.nameOf(this.email) + (this.role==='owner' ? '' : ' · ' + (ROLES[this.role]||ROLES.dept).short);
    $('#btnAccount').title = this.roleLabel();
  },
  banner(){
    const b = $('#cloudBanner'); if(!b) return;
    b.hidden = !(this.on && this.ready && this.canEdit() && !Store.jobs.length);
  },

  /* ---------- People (owner only), shown in Rates & settings ---------- */
  async people(){
    if(!(this.on && this.role==='owner')) return;
    const box = $('#settingsBox'); if(!box || $('#pplCard')) return;
    const row = box.lastElementChild;
    const d = document.createElement('div'); d.id = 'pplCard';
    const opts = sel => Object.entries(ROLES).map(([k,r])=>`<option value="${k}" ${k===sel?'selected':''}>${r.label}</option>`).join('');
    d.innerHTML = `<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">People who can sign in</h4>
      <div class="note">You (${esc(this.email)}) are the owner and can change everything. Everyone on the list sees every update live.</div>
      <div class="pplkey">${Object.values(ROLES).map(r=>`<div><b>${r.label}</b><span>${r.what}</span></div>`).join('')}</div>
      <div class="pplrows" id="pplRows"><div class="note">Loading…</div></div>
      <div class="form" style="margin-top:8px"><div class="f"><label>Email</label><input id="pEmail" placeholder="boss@actioncontractors.com"></div>
        <div class="f"><label>Title</label><select id="pRole">${opts('dept')}</select></div></div>
      <div style="margin-top:8px"><button class="btn primary sm" id="pAdd">Add person and email them a link</button></div>`;
    box.insertBefore(d, row);
    const load = async ()=>{
      const snap = await this.db.collection('members').get();
      /* old "Can edit" / "View only" entries show (and work) as Plumbing manager / Plumbing department; they're
         left as they are in Firebase so nobody gets locked out if the rules haven't been republished yet */
      $('#pplRows').innerHTML = snap.docs.length ? snap.docs.map(m=>{ const k = roleKey(m.data().role); return `<div class="pplrow"><span class="pplem">${esc(m.id)}</span>
        <select class="inl" data-prole="${esc(m.id)}" aria-label="Title for ${esc(m.id)}">${opts(k)}</select>
        <span class="pplbtns">${k==='foreman' && window.FieldAssign ? `<button class="btn sm" data-pjobs="${esc(m.id)}">Jobs (${FieldAssign.count(m.id)})</button> ` : ''}<button class="btn sm" data-plink="${esc(m.id)}">Email reset link</button> <button class="btn sm danger" data-pdel="${esc(m.id)}">Remove</button></span></div>`; }).join('')
        : `<div class="note">Nobody else yet.</div>`;
      $('#pplRows').querySelectorAll('[data-prole]').forEach(s=>{ let was = s.value; s.onchange=async ()=>{
        if(s.value==='foreman' && !await this.foremanOk()){ s.value = was; return; }
        await this.db.collection('members').doc(s.dataset.prole).set({role:s.value}, {merge:true}); const fm = was==='foreman' || s.value==='foreman'; was = s.value; toast(`${s.dataset.prole} is now ${ROLES[s.value].label}`);
        if(fm) load(); }; });                                          // the Jobs button comes and goes with the Foreman title
      $('#pplRows').querySelectorAll('[data-pjobs]').forEach(b=>b.onclick=async ()=>{ await FieldAssign.open(b.dataset.pjobs); load(); });
      $('#pplRows').querySelectorAll('[data-plink]').forEach(b=>b.onclick=async ()=>{ if(await askSure('Send a reset email?', `Firebase will email ${b.dataset.plink} a link to set a new password. It comes from Firebase's address, so tell them to check Junk.`, 'Send it')) this.sendLink(b.dataset.plink); });
      $('#pplRows').querySelectorAll('[data-pdel]').forEach(b=>b.onclick=async ()=>{
        if(!await askSure('Remove this person?', `${b.dataset.pdel} won't be able to see the jobs anymore.`, 'Remove')) return;
        await this.db.collection('members').doc(b.dataset.pdel).delete(); load(); toast('Removed');
      });
    };
    $('#pAdd').onclick = async ()=>{
      const em = $('#pEmail').value.trim().toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return toast('Enter their email address');
      if($('#pRole').value==='foreman' && !await this.foremanOk()) return;
      try{
        const role = $('#pRole').value, reader = role==='reader', temp = reader ? this.strongPassword() : this.tempPassword();
        const isNew = await this.makeAccount(em, temp);
        await this.db.collection('members').doc(em).set({role, addedBy:this.email, addedAt:new Date().toISOString(), mustChange:isNew && !reader});
        $('#pEmail').value='';
        if(role==='foreman' && window.FieldAssign) await FieldAssign.open(em);       // v1.15: a foreman sees only the jobs picked here
        load();
        if(reader) this.readerCard(em, isNew ? temp : null);
        else if(isNew) this.inviteCard(em, role, temp);
        else this.inviteCard(em, role, null);
      }catch(e){ toast('Could not add them: '+(e.message||e)); }
    };
    load().catch(e=>{ $('#pplRows').innerHTML = `<div class="note">Could not load: ${esc(e.message)}</div>`; });
  },
  /* Makes their login without signing you out (uses a second, throwaway connection). */
  async makeAccount(em, pw){
    const app2 = firebase.apps.find(a=>a.name==='invite') || firebase.initializeApp(CLOUD_CONFIG.firebase, 'invite');
    const a2 = app2.auth(); if(CLOUD_CONFIG.emulator) try{ a2.useEmulator(CLOUD_CONFIG.emulator.auth); }catch(_){}
    try{ await a2.createUserWithEmailAndPassword(em, pw); await a2.signOut(); return true; }
    catch(e){ if(e.code!=='auth/email-already-in-use') throw e; return false; }
  },
  tempPassword(){
    const W = ['Pipe','Valve','Flange','Copper','Trench','Riser','Elbow','Union','Header','Anchor','Hanger','Gauge'];
    const r = crypto.getRandomValues(new Uint32Array(3));
    return `${W[r[0]%W.length]}-${1000 + r[1]%9000}-${W[r[2]%W.length]}`;
  },
  /* v0.61: the read-only login keeps the password it's made with (nobody chooses a new one), so make it long */
  strongPassword(){
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    return Array.from(crypto.getRandomValues(new Uint32Array(24)), n=>A[n%A.length]).join('').replace(/(.{6})(?!$)/g,'$1-');
  },
  /* v1.15: a Foreman is only kept away from prices by the Firebase rules of this version. With older rules published, a foreman
     login could read whole jobs, so nobody can be given that title until the rules check says the new rules are live. */
  async foremanOk(){
    let r = null; try{ r = this.checkRules ? await this.checkRules() : null; }catch(_){}
    if(r && r.fs==='ok' && (r.st==='ok' || r.st==='none')) return true;
    toast(r && (r.fs==='old' || r.st==='old') ? 'Publish the new Firebase rules first (see the rules check below). Until then a foreman login could see prices.' : "Couldn't check the Firebase rules, so the Foreman title is held back for now. Check your connection and try again.");
    const t = $('#toast'); if(t){ clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('show'), 9000); }
    return false;
  },
  readerCard(em, pw){
    const settings = 'https://claude.ai/code/project/chan_01V1GRgiRFWY5CCELnFJfVj5';
    $('#pickBox').innerHTML = `<h3>Read-only login ready</h3>
      <div class="note">${esc(em)} can open every job, its chat and its files, and can't change anything. The Firebase rules enforce that, not just the screens.</div>
      <div class="rdbox"><div><span>Email</span><b>${esc(em)}</b></div>
        <div><span>Password</span>${pw ? `<b class="rdpw" id="rdPw">${esc(pw)}</b>` : `<b>the one this login already has</b>`}</div></div>
      ${pw ? `<div class="note"><b>Only shown now.</b> Don't paste it into a Claude chat. Put it in the project's cloud environment instead:</div>
      <ol class="rdsteps"><li>Open the Claude project, then <b>Project settings</b>, then the Cloud environment menu and the gear beside the environment.</li>
        <li>Add <code>APP_READER_EMAIL</code> = <code>${esc(em)}</code></li>
        <li>Add <code>APP_READER_PASSWORD</code> = the password above.</li>
        <li>Save. New Claude threads can then sign in on their own.</li></ol>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:10px">
        ${pw ? `<button class="btn primary" id="rdCopy">Copy password</button>` : ''}
        <a class="btn" href="${settings}" target="_blank" rel="noopener">Open Claude project</a>
        <button class="btn" id="rdDone">Done</button></div>`;
    $('#pickBox').parentElement.style.width = 'min(560px,96%)';
    $('#pick').classList.add('open');
    $('#rdDone').onclick = ()=>$('#pick').classList.remove('open');
    if(pw) $('#rdCopy').onclick = async ()=>{ try{ await navigator.clipboard.writeText(pw); toast('Password copied'); }catch(_){ const r = document.createRange(); r.selectNodeContents($('#rdPw')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); toast('Password copied'); } };
  },
  appUrl(){ return location.origin + location.pathname; },
  accessText(role){ const e = ROLES[roleKey(role)].edit;
    return e==='all' ? 'view and edit our bids and jobs' : e==='field' ? 'see your jobs and send in the weekly report, field checks and crew hours' : e==='pm' ? 'view our bids and jobs and keep the job logs on the Project Manager page' : 'view our bids and jobs'; },
  inviteFrom(){ try{ return localStorage.getItem('apInviteFrom') || 'Action E&M'; }catch(_){ return 'Action E&M'; } },
  /* The home screen steps in the invite come from the How to guide (js/foreman-guide.js), so both always say the same. */
  homeSteps(){ return window.HowTo ? HowTo.home('the link') : [{name:'iPhone', steps:['Open the link in Safari, tap Share, then <b>Add to Home Screen</b>.'], text:['Open the link in Safari, tap Share, then Add to Home Screen.']}]; },
  /* The invite email, styled like the app. Inline styles and tables so it looks right in Outlook and Gmail. */
  inviteHTML(em, role, temp){
    const url = this.appUrl(), logo = new URL('icons/email-logo.png', url).href, from = this.inviteFrom();
    const access = this.accessText(role);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 0;font-family:Segoe UI,Helvetica,Arial,sans-serif"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e5ea">
<tr><td style="background:#0d1b2e;background-image:linear-gradient(120deg,#0d1b2e,#1b3a66);padding:22px 28px;border-bottom:4px solid #e8a317">
 <table role="presentation" cellpadding="0" cellspacing="0"><tr>
  <td style="padding-right:14px"><img src="${logo}" width="64" height="40" alt="AE" style="display:block;border:0"></td>
  <td style="border-left:2px solid #e8a317;padding-left:14px">
   <div style="font-family:'Arial Black',Arial,sans-serif;font-style:italic;font-weight:900;font-size:22px;color:#ffffff;letter-spacing:.5px">ACTION PROJECT <span style="background:#e8a317;color:#0d1b2e;font-style:normal;font-size:12px;letter-spacing:2px;padding:3px 7px;border-radius:3px">PRO</span></div>
   <div style="font-size:10px;letter-spacing:2px;color:#c9d6e8;font-weight:700;margin-top:4px">ACTION ELECTRICAL &amp; MECHANICAL CONTRACTORS</div>
  </td></tr></table>
</td></tr>
<tr><td style="padding:30px 28px 8px;color:#1d232b">
 <div style="font-size:24px;font-weight:800;margin:0 0 8px">You've been invited to Action Project PRO</div>
 <div style="font-size:15px;line-height:1.55;color:#3b4552">${esc(from)} added you as <b>${esc((ROLES[roleKey(role)]).label)}</b>, so you can ${access}. Everything updates live, on your computer or your phone.</div>
</td></tr>
<tr><td style="padding:18px 28px 6px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;border-radius:10px;border:1px solid #e2e5ea">
  <tr><td style="padding:14px 18px;font-size:13px;color:#68717d;text-transform:uppercase;letter-spacing:.5px;font-weight:700">Your sign-in</td></tr>
  <tr><td style="padding:0 18px 6px;font-size:15px;color:#1d232b">Email: <b>${esc(em)}</b></td></tr>
  ${temp ? `<tr><td style="padding:0 18px 16px;font-size:15px;color:#1d232b">Temporary password: <b style="font-family:Consolas,Menlo,monospace;font-size:16px;background:#fff;border:1px solid #e2e5ea;border-radius:6px;padding:2px 8px">${esc(temp)}</b></td></tr>` : `<tr><td style="padding:0 18px 16px;font-size:15px;color:#1d232b">Password: <b>the one you already use</b>. Forgot it? Tap <b>Forgot your password</b> on the sign-in page.</td></tr>`}
 </table>
</td></tr>
<tr><td align="center" style="padding:22px 28px 8px">
 <a href="${url}" style="display:inline-block;background:#e8a317;color:#0d1b2e;font-weight:800;font-size:16px;text-decoration:none;padding:14px 34px;border-radius:10px">Open Action Project PRO</a>
</td></tr>
<tr><td style="padding:14px 28px 4px;font-size:14px;line-height:1.6;color:#3b4552">
 <b>Getting started</b><br>${temp ? '1. Open the link and sign in with the email and temporary password above.<br>2. Choose your own password when asked.<br>3. ' : '1. Open the link and sign in with the email above.<br>2. '}Put the app on your phone's home screen, so it opens like any other app:
</td></tr>
<tr><td style="padding:0 28px 8px">${this.homeSteps().map(o=>`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;border-radius:10px;border:1px solid #e2e5ea;margin-top:10px"><tr><td style="padding:12px 18px 4px;font-size:15px;font-weight:800;color:#0d1b2e">${o.name}</td></tr><tr><td style="padding:0 18px 14px;font-size:14.5px;line-height:1.6;color:#1d232b">${o.steps.map((x, i)=>`<b style="color:#b47a00">${i+1}.</b> ${x}`).join('<br>')}</td></tr></table>`).join('')}</td></tr>
<tr><td style="padding:6px 28px 24px;font-size:14px;line-height:1.6;color:#3b4552">${roleKey(role)==='foreman' ? 'Need help later? Tap <b>How to</b> in the app.' : ''}</td></tr>
<tr><td style="background:#f4f5f7;padding:16px 28px;font-size:12px;color:#8a929c;border-top:1px solid #e2e5ea">Action Electrical &amp; Mechanical Contractors · 2600 Collins Springs Dr. SE · Atlanta, GA 30339 · (404) 799-3551</td></tr>
</table></td></tr></table>`;
  },
  inviteText(em, role, temp){
    return `You've been invited to Action Project PRO\n\n${this.inviteFrom()} added you as ${ROLES[roleKey(role)].label}, so you can ${this.accessText(role)}. Everything updates live, on your computer or your phone.\n\nOpen: ${this.appUrl()}\nEmail: ${em}\n${temp ? `Temporary password: ${temp}\n\n1. Open the link and sign in with the email and temporary password above.\n2. Choose your own password when asked.\n3. ` : `Password: the one you already use (forgot it? tap Forgot your password on the sign-in page)\n\n1. Open the link and sign in.\n2. `}Put the app on your phone's home screen:\n\n${this.homeSteps().map(o=>`${o.name.toUpperCase()}\n${o.text.map((x, i)=>`  ${i+1}. ${x}`).join('\n')}`).join('\n\n')}\n\n${roleKey(role)==='foreman' ? 'Need help later? Tap How to in the app.\n\n' : ''}Action Electrical & Mechanical Contractors`;
  },
  inviteCard(em, role, temp){
    const subj = "You've been invited to Action Project PRO";
    $('#pickBox').innerHTML = `<h3>Invite ready for ${esc(em)}</h3>
      <div class="note">Send it from <b>your own email</b>, so it arrives from someone they know instead of landing in junk. ${temp ? "The temporary password is only shown here; they'll choose their own the first time they sign in." : 'They already have a login, so this invite has no temporary password.'}</div>
      <div class="form" style="margin-top:10px"><div class="f wide"><label>Your name, as it shows in the invite</label><input id="invFrom" placeholder="e.g. Austin Pirone" value="${esc(localStorage.getItem('apInviteFrom')||'')}"></div></div>
      <div class="invite-prev" id="invPrev">${this.inviteHTML(em, role, temp)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
        <button class="btn" id="invMail">Open in Outlook</button>
        <button class="btn primary" id="invCopy">Copy email</button>
        <button class="btn" id="invDone">Done</button></div>
      <div class="note" style="margin-top:8px"><b>Best look:</b> click <b>Copy email</b>, start a new email in Outlook to ${esc(em)}, use the subject "${subj}", and paste. "Open in Outlook" starts a plain-text version.</div>`;
    $('#pickBox').parentElement.style.width = 'min(680px,96%)';
    $('#pick').classList.add('open');
    $('#invDone').onclick = ()=>$('#pick').classList.remove('open');
    $('#invFrom').oninput = e=>{ try{ localStorage.setItem('apInviteFrom', e.target.value.trim()); }catch(_){} $('#invPrev').innerHTML = this.inviteHTML(em, role, temp); };
    $('#invMail').onclick = ()=>{ location.href = `mailto:${encodeURIComponent(em).replace(/%40/g,'@')}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(this.inviteText(em, role, temp))}`; };
    $('#invCopy').onclick = async ()=>{
      const html = this.inviteHTML(em, role, temp), text = this.inviteText(em, role, temp);
      try{ await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([html],{type:'text/html'}), 'text/plain': new Blob([text],{type:'text/plain'})})]); toast('Copied. Paste it into a new Outlook email.'); }
      catch(_){ const r = document.createRange(); r.selectNodeContents($('#invPrev')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); toast('Copied. Paste it into a new Outlook email.'); }
    };
  },
  async sendLink(em){
    try{ await this.auth.sendPasswordResetEmail(em); toast(`Emailed ${em} a link to set their password`); }
    catch(e){ toast('Could not send the email: '+(e.message||e)); }
  }
};

/* Hooks into the existing screens (kept here so the main code stays as it was). */
if(Cloud.on){
  const _render = render; render = function(){ _render(); Cloud.banner(); };
  const _settings = $('#btnSettings').onclick; $('#btnSettings').onclick = function(){ _settings(); Cloud.people(); };
  document.addEventListener('focusout', ()=>setTimeout(()=>{ if(Cloud.holdDrawer && !Cloud.typing()){ Cloud.holdDrawer=false; if(openId) renderDrawer(); } }, 0));
  /* View only: lock the fields so nobody types into something that won't save. */
  new MutationObserver(()=>{ if(Cloud.ready && !Cloud.canEdit()) document.querySelectorAll('#drawer input,#drawer select,#drawer textarea,#grid select,#settingsBox input,#settingsBox select').forEach(el=>{ if(!el.disabled && !el.closest('.chatin,.fmedit')) el.disabled = true; }); })
    .observe(document.body, {childList:true, subtree:true});
  $('#lGo').onclick = ()=>Cloud.doSignIn();
  document.querySelectorAll('#login .lgLogo').forEach(im=>im.src = document.querySelector('header .brand img').src);
  $('#lEye').onclick = ()=>{ const p=$('#lPass'), show = p.type==='password'; p.type = show ? 'text' : 'password'; $('#lEye').textContent = show ? 'Hide' : 'Show'; };
  $('#lEmail').onkeydown = e=>{ if(e.key==='Enter') $('#lPass').focus(); };
  $('#lPass').onkeydown = e=>{ if(e.key==='Enter') Cloud.doSignIn(); };
  $('#lReset').onclick = e=>{ e.preventDefault(); Cloud.doReset(); };
  $('#btnAccount').onclick = async ()=>{
    if(window.ViewAs && ViewAs.owner()) return ViewAs.menu();          // v1.16: the owner's name opens the views and Sign out
    if(await askSure('Sign out?', `You're signed in as ${Cloud.email}.`, 'Sign out')) Cloud.auth.signOut(); };
  $('#cbImport').onclick = ()=>$('#fileImport').click();
  Cloud.start();
} else {
  Store.init(); render(); renderIntakeBtn();
  FileLayer.init().then(()=>{ if(FileLayer.connected){ Intake.sync(); } if(openId) renderDrawer(); });
}
