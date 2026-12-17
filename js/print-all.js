/* v0.66 Print all files.
   "Print all" on a job's Files card gathers every saved file of the job (quote letters, recaps,
   material quote PDFs, warehouse forms and other uploads) and builds one PDF to print or download,
   with a cover page that lists what is inside. "Download .zip" saves the original files instead.
   - PDFs are copied page for page (pdf-lib). Locked/encrypted PDFs are drawn as page images (pdf.js).
   - Word files go through the same layout as the quote letter viewer (LetterView.wordToPdf).
     When a letter has a PDF and a Word copy, only the PDF is printed; both go in the zip.
   - Excel files (recaps, warehouse forms) are drawn from their saved cell values: the recap's
     "Install Recap 1" and "Install material list 1" tabs, otherwise the tabs with a print area.
   Nothing is changed or uploaded; printing is reading, so view-only logins can use it too. */
const SheetPdf = {
  BUILTIN: {0:'General',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',5:'$#,##0_);($#,##0)',6:'$#,##0_);[Red]($#,##0)',7:'$#,##0.00_);($#,##0.00)',8:'$#,##0.00_);[Red]($#,##0.00)',
    9:'0%',10:'0.00%',11:'0.00E+00',12:'# ?/?',13:'# ??/??',14:'m/d/yyyy',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:'m/d/yyyy h:mm',
    37:'#,##0_);(#,##0)',38:'#,##0_);[Red](#,##0)',39:'#,##0.00_);(#,##0.00)',40:'#,##0.00_);[Red](#,##0.00)',
    41:'_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',42:'_($* #,##0_);_($* (#,##0);_($* "-"_);_(@_)',43:'_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)',44:'_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
    45:'mm:ss',46:'[h]:mm:ss',47:'mm:ss.0',48:'##0.0E+0',49:'@'},
  attr(s, n){ const m = String(s).match(new RegExp('\\s' + n + '="([^"]*)"')); return m ? XLCalc.unesc(m[1]) : null; },
  section(xml, tag){ const m = xml.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`)); return m ? m[0] : ''; },
  items(sec, tag){ return [...sec.matchAll(new RegExp(`<${tag}(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</${tag}>)`, 'g'))].map(m=>m[0]); },
  rgb(s){ const m = String(s||'').match(/rgb="([0-9A-Fa-f]{6,8})"/); if(!m) return null; const h = m[1].slice(-6); return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255); },
  styles(xml){
    const S = {fmt:{}, fonts:[], fills:[], borders:[], xf:[]};
    if(!xml) return S;
    for(const m of xml.matchAll(/<numFmt [^>]*>/g)) S.fmt[+this.attr(m[0],'numFmtId')] = this.attr(m[0],'formatCode');
    S.fonts = this.items(this.section(xml,'fonts'),'font').map(f=>({b: /<b\/>|<b val="(1|true)"\/>/.test(f), i: /<i\/>|<i val="(1|true)"\/>/.test(f), sz: +((f.match(/<sz val="([\d.]+)"/)||[])[1]) || 11,
      color: (()=>{ const c = (f.match(/<color [^>]*>/)||[])[0]; return c ? this.rgb(c) : null; })()}));
    S.fills = this.items(this.section(xml,'fills'),'fill').map(f=>/patternType="solid"/.test(f) ? this.rgb((f.match(/<fgColor [^>]*>/)||[''])[0]) : null);
    S.borders = this.items(this.section(xml,'borders'),'border').map(b=>{ const o = {};
      for(const side of ['left','right','top','bottom']){ const m = b.match(new RegExp(`<${side} style="(\\w+)"`)); if(m && m[1]!=='none') o[side] = m[1]; }
      return o; });
    S.xf = this.items(this.section(xml,'cellXfs'),'xf').map(x=>{ const head = x.match(/<xf[^>]*>/)[0], al = (x.match(/<alignment [^>]*>/)||[''])[0];
      return {num: +this.attr(head,'numFmtId')||0, font: +this.attr(head,'fontId')||0, fill: +this.attr(head,'fillId')||0, border: +this.attr(head,'borderId')||0,
        h: this.attr(al,'horizontal'), v: this.attr(al,'vertical'), wrap: this.attr(al,'wrapText')==='1' || this.attr(al,'wrapText')==='true', indent: +this.attr(al,'indent')||0}; });
    return S;
  },
  /* format codes: the common ones in estimating sheets (money, accounting, decimals, %, dates) */
  splitSec(code){ const out = []; let cur = '', q = false;
    for(let i=0;i<code.length;i++){ const ch = code[i];
      if(ch==='"') q = !q;
      if(ch==='\\' && !q){ cur += ch + (code[i+1]||''); i++; continue; }
      if(ch===';' && !q){ out.push(cur); cur = ''; continue; }
      cur += ch; }
    out.push(cur); return out; },
  general(v){
    if(Number.isInteger(v) && Math.abs(v) < 1e11) return String(v);
    let s = String(parseFloat(v.toPrecision(10))); if(s.length > 11) s = String(parseFloat(v.toPrecision(7)));
    return s;
  },
  fmt(v, id, code){
    if(v==null) return '';
    if(typeof v==='boolean') return v ? 'TRUE' : 'FALSE';
    if(typeof v==='object') return v.err || '';
    if(typeof v!=='number') return String(v);
    code = code || this.BUILTIN[id] || 'General';
    if(/^general$/i.test(code.trim())) return this.general(v);
    const secs = this.splitSec(code);
    let sec = secs[0], neg = false;
    if(v < 0 && secs.length > 1 && secs[1]!==''){ sec = secs[1]; v = -v; }
    else if(v < 0){ neg = true; v = -v; }
    if(v === 0 && secs.length > 2 && secs[2]!=='') sec = secs[2];
    // drop colors/conditions, padding (_x), fill (*x); keep quoted text and \x escapes as literal text
    sec = sec.replace(/\[(?:Red|Black|Blue|Green|White|Yellow|Magenta|Cyan|Color\s*\d+|[<>=][^\]]*)\]/gi,'').replace(/\[\$([^\]-]*)[^\]]*\]/g,'"$1"');
    let lit = '', parts = [];   // tokens: {t:'lit', s} or {t:'code', s}
    for(let i=0;i<sec.length;i++){ const ch = sec[i];
      if(ch==='_' || ch==='*'){ i++; continue; }
      if(ch==='\\'){ parts.push({t:'lit', s:sec[i+1]||''}); i++; continue; }
      if(ch==='"'){ const e = sec.indexOf('"', i+1); parts.push({t:'lit', s:sec.slice(i+1, e<0?undefined:e)}); i = e<0 ? sec.length : e; continue; }
      parts.push({t:'code', s:ch}); }
    const codeStr = parts.filter(p=>p.t==='code').map(p=>p.s).join('');
    if(/[dmyhs]/i.test(codeStr) && !/[0#]/.test(codeStr)) return this.date(v, codeStr);
    if(!/[0#]/.test(codeStr)) return (neg?'-':'') + parts.map(p=>p.t==='lit' ? p.s : (/[?@]/.test(p.s) ? '' : p.s)).join('').trim();
    const pct = codeStr.includes('%'); if(pct) v *= 100;
    const dm = codeStr.match(/\.([0#?]+)/), dec = dm ? dm[1].replace(/[#?]/g,'').length + Math.min(dm[1].replace(/0/g,'').length, (String(v).split('.')[1]||'').length) : 0;
    const thou = /[#0?],[#0?]/.test(codeStr);
    let num = v.toFixed(Math.min(dec, 10));
    if(thou){ const [a,b] = num.split('.'); num = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b!=null ? '.'+b : ''); }
    if(/^0\./.test(num) && /^[#,]*\./.test(codeStr.replace(/[^#0.,]/g,''))) num = num.slice(1);
    // text before the first and after the last digit placeholder
    const first = parts.findIndex(p=>p.t==='code' && /[0#?]/.test(p.s));
    let last = -1; parts.forEach((p,i)=>{ if(p.t==='code' && /[0#?.,]/.test(p.s)) last = i; });
    const txt = arr => arr.map(p=>p.t==='lit' ? p.s : (/[0#?.,E+\-@]/.test(p.s) ? '' : p.s)).join('');
    const pre = txt(parts.slice(0, first)).replace(/\s+/g,' '), post = txt(parts.slice(last+1)).replace(/\s+/g,' ');
    return ((neg ? '-' : '') + pre.trimStart() + num + post.trimEnd()).trim();
  },
  date(v, code){
    const d = new Date(Math.round((v - 25569) * 864e5)); if(isNaN(d)) return String(v);
    const M = d.getUTCMonth(), D = d.getUTCDate(), Y = d.getUTCFullYear(), mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][M];
    if(/mmmm/i.test(code)) return `${['January','February','March','April','May','June','July','August','September','October','November','December'][M]} ${D}, ${Y}`;
    if(/mmm/i.test(code)) return /y/i.test(code) ? (/d/i.test(code) ? `${D}-${mon}-${String(Y).slice(/yyyy/i.test(code)?0:2)}` : `${mon}-${String(Y).slice(2)}`) : `${D}-${mon}`;
    const yy = /yyyy/i.test(code) ? Y : String(Y).slice(2), mm = /mm/.test(code) ? String(M+1).padStart(2,'0') : M+1, dd = /dd/.test(code) ? String(D).padStart(2,'0') : D;
    return /y/i.test(code) ? `${mm}/${dd}/${yy}` : `${mm}/${dd}`;
  },
  ref(s){ const m = String(s).replace(/\$/g,'').match(/^([A-Z]+)(\d+)$/); return m ? {c: XLCalc.colNum(m[1]), r: +m[2]} : null; },
  range(s){ const t = String(s).split('!').pop().split(',')[0].replace(/\$/g,''); const [a,b] = t.split(':'); const A = this.ref(a), B = this.ref(b||a); return A && B ? {r0:Math.min(A.r,B.r), c0:Math.min(A.c,B.c), r1:Math.max(A.r,B.r), c1:Math.max(A.c,B.c)} : null; },

  /* workbook bytes -> PDF bytes */
  async make(u8){
    const ents = Zip.read(u8), get = n => ents.find(x=>x.name===n), {map} = await XL.sheets(ents);
    const wb = await Zip.text(get('xl/workbook.xml'));
    const tabs = [...wb.matchAll(/<sheet [^>]*>/g)].map((m,i)=>({name: this.attr(m[0],'name'), hidden: /state="(hidden|veryHidden)"/.test(m[0]), i}));
    const pa = {}; for(const m of wb.matchAll(/<definedName ([^>]*)>([^<]*)<\/definedName>/g)) if(/name="_xlnm\.Print_Area"/.test(m[1])){ const id = this.attr(m[1],'localSheetId'); if(id!=null) pa[+id] = XLCalc.unesc(m[2]); }
    let pick;
    if(map[RECAP_RC] && map[RECAP_ML]) pick = [RECAP_RC, RECAP_ML].map(n=>tabs.find(t=>t.name===n)).filter(Boolean);
    else { pick = tabs.filter(t=>!t.hidden && pa[t.i]).slice(0, 8); if(!pick.length) pick = tabs.filter(t=>!t.hidden).slice(0, 1); }
    if(!pick.length) throw new Error('No sheets to print in this workbook.');
    const sstE = get('xl/sharedStrings.xml'), stE = get('xl/styles.xml');
    const sst = XLCalc.sst(sstE ? await Zip.text(sstE) : ''), S = this.styles(stE ? await Zip.text(stE) : '');
    const L = await LetterPdf.load(), {PDFDocument: PD} = window.PDFLib;
    const pdf = await PD.create(); pdf.registerFontkit(window.fontkit);
    const F = {r: await pdf.embedFont(L.sr, {subset:true}), b: await pdf.embedFont(L.sb, {subset:true})};
    let n = 0;
    for(const t of pick){ const e = map[t.name]; if(!e) continue; n += this.sheet(pdf, F, await Zip.text(e), sst, S, pa[t.i] ? this.range(pa[t.i]) : null); }
    if(!n) throw new Error('The workbook has nothing to print.');
    return await pdf.save();
  },
  /* one sheet -> pages; returns the page count */
  sheet(pdf, F, xml, sst, S, area){
    const {rgb: RGB} = window.PDFLib;
    const cells = XLCalc.cells(xml, sst);
    const fp = this.section(xml, 'sheetFormatPr') || (xml.match(/<sheetFormatPr[^>]*>/)||[''])[0];
    const defW = +this.attr(fp,'defaultColWidth') || ((+this.attr(fp,'baseColWidth') || 8) + 0.71), defH = +this.attr(fp,'defaultRowHeight') || 15;
    const colW = {}, colHide = new Set();
    for(const m of xml.matchAll(/<col [^>]*>/g)){ const a = +this.attr(m[0],'min'), b = +this.attr(m[0],'max'), w = this.attr(m[0],'width'), h = this.attr(m[0],'hidden');
      for(let c=a; c<=Math.min(b, a+200); c++){ if(w!=null) colW[c] = +w; if(h==='1'||h==='true') colHide.add(c); } }
    const rowH = {}, rowHide = new Set();
    for(const m of xml.matchAll(/<row [^>]*>/g)){ const r = +this.attr(m[0],'r'), h = this.attr(m[0],'ht'), hd = this.attr(m[0],'hidden');
      if(h!=null && this.attr(m[0],'customHeight')!=null) rowH[r] = +h; else if(h!=null) rowH[r] = +h; if(hd==='1'||hd==='true') rowHide.add(r); }
    const has = c => c && c.v!=null && c.v!=='' && !(typeof c.v==='object' && !c.v.err);
    let R = area;
    if(!R){ R = {r0:1, c0:1, r1:0, c1:0}; for(const c of cells.values()) if(has(c)){ R.r1 = Math.max(R.r1, c.row); R.c1 = Math.max(R.c1, c.col); } }
    if(!R.r1 || !R.c1) return 0;
    R.r1 = Math.min(R.r1, R.r0 + 1500); R.c1 = Math.min(R.c1, R.c0 + 60);
    const cols = [], rows = [];
    for(let c=R.c0; c<=R.c1; c++) if(!colHide.has(c)) cols.push(c);
    for(let r=R.r0; r<=R.r1; r++) if(!rowHide.has(r)) rows.push(r);
    const wPt = c => { const w = colW[c] ?? defW; return w <= 0 ? 0 : Math.trunc(w * 7 + 5) * 0.75; }, hPt = r => rowH[r] ?? defH;
    // merged cells
    const mergeAt = new Map(), covered = new Set();
    for(const m of xml.matchAll(/<mergeCell ref="([^"]+)"/g)){ const g = this.range(m[1]); if(!g) continue; mergeAt.set(g.c0 + ':' + g.r0, g);
      for(let r=g.r0; r<=g.r1; r++) for(let c=g.c0; c<=g.c1; c++) if(r!==g.r0 || c!==g.c0) covered.add(c + ':' + r); }
    // page and scale
    const ps = (xml.match(/<pageSetup [^>]*>/)||[''])[0], pm = (xml.match(/<pageMargins [^>]*>/)||[''])[0];
    const land = this.attr(ps,'orientation')==='landscape', PW = land ? 792 : 612, PH = land ? 612 : 792;
    const mg = k => Math.max(0.35, Math.min(1.2, +(this.attr(pm,k) ?? 0.5))) * 72;
    const ml = mg('left'), mr = mg('right'), mt = mg('top'), mb = mg('bottom');
    const aw = PW - ml - mr, ah = PH - mt - mb;
    const X = [0]; cols.forEach((c,i)=>X.push(X[i] + wPt(c)));
    const totW = X[X.length-1] || 1, totH = rows.reduce((a,r)=>a + hPt(r), 0) || 1;
    let s;
    if(/<pageSetUpPr[^>]*fitToPage="(1|true)"/.test(xml)){
      const fw = +(this.attr(ps,'fitToWidth') ?? 1), fh = +(this.attr(ps,'fitToHeight') ?? 1);
      s = Math.min(1, aw / totW, fh > 0 ? ah * fh / totH : Infinity);
    } else s = Math.min((+this.attr(ps,'scale') || 100) / 100, aw / totW);
    s = Math.max(s, 0.2);
    const grid = /<printOptions[^>]*gridLines="(1|true)"/.test(xml);
    const ci = new Map(cols.map((c,i)=>[c,i]));
    // rows into pages
    const pages = []; let cur = [], used = 0;
    for(const r of rows){ const h = hPt(r) * s; if(cur.length && used + h > ah + 0.01){ pages.push(cur); cur = []; used = 0; } cur.push(r); used += h; }
    if(cur.length) pages.push(cur);
    const black = RGB(0,0,0), gridC = RGB(.82,.84,.87);
    const bw = st => st==='medium'||st==='mediumDashed'||st==='mediumDashDot' ? 1.1 : st==='thick' ? 1.6 : st==='double' ? 1.2 : st==='hair' ? 0.3 : 0.55;
    for(const pr of pages){
      const page = pdf.addPage([PW, PH]);
      const Y = {}; let y = PH - mt; for(const r of pr){ Y[r] = y; y -= hPt(r) * s; } Y.end = y;
      const top = r => Y[r], bot = r => { const i = pr.indexOf(r); return i < pr.length-1 ? Y[pr[i+1]] : Y.end; };
      const xs = c => ml + X[ci.get(c)] * s, xe = c => ml + X[ci.get(c)+1] * s;
      const spanEnd = (g, axis) => { // last visible col/row of a merge that is on this page
        if(axis==='c'){ let e = g.c0; for(let c=g.c0; c<=g.c1; c++) if(ci.has(c)) e = c; return e; }
        let e = g.r0; for(let r=g.r0; r<=g.r1; r++) if(pr.includes(r)) e = r; return e; };
      // fills, then grid and borders, then text
      const texts = [];
      for(const r of pr) for(const c of cols){
        const key = c + ':' + r, cell = cells.get(XLCalc.colName(c) + r);
        const xf = S.xf[cell ? +((cell.attrs.match(/ s="(\d+)"/)||[])[1]||0) : 0] || {};
        const x0 = xs(c), x1 = xe(c), y0 = top(r), y1 = bot(r);
        const fill = S.fills[xf.fill];
        if(fill && !covered.has(key)){ const g = mergeAt.get(key); const ex = g ? xe(spanEnd(g,'c')) : x1, ey = g ? bot(spanEnd(g,'r')) : y1;
          page.drawRectangle({x:x0, y:ey, width:ex-x0, height:y0-ey, color:RGB(...fill)}); }
        if(grid){ page.drawLine({start:{x:x0,y:y1}, end:{x:x1,y:y1}, thickness:.25, color:gridC}); page.drawLine({start:{x:x1,y:y0}, end:{x:x1,y:y1}, thickness:.25, color:gridC}); }
        const b = S.borders[xf.border] || {};
        if(b.top) page.drawLine({start:{x:x0,y:y0}, end:{x:x1,y:y0}, thickness:bw(b.top)*Math.max(s,.6), color:black});
        if(b.bottom) page.drawLine({start:{x:x0,y:y1}, end:{x:x1,y:y1}, thickness:bw(b.bottom)*Math.max(s,.6), color:black});
        if(b.left) page.drawLine({start:{x:x0,y:y0}, end:{x:x0,y:y1}, thickness:bw(b.left)*Math.max(s,.6), color:black});
        if(b.right) page.drawLine({start:{x:x1,y:y0}, end:{x:x1,y:y1}, thickness:bw(b.right)*Math.max(s,.6), color:black});
        if(covered.has(key) || !has(cell)) continue;
        texts.push({r, c, cell, xf});
      }
      for(const {r, c, cell, xf} of texts){
        const fnt = S.fonts[xf.font] || {sz:11}, font = fnt.b ? F.b : F.r, size = fnt.sz * s;
        const isNum = typeof cell.v==='number';
        let str = isNum ? this.fmt(cell.v, xf.num, S.fmt[xf.num]) : this.fmt(cell.v, 0, '@');
        str = str.replace(/[\u0000-\u0008\u000B-\u001F]/g,'');
        if(!str.trim()) continue;
        const g = mergeAt.get(c + ':' + r);
        let x0 = xs(c), x1 = g ? xe(spanEnd(g,'c')) : xe(c);
        const y0 = top(r), y1 = g ? bot(spanEnd(g,'r')) : bot(r);
        let h = xf.h || (isNum ? 'right' : (typeof cell.v==='boolean' ? 'center' : 'left'));
        if(h==='centerContinuous') h = 'center'; if(h==='fill' || h==='justify' || h==='distributed') h = 'left';
        // left text with room to the right spills into empty cells, the way Excel prints it
        if(!g && !xf.wrap && h==='left' && !isNum){ const i = ci.get(c);
          for(let k=i+1; k<cols.length; k++){ const cc = cols[k], n = cells.get(XLCalc.colName(cc) + r); if(has(n) || covered.has(cc+':'+r) || mergeAt.has(cc+':'+r)) break;
            if(font.widthOfTextAtSize(str, size) <= x1 - x0 - 3*s) break; x1 = xe(cc); } }
        // right-aligned text spills left, centered text both ways (empty neighbours only)
        if(!g && !xf.wrap && !isNum && (h==='right' || h==='center')){ const i = ci.get(c), free = cc => { const n = cells.get(XLCalc.colName(cc) + r); return !(has(n) || covered.has(cc+':'+r) || mergeAt.has(cc+':'+r)); };
          let a = i, z = i; const need = () => font.widthOfTextAtSize(str, size) > xe(cols[z]) - xs(cols[a]) - 3*s;
          while(need()){ const L = a > 0 && free(cols[a-1]), Rr = h==='center' && z < cols.length-1 && free(cols[z+1]); if(!L && !Rr) break; if(L) a--; if(Rr && need()) z++; }
          x0 = xs(cols[a]); x1 = xe(cols[z]); }
        const pad = 2 * s + (xf.indent || 0) * 9 * s, room = Math.max(1, x1 - x0 - 2*pad);
        const color = fnt.color && !(fnt.color[0]>.9 && fnt.color[1]>.9 && fnt.color[2]>.9) ? RGB(...fnt.color) : black;
        let lines;
        if(xf.wrap){ lines = []; for(const para of str.split(/\r?\n/)){ let line = '';
            for(const w of para.split(/(\s+)/)){ const t = line + w; if(line && font.widthOfTextAtSize(t.trimEnd(), size) > room){ lines.push(line.trimEnd()); line = w.trimStart(); } else line = t; }
            lines.push(line.trimEnd()); } }
        else lines = [str.replace(/\r?\n/g,' ')];
        const lh = size * 1.18, boxH = y0 - y1, maxL = Math.max(1, Math.floor((boxH + 0.5) / lh)); lines = lines.slice(0, xf.wrap ? maxL : 1);
        const fit = t => { if(font.widthOfTextAtSize(t, size) <= room + 0.5) return t;
          if(isNum) { const sz2 = size * room / font.widthOfTextAtSize(t, size); return sz2 >= size*0.7 ? {t, sz:sz2} : '#'.repeat(Math.max(1, Math.floor(room / font.widthOfTextAtSize('#', size)))); }
          let lo = 0, hi = t.length; while(lo < hi){ const mid = (lo + hi + 1) >> 1; if(font.widthOfTextAtSize(t.slice(0, mid), size) <= room + 0.5) lo = mid; else hi = mid - 1; } return t.slice(0, lo); };
        const v = xf.v || 'bottom', blockH = lines.length * lh;
        let by = v==='top' ? y0 - size*0.95 - 1*s : v==='center' ? y1 + (boxH + blockH)/2 - size*0.95 : y1 + blockH - lh + size*0.22 + 1.2*s;
        for(const raw of lines){
          const f = fit(raw), t = typeof f==='string' ? f : f.t, sz = typeof f==='string' ? size : f.sz;
          if(t){ const w = font.widthOfTextAtSize(t, sz), x = h==='right' ? x1 - pad - w : h==='center' ? x0 + (x1 - x0 - w)/2 : x0 + pad;
            try{ page.drawText(t, {x, y:by, size:sz, font, color}); }catch(_){ page.drawText(t.replace(/[^\x20-\x7e]/g,'?'), {x, y:by, size:sz, font, color}); } }
          by -= lh;
        }
      }
    }
    return pages.length;
  }
};

const PrintAll = {
  el: null, st: null,
  ICON: {
    print: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.5V3h9v4.5"/><rect x="2.5" y="7.5" width="15" height="7" rx="1.6"/><path d="M5.5 12h9v5h-9z" fill="var(--panel)"/><circle cx="14.6" cy="10.1" r=".8" fill="currentColor" stroke="none"/></svg>',
    pdf: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/></svg>',
    zip: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 2.5h7l3 3v8H3z"/><path d="M7 2.5v1.5M7 5.5v1.5M7 8.5v1.5" stroke-linecap="round"/><rect x="6" y="10.5" width="2" height="2" rx=".4"/></svg>',
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>'
  },
  GROUPS: [['letter','Quote letters'],['rfi','RFIs'],['foreman',"Foreman's reports"],['recap','Recaps'],['quote','Material quotes'],['form','Forms & other files']],
  base: n => String(n||'').replace(/\.[^.\\/]+$/,''),
  ios(){ return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints > 1); },
  android(){ return /Android/i.test(navigator.userAgent); },

  /* every saved file of the job, in print order */
  items(j){
    const L = [];
    (j.quotePdfs||[]).forEach(e=>L.push({id:'q:'+e.id, k:'quote', e, name:e.name||'Quote.pdf', at:String(e.at||''), sub:[e.supplier, e.docNo ? '#'+e.docNo : ''].filter(Boolean).join(' · ')}));
    docsOf(j).forEach(e=>{ const k = e.kind==='letter' ? 'letter' : e.kind==='recap' ? 'recap' : e.kind==='rfi' ? 'rfi' : e.kind==='foreman' ? 'foreman' : 'form';
      L.push({id:'d:'+e.id, k, e, name:e.name||'Document', at:String(e.at||''), sub: e.from==='generated' ? 'Made in the app' : e.from==='tool forms' ? 'Warehouse forms' : e.from==='claude' ? 'Added by Claude' : ''}); });
    L.forEach(it=>{ const x = JobDocs.ext(it.name); it.x = x;
      it.type = x==='pdf' ? 'pdf' : x==='docx' ? 'word' : (x==='xlsx' || x==='xlsm') ? 'excel' : 'other';
      if(it.k==='form' && it.type==='word' && /quote|proposal|letter/i.test(it.name)) it.k = 'letter';
      it.on = true; it.state = 'wait'; });
    // a letter saved as PDF and Word: print the PDF, zip both
    L.forEach(it=>{ if(it.type!=='word') return; const b = this.base(it.name).toLowerCase();
      if(L.some(o=>o!==it && o.type==='pdf' && this.base(o.name).toLowerCase()===b)) it.twin = true; });
    const order = this.GROUPS.map(g=>g[0]);
    return L.sort((a,b)=>order.indexOf(a.k) - order.indexOf(b.k) || b.at.localeCompare(a.at));
  },
  printable: it => it.type!=='other' && !it.twin,

  open(j){
    if(!JobDocs.avail()) return toast('Saved files live online. Open the online app to print them.');
    const L = this.items(j);
    if(!L.length) return toast('This job has no saved files yet.');
    this.build();
    const tok = {};
    this.st = {j, L, cover:true, tok, pdf:null, url:null, merging:false, dirty:true, back:document.activeElement};
    this.el.querySelector('#paSub').textContent = [jid(j) ? String(jid(j)).toUpperCase() : '', j.name].filter(Boolean).join(' · ');
    this.el.querySelector('#paCover').checked = true;
    this.el.hidden = false; document.documentElement.classList.add('paopen');
    this.draw();
    setTimeout(()=>{ const b = this.el.querySelector('#paPrint'); (b && !b.disabled ? b : this.el.querySelector('#paClose')).focus({preventScroll:true}); }, 30);
    this.prepareAll(tok);
  },
  build(){
    if(this.el) return;
    const el = this.el = document.createElement('div'); el.className = 'pa'; el.hidden = true;
    el.innerHTML = `<div class="pabox" role="dialog" aria-modal="true" aria-labelledby="paTitle">
      <div class="pahd"><div class="paic">${this.ICON.print}</div><div class="pat"><h3 id="paTitle">Print all files</h3><div class="sub" id="paSub"></div></div>
        <button type="button" class="pax" id="paClose" aria-label="Close">${this.ICON.x}</button></div>
      <div class="pastat" aria-live="polite"><div class="row"><span id="paMsg"><b>Getting files…</b></span><span class="num" id="paNum"></span></div><div class="pabar" id="paBar"><i></i></div></div>
      <div class="paopts"><label><input type="checkbox" id="paAll"> All files</label><span class="sp"></span><label><input type="checkbox" id="paCover" checked> Cover page with a list of files</label></div>
      <div class="palist" id="paList"></div>
      <div class="paft"><button type="button" class="btn" id="paZip">${this.ICON.zip}<span>Download .zip</span></button><span class="sp"></span>
        <button type="button" class="btn" id="paPdf">${this.ICON.pdf}<span>Download PDF</span></button>
        <button type="button" class="btn primary" id="paPrint">${this.ICON.print}<span>Print</span></button></div></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e=>{ if(e.target===el) this.close(); });
    el.querySelector('#paClose').onclick = ()=>this.close();
    el.querySelector('#paAll').onchange = e=>{ this.st.L.forEach(it=>it.on = e.target.checked); this.changed(); };
    el.querySelector('#paCover').onchange = e=>{ this.st.cover = e.target.checked; this.changed(); };
    el.querySelector('#paList').addEventListener('change', e=>{ const id = e.target.dataset && e.target.dataset.pa; if(!id) return;
      const it = this.st.L.find(x=>x.id===id); if(it){ it.on = e.target.checked; this.changed(); } });
    el.querySelector('#paPrint').onclick = ()=>this.print();
    el.querySelector('#paPdf').onclick = ()=>this.savePdf();
    el.querySelector('#paZip').onclick = ()=>this.zip();
    document.addEventListener('keydown', e=>{
      if(el.hidden) return;
      if(e.key==='Escape'){ e.stopPropagation(); e.preventDefault(); this.close(); }
      if(e.key==='Tab'){ const f = [...el.querySelectorAll('button:not([disabled]),input')].filter(b=>b.offsetParent); if(!f.length) return;
        const i = f.indexOf(document.activeElement);
        if(e.shiftKey && i<=0){ e.preventDefault(); f[f.length-1].focus(); } else if(!e.shiftKey && i===f.length-1){ e.preventDefault(); f[0].focus(); } }
    }, true);
  },
  close(){
    if(!this.el || this.el.hidden) return;
    this.el.hidden = true; document.documentElement.classList.remove('paopen');
    const st = this.st; if(st){ st.tok.dead = true; if(st.url) setTimeout(()=>URL.revokeObjectURL(st.url), 60000); }
    if(st && st.back && document.contains(st.back)) try{ st.back.focus({preventScroll:true}); }catch(_){}
    this.st = null;
  },

  /* list + status */
  stateText(it){
    if(it.type==='other') return {cls:'', t:'Zip only'};
    if(it.twin) return {cls:'', t:'Printed from PDF'};
    if(it.state==='wait') return {cls:'', t:'Waiting'};
    if(it.state==='load') return {cls:'', t:'<span class="spin" aria-hidden="true"></span>Adding'};
    if(it.state==='err') return {cls:'err', t:"Couldn't add"};
    return {cls:'ok', t:`${it.pages} page${it.pages===1?'':'s'}`};
  },
  draw(){
    const st = this.st, box = this.el.querySelector('#paList');
    const fx = x => x==='pdf' ? 'p' : /^doc/.test(x) ? 'w' : /^xls/.test(x) ? 'x' : '';
    box.innerHTML = this.GROUPS.map(([k, lbl])=>{
      const rows = st.L.filter(it=>it.k===k); if(!rows.length) return '';
      return `<div class="pagrp">${lbl}</div>` + rows.map(it=>{ const s = this.stateText(it);
        const sub = [it.sub, it.at ? fdate(it.at.slice(0,10)) : '', it.e.size ? kb(it.e.size) : ''].filter(Boolean).join(' · ');
        return `<label class="parow ${it.on?'':'off'}" data-row="${esc(it.id)}"><input type="checkbox" data-pa="${esc(it.id)}" ${it.on?'checked':''} aria-label="Include ${esc(it.name)}">
          <span class="pafx ${fx(it.x)}" aria-hidden="true">${esc((it.x||'file').toUpperCase().slice(0,4))}</span>
          <span class="pam"><span class="nm" style="display:block">${esc(it.name)}</span><span class="sb" style="display:block">${esc(sub)}</span></span>
          <span class="pas ${s.cls}" title="${esc(it.err||'')}">${s.t}</span></label>`; }).join('');
    }).join('') + (st.L.some(it=>it.type==='other') ? `<div class="panote">Files marked “Zip only” can’t be drawn as pages here; they are in the zip.</div>` : '');
    this.status();
  },
  row(it){
    const r = this.el.querySelector(`[data-row="${CSS.escape(it.id)}"]`); if(!r) return;
    const s = this.stateText(it), p = r.querySelector('.pas'); p.className = 'pas ' + s.cls; p.innerHTML = s.t; p.title = it.err || '';
    r.classList.toggle('off', !it.on);
  },
  status(){
    const st = this.st; if(!st) return;
    const P = st.L.filter(this.printable), sel = P.filter(it=>it.on), done = P.filter(it=>it.state==='ok' || it.state==='err');
    const all = st.L.every(it=>it.on), none = st.L.every(it=>!it.on), a = this.el.querySelector('#paAll');
    a.checked = all; a.indeterminate = !all && !none;
    const ready = !!st.pdf && !st.dirty && !st.merging;
    const busy = sel.some(it=>it.state==='wait' || it.state==='load') || st.merging || (st.dirty && sel.length);
    const bar = this.el.querySelector('#paBar'), msg = this.el.querySelector('#paMsg'), num = this.el.querySelector('#paNum');
    const pct = P.length ? done.length / P.length : 1;
    bar.firstElementChild.style.width = Math.round((busy ? Math.min(pct, .96) : 1) * 100) + '%'; bar.classList.toggle('done', !busy);
    const bad = sel.filter(it=>it.state==='err').length;
    if(!sel.length) { msg.innerHTML = st.L.some(it=>it.on) ? '<b>Nothing to print</b> · the checked files go in the zip' : '<b>No files checked</b>'; num.textContent = ''; }
    else if(busy){ msg.innerHTML = st.merging ? '<b>Putting the PDF together…</b>' : '<b>Getting files…</b>'; num.textContent = `${done.length} of ${P.length}`; }
    else if(ready){ msg.innerHTML = `<b>Ready</b> · ${sel.length - bad} file${sel.length-bad===1?'':'s'}${bad?` · ${bad} couldn't be added (listed on the cover)`:''}`; num.textContent = `${st.pages} page${st.pages===1?'':'s'}`; }
    const nz = st.L.filter(it=>it.on).length;
    this.el.querySelector('#paPrint').disabled = !ready || !sel.length;
    this.el.querySelector('#paPdf').disabled = !ready || !sel.length;
    this.el.querySelector('#paZip').disabled = !nz || st.zipping;
    this.el.querySelector('#paZip span').textContent = st.zipping ? 'Making zip…' : 'Download .zip';
  },
  changed(){
    const st = this.st; if(!st) return;
    st.L.forEach(it=>this.row(it));
    st.dirty = true; this.status();
    clearTimeout(st.mt); st.mt = setTimeout(()=>this.merge(), 220);
  },

  /* fetch + convert each file once */
  async bytes(it){
    if(it.raw) return it.raw;
    const e = it.e;
    if(!e.url && e.path) e.url = await Cloud.storage.ref(e.path).getDownloadURL();
    if(!e.url) throw new Error('This file has no online copy.');
    let r; try{ r = await fetch(e.url); }catch(_){ throw new Error('The file could not be fetched (Firebase Storage CORS).'); }
    if(!r.ok) throw new Error(r.status===404 ? 'The online copy is gone.' : 'Could not get it (' + r.status + ').');
    return it.raw = new Uint8Array(await r.arrayBuffer());
  },
  async raster(u8){
    const lib = await LetterView.lib(), {PDFDocument: PD} = window.PDFLib;
    const src = await lib.getDocument({data: u8.slice(), standardFontDataUrl: new URL('sdk/pdfjs/standard_fonts/', location.href).href}).promise;
    const out = await PD.create();
    try{
      for(let i=1; i<=src.numPages; i++){
        const p = await src.getPage(i), vp1 = p.getViewport({scale:1}), vp = p.getViewport({scale:2});
        const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await p.render({canvasContext:g, viewport:vp}).promise;
        const jpg = await new Promise(ok=>c.toBlob(ok, 'image/jpeg', 0.88));
        const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        out.addPage([vp1.width, vp1.height]).drawImage(img, {x:0, y:0, width:vp1.width, height:vp1.height});
        c.width = c.height = 0;
      }
    } finally { src.destroy(); }
    return out;
  },
  async prepare(it){
    const {PDFDocument: PD} = window.PDFLib;
    const raw = await this.bytes(it);
    if(it.type==='pdf'){
      let doc = null;
      try{ doc = await PD.load(raw, {ignoreEncryption:true, updateMetadata:false}); }catch(_){ doc = null; }
      if(!doc || doc.isEncrypted || !doc.getPageCount()) doc = await this.raster(raw);
      return doc;
    }
    if(it.type==='word'){ const {blob} = await LetterView.wordToPdf(raw); return PD.load(new Uint8Array(await blob.arrayBuffer())); }
    if(it.type==='excel') return PD.load(await SheetPdf.make(raw));
    throw new Error('This kind of file goes in the zip only.');
  },
  async prepareAll(tok){
    try{ await LetterPdf.load(); }catch(err){ this.st.L.forEach(it=>{ if(this.printable(it)){ it.state = 'err'; it.err = 'The PDF tools could not load.'; } }); this.draw(); return; }
    const Q = this.st.L.filter(this.printable);
    const work = async () => { for(;;){ if(tok.dead) return; const it = Q.shift(); if(!it) return;
      it.state = 'load'; this.row(it); this.status();
      try{ it.doc = await this.prepare(it); it.pages = it.doc.getPageCount(); it.state = 'ok'; }
      catch(err){ it.state = 'err'; it.err = (err && err.message) || String(err); console.warn('Print all:', it.name, err); }
      if(tok.dead) return; this.row(it); this.status(); } };
    await Promise.all([work(), work(), work()]);
    if(!tok.dead) this.merge();
  },

  /* the merged PDF (cover + every checked file) */
  async merge(){
    const st = this.st; if(!st || st.merging) { if(st) st.again = true; return; }
    const P = st.L.filter(this.printable), sel = P.filter(it=>it.on);
    if(sel.some(it=>it.state==='wait' || it.state==='load')) return;   // prepareAll calls again when done
    st.merging = true; st.dirty = false; st.again = false; this.status();
    try{
      const {PDFDocument: PD} = window.PDFLib;
      const ok = sel.filter(it=>it.state==='ok'), bad = sel.filter(it=>it.state==='err');
      const out = await PD.create();
      const title = [jid(st.j) ? String(jid(st.j)).toUpperCase() : '', st.j.name].filter(Boolean).join(' ');
      out.setTitle(title + ' - all files'); out.setCreator('Action Project PRO'); out.setProducer('Action Project PRO');
      for(const it of ok){ const pg = await out.copyPages(it.doc, it.doc.getPageIndices()); pg.forEach(p=>out.addPage(p)); }
      if(st.cover && ok.length + bad.length) await this.cover(out, st.j, ok, bad);
      const u8 = await out.save();
      if(this.st!==st) return;
      if(st.url) URL.revokeObjectURL(st.url);
      st.pdf = new Blob([u8], {type:'application/pdf'}); st.url = URL.createObjectURL(st.pdf); st.pages = out.getPageCount();
      st.file = (title + ' - all files').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim() + '.pdf';
    }catch(err){ console.warn('Print all merge:', err); toast('Could not put the PDF together: ' + ((err && err.message) || err)); st.pdf = null; }
    finally{ st.merging = false; if(this.st===st){ if(st.again || st.dirty) return this.merge(); this.status(); } }
  },
  async cover(out, j, ok, bad){
    const L = await LetterPdf.load(), {rgb: RGB} = window.PDFLib;
    out.registerFontkit(window.fontkit);
    const R = await out.embedFont(L.sr, {subset:true}), B = await out.embedFont(L.sb, {subset:true});
    const ink = RGB(.09,.11,.15), mut = RGB(.42,.45,.5), line = RGB(.86,.87,.9), acc = RGB(.106,.227,.4);
    const W = 612, H = 792, M = 54, FIRST = 18, NEXT = 24;
    const rows = ok.map(it=>({it})).concat(bad.map(it=>({it, bad:true})));
    const nCover = rows.length <= FIRST ? 1 : 1 + Math.ceil((rows.length - FIRST) / NEXT);
    let start = nCover + 1; ok.forEach(it=>{ it.start = start; start += it.pages; });
    const fit = (t, f, sz, w) => { if(f.widthOfTextAtSize(t, sz) <= w) return t; while(t.length > 1 && f.widthOfTextAtSize(t + '…', sz) > w) t = t.slice(0, -1); return t + '…'; };
    const safe = t => String(t||'').replace(/[^\x20-\x7e -ɏ–—‘’“”•…]/g,'');
    const KIND = {letter:'Quote letter', recap:'Recap', rfi:'RFI', quote:'Material quote', form:'Form / file'};
    let page, y, idx = 0, pn = 0, cnt = 0;
    const head = () => { page = out.insertPage(pn++, [W, H]); y = H - M; cnt = 0;
      if(pn===1){
        page.drawText('ACTION ELECTRICAL & MECHANICAL CONTRACTORS', {x:M, y, size:8.5, font:B, color:acc}); y -= 30;
        const t = safe(j.name) || 'Job files'; page.drawText(fit(t, B, 22, W-2*M), {x:M, y, size:22, font:B, color:ink}); y -= 20;
        const meta = [String(jidLabel(j)).toUpperCase().replace(/^JOB/,'Job'), jnum(j) && j.sv ? String(j.sv).toUpperCase() : '', j.recapLocation || ''].filter(Boolean).map(safe).join('   ·   ');
        if(meta){ page.drawText(fit(meta, R, 11, W-2*M), {x:M, y, size:11, font:R, color:mut}); y -= 16; }
        const who = typeof Cloud!=='undefined' && Cloud.email ? ' by ' + safe(Cloud.nameOf(Cloud.email)) : '';
        page.drawText(`All files · printed ${new Date().toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'})}${who}`, {x:M, y, size:9.5, font:R, color:mut}); y -= 26;
      } else { page.drawText(safe(j.name) + ' · files (continued)', {x:M, y, size:10, font:B, color:mut}); y -= 24; }
      page.drawText('#', {x:M, y, size:8.5, font:B, color:mut}); page.drawText('FILE', {x:M+24, y, size:8.5, font:B, color:mut});
      page.drawText('TYPE', {x:W-M-170, y, size:8.5, font:B, color:mut});
      const pw = B.widthOfTextAtSize('PAGE', 8.5); page.drawText('PAGE', {x:W-M-pw, y, size:8.5, font:B, color:mut}); y -= 8;
      page.drawLine({start:{x:M, y}, end:{x:W-M, y}, thickness:.8, color:ink}); y -= 16; };
    head();
    for(const r of rows){
      if(cnt >= (pn===1 ? FIRST : NEXT)) head();
      idx++; cnt++; const it = r.it;
      page.drawText(String(idx), {x:M, y, size:10, font:R, color:mut});
      page.drawText(fit(safe(it.name), r.bad ? R : B, 10, W-2*M-24-180), {x:M+24, y, size:10, font:r.bad ? R : B, color: r.bad ? mut : ink});
      const sub = r.bad ? "Couldn't be added: " + safe(it.err||'') : [it.sub, it.at ? fdate(it.at.slice(0,10)) : '', it.pages ? it.pages + ' page' + (it.pages===1?'':'s') : ''].filter(Boolean).map(safe).join(' · ');
      page.drawText(fit(sub, R, 8.5, W-2*M-24-180), {x:M+24, y:y-11.5, size:8.5, font:R, color: r.bad ? RGB(.7,.14,.1) : mut});
      page.drawText(KIND[it.k]||'File', {x:W-M-170, y, size:9.5, font:R, color:ink});
      const p = r.bad ? '-' : String(it.start), pw = R.widthOfTextAtSize(p, 10); page.drawText(p, {x:W-M-pw, y, size:10, font:R, color:ink});
      y -= 21; page.drawLine({start:{x:M, y:y+6}, end:{x:W-M, y:y+6}, thickness:.4, color:line}); y -= 4;
    }
    while(pn < nCover){ head(); }   // keep the page numbers on the list right
    if(y > M + 40 && pn===1) page.drawText('Excel files show their saved values. Open the zip for the original files.', {x:M, y: M, size:8, font:R, color:mut});
  },

  /* outputs */
  dl(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 30000); },
  savePdf(){ const st = this.st; if(st && st.pdf) this.dl(st.pdf, st.file); },
  print(){
    const st = this.st; if(!st || !st.pdf) return;
    if(this.ios()){
      const f = new File([st.pdf], st.file, {type:'application/pdf'});
      if(navigator.canShare && navigator.canShare({files:[f]})){ navigator.share({files:[f], title:st.file}).catch(()=>{}); return toast('Pick Print in the share sheet'); }
      window.open(st.url, '_blank'); return;
    }
    if(this.android()){ this.dl(st.pdf, st.file); return toast('PDF saved. Open it and tap Print.'); }
    document.querySelectorAll('iframe.paprint').forEach(f=>f.remove());
    const fr = document.createElement('iframe'); fr.className = 'paprint'; fr.title = 'Print';
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    let done = false;
    const go = () => { if(done) return; done = true; try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(_){ window.open(st.url, '_blank'); } };
    fr.onload = () => setTimeout(go, 350);
    fr.src = st.url; document.body.appendChild(fr);
    setTimeout(()=>{ if(!done) go(); }, 4000);
  },
  async zip(){
    const st = this.st; if(!st || st.zipping) return;
    const sel = st.L.filter(it=>it.on); if(!sel.length) return;
    st.zipping = true; this.status();
    try{
      const DIR = {letter:'Quote letters', recap:'Recaps', rfi:'RFIs', quote:'Material quotes', form:'Forms and other files'};
      const used = new Set(), ents = [], bad = [];
      const now = new Date(), time = (now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1), date = ((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
      for(const it of sel){
        let raw; try{ raw = await this.bytes(it); }catch(err){ bad.push(it.name + ': ' + err.message); continue; }
        let n = DIR[it.k] + '/' + String(it.name).replace(/[\\/:*?"<>|]+/g,'_');
        for(let i=2; used.has(n.toLowerCase()); i++) n = DIR[it.k] + '/' + this.base(it.name).replace(/[\\/:*?"<>|]+/g,'_') + ` (${i})` + (it.x ? '.' + it.x : '');
        used.add(n.toLowerCase());
        ents.push({flags:0x800, method:0, time, date, crc:Zip.crc(raw), csize:raw.length, usize:raw.length, nameBytes:new TextEncoder().encode(n), data:raw});
        if(this.st!==st) return;
      }
      if(bad.length){ const t = new TextEncoder().encode('These files could not be added:\r\n' + bad.join('\r\n') + '\r\n');
        ents.push({flags:0x800, method:0, time, date, crc:Zip.crc(t), csize:t.length, usize:t.length, nameBytes:new TextEncoder().encode('_not included.txt'), data:t}); }
      if(!ents.length) throw new Error(bad[0] || 'nothing to add');
      const title = [jid(st.j) ? String(jid(st.j)).toUpperCase() : '', st.j.name].filter(Boolean).join(' ');
      this.dl(new Blob([Zip.write(ents)], {type:'application/zip'}), (title + ' - files').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim() + '.zip');
      toast(bad.length ? `Zip saved. ${bad.length} file${bad.length>1?'s':''} couldn't be added.` : 'Zip saved');
    }catch(err){ toast('Could not make the zip: ' + ((err && err.message) || err)); }
    finally{ st.zipping = false; if(this.st===st) this.status(); }
  }
};
window.PrintAll = PrintAll; window.SheetPdf = SheetPdf;
document.addEventListener('click', e=>{
  const b = e.target.closest && e.target.closest('[data-printall]'); if(!b) return;
  const j = Store.get(openId); if(!j) return;
  e.preventDefault(); PrintAll.open(j);
});
