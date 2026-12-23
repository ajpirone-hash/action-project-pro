/* v0.79 Buyout & field: one folded card per job with five tools, so the job page doesn't grow.
   1 Material list: your list (sections + Item / Description / Unit / Qty). Paste it, read it from an RFQ PDF or a quote,
     edit it here. "Make RFQ" saves a numbered revision with a "what changed" list and makes the supplier-neutral
     RFQ PDF (Item / Description / Unit / Qty only: no supplier names, part numbers or notes).
   2 Quotes: read supplier quote PDFs (or pasted text) into lines, match them to the list, flag missing / short /
     over / odd-priced / different product lines, show the best price per line, and make the quote change request
     sheet (add / increase / reduce or delete / change product) for one supplier.
   3 Open items: open items and field checks, checked off from a phone on site.
   4 Submittals: what's submitted / approved, with stamps; warns when a list item isn't in an approved submittal.
   5 Spec: paste spec sections (or pick spec PDFs in Files) and pull the exact paragraph for an item. On desktop,
     "Ask the Assistant" hands the paragraph to the private Action Assistant.
   Data on the job: j.mlist, j.mrevs, j.qcomp, j.openItems, j.submittals, j.specs. */
(function(){
const BF = window.Buyout = {tab:'ml', jobId:null, ui:{}, specCache:new Map()};
const $1 = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const canEdit = () => !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
const me = () => (typeof Cloud!=='undefined' && Cloud.email) || '';
const who = e => e ? (typeof Cloud!=='undefined' && Cloud.nameOf ? Cloud.nameOf(e) : e) : '';
const nowIso = () => new Date().toISOString();
const n2 = v => { const x = +String(v??'').replace(/[$,\s]/g,''); return isFinite(x) ? x : 0; };
const fq = v => { v = +v||0; return Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US',{maximumFractionDigits:3}); };
const UNITS = 'ea|each|ft|lf|feet|c|m|pr|pair|bx|box|set|lot|roll|rl|pk|pkg|cs|gal|lb|lbs|e|pc|pcs|kit|bag';
const UNIT_RE = new RegExp('^(' + UNITS + ')\\.?$', 'i');
const COMPANY = ['ACTION ELECTRIC & MECH CONTRACTOR', '2600 COLLINS SPRINGS DRIVE', 'ATLANTA, GA 30339'];

/* ============ text helpers: normalize descriptions so supplier wording matches your list ============ */
const SYN = {GRVD:'GROOVED',GRV:'GROOVED',GROOVE:'GROOVED',ELL:'ELBOW',ELLS:'ELBOW',EL:'ELBOW',CPLG:'COUPLING',CPLGS:'COUPLING',COUP:'COUPLING',
  BFLY:'BUTTERFLY',BTRFLY:'BUTTERFLY',VLV:'VALVE',VLVS:'VALVE',THRD:'THREADED',THD:'THREADED',THREAD:'THREADED',BLK:'BLACK',STL:'STEEL',
  FLG:'FLANGE',FLGS:'FLANGE',ADPT:'ADAPTER',ADAPT:'ADAPTER',ADPTR:'ADAPTER',RED:'REDUCER',REDUCING:'REDUCER',ECC:'ECCENTRIC',CONC:'CONCENTRIC',
  MECH:'MECHANICAL',GSKT:'GASKET',GSK:'GASKET',CU:'COPPER',GALV:'GALVANIZED',GALVANISED:'GALVANIZED',SS:'STAINLESS',BRZ:'BRONZE',
  THERM:'THERMOMETER',THERMOMETE:'THERMOMETER',GA:'GAUGE',GAGE:'GAUGE',STR:'STRAINER',CHK:'CHECK',SWT:'SWEAT',SOLDER:'SWEAT',
  NPT:'THREADED',FPT:'THREADED',FIP:'THREADED',MPT:'MALE',MIP:'MALE',ALL:'ALL',ROD:'ROD',BOLTPACK:'BOLT',PACK:'KIT',PAK:'KIT',
  WASHERS:'WASHER',NUTS:'NUT',ELBOWS:'ELBOW',TEES:'TEE',VALVES:'VALVE',COUPLINGS:'COUPLING',FLANGES:'FLANGE',NIPPLES:'NIPPLE',HANGERS:'HANGER',
  PIPES:'PIPE',TUBING:'TUBE',PLUGS:'PLUG',PETE:'TEST',PT:'TEST'};
const STOP = new Set('THE WITH AND FOR OF TO IN ON A AN X BY IMP IMPORT IMPORTED ORANGE PTD PAINTED STD STANDARD LEAD FREE LF NO EA FT PE PLAIN END WALL THK TYPE STYLE SERIES NEW W'.split(' '));
const PAIRS = [['ECCENTRIC','CONCENTRIC'],['BLACK','GALVANIZED'],['HARD','SOFT'],['LUG','WAFER'],['MALE','FEMALE']];
function norm(s){
  return String(s||'').toUpperCase()
    .replace(/(\d)\s*["”]/g,'$1 ').replace(/(\d)'(?=\s|$|[^\d])/g,'$1FT ')
    .replace(/\b(\d{1,2})(1\/2|1\/4|3\/4|1\/8|3\/8|5\/8)\b/g, (m,a,b)=> +a<=12 && !(a==='1' && /^[13]\/[248]$/.test(b) && false) ? a+'-'+b : m)   // 21/2 -> 2-1/2
    .replace(/\b(\d{1,2}) (1\/2|1\/4|3\/4|1\/8|3\/8|5\/8)\b/g,'$1-$2')                                                                    // 2 1/2 -> 2-1/2
    .replace(/\b(\d+(?:\.\d+)?)\s?(FT|FOOT|FEET|GA|GAUGE|PSI|PSIG|CWP|WOG|LB|LBS|IN|INCH|DEG|F)\b/g,'$1$2')   // 10 FT, 14 GA, 500 PSIG: not sizes
    .replace(/\b(\d\/\d{1,2})-\d{2}\b/g,'$1')                       // 1/2-13 (thread) -> 1/2
    .replace(/(\d)\s*X\s*(?=\d)/g,'$1 X ').replace(/([A-Z])-(\d)/g,'$1$2').replace(/[(),;:#*]/g,' ')
    .replace(/\s+/g,' ').trim();
}
const isSize = t => /^[1-9]\d?(-\d\/\d{1,2})?$/.test(t) && +t.split('-')[0] <= 14 || /^\d\/\d{1,2}$/.test(t);
function feats(desc){
  const toks = norm(desc).split(' ').filter(Boolean), sizes = [], words = new Set(), models = new Set();
  for(let t of toks){
    t = t.replace(/^[.\-/]+|[.\-/]+$/g,''); if(!t) continue;
    if(/^\d+(\.\d+)?(FT|FOOT|FEET|GA|GAUGE|PSI|PSIG|CWP|WOG|LB|LBS|IN|INCH|DEG|F)$/.test(t)) continue;   // lengths, gauges, ratings
    if(isSize(t)) { sizes.push(t); continue; }
    if(/^\d+(\.\d+)?$/.test(t)){ if(+t>=60 && +t<=9999 && !/\./.test(t)) models.add(t); continue; }   // 7050, 200 (CWP), 150
    if(/\d/.test(t) && /[A-Z]/.test(t)){ if(t.length>=3) models.add(t.replace(/[^A-Z0-9]/g,'')); continue; }
    if(t.length<2) continue;
    t = SYN[t] || t; if(STOP.has(t)) continue;
    words.add(t.replace(/(S|ES)$/,'') || t);
  }
  return {sizes, words, models};
}
function score(a, b){
  const sa = new Set(a.sizes), sb = new Set(b.sizes);
  const inter = [...sa].filter(x=>sb.has(x)).length, uni = new Set([...sa, ...sb]).size;
  const size = !uni ? 1 : (!sa.size || !sb.size) ? 0.5 : inter/uni;
  const wi = [...a.words].filter(x=>b.words.has(x)).length, wd = (a.words.size + b.words.size) ? 2*wi/(a.words.size + b.words.size) : 0;
  const mi = [...a.models].some(x=>b.models.has(x)) ? 1 : 0;
  let s = 0.5*wd + 0.38*size + 0.12*mi + (mi && wd>0.25 ? 0.1 : 0);
  if(sa.size && sb.size && !inter) s *= 0.35;                       // different sizes: almost never the same item
  for(const [x,y] of PAIRS) if((a.words.has(x) && b.words.has(y)) || (a.words.has(y) && b.words.has(x))) s *= 0.8;
  return s;
}
const MATCH_MIN = 0.42;

/* ============ reading PDFs into lines (pdf.js, on any device) ============ */
async function pdfLines(u8){
  const lib = await LetterView.lib();
  const doc = await lib.getDocument({data: u8.slice()}).promise, out = [];
  out.gaps = [];   // space above each line, in line heights (tells a wrapped description from a heading)
  try{
    for(let i=1; i<=Math.min(doc.numPages, 40); i++){
      const pg = await doc.getPage(i), tc = await pg.getTextContent(), rows = [];
      for(const it of tc.items){ if(!('str' in it) || !it.str.trim()) continue;
        const y = it.transform[5], x = it.transform[4];
        const h = Math.abs(it.transform[3]) || it.height || 9;
        let r = rows.find(r=>Math.abs(r.y - y) <= 2.2); if(!r) rows.push(r = {y, h, items:[]}); r.h = Math.max(r.h, h); r.items.push({x, s:it.str}); }
      rows.sort((a,b)=>b.y-a.y).forEach((r, k, A)=>{ out.push(r.items.sort((a,b)=>a.x-b.x).map(t=>t.s.trim()).join(' ').replace(/\s+/g,' ').trim()); out.gaps.push(k ? (A[k-1].y - r.y)/Math.max(r.h, A[k-1].h) : 99); });
      out.push(''); out.gaps.push(99);   // page break
    }
  } finally { doc.destroy(); }
  return out;
}
async function fileBytes(e){ return await LetterView.bytes({entry:e, name:e.name}); }

/* ============ quote parsing: any supplier layout where a line has qty, unit price and extension ============ */
const numOf = t => { const m = /^\(?\$?(-?[\d,]*\.?\d+)\)?$/.exec(t); return m ? +m[1].replace(/,/g,'') : null; };
function priced(line){
  const T = line.split(' ').filter(Boolean), N = T.map(numOf);
  for(let e=T.length-1; e>=2; e--){
    if(N[e]==null || !(N[e]>0) || !/[.$]/.test(T[e]) && N[e] < 1) continue;
    if(!/\./.test(T[e]) && !/\$/.test(T[e])) continue;              // an extension has cents
    const ps = []; for(let p=e-1; p>=0 && ps.length<4; p--) if(N[p]!=null && N[p]>0) ps.push(p);
    for(const p of ps){
      const qs = []; for(let q=p-1; q>=0 && qs.length<4; q--) if(N[q]!=null && N[q]>0) qs.push(q);
      for(const q of qs) for(const div of [1,100,1000]){
        const ext = N[q]*N[p]/div;
        if(Math.abs(ext - N[e]) <= Math.max(0.02, N[e]*0.0025)){
          let unit = '';
          for(const k of [p+1, p-1, q+1]) if(T[k] && UNIT_RE.test(T[k])){ unit = T[k].replace('.','').toLowerCase(); break; }
          if(div===100) unit = 'C'; if(div===1000) unit = 'M';
          return {T, N, q, p, e, qty:N[q], price:N[p], ext:N[e], div, unit};
        }
      }
    }
    break;   // only the last money token can be the extension
  }
  return null;
}
const NOISE = /\b(page \d|sub ?total|total|sales tax|tax|freight|handling|surcharge|customer copy|acknowledg|quote to|ship to|bill to|terms|expiration|disclaimer|returned goods|prices contained|seller|cust ?#|customer#|sales person|consultant|ship via|ship point|taken by|ordered by|invoice|po date|po #|unit price|ext price|extended|net price|description|quantity|backordered|shipped)\b/i;
function descOf(P){
  const keep = [];
  P.T.forEach((t,i)=>{
    if(i===P.q || i===P.p || i===P.e) return;
    const v = P.N[i];
    if(/\$/.test(t)) return;
    if(v!=null && i>P.q) return;                                     // other numbers in the price columns
    if(v!=null && i===0 && P.T.length>3 && /^\d{1,3}(\.\d)?$/.test(t)) return;   // line number
    if(v!=null && (/^\d{6,}$/.test(t) || (i===0 && /^\d{4,}$/.test(t)) || /^0\d{3,}$/.test(t))) return;   // item / UPC codes (not 7050-type model numbers)
    if(v!=null && /^\d[\d,]*\.\d{2,}$/.test(t)) return;           // other qty / price columns
    if(UNIT_RE.test(t) && (i===P.p+1 || i===P.p-1 || i===P.q+1)) return;
    keep.push(t);
  });
  // a lone product code (letters + digits, no spaces) is not a description
  const words = keep.filter(t=>/[A-Za-z]{2,}/.test(t) && !UNIT_RE.test(t));
  const codeOnly = words.length<=1 && keep.length<=2;
  return {text: codeOnly ? '' : keep.join(' '), codeOnly};
}
const isHeading = s => !/\d/.test(s) && s===s.toUpperCase() && s.split(' ').length<=5;
function parseQuote(lines){
  const rows = [];   // {P, own, codeOnly, pre:[], post:[]}
  const G = lines.gaps, geo = !!G;
  let pend = [];
  lines.forEach((raw, k)=>{
    const s = String(raw||'').trim();
    if(!s){ return; }
    const P = priced(s);
    if(P){ const d = descOf(P), r = {P, own:d.text, codeOnly:d.codeOnly, pre:[], post:[]};
      if(geo){ // lines above: those tight to this row belong to it (counting up), the rest tight under the last row belong to that one
        const prev = rows[rows.length-1]; let i = pend.length-1, gapBelow = G[k];
        const mine = []; while(i>=0 && gapBelow < 1.45){ mine.unshift(pend[i].s); gapBelow = pend[i].g; i--; }
        const rest = pend.slice(0, i+1); let gb = rest.length ? rest[0].g : 99;
        rest.forEach((x, n)=>{ if(prev && (n===0 ? x.g : rest[n-1].g) < 1.45 && (n===0 || prev.post.length===n)) prev.post.push(x.s); });
        if(prev && prev.codeOnly && !prev.post.length && rest.length) prev.post.push(rest[0].s);
        if(!mine.length && r.codeOnly && rest.length && !(prev && prev.codeOnly)) mine.push(rest[rest.length-1].s);
        r.pre = mine;
      } else r.pre = pend.map(x=>x.s);
      rows.push(r); pend = []; return; }
    if(NOISE.test(s) || s.length>130 || /@|\bwww\.|\(\d{3}\)|\d{3}-\d{3}-\d{4}/.test(s)) {
      const lr = rows[rows.length-1]; if(lr && lr.codeOnly && !lr.post.length && pend.length) lr.post.push(pend[0].s);   // description just before a page footer
      pend = []; return; }
    pend.push({s, g: G ? G[k] : 1});
  });
  // lines between two priced lines: a code-only line takes the text after it (supplier puts the description under the code);
  // the rest goes to the next line when it needs it (description above), headings are dropped
  if(!geo) rows.forEach((r, i)=>{
    const prev = rows[i-1];
    let L = r.pre.slice();
    if(prev && prev.codeOnly){ while(L.length && prev.post.length<2 && (prev.post.length===0 || L[0].split(' ').length<=3)) prev.post.push(L.shift()); }
    else if(prev && L.length && L[0].split(' ').length<=2 && !isHeading(L[0]) ) prev.post.push(L.shift());
    L = L.filter(x=>!(isHeading(x) && !r.codeOnly)).slice(-2);
    r.pre = (r.codeOnly || L.some(x=>/\d/.test(x))) ? L : [];
  });
  const last = rows[rows.length-1]; if(last && last.codeOnly && !last.post.length && pend.length) last.post.push(pend[0].s);
  return rows.map(r=>({id:uid(), d:[...r.pre, r.own, ...r.post].filter(Boolean).join(' ').replace(/\s+/g,' ').trim() || r.P.T.slice(0, r.P.q).join(' '),
    q:r.P.qty, u:r.P.unit || '', p:r.P.price, x:r.P.ext, div:r.P.div}));
}
function guessSupplier(lines){
  for(const s of lines.slice(0, 30)){
    const m = /([A-Z][A-Za-z&.' ]{2,40}?\b(SUPPLY|SUPPLIES|PIPE|PLUMBING|DISTRIBUTION|FERGUSON|HAJOCA|WINNSUPPLY|CONSOLIDATED|HD SUPPLY|MOREHOUSE|JOHNSTONE|GRAINGER|STEEL|SALES))\b/i.exec(s);
    if(m && !/ACTION/i.test(m[1])) return m[1].replace(/^\d+\s*/,'').trim().replace(/\b\w+/g, w=>w[0]+w.slice(1).toLowerCase());
  }
  return '';
}
function guessRef(lines, name){
  const t = lines.slice(0, 40).join(' ');
  const m = /\b(S0\d{7,}|\d{8}-\d{2}|SQ\d{5,}|Qte\d{5,}|Q\d{6,})\b/i.exec(t) || /\b(S0\d{7,}|\d{8}-\d{2}|SQ\d{5,}|Qte\d{5,})\b/i.exec(name||'');
  return m ? m[1] : '';
}

/* ============ material list parsing (pasted text or an RFQ PDF) ============ */
function parseList(lines){
  const out = []; let pend = [], tailFor = null;
  const itemRe = new RegExp('^(?:(\\d{1,3})[.)]?\\s+)?(.*?)\\s*\\b(' + UNITS + ')\\.?\\s+([\\d,]+(?:\\.\\d+)?)$', 'i');
  const qtyFirst = new RegExp('^([\\d,]+(?:\\.\\d+)?)\\s*(' + UNITS + ')\\.?\\s+(.+)$', 'i');
  const flush = (next) => {
    if(!pend.length) return;
    const open = tailFor && (tailFor.desc.split('(').length > tailFor.desc.split(')').length);
    if(tailFor && pend.length && (open || pend.length>1 || /,|[a-z]/.test(pend[0]) || !isHeading(pend[0]))){ tailFor.desc += ' ' + pend.shift(); }
    pend.forEach(p=>{ if(!NOISE.test(p) && !/request for quote|^job:|^item\b/i.test(p) && !COMPANY.some(c=>p.startsWith(c.slice(0,12)))) out.push({id:uid(), t:'sec', desc:p.replace(/:$/,'')}); });
    pend = [];
  };
  for(const raw of lines){
    let s = String(raw||'').replace(/\t+/g,'  ').trim(); if(!s) continue;
    if(/^ACTION ELECTRIC|^2600 COLLINS|^ATLANTA, GA|REQUEST FOR QUOTE|REVISION REQUEST|^Job:|^Item\s+Description|^Page \d|^\d{1,2}\/\d{1,2}\/\d{4}/i.test(s)) continue;
    let m = itemRe.exec(s), it = null;
    if(m) it = {no:m[1], desc:(m[2]||'').trim(), unit:m[3].toLowerCase().replace('each','ea'), qty:n2(m[4])};
    else if((m = qtyFirst.exec(s))) it = {desc:m[3].trim(), unit:m[2].toLowerCase().replace('each','ea'), qty:n2(m[1])};
    else { const c = s.split(/\s{2,}|\t/); if(c.length===3 && /^[\d,.]+$/.test(c[2])) it = {desc:c[0], unit:c[1].toLowerCase(), qty:n2(c[2])}; }
    if(it){
      if(!it.desc){ // wrapped: description above (and maybe below)
        const above = pend.length ? pend.pop() : ''; flush(); it.desc = above; out.push(tailFor = {id:uid(), t:'item', desc:it.desc, unit:it.unit, qty:it.qty}); continue; }
      flush(); tailFor = null; out.push({id:uid(), t:'item', desc:it.desc, unit:it.unit, qty:it.qty}); continue;
    }
    pend.push(s);
  }
  flush();
  out.forEach(r=>{ if(r.desc) r.desc = r.desc.replace(/\s+/g,' ').trim(); });
  return out.filter(r=>r.t==='item' || r.desc);
}

/* ============ the compare ============ */
const items = j => (j.mlist||[]).filter(r=>r.t!=='sec');
function mapQuote(j, Q){
  // one quote line per list item first (best pairs win), then leftovers that clearly match join an item (a split line)
  const L = items(j), res = new Map(), taken = new Set(), F = new Map(L.map(it=>[it.id, feats(it.desc)])), pairs = [];
  for(const ln of Q.lines){
    if(ln.m==='x'){ res.set(ln.id, {item:null, s:0}); continue; }
    if(ln.m){ const it = L.find(x=>x.id===ln.m); if(it){ res.set(ln.id, {item:it, s:1}); taken.add(it.id); continue; } }
    const f = feats(ln.d); ln._best = null; ln._bs = 0;
    for(const it of L){ const sc = score(F.get(it.id), f); if(sc>=MATCH_MIN) pairs.push([sc, ln, it]); if(sc>ln._bs){ ln._bs = sc; ln._best = it; } }
  }
  pairs.sort((a,b)=>b[0]-a[0]);
  for(const [sc, ln, it] of pairs){ if(res.has(ln.id) || taken.has(it.id)) continue; res.set(ln.id, {item:it, s:sc, auto:true}); taken.add(it.id); }
  for(const ln of Q.lines) if(!res.has(ln.id)) res.set(ln.id, ln._bs>=0.75 ? {item:ln._best, s:ln._bs, auto:true} : {item:null, s:ln._bs, auto:true});
  return res;
}
// a list model (LA-100, 7073) the quote doesn't have, where the quote has a near one (LA160, 7072)
function prodDiff(listDesc, quoteDescs){
  const lm = [...feats(listDesc).models].filter(m=>m.length>=4), qm = [...new Set(quoteDescs.flatMap(d=>[...feats(d).models]))];
  const pre = (a, b) => { let i = 0; while(i<a.length && a[i]===b[i]) i++; return i; };
  for(const m of lm){
    if(qm.some(q=>q===m || q.startsWith(m) || m.startsWith(q) && q.length>=4)) continue;
    const near = qm.find(q=>q.length>=4 && pre(m, q) >= 3);
    if(near) return near;
  }
  return '';
}
const HARDWARE = /\b(WASHER|NUT|SCREW)\b/, KITS = /\b(KIT|SET|PACK|ANCHOR|ROD)\b/;
function compare(j){
  const L = items(j), Qs = j.qcomp||[];
  const maps = Qs.map(Q=>mapQuote(j, Q));
  const cells = new Map();   // item id -> [per quote {lines, qty, ext, unit price per list unit, flags}]
  L.forEach(it=>cells.set(it.id, Qs.map(()=>({lines:[], qty:0, ext:0}))));
  const extras = Qs.map(()=>[]);
  Qs.forEach((Q, qi)=>Q.lines.forEach(ln=>{
    const r = maps[qi].get(ln.id);
    if(r && r.item){ const c = cells.get(r.item.id)[qi]; c.lines.push(ln); c.qty += +ln.q||0; c.ext += +ln.x||0; }
    else extras[qi].push(ln);
  }));
  const rows = L.map(it=>{
    const cs = cells.get(it.id), need = +it.qty||0;
    cs.forEach(c=>{ c.unitP = c.qty ? c.ext/c.qty : 0; });
    const priced = cs.filter(c=>c.qty>0 && c.unitP>0).map(c=>c.unitP).sort((a,b)=>a-b);
    const low = priced[0] || 0;
    cs.forEach((c, qi)=>{
      const f = [];
      if(!c.lines.length) f.push(['miss','Missing']);
      else {
        if(c.qty + 1e-9 < need) f.push(['short', `Short ${fq(need - c.qty)}`]);
        else if(c.qty > need + 1e-9) f.push(['over', `Over ${fq(c.qty - need)}`]);
        const uq = (c.lines[0].u||'').toLowerCase(), ul = String(it.unit||'').toLowerCase();
        if(c.lines.some(l=>l.div>1)) f.push(['odd', `Priced per ${c.lines.find(l=>l.div>1).div===100?'100':'1,000'}`]);
        if(priced.length>1 && c.unitP > low*3) f.push(['odd', `${Math.round(c.unitP/low)}× the low price`]);
        else if(HARDWARE.test(norm(it.desc)) && !KITS.test(norm(it.desc)) && c.unitP > 1.5 && /^(ea|e|each|)$/.test(uq)) f.push(['odd', 'Looks priced per box/100']);
        if(uq && ul && !/^(c|m)$/.test(uq) && (uq==='ft'||uq==='lf') !== (ul==='ft'||ul==='lf')) f.push(['odd', `Unit ${uq} vs ${ul}`]);
        const lw = feats(it.desc).words, qw = new Set(c.lines.flatMap(l=>[...feats(l.d).words]));
        const pairHit = PAIRS.find(([x,y])=>(lw.has(x) && qw.has(y) && !qw.has(x)) || (lw.has(y) && qw.has(x) && !qw.has(y)));
        const pd = prodDiff(it.desc, c.lines.map(l=>l.d));
        if(pairHit || pd) f.push(['prod', pd ? `Quoted ${pd}` : `Quoted ${lw.has(pairHit[0]) ? pairHit[1] : pairHit[0]}`.toLowerCase().replace(/^quoted/,'Quoted')]);
      }
      c.flags = f;
      c.best = c.qty>0 && priced.length>1 && c.unitP===low && !f.some(x=>x[0]==='odd');
    });
    return {it, cs};
  });
  const sums = Qs.map((Q, qi)=>{
    const s = {total: Q.lines.reduce((a,l)=>a+(+l.x||0),0), miss:0, short:0, over:0, odd:0, prod:0, extra:extras[qi].length};
    rows.forEach(r=>r.cs[qi].flags.forEach(([k])=>{ if(k in s) s[k]++; }));
    // the same list, priced from this quote alone (what's missing priced at the low price of the others)
    return s;
  });
  let mix = 0, mixMissing = 0;
  rows.forEach(r=>{ const ok = r.cs.filter(c=>c.qty>0 && c.unitP>0 && !c.flags.some(f=>f[0]==='odd')); if(!ok.length){ mixMissing++; return; } mix += Math.min(...ok.map(c=>c.unitP)) * (+r.it.qty||0); });
  return {rows, sums, extras, maps, mix, mixMissing};
}

/* change request rows for one quote */
function changeRows(j, qi){
  const C = compare(j), Q = j.qcomp[qi], out = {add:[], inc:[], red:[], prod:[]};
  C.rows.forEach(({it, cs})=>{
    const c = cs[qi], need = +it.qty||0;
    if(!c.lines.length){ if(need>0) out.add.push({desc:it.desc, unit:it.unit, was:0, now:need}); return; }
    const pr = c.flags.find(f=>f[0]==='prod');
    if(pr) out.prod.push({desc:`CHANGE TO ${it.desc} (QUOTED ${c.lines.map(l=>l.d).join(' / ')})`.toUpperCase(), unit:it.unit, was:c.qty, now:need});
    else if(c.qty < need) out.inc.push({desc:it.desc, unit:it.unit, was:c.qty, now:need});
    else if(c.qty > need) out.red.push({desc:it.desc, unit:it.unit, was:c.qty, now:need});
  });
  C.extras[qi].forEach(l=>out.red.push({desc:`${l.d} (DELETE - NOT ON OUR LIST)`.toUpperCase(), unit:l.u||'ea', was:+l.q||0, now:0}));
  return out;
}

/* ============ revisions: what changed since the last RFQ ============ */
function diffLists(a, b){   // a = old items, b = new items
  const A = (a||[]).filter(r=>r.t!=='sec'), B = (b||[]).filter(r=>r.t!=='sec'), ch = [];
  const byId = new Map(A.map(r=>[r.id, r]));
  B.forEach(r=>{
    const o = byId.get(r.id) || A.find(x=>x.desc.trim().toUpperCase()===r.desc.trim().toUpperCase());
    if(!o){ ch.push({k:'add', t:`Added: ${r.desc} (${fq(r.qty)} ${r.unit})`}); return; }
    byId.delete(o.id);
    if(o.desc.trim()!==r.desc.trim()) ch.push({k:'chg', t:`Changed: ${o.desc} → ${r.desc}`});
    if(+o.qty!==+r.qty || o.unit!==r.unit) ch.push({k:'qty', t:`Qty: ${r.desc} ${fq(o.qty)} → ${fq(r.qty)} ${r.unit}`});
  });
  for(const o of byId.values()) if(!B.some(r=>r.desc.trim().toUpperCase()===o.desc.trim().toUpperCase())) ch.push({k:'del', t:`Removed: ${o.desc}`});
  return ch;
}

/* ============ PDFs (pdf-lib, the app's Liberation Sans) ============ */
async function makeTablePdf({title, sub, job, cols, rows, notes}){
  const F = await LetterPdf.load(), {PDFDocument, rgb} = window.PDFLib;
  const pdf = await PDFDocument.create(); pdf.registerFontkit(window.fontkit);
  const R = await pdf.embedFont(F.sr, {subset:true}), B = await pdf.embedFont(F.sb, {subset:true});
  const W = 612, H = 792, M = 54, black = rgb(0,0,0), grey = rgb(.35,.35,.35), line = rgb(.75,.75,.75);
  const wrap = (t, f, sz, w) => { const out = []; let cur = ''; String(t||'').split(/\s+/).forEach(word=>{ const tr = cur ? cur + ' ' + word : word; if(f.widthOfTextAtSize(tr, sz) <= w || !cur) cur = tr; else { out.push(cur); cur = word; } }); if(cur) out.push(cur); return out.length ? out : ['']; };
  let page, y; const pages = [];
  const head = () => {
    page = pdf.addPage([W, H]); pages.push(page); y = H - M;
    COMPANY.forEach((t, i)=>page.drawText(t, {x:M, y:y - i*12, size:9.5, font: i ? R : B, color:black}));
    const d = new Date().toLocaleDateString('en-US',{month:'2-digit',day:'2-digit',year:'numeric'});
    page.drawText(d, {x:W-M-R.widthOfTextAtSize(d, 9.5), y, size:9.5, font:R});
    page.drawText(title, {x:W-M-B.widthOfTextAtSize(title, 10.5), y:y-13, size:10.5, font:B});
    if(sub) wrap(sub, R, 8.5, 250).forEach((t, i)=>page.drawText(t, {x:W-M-R.widthOfTextAtSize(t, 8.5), y:y-26-i*10, size:8.5, font:R, color:grey}));
    y -= 50; page.drawText('Job: ' + job, {x:M, y, size:10, font:B}); y -= 22;
    let x = M; cols.forEach(c=>{ page.drawText(c.h, {x: c.right ? x + c.w - B.widthOfTextAtSize(c.h, 9) : x, y, size:9, font:B}); x += c.w; });
    y -= 5; page.drawLine({start:{x:M, y}, end:{x:W-M, y}, thickness:.8, color:black}); y -= 13;
  };
  head();
  for(const r of rows){
    if(r.sec){
      if(y < 90) head();
      y -= 4; page.drawText(r.sec, {x:M + (cols[0].w), y, size:9, font:B}); y -= 15; continue;
    }
    const cellLines = cols.map(c=>c.wrap ? wrap(r[c.k], R, 9, c.w - 10) : [String(r[c.k]??'')]);
    const h = Math.max(...cellLines.map(l=>l.length)) * 11;
    if(y - h < 60) head();
    let x = M;
    cols.forEach((c, i)=>{ cellLines[i].forEach((t, k)=>page.drawText(t, {x: c.right ? x + c.w - R.widthOfTextAtSize(t, 9) : x, y: y - k*11, size:9, font:R})); x += c.w; });
    y -= h + 2; page.drawLine({start:{x:M, y:y+6}, end:{x:W-M, y:y+6}, thickness:.3, color:line}); y -= 4;
  }
  if(notes && notes.length){
    if(y < 120) head();
    y -= 10; page.drawText(notes[0], {x:M, y, size:9.5, font:B}); y -= 14;
    for(const t of notes.slice(1)){ for(const l of wrap(t, R, 9, W-2*M-12)){ if(y < 60){ head(); } page.drawText(l, {x:M+8, y, size:9, font:R}); y -= 11; } y -= 2; }
  }
  pages.forEach((p, i)=>{ const t = `Page ${i+1} of ${pages.length}`; p.drawText(t, {x:W-M-R.widthOfTextAtSize(t, 8.5), y:34, size:8.5, font:R, color:grey}); });
  return new Blob([await pdf.save()], {type:'application/pdf'});
}
const safe = s => String(s||'').replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,' ').trim();
function download(blob, name){ const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u), 4000); }
async function keepPdf(j, blob, name){
  download(blob, name);
  let where = 'Downloaded';
  const home = parentOf(j) || j;
  if(typeof FileLayer!=='undefined' && FileLayer.connected && home.folder && home.folder.status==='created'){
    try{ await FileLayer.writeFile([FileLayer.folderName(home), '04 Material Quotes & POs', name], blob); where += `, saved to ${FileLayer.folderName(home)}\\04 Material Quotes & POs`; }catch(_){}
  }
  if(JobDocs.avail() && Cloud.canEdit()){
    try{ const old = (j.docFiles||[]).filter(e=>e.from==='generated' && e.name===name);
      await JobDocs.upload(j, new File([blob], name, {type:'application/pdf'}), 'file', 'generated');
      for(const e of old){ try{ await QuotePdfs.remove(e); j.docFiles = j.docFiles.filter(x=>x!==e); }catch(_){} }
      where += ' and added to Files'; }
    catch(e){ where += ` (not added to Files: ${JobDocs.why(e)})`; }
  }
  return where;
}

/* ============ the card ============ */
const TABS = [['ml','Material list'],['qc','Quotes'],['oi','Open items'],['sb','Submittals'],['sp','Spec']];
function counts(j){
  return {ml: items(j).length, qc:(j.qcomp||[]).length, oi:(j.openItems||[]).filter(x=>!x.done).length, sb:(j.submittals||[]).length, sp:(j.specs||[]).length};
}
function card(j){
  if(BF.jobId!==j.id){ BF.jobId = j.id; BF.ui = {}; }
  const n = counts(j);
  return `<div class="card bfcard" data-cz="tools" id="bfCard"><h4>Buyout &amp; field</h4>
    <div class="seg bfseg" role="tablist" aria-label="Buyout and field tools">${TABS.map(([k,l])=>`<button type="button" role="tab" aria-selected="${BF.tab===k}" class="${BF.tab===k?'on':''}" data-bft="${k}">${l}<span class="n">${n[k]||''}</span></button>`).join('')}</div>
    <div class="bfbody" id="bfBody">${body(j)}</div></div>`;
}
function body(j){
  try{ return BF.tab==='ml' ? mlView(j) : BF.tab==='qc' ? qcView(j) : BF.tab==='oi' ? oiView(j) : BF.tab==='sb' ? sbView(j) : spView(j); }
  catch(e){ console.error(e); return `<div class="note">Could not show this: ${esc(e.message)}</div>`; }
}
function redraw(j){
  const c = $1('#bfCard'); if(!c){ return; }
  const n = counts(j);
  c.querySelectorAll('[data-bft]').forEach(b=>{ const on = b.dataset.bft===BF.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.querySelector('.n').textContent = n[b.dataset.bft]||''; });
  $1('#bfBody').innerHTML = body(j); wire(j);
}
function save(j){ Store.save(); if(typeof render==='function') render(); }

/* ----- 1 Material list ----- */
function covered(j){
  const subs = (j.submittals||[]).filter(s=>/^Approved/.test(s.status||''));
  if(!subs.length) return null;
  const keys = subs.flatMap(s=>String(s.covers||'').split(/[,;\n]/)).map(k=>norm(k).replace(/[^A-Z0-9 ]/g,'').trim()).filter(k=>k.length>=2);
  return it => { const d = norm(it.desc).replace(/[^A-Z0-9 ]/g,''); return keys.some(k=>d.includes(k)); };
}
/* Return / Order / On site: every row has g ('return' | 'order' | 'onsite'); rows saved before this have no g and are Order. */
const MLG = [
  {k:'return', t:'Return', s:'goes back to the supplier'},
  {k:'order',  t:'Order',  s:'still to buy'},
  {k:'onsite', t:'On site', s:'everything shipped, returns included'}];
const gOf = r => r.g==='return' || r.g==='onsite' ? r.g : 'order';
const ordL = j => (j.mlist||[]).filter(r=>gOf(r)==='order');
/* v1.15: a foreman ticks an On site line when it arrives (r.rcv = {at, by}). When a list is read in again, a line that is the
   same (description and unit) keeps its tick. */
const rcvKey = r => String(r.desc||'').trim().toUpperCase() + '|' + String(r.unit||'').trim().toUpperCase();
function carryRcv(prev, next){
  const m = new Map(); (prev||[]).forEach(r=>{ if(r.rcv && r.t!=='sec' && gOf(r)==='onsite') m.set(rcvKey(r), r.rcv); });
  if(m.size) next.forEach(r=>{ if(!r.rcv && r.t!=='sec' && gOf(r)==='onsite' && m.has(rcvKey(r))) r.rcv = m.get(rcvKey(r)); });
  return next;
}
const rcvNote = r => r.rcv ? `<span class="bfgot">On the job ${fdate(String(r.rcv.at||'').slice(0,10))}${r.rcv.by?' · '+esc(who(r.rcv.by)):''}</span>` : '';
const mlShut = () => { try{ return new Set(JSON.parse(localStorage.getItem('bf.mlShut.v1')||'[]')); }catch(_){ return new Set(); } };
const mlShutSave = S => { try{ localStorage.setItem('bf.mlShut.v1', JSON.stringify([...S])); }catch(_){} };
function mlView(j){
  const ed = canEdit(), L = j.mlist||[], revs = j.mrevs||[], cov = covered(j);
  const pending = diffLists(revs.length ? revs[revs.length-1].items : [], ordL(j));
  const nextLbl = revs.length ? 'Rev ' + revs.length : 'first RFQ';
  const LF = listFiles(j), newest = LF[0], from = j.mlistFrom, olds = j.mlistOld||[];
  const waiting = newest && (!from || from.id!==newest.id) && !olds.some(o=>o.fromId===newest.id) ? newest : null;
  const loadBar = waiting ? `<div class="bfpanel bfload"><div class="bfph"><b>New material list in Files</b><span class="note">${esc(waiting.name)} · added ${fdate(String(waiting.at).slice(0,10))}${waiting.by?' by '+esc(who(waiting.by)):''}</span></div>
      ${ed ? `<div class="bfrow2"><button type="button" class="btn sm primary qedit" data-mlload="${esc(waiting.id)}">Load into Material list</button><span class="note">${L.length ? 'Replaces the list below. The old one is kept under Earlier lists.' : 'Fills the list below.'}</span></div>` : '<div class="note">An estimator or manager can load it into this list.</div>'}</div>` : '';
  const fromNote = from ? `<div class="bffoot">Loaded from ${esc(from.name)} on ${fdate(String(from.at).slice(0,10))}${from.by?' by '+esc(who(from.by)):''}.</div>` : '';
  const oldH = olds.length ? `<details class="bfrevs"><summary>Earlier lists (${olds.length})</summary>${olds.slice().reverse().map(o=>`<div class="bfrev"><b>${o.items.filter(x=>x.t!=='sec').length} lines</b><span>${fdate(String(o.at).slice(0,10))} · ${esc(who(o.by))} · ${esc(o.why||'')}</span>${o.changes&&o.changes.length?`<ul>${o.changes.slice(0,12).map(c=>`<li class="k-${c.k}">${esc(c.t)}</li>`).join('')}${(o.nch||o.changes.length)>12?`<li>…and ${(o.nch||o.changes.length)-12} more</li>`:''}</ul>`:''}${ed?`<button type="button" class="btn sm qedit" data-mlback="${o.id}">Put back</button>`:'<span></span>'}</div>`).join('')}</details>` : '';
  const rowsOf = g => { let no = 0; return L.filter(r=>gOf(r)===g).map((r, i)=> r.t==='sec'
    ? `<div class="bfr sec" data-row="${r.id}"><span class="no"></span><input class="bfin secin" data-f="desc" value="${esc(r.desc)}" ${ed?'':'disabled'} aria-label="Section name"><span></span><span></span>${ed?`<button type="button" class="bfx qedit" data-del="${r.id}" aria-label="Delete section">✕</button>`:'<span></span>'}</div>`
    : `<div class="bfr ${cov && !cov(r) ? 'nosub' : ''}" data-row="${r.id}"><span class="no">${++no}</span>
        <span class="dcell"><input class="bfin" data-f="desc" value="${esc(r.desc)}" ${ed?'':'disabled'} aria-label="Description">${cov && !cov(r) ? '<span class="bfwarn" title="No approved submittal covers this item">Not in an approved submittal</span>' : ''}${g==='onsite' ? rcvNote(r) : ''}</span>
        <input class="bfin unit" data-f="unit" value="${esc(r.unit||'')}" ${ed?'':'disabled'} aria-label="Unit">
        <input class="bfin qty" data-f="qty" inputmode="decimal" value="${esc(r.qty??'')}" ${ed?'':'disabled'} aria-label="Quantity">
        ${ed?`<button type="button" class="bfx qedit" data-del="${r.id}" aria-label="Delete line">✕</button>`:'<span></span>'}</div>`).join(''); };
  const shut = mlShut();
  const grpH = G => { const rs = L.filter(r=>gOf(r)===G.k), n = rs.filter(r=>r.t!=='sec').length;
    return `<details class="mlg g-${G.k}" data-mlg="${G.k}" ${shut.has(G.k)?'':'open'}><summary><span class="gt"><b>${G.t}</b><span class="gs">${G.s}</span></span><span class="gn">${n} line${n===1?'':'s'}</span></summary>
      <div class="mlgb">
        <div class="mlgbar">${ed?`<button type="button" class="btn sm qedit" data-addline="${G.k}">+ Line</button><button type="button" class="btn sm qedit" data-addsec="${G.k}">+ Section</button><button type="button" class="btn sm qedit" data-impg="${G.k}">Paste / read a list</button>`:''}
          ${n ? (G.k==='order' ? (ed?`<button type="button" class="btn sm primary qedit" id="bfRfq">Make ${nextLbl} PDF</button>`:'') : `<button type="button" class="btn sm" data-glpdf="${G.k}">PDF</button>`) : ''}</div>
        ${rs.length ? `<div class="bftable ml"><div class="bfr hd"><span class="no">#</span><span>Description</span><span>Unit</span><span class="r">Qty</span><span></span></div>${rowsOf(G.k)}</div>` : `<div class="bfempty sm">Nothing in ${G.t.toLowerCase()} yet.</div>`}
      </div></details>`; };
  /* v1.15: material a foreman added from the foreman login (j.fieldBuys). The office reads it here and can clear a line. */
  const FB = j.fieldBuys||[];
  const buysH = FB.length ? `<details class="mlg g-crew" open><summary><span class="gt"><b>Picked up by the crew</b><span class="gs">added by foremen, not on the lists above</span></span><span class="gn">${FB.length} line${FB.length===1?'':'s'}</span></summary>
      <div class="mlgb"><div class="bftable ml fbt"><div class="bfr hd"><span class="no">#</span><span>Description</span><span>Unit</span><span class="r">Qty</span><span></span></div>
      ${FB.map((b, i)=>`<div class="bfr"><span class="no">${i+1}</span><span class="dcell"><span class="fbd">${esc(b.desc)}</span><span class="bfgot">${fdate(String(b.at||'').slice(0,10))}${b.by?' · '+esc(who(b.by)):''}${b.from?' · from '+esc(b.from):''}</span></span><span class="fbc">${esc(b.unit||'')}</span><span class="fbc r">${esc(b.qty??'')}</span>${ed?`<button type="button" class="bfx qedit" data-fbdel="${esc(b.id)}" aria-label="Delete line">✕</button>`:'<span></span>'}</div>`).join('')}</div></div></details>` : '';
  const qOpts = (j.qcomp||[]).map((Q,i)=>`<option value="q${i}">Lines of ${esc(Q.sup||'quote '+(i+1))}</option>`).join('');
  const pdfOpts = pdfFiles(j).map(e=>`<option value="f:${esc(e.id)}">${esc(e.name)}</option>`).join('');
  const imp = BF.ui.mlImport ? `<div class="bfpanel">
      <div class="bfph"><b>Add lines to ${(MLG.find(x=>x.k===(BF.ui.mlGrp||'order'))||MLG[1]).t}</b><span class="note">Paste rows (Description, Unit, Qty), or read an RFQ / material list PDF, or start from a quote's lines.</span></div>
      <textarea id="bfPaste" rows="6" placeholder="2-1/2 STD A53B BLACK STEEL PIPE, PLAIN END    ft    268&#10;GRUVLOK 7050 2-1/2 GROOVED 90 ELBOW    ea    32&#10;(a line with no qty becomes a section heading)"></textarea>
      <div class="bfrow2"><button type="button" class="btn sm primary" id="bfPasteGo">Add pasted lines</button>
        <span class="or">or</span><select id="bfFrom" aria-label="Read lines from"><option value="">Read from a file or quote…</option>${pdfOpts?`<optgroup label="PDFs in Files">${pdfOpts}</optgroup>`:''}${qOpts?`<optgroup label="Quotes already read">${qOpts}</optgroup>`:''}</select>
        <label class="btn sm">⬆ PDF from this device<input type="file" accept="application/pdf,.pdf" id="bfListPdf" hidden></label>
        <span class="sp"></span><button type="button" class="btn sm ghost" id="bfImpX">Close</button></div>
      <div class="note" id="bfImpMsg"></div></div>` : '';
  return `<div class="bftool">
    <div class="bfbar"><div class="bfstat"><b>${items(j).length}</b> line${items(j).length===1?'':'s'}${revs.length?` · last RFQ <b>${revs.length>1?'Rev '+(revs.length-1):'original'}</b> ${fdate(String(revs[revs.length-1].at).slice(0,10))}`:''}${pending.length && revs.length ? ` · <span class="hot">${pending.length} change${pending.length>1?'s':''} since</span>`:''}</div>
      <div class="btns"><button type="button" class="btn sm ghost" id="mlAll" data-mlall="${shut.size>=MLG.length?'open':'shut'}">${shut.size>=MLG.length?'Expand all':'Collapse all'}</button></div></div>
    ${loadBar}
    ${imp}
    <div class="mlgs">${MLG.map(grpH).join('')}${buysH}</div>
    ${L.length ? '' : `<div class="bfempty">No material list yet. ${ed?'Press <b>Paste / read a list</b> under Order, or add lines one at a time.':''}</div>`}
    ${BF.ui.rfqPrev ? rfqPreview(j) : ''}
    ${revs.length ? `<details class="bfrevs"><summary>RFQ revisions (${revs.length})</summary>${revs.slice().reverse().map(r=>`<div class="bfrev"><b>${r.no?'Rev '+r.no:'Original'}</b><span>${fdate(String(r.at).slice(0,10))} · ${esc(who(r.by))} · ${r.items.filter(x=>x.t!=='sec').length} lines</span>${r.changes&&r.changes.length?`<ul>${r.changes.slice(0,12).map(c=>`<li class="k-${c.k}">${esc(c.t)}</li>`).join('')}${r.changes.length>12?`<li>…and ${r.changes.length-12} more</li>`:''}</ul>`:''}<button type="button" class="btn sm" data-revpdf="${r.no}">PDF</button></div>`).join('')}</details>` : ''}
    ${oldH}
    ${fromNote}
    <div class="bffoot">RFQ PDFs show Item, Description, Unit and Qty only: no supplier names, part numbers or notes.</div></div>`;
}
function rfqPreview(j){
  const revs = j.mrevs||[], ch = diffLists(revs.length ? revs[revs.length-1].items : [], ordL(j));
  return `<div class="bfpanel"><div class="bfph"><b>Make ${revs.length?'Rev '+revs.length:'the first RFQ'}</b><span class="note">${revs.length ? (ch.length ? `${ch.length} change${ch.length>1?'s':''} since the last RFQ. They print at the end as "What changed".` : 'Nothing changed since the last RFQ.') : 'This becomes the original RFQ. Later ones are numbered Rev 1, Rev 2…'}</span></div>
    ${ch.length && revs.length ? `<ul class="bfch">${ch.map(c=>`<li class="k-${c.k}">${esc(c.t)}</li>`).join('')}</ul>` : ''}
    <div class="bfrow2"><button type="button" class="btn sm primary" id="bfRfqGo">Make PDF &amp; save revision</button><button type="button" class="btn sm ghost" id="bfRfqX">Cancel</button></div></div>`;
}
async function rfqPdf(j, rev){
  const rows = []; let no = 0;
  rev.items.forEach(r=>{ if(r.t==='sec') rows.push({sec:r.desc.toUpperCase()}); else rows.push({no:++no, desc:r.desc.toUpperCase(), unit:r.unit||'', qty:fq(r.qty)}); });
  const notes = rev.no && rev.changes && rev.changes.length ? [`WHAT CHANGED SINCE ${rev.no>1?'REV '+(rev.no-1):'THE ORIGINAL'}`, ...rev.changes.map(c=>c.t.toUpperCase())] : null;
  const blob = await makeTablePdf({title:'MATERIAL LIST - REQUEST FOR QUOTE', sub: rev.no ? 'REV ' + rev.no : '', job:String(j.name||'').toUpperCase(),
    cols:[{h:'Item', k:'no', w:40},{h:'Description', k:'desc', w:380, wrap:true},{h:'Unit', k:'unit', w:40},{h:'Qty', k:'qty', w:44, right:true}], rows, notes});
  const name = safe(`${jid(j) ? jid(j)+' ' : ''}${j.name} Material List RFQ${rev.no ? ' Rev '+rev.no : ''}`) + '.pdf';
  return {blob, name};
}

async function grpPdf(j, G){
  const rows = []; let no = 0;
  (j.mlist||[]).filter(r=>gOf(r)===G.k).forEach(r=>{ if(r.t==='sec') rows.push({sec:r.desc.toUpperCase()}); else rows.push({no:++no, desc:r.desc.toUpperCase(), unit:r.unit||'', qty:fq(r.qty)}); });
  const blob = await makeTablePdf({title:'MATERIAL LIST - ' + G.t.toUpperCase(), sub:'', job:String(j.name||'').toUpperCase(),
    cols:[{h:'Item', k:'no', w:40},{h:'Description', k:'desc', w:380, wrap:true},{h:'Unit', k:'unit', w:40},{h:'Qty', k:'qty', w:44, right:true}], rows, notes:null});
  return {blob, name: safe(`${jid(j) ? jid(j)+' ' : ''}${j.name} Material List ${G.t}`) + '.pdf'};
}

/* ----- 2 Quotes ----- */
function pdfFiles(j){
  const q = (j.quotePdfs||[]).map(e=>Object.assign({}, e, {_k:'q'}));
  const d = (typeof docsOf==='function' ? docsOf(j) : []).filter(e=>/\.pdf$/i.test(e.name)).map(e=>Object.assign({}, e, {_k:'d'}));
  return q.concat(d);
}
function findFile(j, id){ return (j.quotePdfs||[]).find(e=>e.id===id) || (j.docFiles||[]).find(e=>e.id===id); }
/* v0.99 Load a material list file. A list worked up outside the app comes in as an Excel file in Files
   (columns Section, Qty, Unit, Size, Description; named "... Material List ... rows.xlsx"). The Claude login
   can add the file but can't change a job, so an estimator or manager presses "Load into Material list".
   The list it replaces is kept in j.mlistOld (last 5) with what changed, and can be put back. */
const isListFile = e => JobDocs.ext(e.name)==='xlsx' && e.kind!=='recap' && /material[\s_-]*list|\brows\b/i.test(e.name);
const listFiles = j => (typeof docsOf==='function' ? docsOf(j) : []).filter(isListFile).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
function rowsToList(rows){
  // rows = arrays of cell text; the first row holding Qty + Description is the heading row
  const hi = rows.findIndex(r=>r && r.some(c=>/^(qty|quantity)$/i.test(String(c||'').trim())) && r.some(c=>/^desc/i.test(String(c||'').trim())));
  if(hi<0) throw new Error('no heading row with Qty and Description columns');
  const col = re => rows[hi].findIndex(c=>re.test(String(c||'').trim()));
  const cS = col(/^section$/i), cQ = col(/^(qty|quantity)$/i), cU = col(/^(unit|um|uom)$/i), cZ = col(/^size$/i), cD = col(/^desc/i), cL = col(/^(list|group)$/i);
  const out = []; let sec = null, lastG = null;
  for(const r of rows.slice(hi+1)){
    if(!r) continue;
    const g = i => i<0 || r[i]==null ? '' : String(r[i]).replace(/\s+/g,' ').trim();
    const desc = [g(cZ), g(cD)].filter(Boolean).join(' '), sN = g(cS);
    if(!desc && !sN) continue;
    const gl = g(cL).toLowerCase().replace(/[^a-z]/g,''), grp = gl.startsWith('ret') ? 'return' : gl.startsWith('on') ? 'onsite' : 'order';
    if(sN && (sN!==sec || grp!==lastG)){ sec = sN; out.push({id:uid(), t:'sec', desc:sN.toUpperCase(), g:grp}); }
    lastG = grp;
    if(!desc) continue;
    out.push({id:uid(), t:'item', desc, unit:(g(cU)||'ea').toLowerCase().replace(/^each$/,'ea'), qty:n2(g(cQ)), g:grp});
  }
  if(cL<0) out.hasList = false; else out.hasList = true;
  return out;
}
async function readListFile(e){
  const ents = Zip.read(await fileBytes(e)), {map} = await XL.sheets(ents), first = Object.values(map).find(Boolean);
  if(!first) throw new Error('the workbook has no sheet');
  const sstE = ents.find(x=>x.name==='xl/sharedStrings.xml'), sst = XLCalc.sst(sstE ? await Zip.text(sstE) : '');
  const rows = [];
  for(const c of XLCalc.cells(await Zip.text(first), sst).values()){ if(c.v==null || typeof c.v==='object') continue; (rows[c.row] = rows[c.row]||[])[c.col-1] = c.v; }
  return rowsToList(rows.filter(Boolean));
}
/* Our own list PDFs (Line / Qty / Unit / Size / Description, title "MATERIAL LIST - RETURN | ORDER | ON SITE"):
   read by column position, so a size that wraps between two description lines still lands on its line. */
async function pdfListRead(u8){
  const lib = await LetterView.lib(), doc = await lib.getDocument({data:u8.slice()}).promise;
  let grp = null, X = null, stop = false, sawHead = false; const out = [];
  try{
    for(let pn=1; pn<=Math.min(doc.numPages, 80) && !stop; pn++){
      const tc = await (await doc.getPage(pn)).getTextContent();
      const T = tc.items.filter(it=>'str' in it && it.str.trim()).map(it=>({x:it.transform[4], y:it.transform[5], s:it.str.replace(/\s+/g,' ').trim()})).sort((a,b)=>b.y-a.y || a.x-b.x);
      T.forEach(t=>{ const m = /MATERIAL LIST\s*-\s*(RETURN|ORDER|ON[\s-]*SITE)/i.exec(t.s); if(m && !grp) grp = /^ret/i.test(m[1]) ? 'return' : /^on/i.test(m[1]) ? 'onsite' : 'order'; });
      let top = Infinity;   // y of this page's heading row, if it has one
      for(const t of T){ if(/^line$/i.test(t.s)){ const row = T.filter(u=>Math.abs(u.y-t.y)<=2.5), f = w=>row.find(u=>w.test(u.s));
        if(f(/^qty$/i) && f(/^unit$/i) && f(/^size$/i) && f(/^desc/i)){ X = {line:t.x, qty:f(/^qty$/i).x, unit:f(/^unit$/i).x, size:f(/^size$/i).x, desc:f(/^desc/i).x}; top = t.y; sawHead = true; break; } } }
      if(!X) continue;
      const b = [(X.line+X.qty)/2, (X.qty+X.unit)/2, (X.unit+X.size)/2, (X.size+X.desc)/2];
      const V = T.filter(t=>!(t.y>=top || t.y<45 || /^page\s*\d+/i.test(t.s)));
      const cut = V.findIndex(t=>/^what changed/i.test(t.s)); if(cut>=0){ V.length = cut; stop = true; }
      // a line starts at its Line-column text; the other columns hang under it until the next start (first text line may sit a hair above)
      const starts = [];
      V.forEach(t=>{ if(t.x >= b[0]) return;
        if(/^\d{1,4}$/.test(t.s)){ const rec = {qty:'', unit:'', size:[], desc:[]}; starts.push({y:t.y, rec}); out.push(rec); }
        else { starts.push({y:t.y, rec:null}); if(t.s.toUpperCase().replace(/[^A-Z]/g,'') !== (grp==='onsite' ? 'ONSITE' : String(grp||'').toUpperCase())) out.push({sec:t.s.toUpperCase()}); } });
      starts.sort((a,c)=>c.y-a.y);
      V.filter(t=>t.x >= b[0]).sort((a,c)=>c.y-a.y || a.x-c.x).forEach(t=>{
        let st = null; for(const s0 of starts){ if(s0.y >= t.y - 4) st = s0; else break; }
        const cur = st && st.rec; if(!cur) return;
        if(t.x < b[1]) cur.qty += t.s; else if(t.x < b[2]) cur.unit += t.s; else if(t.x < b[3]) cur.size.push(t.s); else cur.desc.push(t.s); });
    }
  } finally { doc.destroy(); }
  if(!sawHead) return null;
  const L = out.map(r=> r.sec!=null ? {id:uid(), t:'sec', desc:r.sec, g:grp||undefined}
    : {id:uid(), t:'item', desc:[r.size.join(' '), r.desc.join(' ')].filter(Boolean).join(' ').replace(/\s+/g,' ').trim(), unit:(r.unit||'ea').toLowerCase().replace(/^each$/,'ea'), qty:n2(r.qty), g:grp||undefined})
    .filter(r=>r.t==='sec' || (r.desc && r.qty>0));
  L.grp = grp; return L;
}
function stashList(j, why){
  const L = j.mlist||[]; if(!L.length) return null;
  const o = {id:uid(), at:nowIso(), by:me(), why, items:structuredClone(L)};
  (j.mlistOld = j.mlistOld||[]).push(o); if(j.mlistOld.length>5) j.mlistOld.splice(0, j.mlistOld.length-5);
  return o;
}
async function loadListFile(j, e){
  if(!canEdit()){ toast('Your login can look at this job but not change its material list.'); return; }
  if(BF.loading) return; BF.loading = true;
  try{
    let L; try{ L = await readListFile(e); }catch(err){ toast('Could not read ' + e.name + ': ' + (err.message||err)); return; }
    const keepOther = !L.hasList, kept0 = keepOther ? (j.mlist||[]).filter(r=>gOf(r)!=='order') : [];
    const n = L.filter(r=>r.t==='item').length, ns = L.filter(r=>r.t==='sec').length, had = keepOther ? ordL(j).filter(r=>r.t==='item').length : items(j).length;
    if(!n){ toast(e.name + ' has no lines with a quantity and a description.'); return; }
    const ch = diffLists(keepOther ? ordL(j) : (j.mlist||[]), L);
    if(!await askSure('Load this material list?', `${e.name} has ${n} line${n>1?'s':''}${ns?` in ${ns} section${ns>1?'s':''}`:''}. ` + (had
      ? `It replaces the ${had} line${had>1?'s':''} ${keepOther?'under Order':'in the Material list'} now${keepOther&&kept0.length?' (Return and On site stay as they are)':''}. The list it replaces is kept under "Earlier lists" on the Material list tab, where you can put it back.`
      : 'The Material list is empty now, so nothing is replaced.'), 'Load list')) return;
    const prev = j.mlist||[], prevFrom = j.mlistFrom, kept = stashList(j, 'Replaced by ' + e.name);
    if(kept) kept.changes = ch.slice(0, 80), kept.nch = ch.length;
    j.mlist = carryRcv(prev, kept0.concat(L)); j.mlistFrom = {id:e.id, name:e.name, at:nowIso(), by:me()};
    BF.tab = 'ml'; BF.ui.mlImport = false; save(j); redraw(j);
    undo(`Loaded ${n} lines from ${e.name}`, ()=>{ j.mlist = prev; j.mlistFrom = prevFrom; if(kept) j.mlistOld = (j.mlistOld||[]).filter(x=>x!==kept); if(!j.mlistFrom) delete j.mlistFrom; save(j); redraw(j); });
  } finally { BF.loading = false; }
}
BF.isListFile = isListFile; BF.rowsToList = rowsToList; BF.pdfListRead = pdfListRead;
/* the same button on the file's row in the Files card */
document.addEventListener('click', ev=>{
  const b = ev.target.closest && ev.target.closest('[data-mlload]'); if(!b) return;
  const j = Store.jobs.find(x=>x.id===openId); if(!j) return;
  const e = listFiles(j).find(x=>x.id===b.dataset.mlload); if(e) loadListFile(j, e);
});
function qcView(j){
  const ed = canEdit(), Qs = j.qcomp||[];
  const used = new Set(Qs.map(Q=>Q.file));
  const opts = (j.quotePdfs||[]).filter(e=>!used.has(e.id)).map(e=>`<option value="${esc(e.id)}">${esc(e.name)}${e.supplier?' · '+esc(e.supplier):''}</option>`).join('');
  const add = ed ? `<div class="bfadd qedit"><select id="bfQPick" aria-label="Quote PDF to read"><option value="">Read a quote PDF from Files…</option>${opts}</select>
      <label class="btn sm">⬆ Quote PDF<input type="file" accept="application/pdf,.pdf" id="bfQFile" hidden></label>
      <button type="button" class="btn sm ghost" id="bfQPasteBtn">Paste quote text</button><span class="note" id="bfQMsg"></span></div>
      ${BF.ui.qPaste ? `<div class="bfpanel"><input id="bfQSup" placeholder="Supplier name"><textarea id="bfQText" rows="6" placeholder="Paste the quote's lines (each line with qty, unit price and extended price)"></textarea><div class="bfrow2"><button type="button" class="btn sm primary" id="bfQPasteGo">Read lines</button><button type="button" class="btn sm ghost" id="bfQPasteX">Cancel</button></div></div>` : ''}` : '';
  if(!Qs.length) return `<div class="bftool">${add}<div class="bfempty">Read two or more supplier quotes and they line up against your material list: missing, short, over and odd-priced lines are flagged, and the best price per line is marked.${items(j).length?'':' Add your material list first (Material list tab), or the quote lines are only listed.'}</div></div>`;
  const C = compare(j), only = BF.ui.problems;
  const sumH = Qs.map((Q, qi)=>{ const s = C.sums[qi];
    const chip = (k, n, l) => n ? `<span class="bfc k-${k}">${n} ${l}</span>` : '';
    return `<div class="bfsup"><div class="t"><input class="bfin sup" data-qsup="${qi}" value="${esc(Q.sup||'')}" placeholder="Supplier" ${ed?'':'disabled'} aria-label="Supplier name"><span class="ref">${esc(Q.ref||'')}</span></div>
      <div class="amt">${money(s.total, 2)}</div>
      <div class="chips">${chip('miss', s.miss, 'missing')}${chip('short', s.short, 'short')}${chip('over', s.over, 'over')}${chip('odd', s.odd, 'odd price')}${chip('prod', s.prod, 'product?')}${chip('extra', s.extra, 'not on list')}${!s.miss&&!s.short&&!s.over&&!s.odd&&!s.prod&&!s.extra?'<span class="bfc k-ok">Matches the list</span>':''}</div>
      <div class="btns">${ed && items(j).length ? `<button type="button" class="btn sm qedit" data-cr="${qi}">Change request</button>` : ''}<button type="button" class="btn sm ghost" data-qlines="${qi}" aria-expanded="${BF.ui.lines===qi}">${Q.lines.length} lines</button>${ed?`<button type="button" class="bfx qedit" data-qdel="${qi}" aria-label="Remove this quote from the compare">✕</button>`:''}</div></div>`; }).join('');
  const cols = `minmax(200px,2.2fr) repeat(${Qs.length}, minmax(140px,1fr))`;
  let rowsH = '', curSec = null;
  const secOf = new Map(); (j.mlist||[]).forEach(r=>{ if(r.t==='sec') curSec = r.desc; else secOf.set(r.id, curSec); }); curSec = null;
  C.rows.forEach(({it, cs})=>{
    const bad = cs.some(c=>c.flags.length);
    if(only && !bad) return;
    const s = secOf.get(it.id); if(s && s!==curSec){ curSec = s; rowsH += `<div class="bfq sec"><span>${esc(s)}</span></div>`; }
    rowsH += `<div class="bfq"><div class="it"><b>${esc(it.desc)}</b><span>${fq(it.qty)} ${esc(it.unit||'')}</span></div>${cs.map((c, qi)=>`<div class="qc ${c.best?'best':''}"><span class="lbl">${esc(Qs[qi].sup||'Quote '+(qi+1))}</span>${c.lines.length ? `<span class="v">${fq(c.qty)} @ ${money(c.unitP, 2)}</span><span class="x">${money(c.ext, 2)}</span>` : '<span class="v none">—</span>'}${c.best?'<span class="bfc k-best">Best</span>':''}${c.flags.map(([k,t])=>`<span class="bfc k-${k}" ${k==='prod'?`title="${esc(c.lines.map(l=>l.d).join(' / '))}"`:''}>${esc(t)}</span>`).join('')}</div>`).join('')}</div>`;
  });
  const lines = BF.ui.lines!=null && Qs[BF.ui.lines] ? linesView(j, BF.ui.lines, C) : '';
  const cr = BF.ui.cr!=null && Qs[BF.ui.cr] ? crView(j, BF.ui.cr) : '';
  const extrasH = C.extras.map((E, qi)=>E.length ? `<div class="bfext"><b>${esc(Qs[qi].sup||'Quote '+(qi+1))}: not on your list</b>${E.slice(0,8).map(l=>`<span>${esc(l.d)} · ${fq(l.q)} ${esc(l.u)} · ${money(l.x,2)}</span>`).join('')}${E.length>8?`<span>…and ${E.length-8} more (see its lines)</span>`:''}</div>` : '').join('');
  return `<div class="bftool">${add}
    <div class="bfsups">${sumH}</div>
    ${Qs.length>1 && items(j).length ? `<div class="bfmix">Best price per line adds up to <b>${money(C.mix, 2)}</b>${C.mixMissing?` <span class="note">(${C.mixMissing} line${C.mixMissing>1?'s':''} nobody priced)</span>`:''}</div>` : ''}
    ${cr}${lines}
    ${items(j).length ? `<div class="bfbar"><div class="bfstat">Your list vs ${Qs.length} quote${Qs.length>1?'s':''}</div><div class="btns"><button type="button" class="btn sm ${only?'primary':''}" id="bfProb" aria-pressed="${!!only}">Problems only</button></div></div>
    <div class="bfqt" style="--cols:${cols}">${rowsH ? `<div class="bfq hd"><span>Your list</span>${Qs.map((Q,qi)=>`<span>${esc(Q.sup||'Quote '+(qi+1))}</span>`).join('')}</div>` + rowsH : ''}${rowsH ? '' : '<div class="bfempty">No problems: every quote matches your list.</div>'}</div>${extrasH}` : ''}
    <div class="bffoot">Matching reads sizes, product words and model numbers. Wrong match? Open a quote's lines and pick the right list item.</div></div>`;
}
function linesView(j, qi, C){
  const Q = j.qcomp[qi], ed = canEdit(), L = items(j), map = C.maps[qi];
  const opt = (ln) => { const r = map.get(ln.id), cur = ln.m || '';
    return `<select class="bfin" data-qmap="${ln.id}" ${ed?'':'disabled'} aria-label="Matches list item"><option value="" ${!cur?'selected':''}>Auto: ${r && r.item ? esc(r.item.desc.slice(0,48)) : 'not on list'}</option><option value="x" ${cur==='x'?'selected':''}>Not on our list</option>${L.map(it=>`<option value="${it.id}" ${cur===it.id?'selected':''}>${esc(it.desc.slice(0,70))}</option>`).join('')}</select>`; };
  return `<div class="bfpanel"><div class="bfph"><b>${esc(Q.sup||'Quote')} lines</b><span class="note">${esc(Q.name||'')} · read ${fdate(String(Q.at).slice(0,10))}. Fix a qty or price if it was read wrong.</span><button type="button" class="btn sm ghost" data-qlines="${qi}">Close</button></div>
    <div class="bftable ql">${Q.lines.map(ln=>`<div class="bfr" data-ql="${ln.id}"><span class="dcell"><input class="bfin" data-lf="d" value="${esc(ln.d)}" ${ed?'':'disabled'} aria-label="Quote description">${opt(ln)}</span>
      <input class="bfin qty" data-lf="q" inputmode="decimal" value="${esc(ln.q)}" ${ed?'':'disabled'} aria-label="Qty"><input class="bfin unit" data-lf="u" value="${esc(ln.u||'')}" ${ed?'':'disabled'} aria-label="Unit">
      <input class="bfin qty" data-lf="p" inputmode="decimal" value="${esc(ln.p)}" ${ed?'':'disabled'} aria-label="Unit price"><span class="x">${money(ln.x,2)}</span>${ed?`<button type="button" class="bfx qedit" data-qldel="${ln.id}" aria-label="Delete line">✕</button>`:'<span></span>'}</div>`).join('')}</div></div>`;
}
function crView(j, qi){
  const R = changeRows(j, qi), Q = j.qcomp[qi], sk = BF.ui.crSkip || (BF.ui.crSkip = new Set());
  const grp = (k, t, L) => L.length ? `<div class="bfcrg"><b>${t}</b>${L.map((r, i)=>{ const key = k+i; return `<label class="bfcrr"><input type="checkbox" data-crk="${key}" ${sk.has(key)?'':'checked'}><span class="d">${esc(r.desc)}</span><span class="q">${fq(r.was)} → ${fq(r.now)} ${esc(r.unit||'')}</span></label>`; }).join('')}</div>` : '';
  const total = R.add.length + R.inc.length + R.red.length + R.prod.length;
  return `<div class="bfpanel"><div class="bfph"><b>Change request for ${esc(Q.sup||'this supplier')}</b><span class="note">${total ? 'Uncheck anything you don\'t want to ask for. The sheet has no supplier name or part numbers.' : 'This quote already matches your list.'}</span><button type="button" class="btn sm ghost" id="bfCrX">Close</button></div>
    ${grp('a','Add (not on the quote)', R.add)}${grp('i','Increase quantity', R.inc)}${grp('r','Reduce quantity or delete', R.red)}${grp('p','Change product (same quantity)', R.prod)}
    ${total ? `<div class="bfrow2"><button type="button" class="btn sm primary" id="bfCrGo">Make change request PDF</button></div>` : ''}</div>`;
}
async function crPdf(j, qi){
  const R = changeRows(j, qi), sk = BF.ui.crSkip || new Set(), Q = j.qcomp[qi], rows = []; let no = 0;
  [['a','ADD - ITEMS NOT ON CURRENT QUOTE', R.add],['i','INCREASE QUANTITY', R.inc],['r','REDUCE QUANTITY OR DELETE', R.red],['p','CHANGE PRODUCT (SAME QUANTITY)', R.prod]].forEach(([k, t, L])=>{
    const pick = L.filter((r, i)=>!sk.has(k+i)); if(!pick.length) return;
    rows.push({sec:t}); pick.forEach(r=>rows.push({no:++no, desc:String(r.desc).toUpperCase(), unit:r.unit||'', was:fq(r.was), now:fq(r.now)}));
  });
  if(!no) throw new Error('Nothing is checked.');
  const blob = await makeTablePdf({title:'MATERIAL QUOTE - REVISION REQUEST', sub:'Please revise quote per the changes below.' + (Q.ref ? ' Quote ' + Q.ref + '.' : ''), job:String(j.name||'').toUpperCase(),
    cols:[{h:'Item', k:'no', w:36},{h:'Description', k:'desc', w:316, wrap:true},{h:'Unit', k:'unit', w:36},{h:'Quoted Qty', k:'was', w:58, right:true},{h:'Revised Qty', k:'now', w:58, right:true}], rows});
  return {blob, name: safe(`${jid(j) ? jid(j)+' ' : ''}${j.name} Quote Change Request ${Q.sup||''} ${today()}`) + '.pdf'};
}
async function readQuoteFile(j, e, file){
  const u8 = file ? new Uint8Array(await file.arrayBuffer()) : await fileBytes(e);
  const lines = await pdfLines(u8), L = parseQuote(lines);
  if(!L.length) throw new Error('No priced lines found in it (a scanned quote can\'t be read here; paste its text instead).');
  const name = file ? file.name : e.name;
  return {id:uid(), sup:(e && e.supplier) || guessSupplier(lines) || '', ref:(e && e.docNo) || guessRef(lines, name), name, file:e ? e.id : '', at:nowIso(), by:me(), lines:L};
}

/* ----- 3 Open items & field checks ----- */
function oiView(j){
  const ed = canEdit(), L = j.openItems||[], f = BF.ui.oiF || 'open';
  const show = L.filter(x=>f==='all' || (f==='open' ? !x.done : x.done));
  const n = {open:L.filter(x=>!x.done).length, done:L.filter(x=>x.done).length, all:L.length};
  return `<div class="bftool">
    ${ed ? `<form class="bfadd oi qedit" id="bfOiAdd"><select id="bfOiKind" aria-label="Kind"><option value="field">Field check</option><option value="item">Open item</option></select><input id="bfOiText" placeholder="e.g. Verify CRAC-01 pipe material" autocomplete="off" enterkeyhint="done"><button class="btn sm primary">Add</button></form>` : ''}
    <div class="njchips bfchips">${[['open','Open'],['done','Done'],['all','All']].map(([k,l])=>`<button type="button" class="njchip ${f===k?'on':''}" data-oif="${k}">${l}<span class="c">${n[k]}</span></button>`).join('')}</div>
    ${show.length ? `<div class="bfoi">${show.map(x=>`<div class="oi ${x.done?'done':''}" data-oi="${x.id}">
        <label class="ck"><input type="checkbox" data-oick ${x.done?'checked':''} ${ed?'':'disabled'} aria-label="Done"><span></span></label>
        <div class="m"><div class="t"><span class="kind k-${x.kind}">${x.kind==='field'?'Field check':'Open item'}</span><textarea class="bfin grow" rows="1" data-oif2="text" ${ed?'':'disabled'} aria-label="Item">${esc(x.text)}</textarea></div>
          <textarea class="bfin ans grow" rows="1" data-oif2="ans" placeholder="${x.kind==='field'?'What you found (size, material, height…)':'Answer / note'}" ${ed?'':'disabled'} aria-label="Answer">${esc(x.ans||'')}</textarea>
          <div class="meta">Added ${fdate(String(x.at).slice(0,10))}${x.by?' by '+esc(who(x.by)):''}${x.done?` · done ${fdate(String(x.doneAt).slice(0,10))}${x.doneBy?' by '+esc(who(x.doneBy)):''}`:''}</div></div>
        ${ed?`<button type="button" class="bfx qedit" data-oidel="${x.id}" aria-label="Delete">✕</button>`:''}</div>`).join('')}</div>`
      : `<div class="bfempty">${f==='done' ? 'Nothing checked off yet.' : 'No open items. Add the things to verify on site (wall type, pipe material, drop heights) and check them off from your phone.'}</div>`}</div>`;
}

/* ----- 4 Submittals ----- */
const SB_ST = ['Not submitted','Submitted','Approved','Approved as noted','Revise & resubmit','Rejected'];
function sbView(j){
  const ed = canEdit(), L = j.submittals||[], cov = covered(j), miss = cov ? items(j).filter(it=>!cov(it)) : [];
  const docs = (typeof docsOf==='function' ? docsOf(j) : []).concat(j.quotePdfs||[]);
  const st = s => 'k-' + (s||'Not submitted').toLowerCase().replace(/[^a-z]+/g,'-');
  return `<div class="bftool">
    <div class="bfbar"><div class="bfstat">${L.length} submittal${L.length===1?'':'s'} · ${L.filter(s=>/^Approved/.test(s.status||'')).length} approved</div>${ed?`<div class="btns"><button type="button" class="btn sm qedit" id="bfSbAdd">+ Submittal</button></div>`:''}</div>
    ${miss.length ? `<details class="bfwarnbox"><summary>${miss.length} material list item${miss.length>1?'s are':' is'} not in an approved submittal</summary><ul>${miss.map(it=>`<li>${esc(it.desc)}</li>`).join('')}</ul><div class="note">An item counts as covered when its description has one of the "Covers" words of an approved submittal.</div></details>`
      : cov && items(j).length ? `<div class="bfok">Every material list item is in an approved submittal.</div>` : ''}
    ${L.length ? `<div class="bfsb">${L.map(s=>`<div class="sb ${st(s.status)}" data-sb="${s.id}">
        <div class="r1"><input class="bfin no" data-sf="no" value="${esc(s.no||'')}" placeholder="No." ${ed?'':'disabled'} aria-label="Submittal number"><input class="bfin" data-sf="item" value="${esc(s.item||'')}" placeholder="What it is (e.g. Piping submittal 602119-02)" ${ed?'':'disabled'} aria-label="Submittal"><select class="bfin st" data-sf="status" ${ed?'':'disabled'} aria-label="Status">${SB_ST.map(x=>`<option ${x===(s.status||'Not submitted')?'selected':''}>${x}</option>`).join('')}</select>${ed?`<button type="button" class="bfx qedit" data-sbdel="${s.id}" aria-label="Delete submittal">✕</button>`:''}</div>
        <div class="r2"><label>Covers<input class="bfin" data-sf="covers" value="${esc(s.covers||'')}" placeholder="GRUVLOK, NIBCO LD-2000, TRERICE" ${ed?'':'disabled'}></label>
          <label>Submitted<input type="date" class="bfin" data-sf="sent" value="${esc(s.sent||'')}" ${ed?'':'disabled'}></label>
          <label>Returned<input type="date" class="bfin" data-sf="back" value="${esc(s.back||'')}" ${ed?'':'disabled'}></label>
          <label class="w">Stamp / comments<input class="bfin" data-sf="note" value="${esc(s.note||'')}" placeholder="e.g. Reviewed, 7 comments" ${ed?'':'disabled'}></label>
          <label>File<select class="bfin" data-sf="file" ${ed?'':'disabled'}><option value="">None</option>${docs.map(e=>`<option value="${esc(e.id)}" ${e.id===s.file?'selected':''}>${esc(e.name.slice(0,60))}</option>`).join('')}</select></label>
          ${s.file && docs.find(e=>e.id===s.file) ? `<a class="btn sm" href="${esc(docs.find(e=>e.id===s.file).url||'#')}" target="_blank" rel="noopener">Open</a>` : ''}</div></div>`).join('')}</div>`
      : `<div class="bfempty">No submittals logged. Add each one with what it covers; list items that aren't in an approved submittal get flagged.</div>`}</div>`;
}

/* ----- 5 Spec lookup ----- */
const SPEC_MAX = 250000;
function splitSpec(text, title){
  const lines = String(text||'').replace(/\r/g,'').split('\n'), paras = []; let sec = '', part = '', cur = null;
  const start = /^\s*((\d+\.\d+(\.\d+)*)|([A-Z]|\d{1,2}|[a-z])[.)])\s+\S/;
  for(const raw of lines){
    const s = raw.trim();
    if(!s){ cur = null; continue; }
    if(/^SECTION\s+\d/i.test(s)){ sec = s; cur = null; continue; }
    if(/^PART\s+\d/i.test(s)){ part = s; cur = null; continue; }
    if(/^\d+\.\d+\s+[A-Z][A-Z ,&\-/]+$/.test(s)){ part = (part.split(' - ')[0] ? part.split(' · ')[0] : '') ; cur = null; paras.push({h:s, t:s, title, sec, part, head:true}); continue; }
    if(start.test(s) || !cur){ cur = {t:s, title, sec, part, h:''}; paras.push(cur); }
    else cur.t += ' ' + s;
  }
  // give each paragraph the closest article heading above it
  let h = ''; paras.forEach(p=>{ if(p.head) h = p.t; else p.h = h; });
  return paras.filter(p=>!p.head);
}
const stem = w => w.toLowerCase().replace(/(ies)$/,'y').replace(/(es|s)$/,'').replace(/ing$/,'');
function specSearch(paras, q){
  const terms = q.toLowerCase().split(/[^a-z0-9\-/]+/).filter(t=>t.length>1 && !['the','and','for','with','what','does','say','about','spec'].includes(t)).map(stem);
  if(!terms.length) return [];
  const phrase = q.toLowerCase().trim();
  return paras.map(p=>{
    const words = p.t.toLowerCase().split(/[^a-z0-9\-/]+/).map(stem), hw = (p.h||'').toLowerCase().split(/[^a-z0-9\-/]+/).map(stem);
    let s = 0; terms.forEach(t=>{ const c = words.filter(w=>w===t).length; s += c ? 2 + Math.min(c, 4) : 0; if(hw.includes(t)) s += 2; });
    const hit = terms.filter(t=>words.includes(t) || hw.includes(t)).length;
    if(hit < Math.min(terms.length, 2)) s *= 0.3;
    if(p.t.toLowerCase().includes(phrase)) s += 6;
    return {p, s: s / Math.sqrt(Math.max(30, p.t.length)/30)};
  }).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).slice(0, 6).map(x=>x.p).concat([]).map(p=>Object.assign({}, p, {terms}));
}
const hl = (t, terms) => esc(t).replace(new RegExp('\\b(' + terms.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|') + ')[a-z]*', 'gi'), '<mark>$&</mark>');
function spView(j){
  const ed = canEdit(), S = j.specs||[], pdfs = (typeof docsOf==='function' ? docsOf(j) : []).filter(e=>/\.pdf$/i.test(e.name));
  const sel = BF.ui.spFiles || (BF.ui.spFiles = new Set());
  const res = BF.ui.spRes;
  const desk = document.documentElement.classList.contains('aa-desk') && window.AA;
  const chips = items(j).slice(0, 0);
  return `<div class="bftool">
    <form class="bfadd sp" id="bfSpForm"><input id="bfSpQ" value="${esc(BF.ui.spQ||'')}" placeholder="Item to look up, e.g. air vent, pressure gauge, flange adapter" enterkeyhint="search" autocomplete="off"><button class="btn sm primary">Find</button></form>
    <div class="bfspsrc"><span class="note">Searching:</span>${S.map(s=>`<span class="bfc k-src">${esc(s.title)} <small>${Math.round(s.text.length/1000)}k</small>${ed?`<button type="button" class="qedit" data-spdel="${s.id}" aria-label="Remove ${esc(s.title)}">✕</button>`:''}</span>`).join('')}
      ${pdfs.map(e=>`<label class="bfc k-file"><input type="checkbox" data-spf="${esc(e.id)}" ${sel.has(e.id)?'checked':''}> ${esc(e.name.length>40?e.name.slice(0,38)+'…':e.name)}</label>`).join('')}
      ${ed?`<button type="button" class="btn sm ghost qedit" id="bfSpAdd">+ Paste a spec section</button>`:''}${!S.length && !pdfs.length ? '<span class="note">nothing yet. Paste a spec section, or upload the spec PDF to Files.</span>' : ''}</div>
    ${BF.ui.spAdd ? `<div class="bfpanel"><input id="bfSpT" placeholder="Title, e.g. 23 21 13 Hydronic Piping"><textarea id="bfSpX" rows="7" placeholder="Paste the spec text here"></textarea><div class="bfrow2"><button type="button" class="btn sm primary" id="bfSpSave">Save section</button><button type="button" class="btn sm ghost" id="bfSpX2">Cancel</button><span class="note">Saved on the job so everyone can search it.</span></div></div>` : ''}
    <div class="note" id="bfSpMsg">${esc(BF.ui.spMsg||'')}</div>
    ${res ? (res.length ? `<div class="bfspres">${res.map((p, i)=>`<div class="hit"><div class="src">${esc([p.title, p.sec, p.h].filter(Boolean).join(' · '))}</div><p>${hl(p.t, p.terms)}</p>
        <div class="btns"><button type="button" class="btn sm" data-spcopy="${i}">Copy exact text</button>${desk?`<button type="button" class="btn sm ghost" data-spask="${i}">Ask the Assistant</button>`:''}</div></div>`).join('')}</div>`
      : `<div class="bfempty">No paragraph mentions that. Try another word (e.g. "vent" instead of "air vent").</div>`) : ''}
  </div>`;
}
async function specParas(j, say){
  const out = []; (j.specs||[]).forEach(s=>out.push(...splitSpec(s.text, s.title)));
  for(const id of (BF.ui.spFiles||[])){
    const e = (j.docFiles||[]).find(x=>x.id===id); if(!e) continue;
    if(!BF.specCache.has(id)){ say(`Reading ${e.name}…`); const L = await pdfLines(await fileBytes(e)); BF.specCache.set(id, L.join('\n')); }
    out.push(...splitSpec(BF.specCache.get(id), e.name.replace(/\.pdf$/i,'')));
  }
  return out;
}

/* ============ events ============ */
function wire(j){
  const C = $1('#bfCard'); if(!C) return;
  C.querySelectorAll('[data-bft]').forEach(b=>b.onclick = ()=>{ BF.tab = b.dataset.bft; try{ localStorage.setItem('bfTab', BF.tab); }catch(_){} redraw(j); });
  const B = $1('#bfBody'); if(!B) return;
  const on = (sel, ev, fn) => B.querySelectorAll(sel).forEach(el=>el[ev] = e=>fn(el, e));
  const ed = canEdit();
  const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  B.querySelectorAll('textarea.grow').forEach(t=>{ grow(t); t.addEventListener('input', ()=>grow(t)); t.addEventListener('keydown', e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); t.blur(); } }); });
  /* material list */
  const row = el => (j.mlist||[]).find(r=>r.id===el.closest('[data-row]').dataset.row);
  on('[data-row] [data-f]', 'onchange', el=>{ const r = row(el); if(!r) return; const f = el.dataset.f; r[f] = f==='qty' ? n2(el.value) : el.value.trim(); save(j); redraw(j); });
  on('[data-del]', 'onclick', el=>{ const i = (j.mlist||[]).findIndex(r=>r.id===el.dataset.del); if(i<0) return; const [gone] = j.mlist.splice(i,1); save(j); redraw(j); undo(`Deleted ${gone.desc ? gone.desc.slice(0,40) : 'line'}`, ()=>{ j.mlist.splice(i,0,gone); save(j); redraw(j); }); });
  const addRow = (t, g) => { (j.mlist = j.mlist||[]).push(t==='sec' ? {id:uid(), t:'sec', desc:'NEW SECTION', g} : {id:uid(), t:'item', desc:'', unit:'ea', qty:0, g}); save(j); redraw(j); const ins = B.querySelectorAll('[data-row] [data-f=desc]'); const last = ins[ins.length-1]; if(last){ last.focus(); last.select(); } };
  on('[data-mlback]', 'onclick', async el=>{ const o = (j.mlistOld||[]).find(x=>x.id===el.dataset.mlback); if(!o) return;
    const n = o.items.filter(x=>x.t!=='sec').length, had = items(j).length;
    if(!await askSure('Put this list back?', `The ${n}-line list from ${fdate(String(o.at).slice(0,10))} goes back into the Material list.${had?` The ${had} line${had>1?'s':''} there now move to Earlier lists.`:''}`, 'Put back')) return;
    const cur = j.mlistFrom; j.mlistOld = j.mlistOld.filter(x=>x!==o);
    const kept = stashList(j, cur ? 'Loaded from ' + cur.name : 'Replaced when an earlier list was put back'); if(kept && cur) kept.fromId = cur.id;
    const was = j.mlist||[]; j.mlist = carryRcv(was, o.items); delete j.mlistFrom; save(j); redraw(j); toast('Earlier list put back'); });
  on('[data-fbdel]', 'onclick', el=>{ const L = j.fieldBuys||[], i = L.findIndex(b=>b.id===el.dataset.fbdel); if(i<0) return; const [gone] = L.splice(i,1); save(j); redraw(j);
    undo(`Deleted ${String(gone.desc||'line').slice(0,40)}`, ()=>{ (j.fieldBuys = j.fieldBuys||[]).splice(i,0,gone); save(j); redraw(j); }); });
  on('[data-addline]', 'onclick', el=>addRow('item', el.dataset.addline));
  on('[data-addsec]', 'onclick', el=>addRow('sec', el.dataset.addsec));
  on('[data-impg]', 'onclick', el=>{ BF.ui.mlGrp = el.dataset.impg; BF.ui.mlImport = true; redraw(j); const t = $1('#bfPaste'); if(t){ t.focus(); t.scrollIntoView({block:'nearest'}); } });
  on('details[data-mlg]', 'ontoggle', el=>{ const S = mlShut(); el.open ? S.delete(el.dataset.mlg) : S.add(el.dataset.mlg); mlShutSave(S);
    const b = $1('#mlAll'); if(b){ const all = S.size>=MLG.length; b.textContent = all ? 'Expand all' : 'Collapse all'; b.dataset.mlall = all ? 'open' : 'shut'; } });
  if($1('#mlAll')) $1('#mlAll').onclick = el=>{ const open = el.currentTarget.dataset.mlall==='open'; mlShutSave(open ? new Set() : new Set(MLG.map(x=>x.k))); redraw(j); };
  on('[data-glpdf]', 'onclick', async el=>{ const G = MLG.find(x=>x.k===el.dataset.glpdf); try{ const {blob, name} = await grpPdf(j, G); const where = await keepPdf(j, blob, name); changed(); toast(`${G.t} list made. ${where}.`); }catch(e){ toast('Could not make it: ' + (e.message||e)); } });
  if($1('#bfImpX')) $1('#bfImpX').onclick = ()=>{ BF.ui.mlImport = false; redraw(j); };
  const addParsed = (L, from) => {
    const its = L.filter(r=>r.t==='item');
    if(!its.length){ $1('#bfImpMsg').textContent = 'No lines with a unit and qty were found in ' + from + '.'; return; }
    const g = L.grp || BF.ui.mlGrp || 'order';
    L.forEach(r=>{ r.g = g; });
    const before = j.mlist||[], had = before.filter(r=>gOf(r)===g);
    j.mlist = before.concat(L); BF.ui.mlImport = false; save(j); redraw(j);
    undo(`Added ${its.length} lines to ${(MLG.find(x=>x.k===g)||MLG[1]).t} from ${from}`, ()=>{ j.mlist = before; save(j); redraw(j); });
  };
  if($1('#bfPasteGo')) $1('#bfPasteGo').onclick = ()=>addParsed(parseList($1('#bfPaste').value.split('\n')), 'the pasted text');
  const fromPdf = async (u8, name) => { $1('#bfImpMsg').textContent = 'Reading ' + name + '…';
    try{ const own = await pdfListRead(u8);
      if(own && own.some(r=>r.t==='item')){
        const g = own.grp || BF.ui.mlGrp || 'order', G = MLG.find(x=>x.k===g), had = (j.mlist||[]).filter(r=>gOf(r)===g && r.t!=='sec').length, n = own.filter(r=>r.t==='item').length;
        if(had && !await askSure('Replace ' + G.t + '?', `${name} has ${n} line${n>1?'s':''} for ${G.t}. It replaces the ${had} line${had>1?'s':''} under ${G.t} now. Undo is offered right after.`, 'Replace')) return;
        const before = j.mlist||[]; own.forEach(r=>{ r.g = g; }); j.mlist = carryRcv(before, before.filter(r=>gOf(r)!==g).concat(own)); BF.ui.mlImport = false; save(j); redraw(j);
        undo(`Read ${n} lines into ${G.t} from ${name}`, ()=>{ j.mlist = before; save(j); redraw(j); }); return; }
      const lines = await pdfLines(u8); let L = parseList(lines);
      if(!L.filter(r=>r.t==='item').length){ const Q = parseQuote(lines); L = Q.map(l=>({id:uid(), t:'item', desc:l.d, unit:(l.u||'ea').toLowerCase(), qty:l.q})); }
      addParsed(L, name); }
    catch(e){ $1('#bfImpMsg').textContent = 'Could not read it: ' + (e.message||e); } };
  if($1('#bfListPdf')) $1('#bfListPdf').onchange = async e=>{ const f = e.target.files[0]; if(f) fromPdf(new Uint8Array(await f.arrayBuffer()), f.name); };
  if($1('#bfFrom')) $1('#bfFrom').onchange = async e=>{ const v = e.target.value; if(!v) return;
    if(v[0]==='q'){ const Q = j.qcomp[+v.slice(1)]; addParsed(Q.lines.map(l=>({id:uid(), t:'item', desc:l.d, unit:(l.u||'ea').toLowerCase().replace(/^e$/,'ea'), qty:l.q})), (Q.sup||'the quote') + "'s lines"); return; }
    const f = findFile(j, v.slice(2)); if(!f) return;
    try{ fromPdf(await fileBytes(f), f.name); }catch(err){ $1('#bfImpMsg').textContent = err.message; } };
  if($1('#bfRfq')) $1('#bfRfq').onclick = ()=>{ BF.ui.rfqPrev = true; redraw(j); const p = $1('#bfRfqGo'); if(p) p.scrollIntoView({block:'nearest'}); };
  if($1('#bfRfqX')) $1('#bfRfqX').onclick = ()=>{ BF.ui.rfqPrev = false; redraw(j); };
  if($1('#bfRfqGo')) $1('#bfRfqGo').onclick = async ev=>{
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Making PDF…';
    try{
      const revs = j.mrevs = j.mrevs||[], prev = revs[revs.length-1];
      const rev = {no:revs.length, at:nowIso(), by:me(), items:structuredClone(ordL(j)), changes: prev ? diffLists(prev.items, ordL(j)) : []};
      const {blob, name} = await rfqPdf(j, rev);
      revs.push(rev); BF.ui.rfqPrev = false; save(j);
      const where = await keepPdf(j, blob, name); changed(); toast(`${rev.no?'Rev '+rev.no:'RFQ'} made. ${where}.`);
    }catch(e){ toast('Could not make the RFQ: ' + (e.message||e)); b.disabled = false; b.textContent = 'Make PDF & save revision'; }
  };
  on('[data-revpdf]', 'onclick', async el=>{ const r = (j.mrevs||[]).find(x=>String(x.no)===el.dataset.revpdf); if(!r) return; try{ const {blob, name} = await rfqPdf(j, r); download(blob, name); }catch(e){ toast(e.message); } });
  /* quotes */
  const addQuote = async (e, file) => { const m = $1('#bfQMsg'); m.textContent = 'Reading ' + (file ? file.name : e.name) + '…';
    try{ const Q = await readQuoteFile(j, e, file); (j.qcomp = j.qcomp||[]).push(Q); save(j); redraw(j); toast(`${Q.lines.length} lines read from ${Q.sup||'the quote'}`);
      if(file && QuotePdfs.avail() && Cloud.canEdit() && !QuotePdfs.has(j, file.name, file.size)){ try{ const qe = await QuotePdfs.upload(j, file, {supplier:Q.sup, docNo:Q.ref, from:'compare'}); Q.file = qe.id; changed(); }catch(_){} } }
    catch(err){ m.textContent = 'Could not read it: ' + (err.message||err); } };
  if($1('#bfQPick')) $1('#bfQPick').onchange = e=>{ const f = findFile(j, e.target.value); if(f) addQuote(f); };
  if($1('#bfQFile')) $1('#bfQFile').onchange = e=>{ const f = e.target.files[0]; if(f) addQuote(null, f); };
  if($1('#bfQPasteBtn')) $1('#bfQPasteBtn').onclick = ()=>{ BF.ui.qPaste = !BF.ui.qPaste; redraw(j); };
  if($1('#bfQPasteX')) $1('#bfQPasteX').onclick = ()=>{ BF.ui.qPaste = false; redraw(j); };
  if($1('#bfQPasteGo')) $1('#bfQPasteGo').onclick = ()=>{ const t = $1('#bfQText').value, L = parseQuote(t.split('\n'));
    if(!L.length){ toast('No lines with qty, unit price and extended price were found'); return; }
    (j.qcomp = j.qcomp||[]).push({id:uid(), sup:$1('#bfQSup').value.trim(), ref:guessRef(t.split('\n'),''), name:'Pasted text', file:'', at:nowIso(), by:me(), lines:L}); BF.ui.qPaste = false; save(j); redraw(j); };
  on('[data-qsup]', 'onchange', el=>{ j.qcomp[+el.dataset.qsup].sup = el.value.trim(); save(j); redraw(j); });
  on('[data-qdel]', 'onclick', el=>{ const i = +el.dataset.qdel, [Q] = j.qcomp.splice(i,1); BF.ui.lines = BF.ui.cr = null; save(j); redraw(j); undo(`Removed ${Q.sup||'quote'} from the compare`, ()=>{ j.qcomp.splice(i,0,Q); save(j); redraw(j); }); });
  on('[data-qlines]', 'onclick', el=>{ const i = +el.dataset.qlines; BF.ui.lines = BF.ui.lines===i ? null : i; BF.ui.cr = null; redraw(j); });
  on('[data-cr]', 'onclick', el=>{ const i = +el.dataset.cr; BF.ui.cr = BF.ui.cr===i ? null : i; BF.ui.crSkip = new Set(); BF.ui.lines = null; redraw(j); });
  if($1('#bfCrX')) $1('#bfCrX').onclick = ()=>{ BF.ui.cr = null; redraw(j); };
  on('[data-crk]', 'onchange', el=>{ const s = BF.ui.crSkip || (BF.ui.crSkip = new Set()); el.checked ? s.delete(el.dataset.crk) : s.add(el.dataset.crk); });
  if($1('#bfCrGo')) $1('#bfCrGo').onclick = async ev=>{ const b = ev.currentTarget; b.disabled = true; b.textContent = 'Making PDF…';
    try{ const {blob, name} = await crPdf(j, BF.ui.cr); const where = await keepPdf(j, blob, name); BF.ui.cr = null; changed(); toast(`Change request made. ${where}.`); }
    catch(e){ toast('Could not make it: ' + (e.message||e)); b.disabled = false; b.textContent = 'Make change request PDF'; } };
  if($1('#bfProb')) $1('#bfProb').onclick = ()=>{ BF.ui.problems = !BF.ui.problems; redraw(j); };
  const qline = el => { const id = el.closest('[data-ql]').dataset.ql; for(const Q of j.qcomp||[]){ const l = Q.lines.find(x=>x.id===id); if(l) return {Q, l}; } return {}; };
  on('[data-ql] [data-lf]', 'onchange', el=>{ const {l} = qline(el); if(!l) return; const f = el.dataset.lf; l[f] = (f==='q'||f==='p') ? n2(el.value) : el.value.trim(); if(f==='q'||f==='p'){ l.div = 1; l.x = Math.round(l.q*l.p*100)/100; } save(j); redraw(j); });
  on('[data-qmap]', 'onchange', el=>{ const {l} = qline(el); if(!l) return; if(el.value) l.m = el.value; else delete l.m; save(j); redraw(j); });
  on('[data-qldel]', 'onclick', el=>{ const {Q, l} = qline(el); if(!l) return; Q.lines = Q.lines.filter(x=>x!==l); save(j); redraw(j); });
  /* open items */
  if($1('#bfOiAdd')) $1('#bfOiAdd').onsubmit = e=>{ e.preventDefault(); const t = $1('#bfOiText').value.trim(); if(!t) return $1('#bfOiText').focus();
    (j.openItems = j.openItems||[]).unshift({id:uid(), kind:$1('#bfOiKind').value, text:t, ans:'', done:false, at:nowIso(), by:me()}); BF.ui.oiF = 'open'; save(j); redraw(j); const i = $1('#bfOiText'); if(i) i.focus(); };
  on('[data-oif]', 'onclick', el=>{ BF.ui.oiF = el.dataset.oif; redraw(j); });
  const oi = el => (j.openItems||[]).find(x=>x.id===el.closest('[data-oi]').dataset.oi);
  on('[data-oick]', 'onchange', el=>{ const x = oi(el); if(!x) return; x.done = el.checked; x.doneAt = x.done ? nowIso() : ''; x.doneBy = x.done ? me() : ''; save(j); setTimeout(()=>redraw(j), x.done ? 350 : 0); if(x.done) toast('Checked off'); });
  on('[data-oif2]', 'onchange', el=>{ const x = oi(el); if(!x) return; x[el.dataset.oif2] = el.value.trim(); save(j); });
  on('[data-oidel]', 'onclick', el=>{ const i = j.openItems.findIndex(x=>x.id===el.dataset.oidel), [g] = j.openItems.splice(i,1); save(j); redraw(j); undo('Deleted ' + g.text.slice(0,40), ()=>{ j.openItems.splice(i,0,g); save(j); redraw(j); }); });
  /* submittals */
  if($1('#bfSbAdd')) $1('#bfSbAdd').onclick = ()=>{ const L = j.submittals = j.submittals||[]; L.push({id:uid(), no:String(L.length+1).padStart(2,'0'), item:'', covers:'', status:'Not submitted', sent:'', back:'', note:'', file:''}); save(j); redraw(j); const ins = B.querySelectorAll('[data-sf=item]'); if(ins.length) ins[ins.length-1].focus(); };
  const sb = el => (j.submittals||[]).find(x=>x.id===el.closest('[data-sb]').dataset.sb);
  on('[data-sf]', 'onchange', el=>{ const s = sb(el); if(!s) return; s[el.dataset.sf] = el.value.trim(); if(el.dataset.sf==='status' && /^(Approved|Revise|Rejected)/.test(s.status) && !s.back) s.back = today(); save(j); redraw(j); });
  on('[data-sbdel]', 'onclick', el=>{ const i = j.submittals.findIndex(x=>x.id===el.dataset.sbdel), [g] = j.submittals.splice(i,1); save(j); redraw(j); undo('Deleted submittal ' + (g.no||''), ()=>{ j.submittals.splice(i,0,g); save(j); redraw(j); }); });
  /* spec */
  if($1('#bfSpAdd')) $1('#bfSpAdd').onclick = ()=>{ BF.ui.spAdd = !BF.ui.spAdd; redraw(j); if($1('#bfSpT')) $1('#bfSpT').focus(); };
  if($1('#bfSpX2')) $1('#bfSpX2').onclick = ()=>{ BF.ui.spAdd = false; redraw(j); };
  if($1('#bfSpSave')) $1('#bfSpSave').onclick = ()=>{ const t = $1('#bfSpX').value.trim(), title = $1('#bfSpT').value.trim() || 'Spec section ' + ((j.specs||[]).length+1);
    if(!t) return $1('#bfSpX').focus();
    const used = (j.specs||[]).reduce((a,s)=>a+s.text.length, 0);
    if(used + t.length > SPEC_MAX){ toast('That is too much text to keep on the job. Upload the spec PDF to Files and tick it here instead.'); return; }
    (j.specs = j.specs||[]).push({id:uid(), title, text:t, at:nowIso(), by:me()}); BF.ui.spAdd = false; save(j); redraw(j); };
  on('[data-spdel]', 'onclick', el=>{ const i = j.specs.findIndex(s=>s.id===el.dataset.spdel), [g] = j.specs.splice(i,1); save(j); redraw(j); undo('Removed ' + g.title, ()=>{ j.specs.splice(i,0,g); save(j); redraw(j); }); });
  on('[data-spf]', 'onchange', el=>{ const s = BF.ui.spFiles; el.checked ? s.add(el.dataset.spf) : s.delete(el.dataset.spf); });
  if($1('#bfSpForm')) $1('#bfSpForm').onsubmit = async e=>{ e.preventDefault(); const q = $1('#bfSpQ').value.trim(); BF.ui.spQ = q; if(!q) return;
    const say = t => { BF.ui.spMsg = t; const m = $1('#bfSpMsg'); if(m) m.textContent = t; };
    try{ const P = await specParas(j, say); say(P.length ? '' : 'Nothing to search yet: paste a spec section or tick a spec PDF.'); BF.ui.spRes = P.length ? specSearch(P, q) : null; }
    catch(err){ say('Could not read the spec: ' + (err.message||err)); }
    redraw(j); };
  on('[data-spcopy]', 'onclick', async el=>{ const p = BF.ui.spRes[+el.dataset.spcopy]; const t = `${[p.title, p.sec, p.h].filter(Boolean).join(', ')}\n${p.t}`; try{ await navigator.clipboard.writeText(t); toast('Spec text copied'); }catch(_){ toast(t.slice(0,120)); } });
  on('[data-spask]', 'onclick', async el=>{ const p = BF.ui.spRes[+el.dataset.spask];
    await window.AA.open(); const ta = document.querySelector('#aaQ');
    if(ta){ ta.value = `The spec says (${[p.title, p.h].filter(Boolean).join(', ')}): "${p.t}"\n\nWhat does this require for ${BF.ui.spQ}?`; ta.dispatchEvent(new Event('input')); ta.focus(); } });
  if(!ed) B.querySelectorAll('.qedit').forEach(x=>x.remove());
}
function undo(msg, fn){ if(typeof undoToast==='function') return undoToast(msg, fn); toast(msg); }

/* ============ into the job ============ */
try{ const t = localStorage.getItem('bfTab'); if(TABS.some(x=>x[0]===t)) BF.tab = t; }catch(_){}
const _rd = renderDrawer;
renderDrawer = function(){
  const r = _rd.apply(this, arguments);
  try{
    const j = Store.get(openId); if(!j) return r;
    const D = $1('#drawer .db'); if(!D) return r;
    const html = card(j);
    const anchor = D.querySelector('.lockwrap:not(.locked) .lockbody > .card .tabs.jt');
    if(anchor) anchor.closest('.card').insertAdjacentHTML('afterend', html);
    else { const f = D.querySelector('#docCard'); if(f && !f.closest('.lockwrap.locked')) f.insertAdjacentHTML('afterend', html); else D.insertAdjacentHTML('beforeend', html); }
    wire(j);
    if(window.JobSections){ JobSections.apply(); }
  }catch(e){ console.warn('buyout card', e); }
  return r;
};
if(window.JobSections){
  JobSections.sums.tools = j => { const n = counts(j), oiOpen = n.oi, sb = (j.submittals||[]), rv = (j.mrevs||[]).length;
    return [oiOpen ? `<span class="hot">${oiOpen} open item${oiOpen>1?'s':''}</span>` : '', n.ml ? `${n.ml} list lines${rv ? ' · RFQ ' + (rv>1 ? 'Rev ' + (rv-1) : 'original') : ''}` : '', n.qc ? `${n.qc} quote${n.qc>1?'s':''}` : '', sb.length ? `${sb.filter(s=>/^Approved/.test(s.status||'')).length}/${sb.length} approved` : ''].filter(Boolean).join(' · ') || 'Material list, quotes, open items, submittals, spec'; };
}
BF.test = {parseQuote, parseList, feats, score, compare, changeRows, diffLists, splitSpec, specSearch, pdfLines, rfqPdf, crPdf, norm};
})();
