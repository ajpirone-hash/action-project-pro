/* v0.82 Foreman's weekly report. v0.88: PDF restyled to the look of the company's Foreman's Daily Job Report sheet (same weekly fields).
   j.foremanReports = [{id, week, date, foreman, done, next, holds, outages, made:{at,name}|null, src:'app'|'upload', files:[docFile id]}]
   - The PDF is drawn with pdf-lib (standard Helvetica) and keeps real form fields, so it can still be filled in Acrobat / Edge / Chrome.
   - "Blank PDF to send": job name + job # filled, everything else empty, downloaded (not saved to Files).
   - "Upload a filled report": a foreman's filled PDF goes to Files (kind 'foreman') and its fields are read into the log.
   - Section titles and the outage note are the person's words, kept verbatim. Field names must stay the same, or old PDFs can't be read back. */
const FR = window.FR = {
  SEC: [
    {k:'done', field:'Completed this week', t:'What was complete this week:', h:134},
    {k:'next', field:'Going next', t:'Where are we going next:', h:134},
    {k:'holds', field:'Hold-ups and delays', t:'Any hold-ups/ Delays encountered:', h:116},
    {k:'outages', field:'Scheduled downtimes and outages', t:'Scheduled downtimes/ outages.', note:'(Remember all outages must be submitted a min. of 10 working days in advance) earlier if possible.', h:116}
  ],
  HEAD: {name:'Job name', id:'Job # / SV #', foreman:'Foreman', week:'Week ending', date:'Date'},
  /* v0.90: each job can have its own questions (j.frSecs, same shape as SEC). The 4 above are the start.
     A made or uploaded report keeps the questions it was made with (r.secs). */
  MAXQ: 8,
  COMMON: [
    'Safety issues, incidents or close calls this week:',
    'Manpower on site this week:',
    'Materials needed for next week:',
    'Equipment / rentals on site:',
    'Inspections scheduled or completed:',
    'RFIs / questions for the office:',
    'Extra work or change order work performed:',
    'Weather impacts:',
    'Meetings / visitors on site:',
    'Other trades affecting our work:',
    'Are we on schedule? If not, why:',
    'Notes for the PM:'
  ],
  secs(j){ const L = j && Array.isArray(j.frSecs) && j.frSecs.length ? j.frSecs : this.SEC; return L.map(x=>Object.assign({}, x)); },
  secsOf(j, r){ return r && Array.isArray(r.secs) && r.secs.length ? r.secs : this.secs(j); },
  newSec(list, t){
    t = String(t||'').replace(/\s+/g,' ').trim().slice(0,90); if(!t) return null;
    if(!/[:.?]$/.test(t)) t += ':';
    const base = t.replace(/[:.?]+$/,'').replace(/[^A-Za-z0-9 &\/#%'(),-]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60) || 'Question';
    const used = new Set(list.map(x=>x.field).concat(Object.values(this.HEAD), this.SEC.map(x=>x.field)));
    let field = base, n = 2; while(used.has(field)) field = base + ' ' + n++;
    return {k:'q' + Date.now().toString(36) + Math.random().toString(36).slice(2,5), t, field};
  },
  /* box heights: the page room below the header shared out by each box's weight (the 4 standard ones keep their old proportions) */
  TOP: 630, BOTTOM: 40,
  layout(secs){
    const n = secs.length, notes = secs.filter(x=>x.note).length;
    const room = this.TOP - this.BOTTOM - 5*n - 12*notes - 18*(n-1), w = secs.map(x=>x.h||125), tw = w.reduce((a,b)=>a+b,0);
    return w.map(x=>Math.floor(room * x / tw));
  },
  P: {w:612, h:792, m:30},
  /* company logo, from the Foreman's Daily Job Report sheet (BLACK ACTION LOGO NO ADDRESS.png) */
  LOGO: 'data:image/png;base64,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',
  lib: null,
  async load(){
    if(!window.PDFLib) await LetterPdf.loadScript('sdk/pdf-lib.min.js').catch(()=>LetterPdf.loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'));
    if(this.lib) return this.lib;
    const {PDFDocument, StandardFonts} = window.PDFLib, d = await PDFDocument.create();
    return this.lib = {reg: await d.embedFont(StandardFonts.Helvetica)};   // metrics only
  },
  mdy(iso){ if(!iso) return ''; const [y,m,d] = String(iso).slice(0,10).split('-'); return y && m && d ? `${m}/${d}/${y}` : String(iso); },
  iso(s){ s = String(s||'').trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if(m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); if(m){ const y = m[3].length===2 ? '20'+m[3] : m[3]; return `${y}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`; } return ''; },
  today(){ const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10); },
  friday(){ const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10); },
  /* Helvetica (WinAnsi) can't draw every character: swap the ones it can't */
  clean(font, s){
    s = String(s||'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/[‐-–]/g,'-').replace(/—/g,'--').replace(/[•●▪]/g,'-');
    let o = ''; for(const c of s){ if(c==='\n'){ o += c; continue; } try{ font.encodeText(c); o += c; }catch(_){ o += '?'; } } return o;
  },
  wrap(font, text, size, width){
    const out = [];
    String(text||'').split('\n').forEach(par=>{
      if(!par){ out.push(''); return; }
      let line = '';
      par.split(/(\s+)/).forEach(w=>{
        if(!w) return;
        const t = line + w;
        if(font.widthOfTextAtSize(t.replace(/\s+$/,''), size) <= width || !line.trim()){
          if(font.widthOfTextAtSize(t, size) > width && !line.trim()){   // one long word: break it
            let cur = ''; for(const c of w){ if(font.widthOfTextAtSize(cur + c, size) > width){ out.push(cur); cur = c; } else cur += c; } line = cur;
          } else line = t;
        } else { out.push(line.replace(/\s+$/,'')); line = /^\s+$/.test(w) ? '' : w; }
      });
      out.push(line.replace(/\s+$/,''));
    });
    return out;
  },
  /* biggest size from 10 down to 6 that fits the box; pdf-lib's multiline box: ~2pt in from each side, line height = 1.2 x font height */
  fit(font, text, w, h){
    const lh = s => 1.2 * font.heightAtSize(s);
    for(let s = 10; s >= 6; s -= 0.5){ const n = this.wrap(font, text, s, w - 6).length; if(n * lh(s) + 4 <= h) return {size:s, ok:true, lines:n}; }
    const n = this.wrap(font, text, 6, w - 6).length; return {size:6, ok:false, over: Math.ceil((n*lh(6) + 4 - h) / lh(6))};
  },
  fitOf(secs, r, k){ const L = this.lib; if(!L) return null; const i = secs.findIndex(x=>x.k===k); if(i<0) return null; return this.fit(L.reg, this.clean(L.reg, r[k]), this.P.w - 2*this.P.m - 4, this.layout(secs)[i] - 4); },
  /* the PDF: one Letter page with live form fields, in the look of the company's Foreman's Daily Job Report sheet (v0.88):
     logo top left, title top right, underlined header fields, bold section titles over black boxes, ruled lines in empty boxes */
  async make(j, r, blank){
    await this.load();
    const {PDFDocument, StandardFonts, rgb} = window.PDFLib;
    const pdf = await PDFDocument.create(), page = pdf.addPage([this.P.w, this.P.h]);
    const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold), ital = await pdf.embedFont(StandardFonts.HelveticaOblique);
    const ink = rgb(0,0,0), rule = rgb(.72,.72,.72), none = undefined;
    pdf.setTitle("Foreman's Weekly Report" + (j && j.name ? ' - ' + this.clean(reg, j.name) : '')); pdf.setAuthor('Action Electrical & Mechanical'); pdf.setCreator('Action Project PRO');
    const M = this.P.m, W = this.P.w, gw = W - 2*M, form = pdf.getForm();
    const field = (name, x, y, w, h, val, multi) => {
      const tf = form.createTextField(name); if(multi) tf.enableMultiline();
      const v = this.clean(reg, val||'');
      tf.addToPage(page, {x, y, width:w, height:h, borderWidth:0, borderColor:none, backgroundColor:none, textColor:ink, font:reg});
      if(v) tf.setText(v);
      /* v0.89: a long one-line value (job name) prints smaller to fit its line instead of being cut off */
      tf.setFontSize(multi ? (v ? this.fit(reg, v, w, h).size : 10) : Math.max(6, Math.min(10, Math.floor(2*10*(w-4)/Math.max(1, reg.widthOfTextAtSize(v, 10)))/2)));
      return v;
    };
    /* logo + title */
    let y = this.P.h - 26;
    try{ const logo = await pdf.embedPng(this.LOGO), lh = 38, lw = lh * logo.width / logo.height; page.drawImage(logo, {x:M, y:y-lh, width:lw, height:lh}); }catch(_){}
    const T = "FOREMAN'S WEEKLY REPORT", ts = 16;
    page.drawText(T, {x:W - M - bold.widthOfTextAtSize(T, ts), y:y-34, size:ts, font:bold, color:ink});
    y -= 62;
    /* header: "Label: ______" pairs, left and right, like the daily sheet */
    const H = this.HEAD, idv = j ? String(jid(j)||'').toUpperCase() : '', half = gw/2, gap = 24;
    const pair = (label, name, x, w, val) => {
      const lw = bold.widthOfTextAtSize(label, 10);
      page.drawText(label, {x, y, size:10, font:bold, color:ink});
      page.drawLine({start:{x:x+lw+4, y:y-2}, end:{x:x+w, y:y-2}, thickness:.75, color:ink});
      field(name, x+lw+5, y-3, w-lw-6, 15, val);
    };
    pair('Foreman:', H.foreman, M, half - gap, blank ? '' : r.foreman);
    pair('Week Ending:', H.week, M + half + gap, half - gap, blank ? '' : this.mdy(r.week));
    y -= 24;
    pair('Project Name:', H.name, M, half - gap, j ? j.name : '');
    pair('Job Number:', H.id, M + half + gap, half - gap, idv);
    y -= 24;
    pair('Date:', H.date, M + half + gap, half - gap, blank ? '' : this.mdy(r.date));
    y -= 26;
    /* the job's questions (v0.90): bold title, note, black box; empty boxes get ruled lines to write on */
    const secs = this.secsOf(j, r), hs = this.layout(secs);
    secs.forEach((s0, i)=>{
      const s = Object.assign({}, s0, {h:hs[i]}), tt = this.clean(bold, s.t);
      page.drawText(tt, {x:M, y, size:Math.max(7, Math.min(11, Math.floor(2*11*gw/Math.max(1, bold.widthOfTextAtSize(tt, 11)))/2)), font:bold, color:ink});
      let top = y - 5;
      if(s.note){ page.drawText(s.note, {x:M, y:y-13, size:8.5, font:ital, color:ink}); top = y - 17; }
      const v = blank ? '' : this.clean(reg, r[s.k]||'');
      if(!v) for(let ly = top - 20; ly > top - s.h + 6; ly -= 20) page.drawLine({start:{x:M+6, y:ly}, end:{x:M+gw-6, y:ly}, thickness:.5, color:rule});
      page.drawRectangle({x:M, y:top - s.h, width:gw, height:s.h, borderColor:ink, borderWidth:1.2});
      field(s.field, M+2, top - s.h + 2, gw-4, s.h-4, v, true);
      y = top - s.h - 18;
    });
    /* v0.89: no footer line (the person asked for nothing at the bottom of the page) */
    form.updateFieldAppearances(reg);
    return new Blob([await pdf.save()], {type:'application/pdf'});
  },
  /* fields of a filled PDF, by our field names; null if it isn't this form */
  async read(file, secs){
    await this.load();
    const {PDFDocument} = window.PDFLib;
    const pdf = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()), {ignoreEncryption:true});
    const form = pdf.getForm(), got = {}; let n = 0;
    const get = name => { try{ const f = form.getTextField(name); n++; return (f.getText()||'').trim(); }catch(_){ return null; } };
    const H = this.HEAD;
    got.foreman = get(H.foreman) || ''; got.week = this.iso(get(H.week)); got.date = this.iso(get(H.date));
    got.jobName = get(H.name) || ''; got.jobId = get(H.id) || '';
    (secs || this.SEC).forEach(s=>{ got[s.k] = get(s.field) || ''; });
    return n >= 4 ? got : null;
  },
  fileName(j, r, blank){
    const id = String(jid(j)||'').toUpperCase();
    return [id, "Foreman's Weekly Report", blank ? 'blank' : (r.week ? 'week ending ' + this.mdy(r.week).replace(/\//g,'-') : '')].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g,'-') + '.pdf';
  },
  files(j, r){ const ids = new Set((r && r.files)||[]); return docsOf(j).filter(e=>ids.has(e.id)); },
  sum(j){ const L = j.foremanReports||[]; if(!L.length) return 'Fillable PDF, saved to Files'; const last = L.slice().sort((a,b)=>String(b.week).localeCompare(String(a.week)))[0];
    return `${L.length} on this job · last week ending ${fdate(last.week)}`; },
  fresh(j){
    let who = ''; try{ who = localStorage.getItem('frForeman') || ''; }catch(_){}
    return {id:'fr' + Date.now().toString(36) + Math.random().toString(36).slice(2,5), week:this.friday(), date:this.today(), foreman:who, done:'', next:'', holds:'', outages:'', made:null, src:'app', files:[], at:new Date().toISOString(), by:(typeof Cloud!=='undefined' && Cloud.email)||''};
  },
  download(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
};

async function openForemanReport(j, startId){
  if(!Array.isArray(j.foremanReports)) j.foremanReports = [];
  const ed = !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
  const canSave = () => JobDocs.avail() && typeof Cloud!=='undefined' && Cloud.canEdit();
  try{ await FR.load(); }catch(_){}
  let cur = startId ? j.foremanReports.find(r=>r.id===startId) : null, undo = null, busy = false;
  const box = () => $('#pickBox');
  const close = () => { $('#pick').classList.remove('open'); box().style.width = 'min(520px,94%)'; box().classList.remove('rfwin'); render(); renderDrawer(); };
  const head = sub => `<div class="rfhd"><div><div class="rfkick">Foreman's report${sub?' · '+esc(sub):''}</div><h3>${esc(j.name)}</h3><div class="rfmeta">${esc([jnum(j) ? 'Job '+jnum(j) : '', String(j.sv||'').toUpperCase()].filter(Boolean).join(' · '))}</div></div><button type="button" class="btn ghost sm" id="frX" aria-label="Close">✕</button></div>`;
  const status = r => r.src==='upload' ? ['up','Uploaded'] : r.made ? ['ans','Made'] : r.sent ? ['up','Sent in'] : ['draft','Draft'];   // v1.15 Sent in: a foreman sent it from the foreman login, no PDF made yet
  const sorted = () => j.foremanReports.slice().sort((a,b)=>String(b.week).localeCompare(String(a.week)) || String(b.at).localeCompare(String(a.at)));
  const view = r => { const e = FR.files(j, r).find(x=>JobDocs.ext(x.name)==='pdf'); if(e) LetterView.openFile(j, e); };
  /* saves a PDF to Files; a re-made report replaces its earlier copy */
  const save = async (r, blob, name, from) => {
    if(!canSave()) return false;
    const old = FR.files(j, r).filter(e=>e.from==='generated');
    const e = await JobDocs.upload(j, new File([blob], name, {type:'application/pdf'}), 'foreman', from);
    r.files = (r.files||[]).filter(id=>!old.some(o=>o.id===id)).concat(e.id);
    for(const o of old){ try{ await QuotePdfs.remove(o); j.docFiles = j.docFiles.filter(x=>x!==o); }catch(_){} }
    changed(); return true;
  };
  const toPc = async (name, blob) => {
    const home = parentOf(j) || j, sub = '05 Labor & Timesheets';
    if(FileLayer.connected && home.folder && home.folder.status==='created'){
      try{ await FileLayer.writeFile([FileLayer.folderName(home), sub, name], blob); return ` and saved to ${FileLayer.folderName(home)}\\${sub}`; }catch(_){}
    }
    return '';
  };
  /* ---- the log ---- */
  const drawList = () => {
    const L = sorted();
    box().innerHTML = head('Log') + `
      ${undo ? `<div class="clundo" style="margin:0 0 10px"><span>Report for week ending ${esc(fdate(undo.r.week))} deleted</span><button type="button" class="btn ghost sm" id="frUndo">Undo</button></div>` : ''}
      <div class="rflist" role="list">${L.length ? L.map(r=>{ const [k, t] = status(r), fs = FR.files(j, r);
        const first = FR.secsOf(j, r).map(s=>String(r[s.k]||'').trim()).find(Boolean) || '';
        return `<div class="rfrow" role="listitem">
          <div class="rfm"><div class="rfsub">Week ending ${esc(fdate(r.week))}</div>
          <div class="rfdet"><span class="rfst rfst-${k}">${t}</span>${r.foreman?`<span>${esc(r.foreman)}</span>`:''}${first?`<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:320px">${esc(first.split('\n')[0])}</span>`:''}</div></div>
          <div class="rfra">${fs.some(e=>JobDocs.ext(e.name)==='pdf') ? `<button type="button" class="btn sm" data-frview="${esc(r.id)}">View</button>` : ''}<button type="button" class="btn sm" data-fropen="${esc(r.id)}">${ed?'Open':'Details'}</button></div></div>`; }).join('')
        : `<div class="njempty">No foreman's reports on this job yet. Make one here, or send the foreman a blank PDF and upload it when it comes back.</div>`}</div>
      <div class="rffoot"><button class="btn" id="frClose" style="margin-right:auto">Close</button>
        ${ed ? `<button class="btn" id="frQs" title="Pick the questions on this job's report">Questions</button>` : ''}<button class="btn" id="frBlank" title="Job name and number filled in, the rest blank. Downloads to send to the foreman.">Blank PDF to send</button>
        ${ed ? `<button class="btn" id="frUp">Upload a filled report</button><input type="file" id="frFile" accept=".pdf,application/pdf" hidden multiple><button class="btn primary" id="frAdd">＋ New report</button>` : ''}</div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
    $('#frX').onclick = close; $('#frClose').onclick = close;
    $('#frBlank').onclick = async ()=>{
      const b = $('#frBlank'); b.disabled = true;
      try{ const name = FR.fileName(j, null, true); FR.download(await FR.make(j, {}, true), name); toast('Downloaded ' + name); }
      catch(e){ toast('Could not make the blank: ' + (e.message||e)); }
      b.disabled = false;
    };
    if($('#frQs')) $('#frQs').onclick = ()=>drawQs(drawList);
    if($('#frUndo')) $('#frUndo').onclick = ()=>{ j.foremanReports.splice(Math.min(undo.i, j.foremanReports.length), 0, undo.r); undo = null; Store.save(); drawList(); };
    if($('#frAdd')) $('#frAdd').onclick = ()=>{ cur = FR.fresh(j); j.foremanReports.push(cur); undo = null; Store.save(); draw(); };
    if($('#frUp')){ $('#frUp').onclick = ()=>$('#frFile').click();
      $('#frFile').onchange = async e=>{
        const fl = Array.from(e.target.files||[]); e.target.value = ''; if(!fl.length || busy) return; busy = true;
        let n = 0, read = 0; const bad = [];
        for(const f of fl){
          try{
            if(!/\.pdf$/i.test(f.name)) throw new Error('not a PDF');
            const qs = FR.secs(j); let got = null; try{ got = await FR.read(f, qs); }catch(_){}
            const r = FR.fresh(j); r.src = 'upload'; r.foreman = ''; r.week = ''; r.date = '';
            if(got){ Object.assign(r, {foreman:got.foreman, week:got.week, date:got.date}); qs.forEach(s=>r[s.k] = got[s.k]); r.secs = qs; read++; }
            if(!r.week) r.week = FR.iso((f.name.match(/(\d{1,2}[-.]\d{1,2}[-.]\d{2,4})/)||[])[1]) || FR.today();
            if(canSave()){ const d = await JobDocs.upload(j, f, 'foreman', 'upload'); r.files = [d.id]; }
            else throw new Error("your login can't add files");
            j.foremanReports.push(r); n++;
          }catch(err){ bad.push(`${f.name}: ${JobDocs.why ? JobDocs.why(err) : (err.message||err)}`); }
        }
        busy = false; changed();
        toast(n ? `Saved ${n} report${n>1?'s':''} to Files` + (read < n ? ` · ${n-read} had no form fields to read` : '') + (bad.length ? ` · ${bad.length} failed` : '') : 'Not saved: ' + bad.join('; '));
        drawList();
      }; }
    box().querySelectorAll('[data-fropen]').forEach(b=>b.onclick = ()=>{ cur = j.foremanReports.find(r=>r.id===b.dataset.fropen); undo = null; draw(); });
    box().querySelectorAll('[data-frview]').forEach(b=>b.onclick = ()=>view(j.foremanReports.find(r=>r.id===b.dataset.frview)));
  };
  /* ---- one report ---- */
  const fitTa = t => { if(!t || !t.offsetWidth) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; };
  const fitHint = k => { const el = $('#frFit-'+k); if(!el) return; const v = String(cur[k]||'').trim(), f = v ? FR.fitOf(FR.secsOf(j, cur), cur, k) : null;
    el.classList.toggle('bad', !!(f && !f.ok));
    el.textContent = !f ? '' : f.ok ? (f.size < 10 ? `prints in smaller text (${f.size} pt) to fit` : '') : `too long for the page by about ${f.over} line${f.over>1?'s':''}`; };
  const draw = () => {
    if(!cur) return drawList();
    const r = cur, keepTop = box().scrollTop, ro = ed ? '' : 'disabled', [sk, st] = status(r), fs = FR.files(j, r);
    const v = k => esc(r[k]||'');
    box().innerHTML = head(r.week ? 'Week ending ' + fdate(r.week) : 'New') + `
      <div class="rfstrip"><span class="rfst rfst-${sk}">${st}</span>${r.made ? `<span>Made ${esc(fdate(String(r.made.at).slice(0,10)))}</span>` : r.src==='upload' ? '<span>Read from the uploaded PDF</span>' : r.sent ? `<span>Sent in by ${esc(typeof Cloud!=='undefined' ? Cloud.nameOf(r.sent.by) : (r.sent.by||''))} ${esc(fdate(String(r.sent.at||'').slice(0,10)))} · PDF not made yet</span>` : '<span>Not made yet</span>'}${fs.length ? `<button type="button" class="linkbtn" id="frSee">View PDF</button>` : ''}${ed ? `<button type="button" class="linkbtn" id="frQs2">Questions (${FR.secsOf(j, r).length})</button>` : ''}<button type="button" class="linkbtn" id="frAll">All reports (${j.foremanReports.length})</button></div>
      <div class="form ltform rfgrid frg3">
        <div class="f"><label for="frForeman">Foreman</label><input id="frForeman" value="${v('foreman')}" placeholder="Name" autocomplete="name" ${ro}></div>
        <div class="f"><label for="frWeek">Week ending</label><input type="date" id="frWeek" value="${v('week')}" ${ro}></div>
        <div class="f"><label for="frDate">Date</label><input type="date" id="frDate" value="${v('date')}" ${ro}></div>
        ${FR.secsOf(j, r).map(s=>`<div class="f wide"><label class="frsec" for="frT-${s.k}">${esc(s.t)}<span class="frfit" id="frFit-${s.k}" aria-live="polite"></span></label>${s.note ? `<span class="frnote">${esc(s.note)}</span>` : ''}<textarea id="frT-${s.k}" class="frta" rows="4" ${ro}>${v(s.k)}</textarea></div>`).join('')}
      </div>
      <div class="rffoot">${ed ? `<button class="btn ghost rfdel" id="frDel" type="button">Delete</button>` : ''}<button class="btn" id="frClose" style="margin-right:auto">Close</button>
        <button class="btn" id="frPrev">Preview</button>${ed ? `<button class="btn primary" id="frGo">${r.made || r.src==='upload' ? 'Make PDF again' : 'Make PDF'}</button>` : ''}</div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin'); box().scrollTop = keepTop;
    requestAnimationFrame(()=>FR.secsOf(j, r).forEach(s=>{ fitTa($('#frT-'+s.k)); fitHint(s.k); }));
    $('#frX').onclick = close; $('#frClose').onclick = close;
    $('#frAll').onclick = ()=>{ cur = null; drawList(); };
    if($('#frQs2')) $('#frQs2').onclick = ()=>drawQs(draw);
    if($('#frSee')) $('#frSee').onclick = ()=>view(r);
    const subLine = extra => [String(jid(j)||'').toUpperCase(), j.name, extra].filter(Boolean).join(' · ');
    $('#frPrev').onclick = async ()=>{
      const b = $('#frPrev'); b.disabled = true; b.textContent = 'Making…';
      try{ const name = FR.fileName(j, r); LetterView.openMade({title: name.replace(/\.pdf$/,''), sub: subLine('Preview, not saved yet'), pdf: {blob: await FR.make(j, r), name}, word: null}); }
      catch(e){ toast('Could not make the preview: ' + (e.message||e)); }
      b.disabled = false; b.textContent = 'Preview';
    };
    if(!ed) return;
    const bind = (id, k, redraw) => { const el = $('#'+id); if(!el) return;
      el.oninput = ()=>{ r[k] = el.value; if(el.tagName==='TEXTAREA'){ fitTa(el); fitHint(k); } };
      el.onchange = ()=>{ r[k] = el.tagName==='TEXTAREA' ? el.value.replace(/\s+$/,'') : el.value.trim(); Store.save(); if(redraw) draw(); }; };
    bind('frForeman','foreman'); bind('frWeek','week',true); bind('frDate','date');
    FR.secsOf(j, r).forEach(s=>bind('frT-'+s.k, s.k));
    $('#frForeman').addEventListener('change', ()=>{ try{ localStorage.setItem('frForeman', r.foreman||''); }catch(_){} });
    if(typeof Contacts!=='undefined') Contacts.bind($('#frForeman'), {});
    $('#frDel').onclick = ()=>{ const i = j.foremanReports.indexOf(r); if(i<0) return; j.foremanReports.splice(i,1); undo = {r, i}; cur = null; Store.save(); drawList(); };
    $('#frGo').onclick = async ()=>{
      const b = $('#frGo'), label = b.textContent; b.disabled = true; b.textContent = 'Making…';
      try{
        const name = FR.fileName(j, r), blob = await FR.make(j, r);
        r.made = {at:new Date().toISOString(), name}; r.src = 'app'; r.secs = FR.secsOf(j, r).map(x=>Object.assign({}, x)); Store.save();
        let where = 'Made' + await toPc(name, blob);
        try{ if(await save(r, blob, name, 'generated')) where += ', saved to Files'; }catch(err){ toast('Report made, but its copy was not saved to Files: ' + JobDocs.why(err)); }
        toast(where + ': ' + name);
        LetterView.openMade({title: name.replace(/\.pdf$/,''), sub: subLine('Made ' + fdate(FR.today())), pdf: {blob, name}, word: null});
        draw();
      }catch(e){ toast('Could not make the report: ' + (e.message||e)); b.disabled = false; b.textContent = label; }
    };
  };
  /* ---- this job's questions (v0.90) ---- */
  const drawQs = back => {
    const L = FR.secs(j), have = new Set(L.map(x=>x.t.toLowerCase()));
    const put = list => { j.frSecs = list; if(cur) delete cur.secs; Store.save(); drawQs(back); };
    const full = L.length >= FR.MAXQ;
    const std = FR.SEC.filter(x=>!L.some(y=>y.k===x.k)), com = FR.COMMON.filter(t=>!have.has(t.toLowerCase()));
    box().innerHTML = head('Questions') + `
      <p class="frhelp">These questions print on this job's report, in this order, sharing one page. Reports already made keep the questions they were made with.</p>
      <ol class="frqs">${L.map((x,i)=>`<li class="frq"><span class="frqn">${i+1}</span><span class="frqt">${esc(x.t)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span>
        <span class="frqb"><button type="button" class="btn sm" data-qup="${i}" ${i? '' : 'disabled'} aria-label="Move up">↑</button><button type="button" class="btn sm" data-qdn="${i}" ${i<L.length-1 ? '' : 'disabled'} aria-label="Move down">↓</button><button type="button" class="btn sm ghost" data-qrm="${i}" ${L.length>1 ? '' : 'disabled'} aria-label="Remove ${esc(x.t)}">✕</button></span></li>`).join('')}</ol>
      ${full ? `<div class="frqmeta">The page holds ${FR.MAXQ} questions. Remove one to add another.</div>` : `<div class="frqadd">
        <select id="frQpick" aria-label="Add a question"><option value="">＋ Add a question…</option>
          ${std.length ? `<optgroup label="Standard">${std.map(x=>`<option value="s:${esc(x.k)}">${esc(x.t)}</option>`).join('')}</optgroup>` : ''}
          ${com.length ? `<optgroup label="Common questions">${com.map(t=>`<option value="c:${esc(t)}">${esc(t)}</option>`).join('')}</optgroup>` : ''}
          <option value="own">Type your own…</option></select>
        <input id="frQown" placeholder="Type the question" maxlength="90" hidden><button type="button" class="btn" id="frQadd" hidden>Add</button></div>`}
      <div class="frqmeta">${L.length} of ${FR.MAXQ}${j.frSecs && j.frSecs.length ? ` · <button type="button" class="linkbtn" id="frQreset">Back to the 4 standard questions</button>` : ''}</div>
      <div class="rffoot"><button class="btn" id="frClose" style="margin-right:auto">Close</button><button class="btn primary" id="frQdone">Done</button></div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
    $('#frX').onclick = close; $('#frClose').onclick = close; $('#frQdone').onclick = ()=>back();
    box().querySelectorAll('[data-qup]').forEach(b=>b.onclick = ()=>{ const i = +b.dataset.qup; [L[i-1], L[i]] = [L[i], L[i-1]]; put(L); });
    box().querySelectorAll('[data-qdn]').forEach(b=>b.onclick = ()=>{ const i = +b.dataset.qdn; [L[i+1], L[i]] = [L[i], L[i+1]]; put(L); });
    box().querySelectorAll('[data-qrm]').forEach(b=>b.onclick = ()=>{ L.splice(+b.dataset.qrm, 1); put(L); });
    if($('#frQreset')) $('#frQreset').onclick = ()=>{ j.frSecs = []; if(cur) delete cur.secs; Store.save(); drawQs(back); };
    const pick = $('#frQpick'); if(!pick) return;
    const own = $('#frQown'), add = $('#frQadd');
    const addOwn = ()=>{ const x = FR.newSec(L, own.value); if(!x) return own.focus(); L.push(x); put(L); };
    pick.onchange = ()=>{
      const v = pick.value; if(!v) return;
      if(v==='own'){ own.hidden = false; add.hidden = false; own.focus(); return; }
      if(v.startsWith('s:')){ const x = FR.SEC.find(y=>y.k===v.slice(2)); if(x){ L.push(Object.assign({}, x)); put(L); } return; }
      const x = FR.newSec(L, v.slice(2)); if(x){ L.push(x); put(L); }
    };
    add.onclick = addOwn; own.onkeydown = e=>{ if(e.key==='Enter'){ e.preventDefault(); addOwn(); } };
  };
  if(cur) draw(); else drawList();
  $('#pick').classList.add('open');
}
window.openForemanReport = openForemanReport;
