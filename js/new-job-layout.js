/* v0.56 new job layout (v0.58: for every account; view-only users get the copy items only):
   1 Files card: one list for quote PDFs, saved documents (letters, recaps, warehouse forms) and recaps in Documents.
   2 Actions menu in the job header: job #, New change order, Quote letter, Import recap, Warehouse forms, Mark completed, Add as CO, Delete.
   3 Guided New bid: Details -> Import recap -> Review (the recap check) -> Quote letter, plus a Bid steps strip with Continue.
   Everyone else keeps the old layout. Nothing here changes how data is stored. */
(function(){
const root = document.documentElement;
const NJ = window.NJ = { filter:{}, guided:null };
NJ.on = ()=> true; // v0.57+: on for every account (was the beta account only in v0.56)
const canEdit = ()=> !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());

/* ---------- 1. Files ---------- */
const KINDS = [['all','All'],['quote','Quotes'],['recap','Recaps'],['letter','Letters'],['rfi','RFIs'],['foreman','Foreman'],['form','Forms']];
const KL = {quote:'Quote',recap:'Recap',letter:'Letter',rfi:'RFI',foreman:'Foreman report',form:'Form'};
const extTag = n => { const x = String(n||'').split('.').pop().toLowerCase(); return x==='pdf'?'PDF':/^doc/.test(x)?'DOC':/^xls/.test(x)?'XLS':(x||'FILE').slice(0,4).toUpperCase(); };
/* View opens the file inside the app (js/letter-viewer.js). v1.23: every PDF gets it, whatever it is filed under. Word files get it where the app can lay them out. */
const viewBtn = (attr, e) => `<button type="button" class="btn sm lvopenbtn" ${attr}="${esc(e.id)}" aria-label="View ${esc(e.name)}">View</button>`;
const canView = (k, name) => { const x = JobDocs.ext(name); return x==='pdf' || (x==='docx' && ['letter','rfi','foreman'].includes(k)); };
function filesOf(j){
  const L = [];
  (j.quotePdfs||[]).forEach(e=>L.push({k:'quote', at:String(e.at||''), html:row('quote', e.name,
    [e.supplier, e.docNo?'#'+e.docNo:'', e.docType, (p=>p ? (p.used ? 'In job' : p.ordered ? 'Ordered' : 'Not in job yet') : '')(QuotePick.byCloud(j, e.id))], e.total, e.at, e.by, e.size,
    `${viewBtn('data-qview', e)}<a class="btn sm" href="${esc(e.url||'#')}" target="_blank" rel="noopener" data-qopen="${esc(e.id)}" title="Open in a new tab">Open</a><button class="btn ghost sm qedit" data-qdel="${esc(e.id)}" title="Delete the online copy" aria-label="Delete ${esc(e.name)}">✕</button>`, false, 'q:'+e.id)}));
  docsOf(j).forEach(e=>{ const k = e.kind==='letter'?'letter':e.kind==='recap'?'recap':e.kind==='rfi'?'rfi':e.kind==='foreman'?'foreman':'form';
    const own = (j.docFiles||[]).includes(e);   // files the Claude login added stay as named until an editor's app files them
    L.push({k, at:String(e.at||''), html:row(k, e.name, [DOC_LBL[e.kind]||'File', e.from==='generated'?'made in the app':e.from==='tool forms'?'Warehouse forms':e.from==='claude'?'added by Claude':'', window.Buyout && Buyout.isListFile && Buyout.isListFile(e) ? ((j.mlistFrom||{}).id===e.id ? 'Material list · loaded' : 'Material list') : ''], null, e.at, e.by, e.size,
    `${canView(k, e.name) ? viewBtn('data-lview', e) : ''}${window.Buyout && Buyout.isListFile && Buyout.isListFile(e) ? `<button type="button" class="btn sm qedit" data-mlload="${esc(e.id)}" title="Puts this list into Buyout &amp; field, Material list. The list there now is kept.">Load into Material list</button>` : ''}${own && k!=='letter' && k!=='recap' && window.FieldShare ? FieldShare.btn(j, e) : ''}<a class="btn sm" href="${esc(e.url||'#')}" rel="noopener" data-dopen="${esc(e.id)}">Download</a><button class="btn ghost sm qedit" data-ddel="${esc(e.id)}" title="Delete the saved copy" aria-label="Delete ${esc(e.name)}">✕</button>`, false, own ? 'd:'+e.id : '')}); });
  (j.recaps||[]).forEach(r=>{ const full = r.path || (r.folder + '\\' + r.file);
    L.push({k:'recap', at:'', html:row('recap', r.file, [r.label||'Recap', r.date||'', r.total!=null?money(r.total,2)+' w/ bond':'', 'Documents\\'+r.folder], null, null, null, null,
    `<button class="btn sm" data-copypath="${esc(full)}" title="${esc(full)}">Copy path</button>`, true)}); });
  return L.sort((a,b)=>b.at.localeCompare(a.at));
}
function row(k, name, sub, total, at, by, size, act, pc, rn){
  const d = at ? fdate(String(at).slice(0,10)) : '';
  return `<div class="njrow njk-${k}"${rn?` data-rnrow="${esc(rn)}"`:''}><div class="njic">${extTag(name)}</div>
    <div class="njm"><div class="nm"><span class="nmt">${esc(name)}</span>${rn?`<button type="button" class="njrn qedit" data-rn="${esc(rn)}" title="Rename" aria-label="Rename ${esc(name)}">${PEN_IC}</button>`:''}</div><div class="sub"><span class="njkind">${KL[k]}</span>${sub.filter(Boolean).map(s=>`<span>${esc(s)}</span>`).join('')}${total?`<span class="njmoney">${money(total,2)}</span>`:''}${d?`<span>${d}${by?' · '+esc(Cloud.nameOf(by)):''}</span>`:''}${size?`<span>${kb(size)}</span>`:''}${pc?'<span class="njpc">On your PC · read only</span>':''}</div></div>
    <div class="njact">${act}</div></div>`;
}
const PRINT_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.5V3h9v4.5"/><rect x="2.5" y="7.5" width="15" height="7" rx="1.6"/><path d="M5.5 12h9v5h-9z"/></svg>';
function filesCard(j){
  const L = filesOf(j), f = NJ.filter[j.id] || 'all', top = folderJob(j), done = !!top.completedDate;
  const cnt = k => k==='all' ? L.length : L.filter(x=>x.k===k).length;
  const rows = L.filter(x=>f==='all'||x.k===f).map(x=>x.html).join('');
  const qOn = QuotePdfs.avail(), dOn = JobDocs.avail(), nq = (j.quotePdfs||[]).length;
  const folderOk = FileLayer.connected && j.folder && j.folder.status==='created';
  const btns = [
    (qOn || dOn) && ((j.quotePdfs||[]).length || docsOf(j).length) ? `<button type="button" class="btn sm paopenbtn" data-printall="1" title="One PDF of every file in this job, or all of them in a zip">${PRINT_IC}Print all</button>` : '',
    qOn && !done ? `<label class="btn sm qedit">⬆ Quote PDF<input type="file" accept="application/pdf,.pdf" multiple id="qFile" hidden></label>` : '',
    dOn ? `<label class="btn sm qedit">⬆ Letter or document<input type="file" accept=".docx,.doc,.pdf,.xlsx,.xlsm,application/pdf" multiple id="dFile" hidden></label>` : '',
    qOn && !done && folderOk ? `<button class="btn sm qedit" id="qFolder" title="Uploads the PDFs in this job's 04 Material Quotes &amp; POs folder that aren't online yet">📁 From job folder</button>` : '',
    qOn && done && nq ? `<button class="btn sm qedit" id="qPurge" style="color:var(--lost)">🗑 Delete the ${nq} online quote cop${nq>1?'ies':'y'}</button>` : ''].join('');
  const rem = top.quotesRemoved;
  const doneNote = done ? `<div class="note" style="margin-bottom:10px">✓ ${isChild(j)?esc(top.name)+' is':'This job is'} completed${rem&&rem.n?`, so its ${rem.n} quote PDF${rem.n>1?'s were':' was'} removed from online storage on ${fdate(rem.at)}`:''}. Files on your PC were not touched.</div>` : '';
  const empty = !qOn && !dOn ? `Saved files live online, so they show up in the online app: <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a>.`
    : `No ${f==='all'?'files':KINDS.find(x=>x[0]===f)[1].toLowerCase()} yet. Email intake quotes, imported recaps, quote letters and warehouse forms land here on their own.`;
  return `<div class="card njfiles doccard" id="docCard"><div id="qTab">
    <div class="njfh"><h4>Files <span class="n" style="font-weight:400;color:var(--muted)">${L.length||''}</span></h4><div class="btns">${btns}</div></div>
    ${doneNote}
    ${QuotePick.panel(j)}
    <div class="njchips" role="tablist" aria-label="Filter files">${KINDS.map(([k,l])=>`<button type="button" class="njchip ${k!=='all'?'njk-'+k:''} ${f===k?'on':''}" role="tab" aria-selected="${f===k}" data-njf="${k}">${k!=='all'?'<span class="sw"></span>':''}${l}<span class="c">${cnt(k)}</span></button>`).join('')}</div>
    <div class="njlist">${rows || `<div class="njempty">${empty}</div>`}</div>
    <div class="njfoot"><span>Quotes come from email intake and uploads. Recaps, letters and warehouse forms are saved when you make or import them.</span>${nq && !isChild(j) && !done ? `<span>The ${nq} quote PDF${nq>1?'s are':' is'} removed online when the job is marked completed.</span>` : ''}</div>
    <div class="note qmsg" id="qMsg"></div><div class="note qmsg" id="dMsg"></div></div></div>`;
}

/* ---------- 1b. Rename a file (v0.75) ----------
   Only the name people see changes (and the name a download saves as). The stored file, its id and
   path stay the same. The extension is kept. A letter or RFI's Word + PDF pair is renamed together
   so View still finds both. The first name is kept in origName so duplicate checks still match it. */
const PEN_IC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 3.8l3 3L7 16H4v-3z"/><path d="M11.4 5.6l3 3"/></svg>';
const rnBase = n => String(n||'').replace(/\.[^.\\/]+$/,'');
function rnFind(j, key){
  const id = String(key).slice(2), L = key[0]==='q' ? (j.quotePdfs||[]) : (j.docFiles||[]);
  const e = L.find(x=>x.id===id); return e ? {e, L} : null;
}
function rnClean(raw, x){
  let b = String(raw||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim();
  if(x && b.toLowerCase().endsWith('.'+x)) b = b.slice(0, -(x.length+1)).trim();
  return b.replace(/[. ]+$/,'').slice(0,150);
}
function rnStart(j, key, val){
  const r = rnFind(j, key), row = document.querySelector(`#docCard [data-rnrow="${CSS.escape(key)}"]`);
  if(!r || !row || !canEdit()) return;
  const x = JobDocs.ext(r.e.name), nm = row.querySelector('.nm');
  NJ.rn = {job:j.id, key, val: val!=null ? val : rnBase(r.e.name)};
  row.classList.add('njediting');
  nm.innerHTML = `<form class="njrnf" novalidate><label class="njrnfield"><span class="sr">File name</span>
      <input class="njrni" type="text" maxlength="150" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" value="${esc(NJ.rn.val)}">${x?`<span class="njext">.${esc(x)}</span>`:''}</label>
    <span class="njrnb"><button type="button" class="btn ghost sm" data-rnx>Cancel</button><button type="submit" class="btn sm njrnsave">Save</button></span></form>`;
  const f = nm.querySelector('form'), i = f.querySelector('input');
  i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  i.oninput = ()=>{ if(NJ.rn) NJ.rn.val = i.value; };
  i.onkeydown = ev=>{ if(ev.key==='Escape'){ ev.preventDefault(); ev.stopPropagation(); rnStop(); } };
  f.querySelector('[data-rnx]').onclick = rnStop;
  f.onsubmit = ev=>{ ev.preventDefault(); rnSave(j, key, i.value); };
}
function rnStop(){ NJ.rn = null; renderDrawer(); }
function rnSave(j, key, raw){
  const r = rnFind(j, key); if(!r) return rnStop();
  const e = r.e, x = JobDocs.ext(e.name), b = rnClean(raw, x);
  if(!b){ toast('Type a name for the file'); return; }
  const nn = x ? b+'.'+x : b;
  if(nn===e.name) return rnStop();
  // a letter / RFI saved as Word + PDF: rename its twin too
  const ob = rnBase(e.name).toLowerCase();
  const twins = key[0]==='d' && ['letter','rfi'].includes(e.kind) ? r.L.filter(f=>f!==e && rnBase(f.name).toLowerCase()===ob && JobDocs.ext(f.name)!==x) : [];
  const todo = [[e, nn]].concat(twins.map(t=>[t, b + (JobDocs.ext(t.name) ? '.'+JobDocs.ext(t.name) : '')]));
  const clash = todo.find(([t, n])=>r.L.some(f=>!todo.some(d=>d[0]===f) && f.name.toLowerCase()===n.toLowerCase()));
  if(clash){ toast(`Another file here is already named ${clash[1]}`); return; }
  for(const [t, n] of todo){ if(!t.origName) t.origName = t.name; t.name = n; }
  NJ.rn = null; changed();
  toast(twins.length ? `Renamed the Word and PDF copies to ${b}` : `Renamed to ${nn}`);
  // saved documents download with their name, so the stored copy's download name follows (needs the v0.75 Storage rules; quiet if not published)
  if(key[0]==='d') for(const [t, n] of todo) if(t.path){
    const ascii = n.replace(/[^\x20-\x7e]|"/g,'_');
    Cloud.storage.ref(t.path).updateMetadata({contentDisposition:`attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(n)}`, customMetadata:{file:n.slice(0,200)}})
      .catch(()=>{});
  }
}

/* ---------- 3b. Bid steps strip ---------- */
const STEPS = ['Details','Import recap','Review','Quote letter'];
function stage(j){ return (j.letter && j.letter.made) ? 4 : (j.recapImports||[]).length ? 3 : 1; }
function stepsCard(j){
  if(!['Estimating','Bid Sent'].includes(j.bidStatus)) return '';
  const n = stage(j); if(j.bidStatus==='Bid Sent' && n>=4) return '';
  return `<div class="card njsteps-card"><h4>Bid steps</h4>
    <div class="njbs"><ol>${STEPS.map((s,i)=>`<li class="${i<n?'done':i===n?'cur':''}"><div class="bar"></div><span>${i<n?'✓ ':''}${s}</span></li>`).join('')}</ol>
    ${n>=4 ? `<span class="pill ok">Ready to send</span>` : canEdit() ? `<button class="btn primary" id="njCont">Continue: ${STEPS[n]} →</button>` : ''}</div></div>`;
}

/* ---------- drawer ---------- */
const _render = renderDrawer;
renderDrawer = function(){
  if(!NJ.on()) return _render.apply(this, arguments);
  if(openTab==='quotes') openTab = 'mat';
  _render.apply(this, arguments);
  const j = Store.get(openId); if(!j) return;
  const D = $('#drawer'), awarded = j.bidStatus==='Awarded';
  // 1. one Files card in place of Documents + Material Quotes
  const old = $('#docCard'), mark = document.createElement('div');
  if(old) old.replaceWith(mark);
  D.querySelectorAll('#qTab').forEach(q=>{ const c = q.closest('.card'); if(c && !c.querySelector('.tabs.jt')) c.remove(); else q.remove(); });
  D.querySelectorAll('.seg button[data-tab="quotes"]').forEach(b=>b.remove());
  const fin = awarded ? D.querySelector('.lockbody > .card') : null;
  if(fin){ fin.insertAdjacentHTML('afterend', filesCard(j)); mark.remove(); }
  else mark.outerHTML = filesCard(j);
  // 3b. bid steps on top
  const sc = stepsCard(j); if(sc) D.querySelector('.db').insertAdjacentHTML('afterbegin', sc);
  // 2. Actions: the old spots go away (kept hidden so the menu can reuse their handlers)
  const hide = e=>{ if(e) e.style.display = 'none'; };
  hide($('#letterBtn')); hide(D.querySelector('.donerow')); hide($('#dDelete') && $('#dDelete').parentElement);
  const idb = $('#dIdBtn'); idb.classList.add('njplain');
  $('#dClose').insertAdjacentHTML('beforebegin', `<button class="btn njactbtn" id="njAct" type="button" aria-haspopup="menu" aria-expanded="false">Actions <span class="car">▾</span></button>`);
  const act = $('#njAct');
  act.onclick = e=>{ e.stopPropagation(); openActions(j, act); };
  idb.onclick = e=>{ e.stopPropagation(); openActions(j, act); };
  if($('#njCont')) $('#njCont').onclick = ()=>Guided.resume(j);
  // wire the Files card with the existing handlers
  QuoteTab.wire(j); DocTab.wire(j);
  D.querySelectorAll('#docCard [data-copypath]').forEach(b=>b.onclick = async ()=>{ const t = b.dataset.copypath; try{ await navigator.clipboard.writeText(t); toast('Path copied. Paste it into File Explorer.'); }catch(_){ toast(t); } });
  D.querySelectorAll('[data-njf]').forEach(b=>b.onclick = ()=>{ NJ.filter[j.id] = b.dataset.njf; renderDrawer(); });
  QuotePick.wire(j);
  // v0.85: quotes waiting to be picked: a pointer on the Material tabs
  const qw = QuotePick.waiting(j).length, seg = awarded && ['mat','items'].includes(openTab) ? D.querySelector('.tabs.jt + .seg') : null;
  if(qw && seg){
    seg.insertAdjacentHTML('afterend', `<div class="qpk-hint"><span><b>${qw} supplier quote${qw>1?'s':''}</b> filed but not in this job yet.</span><button type="button" class="btn sm" id="qpkGo">Choose a quote</button></div>`);
    $('#qpkGo').onclick = ()=>{ const c = $('#docCard .qpk') || $('#docCard'); if(c) c.scrollIntoView({behavior:'smooth', block:'start'}); };
  }
  D.querySelectorAll('#docCard [data-rn]').forEach(b=>b.onclick = ev=>{ ev.stopPropagation(); rnStart(j, b.dataset.rn); });
  if(NJ.rn){ if(NJ.rn.job===j.id) rnStart(j, NJ.rn.key, NJ.rn.val); else NJ.rn = null; }   // a save from someone else re-draws the card: keep typing
  Guided.check(j);
};

/* ---------- 2. Actions menu ---------- */
function closeActions(){ document.querySelectorAll('.njmenu,.njscrim').forEach(e=>e.remove()); const b = $('#njAct'); if(b) b.setAttribute('aria-expanded','false'); document.removeEventListener('keydown', escKey, true); document.removeEventListener('click', outside, true); }
function escKey(e){ if(e.key==='Escape'){ e.stopPropagation(); closeActions(); } }
function outside(e){ const m = $('.njmenu'); if(m && !m.contains(e.target)) closeActions(); }
function openActions(j, btn){
  if($('.njmenu')) return closeActions();
  const ed = canEdit(), awarded = j.bidStatus==='Awarded', n = jnum(j), top = !isChild(j), F = folderJob(j);
  const it = (a, ic, t, sub='', cls='') => `<button type="button" role="menuitem" class="njmi ${cls}" data-act="${a}"><span class="ic">${ic}</span><span><b>${t}</b>${sub?`<small>${sub}</small>`:''}</span></button>`;
  let h = `<div class="hd"><div class="id">${n?'Job '+esc(n):esc(j.sv||'No SV # yet')}</div><small>${esc(j.name)}${n&&j.sv?' · was '+esc(j.sv):''}</small></div><div class="grp">Job number</div>`;
  if(ed && !n && awarded) h += it('set','#','Change to job number…','Job # becomes the main ID. SV # stays searchable.','pri');
  if(ed && !n && !awarded && top) h += it('award','✓','Mark as Awarded','Then enter the job number');
  if(ed && n) h += it('set','✎','Edit job number…');
  if(n) h += it('copyjob','⧉','Copy job number');
  if(j.sv) h += it('copysv','⧉','Copy SV number');
  if(ed && n) h += it('clear','↩','Go back to SV number','Removes the job number','danger');
  if(window.JobLink) h += `<div class="sep"></div><div class="grp">Share</div>` + it('sendlink','🔗','Send a link to this job','Text or email it. It opens this job after sign-in.') + it('copylink','⧉','Copy job link');
  if(ed){
    h += `<div class="sep"></div><div class="grp">Make</div>`;
    if(F.bidStatus==='Awarded') h += it('newco','＋','New change order', isChild(j) ? 'On '+esc(F.name) : 'Priced as its own linked bid');
    if(window.Walk) h += it('walk','✓','Site walkthrough', esc(Walk.sum(j)));
    h += it('letter','✉','Quote letter','Word + PDF, saved to Files');
    h += it('rfi','?','RFI (request for information)', (j.rfis||[]).length ? (j.rfis.length+' on this job · new one or the log') : 'Company RFI form, Word + PDF, saved to Files');
    if(window.FR) h += it('foreman','▦',"Foreman's report", esc(FR.sum(j)));
    h += it('recap','⬇','Import a recap (.xlsx)','Fills the bid builder, copy saved to Files');
    if(awarded) h += it('forms','▤','Warehouse forms','Truck Trip, Tool Request, Shop Stock from a tool list');
    h += `<div class="sep"></div><div class="grp">Job</div>`;
    if(top && awarded) h += F.completedDate ? it('reopen','↺','Reopen job','Completed '+fdate(F.completedDate)) : it('complete','✓','Mark job completed','Removes quote PDFs online. PC files stay.');
    if(isChild(j)) h += it('detach','↩','Make this its own job again');
    else if(!childrenOf(j.id).length) h += it('makeco','↪','Add as change order to another job');
    h += it('delete','🗑','Delete this job','Goes to Recently deleted','danger');
  }
  if(!ed && window.Walk) h += `<div class="sep"></div><div class="grp">Field</div>` + it('walk','✓','Site walkthrough', esc(Walk.sum(j))) + (window.FR && (j.foremanReports||[]).length ? it('foreman','▦',"Foreman's reports", esc(FR.sum(j))) : '');
  if(window.PrintAll && QuotePdfs.avail() && ((j.quotePdfs||[]).length || docsOf(j).length)) h += `<div class="sep"></div><div class="grp">Files</div>` + it('printall','⎙','Print all files','One PDF with a cover list, or a zip of the originals');
  if(F.bidStatus==='Awarded' && window.PM) h += `<div class="sep"></div><div class="grp">Project Manager</div>` + it('pm','☰','Project manager logs','Change orders, submittals, RFIs, inspections, meetings');
  const m = document.createElement('div'); m.className = 'njmenu'; m.setAttribute('role','menu'); m.innerHTML = h;
  const phone = innerWidth<=640;
  if(phone){ const s = document.createElement('div'); s.className = 'njscrim'; document.body.appendChild(s); }
  document.body.appendChild(m);
  if(!phone){ const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.right - 330, innerWidth - 338)) + 'px'; m.style.top = (r.bottom + 6) + 'px'; }
  btn.setAttribute('aria-expanded','true');
  setTimeout(()=>{ document.addEventListener('click', outside, true); document.addEventListener('keydown', escKey, true); const f = m.querySelector('.njmi'); if(f) f.focus({preventScroll:true}); }, 0);
  const copy = async v=>{ try{ await navigator.clipboard.writeText(v); toast(v+' copied'); }catch(_){ toast(v); } };
  m.querySelectorAll('[data-act]').forEach(b=>b.onclick = async ev=>{
    ev.stopPropagation(); closeActions();
    const a = b.dataset.act;
    if(a==='copyjob') return copy(n);
    if(a==='copysv') return copy(j.sv);
    if(a==='sendlink') return JobLink.send(j);
    if(a==='copylink') return JobLink.copy(j);
    if(a==='award') return setStatus(j.id,'Awarded');
    if(a==='set') return askJobNo(j);
    if(a==='clear'){
      if(!await askSure('Go back to the SV number?', `Job ${n} is taken off ${j.name}. It shows as ${j.sv||'its SV #'} again. Nothing else on the job changes.`, 'Remove job #')) return;
      j.jobNo = ''; j.jobNoAt = ''; Store.save(); render(); renderDrawer(); return toast(`Back to ${j.sv||'SV #'}`);
    }
    if(a==='newco') return newChangeOrder(F.id);
    if(a==='walk') return Walk.open(j.id);
    if(a==='letter') return openLetter(j);
    if(a==='rfi') return openRfi(j);
    if(a==='foreman') return openForemanReport(j);
    if(a==='recap') return importRecap(j);
    if(a==='forms') return ToolForms.fromMenu(j);
    if(a==='complete') return completeJob(j);
    if(a==='reopen') return reopenJob(j);
    if(a==='detach'){ const x = $('#dDetach'); return x && x.click(); }
    if(a==='makeco') return pickParent(j);
    if(a==='delete'){ const x = $('#dDelete'); return x && x.click(); }
    if(a==='pm') return PM.show(F.id);
    if(a==='printall') return PrintAll.open(j);
  });
}

/* ---------- 3. Guided New bid ---------- */
const LAB = ['Details','Recap','Review','Quote letter'];
const stepsHTML = (cur, done) => `<ol class="njsteps">${LAB.map((l,i)=>`<li class="${i<done||i<cur?'done':i===cur?'cur':''}"><div class="bar"></div><div class="lb"><span class="nb">${i<done||i<cur?'✓':i+1}</span><span class="tx">${l}</span></div></li>`).join('')}</ol>
  <div class="njstepm">Step <b>${cur+1} of 4</b> · ${LAB[cur]}</div>`;
const Guided = NJ.Guided = {
  st:null, obs:null, poll:null,
  open(){
    this.st = {step:0, job:null};
    $('#newCOBox').innerHTML = '';
    const B = $('#newBox'); B.classList.add('njflow');
    B.innerHTML = `<div class="fh"><h3>New bid</h3>${stepsHTML(0,0)}</div>
      <div class="fb">
        <div class="form">
          <div class="f"><label>Job name</label><input id="nName" placeholder="e.g. VA HOSPITAL RESTROOMS"></div>
          <div class="f"><label>SV number</label><input id="nSv" placeholder="SV26-____"></div>
          <div class="f"><label>Job location</label><input id="nLoc" placeholder="City, State"></div>
          <div class="f"><label>Priority</label><select id="nPri">${opts(['Low','Normal','High'],'Normal')}</select></div>
          <div class="f"><label>Customer</label><input id="nCust" list="custList" autocomplete="off" placeholder="Who the bid is for"></div>
          <div class="f"><label>Bid due</label><input id="nDue" type="date"></div>
        </div>
        <details class="svreq" id="svReq"><summary>✉ Need an SV #? Email a request</summary>
          <div class="form">
            <div class="f"><label>Send to (name)</label><input id="svTo" placeholder="e.g. Sarah"></div>
            <div class="f"><label>Their email (optional)</label><input id="svToEmail" type="email" placeholder="name@actioncontractors.com"></div>
            <div class="f wide"><label>Short description of the job</label><textarea id="svDesc" rows="2" placeholder="e.g. Replace restroom fixtures and add 2 floor drains"></textarea></div>
            <div class="f wide"><label>Your name</label><input id="svFrom" placeholder="Your name"></div>
          </div>
          <div class="svprev" id="svPrev"></div>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn" id="svCopy">Copy email</button><button class="btn primary" id="svMail">Open in Outlook</button></div>
        </details>
      </div>
      <div class="ff"><button class="btn" id="njCancel">Cancel</button><span class="njerr" id="njErr"></span><span class="sp"></span><button class="btn primary" id="njNext">Create bid &amp; next →</button></div>`;
    $('#newBid').classList.add('open'); setTimeout(()=>{ if($('#nName')) $('#nName').focus(); }, 50);
    svRequestWire('newBox'); FollowUp.datalist();
    $('#njCancel').onclick = ()=>this.close();
    $('#newBid').onclick = e=>{ if(e.target.id==='newBid') this.close(); };
    $('#njNext').onclick = ev=>{ ev.stopPropagation();
      const name = $('#nName').value.trim(), err = $('#njErr');
      if(!name){ err.textContent = 'Type the job name.'; $('#nName').focus(); return; }
      const j = normalizeJob({id:'job-'+Date.now(), sv:$('#nSv').value.trim(), name, priority:$('#nPri').value, estStatus:'In Progress', startDate:today(), bidStatus:'Estimating', federal: false,
        recapLocation:($('#nLoc').value||'').trim(), recapDesc:($('#svDesc').value||'').trim()});
      const cust = ($('#nCust').value||'').trim(), due = $('#nDue').value||'';
      if(cust) j.customer = cust; if(due) j.bidDue = due;
      Store.jobs.unshift(j); Store.save(); filter = 'Active'; bidTab = 'bq'; render(); openJob(j.id);
      if(window.DriveJobs) DriveJobs.newJob(j);               // v1.18: its folder in Google Drive, when that is set up
      this.recapStep(j);
    };
  },
  close(){ $('#newBid').classList.remove('open'); $('#newBox').classList.remove('njflow'); },
  resume(j){ const n = stage(j); if(n<3) this.recapStep(j); else this.letterStep(j); },
  recapStep(j){
    this.st = {step:1, job:j.id};
    const B0 = $('#newBox'), B = B0.cloneNode(false); B0.replaceWith(B); B.classList.add('njflow'); // drops the SV-request listeners from step 1
    B.innerHTML = `<div class="fh"><h3>${esc(j.name)}</h3>${stepsHTML(1,1)}</div>
      <div class="fb"><div class="njdrop" id="njDrop">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/></svg>
        <div class="big">Drop the recap .xlsx here</div><div class="note">The app reads Install Recap 1 and the material list. Your recap file is not changed.</div>
        <div class="row"><label class="btn primary">Choose recap file<input type="file" accept=".xlsx,.xlsm" id="njRFile" hidden></label></div></div>
        <div class="note" style="margin-top:12px">No recap yet? Press <b>Skip for now</b> and build the bid by hand. The job keeps a <b>Continue</b> button so you can come back to this step.</div></div>
      <div class="ff"><span class="njerr" id="njErr"></span><span class="sp"></span><button class="btn" id="njSkip">Skip for now</button></div>`;
    $('#newBid').classList.add('open');
    $('#newBid').onclick = e=>{ if(e.target.id==='newBid') this.close(); };
    $('#njSkip').onclick = ()=>this.close();
    const go = async f=>{
      if(!f) return; if(!/\.xls[xm]$/i.test(f.name)){ $('#njErr').textContent = 'Pick the recap .xlsx file.'; return; }
      $('#njErr').textContent = 'Reading ' + f.name + '…';
      try{ const R = await riRead(await f.arrayBuffer()), P = riParse(R, f, j); P.src = f; this.close(); this.reviewStep(j, P); }
      catch(e){ $('#njErr').textContent = 'Could not read that recap: ' + (e.message||e); }
    };
    $('#njRFile').onchange = e=>go(e.target.files[0]);
    const dz = $('#njDrop');
    dz.ondragover = e=>{ e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = ()=>dz.classList.remove('over');
    dz.ondrop = e=>{ e.preventDefault(); dz.classList.remove('over'); go(e.dataTransfer.files[0]); };
  },
  // the real recap check screen, with the step bar on top
  reviewStep(j, P){
    this.st = {step:2, job:j.id, imports:(j.recapImports||[]).length};
    riReview(j, P); this.header(2);
  },
  letterStep(j){
    this.st = {step:3, job:j.id, made:(j.letter&&j.letter.made&&j.letter.made.at)||''};
    Promise.resolve(openLetter(j)).then(()=>this.header(3));
  },
  // keeps the step bar at the top of the shared #pickBox window while it redraws
  header(step){
    this.stopWatch();
    const box = $('#pickBox'), add = ()=>{ if(!this.st || this.st.step!==step || !$('#pick').classList.contains('open')) return this.stopWatch();
      if(!box.querySelector('.njpickhd')) box.insertAdjacentHTML('afterbegin', `<div class="njpickhd">${stepsHTML(step,step)}</div>`); };
    add(); this.obs = new MutationObserver(add); this.obs.observe(box, {childList:true});
    this.poll = setInterval(()=>{
      const j = Store.get(this.st && this.st.job);
      if(!j || !$('#pick').classList.contains('open')){ if(this.st && this.st.step===3 && j && j.letter && j.letter.made && j.letter.made.at!==this.st.made) this.finish(j); else if(!(this.st && this.st.step===2 && j && (j.recapImports||[]).length>this.st.imports)) { this.stopWatch(); this.st = null; } return; }
      if(this.st.step===3 && j.letter && j.letter.made && j.letter.made.at!==this.st.made) this.finish(j);
    }, 600);
  },
  stopWatch(){ if(this.obs){ this.obs.disconnect(); this.obs = null; } if(this.poll){ clearInterval(this.poll); this.poll = null; } },
  // called from renderDrawer: a finished recap import moves on to the quote letter
  check(j){
    const s = this.st; if(!s || s.job!==j.id) return;
    if(s.step===2 && (j.recapImports||[]).length > s.imports){ this.stopWatch(); this.st = null; setTimeout(()=>this.letterStep(j), 350); }
  },
  finish(j){ this.stopWatch(); this.st = null; toast(`${j.name}: quote letter made. Bid steps done.`); if(openId===j.id) renderDrawer(); }
};

// New bid (side menu, top bar and phone tab bar all click #btnNew)
const btnNew = $('#btnNew'), oldNew = btnNew.onclick;
btnNew.onclick = function(e){ if(NJ.on()) return Guided.open(); $('#newBox').classList.remove('njflow'); return oldNew.call(this, e); };

// redraw once the sign-in is known
if(typeof Cloud!=='undefined' && Cloud.header){
  const h = Cloud.header;
  Cloud.header = function(){ const r = h.apply(this, arguments); root.classList.toggle('njon', NJ.on()); if(openId) renderDrawer(); return r; };
}
})();
