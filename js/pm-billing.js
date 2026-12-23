/* ==========================================================================
   v1.12 BILLING REQUEST on the Project Manager page (company form "Billing Request", Rev 4 - 5/6/2021).
   Each awarded job keeps its billing requests on j.pm.bills (saved in pm/<job>, same as the other PM logs):
     [{id, date, forPM, by, name, comments, status 'Draft'|'Sent', sentDate,
       lines:[{job, phase, pct, amt, final 'Y'|'N'|'', billTo, po}]}]
   The form has 13 lines, so one request holds at most 13. The PDF is drawn with pdf-lib to the form's layout
   (positions measured from the company xlsx) and opens in the letter viewer (download / print).
   Billing is NOT the old schedule of values / pay apps (removed in v1.06): it is just this request form.
   ========================================================================== */
const PMB = window.PMB = {
  MAXL: 13, openId: null, editing: new Set(),
  d(j){ const p = PM.data(j); p.bills = p.bills||[]; return p; },
  list(j){ return this.d(j).bills.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')) || String(b.id).localeCompare(String(a.id))); },
  tot(b){ return PM.r2((b.lines||[]).reduce((t,l)=>t+(+l.amt||0),0)); },
  blankLine(j, prev){ return {job: jnum(j) || j.sv || '', phase:'', pct:'', amt:'', final:'', billTo: (prev && prev.billTo) || j.customer || '', po: prev ? prev.po : ''}; },
  fresh(j){
    const last = this.list(j)[0], lastLine = last && (last.lines||[]).slice().reverse().find(l=>l.billTo||l.po);
    return {id:PM.rid(), date:today(), forPM: last ? last.forPM : '', by: last ? last.by : '', name: j.name||'', comments:'', status:'Draft', sentDate:'',
      lines:[this.blankLine(j, lastLine)]};
  },
  /* v1.13: typing the % complete fills the amount: contract to date x % (cumulative, the form says "to date"), less what the SENT
     requests on this job already billed for the same phase. Still editable afterwards. */
  fromPct(j, b, l){
    const ph = s => String(s||'').trim().toLowerCase(), total = PM.contract(j).total;
    const prev = this.d(j).bills.filter(x=>x!==b && x.status==='Sent').reduce((t,x)=>t+(x.lines||[]).filter(y=>ph(y.phase)===ph(l.phase)).reduce((u,y)=>u+(+y.amt||0),0),0);
    return PM.r2(Math.max(0, total * (+l.pct||0) / 100 - prev));
  },
  /* total billed on requests already sent */
  sent(j){ return PM.r2(this.d(j).bills.filter(b=>b.status==='Sent').reduce((t,b)=>t+this.tot(b),0)); },
  counts(j){ const n = this.d(j).bills.filter(b=>b.status!=='Sent').length; return {n, hot:false}; },

  html(j){
    const ed = PM.ed(), L = this.list(j), c = PM.contract(j), sent = this.sent(j);
    if(this.openId && !L.some(b=>b.id===this.openId)) this.openId = null;
    const cur = this.openId || (L[0] && L[0].id);
    const card = b => this.card(j, b, ed, b.id===cur);
    return `<div class="pmcard">${PMT.head('Billing requests', 'The company Billing Request form, filled per job. One request per job or multi-trade billing; group phases by customer PO.', ed ? `<button type="button" class="btn primary" id="pmbNew">+ New billing request</button>` : '')}
      <div class="pmkpi"><span>Contract to date <b class="num">${money(c.total)}</b></span><span>Billed on sent requests <b class="num">${money(sent)}</b></span><span>Left to bill <b class="num">${money(Math.max(0,c.total-sent))}</b></span><span>Requests <b>${L.length}</b>${L.some(b=>b.status!=='Sent')?` · ${L.filter(b=>b.status!=='Sent').length} not sent`:''}</span></div>
      <div class="pmwarn" style="margin:0"><span>Do not put unrelated jobs on one request. Do not put billing notes in the email; put them in Billing comments.</span></div></div>
      ${L.length ? L.map(card).join('') : `<div class="pmcard pmempty"><b>No billing requests on this job yet</b>${ed?'Press + New billing request. The job number and name are filled in for you.':'Nothing has been requested for this job.'}</div>`}`;
  },
  /* v1.14: a request marked Sent shows as a short summary; it only opens for typing after Edit is pressed */
  summary(j, b, ed, open){
    const T = this.tot(b), L = (b.lines||[]).filter(l=>l.phase||l.pct!==''||l.amt!==''||l.billTo||l.po);
    const row = l => `<tr><td data-l="Phase">${esc(l.phase||'—')}</td><td class="nw num" data-l="% complete">${l.pct!==''&&l.pct!=null?esc(l.pct)+'%':'—'}</td><td class="nw r num" data-l="Amount">${l.amt!==''&&l.amt!=null?money(l.amt):'—'}</td><td class="nw" data-l="Final">${esc(l.final||'—')}</td><td data-l="Bill to">${esc(l.billTo||'—')}</td><td data-l="PO">${esc(l.po||'—')}</td></tr>`;
    return `<details class="pmmt pmbill" data-bill="${esc(b.id)}" ${open?'open':''}>
      <summary><span><b>${b.date?fdate(b.date):'No date'}</b> <span class="when">· ${money(T)} · ${(b.lines||[]).length} line${(b.lines||[]).length===1?'':'s'}${b.forPM?' · for '+esc(b.forPM):''}</span></span><span>${PMT.tag('ok','Sent' + (b.sentDate?' '+PMT.short(b.sentDate):''))}</span></summary>
      <div class="body">
        <div class="pmkpi"><span>Job <b>${esc(b.name||'—')}</b></span><span>Requested for <b>${esc(b.forPM||'—')}</b></span><span>Requested by <b>${esc(b.by||'—')}</b></span><span>Total <b class="num">${money(T)}</b></span></div>
        ${String(b.comments||'').trim() ? `<div class="pmsub" style="margin-top:0">Billing comments</div><div class="notes">${esc(b.comments)}</div>` : ''}
        <div><table class="pmtbl stack"><thead><tr><th>Phase</th><th>% complete</th><th class="r">Amount</th><th>Final</th><th>Bill to</th><th>PO</th></tr></thead><tbody>${L.map(row).join('') || '<tr><td colspan="6" style="color:var(--muted)">No lines.</td></tr>'}</tbody></table></div>
        <div class="pmbtns pmedit"><button type="button" class="btn primary" data-pmbpdf="${esc(b.id)}">PDF / Print</button>${ed ? `<button type="button" class="btn" data-pmbedit="${esc(b.id)}">Edit</button>` : ''}</div>
      </div></details>`;
  },
  card(j, b, ed, open){
    if(b.status==='Sent' && !this.editing.has(b.id)) return this.summary(j, b, ed, open);
    const T = this.tot(b), dis = ed ? '' : 'disabled';
    const f = (k, label, o={}) => `<div class="${o.wide?'wide':''}"><label>${label}</label>${ed ? PMT.inp('bill', b.id, k, b[k], true, Object.assign({label}, o)).replace('data-pmt="bill"', 'data-pmb="1"') : `<div class="ro">${o.type==='date' ? (b[k]?fdate(b[k]):'—') : esc(b[k]||'—')}</div>`}</div>`;
    const lrow = (l, i) => `<tr>
        <td data-l="Job number">${this.li(b, i, 'job', l.job, ed, {label:'Job number'})}</td>
        <td data-l="Phase">${this.li(b, i, 'phase', l.phase, ed, {label:'Phase'})}</td>
        <td class="w-sm" data-l="% complete to date">${this.li(b, i, 'pct', l.pct, ed, {label:'% complete to date', ph:'%', type:'number'})}</td>
        <td class="w-amt r" data-l="Amount to bill this request">${this.li(b, i, 'amt', l.amt, ed, {label:'Amount to bill this request', type:'money'})}</td>
        <td class="w-sm" data-l="Final bill (Y/N)">${ed ? `<select data-pmb-l="${i}" data-id="${esc(b.id)}" data-k="final" aria-label="Final bill"><option value=""></option><option ${l.final==='Y'?'selected':''}>Y</option><option ${l.final==='N'?'selected':''}>N</option></select>` : esc(l.final||'—')}</td>
        <td class="w2" data-l="Bill to customer">${this.li(b, i, 'billTo', l.billTo, ed, {label:'Bill to customer', dl:'ctList'})}</td>
        <td class="w2" data-l="PO number">${this.li(b, i, 'po', l.po, ed, {label:'PO number'})}</td>
        ${ed ? `<td class="x"><button type="button" class="pmx" data-pmbdel="${esc(b.id)}" data-i="${i}" title="Remove line" aria-label="Remove line">✕</button></td>` : ''}
      </tr>`;
    return `<details class="pmmt pmbill" data-bill="${esc(b.id)}" ${open?'open':''}>
      <summary><span><b>${b.date?fdate(b.date):'No date'}</b> <span class="when">· ${money(T)} · ${(b.lines||[]).length} line${(b.lines||[]).length===1?'':'s'}${b.forPM?' · for '+esc(b.forPM):''}</span></span><span>${b.status==='Sent' ? PMT.tag('ok','Sent' + (b.sentDate?' '+PMT.short(b.sentDate):'')) : PMT.tag('draft','Not sent')}</span></summary>
      <div class="body">
        <div class="pmf">
          ${f('forPM','Requested for (Action PM)',{ph:'Project manager', dl:'ctList'})}
          ${f('date','Date of request',{type:'date'})}
          ${f('by','Requested by',{ph:'Your name', dl:'ctList'})}
          ${f('name','Project or job name',{wide:true})}
          ${f('comments','Billing comments',{wide:true, type:'area', rows:5, ph:'Anything the billing office needs to know. Do not put these in the email.'})}
        </div>
        <div class="pmsub" style="margin-top:0">Lines · total ${money(T)}</div>
        <p class="pmnote" style="margin:0 0 8px">Type the % complete to date and the amount fills in: contract to date ${money(PM.contract(j).total)} x %, less what earlier sent requests billed for the same phase. You can still type over the amount.</p>
        <div><table class="pmtbl rows"><thead><tr><th>Job number</th><th>Phase</th><th>% complete</th><th>Amount</th><th>Final</th><th>Bill to customer</th><th>PO number</th></tr></thead>
          <tbody>${(b.lines||[]).map(lrow).join('')}</tbody></table></div>
        <div class="pmbtns pmedit">
          ${ed ? `<button type="button" class="btn" data-pmbadd="${esc(b.id)}" ${(b.lines||[]).length>=this.MAXL?'disabled title="The form holds 13 lines. Make another request."':''}>+ Line</button>` : ''}
          <button type="button" class="btn primary" data-pmbpdf="${esc(b.id)}">PDF / Print</button>
          ${ed && b.status==='Sent' ? `<button type="button" class="btn" data-pmbdone="${esc(b.id)}">Done editing</button>` : ''}
          ${ed ? (b.status==='Sent' ? `<button type="button" class="btn" data-pmbst="${esc(b.id)}">Mark not sent</button>` : `<button type="button" class="btn" data-pmbst="${esc(b.id)}">Mark sent</button>`) : ''}
          ${ed ? `<button type="button" class="btn ghost" data-pmbrm="${esc(b.id)}" style="margin-left:auto;color:var(--lost)">Delete request</button>` : ''}
        </div>
      </div></details>`;
  },
  li(b, i, k, v, ed, o){
    if(!ed) return o.type==='money' ? `<span class="num">${v!==''&&v!=null?money(v):'—'}</span>` : `<span>${esc(v||'—')}</span>`;
    const a = `data-pmb-l="${i}" data-id="${esc(b.id)}" data-k="${k}"`;
    if(o.type==='money') return `<input class="r num" type="number" step="any" inputmode="decimal" ${a} value="${v!==''&&v!=null?esc(v):''}" placeholder="0.00" aria-label="${esc(o.label)}">`;
    if(o.type==='number') return `<input type="number" step="any" inputmode="decimal" ${a} value="${v!==''&&v!=null?esc(v):''}" placeholder="${esc(o.ph||'')}" aria-label="${esc(o.label)}">`;
    return `<input type="text" ${a} value="${esc(v||'')}" aria-label="${esc(o.label)}" ${o.dl?`list="${o.dl}" autocomplete="off"`:''}>`;
  },

  wire(el, j){
    const d = this.d(j), ed = PM.ed(), commit = ()=>{ PM._force = true; PM.save(); };
    const q = (s, fn) => el.querySelectorAll(s).forEach(fn), one = (s, fn) => { const b = el.querySelector(s); if(b) b.onclick = fn; };
    const get = id => d.bills.find(x=>x.id===id);
    q('.pmbill', m=>m.ontoggle=()=>{ if(m.open) this.openId = m.dataset.bill; });
    q('[data-pmbpdf]', b=>b.onclick=()=>this.pdf(j, get(b.dataset.pmbpdf)));
    if(!ed) return;
    one('#pmbNew', ()=>{ const b = this.fresh(j); d.bills.push(b); this.openId = b.id; commit(); });
    q('[data-pmb-l],[data-pmb]', i=>i.onchange=()=>{
      const b = get(i.dataset.id); if(!b) return; this.openId = b.id;
      let v = i.type==='checkbox' ? i.checked : i.value; if(typeof v==='string' && i.tagName!=='TEXTAREA') v = v.trim();
      if(i.dataset.pmbL!==undefined){ const l = b.lines[+i.dataset.pmbL]; if(!l) return; if(i.dataset.k==='amt') v = v==='' ? '' : PM.r2(v); l[i.dataset.k] = v;
        if(i.dataset.k==='pct' && v!=='') l.amt = this.fromPct(j, b, l); }
      else b[i.dataset.k] = v;
      commit(); });
    q('[data-pmbadd]', x=>x.onclick=()=>{ const b = get(x.dataset.pmbadd); if(!b || b.lines.length>=this.MAXL) return; const p = b.lines[b.lines.length-1];
      b.lines.push(this.blankLine(j, p)); this.openId = b.id; commit(); });
    q('[data-pmbdel]', x=>x.onclick=()=>{ const b = get(x.dataset.pmbdel), i = +x.dataset.i; if(!b || !b.lines[i]) return; this.openId = b.id;
      const [g] = b.lines.splice(i,1); if(!b.lines.length) b.lines.push(this.blankLine(j)); commit();
      if(typeof undoToast==='function') undoToast('Line removed', ()=>{ b.lines.splice(i,0,g); if(b.lines.length>1 && !b.lines.some(l=>l.amt||l.phase||l.pct)) b.lines = b.lines.filter(l=>l===g); commit(); }); });
    q('[data-pmbedit]', x=>x.onclick=()=>{ this.editing.add(x.dataset.pmbedit); this.openId = x.dataset.pmbedit; commit(); });
    q('[data-pmbdone]', x=>x.onclick=()=>{ this.editing.delete(x.dataset.pmbdone); this.openId = x.dataset.pmbdone; commit(); });
    q('[data-pmbst]', x=>x.onclick=()=>{ const b = get(x.dataset.pmbst); if(!b) return; this.openId = b.id; this.editing.delete(b.id); if(b.status==='Sent'){ b.status = 'Draft'; b.sentDate = ''; } else { b.status = 'Sent'; b.sentDate = today(); } commit(); });
    q('[data-pmbrm]', x=>x.onclick=async ()=>{ const i = d.bills.findIndex(b=>b.id===x.dataset.pmbrm); if(i<0) return;
      if(!await askSure('Delete this billing request?', 'It is removed from this job.', 'Delete request')) return;
      const [g] = d.bills.splice(i,1); commit(); if(typeof undoToast==='function') undoToast('Request deleted', ()=>{ d.bills.splice(i,0,g); commit(); }); });
  },

  /* ---------- the PDF, drawn to the company form (Rev 4 - 5/6/2021), letter size, points from the top ---------- */
  async pdf(j, b){
    if(!b) return;
    try{
      const base = safeName([jnum(j) || j.sv, j.name, 'Billing Request', b.date].filter(Boolean).join(' '));
      const blob = await this.make(b, base);
      LetterView.openMade({title: base, sub: [j.name, 'Billing request ' + (b.date?fdate(b.date):'')].filter(Boolean).join(' · '), pdf:{blob, name: base + '.pdf'}, word:null});
    }catch(e){ console.error(e); toast('Could not make the PDF: ' + (e && e.message || e)); }
  },
  async make(b, base){
    if(!window.PDFLib) await LetterPdf.loadScript('sdk/pdf-lib.min.js').catch(()=>LetterPdf.loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'));
    const {PDFDocument, StandardFonts, rgb} = window.PDFLib, pdf = await PDFDocument.create(), H = 792;
    const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold), I = await pdf.embedFont(StandardFonts.HelveticaOblique), BI = await pdf.embedFont(StandardFonts.HelveticaBoldOblique);
    let logo = null; try{ const r = await fetch('icons/billing-logo.jpg'); if(r.ok) logo = await pdf.embedJpg(new Uint8Array(await r.arrayBuffer())); }catch(_){}
    const k = rgb(0,0,0), pg = pdf.addPage([612, H]);
    const safe = t => String(t==null?'':t).replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7e\u00a0-\u00ff]/g,'');
    const tw = (t, sz, f=R) => f.widthOfTextAtSize(safe(t), sz);
    const fit = (t, w, sz, f=R) => { t = safe(t); while(t.length>1 && tw(t, sz, f) > w) t = t.slice(0,-1); return t; };
    const text = (t, x, base, sz=9.5, f=R, al='left', col=k) => { t = safe(t); if(!t) return; pg.drawText(t, {x: al==='right' ? x - tw(t, sz, f) : al==='center' ? x - tw(t, sz, f)/2 : x, y: H-base, size: sz, font: f, color: col}); };
    const line = (x0, y0, x1, y1, th=0.6) => pg.drawLine({start:{x:x0, y:H-y0}, end:{x:x1, y:H-y1}, thickness:th, color:k});
    const X0 = 26.5, X1 = 585;
    // header
    if(logo) pg.drawImage(logo, {x:27, y:H-65, width:105, height:39.2}); else text('ACTION ELECTRICAL & MECHANICAL', X0, 50, 11, B);
    text('BILLING REQUEST', X1, 62, 15, B, 'right'); line(X0, 67.5, X1, 67.5, 1.6);
    // yellow notice
    pg.drawRectangle({x:X0, y:H-133, width:X1-X0, height:58, color:rgb(1,1,0), borderColor:k, borderWidth:1.2});
    [['PLEASE FILL OUT ONE REQUEST PER JOB OR MULTI-TRADE BILLING',I],['MULTIPLE PHASES ON A JOB CAN BE REQUESTED ON ONE FORM',I],['DO NOT PUT UNRELATED JOBS ON ONE REQUEST',I],['DO NOT PUT BILLING RELATED NOTES IN THE EMAIL',BI]].forEach(([t,f],i)=>text(t, 29, 87 + i*14.6, 8.5, f));
    // fields
    text('REQUESTED FOR:', X0+1, 148, 10); text('(ACTION PM)', X0+1, 160, 7); line(127, 164.5, 303, 164.5);
    text(fit(b.forPM, 172, 10), 130, 161, 10);
    text('DATE OF REQUEST:', 452, 160, 10, R, 'right'); line(455, 164.5, X1, 164.5); text(b.date ? fdate(b.date) : '', 459, 161, 10);
    text('REQUESTED BY:', X0+1, 187, 10); line(127, 190, 303, 190); text(fit(b.by, 172, 10), 130, 187, 10);
    text('PROJECT OR JOB NAME:', X0+1, 209, 10); line(179, 211, X1, 211); text(fit(b.name, 400, 10), 182, 208, 10);
    text('BILLING COMMENTS:', X0+1, 238, 10);
    // comments box (3 ruled rows like the form), text wrapped inside
    pg.drawRectangle({x:X0, y:H-382, width:X1-X0, height:138, borderColor:k, borderWidth:1.2}); line(X0, 290, X1, 290, 1.2); line(X0, 336, X1, 336, 1.2);
    const wrap = (t, w, sz) => { const out = []; String(t||'').split(/\r?\n/).forEach(p=>{ let ln = ''; p.split(/ +/).forEach(wd=>{ const s = ln ? ln+' '+wd : wd; if(tw(s, sz) <= w || !ln) ln = s; else { out.push(ln); ln = wd; } }); out.push(ln); }); return out; };
    wrap(b.comments, X1-X0-12, 9.5).slice(0, 12).forEach((t,i)=>text(t, X0+6, 256 + i*11.4, 9.5));
    // table
    const cx = [26.5, 83.5, 126.5, 179, 267.5, 303, 453, 585], top = 389.5, hh = 46.5, rh = 23, bot = top + hh + rh*this.MAXL;
    pg.drawRectangle({x:X0, y:H-bot, width:X1-X0, height:bot-top, borderColor:k, borderWidth:1.4});
    cx.slice(1,-1).forEach(x=>line(x, top, x, bot, 0.9)); line(X0, top+hh, X1, top+hh, 1.2);
    for(let i=1;i<this.MAXL;i++) line(X0, top+hh+rh*i, X1, top+hh+rh*i, 0.7);
    const hd = [['Job','Number'],['Phase'],['%','Complete','To Date'],['Amount ($) To Bill','This Request'],['Final','Bill','(Y/N)'],['Bill To Customer'],['PO Number']];
    hd.forEach((ls,c)=>{ const mid = (cx[c]+cx[c+1])/2, base = top + hh - 6 - (ls.length-1)*10.2; ls.forEach((t,i)=>text(t, mid, base + i*10.2, c===3?8.4:9, R, 'center')); });
    const L = (b.lines||[]).slice(0, this.MAXL);
    L.forEach((l,i)=>{ const y = top + hh + rh*(i+1) - 7.5, m = (c, t, al='left') => { const w = cx[c+1]-cx[c]-8; t = fit(t, w, 9.5); text(t, al==='right' ? cx[c+1]-4 : al==='center' ? (cx[c]+cx[c+1])/2 : cx[c]+4, y, 9.5, R, al); };
      m(0, l.job); m(1, l.phase); m(2, l.pct!==''&&l.pct!=null ? l.pct + '%' : '', 'center'); m(3, l.amt!==''&&l.amt!=null ? '$' + (+l.amt).toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2}) : '', 'right'); m(4, l.final, 'center'); m(5, l.billTo); m(6, l.po); });
    // footer
    text('REV 4 - 5/6/2021', 18, 750, 7); text('PRINTED ' + new Date().toLocaleDateString('en-US'), 18, 758, 7); text(String(base||'').toUpperCase(), 18, 766, 7); text('PAGE 1 OF 1', X1, 766, 7, R, 'right');
    pdf.setTitle('Billing Request ' + (b.name||'')); pdf.setAuthor('Action Electrical & Mechanical Contractors'); pdf.setCreator('Action Project PRO');
    return new Blob([await pdf.save()], {type:'application/pdf'});
  }
};
