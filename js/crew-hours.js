/* ==========================================================================
   v1.00 CREW & AUTO HOURS (job > Labor tab, awarded jobs)
   1 Set the job's work schedule: which days, hours a day. Nothing fills before this is saved.
   2 Assign people (from Settings > Contacts, or typed). Each has a rate class, a first day,
     an optional last day and optional own hours a day.
   3 Every assigned workday, up through today, becomes a normal Labor Hours line (j.labor), so
     labor cost and Job financials pick it up with no second set of books.
   Weekends: off unless Sat / Sun is turned on for the job, or hours are typed into a weekend
   cell of the week grid. Weekend hours are always Overtime lines and are totalled apart.
   Data on the job: j.crew = {set, on, days:[0-6], hrs, wkHrs,
     members:[{id, cid, name, empId, cls, start, end, hrs, thru, off:[dates]}]}
   A filled line carries crew:<member id>. m.thru = last day already filled, so a line the user
   deletes is not put back. m.off = coming days marked off in the grid.
   ========================================================================== */
(function(){
const C = window.Crew = {week:null, edit:false, draft:null, pick:null};
const $1 = s => document.querySelector(s);
const uid = () => 'cw' + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const canEdit = () => !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
const canWrite = () => typeof Cloud==='undefined' || !Cloud.on || (Cloud.ready && Cloud.canEdit());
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
const active = (m,d) => m.start && d>=m.start && (!m.end || d<=m.end);
const sortLabor = j => { j.labor = j.labor.map((r,i)=>[r,i]).sort((a,b)=>(a[0].date||'9999').localeCompare(b[0].date||'9999') || a[1]-b[1]).map(x=>x[0]); };
/* one day's lines: a weekend day is all overtime; a weekday is straight time up to the job's "OT after" hours, the rest overtime */
const newRows = (c,m,d,h) => { const wk = isWk(d), lim = otAfter(c), st = wk ? 0 : Math.min(h, lim), ot = Math.round((h-st)*100)/100, o = [];
  const row = (tt,hrs,notes) => ({date:d, cls:m.cls, employee:m.name, timeType:tt, hours:hrs, notes, crew:m.id});
  if(st>0) o.push(row('Straight Time', st, ''));
  if(ot>0) o.push(row('Overtime', ot, wk ? 'Weekend OT' : `Over ${fh(lim)} h`));
  return o; };
/* a day the grid can edit: nothing yet, or only crew lines with at most one straight-time and one overtime line */
const simple = R => R.every(r=>r.crew) && R.filter(r=>r.timeType==='Overtime').length<=1 && R.filter(r=>r.timeType!=='Overtime').length<=1;
const planned = (c,m,d) => !c.days.includes(dow(d)) || (m.off||[]).includes(d) ? 0 : isWk(d) ? (+c.wkHrs||+c.hrs||0) : (+m.hrs||+c.hrs||0);

/* ---------------- filling ---------------- */
function fillRange(j, m, from, to){
  const c = j.crew; let n = 0;
  if(!from || !to || from>to) return 0;
  if(D(to)-D(from) > 800*864e5) from = add(to,-800);
  for(let d = from; d<=to; d = add(d,1)){
    if(!active(m,d)) continue;
    const h = planned(c,m,d); if(!(h>0) || !m.cls) continue;
    if(rowsFor(j,m,d).length) continue;
    j.labor.push(...newRows(c,m,d,h)); n++;
  }
  return n;
}
function fillJob(j){
  const c = j && j.crew; if(!c || !c.set || !c.on || !awarded(j) || !Array.isArray(j.labor)) return 0;
  let upto = todayL(); if(j.completedDate && j.completedDate<upto) upto = j.completedDate;
  let n = 0;
  (c.members||[]).forEach(m=>{
    if(!m.start || !m.cls) return;
    const from = m.thru ? add(m.thru,1) : m.start, to = m.end && m.end<upto ? m.end : upto;
    if(from>to) return;
    n += fillRange(j, m, from, to); m.thru = to;
    if(m.off) m.off = m.off.filter(d=>d>to);
  });
  if(n) sortLabor(j);
  return n;
}
C.sweep = function(){
  if(!canWrite() || typeof Store==='undefined' || !Array.isArray(Store.jobs)) return 0;
  let n = 0; Store.jobs.forEach(j=>{ if(j.crew) n += fillJob(j); });
  if(n) Store.save();
  return n;
};

/* ---------------- numbers ---------------- */
function stats(j){
  const o = {st:0, wk:0, ot:0};
  (j.labor||[]).forEach(r=>{ const h = +r.hours||0;
    if(r.timeType!=='Overtime') o.st += h; else if(r.date && isWk(r.date)) o.wk += h; else o.ot += h; });
  return o;
}
function cellOf(j,m,d){ const R = rowsFor(j,m,d);
  return {R, h:R.reduce((a,r)=>a+(+r.hours||0),0), ot:R.some(r=>r.timeType==='Overtime')}; }

/* ---------------- the panel ---------------- */
function schedText(c){
  const wd = ORDER.filter(x=>x>=1 && x<=5 && c.days.includes(x)), we = [6,0].filter(x=>c.days.includes(x));
  const run = wd.length===5 ? 'Mon to Fri' : wd.map(x=>DN[x]).join(', ') || 'No weekdays';
  return `<b>${run}</b> · <b>${fh(c.hrs)} h</b> a day · OT after ${fh(otAfter(c))} h · ${we.length ? `<b>${we.map(x=>DN[x]).join(' + ')}</b> at OT, ${fh(c.wkHrs||c.hrs)} h` : 'weekends off'}`;
}
function schedForm(j){
  const c = own(j), d = C.draft || (C.draft = {days:c.days.slice(), hrs:c.hrs, wkHrs:c.wkHrs||c.hrs, otAfter:otAfter(c)});
  const we = d.days.includes(6) || d.days.includes(0);
  const is = (days,h) => d.days.filter(x=>x>=1&&x<=5).sort().join()===days && +d.hrs===h;
  return `<div class="crbox ${c.set?'':'need'}">
    <div><div class="crlbl">Quick pick</div>
      <div class="crdays"><button type="button" class="crday pre ${is('1,2,3,4,5',8)?'on':''}" data-crpre="58">5 / 8s<small>Mon to Fri</small></button><button type="button" class="crday pre ${is('1,2,3,4',10)?'on':''}" data-crpre="410">4 / 10s<small>Mon to Thu</small></button></div></div>
    <div><div class="crlbl">Work days on this job</div>
      <div class="crdays">${ORDER.map(x=>`${x===6?'<span class="crgap"></span>':''}<button type="button" class="crday ${x===6||x===0?'wk':''} ${d.days.includes(x)?'on':''}" data-crday="${x}" aria-pressed="${d.days.includes(x)}">${DN[x]}${x===6||x===0?'<small>OT</small>':''}</button>`).join('')}</div></div>
    <div class="crrow">
      <div class="crf"><label for="crHrs">Hours a weekday</label><input class="crin num" id="crHrs" type="number" inputmode="decimal" min="0" max="24" step="any" value="${esc(d.hrs)}"></div>
      <div class="crf"><label for="crOt">OT after (hours a day)</label><input class="crin num" id="crOt" type="number" inputmode="decimal" min="1" max="24" step="any" value="${esc(d.otAfter)}"></div>
      ${we ? `<div class="crf"><label for="crWk">Hours a weekend day (OT)</label><input class="crin num" id="crWk" type="number" inputmode="decimal" min="0" max="24" step="any" value="${esc(d.wkHrs)}"></div>` : ''}
      <div class="btns" style="margin-left:auto">${c.set ? '<button type="button" class="btn sm" data-crcancel>Cancel</button>' : ''}<button type="button" class="btn primary" data-crsave>${c.set ? 'Save schedule' : 'Save schedule and start auto hours'}</button></div>
    </div>
    <div class="crfoot">${c.set ? 'A new schedule applies from the next day that fills. Days already filled stay as they are.' : 'Hours do not fill until this is saved. Saturday and Sunday stay off unless you turn them on here. Weekday hours past the OT after number, and all weekend hours, go in at the overtime rate.'}</div>
  </div>`;
}
function memberRows(j, ed){
  const c = own(j), CL = classes(j), t = todayL();
  if(!c.members.length) return `<div class="crempty">${ed ? 'Nobody is assigned yet. Press <b>Assign people</b> to pick the crew for this job.' : 'Nobody is assigned to this job yet.'}</div>`;
  const dis = ed ? '' : 'disabled';
  return `<div class="crmem"><div class="crm hd"><span>Person</span><span>Rate class</span><span>First day</span><span>Last day</span><span>Hrs / day</span><span></span></div>
    ${c.members.map((m,i)=>{ const x = (typeof Contacts!=='undefined' && Contacts.find(m.name)) || m, done = m.end && m.end<t;
      return `<div class="crm ${done?'done':''}">
        <div class="crwho"><span class="crav">${esc(typeof Contacts!=='undefined' ? Contacts.initials(m) : (m.name||'?')[0])}</span><div><b>${esc(m.name)}</b><span>${esc([m.empId||x.empId ? 'ID ' + (m.empId||x.empId) : '', done ? 'Off this job since ' + md(m.end) : m.start>t ? 'Starts ' + md(m.start) : ''].filter(Boolean).join(' · ') || (x.role||''))}</span></div></div>
        <div><label>Rate class</label><select class="crin ${m.cls?'':'bad'}" data-crm="${i}" data-k="cls" data-ck="m${i}cls" ${dis}>${m.cls && CL.includes(m.cls) ? '' : `<option value="">${m.cls ? esc(m.cls) : 'Pick a class'}</option>`}${CL.map(o=>`<option ${o===m.cls?'selected':''}>${esc(o)}</option>`).join('')}</select></div>
        <div><label>First day</label><input class="crin" type="date" data-crm="${i}" data-k="start" data-ck="m${i}start" value="${esc(m.start||'')}" ${dis}></div>
        <div><label>Last day</label><input class="crin" type="date" data-crm="${i}" data-k="end" data-ck="m${i}end" value="${esc(m.end||'')}" ${dis}></div>
        <div><label>Hrs / day</label><input class="crin num" style="width:100%" type="number" inputmode="decimal" min="0" max="24" step="any" data-crm="${i}" data-k="hrs" data-ck="m${i}hrs" value="${m.hrs?esc(m.hrs):''}" placeholder="${esc(fh(c.hrs))}" ${dis}></div>
        ${ed ? `<button type="button" class="crx credit" data-crrm="${i}" title="Take ${esc(m.name)} off this job" aria-label="Take ${esc(m.name)} off this job">✕</button>` : '<span></span>'}
      </div>`; }).join('')}</div>`;
}
function weekGrid(j, ed){
  const c = own(j), t = todayL(), w0 = C.week || (C.week = monday(t)), days = [0,1,2,3,4,5,6].map(i=>add(w0,i));
  if(!c.members.length) return '';
  const tot = days.map(()=>0); let sST = 0, sOT = 0;
  const body = c.members.map((m,i)=>{ let st = 0, ot = 0;
    const tds = days.map((d,k)=>{ const x = cellOf(j,m,d), wk = isWk(d);
      x.R.forEach(r=>{ const h = +r.hours||0; if(r.timeType==='Overtime') ot += h; else st += h; }); tot[k] += x.h;
      const ghost = !x.R.length && c.set && c.on && d>t && active(m,d) ? planned(c,m,d) : 0;
      const cls = `${wk?'wk':''} ${d===t?'td':''}`;
      if(!simple(x.R)) return `<td class="${cls}"><span class="crmulti" title="${x.R.length} lines on this day. Change them in the list below.">${fh(x.h)}</span></td>`;
      const sp = x.R.length>1 ? x.R.map(r=>`${fh(r.hours)} ${r.timeType==='Overtime'?'OT':'ST'}`).join(' + ') : '';
      return `<td class="${cls}"><input class="crc ${x.ot?'otc':''}" type="number" inputmode="decimal" min="0" max="24" step="any" data-crc="${i}" data-d="${d}" data-ck="c${i}_${d}" value="${x.R.length?esc(Math.round(x.h*100)/100):''}" ${sp?`title="${sp}"`:''} placeholder="${ghost?fh(ghost):(d>t && active(m,d) && (m.off||[]).includes(d) ? 'off' : '')}" aria-label="${esc(m.name)} ${DN[dow(d)]} ${md(d)} hours${wk?' (overtime)':''}" ${ed?'':'disabled'}></td>`; }).join('');
    sST += st; sOT += ot;
    return `<tr><td class="nm" title="${esc(m.name)}">${esc(m.name)}</td>${tds}<td class="sum">${fh(st)}</td><td class="sum ot">${ot?fh(ot):''}</td></tr>`; }).join('');
  return `<div class="crwk"><div class="crlbl" style="margin:0">Week by day</div>
      <div class="crnav"><button type="button" class="btn sm" data-crwk="-7" aria-label="Week before">‹</button><b>${md(days[0])} to ${md(days[6])}</b><button type="button" class="btn sm" data-crwk="7" aria-label="Week after">›</button>${w0===monday(t)?'':'<button type="button" class="btn sm" data-crwk="0">This week</button>'}</div></div>
    <div class="crgrid"><table><thead><tr><th class="nm">Person</th>${days.map(d=>`<th class="${isWk(d)?'wk':''}"><b>${DN[dow(d)]}</b>${md(d)}</th>`).join('')}<th>ST</th><th>OT</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td class="nm">Total</td>${days.map((d,k)=>`<td class="${isWk(d)?'wk':''}">${tot[k]?fh(tot[k]):''}</td>`).join('')}<td class="sum">${fh(sST)}</td><td class="sum ot">${sOT?fh(sOT):''}</td></tr></tfoot></table></div>
    <div class="crfoot">${ed ? 'Type the total hours for the day in any box. Clear a box for a day off. Hours past the OT after number, and any hours on a Saturday or Sunday, go in as overtime. Faded numbers are coming days that will fill by themselves.' : 'Faded numbers are coming days that will fill by themselves.'}</div>`;
}
function panel(j){
  const c = j.crew || blank(), ed = canEdit(), s = stats(j), thru = (c.members||[]).map(m=>m.thru||'').sort().pop();
  const head = !c.set ? 'Set the work days and hours first. Hours start filling after that.'
    : `${schedText(c)}${c.on ? (thru ? ` · filled through <b>${md(thru)}</b>` : '') : ' · <b>auto hours are off</b>'}`;
  return `<div id="crewPanel">
    <div class="crhead"><div><h5>Crew &amp; auto hours</h5><div class="crsub">${head}</div></div>
      <div class="btns credit">${c.set && ed ? `<label class="crsw" title="Turn off to stop filling hours on this job"><input type="checkbox" id="crOn" ${c.on?'checked':''}><i></i>Auto hours</label>` : ''}
        ${c.set && ed && !C.edit ? '<button type="button" class="btn sm" data-credit>Edit schedule</button>' : ''}
        ${ed ? '<button type="button" class="btn primary sm" data-crassign>+ Assign people</button>' : ''}</div></div>
    ${ed && (!c.set || C.edit) ? schedForm(j) : ''}
    <div class="crstats"><div class="crstat"><span>Straight time</span><b>${fh(s.st)} h</b></div>
      <div class="crstat ot"><span>Weekend OT</span><b>${fh(s.wk)} h</b></div>
      ${s.ot ? `<div class="crstat ot"><span>Weekday OT</span><b>${fh(s.ot)} h</b></div>` : ''}
      <div class="crstat"><span>On this job now</span><b>${(c.members||[]).filter(m=>active(m,todayL())).length}</b></div></div>
    ${memberRows(j, ed)}
    ${weekGrid(j, ed)}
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
function setCell(j, m, d, raw){
  const v = raw==='' ? 0 : +raw, R = rowsFor(j,m,d), c = own(j);
  if(!(v>=0) || v>24){ toast('Hours go from 0 to 24'); return false; }
  if(!simple(R)) return false;
  const drop = r => { const i = j.labor.indexOf(r); if(i>=0) j.labor.splice(i,1); };
  if(v>0){
    if(!m.cls){ toast(`Pick ${m.name}'s rate class first`); return false; }
    const N = newRows(c,m,d,v);                       // re-split the day's total into straight time + overtime
    ['Straight Time','Overtime'].forEach(tt=>{ const old = R.find(r=>(r.timeType==='Overtime')===(tt==='Overtime')), nw = N.find(r=>r.timeType===tt);
      if(old && nw) old.hours = nw.hours; else if(old) drop(old); else if(nw) j.labor.push(nw); });
    sortLabor(j);
    if(m.off) m.off = m.off.filter(x=>x!==d);
  }else{
    R.forEach(drop);
    if(d>(m.thru||'') && c.days.includes(dow(d)) && active(m,d)){ m.off = m.off||[]; if(!m.off.includes(d)) m.off.push(d); }
  }
  return true;
}
function wire(j){
  const P = $1('#crewPanel'); if(!P) return;
  const c = own(j), all = (s,fn) => P.querySelectorAll(s).forEach(fn);
  all('[data-crday]', b=>b.onclick = ()=>{ const x = +b.dataset.crday, d = C.draft; grab();
    d.days = d.days.includes(x) ? d.days.filter(y=>y!==x) : d.days.concat(x); redraw(j); });
  const grab = () => { const d = C.draft; if(!d) return; const h = $1('#crHrs'), w = $1('#crWk'), o = $1('#crOt'); if(h) d.hrs = h.value; if(w) d.wkHrs = w.value; if(o) d.otAfter = o.value; };
  all('[data-crpre]', b=>b.onclick = ()=>{ const d = C.draft, four = b.dataset.crpre==='410', we = d.days.filter(x=>x===6||x===0); grab();
    d.days = (four ? [1,2,3,4] : [1,2,3,4,5]).concat(we); d.hrs = four ? 10 : 8; d.otAfter = four ? 10 : 8; redraw(j); });
  all('[data-crsave]', b=>b.onclick = ()=>{ grab(); const d = C.draft, h = +d.hrs, w = +d.wkHrs || h, oa = +d.otAfter;
    if(!d.days.length) return toast('Pick at least one work day');
    if(!(h>0) || h>24) return toast('Enter the hours a day (up to 24)');
    if(!(w>0) || w>24) return toast('Enter the weekend hours a day (up to 24)');
    if(!(oa>0) || oa>24) return toast('Enter the hours a day before OT starts (8 for most jobs)');
    const first = !c.set;
    Object.assign(c, {days:ORDER.filter(x=>d.days.includes(x)), hrs:h, wkHrs:w, otAfter:oa, set:true});
    if(first) c.on = true;
    C.edit = false; C.draft = null; changed();
    toast(first ? (c.members.length ? 'Schedule saved. Auto hours are on.' : 'Schedule saved. Now assign people.') : 'Schedule saved'); });
  all('[data-crcancel]', b=>b.onclick = ()=>{ C.edit = false; C.draft = null; redraw(j); });
  all('[data-credit]', b=>b.onclick = ()=>{ C.edit = true; C.draft = null; redraw(j); });
  const on = $1('#crOn'); if(on) on.onchange = ()=>{ c.on = on.checked;
    if(c.on){ const y = add(todayL(),-1); c.members.forEach(m=>{ if(m.thru && m.thru<y) m.thru = y; }); }   // days missed while off are not back-filled
    changed(); toast(c.on ? 'Auto hours on. Filling starts today.' : 'Auto hours off for this job'); };
  all('[data-crassign]', b=>b.onclick = ()=>openPick(j));
  all('[data-crwk]', b=>b.onclick = ()=>{ const n = +b.dataset.crwk; C.week = n ? add(C.week || monday(todayL()), n) : monday(todayL()); redraw(j); });
  all('[data-crrm]', b=>b.onclick = async ()=>{ const m = c.members[+b.dataset.crrm]; if(!m) return;
    if(!await askSure(`Take ${m.name} off this job?`, 'The hours already on the job stay in the list. No more hours fill in for them. To keep them on the list with a last day, set Last day instead.', 'Take off')) return;
    c.members.splice(c.members.indexOf(m),1); changed(); toast(`${m.name} taken off the job`); });
  all('[data-crm]', el=>el.onchange = ()=>{ const m = c.members[+el.dataset.crm], k = el.dataset.k; if(!m) return;
    if(k==='cls'){ if(!el.value) return; m.cls = el.value; remember(m); }
    if(k==='hrs'){ const v = el.value==='' ? 0 : +el.value; if(!(v>=0) || v>24){ toast('Hours go from 0 to 24'); el.value = m.hrs||''; return; } if(v) m.hrs = v; else delete m.hrs; }
    if(k==='end'){ if(el.value && m.start && el.value<m.start){ toast('Last day is before the first day'); el.value = m.end||''; return; } if(el.value) m.end = el.value; else delete m.end; }
    if(k==='start'){ if(!el.value){ el.value = m.start||''; return; }
      if(m.end && el.value>m.end){ toast('First day is after the last day'); el.value = m.start||''; return; }
      const was = m.start; m.start = el.value;
      if(m.thru && was && m.start<was && c.set && c.on){ const to = add(was,-1)<m.thru ? add(was,-1) : m.thru; if(fillRange(j, m, m.start, to)) sortLabor(j); } }   // an earlier first day fills the gap
    commit(); });
  all('[data-crc]', el=>{ el.onchange = ()=>{ const m = c.members[+el.dataset.crc]; if(!m) return;
      if(!setCell(j, m, el.dataset.d, el.value.trim())){ const x = cellOf(j,m,el.dataset.d); el.value = x.R.length ? Math.round(x.h*100)/100 : ''; return; }
      commit(); };
    el.onfocus = ()=>{ try{ el.select(); }catch(_){} }; });
}
function redraw(j){ const P = $1('#crewPanel'); if(!P) return; const a = document.activeElement, k = a && a.dataset ? a.dataset.ck : '';
  P.outerHTML = panel(j); wire(j); if(k){ const el = $1(`#crewPanel [data-ck="${k}"]`); if(el) el.focus(); } }

/* ---------------- assign people ---------------- */
function openPick(j){
  if(!canEdit()) return toast('Your login can look at the crew but not change it.');
  C.pick = {q:'', sel:new Map(), start:todayL(), name:'', cls:''};
  drawPick(j); $1('#crewPick').classList.add('open');
}
function drawPick(j){
  const p = C.pick, c = own(j), CL = classes(j), box = $1('#crewPickBox'), t = todayL();
  const list = typeof Contacts!=='undefined' ? Contacts.sorted().filter(x=>x.name && Contacts.match(x, p.q)) : [];
  const has = typeof Contacts!=='undefined' && Contacts.all().length;
  const onJob = x => c.members.some(m=>(m.cid ? m.cid===x.id : same(m.name, x.name)) && (!m.end || m.end>=t));
  const clsSel = (v, attr) => `<select ${attr} class="${v?'':'bad'}" aria-label="Rate class"><option value="">Pick a class</option>${CL.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  const n = p.sel.size + (p.name.trim() ? 1 : 0);
  box.innerHTML = `<h3>Assign people to ${esc(j.name||'this job')}</h3>
    <div class="cprow"><div class="f"><label class="l" for="cpStart">First day on this job</label><input type="date" id="cpStart" value="${esc(p.start)}"></div>
      ${has ? `<div class="f"><label class="l" for="cpQ">Find</label><input type="search" id="cpQ" placeholder="Name, ID or role" value="${esc(p.q)}"></div>` : ''}</div>
    <div class="cplist">${list.length ? list.map(x=>{ const off = onJob(x), s = p.sel.get(x.id);
        return `<label class="cpi ${off?'off':''}"><input type="checkbox" data-cp="${esc(x.id)}" ${off?'disabled':''} ${s!==undefined?'checked':''}>
          <div><b>${esc(x.name)}</b><span>${esc(off ? 'Already on this job' : Contacts.sub(x))}</span></div>
          ${s!==undefined ? clsSel(s, `data-cpcls="${esc(x.id)}"`) : '<span></span>'}</label>`; }).join('')
      : `<div class="cpempty">${has ? 'Nobody matches that.' : 'The Contacts list is empty. Load the crew in Settings, Contacts, Import list, or type a name below.'}</div>`}</div>
    <div class="cprow"><div class="f"><label class="l" for="cpName">Someone not in Contacts</label><input type="text" id="cpName" placeholder="Name" value="${esc(p.name)}"></div>
      <div class="f"><label class="l">Rate class</label>${clsSel(p.cls, 'id="cpCls"')}</div></div>
    <div class="note">If the first day is in the past, their workdays from then through today fill in when you press Assign${c.set && c.on ? '' : ' (once the schedule is saved and auto hours are on)'}.</div>
    <div class="cpbtns"><button type="button" class="btn" id="cpCancel">Cancel</button><button type="button" class="btn primary" id="cpGo">${n ? `Assign ${n} ${n>1?'people':'person'}` : 'Assign'}</button></div>`;
  const M = $1('#crewPick'), close = () => { M.classList.remove('open'); C.pick = null; };
  M.onclick = e => { if(e.target===M) close(); };
  $1('#cpCancel').onclick = close;
  $1('#cpStart').onchange = e => { p.start = e.target.value || todayL(); };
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
      if(c.members.some(m=>same(m.name,nm) && (!m.end || m.end>=t)) || addL.some(m=>same(m.name,nm))) return toast(`${nm} is already on this job`);
      addL.push({id:uid(), name:nm, cls:p.cls, start:p.start}); }
    if(!addL.length) return toast('Check the people to assign');
    addL.forEach(m=>{ c.members.push(m); remember(m); });
    close(); changed();
    toast(`${addL.length} ${addL.length>1?'people':'person'} assigned${c.set ? '' : '. Save the schedule to start auto hours.'}`);
  };
}

/* ---------------- into the app ---------------- */
if(typeof LOGS!=='undefined' && LOGS.lab) LOGS.lab.editNum = true;       // hours can be changed right in the Labor Hours list
const _render = render;
render = function(){ try{ C.sweep(); }catch(e){ console.warn('crew hours', e); } return _render.apply(this, arguments); };
const _rd = renderDrawer;
renderDrawer = function(){
  try{ C.sweep(); }catch(e){ console.warn('crew hours', e); }
  const r = _rd.apply(this, arguments);
  try{
    const j = Store.get(openId); if(!j || !awarded(j) || openTab!=='lab') return r;
    if(C.jobId!==j.id){ C.jobId = j.id; C.week = null; C.edit = false; C.draft = null; }
    const wrap = $1('#drawer [data-log="lab"]'); if(!wrap || $1('#crewPanel')) return r;
    wrap.insertAdjacentHTML('beforebegin', panel(j)); wire(j);
  }catch(e){ console.warn('crew panel', e); }
  return r;
};
document.addEventListener('keydown', e=>{ if(e.key==='Escape' && $1('#crewPick').classList.contains('open')){ e.stopPropagation(); $1('#crewPick').classList.remove('open'); C.pick = null; } }, true);
C.test = {fillJob, fillRange, setCell, newRows, stats, planned, monday, add, iso, panel};
/* v1.15: the week grid and one-cell change, for the foreman's job page and for filing a foreman's hours (js/foreman.js) */
C.grid = weekGrid; C.setCell = setCell; C.monday = monday; C.addDays = add; C.today = todayL;
})();
