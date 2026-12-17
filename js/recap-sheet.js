/* ==========================================================================
   RECAP SHEET
   Fills the blank 2026 RECAP workbook from the bid builder. The workbook is
   opened as-is: only input cells on "Install material list 1" and
   "Install Recap 1" get values, every other part of the file is copied byte
   for byte, and Excel recalculates when it opens. Nothing here changes the job.
   ========================================================================== */
const Zip = {
  _t: null,
  crc(u8){ if(!this._t){ this._t = new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c = c&1 ? 0xEDB88320^(c>>>1) : c>>>1; this._t[n]=c>>>0; } }
    let c = 0xFFFFFFFF; for(let i=0;i<u8.length;i++) c = this._t[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; },
  async pipe(u8, s){ return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer()); },
  read(buf){
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = u8.length-22; while(e>=0 && dv.getUint32(e,true)!==0x06054b50) e--;
    if(e<0) throw new Error('That file is not an Excel workbook (.xlsx).');
    const n = dv.getUint16(e+10,true), out = []; let p = dv.getUint32(e+16,true);
    for(let i=0;i<n;i++){
      if(dv.getUint32(p,true)!==0x02014b50) throw new Error('The workbook looks damaged.');
      const x = {flags:dv.getUint16(p+8,true), method:dv.getUint16(p+10,true), time:dv.getUint16(p+12,true), date:dv.getUint16(p+14,true),
        crc:dv.getUint32(p+16,true), csize:dv.getUint32(p+20,true), usize:dv.getUint32(p+24,true)};
      const nl = dv.getUint16(p+28,true), xl = dv.getUint16(p+30,true), cl = dv.getUint16(p+32,true), lo = dv.getUint32(p+42,true);
      x.nameBytes = u8.slice(p+46, p+46+nl); x.name = new TextDecoder().decode(x.nameBytes);
      const st = lo + 30 + dv.getUint16(lo+26,true) + dv.getUint16(lo+28,true);
      x.data = u8.slice(st, st+x.csize); out.push(x); p += 46+nl+xl+cl;
    }
    return out;
  },
  async text(x){ return new TextDecoder().decode(x.method===0 ? x.data : await this.pipe(x.data, new DecompressionStream('deflate-raw'))); },
  async setText(x, s){ const raw = new TextEncoder().encode(s); x.crc = this.crc(raw); x.usize = raw.length; x.data = await this.pipe(raw, new CompressionStream('deflate-raw')); x.csize = x.data.length; x.method = 8; },
  write(ents){
    const parts = [], cen = []; let off = 0;
    for(const x of ents){
      const fl = x.flags & ~8, h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      [[0,0x04034b50,4],[4,20,2],[6,fl,2],[8,x.method,2],[10,x.time,2],[12,x.date,2],[14,x.crc,4],[18,x.csize,4],[22,x.usize,4],[26,x.nameBytes.length,2],[28,0,2]].forEach(([o,v,s])=>s===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
      [[0,0x02014b50,4],[4,20,2],[6,20,2],[8,fl,2],[10,x.method,2],[12,x.time,2],[14,x.date,2],[16,x.crc,4],[20,x.csize,4],[24,x.usize,4],[28,x.nameBytes.length,2],[42,off,4]].forEach(([o,v,s])=>s===4?c.setUint32(o,v,true):c.setUint16(o,v,true));
      parts.push(new Uint8Array(h.buffer), x.nameBytes, x.data); cen.push(new Uint8Array(c.buffer), x.nameBytes);
      off += 30 + x.nameBytes.length + x.data.length;
    }
    const cs = cen.reduce((a,u)=>a+u.length,0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true); end.setUint16(8,ents.length,true); end.setUint16(10,ents.length,true); end.setUint32(12,cs,true); end.setUint32(16,off,true);
    return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
};

/* XLCALC-BEGIN
   A small Excel calculator for the recap workbook. It reads every sheet's
   cells and formulas (shared formulas included), works the formulas out the
   way Excel does (SUM, IF, NOW, + - * / ^ &, comparisons, ranges), and
   writes the results back as the saved values. That way the totals are
   right in Protected View, previews and phones before Excel recalculates,
   and the app checks the form's own formulas instead of a copy of them.
   Anything it can't work out (e.g. #REF! cells) keeps its saved value.     */
const XLCalc = {
  colNum(c){ let n = 0; for(const ch of c) n = n*26 + ch.charCodeAt(0) - 64; return n; },
  colName(n){ let s = ''; while(n > 0){ const m = (n-1) % 26; s = String.fromCharCode(65+m) + s; n = Math.floor((n-1)/26); } return s; },
  unesc(s){ return s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,d)=>String.fromCharCode(+d)).replace(/&amp;/g,'&'); },
  esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); },
  sst(xml){ if(!xml) return [];
    return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>[...m[1].replace(/<rPh[\s\S]*?<\/rPh>/g,'').matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map(t=>this.unesc(t[1])).join('')); },
  /* cells of one sheet: ref -> {t, v, f, si, ref, xml, idx} */
  cells(xml, sst){
    const out = new Map(), shared = new Map(), re = /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let m;
    while((m = re.exec(xml))){
      const [whole, col, row, attrs, inner=''] = m, t = (attrs.match(/ t="(\w+)"/)||[])[1] || 'n';
      const c = {col:this.colNum(col), row:+row, t, idx:m.index, len:whole.length, attrs, inner};
      const fm = inner.match(/<f([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/), vm = inner.match(/<v>([\s\S]*?)<\/v>/);
      let v = vm ? this.unesc(vm[1]) : null;
      if(t==='s' && v!=null) v = sst[+v] ?? '';
      else if(t==='inlineStr'){ v = [...inner.matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map(x=>this.unesc(x[1])).join(''); }
      else if(t==='b') v = v==='1';
      else if(t==='e') v = {err:v};
      else if((t==='n') && v!=null) v = +v;
      c.v = v;
      if(fm){
        const fa = fm[1], ftext = fm[2]!=null ? this.unesc(fm[2]) : null, si = (fa.match(/ si="(\d+)"/)||[])[1];
        if(/ t="shared"/.test(fa)){
          if(ftext!=null && ftext!==''){ shared.set(si, {text:ftext, col:c.col, row:c.row}); c.f = ftext; c.base = {col:c.col,row:c.row}; c.si = si; }
          else c.si = si;
        } else if(/ t="array"/.test(fa) || / t="dataTable"/.test(fa)) c.skip = true;
        else c.f = ftext;
        c.hasF = true;
      }
      out.set(col+row, c);
    }
    for(const c of out.values()) if(c.hasF && c.f==null && c.si!=null){ const sh = shared.get(c.si); if(sh){ c.f = sh.text; c.base = {col:sh.col,row:sh.row}; } else c.skip = true; }
    return out;
  },
  /* ---------- formula parser ---------- */
  tokens(f){
    const T = [], re = /\s*(?:("(?:[^"]|"")*")|('(?:[^']|'')+'!|[A-Za-z_][\w\.]*!)|(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)*)|(\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?|\.\d+)|(#REF!|#[A-Z\/0]+[!?]?)|([A-Za-z_][\w\.]*)\s*(?=\()|(<>|<=|>=|[-+*\/^&=<>%(),:]))/y;
    let i = 0;
    while(i < f.length){
      re.lastIndex = i; const m = re.exec(f);
      if(!m){ if(/^\s*$/.test(f.slice(i))) break; throw new Error('cannot read formula: '+f); }
      i = re.lastIndex;
      if(m[1]!=null) T.push({k:'str', v:m[1].slice(1,-1).replace(/""/g,'"')});
      else if(m[2]!=null) T.push({k:'sheet', v:m[2].replace(/^'|'?!$/g,'').replace(/''/g,"'")});
      else if(m[3]!=null) T.push({k:'ref', v:m[3]});
      else if(m[4]!=null) T.push({k:'num', v:+m[4]});
      else if(m[5]!=null) T.push({k:'err', v:m[5]});
      else if(m[6]!=null) T.push({k:'fn', v:m[6].toUpperCase()});
      else T.push({k:'op', v:m[7]});
    }
    return T;
  },
  parse(f){
    if(this._pc && this._pc.has(f)) return this._pc.get(f);
    const T = this.tokens(f); let p = 0;
    const peek = () => T[p], take = () => T[p++], isOp = v => peek() && peek().k==='op' && peek().v===v;
    const ref1 = s => { const m = s.match(/^(\$?)([A-Z]{1,3})(\$?)(\d+)$/); return {ac:!!m[1], col:this.colNum(m[2]), ar:!!m[3], row:+m[4]}; };
    const prim = () => {
      const t = take(); if(!t) throw new Error('formula ends early: '+f);
      if(t.k==='num') return {k:'num', v:t.v};
      if(t.k==='str') return {k:'str', v:t.v};
      if(t.k==='err') return {k:'errv', v:t.v};
      if(t.k==='sheet'){ const r = take(); if(!r || r.k!=='ref') throw new Error('bad sheet ref: '+f); return {k:'ref', sheet:t.v, parts:r.v.split(':').map(ref1)}; }
      if(t.k==='ref') return {k:'ref', sheet:null, parts:t.v.split(':').map(ref1)};
      if(t.k==='fn'){ take(); const args = []; if(!isOp(')')){ for(;;){ args.push(cmp()); if(isOp(',')){ take(); continue; } break; } } if(!isOp(')')) throw new Error('missing ) in '+f); take(); return {k:'fn', n:t.v, args}; }
      if(t.k==='op' && t.v==='('){ const e = cmp(); if(!isOp(')')) throw new Error('missing ) in '+f); take(); return e; }
      if(t.k==='op' && (t.v==='-' || t.v==='+')) return {k:'neg', s:t.v, e:unary()};
      throw new Error('unexpected '+t.v+' in '+f);
    };
    const unary = () => { if(isOp('-') || isOp('+')){ const s = take().v; return {k:'neg', s, e:unary()}; } return post(); };
    const post = () => { let e = prim(); while(isOp('%')){ take(); e = {k:'pct', e}; } return e; };
    const pow = () => { let e = unary(); while(isOp('^')){ take(); e = {k:'bin', o:'^', a:e, b:unary()}; } return e; };
    const mul = () => { let e = pow(); while(isOp('*') || isOp('/')){ const o = take().v; e = {k:'bin', o, a:e, b:pow()}; } return e; };
    const add = () => { let e = mul(); while(isOp('+') || isOp('-')){ const o = take().v; e = {k:'bin', o, a:e, b:mul()}; } return e; };
    const cat = () => { let e = add(); while(isOp('&')){ take(); e = {k:'bin', o:'&', a:e, b:add()}; } return e; };
    const cmp = () => { let e = cat(); while(peek() && peek().k==='op' && ['=','<>','<','>','<=','>='].includes(peek().v)){ const o = take().v; e = {k:'bin', o, a:e, b:cat()}; } return e; };
    const ast = cmp(); if(p < T.length) throw new Error('extra text in formula: '+f);
    (this._pc = this._pc || new Map()).set(f, ast); return ast;
  },
  /* ---------- evaluation ---------- */
  load(sheets){ // sheets: {name: {xml}} ; sst array
    this.book = new Map(); for(const [name, s] of Object.entries(sheets)) this.book.set(name.toLowerCase(), {name, cells:this.cells(s.xml, this.sstArr), memo:new Map()});
  },
  ERR: e => ({err:e}),
  isErr: v => v && typeof v==='object' && 'err' in v,
  num(v){ if(v==null || v==='') return 0; if(typeof v==='number') return v; if(typeof v==='boolean') return v?1:0; if(this.isErr(v)) throw v;
    const n = Number(String(v).trim()); if(String(v).trim()!=='' && !isNaN(n)) return n; throw this.ERR('#VALUE!'); },
  str(v){ if(v==null) return ''; if(this.isErr(v)) throw v; if(typeof v==='boolean') return v?'TRUE':'FALSE'; return typeof v==='number' ? String(+v.toPrecision(15)) : String(v); },
  cellVal(sheetKey, col, row, stack){
    const sh = this.book.get(sheetKey); if(!sh) throw this.ERR('#REF!');
    const ref = this.colName(col)+row, c = sh.cells.get(ref); if(!c) return null;
    if(!c.hasF) return c.v;
    if(sh.memo.has(ref)) return sh.memo.get(ref);
    if(c.skip || c.f==null || /#REF!/.test(c.f) || /\[\d+\]/.test(c.f)) return c.v;   // keep Excel's saved value
    const key = sheetKey+'!'+ref; if(stack.has(key)) return c.v; stack.add(key);
    let v;
    try{ v = this.ev(this.parse(c.f), sheetKey, c.row-(c.base?c.base.row:c.row), c.col-(c.base?c.base.col:c.col), stack); if(v && v.range) v = this.first(v); if(v==null) v = 0; }
    catch(e){ if(this.isErr(e)) v = e; else { c.skip = true; stack.delete(key); return c.v; } }
    stack.delete(key); sh.memo.set(ref, v); return v;
  },
  first(r){ return this.cellVal(r.sheet, r.c1, r.r1, r.stack); },
  ev(n, sk, dr, dc, stack){
    switch(n.k){
      case 'num': return n.v;
      case 'str': return n.v;
      case 'errv': return this.ERR(n.v);
      case 'pct': return this.num(this.val(n.e, sk, dr, dc, stack))/100;
      case 'neg': { const x = this.num(this.val(n.e, sk, dr, dc, stack)); return n.s==='-' ? -x : x; }
      case 'ref': {
        const sheet = n.sheet ? n.sheet.toLowerCase() : sk;
        const pts = n.parts.map(q=>({col:q.col + (q.ac?0:dc), row:q.row + (q.ar?0:dr)}));
        if(pts.length===1) return this.cellVal(sheet, pts[0].col, pts[0].row, stack);
        const cs = pts.map(q=>q.col), rs = pts.map(q=>q.row);
        return {range:true, sheet, c1:Math.min(...cs), c2:Math.max(...cs), r1:Math.min(...rs), r2:Math.max(...rs), stack};
      }
      case 'bin': {
        const a = this.val(n.a, sk, dr, dc, stack), b = this.val(n.b, sk, dr, dc, stack);
        if(this.isErr(a)) return a; if(this.isErr(b)) return b;
        if(n.o==='&') return this.str(a) + this.str(b);
        if(['=','<>','<','>','<=','>='].includes(n.o)){
          const kind = x => x==null ? 'blank' : typeof x==='number' ? 'n' : typeof x==='boolean' ? 'b' : 's';
          let x = a, y = b, ka = kind(a), kb = kind(b);
          if(ka==='blank') { x = kb==='s' ? '' : kb==='b' ? false : 0; ka = kb==='blank' ? 'n' : kb; }
          if(kb==='blank') { y = ka==='s' ? '' : ka==='b' ? false : 0; kb = ka; }
          let c;
          if(ka!==kb){ const order = {n:0, s:1, b:2}; c = order[ka] - order[kb]; }
          else if(ka==='s'){ const p = x.toLowerCase(), q = y.toLowerCase(); c = p<q ? -1 : p>q ? 1 : 0; }
          else c = (+x) - (+y);
          return {'=':c===0, '<>':c!==0, '<':c<0, '>':c>0, '<=':c<=0, '>=':c>=0}[n.o];
        }
        const x = this.num(a), y = this.num(b);
        if(n.o==='+') return x+y; if(n.o==='-') return x-y; if(n.o==='*') return x*y;
        if(n.o==='/') return y===0 ? this.ERR('#DIV/0!') : x/y;
        if(n.o==='^') return Math.pow(x,y);
        throw new Error('operator '+n.o);
      }
      case 'fn': {
        if(n.n==='SUM'){ let s = 0;
          for(const a of n.args){ const v = this.ev(a, sk, dr, dc, stack);
            if(v && v.range){ for(let r=v.r1; r<=v.r2; r++) for(let c=v.c1; c<=v.c2; c++){ const x = this.cellVal(v.sheet, c, r, stack); if(this.isErr(x)) return x; if(typeof x==='number') s += x; } }
            else if(this.isErr(v)) return v;
            else if(a.k==='ref'){ if(typeof v==='number') s += v; }
            else s += this.num(v); }
          return s; }
        if(n.n==='IF'){ const c = this.val(n.args[0], sk, dr, dc, stack); if(this.isErr(c)) return c;
          const t = typeof c==='string' ? (()=>{ throw this.ERR('#VALUE!'); })() : !!this.num(c);
          const pick = t ? n.args[1] : n.args[2];
          if(!pick) return t ? true : false;
          const v = this.val(pick, sk, dr, dc, stack); return v==null ? 0 : v; }
        if(n.n==='NOW'){ const d = new Date(); return (d.getTime() - d.getTimezoneOffset()*60000)/864e5 + 25569; }
        if(n.n==='TODAY'){ const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset()*60000)/864e5) + 25569; }
        throw new Error('function '+n.n);
      }
    }
    throw new Error('node '+n.k);
  },
  val(n, sk, dr, dc, stack){ const v = this.ev(n, sk, dr, dc, stack); return v && v.range ? this.first(v) : v; },
  /* Works out every formula in the book. Returns {get(sheet, ref), write(sheet) -> new xml or null if unchanged}. */
  run(sheets, sstXml){
    this._pc = new Map(); this.sstArr = this.sst(sstXml); this.load(sheets);
    const stack = new Set();
    for(const sh of this.book.values()) for(const [ref, c] of sh.cells) if(c.hasF) this.cellVal(sh.name.toLowerCase(), c.col, c.row, stack);
    return this;
  },
  get(sheet, ref){ const sh = this.book.get(sheet.toLowerCase()), c = sh && sh.cells.get(ref); if(!c) return null; return c.hasF && sh.memo.has(ref) ? sh.memo.get(ref) : c.v; },
  /* Puts the worked-out results into the sheet's xml as saved values; formulas themselves are untouched. */
  write(sheet, xml){
    const sh = this.book.get(sheet.toLowerCase()); let out = '', last = 0, changed = false;
    const list = [...sh.cells.values()].filter(c=>c.hasF && sh.memo.has(this.colName(c.col)+c.row)).sort((a,b)=>a.idx-b.idx);
    for(const c of list){
      const v = sh.memo.get(this.colName(c.col)+c.row);
      if(this.isErr(v) && this.isErr(c.v) && v.err===c.v.err) continue;
      if(!this.isErr(v) && v===c.v) continue;
      if(typeof v==='number' && typeof c.v==='number' && Math.abs(v-c.v) <= 1e-9*Math.max(1,Math.abs(v))) continue;
      let t, vv;
      if(typeof v==='number'){ t = ''; vv = String(v); }
      else if(typeof v==='boolean'){ t = ' t="b"'; vv = v?'1':'0'; }
      else if(this.isErr(v)){ t = ' t="e"'; vv = v.err; }
      else { t = ' t="str"'; vv = this.esc(v); }
      const whole = xml.slice(c.idx, c.idx+c.len);
      const attrs = c.attrs.replace(/ t="\w+"/,'') + t;
      const fpart = (c.inner.match(/<f[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)||[''])[0];
      const rest = c.inner.replace(/<f[^>]*?(?:\/>|>[\s\S]*?<\/f>)/,'').replace(/<v>[\s\S]*?<\/v>/,'');
      const cell = `<c r="${this.colName(c.col)}${c.row}"${attrs}>${fpart}<v>${vv}</v>${rest}</c>`;
      out += xml.slice(last, c.idx) + cell; last = c.idx + whole.length; changed = true;
    }
    return changed ? out + xml.slice(last) : null;
  }
};
/* XLCALC-END */

const RECAP_ML = 'Install material list 1', RECAP_RC = 'Install Recap 1', RECAP_LINES = [6, 41];
const XL = {
  cellRe: ref => new RegExp(`<c r="${ref}"(?: [^>]*?)?(?:/>|>[\\s\\S]*?</c>)`),
  has(xml, ref){ return this.cellRe(ref).test(xml); },
  /* Puts a value into an existing cell, keeping its formatting. Refuses formula cells, so the form's math is never touched. */
  set(xml, ref, val){
    const m = xml.match(this.cellRe(ref));
    if(!m) throw new Error(`Cell ${ref} is missing from the recap form.`);
    if(m[0].includes('<f')) throw new Error(`Cell ${ref} on the recap form is a formula, so it was left alone.`);
    const s = (m[0].match(/ s="\d+"/)||[''])[0];
    const xmlEsc = t => String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const cell = typeof val === 'string' ? `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>` : `<c r="${ref}"${s}><v>${+val}</v></c>`;
    return xml.slice(0, m.index) + cell + xml.slice(m.index + m[0].length);
  },
  async sheets(ents){
    const get = n => ents.find(x=>x.name===n);
    const wb = await Zip.text(get('xl/workbook.xml')), rels = await Zip.text(get('xl/_rels/workbook.xml.rels'));
    const map = {};
    for(const m of wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)){
      const t = (rels.match(new RegExp(`Id="${m[2]}"[^>]*Target="([^"]+)"`))||rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[2]}"`))||[])[1];
      if(t) map[m[1].replace(/&amp;/g,'&')] = get('xl/' + t.replace(/^\/?xl\//,''));
    }
    return {map, wbEnt: get('xl/workbook.xml')};
  }
};

/* Your blank form: uploaded once, kept in this browser and (shared app) in your private Firebase. */
const RecapTpl = {
  b64(buf){ const u8 = new Uint8Array(buf); let s = ''; for(let i=0;i<u8.length;i+=0x8000) s += String.fromCharCode.apply(null, u8.subarray(i,i+0x8000)); return btoa(s); },
  unb64(s){ const b = atob(s), u8 = new Uint8Array(b.length); for(let i=0;i<b.length;i++) u8[i] = b.charCodeAt(i); return u8.buffer; },
  cloud(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready ? Cloud.ws.collection('files') : null; },
  async get(){
    const local = await IDB.get('recapTemplate').catch(()=>null), col = this.cloud();
    if(!col) return local || null;
    const meta = await col.doc('recap-meta').get().catch(()=>null);
    if(!meta || !meta.exists) return local || null;
    const md = meta.data();
    if(local && local.at === md.at) return local;
    let s = ''; for(let i=0;i<md.parts;i++){ const d = await col.doc('recap-'+i).get(); s += d.data().b64; }
    const rec = {name:md.name, at:md.at, size:md.size, by:md.by||'', buf:this.unb64(s)};
    await IDB.set('recapTemplate', rec).catch(()=>{}); return rec;
  },
  async check(buf){
    const ents = Zip.read(buf), {map} = await XL.sheets(ents);
    if(!map[RECAP_ML] || !map[RECAP_RC]) throw new Error(`This doesn't look like the recap form: it needs the tabs "${RECAP_ML}" and "${RECAP_RC}".`);
    const ml = await Zip.text(map[RECAP_ML]), rc = await Zip.text(map[RECAP_RC]);
    const need = [[ml,['B1','J1','B2','B3','J2','F44','B6','C6','D6','E6','B41','E41']],[rc,['F9','D11','D13','D15','D18','D30','E18','E38','D41','D43','F47','D51','E51','D53','E53','D55','E55','F60','D65','F74','F86','D88','G93','G95','C48','C56','C74','C78','C81','C86']]];
    for(const [x,refs] of need) for(const r of refs) if(!XL.has(x,r)) throw new Error(`The form is missing cell ${r}, so it can't be filled safely.`);
  },
  async upload(file){
    const buf = await file.arrayBuffer(); await this.check(buf);
    const rec = {name:file.name, at:new Date().toISOString(), size:buf.byteLength, by: (typeof Cloud!=='undefined' && Cloud.email) || '', buf};
    const col = this.cloud();
    if(col){
      const s = this.b64(buf), N = 700000, parts = Math.ceil(s.length/N);
      for(let i=0;i<parts;i++) await col.doc('recap-'+i).set({b64: s.slice(i*N,(i+1)*N)});
      await col.doc('recap-meta').set({name:rec.name, at:rec.at, size:rec.size, by:rec.by, parts});
    }
    await IDB.set('recapTemplate', rec); return rec;
  },
  async box(){
    const el = $('#rtBox'); if(!el) return;
    const t = await this.get().catch(()=>null);
    el.innerHTML = `<div class="note">${t ? `✓ Using <b>${esc(t.name)}</b> (${Math.round(t.size/1024)} KB, uploaded ${new Date(t.at).toLocaleDateString()}). The app fills a copy of it for each bid; this file itself is never changed.` : 'Upload your blank recap workbook once (the 2026 RECAP .xlsx). The app fills a copy of it from each bid builder.'}</div>
      <div style="margin-top:6px"><button class="btn sm" id="rtUp">${t?'Upload a new version':'Upload blank recap form'}</button><input type="file" id="rtFile" accept=".xlsx" hidden></div>`;
    $('#rtUp').onclick = ()=>$('#rtFile').click();
    $('#rtFile').onchange = async e=>{ const f = e.target.files[0]; if(!f) return;
      try{ await this.upload(f); toast('Recap form saved'); this.box(); }catch(err){ toast(err.message||String(err)); } };
  }
};

/* Which recap row each bid-builder item lands on. Anything not listed has no line on the form. */
const RECAP_MAP = {
  st: {'Project Manager / Supervision':'D18','General Foreman':'D19','Foreman':'D20','Journeyman':'D21','Helper':'D22','1st Yr Apprentice':'D23','2nd Yr Apprentice':'D24','3rd Yr Apprentice':'D25','4th Yr Apprentice':'D26','5th Yr Apprentice':'D27'},
  ot: {'General Foreman':'D28','Foreman':'D29','Journeyman':'D30','Helper':'D31','1st Yr Apprentice':'D32','2nd Yr Apprentice':'D33','3rd Yr Apprentice':'D34','4th Yr Apprentice':'D35','5th Yr Apprentice':'D36'},
  exp: {'As-built drawings':'F47','Ditching / backfill':'F48','Engineering':'F49','Field office':'F50','Travel time':'F51','Pipe ID':'F52','Hotel':'F53','Safety meeting':'F54',
        'Per diem':'F55','Welding machine rental':'F56','Temporary water / power':'F57','Valve tag / pipe identification':'F58','Warranty reserve':'F59','Inter office expenses':'F60'},
  dept: {'Sheet metal':74,'Electrical':75,'Plumbing':76,'Millwright':77,'Service':78},
  outside: {'Crane':81,'Temperature controls':83,'Air/water balancing':84,'Hot tap':85,'Concrete coring/cutting':86},
  // Lines you rename on your recaps when a cost has no line of its own (Operator, Insulation, Permit, ...).
  // Only lines this bid isn't already using get renamed; the math on them is the same as the line's.
  freeDept: [77,78,76,74,75],          // in-house contracts, no O&P
  freeMisc: [81,83,85,84,86,82],       // misc subs, sub O&P (82 RENTAL only when there are no rentals)
  freeExp:  ['F56','F57','F58','F49','F48','F52','F54'],   // job expenses entered as an amount, labor O&P
  pct: {'1st Yr Apprentice':.5,'2nd Yr Apprentice':.55,'3rd Yr Apprentice':.6,'4th Yr Apprentice':.7,'5th Yr Apprentice':.8}
};

/* Works out every cell to fill, plus a list of anything that would make the recap wrong or incomplete. */
function recapPlan(j, book){
  const b = bidBuild(j), s = Store.settings, m = j.markup, issues = [], ml = {}, rc = {};
  const r2 = n => Math.round(n*100)/100, need = (ok, msg) => { if(!ok) issues.push(msg); };
  // header
  need(j.name.trim(), 'Bid information: enter the job name.');
  need((j.sv||'').trim(), 'Bid information: enter the SV number.');
  need((j.recapLocation||'').trim(), 'Bid information: enter the job location.');
  need((j.recapDesc||'').trim(), 'Bid information: enter the job description.');
  Object.assign(ml, {B1:j.name.trim(), J1:(j.sv||'').trim(), B2:(j.recapLocation||'').trim(), B3:(j.recapDesc||'').trim(), J2:new Date().toLocaleDateString('en-US'), F44:0});
  // I. material
  const used = j.quotes.filter(q=>q.use!=='No');
  used.forEach((q,i)=>{ need((q.supplier||'').trim(), `Supplier Quotes line ${i+1}: enter the supplier.`); need(+q.amount>0, `Supplier Quotes line ${i+1} (${q.supplier||'no supplier'}): enter the amount.`); });
  const pvf = used.filter(q=>q.cat!=='Equipment');
  need(pvf.length <= RECAP_LINES[1]-RECAP_LINES[0]+1, `Supplier Quotes: the material list has room for ${RECAP_LINES[1]-RECAP_LINES[0]+1} pipe/valve/fitting quotes; this bid has ${pvf.length}.`);
  pvf.slice(0, RECAP_LINES[1]-RECAP_LINES[0]+1).forEach((q,i)=>{ const r = RECAP_LINES[0]+i;
    ml['B'+r] = [q.supplier, q.quote ? 'quote '+q.quote : '', q.desc].filter(Boolean).join(' - '); ml['C'+r] = 1; ml['D'+r] = 'LOT'; ml['E'+r] = +q.amount||0; });
  rc.F9 = r2(b.equip);
  // a lump-sum consumables figure goes on the form as $/MH over the same hours, so the form's formula gives the same dollars
  const hwH = j.estLabor.filter(l=>l.cls!=='Helper').reduce((a,l)=>a+(+l.hours||0),0) + b.escH;
  const lump = (+m.consumablesLump||0) > 0;
  need(!lump || hwH > 0, 'Bid builder: lump-sum consumables need labor hours on the recap (the form figures consumables per man-hour).');
  Object.assign(rc, {D11: lump ? (hwH ? m.consumablesLump/hwH : 0) : (+m.consumablesPerMH||0), D13:(+m.salesTax||0)/100, D15:(+m.matOP||0)/100});
  // II. labor
  need(j.estLabor.length, 'Labor Estimate: enter the man-hours.');
  const hrs = {};
  j.estLabor.forEach((l,i)=>{
    const ot = l.timeType==='Overtime', ref = (ot ? RECAP_MAP.ot : RECAP_MAP.st)[l.cls];
    need(+l.hours>0, `Labor Estimate line ${i+1} (${l.cls}): enter the hours.`);
    need(ref, `Labor Estimate line ${i+1}: the recap has no ${ot?'overtime':'straight time'} row for ${l.cls}.`);
    if(ref) hrs[ref] = (hrs[ref]||0) + (+l.hours||0);
  });
  Object.assign(rc, hrs);
  const JR = jobRates(j), rate = c => (JR.list.find(r=>r.cls===c)||{});
  Object.assign(rc, {E18:+rate('Project Manager / Supervision').st||0, E19:+rate('General Foreman').st||0, E20:+rate('Foreman').st||0, E21:+rate('Journeyman').st||0, E22:+rate('Helper').st||0,
    D37:b.escH, E37:b.escRate, E38:+rate('Journeyman').hw||0, E39:+rate('1st Yr Apprentice').hw||0, E40:+rate('Helper').hw||0, D41:+JR.ins||0, D43:(+m.cleanup||0)/100});
  // the form's own fixed math has to agree with the app's settings
  need(+s.otMultiplier===1.5, `Rates & settings: the recap figures overtime at 1.5×; the app is set to ${s.otMultiplier}×.`);
  ['Project Manager / Supervision','General Foreman','Foreman'].forEach(c=>need(+rate(c).hw===+rate('Journeyman').hw, `Rates & settings: the recap uses one H&W rate for PM, foremen and journeymen; ${c} is different.`));
  // v0.45: the form figures every apprentice rate as a % of journeyman. Only the apprentices this bid has hours for
  // change the price, so only those have to agree; a typed $/hr is fine when it equals that %.
  const usedCls = c => j.estLabor.some(l=>l.cls===c && +l.hours>0);
  Object.entries(RECAP_MAP.pct).forEach(([c,p])=>{
    if(!usedCls(c)) return;
    const pctTxt = +(p*100).toFixed(2), want = p*(+rate('Journeyman').st||0), has = +rateFor(c, j).st||0;
    need(Math.abs(has-want)<1e-6, `Rates & settings: the recap pays ${c} ${pctTxt}% of journeyman ($${want.toFixed(3)}/hr), but this job's rates pay $${has.toFixed(2)}/hr. In Edit rates, set ${c} to ${pctTxt}% of journeyman.`);
    need(+rate(c).hw===+rate('1st Yr Apprentice').hw, `Rates & settings: the recap uses one apprentice H&W rate; ${c} is different.`);
  });
  need(+m.toolTruckPerDay===100, `Bid builder: the recap figures tool & truck at $100/day; this bid uses $${m.toolTruckPerDay}.`);
  // III. job expenses
  const ex = {}, label = (r, t) => { rc['C'+r] = String(t).toUpperCase().slice(0,40); };
  const extra = [];
  j.estOther.forEach((o,i)=>{
    const ref = RECAP_MAP.exp[o.desc];
    need(+o.amount>0, `Job Expenses line ${i+1} (${o.desc}): enter the amount.`);
    if(['Hotel','Per diem','Travel time'].includes(o.desc)) need(+o.qty>0, `Job Expenses line ${i+1} (${o.desc}): enter the ${o.desc==='Travel time'?'hours':'days'} in "Days / hrs".`);
    if(!ref){ extra.push(o); return; }
    ex[ref] = ex[ref] || {amt:0, qty:0}; ex[ref].amt += +o.amount||0; ex[ref].qty += +o.qty||0;
  });
  // Permits, Other, ...: put on a job-expense line this bid isn't using, renamed (same math, labor O&P)
  const groups = new Map();
  extra.forEach(o=>{ const name = o.desc==='Other' ? ((o.notes||'').trim() || 'Other') : o.desc; const k = name.toUpperCase().slice(0,40); groups.set(k, (groups.get(k)||0) + (+o.amount||0)); });
  const freeE = RECAP_MAP.freeExp.filter(r=>!ex[r]);
  [...groups].forEach(([name, a], i)=>{ const r = freeE[i];
    need(r, `Job Expenses: the recap has no more spare lines for "${name}". Combine it with another line.`);
    if(r){ ex[r] = {amt:a, qty:0}; label(r.slice(1), name); } });
  const amt = r => ex[r] ? ex[r].amt : 0, qty = r => ex[r] ? ex[r].qty : 0;
  ['F48','F49','F52','F54','F56','F57','F58'].forEach(r=>rc[r] = r2(amt(r)));
  rc.F47 = r2(amt('F47')); rc.D47 = qty('F47') || r2(amt('F47')/400);
  rc.F50 = r2(amt('F50')); rc.D50 = qty('F50') || r2(amt('F50')/1200);
  rc.D51 = qty('F51'); rc.E51 = qty('F51') ? amt('F51')/qty('F51') : 0;
  rc.E53 = qty('F53'); rc.D53 = qty('F53') ? amt('F53')/qty('F53') : (+s.hotelRate||0);
  rc.E55 = qty('F55'); rc.D55 = qty('F55') ? amt('F55')/qty('F55') : (+s.perDiem||0);
  rc.F60 = r2(amt('F60') + b.interOffice);
  const labBase = b.labCost - b.cleanup; rc.D59 = labBase ? amt('F59')/labBase : 0;
  need(!amt('F59') || labBase, 'Job Expenses: warranty reserve needs labor hours to figure against.');
  rc.D65 = (+m.labOP||0)/100;
  // IV. subs and rentals
  const sel = j.subs.filter(x=>x.status==='Selected'), sub = {}, qn = {}, spill = [];
  const rentUsed = j.rentals.some(x=>x.use!=='No');
  sel.forEach((x,i)=>{
    const dept = x.type==='Action dept', row = (dept ? RECAP_MAP.dept : RECAP_MAP.outside)[x.trade];
    need((x.company||'').trim(), `Subcontractors line ${i+1}: enter the company.`);
    need(+x.amount>0, `Subcontractors line ${i+1} (${x.company||x.trade}): enter the quote amount.`);
    if(row){ sub[row] = (sub[row]||0) + (+x.amount||0); if(x.quote) (qn[row] = qn[row]||[]).push(x.quote); }
    else spill.push(x);
  });
  // a trade with no line of its own goes on a spare line of the same kind, renamed, like you do by hand
  const named = new Map();
  spill.forEach(x=>{
    const dept = x.type==='Action dept', name = (x.trade==='Other' ? (x.company||'Other') : x.trade).toUpperCase().slice(0,40), key = (dept?'D:':'M:') + name;
    if(!named.has(key)){
      const pool = (dept ? RECAP_MAP.freeDept : RECAP_MAP.freeMisc).filter(r=>sub[r]==null && !(r===82 && rentUsed) && ![...named.values()].includes(r));
      named.set(key, pool[0] || null);
      need(pool[0], `Subcontractors: the recap has no more spare ${dept?'Action department':'misc sub'} lines for "${name}". Combine it with another line.`);
      if(pool[0]) label(pool[0], name);
    }
    const r = named.get(key); if(!r) return;
    sub[r] = (sub[r]||0) + (+x.amount||0); if(x.quote) (qn[r] = qn[r]||[]).push(x.quote);
  });
  [74,75,76,77,78,81,82,83,84,85,86].forEach(r=>{ if(r===82 && rentUsed) return; rc['F'+r] = r2(sub[r]||0); if(qn[r]) rc['D'+r] = qn[r].join(', '); });
  const rent = j.rentals.filter(x=>x.use!=='No');
  rent.forEach((x,i)=>{ need((x.equip||'').trim() || (x.vendor||'').trim(), `Equipment Rentals line ${i+1}: enter the equipment.`); need(rentalLine(x)>0, `Equipment Rentals line ${i+1}: enter the rate and how long.`); });
  if(rentUsed){ rc.F82 = r2(b.rentals); const rq = rent.map(x=>x.quote).filter(Boolean); if(rq.length) rc.D82 = rq.join(', '); }
  rc.D88 = (+m.subOP||0)/100;
  // bond: only when the job's bond is turned on, over $150,000
  if(b.bond.total) rc.G93 = r2(b.bond.total);
  // double-check: fill a copy of your form and run its own formulas (every tab), then compare with the bid builder
  let total = null, parts = null;
  if(book){
    try{ const calc = recapCalc(book, ml, rc); total = calc.total; parts = calc.parts;
      if(total==null) issues.push('The recap total could not be worked out from your form.');
      else {
        const chk = [['Material',parts.G16,b.matPrice],['Labor & job expenses',parts.G66,b.labExpPrice],['Subcontracts',parts.G89,b.subPrice],['Bond',parts.G93,b.bond.total]];
        chk.forEach(([n,x,y])=>need(Math.abs((+x||0)-(+y||0)) < 0.01, `${n} doesn't match: the recap has ${money(+x||0,2)}, the bid builder ${money(+y||0,2)}.`));
        need(Math.abs(total - b.suggested) < 0.01, `Totals don't match: the recap comes to ${money(total,2)} but the bid builder says ${money(b.suggested,2)}.`);
      }
    }catch(e){ issues.push('Could not read your recap form: ' + (e.message||e)); }
  }
  return {ml, rc, issues, total, parts, app:b.suggested, lines:pvf.length};
}

/* Reads the blank form once: every sheet's xml, the shared strings and the workbook entry. */
async function recapBook(tpl){
  const ents = Zip.read(tpl.buf), {map, wbEnt} = await XL.sheets(ents), sheets = {};
  for(const [name, ent] of Object.entries(map)) if(ent) sheets[name] = {xml: await Zip.text(ent), ent};
  const sstEnt = ents.find(x=>x.name==='xl/sharedStrings.xml');
  return {ents, map, wbEnt, sheets, sst: sstEnt ? await Zip.text(sstEnt) : ''};
}
/* Fills a copy of the form in memory and works out every formula on every tab, the way Excel does. */
function recapCalc(book, ml, rc){
  const sheets = {};
  for(const [n, x] of Object.entries(book.sheets)) sheets[n] = {xml: x.xml};
  for(const [r,val] of Object.entries(ml)) sheets[RECAP_ML].xml = XL.set(sheets[RECAP_ML].xml, r, val);
  for(const [r,val] of Object.entries(rc)) sheets[RECAP_RC].xml = XL.set(sheets[RECAP_RC].xml, r, val);
  XLCalc.run(sheets, book.sst);
  const g = ref => { const v = XLCalc.get(RECAP_RC, ref); return typeof v==='number' ? v : (v==null || v==='' ? 0 : null); };
  const parts = {G16:g('G16'), G66:g('G66'), G89:g('G89'), G93:g('G93'), G91:g('G91')};
  return {sheets, total: g('G95'), parts};
}

async function recapBuild(j, plan, tpl){
  const book = await recapBook(tpl), calc = recapCalc(book, plan.ml, plan.rc);
  if(calc.total==null || Math.abs(calc.total - plan.app) >= 0.01) throw new Error('the recap total no longer matches the bid builder');
  // save the filled cells, plus the worked-out totals on every tab, so the file reads right even before Excel recalculates
  for(const [name, x] of Object.entries(calc.sheets)){
    const filled = XLCalc.write(name, x.xml) || x.xml;
    if(filled !== book.sheets[name].xml) await Zip.setText(book.sheets[name].ent, filled);
  }
  let wb = await Zip.text(book.wbEnt);                                    // and have Excel recalculate everything on open
  wb = /<calcPr[^>]*fullCalcOnLoad=/.test(wb) ? wb : wb.replace(/<calcPr([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>');
  await Zip.setText(book.wbEnt, wb);
  return Zip.write(book.ents);
}

async function openRecap(j){
  const tpl = await RecapTpl.get().catch(()=>null), par = parentOf(j);
  let book = null, bookErr = '';
  if(tpl){ try{ book = await recapBook(tpl); }catch(e){ bookErr = 'Could not open your recap form: ' + (e.message||e); } }
  let filled = false;   // a change order takes the location/description of its original bid when it has none of its own
  ['recapLocation','recapDesc'].forEach(k=>{ if(!(j[k]||'').trim() && par && (par[k]||'').trim()){ j[k] = par[k]; filled = true; } });
  if(filled) Store.save();
  const syncDrawer = ()=>['recapLocation','recapDesc'].forEach(k=>{ const el = document.querySelector(`#bidForm [data-k="${k}"]`); if(el) el.value = j[k]||''; });
  syncDrawer();
  const draw = ()=>{
    const p = recapPlan(j, book); if(!tpl) p.issues.unshift('Upload your blank recap form once in Rates & settings.'); if(bookErr) p.issues.unshift(bookErr);
    const ok = !p.issues.length;
    $('#pickBox').innerHTML = `<h3>Recap sheet</h3>
      <div class="note">Filled from this job: <b>${esc(j.sv||'no SV #')} · ${esc(j.name)}</b>, dated ${new Date().toLocaleDateString('en-US')}, with every line from its bid builder. It's a gross sum for the bid only and doesn't change the job's totals.</div>
      <div class="form" style="margin-top:10px">
        <div class="f wide"><label>Job location</label><input id="rcLoc" value="${esc(j.recapLocation||'')}" placeholder="City, State (saved on the job)"></div>
        <div class="f wide"><label>Job description</label><input id="rcDesc" value="${esc(j.recapDesc||'')}" placeholder="Short description of the work"></div></div>
      <div class="rccheck ${ok?'ok':'bad'}">${ok
        ? `✓ Every line checks out. Your form's own formulas come to <b>${money(p.total,2)}</b>, the same as the bid builder (material ${money(p.parts.G16,2)}, labor &amp; job expenses ${money(p.parts.G66,2)}, subcontracts ${money(p.parts.G89,2)}${p.parts.G93?`, bond ${money(p.parts.G93,2)}`:''}).${Object.keys(p.rc).some(k=>/^C\d/.test(k))?` Renamed lines: ${Object.entries(p.rc).filter(([k])=>/^C\d/.test(k)).map(([k,v])=>esc(v)).join(', ')}.`:''}`
        : `<b>Fix these before it can be saved:</b><ul>${p.issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="rcClose">Close</button><button class="btn primary" id="rcGo" ${ok?'':'disabled'}>Save recap</button></div>`;
    $('#pickBox').parentElement.style.width = 'min(640px,96%)';
    const keep = (id,k)=>$('#'+id).onchange = e=>{ j[k] = e.target.value.trim(); Store.save(); syncDrawer(); draw(); };
    keep('rcLoc','recapLocation'); keep('rcDesc','recapDesc');
    $('#rcClose').onclick = ()=>$('#pick').classList.remove('open');
    $('#rcGo').onclick = async ()=>{
      const p2 = recapPlan(j, book); if(p2.issues.length || !book) return draw();
      $('#rcGo').disabled = true; $('#rcGo').textContent = 'Saving…';
      try{
        const blob = await recapBuild(j, p2, tpl);
        const name = safeName(`${j.sv} ${j.name} - RECAP ${revName(j.revisions.length)}`) + '.xlsx';
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
        let where = 'Downloaded';
        const par = parentOf(j), home = par || j;
        if(FileLayer.connected && home.folder && home.folder.status==='created'){
          await FileLayer.writeFile([FileLayer.folderName(home), par ? '03 Change Orders' : '01 Bid Documents', name], blob);
          where += ` and saved to ${FileLayer.folderName(home)}\\${par ? '03 Change Orders' : '01 Bid Documents'}`;
        }
        $('#pick').classList.remove('open'); toast(where + ': ' + name);
      }catch(e){ toast('Could not make the recap: ' + (e.message||e)); $('#rcGo').disabled = false; $('#rcGo').textContent = 'Save recap'; }
    };
  };
  draw(); $('#pick').classList.add('open');
}
