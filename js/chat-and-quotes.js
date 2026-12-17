/* ---------------- Job chat ----------------
   A chat box on every job. Anyone who can sign in (view only people too) can post.
   Messages live online in jobchat/{workspace}/jobs/{job id}/msgs, apart from the
   job itself, so posting never changes job data. Works in the online app only. */
function chatCard(j){
  if(!JobChat.avail()) return `<div class="card"><h4>Job chat</h4><div class="note">The job chat works in the online app: <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a>.</div></div>`;
  return `<div class="card chatcard"><h4 style="margin-bottom:2px">💬 Job chat</h4><div class="note">Ask a question about this job. Everyone who can sign in sees it.</div>
    <div id="chatList" class="chatlist" aria-live="polite"></div>
    ${Cloud.isReader() ? `<div class="note chathint">Read-only sign-in: you can read the chat but not post.</div>` : `<div class="chatin"><textarea id="chatText" rows="2" maxlength="2000" placeholder="Type a question about this job…"></textarea><button class="btn chatsend" id="chatSend">Send</button></div>
    <div class="note chathint">Enter sends · Shift+Enter for a new line</div>`}
  </div>`;
}
const JobChat = {
  jobId:null, unsub:null, msgs:[], draft:{}, err:'', loading:false,
  sums:{}, seen:{}, seenLoaded:false, scrollTo:null, marking:'',
  avail(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready; },
  root(){ return Cloud.db.collection('jobchat').doc(CLOUD_CONFIG.workspace||'main'); },
  col(id){ return this.root().collection('jobs').doc(Cloud.enc(id)).collection('msgs'); },
  /* New-message badges on the job boxes. jobchat/{ws}/jobs/{job} holds the latest message
     (at, by, text); jobchat/{ws}/seen/{email} holds when you last saw each job's chat. */
  startBadges(){
    if(!this.avail() || this.badgesOn) return; this.badgesOn = true;
    this.root().collection('jobs').onSnapshot(snap=>{
      snap.docChanges().forEach(ch=>{ if(ch.type==='removed') delete this.sums[ch.doc.id]; else this.sums[ch.doc.id] = ch.doc.data({serverTimestamps:'estimate'}); });
      this.badgesChanged();
    }, e=>console.warn('chat badges:', e.message));
    this.root().collection('seen').doc(Cloud.email).onSnapshot(d=>{
      this.seen = d.exists ? d.data({serverTimestamps:'estimate'}) : {}; this.seenLoaded = true; this.badgesChanged();
    }, e=>console.warn('chat seen:', e.message));
  },
  ms: t => t && t.toMillis ? t.toMillis() : 0,
  unread(j){
    if(!this.avail() || !this.seenLoaded) return null;
    const k = Cloud.enc(j.id), s = this.sums[k];
    if(!s || s.by===Cloud.email || (openId===j.id && this.jobId===j.id)) return null;
    return this.ms(s.at) > this.ms(this.seen[k]) ? s : null;
  },
  badge(j){
    const s = this.unread(j); if(!s) return '';
    return `<div><span class="chatnew" title="${esc(Cloud.nameOf(s.by)+': '+(s.text||''))}">💬 New message from ${esc(Cloud.nameOf(s.by))}</span></div>`;
  },
  count(){ return Store.jobs.filter(j=>this.unread(j)).length; },
  badgesChanged(){
    if(this.jobId) this.markSeen(this.jobId);
    render();
    const n = this.count(), base = document.title.replace(/^\(\d+\) /,'');
    document.title = n ? `(${n}) ${base}` : base;
  },
  markSeen(id){
    const k = Cloud.enc(id), s = this.sums[k];
    if(Cloud.isReader() || !s || !this.seenLoaded || s.by===Cloud.email || this.ms(s.at) <= this.ms(this.seen[k])) return;
    const tag = k + '@' + this.ms(s.at); if(this.marking===tag) return; this.marking = tag;
    this.root().collection('seen').doc(Cloud.email).set({[k]: firebase.firestore.FieldValue.serverTimestamp()}, {merge:true}).catch(e=>console.warn('chat seen:', e.message));
  },
  watch(id){
    if(this.jobId===id) return;
    this.stop(); this.jobId = id; this.msgs = []; this.err = ''; this.loading = true;
    this.unsub = this.col(id).orderBy('at').limitToLast(300).onSnapshot(snap=>{
      this.loading = false; this.err = '';
      this.msgs = snap.docs.map(d=>Object.assign({id:d.id}, d.data({serverTimestamps:'estimate'})));
      this.draw(); this.markSeen(id);
    }, e=>{ this.loading = false; this.err = e.code==='permission-denied' ? 'The chat is waiting on a one-time update to the Firestore rules.' : 'Chat unavailable: '+e.message; this.draw(); });
  },
  stop(){ const was = this.jobId; if(this.unsub) this.unsub(); this.unsub = null; this.jobId = null; this.msgs = []; if(was && this.avail()) setTimeout(()=>render(), 0); },
  when(t){
    const d = t && t.toDate ? t.toDate() : new Date(); const now = new Date();
    const tm = d.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
    return d.toDateString()===now.toDateString() ? tm : d.toLocaleDateString([], {month:'short', day:'numeric', year: d.getFullYear()===now.getFullYear()?undefined:'numeric'}) + ' ' + tm;
  },
  draw(){
    const box = $('#chatList'); if(!box || openId!==this.jobId) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    if(this.err) box.innerHTML = `<div class="note chatempty">${esc(this.err)}</div>`;
    else if(this.loading) box.innerHTML = `<div class="note chatempty">Loading…</div>`;
    else if(!this.msgs.length) box.innerHTML = `<div class="note chatempty">No messages yet. Be the first to ask a question about this job.</div>`;
    else box.innerHTML = this.msgs.map(m=>{
      const me = m.by===Cloud.email, del = me || Cloud.role==='owner';
      return `<div class="cmsg ${me?'me':''}"><div class="cmeta"><b>${esc(me?'You':Cloud.nameOf(m.by))}</b> · ${esc(this.when(m.at))}${del?` <button class="cdel" data-cdel="${esc(m.id)}" title="Delete message" aria-label="Delete message">×</button>`:''}</div><div class="ctext">${esc(m.text).replace(/\n/g,'<br>')}</div></div>`;
    }).join('');
    box.querySelectorAll('[data-cdel]').forEach(b=>b.onclick = async ()=>{
      if(!await askSure('Delete this message?', 'It will be removed for everyone.', 'Delete')) return;
      try{ await this.col(this.jobId).doc(b.dataset.cdel).delete(); }catch(e){ toast('Could not delete: '+(e.message||e)); }
    });
    if(atBottom || this.justSent){ box.scrollTop = box.scrollHeight; this.justSent = false; }
  },
  async send(){
    const ta = $('#chatText'); if(!ta || Cloud.isReader()) return;
    const text = ta.value.trim(); if(!text) return;
    if(text.length > 2000) return toast('That message is too long (2,000 characters max).');
    const id = this.jobId; ta.value = ''; delete this.draft[id]; this.justSent = true;
    try{
      const at = firebase.firestore.FieldValue.serverTimestamp(), b = Cloud.db.batch();
      b.set(this.col(id).doc(), {text, by:Cloud.email, at});
      b.set(this.root().collection('jobs').doc(Cloud.enc(id)), {text:text.slice(0,140), by:Cloud.email, at});
      await b.commit();
    }
    catch(e){ if(openId===id && $('#chatText') && !$('#chatText').value) $('#chatText').value = text; this.draft[id] = text;
      toast(e.code==='permission-denied' ? 'Could not send: the chat needs the Firestore rules update first.' : 'Could not send: '+(e.message||e)); }
  },
  wire(j){
    if(!this.avail() || !$('#chatList')) return;
    this.watch(j.id);
    const ta = $('#chatText');
    if(!ta){ this.draw(); const bx = $('#chatList'); bx.scrollTop = bx.scrollHeight; return; }
    ta.value = this.draft[j.id] || '';
    ta.oninput = ()=>{ this.draft[j.id] = ta.value; };
    ta.onkeydown = e=>{ if(e.key==='Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); this.send(); } };
    $('#chatSend').onclick = ()=>this.send();
    this.draw(); const box = $('#chatList'); box.scrollTop = box.scrollHeight;
    this.markSeen(j.id);
    if(this.scrollTo===j.id){ this.scrollTo = null; setTimeout(()=>{ const c = $('#drawer .chatcard'); if(c) c.scrollIntoView({block:'start', behavior:'smooth'}); }, 60); }
  }
};

/* ---------------- Material Quotes ----------------
   Online copies (Firebase Storage) of the quote / order PDFs filed to a job's
   "04 Material Quotes & POs" folder, so anyone signed in can open them on any device.
   j.quotePdfs = [{id, path, url, name, size, at, by, supplier, docNo, docType, total, from}]
   Nothing here ever touches the PDFs on the PC. */
const QuotePdfs = {
  MAX: 25*1024*1024,
  avail(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready && !!Cloud.storage; },
  key: id => String(id).replace(/[^A-Za-z0-9_-]/g,'_'),
  has(j, name, size){ return (j.quotePdfs||[]).some(e=>(e.name===name || e.origName===name) && (!size || !e.size || +e.size===+size)); },
  async upload(j, file, info={}){
    const name = info.name || file.name || 'quote.pdf';
    if(file.size > this.MAX) throw new Error(`${name} is over 25 MB`);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2,7);
    const path = `quotes/${this.key(CLOUD_CONFIG.workspace||'main')}/${this.key(j.id)}/${id}.pdf`;
    const ref = Cloud.storage.ref(path);
    await ref.put(file, {contentType:'application/pdf', customMetadata:{file:String(name).slice(0,200), job:String(j.sv||j.name||'').slice(0,100)}});
    let url = ''; try{ url = await ref.getDownloadURL(); }catch(_){}
    const e = {id, path, url, name, size:file.size, at:new Date().toISOString(), by:Cloud.email||'', supplier:info.supplier||'', docNo:info.docNo||'', docType:info.docType||'', total:+info.total||0, from:info.from||'upload'};
    (j.quotePdfs = j.quotePdfs||[]).push(e);
    return e;
  },
  async remove(e){
    try{ await Cloud.storage.ref(e.path).delete(); }
    catch(err){ if(err.code!=='storage/object-not-found') throw err; }
  },
  why(err){
    const c = (err && err.code) || '';
    if(c==='storage/unauthorized') return "Firebase Storage rules aren't published yet (or your login can't add files).";
    if(/storage\/(unknown|bucket-not-found|project-not-found|retry-limit-exceeded)/.test(c)) return "Firebase Storage isn't turned on yet.";
    return (err && err.message) || String(err);
  },
  async url(e){ if(e.url) return e.url; e.url = await Cloud.storage.ref(e.path).getDownloadURL(); return e.url; }
};
const kb = n => !+n ? '' : n >= 1048576 ? (n/1048576).toFixed(1)+' MB' : Math.max(1,Math.round(n/1024))+' KB';
function quotesTab(j){
  const L = (j.quotePdfs||[]).slice().sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const on = QuotePdfs.avail(), top = folderJob(j), done = !!top.completedDate;
  if(!on) return `<div class="note">Quote PDFs are saved online, so they show up in the online app: <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a>.</div>`;
  const rows = L.map(e=>{
    const sub = [e.supplier, e.docNo ? '#'+e.docNo : '', e.docType, e.total ? money(e.total,2) : '', 'added '+fdate(String(e.at).slice(0,10))+(e.by?' by '+Cloud.nameOf(e.by):''), kb(e.size)].filter(Boolean);
    return `<div class="qrow"><span class="qic">📄</span><div class="qmain"><a href="${esc(e.url||'#')}" target="_blank" rel="noopener" data-qopen="${esc(e.id)}">${esc(e.name)}</a><div class="qsub">${sub.map(esc).join(' · ')}</div></div>
      <button class="btn ghost sm qedit" data-qdel="${esc(e.id)}" title="Delete the online copy" aria-label="Delete the online copy">✕</button></div>`;
  }).join('');
  const rem = top.quotesRemoved;
  const doneNote = done ? `<div class="qdone note">✓ ${isChild(j)?esc(top.name)+' is':'This job is'} completed${rem&&rem.n?`, so its ${rem.n} quote PDF${rem.n>1?'s were':' was'} removed from online storage on ${fdate(rem.at)}`:''}. The PDFs in the job folder on your PC were not touched.${L.length?` <b>${L.length} online cop${L.length>1?'ies are':'y is'} still here.</b>`:''}</div>` : '';
  const folderOk = FileLayer.connected && j.folder && j.folder.status==='created';
  const bar = done
    ? (L.length ? `<div class="qbar"><button class="btn qedit" id="qPurge" style="color:var(--lost);border-color:#efc4bf">🗑 Delete the ${L.length} online cop${L.length>1?'ies':'y'}</button></div>` : '')
    : `<div class="qbar"><label class="btn qedit">⬆ Upload PDF<input type="file" accept="application/pdf,.pdf" multiple id="qFile" style="display:none"></label>
        ${folderOk ? `<button class="btn qedit" id="qFolder" title="Uploads the PDFs in this job's 04 Material Quotes &amp; POs folder that aren't online yet">⇪ Add PDFs from job folder</button>` : ''}
        <span class="note">Quote PDFs filed by the email intake are added here on their own.</span></div>`;
  return `<div id="qTab">${doneNote}<div class="qlist">${rows || (done ? '' : `<div class="note">No quote PDFs saved for this job yet.</div>`)}</div>${bar}<div class="note qmsg" id="qMsg"></div></div>`;
}
const QuoteTab = {
  msg(t, err){ const m = $('#qMsg'); if(m){ m.textContent = t||''; m.classList.toggle('err', !!err); } },
  async add(j, files, from){
    let n = 0, bad = [];
    for(const [i,f] of files.entries()){
      if(!/\.pdf$/i.test(f.name) && f.type!=='application/pdf'){ bad.push(`${f.name} is not a PDF`); continue; }
      this.msg(`Uploading ${i+1} of ${files.length}: ${f.name}…`);
      try{ await QuotePdfs.upload(j, f, {name:f.name, from}); n++; }
      catch(err){ bad.push(`${f.name}: ${QuotePdfs.why(err)}`); }
    }
    if(n) changed();
    this.msg(bad.join(' · '), bad.length>0);
    if(n) toast(`Saved ${n} PDF${n>1?'s':''} to Material Quotes`);
    return n;
  },
  wire(j){
    const box = $('#qTab'); if(!box) return;
    box.querySelectorAll('[data-qopen]').forEach(a=>a.onclick = async ev=>{
      const e = (j.quotePdfs||[]).find(x=>x.id===a.dataset.qopen); if(!e || e.url) return;
      ev.preventDefault(); const w = window.open('', '_blank');
      try{ const u = await QuotePdfs.url(e); if(w) w.location = u; else location.href = u; }catch(err){ if(w) w.close(); toast('Could not open it: '+QuotePdfs.why(err)); }
    });
    box.querySelectorAll('[data-qdel]').forEach(b=>b.onclick = async ()=>{
      const e = (j.quotePdfs||[]).find(x=>x.id===b.dataset.qdel); if(!e) return;
      if(!await askSure('Delete this online copy?', `${e.name} will be removed from Material Quotes for everyone. The PDF in the job folder on your PC is not touched.`, 'Delete')) return;
      try{ await QuotePdfs.remove(e); j.quotePdfs = j.quotePdfs.filter(x=>x!==e); changed(); toast('Online copy deleted'); }
      catch(err){ toast('Could not delete it: '+QuotePdfs.why(err)); }
    });
    const inp = $('#qFile');
    if(inp) inp.onchange = async ()=>{ const fs = [...inp.files]; inp.value = ''; if(fs.length) await this.add(j, fs, 'upload'); };
    if($('#qFolder')) $('#qFolder').onclick = async ()=>{
      try{
        const d = await FileLayer.dir([FileLayer.folderName(j), FileLayer.MAT_SUB], false), fs = [];
        for await (const [name,h] of d.entries()) if(h.kind==='file' && /\.pdf$/i.test(name)){ const f = await h.getFile(); if(!QuotePdfs.has(j, name, f.size)) fs.push(f); }
        if(!fs.length){ this.msg('Every PDF in this job\'s 04 Material Quotes & POs folder is already here.'); return; }
        await this.add(j, fs, 'folder');
      }catch(err){ this.msg('Could not read the job folder: '+(err.message||err), true); }
    };
    if($('#qPurge')) $('#qPurge').onclick = async ()=>{
      const L = j.quotePdfs||[];
      if(!await askSure('Delete the online copies?', `${L.length} quote PDF${L.length>1?'s':''} will be deleted from online storage. This can't be undone. The PDFs in the job folder on your PC are not touched.`, 'Delete')) return;
      const r = await purgeQuotes([j]); changed(); toast(r.failed ? `Deleted ${r.gone}, ${r.failed} could not be deleted` : `Deleted ${r.gone} online cop${r.gone>1?'ies':'y'}`);
    };
  }
};
/* Removes the online copies only. Returns {gone, failed}. */
async function purgeQuotes(jobs){
  let gone = 0, failed = 0;
  for(const x of jobs){
    const keep = [];
    for(const e of x.quotePdfs||[]){
      if(!QuotePdfs.avail()){ keep.push(e); failed++; continue; }
      try{ await QuotePdfs.remove(e); gone++; }catch(_){ keep.push(e); failed++; }
    }
    const n = (x.quotePdfs||[]).length - keep.length;
    if(n) x.quotesRemoved = {at:today(), n};
    x.quotePdfs = keep;
  }
  return {gone, failed};
}
function completeRow(j){
  if(isChild(j)) return '';
  return j.completedDate
    ? `<div class="donerow"><span class="pill done">✓ Job completed ${fdate(j.completedDate)}</span><button class="btn qedit" id="dReopen">↺ Reopen job</button></div>`
    : `<div class="donerow"><button class="btn qedit" id="dComplete">✓ Mark job completed</button><span class="note">Removes this job's quote PDFs from online storage to save space. Files on your PC stay.</span></div>`;
}
async function completeJob(j){
  const fam = [j, ...childrenOf(j.id)];
  const n = fam.reduce((a,x)=>a+(x.quotePdfs||[]).length, 0), kids = fam.length>1 && fam.slice(1).some(x=>(x.quotePdfs||[]).length);
  const msg = n
    ? `${j.name} will be marked completed, and its ${n} quote PDF${n>1?'s':''} saved online${kids?' (including its change orders)':''} will be deleted from online storage to save space. This can't be undone. The PDFs in the job folder on your PC are not touched.`
    : `${j.name} will be marked completed. It has no quote PDFs saved online, so nothing is deleted.`;
  if(!await askSure('Mark this job completed?', msg, n ? `Complete & delete ${n} PDF${n>1?'s':''}` : 'Mark completed')) return;
  j.completedDate = today();
  const r = n ? await purgeQuotes(fam) : {gone:0, failed:0};
  changed();
  toast(`${j.name} completed` + (r.gone ? ` · ${r.gone} online PDF${r.gone>1?'s':''} deleted` : '') + (r.failed ? ` · ${r.failed} could not be deleted, see Material Quotes` : ''));
}
async function reopenJob(j){
  if(!await askSure('Reopen this job?', `${j.name} goes back to an open job. Quote PDFs that were removed from online storage don't come back on their own. On the PC, use "Add PDFs from job folder" in Material Quotes to put them back.`, 'Reopen')) return;
  j.completedDate = ''; changed(); toast(`${j.name} reopened`);
}
