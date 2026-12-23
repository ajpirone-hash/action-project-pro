/* ==========================================================================
   v1.15 TIME SHEETS (job > Labor tab > Time sheet, awarded jobs)
   The job's weekly time sheet. Hours are typed here, one box per person per day (Monday to Sunday, "week ending" is the
   Sunday), and each box becomes normal Labor Hours lines on the job through Crew.setCell (js/crew-hours.js), so labor cost
   and Job financials pick them up. The same hours then fill the company's own Timesheet PDF. The customer can sign on the
   screen. The finished sheet is saved to the job's Files and sent from the person's own mail app, so the email comes from
   their own address.

   The blank form is NOT in the app's code (the repo is public). An editor uploads it once under Rates & settings >
   Time sheet form; it is kept in Firebase next to the other blanks (ws/<workspace>/files/timesheet-meta, timesheet-0..n)
   with a copy on each device. The addresses the sheets go to are kept in the settings (settings.tsTo), also not in the code.

   There is one set of hours: j.labor. A day's Straight Time lines go in the ST column and its Overtime lines in the TH
   column. A person typed straight into the Labor Hours list (not on the job's crew) shows here too, read only. Straight time, overtime (the TH column) and double time (DT) are each typed in their own row and saved as typed: the app splits nothing.

   On the job: j.timesheets = [{id, week (the Monday), phase, pm, foreman, acts[7], equip[{name, hrs[7]}],
     made {at, by} | null, signed {name, at} | null, sent {at, by, how} | null, file (Files id) | null, fp, sum {st, th, n, dt (only when there is double time)}}]
   A sheet that has been made (signed or sent) is never changed, and its boxes lock. To change hours, a new sheet is made and
   the earlier PDF stays in Files. Old jobs have no j.timesheets and open as before.
   ========================================================================== */
(function(){
const $1 = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const D = s => new Date(s + 'T00:00:00');
const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => add(s, -((D(s).getDay() + 6) % 7));
const r2 = v => Math.round((+v || 0) * 100) / 100;
const fh = v => r2(v).toLocaleString('en-US');
const md = s => D(s).toLocaleDateString('en-US', {month:'short', day:'numeric'});
const mdy = s => { const d = D(s); return `${pad(d.getMonth()+1)}/${pad(d.getDate())}/${String(d.getFullYear()).slice(2)}`; };
const DL = ['M','T','W','T','F','S','S'], DN = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], KN = {th:'Overtime', dt:'Double time'};
const same = (a, b) => String(a||'').trim().toLowerCase() === String(b||'').trim().toLowerCase();
/* a foreman's login can't write a job: what they type goes to the office as entries (js/foreman.js, js/timesheet-field.js) */
const fm = () => !!(window.Foreman && Foreman.on());
const canEdit = () => fm() || !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
const canSave = () => typeof JobDocs!=='undefined' && JobDocs.avail() && typeof Cloud!=='undefined' && Cloud.canEdit();
const me = () => (typeof Cloud!=='undefined' && Cloud.email) || '';
const uid = () => 'ts' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const latin = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa1-\xff]/g, '?').trim();

/* ---------------- the blank form ---------------- */
const TimeTpl = window.TimeTpl = {
  NEED: ['JOB NAME', 'WEEK ENDING', 'SHIFT  1 2 3Row1', 'XXXXRow1', 'CLRow2', 'STRow1', 'STRow1_8', 'THRow1', 'Total Hrs 1', 'CUSTOMER APPROVAL SIGNATURE'],
  cloud(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready ? Cloud.ws.collection('files') : null; },
  b64(buf){ const u8 = new Uint8Array(buf); let s = ''; for(let i=0;i<u8.length;i+=0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i+0x8000)); return btoa(s); },
  unb64(s){ const b = atob(s), u8 = new Uint8Array(b.length); for(let i=0;i<b.length;i++) u8[i] = b.charCodeAt(i); return u8.buffer; },
  async lib(){
    if(!window.PDFLib) await LetterPdf.loadScript('sdk/pdf-lib.min.js').catch(()=>LetterPdf.loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'));
    return window.PDFLib;
  },
  async get(){
    const local = await IDB.get('timesheetTemplate').catch(()=>null), col = this.cloud();
    if(!col) return local || null;
    const meta = await col.doc('timesheet-meta').get().catch(()=>null);
    if(!meta || !meta.exists) return local || null;
    const m = meta.data();
    if(local && local.at === m.at) return local;
    let s = ''; for(let i=0;i<m.parts;i++){ const d = await col.doc('timesheet-' + i).get(); s += d.data().b64; }
    const rec = {name:m.name, at:m.at, size:m.size, by:m.by||'', buf:this.unb64(s)};
    await IDB.set('timesheetTemplate', rec).catch(()=>{}); return rec;
  },
  /* the form must have the boxes the app fills, and must be blank */
  async check(buf){
    const L = await this.lib(); let pdf;
    try{ pdf = await L.PDFDocument.load(buf.slice(0)); }catch(_){ throw new Error('That file could not be read as a PDF.'); }
    const F = pdf.getForm().getFields(), names = new Set(F.map(f=>f.getName()));
    const miss = this.NEED.filter(n=>!names.has(n));
    if(miss.length) throw new Error(`This doesn't look like the Timesheet form: it has no "${miss[0]}" box.`);
    if(F.some(f=>f instanceof L.PDFTextField && (f.getText()||'').trim())) throw new Error('This copy has boxes filled in. Upload the blank one.');
  },
  async upload(file){
    const buf = await file.arrayBuffer(); await this.check(buf);
    const rec = {name:file.name, at:new Date().toISOString(), size:buf.byteLength, by:me(), buf};
    const col = this.cloud();
    if(col){
      const s = this.b64(buf), N = 700000, parts = Math.ceil(s.length / N);
      for(let i=0;i<parts;i++) await col.doc('timesheet-' + i).set({b64: s.slice(i*N, (i+1)*N)});
      await col.doc('timesheet-meta').set({name:rec.name, at:rec.at, size:rec.size, by:rec.by, parts});
    }
    await IDB.set('timesheetTemplate', rec); return rec;
  },
  to(){ return String(fm() ? this.fieldTo || '' : (Store.settings && Store.settings.tsTo) || '').split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean); },
  /* Foremen can't read the settings, so the office apps keep the addresses in ws/<workspace>/fieldmeta/timesheet as well. */
  meta(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready ? Cloud.ws.collection('fieldmeta').doc('timesheet') : null; },
  async pushTo(){
    const ref = this.meta(); if(!ref || fm() || !Cloud.canEditPM()) return;
    const json = JSON.stringify({to:String(Store.settings.tsTo||'')});
    try{ const d = await ref.get(); if(d.exists && d.data().json===json) return;
      if(!d.exists && !Store.settings.tsTo) return;
      await ref.set({json, v:1, by:me(), at:firebase.firestore.FieldValue.serverTimestamp()}); }
    catch(e){ console.warn('time sheet addresses for foremen:', e.code || e.message); }      // quiet: the older rules have no such place
  },
  async loadTo(){
    if(!fm()) return;
    try{ this.fieldTo = localStorage.getItem('tsFieldTo') || ''; }catch(_){}
    const ref = this.meta(); if(!ref) return;
    try{ const d = await ref.get(); if(d.exists){ this.fieldTo = String((JSON.parse(d.data().json)||{}).to || '').slice(0, 500); try{ localStorage.setItem('tsFieldTo', this.fieldTo); }catch(_){} } }catch(_){}
  },
  /* Rates & settings > Time sheet form */
  async box(){
    const el = $1('#tsBox'); if(!el) return;
    const t = await this.get().catch(()=>null); this.pushTo();
    el.innerHTML = `<div class="note">${t ? `✓ Using <b>${esc(t.name)}</b> (${Math.round(t.size/1024)} KB, uploaded ${new Date(t.at).toLocaleDateString()}). Each time sheet is a filled copy of it; this file itself is never changed.` : 'Upload the blank Timesheet PDF once. The app fills a copy of it for each job and week.'}</div>
      <div style="margin-top:6px"><button class="btn sm" id="tsUp">${t ? 'Upload a new version' : 'Upload blank time sheet'}</button><input type="file" id="tsFile" accept=".pdf,application/pdf" hidden></div>
      <div style="margin-top:12px"><label class="note" for="tsTo" style="display:block;margin-bottom:4px">Send time sheets to (email addresses, with a comma between them)</label>
        <input type="text" id="tsTo" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:100%" value="${esc(this.to().join(', '))}"></div>`;
    $1('#tsUp').onclick = ()=>$1('#tsFile').click();
    $1('#tsFile').onchange = async e=>{ const f = e.target.files[0]; e.target.value = ''; if(!f) return;
      try{ await this.upload(f); toast('Time sheet form saved'); this.box(); }catch(err){ toast(err.message || String(err)); } };
    $1('#tsTo').onchange = e=>{
      const L = e.target.value.split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean), bad = L.find(a=>!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a));
      if(bad){ toast(`"${bad}" does not look like an email address`); return; }
      Store.settings.tsTo = L.join(', '); Store.save(); this.pushTo(); e.target.value = L.join(', '); toast(L.length ? 'Time sheet addresses saved' : 'Time sheet addresses cleared');
    };
  }
};

/* ---------------- the week's numbers ---------------- */
const TS = window.TS = {
  el:null, jobId:null, mon:null, openRow:'', mem:{}, busy:false, pv:0, sendUp:false, padUp:false, strokes:[], tpl:undefined,
  PER: 18,
  /* short codes for the form's narrow CL box */
  CODES: {'project manager / supervision':'PM', 'general foreman':'GF', 'foreman':'FM', 'journeyman':'JM', 'helper':'HP'},
  code(cls){
    const c = String(cls||'').trim(), k = c.toLowerCase(); if(!c) return '';
    if(this.CODES[k]) return this.CODES[k];
    const yr = /^(\d)(?:st|nd|rd|th)?\s*(?:yr|year)\b.*appr/i.exec(c); if(yr) return 'A' + yr[1];
    if(/appr/i.test(c)) return 'AP';
    const w = c.split(/[^A-Za-z0-9]+/).filter(Boolean);
    return (w.length > 1 ? w[0][0] + w[1][0] : c.slice(0, 2)).toUpperCase();
  },
  today(){ return this._today || iso(new Date()); },
  monday, add,
  week(j, mon){
    const days = [0,1,2,3,4,5,6].map(i=>add(mon, i)), at = Object.fromEntries(days.map((d, i)=>[d, i])), by = new Map(); let noName = 0;
    (j.labor||[]).forEach(r=>{
      const i = at[r.date], h = +r.hours || 0; if(i===undefined || !(h > 0)) return;
      const name = String(r.employee||'').trim(); if(!name){ noName += h; return; }
      const k = name.toLowerCase();
      if(!by.has(k)) by.set(k, {name, st:[0,0,0,0,0,0,0], th:[0,0,0,0,0,0,0], dt:[0,0,0,0,0,0,0], cls:{}});
      const p = by.get(k); (r.timeType==='Overtime' ? p.th : r.timeType==='Double Time' ? p.dt : p.st)[i] += h; p.cls[r.cls||''] = (p.cls[r.cls||'']||0) + h;
    });
    const crew = ((j.crew && j.crew.members) || []), rank = n => { const i = crew.findIndex(m=>same(m.name, n)); return i < 0 ? 1e6 : i; };
    const people = [...by.values()].map(p=>{
      const m = crew.find(x=>same(x.name, p.name)), c = (typeof Contacts!=='undefined' && Contacts.find(p.name)) || {};
      const cls = Object.entries(p.cls).sort((a, b)=>b[1]-a[1])[0][0];
      const st = p.st.map(r2), th = p.th.map(r2), dt = p.dt.map(r2), sum = a => r2(a.reduce((x, y)=>x+y, 0));
      return {name:p.name, cls, emp:String((m && m.empId) || c.empId || ''), st, th, dt, sst:sum(st), sth:sum(th), sdt:sum(dt)};
    }).sort((a, b)=>rank(a.name)-rank(b.name) || a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));
    const st = r2(people.reduce((a, p)=>a+p.sst, 0)), th = r2(people.reduce((a, p)=>a+p.sth, 0)), dt = r2(people.reduce((a, p)=>a+p.sdt, 0));
    return {mon, end:days[6], days, people, st, th, dt, total:r2(st+th+dt), noName:r2(noName)};
  },
  /* who shows on the screen: the job's crew (so their hours can be typed), then anyone else with hours that week */
  rows(j, wk){
    const M = (j.crew && j.crew.members) || [], last = new Map(), out = [];
    M.forEach((m, i)=>last.set(String(m.name||'').trim().toLowerCase(), i));          // a name listed twice by an older version: the newer entry
    M.forEach((m, i)=>{ const k = String(m.name||'').trim().toLowerCase(); if(!k || last.get(k)!==i) return;
      const p = wk.people.find(p=>same(p.name, m.name)); if(!p && m.end && m.end < wk.mon) return;      // left the job before this week (older jobs)
      out.push({m, i, name:m.name, p}); });
    wk.people.forEach(p=>{ if(!last.has(p.name.toLowerCase())) out.push({m:null, i:-1, name:p.name, p}); });
    return out;
  },
  /* can this box be typed in: the person is on the crew and the day holds nothing but their own simple lines */
  open1(j, m, d){
    if(!m || typeof Crew==='undefined') return false;
    if(fm()){ const t = this.today(); if(d > t || d < add(t, -this.FM_DAYS)) return false; }
    const R = Crew.cellOf(j, m, d).R;
    return Crew.simple(R) && !(j.labor||[]).some(r=>r.date===d && same(r.employee, m.name) && !R.includes(r) && (+r.hours||0) > 0);
  },
  classes(j){ try{ return jobRates(j).list.map(r=>r.cls); }catch(_){ return []; } },
  fp(wk){ return wk.people.map(p=>[p.name.toLowerCase(), p.st.join(','), p.th.join(',')].concat(p.sdt ? [p.dt.join(',')] : []).join(':')).join('|'); },      // double time only when there is some, so sheets made before it stay unchanged
  otOpen: new Set(),       // people whose Overtime or Double time row was opened this visit (a row with hours in it always shows)
  FM_DAYS: 14,             // a foreman can type hours this many days back (the same as on the foreman page before)
  all(j){ const L = Array.isArray(j.timesheets) ? j.timesheets : []; return fm() ? L.concat(this.locals(j)) : L; },
  /* a foreman's sheet in progress stays on their phone until it is made, like the weekly report's draft */
  locals(j){ try{ const L = JSON.parse(localStorage.getItem('tsDraft:' + j.id) || '[]'); return Array.isArray(L) ? L.filter(r=>r && r.id && !r.made) : []; }catch(_){ return []; } },
  keepLocals(j, L){ try{ if(L.length) localStorage.setItem('tsDraft:' + j.id, JSON.stringify(L.slice(-8))); else localStorage.removeItem('tsDraft:' + j.id); }catch(_){} },
  save(j, r){ if(!fm()) return Store.save(); if(r) this.keepLocals(j, this.locals(j).filter(x=>x.id!==r.id).concat(r)); },
  /* one box of hours: onto the job, or from a foreman to the office */
  put(j, m, d, raw, k){
    k = k==='th' || k==='dt' ? k : 'st';
    if(!fm()) return Crew.setCell(j, m, d, raw, k==='th' ? 'Overtime' : k==='dt' ? 'Double Time' : 'Straight Time');
    const v = raw==='' ? 0 : r2(+raw), x = Crew.cellOf(j, m, d); if(!(v>=0) || v>24){ toast('Hours go from 0 to 24'); return false; }
    if(v + x.st + x.th + x.dt - x[k] > 24){ toast('A day has 24 hours. The hours typed for this day go past that.'); return false; }
    Foreman.send(j, 'hrs', k==='st' ? {m:m.id, d, h:v} : {m:m.id, d, h:v, t:k==='th' ? 'ot' : 'dt'}); return true;
  },
  rec(j, mon){ return this.all(j).filter(r=>r.week===mon).sort((a, b)=>String(b.at||'').localeCompare(String(a.at||'')))[0] || null; },
  /* the sheet being worked on for a week; made on the job the first time something is typed, signed or sent */
  draft(j, mon, keep){
    let r = this.rec(j, mon); if(r && !keep) return r;
    const last = this.all(j).slice().sort((a, b)=>String(b.at||'').localeCompare(String(a.at||'')))[0] || {};
    let who = ''; try{ who = localStorage.getItem('frForeman') || ''; }catch(_){}
    const src = keep && r ? r : last;
    r = {id:uid(), week:mon, at:new Date().toISOString(), phase:src.phase||'', pm:src.pm||'', foreman:src.foreman||who,
      acts:keep && r ? (src.acts||[]).slice(0, 7) : [], equip:keep && r ? JSON.parse(JSON.stringify(src.equip||[])) : [], made:null, signed:null, sent:null, file:null};
    if(fm()){ this.save(j, r); return r; }
    if(!Array.isArray(j.timesheets)) j.timesheets = [];
    j.timesheets.push(r); return r;
  },
  view(j, mon){ return this.rec(j, mon) || {week:mon, phase:'', pm:'', foreman:'', acts:[], equip:[], made:null, signed:null, sent:null, file:null, ghost:true}; },
  status(r){
    if(r.sent) return ['ok', 'Sent ' + md(String(r.sent.at).slice(0, 10))];
    if(r.made) return ['', r.signed ? 'Signed, not sent' : 'Made, not sent'];
    return ['', 'Not sent'];
  },
  fileName(j, mon, signed){
    const id = String(jid(j)||'').toUpperCase();
    return [id, 'Time sheet', 'week ending ' + mdy(add(mon, 6)).replace(/\//g, '-') + (signed ? ' signed' : '')].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
  },
  /* last week's sheet, when it has hours and has not been sent (shown on the Labor tab) */
  nudge(j){
    if(!j || j.bidStatus!=='Awarded' || !canEdit()) return '';
    const mon = add(monday(this.today()), -7), r = this.rec(j, mon); if(r && r.sent) return '';
    if(!this.week(j, mon).people.length) return '';
    return `<div class="crts">Last week's time sheet (${esc(md(mon))} to ${esc(md(add(mon, 6)))}) has not been sent. <button type="button" class="linkbtn" data-crts="${mon}">Open it</button></div>`;
  },

  /* ---------------- the PDF ---------------- */
  async template(){ if(this.tpl===undefined || this.tpl===null) this.tpl = await TimeTpl.get().catch(()=>null); return this.tpl; },
  async pdf(j, r, wk, sig){
    const tpl = await this.template(); if(!tpl) throw new Error('The blank time sheet has not been uploaded yet.');
    const L = await TimeTpl.lib(), {PDFDocument, PDFTextField, StandardFonts, degrees} = L;
    const groups = []; for(let i=0;i<Math.max(1, wk.people.length);i+=this.PER) groups.push(wk.people.slice(i, i+this.PER));
    const docs = [];
    for(const P of groups){
      const pdf = await PDFDocument.load(tpl.buf.slice(0)), form = pdf.getForm(), page = pdf.getPage(0), font = await pdf.embedFont(StandardFonts.Helvetica);
      const set = (name, v, size, multi) => { v = latin(v); if(!v) return; let f; try{ f = form.getTextField(name); }catch(_){ return; }
        if(multi) try{ f.enableMultiline(); }catch(_){}
        if(size) try{ f.setFontSize(size); }catch(_){ try{ f.acroField.setDefaultAppearance(`/Helv ${size} Tf 0 g`); }catch(_){} }      // some boxes on the form carry no text style of their own
        try{ f.setText(v); }catch(_){} };
      const n = v => v ? fh(v) : '', col = (base, i) => base + (i ? '_' + (i+1) : '');
      set('JOB NAME', j.name, 10); set('LOCATION', j.recapLocation, 9); set('WEEK ENDING', mdy(wk.end), 10);
      set('Job Number', jid(j), 8); set('Phase', r.phase, 8); set('PM', r.pm, 10); set('FOREMAN', r.foreman, 10);
      for(let i=0;i<7;i++) set(col('ACTIVITIES   ACTIVITIES   ACTIVITIESRow1', i), (r.acts||[])[i], 7, true);
      let st = 0, th = 0, dt = 0;
      P.forEach((p, k)=>{ const row = k + 1;
        set('CLRow' + (row+1), this.code(p.cls), 7); set('SHIFT  1 2 3Row' + row, p.name, 8); set('XXXXRow' + row, p.emp, 7);
        for(let i=0;i<7;i++){ set(col('STRow' + row, i), n(p.st[i]), 8); set(col('THRow' + row, i), n(p.th[i]), 8); set(col('DTRow' + row, i), n(p.dt[i]), 8); }
        set('STRow' + row + '_8', n(p.sst), 8); set('THRow' + row + '_8', n(p.sth), 8); set('DTRow' + row + '_8', n(p.sdt), 8); st += p.sst; th += p.sth; dt += p.sdt; });
      set('Total Hrs 1', n(r2(st)), 8); set('Total Hrs 2', n(r2(th)), 8); set('Total Hrs 3', n(r2(dt)), 8);
      (r.equip||[]).slice(0, 4).forEach((e, k)=>{ set('ACTION  EQUIPMENT  USEDRow' + (k+1), e.name, 8);
        for(let i=0;i<7;i++) set(col('EQUIPMENT HOURSRow' + (k+1), i), n(+((e.hrs||[])[i]) || 0), 8); });
      if(sig && sig.png){
        const w = form.getTextField('CUSTOMER APPROVAL SIGNATURE').acroField.getWidgets()[0].getRectangle(), rot = ((page.getRotation().angle % 360) + 360) % 360;
        const img = await pdf.embedPng(sig.png), ar = img.width / img.height, name = latin(sig.name), when = 'Signed ' + latin(sig.when);
        if(rot===90){          // the company form is a sideways page: across the box is up the page
          const ih = w.width - 3, iw = Math.min(w.height * 0.5, ih * ar), x = w.x + w.width, ty = w.y + 5 + iw + 8;
          page.drawImage(img, {x:x - 1.5, y:w.y + 5, width:iw, height:ih, rotate:degrees(90)});
          page.drawText(name, {x:x - 13, y:ty, size:8, font, rotate:degrees(90)}); page.drawText(when, {x:x - 4, y:ty, size:6.5, font, rotate:degrees(90)});
        }else{
          const ih = w.height - 3, iw = Math.min(w.width * 0.5, ih * ar), tx = w.x + 5 + iw + 8;
          page.drawImage(img, {x:w.x + 5, y:w.y + 1.5, width:iw, height:ih});
          page.drawText(name, {x:tx, y:w.y + w.height - 10, size:8, font}); page.drawText(when, {x:tx, y:w.y + 3, size:6.5, font});
        }
      }
      /* lock the sheet: the typed boxes become part of the page. The form's empty signature field has to go first or it can't be locked. */
      for(const f of form.getFields()) if(!(f instanceof PDFTextField)){
        for(const wd of f.acroField.getWidgets()){ const ref = pdf.context.getObjectRef(wd.dict); if(ref) pdf.getPages().forEach(pg=>pg.node.removeAnnot(ref)); }
        form.acroForm.removeField(f.acroField);
      }
      form.flatten();
      docs.push(pdf);
    }
    let out = docs[0];
    if(docs.length > 1){ out = await PDFDocument.create(); for(const d of docs){ const [pg] = await out.copyPages(d, [0]); out.addPage(pg); } }
    out.setTitle(`Time sheet, ${latin(j.name)}, week ending ${mdy(wk.end)}`); out.setAuthor(''); out.setProducer('Action Project PRO'); out.setCreator('Action Project PRO');
    return new Blob([await out.save()], {type:'application/pdf'});
  },
  /* the saved PDF of a made sheet: this visit's copy, then this device's, then the one in Files */
  async blob(j, r){
    if(this.mem[r.id]) return this.mem[r.id];
    const local = await IDB.get('ts:' + r.id).catch(()=>null); if(local) return this.mem[r.id] = local;
    const e = r.file && docsOf(j).find(x=>x.id===r.file);
    if(e){ const u8 = await LetterView.bytes({entry:e, name:e.name}); return this.mem[r.id] = new Blob([u8], {type:'application/pdf'}); }
    throw new Error('This sheet is not on this device and has no copy in Files.');
  },
  async toFiles(j, r){
    if(r.file || !r.made || !canSave()) return !!r.file;
    const b = await this.blob(j, r), e = await JobDocs.upload(j, new File([b], this.fileName(j, r.week, !!r.signed), {type:'application/pdf'}), 'timesheet', 'generated');
    r.file = e.id; return true;
  },
  /* makes the sheet final: PDF built, kept on the device, saved to Files when there is a signal */
  async make(j, mon, sig){
    const wk = this.week(j, mon); if(!wk.people.length) throw new Error('There are no hours on this job for this week.');
    const r = this.draft(j, mon), at = new Date().toISOString();
    if(r.made) throw new Error('This sheet is already made.');
    const when = new Date().toLocaleString('en-US', {month:'numeric', day:'numeric', year:'2-digit', hour:'numeric', minute:'2-digit'});
    const b = await this.pdf(j, r, wk, sig ? {png:sig.png, name:sig.name, when} : null);
    this.mem[r.id] = b; await IDB.set('ts:' + r.id, b).catch(()=>{});
    if(fm()){             // the finished sheet, its PDF inside, goes to the office in one entry; an office app files it into the job and its Files
      const data = {id:r.id, week:mon, phase:r.phase||'', pm:r.pm||'', foreman:r.foreman||'', acts:(r.acts||[]).slice(0, 7), equip:(r.equip||[]).slice(0, 4),
        signed:sig ? {name:sig.name} : null, sum:this.sumOf(wk), fp:this.fp(wk), pdf:TimeTpl.b64(await b.arrayBuffer())};
      if(JSON.stringify(data).length > 690000) throw new Error('This sheet is too big to send from here. Ask the office to make it.');
      this.keepLocals(j, this.locals(j).filter(x=>x.id!==r.id));
      Foreman.send(j, 'ts', data);
      return {r:this.rec(j, mon) || r, filed:false};
    }
    r.made = {at, by:me()}; r.signed = sig ? {name:sig.name, at} : null; r.fp = this.fp(wk); r.sum = this.sumOf(wk);
    let filed = false; try{ filed = await this.toFiles(j, r); }catch(e){ console.warn('time sheet: not saved to Files yet', (e && e.message) || e); }
    Store.save(); return {r, filed};
  },

  /* ---------------- the screen ---------------- */
  job(){ return this.jobId ? Store.get(this.jobId) : null; },
  open(j, mon){
    if(!j) return;
    this.jobId = j.id; this.mon = monday(mon || this.today()); this.openRow = ''; this.sendUp = false; this.padUp = false; this.tpl = undefined;
    if(!this.el){ this.el = document.createElement('div'); this.el.id = 'tsWin'; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Time sheet'); document.body.appendChild(this.el); this.wire(); }
    this.el.hidden = false; document.documentElement.classList.add('tsopen');
    this.draw(); this.template().then(()=>{ if(this.jobId===j.id && this.tpl===null) this.refresh(); }); this.retry(j); TimeTpl.loadTo();      // never a redraw under someone typing
  },
  close(){ if(!this.el) return; this.el.hidden = true; document.documentElement.classList.remove('tsopen'); this.jobId = null; this.padUp = this.sendUp = false; try{ renderDrawer(); }catch(_){} },
  async retry(j){            // sheets made with no signal get their copy in Files on a later visit
    let n = 0; for(const r of this.all(j)) if(r.made && !r.file && canSave()){ try{ if(await this.toFiles(j, r)) n++; }catch(_){} }
    if(n){ this.save(j); if(this.jobId===j.id) this.refresh(); }
  },
  /* A redraw can land while someone is typing in a box: the blank form finishing its load, or an older sheet filed in the background.
     Taking the box off the screen makes the browser hand over what was typed in the middle of the redraw, and the screen then came
     out from the totals worked out before it: the hours were saved, but the box was blank and the totals were behind (found on
     PR 71's check). So what is typed is taken first, the screen is worked out after it, and the person goes back into the same box. */
  hold(){
    const a = document.activeElement; if(!a || !this.el.contains(a) || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) return null;
    const d = a.dataset, hrs = a.classList.contains('tsh');
    const sel = hrs ? `.tsh[data-tsh="${d.tsh}"][data-d="${d.d}"]${d.ot ? `[data-ot="${d.ot}"]` : ':not([data-ot])'}` : a.id ? '#' + a.id : d.tsf==='eqh' ? `[data-tsf="eqh"][data-k="${d.k}"][data-i="${d.i}"]` : '';
    const k = {sel, v:a.value, s:null, e:null}; try{ k.s = a.selectionStart; k.e = a.selectionEnd; }catch(_){}
    if(hrs && !/^\d*[.,]?\d*$/.test(k.v.trim())) k.v = null;       // not a number: it is refused as usual and the box shows what is saved
    a.blur();                                                       // saves it through the usual change handler, before the totals are read
    return sel ? k : null;
  },
  unhold(k){
    const n = k && this.el.querySelector(k.sel); if(!n || n.disabled) return;
    if(k.v!==null && n.value!==k.v) n.value = k.v;                  // half a number ("7.") stays as typed, so the next key carries on from it
    try{ n.focus({preventScroll:true}); if(k.s!==null) n.setSelectionRange(k.s, k.e); }catch(_){}
  },
  draw(){
    const j = this.job(); if(!j || !this.el) return this.close();
    const ov = (this.padUp || this.sendUp) && this.el.querySelector('#tsOver'), keep = ov ? null : this.hold();
    const mon = this.mon, wk = this.week(j, mon), r = this.view(j, mon), ed = canEdit(), locked = !!r.made, [sk, st] = this.status(r);
    const stale = locked && r.fp!==undefined && r.fp!==this.fp(wk), noTpl = this.tpl===null, type = ed && !locked, R = this.rows(j, wk);
    const thisWk = monday(this.today()), pages = Math.ceil(wk.people.length / this.PER);
    const row = (k, title, sum, body) => `<div class="tsrow ${this.openRow===k ? 'open' : ''}"><button type="button" class="tsrowh" data-ts="row" data-k="${k}" aria-expanded="${this.openRow===k}"><div><b>${title}</b><span>${esc(sum)}</span></div><span class="tsgo">${this.openRow===k ? 'Done' : locked || !ed ? 'View' : sum.startsWith('Not ') || sum.startsWith('None') ? 'Add' : 'Change'}</span></button>${this.openRow===k ? `<div class="tsrowb">${body}</div>` : ''}</div>`;
    const dis = locked || !ed ? 'disabled' : '', inp = (f, label, v, extra='') => `<div class="tsf"><label for="tsf_${f}">${label}</label><input id="tsf_${f}" data-tsf="${f}" value="${esc(v||'')}" ${dis} ${extra}></div>`;
    const acts = (r.acts||[]), eq = (r.equip||[]), actSum = acts.filter(Boolean).join(', '), eqSum = eq.filter(e=>e && e.name).map(e=>e.name).join(', ');
    const others = this.all(j).filter(x=>x.week!==mon && (x.made || x.sent)).sort((a, b)=>String(b.week).localeCompare(String(a.week)) || String(b.at).localeCompare(String(a.at)));
    const seen = new Set(), hist = others.filter(x=>!seen.has(x.week) && seen.add(x.week)).slice(0, 12);
    const was = this.el.querySelector('.tsmain'), top = was && this._drawn===j.id + mon ? was.scrollTop : 0; this._drawn = j.id + mon;
    this.el.innerHTML = `
      <div class="tshd"><div class="tshdt"><div class="tsno">${esc(String(jid(j)||'').toUpperCase())}</div><h2>${esc(j.name||'')}</h2></div><button type="button" class="tsclose" data-ts="close" aria-label="Close the time sheet">Close</button></div>
      <div class="tscrumb"><button type="button" class="tsback" data-ts="close">‹ ${fm() ? 'Job' : 'Labor'}</button><h3>Time sheet</h3></div>
      <div class="tsmain"><div class="tscol">
        <div class="tsweek"><button type="button" class="tsbtn sm" data-ts="wk" data-n="-7" aria-label="Week before">‹</button><b>${esc(md(mon))} to ${esc(md(wk.end))}</b><button type="button" class="tsbtn sm" data-ts="wk" data-n="7" aria-label="Week after">›</button>${mon===thisWk ? '' : '<button type="button" class="tsbtn sm" data-ts="wk" data-n="0">This week</button>'}<span class="tschip ${sk}" id="tsStatus"><i></i>${esc(st)}</span></div>
        ${noTpl ? `<div class="tswarn">The blank time sheet has not been uploaded yet, so a sheet can't be made. ${ed && !fm() ? 'Add it under Rates &amp; settings, Time sheet form.' : 'Ask the office to add it under Rates &amp; settings.'}</div>` : ''}
        ${stale ? `<div class="tswarn">The hours changed in the Labor list after this sheet was made. The sheet in Files still shows the old hours.${ed ? ' <button type="button" class="linkbtn" data-ts="redo">Make a new sheet</button>' : ''}</div>` : ''}
        <div class="tsstats" id="tsStats">${this.stats(wk)}</div>
        ${R.length ? `<div class="tspanel tscrew">${R.map(x=>this.person(j, wk, x, type)).join('')}</div>`
          : `<div class="tsempty">${type ? (fm() ? 'The office has not put a crew on this job yet. Ask them to add the people, then type the hours here.' : 'Nobody is on this job yet. Add the people who worked, then type their hours.') : 'No hours on this job for this week.'}</div>`}
        ${type && (!fm() || R.some(x=>x.m)) ? `<div class="tstools">${fm() ? '' : '<button type="button" class="tsbtn sm" data-ts="people">+ Add people</button>'}${R.some(x=>x.m) ? '<button type="button" class="tsbtn sm" data-ts="fill">Fill 8s Mon to Fri</button>' : ''}</div>` : ''}
        <div class="tsnote" id="tsNote">${this.note(j, wk, type, locked, ed)}</div>
        <div class="tspanel tsrows">
          ${row('head', 'Phase, PM and foreman', [r.phase && 'Phase ' + r.phase, r.pm && 'PM ' + r.pm, r.foreman && 'Foreman ' + r.foreman].filter(Boolean).join(', ') || 'Not filled in',
            `<div class="tsgrid3">${inp('phase', 'Phase', r.phase)}${inp('pm', 'PM', r.pm)}${inp('foreman', 'Foreman', r.foreman)}</div>`)}
          ${row('acts', 'Work done each day', actSum || 'Not filled in',
            `<div class="tsacts">${DN.map((d, i)=>`<div class="tsf"><label for="tsf_act${i}">${d} ${esc(md(wk.days[i]))}</label><input id="tsf_act${i}" data-tsf="act" data-i="${i}" value="${esc(acts[i]||'')}" maxlength="60" ${dis}></div>`).join('')}</div>`)}
          ${row('equip', 'Equipment used', eqSum || 'None listed',
            `<div class="tseq">${[0,1,2,3].map(k=>{ const e = eq[k] || {}; return `<div class="tseqr"><div class="tsf"><label for="tsf_eq${k}">Equipment ${k+1}</label><input id="tsf_eq${k}" data-tsf="eq" data-k="${k}" value="${esc(e.name||'')}" maxlength="60" ${dis}></div>
              <div class="tseqh">${DL.map((d, i)=>`<label><small>${d}</small><input data-tsf="eqh" data-k="${k}" data-i="${i}" type="number" inputmode="decimal" min="0" max="24" step="any" value="${(e.hrs||[])[i] ? esc(e.hrs[i]) : ''}" aria-label="Equipment ${k+1} hours ${DN[i]}" ${dis}></label>`).join('')}</div></div>`; }).join('')}</div>`)}
        </div>
        ${r.signed ? `<div class="tssigned"><b>Signed by ${esc(r.signed.name)}</b><span>${esc(new Date(r.signed.at).toLocaleString('en-US', {month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit'}))}</span></div>`
          : locked ? `<div class="tssigned"><b>Made without a customer signature</b><span>${ed ? 'To change it or get it signed, make a new sheet.' : ''}${ed ? ' <button type="button" class="linkbtn" data-ts="redo">Make a new sheet</button>' : ''}</span></div>`
          : ed ? `<button type="button" class="tssign" data-ts="sign" data-need ${wk.people.length && !noTpl ? '' : 'disabled'}><b>Tap for the customer to sign</b><span>Leave it empty if this job needs no signature</span></button>` : ''}
        ${hist.length ? `<div class="tslbl">Other weeks on this job</div><div class="tspanel tshist">${hist.map(x=>`<button type="button" class="tsrowh" data-ts="goto" data-w="${esc(x.week)}"><div><b>Week ending ${esc(fdate(add(x.week, 6)))}</b><span>${esc(this.status(x)[1] + (x.signed ? ', signed by ' + x.signed.name : '') + (x.sum ? `, ${fh((x.sum.st||0) + (x.sum.th||0) + (x.sum.dt||0))} h` : ''))}</span></div><span class="tsgo">Open</span></button>`).join('')}</div>` : ''}
      </div>
      <div class="tscol tsprev"><div class="tssheet" id="tsPrev"><div class="tsprevmsg">${noTpl ? 'No blank form yet' : wk.people.length ? 'Drawing the sheet…' : 'Nothing to show for this week'}</div></div></div></div>
      <div class="tsbar"><button type="button" class="tsbtn" data-ts="view" data-need ${wk.people.length && !noTpl ? '' : 'disabled'}>View form</button>${ed ? `<button type="button" class="tsbtn primary wide" data-ts="send" data-need ${wk.people.length && !noTpl ? '' : 'disabled'}>${r.sent ? 'Send again' : 'Send time sheet'}</button>` : ''}</div>
      <div class="tsover" id="tsOver" hidden></div>`;
    if(ov) this.el.querySelector('#tsOver').replaceWith(ov);       // a redraw under the signature pad or the send box leaves it as it is
    if(top) this.el.querySelector('.tsmain').scrollTop = top;
    this.unhold(keep);
    this.preview();
  },
  /* the job changed under the screen (a foreman's entry went out, or the office's copy came in) */
  refresh(){
    if(!this.el || this.el.hidden) return; const j = this.job(); if(!j) return this.close();
    const a = document.activeElement, typing = a && this.el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if(typing || this.padUp || this.sendUp || this.busy) return this.rec(j, this.mon) && this.rec(j, this.mon).made ? undefined : this.sums();
    this.draw();
  },
  sumOf(wk){ const s = {st:wk.st, th:wk.th, n:wk.people.length}; if(wk.dt) s.dt = wk.dt; return s; },
  stats(wk){ return `<div class="tsstat"><span>Straight time</span><b>${fh(wk.st)} h</b></div><div class="tsstat ot"><span>Overtime</span><b>${fh(wk.th)} h</b></div>${wk.dt ? `<div class="tsstat ot"><span>Double time</span><b>${fh(wk.dt)} h</b></div>` : ''}<div class="tsstat"><span>On the sheet</span><b>${wk.people.length}</b></div>`; },
  tot(p){ return p ? `${fh(r2(p.sst + p.sth + p.sdt))} h${p.sth ? `<small>${fh(p.sth)} overtime</small>` : ''}${p.sdt ? `<small>${fh(p.sdt)} double</small>` : ''}` : '0 h'; },
  note(j, wk, type, locked, ed){
    const pages = Math.ceil(wk.people.length / this.PER), o = [];
    if(type && fm()) o.push(`What you type here goes to the office and into this job's hours. You can change the last ${this.FM_DAYS} days, up to today.`);
    if(type) o.push(`${fm() ? '' : "What you type here goes into this job's Labor hours. "}Hours go on the sheet the way you type them. Nothing is moved to overtime for you: use + Overtime or + Double time under a person for those hours.`);
    else if(locked) o.push('This sheet is made, so its hours are locked.' + (ed ? ' <button type="button" class="linkbtn" data-ts="redo">Make a new sheet</button> to change them.' : ''));
    if(wk.noName) o.push(`${fh(wk.noName)} h in the Labor list have no name, so they are not on the sheet.`);
    if(pages > 1) o.push(`${wk.people.length} people: the sheet runs to ${pages} pages.`);
    return o.join('<br>');
  },
  person(j, wk, x, type){
    const p = x.p, m = x.m, emp = (p && p.emp) || (m && m.empId) || '', cls = (p && p.cls) || (m && m.cls) || '', CL = type && m && !m.cls && !fm() ? this.classes(j) : null;
    return `<div class="tsp" data-n="${esc(x.name.toLowerCase())}"><div class="tstop"><b>${esc(x.name)}</b><span>${esc([this.code(cls), emp].filter(Boolean).join(' · '))}</span><em data-tot>${this.tot(p)}</em></div>
      ${CL ? `<div class="tsneed"><label for="tscls${x.i}">Pick ${esc(x.name)}'s rate class to type hours</label><select id="tscls${x.i}" data-tscls="${x.i}"><option value="">Pick a class</option>${CL.map(o=>`<option>${esc(o)}</option>`).join('')}</select></div>` : ''}
      ${(()=>{ const can = type && m && m.cls, key = k => k + x.name.toLowerCase() + wk.mon, show = k => !!(p && p['s' + k]) || (can && this.otOpen.has(key(k))), th = show('th'), dt = show('dt');
        const line = k => `<div class="tsdays${k==='st' ? '' : ' tsotr'}" data-row="${k}">${wk.days.map((d, i)=>{ const h = p ? p[k][i] : 0, c = `tsd ${i>4?'wk':''} ${k==='st'?'':'ot'} ${h?'':'off'}`;
          return type && this.open1(j, m, d) ? `<label class="${c} in"><small>${DL[i]}</small><input class="tsh" data-tsh="${x.i}" data-d="${d}" ${k==='st' ? '' : `data-ot="${k}"`} inputmode="decimal" autocomplete="off" maxlength="5" value="${h ? esc(h) : ''}" aria-label="${esc(x.name)} ${DN[i]} ${esc(md(d))} ${k==='st' ? '' : KN[k].toLowerCase() + ' '}hours" ${m.cls ? '' : 'disabled'}></label>`
            : `<div class="${c}"><small>${DL[i]}</small><b>${h ? fh(h) : '–'}</b></div>`; }).join('')}</div>`;
        const add = k => `<button type="button" class="tsotadd" data-ts="otrow" data-k="${k}" data-n="${esc(x.name.toLowerCase())}">+ ${KN[k]}</button>`, more = can ? [th ? '' : add('th'), dt ? '' : add('dt')].join('') : '';
        return (th || dt ? '<div class="tsrl">Straight time</div>' : '') + line('st') + (th ? `<div class="tsrl ot">${KN.th}</div>` + line('th') : '') + (dt ? `<div class="tsrl ot">${KN.dt}</div>` + line('dt') : '') + (more ? `<div class="tsmore">${more}</div>` : ''); })()}
      ${type && m && !m.cls && fm() ? `<div class="tsfrom">The office has to pick ${esc(x.name)}'s rate class before hours can be typed.</div>` : ''}
      ${type && !m ? `<div class="tsfrom">${fm() ? 'Not on the crew list for this job. Ask the office to add this person.' : 'Typed in the Labor list. Change these hours there, or add this person with Add people.'}</div>` : ''}</div>`;
  },
  /* after a box is typed: the totals move, the box being typed in is left alone */
  sums(){
    const j = this.job(); if(!j || !this.el) return; const wk = this.week(j, this.mon), by = new Map(wk.people.map(p=>[p.name.toLowerCase(), p]));
    this.el.querySelectorAll('.tsp').forEach(el=>{ const p = by.get(el.dataset.n), e = el.querySelector('[data-tot]'); if(e) e.innerHTML = this.tot(p);
      el.querySelectorAll('.tsdays').forEach(row=>{ const k = row.dataset.row || 'st';
        row.querySelectorAll('.tsd').forEach((c, i)=>{ const h = p ? p[k][i] : 0; c.classList.toggle('off', !h);
          const inp = c.querySelector('input'), b = c.querySelector('b'); if(b) b.textContent = h ? fh(h) : '–'; if(inp && inp!==document.activeElement) inp.value = h ? h : ''; }); }); });
    const s = $1('#tsStats'); if(s) s.innerHTML = this.stats(wk);
    const n = $1('#tsNote'); if(n) n.innerHTML = this.note(j, wk, true, false, true);
    this.el.querySelectorAll('[data-need]').forEach(b=>{ b.disabled = !wk.people.length || this.tpl===null; });
    clearTimeout(this._pvt); this._pvt = setTimeout(()=>this.preview(), 500);
  },
  typed(t){
    const j = this.job(), cur = j && this.rec(j, this.mon); if(!j || !canEdit() || (cur && cur.made)) return;
    const m = ((j.crew && j.crew.members) || [])[+t.dataset.tsh], d = t.dataset.d; if(!m) return;
    const raw = t.value.trim().replace(',', '.'), ot = t.dataset.ot==='th' || t.dataset.ot==='dt' ? t.dataset.ot : 'st';
    const back = () => { const h = Crew.cellOf(j, m, d)[ot]; t.value = h ? r2(h) : ''; };
    if(raw!=='' && !/^\d*\.?\d*$/.test(raw)){ toast('Type the hours as a number, like 8 or 7.5'); return back(); }
    if(!this.open1(j, m, d) || !this.put(j, m, d, raw==='' || raw==='.' ? '' : raw, ot)) return back();
    back(); this.save(j); this.sums();
  },
  async fill(j){
    if(!canEdit()) return; const wk = this.week(j, this.mon), t = this.today(), from = fm() ? add(t, -this.FM_DAYS) : '', days = wk.days.slice(0, 5).filter(d=>d<=t && d>=from);
    if(!days.length) return toast(wk.mon > t ? 'This week has not started yet.' : 'This week is too far back to change from here.');
    const R = this.rows(j, wk).filter(x=>x.m), noCls = R.filter(x=>!x.m.cls).length, todo = [];
    R.filter(x=>x.m.cls).forEach(x=>days.forEach(d=>{ if(!(j.labor||[]).some(r=>r.date===d && (r.crew===x.m.id || same(r.employee, x.m.name)))) todo.push([x.m, d]); }));
    if(!todo.length) return toast(noCls ? (fm() ? 'The office has to pick the rate classes first.' : 'Pick the rate classes first.') : 'Nothing to fill. Every weekday box up to today has hours.');
    if(!await askSure('Fill 8 hours a day?', `${todo.length} empty ${todo.length===1 ? 'box' : 'boxes'}, Monday to Friday up to today, ${todo.length===1 ? 'gets' : 'get'} 8 hours. Boxes that already have hours are left alone.${noCls ? ` ${noCls} ${noCls===1 ? 'person has' : 'people have'} no rate class yet and ${noCls===1 ? 'is' : 'are'} skipped.` : ''}`, 'Fill 8s')) return;
    let n = 0; todo.forEach(([m, d])=>{ if(this.put(j, m, d, '8')) n++; });
    this.save(j); this.draw(); toast(`${n} ${n===1 ? 'box' : 'boxes'} filled`);
  },
  /* the sheet itself, drawn beside the list on a wide screen */
  async preview(){
    const box = $1('#tsPrev'), j = this.job(); if(!box || !j || box.offsetParent===null) return;
    const my = ++this.pv, wk = this.week(j, this.mon), r = this.view(j, this.mon);
    if(!wk.people.length || this.tpl===null) return;
    try{
      const b = r.made ? await this.blob(j, r) : await this.pdf(j, r, wk, null), lib = await LetterView.lib();
      const doc = await lib.getDocument({data:new Uint8Array(await b.arrayBuffer())}).promise, pg = await doc.getPage(1);
      if(my!==this.pv || !box.isConnected) return;
      const w = Math.max(320, box.clientWidth), v0 = pg.getViewport({scale:1}), dpr = Math.min(2, window.devicePixelRatio || 1), v = pg.getViewport({scale:w / v0.width * dpr});
      const c = document.createElement('canvas'); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height); c.style.width = '100%'; c.setAttribute('aria-label', 'The filled time sheet');
      await pg.render({canvasContext:c.getContext('2d'), viewport:v}).promise;
      if(my!==this.pv || !box.isConnected) return;
      box.innerHTML = ''; box.appendChild(c); if(doc.numPages > 1) box.insertAdjacentHTML('beforeend', `<div class="tsprevmsg">Page 1 of ${doc.numPages}. View form shows them all.</div>`);
    }catch(e){ if(my===this.pv && box.isConnected) box.innerHTML = `<div class="tsprevmsg">${esc((e && e.message) || 'The sheet could not be drawn.')}</div>`; }
  },
  wire(){
    const el = this.el;
    el.addEventListener('click', e=>{ const b = e.target.closest('[data-ts]'); if(!b || b.disabled) return; const a = b.dataset.ts;
      if(a==='close') return this.close();            // v1.17: the way out works whatever state the job is in
      const j = this.job(); if(!j) return;
      if(a==='wk'){ this.mon = +b.dataset.n ? add(this.mon, +b.dataset.n) : monday(this.today()); this.openRow = ''; return this.draw(); }
      if(a==='goto'){ this.mon = b.dataset.w; this.openRow = ''; this.draw(); return el.querySelector('.tsmain').scrollTo(0, 0); }
      if(a==='row'){ this.openRow = this.openRow===b.dataset.k ? '' : b.dataset.k; this.draw(); const h = el.querySelector(`.tsrowh[data-k="${b.dataset.k}"]`); return h && h.focus(); }
      if(a==='people') return typeof Crew!=='undefined' && Crew.assign(j, ()=>{ if(this.jobId===j.id) this.draw(); });
      if(a==='fill') return this.fill(j);
      if(a==='view') return this.show(j);
      if(a==='redo') return this.redo(j);
      if(a==='otrow'){ const k = b.dataset.k==='dt' ? 'dt' : 'th'; this.otOpen.add(k + b.dataset.n + this.mon); this.draw();
        const f = [...el.querySelectorAll('.tsp')].find(x=>x.dataset.n===b.dataset.n), n = f && f.querySelector(`.tsotr[data-row="${k}"] input:not([disabled])`); return n && n.focus(); }
      if(a==='sign') return this.openPad(j);
      if(a==='send') return this.openSend(j);
      if(a==='padx'){ this.padUp = false; return this.over(''); }
      if(a==='padclear'){ this.strokes = []; return this.paint(); }
      if(a==='paduse') return this.usePad(j);
      if(a==='sendx'){ this.sendUp = false; return this.over(''); }
      if(a==='copy') return this.copyTo(true);
      if(a==='mail') return this.mail(j);
      if(a==='sent') return this.markSent(j, b.dataset.how || 'mail');
    });
    el.addEventListener('focusin', e=>{ const t = e.target; if(t.classList && t.classList.contains('tsh')) try{ t.select(); }catch(_){} });
    el.addEventListener('keydown', e=>{ const t = e.target; if(e.key!=='Enter' || !t.classList || !t.classList.contains('tsh')) return;      // Enter goes to the next box
      e.preventDefault(); const L = [...el.querySelectorAll('.tsh:not([disabled])')], n = L[L.indexOf(t) + 1]; if(n) n.focus(); else t.blur(); });
    el.addEventListener('change', e=>{ const t = e.target, f = t.dataset && t.dataset.tsf, j = this.job(); if(!j || !canEdit()) return;
      if(t.dataset && t.dataset.tsh!==undefined) return this.typed(t);
      if(t.dataset && t.dataset.tscls!==undefined){ if(fm()) return; const m = ((j.crew && j.crew.members) || [])[+t.dataset.tscls]; if(!m || !t.value) return;
        m.cls = t.value; try{ const c = (Store.settings.contacts||[]).find(x=>m.cid ? x.id===m.cid : same(x.name, m.name)); if(c && !c.cls) c.cls = m.cls; }catch(_){}
        Store.save(); return this.draw(); }
      if(!f) return;
      const cur = this.rec(j, this.mon); if(cur && cur.made) return;
      const r = this.draft(j, this.mon), v = t.value.trim();
      if(f==='phase' || f==='pm' || f==='foreman'){ r[f] = v; if(f==='foreman') try{ localStorage.setItem('frForeman', v); }catch(_){} }
      if(f==='act'){ r.acts = r.acts || []; for(let i=0;i<7;i++) r.acts[i] = r.acts[i] || ''; r.acts[+t.dataset.i] = v; }
      if(f==='eq' || f==='eqh'){ r.equip = r.equip || []; const k = +t.dataset.k; for(let i=0;i<=k;i++) r.equip[i] = r.equip[i] || {name:'', hrs:[]};
        if(f==='eq') r.equip[k].name = v;
        else { const h = v==='' ? 0 : +v; if(!(h >= 0) || h > 24){ toast('Hours go from 0 to 24'); t.value = ''; return; } r.equip[k].hrs[+t.dataset.i] = h || 0; } }
      this.save(j, r); this.preview();
    });
    document.addEventListener('keydown', e=>{ if(e.key!=='Escape' || !this.el || this.el.hidden || document.documentElement.classList.contains('lvopen')) return;
      const m = document.querySelector('.modal.open'); if(m) return;
      e.stopPropagation(); if(this.padUp || this.sendUp){ this.padUp = this.sendUp = false; this.over(''); } else this.close(); }, true);
    window.addEventListener('resize', ()=>{ if(!this.el || this.el.hidden) return; if(this.padUp) this.fitPad(); clearTimeout(this._rz); this._rz = setTimeout(()=>this.preview(), 250); });
  },
  over(html){ const o = $1('#tsOver'); if(!o) return; o.innerHTML = html; o.hidden = !html; },
  async show(j){
    const wk = this.week(j, this.mon), r = this.view(j, this.mon);
    try{
      const b = r.made ? await this.blob(j, r) : await this.pdf(j, r, wk, null), name = this.fileName(j, this.mon, !!r.signed);
      LetterView.openMade({title:name.replace(/\.pdf$/, ''), sub:[String(jid(j)||'').toUpperCase(), j.name, r.made ? this.status(r)[1] : 'Not made yet'].filter(Boolean).join(' · '), pdf:{blob:b, name}, word:null});
    }catch(e){ toast((e && e.message) || 'The sheet could not be opened.'); }
  },
  async redo(j){
    if(!canEdit()) return;
    if(!await askSure('Make a new sheet for this week?', 'The sheet already made stays in Files. The new one opens with the same hours so you can change them, and it needs to be signed and sent again.', 'Make a new sheet')) return;
    const n = this.draft(j, this.mon, true); this.save(j, n); this.draw();
  },

  /* ---------------- customer signature ---------------- */
  openPad(j){
    if(!canEdit()) return;
    const wk = this.week(j, this.mon); if(!wk.people.length) return toast('There are no hours on this job for this week.');
    this.padUp = true; this.strokes = [];
    this.over(`<div class="tspad" role="dialog" aria-label="Customer approval">
      <div class="tspadh"><h3>Customer approval</h3><button type="button" class="tsbtn sm" data-ts="padx">Cancel</button></div>
      <div class="tssum"><b>${esc(j.name||'')}</b><br>Week ending ${esc(fdate(wk.end))}. ${wk.people.length} ${wk.people.length===1 ? 'person' : 'people'}, <b>${fh(wk.total)} hours</b>${wk.th || wk.dt ? ` (${[`${fh(wk.st)} straight`, wk.th && `${fh(wk.th)} overtime`, wk.dt && `${fh(wk.dt)} double time`].filter(Boolean).join(', ')})` : ''}.</div>
      <div class="tsf big"><label for="tsSigName">Printed name</label><input id="tsSigName" autocomplete="off" maxlength="60"></div>
      <div class="tsink"><canvas id="tsCv" aria-label="Sign here"></canvas><span class="tsx">x</span><div class="tsbase"></div><div class="tshint">Sign with a finger on the line</div></div>
      <div class="tsnote">By signing, the customer approves the hours on this time sheet. Turn the phone sideways for more room.</div>
      <div class="tsacts2"><button type="button" class="tsbtn" data-ts="padclear">Clear</button><button type="button" class="tsbtn primary wide" data-ts="paduse">Use this signature</button></div></div>`);
    const c = $1('#tsCv'); this.fitPad();
    let cur = null; const at = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = e=>{ e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(_){} cur = [at(e)]; this.strokes.push(cur); this.paint(); };
    c.onpointermove = e=>{ if(!cur) return; e.preventDefault(); const L = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; (L.length ? L : [e]).forEach(x=>cur.push(at(x))); this.paint(); };
    c.onpointerup = c.onpointercancel = ()=>{ cur = null; };
  },
  fitPad(){
    const c = $1('#tsCv'); if(!c) return; const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if(this._pw && w && this._pw!==w){ const k = w / this._pw; this.strokes = this.strokes.map(s=>s.map(([x, y])=>[x*k, y*k])); }   // a turned phone keeps the signature
    this._pw = w; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); this.paint();
  },
  ink(g, strokes, lw){
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = g.fillStyle = '#14233b';
    strokes.forEach(s=>{ if(s.length===1){ g.beginPath(); g.arc(s[0][0], s[0][1], lw/2, 0, 7); g.fill(); return; }
      g.beginPath(); g.moveTo(s[0][0], s[0][1]);
      for(let i=1;i<s.length-1;i++){ const mx = (s[i][0] + s[i+1][0]) / 2, my = (s[i][1] + s[i+1][1]) / 2; g.quadraticCurveTo(s[i][0], s[i][1], mx, my); }
      g.lineTo(s[s.length-1][0], s[s.length-1][1]); g.stroke(); });
  },
  paint(){ const c = $1('#tsCv'); if(!c) return; const g = c.getContext('2d'), k = c.width / (c.clientWidth || 1);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0); this.ink(g, this.strokes, 2.6); },
  /* the signature alone, trimmed, on a clear background */
  async sigPng(){
    const P = this.strokes.flat(); let len = 0; this.strokes.forEach(s=>{ for(let i=1;i<s.length;i++) len += Math.hypot(s[i][0]-s[i-1][0], s[i][1]-s[i-1][1]); });
    if(P.length < 2 || len < 30) return null;
    const xs = P.map(p=>p[0]), ys = P.map(p=>p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const k = Math.min(240 / Math.max(h, 24), 1400 / Math.max(w, 1)), m = 8, c = document.createElement('canvas');
    c.width = Math.ceil(w * k + 2*m); c.height = Math.ceil(Math.max(h, 24) * k + 2*m);
    const g = c.getContext('2d'); g.translate(m - x0*k, m - y0*k + (Math.max(h, 24) - h) * k / 2); g.scale(k, k); this.ink(g, this.strokes, 2.6);
    const b = atob(c.toDataURL('image/png').split(',')[1] || ''), u = new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i] = b.charCodeAt(i);
    return u.length ? u : null;       // not toBlob: its answer comes on the browser's spare time, and on a busy device it sometimes never came, so the button did nothing
  },
  async usePad(j){
    if(this.busy) return;
    const name = ($1('#tsSigName').value || '').trim(); if(!name){ toast("Type the customer's name first"); return $1('#tsSigName').focus(); }
    const png = await this.sigPng(); if(!png) return toast('The customer needs to sign in the box first');
    this.busy = true; const b = this.el.querySelector('[data-ts="paduse"]'); if(b){ b.disabled = true; b.textContent = 'Saving…'; }
    try{
      const {filed} = await this.make(j, this.mon, {png, name});
      this.padUp = false; this.draw(); toast(filed ? 'Signed. Saved to Files.' : fm() ? 'Signed. The office gets the sheet.' : canSave() ? 'Signed. It will save to Files when there is a signal.' : 'Signed.');
    }catch(e){ toast((e && e.message) || 'The signed sheet could not be made.'); if(b){ b.disabled = false; b.textContent = 'Use this signature'; } }
    this.busy = false;
  },

  /* ---------------- sending: the person's own mail app ---------------- */
  canShare(file){ try{ return !!(navigator.canShare && navigator.canShare({files:[file]})) && window.matchMedia('(pointer:coarse)').matches; }catch(_){ return false; } },
  subject(j){ return `Time sheet: ${[String(jid(j)||'').toUpperCase(), j.name].filter(Boolean).join(' ')}, week ending ${mdy(add(this.mon, 6))}`; },
  body(j, r){ const s = r.sum || {}; return `Time sheet for ${j.name}${jid(j) ? ' (' + String(jid(j)).toUpperCase() + ')' : ''}, week ending ${mdy(add(this.mon, 6))}.\n${s.n||0} ${s.n===1 ? 'person' : 'people'}, ${fh(r2((s.st||0) + (s.th||0) + (s.dt||0)))} hours.${r.signed ? '\nSigned by ' + r.signed.name + '.' : ''}\n\nThe sheet is attached.`; },
  async openSend(j){
    if(!canEdit() || this.busy) return;
    let r = this.rec(j, this.mon);
    if(!r || !r.made){
      this.busy = true; const b = this.el.querySelector('[data-ts="send"]'); if(b){ b.disabled = true; b.textContent = 'Making the sheet…'; }
      try{ r = (await this.make(j, this.mon, null)).r; }catch(e){ this.busy = false; this.draw(); return toast((e && e.message) || 'The sheet could not be made.'); }
      this.busy = false; this.draw();
    }
    let blob; try{ blob = await this.blob(j, r); }catch(e){ return toast((e && e.message) || 'The sheet could not be opened.'); }
    const name = this.fileName(j, this.mon, !!r.signed), file = new File([blob], name, {type:'application/pdf'}), to = TimeTpl.to(), share = this.canShare(file);
    this._send = {file, name, share}; this.sendUp = true;
    this.over(`<div class="tssend" role="dialog" aria-label="Send time sheet">
      <div class="tspadh"><h3>Send time sheet</h3><button type="button" class="tsbtn sm" data-ts="sendx">Close</button></div>
      <div class="tssum"><b>${esc(j.name||'')}</b><br>Week ending ${esc(fdate(add(this.mon, 6)))}${r.signed ? ', signed by ' + esc(r.signed.name) : ', no customer signature'}.</div>
      <div class="tsto"><div class="tslbl">Goes to</div>${to.length ? `<div class="tsaddr" id="tsAddr">${to.map(a=>`<span>${esc(a)}</span>`).join('')}</div><button type="button" class="tsbtn sm" data-ts="copy">Copy addresses</button>`
        : `<div class="tsnote">No addresses are set yet. ${fm() ? 'Ask the office to add them under Rates &amp; settings.' : 'Add them under Rates &amp; settings, Time sheet form.'}</div>`}</div>
      <div class="tsnote">${share ? 'This opens your phone’s share list with the PDF attached. Pick your mail app, then paste the addresses into To. They are copied for you.'
        : 'This downloads the PDF and opens a new email to the addresses above. Drag the downloaded PDF into the email, then send it.'}</div>
      <button type="button" class="tsbtn primary wide" data-ts="mail">${share ? 'Open mail with the PDF' : 'Download the PDF and open an email'}</button>
      <div class="tsdone" id="tsDone" hidden><span>Did the email go out?</span><button type="button" class="tsbtn sm primary" data-ts="sent" data-how="${share ? 'share' : 'mail'}">Mark as sent</button></div></div>`);
  },
  async copyTo(say){
    const to = TimeTpl.to().join(', '); if(!to) return false;
    try{ await navigator.clipboard.writeText(to); if(say) toast('Addresses copied'); return true; }
    catch(_){ if(say) toast('Could not copy. Press and hold the addresses to copy them.'); return false; }
  },
  async mail(j){
    const s = this._send, r = this.rec(j, this.mon); if(!s || !r) return;
    const done = () => { const d = $1('#tsDone'); if(d) d.hidden = false; };
    if(s.share){
      this.copyTo(false);
      try{ await navigator.share({files:[s.file], title:this.subject(j), text:this.body(j, r)}); done(); }
      catch(e){ if(e && e.name==='AbortError') return; done(); toast('Sharing did not open. Use View form to download the PDF instead.'); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(s.file); a.download = s.name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    const to = TimeTpl.to().map(x=>encodeURIComponent(x).replace(/%40/g, '@')).join(',');
    setTimeout(()=>this.go(`mailto:${to}?subject=${encodeURIComponent(this.subject(j))}&body=${encodeURIComponent(this.body(j, r))}`), 300);
    done();
  },
  go(url){ location.href = url; },
  markSent(j, how){
    const r = this.rec(j, this.mon); if(!r || !r.made) return;
    if(fm()) Foreman.send(j, 'ts', {id:r.id, sent:{how}}); else { r.sent = {at:new Date().toISOString(), by:me(), how}; Store.save(); }
    this.sendUp = false; this.draw(); toast('Marked as sent');
  }
};
if(typeof DOC_LBL!=='undefined') DOC_LBL.timesheet = 'Time sheet';
TS.fm = fm; TS.canSave = canSave;
TS.test = {iso, add, monday, mdy, latin, r2};
})();
