/* ==========================================================================
   v1.15 FOREMEN
   A Foreman login sees awarded jobs with no prices, and the Firebase rules enforce it: that login cannot read a job,
   the settings, the Project Manager data, Estimating or the saved price files at all.

   How:
   1 FIELD COPIES   ws/<workspace>/field/<job id> {json, v, by, at}
     An office login (owner, manager, estimator, project manager) keeps one field copy per awarded job that is not
     completed. Field.copy() builds it from a fixed list of parts, so nothing with a price can ride along:
     job number, name, customer, location, description, the material list (description, unit, quantity), open items,
     weekly reports, the crew and its recent hours, the walkthrough and tool links, and the files marked for foremen.
     A foreman's app reads these and nothing else.
   2 FOREMAN ENTRIES   ws/<workspace>/fieldin/<id> {job, op, json, by, at}
     A foreman never writes a job. What they do goes in as one small entry each (like the files the Claude login adds):
       fr   a weekly report          oi   an open item answered or checked off          hrs  one person's hours for one day
     The first manager or estimator app that is open files each entry into the job and deletes it. Until then every
     foreman already sees it, laid over the field copy.
   Files: a foreman gets the weekly report PDFs, the prints picked for the site walkthrough, and any file the office
   turns on for foremen in the job's Files card. Each comes with its own download link; Storage itself stays closed to foremen.
   Old jobs are untouched: nothing here changes how a job is stored. New optional bits: file.field, report.sent.
   ========================================================================== */
(function(){
const $1 = s => document.querySelector(s);
const cloud = () => typeof Cloud!=='undefined' && Cloud.on;
const str = (v, n) => String(v==null ? '' : v).slice(0, n||4000);
const pick = (o, keys) => { const r = {}; keys.forEach(k=>{ if(o[k]!==undefined && o[k]!==null && o[k]!=='') r[k] = o[k]; }); return r; };
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v||'')) ? String(v) : '';
const ms = t => t && t.toMillis ? t.toMillis() : t && t.toDate ? +t.toDate() : t ? +new Date(t) || 0 : 0;
const iso = t => t && t.toDate ? t.toDate().toISOString() : typeof t==='string' && t ? t : new Date().toISOString();
const byAt = (a,b) => ms(a.at) - ms(b.at);
const who = e => typeof Cloud!=='undefined' ? Cloud.nameOf(e) : String(e||'');
/* typing in the open job (a tick box doesn't count): the page is redrawn when the cursor leaves, not under it */
const typing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#drawer') && (a.tagName==='TEXTAREA' || a.tagName==='SELECT' || (a.tagName==='INPUT' && a.type!=='checkbox'))); };

/* ---------------- what foremen get, and filing what they send ---------------- */
const Field = window.Field = {
  V: 1,                    // bump when copy() changes what it writes, so an older app never undoes a newer app's copies
  OPS: ['fr','oi','hrs','ms','ma','md'],   // weekly report, open item, hours, material ticked on site, material added, added line taken off
  /* Hooks for other features (the time sheet):
     Field.ext.<kind> = (j, d, {by, at, office}) => 'what it was' or ''   files one entry of that kind onto a job. It runs in the office
       app (office true, j is the real job) and on a foreman's phone (office false, j is the field copy), can run twice for one
       entry, and must give the same result each time. Never trust d: take only the fields you know, cut to size.
       With office true it may return a promise (to upload a file first): the entry is cleared only once that settles, and is
       kept for the next try if it fails. With office false it must answer at once.
     Field.more.push((j, o) => { ... })   adds that feature's fields to a job's field copy o. No prices: a foreman reads all of o. */
  ext: {}, more: [],
  knows(op){ return this.OPS.includes(op) || (/^[a-z]{2,8}$/.test(String(op)) && typeof this.ext[op]==='function'); },
  docs: new Map(),         // field copies as the server has them: job doc id -> {json, v}
  inbox: new Map(),        // foreman entries not filed yet: id -> {job, op, json, by, at}
  live: false, adopting: false, sent: {},

  shown(j){ return !!j && j.bidStatus==='Awarded' && !folderJob(j).completedDate; },
  /* The foremen a job is assigned to (j.foremen, emails; a change order also goes to its parent job's foremen). It is kept on the
     field copy as its own field, who, and the Firebase rules let a foreman read a copy only when their email is in it. */
  who(j){ const top = folderJob(j); return [...new Set([].concat(j.foremen||[], top!==j ? top.foremen||[] : []).map(e=>String(e||'').trim().toLowerCase()).filter(Boolean))].sort(); },
  /* weekly report PDFs and the walkthrough's prints are for the field already; any other file only when the office turns it on */
  auto(j, e){ return e.kind==='foreman' || ((j.walk||{}).prints||[]).includes(e.id); },
  fileOn(j, e){ return e.field===true || (e.field!==false && this.auto(j, e)); },

  copy(j){
    const top = folderJob(j);
    const o = Object.assign({v:this.V, id:j.id, bidStatus:'Awarded'}, pick({sv:str(j.sv,80), jobNo:str(j.jobNo,80), name:str(j.name,300), customer:str(j.customer || top.customer,300),
      recapLocation:str(j.recapLocation || top.recapLocation,400), recapDesc:str(j.recapDesc,4000), awardDate:day(j.awardDate)}, ['sv','jobNo','name','customer','recapLocation','recapDesc','awardDate']));
    if(top!==j && this.shown(top)) o.parentId = top.id;
    if(Array.isArray(j.frSecs) && j.frSecs.length) o.frSecs = j.frSecs.map(s=>pick(s, ['k','field','t','note','h']));
    const R = (j.foremanReports||[]).slice().sort((a,b)=>String(b.week||'').localeCompare(String(a.week||'')) || String(b.at||'').localeCompare(String(a.at||''))).slice(0, 30);
    if(R.length) o.foremanReports = R.map(r=>{ const x = pick(r, ['id','week','date','foreman','src','at','by','made','sent','secs']);
      if(Array.isArray(r.files) && r.files.length) x.files = r.files.slice();
      FR.secsOf(j, r).forEach(s=>{ if(r[s.k]) x[s.k] = str(r[s.k], 6000); }); return x; });
    if((j.openItems||[]).length) o.openItems = j.openItems.map(x=>pick(x, ['id','kind','text','ans','done','at','by','doneAt','doneBy']));
    if((j.mlist||[]).length) o.mlist = j.mlist.map(r=>{ const x = pick(r, ['id','t','desc','unit','qty','g']); if(r.rcv) x.rcv = pick(r.rcv, ['at','by']); return x; });
    if((j.fieldBuys||[]).length) o.fieldBuys = j.fieldBuys.map(b=>pick(b, ['id','desc','unit','qty','from','at','by']));
    const c = j.crew;
    if(c && c.set && (c.members||[]).length){
      o.crew = Object.assign(pick(c, ['set','on','days','hrs','wkHrs','otAfter']), {members:c.members.map(m=>pick(m, ['id','name','cls','start','end','hrs','thru','off']))});
      /* the last five weeks of hours, counted back from the newest line (not from today, so every device writes the same copy) */
      const L = (j.labor||[]).filter(r=>day(r.date)), last = L.reduce((a,r)=>r.date>a ? r.date : a, '');
      if(last){ const cut = Crew.addDays(last, -35); o.labor = L.filter(r=>r.date>=cut).map(r=>pick(r, ['date','cls','employee','timeType','hours','crew'])); }
    }
    if(j.walk && j.walk.t && j.walk.open!==false) o.walk = {t:str(j.walk.t,64)};
    if(j.toolLink && j.toolLink.t) o.toolLink = {t:str(j.toolLink.t,64)};
    const F = (j.docFiles||[]).filter(e=>e && e.url && this.fileOn(j, e));
    if(F.length) o.docFiles = F.map(e=>pick(e, ['id','name','size','kind','at','by','url']));
    this.more.forEach(f=>{ try{ f(j, o); }catch(e){ console.warn('field copy extra', e); } });
    return o;
  },
  json(j){ return JSON.stringify(this.copy(j)); },

  /* ---- one foreman entry onto a job (the office's job, or a foreman's field copy). Returns what it was, or '' ---- */
  apply(j, e, office){
    let d = null; try{ d = JSON.parse(e.json); }catch(_){}
    if(!d || typeof d!=='object' || !this.knows(e.op)) return '';
    const by = str(e.by, 200), at = iso(e.at);
    if(!this.OPS.includes(e.op)){ const r = this.ext[e.op](j, d, {by, at, office:!!office}); return r && typeof r.then==='function' ? r.then(x=>String(x||'')) : String(r||''); }
    if(e.op==='fr'){
      const id = str(d.id, 40); if(!/^fr[a-z0-9]{4,30}$/.test(id) || !day(d.week)) return '';
      const L = Array.isArray(j.foremanReports) ? j.foremanReports : (j.foremanReports = []);
      let r = L.find(x=>x.id===id);
      if(r && (r.made || r.src==='upload')) return '';                   // its PDF is made: the office's copy stands
      if(!r){ r = {id, week:'', date:'', foreman:'', made:null, src:'app', files:[], at, by}; L.push(r); }
      r.week = day(d.week); r.date = day(d.date) || r.week; r.foreman = str(d.foreman, 120).trim();
      FR.secsOf(j, r).forEach(s=>{ r[s.k] = str(d[s.k], 6000).replace(/\s+$/,''); });
      r.sent = {at, by};
      return 'a weekly report';
    }
    if(e.op==='oi'){
      const x = (j.openItems||[]).find(x=>x.id===str(d.id, 60)); if(!x) return '';
      x.ans = str(d.ans, 2000);
      if(!!d.done !== !!x.done){ x.done = !!d.done; x.doneAt = x.done ? at : ''; x.doneBy = x.done ? by : ''; }
      return x.done ? 'a checked-off item' : 'an answer on an open item';
    }
    if(e.op==='hrs'){
      const c = j.crew, m = c && (c.members||[]).find(m=>m.id===str(d.m, 40)), dt = day(d.d), h = +d.h;
      if(!m || !dt || !(h>=0) || h>24 || !Array.isArray(j.labor)) return '';
      return Crew.setCell(j, m, dt, h ? String(h) : '', d.t==='ot' ? 'Overtime' : d.t==='dt' ? 'Double Time' : 'Straight Time') ? 'crew hours' : '';       // straight time, overtime and double time come in apart, as typed
    }
    if(e.op==='ms'){                                   // only a line on the On site list: what the office sent to the job
      const r = (j.mlist||[]).find(r=>r.id===str(d.id, 60) && r.t!=='sec' && r.g==='onsite'); if(!r) return '';
      if(d.on){ if(!r.rcv) r.rcv = {at, by}; } else delete r.rcv;
      return 'material ticked on site';
    }
    if(e.op==='ma'){                                   // material the crew had to get. Its own list (j.fieldBuys), apart from the office's lists
      const id = str(d.id, 40), desc = str(d.desc, 200).trim(), qty = +d.qty; if(!/^fb[a-z0-9]{4,30}$/.test(id) || !desc) return '';
      const L = Array.isArray(j.fieldBuys) ? j.fieldBuys : (j.fieldBuys = []);
      let b = L.find(x=>x.id===id);
      if(b && b.by!==by) return '';
      if(!b){ if(L.length>=300) return ''; b = {id, at, by}; L.push(b); }
      b.desc = desc; b.unit = str(d.unit, 12).trim(); b.qty = qty>=0 && qty<=1e6 ? qty : 0; b.from = str(d.from, 80).trim();
      return 'material the crew had to get';
    }
    if(e.op==='md'){                                   // the foreman takes back a line of their own
      const L = j.fieldBuys||[], i = L.findIndex(x=>x.id===str(d.id, 40) && x.by===by); if(i<0) return '';
      L.splice(i, 1); if(!L.length) delete j.fieldBuys;
      return 'a material line taken off';
    }
    return '';
  },

  /* ---- office side: keep the copies in step, file what foremen send ---- */
  watch(){
    if(!cloud() || this.un || Cloud.role==='foreman') return;
    const ws = Cloud.ws;
    this.un = [
      ws.collection('field').onSnapshot({includeMetadataChanges:true}, snap=>{
        snap.docChanges().forEach(ch=>{ if(ch.type==='removed') this.docs.delete(ch.doc.id); else { const d = ch.doc.data(); this.docs.set(ch.doc.id, {json:d.json, v:+d.v||0, who:(d.who||[]).join('|')}); } });
        if(!snap.metadata.fromCache && !this.live){ this.live = true; this.sync(); }
      }, e=>console.warn('field copies:', e.message)),
      ws.collection('fieldin').onSnapshot(snap=>{
        snap.docChanges().forEach(ch=>{ if(ch.type==='removed') this.inbox.delete(ch.doc.id); else this.inbox.set(ch.doc.id, ch.doc.data({serverTimestamps:'estimate'})); });
        this.adopt();
      }, e=>console.warn('foreman entries:', e.message))];
  },
  /* Writes the copies that are missing or different, and removes the copy of a job that is no longer awarded and open.
     Only once this device has heard from the server for both the jobs and the copies, so an old saved copy never wins. */
  sync(){
    if(!cloud() || !Cloud.ready || !Cloud.fresh || !this.live || !Cloud.live.has('jobs') || !Cloud.canEditPM()) return;
    const want = new Map(), ops = [], now = Date.now();
    Store.jobs.forEach(j=>{ if(this.shown(j)){ try{ want.set(Cloud.enc(j.id), {json:this.json(j), who:this.who(j)}); }catch(e){ console.warn('field copy', j.id, e); } } });
    const calm = id => { const s = this.sent[id] || (this.sent[id] = []); while(s.length && now - s[0] > 60000) s.shift(); if(s.length >= 12) return false; s.push(now); return true; };   // never a write loop
    want.forEach((w, id)=>{ const cur = this.docs.get(id); if(cur && ((cur.json===w.json && cur.who===w.who.join('|')) || cur.v > this.V)) return; if(w.json.length > 900000 || !calm(id)) return; ops.push([id, w]); });
    if(Cloud.canEdit()) this.docs.forEach((cur, id)=>{ if(!want.has(id) && !(cur.v > this.V) && calm(id)) ops.push([id, null]); });
    if(!ops.length) return;
    const by = Cloud.email, at = firebase.firestore.FieldValue.serverTimestamp();
    for(let i=0;i<ops.length;i+=400){
      const b = Cloud.db.batch();
      ops.slice(i,i+400).forEach(([id, w])=>{ const ref = Cloud.ws.collection('field').doc(id);
        if(w===null){ b.delete(ref); this.docs.delete(id); } else { b.set(ref, {json:w.json, who:w.who, v:this.V, by, at}); this.docs.set(id, {json:w.json, v:this.V, who:w.who.join('|')}); } });
      b.commit().catch(e=>console.warn('field copies not saved:', e.code || e.message));     // quiet: with the older rules a project manager can't write them
    }
  },
  async adopt(){
    if(!cloud() || !Cloud.ready || !Cloud.fresh || !Cloud.live.has('jobs') || !Cloud.canEdit() || this.adopting || !this.inbox.size) return;
    this.adopting = true;
    try{
      const done = [], said = [];
      for(const e of [...this.inbox].map(([id, e])=>Object.assign({id}, e)).sort(byAt)){
        if(!this.knows(e.op)) continue;                      // a kind this version doesn't know (a newer app's): leave it for an app that does
        const j = Store.jobs.find(x=>Cloud.enc(x.id)===e.job);
        if(j && this.shown(j)){ let what = '';
          try{ what = await this.apply(j, e, true); }        // a hook may hand back a promise here (a file to upload first); the entry is cleared only after it
          catch(err){ console.warn('foreman entry', err); if(!this.OPS.includes(e.op)) continue; }   // a hook that failed keeps its entry for the next try
          if(what) said.push([e.by, what, j.name]); }
        done.push(e.id); }
      if(said.length){
        Store.save(); render();
        if(typeof openId!=='undefined' && openId){ if(Cloud.typing()) Cloud.holdDrawer = true; else renderDrawer(); }
        const [by, what, name] = said[said.length-1];
        toast(said.length===1 ? `${who(by)} sent ${what} for ${name}` : `${said.length} entries from the field were filed`);
      }
      await Promise.all(done.map(id=>Cloud.ws.collection('fieldin').doc(id).delete().then(()=>this.inbox.delete(id)).catch(e=>console.warn('foreman entries:', e.message))));
    } finally { this.adopting = false; }
  }
};

/* ---------------- the foreman's own app ---------------- */
const MLG = [['return','Return','goes back to the supplier'], ['order','Order','still to buy'], ['onsite','On site','sent to the job. Tick what has arrived']];
const gOf = r => r.g==='return' || r.g==='onsite' ? r.g : 'order';
const kb = n => n ? (n>=1048576 ? (n/1048576).toFixed(1)+' MB' : Math.max(1, Math.round(n/1024))+' KB') : '';
const EDIT_DAYS = 14;        // a foreman can change hours this many days back

const FM = window.Foreman = {
  sig: '', oiF: 'open', draft: {},
  on(){ return cloud() && Cloud.role==='foreman'; },

  /* Called from Cloud.signedIn for a Foreman. Shows the saved copies first, like the office app does with jobs. */
  async start(){
    const C = Cloud; let painted = false;
    C.fresh = false;
    const paint = ()=>{
      if(painted) return this.rebuild();
      painted = true;
      Store.init({jobs:[], trash:[]}); this.rebuild(true);
      C.ready = true;
      document.body.classList.add('viewonly','foremanrole');
      $('#login').classList.remove('open');
      C.header(); render(); C.pill();
      window.addEventListener('online', ()=>C.pill()); window.addEventListener('offline', ()=>C.pill());
      if(window.JobLink) JobLink.arrive();
    };
    const fresh = ()=>{ if(C.fresh) return; C.fresh = true; if(painted){ C.pill(); if(window.JobLink) JobLink.arrive(); } };
    setTimeout(()=>{ paint(); fresh(); }, 8000);                         // no signal: go on with what's saved
    const me = String(C.email||'').toLowerCase();
    /* only the jobs this foreman is assigned to, and only their own entries: the rules refuse a wider question */
    const all = !!(window.ViewAs && ViewAs.all());       // v1.16: the owner viewing "All foreman jobs" (js/view-as.js). A real foreman never gets here.
    (all ? C.ws.collection('field') : C.ws.collection('field').where('who', 'array-contains', me)).onSnapshot({includeMetadataChanges:true}, snap=>{
      snap.docChanges().forEach(ch=>{ if(ch.type==='removed') Field.docs.delete(ch.doc.id); else { const d = ch.doc.data(); Field.docs.set(ch.doc.id, {json:d.json, v:+d.v||0}); } });
      const live = !snap.metadata.fromCache;
      if(live || Field.docs.size) paint();
      if(live) fresh();
    }, err=>{
      if(!painted) C.login(err.code==='permission-denied' ? "Your login is set up as a foreman, but the app's access rules aren't updated yet. Ask the office to publish them." : 'Could not load your jobs: ' + (err.message||err));
      else toast('Lost the live connection: ' + err.message);
    });
    (all ? C.ws.collection('fieldin') : C.ws.collection('fieldin').where('by', '==', me)).onSnapshot(snap=>{
      snap.docChanges().forEach(ch=>{ if(ch.type==='removed') Field.inbox.delete(ch.doc.id); else Field.inbox.set(ch.doc.id, ch.doc.data({serverTimestamps:'estimate'})); });
      if(painted) this.rebuild();
    }, e=>console.warn('foreman entries:', e.message));
  },

  /* jobs = field copies with every entry still waiting laid on top */
  rebuild(quiet){
    const sig = [...Field.docs].map(([id,d])=>id + ':' + d.json.length + ':' + d.json).join('|') + '#' + [...Field.inbox].map(([id,e])=>id + ':' + e.json).join('|');
    if(sig===this.sig && !quiet) return;
    this.sig = sig;
    const wait = new Map();
    Field.inbox.forEach((e, id)=>{ if(!wait.has(e.job)) wait.set(e.job, []); wait.get(e.job).push(Object.assign({id}, e)); });
    const next = [];
    Field.docs.forEach((d, id)=>{ let j; try{ j = normalizeJob(JSON.parse(d.json)); }catch(_){ return; }
      (wait.get(id)||[]).sort(byAt).forEach(e=>{ try{ Field.apply(j, e); }catch(err){ console.warn('entry', err); } });
      next.push(j); });
    const old = new Map(Store.jobs.map(j=>[j.id, j]));
    Store.jobs = next.map(nj=>{ const o = old.get(nj.id); if(!o) return nj; Object.keys(o).forEach(k=>delete o[k]); return Object.assign(o, nj); });   // same object, so an open job keeps working
    if(quiet) return;
    render();
    if(openId){ if(!Store.get(openId)) closeJob(); else if(typing()) Cloud.holdDrawer = true; else renderDrawer(); }
  },

  /* one entry to the office. It shows here right away; with no signal it goes when the phone is back online. */
  send(j, op, data){
    const ref = Cloud.ws.collection('fieldin').doc();
    const e = {job:Cloud.enc(j.id), op, json:JSON.stringify(data), by:Cloud.email};
    Field.inbox.set(ref.id, Object.assign({at:new Date().toISOString()}, e));
    Cloud.pending++; Cloud.pill();
    ref.set(Object.assign({at:firebase.firestore.FieldValue.serverTimestamp()}, e)).then(()=>{ Cloud.failed = false; })
      .catch(err=>{ Cloud.failed = true; Field.inbox.delete(ref.id); this.rebuild(); toast('Could not send it: ' + (err.code==='permission-denied' ? 'your login is not allowed to do that.' : (err.message||err))); })
      .finally(()=>{ Cloud.pending--; Cloud.pill(); });
    this.rebuild();
  },

  /* ---------- the job list ---------- */
  jobs(){
    const q = query.trim().toLowerCase();
    return Store.jobs.filter(j=>!q || [j.name, j.sv, j.jobNo, j.customer, j.recapLocation].some(v=>String(v||'').toLowerCase().includes(q)))
      .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  },
  tile(j){
    const open = (j.openItems||[]).filter(x=>!x.done).length, wk = FR.friday(), has = (j.foremanReports||[]).some(r=>r.week===wk);
    return `<article class="tile fmtile" style="--c:${sColor('Awarded')}" data-id="${esc(j.id)}" tabindex="0" role="button" aria-label="Open ${esc(j.name)}">
      <div class="top"><span class="sv">${idHTML(j, '')}</span></div>
      <h3>${esc(j.name)}</h3>
      ${(j.customer||'').trim() ? `<div class="cust">${esc(j.customer)}</div>` : ''}
      ${isChild(j) ? `<div><span class="pill co">Change order of ${esc(parentOf(j).name)}</span></div>` : ''}
      ${(j.recapLocation||'').trim() ? `<div class="meta"><span>${esc(j.recapLocation)}</span></div>` : ''}
      <div class="fmtags">${open ? `<span class="pill warn">${open} open item${open>1?'s':''}</span>` : ''}<span class="pill ${has?'ok':''}">${has ? '✓ This week\'s report sent' : 'This week\'s report not sent'}</span></div>
    </article>`;
  },
  grid(){
    const J = this.jobs(), g = $('#grid');
    g.innerHTML = J.length ? J.map(j=>this.tile(j)).join('')
      : `<div class="empty">${query.trim() ? 'No jobs match that.' : Cloud.fresh ? 'No jobs assigned to you yet. The office picks which jobs you see.' : 'Checking for your jobs…'}</div>`;
    g.querySelectorAll('.tile').forEach(el=>{ el.onclick = ()=>openJob(el.dataset.id); el.onkeydown = e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); openJob(el.dataset.id); } }; });
  },
  render(){
    $('#kpis').innerHTML = '';
    const had = document.activeElement && document.activeElement.id==='q';
    $('#bar').innerHTML = `<input class="search" id="q" placeholder="Search job name, number or customer" value="${esc(query)}" aria-label="Search jobs">`;
    const q = $('#q'); q.oninput = e=>{ query = e.target.value; this.grid(); };
    if(had){ q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    this.grid();
  },

  /* ---------- one job ---------- */
  info(j){
    const row = (l, v, wide) => v ? `<div${wide?' class="wide"':''}><span>${l}</span><b>${v}</b></div>` : '';
    const loc = (j.recapLocation||'').trim();
    return `<div class="card"><h4>Job</h4><div class="fminfo">
      ${row('Job number', esc(jnum(j)))}${row('SV number', esc(j.sv))}${row('Customer', esc(j.customer))}
      ${row('Location', loc ? `${esc(loc)} <a class="fmmap" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}" target="_blank" rel="noopener">Map</a>` : '', true)}
      ${row('Description', esc(j.recapDesc).replace(/\n/g,'<br>'), true)}${row('Awarded', j.awardDate ? fdate(j.awardDate) : '')}
      ${isChild(j) ? row('Change order of', esc(parentOf(j).name)) : ''}</div></div>`;
  },
  actions(j){
    const R = j.foremanReports||[], wk = FR.friday(), has = R.some(r=>r.week===wk);
    const walk = j.walk && j.walk.t;
    return `<div class="card"><h4>Field</h4><div class="fmacts">
      <button type="button" class="fmact" id="fmReport"><i>▦</i><span><b>Weekly report</b><small>${has ? 'Sent for the week ending ' + fdate(wk) : 'Not sent yet for the week ending ' + fdate(wk)}${R.length ? ' · ' + R.length + ' on this job' : ''}</small></span></button>
      ${walk ? `<a class="fmact" href="walk.html?t=${encodeURIComponent(j.walk.t)}" target="_blank" rel="noopener"><i>✓</i><span><b>Site walkthrough</b><small>Checklist, prints and photo folder</small></span></a>`
             : `<div class="fmact off"><i>✓</i><span><b>Site walkthrough</b><small>The office hasn't turned on the walkthrough link for this job</small></span></div>`}
      <a class="fmact" href="${esc(ToolReq.url(j, {}))}" target="_blank" rel="noopener"><i>🧰</i><span><b>Request tools</b><small>Opens the gang box list with this job filled in</small></span></a>
    </div></div>`;
  },
  openItems(j){
    const L = j.openItems||[]; if(!L.length) return '';
    const f = this.oiF, n = {open:L.filter(x=>!x.done).length, done:L.filter(x=>x.done).length};
    const show = L.filter(x=>f==='open' ? !x.done : x.done);
    return `<div class="card fmedit" id="fmOi"><h4>Open items &amp; field checks <span class="n" style="font-weight:400;color:var(--muted)">${n.open||''}</span></h4>
      <div class="bftool"><div class="njchips bfchips">${[['open','Open'],['done','Done']].map(([k,l])=>`<button type="button" class="njchip ${f===k?'on':''}" data-fmoif="${k}">${l}<span class="c">${n[k]}</span></button>`).join('')}</div>
      ${show.length ? `<div class="bfoi">${show.map(x=>`<div class="oi ${x.done?'done':''}" data-oi="${esc(x.id)}">
          <label class="ck"><input type="checkbox" data-fmck ${x.done?'checked':''} aria-label="Done: ${esc(x.text)}"><span></span></label>
          <div class="m"><div class="t"><span class="kind k-${esc(x.kind)}">${x.kind==='field'?'Field check':'Open item'}</span><span class="fmoit">${esc(x.text)}</span></div>
            <textarea class="bfin ans" rows="1" data-fmans placeholder="${x.kind==='field'?'What you found (size, material, height…)':'Answer / note'}" aria-label="Answer for: ${esc(x.text)}">${esc(x.ans||'')}</textarea>
            <div class="meta">${x.done ? `Done ${fdate(String(x.doneAt).slice(0,10))}${x.doneBy?' by '+esc(who(x.doneBy)):''}` : `Added ${fdate(String(x.at).slice(0,10))}${x.by?' by '+esc(who(x.by)):''}`}</div></div><span></span></div>`).join('')}</div>`
        : `<div class="bfempty sm">${f==='done' ? 'Nothing checked off yet.' : 'Nothing open. Good.'}</div>`}</div></div>`;
  },
  crew(j){
    const c = j.crew; if(!c || !c.set || !(c.members||[]).length || typeof Crew==='undefined') return '';
    if(Crew.jobId!==j.id){ Crew.jobId = j.id; Crew.week = null; }
    return `<div class="card fmedit"><h4>Crew hours</h4><div id="crewPanel" class="fmcrew">${Crew.grid(j, true)}
      <div class="crfoot">You can change hours for the last ${EDIT_DAYS} days. The office sees every change.</div></div></div>`;
  },
  material(j){
    const L = j.mlist||[], B = j.fieldBuys||[], mine = typeof Cloud!=='undefined' ? Cloud.email : '';
    const groups = MLG.map(([k, t, s])=>{ const rs = L.filter(r=>gOf(r)===k), its = rs.filter(r=>r.t!=='sec'), n = its.length; if(!n) return '';
      const tick = k==='onsite', got = its.filter(r=>r.rcv).length;      // only the On site list (what the office sent) can be ticked
      let no = 0;
      return `<details class="mlg g-${k}" ${k==='return'?'':'open'}><summary><span class="gt"><b>${t}</b><span class="gs">${s}</span></span><span class="gn">${tick ? `${got} of ${n} here` : `${n} line${n===1?'':'s'}`}</span></summary>
        <div class="mlgb"><div class="bftable ml fmml ${tick?'fmtick':''}"><div class="bfr hd"><span class="no">${tick?'Here':'#'}</span><span>Description</span><span>Unit</span><span class="r">Qty</span></div>
        ${rs.map(r=>r.t==='sec' ? `<div class="bfr fmsec"><span class="no"></span><b>${esc(r.desc)}</b></div>`
          : `<div class="bfr ${r.rcv?'got':''}">${tick ? `<label class="fmrc"><input type="checkbox" data-fmrcv="${esc(r.id)}" ${r.rcv?'checked':''} aria-label="On the job: ${esc(r.desc)}"></label>` : `<span class="no">${++no}</span>`}<span class="fmtxt">${esc(r.desc)}${r.rcv ? `<span class="fmgot">Here ${fdate(String(r.rcv.at||'').slice(0,10))}${r.rcv.by?' · '+esc(who(r.rcv.by)):''}</span>` : ''}</span><span class="fmtxt">${esc(r.unit||'')}</span><span class="fmtxt qty">${esc(r.qty??'')}</span></div>`).join('')}</div></div></details>`; }).join('');
    const d = this.fb[j.id] || {};
    return `<div class="card fmedit" id="fmMat"><h4>Material list</h4>${groups ? `<div class="mlgs">${groups}</div>` : '<div class="bfempty sm">The office hasn\'t put a material list on this job yet.</div>'}
      <div class="fmbuy"><div class="fmbh"><b>Material we had to get</b><span class="gs">picked up or bought for this job, not on the lists above. The office sees it.</span></div>
        ${B.map(b=>`<div class="fmbr"><div class="m"><span class="fmbd">${esc(b.desc)}</span><span class="meta">${esc(b.qty??'')} ${esc(b.unit||'')}${b.from?' · from '+esc(b.from):''} · ${fdate(String(b.at||'').slice(0,10))}${b.by?' · '+esc(who(b.by)):''}</span></div>${b.by===mine ? `<button type="button" class="bfx" data-fbdel="${esc(b.id)}" aria-label="Take off: ${esc(b.desc)}">✕</button>` : ''}</div>`).join('')}
        <div class="fmbf"><input class="bfin" id="fbDesc" maxlength="200" placeholder="What you got" aria-label="What you got" value="${esc(d.desc||'')}">
          <input class="bfin" id="fbQty" inputmode="decimal" maxlength="9" placeholder="Qty" aria-label="Quantity" value="${esc(d.qty||'')}">
          <input class="bfin" id="fbUnit" maxlength="12" placeholder="Unit" aria-label="Unit" value="${esc(d.unit==null ? 'ea' : d.unit)}">
          <input class="bfin" id="fbFrom" maxlength="80" placeholder="Where from (optional)" aria-label="Where from" value="${esc(d.from||'')}">
          <button type="button" class="btn primary" id="fbAdd">Add</button></div></div></div>`;
  },
  fb: {},                                             // the add row as typed so far, by job, so a redraw doesn't wipe it
  wireMaterial(j){
    const box = $('#fmMat'); if(!box) return;
    box.querySelectorAll('[data-fmrcv]').forEach(c=>c.onchange = ()=>{ this.send(j, 'ms', {id:c.dataset.fmrcv, on:c.checked}); toast(c.checked ? 'Marked on the job' : 'Mark taken off'); });
    box.querySelectorAll('[data-fbdel]').forEach(b=>b.onclick = ()=>this.send(j, 'md', {id:b.dataset.fbdel}));
    const f = k => $('#fb' + k), read = () => ({desc:f('Desc').value, qty:f('Qty').value, unit:f('Unit').value, from:f('From').value});
    ['Desc','Qty','Unit','From'].forEach(k=>{ f(k).oninput = ()=>{ this.fb[j.id] = read(); }; f(k).onkeydown = e=>{ if(e.key==='Enter'){ e.preventDefault(); $('#fbAdd').click(); } }; });
    $('#fbAdd').onclick = ()=>{
      const v = read(), desc = v.desc.trim(), qty = parseFloat(String(v.qty).replace(/,/g,''));
      if(!desc){ toast('Type what you got first.'); return f('Desc').focus(); }
      if(v.qty.trim() && !(qty>=0)){ toast('Qty needs to be a number.'); return f('Qty').focus(); }
      delete this.fb[j.id]; $('#fbAdd').focus();                                 // focus off the boxes, so the page redraws with the new line
      this.send(j, 'ma', {id:'fb' + Date.now().toString(36) + Math.random().toString(36).slice(2,6), desc, qty:qty>=0 ? qty : 0, unit:v.unit.trim(), from:v.from.trim()});
      toast('Added. The office sees it.');
    };
  },
  files(j){
    const L = (j.docFiles||[]).slice().sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
    const tag = n => { const x = String(n||'').split('.').pop().toLowerCase(); return x==='pdf'?'PDF':/^doc/.test(x)?'DOC':/^xls/.test(x)?'XLS':(x||'FILE').slice(0,4).toUpperCase(); };
    return `<div class="card njfiles"><div class="njfh"><h4>Files <span class="n" style="font-weight:400;color:var(--muted)">${L.length||''}</span></h4></div>
      <div class="njlist">${L.length ? L.map(e=>`<div class="njrow njk-${e.kind==='foreman'?'foreman':'form'}"><div class="njic">${tag(e.name)}</div>
        <div class="njm"><div class="nm"><span class="nmt">${esc(e.name)}</span></div><div class="sub"><span class="njkind">${e.kind==='foreman'?'Foreman report':'File'}</span>${e.at?`<span>${fdate(String(e.at).slice(0,10))}</span>`:''}${e.size?`<span>${kb(e.size)}</span>`:''}</div></div>
        <div class="njact"><a class="btn sm" href="${esc(e.url)}" target="_blank" rel="noopener" aria-label="Open ${esc(e.name)}">Open</a></div></div>`).join('')
        : `<div class="njempty">No files for the field on this job yet. The office picks which prints and files show here.</div>`}</div></div>`;
  },
  /* v1.17: a redraw of the job that is already open keeps its scrolling part and changes only what is inside it, so the page stays where
     the foreman left it and nothing here sets the scroll position. Before, every redraw built a new scrolling part and put the old
     position back by script, while the answer boxes under Open items were still one line tall: the page was shorter for that moment,
     so it jumped back up to one spot. A job also opened where the last one was left. holdScroll (js/ui-core.js) keeps the page as
     tall as it was while the cards are swapped. A redraw that would change nothing is skipped. */
  drawer(){
    const j = Store.get(openId); if(!j) return closeJob();
    const D = $('#drawer');
    const head = `<div><div class="sv">${idHTML(j, '')}</div><h2>${esc(j.name)}</h2></div><button class="btn" id="dClose">Close</button>`;
    const body = `${this.info(j)}${this.actions(j)}<div id="bfCard" class="fmstack">${this.openItems(j)}${this.material(j)}</div>${this.crew(j)}${this.files(j)}${chatCard(j)}`;
    D.style.setProperty('--c', sColor('Awarded'));
    let dh = D.querySelector(':scope > .dh'), db = D.querySelector(':scope > .db.fmdb');
    const same = !!(dh && db && db._job===j.id);
    if(same && D.classList.contains('open') && db._html===body && dh._html===head) return;   // the open job, and nothing changed: leave the page alone
    if(same){
      const grp = {};                                                           // the groups stay open or closed the way they were left
      db.querySelectorAll('details.mlg').forEach(d=>{ const k = (/\bg-(\w+)/.exec(d.className) || [])[1]; if(k) grp[k] = d.open; });
      if(dh._html!==head) dh.innerHTML = head;
      holdScroll(db, db.scrollHeight);
      db.innerHTML = body;
      db.querySelectorAll('details.mlg').forEach(d=>{ const k = (/\bg-(\w+)/.exec(d.className) || [])[1]; if(k in grp) d.open = grp[k]; });
      this.wire(j);
    } else {
      D.innerHTML = `<div class="dh">${head}</div><div class="db fmdb">${body}</div>`;   // another job: a new page, at the top
      dh = D.querySelector(':scope > .dh'); db = D.querySelector(':scope > .db.fmdb'); db._job = j.id;
      this.wire(j);
    }
    dh._html = head; db._html = body;
  },
  wire(j){
    $('#dClose').onclick = closeJob;
    $('#fmReport').onclick = ()=>this.report(j);
    JobChat.wire(j);
    this.wireItems(j); this.wireMaterial(j); this.wireCrew(j);
  },
  wireItems(j){
    const box = $('#fmOi'); if(!box) return;
    const fit = t => { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; };
    box.querySelectorAll('[data-fmoif]').forEach(b=>b.onclick = ()=>{ this.oiF = b.dataset.fmoif; renderDrawer(); });
    const item = el => (j.openItems||[]).find(x=>x.id===el.closest('[data-oi]').dataset.oi);
    const put = el => { const row = el.closest('[data-oi]'), x = item(el); if(!x) return;
      const ans = row.querySelector('[data-fmans]').value.replace(/\s+$/,''), done = row.querySelector('[data-fmck]').checked;
      if(ans===(x.ans||'') && done===!!x.done) return;
      this.send(j, 'oi', {id:x.id, ans, done}); };
    box.querySelectorAll('[data-fmans]').forEach(t=>{ fit(t); t.oninput = ()=>fit(t); t.onchange = ()=>put(t); });
    box.querySelectorAll('[data-fmck]').forEach(c=>c.onchange = ()=>{ put(c); toast(c.checked ? 'Checked off' : 'Open again'); });
  },
  wireCrew(j){
    const P = $1('#crewPanel.fmcrew'); if(!P) return;
    const t = Crew.today(), from = Crew.addDays(t, -EDIT_DAYS), c = j.crew;
    P.querySelectorAll('[data-crwk]').forEach(b=>b.onclick = ()=>{ const n = +b.dataset.crwk; Crew.week = n ? Crew.addDays(Crew.week || Crew.monday(t), n) : Crew.monday(t); renderDrawer(); });
    P.querySelectorAll('[data-crc]').forEach(el=>{
      const d = el.dataset.d, m = c.members[+el.dataset.crc];
      if(d>t || d<from || !m){ el.disabled = true; return; }
      el.onfocus = ()=>{ try{ el.select(); }catch(_){} };
      el.onchange = ()=>{ const raw = el.value.trim(), v = raw==='' ? 0 : +raw;
        if(!(v>=0) || v>24){ toast('Hours go from 0 to 24'); return renderDrawer(); }
        if(v>0 && !m.cls){ toast(`The office has to pick ${m.name}'s rate class first`); return renderDrawer(); }
        this.send(j, 'hrs', {m:m.id, d, h:v}); };
    });
  },

  /* ---------- weekly report: a draft kept on this phone, then one send ---------- */
  draftKey(j){ return 'fmDraft:' + j.id; },
  loadDraft(j){ if(this.draft[j.id]) return this.draft[j.id]; try{ const d = JSON.parse(localStorage.getItem(this.draftKey(j))||'null'); if(d && d.id) return (this.draft[j.id] = d); }catch(_){} return null; },
  saveDraft(j, d){ this.draft[j.id] = d; try{ localStorage.setItem(this.draftKey(j), JSON.stringify(d)); }catch(_){} },
  dropDraft(j){ delete this.draft[j.id]; try{ localStorage.removeItem(this.draftKey(j)); }catch(_){} },
  report(j){
    const box = () => $('#pickBox'), M = $('#pick');
    const close = () => { M.classList.remove('open'); box().style.width = 'min(520px,94%)'; box().classList.remove('rfwin'); };
    const head = sub => `<div class="rfhd"><div><div class="rfkick">Weekly report${sub?' · '+esc(sub):''}</div><h3>${esc(j.name)}</h3><div class="rfmeta">${esc([jnum(j) ? 'Job '+jnum(j) : '', String(j.sv||'').toUpperCase()].filter(Boolean).join(' · '))}</div></div><button type="button" class="btn ghost sm" id="frX" aria-label="Close">✕</button></div>`;
    const locked = r => !!(r.made || r.src==='upload');
    const secs = r => FR.secsOf(j, r);
    const fresh = () => { const r = FR.fresh(j); r.id = 'fr' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); return r; };
    const list = () => {
      const L = (Store.get(j.id)||j).foremanReports||[], d = this.loadDraft(j);
      const S = L.slice().sort((a,b)=>String(b.week).localeCompare(String(a.week)) || String(b.at).localeCompare(String(a.at)));
      box().innerHTML = head('') + `
        ${d ? `<div class="clundo" style="margin:0 0 10px"><span>You have a report started for the week ending ${esc(fdate(d.week))}</span><button type="button" class="btn sm" id="fmDraftGo">Keep going</button></div>` : ''}
        <div class="rflist" role="list">${S.length ? S.map(r=>{ const first = secs(r).map(s=>String(r[s.k]||'').trim()).find(Boolean) || '';
          return `<div class="rfrow" role="listitem"><div class="rfm"><div class="rfsub">Week ending ${esc(fdate(r.week))}</div>
            <div class="rfdet"><span class="rfst rfst-${locked(r)?'ans':'up'}">${locked(r) ? 'Filed' : 'Sent'}</span>${r.foreman?`<span>${esc(r.foreman)}</span>`:''}${first?`<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:320px">${esc(first.split('\n')[0])}</span>`:''}</div></div>
            <div class="rfra"><button type="button" class="btn sm" data-fmopen="${esc(r.id)}">${locked(r) ? 'Read' : 'Open'}</button></div></div>`; }).join('')
          : `<div class="njempty">No weekly reports on this job yet.</div>`}</div>
        <div class="rffoot"><button class="btn" id="frClose" style="margin-right:auto">Close</button><button class="btn primary" id="fmNew">＋ New report</button></div>`;
      box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
      $('#frX').onclick = close; $('#frClose').onclick = close;
      if($('#fmDraftGo')) $('#fmDraftGo').onclick = ()=>form(d, false);
      $('#fmNew').onclick = ()=>form(this.loadDraft(j) || fresh(), false);
      box().querySelectorAll('[data-fmopen]').forEach(b=>b.onclick = ()=>{ const r = L.find(x=>x.id===b.dataset.fmopen); if(!r) return;
        const d2 = this.loadDraft(j); form(d2 && d2.id===r.id ? d2 : JSON.parse(JSON.stringify(r)), locked(r)); });
    };
    const form = (r, ro) => {
      const v = k => esc(r[k]||''), dis = ro ? 'disabled' : '', Q = secs(r);
      box().innerHTML = head(r.week ? 'Week ending ' + fdate(r.week) : 'New') + `
        ${ro ? `<div class="rfstrip"><span class="rfst rfst-ans">Filed</span><span>The office has made this report's PDF, so it can't be changed here.</span></div>` : ''}
        <div class="form ltform rfgrid frg3">
          <div class="f"><label for="frForeman">Foreman</label><input id="frForeman" value="${v('foreman')}" placeholder="Your name" autocomplete="name" ${dis}></div>
          <div class="f"><label for="frWeek">Week ending</label><input type="date" id="frWeek" value="${v('week')}" ${dis}></div>
          <div class="f"><label for="frDate">Date</label><input type="date" id="frDate" value="${v('date')}" ${dis}></div>
          ${Q.map(s=>`<div class="f wide"><label class="frsec" for="frT-${esc(s.k)}">${esc(s.t)}</label>${s.note ? `<span class="frnote">${esc(s.note)}</span>` : ''}<textarea id="frT-${esc(s.k)}" class="frta" rows="4" ${dis}>${v(s.k)}</textarea></div>`).join('')}
        </div>
        <div class="rffoot"><button class="btn" id="fmBack" style="margin-right:auto">${ro ? 'Back' : 'All reports'}</button><button class="btn" id="frPrev">Preview</button>${ro ? '' : `<button class="btn primary" id="fmSend">Send to the office</button>`}</div>`;
      box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
      const fit = t => { if(!t || !t.offsetWidth) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; };
      requestAnimationFrame(()=>Q.forEach(s=>fit($('#frT-'+s.k))));
      $('#frX').onclick = close; $('#fmBack').onclick = list;
      $('#frPrev').onclick = async ()=>{
        const b = $('#frPrev'); b.disabled = true; b.textContent = 'Making…';
        try{ await FR.load(); const name = FR.fileName(j, r); LetterView.openMade({title: name.replace(/\.pdf$/,''), sub: [String(jid(j)||'').toUpperCase(), j.name, 'Preview'].filter(Boolean).join(' · '), pdf: {blob: await FR.make(j, r), name}, word: null}); }
        catch(e){ toast('Could not make the preview: ' + (e.message||e)); }
        b.disabled = false; b.textContent = 'Preview';
      };
      if(ro) return;
      const bind = (id, k) => { const el = $('#'+id); if(!el) return; el.oninput = ()=>{ r[k] = el.value; if(el.tagName==='TEXTAREA') fit(el); this.saveDraft(j, r); }; };
      bind('frForeman','foreman'); bind('frWeek','week'); bind('frDate','date'); Q.forEach(s=>bind('frT-'+s.k, s.k));
      $('#fmSend').onclick = ()=>{
        if(!day(r.week)){ toast('Pick the week ending date'); return $('#frWeek').focus(); }
        if(!String(r.foreman||'').trim()){ toast('Type your name'); return $('#frForeman').focus(); }
        if(!Q.some(s=>String(r[s.k]||'').trim())){ toast('The report is empty'); return; }
        try{ localStorage.setItem('frForeman', String(r.foreman).trim()); }catch(_){}
        const out = {id:r.id, week:r.week, date:r.date, foreman:String(r.foreman).trim()}; Q.forEach(s=>out[s.k] = String(r[s.k]||''));
        this.dropDraft(j); this.send(j, 'fr', out);
        toast(navigator.onLine ? 'Report sent to the office' : 'Saved. It goes to the office when you are back online.');
        list();
      };
    };
    list(); M.classList.add('open');
  }
};

/* ---------------- into the app ---------------- */
if(typeof render==='function' && typeof renderDrawer==='function'){
  const _render = render, _rd = renderDrawer;
  render = function(){ return FM.on() ? FM.render() : _render.apply(this, arguments); };
  renderDrawer = function(){
    if(FM.on()) return FM.drawer();
    const r = _rd.apply(this, arguments);
    try{ Share.wire(); }catch(e){ console.warn('foreman files', e); }
    return r;
  };
}

/* Office: which jobs a foreman is assigned to. Picked from Rates & settings > People (Jobs, next to a foreman). The choice is saved
   on each job (j.foremen) and travels to the field copy, where the Firebase rules read it. */
window.FieldAssign = {
  jobs(){ return Store.jobs.filter(j=>Field.shown(j) && folderJob(j)===j).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))); },   // change orders follow their job
  has(j, em){ return (j.foremen||[]).some(e=>String(e).toLowerCase()===em); },
  count(em){ em = String(em).toLowerCase(); return this.jobs().filter(j=>this.has(j, em)).length; },
  open(email){
    const em = String(email).toLowerCase(), J = this.jobs();
    return new Promise(done=>{
      const close = ()=>{ $('#pick').classList.remove('open'); $('#pick').onclick = null; done(); };
      $('#pickBox').innerHTML = `<h3>Jobs for ${esc(who(em))}</h3>
        <div class="note">${esc(em)} sees only the jobs ticked here, with no prices. Awarded jobs that aren't completed are listed. A job's change orders come with it.</div>
        ${J.length ? `<div class="fmasg" id="fmAsg">${J.map(j=>`<label class="fmasr"><input type="checkbox" value="${esc(j.id)}" ${this.has(j, em)?'checked':''}><span><b>${esc(j.name||'Job')}</b><span class="meta">${esc([j.jobNo ? 'Job ' + j.jobNo : '', j.sv, j.customer].filter(Boolean).join(' · '))}</span></span></label>`).join('')}</div>`
          : '<div class="njempty">No awarded jobs yet. Come back here after a bid is marked Awarded.</div>'}
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px"><button class="btn" id="fmAsgX">${J.length?'Cancel':'Close'}</button>${J.length?'<button class="btn primary" id="fmAsgOk">Save</button>':''}</div>`;
      $('#pick').style.width = '';
      $('#pick').classList.add('open');
      $('#pick').onclick = e=>{ if(e.target.id==='pick') close(); };
      $('#fmAsgX').onclick = close;
      if(J.length) $('#fmAsgOk').onclick = ()=>{
        let n = 0;
        document.querySelectorAll('#fmAsg input').forEach(c=>{ const j = Store.get(c.value); if(!j || this.has(j, em)===c.checked) return;
          const L = (j.foremen||[]).filter(e=>String(e).toLowerCase()!==em); if(c.checked) L.push(em);
          if(L.length) j.foremen = L; else delete j.foremen; n++; });
        if(n){ changed(); toast(`${who(em)} now sees ${this.count(em)} job${this.count(em)===1?'':'s'}`); }
        close();
      };
    });
  }
};

/* Office: the switch on a file in the job's Files card that lets foremen open it (awarded jobs, people who can edit). */
const Share = window.FieldShare = {
  can(j){ return cloud() && Cloud.ready && Cloud.canEdit() && Field.shown(j); },
  btn(j, e){
    if(!this.can(j) || !e.url) return '';
    const on = Field.fileOn(j, e);
    return `<button type="button" class="btn sm fmshare ${on?'on':''}" data-fmshare="${esc(e.id)}" aria-pressed="${on}" title="${on ? 'Foremen can open this file. Tap to hide it from them.' : 'Foremen can\'t see this file. Tap to show it to them. Don\'t share anything with prices.'}">${on ? '✓ Foremen' : 'Foremen'}</button>`;
  },
  wire(){
    const j = typeof openId!=='undefined' && openId && Store.get(openId); if(!j) return;
    document.querySelectorAll('#drawer [data-fmshare]').forEach(b=>b.onclick = ev=>{
      ev.stopPropagation();
      const e = (j.docFiles||[]).find(x=>x.id===b.dataset.fmshare); if(!e) return;
      const on = !Field.fileOn(j, e);
      if(on===Field.auto(j, e)) delete e.field; else e.field = on;
      changed(); toast(on ? `Foremen can now open ${e.name}` : `${e.name} is hidden from foremen`);
    });
  }
};
})();
