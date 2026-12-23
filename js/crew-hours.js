/* ==========================================================================
   CREW (job > Labor tab, awarded jobs)
   v1.00 to v1.14: a work schedule per job filled each person's hours by itself ("auto hours").
   v1.15: auto hours are gone. Hours are typed on the job's time sheet (js/timesheet.js), one box per person per day, and
   each box still becomes normal Labor Hours lines (j.labor), so labor cost and Job financials pick them up as before.
   What stays here: the people on the job (from Settings > Contacts, or typed) with their rate class, and how one box
   becomes a Labor Hours line (C.setCell). Nothing is split by the app: straight time, overtime and double time are each
   saved as typed (Nick, 2026-12-23). j.crew.otAfter from older saves is left alone and does nothing.
   Data on the job: j.crew = {otAfter, members:[{id, cid, name, empId, cls, start}]}. A line typed for a person carries
   crew:<member id>. Jobs saved by older versions also hold set, on, days, hrs, wkHrs and, on a member, end, hrs, thru, off:
   they are left as they are and no longer do anything. Nothing fills by itself any more.
   ========================================================================== */
(function(){
const C = window.Crew = {week:null, pick:null};
const $1 = s => document.querySelector(s);
const uid = () => 'cw' + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const canEdit = () => !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const D = s => new Date(s + 'T00:00:00');
const todayL = () => C._today || iso(new Date());        // local day (the app's today() is UTC)
const add = (s,n) => { const d = D(s); d.setDate(d.getDate()+n); return iso(d); };
const dow = s => D(s).getDay();
const isWk = s => { const w = dow(s); return w===0 || w===6; };
const monday = s => add(s, -((dow(s)+6)%7));
const DN = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], ORDER = [1,2,3,4,5,6,0];
const md = s => D(s).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const fh = v => { v = Math.round((+v||0)*100)/100; return v.toLocaleString('en-US'); };
const same = (a,b) => String(a||'').trim().toLowerCase() === String(b||'').trim().toLowerCase();
const awarded = j => j && j.bidStatus==='Awarded';
const blank = () => ({set:false, on:false, days:[1,2,3,4,5], hrs:8, wkHrs:8, otAfter:8, members:[]});
const otAfter = c => +c.otAfter>0 ? +c.otAfter : 8;
const own = j => j.crew || (j.crew = blank());
const classes = j => jobRates(j).list.map(r=>r.cls);
const rowsFor = (j,m,d) => j.labor.filter(r=>r.date===d && (r.crew ? r.crew===m.id : same(r.employee, m.name)));
const sortLabor = j => { j.labor = j.labor.map((r,i)=>[r,i]).sort((a,b)=>(a[0].date||'9999').localeCompare(b[0].date||'9999') || a[1]-b[1]).map(x=>x[0]); };
/* one line of a person's day. Straight time and overtime are typed apart: nothing is split by the app (Nick, 2026-12-23) */
const newRow = (m,d,tt,h) => ({date:d, cls:m.cls, employee:m.name, timeType:tt, hours:h, notes:'', crew:m.id});
/* a day the grid can edit: nothing yet, or only crew lines with at most one straight-time and one overtime line */
const kind = r => r.timeType==='Overtime' ? 'Overtime' : r.timeType==='Double Time' ? 'Double Time' : 'Straight Time';
const simple = R => R.every(r=>r.crew) && ['Straight Time','Overtime','Double Time'].every(k=>R.filter(r=>kind(r)===k).length<=1);

/* ---------------- numbers ---------------- */
function stats(j){
  const o = {st:0, ot:0, dt:0};
  (j.labor||[]).forEach(r=>{ const h = +r.hours||0, k = kind(r); if(k==='Overtime') o.ot += h; else if(k==='Double Time') o.dt += h; else o.st += h; });
  return o;
}
function cellOf(j,m,d){ const R = rowsFor(j,m,d);
  const of = k => Math.round(R.reduce((a,r)=>a+(kind(r)===k ? +r.hours||0 : 0),0)*100)/100, th = of('Overtime'), dt = of('Double Time');
  return {R, h:R.reduce((a,r)=>a+(+r.hours||0),0), st:of('Straight Time'), th, dt, ot:th>0 || dt>0}; }

/* ---------------- the panel ---------------- */
function memberRows(j, ed){
  const c = own(j), CL = classes(j);
  if(!c.members.length) return `<div class="crempty">${ed ? 'Nobody is on this job yet. Press <b>Assign people</b> to pick the crew, then type their hours on the time sheet.' : 'Nobody is on this job yet.'}</div>`;
  const dis = ed ? '' : 'disabled';
  return `<div class="crmem"><div class="crm s3 hd"><span>Person</span><span>Rate class</span><span></span></div>
    ${c.members.map((m,i)=>{ const x = (typeof Contacts!=='undefined' && Contacts.find(m.name)) || m;
      return `<div class="crm s3">
        <div class="crwho"><span class="crav">${esc(typeof Contacts!=='undefined' ? Contacts.initials(m) : (m.name||'?')[0])}</span><div><b>${esc(m.name)}</b><span>${esc([m.empId||x.empId ? 'ID ' + (m.empId||x.empId) : '', x.role||''].filter(Boolean).join(' · '))}</span></div></div>
        <div><label>Rate class</label><select class="crin ${m.cls?'':'bad'}" data-crm="${i}" data-k="cls" data-ck="m${i}cls" ${dis}>${m.cls && CL.includes(m.cls) ? '' : `<option value="">${m.cls ? esc(m.cls) : 'Pick a class'}</option>`}${CL.map(o=>`<option ${o===m.cls?'selected':''}>${esc(o)}</option>`).join('')}</select></div>
        ${ed ? `<button type="button" class="crx credit" data-crrm="${i}" title="Take ${esc(m.name)} off this job" aria-label="Take ${esc(m.name)} off this job">✕</button>` : '<span></span>'}
      </div>`; }).join('')}</div>`;
}
function weekGrid(j, ed){
  const c = own(j), t = todayL(), w0 = C.week || (C.week = monday(t)), days = [0,1,2,3,4,5,6].map(i=>add(w0,i));
  if(!c.members.length) return '';
  const tot = days.map(()=>0); let sST = 0, sOT = 0;
  const body = c.members.map((m,i)=>{ let st = 0, ot = 0;
    const tds = days.map((d,k)=>{ const x = cellOf(j,m,d), wk = isWk(d);
      x.R.forEach(r=>{ const h = +r.hours||0; if(kind(r)==='Straight Time') st += h; else ot += h; }); tot[k] += x.h;
      const cls = `${wk?'wk':''} ${d===t?'td':''}`;
      if(!simple(x.R) || x.ot) return `<td class="${cls}"><span class="crmulti" title="${x.R.length} lines on this day. Change them on the time sheet.">${fh(x.h)}</span></td>`;
      const sp = x.R.length>1 ? x.R.map(r=>`${fh(r.hours)} ${r.timeType==='Overtime'?'OT':'ST'}`).join(' + ') : '';
      return `<td class="${cls}"><input class="crc ${x.ot?'otc':''}" type="number" inputmode="decimal" min="0" max="24" step="any" data-crc="${i}" data-d="${d}" data-ck="c${i}_${d}" value="${x.R.length?esc(Math.round(x.h*100)/100):''}" ${sp?`title="${sp}"`:''} aria-label="${esc(m.name)} ${DN[dow(d)]} ${md(d)} hours${wk?' (overtime)':''}" ${ed?'':'disabled'}></td>`; }).join('');
    sST += st; sOT += ot;
    return `<tr><td class="nm" title="${esc(m.name)}">${esc(m.name)}</td>${tds}<td class="sum">${fh(st)}</td><td class="sum ot">${ot?fh(ot):''}</td></tr>`; }).join('');
  return `<div class="crwk"><div class="crlbl" style="margin:0">Week by day</div>
      <div class="crnav"><button type="button" class="btn sm" data-crwk="-7" aria-label="Week before">‹</button><b>${md(days[0])} to ${md(days[6])}</b><button type="button" class="btn sm" data-crwk="7" aria-label="Week after">›</button>${w0===monday(t)?'':'<button type="button" class="btn sm" data-crwk="0">This week</button>'}</div></div>
    <div class="crgrid"><table><thead><tr><th class="nm">Person</th>${days.map(d=>`<th class="${isWk(d)?'wk':''}"><b>${DN[dow(d)]}</b>${md(d)}</th>`).join('')}<th>ST</th><th>OT</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td class="nm">Total</td>${days.map((d,k)=>`<td class="${isWk(d)?'wk':''}">${tot[k]?fh(tot[k]):''}</td>`).join('')}<td class="sum">${fh(sST)}</td><td class="sum ot">${sOT?fh(sOT):''}</td></tr></tfoot></table></div>
    ${ed ? '<div class="crfoot">Type the straight time hours for the day in any box. Clear a box for a day off. Overtime and double time are typed on the time sheet.</div>' : ''}`;
}
function panel(j){
  const c = j.crew || blank(), ed = canEdit(), s = stats(j), ts = typeof TS!=='undefined';
  return `<div id="crewPanel">
    <div class="crhead"><div><h5>Crew</h5><div class="crsub">${ts ? 'Hours are typed on the <b>time sheet</b>, straight time, overtime and double time as you type them. They land in the list below.' : 'The people on this job.'}</div></div>
      <div class="btns credit">${ed ? '<button type="button" class="btn sm" data-crassign>+ Assign people</button>' : ''}${ts ? '<button type="button" class="btn primary sm" data-crts="">Time sheet</button>' : ''}</div></div>
    ${ts ? TS.nudge(j) : ''}
    <div class="crstats"><div class="crstat"><span>Straight time</span><b>${fh(s.st)} h</b></div>
      <div class="crstat ot"><span>Overtime</span><b>${fh(s.ot)} h</b></div>
      ${s.dt ? `<div class="crstat ot"><span>Double time</span><b>${fh(s.dt)} h</b></div>` : ''}
      <div class="crstat"><span>People on this job</span><b>${(c.members||[]).length}</b></div></div>
    ${memberRows(j, ed)}
  </div>`;
}

/* ---------------- actions ---------------- */
function commit(){            // save + redraw after focus has moved, then put the cursor back where the user went
  setTimeout(()=>{ const a = document.activeElement, k = a && a.dataset ? a.dataset.ck : '';
    changed();
    if(k){ const el = $1(`#crewPanel [data-ck="${k}"]`); if(el){ el.focus(); if(el.select && el.type==='number') try{ el.select(); }catch(_){} } } }, 0);
}
function remember(m){          // keep the person's rate class on their contact for the next job
  try{ const s = Store.settings; if(!Array.isArray(s.contacts) || !m.cls) return;
    const x = s.contacts.find(x=>m.cid ? x.id===m.cid : same(x.name, m.name)); if(x && x.cls!==m.cls) x.cls = m.cls; }catch(_){}
}
/* one box: a person's straight time, overtime or double time for one day, saved as typed. The other kinds of hours that day are left alone. */
function setCell(j, m, d, raw, tt){
  tt = tt==='Overtime' || tt==='Double Time' ? tt : 'Straight Time';
  const v = raw==='' ? 0 : Math.round(+raw*100)/100, R = rowsFor(j,m,d);
  if(!(v>=0) || v>24){ toast('Hours go from 0 to 24'); return false; }
  if(!simple(R)) return false;
  const old = R.find(r=>kind(r)===tt), other = R.filter(r=>r!==old).reduce((a,r)=>a+(+r.hours||0),0);
  if(v + other > 24){ toast('A day has 24 hours. The hours typed for this day go past that.'); return false; }
  if(v>0){
    if(!m.cls){ toast(`Pick ${m.name}'s rate class first`); return false; }
    if(old) old.hours = v; else { j.labor.push(newRow(m, d, tt, v)); sortLabor(j); }
  }else if(old){ const i = j.labor.indexOf(old); if(i>=0) j.labor.splice(i,1); }
  return true;
}
function wire(j){
  const P = $1('#crewPanel'); if(!P) return;
  const c = own(j), all = (s,fn) => P.querySelectorAll(s).forEach(fn);
  all('[data-crts]', b=>b.onclick = ()=>{ if(typeof TS!=='undefined') TS.open(j, b.dataset.crts || todayL()); });
  all('[data-crassign]', b=>b.onclick = ()=>openPick(j));
  all('[data-crrm]', b=>b.onclick = async ()=>{ const m = c.members[+b.dataset.crrm]; if(!m) return;
    if(!await askSure(`Take ${m.name} off this job?`, 'The hours already on the job stay in the list, and they stay on the time sheets for the weeks they worked.', 'Take off')) return;
    c.members.splice(c.members.indexOf(m),1); changed(); toast(`${m.name} taken off the job`); });
  all('[data-crm]', el=>el.onchange = ()=>{ const m = c.members[+el.dataset.crm], k = el.dataset.k; if(!m) return;
    if(k==='cls'){ if(!el.value) return; m.cls = el.value; remember(m); }
    commit(); });
}
function redraw(j){ const P = $1('#crewPanel'); if(!P) return; const a = document.activeElement, k = a && a.dataset ? a.dataset.ck : '';
  P.outerHTML = panel(j); wire(j); if(k){ const el = $1(`#crewPanel [data-ck="${k}"]`); if(el) el.focus(); } }

/* ---------------- assign people ---------------- */
function openPick(j, after){
  if(!canEdit()) return toast('Your login can look at the crew but not change it.');
  C.pick = {q:'', sel:new Map(), start:todayL(), name:'', cls:'', after};
  drawPick(j); $1('#crewPick').classList.add('open');
}
function drawPick(j){
  const p = C.pick, c = own(j), CL = classes(j), box = $1('#crewPickBox'), t = todayL();
  const list = typeof Contacts!=='undefined' ? Contacts.sorted().filter(x=>x.name && Contacts.match(x, p.q)) : [];
  const has = typeof Contacts!=='undefined' && Contacts.all().length;
  const onJob = x => c.members.some(m=>m.cid ? m.cid===x.id : same(m.name, x.name));
  const clsSel = (v, attr) => `<select ${attr} class="${v?'':'bad'}" aria-label="Rate class"><option value="">Pick a class</option>${CL.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  const n = p.sel.size + (p.name.trim() ? 1 : 0);
  box.innerHTML = `<h3>Assign people to ${esc(j.name||'this job')}</h3>
    ${has ? `<div class="cprow"><div class="f"><label class="l" for="cpQ">Find</label><input type="search" id="cpQ" placeholder="Name, ID or role" value="${esc(p.q)}"></div></div>` : ''}
    <div class="cplist">${list.length ? list.map(x=>{ const off = onJob(x), s = p.sel.get(x.id);
        return `<label class="cpi ${off?'off':''}"><input type="checkbox" data-cp="${esc(x.id)}" ${off?'disabled':''} ${s!==undefined?'checked':''}>
          <div><b>${esc(x.name)}</b><span>${esc(off ? 'Already on this job' : Contacts.sub(x))}</span></div>
          ${s!==undefined ? clsSel(s, `data-cpcls="${esc(x.id)}"`) : '<span></span>'}</label>`; }).join('')
      : `<div class="cpempty">${has ? 'Nobody matches that.' : 'The Contacts list is empty. Load the crew in Settings, Contacts, Import list, or type a name below.'}</div>`}</div>
    <div class="cprow"><div class="f"><label class="l" for="cpName">Someone not in Contacts</label><input type="text" id="cpName" placeholder="Name" value="${esc(p.name)}"></div>
      <div class="f"><label class="l">Rate class</label>${clsSel(p.cls, 'id="cpCls"')}</div></div>
    <div class="note">Their hours are typed on the time sheet.</div>
    <div class="cpbtns"><button type="button" class="btn" id="cpCancel">Cancel</button><button type="button" class="btn primary" id="cpGo">${n ? `Assign ${n} ${n>1?'people':'person'}` : 'Assign'}</button></div>`;
  const M = $1('#crewPick'), close = () => { M.classList.remove('open'); C.pick = null; };
  M.onclick = e => { if(e.target===M) close(); };
  $1('#cpCancel').onclick = close;
  const q = $1('#cpQ'); if(q) q.oninput = ()=>{ p.q = q.value; p.name = $1('#cpName').value; drawPick(j); const z = $1('#cpQ'); z.focus(); z.setSelectionRange(z.value.length, z.value.length); };
  $1('#cpName').oninput = e => { const had = !!p.name.trim(); p.name = e.target.value; if(had !== !!p.name.trim()){ const n2 = p.sel.size + (p.name.trim()?1:0); $1('#cpGo').textContent = n2 ? `Assign ${n2} ${n2>1?'people':'person'}` : 'Assign'; } };
  $1('#cpCls').onchange = e => { p.cls = e.target.value; e.target.classList.toggle('bad', !p.cls); };
  box.querySelectorAll('[data-cp]').forEach(b=>b.onchange = ()=>{ const x = Contacts.all().find(y=>y.id===b.dataset.cp); if(!x) return;
    if(b.checked) p.sel.set(x.id, x.cls && CL.includes(x.cls) ? x.cls : ''); else p.sel.delete(x.id);
    p.name = $1('#cpName').value; drawPick(j); });
  box.querySelectorAll('[data-cpcls]').forEach(s=>{ s.onclick = e=>e.preventDefault(); s.onchange = ()=>{ p.sel.set(s.dataset.cpcls, s.value); s.classList.toggle('bad', !s.value); }; });
  $1('#cpGo').onclick = ()=>{
    const nm = $1('#cpName').value.trim(), addL = [];
    for(const [id, cls] of p.sel){ const x = Contacts.all().find(y=>y.id===id); if(!x) continue;
      if(!cls) return toast(`Pick a rate class for ${x.name}`);
      addL.push({id:uid(), cid:x.id, name:x.name, empId:x.empId||'', cls, start:p.start}); }
    if(nm){ if(!p.cls) return toast(`Pick a rate class for ${nm}`);
      if(c.members.some(m=>same(m.name,nm)) || addL.some(m=>same(m.name,nm))) return toast(`${nm} is already on this job`);
      addL.push({id:uid(), name:nm, cls:p.cls, start:p.start}); }
    if(!addL.length) return toast('Check the people to assign');
    addL.forEach(m=>{ c.members.push(m); remember(m); });
    const after = p.after; close(); changed();
    toast(`${addL.length} ${addL.length>1?'people':'person'} assigned`); if(after) after();
  };
}

/* ---------------- into the app ---------------- */
if(typeof LOGS!=='undefined' && LOGS.lab) LOGS.lab.editNum = true;       // hours can be changed right in the Labor Hours list
const _rd = renderDrawer;
renderDrawer = function(){
  const r = _rd.apply(this, arguments);
  try{
    const j = Store.get(openId); if(!j || !awarded(j) || openTab!=='lab') return r;
    if(C.jobId!==j.id){ C.jobId = j.id; C.week = null; }
    const wrap = $1('#drawer [data-log="lab"]'); if(!wrap || $1('#crewPanel')) return r;
    wrap.insertAdjacentHTML('beforebegin', panel(j)); wire(j);
  }catch(e){ console.warn('crew panel', e); }
  return r;
};
document.addEventListener('keydown', e=>{ if(e.key==='Escape' && $1('#crewPick').classList.contains('open')){ e.stopPropagation(); $1('#crewPick').classList.remove('open'); C.pick = null; } }, true);
/* the week grid and the one-box change, for the time sheet and the other screens that show a crew's week */
C.grid = weekGrid; C.setCell = setCell; C.cellOf = cellOf; C.simple = simple; C.own = own; C.assign = openPick; C.monday = monday; C.addDays = add; C.today = todayL;
C.test = {setCell, stats, monday, add, iso, panel};
})();
