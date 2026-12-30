/* v0.62 quote letter viewer. v1.23: opens every PDF on a job's Files card, supplier quotes included.
   Opens a quote letter as its pages, the way the PDF looks (letterhead, layout, signature), with
   Download PDF and Download Word. Works for:
   - letters made in the app (Preview in the quote letter window, and right after Make),
   - saved letters in a job's Files card: a saved PDF is shown as-is; a Word letter with no PDF
     beside it is laid out into a PDF in the browser (same engine as the app's PDF letters),
   - any other saved PDF (forms, scans, supplier quotes), shown as-is.
   PDF pages are drawn with pdf.js (sdk/pdfjs), so they look the same on phone, tablet and desktop.
   Only the pages near the screen are drawn, so a long scan does not run a phone or tablet out of memory. */
const LetterView = {
  el: null, src: null, doc: null, zoom: 1, token: 0, lastW: 0, pushed: false, back: null,
  ICON: {
    dl: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/></svg>',
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>'
  },
  base: n => String(n||'').replace(/\.[^.\\/]+$/,''),
  pdfjs: null,
  async lib(){
    if(this.pdfjs) return this.pdfjs;
    const u = p => new URL(p, location.href).href;
    const m = await import(u('sdk/pdfjs/pdf.min.js'));
    m.GlobalWorkerOptions.workerSrc = u('sdk/pdfjs/pdf.worker.min.js');
    return this.pdfjs = m;
  },

  /* a saved file (j.docFiles or j.quotePdfs entry); a saved letter also finds the PDF or Word copy saved beside it */
  openFile(j, e){
    const quote = (j.quotePdfs||[]).includes(e), b = this.base(e.name).toLowerCase(), x = JobDocs.ext(e.name);
    const sib = quote ? [] : docsOf(j).filter(f=>f!==e && this.base(f.name).toLowerCase()===b);
    const pdfE = quote || x==='pdf' ? e : sib.find(f=>JobDocs.ext(f.name)==='pdf');
    const wordE = /^docx?$/.test(x) ? e : sib.find(f=>/^docx?$/.test(JobDocs.ext(f.name)));
    const who = e.from==='generated' ? 'Made in the app' : e.from==='claude' ? 'Added by Claude' : quote ? 'Added' : 'Uploaded';
    this.show({
      title: this.base(e.name),
      sub: [j.sv ? String(j.sv).toUpperCase() : '', j.name, who + (e.at ? ' ' + fdate(String(e.at).slice(0,10)) : '')].filter(Boolean).join(' · '),
      pdf: pdfE ? {entry: pdfE, name: pdfE.name} : null,
      word: wordE ? {entry: wordE, name: wordE.name} : null
    });
  },
  /* a letter made in this browser (blobs) */
  openMade(o){ this.show(o); },

  async bytes(s){
    if(s.blob) return new Uint8Array(await s.blob.arrayBuffer());
    const e = s.entry;
    if(!e.url && e.path && typeof Cloud!=='undefined' && Cloud.storage) e.url = await Cloud.storage.ref(e.path).getDownloadURL();
    if(!e.url) throw new Error('This file has no online copy.');
    let r;
    try{ r = await fetch(e.url); }
    catch(_){ const x = new Error("Saved files can't be shown here until the one-time Firebase Storage setting (CORS) is turned on. Download still works."); x.cors = true; throw x; }
    if(!r.ok) throw new Error('Could not open it (' + r.status + ').');
    const u8 = new Uint8Array(await r.arrayBuffer());
    s.blob = new Blob([u8], {type: DOC_TYPES[JobDocs.ext(s.name)] || 'application/octet-stream'});
    return u8;
  },
  /* Word letter -> PDF with the app's letter layout. approx = the file has things the layout doesn't draw */
  async wordToPdf(u8){
    const ents = Zip.read(u8), de = ents.find(x=>x.name==='word/document.xml');
    if(!de) throw new Error('That Word file could not be read.');
    const xml = await Zip.text(de), doc = new DOMParser().parseFromString(xml, 'application/xml');
    if(window.RfiTpl && /REQUEST FOR INFORMATION/.test(xml.replace(/<[^>]+>/g,'')) && /FORMTEXT/.test(xml)){
      try{ const {R, ents: re} = await RfiTpl.read(u8); 
        return {blob: await RfiPdf.make(R, re), approx:false}; }catch(_){}
    }
    const approx = /<w:tbl[ >]|<w:txbxContent|<v:shape[ >]/.test(xml) || /<w:drawing[ >]/.test(xml) || !ents.some(x=>/^word\/header\d*\.xml$/.test(x.name));
    return {blob: await LetterPdf.make(doc, ents), approx};
  },

  build(){
    if(this.el) return this.el;
    const el = document.createElement('div'); el.className = 'lv'; el.hidden = true;
    el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-labelledby','lvName');
    const dl = (k, cls, lbl) => `<button type="button" class="btn ${cls}" data-lvdl="${k}">${this.ICON.dl}<span>${lbl}</span></button>`;
    el.innerHTML = `<div class="lvbar">
        <div class="lvic" aria-hidden="true">PDF</div>
        <div class="lvt"><div class="lvname" id="lvName"></div><div class="lvsub" id="lvSub"></div></div>
        <div class="lvzoom" role="group" aria-label="Zoom"><button type="button" data-lvz="-1" aria-label="Zoom out">−</button><span id="lvZ">100%</span><button type="button" data-lvz="1" aria-label="Zoom in">+</button></div>
        <div class="lvdl">${dl('pdf','primary','Download PDF')}${dl('word','','Download Word')}</div>
        <button type="button" class="lvx" id="lvClose" aria-label="Close">${this.ICON.x}</button>
      </div>
      <div class="lvnote" id="lvNote" hidden></div>
      <div class="lvscroll" id="lvScroll"><div class="lvpages" id="lvPages"></div></div>
      <div class="lvfoot">${dl('pdf','primary','PDF')}${dl('word','','Word')}</div>`;
    document.body.appendChild(el);
    el.querySelector('#lvClose').onclick = ()=>this.close();
    el.querySelectorAll('[data-lvdl]').forEach(b=>b.onclick = ()=>this.download(b.dataset.lvdl));
    el.querySelectorAll('[data-lvz]').forEach(b=>b.onclick = ()=>this.setZoom(+b.dataset.lvz));
    document.addEventListener('keydown', e=>{ if(e.key==='Escape' && !el.hidden){ e.stopPropagation(); e.preventDefault(); this.close(); } }, true);
    el.addEventListener('keydown', e=>{
      if(e.key==='Tab'){ const f = [...el.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetParent); if(!f.length) return;
        const a = f[0], z = f[f.length-1];
        if(e.shiftKey && document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey && document.activeElement===z){ e.preventDefault(); a.focus(); } }
    });
    let t; addEventListener('resize', ()=>{ if(el.hidden) return; clearTimeout(t); t = setTimeout(()=>this.paint(false), 160); });
    addEventListener('popstate', ()=>{ if(this.pushed && !el.hidden){ this.pushed = false; this.close(true); } });
    return this.el = el;
  },

  async show(src){
    const el = this.build(), my = ++this.token;
    this.src = src; this.drop(); this.zoom = 1; this.lastW = 0; this.back = document.activeElement;
    el.querySelector('#lvName').textContent = src.title || 'File';
    el.querySelector('#lvSub').textContent = src.sub || '';
    el.querySelector('#lvNote').hidden = true;
    el.querySelectorAll('[data-lvdl="word"]').forEach(b=>b.hidden = !src.word);
    el.querySelectorAll('[data-lvdl="pdf"]').forEach(b=>{ b.hidden = false; b.disabled = !src.pdf; });
    el.querySelector('.lvic').textContent = src.pdf || /^docx$/.test(JobDocs.ext(src.word && src.word.name)) ? 'PDF' : 'DOC';
    this.skeleton();
    el.hidden = false; document.documentElement.classList.add('lvopen');
    if(!this.pushed){ try{ history.pushState(Object.assign({}, history.state, {lv:1}), ''); this.pushed = true; }catch(_){} }
    el.querySelector('#lvClose').focus();
    try{
      let pdfU8;
      if(src.pdf) pdfU8 = await this.bytes(src.pdf);
      else if(src.word && JobDocs.ext(src.word.name)==='docx'){
        const made = await this.wordToPdf(await this.bytes(src.word));
        src.pdf = {blob: made.blob, name: this.base(src.word.name) + '.pdf', made: true};
        pdfU8 = new Uint8Array(await made.blob.arrayBuffer());
        if(made.approx) this.note('This Word file has tables, pictures or text boxes, so this preview may not match it exactly. Download Word for the original.');
      } else throw new Error('A preview needs a PDF or a .docx file. Download it to open it.');
      if(my!==this.token) return;
      el.querySelectorAll('[data-lvdl="pdf"]').forEach(b=>b.disabled = false);
      await this.load(pdfU8, my);
    }catch(err){ if(my===this.token) this.fail(err); }
  },
  note(t){ const n = this.el.querySelector('#lvNote'); n.textContent = t; n.hidden = false; },
  skeleton(){
    const w = this.fitW();
    this.el.querySelector('#lvPages').innerHTML = `<div class="lvpage sk" style="width:${w}px;height:${Math.round(w*11/8.5)}px" aria-label="Loading the file"><div class="lvsk"><i class="logo"></i><i style="width:22%"></i><i style="width:34%"></i><i style="width:30%"></i><i style="width:26%;margin-bottom:18px"></i><i style="width:70%"></i><i style="width:92%"></i><i style="width:86%"></i><i style="width:90%"></i><i style="width:64%"></i></div></div>`;
  },
  fail(err){
    const has = !!(this.src && (this.src.word || (this.src.pdf && !this.src.pdf.made)));
    this.el.querySelector('#lvPages').innerHTML = `<div class="lverr" role="alert"><b>The preview couldn't be shown</b><p>${esc(err && err.message || String(err))}${has ? '<br>You can still download the file.' : ''}</p></div>`;
    if(!(this.src && this.src.pdf)) this.el.querySelectorAll('[data-lvdl="pdf"]').forEach(b=>b.disabled = true);
  },
  async load(u8, my){
    let lib;
    try{ lib = await this.lib(); }
    catch(_){ // no pdf.js (opened from the file on the PC): let the browser show the PDF
      const f = document.createElement('iframe'); f.className = 'lvframe'; f.title = this.src.title || 'File';
      f.src = URL.createObjectURL(new Blob([u8], {type:'application/pdf'}));
      const P = this.el.querySelector('#lvPages'); P.innerHTML = ''; P.appendChild(f);
      this.el.querySelector('.lvzoom').hidden = true; return;
    }
    this.el.querySelector('.lvzoom').hidden = false;
    const task = lib.getDocument({data: u8.slice(), standardFontDataUrl: new URL('sdk/pdfjs/standard_fonts/', location.href).href, isEvalSupported:false});
    let doc;
    try{ doc = await task.promise; }
    catch(err){
      const n = err && err.name;
      if(n==='PasswordException') throw new Error('This PDF is locked with a password, so it can\'t be shown here.');
      if(n==='InvalidPDFException') throw new Error('This file is damaged or is not a real PDF.');
      throw err;
    }
    if(my!==this.token){ doc.destroy(); return; }
    const pages = [];
    for(let i=1;i<=doc.numPages;i++){ pages.push(await doc.getPage(i)); if(my!==this.token){ doc.destroy(); return; } }
    this.doc = doc; this.pages = pages;
    this.paint(true);
  },
  fitW(){
    const sc = this.el.querySelector('#lvScroll'), cs = getComputedStyle(sc);
    const avail = sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(240, Math.min(816, Math.floor(avail)));
  },
  setZoom(d){
    const Z = [0.75, 1, 1.25, 1.5, 2, 2.5];
    let i = Z.indexOf(this.zoom); if(i<0) i = 1;
    i = Math.max(0, Math.min(Z.length-1, i + d)); if(Z[i]===this.zoom) return;
    const sc = this.el.querySelector('#lvScroll'), ry = sc.scrollTop / Math.max(1, sc.scrollHeight), rx = (sc.scrollLeft + sc.clientWidth/2) / Math.max(1, sc.scrollWidth);
    this.zoom = Z[i]; this.paint(true);
    sc.scrollTop = ry * sc.scrollHeight; sc.scrollLeft = rx * sc.scrollWidth - sc.clientWidth/2;
  },
  paint(force){
    if(!this.doc) return;
    const el = this.el, w = Math.round(this.fitW() * this.zoom);
    el.querySelector('#lvZ').textContent = Math.round(this.zoom*100) + '%';
    el.querySelector('[data-lvz="-1"]').disabled = this.zoom<=0.75; el.querySelector('[data-lvz="1"]').disabled = this.zoom>=2.5;
    if(!force && Math.abs(w - this.lastW) < 4) return;
    this.lastW = w;
    const P = el.querySelector('#lvPages');
    this.freeAll(); P.innerHTML = '';
    this.seen = new IntersectionObserver(L=>L.forEach(x=>x.isIntersecting ? this.drawPage(x.target) : this.freePage(x.target)), {root: el.querySelector('#lvScroll'), rootMargin: '100% 100%'});
    this.pages.forEach((pg, i)=>{
      const v0 = pg.getViewport({scale:1}), s = w / v0.width;
      const box = document.createElement('div'); box.className = 'lvpage'; box.style.width = w + 'px'; box.style.height = Math.round(v0.height * s) + 'px';
      box.setAttribute('role','img'); box.setAttribute('aria-label', `${this.src.title || 'File'}, page ${i+1}`);
      box._pg = pg; box._s = s;
      P.appendChild(box); this.seen.observe(box);
    });
  },
  /* v1.23: a page is drawn when it comes near the screen and let go once it is well past it */
  MAXPX: 16e6,   // iPhone and iPad show a blank page above about 16.7 million dots
  drawPage(box){
    if(box.querySelector('canvas')) return;
    const pg = box._pg, v0 = pg.getViewport({scale:1}), dpr = Math.min(3, Math.max(1, devicePixelRatio||1));
    const v = pg.getViewport({scale: Math.min(box._s * dpr, Math.sqrt(this.MAXPX / (v0.width * v0.height)))});
    const c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
    box.appendChild(c);
    box._task = pg.render({canvasContext: c.getContext('2d'), viewport: v});
    box._task.promise.catch(()=>{});
  },
  freePage(box){
    if(box._task){ try{ box._task.cancel(); }catch(_){} box._task = null; }
    const c = box.querySelector('canvas'); if(c){ c.width = c.height = 0; c.remove(); }
  },
  freeAll(){
    if(this.seen){ this.seen.disconnect(); this.seen = null; }
    this.el.querySelectorAll('.lvpage').forEach(b=>this.freePage(b));
  },
  /* let go of the open PDF */
  drop(){ this.freeAll(); if(this.doc){ try{ this.doc.destroy(); }catch(_){} } this.doc = null; this.pages = []; },
  async download(k){
    const s = this.src && this.src[k]; if(!s) return;
    try{
      if(!s.blob) await this.bytes(s);
      const a = document.createElement('a'); a.href = URL.createObjectURL(s.blob); a.download = s.name || ('File.' + (k==='pdf'?'pdf':'docx'));
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 8000);
    }catch(err){
      if(s.entry && s.entry.url){ location.href = s.entry.url; return; }
      toast('Could not download it: ' + (typeof JobDocs!=='undefined' ? JobDocs.why(err) : (err.message||err)));
    }
  },
  close(fromPop){
    if(!this.el || this.el.hidden) return;
    this.token++;
    this.el.hidden = true; document.documentElement.classList.remove('lvopen');
    this.drop();
    this.el.querySelector('#lvPages').innerHTML = '';
    this.el.querySelectorAll('iframe').forEach(f=>URL.revokeObjectURL(f.src));
    if(!fromPop && this.pushed){ this.pushed = false; try{ history.back(); }catch(_){} }
    if(this.back && this.back.focus && document.contains(this.back)) try{ this.back.focus(); }catch(_){}
  }
};
window.LetterView = LetterView;
// View on a file in a job's Files card (data-lview: a saved document, data-qview: a quote PDF)
document.addEventListener('click', e=>{
  const b = e.target.closest && e.target.closest('[data-lview],[data-qview]'); if(!b) return;
  const j = Store.get(openId), q = b.dataset.qview, f = j && (q ? (j.quotePdfs||[]).find(x=>x.id===q) : docsOf(j).find(x=>x.id===b.dataset.lview)); if(!f) return;
  e.preventDefault(); LetterView.openFile(j, f);
});
