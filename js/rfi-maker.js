/* ---------------- v0.72 RFI maker ----------------
   Fills the company RFI form (REQUEST FOR INFORMATION/CLARIFICATION, REV 2 03/11/2015) for a job,
   the same way the quote letter maker fills the blank quote letter:
   - RfiTpl: the blank .docx, uploaded once (Settings > RFI form, or inside the RFI window) and kept
     for everyone in the workspace files collection (docs rfi-meta / rfi-N) + this device (IDB 'rfiTemplate').
     Each RFI is a filled copy; the blank itself is never changed.
   - Word: the form's own FORMTEXT fields and check boxes get the answers, so the Word file is still the
     fillable form. The "Information Requested" text is wrapped onto the form's ruled lines; extra lines
     are added as more ruled rows (so a long question runs onto page 2 the way it would by hand).
   - PDF: drawn in the browser with pdf-lib to the form's layout (positions measured from the form),
     logo taken from the uploaded blank, so it matches the Word file line for line.
   - Saved on the job: j.rfis = [{id, no, date, to, from, phone, fax, project, subject, reply, other,
     costTbd, cost, schedTbd, sched, dwg, spec, info, resp:{from, date, phone, text}, made:{at, name}}].
     Made files go to the job's Files card (kind 'rfi', "RFIs" chip) and the PC job folder
     02 Drawings & Specs when it is connected.                                                        */
const RfiTpl = {
  W: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  cloud(){ return RecapTpl.cloud(); },
  async get(){
    const local = await IDB.get('rfiTemplate').catch(()=>null), col = this.cloud();
    if(!col) return local || null;
    const meta = await col.doc('rfi-meta').get().catch(()=>null);
    if(!meta || !meta.exists) return local || null;
    const md = meta.data();
    if(local && local.at === md.at) return local;
    let s = ''; for(let i=0;i<md.parts;i++){ const d = await col.doc('rfi-'+i).get(); s += d.data().b64; }
    const rec = {name:md.name, at:md.at, size:md.size, by:md.by||'', buf:RecapTpl.unb64(s)};
    await IDB.set('rfiTemplate', rec).catch(()=>{}); return rec;
  },
  async upload(file){
    const buf = await file.arrayBuffer(); await this.parts(buf);
    const rec = {name:file.name, at:new Date().toISOString(), size:buf.byteLength, by:(typeof Cloud!=='undefined' && Cloud.email) || '', buf};
    const col = this.cloud();
    if(col){
      const s = RecapTpl.b64(buf), N = 700000, parts = Math.ceil(s.length/N);
      for(let i=0;i<parts;i++) await col.doc('rfi-'+i).set({b64: s.slice(i*N,(i+1)*N)});
      await col.doc('rfi-meta').set({name:rec.name, at:rec.at, size:rec.size, by:rec.by, parts});
    }
    await IDB.set('rfiTemplate', rec); return rec;
  },
  /* field helpers (legacy Word form fields: FORMTEXT / FORMCHECKBOX) */
  kids(el, n){ return Array.from(el ? el.children : []).filter(e=>e.localName===n); },
  fld(r){ return this.kids(r,'fldChar')[0] || null; },
  isBegin(r, kind){ const f = this.fld(r); if(!f || f.getAttributeNS(this.W,'fldCharType')!=='begin') return false;
    const ff = this.kids(f,'ffData')[0]; return !!ff && this.kids(ff, kind).length>0; },
  fields(root, kind){ return Array.from(root.getElementsByTagNameNS(this.W,'r')).filter(r=>this.isBegin(r, kind)); },
  /* the runs of a field: [begin, ..., separate, (result runs), end] */
  span(begin){
    const out = {sep:null, end:null, result:[]}; let n = begin.nextElementSibling;
    for(; n; n = n.nextElementSibling){
      if(n.localName!=='r') continue;
      const f = this.fld(n), t = f && f.getAttributeNS(this.W,'fldCharType');
      if(t==='separate'){ out.sep = n; continue; }
      if(t==='end'){ out.end = n; break; }
      if(out.sep) out.result.push(n);
    }
    return out;
  },
  getField(begin){ const s = this.span(begin); return s.result.map(r=>Array.from(r.getElementsByTagNameNS(this.W,'t')).map(t=>t.textContent).join('')).join('').replace(/ /g,' ').trim(); },
  setField(begin, text){
    const W = this.W, d = begin.ownerDocument, s = this.span(begin);
    if(!s.sep || !s.end) return;
    s.result.forEach(r=>r.remove());
    const r = d.createElementNS(W,'w:r'), rp = this.kids(s.sep,'rPr')[0];
    if(rp) r.appendChild(rp.cloneNode(true));
    const t = d.createElementNS(W,'w:t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    t.textContent = text ? String(text) : '     ';   // empty = Word's own 5 blank spaces
    r.appendChild(t); s.end.before(r);
  },
  getBox(begin){ const cb = begin.getElementsByTagNameNS(this.W,'checkBox')[0]; if(!cb) return false;
    const c = this.kids(cb,'checked')[0] || this.kids(cb,'default')[0]; return !!c && c.getAttributeNS(this.W,'val')!=='0' && c.getAttributeNS(this.W,'val')!=='false'; },
  setBox(begin, on){
    const W = this.W, cb = begin.getElementsByTagNameNS(W,'checkBox')[0]; if(!cb) return;
    ['default','checked'].forEach(n=>{ let e = this.kids(cb, n)[0]; if(!e){ e = begin.ownerDocument.createElementNS(W,'w:'+n); cb.appendChild(e); } e.setAttributeNS(W,'w:val', on ? '1' : '0'); });
  },
  rowOf(el){ while(el && el.localName!=='tr') el = el.parentNode; return el; },
  /* opens the blank and finds its two field tables (REQUEST and RESPONSE) */
  async parts(buf){
    let ents; try{ ents = Zip.read(buf); }catch(_){ throw new Error('That file is not a Word document (.docx).'); }
    const ent = ents.find(x=>x.name==='word/document.xml');
    if(!ent) throw new Error('That file is not a Word document (.docx).');
    const doc = new DOMParser().parseFromString(await Zip.text(ent), 'application/xml');
    const body = doc.getElementsByTagNameNS(this.W,'body')[0];
    const all = Array.from(body.getElementsByTagNameNS(this.W,'t')).map(t=>t.textContent).join('');
    const tbls = this.kids(body,'tbl').filter(t=>this.fields(t,'textInput').length);
    if(!/REQUEST FOR INFORMATION/i.test(all) || tbls.length<2) throw new Error("This doesn't look like the RFI form: it needs the REQUEST and RESPONSE sections with their fill-in boxes.");
    const req = tbls[0], resp = tbls[1];
    if(this.fields(req,'textInput').length<13 || this.fields(req,'checkBox').length<5 || this.fields(resp,'textInput').length<3)
      throw new Error("This doesn't look like the RFI form (REV 2): some of its fill-in boxes are missing.");
    return {ents, ent, doc, body, req, resp};
  },
  KEYS: ['date','no','to','from','phone','fax','project','subject','cost','dwg','sched','spec'],
  /* R = wrapped values (RfiPdf.prep). Returns {blob, ents} */
  async build(tpl, R){
    const P = await this.parts(tpl.buf), W = this.W;
    // more ruled rows when the text needs them (copies of the last one)
    const grow = (tbl, fixed, need) => { const f = this.fields(tbl,'textInput'), have = f.length - fixed;
      for(let k=have; k<need; k++){ const tr = this.rowOf(this.fields(tbl,'textInput').pop()); tr.after(tr.cloneNode(true)); } };
    grow(P.req, 12, R.info.length); grow(P.resp, 3, R.resp.lines.length);
    const fq = this.fields(P.req,'textInput');
    this.KEYS.forEach((k,i)=>this.setField(fq[i], R[k]));
    fq.slice(12).forEach((b,i)=>this.setField(b, R.info[i]||''));
    const fr = this.fields(P.resp,'textInput');
    ['from','date','phone'].forEach((k,i)=>this.setField(fr[i], R.resp[k]));
    fr.slice(3).forEach((b,i)=>this.setField(b, R.resp.lines[i]||''));
    const cb = this.fields(P.req,'checkBox');
    this.setBox(cb[0], R.reply==='same'); this.setBox(cb[1], R.reply==='next'); this.setBox(cb[2], R.reply==='other');
    this.setBox(cb[3], !!R.costTbd); this.setBox(cb[4], !!R.schedTbd);
    // the blank names every box "Check1"; give each its own name so other apps (LibreOffice, Google Docs) don't tie them together
    cb.forEach((b,i)=>{ const nm = b.getElementsByTagNameNS(W,'name')[0]; if(nm) nm.setAttributeNS(W,'w:val','Check'+(i+1)); });
    // "Other" text goes on the line after the Other box
    const tr = this.rowOf(cb[2]), tcs = tr ? this.kids(tr,'tc') : [], last = tcs[tcs.length-1], p = last && this.kids(last,'p')[0];
    if(p && R.reply==='other' && R.other){ const r = P.doc.createElementNS(W,'w:r'), t = P.doc.createElementNS(W,'w:t');
      t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); t.textContent = R.other; r.appendChild(t); p.appendChild(r); }
    let xml = new XMLSerializer().serializeToString(P.doc);
    if(!xml.startsWith('<?xml')) xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + xml;
    await Zip.setText(P.ent, xml);
    // footer: PRINTED date and the file name, as Word shows them once its fields update
    for(const fe of P.ents.filter(x=>/^word\/footer\d*\.xml$/.test(x.name))){
      let fx = await Zip.text(fe);
      const put = (code, v) => { fx = fx.replace(new RegExp(`(${code}[^<]*</w:instrText>[\\s\\S]*?fldCharType="separate"/>[\\s\\S]*?<w:t(?: [^>]*)?>)([^<]*)(</w:t>)`), (m,a,b,c)=>a + v.replace(/&/g,'&amp;').replace(/</g,'&lt;') + c); };
      put('FILENAME', R.fileName.toUpperCase() + '.DOCX'); put('DATE', R.printed);
      await Zip.setText(fe, fx);
    }
    return {blob: new Blob([await Zip.write(P.ents).arrayBuffer()], {type:DOC_TYPES.docx}), ents: P.ents};
  },
  /* reads a filled RFI .docx back (for viewing a Word-only copy as PDF pages) */
  async read(u8){
    const P = await this.parts(u8 instanceof ArrayBuffer ? u8 : u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
    const fq = this.fields(P.req,'textInput'), fr = this.fields(P.resp,'textInput'), cb = this.fields(P.req,'checkBox');
    const R = {}; this.KEYS.forEach((k,i)=>R[k] = this.getField(fq[i]));
    R.info = fq.slice(12).map(b=>this.getField(b));
    R.resp = {from:this.getField(fr[0]), date:this.getField(fr[1]), phone:this.getField(fr[2]), lines: fr.slice(3).map(b=>this.getField(b))};
    R.reply = this.getBox(cb[0]) ? 'same' : this.getBox(cb[1]) ? 'next' : this.getBox(cb[2]) ? 'other' : '';
    R.costTbd = this.getBox(cb[3]); R.schedTbd = this.getBox(cb[4]);
    const tr = this.rowOf(cb[2]), tcs = tr ? this.kids(tr,'tc') : [];
    R.other = tcs.length ? Array.from(tcs[tcs.length-1].getElementsByTagNameNS(this.W,'t')).map(t=>t.textContent).join('').trim() : '';
    // the file name and printed date the footer carries
    R.fileName = 'RFI'; R.printed = new Date().toLocaleDateString('en-US');
    const fe = P.ents.find(x=>/^word\/footer\d*\.xml$/.test(x.name));
    if(fe){ const fx = await Zip.text(fe), g = code => { const m = fx.match(new RegExp(`${code}[^<]*</w:instrText>[\\s\\S]*?fldCharType="separate"/>[\\s\\S]*?<w:t(?: [^>]*)?>([^<]*)</w:t>`)); return m ? m[1].replace(/&amp;/g,'&').replace(/&lt;/g,'<') : ''; };
      const fnm = g('FILENAME'), pd = g('DATE'); if(fnm) R.fileName = fnm.replace(/^.*[\\/]/,'').replace(/\.DOCX?$/i,''); if(pd) R.printed = pd; }
    return {R, ents: P.ents};
  },
  async box(){
    const el = $('#rfBox'); if(!el) return;
    const t = await this.get().catch(()=>null);
    el.innerHTML = `<div class="note">${t ? `✓ Using <b>${esc(t.name)}</b> (${Math.round(t.size/1024)} KB, uploaded ${new Date(t.at).toLocaleDateString()}). Each RFI is a filled copy of it; this file itself is never changed.` : 'Upload your blank RFI form once (RFI.doc.docx, the REQUEST FOR INFORMATION/CLARIFICATION form). The app fills a copy of it for each RFI.'}</div>
      <div style="margin-top:6px"><button class="btn sm" id="rfUp">${t?'Upload a new version':'Upload blank RFI form'}</button><input type="file" id="rfFile" accept=".docx" hidden></div>`;
    $('#rfUp').onclick = ()=>$('#rfFile').click();
    $('#rfFile').onchange = async e=>{ const f = e.target.files[0]; if(!f) return;
      try{ await this.upload(f); toast('RFI form saved'); this.box(); }catch(err){ toast(err.message||String(err)); } };
  }
};

/* ---------------- RFI as PDF ----------------
   The form drawn to its own measurements (US Letter, 1" sides, Arial 11 = Liberation Sans, the same
   widths, so lines break where Word breaks them). Rows are laid out top to bottom; a row that would
   cross the bottom margin moves to the next page, like Word moves a table row.                     */
const RfiPdf = {
  SZ: 11, LH: 12.65, BOT: 734.4, TOP2: 36,
  W_INFO1: 251.1, W_LINE: 468,             // text width of the first info line (beside its label) and of a full ruled line
  fk: null,
  /* text widths: the PDF fonts when they load (web app), else the browser's Arial */
  async metrics(){
    if(this.fk) return this.fk;
    try{
      const L = await LetterPdf.load(), f = window.fontkit.create(L.sr), u = f.unitsPerEm;
      const cache = new Map();
      const w = (t, sz) => { let a = 0; for(const ch of String(t)){ let g = cache.get(ch); if(g==null){ g = f.glyphForCodePoint(ch.codePointAt(0)).advanceWidth; cache.set(ch, g); } a += g; } return a / u * sz; };
      return this.fk = {w, real:true};
    }catch(_){
      const c = document.createElement('canvas').getContext('2d');
      return {w:(t, sz)=>{ c.font = `${sz}pt Arial, "Liberation Sans", Helvetica, sans-serif`; return c.measureText(String(t)).width * 0.75; }, real:false};
    }
  },
  /* greedy word wrap; first line can be narrower. Typed line breaks are kept. */
  wrap(text, w1, w2, M, sz = this.SZ){
    const out = [], paras = String(text||'').replace(/\r/g,'').split('\n');
    const fit = w => w * 0.985;          // a hair of room so Word never wraps a line we fit
    paras.forEach(pa=>{
      const words = pa.split(/ +/).filter(x=>x!==''); let line = '';
      const width = () => fit(out.length ? w2 : w1);
      if(!words.length){ out.push(''); return; }
      words.forEach(wd=>{
        const t = line ? line + ' ' + wd : wd;
        if(M.w(t, sz) <= width()){ line = t; return; }
        if(line){ out.push(line); line = ''; }
        while(M.w(wd, sz) > width()){ let k = wd.length; while(k>1 && M.w(wd.slice(0,k), sz) > width()) k--; out.push(wd.slice(0,k)); wd = wd.slice(k); }
        line = wd;
      });
      out.push(line);
    });
    while(out.length && out[out.length-1]==='') out.pop();
    return out;
  },
  /* the RFI as it prints: wrapped info / response lines, at least as many as the blank form has */
  async prep(f, opt = {}){
    const M = await this.metrics(), q = s => smartQ(String(s||'').trim());
    const info = this.wrap(q(f.info), this.W_INFO1, this.W_LINE, M), rl = this.wrap(q((f.resp||{}).text), this.W_LINE, this.W_LINE, M);
    while(info.length < 6) info.push(''); while(rl.length < 4) rl.push('');
    const d = s => s ? letterDate(s) : '';
    return {date: d(f.date), no: q(f.no), to: q(f.to), from: q(f.from), phone: q(f.phone), fax: q(f.fax), project: q(f.project), subject: q(f.subject),
      reply: f.reply||'', other: f.reply==='other' ? q(f.other) : '', costTbd: !!f.costTbd, cost: f.costTbd && !f.cost ? '' : q(f.cost), schedTbd: !!f.schedTbd, sched: q(f.sched),
      dwg: q(f.dwg), spec: q(f.spec), info, resp:{from: q((f.resp||{}).from), date: d((f.resp||{}).date), phone: q((f.resp||{}).phone), lines: rl},
      fileName: opt.fileName || 'RFI', printed: opt.printed || new Date().toLocaleDateString('en-US')};
  },
  /* how many pages it runs to (for the hint under the text box) */
  pages(R){ return this.layout(R, null).pages; },
  async make(R, ents){
    const L = await LetterPdf.load(), {PDFDocument: PD, rgb: RGB} = window.PDFLib;
    const pdf = await PD.create(); pdf.registerFontkit(window.fontkit);
    const opt = {subset:true, features:{kern:false, liga:false, clig:false, calt:false}};
    const F = {r: await pdf.embedFont(L.sr, opt), b: await pdf.embedFont(L.sb, opt)};
    let logo = null;
    const media = (ents||[]).find(x=>/^word\/media\/image\d+\.(jpe?g|png)$/i.test(x.name));
    if(media){ try{ const raw = media.method===0 ? media.data : await Zip.pipe(media.data, new DecompressionStream('deflate-raw'));
      logo = /\.png$/i.test(media.name) ? await pdf.embedPng(raw) : await pdf.embedJpg(raw); }catch(_){} }
    this.layout(R, {pdf, F, logo, RGB});
    pdf.setTitle('RFI ' + (R.no||'') + (R.subject ? ' - ' + R.subject : '')); pdf.setAuthor('Action Electrical & Mechanical Contractors'); pdf.setCreator('Action Project PRO');
    return new Blob([await pdf.save()], {type:'application/pdf'});
  },
  /* one pass that both measures (D null) and draws */
  layout(R, D){
    const H = 792, black = D ? D.RGB(0,0,0) : null, white = D ? D.RGB(1,1,1) : null, SZ = this.SZ, LH = this.LH;
    const safe = t => String(t||'').replace(/[  ]/g,' ').replace(/[^\x20-\x7e -ɏ–—‘’“”•…°½¼¾]/g,'');
    const pages = []; let pg = null, y = 0;
    const newPage = () => { pg = D ? D.pdf.addPage([612, H]) : null; pages.push(pg); y = this.TOP2; };
    const text = (t, x, base, sz = SZ, bold = false, color = black, align = 'left') => { if(!D || !t) return; const f = bold ? D.F.b : D.F.r, s = safe(t);
      const w = f.widthOfTextAtSize(s, sz); pg.drawText(s, {x: align==='right' ? x - w : x, y: H - base, size: sz, font: f, color}); };
    const hline = (x0, x1, yy, th = 0.5) => { if(D) pg.drawLine({start:{x:x0, y:H-yy}, end:{x:x1, y:H-yy}, thickness:th, color:black}); };
    const box = (x, top, on) => { if(!D) return; pg.drawRectangle({x, y:H-top-9, width:9, height:9, borderWidth:0.6, borderColor:black});
      if(on){ pg.drawLine({start:{x:x+1.2, y:H-top-1.2}, end:{x:x+7.8, y:H-top-7.8}, thickness:0.9, color:black}); pg.drawLine({start:{x:x+1.2, y:H-top-7.8}, end:{x:x+7.8, y:H-top-1.2}, thickness:0.9, color:black}); } };
    const W = D ? D.F.r : null, tw = (t, sz = SZ) => W ? W.widthOfTextAtSize(safe(t), sz) : String(t).length * sz * 0.5;
    // a cell's text wrapped to its width (only matters for very long single entries)
    const cellLines = (t, w) => { if(!t) return ['']; if(!W) return [t]; const out = []; let line = '';
      String(t).split(/ +/).forEach(wd=>{ const s = line ? line + ' ' + wd : wd; if(tw(s) <= w || !line) line = s; else { out.push(line); line = wd; } }); out.push(line); return out; };
    // a table row: min height, cells [{x0, x1, label?, text?, under?}], drawn bottom-aligned like the form
    const row = (minH, cells, extra) => {
      let h = minH; const prepared = cells.map(c=>{ const ls = c.text!=null ? cellLines(c.text, c.x1 - c.x0 - 10.8) : null; if(ls) h = Math.max(h, ls.length*LH + 1); return Object.assign({ls}, c); });
      if(y + h > this.BOT) newPage();
      const bottom = y + h;
      prepared.forEach(c=>{
        if(c.label) text(c.label, c.right ? c.x1 - 5.4 : c.x0 + 5.4, bottom - 2.66, c.sz || SZ, false, black, c.right ? 'right' : 'left');
        if(c.ls) c.ls.forEach((t,i)=>text(t, c.x0 + 5.4, bottom - 2.66 - (c.ls.length-1-i)*LH));
        if(c.under) hline(c.x0, c.x1, bottom);
      });
      if(extra) extra(bottom);
      y = bottom;
    };
    const bar = (label, before, after) => { const h = before + 12.7 + after; if(y + h > this.BOT) newPage();
      const top = y + before; if(D) pg.drawRectangle({x:71.95, y:H-top-12.7, width:468, height:12.7, color:black}); text(label, 72.1, top + 10.34, SZ, true, white); y += h; };
    // ---- page 1 header: logo + title + heavy rule
    newPage();
    if(D && D.logo) pg.drawImage(D.logo, {x:72, y:H-35.95-108, width:268.5, height:108});
    else text('ACTION ELECTRICAL & MECHANICAL CONTRACTORS', 72, 100, 12, true);
    ['REQUEST FOR','INFORMATION/','CLARIFICATION'].forEach((t,i)=>text(t, 540, 103.74 + i*18.45, 16, true, black, 'right'));
    hline(66.6, 545.4, 144.85, 1.5);
    y = 158.15;
    // ---- REQUEST
    const X0 = 66.6, XL = 117.15, XM = 319.6, XN = 373.6, X1 = 545.4;
    bar('REQUEST', 0, 0.3);
    row(21.6, [{x0:X0, x1:XL, label:'Date:'}, {x0:XL, x1:XM, text:R.date, under:true}, {x0:XM, x1:XN, label:'No.:', right:true}, {x0:XN, x1:X1, text:R.no, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'To:'}, {x0:XL, x1:X1, text:R.to, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'From:'}, {x0:XL, x1:X1, text:R.from, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'Phone:'}, {x0:XL, x1:XM, text:R.phone, under:true}, {x0:XM, x1:XN, label:'Fax:', right:true}, {x0:XN, x1:X1, text:R.fax, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'Project:'}, {x0:XL, x1:X1, text:R.project, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'Subject:'}, {x0:XL, x1:X1, text:R.subject, under:true}]);
    row(21.6, [{x0:X0, x1:346.5, label:'Reply Requested:'}, {x0:346.5, x1:X1, text:R.other, under:true}], b=>{
      [[166.8,'Same Day',177.15,'same'],[236.1,'Next Day',246.45,'next'],[302.6,'Other',312.95,'other']].forEach(([bx, t, tx, k])=>{ box(bx, b - 10.8, R.reply===k); text(t, tx, b - 2.66, 10); }); });
    const impact = (lab, ref, tbd, val, refVal, h2) => {
      row(28.8, [{x0:X0, x1:270, label:lab}, {x0:283.5, x1:X1, label:ref}]);
      row(h2, [{x0:121.5, x1:270, text:val, under:true}, {x0:283.5, x1:X1, text:refVal, under:true}], b=>{ box(73.25, b - 10.55, tbd); text('TBD or', 83.6, b - 2.41, 10); });
    };
    impact('Potential Cost Impact:', 'Drawing Reference:', R.costTbd, R.cost, R.dwg, 15.1);
    impact('Potential Schedule Impact:', 'Specification Reference:', R.schedTbd, R.sched, R.spec, 14.85);
    row(28.8, [{x0:X0, x1:283.5, label:'Information Requested and Suggestions:'}, {x0:283.5, x1:X1, text:R.info[0]||'', under:true}]);
    R.info.slice(1).forEach(t=>row(21.6, [{x0:X0, x1:X1, text:t, under:true}]));
    // ---- RESPONSE
    bar('RESPONSE', 15.4, 6.3);
    row(21.6, [{x0:X0, x1:XL, label:'From:'}, {x0:XL, x1:X1, text:R.resp.from, under:true}]);
    row(21.6, [{x0:X0, x1:XL, label:'Date:'}, {x0:XL, x1:XM, text:R.resp.date, under:true}, {x0:XM, x1:XN, label:'Phone:', right:true}, {x0:XN, x1:X1, text:R.resp.phone, under:true}]);
    R.resp.lines.forEach(t=>row(21.6, [{x0:X0, x1:X1, text:t, under:true}]));
    // ---- footer on every page
    if(D) pages.forEach((p,i)=>{ pg = p;
      text('REV 2 – 03/11/2015', 72.1, 752.85, 7); text('PRINTED – ' + R.printed, 72.1, 760.9, 7);
      const pt = `PAGE ${i+1} OF ${pages.length}`, room = 540 - tw(pt, 7) - 14 - 72.1;
      let fn = String(R.fileName).toUpperCase() + '.DOCX'; if(tw(fn, 7) > room){ while(fn.length>4 && tw(fn + '…', 7) > room) fn = fn.slice(0,-1); fn += '…'; }
      text(fn, 72.1, 768.95, 7); text(pt, 540, 768.95, 7, false, black, 'right'); });
    return {pages: pages.length};
  }
};

/* ---------------- the RFI window ---------------- */
const RFI_CO = {phone:'(404) 799-3551', fax:'(404) 799-9983'};
function rfiFileName(j, f){
  const id = String(j.jobNo || j.sv || '').trim(), no = String(f.no||'').trim();
  const sub = String(f.subject||'').trim().slice(0, 60).replace(/[.,;:\s]+$/,'');
  return safeName([id, j.name, 'RFI ' + (no || '___')].filter(Boolean).join(' ') + (sub ? ' - ' + sub : ''));
}
function rfiNextNo(j){
  const home = parentOf(j) || j, all = [home].concat(Store.jobs.filter(x=>x.parentId===home.id));
  let n = 0; all.forEach(x=>(x.rfis||[]).forEach(r=>{ const k = parseInt(String(r.no||'').replace(/\D/g,''), 10); if(k>n) n = k; }));
  return String(n+1).padStart(3,'0');
}
function rfiNew(j){
  const iso = (()=>{ const d = new Date(); return new Date(d - d.getTimezoneOffset()*6e4).toISOString().slice(0,10); })();
  const home = parentOf(j) || j, last = (j.rfis||[]).slice(-1)[0] || (home.rfis||[]).slice(-1)[0];
  let me = {}; try{ me = JSON.parse(localStorage.getItem('rfiFrom')||'{}'); }catch(_){}
  const addr = (j.letter && j.letter.address) || (home.letter && home.letter.address) || '';
  const co = String(addr).split(/\r?\n/).map(s=>s.trim()).filter(Boolean)[0] || '';
  const id = String(home.jobNo || home.sv || '').trim();
  return {id:'rfi' + Date.now().toString(36) + Math.random().toString(36).slice(2,5), no: rfiNextNo(j), date: iso,
    to: last ? last.to : co, from: last ? last.from : (me.from||''), phone: last ? last.phone : (me.phone||RFI_CO.phone), fax: last ? last.fax : (me.fax!=null ? me.fax : RFI_CO.fax),
    project: last ? last.project : [home.name, id].filter(Boolean).join(' – '), subject:'', reply:'', other:'', costTbd:true, cost:'', schedTbd:true, sched:'', dwg:'', spec:'', info:'',
    resp:{from:'', date:'', phone:'', text:''}, made:null, at:new Date().toISOString()};
}
function rfiFiles(j, f){ const b = rfiFileName(j, f).toLowerCase(); return docsOf(j).filter(e=>LetterView.base(e.name).toLowerCase()===b); }

/* v0.73 "Paste a list": splits pasted text into RFIs. Numbered items (1. 1) RFI 1: #1), bullets, or
   blank-line paragraphs each start one; plain lines each make one. A short lead-in ("Water pipe spec. ..."
   or "Licensure: ...") becomes the subject, otherwise the first words do. A "To: ..." line fills To. */
function rfiParseList(text){
  const lines = String(text||'').replace(/\r/g,'').split('\n');
  let to = '';
  const NUM = /^\s*(?:(?:RFI|Item|Question|Q)\s*#?\s*\d+\s*[.):\-–]?|#?\d{1,3}\s*[.)\]:–-](?!\d)|[-•*▪●◦]\s|\(\d{1,3}\)|[a-z][.)]\s)\s*/i;
  const body = [];
  lines.forEach(l=>{ const m = l.match(/^\s*To:\s*(.+)$/i); if(m && !to){ to = m[1].replace(/\s+From:.*$/i,'').trim(); return; } if(/^\s*From:\s/i.test(l)) return; body.push(l); });
  const numbered = body.filter(l=>NUM.test(l)).length >= 2;
  let groups = [];
  if(numbered){
    let curG = null;
    body.forEach(l=>{ if(NUM.test(l)){ curG = [l.replace(NUM,'')]; groups.push(curG); } else if(curG && l.trim()) curG.push(l.trim()); });
  } else if(body.some(l=>!l.trim()) && body.join('\n').trim().split(/\n\s*\n/).length > 1){
    groups = body.join('\n').trim().split(/\n\s*\n/).map(g=>g.split('\n'));
  } else groups = body.filter(l=>l.trim()).map(l=>[l]);
  const items = groups.map(g=>g.map(x=>x.trim()).filter(Boolean).join(' ').replace(/\s+/g,' ').trim()).filter(Boolean).map(t=>{
    let subject = '', info = t;
    const lead = t.match(/^([^.?!:]{3,70}?)[.:]\s+(\S[\s\S]*)$/);
    if(lead && lead[1].split(/\s+/).length <= 9 && !/\b(please|confirm|provide|who|what|which|is|are|does)\b/i.test(lead[1])){ subject = lead[1].trim(); info = lead[2].trim(); }
    else { const first = (t.match(/^[^.?!]+[.?!]?/)||[t])[0].trim(); subject = first.length <= 70 ? first.replace(/[.]$/,'') : first.slice(0, 70).replace(/\s+\S*$/,'') + '…'; }
    return {subject, info};
  });
  return {to, items};
}
async function openRfi(j, startId){
  if(!Array.isArray(j.rfis)) j.rfis = [];
  let tpl = await RfiTpl.get().catch(()=>null);
  const M = await RfiPdf.metrics();
  const ed = !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canLog());
  let cur = startId ? j.rfis.find(r=>r.id===startId) : null, undo = null;
  if(!cur && !j.rfis.length && ed){ cur = rfiNew(j); j.rfis.push(cur); Store.save(); }
  const box = () => $('#pickBox');
  const close = () => { $('#pick').classList.remove('open'); box().style.width = 'min(520px,94%)'; box().classList.remove('rfwin'); render(); renderDrawer(); };
  const head = sub => `<div class="rfhd"><div><div class="rfkick">RFI${sub?' · '+esc(sub):''}</div><h3>${esc(j.name)}</h3><div class="rfmeta">${esc([jnum(j) ? 'Job '+jnum(j) : '', String(j.sv||'').toUpperCase()].filter(Boolean).join(' · '))}</div></div><button type="button" class="btn ghost sm" id="rfX" aria-label="Close">✕</button></div>`;
  const status = f => f.resp && String(f.resp.text||'').trim() ? ['ans','Answered'] : f.made ? ['open','Open'] : ['draft','Draft'];
  /* ---- making the files (one RFI, or every ready draft in the log) ---- */
  const ready = f => !!(tpl && String(f.subject||'').trim() && String(f.info||'').trim() && String(f.to||'').trim());
  const remember = f => { try{ localStorage.setItem('rfiFrom', JSON.stringify({from:f.from||'', phone:f.phone||'', fax:f.fax||''})); }catch(_){} };
  const makeFiles = async (f, withPdf) => {
    const base = rfiFileName(j, f), R = await RfiPdf.prep(f, {fileName: base}), made = await RfiTpl.build(tpl, R);
    const out = [{name: base + '.docx', blob: made.blob, type: DOC_TYPES.docx}];
    let pdfB = null, pdfErr = null;
    try{ pdfB = await RfiPdf.make(R, made.ents); if(withPdf) out.push({name: base + '.pdf', blob: pdfB, type: DOC_TYPES.pdf}); }
    catch(e){ pdfErr = e; }
    let where = 'Made';
    const home = parentOf(j) || j, sub = '02 Drawings & Specs';
    if(FileLayer.connected && home.folder && home.folder.status==='created'){
      try{ for(const o of out) await FileLayer.writeFile([FileLayer.folderName(home), sub, o.name], o.blob); where += ` and saved to ${FileLayer.folderName(home)}\\${sub}`; }catch(_){}
    }
    f.made = {at:new Date().toISOString(), name: out.map(o=>o.name).join(', ')}; remember(f); Store.save();
    return {base, R, made, out, pdfB, pdfErr, where};
  };
  // copies on the job's Files card; a re-made RFI replaces its earlier copy of the same name
  const uploadFiles = async out => {
    if(!(JobDocs.avail() && typeof Cloud!=='undefined' && Cloud.canLog())) return;
    const old = (j.docFiles||[]).filter(e=>e.from==='generated' && out.some(o=>o.name===e.name));
    for(const o of out) await JobDocs.upload(j, new File([o.blob], o.name, {type:o.type}), 'rfi', 'generated');
    for(const e of old){ try{ await QuotePdfs.remove(e); j.docFiles = j.docFiles.filter(x=>x!==e); }catch(_){} }
    changed();
  };
  let added = null, busy = false;
  /* ---- list of this job's RFIs (the RFI log) ---- */
  const drawList = () => {
    const L = j.rfis.slice().sort((a,b)=>String(a.no).localeCompare(String(b.no), undefined, {numeric:true}));
    const drafts = L.filter(f=>!f.made && ready(f));
    box().innerHTML = head('Log') + `
      ${added ? `<div class="clundo" style="margin:0 0 10px"><span>${added.ids.length} RFI${added.ids.length>1?'s':''} added (${esc(added.range)}). Open any one to check it before it's made.</span><button type="button" class="btn ghost sm" id="rfAddUndo">Undo</button></div>` : ''}
      ${undo ? `<div class="clundo" style="margin:0 0 10px"><span>RFI ${esc(undo.f.no)} deleted</span><button type="button" class="btn ghost sm" id="rfUndo">Undo</button></div>` : ''}
      <div class="rflist" role="list">${L.length ? L.map(f=>{ const [k, t] = status(f), files = rfiFiles(j, f);
        return `<div class="rfrow" role="listitem"><div class="rfno">${esc(f.no||'—')}</div>
          <div class="rfm"><div class="rfsub">${esc(f.subject||'No subject yet')}</div>
          <div class="rfdet"><span class="rfst rfst-${k}">${t}</span><span>${esc(fdate(f.date))}</span>${f.to?`<span>To ${esc(f.to)}</span>`:''}${files.length?`<span>${files.length} file${files.length>1?'s':''} on Files</span>`:''}</div></div>
          <div class="rfra">${files.some(e=>/^(pdf|docx)$/.test(JobDocs.ext(e.name))) ? `<button type="button" class="btn sm" data-rfview="${esc(f.id)}">View</button>` : ''}<button type="button" class="btn sm ${ed?'':'primary'}" data-rfopen="${esc(f.id)}">${ed?'Open':'Details'}</button></div></div>`; }).join('')
        : `<div class="njempty">No RFIs on this job yet.</div>`}</div>
      <div class="rffoot"><button class="btn" id="rfClose" style="margin-right:auto">Close</button>${ed ? `<button class="btn" id="rfPaste">Paste a list</button>${drafts.length>1 ? `<button class="btn" id="rfMakeAll" title="Word + PDF for every draft that's filled in, saved to Files">Make all ${drafts.length} drafts</button>` : ''}<button class="btn primary" id="rfAdd">＋ New RFI ${esc(rfiNextNo(j))}</button>` : ''}</div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
    $('#rfX').onclick = close; $('#rfClose').onclick = close;
    if($('#rfAdd')) $('#rfAdd').onclick = ()=>{ cur = rfiNew(j); j.rfis.push(cur); undo = null; added = null; Store.save(); draw(); };
    if($('#rfPaste')) $('#rfPaste').onclick = ()=>{ undo = null; added = null; drawPaste(); };
    if($('#rfAddUndo')) $('#rfAddUndo').onclick = ()=>{ const ids = new Set(added.ids); j.rfis = j.rfis.filter(r=>!ids.has(r.id)); added = null; Store.save(); drawList(); };
    if($('#rfMakeAll')) $('#rfMakeAll').onclick = async ()=>{
      if(busy) return; busy = true; const btn = $('#rfMakeAll'), all = drafts.slice(); let n = 0, bad = 0;
      box().querySelectorAll('.rffoot .btn').forEach(b=>b.disabled = true);
      for(const f of all){
        btn.textContent = `Making ${n+1} of ${all.length}…`;
        try{ const r = await makeFiles(f, true); try{ await uploadFiles(r.out); }catch(err){ bad++; } n++; }catch(e){ bad++; }
      }
      busy = false; added = null;
      toast(`Made ${n} RFI${n===1?'':'s'} (Word + PDF)` + (bad ? ` · ${bad} could not be saved to Files` : ''));
      drawList();
    };
    if($('#rfUndo')) $('#rfUndo').onclick = ()=>{ j.rfis.splice(Math.min(undo.i, j.rfis.length), 0, undo.f); undo = null; Store.save(); drawList(); };
    box().querySelectorAll('[data-rfopen]').forEach(b=>b.onclick = ()=>{ cur = j.rfis.find(r=>r.id===b.dataset.rfopen); undo = null; draw(); });
    box().querySelectorAll('[data-rfview]').forEach(b=>b.onclick = ()=>{ const f = j.rfis.find(r=>r.id===b.dataset.rfview), fs = rfiFiles(j, f);
      const e = fs.find(x=>JobDocs.ext(x.name)==='pdf') || fs.find(x=>JobDocs.ext(x.name)==='docx'); if(e) LetterView.openFile(j, e); });
  };
  /* ---- paste a list: one RFI per item ---- */
  let pasteText = '', pasteTo = null, pasteToEdited = false;
  const drawPaste = () => {
    const P = rfiParseList(pasteText), start = parseInt(rfiNextNo(j), 10), defTo = rfiNew(j).to;
    if(!pasteToEdited) pasteTo = P.to || defTo || '';
    const no = i => String(start + i).padStart(3,'0');
    box().innerHTML = head('Paste a list') + `
      <div class="note">Paste your questions, one per numbered item, bullet, or blank-line paragraph. Each one becomes its own RFI. A short lead-in like <b>“Water pipe spec.”</b> becomes the subject. You can open and fix each one before it's made.</div>
      <div class="form ltform rfgrid" style="margin-top:10px">
        <div class="f wide"><label for="rfPTo">To <span class="lthint">used on every one</span></label><input id="rfPTo" value="${esc(pasteTo)}" placeholder="Jane Smith, Mead &amp; Hunt"></div>
        <div class="f wide"><label for="rfPText">The list</label><textarea id="rfPText" rows="9" placeholder="1. Water pipe spec. The spec calls for HD11P but the quantity table lists HD17. Which governs?&#10;2. Force main size. The riser diagram shows 4&quot; and the table shows 2&quot;. Which size governs?">${esc(pasteText)}</textarea></div>
      </div>
      <div class="rfpv" aria-live="polite">${P.items.length ? `<div class="rfpvh">${P.items.length} RFI${P.items.length>1?'s':''}: ${no(0)}${P.items.length>1?' to '+no(P.items.length-1):''}</div>
        <div class="rflist">${P.items.slice(0,60).map((it,i)=>`<div class="rfrow"><div class="rfno">${no(i)}</div><div class="rfm"><div class="rfsub">${esc(it.subject)}</div><div class="rfdet rfpvq">${esc(it.info.length>150 ? it.info.slice(0,150)+'…' : it.info)}</div></div></div>`).join('')}</div>`
        : `<div class="njempty">Nothing to add yet.</div>`}</div>
      <div class="rffoot"><button class="btn" id="rfPBack" style="margin-right:auto">Back to log</button><button class="btn primary" id="rfPGo" ${P.items.length?'':'disabled'}>Add ${P.items.length||''} RFI${P.items.length===1?'':'s'}</button></div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin');
    const ta = $('#rfPText'); fitTa(ta);
    $('#rfX').onclick = close; $('#rfPBack').onclick = ()=>drawList();
    $('#rfPTo').oninput = e=>{ pasteTo = e.target.value; pasteToEdited = true; };
    if(typeof Contacts!=='undefined') Contacts.bind($('#rfPTo'), {});
    ta.oninput = ()=>{ pasteText = ta.value; clearTimeout(ta._t); ta._t = setTimeout(()=>{ const pos = ta.selectionStart; drawPaste(); const t = $('#rfPText'); t.focus(); t.setSelectionRange(pos, pos); }, 350); };
    $('#rfPGo').onclick = ()=>{
      const ids = [];
      P.items.forEach(it=>{ const f = rfiNew(j); f.subject = it.subject; f.info = it.info; f.to = String(pasteTo||'').trim(); j.rfis.push(f); ids.push(f.id); });
      added = {ids, range: no(0) + (ids.length>1 ? ' to ' + no(ids.length-1) : '')}; pasteText = ''; pasteTo = null; pasteToEdited = false; Store.save(); drawList();
    };
    if(matchMedia('(pointer:fine)').matches && !pasteText) setTimeout(()=>ta.focus(), 30);
  };
  /* ---- one RFI ---- */
  const fitTa = t => { if(!t || !t.offsetWidth) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; };
  const hint = async () => {
    const f = cur, R = await RfiPdf.prep(f, {fileName: rfiFileName(j, f)}), n = R.info.filter(Boolean).length, pg = RfiPdf.pages(R);
    const el = $('#rfInfoHint'); if(el) el.textContent = !String(f.info||'').trim() ? 'Wrapped onto the form’s ruled lines' : `${n} line${n===1?'':'s'} on the form${n>6 ? ` (${n-6} ruled line${n-6>1?'s':''} added)` : ''}${pg>1 ? ` · runs onto page ${pg}` : ' · fits on one page'}`;
  };
  const draw = () => {
    if(!cur) return drawList();
    const f = cur, keepTop = box().scrollTop, ro = ed ? '' : 'disabled';
    const issues = [];
    if(!tpl) issues.push('Upload your blank RFI form (one time). It is saved for everyone who signs in.');
    if(!String(f.subject||'').trim()) issues.push('Add a subject.');
    if(!String(f.info||'').trim()) issues.push('Write the information requested.');
    if(!String(f.to||'').trim()) issues.push('Add who it goes to.');
    const ok = !issues.length && ed, files = rfiFiles(j, f), [sk, st] = status(f);
    const v = k => esc(f[k]||''), rv = k => esc((f.resp||{})[k]||'');
    const seg = [['same','Same day'],['next','Next day'],['other','Other']];
    box().innerHTML = head('No. ' + (f.no||'')) + `
      <div class="rfstrip"><span class="rfst rfst-${sk}">${st}</span>${f.made ? `<span>Made ${esc(fdate(String(f.made.at).slice(0,10)))}</span>` : '<span>Not made yet</span>'}${files.length ? `<button type="button" class="linkbtn" id="rfSeeFiles">${files.length} file${files.length>1?'s':''} on Files</button>` : ''}<button type="button" class="linkbtn" id="rfAll">RFI log (${j.rfis.length})</button></div>
      <section class="rfsec"><div class="rfbar">Request</div>
      <div class="form ltform rfgrid">
        <div class="f"><label for="rfDate">Date</label><input type="date" id="rfDate" value="${v('date')}" ${ro}></div>
        <div class="f"><label for="rfNo">RFI No.</label><input id="rfNo" value="${v('no')}" inputmode="numeric" ${ro}></div>
        <div class="f wide"><label for="rfTo">To <span class="lthint">name, company</span></label><input id="rfTo" value="${v('to')}" placeholder="Jane Smith, Mead &amp; Hunt" ${ro}></div>
        <div class="f wide"><label for="rfFrom">From</label><input id="rfFrom" value="${v('from')}" placeholder="Your name" ${ro}></div>
        <div class="f"><label for="rfPhone">Phone</label><input id="rfPhone" value="${v('phone')}" inputmode="tel" ${ro}></div>
        <div class="f"><label for="rfFax">Fax</label><input id="rfFax" value="${v('fax')}" inputmode="tel" ${ro}></div>
        <div class="f wide"><label for="rfProject">Project</label><input id="rfProject" value="${v('project')}" ${ro}></div>
        <div class="f wide"><label for="rfSubject">Subject</label><input id="rfSubject" value="${v('subject')}" placeholder="Force main size" ${ro}></div>
        <div class="f wide"><label id="rfReplyL">Reply requested</label>
          <div class="rfreply"><div class="seg rfseg" role="radiogroup" aria-labelledby="rfReplyL">${seg.map(([k,t])=>`<button type="button" role="radio" aria-checked="${f.reply===k}" class="${f.reply===k?'on':''}" data-rfreply="${k}" ${ro}>${t}</button>`).join('')}</div>
          ${f.reply==='other' ? `<input id="rfOther" value="${v('other')}" placeholder="e.g. by 12/9" aria-label="Other: when" ${ro}>` : ''}</div></div>
        <div class="f"><label for="rfCost">Potential cost impact</label><div class="rftbd"><label class="rfchk"><input type="checkbox" id="rfCostTbd" ${f.costTbd?'checked':''} ${ro}> TBD</label><span>or</span><input id="rfCost" value="${v('cost')}" placeholder="$" ${ro}></div></div>
        <div class="f"><label for="rfSched">Potential schedule impact</label><div class="rftbd"><label class="rfchk"><input type="checkbox" id="rfSchedTbd" ${f.schedTbd?'checked':''} ${ro}> TBD</label><span>or</span><input id="rfSched" value="${v('sched')}" placeholder="days" ${ro}></div></div>
        <div class="f"><label for="rfDwg">Drawing reference</label><input id="rfDwg" value="${v('dwg')}" placeholder="P-101, detail 3" ${ro}></div>
        <div class="f"><label for="rfSpec">Specification reference</label><input id="rfSpec" value="${v('spec')}" placeholder="22 11 16 2.3.A" ${ro}></div>
        <div class="f wide"><label for="rfInfo">Information requested and suggestions <span class="lthint" id="rfInfoHint" aria-live="polite"></span></label>
          <textarea id="rfInfo" rows="6" placeholder="What you need answered, and what you suggest" ${ro}>${v('info')}</textarea></div>
      </div></section>
      <details class="rfsec rfresp" ${String((f.resp||{}).text||'').trim() || (f.resp||{}).from ? 'open' : ''}><summary><span class="rfbar">Response</span><span class="lthint">fill in when the answer comes back</span></summary>
      <div class="form ltform rfgrid">
        <div class="f wide"><label for="rfRFrom">From</label><input id="rfRFrom" value="${rv('from')}" ${ro}></div>
        <div class="f"><label for="rfRDate">Date</label><input type="date" id="rfRDate" value="${rv('date')}" ${ro}></div>
        <div class="f"><label for="rfRPhone">Phone</label><input id="rfRPhone" value="${rv('phone')}" inputmode="tel" ${ro}></div>
        <div class="f wide"><label for="rfRText">Response</label><textarea id="rfRText" rows="4" ${ro}>${rv('text')}</textarea></div>
      </div></details>
      ${ed ? `<div class="rccheck ${ok?'ok':'bad'}">${ok ? `✓ Ready: RFI ${esc(f.no)} to ${esc(f.to)}. Saves as <b>${esc(rfiFileName(j, f))}</b>.` : `<b>Before it can be made:</b><ul>${issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`}
        ${!tpl ? `<div style="margin-top:8px"><button class="btn sm" id="rfUp2" type="button">Upload blank RFI form (.docx)</button><input type="file" id="rfFile2" accept=".docx" hidden></div>`:''}</div>` : ''}
      <div class="rffoot">${ed ? `<button class="btn ghost rfdel" id="rfDel" type="button">Delete</button>` : ''}<button class="btn" id="rfClose" style="margin-right:auto">Close</button>
        ${ed ? `<button class="btn" id="rfPrev" ${ok?'':'disabled'}>Preview</button><button class="btn" id="rfWord" ${ok?'':'disabled'}>Word only</button><button class="btn primary" id="rfGo" ${ok?'':'disabled'}>Make Word + PDF</button>` : ''}</div>`;
    box().style.width = 'min(720px,96%)'; box().classList.add('rfwin'); box().scrollTop = keepTop;
    requestAnimationFrame(()=>['#rfInfo','#rfRText'].forEach(s=>fitTa($(s))));
    hint();
    $('#rfX').onclick = close; $('#rfClose').onclick = close;
    if($('#rfAll')) $('#rfAll').onclick = ()=>{ cur = null; drawList(); };
    if($('#rfSeeFiles')) $('#rfSeeFiles').onclick = ()=>{ const e = files.find(x=>JobDocs.ext(x.name)==='pdf') || files.find(x=>JobDocs.ext(x.name)==='docx'); if(e) LetterView.openFile(j, e); };
    if(!ed) return;
    const bind = (id, k, opt = {}) => { const el = $('#'+id); if(!el) return;
      el.oninput = ()=>{ if(opt.resp) f.resp[k] = el.value; else f[k] = el.value; if(el.tagName==='TEXTAREA') fitTa(el); if(opt.live) liveCheck(); if(k==='info') hint(); };
      el.onchange = ()=>{ const val = el.tagName==='TEXTAREA' ? el.value.replace(/\s+$/,'') : el.value.trim(); if(opt.resp) f.resp[k] = val; else f[k] = val; Store.save(); if(opt.redraw) draw(); }; };
    // the ready check and the buttons follow typing without redrawing the form
    const liveCheck = () => { const need = tpl && String(f.subject||'').trim() && String(f.info||'').trim() && String(f.to||'').trim();
      const was = !$('#rfGo').disabled; if(!!need !== was) draw(); };
    if(!f.resp) f.resp = {from:'', date:'', phone:'', text:''};
    bind('rfDate','date',{redraw:true}); bind('rfNo','no',{redraw:true}); bind('rfTo','to',{live:true}); bind('rfFrom','from'); bind('rfPhone','phone'); bind('rfFax','fax');
    bind('rfProject','project'); bind('rfSubject','subject',{live:true, redraw:true}); bind('rfOther','other'); bind('rfCost','cost'); bind('rfSched','sched'); bind('rfDwg','dwg'); bind('rfSpec','spec');
    bind('rfInfo','info',{live:true}); bind('rfRFrom','from',{resp:true}); bind('rfRDate','date',{resp:true, redraw:true}); bind('rfRPhone','phone',{resp:true}); bind('rfRText','text',{resp:true, redraw:true});
    ['rfFrom','rfPhone','rfFax'].forEach(id=>$('#'+id).addEventListener('change', ()=>remember(f)));
    // contacts: "To" fills "Name, Company"; "From" also fills the phone
    if(typeof Contacts!=='undefined'){
      Contacts.bind($('#rfTo'), {});
      $('#rfTo').addEventListener('input', ()=>{ const x = Contacts.find($('#rfTo').value); if(x && x.company){ $('#rfTo').value = `${x.name}, ${x.company}`; f.to = $('#rfTo').value; Store.save(); liveCheck(); } });
      Contacts.bind($('#rfFrom'), {phone: $('#rfPhone')}); Contacts.bind($('#rfRFrom'), {phone: $('#rfRPhone')});
    }
    box().querySelectorAll('[data-rfreply]').forEach(b=>b.onclick = ()=>{ const k = b.dataset.rfreply; f.reply = f.reply===k ? '' : k; Store.save(); draw(); if(f.reply==='other' && $('#rfOther')) $('#rfOther').focus(); });
    $('#rfCostTbd').onchange = e=>{ f.costTbd = e.target.checked; Store.save(); };
    $('#rfSchedTbd').onchange = e=>{ f.schedTbd = e.target.checked; Store.save(); };
    $('#rfDel').onclick = ()=>{ const i = j.rfis.indexOf(f); if(i<0) return; j.rfis.splice(i,1); undo = {f, i}; cur = null; Store.save(); drawList(); };
    if($('#rfUp2')){ $('#rfUp2').onclick = ()=>$('#rfFile2').click();
      $('#rfFile2').onchange = async e=>{ const fl = e.target.files[0]; if(!fl) return;
        try{ tpl = await RfiTpl.upload(fl); toast('RFI form saved'); draw(); }catch(err){ toast(err.message||String(err)); } }; }
    const make = async () => { const base = rfiFileName(j, f), R = await RfiPdf.prep(f, {fileName: base});
      const made = await RfiTpl.build(tpl, R); return {base, R, made}; };
    const subLine = extra => [String(j.sv||'').toUpperCase(), j.name, extra].filter(Boolean).join(' · ');
    $('#rfPrev').onclick = async ()=>{
      const btn = $('#rfPrev'); btn.disabled = true; btn.textContent = 'Making…';
      try{ const {base, R, made} = await make();
        LetterView.openMade({title: base, sub: subLine('Preview, not saved yet'), pdf: {blob: await RfiPdf.make(R, made.ents), name: base + '.pdf'}, word: {blob: made.blob, name: base + '.docx'}}); }
      catch(e){ toast('Could not make the preview: ' + (e.message||e)); }
      btn.disabled = false; btn.textContent = 'Preview';
    };
    const go = async withPdf => {
      const btn = $(withPdf ? '#rfGo' : '#rfWord'), label = btn.textContent;
      ['#rfGo','#rfWord','#rfPrev'].forEach(s=>$(s).disabled = true); btn.textContent = 'Making…';
      try{
        const r = await makeFiles(f, withPdf);
        if(r.pdfErr && withPdf) toast('The Word RFI was made, but not the PDF: ' + (r.pdfErr.message||r.pdfErr));
        toast(r.where + ': RFI ' + f.no + ' · ' + r.out.map(o=>o.name.slice(r.base.length+1)).join(' + '));
        LetterView.openMade({title: r.base, sub: subLine('Made ' + fdate(new Date().toISOString().slice(0,10))), pdf: r.pdfB ? {blob: r.pdfB, name: r.base + '.pdf'} : null, word: {blob: r.made.blob, name: r.base + '.docx'}});
        try{ await uploadFiles(r.out); }catch(err){ toast('RFI made, but its copy was not saved to Files: ' + JobDocs.why(err)); }
        draw();
      }catch(e){ toast('Could not make the RFI: ' + (e.message||e)); ['#rfGo','#rfWord','#rfPrev'].forEach(s=>{ if($(s)) $(s).disabled = false; }); btn.textContent = label; }
    };
    $('#rfGo').onclick = ()=>go(true); $('#rfWord').onclick = ()=>go(false);
  };
  if(cur) draw(); else drawList();
  $('#pick').classList.add('open');
}
window.openRfi = openRfi; window.RfiTpl = RfiTpl; window.RfiPdf = RfiPdf;
