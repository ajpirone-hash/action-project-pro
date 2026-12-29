/* ==========================================================================
   v1.20 FOLLOW-UPS (a tab on the Estimating page: the owner, estimators and the Claude login)
   A to-do list of what you owe, what is owed to you and the dates coming up. You can add your own lines.
   It lives in the Estimating area of Firestore, which the security rules close to everyone else, so no other
   title can read it. Nothing here goes into the job docs, the backup file, settings or the Action Assistant.
     est/<ws>/followups/<id>
       kind   'owe' (you owe it) | 'wait' (owed to you) | 'date' (a date coming up)
       job    the job's name as text ('' = not tied to a job); jobId = the app's job id when the name matches one
       who    who it is for or from (shown in bold before the text); text; note (a smaller second line)
       due    'YYYY-MM-DD' when it is due; since 'YYYY-MM-DD' the day it was asked or added
       first  true = also shown under First up; order = a number, lowest first
       done   true once checked off; doneAt = ISO time of the check
       start, end, label   kind 'date' only: the day (or first and last day) and an optional label in place of the date
       src    'app' = typed in the app (only these can be changed or removed here); anything else came from outside
       by, at who saved it last and when
     est/<ws>/meta/followups  {source, firstNote}   one line under the lists saying where the outside lines came from,
                                                    and the small line under "First up"
   Whatever refreshes the outside lines must leave src 'app' lines alone and keep done / doneAt on the lines it rewrites.
   ========================================================================== */
const EstFU = (()=>{
const F = { items: new Map(), meta: null, loaded: false, started: false, kind: 'owe', draft: {text:'', job:'', due:''}, edit: null, hide: false };
try{ F.hide = localStorage.getItem('apFuHideDone')==='1'; }catch(_){}
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
const col = () => Est.col('followups');

/* ---------- days (this device's day, not UTC) ---------- */
const day0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||'')); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const away = d => Math.round((d - day0()) / 864e5);
const short = d => MONTHS[d.getMonth()] + ' ' + d.getDate();
const range = (a, b) => !b || +a===+b ? short(a) : a.getMonth()===b.getMonth() ? short(a) + ' to ' + b.getDate() : short(a) + ' to ' + short(b);
const days = n => n + (n===1 ? ' day' : ' days');

/* ---------- the lists ---------- */
F.list = kind => [...F.items.entries()].map(([id, d])=>Object.assign({id}, d)).filter(it=>it.kind===kind)
  .sort((a, b)=>((+a.order||0) - (+b.order||0)) || (a.id < b.id ? -1 : 1));
const openN = l => l.filter(it=>!it.done).length;
F.openCount = () => openN(F.list('owe')) + openN(F.list('wait'));
const mine = it => it.src==='app';
function pill(it){
  const due = parse(it.due), since = parse(it.since);
  if(due){ const n = away(due);
    if(n < 0) return ['fulate', 'Was due ' + short(due)];
    if(n===0) return ['fulate', 'Due today'];
    if(n <= 7) return ['fusoon', 'Due ' + short(due) + ', ' + (n===1 ? 'tomorrow' : days(n))];
    return ['', 'Due ' + short(due)]; }
  if(since){ const n = -away(since); if(n < 1) return null;
    return [n >= 14 ? 'fusoon' : '', (it.kind==='wait' ? 'Waiting ' : 'Open ') + days(n)]; }
  return null;
}
const jobList = () => { const seen = new Map();
  const add = n => { n = String(n||'').trim(); if(n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); };
  F.items.forEach(d=>add(d.job)); (typeof Store!=='undefined' ? Store.jobs : []).forEach(j=>add(j.name));
  return [...seen.values()].sort((a, b)=>a.localeCompare(b, undefined, {sensitivity:'base'})); };
const jobId = name => { const n = String(name||'').trim().toLowerCase(); if(!n || typeof Store==='undefined') return '';
  const j = Store.jobs.find(x=>String(x.name||'').trim().toLowerCase()===n); return j ? j.id : ''; };

function editForm(it){
  const date = it.kind==='date';
  return `<li class="furow editing"><form class="fuedit" data-fusave="${esc(it.id)}" novalidate>
    <input type="text" id="fuEText" value="${esc(it.text||'')}" aria-label="The line" autocomplete="off">
    <div class="fumore"><label>Job, if it has one<input type="text" id="fuEJob" list="fuJobs" value="${esc(it.job||'')}" autocomplete="off"></label>
      <label>${date ? 'Date' : 'Due, if there is a date'}<input type="date" id="fuEDue" value="${esc(String((date ? it.start : it.due)||'').slice(0,10))}"></label></div>
    <div class="fuacts"><button type="submit" class="btn primary">Save</button><button type="button" class="btn" data-fucancel>Cancel</button><button type="button" class="btn fudel" data-fudel="${esc(it.id)}">Remove this line</button></div>
  </form></li>`;
}
function row(it){
  if(F.edit===it.id) return editForm(it);
  const p = pill(it), can = Est.canEdit();
  const pills = (p ? `<span class="fupill ${p[0]}">${esc(p[1])}</span>` : '') + (mine(it) ? '<span class="fupill fumine">You added</span>' : '');
  return `<li class="furow"><button type="button" class="fuchk" role="checkbox" aria-checked="${it.done ? 'true' : 'false'}" data-fuchk="${esc(it.id)}"${can ? '' : ' disabled'}>
    <span class="fubox">${CHECK}</span><span class="fubody"><span class="futext">${it.who ? `<b>${esc(it.who)}</b>: ` : ''}${esc(it.text||'')}</span>
    ${it.note ? `<span class="funote">${esc(it.note)}</span>` : ''}${pills ? `<span class="fupills">${pills}</span>` : ''}</span></button>
    ${mine(it) && can ? `<button type="button" class="btn sm fued" data-fuedit="${esc(it.id)}" aria-label="Change or remove this line">Edit</button>` : ''}</li>`;
}
/* one box per job, in the order the jobs first show up */
function grouped(list, empty){
  const vis = F.hide ? list.filter(it=>!it.done || F.edit===it.id) : list, order = [], by = new Map();
  vis.forEach(it=>{ const k = String(it.job||'').trim(); if(!by.has(k)){ by.set(k, []); order.push(k); } by.get(k).push(it); });
  if(!vis.length) return `<p class="fuclear">${esc(list.length ? empty : 'Nothing on this list yet.')}</p>`;
  return order.map(k=>`<div class="pmcard fugroup"><h3>${esc(k || 'Not tied to a job')}</h3><ul class="furows">${by.get(k).map(row).join('')}</ul></div>`).join('');
}
function section(id, title, list, empty, sub){
  return `<section class="fusec" id="${id}"><div class="fuhead"><h2>${title}</h2><span>${list.length ? openN(list) + ' open of ' + list.length : ''}</span></div>
    ${sub ? `<p class="fusub">${esc(sub)}</p>` : ''}${grouped(list, empty)}</section>`;
}
function datesHTML(list){
  let upcoming = 0;
  const rows = list.map(it=>{ const a = parse(it.start); if(!a) return ''; const b = parse(it.end) || a, past = away(b) < 0, n = away(a); if(!past) upcoming++;
    if(F.edit===it.id) return editForm(it);
    return `<li class="${past ? 'past' : ''}"><span class="fudwhen">${esc(it.label || range(a, b))}</span><span class="fudbody"><span class="fudjob">${esc(it.job || 'Not tied to a job')}</span><span class="fudtext">${esc(it.text||'')}</span>${mine(it) ? '<span class="fupills"><span class="fupill fumine">You added</span></span>' : ''}</span>
      <span class="fudin">${past ? 'Past' : n <= 0 ? 'Now' : days(n)}</span>${mine(it) && Est.canEdit() ? `<button type="button" class="btn sm fued" data-fuedit="${esc(it.id)}" aria-label="Change or remove this date">Edit</button>` : ''}</li>`; }).join('');
  return `<section class="fusec" id="fuDates"><div class="fuhead"><h2>Dates</h2><span>${list.length ? upcoming + ' coming up' : ''}</span></div>
    ${rows ? `<div class="pmcard fugroup"><ul class="fudates">${rows}</ul></div>` : '<p class="fuclear">No dates yet. Add one with A date.</p>'}</section>`;
}
function nextHTML(dates){
  let next = null;
  dates.forEach(it=>{ const a = parse(it.start); if(!a) return; const b = parse(it.end) || a; if(away(b) >= 0 && (!next || a < next.a)) next = {it, a}; });
  if(!next) return '';
  const n = away(next.a);
  return `<div class="funext"><div class="funextd"><small>${MONTHS[next.a.getMonth()]}</small>${next.a.getDate()}</div>
    <div class="funextb"><span class="funextw">${n <= 0 ? 'Now' : n===1 ? 'Tomorrow' : 'In ' + days(n)}${next.it.job ? ', ' + esc(next.it.job) : ''}</span><span class="funextt">${esc(next.it.text||'')}</span></div></div>`;
}
function addHTML(){
  const k = F.kind, kb = (v, t) => `<button type="button" data-fukind="${v}" aria-pressed="${k===v}">${t}</button>`;
  return `<form class="pmcard fuadd" id="fuAdd" novalidate><h3>Add a line</h3>
    <div class="fuline"><input type="text" id="fuText" autocomplete="off" aria-label="What needs following up" value="${esc(F.draft.text)}"
        placeholder="${k==='date' ? 'What is happening that day?' : k==='wait' ? 'What are you waiting on, and from who?' : 'What do you need to do?'}">
      <div class="fukseg" role="group" aria-label="What kind of line">${kb('owe','You owe')}${kb('wait','Owed to you')}${kb('date','A date')}</div>
      <button type="submit" class="btn primary">Add</button></div>
    <div class="fumore"><label>Job, if it has one<input type="text" id="fuJob" list="fuJobs" autocomplete="off" placeholder="Type or pick a job" value="${esc(F.draft.job)}"></label>
      <label>${k==='date' ? 'Date' : k==='wait' ? 'Need it by, if there is a date' : 'Due, if there is a date'}<input type="date" id="fuDue" value="${esc(F.draft.due)}"></label></div>
    <p class="fuerr" id="fuErr" role="alert" hidden></p></form>`;
}
F.html = function(){
  const owe = F.list('owe'), wait = F.list('wait'), dates = F.list('date').sort((a, b)=>String(a.start||'').localeCompare(String(b.start||'')) || ((+a.order||0) - (+b.order||0)));
  const first = owe.concat(wait).filter(it=>it.first===true), rest = it => it.first!==true, all = owe.concat(wait), m = F.meta || {};
  if(!F.loaded) return '<div class="pmcard empty"><b>Loading your follow-ups</b>One moment.</div>';
  return `<div class="fu">${nextHTML(dates)}${Est.canEdit() ? addHTML() : ''}
    <datalist id="fuJobs">${jobList().map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>
    <nav class="fujump" aria-label="Jump to a list"><button type="button" data-fujump="fuOwe">You owe <b>${openN(owe)}</b></button><button type="button" data-fujump="fuWait">Owed to you <b>${openN(wait)}</b></button><button type="button" data-fujump="fuDates">Dates</button></nav>
    <div class="fucols"><div class="fucol">
      ${first.length ? section('fuFirst', 'First up', first, 'All of these are checked off.', m.firstNote || 'Start here on your next work day.') : ''}
      ${section('fuOwe', 'You owe', owe.filter(rest), first.length ? 'The rest is handled.' : 'All handled.')}</div>
    <div class="fucol">${section('fuWait', 'Owed to you', wait.filter(rest), 'Everything else is in.')}${datesHTML(dates)}</div></div>
    <div class="fufoot"><p>${all.length ? (all.length - openN(all)) + ' of ' + all.length + ' checked off. ' : ''}${m.source ? esc(m.source) + ' ' : ''}Lines you add stay until you check them off.</p>
      ${all.some(it=>it.done) || F.hide ? `<button type="button" class="btn sm" id="fuHide" aria-pressed="${F.hide}">${F.hide ? 'Show checked lines' : 'Hide checked lines'}</button>` : ''}</div></div>`;
};

/* ---------- saving ---------- */
const redraw = () => { F.badge(); Est._force = true; Est.render(); };
/* the screen changes first, then the save goes out; a save that fails puts the line back */
async function write(id, next){
  const was = F.items.get(id);
  if(next) F.items.set(id, Object.assign({}, was, next)); else F.items.delete(id);
  redraw();
  try{
    if(!next) await col().doc(id).delete();
    else if(was) await col().doc(id).update(Object.assign({}, next, Est.stamp()));
    else await col().doc(id).set(Object.assign({}, next, Est.stamp()));
    return true;
  }catch(e){
    if(was) F.items.set(id, was); else F.items.delete(id);
    toast('Not saved: ' + (e && e.message || 'check your connection and try again')); redraw(); return false;
  }
}
F.toggle = id => { const it = F.items.get(id); if(!it || !Est.canEdit()) return;
  return write(id, it.done ? {done:false, doneAt:null} : {done:true, doneAt:new Date().toISOString()}); };
F.add = async function(){
  const text = F.draft.text.trim(), due = F.draft.due, job = F.draft.job.trim(), err = $('#fuErr');
  const say = (msg, sel) => { if(err){ err.textContent = msg; err.hidden = false; } const e = $(sel); if(e) e.focus(); };
  if(!text) return say('Type what needs following up, then tap Add.', '#fuText');
  if(F.kind==='date' && !due) return say('Pick the date, then tap Add.', '#fuDue');
  const it = {kind:F.kind, job, jobId:jobId(job), who:'', text, note:'', first:false, done:false, doneAt:null, order:Date.now(), src:'app', since:iso(day0())};
  if(F.kind==='date') it.start = due; else if(due) it.due = due;
  F.draft = {text:'', job:'', due:''};
  if(await write(Est.rid(), it)) toast('Added');
};
F.saveEdit = function(id){
  const it = F.items.get(id), text = ($('#fuEText')||{}).value || '', job = (($('#fuEJob')||{}).value || '').trim(), due = ($('#fuEDue')||{}).value || '';
  if(!it) return;
  if(!text.trim()){ toast('The line needs some words'); const e = $('#fuEText'); if(e) e.focus(); return; }
  if(it.kind==='date' && !due){ toast('A date line needs its date'); const e = $('#fuEDue'); if(e) e.focus(); return; }
  F.edit = null;
  return write(id, Object.assign({text:text.trim(), job, jobId:jobId(job)}, it.kind==='date' ? {start:due} : {due:due || null}));
};
F.remove = async function(id){
  const it = F.items.get(id); if(!it || !mine(it)) return;
  if(!(await askSure('Remove this line?', '"' + String(it.text||'').slice(0, 120) + '" comes off the list for good.', 'Remove'))) return;
  F.edit = null;
  if(await write(id, null)) toast('Removed');
};

/* ---------- the page ---------- */
F.wire = function(el){
  if(!el.querySelector('.fu')) return;
  const on = (sel, ev, fn) => el.querySelectorAll(sel).forEach(x=>x[ev] = fn);
  on('[data-fuchk]', 'onclick', e=>F.toggle(e.currentTarget.dataset.fuchk));
  on('[data-fukind]', 'onclick', e=>{ F.kind = e.currentTarget.dataset.fukind; redraw(); const t = $('#fuText'); if(t) t.focus(); });
  on('[data-fuedit]', 'onclick', e=>{ F.edit = e.currentTarget.dataset.fuedit; redraw(); const t = $('#fuEText'); if(t) t.focus(); });
  on('[data-fucancel]', 'onclick', ()=>{ F.edit = null; redraw(); });
  on('[data-fudel]', 'onclick', e=>F.remove(e.currentTarget.dataset.fudel));
  on('[data-fujump]', 'onclick', e=>{ const s = document.getElementById(e.currentTarget.dataset.fujump); if(s) s.scrollIntoView({behavior:'smooth', block:'start'}); });
  [['#fuText','text'], ['#fuJob','job'], ['#fuDue','due']].forEach(([sel, k])=>{ const x = el.querySelector(sel); if(x) x.oninput = x.onchange = ()=>{ F.draft[k] = x.value; }; });
  const add = el.querySelector('#fuAdd'); if(add) add.onsubmit = e=>{ e.preventDefault(); F.add(); };
  const ed = el.querySelector('.fuedit'); if(ed) ed.onsubmit = e=>{ e.preventDefault(); F.saveEdit(ed.dataset.fusave); };
  const hd = el.querySelector('#fuHide'); if(hd) hd.onclick = ()=>{ F.hide = !F.hide; try{ localStorage.setItem('apFuHideDone', F.hide ? '1' : '0'); }catch(_){} redraw(); };
};
/* how many are open, on the Estimating button and the phone's Estimate tab */
F.badge = function(){
  const n = F.loaded ? F.openCount() : 0;
  [$('#btnEst'), document.querySelector('#iostab [data-t=est]')].forEach(b=>{ if(!b) return;
    let s = b.querySelector('.fuN'); if(!s){ s = document.createElement('span'); s.className = 'fuN'; b.appendChild(s); }
    s.textContent = n ? String(n) : ''; s.hidden = !n; s.title = n ? n + (n===1 ? ' open follow-up' : ' open follow-ups') : ''; });
};
F.start = function(){
  if(F.started || !Est.allowed()) return;
  F.started = true;
  col().onSnapshot(snap=>{
    snap.docChanges().forEach(ch=>{ if(ch.type==='removed') F.items.delete(ch.doc.id); else F.items.set(ch.doc.id, ch.doc.data()); });
    F.loaded = true; F.badge(); Est.render();
  }, err=>{ console.warn('follow-ups:', err.message); F.loaded = true; Est.render(); });
  Est.col('meta').doc('followups').onSnapshot(s=>{ F.meta = s.exists ? s.data() : null; Est.render(); }, ()=>{});
};
return F;
})();
