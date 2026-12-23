/* ==========================================================================
   QUOTE LETTER
   Fills a copy of your blank quote letter (Word .docx) for a job. Only the
   text is swapped: DATE, ADDRESS (one line each), the bold SV line, the scope
   bullets (each a copy of the "Test to ensure" bullet) and the total. The
   logo, header, footer, fonts, spacing, clarifications and signature are the
   blank's own. The blank itself is never changed.
   ========================================================================== */
/* ---------------- Quote letter table (v0.70) ----------------
   j.letter.table = {cols:[heading,...], rows:[[cell,...],...], head:true, after:N}
   after = how many scope lines come before it (0 = above the scope bullets, -1 = below "Test to ensure").
   Column widths follow the text: a column of short numbers stays narrow.                                */
/* v1.01: every dollar total on a quote letter is a whole dollar and prints with .00 (cents round up to the next dollar) */
const letterDollars = v => { const n = Math.round((+v||0)*100)/100; return Math.ceil(n - 1e-9); };
const letterMoney = v => '$' + letterDollars(v).toLocaleString('en-US') + '.00';
const letterCell = c => { const m = /^\$\s*(\d[\d,]*(?:\.\d+)?)$/.exec(String(c).trim()); return m ? letterMoney(m[1].replace(/,/g,'')) : c; };
const LetterTable = {
  TW: 9360, IND: 720, ML: 86, MT: 29,     // table width and indent (lines up with the bullet text), cell margins, in twips
  clean(t){
    if(!t || !Array.isArray(t.cols) || !t.cols.length) return null;
    const n = t.cols.length, fix = v => smartQ(String(v==null?'':v).replace(/\s+$/,''));
    const rows = (t.rows||[]).map(r=>Array.from({length:n}, (_,i)=>letterCell(fix(r && r[i])))).filter(r=>r.some(c=>c.trim()));
    const head = t.head!==false && t.cols.some(c=>String(c||'').trim());
    if(!rows.length && !head) return null;
    return {cols: t.cols.map(fix), rows, head, after: Number.isInteger(t.after) ? t.after : -1};
  },
  widths(T, total){
    const n = T.cols.length, all = (T.head ? [T.cols] : []).concat(T.rows);
    const wt = Array.from({length:n}, (_,i)=>{
      const cells = all.map(r=>String(r[i]||'')), word = Math.max(1, ...cells.flatMap(c=>c.split(/\s+/).map(w=>w.length)));
      const avg = cells.reduce((s,c)=>s+c.length,0) / Math.max(1, cells.length);
      return Math.max(word + 2, Math.min(avg, 45), 4); });
    const sum = wt.reduce((a,b)=>a+b,0); const out = wt.map(w=>Math.round(w/sum*total));
    out[n-1] += total - out.reduce((a,b)=>a+b,0); return out;
  },
  /* pasted from Excel or Word: tab-separated rows (Excel quotes cells that hold line breaks) */
  parse(text){
    const rows = []; let row = [], cell = '', q = false, s = String(text||'').replace(/\r\n?/g,'\n');
    for(let i=0;i<s.length;i++){ const ch = s[i];
      if(q){ if(ch==='"'){ if(s[i+1]==='"'){ cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if(ch==='"' && !cell){ q = true; continue; }
      if(ch==='\t'){ row.push(cell); cell = ''; } else if(ch==='\n'){ row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if(cell || row.length){ row.push(cell); rows.push(row); }
    return rows.map(r=>r.map(c=>c.trim())).filter(r=>r.some(Boolean));
  }
};
const LetterTpl = {
  W: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  cloud(){ return RecapTpl.cloud(); },
  async get(){
    const local = await IDB.get('letterTemplate').catch(()=>null), col = this.cloud();
    if(!col) return local || null;
    const meta = await col.doc('letter-meta').get().catch(()=>null);
    if(!meta || !meta.exists) return local || null;
    const md = meta.data();
    if(local && local.at === md.at) return local;
    let s = ''; for(let i=0;i<md.parts;i++){ const d = await col.doc('letter-'+i).get(); s += d.data().b64; }
    const rec = {name:md.name, at:md.at, size:md.size, by:md.by||'', buf:RecapTpl.unb64(s)};
    await IDB.set('letterTemplate', rec).catch(()=>{}); return rec;
  },
  async check(buf){ await this.parts(buf); },
  async upload(file){
    const buf = await file.arrayBuffer(); await this.check(buf);
    const rec = {name:file.name, at:new Date().toISOString(), size:buf.byteLength, by:(typeof Cloud!=='undefined' && Cloud.email) || '', buf};
    const col = this.cloud();
    if(col){
      const s = RecapTpl.b64(buf), N = 700000, parts = Math.ceil(s.length/N);
      for(let i=0;i<parts;i++) await col.doc('letter-'+i).set({b64: s.slice(i*N,(i+1)*N)});
      await col.doc('letter-meta').set({name:rec.name, at:rec.at, size:rec.size, by:rec.by, parts});
    }
    await IDB.set('letterTemplate', rec); return rec;
  },
  /* opens the blank and finds the paragraphs that get filled */
  async parts(buf){
    let ents; try{ ents = Zip.read(buf); }catch(_){ throw new Error('That file is not a Word document (.docx).'); }
    const ent = ents.find(x=>x.name==='word/document.xml');
    if(!ent) throw new Error('That file is not a Word document (.docx).');
    const doc = new DOMParser().parseFromString(await Zip.text(ent), 'application/xml');
    const body = doc.getElementsByTagNameNS(this.W,'body')[0];
    const ps = Array.from(body.children).filter(e=>e.localName==='p');
    const T = p => Array.from(p.getElementsByTagNameNS(this.W,'t')).map(t=>t.textContent).join('');
    const find = (fn, what) => { const p = ps.find(x=>fn(T(x).trim())); if(!p) throw new Error(`This doesn't look like the blank quote letter: it needs a "${what}" line.`); return p; };
    const P = {ents, ent, doc, body, T,
      date: find(t=>t==='DATE','DATE'), addr: find(t=>t==='ADDRESS','ADDRESS'), sv: find(t=>/^SV\s?\d/.test(t),'SV26-'),
      test: find(t=>t.startsWith('Test to ensure'),'Test to ensure “Leak Free”'), total: find(t=>/Lump Sum/.test(t),'Total Project Lump Sum'),
      close: find(t=>t.startsWith('This estimate'),'This estimate is an approximation')};
    const i = ps.indexOf(P.test); P.empty = i>0 && !T(ps[i-1]).trim() && ps[i-1].getElementsByTagNameNS(this.W,'numPr').length ? ps[i-1] : null;
    // v0.64: the "Clarifications:" heading and the bullets under it
    const hi = ps.findIndex(x=>/^Clarifications\s*:?$/i.test(T(x).trim()));
    P.clarHead = hi>=0 ? ps[hi] : null; P.clar = [];
    if(hi>=0) for(let k=hi+1;k<ps.length;k++){ if(!ps[k].getElementsByTagNameNS(this.W,'numPr').length || !T(ps[k]).trim()) break; P.clar.push(ps[k]); }
    P.ps = ps; return P;
  },
  setText(p, text){
    const W = this.W, runs = Array.from(p.children).filter(e=>e.localName==='r');
    const keep = (runs[0] || p.ownerDocument.createElementNS(W,'w:r')).cloneNode(true);
    Array.from(p.children).filter(e=>e.localName==='r'||e.localName==='proofErr').forEach(e=>p.removeChild(e));
    Array.from(keep.children).filter(e=>e.localName!=='rPr').forEach(e=>keep.removeChild(e));
    const t = p.ownerDocument.createElementNS(W,'w:t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); t.textContent = text;
    keep.appendChild(t); p.appendChild(keep); return p;
  },
  async build(tpl, L){
    const P = await this.parts(tpl.buf), W = this.W;
    this.setText(P.date, L.date);
    const lines = L.address.length ? L.address : [''];
    this.setText(P.addr, lines[0]); let prev = P.addr;
    lines.slice(1).forEach(ln=>{ const n = this.setText(P.addr.cloneNode(true), ln); prev.after(n); prev = n; });
    this.setText(P.sv, L.svLine);
    const sc = L.scope.map(s=>{ const n = this.setText(P.test.cloneNode(true), s); P.test.before(n); return n; });
    if(P.empty) P.empty.remove();
    // v0.70: a table in the scope (e.g. one row per station), placed after scope line N (0 = above them, -1 = below "Test to ensure")
    const T = LetterTable.clean(L.table);
    if(T){
      const k = T.after, frag = [this.tableSpacer(P), this.tableXml(P, T), this.tableSpacer(P)];
      const put = (ref, before) => before ? ref.before(...frag) : ref.after(...frag);
      if(k===0) put(sc[0] || P.test, true);
      else if(k>0 && k<=sc.length) put(sc[k-1], false);
      else put(P.test, false);
    }
    // v0.64: the letter's own clarifications, in order (each a copy of one of the blank's bullets)
    if(Array.isArray(L.clar) && P.clarHead && P.clar.length){
      const items = L.clar.map(c=>String(c||'').trim()).filter(Boolean), first = P.clar[0], last = P.clar[P.clar.length-1];
      items.forEach((c,i)=>first.before(this.setText((i===items.length-1 ? last : first).cloneNode(true), c)));
      P.clar.forEach(p=>p.remove());
      if(!items.length){ const nx = P.clarHead.nextElementSibling; if(nx && nx.localName==='p' && !P.T(nx).trim()) nx.remove(); P.clarHead.remove(); }
    }
    this.setText(P.total, `${L.label}: ${letterMoney(L.total)}`);
    // v1.10 second price + v1.12 cost breakdown: more lines under the total, all printed the same way (bold underlined "Label: $X.00")
    const rows = (Array.isArray(L.breakdown) ? L.breakdown : []).filter(r=>r && String(r.label||'').trim() && +r.amount > 0);
    if(L.total2 > 0 || rows.length){
      const orig = P.total.cloneNode(true), seq = [{p:P.total, row:false}];
      const add = (text, row) => { const n = this.setText(orig.cloneNode(true), text); seq[seq.length-1].p.after(n); seq.push({p:n, row}); };
      if(L.total2 > 0) add(`${L.label2 || LETTER_ALT_LABEL}: ${letterMoney(L.total2)}`, false);
      rows.forEach(r=>add(`${String(r.label).trim()}: ${letterMoney(r.amount)}`, true));
      // space after each line so Word and the PDF both honor it: a line's worth between prices and before the breakdown, a little between breakdown lines
      const W2 = this.W;
      seq.slice(0,-1).forEach((x,i)=>{
        const pPr = Array.from(x.p.children).find(e=>e.localName==='pPr'); if(!pPr) return;
        let sp = Array.from(pPr.children).find(e=>e.localName==='spacing');
        if(!sp){ sp = P.doc.createElementNS(W2,'w:spacing'); const nx = Array.from(pPr.children).find(e=>['ind','contextualSpacing','mirrorIndents','jc','rPr'].includes(e.localName)); pPr.insertBefore(sp, nx||null); }
        sp.setAttributeNS(W2,'w:after', x.row && seq[i+1].row ? '60' : '240');
      });
    }
    // v0.71: a bullet (scope line or clarification) is never split across two pages, it moves whole (Nick's ask)
    Array.from(P.body.children).filter(e=>e.localName==='p').forEach(p=>{
      const pPr = Array.from(p.children).find(e=>e.localName==='pPr');
      if(!pPr || !Array.from(pPr.children).some(e=>e.localName==='numPr') || Array.from(pPr.children).some(e=>e.localName==='keepLines')) return;
      const at = Array.from(pPr.children).find(e=>!['pStyle','keepNext'].includes(e.localName)) || null;
      pPr.insertBefore(P.doc.createElementNS(W,'w:keepLines'), at);
    });
    // keep the closing paragraph and the signature together on one page
    const all = Array.from(P.body.children).filter(e=>e.localName==='p'), c = all.indexOf(P.close);
    all.slice(c, -1).forEach(p=>{
      let pPr = Array.from(p.children).find(e=>e.localName==='pPr');
      if(!pPr){ pPr = P.doc.createElementNS(W,'w:pPr'); p.insertBefore(pPr, p.firstChild); }
      if(Array.from(pPr.children).some(e=>e.localName==='keepNext')) return;
      const st = Array.from(pPr.children).find(e=>e.localName==='pStyle'), at = st ? st.nextSibling : pPr.firstChild;
      const kn = P.doc.createElementNS(W,'w:keepNext'), kl = P.doc.createElementNS(W,'w:keepLines');
      pPr.insertBefore(kl, at); pPr.insertBefore(kn, kl);
    });
    let xml = new XMLSerializer().serializeToString(P.doc);
    if(!xml.startsWith('<?xml')) xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + xml;
    await Zip.setText(P.ent, xml);
    return {blob: new Blob([await Zip.write(P.ents).arrayBuffer()], {type:DOC_TYPES.docx}), doc: P.doc, ents: P.ents};
  },
  /* v0.70 table pieces: a small empty paragraph around the table, and the table itself (Arial 10, thin black grid,
     grey heading row that repeats on each page, rows never split across pages), lined up with the bullet text */
  tableSpacer(P){
    const W = this.W, d = P.doc, p = d.createElementNS(W,'w:p'), pPr = d.createElementNS(W,'w:pPr'), st = d.createElementNS(W,'w:pStyle');
    st.setAttributeNS(W,'w:val','Default'); pPr.appendChild(st);
    const rPr = d.createElementNS(W,'w:rPr'); ['w:sz','w:szCs'].forEach(n=>{ const e = d.createElementNS(W,n); e.setAttributeNS(W,'w:val','12'); rPr.appendChild(e); });
    pPr.appendChild(rPr); p.appendChild(pPr); return p;
  },
  tableXml(P, T){
    const W = this.W, d = P.doc, el = (n, attrs, kids) => { const e = d.createElementNS(W,'w:'+n);
      Object.entries(attrs||{}).forEach(([k,v])=>e.setAttributeNS(W,'w:'+k, String(v))); (kids||[]).forEach(c=>c && e.appendChild(c)); return e; };
    const widths = LetterTable.widths(T, LetterTable.TW), b = n => el(n, {val:'single', sz:4, space:0, color:'000000'});
    const cell = (text, w, head) => el('tc', {}, [
      el('tcPr', {}, [el('tcW', {w, type:'dxa'}), head ? el('shd', {val:'clear', color:'auto', fill:'F2F2F2'}) : null]),
      ...String(text||'').split(/\r?\n/).map(ln=>{ const rPr = () => el('rPr', {}, [el('rFonts', {ascii:'Arial', hAnsi:'Arial', cs:'Arial'}), head ? el('b') : null, head ? el('bCs') : null, el('sz', {val:20}), el('szCs', {val:20})]);
        const t = el('t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); t.textContent = ln;
        return el('p', {}, [el('pPr', {}, [el('pStyle', {val:'Default'}), el('keepLines'), rPr()]), el('r', {}, [rPr(), t])]); })]);
    const row = (cells, head) => el('tr', {}, [el('trPr', {}, [el('cantSplit'), head ? el('tblHeader') : null]), ...cells.map((c,i)=>cell(c, widths[i], head))]);
    return el('tbl', {}, [
      el('tblPr', {}, [el('tblW', {w: LetterTable.TW, type:'dxa'}), el('tblInd', {w: LetterTable.IND, type:'dxa'}),
        el('tblBorders', {}, ['top','left','bottom','right','insideH','insideV'].map(b)), el('tblLayout', {type:'fixed'}),
        el('tblCellMar', {}, [el('top', {w:LetterTable.MT, type:'dxa'}), el('left', {w:LetterTable.ML, type:'dxa'}), el('bottom', {w:LetterTable.MT, type:'dxa'}), el('right', {w:LetterTable.ML, type:'dxa'})]),
        el('tblLook', {val:'04A0', firstRow:1, lastRow:0, firstColumn:0, lastColumn:0, noHBand:0, noVBand:1})]),
      el('tblGrid', {}, widths.map(w=>el('gridCol', {w}))),
      ...(T.head ? [row(T.cols, true)] : []), ...T.rows.map(r=>row(r, false))]);
  },
  async box(){
    const el = $('#ltBox'); if(!el) return;
    const t = await this.get().catch(()=>null);
    el.innerHTML = `<div class="note">${t ? `✓ Using <b>${esc(t.name)}</b> (${Math.round(t.size/1024)} KB, uploaded ${new Date(t.at).toLocaleDateString()}). Each quote letter is a filled copy of it; this file itself is never changed.` : 'Upload your blank quote letter once (Blank quote letter-Austin Pirone.docx). The app fills a copy of it for each job.'}</div>
      <div style="margin-top:6px"><button class="btn sm" id="ltUp">${t?'Upload a new version':'Upload blank quote letter'}</button><input type="file" id="ltFile" accept=".docx" hidden></div>`;
    $('#ltUp').onclick = ()=>$('#ltFile').click();
    $('#ltFile').onchange = async e=>{ const f = e.target.files[0]; if(!f) return;
      try{ await this.upload(f); toast('Quote letter form saved'); this.box(); }catch(err){ toast(err.message||String(err)); } };
  }
};
/* ---------------- Quote letter as PDF (v0.46) ----------------
   Lays the filled letter out the way Word does and writes a PDF in the
   browser: Arial-metric fonts (Liberation Sans/Serif, same widths as Arial
   and Times New Roman, so lines break in the same places), the logos from
   your blank's headers (v0.62: no "Page X of Y" on later pages), the footer, Symbol
   bullets and the Edwardian Script signature (drawn from its outline, filled
   and stroked the way Word makes it bold). Page size, margins and line
   heights are Word's, measured from your own Word-made PDFs.            */
const LetterPdf = {
  SIG_TEXT: 'Austin Pirone',
  SIG_PATH: 'M1786 -1016Q1786 -1005 1749 -963Q1647 -846 1556 -846Q1498 -846 1461.5 -886.5Q1425 -927 1425 -993Q1425 -1049 1491 -1174Q1522 -1232 1522 -1270Q1522 -1320 1466.5 -1355.5Q1411 -1391 1331 -1391Q1102 -1391 906.5 -1215Q711 -1039 711 -834Q711 -730 776.5 -664Q842 -598 946 -598Q1059 -598 1173.5 -680.5Q1288 -763 1335 -879Q1338 -889 1343 -889Q1352 -889 1352 -879Q1352 -858 1317 -804.5Q1282 -751 1245 -715Q1110 -582 942 -582Q828 -582 759 -652Q690 -722 690 -838Q690 -1049 893.5 -1229Q1097 -1409 1335 -1409Q1440 -1409 1499.5 -1357Q1559 -1305 1559 -1214Q1559 -1146 1511 -1053Q1468 -968 1468 -938Q1468 -864 1556 -864Q1656 -864 1763 -1012Q1772 -1024 1778 -1024Q1786 -1024 1786 -1016ZM2857 -1198Q2857 -1180 2836 -1180Q2827 -1180 2769 -1192Q2662 -1214 2591 -1214Q2430 -1165 2306.5 -1024Q2183 -883 2025 -567Q1783 -82 1405 6Q1484 18 1542 18Q1726 18 1851 -100Q1972 -214 2052 -342Q2061 -356 2066 -356Q2072 -356 2073 -352Q2073 -337 1958 -197Q1851 -66 1763 -16.5Q1675 33 1548 33Q1475 33 1370 12Q1306 33 1223 33Q1165 33 1165 12Q1165 -12 1243 -12Q1298 -12 1370 -2Q1525 -39 1604.5 -124Q1684 -209 1911 -584H1526Q1281 -326 1147 -217Q834 37 557 37Q399 37 288.5 -37Q178 -111 178 -217Q178 -272 211.5 -311Q245 -350 293 -350Q358 -350 358 -287Q358 -254 335.5 -230.5Q313 -207 283 -207Q236 -207 236 -252L238 -272Q240 -276 240 -283Q240 -293 231 -293Q221 -293 211 -268Q201 -243 201 -217Q201 -119 304 -51.5Q407 16 557 16Q772 16 1030 -195Q1089 -242 1161 -319Q1304 -469 1389 -553L1419 -584H1225L1237 -602Q1333 -602 1434 -600Q1727 -926 2002.5 -1076.5Q2278 -1227 2585 -1229Q2656 -1243 2718 -1243Q2857 -1243 2857 -1198ZM2540 -1210Q2279 -1197 2056 -1060Q1833 -923 1542 -600H1921Q2049 -823 2230 -1000Q2408 -1176 2540 -1210ZM2687 -313Q2687 -290 2542 -119Q2422 23 2352 23Q2308 23 2277.5 -12.5Q2247 -48 2247 -98Q2247 -137 2286 -207L2266 -180Q2174 -62 2131 -22Q2084 23 2042 23Q1998 23 1968 -11.5Q1938 -46 1938 -96Q1938 -154 1983 -229L2165 -535Q2199 -528 2218 -528Q2237 -528 2286 -535L2048 -143Q2012 -83 2012 -37Q2012 8 2050 8Q2151 8 2374 -369L2472 -535Q2503 -528 2524 -528Q2549 -528 2595 -535L2435 -274Q2321 -88 2321 -35Q2321 8 2362 8Q2442 8 2622 -244L2653 -287L2671 -309Q2676 -319 2681 -319Q2687 -319 2687 -313ZM3025 -702Q3025 -662 2900 -543Q2894 -512 2894 -489Q2894 -431 2947 -305Q2974 -242 2974 -199Q2974 -109 2886.5 -43Q2799 23 2679 23Q2611 23 2570.5 -15.5Q2530 -54 2530 -119Q2530 -194 2583.5 -265Q2637 -336 2694 -336Q2704 -336 2712 -332L2792 -430Q2828 -473 2888 -549Q2905 -619 2940 -669Q2975 -719 3009 -719Q3025 -719 3025 -702ZM2886 -307Q2886 -337 2884 -366.5Q2882 -396 2882 -451Q2882 -496 2886 -526Q2830 -455 2724 -326Q2743 -310 2743 -287Q2743 -228 2646 -207Q2607 -198 2578.5 -164.5Q2550 -131 2550 -94Q2550 -54 2579 -27Q2608 0 2651 0Q2735 0 2810.5 -97.5Q2886 -195 2886 -307ZM3455 -543 3447 -528H3316L3093 -147Q3052 -78 3052 -37Q3052 8 3099 8Q3190 8 3406 -309Q3413 -319 3418 -319Q3424 -319 3424 -313Q3423 -310 3414 -297L3371 -238Q3183 23 3088 23Q3041 23 3009.5 -11Q2978 -45 2978 -96Q2978 -156 3031 -246L3199 -528H3097L3107 -543H3207L3324 -737Q3354 -729 3381 -729Q3409 -729 3439 -737L3324 -543ZM3752 -727Q3752 -692 3722.5 -661.5Q3693 -631 3658 -631Q3613 -631 3613 -676Q3613 -709 3644 -739.5Q3675 -770 3709 -770Q3752 -770 3752 -727ZM3766 -313Q3765 -310 3756 -297L3713 -238Q3525 23 3426 23Q3379 23 3347.5 -10.5Q3316 -44 3316 -94Q3316 -152 3385 -270L3541 -535Q3572 -528 3590 -528Q3617 -528 3666 -535L3439 -162Q3390 -81 3390 -37Q3390 8 3437 8Q3526 8 3750 -309Q3755 -319 3760 -319Q3766 -319 3766 -313ZM4569 -313Q4569 -292 4424 -119Q4305 23 4237 23Q4192 23 4161.5 -12Q4131 -47 4131 -98Q4131 -143 4149.5 -181.5Q4168 -220 4246 -334Q4327 -454 4327 -487Q4327 -528 4284 -528Q4138 -528 3834 14Q3785 10 3775 10Q3740 10 3709 14L3865 -233Q3998 -445 3998 -498Q3998 -528 3973 -528Q3922 -528 3772 -313Q3763 -300 3758 -299Q3753 -299 3752 -305Q3753 -310 3756 -313L3775 -338Q3928 -543 3981 -543Q4015 -543 4039 -512Q4063 -481 4063 -438Q4063 -374 3988 -260Q4106 -423 4169.5 -483Q4233 -543 4287 -543Q4331 -543 4361 -507Q4391 -471 4391 -418Q4391 -351 4299 -213Q4205 -72 4205 -33Q4205 8 4246 8Q4335 8 4553 -309Q4558 -319 4563 -319Q4569 -319 4569 -313ZM7233 -1040Q7233 -988 7219 -926Q7205 -864 7192 -864Q7182 -864 7182 -874Q7182 -877 7184 -883Q7211 -953 7211 -1034Q7211 -1160 7136 -1236.5Q7061 -1313 6938 -1313Q6772 -1313 6596 -1204Q6746 -1084 6746 -932Q6746 -804 6643 -709Q6540 -614 6402 -614Q6348 -614 6286 -635.5Q6224 -657 6224 -676Q6226 -682 6232 -682Q6237 -682 6248 -676Q6310 -641 6373 -641Q6487 -641 6568.5 -739Q6650 -837 6650 -973Q6650 -1090 6566 -1182Q6349 -1020 6154 -612Q6036 -365 5938 -256Q5840 -147 5663 -59Q5454 43 5290 43Q5156 43 5067 -18.5Q4978 -80 4978 -172Q4978 -223 5008.5 -260Q5039 -297 5081 -297Q5142 -297 5142 -229Q5142 -195 5121.5 -171Q5101 -147 5071 -147Q5019 -147 5021 -201Q5022 -223 5017 -223Q5001 -223 5001 -170Q5001 -87 5082.5 -32Q5164 23 5288 23Q5507 23 5685 -139Q5763 -210 5818 -284Q5878 -364 6080 -672Q6181 -824 6318 -977Q6455 -1130 6551 -1196Q6395 -1329 6093 -1329Q5671 -1329 5359 -1024Q5103 -774 5103 -553Q5103 -441 5175 -375Q5247 -309 5370 -309Q5571 -309 5785.5 -502Q6000 -695 6000 -877Q6000 -1022 5851 -1022Q5702 -1022 5531.5 -855.5Q5361 -689 5361 -543Q5361 -507 5385 -481Q5409 -455 5441 -455Q5458 -455 5458 -446Q5458 -438 5439 -438Q5391 -438 5358 -481.5Q5325 -525 5325 -588Q5325 -744 5496 -892Q5667 -1040 5847 -1040Q6019 -1040 6019 -881Q6019 -687 5800 -489Q5581 -291 5368 -291Q5229 -291 5145.5 -374.5Q5062 -458 5062 -598Q5062 -881 5381.5 -1114.5Q5701 -1348 6088 -1348Q6382 -1348 6582 -1217Q6765 -1331 6936 -1331Q7070 -1331 7151.5 -1251Q7233 -1171 7233 -1040ZM6834 -727Q6834 -692 6804.5 -661.5Q6775 -631 6740 -631Q6695 -631 6695 -676Q6695 -709 6726 -739.5Q6757 -770 6791 -770Q6834 -770 6834 -727ZM6848 -313Q6847 -310 6838 -297L6795 -238Q6607 23 6508 23Q6461 23 6429.5 -10.5Q6398 -44 6398 -94Q6398 -152 6467 -270L6623 -535Q6654 -528 6672 -528Q6699 -528 6748 -535L6521 -162Q6472 -81 6472 -37Q6472 8 6519 8Q6608 8 6832 -309Q6837 -319 6842 -319Q6848 -319 6848 -313ZM7420 -313Q7420 -305 7360 -240Q7284 -156 7217 -156Q7141 -156 7141 -244Q7141 -272 7153 -315Q7090 -260 7050.5 -206Q7011 -152 6914 14Q6861 10 6852 10Q6848 10 6791 14L6955 -252Q7078 -452 7078 -500Q7078 -528 7055 -528Q6999 -528 6852 -313Q6843 -299 6836 -299Q6832 -300 6832 -305Q6833 -310 6836 -313L6854 -338Q7008 -543 7063 -543Q7143 -543 7143 -440Q7143 -363 7061 -236Q7113 -296 7160 -334Q7198 -423 7254.5 -483Q7311 -543 7356 -543Q7387 -543 7387 -516Q7387 -468 7248 -379Q7226 -365 7182 -338L7170 -328Q7156 -282 7156 -252Q7156 -168 7219 -168Q7297 -168 7389 -297Q7409 -319 7414 -319Q7420 -319 7420 -313ZM8011 -315Q8011 -299 7952 -240Q7864 -152 7790 -152Q7759 -152 7735 -164Q7603 23 7487 23Q7427 23 7384.5 -26.5Q7342 -76 7342 -145Q7342 -299 7544 -442Q7686 -543 7778 -543Q7864 -543 7864 -451Q7864 -336 7743 -174Q7763 -162 7788 -162Q7833 -162 7893 -204Q7953 -246 7991 -305Q8002 -319 8007 -319Q8011 -319 8011 -315ZM7849 -449Q7849 -530 7776 -530Q7685 -530 7554 -356Q7423 -182 7423 -63Q7423 6 7489 6Q7597 6 7725 -172Q7696 -204 7696 -238Q7696 -287 7735 -339Q7774 -391 7811 -391Q7827 -391 7833 -371Q7849 -406 7849 -449ZM8814 -313Q8814 -292 8669 -119Q8550 23 8482 23Q8437 23 8406.5 -12Q8376 -47 8376 -98Q8376 -143 8394.5 -181.5Q8413 -220 8491 -334Q8572 -454 8572 -487Q8572 -528 8529 -528Q8383 -528 8079 14Q8030 10 8020 10Q7985 10 7954 14L8110 -233Q8243 -445 8243 -498Q8243 -528 8218 -528Q8167 -528 8017 -313Q8008 -300 8003 -299Q7998 -299 7997 -305Q7998 -310 8001 -313L8020 -338Q8173 -543 8226 -543Q8260 -543 8284 -512Q8308 -481 8308 -438Q8308 -374 8233 -260Q8351 -423 8414.5 -483Q8478 -543 8532 -543Q8576 -543 8606 -507Q8636 -471 8636 -418Q8636 -351 8544 -213Q8450 -72 8450 -33Q8450 8 8491 8Q8580 8 8798 -309Q8803 -319 8808 -319Q8814 -319 8814 -313ZM9318 -313Q9318 -310 9300 -287L9257 -233Q9050 23 8902 23Q8832 23 8784.5 -27.5Q8737 -78 8737 -154Q8737 -334 8988 -471Q9120 -543 9203 -543Q9239 -543 9264.5 -521.5Q9290 -500 9290 -469Q9290 -397 9196 -346.5Q9102 -296 8882 -252Q8814 -149 8814 -80Q8814 6 8907 6Q9065 6 9294 -303Q9306 -319 9314 -319Q9318 -318 9318 -313ZM9234 -498Q9234 -530 9199 -530Q9146 -530 9059.5 -456.5Q8973 -383 8890 -266Q9034 -303 9134 -370.5Q9234 -438 9234 -498Z',
  SIG_ADV: 9132,     // the signature's width in font units (2048 per em)
  libs: null,
  loadScript(src){ return new Promise((ok, no)=>{ const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ()=>no(new Error('could not load ' + src)); document.head.appendChild(s); }); },
  async load(){
    if(this.libs) return this.libs;
    if(!window.PDFLib) await this.loadScript('sdk/pdf-lib.min.js').catch(()=>this.loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'));
    if(!window.fontkit) await this.loadScript('sdk/fontkit.umd.min.js').catch(()=>this.loadScript('https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js'));
    const get = async n => { const r = await fetch('sdk/fonts/' + n); if(!r.ok) throw new Error('PDF fonts are only in the web app'); return new Uint8Array(await r.arrayBuffer()); };
    const [sr, sb, tr, tb] = await Promise.all(['LiberationSans-Regular.ttf','LiberationSans-Bold.ttf','LiberationSerif-Regular.ttf','LiberationSerif-Bold.ttf'].map(get));
    return this.libs = {sr, sb, tr, tb};
  },
  /* font metrics (per em): ascent includes the line gap, the way Word spaces lines */
  M: {sans:{a:(1854+67)/2048, d:434/2048}, serif:{a:(1825+87)/2048, d:443/2048}, sig:{a:1742/2048, d:672/2048}},
  BULLET_EXTRA: 0.79/11,        // a Symbol bullet makes its line this much taller (per point of size)
  PAGE: {w:612, h:792, left:54, right:558, bottom:734.4, footBase:768.24, footPitch:12.72},
  async make(doc, ents){
    const L = await this.load(); const {PDFDocument: PD, rgb: RGB} = window.PDFLib;
    const W = LetterTpl.W, kids = (el, n) => Array.from(el ? el.children : []).filter(e=>e.localName===n), kid = (el, n) => kids(el, n)[0];
    const val = (el, n, a='val') => { const k = kid(el, n); return k ? k.getAttributeNS(W, a) : null; };
    const pdf = await PD.create(); pdf.registerFontkit(window.fontkit);
    const opt = {subset:true, features:{kern:false, liga:false, clig:false, calt:false}};
    const F = {sans: await pdf.embedFont(L.sr, opt), sansB: await pdf.embedFont(L.sb, opt), serif: await pdf.embedFont(L.tr, opt), serifB: await pdf.embedFont(L.tb, opt)};
    const black = RGB(0,0,0);
    const fam = name => /edwardian/i.test(name||'') ? 'sig' : /times/i.test(name||'') ? 'serif' : 'sans';
    const fontOf = r => r.fam==='sig' ? null : F[r.fam + (r.b ? 'B' : '')];
    const isSig = (r, t) => r.fam==='sig' && t.trim()===this.SIG_TEXT;
    const width = (r, t) => r.fam==='sig' ? (isSig(r, t) ? this.SIG_ADV/2048*r.sz : F.sans.widthOfTextAtSize(t, r.sz)) : fontOf(r).widthOfTextAtSize(t, r.sz);
    // styles: "Default" is Arial 12, Normal is Times 12; runs override
    const styleFam = id => id==='Default' ? 'sans' : 'serif';
    const numInd = {};   // numbering: bullet size per numId (13 has a 10 pt bullet)
    const numEnt = ents.find(x=>x.name==='word/numbering.xml');
    if(numEnt){ const nd = new DOMParser().parseFromString(await Zip.text(numEnt), 'application/xml');
      const abs = {}; Array.from(nd.getElementsByTagNameNS(W,'abstractNum')).forEach(a=>abs[a.getAttributeNS(W,'abstractNumId')] = a);
      Array.from(nd.getElementsByTagNameNS(W,'num')).forEach(n=>{ const a = abs[val(n,'abstractNumId')]; if(!a) return;
        const lvl = Array.from(a.getElementsByTagNameNS(W,'lvl')).find(l=>l.getAttributeNS(W,'ilvl')==='0'); if(!lvl) return;
        const ind = lvl.getElementsByTagNameNS(W,'ind')[0], sz = kid(kid(lvl,'rPr'),'sz');
        numInd[n.getAttributeNS(W,'numId')] = {left:+(ind && ind.getAttributeNS(W,'left'))||720, hang:+(ind && ind.getAttributeNS(W,'hanging'))||360, sz: sz ? +sz.getAttributeNS(W,'val')/2 : null}; }); }
    // the body's paragraphs, as runs of text with their font, size, bold and underline
    const body = doc.getElementsByTagNameNS(W,'body')[0];
    const paraOf = p=>{
      const pPr = kid(p,'pPr'), st = val(pPr,'pStyle') || 'Normal', baseFam = styleFam(st);
      const rp = el => { const f = kid(el,'rFonts'), sz = kid(el,'sz');
        return {fam: f && f.getAttributeNS(W,'ascii') ? fam(f.getAttributeNS(W,'ascii')) : baseFam, sz: sz ? +sz.getAttributeNS(W,'val')/2 : 12, b: !!kid(el,'b') && kid(el,'b').getAttributeNS(W,'val')!=='0', u: !!kid(el,'u') && kid(el,'u').getAttributeNS(W,'val')!=='none'}; };
      const mark = rp(kid(pPr,'rPr'));
      const runs = kids(p,'r').map(r=>Object.assign(rp(kid(r,'rPr')), {t: kids(r,'t').map(t=>t.textContent).join('') + (kids(r,'tab').length ? '\t' : '')})).filter(r=>r.t);
      const numPr = kid(pPr,'numPr'), nid = numPr ? val(numPr,'numId') : null, ni = nid ? (numInd[nid] || {left:720, hang:360}) : null;
      const ind = kid(pPr,'ind'), at = a => ind && ind.getAttributeNS(W,a) ? +ind.getAttributeNS(W,a)/20 : null;
      const left = at('left') ?? (ni ? ni.left/20 : 0), first = at('firstLine') ?? (at('hanging')!=null ? -at('hanging') : (ni ? -ni.hang/20 : 0));
      const sp = kid(pPr,'spacing'), after = sp && sp.getAttributeNS(W,'after') ? +sp.getAttributeNS(W,'after')/20 : 0;
      return {runs, mark, bullet: ni ? {sz: ni.sz || (runs[0]||mark).sz} : null, left, first, after,
        keepNext: !!kid(pPr,'keepNext'), keepLines: !!kid(pPr,'keepLines')};
    };
    // break each paragraph into lines the way Word does: at spaces and after hyphens, trailing spaces hang past the margin
    const P = this.PAGE;
    const lay = (para, L0 = P.left, R0 = P.right) => {
      const lines = []; const x0 = L0 + para.left, avail1 = para.bullet ? R0 - x0 : R0 - (x0 + Math.max(0, para.first)), availN = R0 - x0;
      const segs = []; para.runs.forEach(r=>{ if(r.fam==='sig'){ segs.push({r, s:r.t}); return; } (r.t.match(/[^\s-]*-+(?=\S)|\S+\s*|\s+/g)||[]).forEach(s=>segs.push({r, s})); });
      let cur = [], w = 0;
      const push = () => { lines.push(cur); cur = []; w = 0; };
      for(const g of segs){
        const avail = lines.length ? availN : avail1, core = g.s.replace(/\s+$/,''), wc = width(g.r, core), wf = width(g.r, g.s);
        if(cur.length && w + wc > avail + 0.01) push();
        cur.push(g); w += wf;
      }
      push();
      return lines.map((segs, i)=>{
        const rs = segs.length ? segs.map(g=>g.r) : [para.mark];
        let a = Math.max(...rs.map(r=>this.M[r.fam].a*r.sz)), d = Math.max(...rs.map(r=>this.M[r.fam].d*r.sz));
        if(i===0 && para.bullet) a = Math.max(a, this.M.sans.a*para.bullet.sz + this.BULLET_EXTRA*para.bullet.sz);
        return {segs, a, d, x: x0 + (i===0 && !para.bullet ? para.first : 0), bullet: i===0 ? para.bullet : null, bx: x0 + para.first};
      });
    };
    const hOf = (L, from=0, to=L.lines.length) => L.lines.slice(from, to).reduce((s,l)=>s+l.a+l.d,0) + (to===L.lines.length ? L.p.after : 0);
    // v0.70 tables: each cell's paragraphs laid out inside the cell's margins; a row is as tall as its tallest cell
    const tblOf = t => {
      const tp = kid(t,'tblPr'), tw = (e, d) => e && e.getAttributeNS(W,'w') ? +e.getAttributeNS(W,'w')/20 : d;
      const x0 = P.left + tw(kid(tp,'tblInd'), 0), cm = kid(tp,'tblCellMar');
      const m = {l: tw(kid(cm,'left'), 5.4), r: tw(kid(cm,'right'), 5.4), t: tw(kid(cm,'top'), 0), b: tw(kid(cm,'bottom'), 0)};
      const grid = kids(kid(t,'tblGrid'),'gridCol').map(g=>tw(g, 0));
      const rows = kids(t,'tr').map(tr=>{
        let x = x0, gi = 0;
        const cells = kids(tr,'tc').map(tc=>{
          const tcPr = kid(tc,'tcPr'), span = +(val(tcPr,'gridSpan')||1), w = grid.slice(gi, gi+span).reduce((a,b)=>a+b,0) || tw(kid(tcPr,'tcW'), 72), fill = val(tcPr,'shd','fill');
          const c = {x, w, fill: fill && /^[0-9a-f]{6}$/i.test(fill) ? fill : null, paras: kids(tc,'p').map(p=>{ const pa = paraOf(p); return {p: pa, lines: lay(pa, x + m.l, x + w - m.r)}; })};
          x += w; gi += span; return c; });
        const ch = Math.max(0, ...cells.map(c=>c.paras.reduce((s,L)=>s+hOf(L),0)));
        return {head: !!kid(kid(tr,'trPr'),'tblHeader'), cells, mt: m.t, h: ch + m.t + m.b + 0.5}; });
      return {rows};
    };
    const laid = Array.from(body.children).filter(e=>e.localName==='p' || e.localName==='tbl').map(e=>{
      if(e.localName==='tbl') return {tbl: tblOf(e), p: {keepNext:false, keepLines:false, after:0}, lines: []};
      const p = paraOf(e); return {p, lines: lay(p)}; });
    // pages: Word's top of text on page 1 and on later pages (under the bigger header with "Page X of Y")
    const hdr = await this.headers(ents, pdf);
    const pages = [[]]; let y = hdr.firstTop;
    const newPage = () => { pages.push([]); y = hdr.otherTop; };
    for(let i=0;i<laid.length;i++){
      const L = laid[i];
      // keep-with-next chains (the closing paragraph and signature) move to the next page together
      if(L.p.keepNext && !(i>0 && laid[i-1].p.keepNext)){
        let j = i, h = 0; while(j<laid.length && laid[j].p.keepNext){ h += hOf(laid[j]); j++; }
        if(j<laid.length) h += laid[j].lines.length ? laid[j].lines[0].a + laid[j].lines[0].d : laid[j].tbl && laid[j].tbl.rows.length ? laid[j].tbl.rows[0].h : 0;
        if(y + h > P.bottom && pages[pages.length-1].length && hdr.otherTop + h <= P.bottom) newPage();
      }
      if(L.tbl){
        // a row that doesn't fit starts the next page, under a copy of the heading row
        const heads = L.tbl.rows.filter(r=>r.head);
        L.tbl.rows.forEach(r=>{
          if(y + r.h > P.bottom + 0.01 && pages[pages.length-1].length){ newPage(); if(!r.head) heads.forEach(hr=>{ pages[pages.length-1].push({row:hr, top:y}); y += hr.h; }); }
          pages[pages.length-1].push({row:r, top:y}); y += r.h; });
        continue;
      }
      if(L.p.keepLines && y + hOf(L) > P.bottom && pages[pages.length-1].length) newPage();
      L.lines.forEach((ln, k)=>{
        if(y + ln.a + ln.d > P.bottom + 0.01 && pages[pages.length-1].length) newPage();
        const base = y + ln.a; pages[pages.length-1].push({ln, base}); y = base + ln.d;
      });
      y += L.p.after;
    }
    // draw
    const N = pages.length;
    pages.forEach((items, pi)=>{
      const pg = pdf.addPage([P.w, P.h]), Y = v => P.h - v;
      hdr.draw(pg, pi, N, F, black);
      this.footer(pg, hdr.footText, F, black);
      const drawLn = (ln, base) => {
        if(ln.bullet){ const s = ln.bullet.sz; pg.drawCircle({x: ln.bx + (471.5/2048)*s, y: Y(base - (576.5/2048)*s), size: (365.5/2048)*s, color: black}); }
        let x = ln.x;
        ln.segs.forEach((g, k)=>{
          const r = g.r, text = g.s.replace(/\t/g,' ');
          if(r.fam==='sig'){
            if(isSig(r, text)) this.sig(pg, x, Y(base), r.sz, black);
            else if(text.trim()) pg.drawText(text, {x, y: Y(base), size: r.sz, font: F.sans, color: black});
          } else if(text){ pg.drawText(text, {x, y: Y(base), size: r.sz, font: fontOf(r), color: black}); }
          const wf = width(r, g.s), last = k===ln.segs.length-1 || ln.segs.slice(k+1).every(h=>!h.s.trim());
          if(r.u){ const uw = last ? width(r, g.s.replace(/\s+$/,'')) : wf; if(uw>0) pg.drawRectangle({x, y: Y(base + 1.2 + 1.2), width: uw, height: 1.2, color: black}); }
          x += wf;
        });
      };
      for(const it of items){
        if(!it.row){ drawLn(it.ln, it.base); continue; }
        const {row, top} = it;
        row.cells.forEach(c=>{
          if(c.fill){ const n = parseInt(c.fill, 16); pg.drawRectangle({x: c.x, y: Y(top + row.h), width: c.w, height: row.h, color: RGB((n>>16&255)/255, (n>>8&255)/255, (n&255)/255)}); }
          let yy = top + row.mt;
          c.paras.forEach(L=>{ L.lines.forEach(ln=>{ const base = yy + ln.a; drawLn(ln, base); yy = base + ln.d; }); yy += L.p.after; });
          pg.drawRectangle({x: c.x, y: Y(top + row.h), width: c.w, height: row.h, borderColor: black, borderWidth: 0.5});
        });
      }
    });
    return new Blob([await pdf.save()], {type:'application/pdf'});
  },
  sig(pg, x, y, sz, color){
    const s = sz/2048;
    pg.drawSvgPath(this.SIG_PATH, {x, y, scale: s, color, borderColor: color, borderWidth: 0.57257/s});
  },
  footer(pg, text, F, color){
    if(!text) return; const P = this.PAGE, sz = 11, avail = P.right - P.left;
    const words = text.split(/(\s+)/); const lines = []; let cur = '';
    words.forEach(w=>{ const t = cur + w; if(cur && F.sans.widthOfTextAtSize(t.replace(/\s+$/,''), sz) > avail){ lines.push(cur); cur = w.trimStart(); } else cur = t; });
    if(cur.trim()) lines.push(cur);
    lines.forEach((ln, i)=>{ const t = ln.replace(/\s+$/,''), w = F.sans.widthOfTextAtSize(t, sz);
      pg.drawText(t, {x: P.left + (avail - w)/2, y: P.h - (P.footBase - (lines.length-1-i)*P.footPitch), size: sz, font: F.sans, color}); });
  },
  /* the blank's headers: first page = big logo, later pages = logo + "Page X of Y"; and the footer text */
  async headers(ents, pdf){
    const W = LetterTpl.W, txt = async n => { const e = ents.find(x=>x.name===n); return e ? Zip.text(e) : null; };
    const parse = s => new DOMParser().parseFromString(s, 'application/xml');
    const docx = parse(await txt('word/document.xml'));
    const rels = parse(await txt('word/_rels/document.xml.rels'));
    const target = id => { const r = Array.from(rels.getElementsByTagName('Relationship')).find(x=>x.getAttribute('Id')===id); return r ? 'word/' + r.getAttribute('Target') : null; };
    const refs = {}; Array.from(docx.getElementsByTagNameNS(W,'headerReference')).forEach(h=>refs['h_'+h.getAttributeNS(W,'type')] = target(h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')));
    Array.from(docx.getElementsByTagNameNS(W,'footerReference')).forEach(h=>refs['f_'+h.getAttributeNS(W,'type')] = target(h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')));
    const pic = async path => {
      if(!path) return null; const x = await txt(path); if(!x) return null; const d = parse(x);
      const ext = d.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing','extent')[0];
      const blip = d.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','blip')[0];
      const relX = await txt(path.replace(/word\/(.*)$/, 'word/_rels/$1.rels'));
      let img = null;
      if(blip && relX){ const id = blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed');
        const r = Array.from(parse(relX).getElementsByTagName('Relationship')).find(e=>e.getAttribute('Id')===id);
        const ent = r && ents.find(e=>e.name==='word/' + r.getAttribute('Target'));
        if(ent){ const raw = ent.method===0 ? ent.data : await Zip.pipe(ent.data, new DecompressionStream('deflate-raw'));
          img = /\.png$/i.test(ent.name) ? await pdf.embedPng(raw) : await pdf.embedJpg(raw); } }
      const fields = /PAGE/.test(x);
      return {img, w: ext ? +ext.getAttribute('cx')/12700 : 0, h: ext ? +ext.getAttribute('cy')/12700 : 0, fields};
    };
    const first = await pic(refs.h_first || refs.h_default), other = await pic(refs.h_default || refs.h_first);
    const fx = await txt(refs.f_default || refs.f_first || '');
    const footText = fx ? Array.from(parse(fx).getElementsByTagNameNS(W,'t')).map(t=>t.textContent).join('').trim() : '';
    const TOP = 21.6, P = this.PAGE;
    return {
      footText,
      firstTop: TOP + (first ? first.h : 0) + 0.02,
      otherTop: TOP + (other ? other.h : 0) + (other && other.fields ? 2.63 : 0.02),
      draw(pg, i, n, F, color){
        const h = i===0 ? first : other; if(!h || !h.img) return;
        const base = TOP + h.h;
        // v0.62: no "Page X of Y" next to the logo on later pages (Nick asked to drop the page count)
        pg.drawImage(h.img, {x: P.left + (P.right - P.left - h.w)/2, y: P.h - base, width: h.w, height: h.h});
      }
    };
  }
};

const LETTER_ALT_LABEL = 'Alternate Lump Sum';
const LETTER_LABELS = ['Total Project Lump Sum','Budgetary Lump Sum','Credit Lump Sum'];
/* v0.64 clarifications. The shared list of common ones is Store.settings.letterClar = [{t, std}]
   (std = starts on every new quote letter). Until someone edits it, the starter list below is used:
   your blank's 5 plus ones from your own letters (Centennial Farms, MLK water heater). Each letter keeps
   its own picks, in order, in j.letter.clar. */
const LETTER_CLAR_STARTERS = [
  {t:'No permit or engineered drawings included.', std:true},
  {t:'AEMC is not responsible for hazardous material abatement if any are discovered.', std:true},
  {t:'No additional work is to be performed under this proposal.', std:true},
  {t:'No overtime or holiday rates are included in this proposal.', std:true},
  {t:'AEMC is not responsible for the condition of existing pipes and fittings.', std:true},
  {t:'Tiling will be provided in a separate quote by Action Civil.'},
  {t:'This is a combined quote of the electrical, civil, and plumbing departments.'},
  {t:'All electrical demands and connections to be provided by others.'},
  {t:'The quote does not include any permits, testing, engineered drawings, any work on alarm system, sprinklers, painting or floor coatings not described above.'},
  {t:'All work is based on unhindered access to the work area.'},
  {t:'All work is based on being performed during overtime hours.'},
  {t:'AEMC is not responsible for the removal or replacement of conveyor belts during this project.'},
  {t:'Patching and painting of walls and ceilings to be provided by others.'},
  {t:'Concrete cutting, removal and patching to be provided by others.'}
];
const ClarLib = {
  all(){ const s = Store.settings || {}; return Array.isArray(s.letterClar) ? s.letterClar : LETTER_CLAR_STARTERS; },
  own(){ const s = Store.settings; if(!Array.isArray(s.letterClar)) s.letterClar = LETTER_CLAR_STARTERS.map(x=>({t:x.t, std:!!x.std})); return s.letterClar; },
  std(){ return this.all().filter(x=>x.std).map(x=>x.t); },
  key: t => String(t||'').trim().replace(/\s+/g,' ').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').toLowerCase(),
  find(t){ const k = this.key(t); return this.all().find(x=>this.key(x.t)===k) || null; },
  add(t, std){ t = String(t||'').trim().replace(/\s+/g,' '); if(!t || this.find(t)) return false; this.own().push({t, std:!!std}); Store.save(); return true; },
  reset(){ Store.settings.letterClar = LETTER_CLAR_STARTERS.map(x=>({t:x.t, std:!!x.std})); Store.save(); }
};
/* typed ' and " become the curly marks Word puts in your letters (4’ of 2” pipe) */
const smartQ = s => String(s||'').replace(/'/g,'’').replace(/(^|[\s(\[{])"/g,'$1“').replace(/"/g,'”');
const letterDate = iso => { const [y,m,d] = String(iso).split('-'); return `${m}/${d}/${y}`; };

async function openLetter(j){
  let tpl = await LetterTpl.get().catch(()=>null);
  const par = parentOf(j);
  if(!j.letter) j.letter = {};
  const L = j.letter;
  // a change order starts from its original bid's address
  if(!(L.address||'').trim() && par && par.letter && (par.letter.address||'').trim()) L.address = par.letter.address;
  // v1.15: a new letter starts from the address on the last letter made for this job's customer
  if(!(L.address||'').trim() && (j.customer||'').trim() && typeof FollowUp!=='undefined') L.address = FollowUp.addressFor(j);
  if(!L.label) L.label = LETTER_LABELS[0];
  // v0.64: a letter starts with the clarifications starred in the shared list
  if(!Array.isArray(L.clar)) L.clar = ClarLib.std();
  let mode = 'letter', clOpen = false, clQ = '', clNew = false, clUndo = null, tbPaste = false, tbUndo = null;
  const today = new Date(), iso = new Date(today - today.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  let date = iso;
  const amount = () => letterDollars(L.total!=null && L.total!=='' ? +L.total : (+j.bidTotal||0));
  const bdRows = () => (Array.isArray(L.breakdown) ? L.breakdown : []);
  const amount2 = () => (+L.total2 > 0) ? letterDollars(L.total2) : 0;
  const lines = s => String(s||'').split(/\r?\n/).map(x=>x.trim().replace(/^[-•*]\s*/,'')).filter(Boolean);
  const fit = t => { if(!t.offsetWidth) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; };
  // the dialog may still be hidden on the first draw, and a phone can turn: size the boxes again then
  const refit = () => requestAnimationFrame(()=>document.querySelectorAll('#pickBox textarea[data-cle],#pickBox textarea[data-cll],#pickBox .tbed textarea').forEach(fit));
  if(!window._clRefit){ window._clRefit = true; window.addEventListener('resize', ()=>{ const r = window._clRefitFn; if(r) r(); }); }
  window._clRefitFn = refit;
  const clarHtml = () => {
    const on = new Set(L.clar.map(c=>ClarLib.key(c))), q = ClarLib.key(clQ);
    const lib = ClarLib.all(), match = t => !q || q.split(' ').every(w=>ClarLib.key(t).includes(w));
    const opts = lib.filter(x=>match(x.t));
    // v0.65: ones typed only for this letter (not on the list) are in the drop-down too, checked
    const extra = L.clar.map((c,i)=>({c,i})).filter(o=>!ClarLib.find(o.c) && match(o.c));
    const n = L.clar.length;
    return `<div class="ltcl">
      <div class="ltclhd f"><label>Clarifications</label><button class="btn ghost sm" id="clLib" type="button">Manage list</button></div>
      <div class="ltcladd">
        <button type="button" class="ltcladdbtn" id="clAdd" aria-expanded="${clOpen}" aria-controls="clMenu"><span>Choose clarifications</span><span class="ltclcount"><b>${n}</b> checked <span class="car" aria-hidden="true">▾</span></span></button>
        ${clOpen ? `<div class="ltclmenu" id="clMenu">
          ${lib.length > 6 ? `<input type="search" id="clQ" placeholder="Search" value="${esc(clQ)}" autocomplete="off">` : ''}
          <div class="ltclopts" role="listbox" aria-multiselectable="true" aria-label="Clarifications">
            ${extra.map(o=>`<button type="button" class="ltclopt" role="option" aria-checked="true" data-clxo="${o.i}"><span class="ck" aria-hidden="true">✓</span><span class="tx">${esc(o.c)}<span class="tag">This letter only</span></span></button>`).join('')}
            ${opts.map(x=>`<button type="button" class="ltclopt" role="option" aria-checked="${on.has(ClarLib.key(x.t))}" data-clo="${lib.indexOf(x)}"><span class="ck" aria-hidden="true">✓</span><span class="tx">${esc(x.t)}${x.std?'<span class="tag">Standard</span>':''}</span></button>`).join('')}
            ${!opts.length && !extra.length ? `<div class="ltclnone">${lib.length ? 'Nothing matches.' : 'Your list is empty. Write one below.'}</div>` : ''}
          </div>
          ${clNew ? `<div class="ltclnew"><textarea id="clNewT" rows="2" placeholder="Type the clarification">${esc(clQ)}</textarea>
            <div class="ltclrow"><label class="ltclchk"><input type="checkbox" id="clNewSave" checked> Save to my list for next time</label>
            <span style="display:flex;gap:6px"><button type="button" class="btn ghost sm" id="clNewNo">Cancel</button><button type="button" class="btn sm" id="clNewGo">Add to letter</button></span></div></div>`
          : `<div class="ltclnew" style="flex-direction:row;justify-content:space-between;align-items:center"><button type="button" class="btn ghost sm" id="clNewOpen">✎ Write a new one</button><button type="button" class="btn sm" id="clDone">Done</button></div>`}
        </div>` : ''}
      </div>
      <div class="ltclsub">On this letter <span class="lthint">printed in this order</span></div>
      ${n ? `<ol class="ltcllist">${L.clar.map((c,i)=>`<li class="ltcli"><span class="ltclnum">${i+1}</span><textarea rows="1" data-cle="${i}" aria-label="Clarification ${i+1}">${esc(c)}</textarea><div class="ltclact"><button type="button" class="ltclb" data-clu="${i}" ${i?'':'disabled'} aria-label="Move up" title="Move up">↑</button><button type="button" class="ltclb" data-cld="${i}" ${i<n-1?'':'disabled'} aria-label="Move down" title="Move down">↓</button><button type="button" class="ltclb x" data-clx="${i}" aria-label="Remove from this letter" title="Remove from this letter">✕</button></div></li>`).join('')}</ol>`
        : `<div class="ltclempty">None checked. The Clarifications heading is left off the letter.</div>`}
    </div>`;
  };
  // v0.70 a table in the scope of work (e.g. one row per station)
  const tableHtml = () => {
    const T = L.table, sc = lines(L.scope);
    const head = `<div class="ltclhd f"><label>Table <span class="lthint">optional, e.g. one row per station</span></label>${T ? '<button class="btn ghost sm" id="tbDel" type="button">Remove table</button>' : ''}</div>`;
    if(!T) return `<div class="ltcl lttb">${head}
      ${tbUndo ? `<div class="clundo" style="margin:0 0 8px"><span>Table removed (${tbUndo.rows.length} row${tbUndo.rows.length===1?'':'s'})</span><button type="button" class="btn ghost sm" id="tbUndo">Undo</button></div>` : ''}
      <div class="tbstart"><button type="button" class="ltcladdbtn" id="tbAdd"><span>+ Add a table</span><span class="ltclcount">Word and PDF</span></button>
      <button type="button" class="ltcladdbtn tbpastebtn" id="tbPaste0"><span>Paste one from Excel</span></button></div>
      ${tbPaste ? pasteBox() : ''}</div>`;
    const n = T.cols.length, at = Number.isInteger(T.after) && T.after>=0 && T.after<=sc.length ? T.after : -1;
    const pct = (w => { w = w.map(x=>Math.max(x, 170)); const t = w.reduce((a,b)=>a+b,0); return w.map(x=>x/t*100); })(LetterTable.widths({cols:T.cols, rows:T.rows, head:T.head!==false}, 1000));
    const filled = T.rows.filter(r=>r.some(c=>String(c||'').trim())).length;
    const short = t => t.length > 46 ? t.slice(0, 44) + '…' : t;
    return `<div class="ltcl lttb">${head}
      <div class="tbbar">
        <label class="tbwhere" for="tbAt"><span>Goes</span><select id="tbAt">
          <option value="0" ${at===0?'selected':''}>Above the scope bullets</option>
          ${sc.map((t,i)=>`<option value="${i+1}" ${at===i+1?'selected':''}>After scope line ${i+1}: ${esc(short(t))}</option>`).join('')}
          <option value="-1" ${at===-1?'selected':''}>Below “Test to ensure Leak Free”</option></select></label>
        <label class="ltclchk"><input type="checkbox" id="tbHead" ${T.head!==false?'checked':''}> Grey heading row</label>
      </div>
      <div class="tbwrap"><table class="tbed" style="min-width:${n*120 + 118}px">
        <colgroup>${pct.map(w=>`<col style="width:${w}%">`).join('')}<col class="tbactc"></colgroup>
        ${T.head!==false ? `<thead><tr>${T.cols.map((c,i)=>`<th><div class="tbth"><input data-tbc="${i}" value="${esc(c)}" placeholder="Heading ${i+1}" aria-label="Column ${i+1} heading"><button type="button" class="ltclb x" data-tbcx="${i}" ${n>1?'':'disabled'} aria-label="Remove column ${i+1}" title="Remove this column">✕</button></div></th>`).join('')}<th class="tbact"></th></tr></thead>` : ''}
        <tbody>${T.rows.map((r,ri)=>`<tr>${T.cols.map((_,ci)=>`<td><textarea rows="1" data-tbr="${ri}" data-tbi="${ci}" aria-label="Row ${ri+1}, ${esc(T.cols[ci]||'column '+(ci+1))}">${esc(r[ci]||'')}</textarea></td>`).join('')}
          <td class="tbact"><div class="ltclact"><button type="button" class="ltclb" data-tbu="${ri}" ${ri?'':'disabled'} aria-label="Move row up" title="Move up">↑</button><button type="button" class="ltclb" data-tbd="${ri}" ${ri<T.rows.length-1?'':'disabled'} aria-label="Move row down" title="Move down">↓</button><button type="button" class="ltclb x" data-tbx="${ri}" aria-label="Remove row" title="Remove row">✕</button></div></td></tr>`).join('')}</tbody>
      </table></div>
      <div class="tbtools"><button type="button" class="btn sm" id="tbRow">+ Row</button><button type="button" class="btn ghost sm" id="tbCol" ${n>=6?'disabled':''}>+ Column</button><button type="button" class="btn ghost sm" id="tbPaste">Paste from Excel</button>
        <span class="tbcount"><b>${filled}</b> row${filled===1?'':'s'} · ${n} column${n===1?'':'s'}</span></div>
      ${tbPaste ? pasteBox() : ''}
    </div>`;
  };
  const pasteBox = () => `<div class="ltclnew tbpaste"><textarea id="tbPasteT" rows="4" placeholder="Copy the cells in Excel or Word, then paste them here"></textarea>
    <div class="ltclrow"><label class="ltclchk"><input type="checkbox" id="tbPasteHead" checked> First row is the headings</label>
    <span style="display:flex;gap:6px"><button type="button" class="btn ghost sm" id="tbPasteNo">Cancel</button><button type="button" class="btn sm" id="tbPasteGo">${L.table ? 'Replace the table' : 'Make the table'}</button></span></div></div>`;
  const wireTable = box => {
    const T = L.table;
    const pasteWire = ()=>{ if(!$('#tbPasteT')) return;
      $('#tbPasteNo').onclick = ()=>{ tbPaste = false; draw(); };
      $('#tbPasteGo').onclick = ()=>{ const rows = LetterTable.parse($('#tbPasteT').value); if(!rows.length) return $('#tbPasteT').focus();
        const n = Math.min(6, Math.max(...rows.map(r=>r.length))), pad = r => Array.from({length:n}, (_,i)=>r[i]||'');
        const hd = $('#tbPasteHead').checked;
        L.table = {cols: hd ? pad(rows[0]) : Array(n).fill(''), rows: (hd ? rows.slice(1) : rows).map(pad), head: hd, after: T ? T.after : -1};
        tbPaste = false; tbUndo = null; Store.save(); draw(); }; };
    if(!T){
      $('#tbAdd').onclick = ()=>{ L.table = {cols:['','',''], rows:[['','',''],['','','']], head:true, after:-1}; tbUndo = null; tbPaste = false; Store.save(); draw(); const f = box.querySelector('[data-tbc="0"]'); if(f) f.focus(); };
      $('#tbPaste0').onclick = ()=>{ tbPaste = !tbPaste; draw(); if(tbPaste) $('#tbPasteT').focus(); };
      if($('#tbUndo')) $('#tbUndo').onclick = ()=>{ L.table = tbUndo; tbUndo = null; Store.save(); draw(); };
      pasteWire(); return;
    }
    box.querySelectorAll('.tbed textarea').forEach(t=>{ fit(t);
      t.oninput = ()=>{ fit(t); T.rows[+t.dataset.tbr][+t.dataset.tbi] = t.value; };
      t.onchange = ()=>{ Store.save(); };
      t.onkeydown = e=>{ if(e.key==='Enter' && !e.shiftKey && !e.altKey){ e.preventDefault(); // Enter goes to the cell below; a new row on the last one
        const r = +t.dataset.tbr, c = t.dataset.tbi; if(r===T.rows.length-1){ T.rows.push(T.cols.map(()=>'')); Store.save(); draw(); }
        const nx = box.querySelector(`[data-tbr="${r+1}"][data-tbi="${c}"]`); if(nx) nx.focus(); } }; });
    box.querySelectorAll('[data-tbc]').forEach(t=>{ t.oninput = ()=>{ T.cols[+t.dataset.tbc] = t.value; }; t.onchange = ()=>{ Store.save(); draw(); }; });
    box.querySelectorAll('[data-tbcx]').forEach(b=>b.onclick = ()=>{ const i = +b.dataset.tbcx; T.cols.splice(i,1); T.rows.forEach(r=>r.splice(i,1)); Store.save(); draw(); });
    const mv = (i, d)=>{ const a = T.rows; [a[i], a[i+d]] = [a[i+d], a[i]]; Store.save(); draw(); const b = box.querySelector(`[data-tb${d<0?'u':'d'}="${i+d}"]`); if(b && !b.disabled) b.focus(); };
    box.querySelectorAll('[data-tbu]').forEach(b=>b.onclick = ()=>mv(+b.dataset.tbu, -1));
    box.querySelectorAll('[data-tbd]').forEach(b=>b.onclick = ()=>mv(+b.dataset.tbd, 1));
    box.querySelectorAll('[data-tbx]').forEach(b=>b.onclick = ()=>{ T.rows.splice(+b.dataset.tbx, 1); if(!T.rows.length) T.rows.push(T.cols.map(()=>'')); Store.save(); draw(); });
    $('#tbRow').onclick = ()=>{ T.rows.push(T.cols.map(()=>'')); Store.save(); draw(); const f = box.querySelector(`[data-tbr="${T.rows.length-1}"][data-tbi="0"]`); if(f) f.focus(); };
    $('#tbCol').onclick = ()=>{ if(T.cols.length>=6) return; T.cols.push(''); T.rows.forEach(r=>r.push('')); Store.save(); draw(); const f = box.querySelector(`[data-tbc="${T.cols.length-1}"]`); if(f) f.focus(); };
    $('#tbPaste').onclick = ()=>{ tbPaste = !tbPaste; draw(); if(tbPaste) $('#tbPasteT').focus(); };
    $('#tbDel').onclick = ()=>{ tbUndo = L.table; L.table = null; tbPaste = false; Store.save(); draw(); };
    $('#tbAt').onchange = e=>{ T.after = +e.target.value; Store.save(); };
    $('#tbHead').onchange = e=>{ T.head = e.target.checked; Store.save(); draw(); };
    pasteWire();
  };
  const drawLib = ()=>{
    const lib = ClarLib.all(), box = $('#pickBox');
    box.innerHTML = `<h3>Common clarifications</h3>
      <div class="note">This list is shared with everyone who signs in. Tap ★ to make one start on every new quote letter. Changes here don't touch letters already made.</div>
      ${clUndo ? `<div class="clundo"><span>Removed “${esc(clUndo.x.t)}”</span><button type="button" class="btn ghost sm" id="clUndo">Undo</button></div>` : ''}
      ${lib.length ? `<ul class="cllib">${lib.map((x,i)=>`<li class="ltcli"><button type="button" class="clstar" data-cls="${i}" aria-pressed="${!!x.std}" title="${x.std?'Starts on every new letter':'Not on new letters unless picked'}" aria-label="Start every new letter with this">★</button><textarea rows="1" data-cll="${i}" aria-label="Clarification">${esc(x.t)}</textarea><div class="ltclact"><button type="button" class="ltclb x" data-clr="${i}" aria-label="Remove from the list" title="Remove from the list">✕</button></div></li>`).join('')}</ul>`
        : `<div class="ltclempty">The list is empty.</div>`}
      <div class="ltclnew" style="border:0;padding:10px 0 0"><textarea id="clLibNew" rows="2" placeholder="Add a clarification to the list"></textarea>
        <div class="ltclrow"><label class="ltclchk"><input type="checkbox" id="clLibStd"> Start every new letter with it</label><button type="button" class="btn sm" id="clLibAdd">Add to list</button></div></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px"><button type="button" class="btn ghost sm" id="clReset">Restore starter list</button><button type="button" class="btn primary" id="clBack">Back to the letter</button></div>`;
    box.querySelectorAll('textarea[data-cll]').forEach(t=>{ fit(t);
      t.oninput = ()=>fit(t);
      t.onchange = ()=>{ const v = t.value.trim().replace(/\s+/g,' '), i = +t.dataset.cll, l = ClarLib.own();
        if(!v){ t.value = l[i].t; fit(t); return; }
        const dup = ClarLib.find(v); if(dup && dup!==l[i]){ toast('That one is already on the list'); t.value = l[i].t; fit(t); return; }
        l[i].t = v; Store.save(); }; });
    refit();
    box.querySelectorAll('[data-cls]').forEach(b=>b.onclick = ()=>{ const x = ClarLib.own()[+b.dataset.cls]; x.std = !x.std; Store.save(); drawLib(); });
    box.querySelectorAll('[data-clr]').forEach(b=>b.onclick = ()=>{ const l = ClarLib.own(), i = +b.dataset.clr; clUndo = {x:l[i], i}; l.splice(i,1); Store.save(); drawLib(); });
    if($('#clUndo')) $('#clUndo').onclick = ()=>{ const l = ClarLib.own(); if(!ClarLib.find(clUndo.x.t)) l.splice(Math.min(clUndo.i, l.length), 0, clUndo.x); clUndo = null; Store.save(); drawLib(); };
    const addLib = ()=>{ const t = $('#clLibNew').value; if(!t.trim()) return $('#clLibNew').focus();
      if(!ClarLib.add(t, $('#clLibStd').checked)){ toast('That one is already on the list'); return; } clUndo = null; drawLib(); $('#clLibNew').focus(); };
    $('#clLibAdd').onclick = addLib;
    $('#clLibNew').onkeydown = e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); addLib(); } };
    $('#clReset').onclick = async ()=>{ if(!await askSure('Restore the starter list?', 'Your list goes back to the 5 standard clarifications plus the common ones from your letters. Ones you added are removed. Letters already made don\'t change.', 'Restore')) return; ClarLib.reset(); clUndo = null; drawLib(); };
    $('#clBack').onclick = ()=>{ mode = 'letter'; clUndo = null; draw(); };
  };
  const draw = ()=>{
    if(mode==='lib') return drawLib();
    const keepTop = $('#pickBox').scrollTop;
    const scope = lines(L.scope), addr = lines(L.address), tot = amount(), bd = bdRows(), bdSum = bd.reduce((a,r)=>a+(+r.amount>0 ? letterDollars(r.amount) : 0),0);
    const issues = [];
    if(!tpl) issues.push('Upload your blank quote letter (one time). It is saved for everyone who signs in.');
    if(!j.sv) issues.push('This job has no SV #.');
    if(!addr.length) issues.push('Add the address.');
    if(!scope.length) issues.push('Add at least one scope line.');
    if(!(tot>0)) issues.push('The total is $0. Enter a bid total or type the amount here.');
    const ok = !issues.length;
    $('#pickBox').innerHTML = `<h3>Quote letter</h3>
      <div class="note">Made from your blank quote letter. Everything below is saved on this job, so a revision only needs the changes.</div>
      <div class="form ltform" style="margin-top:10px">
        <div class="f"><label for="ltDate">Date</label><input type="date" id="ltDate" value="${esc(date)}"></div>
        <div class="f"><label for="ltLabel">Total line</label><select id="ltLabel">${LETTER_LABELS.map(x=>`<option ${x===L.label?'selected':''}>${x}</option>`).join('')}</select></div>
        <div class="f wide"><label for="ltAddr">Address <span class="lthint">one line each</span></label><textarea id="ltAddr" rows="4" placeholder="Company&#10;Street&#10;City, ST ZIP">${esc(L.address||'')}</textarea></div>
        <div class="f wide"><label for="ltTitle">Proposal line</label><div class="ltsv"><b>${esc(j.sv||'SV26-____')}</b><input id="ltTitle" value="${esc(L.title||'')}" placeholder="Proposal to install …"></div></div>
        <div class="f wide"><label for="ltScope">Scope of work <span class="lthint">one bullet per line. “Test to ensure Leak Free” is added last</span></label><textarea id="ltScope" rows="8" placeholder="Provide and install up to 200' of 4&quot; sch 40 PVC pipe&#10;Provide and install 2 floor drains">${esc(L.scope||'')}</textarea></div>
        <div class="f"><label for="ltTotal">Amount</label><input id="ltTotal" type="number" step="1" min="0" inputmode="numeric" value="${tot || ''}" placeholder="0"></div>
        <div class="f ltamt"><label>Prints as</label><div class="ltprint">${esc(L.label)}: ${letterMoney(tot)}</div>${amount2() ? `<div class="ltprint">${esc(L.label2 || LETTER_ALT_LABEL)}: ${letterMoney(amount2())}</div>` : ''}${bd.filter(r=>String(r.label||'').trim() && +r.amount>0).map(r=>`<div class="ltprint">${esc(smartQ(String(r.label).trim()))}: ${letterMoney(r.amount)}</div>`).join('')}${L.total!=null && L.total!=='' && letterDollars(L.total)!==letterDollars(j.bidTotal) ? `<button class="btn ghost sm" id="ltReset" type="button">Use bid total ${letterMoney(j.bidTotal||0)}</button>` : (Math.abs((+j.bidTotal||0) - tot) >= 0.005 && +j.bidTotal ? `<div class="note" style="margin-top:2px">Bid total ${money(j.bidTotal,2)}, rounded up to the whole dollar.</div>` : '')}</div>
        <div class="f wide ltsec"><div class="ltsechd"><b>Second price</b><span class="lthint">optional. Prints under the first so the customer can pick one</span></div>
          <div class="ltsecrow"><div class="f"><label for="ltTotal2">Amount</label><input id="ltTotal2" type="number" step="1" min="0" inputmode="numeric" value="${amount2() || ''}" placeholder="Leave blank for one price"></div>
          <div class="f"><label for="ltLabel2">Label</label><input id="ltLabel2" value="${esc(L.label2||'')}" placeholder="${LETTER_ALT_LABEL}" ${amount2() ? '' : 'disabled'} autocomplete="off"></div></div></div>
        <div class="f wide ltsec"><div class="ltsechd"><b>Cost breakdown</b><span class="lthint">optional. Prints under the price, one line each, in the same style</span></div>
          ${bd.map((r,i)=>`<div class="ltbdrow"><input data-bdl="${i}" value="${esc(r.label||'')}" placeholder="Line ${i+1} label" aria-label="Breakdown line ${i+1} label" autocomplete="off"><input data-bda="${i}" type="number" step="1" min="0" inputmode="numeric" value="${r.amount>0 ? letterDollars(r.amount) : ''}" placeholder="Amount" aria-label="Breakdown line ${i+1} amount"><button type="button" class="ltclb" data-bdx="${i}" aria-label="Remove line ${i+1}" title="Remove">✕</button></div>`).join('')}
          <div class="ltbdfoot"><button class="btn ghost sm" id="bdAdd" type="button">+ Add a line</button>${bdSum ? `<span class="note">Lines add to ${letterMoney(bdSum)}${Math.abs(bdSum-tot)>=1 ? ` (the total is ${letterMoney(tot)})` : ', matches the total'}</span>` : ''}</div></div>
      </div>
      ${tableHtml()}
      ${clarHtml()}
      <div class="rccheck ${ok?'ok':'bad'}">${ok ? `✓ Ready: ${scope.length} scope line${scope.length>1?'s':''} plus “Test to ensure Leak Free”, ${(()=>{ const T = LetterTable.clean(L.table); return T ? `a ${T.rows.length}-row table, ` : ''; })()}${L.clar.length} clarification${L.clar.length===1?'':'s'}, ${addr.length}-line address.` : `<b>Before it can be made:</b><ul>${issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`}
        ${!tpl ? `<div style="margin-top:8px"><button class="btn sm" id="ltUp2" type="button">Upload blank quote letter (.docx)</button><input type="file" id="ltFile2" accept=".docx" hidden></div>`:''}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="ltClose" style="margin-right:auto">Close</button><button class="btn" id="ltPrev" ${ok?'':'disabled'}>Preview</button><button class="btn" id="ltWord" ${ok?'':'disabled'}>Word only</button><button class="btn primary" id="ltGo" ${ok?'':'disabled'}>Make Word + PDF</button></div>`;
    $('#pickBox').style.width = 'min(680px,96%)'; $('#pickBox').scrollTop = keepTop;
    // v0.64 clarifications on this letter
    const box = $('#pickBox');
    wireTable(box);
    box.querySelectorAll('textarea[data-cle]').forEach(t=>{ fit(t);
      t.oninput = ()=>{ fit(t); L.clar[+t.dataset.cle] = t.value; };
      t.onchange = ()=>{ const i = +t.dataset.cle; L.clar[i] = t.value.trim().replace(/\s+/g,' '); if(!L.clar[i]) L.clar.splice(i,1); Store.save(); if(!t.value.trim()) draw(); }; });
    refit();
    const move = (i, d)=>{ const a = L.clar; [a[i], a[i+d]] = [a[i+d], a[i]]; Store.save(); draw(); const b = box.querySelector(`[data-cl${d<0?'u':'d'}="${i+d}"]`); if(b && !b.disabled) b.focus(); };
    box.querySelectorAll('[data-clu]').forEach(b=>b.onclick = ()=>move(+b.dataset.clu, -1));
    box.querySelectorAll('[data-cld]').forEach(b=>b.onclick = ()=>move(+b.dataset.cld, 1));
    box.querySelectorAll('[data-clx]').forEach(b=>b.onclick = ()=>{ L.clar.splice(+b.dataset.clx, 1); Store.save(); draw(); });
    $('#clLib').onclick = ()=>{ mode = 'lib'; clOpen = false; clNew = false; drawLib(); $('#pickBox').scrollTop = 0; };
    $('#clAdd').onclick = ()=>{ clOpen = !clOpen; clNew = false; clQ = ''; draw(); if(clOpen){ const q = $('#clQ'); if(q && matchMedia('(hover:hover)').matches) q.focus(); } };
    if(clOpen){
      const q = $('#clQ');
      if(q) q.oninput = ()=>{ clQ = q.value; const pos = q.selectionStart; draw(); const n = $('#clQ'); n.focus(); n.setSelectionRange(pos, pos); };
      box.querySelectorAll('[data-clo]').forEach(b=>b.onclick = ()=>{
        const x = ClarLib.all()[+b.dataset.clo], k = ClarLib.key(x.t), at = L.clar.findIndex(c=>ClarLib.key(c)===k);
        if(at>=0) L.clar.splice(at,1); else L.clar.push(x.t);
        Store.save(); draw(); const nb = box.querySelector(`[data-clo="${b.dataset.clo}"]`); if(nb) nb.focus(); });
      box.querySelectorAll('[data-clxo]').forEach(b=>b.onclick = ()=>{ L.clar.splice(+b.dataset.clxo, 1); Store.save(); draw(); });
      if($('#clDone')) $('#clDone').onclick = ()=>{ clOpen = false; clQ = ''; draw(); };
      if($('#clNewOpen')) $('#clNewOpen').onclick = ()=>{ clNew = true; draw(); $('#clNewT').focus(); };
      if($('#clNewNo')) $('#clNewNo').onclick = ()=>{ clNew = false; draw(); };
      if($('#clNewGo')){
        const addNew = ()=>{ const t = $('#clNewT').value.trim().replace(/\s+/g,' '); if(!t) return $('#clNewT').focus();
          if(!L.clar.some(c=>ClarLib.key(c)===ClarLib.key(t))) L.clar.push(t);
          if($('#clNewSave').checked) ClarLib.add(t, false);
          clNew = false; clQ = ''; Store.save(); draw(); };
        $('#clNewGo').onclick = addNew;
        $('#clNewT').onkeydown = e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); addNew(); } };
      }
    }
    const keep = (id, k, fn = v=>v) => $('#'+id).onchange = e=>{ L[k] = fn(e.target.value); Store.save(); draw(); };
    keep('ltAddr','address', v=>v.replace(/\s+$/,'')); keep('ltTitle','title', v=>v.trim()); keep('ltScope','scope', v=>v.replace(/\s+$/,'')); keep('ltLabel','label');
    $('#ltTotal').onchange = e=>{ const v = e.target.value; L.total = v==='' || letterDollars(v)===letterDollars(j.bidTotal) ? null : letterDollars(v); Store.save(); draw(); };
    $('#ltTotal2').onchange = e=>{ const v = e.target.value; L.total2 = v==='' || !(+v>0) ? null : letterDollars(v); Store.save(); draw(); };
    $('#ltLabel2').onchange = e=>{ L.label2 = smartQ(e.target.value.trim()); Store.save(); draw(); };
    document.querySelectorAll('#pickBox [data-bdl]').forEach(el=>el.onchange = ()=>{ L.breakdown[+el.dataset.bdl].label = smartQ(el.value.trim()); Store.save(); draw(); });
    document.querySelectorAll('#pickBox [data-bda]').forEach(el=>el.onchange = ()=>{ L.breakdown[+el.dataset.bda].amount = el.value==='' || !(+el.value>0) ? null : letterDollars(el.value); Store.save(); draw(); });
    document.querySelectorAll('#pickBox [data-bdx]').forEach(el=>el.onclick = ()=>{ L.breakdown.splice(+el.dataset.bdx,1); Store.save(); draw(); });
    $('#bdAdd').onclick = ()=>{ if(!Array.isArray(L.breakdown)) L.breakdown = []; L.breakdown.push({label:'', amount:null}); Store.save(); draw(); setTimeout(()=>{ const els = document.querySelectorAll('#pickBox [data-bdl]'); if(els.length) els[els.length-1].focus(); }, 30); };
    $('#ltDate').onchange = e=>{ date = e.target.value || iso; draw(); };
    if($('#ltReset')) $('#ltReset').onclick = ()=>{ L.total = null; Store.save(); draw(); };
    if($('#ltUp2')){ $('#ltUp2').onclick = ()=>$('#ltFile2').click();
      $('#ltFile2').onchange = async e=>{ const f = e.target.files[0]; if(!f) return;
        try{ tpl = await LetterTpl.upload(f); toast('Quote letter form saved'); draw(); }catch(err){ toast(err.message||String(err)); } }; }
    $('#ltClose').onclick = ()=>{ $('#pick').classList.remove('open'); $('#pickBox').style.width = 'min(520px,94%)'; };
    const make = () => LetterTpl.build(tpl, {date: letterDate(date), address: lines(L.address).map(smartQ), svLine: (j.sv + ' ' + smartQ((L.title||'').trim())).trim(),
          scope: lines(L.scope).map(smartQ), clar: L.clar.map(c=>smartQ(String(c||'').trim())).filter(Boolean), table: L.table, label: L.label, total: amount(), label2: L.label2, total2: amount2(), breakdown: bdRows()});
    const baseName = () => { const rv = j.revisions.length; return safeName(`${j.sv} ${j.name} Quote Letter${rv?' '+revName(rv):''}`); };
    const subLine = extra => [String(j.sv||'').toUpperCase(), j.name, extra].filter(Boolean).join(' · ');
    // v0.62: Preview shows the letter as its PDF pages before anything is saved
    $('#ltPrev').onclick = async ()=>{
      const btn = $('#ltPrev'); btn.disabled = true; btn.textContent = 'Making…';
      try{
        const made = await make(), base = baseName();
        LetterView.openMade({title: base, sub: subLine('Preview, not saved yet'), pdf: {blob: await LetterPdf.make(made.doc, made.ents), name: base + '.pdf'}, word: {blob: made.blob, name: base + '.docx'}});
      }catch(e){ toast('Could not make the preview: ' + (e.message||e)); }
      btn.disabled = false; btn.textContent = 'Preview';
    };
    const go = async withPdf => {
      const btn = $(withPdf ? '#ltGo' : '#ltWord'), label = btn.textContent;
      $('#ltGo').disabled = $('#ltWord').disabled = $('#ltPrev').disabled = true; btn.textContent = 'Making…';
      try{
        const made = await make(), base = baseName();
        const files = [{name: base + '.docx', blob: made.blob, type: DOC_TYPES.docx}];
        if(withPdf){
          try{ files.push({name: base + '.pdf', blob: await LetterPdf.make(made.doc, made.ents), type: DOC_TYPES.pdf}); }
          catch(e){ toast('The Word letter was made, but not the PDF: ' + (e.message||e)); }
        }
        // v0.62: the letter opens as its pages with Download PDF / Download Word (no automatic downloads)
        let pdfB = (files.find(f=>f.type===DOC_TYPES.pdf)||{}).blob;
        if(!pdfB) try{ pdfB = await LetterPdf.make(made.doc, made.ents); }catch(_){}
        let where = 'Made';
        const home = par || j, sub = par ? '03 Change Orders' : '01 Bid Documents';
        if(FileLayer.connected && home.folder && home.folder.status==='created'){
          try{ for(const f of files) await FileLayer.writeFile([FileLayer.folderName(home), sub, f.name], f.blob);
            where += ` and saved to ${FileLayer.folderName(home)}\\${sub}`; }catch(_){}
        }
        L.made = {at:new Date().toISOString(), name: files.map(f=>f.name).join(', '), total:amount(), total2:amount2()||undefined};
        if(!(j.customer||'').trim() && typeof FollowUp!=='undefined'){ const c = FollowUp.firstLine(L.address); if(c) j.customer = c; }   // v1.15: the customer box fills from the letter when it was left empty
        Store.save();
        $('#pick').classList.remove('open'); $('#pickBox').style.width = 'min(520px,94%)'; toast(where + ': ' + files.map(f=>f.name.slice(base.length+1)).join(' + ') + ' · ' + base);
        LetterView.openMade({title: base, sub: subLine('Made ' + fdate(new Date().toISOString().slice(0,10))),
          pdf: pdfB ? {blob: pdfB, name: base + '.pdf'} : null, word: {blob: made.blob, name: base + '.docx'}});
        if(JobDocs.avail() && typeof Cloud!=='undefined' && Cloud.canEdit()){
          try{ for(const f of files) await JobDocs.upload(j, new File([f.blob], f.name, {type:f.type}), 'letter', 'generated'); changed(); }
          catch(err){ toast('Letter made, but its copy was not saved to Documents: ' + JobDocs.why(err)); }
        }
      }catch(e){ toast('Could not make the quote letter: ' + (e.message||e)); $('#ltGo').disabled = $('#ltWord').disabled = $('#ltPrev').disabled = false; btn.textContent = label; }
    };
    $('#ltGo').onclick = ()=>go(true); $('#ltWord').onclick = ()=>go(false);
  };
  draw(); $('#pick').classList.add('open');
}
