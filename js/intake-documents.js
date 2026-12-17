/* ==========================================================================
   INTAKE  (supplier PDFs -> job folder + Material Orders + Material on Job)
   Claude reads each PDF in _Intake and writes _system\intake-log.json:
     {entries:[{file, size, supplier, docType, docNo, relatesTo, docDate,
       summary, total, jobRef:{sv, name, confidence, reason}, items:[{pn, desc,
       qty, unit, unitPrice, ext}]}]}
   The dashboard then files every PDF whose job is Awarded.
   ========================================================================== */
const ITEM_STATUS = ['Needed','Quoted','Ordered','Shipped','Partial','Delivered','Returned'];
const RANK = {Needed:0.5, Quoted:1, Ordered:2, Shipped:3, Partial:3.5, Delivered:4, Returned:5};
const normKey = s => String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const isMaterialDoc = e => +e.total>0 || (e.items||[]).length>0;
const docStatus = t => /pack|deliver|ticket|receiv/i.test(t) ? 'Delivered' : /ship/i.test(t) ? 'Shipped' : /order|po\b|purchase|ack|confirm|invoice/i.test(t) ? 'Ordered' : 'Quoted';
const Intake = {
  log: {entries:[]}, rows: [], busy: false,
  entryFor(f){ return (this.log.entries||[]).filter(e=>e.file===f.name && (!e.size || !f.size || +e.size===+f.size)).at(-1); },
  matchJob(e){
    const r = e.jobRef||{};
    const ok = [e.docNo, e.relatesTo].filter(Boolean).map(normKey);
    if(ok.length){ const mv = Store.jobs.find(j=>j.materials.some(m=>m.moves && m.moves.length && ok.includes(normKey(m.quote)))); if(mv) return mv; }
    if(r.id && Store.get(r.id)) return Store.get(r.id);
    for(const ref of [r.jobNo, r.sv]){ if(!ref) continue; const j = Store.jobs.find(j=>normKey(j.sv)===normKey(ref)) || Store.jobs.find(j=>sameJobRef(j, ref)); if(j) return j; }
    if(r.name){ const j = Store.jobs.find(j=>normKey(j.name)===normKey(r.name)); if(j) return j; }
    const keys = [e.docNo, e.relatesTo].filter(Boolean).map(normKey);
    if(keys.length){ const j = Store.jobs.find(j=>j.materials.some(m=>keys.includes(normKey(m.quote)))); if(j) return j; }
    return null;
  },
  classify(f){
    const e = this.entryFor(f), pick = Store.intake.assign[f.name];
    const job = pick ? Store.get(pick) : (e ? this.matchJob(e) : null);
    let status;
    if(pick==='__undo') return {name:f.name, size:f.size, entry:e, job:null, status:'nomatch', picked:false};
    if(pick==='__skip' || (!pick && e && e.ignore)) return {name:f.name, size:f.size, entry:e, job:null, status:'ignored', picked:true};
    if(!e) status = 'unread';
    else if(!job) status = 'nomatch';
    else if(!pick && (e.jobRef||{}).confidence==='low') status = 'confirm';
    else if(job.bidStatus!=='Awarded') status = 'waiting';
    else status = 'ready';
    return {name:f.name, size:f.size, entry:e, job, status, picked:!!pick};
  },
  async scan(){
    const d = await FileLayer.dir([FileLayer.INTAKE]), files = [];
    for await (const [name,h] of d.entries()) if(h.kind==='file' && /\.pdf$/i.test(name)){ const f = await h.getFile(); files.push({name, size:f.size}); }
    this.log = await FileLayer.readJSON([FileLayer.SYS,'intake-log.json']) || {entries:[]};
    this.rows = files.map(f=>this.classify(f)).sort((a,b)=>a.name.localeCompare(b.name));
  },
  async sync(){
    if(!FileLayer.connected || this.busy) return;
    this.busy = true; let n = 0;
    try{
      await importJobs().catch(e=>console.warn('import failed', e));
      await importQuotes().catch(e=>console.warn('quote import failed', e));
      await purgeCleared().catch(e=>console.warn('purge failed', e));
      await this.scan();
      for(const r of this.rows.filter(r=>r.status==='ready')){
        try{ await this.fileOne(r); n++; }catch(e){ console.warn('file failed', r.name, e); toast(`Could not file ${r.name}: ${e.message||e}`); }
      }
      if(n){ Store.save(); render(); if(openId) renderDrawer(); const h = Store.intake.filed.slice(0,n).filter(f=>f.held).length;
        toast(`Filed ${n} PDF${n>1?'s':''} to job folders` + (h ? `. ${h} quote${h>1?'s':''} waiting for you to pick in the job's Files` : '')); }
      await this.scan();
      await FileLayer.writeIndex().catch(()=>{});
    }finally{ this.busy = false; renderIntakeBtn(); if($('#intake').classList.contains('open')) renderIntake(); }
  },
  /* Copy into <job>\04 Material Quotes & POs, check the copy, then remove it from _Intake. */
  async fileOne(r){
    const j = r.job, e = r.entry;
    await FileLayer.ensureJobFolder(j);
    if(!j.folder || j.folder.status!=='created') throw new Error('job folder could not be created');
    const src = await FileLayer.dir([FileLayer.INTAKE]);
    const file = await (await src.getFileHandle(r.name)).getFile();
    const sub = FileLayer.subfolders.includes(e.fileTo) ? e.fileTo : FileLayer.MAT_SUB;
    const dst = await FileLayer.dir([FileLayer.folderName(j), sub]);
    let saveAs = r.name, i = 2;
    while(await FileLayer.exists(dst, saveAs)) saveAs = r.name.replace(/(\.pdf)$/i, ` (${i++})$1`);
    const w = await (await dst.getFileHandle(saveAs, {create:true})).createWritable(); await w.write(file); await w.close();
    const copy = await (await dst.getFileHandle(saveAs)).getFile();
    if(copy.size !== file.size) throw new Error('copy did not match, left in _Intake');
    await src.removeEntry(r.name);
    try{ // the sender/subject note saved by Get Email PDFs travels with its PDF
      const note = await (await src.getFileHandle(r.name + '.email.txt')).getFile();
      const nw = await (await dst.getFileHandle(saveAs + '.email.txt', {create:true})).createWritable(); await nw.write(note); await nw.close();
      await src.removeEntry(r.name + '.email.txt');
    }catch(_){}
    const snap = {materials: structuredClone(j.materials), materialItems: structuredClone(j.materialItems||[])};
    // v0.85: a supplier QUOTE is only saved with the job; the person picks which quote goes in (QuotePick).
    // Order acks, shipping notices and packing slips still update the job on their own.
    const hold = sub===FileLayer.MAT_SUB && QuotePick.isQuote(e);
    if(!hold){ applyDocToJob(j, e, saveAs); QuotePick.ordered(j, e); }
    let cloudId = '';
    if(sub===FileLayer.MAT_SUB && QuotePdfs.avail() && !folderJob(j).completedDate){   // online copy for the Material Quotes tab
      try{ cloudId = (await QuotePdfs.upload(j, copy, {name:saveAs, supplier:e.supplier, docNo:e.docNo, docType:e.docType, total:e.total, from:'intake'})).id; }
      catch(err){ toast(`${saveAs} is filed on this PC, but the online copy failed: ${QuotePdfs.why(err)}`); }
    }
    if(hold) QuotePick.hold(j, e, saveAs, cloudId);
    delete Store.intake.assign[r.name];
    Store.intake.filed.forEach(f=>delete f.undo);      // only the latest filing can be undone
    Store.intake.filed.unshift({file:r.name, savedAs:saveAs, sub, jobId:j.id, sv:j.sv, job:j.name, folder:FileLayer.folderName(j), at:new Date().toISOString(), docNo:e.docNo||'', supplier:e.supplier||'', docType:e.docType||'', cloudId, held:hold, undo:snap});
    Store.intake.filed = Store.intake.filed.slice(0,500);
    Store.save();
    await writeMaterialList(j);
    await FileLayer.writeFile([FileLayer.SYS,'filed-log.json'], JSON.stringify(Store.intake.filed, null, 2));
  }
};

/* ---------------- Documents (v0.42) ----------------
   One card per job:
   - Saved copies (Firebase Storage, docs/{ws}/{job}/{id}.{ext}): the quote / proposal
     letter (Word) people upload, and a copy of every recap imported into the bid builder.
     Anyone signed in can download them; only editors add or delete.
     j.docFiles = [{id, path, url, name, size, kind:'letter'|'recap'|'file', at, by, from}]
   - In your Documents folder: read-only links to the recap workbooks Claude found in the
     user's Documents job folders (j.recaps = [{label,file,folder,path,total,date,note}]).
   The app never opens the user's original files for writing. */
const DOC_TYPES = {docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc:'application/msword',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm:'application/vnd.ms-excel.sheet.macroEnabled.12', pdf:'application/pdf'};
const JobDocs = {
  MAX: 25*1024*1024,
  avail(){ return QuotePdfs.avail(); },
  ext: n => ((String(n).match(/\.([a-z0-9]+)$/i)||[])[1]||'').toLowerCase(),
  kindOf(n){ const x = this.ext(n); return x==='xlsx'||x==='xlsm' ? 'recap' : x==='docx'||x==='doc' ? 'letter' : 'file'; },
  has(j, name, size){ return docsOf(j).some(e=>(e.name===name || e.origName===name) && (!size || !e.size || +e.size===+size)); },
  async upload(j, file, kind, from){
    const name = file.name || 'document', x = this.ext(name);
    if(!DOC_TYPES[x]) throw new Error(`${name} is not a Word, Excel or PDF file`);
    if(file.size > this.MAX) throw new Error(`${name} is over 25 MB`);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2,7);
    const path = `docs/${QuotePdfs.key(CLOUD_CONFIG.workspace||'main')}/${QuotePdfs.key(j.id)}/${id}.${x}`;
    const ref = Cloud.storage.ref(path), ascii = name.replace(/[^\x20-\x7e]|"/g,'_');
    await ref.put(file, {contentType:DOC_TYPES[x], contentDisposition:`attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      customMetadata:{file:String(name).slice(0,200), job:String(j.sv||j.name||'').slice(0,100), kind}});
    let url = ''; try{ url = await ref.getDownloadURL(); }catch(_){}
    const e = {id, path, url, name, size:file.size, kind: kind || this.kindOf(name), at:new Date().toISOString(), by:Cloud.email||'', from:from||'upload'};
    (j.docFiles = j.docFiles||[]).push(e);
    return e;
  },
  /* called after a recap import; quiet unless it fails */
  async saveRecap(j, file){
    if(!this.avail() || !Cloud.canEdit() || this.has(j, file.name, file.size)) return;
    try{ await this.upload(j, file, 'recap', 'import'); changed(); toast('Recap copy saved to Documents'); }
    catch(err){ toast('Recap imported, but its copy was not saved to Documents: ' + this.why(err)); }
  },
  why(err){ return (err && err.code==='storage/unauthorized') ? "Firebase Storage rules need the Documents update (or your login can't add files)." : QuotePdfs.why(err); }
};
const DOC_LBL = {letter:'Quote letter', recap:'Recap', rfi:'RFI', foreman:"Foreman's report", file:'File'};
/* a job's saved files, plus any the Claude login added that an editor's app hasn't filed yet (v0.63) */
function docsOf(j){ const L = j.docFiles||[]; return (typeof Cloud!=='undefined' && Cloud.ready && Cloud.uploads.size) ? L.concat(Cloud.pendingFor(j)) : L; }
function docTag(name){ const x = JobDocs.ext(name); const c = x==='docx'||x==='doc' ? 'w' : x==='xlsx'||x==='xlsm' ? 'x' : x==='pdf' ? 'p' : '';
  return `<span class="dtag ${c}" aria-hidden="true">${esc((x||'file').toUpperCase().slice(0,4))}</span>`; }
function recapsCard(j){
  const on = JobDocs.avail();
  const L = docsOf(j).slice().sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const R = j.recaps||[];
  const saved = L.map(e=>{
    const sub = [DOC_LBL[e.kind]||'File', 'added '+fdate(String(e.at).slice(0,10))+(e.by?' by '+Cloud.nameOf(e.by):''), kb(e.size)].filter(Boolean);
    return `<div class="drow">${docTag(e.name)}<div class="dmain"><a href="${esc(e.url||'#')}" rel="noopener" data-dopen="${esc(e.id)}" title="Download a copy">${esc(e.name)}</a><div class="dsub">${sub.map(esc).join(' · ')}</div></div>
      <a class="btn sm dbtn" href="${esc(e.url||'#')}" rel="noopener" data-dopen="${esc(e.id)}" aria-label="Download ${esc(e.name)}">Download</a>
      <button class="btn ghost sm qedit dbtn" data-ddel="${esc(e.id)}" title="Delete the saved copy" aria-label="Delete the saved copy">✕</button></div>`;
  }).join('');
  const local = R.map(r=>{ const full = r.path || (r.folder + '\\' + r.file);
    const sub = [r.label||'Recap', r.date||'', r.total!=null ? money(r.total,2)+' w/ bond' : '', 'Documents\\'+r.folder].filter(Boolean);
    return `<div class="drow">${docTag(r.file)}<div class="dmain"><b>${esc(r.file)}</b><div class="dsub">${sub.map(esc).join(' · ')}</div>${r.note?`<div class="dsub">${esc(r.note)}</div>`:''}</div>
      <button class="btn sm dbtn" data-copypath="${esc(full)}" title="${esc(full)}">Copy path</button></div>`; }).join('');
  const body = on
    ? `<div class="dlist">${saved || `<div class="dempty">No saved copies yet. Upload the quote letter, and recaps you import into the bid builder land here on their own.</div>`}</div>
       <div class="qbar"><label class="btn qedit">⬆ Upload quote letter<input type="file" accept=".docx,.doc,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/pdf" multiple id="dFile" style="display:none"></label>
         <span class="note qedit">Word or PDF. Imported recaps are saved here automatically.</span></div>
       <div class="note qmsg" id="dMsg"></div>`
    : `<div class="note">Saved copies live online, so they show up in the online app: <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a>.</div>`;
  return `<div class="card doccard" id="docCard"><h4>Documents <span class="n" style="font-weight:400;color:var(--muted)">${L.length||''}</span></h4>
    ${body}
    ${R.length ? `<div class="dsec">In your Documents folder</div><div class="dlist">${local}</div>
    <div class="note" style="margin-top:6px">Read only. These are your original files; the app does not change them.</div>` : ''}</div>`;
}
const DocTab = {
  msg(t, err){ const m = $('#dMsg'); if(m){ m.textContent = t||''; m.classList.toggle('err', !!err); } },
  wire(j){
    const box = $('#docCard'); if(!box) return;
    box.querySelectorAll('[data-dopen]').forEach(a=>a.onclick = async ev=>{
      const e = docsOf(j).find(x=>x.id===a.dataset.dopen); if(!e || e.url) return;
      ev.preventDefault();
      try{ e.url = await Cloud.storage.ref(e.path).getDownloadURL(); location.href = e.url; }catch(err){ toast('Could not download it: '+JobDocs.why(err)); }
    });
    box.querySelectorAll('[data-ddel]').forEach(b=>b.onclick = async ()=>{
      const e = (j.docFiles||[]).find(x=>x.id===b.dataset.ddel); if(!e) return;
      if(!await askSure('Delete this saved copy?', `${e.name} will be removed from Documents for everyone. Your original file in Documents on the PC is not touched.`, 'Delete')) return;
      try{ await QuotePdfs.remove(e); j.docFiles = j.docFiles.filter(x=>x!==e); changed(); toast('Saved copy deleted'); }
      catch(err){ toast('Could not delete it: '+JobDocs.why(err)); }
    });
    const inp = $('#dFile');
    if(inp) inp.onchange = async ()=>{
      const fs = [...inp.files]; inp.value = ''; let n = 0; const bad = [];
      for(const [i,f] of fs.entries()){
        if(!DOC_TYPES[JobDocs.ext(f.name)]){ bad.push(`${f.name} is not a Word or PDF file`); continue; }
        if(JobDocs.has(j, f.name, f.size)){ bad.push(`${f.name} is already saved`); continue; }
        this.msg(`Uploading ${i+1} of ${fs.length}: ${f.name}…`);
        try{ await JobDocs.upload(j, f, JobDocs.kindOf(f.name)==='recap' ? 'recap' : 'letter', 'upload'); n++; }
        catch(err){ bad.push(`${f.name}: ${JobDocs.why(err)}`); }
      }
      if(n){ changed(); toast(`Saved ${n} file${n>1?'s':''} to Documents`); }
      this.msg(bad.join(' · '), bad.length>0);
    };
  }
};

/* _system\job-imports.json: jobs Claude built from a job's existing folder
   (proposal, takeoff, material list). Each import is applied once: a new job is
   added, or an existing job (same SV #) gets its empty fields and new items filled. */
async function importJobs(){
  const f = await FileLayer.readJSON([FileLayer.SYS,'job-imports.json']); if(!f || !Array.isArray(f.imports)) return;
  Store.intake.imported = Store.intake.imported || [];
  let n = 0;
  for(const imp of f.imports){
    if(!imp.importId || Store.intake.imported.includes(imp.importId)) continue;
    const src = imp.job || {};
    let j = src.sv ? (Store.jobs.find(x=>normKey(x.sv)===normKey(src.sv)) || Store.jobs.find(x=>sameJobRef(x, src.sv))) : null;
    if(!j && imp.onlyExisting){ Store.intake.imported.push(imp.importId); continue; }
    if(!j){ j = normalizeJob(Object.assign({id: src.sv || ('job-'+Date.now())}, structuredClone(src))); Store.jobs.unshift(j); }
    else {
      for(const [k,v] of Object.entries(src)){
        if(Array.isArray(v)) j[k] = (j[k]||[]).concat(structuredClone(v));
        else if(v!=='' && v!=null && (j[k]==='' || j[k]==null || j[k]===0)) j[k] = v;
      }
    }
    if(imp.set) for(const [k,v] of Object.entries(imp.set)) j[k] = structuredClone(v);
    if(imp.appendNote && !(j.notes||'').includes(imp.appendNote)) j.notes = ((j.notes||'').trim() ? j.notes.trim()+'\n' : '') + imp.appendNote;
    if(imp.recaps){ j.recaps = j.recaps||[]; for(const r of imp.recaps) if(!j.recaps.some(x=>x.folder===r.folder && x.file===r.file)) j.recaps.push(structuredClone(r)); }
    j.materialItems = j.materialItems || [];
    for(const it of imp.materialItems||[]){ if(!j.materialItems.some(x=>x.key===it.key)) j.materialItems.push(Object.assign({recv:0, notes:''}, it)); }
    await FileLayer.ensureJobFolder(j);
    await writeMaterialList(j).catch(()=>{});
    Store.intake.imported.push(imp.importId); n++;
  }
  if(n){ Store.save(); render(); if(openId) renderDrawer(); toast(`Added ${n} job${n>1?'s':''} from job folders`); }
}

/* Quote imports: Claude puts copies of existing quote PDFs in _system\Quote imports\ and lists
   them in _system\quote-imports.json ({imports:[{importId, file, jobId, sv, supplier, docNo, docType, total, source}]}).
   Each one is uploaded once to that job's Material Quotes (online copy). Files on the PC are only read. */
const QUOTE_IMPORTS = 'Quote imports';
async function importQuotes(){
  if(!QuotePdfs.avail()) return;
  const f = await FileLayer.readJSON([FileLayer.SYS,'quote-imports.json']); if(!f || !Array.isArray(f.imports)) return;
  Store.intake.quotesImported = Store.intake.quotesImported || [];
  const done = Store.intake.quotesImported, todo = f.imports.filter(i=>i.importId && !done.includes(i.importId));
  if(!todo.length) return;
  let dir; try{ dir = await FileLayer.dir([FileLayer.SYS, QUOTE_IMPORTS], false); }catch(_){ return; }
  let n = 0; const miss = [];
  for(const imp of todo){
    const j = (imp.jobId && Store.get(imp.jobId)) || (imp.sv ? (Store.jobs.find(x=>normKey(x.sv)===normKey(imp.sv)) || Store.jobs.find(x=>sameJobRef(x, imp.sv))) : null);
    if(!j){ miss.push(imp.file); continue; }                       // job not in the app (yet): try again next time
    let file; try{ file = await (await dir.getFileHandle(imp.file)).getFile(); }catch(_){ miss.push(imp.file); continue; }
    const name = imp.name || imp.file;
    if(!QuotePdfs.has(j, name, file.size)){
      try{ await QuotePdfs.upload(j, file, {name, supplier:imp.supplier, docNo:imp.docNo, docType:imp.docType, total:imp.total, from:'import'}); n++; }
      catch(err){ toast(`Could not add ${name}: ${QuotePdfs.why(err)}`); break; }
    }
    done.push(imp.importId);
    Store.save();
  }
  if(n){ render(); if(openId) renderDrawer(); toast(`Added ${n} quote PDF${n>1?'s':''} to Material Quotes`); }
  if(miss.length) console.warn('quote imports waiting:', miss);
}

/* Clear _Intake: moves every PDF in _Intake (and its .email.txt note) into
   _system\Cleared from Intake\<date time>. Nothing outside _Intake is touched.
   Each clear can be restored for 30 days, then that batch folder is deleted. */
const CLEARED = 'Cleared from Intake';
async function clearIntake(){
  const src = await FileLayer.dir([FileLayer.INTAKE]);
  const d = new Date(), pad = n=>String(n).padStart(2,'0');
  const batch = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const names = [];
  for await (const [name,h] of src.entries()) if(h.kind==='file' && (/\.pdf$/i.test(name) || /\.pdf\.email\.txt$/i.test(name))) names.push(name);
  if(!names.length) return 0;
  const dst = await FileLayer.dir([FileLayer.SYS, CLEARED, batch], true);
  for(const name of names){
    const file = await (await src.getFileHandle(name)).getFile();
    const w = await (await dst.getFileHandle(name, {create:true})).createWritable(); await w.write(file); await w.close();
    if((await (await dst.getFileHandle(name)).getFile()).size !== file.size) throw new Error('copy check failed for '+name);
    await src.removeEntry(name);
  }
  (Store.intake.cleared = Store.intake.cleared || []).unshift({batch, at: Date.now(), n: names.filter(n=>/\.pdf$/i.test(n)).length});
  Store.save();
  return names.filter(n=>/\.pdf$/i.test(n)).length;
}
async function restoreCleared(batch){
  const src = await FileLayer.dir([FileLayer.SYS, CLEARED, batch]), dst = await FileLayer.dir([FileLayer.INTAKE]);
  let n = 0;
  for await (const [name,h] of src.entries()){ if(h.kind!=='file') continue;
    let to = name, i = 2; while(await FileLayer.exists(dst, to)) to = name.replace(/(\.pdf)((\.email\.txt)?)$/i, ` (${i++})$1$2`);
    const file = await h.getFile(); const w = await (await dst.getFileHandle(to, {create:true})).createWritable(); await w.write(file); await w.close();
    if(/\.pdf$/i.test(name)) n++;
  }
  await (await FileLayer.dir([FileLayer.SYS, CLEARED])).removeEntry(batch, {recursive:true});
  Store.intake.cleared = (Store.intake.cleared||[]).filter(c=>c.batch!==batch); Store.save();
  return n;
}
async function purgeCleared(){
  const cut = Date.now() - Store.TRASH_DAYS*864e5, old = (Store.intake.cleared||[]).filter(c=>c.at < cut);
  if(!old.length) return;
  const root = await FileLayer.dir([FileLayer.SYS, CLEARED], true);
  for(const c of old){ try{ await root.removeEntry(c.batch, {recursive:true}); }catch(_){} }
  Store.intake.cleared = Store.intake.cleared.filter(c=>c.at >= cut); Store.save();
}

/* Undo the most recent filing: move the PDF (and its email note) back to _Intake,
   put the job's Material Orders and Material on Job back the way they were, and
   hold the PDF in _Intake until a job is picked again. */
async function undoLastFiling(){
  const f = Store.intake.filed[0]; if(!f) return;
  const j = Store.get(f.jobId);
  const sub = f.sub || FileLayer.MAT_SUB;
  const src = await FileLayer.dir([f.folder, sub]), dst = await FileLayer.dir([FileLayer.INTAKE]);
  const move = async (from, to) => {
    const file = await (await src.getFileHandle(from)).getFile();
    let name = to, i = 2; while(await FileLayer.exists(dst, name)) name = to.replace(/(\.[^.]+)$/, ` (${i++})$1`);
    const w = await (await dst.getFileHandle(name, {create:true})).createWritable(); await w.write(file); await w.close();
    await src.removeEntry(from); return name;
  };
  const back = await move(f.savedAs, f.file);
  try{ await move(f.savedAs + '.email.txt', back + '.email.txt'); }catch(_){}
  if(j && f.cloudId){
    const q = (j.quotePdfs||[]).find(x=>x.id===f.cloudId);
    if(q && QuotePdfs.avail()){ try{ await QuotePdfs.remove(q); j.quotePdfs = j.quotePdfs.filter(x=>x!==q); }catch(_){} }
  }
  if(j){
    if(f.held) j.quotePicks = (j.quotePicks||[]).filter(p=>p.savedAs!==f.savedAs);
    if(f.undo){ j.materials = f.undo.materials; j.materialItems = f.undo.materialItems; }
    else {   // filed before undo existed: take out what this PDF added
      j.materials = j.materials.filter(m=>{ if(!(m.files||[]).includes(f.savedAs)) return true; m.files = m.files.filter(x=>x!==f.savedAs); return !(m.auto && !m.files.length); });
      if(f.docNo) j.materialItems = (j.materialItems||[]).filter(r=>{ const d = String(r.doc).split(', ').filter(x=>x && x!==f.docNo); if(d.length===String(r.doc).split(', ').filter(Boolean).length) return true; r.doc = d.join(', '); return d.length>0; });
    }
    await writeMaterialList(j).catch(()=>{});
  }
  Store.intake.assign[back] = '__undo';
  Store.intake.filed.shift();
  Store.save();
  await FileLayer.writeFile([FileLayer.SYS,'filed-log.json'], JSON.stringify(Store.intake.filed, null, 2)).catch(()=>{});
  render(); if(openId) renderDrawer();
  toast(`Undone: ${back} is back in _Intake`);
  await Intake.sync();
}

/* Adds/updates the Material Orders row and merges line items into Material on Job. */
function applyDocToJob(j, e, savedAs){
  const st = docStatus(e.docType||''), keys = [e.docNo, e.relatesTo].filter(Boolean).map(normKey);
  const label = {Quoted:'QUOTED', Ordered:'BEING SENT TO JOB', Shipped:'BEING SENT TO JOB', Delivered:'SENT TO JOB'}[st];
  const mo = keys.length ? j.materials.find(m=>keys.includes(normKey(m.quote))) : null;
  if(mo){
    if(+e.total>0 && (st==='Ordered' || !+mo.cost)) mo.cost = +e.total;
    const was = mo.stage || (/^SENT/i.test(mo.notes||'') ? 'Delivered' : /SENT|ORDER/i.test(mo.notes||'') ? 'Ordered' : 'Quoted');
    if(RANK[st] >= RANK[was]){ mo.notes = label; mo.stage = st; } else mo.stage = was;
    mo.files = [...new Set([...(mo.files||[]), savedAs])];
  } else if(isMaterialDoc(e) && (+e.total>0 || st!=='Delivered')){
    j.materials.push({quote:e.docNo||'', date:e.docDate||today(), desc:e.summary||'', supplier:e.supplier||'', cost:+e.total||0, notes:label, stage:st, files:[savedAs], auto:true});
  }
  j.materialItems = j.materialItems || [];
  // the same part can show up on several lines of one PDF (different areas): add those up first
  const merged = new Map();
  for(const it of e.items||[]){
    const key = normKey(e.supplier) + '|' + (normKey(it.pn) || normKey(it.desc));
    const q = +it.qty||0, price = +it.unitPrice||0, ext = +it.ext || q*price, m = merged.get(key);
    if(m){ m.q += q; m.ext += ext; } else merged.set(key, {key, it, q, price, ext});
  }
  for(const {key, it, q, price, ext} of merged.values()){
    let row = j.materialItems.find(x=>x.key===key);
    if(!row){
      row = {key, pn:it.pn||'', desc:it.desc||'', qty:q, recv: st==='Delivered'?q:0, unit:it.unit||'', price, ext, supplier:e.supplier||'', doc:e.docNo||'', status:st, notes:''};
      j.materialItems.push(row); continue;
    }
    if(st==='Delivered'){ row.recv = (+row.recv||0) + q; row.status = row.recv >= row.qty ? 'Delivered' : 'Partial'; }
    else if(!String(row.doc).split(', ').map(normKey).some(d=>keys.includes(d) || d===normKey(e.docNo))){
      row.qty = (+row.qty||0) + q; row.ext = (+row.ext||0) + ext; if(price) row.price = price;   // a separate order for more of the same part
      if(RANK[st] > RANK[row.status]) row.status = st;
    }
    else {
      row.qty = Math.max(+row.qty||0, q); if(price) row.price = price; if(ext) row.ext = ext;
      if(RANK[st] > RANK[row.status]) row.status = st;
    }
    if(e.docNo && !String(row.doc).split(', ').includes(e.docNo)) row.doc = row.doc ? row.doc + ', ' + e.docNo : e.docNo;
    row.ext = Math.round((+row.ext||0)*100)/100;
  }
  // a packing slip that only covers part of an order marks the order PARTIAL DELIVERY
  const order = mo || j.materials.at(-1);
  if(st==='Delivered' && order && order.quote){
    const mine = j.materialItems.filter(r=>String(r.doc).split(', ').some(d=>normKey(d)===normKey(order.quote)));
    if(mine.length) order.notes = mine.every(r=>r.status==='Delivered') ? 'SENT TO JOB' : 'PARTIAL DELIVERY';
  }
}
/* ---------------- Quote picks (v0.85) ----------------
   Supplier QUOTES that come in through PDF intake are filed to the job folder and saved in Files,
   but they no longer go into Material Orders / Material on Job by themselves. The person picks
   which quote(s) go in the job ("Use in job"), and can take one back out.
   j.quotePicks = [{id, savedAs, cloudId, supplier, docNo, docType, docDate, relatesTo, summary, total,
     items, at, used:null|{at, by, d:{mat:[...], items:[...]}}, ordered:''}]
   used.d keeps only what the pick changed, so taking it out puts just those rows back. */
const QuotePick = {
  isQuote: e => docStatus(e.docType||'')==='Quoted' && isMaterialDoc(e),
  list: j => j.quotePicks || [],
  /* v0.86: quote PDFs already in Files before v0.85 (no pick saved yet) show in the list too.
     They count as "In job" when a Material Orders row already holds that PDF or quote #. */
  legacyIn(j, e){ const nm = [e.name, e.origName].filter(Boolean), k = normKey(e.docNo);
    return (j.materials||[]).some(m=>(m.files||[]).some(f=>nm.includes(f)) || (k && normKey(m.quote)===k)); },
  all(j){
    const L = this.list(j).slice(), have = new Set(L.map(p=>p.cloudId).filter(Boolean));
    for(const e of j.quotePdfs||[]){
      // quotes only: skip POs, acks, invoices, packing slips (by type, or by file name when no type was read)
      const t = String(e.docType||''), nm = String(e.name||'');
      if(have.has(e.id) || docStatus(t)!=='Quoted' || (t && !/quot|propos|estim|bid/i.test(t)) || /ack|invoice|packing|deliver|order|(^|[^a-z])po([^a-z]|$)/i.test(nm)) continue;
      L.push({id:'q:'+e.id, legacy:true, savedAs:e.origName||e.name, cloudId:e.id, supplier:e.supplier||'', docNo:e.docNo||'', docType:e.docType||'',
        docDate:'', total:+e.total||0, items:null, at:e.at||'', used: this.legacyIn(j, e) ? {legacy:true} : null, ordered:''});
    }
    return L;
  },
  waiting(j){ return j.bidStatus==='Awarded' ? this.all(j).filter(p=>!p.used && !p.ordered) : []; },
  label: p => [p.supplier, p.docNo ? '#'+p.docNo : ''].filter(Boolean).join(' ') || p.savedAs,
  hold(j, e, savedAs, cloudId){
    j.quotePicks = this.list(j).filter(p=>p.savedAs!==savedAs);
    j.quotePicks.push({id: Date.now().toString(36) + Math.random().toString(36).slice(2,6), savedAs, cloudId: cloudId||'',
      supplier:e.supplier||'', docNo:e.docNo||'', docType:e.docType||'', docDate:e.docDate||'', relatesTo:e.relatesTo||'',
      summary:e.summary||'', total:+e.total||0, items:structuredClone(e.items||[]), at:new Date().toISOString(), used:null, ordered:''});
  },
  /* an order ack / packing slip for a quote that is still waiting: it went in through the order, so don't offer it again */
  ordered(j, e){
    const keys = [e.relatesTo, e.docNo].filter(Boolean).map(normKey); if(!keys.length) return;
    for(const p of this.list(j)) if(!p.used && !p.ordered && p.docNo && keys.includes(normKey(p.docNo))) p.ordered = e.docNo || e.relatesTo;
  },
  byCloud(j, id){ return id ? this.all(j).find(p=>p.cloudId===id) : null; },
  /* turn a listed older quote into a saved pick; its line items come from the PC's intake log when there */
  async keep(j, id){
    let p = this.list(j).find(x=>x.id===id); if(p) return p;
    p = this.all(j).find(x=>x.id===id); if(!p) return null;
    const e = (j.quotePdfs||[]).find(q=>q.id===p.cloudId) || {};
    let items = [];
    try{
      const log = (Intake.log && (Intake.log.entries||[]).length) ? Intake.log : (FileLayer.connected ? await FileLayer.readJSON([FileLayer.SYS,'intake-log.json']) : null);
      const nm = [e.name, e.origName].filter(Boolean).map(x=>x.replace(/ \(\d+\)(\.pdf)$/i,'$1'));
      const hit = ((log && log.entries)||[]).filter(x=>nm.includes(x.file) || (p.docNo && normKey(x.docNo)===normKey(p.docNo) && normKey(x.supplier)===normKey(p.supplier))).at(-1);
      if(hit){ items = structuredClone(hit.items||[]); p.docDate = hit.docDate||''; p.relatesTo = hit.relatesTo||''; p.summary = hit.summary||''; if(!p.total) p.total = +hit.total||0; if(!p.docNo) p.docNo = hit.docNo||''; if(!p.supplier) p.supplier = hit.supplier||''; }
    }catch(_){}
    p = Object.assign({}, p, {id: Date.now().toString(36) + Math.random().toString(36).slice(2,6), items, legacy:undefined});
    (j.quotePicks = j.quotePicks||[]).push(p);
    return p;
  },
  async use(j, id){
    let p = this.all(j).find(x=>x.id===id); if(!p || p.used) return;
    const other = this.all(j).filter(x=>x!==p && x.used);
    if(other.length && !await askSure('Add this quote too?',
      `${other.map(x=>this.label(x)).join(', ')} ${other.length>1?'are':'is'} already in this job. ${this.label(p)} adds its items on top. To swap quotes, take the other one out first.`, 'Add it too')) return;
    p = await this.keep(j, id); if(!p) return;
    j.materials = j.materials || []; j.materialItems = j.materialItems || [];
    const mBefore = new Map(j.materials.map(m=>[m, structuredClone(m)])), iBefore = new Map(j.materialItems.map(r=>[r, structuredClone(r)]));
    applyDocToJob(j, p, p.savedAs);
    const F = ['quote','cost','notes','stage','files'], G = ['qty','recv','price','ext','status','doc'];
    const d = {mat:[], items:[]};
    j.materials.forEach(m=>{ const b = mBefore.get(m);
      if(!b) d.mat.push({add:true, files:m.files||[]});
      else if(F.some(k=>JSON.stringify(b[k])!==JSON.stringify(m[k]))) d.mat.push({quote:b.quote, prev:Object.fromEntries(F.map(k=>[k, b[k]]))}); });
    j.materialItems.forEach(r=>{ const b = iBefore.get(r);
      if(!b) d.items.push({key:r.key, add:true});
      else if(G.some(k=>JSON.stringify(b[k])!==JSON.stringify(r[k]))) d.items.push({key:r.key, prev:Object.fromEntries(G.map(k=>[k, b[k]]))}); });
    p.used = {at:new Date().toISOString(), by:(typeof Cloud!=='undefined' && Cloud.email)||'', d};
    changed(); writeMaterialList(j).catch(()=>{});
    undoToast(d.items.length ? `${this.label(p)} is in the job: ${d.items.length} line${d.items.length===1?'':'s'} on Material on job` : `${this.label(p)} is in Material orders (no line items were read from this PDF)`, ()=>this.takeOut(j, p.id, true));
  },
  async takeOut(j, id, quiet){
    let p = this.all(j).find(x=>x.id===id); if(!p || !p.used) return;
    if(!quiet && !await askSure('Take this quote out of the job?',
      `The Material order row and Material on job lines that ${this.label(p)} added come back out. The PDF stays in Files and you can use it again later.`, 'Take it out')) return;
    if(!p.used.d){   // put in before v0.85: take out what this PDF added (same as Undo for old filings)
      p = await this.keep(j, id); if(!p) return;
      const nm = p.savedAs, k = normKey(p.docNo);
      j.materials = (j.materials||[]).filter(m=>{ const mine = (m.files||[]).includes(nm) || (k && normKey(m.quote)===k); if(!mine) return true;
        m.files = (m.files||[]).filter(f=>f!==nm); return m.files.length>0; });
      if(p.docNo) j.materialItems = (j.materialItems||[]).filter(r=>{ const all = String(r.doc||'').split(', ').filter(Boolean), d = all.filter(x=>normKey(x)!==k);
        if(d.length===all.length) return true; r.doc = d.join(', '); return d.length>0; });
      p.used = null;
      changed(); writeMaterialList(j).catch(()=>{});
      return toast(`${this.label(p)} taken out of the job`);
    }
    const d = p.used.d || {mat:[], items:[]};
    for(const x of d.items){
      const i = (j.materialItems||[]).findIndex(r=>r.key===x.key); if(i<0) continue;
      if(x.add) j.materialItems.splice(i,1); else Object.assign(j.materialItems[i], x.prev);
    }
    for(const x of d.mat){
      if(x.add){ const i = (j.materials||[]).findIndex(m=>(m.files||[]).includes(p.savedAs) && m.auto); if(i>=0) j.materials.splice(i,1); }
      else { const m = (j.materials||[]).find(m=>normKey(m.quote)===normKey(x.quote) && (m.files||[]).includes(p.savedAs)); if(m) Object.assign(m, x.prev); }
    }
    p.used = null;
    changed(); writeMaterialList(j).catch(()=>{});
    toast(`${this.label(p)} taken out of the job`);
  },
  /* the "choose a quote" panel at the top of the Files card */
  panel(j){
    if(j.bidStatus!=='Awarded') return '';   // bids keep their quotes in Files only; picking opens up once awarded
    const L = this.all(j).sort((a,b)=>String(b.at).localeCompare(String(a.at))); if(!L.length) return '';
    const ed = !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit()), w = this.waiting(j).length;
    const row = p => {
      const n = (p.items||[]).length, f = (j.quotePdfs||[]).find(q=>q.id===p.cloudId), lines = p.items===null ? '' : n ? n+' line'+(n>1?'s':'') : 'no line items';
      const st = p.used ? `<span class="qpk-st in">In job</span>` : p.ordered ? `<span class="qpk-st in">Ordered · #${esc(p.ordered)}</span>` : `<span class="qpk-st">Not in job</span>`;
      const act = !ed ? '' : p.used ? `<button type="button" class="btn ghost sm" data-qpout="${esc(p.id)}">Take out</button>`
        : p.ordered ? '' : `<button type="button" class="btn primary sm" data-qpuse="${esc(p.id)}">Use in job</button>`;
      return `<div class="qpk-row${p.used?' on':''}">
        <div class="qpk-m"><div class="qpk-n">${esc(p.supplier||String(f ? f.name : p.savedAs||'Quote').replace(/\.pdf$/i,''))}${p.docNo?` <span class="qpk-no">#${esc(p.docNo)}</span>`:''}</div>
          <div class="qpk-s">${[p.docDate ? fdate(p.docDate) : (p.at ? fdate(String(p.at).slice(0,10)) : ''), lines, f ? `<a href="${esc(f.url||'#')}" target="_blank" rel="noopener" data-qopen="${esc(f.id)}">Open PDF</a>` : esc(p.savedAs)].filter(Boolean).join(' · ')}</div></div>
        <div class="qpk-t">${+p.total ? money(p.total,2) : '—'}</div>
        <div class="qpk-a">${st}${act}</div></div>`;
    };
    return `<section class="qpk" aria-label="Quotes to choose from">
      <div class="qpk-h"><b>${w ? `${w} quote${w>1?'s':''} to choose from` : 'Supplier quotes'}</b>
        <span>New quotes from email are saved here only. Pick which one goes in Material orders and Material on job, or take one back out.</span></div>
      ${L.map(row).join('')}</section>`;
  },
  wire(j){
    document.querySelectorAll('#docCard [data-qpuse]').forEach(b=>b.onclick = ()=>this.use(j, b.dataset.qpuse));
    document.querySelectorAll('#docCard [data-qpout]').forEach(b=>b.onclick = ()=>this.takeOut(j, b.dataset.qpout));
  }
};
const csvCell = v => { const s = String(v??''); return /[",\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; };
async function writeMaterialList(j){
  if(!FileLayer.connected || !j.folder || j.folder.status!=='created') return;
  const rows = [['Part #','Description','Qty','Received','Unit','Unit Price','Ext','Supplier','Doc #','Status','Notes']]
    .concat((j.materialItems||[]).map(r=>[r.pn,r.desc,r.qty,r.recv,r.unit,r.price,r.ext,r.supplier,r.doc,r.status,r.notes]));
  await FileLayer.writeFile([FileLayer.folderName(j), FileLayer.MAT_SUB, 'Material List.csv'], '﻿' + rows.map(r=>r.map(csvCell).join(',')).join('\r\n'));
}

/* ---------------- Intake window ---------------- */
const INTAKE_TXT = {
  unread:  ['','Waiting for Claude to read it'],
  nomatch: ['warn','No job found. Pick one'],
  confirm: ['co','Check the job, then confirm'],
  waiting: ['','Files when the job is Awarded'],
  ignored: ['','Ignored (stays in _Intake)'],
  ready:   ['ok','Filing now']
};
function renderIntakeBtn(){
  const n = Intake.rows.filter(r=>r.status==='nomatch'||r.status==='confirm').length;
  $('#btnIntake').innerHTML = `📥 PDF intake${Intake.rows.length?` <span class="ibadge ${n?'need':''}">${Intake.rows.length}</span>`:''}`;
}
function connectBlock(){
  const s = FileLayer.state;
  if(s==='on') return `<div class="iconn ok">✓ Connected to <code>${esc(FileLayer.root.name==='Action Projects'?'Documents\\Action Projects':FileLayer.root.name)}</code>. Drop supplier PDFs in <code>Action Projects\\_Intake</code>. <button class="btn sm" id="iChange">Change folder</button></div>`;
  if(s==='unsupported') return `<div class="iconn">PDF intake runs on your PC in <b>Chrome</b>, because it needs your <b>Documents\\Action Projects</b> folder. Phones and tablets can't reach that folder.</div>`;
  if(s==='needs-permission') return `<div class="iconn">The browser needs your OK again to use <code>Documents\\Action Projects</code>. <button class="btn primary sm" id="iConnect">Allow</button></div>`;
  return `<div class="iconn">Connect your <b>Documents\\Action Projects</b> folder once (Chrome and Edge won't allow Documents itself). Job folders and the <code>_Intake</code> drop folder live inside it. <button class="btn primary sm" id="iConnect">Connect Action Projects folder</button></div>`;
}
function renderIntake(){
  const jobOpts = sel => `<option value="">Pick a job…</option><option value="__skip" ${sel==='__skip'?'selected':''}>Not for a job – ignore</option>` + Store.jobs.filter(j=>!['Lost','No Bid'].includes(j.bidStatus)).map(j=>`<option value="${esc(j.id)}" ${sel===j.id?'selected':''}>${esc(jid(j)||'—')} · ${esc(j.name)} (${esc(j.bidStatus)})</option>`).join('');
  const rows = Intake.rows.map((r,i)=>{ const e = r.entry||{}, [cls,txt] = INTAKE_TXT[r.status];
    const why = r.picked ? 'You picked this job' : (e.jobRef&&e.jobRef.reason) || '';
    return `<tr><td><b>${esc(r.name)}</b>${e.summary?`<div class="note">${esc(e.summary)}</div>`:''}</td>
      <td>${esc(e.supplier||'')}${e.docNo?`<div class="note">${esc(e.docType||'Doc')} ${esc(e.docNo)}</div>`:''}</td>
      <td class="num">${e.total?money(e.total,2):''}${e.items?`<div class="note">${e.items.length} items</div>`:''}</td>
      <td>${r.status==='unread'?'<span class="note">—</span>':`<select class="inl" data-ijob="${i}" style="max-width:230px">${jobOpts(r.status==='ignored'?'__skip':r.job?r.job.id:'')}</select>${why?`<div class="note">${esc(why)}</div>`:''}`}</td>
      <td><span class="pill ${cls}">${txt}</span>${r.status==='confirm'?` <button class="btn sm" data-iok="${i}">Confirm</button>`:''}</td></tr>`; }).join('');
  const filed = Store.intake.filed.slice(0,8).map(f=>`<tr><td>${esc(f.savedAs)}</td><td>${esc(f.supplier)} ${esc(f.docNo)}</td><td>${esc(f.sv||'')} ${esc(f.job)}</td><td class="note">${fdate(f.at.slice(0,10))}</td></tr>`).join('');
  const last = FileLayer.connected && Store.intake.filed[0];
  $('#intakeBox').innerHTML = `<h3>PDF intake</h3>${connectBlock()}
    ${last?`<div class="iconn" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span>Last filed: <b>${esc(last.savedAs)}</b> → ${esc(last.sv||'')} ${esc(last.job)} <span class="note">(${new Date(last.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})})</span></span><button class="btn sm" id="iUndo">↶ Undo</button></div>`:''}
    ${FileLayer.connected?`<div class="tscroll" style="margin-top:12px"><table><thead><tr><th>PDF in _Intake</th><th>Supplier / doc</th><th class="num">Total</th><th>Job</th><th>Status</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5" class="note">The drop folder is empty.</td></tr>`}</tbody></table></div>
      ${askClaudeBlock()}
      <p class="note" style="margin:8px 0 0">New PDFs show “Waiting for Claude to read it” until Claude reads them. <b>Ask Claude to read</b> copies the request and opens your Claude project: paste it, send, and this window picks up the results on its own. PDFs for an awarded job move to that job's <b>04 Material Quotes &amp; POs</b> folder and fill Material Orders and Material on Job.</p>
      ${filed?`<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase;display:flex;justify-content:space-between;align-items:center">Recently filed</h4><div class="tscroll"><table><tbody>${filed}</tbody></table></div>`:''}`:''}
    ${FileLayer.connected && (Store.intake.cleared||[]).length?`<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Cleared from intake</h4>${Store.intake.cleared.map(c=>`<div class="note" style="display:flex;justify-content:space-between;align-items:center;padding:4px 0">${new Date(c.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}: ${c.n} PDF${c.n===1?'':'s'} · ${Store.daysLeft({deletedAt:c.at})} days left to restore <button class="btn sm" data-restore="${esc(c.batch)}">Restore</button></div>`).join('')}`:''}
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">${FileLayer.connected && Intake.rows.length?`<button class="btn danger" id="iClear" style="margin-right:auto">🗑 Clear intake (${Intake.rows.length} PDF${Intake.rows.length>1?'s':''})</button>`:''}${FileLayer.connected?`<button class="btn" id="iSync">↻ Check folder now</button>`:''}<button class="btn primary" id="iDone">Done</button></div>`;
  if($('#iConnect')) $('#iConnect').onclick = async ()=>{ if(await FileLayer.connect()){ toast('Action Projects folder connected'); await Intake.sync(); render(); renderIntake(); } };
  if($('#iChange')) $('#iChange').onclick = async ()=>{ if(await FileLayer.changeFolder()){ toast('Folder changed'); await Intake.sync(); render(); } renderIntake(); };
  if($('#iClear')) $('#iClear').onclick = async ()=>{
    const n = Intake.rows.length, waiting = Intake.rows.filter(r=>r.status==='waiting'||r.status==='confirm').length;
    if(!await askSure('Clear the intake folder?', `All ${n} PDF${n>1?'s':''} in _Intake (and their email notes) will be removed from _Intake.${waiting?` ${waiting} of them haven't been filed to a job yet.`:''} Job folders aren't touched. You can restore this clear for ${Store.TRASH_DAYS} days from the bottom of this window.`, 'Clear intake')) return;
    try{ const k = await clearIntake(); await Intake.scan(); renderIntakeBtn(); toast(`Cleared ${k} PDF${k===1?'':'s'} from _Intake`); }catch(e){ toast('Could not clear: '+(e.message||e)); }
    renderIntake(); };
  document.querySelectorAll('[data-restore]').forEach(b=>b.onclick = async ()=>{
    try{ const k = await restoreCleared(b.dataset.restore); toast(`Put ${k} PDF${k===1?'':'s'} back in _Intake`); await Intake.sync(); }catch(e){ toast('Could not restore: '+(e.message||e)); }
    renderIntakeBtn(); renderIntake(); });
  if($('#iUndo')) $('#iUndo').onclick = async ()=>{ const f = Store.intake.filed[0];
    if(!await askSure('Undo the last filing?', `${f.savedAs} goes back to the _Intake folder, and what it added to ${f.sv||''} ${f.job} (Material Orders and Material on Job) is taken back out. Then pick the right job for it.`, 'Undo')) return;
    try{ await undoLastFiling(); }catch(e){ toast('Could not undo: '+(e.message||e)); } renderIntake(); };
  if($('#iSync')) $('#iSync').onclick = ()=>Intake.sync();
  if($('#iAsk')) $('#iAsk').onclick = askClaudeToRead;
  $('#iDone').onclick = ()=>$('#intake').classList.remove('open');
  $('#intakeBox').querySelectorAll('[data-ijob]').forEach(s=>s.onchange=()=>{ const r = Intake.rows[+s.dataset.ijob]; if(s.value) Store.intake.assign[r.name]=s.value; else delete Store.intake.assign[r.name]; Store.save(); Intake.sync(); });
  $('#intakeBox').querySelectorAll('[data-iok]').forEach(b=>b.onclick=()=>{ const r = Intake.rows[+b.dataset.iok]; Store.intake.assign[r.name]=r.job.id; Store.save(); Intake.sync(); });
}
/* v0.44 Ask Claude to read: a web page can't start a Claude chat by itself, so the button
   copies the request and opens the Claude project in a new tab. While this window is open and
   PDFs are still waiting, it re-checks the folder every 30 s, so Claude's results show up here. */
const CLAUDE_PROJECT_URL = 'https://claude.ai/code/project/chan_01V1GRgiRFWY5CCELnFJfVj5';
const AskClaude = {
  askedAt(){ try{ return +localStorage.getItem('apClaudeAsked')||0; }catch(_){ return 0; } },
  mark(){ try{ localStorage.setItem('apClaudeAsked', String(Date.now())); }catch(_){} }
};
function askClaudeBlock(){
  const unread = Intake.rows.filter(r=>r.status==='unread');
  if(!unread.length) return '';
  const at = AskClaude.askedAt(), recent = at && Date.now()-at < 3*3600e3;
  const when = recent ? new Date(at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}) : '';
  return `<div class="iask"><span>${unread.length} PDF${unread.length>1?'s are':' is'} waiting for Claude.${recent?` You asked Claude at ${esc(when)}. This window checks for the results every 30 seconds.`:''}</span>
    <button class="btn primary sm" id="iAsk">✨ ${recent?'Ask Claude again':'Ask Claude to read'} (${unread.length})</button></div>`;
}
async function askClaudeToRead(){
  const unread = Intake.rows.filter(r=>r.status==='unread').map(r=>r.name);
  const msg = `Read my intake (${unread.length} new PDF${unread.length>1?'s':''} in _Intake: ${unread.join('; ')})`;
  window.open(CLAUDE_PROJECT_URL, '_blank', 'noopener');
  let copied = false;
  try{ await navigator.clipboard.writeText(msg); copied = true; }catch(_){}
  AskClaude.mark();
  toast(copied ? 'Request copied. Paste it in the Claude chat (Ctrl+V) and send.' : 'Type “Read my intake” in the Claude chat and send.');
  renderIntake();
}
setInterval(()=>{ if(FileLayer.connected && !Intake.busy && $('#intake').classList.contains('open') && Intake.rows.some(r=>r.status==='unread')) Intake.sync(); }, 30000);
$('#btnIntake').onclick = async ()=>{ $('#intake').classList.add('open'); renderIntake(); if(FileLayer.connected) Intake.sync(); };
$('#intake').onclick = e=>{ if(e.target.id==='intake') $('#intake').classList.remove('open'); };
