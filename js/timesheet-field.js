/* ==========================================================================
   v1.15 TIME SHEETS FOR THE FOREMAN LOGIN (loads after js/timesheet.js and js/foreman.js)
   A foreman's login can't write a job, read the settings or save to Files, so the time sheet reaches the office the way the
   rest of a foreman's work does (js/foreman.js): the field copy carries what the sheet needs, and what the foreman does goes
   in as entries that an office app files.
     hrs  one box of hours (already a foreman entry)        ts  a finished sheet with its PDF inside, or "this sheet was sent"
   The office app files a ts entry by saving the PDF to the job's Files and adding the sheet to j.timesheets.
   The blank form is read from ws/<workspace>/files/timesheet-*, the send-to addresses from ws/<workspace>/fieldmeta/timesheet.
   Nothing with a price is added to the field copy: people, employee numbers, hours and the sheets themselves.
   ========================================================================== */
(function(){
if(typeof Field==='undefined' || typeof TS==='undefined' || !window.Foreman) return;
const str = (v, n) => String(v==null ? '' : v).slice(0, n||200);
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v||'')) ? String(v) : '';
const num = (v, max) => { v = +v; return v>=0 && v<=max ? Math.round(v*100)/100 : 0; };
const pick = (o, keys) => { const r = {}; keys.forEach(k=>{ if(o[k]!==undefined && o[k]!==null && o[k]!=='') r[k] = o[k]; }); return r; };
const SHEET = ['id','week','at','phase','pm','foreman','acts','equip','made','signed','sent','file','fp','sum'];

/* ---------------- what a foreman's copy of a job gets for the time sheet ---------------- */
Field.more.push((j, o)=>{
  const c = j.crew, M = (c && c.members) || [];
  if(M.length){
    if(!o.crew){              // a crew put on the job since auto hours were removed has no schedule, and still goes to the field
      o.crew = Object.assign(pick(c, ['otAfter']), {members:M.map(m=>pick(m, ['id','name','cls','start']))});
      const L = (j.labor||[]).filter(r=>day(r.date)), last = L.reduce((a, r)=>r.date>a ? r.date : a, '');
      if(last){ const cut = Crew.addDays(last, -35); o.labor = L.filter(r=>r.date>=cut).map(r=>pick(r, ['date','cls','employee','timeType','hours','crew'])); }
    }
    o.crew.members.forEach((x, i)=>{ const m = M[i] || {}, ct = (typeof Contacts!=='undefined' && Contacts.find(m.name)) || {}, e = str(m.empId || ct.empId, 20); if(e) x.empId = e; });
  }
  const T = (j.timesheets||[]).filter(r=>r && r.made && day(r.week)).sort((a, b)=>String(b.week).localeCompare(String(a.week)) || String(b.at||'').localeCompare(String(a.at||''))).slice(0, 26);
  if(T.length) o.timesheets = T.map(r=>pick(r, SHEET));
  const have = new Set((o.docFiles||[]).map(e=>e.id)), F = (j.docFiles||[]).filter(e=>e && e.url && e.kind==='timesheet' && e.field!==false && !have.has(e.id));
  if(F.length) o.docFiles = (o.docFiles||[]).concat(F.map(e=>pick(e, ['id','name','size','kind','at','by','url'])));
});

/* ---------------- filing what a foreman sends ---------------- */
function sheetOf(d, x){
  const equip = (Array.isArray(d.equip) ? d.equip : []).slice(0, 4).map(e=>({name:str(e && e.name, 60), hrs:[0,1,2,3,4,5,6].map(i=>num(((e && e.hrs) || [])[i], 24))}));
  const s = d.sum || {};
  return {id:str(d.id, 40), week:day(d.week), at:x.at, phase:str(d.phase, 40), pm:str(d.pm, 120), foreman:str(d.foreman, 120),
    acts:[0,1,2,3,4,5,6].map(i=>str((Array.isArray(d.acts) ? d.acts : [])[i], 60)), equip,
    made:{at:x.at, by:x.by}, signed:d.signed && str(d.signed.name, 60).trim() ? {name:str(d.signed.name, 60).trim(), at:x.at} : null, sent:null, file:null,
    fp:str(d.fp, 20000), sum:Object.assign({st:num(s.st, 1e5), th:num(s.th, 1e5), n:Math.round(num(s.n, 500))}, num(s.dt, 1e5) ? {dt:num(s.dt, 1e5)} : {})};
}
function pdfOf(d){
  const s = typeof d.pdf==='string' ? d.pdf : ''; if(!s || s.length > 700000 || !/^[A-Za-z0-9+/]+=*$/.test(s)) return null;
  try{ const buf = TimeTpl.unb64(s), h = new Uint8Array(buf, 0, 5); return String.fromCharCode.apply(null, h)==='%PDF-' ? new Blob([buf], {type:'application/pdf'}) : null; }catch(_){ return null; }
}
Field.ext.ts = (j, d, x)=>{
  const id = str(d.id, 40); if(!/^ts[a-z0-9]{4,30}$/.test(id)) return '';
  const L = Array.isArray(j.timesheets) ? j.timesheets : [], r = L.find(r=>r && r.id===id);
  if(d.sent && !d.week){                                   // "I emailed this one"
    if(!r){ if(x.office && Date.now() - (+new Date(x.at) || 0) < 7*864e5) throw new Error('time sheet ' + id + ' is not filed yet'); return ''; }   // its sheet is still on the way: try again after it
    if(r.sent) return '';
    r.sent = {at:x.at, by:x.by, how:d.sent.how==='share' ? 'share' : 'mail'};
    return 'a sent mark on a time sheet';
  }
  if(r || !day(d.week) || TS.monday(d.week)!==d.week) return '';      // already filed (an entry can run twice), or not a week
  const n = sheetOf(d, x), add = () => { if(!Array.isArray(j.timesheets)) j.timesheets = []; j.timesheets.push(n); return 'a time sheet'; };
  if(!x.office) return add();                                // on the foreman's own phone: shown as made right away
  const b = pdfOf(d); if(!b) return add();                   // no PDF came with it: the sheet is still recorded
  const had = (j.docFiles||[]).find(e=>e && e.ts===id);     // saved to Files by an earlier try
  if(had){ n.file = had.id; return add(); }
  if(!TS.canSave()){ TS.mem[id] = b; IDB.set('ts:' + id, b).catch(()=>{}); return add(); }     // no online storage on this device: kept here, saved to Files later
  return JobDocs.upload(j, new File([b], TS.fileName(j, n.week, !!n.signed), {type:'application/pdf'}), 'timesheet', 'generated')
    .then(e=>{ if(!e || !e.id) throw new Error('the time sheet PDF was not saved'); e.ts = id; n.file = e.id; return add(); });
};

/* ---------------- the foreman's job page: a time sheet card in place of the week grid ---------------- */
const FM = window.Foreman;
FM.crew = function(j){
  const M = (j.crew && j.crew.members) || [], t = TS.today(), mon = TS.monday(t), wk = TS.week(j, mon), r = TS.rec(j, mon);
  const d = s => new Date(s + 'T00:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
  const h = Math.round(wk.total*100)/100;
  const sub = !M.length ? "The office hasn't put a crew on this job yet." : [h ? `${h.toLocaleString('en-US')} hours typed for ${wk.people.length} ${wk.people.length===1 ? 'person' : 'people'}` : 'No hours typed yet', r && r.made ? TS.status(r)[1] : ''].filter(Boolean).join(' · ');
  return `<div class="card fmedit" id="fmTs"><h4>Time sheet</h4>
    <div class="fmts"><div class="fmtsm"><b>This week, ${esc(d(mon))} to ${esc(d(TS.add(mon, 6)))}</b><span>${esc(sub)}</span></div>
      <button type="button" class="btn primary" data-crts="${mon}">Open time sheet</button></div>
    ${TS.nudge(j)}</div>`;
};
FM.wireCrew = function(j){
  const box = document.querySelector('#fmTs'); if(!box) return;
  box.querySelectorAll('[data-crts]').forEach(b=>b.onclick = ()=>TS.open(Store.get(j.id) || j, b.dataset.crts));
};
/* an open time sheet follows the job as entries go out and the office's copy comes in */
const rebuild = FM.rebuild;
FM.rebuild = function(){ const r = rebuild.apply(this, arguments); try{ TS.refresh(); }catch(e){ console.warn('time sheet', e); } return r; };
})();
