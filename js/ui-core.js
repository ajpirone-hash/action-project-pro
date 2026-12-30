/* ==========================================================================
   UI
   ========================================================================== */
const STATUSES = [
  {k:'Estimating', c:'var(--est)',  d:'Working up the number'},
  {k:'Bid Sent',   c:'var(--sent)', d:'Submitted, waiting to hear back'},
  {k:'Awarded',    c:'var(--won)',  d:'Approved – job tracking unlocked'},
  {k:'Lost',       c:'var(--lost)', d:'Went to someone else'},
  {k:'No Bid',     c:'var(--nobid)',d:'Declined / deferred'},
];
/* v0.93 "Completed" as a job choice. It is NOT a stored bidStatus: a completed job stays Awarded with
   j.completedDate set (same field as "Mark job completed"), so job tracking, billing and CO roll-ups keep working. */
const DONE_STATUS = {k:'Completed', c:'var(--done)', d:'Work finished – job closed out'};
const isDone = j => !!j && j.bidStatus==='Awarded' && !!j.completedDate;
const shownStatus = j => isDone(j) ? 'Completed' : j.bidStatus;
const canComplete = j => !!j && j.bidStatus==='Awarded' && !j.parentId;
const statusOpts = j => { const cur = shownStatus(j);
  return STATUSES.map(s=>`<option ${s.k===cur?'selected':''}>${s.k}</option>`).join('')
    + `<option ${cur==='Completed'?'selected':''} ${canComplete(j)?'':'disabled'}>Completed</option>`; };
const sColor = k => k==='Completed' ? DONE_STATUS.c : (STATUSES.find(s=>s.k===k)||{}).c || '#999';
const PRI = {High:'var(--hi)',Normal:'var(--norm)',Low:'var(--low)'};
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = (n,dec=0) => (n<0?'-':'') + '$' + Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec});
const fdate = s => s ? new Date(s+'T00:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '—';
const today = () => new Date().toISOString().slice(0,10);
/* In-page "Are you sure?" box (browser confirm() pop-ups can be blocked). */
function askSure(title, msg, yesLabel='Delete'){
  return new Promise(res=>{
    $('#askTitle').textContent = title; $('#askMsg').textContent = msg; $('#askYes').textContent = yesLabel;
    const m = $('#ask'); m.classList.add('open'); setTimeout(()=>$('#askNo').focus(),30);
    const done = v=>{ m.classList.remove('open'); m.onclick=null; document.removeEventListener('keydown',key,true); res(v); };
    const key = e=>{ if(e.key==='Escape'){ e.stopPropagation(); done(false); } };
    document.addEventListener('keydown',key,true);
    $('#askYes').onclick = ()=>done(true); $('#askNo').onclick = ()=>done(false);
    m.onclick = e=>{ if(e.target===m) done(false); };
  });
}
function undoToast(msg, onUndo){
  const t = $('#undoToast'); clearTimeout(t._h);
  t.innerHTML = `<span>${esc(msg)}</span><button type="button" class="utbtn">Undo</button>`;
  t.classList.add('show');
  const hide = ()=>{ t.classList.remove('show'); clearTimeout(t._h); };
  t.querySelector('.utbtn').onclick = ()=>{ hide(); onUndo(); };
  t._h = setTimeout(hide, 10000);
}
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2200); }

let filter = 'Active', query = '', sortBy = 'recent', openId = null, openTab = 'mat';

function renderKPIs(){
  const J = topJobs();
  const by = k => J.filter(j=>j.bidStatus===k);
  const sum = a => a.reduce((x,j)=>x+(+j.bidTotal||0),0);
  const won = by('Awarded'), lost = by('Lost'), sent = by('Bid Sent');
  const decided = won.length + lost.length;
  const backlog = won.reduce((a,j)=>a+totals(j).remaining,0);
  // v1.15: a second box, "Waiting on an answer". A tap on either box shows those bids, most urgent first.
  $('#kpis').innerHTML = FollowUp.kpis(J).map(([l,v,s,k])=>`<div class="kpi kpigo" role="button" tabindex="0" data-kpi="${k}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
  $('#kpis').querySelectorAll('[data-kpi]').forEach(el=>{
    const go = ()=>{ if(el.dataset.kpi==='wait'){ filter = 'Bid Sent'; sortBy = 'waiting'; } else { filter = 'Estimating'; sortBy = J.some(j=>FollowUp.dueIn(j)!==null) ? 'due' : 'recent'; }
      if(typeof PM!=='undefined' && document.body.classList.contains('pmon')) PM.hide(); render(); };
    el.onclick = go; el.onkeydown = e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); go(); } };
  });
}

function renderBar(){
  const J = topJobs(), cnt = k => J.filter(j=>shownStatus(j)===k).length;
  const active = J.filter(j=>['Estimating','Bid Sent','Awarded'].includes(shownStatus(j))).length;
  const chips = [['Active',null,active],['All',null,J.length],...STATUSES.map(s=>[s.k,s.c,cnt(s.k)])];
  chips.splice(5, 0, [DONE_STATUS.k, DONE_STATUS.c, cnt('Completed')]);   // right after Awarded
  $('#bar').innerHTML = chips.map(([k,c,n])=>`<button class="chip ${filter===k?'on':''}" data-f="${k}">${c?`<span class="dot" style="background:${c}"></span>`:''}${k}<span class="n">${n}</span></button>`).join('')
    + `<button class="chip trashchip ${filter==='Trash'?'on':''}" data-f="Trash">🗑 Recently deleted<span class="n">${Store.trash.length}</span></button>`
    + `<input class="search" id="q" placeholder="Search name, number, customer, notes, files" title="Looks at job name, SV #, job #, customer, location, description, notes and file names" value="${esc(query)}">`
    + `<select class="sort" id="sort"><option value="recent">Newest first</option><option value="value">Bid value</option><option value="name">Job name</option><option value="priority">Priority</option><option value="waiting">Waiting longest</option><option value="due">Bid due soonest</option></select>`;
  $('#sort').value = sortBy;
  $('#bar').querySelectorAll('.chip').forEach(b=>b.onclick=()=>{filter=b.dataset.f; render();});
  $('#q').oninput = e=>{query=e.target.value; renderGrid();};
  $('#sort').onchange = e=>{sortBy=e.target.value; renderGrid();};
}

function visibleJobs(){
  let J = (query.trim() ? Store.jobs : topJobs()).slice();
  if(filter==='Active') J = J.filter(j=>['Estimating','Bid Sent','Awarded'].includes(shownStatus(j)));
  else if(filter!=='All') J = J.filter(j=>shownStatus(j)===filter);
  const q = query.trim().toLowerCase();
  if(q) J = J.filter(j=>FollowUp.match(j, q));                       // v1.15: also customer, location, description, notes, file names
  const pr = {High:0,Normal:1,Low:2};
  const cmp = {
    recent:(a,b)=>(b.startDate||'').localeCompare(a.startDate||''),
    value:(a,b)=>(+b.bidTotal||0)-(+a.bidTotal||0),
    name:(a,b)=>a.name.localeCompare(b.name),
    priority:(a,b)=>(pr[a.priority]??1)-(pr[b.priority]??1),
    waiting:FollowUp.sorts.waiting, due:FollowUp.sorts.due,
  }[sortBy];
  return J.sort(cmp);
}

function tileHTML(j){
  const c = sColor(shownStatus(j)), t = totals(j), awarded = j.bidStatus==='Awarded';
  return `<article class="tile" style="--c:${c}" data-id="${esc(j.id)}">
    <div class="top"><span class="sv">${idHTML(j)}${j.revisions.length?` · <span class="revtag">${revName(j.revisions.length-1)}</span>`:''}</span>
      <span style="display:flex;gap:4px">${j.federal?'<span class="pill fed">Bond</span>':''}<span class="pri" style="color:${PRI[j.priority]||'#888'}">${esc(j.priority)}</span></span></div>
    <h3>${esc(j.name)}</h3>
    ${(j.customer||'').trim()?`<div class="cust">${esc(j.customer)}</div>`:''}
    ${JobChat.badge(j)}
    ${childrenOf(j.id).length?`<div><span class="pill co">+${childrenOf(j.id).length} change order${childrenOf(j.id).length>1?'s':''}</span></div>`:''}
    ${isChild(j)?`<div><span class="pill co">Change order of ${esc(parentOf(j).name)}</span></div>`:''}
    ${j.completedDate?`<div><span class="pill done">✓ Job completed ${fdate(j.completedDate)}</span></div>`:''}
    <div class="money">${j.bidTotal?money(j.bidTotal):'<span class="note">No bid total yet</span>'}</div>
    <div class="meta"><span>Started ${fdate(j.startDate)}</span><span>Sent ${fdate(j.sentDate)}</span></div>
    ${FollowUp.tile(j)}
    ${j.bidStatus==='Estimating' ? `<div><div class="meta" style="justify-content:space-between"><span>Estimate</span><span>${j.pct||0}%</span></div><div class="prog"><i style="width:${j.pct||0}%"></i></div></div>`:''}
    ${awarded ? `<div class="awardrow"><div>Revised total<b>${money(t.revised)}</b></div><div>Remaining<b style="color:${t.remaining<0?'var(--lost)':'var(--won)'}">${money(t.remaining)}</b></div></div>`
              : `<div class="locked-hint">🔒 Job tracking unlocks when Awarded</div>`}
    <select class="status-sel" data-status="${esc(j.id)}" title="Bid status">
      ${statusOpts(j)}
    </select>
  </article>`;
}

function trashHTML(){
  if(!Store.trash.length) return `<div class="empty">Nothing here. Deleted jobs and lines stay here for ${Store.TRASH_DAYS} days so you can restore them.</div>`;
  return `<div class="trashnote"><span>Deleted items stay here for ${Store.TRASH_DAYS} days, then they are removed for good.</span><button class="btn sm trashall" id="trashAll">Delete all (${Store.trash.length})</button></div>` + Store.trash.map(it=>{
    const d = Store.daysLeft(it), when = new Date(it.deletedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    const title = it.kind==='job' ? esc(it.job.name) : esc(it.label.replace(/s$/,'')) + ' line';
    const sub = it.kind==='job' ? `${esc(jidLabel(it.job))||'No SV #'} · ${esc(it.job.bidStatus)} · ${it.job.bidTotal?money(it.job.bidTotal):'no bid total'}`
      : `From ${esc(it.jobName)}${it.sv?' ('+esc(it.sv)+')':''} · ${esc(Object.values(it.row).filter(v=>v!==''&&v!=null).slice(0,3).join(' · '))}`;
    return `<article class="tile trash" style="--c:var(--nobid)">
      <div class="top"><span class="sv">${it.kind==='job'?'Job':'Line item'} · deleted ${when}</span><span class="pill ${d<=5?'warn':''}">${d} day${d===1?'':'s'} left</span></div>
      <h3>${title}</h3><div class="meta">${sub}</div>
      <div style="display:flex;gap:8px;margin-top:4px"><button class="btn primary sm" data-restore="${it.tid}">Restore</button><button class="btn sm" data-forget="${it.tid}" style="color:var(--lost)">Delete forever</button></div>
    </article>`;}).join('');
}
function renderGrid(){
  if(filter==='Trash'){
    $('#grid').innerHTML = trashHTML();
    $('#grid').querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{
      const r = Store.restore(b.dataset.restore);
      if(r==='nojob'){ toast('The job this line came from was deleted. Restore the job first.'); return; }
      render(); toast('Restored');
    });
    $('#grid').querySelectorAll('[data-forget]').forEach(b=>b.onclick=async ()=>{
      const it = Store.trash.find(x=>x.tid===b.dataset.forget); if(!it){ render(); return; }
      const nf = Store.trashFiles([it]).length;
      if(!await askSure('Delete forever?',`This item will be removed for good and cannot be restored.${nf?` Its ${nf} file${nf>1?'s':''} saved online will be deleted too.`:''}`,'Delete forever')) return;
      b.disabled = true;
      const r = await Store.forgetForGood([it]); render();
      toast(r.kept ? 'Could not delete its online files. Check your connection and try again.' : 'Deleted forever');
    });
    const all = $('#trashAll');
    if(all) all.onclick = async ()=>{
      const items = Store.trash.slice(), n = items.length; if(!n) return;
      const jobs = items.filter(it=>it.kind==='job').length, lines = n - jobs, nf = Store.trashFiles(items).length;
      const parts = [jobs ? `${jobs} job${jobs>1?'s':''}` : '', lines ? `${lines} line${lines>1?'s':''}` : ''].filter(Boolean).join(' and ');
      if(!await askSure('Delete everything in Recently deleted?', `${n===1?'The 1 item':`All ${n} items`} here (${parts}) will be removed for good.${nf?` ${nf} file${nf>1?'s':''} saved online for ${nf>1?'them':'it'} will be deleted too.`:''} This cannot be undone and nothing can be restored after.`, `Delete all ${n}`)) return;
      all.disabled = true; all.textContent = 'Deleting…';
      const r = await Store.forgetForGood(items); render();
      toast(r.kept ? `${r.gone} deleted. ${r.kept} could not be removed because ${r.kept>1?'their':'its'} online files did not delete. Try again.` : `Recently deleted emptied · ${r.gone} item${r.gone>1?'s':''} removed${r.files?` · ${r.files} online file${r.files>1?'s':''} deleted`:''}`);
    };
    return;
  }
  const J = visibleJobs();
  $('#grid').innerHTML = J.length ? J.map(tileHTML).join('') : `<div class="empty">No jobs match this view.</div>`;
  $('#grid').querySelectorAll('.tile').forEach(el=>el.onclick=e=>{ if(e.target.closest('select')) return; if(e.target.closest('.chatnew')) JobChat.scrollTo = el.dataset.id; openJob(el.dataset.id); });
  $('#grid').querySelectorAll('[data-status]').forEach(sel=>sel.onchange=e=>setStatus(sel.dataset.status, e.target.value));
}

function render(){ renderKPIs(); renderBar(); renderGrid(); }

async function setStatus(id, status){
  const j = Store.get(id), was = j.bidStatus;
  const redraw = () => { render(); if(openId===id) renderDrawer(); };   // puts the drop-down back when a box is cancelled
  if(status==='Completed'){
    if(isDone(j)) return;
    if(!canComplete(j)){ toast(j.parentId ? 'Mark the main job completed. Its change orders close with it.' : 'Mark the job Awarded first. Only awarded jobs can be completed.'); return redraw(); }
    await completeJob(j); return redraw();
  }
  if(isDone(j)){                         // leaving Completed = reopen the job first (asks)
    await reopenJob(j);
    if(j.completedDate || status==='Awarded') return redraw();
  }
  if(status==='Bid Sent' && !(+j.bidTotal>0)){
    toast('Enter the bid amount first. A job can\'t be marked Bid Sent without a bid total.');
    render(); openJob(id);
    setTimeout(()=>{ const el=document.querySelector('#drawer [data-k="bidTotal"]'); if(el){ el.scrollIntoView({block:'center'}); el.focus(); } },80);
    return;
  }
  j.bidStatus = status;
  if(status==='Bid Sent' && !j.sentDate) j.sentDate = today();
  if(status==='Awarded' && was!=='Awarded'){
    if(!j.awardDate) j.awardDate = today();
    toast(`${j.name} awarded`);
    if(FileLayer.connected) setTimeout(()=>Intake.sync(),50);
  }
  Store.save(); render();
  if(openId===id) renderDrawer();
  else if(status==='Awarded' && was!=='Awarded') openJob(id);
  if(status==='Lost' && was!=='Lost' && !(j.lostReason||'').trim()) FollowUp.askLost(j);   // v1.15
}

/* ---------------- v0.33 job number menu (tap the SV # in the job header) ---------------- */
function jobNoFree(j, v){ const k = normKey(v); return !Store.jobs.some(x=>x.id!==j.id && (normKey(x.jobNo)===k || normKey(x.sv)===k)); }
function closeIdMenu(e){ const m = $('#idMenu'); if(e && e.target && m && m.contains(e.target)) return; if(m) m.remove(); document.removeEventListener('click', closeIdMenu, true); }
function idMenu(j, btn){
  if($('#idMenu')){ closeIdMenu(); return; }
  const edit = !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
  const awarded = j.bidStatus==='Awarded', n = jnum(j);
  const it = (act, ic, t, sub='', cls='') => `<button type="button" role="menuitem" class="idmi ${cls}" data-act="${act}"><span class="ic">${ic}</span><span><b>${t}</b>${sub?`<small>${sub}</small>`:''}</span></button>`;
  let html = `<div class="idmh">${n ? `Job <b>${esc(n)}</b>${j.sv?` · was ${esc(j.sv)}`:''}${j.jobNoAt?`<small>Job number set ${fdate(j.jobNoAt)}</small>`:''}` : `<b>${esc(j.sv)||'No SV # yet'}</b><small>${awarded?'Awarded: switch it to the job number the company gave it.':'You can switch to a job number once this job is Awarded.'}</small>`}</div>`;
  if(edit && !n && awarded) html += it('set','#','Change to job number…','Job # becomes the main ID. SV # stays searchable.','pri');
  if(edit && !n && !awarded && !isChild(j)) html += it('award','✓','Mark as Awarded','Then enter the job number');
  if(edit && n) html += it('set','✎','Edit job number…');
  if(n) html += it('copyjob','⧉','Copy job number');
  if(j.sv) html += it('copysv','⧉','Copy SV number');
  if(edit && n) html += it('clear','↩','Go back to SV number','Removes the job number','danger');
  const m = document.createElement('div'); m.id = 'idMenu'; m.className = 'idmenu'; m.setAttribute('role','menu'); m.innerHTML = html;
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), w = Math.min(300, innerWidth - 16);
  m.style.width = w + 'px';
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  m.style.top = (r.bottom + 6) + 'px';
  setTimeout(()=>document.addEventListener('click', closeIdMenu, true), 0);
  const copy = async v=>{ try{ await navigator.clipboard.writeText(v); toast(v + ' copied'); }catch(_){ toast(v); } };
  m.querySelectorAll('[data-act]').forEach(b=>b.onclick = async ()=>{
    closeIdMenu();
    const a = b.dataset.act;
    if(a==='copyjob') return copy(n);
    if(a==='copysv') return copy(j.sv);
    if(a==='award') return setStatus(j.id, 'Awarded');
    if(a==='set') return askJobNo(j);
    if(a==='clear'){
      if(!await askSure('Go back to the SV number?', `Job ${n} is taken off ${j.name}. It shows as ${j.sv||'its SV #'} again. Nothing else on the job changes.`, 'Remove job #')) return;
      j.jobNo = ''; j.jobNoAt = ''; Store.save(); render(); renderDrawer(); toast(`Back to ${j.sv||'SV #'}`);
    }
  });
}
function askJobNo(j){
  const m = $('#jobNoAsk'), inp = $('#jnInput'), err = $('#jnErr');
  $('#jnSv').textContent = j.sv || 'this job';
  $('#jnName').textContent = j.name || '';
  inp.value = jnum(j); err.textContent = '';
  m.classList.add('open'); setTimeout(()=>{ inp.focus(); inp.select(); }, 30);
  const done = ()=>{ m.classList.remove('open'); document.removeEventListener('keydown', key, true); };
  const save = ()=>{
    const v = inp.value.trim();
    if(!v){ err.textContent = 'Type the job number, or press Cancel.'; inp.focus(); return; }
    if(!jobNoFree(j, v)){ err.textContent = `${v} is already used by another job.`; inp.focus(); return; }
    const was = jnum(j);
    j.jobNo = v; if(v!==was) j.jobNoAt = today();
    done(); Store.save(); render(); renderDrawer();
    toast(was ? `Job number changed to ${v}` : `${j.sv||j.name} is now Job ${v}`);
  };
  const key = e=>{ if(e.key==='Escape'){ e.stopPropagation(); done(); } else if(e.key==='Enter' && e.target===inp){ e.preventDefault(); save(); } };
  document.addEventListener('keydown', key, true);
  $('#jnSave').onclick = save; $('#jnCancel').onclick = done;
  m.onclick = e=>{ if(e.target===m) done(); };
}

/* ---------------- Drawer ---------------- */
function openJob(id){ openId=id; renderDrawer(); $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); document.documentElement.classList.add('jobopen'); }
function closeJob(){ closeIdMenu(); JobChat.stop(); ToolReq.stop(); openId=null; $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); document.documentElement.classList.remove('jobopen'); }
$('#scrim').onclick = closeJob;
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ closeIdMenu(); closeJob(); $('#settings').classList.remove('open'); $('#newBid').classList.remove('open'); $('#newCO').classList.remove('open'); $('#pick').classList.remove('open'); $('#intake').classList.remove('open'); $('#tfModal').classList.remove('open'); $('#taModal').classList.remove('open'); $('#ctPick').classList.remove('open'); }});

const fld = (label,key,val,type='text',extra='') => `<div class="f ${type==='textarea'?'wide':''}"><label>${label}</label>${
  type==='textarea' ? `<textarea rows="2" data-k="${key}">${esc(val)}</textarea>`
  : type==='select' ? `<select data-k="${key}">${extra}</select>`
  : `<input type="${type}" data-k="${key}" value="${esc(val)}" ${type==='number'?'step="any"':''}>`}</div>`;
const opts = (list,v) => list.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('');

/* ---------------- Logs (generic editable tables) ----------------
   cols: [label, key, type, options]   type: text|date|number|money|select
   extra(r): computed cells appended after the editable columns          */
const SUB_STATUS = ['Invited','Quoted','Selected','Declined'];
const LOGS = {
  // job-tracking logs (unlock when Awarded)
  co:{label:'Change Orders', key:'changeOrders',
    cols:[['CO #','no'],['Date','date','date'],['Description','desc'],['Status','status','select',['Pending','Approved','Rejected']],['Amount','amount','money'],['Notes','notes']],
    extraHead:['Material'], extra:(r,j)=>[money(j.materials.filter(m=>m.co && m.co===coKey(r)).reduce((a,m)=>a+(+m.cost||0),0),2)],
    total:j=>totals(j).co, totalLabel:'Approved + pending'},
  mat:{label:'Material Orders', key:'materials',
    cols:[['Quote / PO #','quote'],['Date ordered','date','date'],['Description','desc'],['Supplier','supplier'],['Cost','cost','money'],['Notes','notes']],
    total:j=>totals(j).mat, totalLabel:'Material cost'},
  items:{label:'Material on Job', key:'materialItems', editNum:true,
    cols:[['Part #','pn'],['Description','desc'],['Qty','qty','number'],['Received','recv','number'],['Unit','unit'],['Unit price','price','money'],['Supplier','supplier'],['Doc #','doc'],['Status','status','select','ITEMST'],['Notes','notes']],
    extraHead:['Ext'], extra:r=>[money(+r.ext || (+r.qty||0)*(+r.price||0),2)],
    total:j=>(j.materialItems||[]).reduce((a,r)=>a+(+r.ext || (+r.qty||0)*(+r.price||0)),0), totalLabel:'Material on job (value)'},
  lab:{label:'Labor Hours', key:'labor',
    cols:[['Date','date','date'],['Classification','cls','select','CLS'],['Employee','employee'],['Time type','timeType','select',['Straight Time','Overtime','Double Time']],['Hours','hours','number'],['Notes','notes']],
    extraHead:['Wage','H&W','Labor cost'], extra:(r,j)=>{const c=laborLine(r,j); return [money(c.wage,2),money(c.hw,2),money(c.cost,2)];},
    total:j=>totals(j).lab, totalLabel:'Labor cost'},
  trav:{label:'Hotel & Per Diem', key:'travel',
    cols:[['Date','date','date'],['Employee','employee'],['Hotel nights','nights','number'],['Per diem days','days','number'],['Notes','notes']],
    extraHead:['Hotel cost','Per diem','Total'], extra:r=>{const c=travelLine(r); return [money(c.hotel),money(c.pd),money(c.total)];},
    total:j=>totals(j).trav, totalLabel:'Travel cost'},
  // bid-building logs (always open)
  bq:{label:'Supplier Quotes', key:'quotes', edit:['quote','amount'],   // v1.22 the quote # and the amount of a saved quote are typed right in the list
    cols:[['Supplier','supplier'],['Quote #','quote'],['Scope / items','desc'],['Recap line','cat','select',['Pipe, Valves, Fittings','Equipment']],['Date','date','date'],['Amount','amount','money'],['Use in bid','use','select',['Yes','No']]],
    total:j=>bidBuild(j).mat, totalLabel:'Quotes used in bid'},
  bs:{label:'Subcontractors', key:'subs',
    cols:[['Company','company'],['Trade / scope','trade','select','TRADES'],['Type','type','select',['Outside sub','Action dept']],['Contact','contact'],['Phone / email','phone'],['Quote #','quote'],['Quote','amount','money'],['Status','status','select',SUB_STATUS]],
    total:j=>bidBuild(j).subs, totalLabel:'Selected subs'},
  br:{label:'Equipment Rentals', key:'rentals',
    cols:[['Vendor','vendor','select',['Sunbelt','United Rentals','H&E','Herc Rentals','Yancey / CAT Rental','Accurate','Other']],['Equipment','equip'],['Quote #','quote'],['Qty','qty','number'],['Rate per','per','select',['Day','Week','Month']],['Rate','rate','money'],['How many','dur','number'],['Freight in/out','freight','money'],['Use in bid','use','select',['Yes','No']]],
    extraHead:['Total'], extra:r=>[money(rentalLine(r),2)],
    total:j=>bidBuild(j).rentals, totalLabel:'Rentals used in bid'},
  bl:{label:'Labor Estimate', key:'estLabor',
    cols:[['Classification','cls','select','CLS'],['Time type','timeType','select',['Straight Time','Overtime']],['Hours','hours','number'],['Notes','notes']],
    extraHead:['Wage','Cost'], extra:(r,j)=>{const c=laborLine(r,j); return [money(c.wage,2),money(c.cost,2)];},
    total:j=>bidBuild(j).lab, totalLabel:'Estimated labor'},
  bo:{label:'Job Expenses', key:'estOther',
    cols:[['Expense','desc','select','EXPENSES'],['Details','notes'],['Days / hrs','qty','number'],['Amount','amount','money']],
    total:j=>bidBuild(j).other, totalLabel:'Other costs'},
};
const NUMT = new Set(['number','money']);
// Lists taken from the RECAP template
const TRADES = ['Insulation','Scaffolding','Concrete coring/cutting','Electrical','Sheet metal','Civil','Millwright','Service','Pipe fab shop','Pipe support fab','Temperature controls','Air/water balancing','Hot tap','Crane','Backfill','Trench drain','Operator','Excavation','Permit','Dumpster','Testing','Badges','Plumbing','Other'];
const EXPENSES = ['Hotel','Per diem','Travel time','Inter office expenses','As-built drawings','Ditching / backfill','Engineering','Field office','Pipe ID','Safety meeting','Welding machine rental','Temporary water / power','Valve tag / pipe identification','Warranty reserve','Permits','Other'];
const colOpts = o => o==='ITEMST' ? ITEM_STATUS : o==='CLS' ? Store.settings.laborRates.map(r=>r.cls) : o==='TRADES' ? TRADES : o==='EXPENSES' ? EXPENSES : o;

function logTable(j, tabKey){
  const L = LOGS[tabKey], rows = j[L.key];
  const heads = L.cols.map(c=>[c[0], NUMT.has(c[2])]).concat((L.extraHead||[]).map(h=>[h,true]));
  const cell = (r,ri,[_,k,t,o]) => {
    if(t==='select') return `<td><select class="inl" data-edit="${ri}" data-ek="${k}">${opts(colOpts(o), r[k])}</select></td>`;
    if((L.edit||[]).includes(k)) return t==='money'
      ? `<td class="num"><input class="inl ined amt" inputmode="decimal" autocomplete="off" data-edit="${ri}" data-ek="${k}" data-et="money" value="${money(r[k],2)}" style="width:${Math.max(10, money(r[k],2).length+2)}ch" aria-label="${esc(_)}, line ${ri+1}"></td>`
      : `<td><input class="inl ined" autocomplete="off" data-edit="${ri}" data-ek="${k}" data-et="text" value="${esc(r[k])}" size="${Math.min(18,Math.max(6,String(r[k]??'').length+1))}" aria-label="${esc(_)}, line ${ri+1}"></td>`;
    if(t==='money') return `<td class="num">${money(r[k],2)}</td>`;
    if(t==='date') return `<td>${fdate(r[k])}</td>`;
    if(t==='number' && L.editNum) return `<td class="num"><input class="inl" type="number" step="any" style="width:64px;text-align:right" data-edit="${ri}" data-ek="${k}" value="${r[k]??''}"></td>`;
    if(t==='number') return `<td class="num">${r[k]??''}</td>`;
    return `<td>${esc(r[k])}</td>`;
  };
  const linked = [];   // linked CO jobs show in the CO switcher at the top of the job
  const linkedRows = linked.map(c=>`<tr class="linked"><td>${esc(jid(c))||'—'}</td><td>${fdate(c.sentDate||c.startDate)}</td><td>${esc(c.name)} <span class="pill co">linked job</span></td><td>${coStatus(c.bidStatus)}</td><td class="num">${money(c.bidTotal,2)}</td><td class="note">From its own bid</td><td class="num">${money(c.materials.reduce((a,m)=>a+(+m.cost||0),0),2)}</td><td><button class="btn sm" data-openjob="${esc(c.id)}">Open</button></td></tr>`).join('');
  const isMat = tabKey==='mat', T = isMat ? moveTargets() : null;
  const tagCell = (r,ri,c) => { const td = cell(r,ri,c);
    if(isMat && c[1]==='quote') return td.replace(/<\/td>$/, `<div class="mvphone">${moveSelect(T, j, r, ri)}</div></td>`);
    if(!isMat || c[1]!=='desc' || !r.co) return td;
    const cr = j.changeOrders.find(x=>coKey(x)===r.co);
    return td.replace(/<\/td>$/, ` <span class="pill co">${cr ? 'CO '+esc(cr.no||cr.desc) : 'CO '+esc(r.co)+' (removed)'}</span></td>`); };
  const moveCell = (r,ri) => isMat ? `<td class="mvcol">${moveSelect(T, j, r, ri)}</td>` : '';
  // v0.67: check boxes to delete many lines at once
  const canSel = tabKey!=='co' && rows.length>0, S = canSel ? logSel(j, tabKey) : null;
  const selTd = (r,ri) => canSel ? `<td class="selcol"><label class="selhit"><input type="checkbox" class="selbox" data-sel="${ri}" ${S.has(r)?'checked':''} aria-label="Select line ${ri+1}"></label></td>` : '';
  const selTh = canSel ? `<th class="selcol"><label class="selhit"><input type="checkbox" class="selbox" data-selall aria-label="Select all lines"></label></th>` : '';
  const selBar = canSel ? `<div class="selbar" data-selbar><span class="selmsg"></span><span class="selacts"><button type="button" class="btn ghost sm" data-selclear>Clear</button><button type="button" class="btn sm seldel" data-seldel>Delete</button></span></div>` : '';
  const body = (rows.length||linked.length) ? linkedRows + rows.map((r,ri)=>`<tr class="${canSel&&S.has(r)?'sel':''}">${selTd(r,ri)}${L.cols.map(c=>tagCell(r,ri,c)).join('')}${L.extra?L.extra(r,j).map(v=>`<td class="num">${v}</td>`).join(''):''}${moveCell(r,ri)}<td><button class="btn ghost sm" data-del="${ri}" title="Remove">✕</button></td></tr>`).join('')
    : `<tr><td colspan="${heads.length+1+(isMat?1:0)}" class="note">Nothing entered yet.</td></tr>`;
  const add = L.cols.map(([label,k,t,o])=>`<div class="f"><label>${label}</label>${t==='select'
      ? `<select data-add="${k}">${opts(colOpts(o),'')}</select>`
      : `<input data-add="${k}" type="${NUMT.has(t)?'number':(t||'text')}" ${NUMT.has(t)?'step="any"':''} ${t==='date'?`value="${today()}"`:''}>`}</div>`).join('');
  return `<div data-log="${tabKey}">${selBar}<div class="tscroll"><table><thead><tr>${selTh}${heads.map(([h,n])=>`<th class="${n?'num':''}">${h}</th>`).join('')}${isMat?'<th class="mvcol">Job / change order</th>':''}<th></th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><td colspan="${heads.length-1+(canSel?1:0)}" style="text-align:right">${L.totalLabel}</td><td class="num">${money(L.total(j),2)}</td>${isMat?'<td class="mvcol"></td>':''}<td></td></tr></tfoot></table></div>
    ${isMat && totals(j).coMat ? `<div class="note" style="margin-top:6px">Job financials also count ${money(totals(j).coMat,2)} of material logged on this job's change-order jobs.</div>` : ''}
    ${tabKey==='co' ? `<div class="note" style="margin-top:8px">These were typed in before change orders got their own builder. They still count in the CO total. New change orders: use <b>+ New change order</b> in the menu.</div>` : `<div class="addform"><div class="addhead">Add ${L.label.replace(/s$/,'').toLowerCase()}</div><div class="addgrid">${add}<div class="f addbtn"><button class="btn primary" data-addrow>+ Add</button></div></div></div>`}</div>`;
}

/* ---------------- Moving material orders ----------------
   Every material order has a "Job / change order" dropdown that lists every
   job, its change-order lines (j.changeOrders) and its linked change-order
   jobs. Moving an order takes its cost (and its Material on Job lines and
   PDFs) off one job and puts it on the other. A change-order line only
   tags the order (m.co) so the CO table can show what material went to it. */
const coKey = c => String(c.no || c.desc || '').trim();
function moveTargets(){
  const label = x => (jid(x) ? jid(x) + ' · ' : '') + (x.name || 'Untitled job');
  const rank = x => x.bidStatus==='Awarded' ? 0 : 1;          // awarded jobs first, then newest SV
  const T = [];
  topJobs().slice().sort((a,b)=>rank(a)-rank(b) || String(b.sv).localeCompare(String(a.sv)) || String(a.name).localeCompare(String(b.name))).forEach(P=>{
    const g = label(P) + (P.bidStatus==='Awarded' ? '' : ' (' + P.bidStatus + ')');
    T.push({group:g, jobId:P.id, co:'', label:'Main job · ' + label(P)});
    P.changeOrders.filter(c=>coKey(c)).forEach(c=>T.push({group:g, jobId:P.id, co:coKey(c), label:'↳ CO ' + (c.no||'') + (c.desc ? ' · ' + String(c.desc).slice(0,40) : '')}));
    childrenOf(P.id).forEach(k=>T.push({group:g, jobId:k.id, co:'', label:'↳ CO job · ' + label(k)}));
    childrenOf(P.id).forEach(k=>k.changeOrders.filter(c=>coKey(c)).forEach(c=>T.push({group:g, jobId:k.id, co:coKey(c), label:'   ↳ ' + (jid(k)||k.name) + ' CO ' + (c.no||String(c.desc).slice(0,30))})));
  });
  return T;
}
function moveSelect(T, j, r, ri){
  let cur = T.findIndex(t=>t.jobId===j.id && t.co===(r.co||''));
  if(cur<0) cur = T.findIndex(t=>t.jobId===j.id && !t.co);
  const groups = [...new Set(T.map(t=>t.group))];
  return `<select class="inl mvsel" data-move="${ri}" title="Move this order to another job or change order">${groups.map(g=>`<optgroup label="${esc(g)}">${
    T.map((t,i)=>t.group===g ? `<option value="${i}" ${i===cur?'selected':''}>${esc(t.label)}</option>` : '').join('')}</optgroup>`).join('')}</select>`;
}
const folderJob = x => parentOf(x) || x;
async function moveOrderFiles(src, dst, files){
  const A = folderJob(src), B = folderJob(dst);
  if(!files.length || A===B || !FileLayer.connected || !A.folder || A.folder.status!=='created') return 0;
  if(!B.folder || B.folder.status!=='created'){ if(B.bidStatus!=='Awarded') return 0; await FileLayer.ensureJobFolder(B); if(!B.folder || B.folder.status!=='created') return 0; }
  const from = await FileLayer.dir([FileLayer.folderName(A), FileLayer.MAT_SUB]), to = await FileLayer.dir([FileLayer.folderName(B), FileLayer.MAT_SUB]);
  let n = 0;
  for(const name of [...files]){
    for(const f of [name, name + '.email.txt']){
      try{
        const file = await (await from.getFileHandle(f)).getFile();
        let saveAs = f, i = 2;
        while(await FileLayer.exists(to, saveAs)) saveAs = f.replace(/(\.pdf)?(\.email\.txt)?$/i, m=>` (${i})` + m), i++;
        const w = await (await to.getFileHandle(saveAs, {create:true})).createWritable(); await w.write(file); await w.close();
        if((await (await to.getFileHandle(saveAs)).getFile()).size !== file.size) continue;
        await from.removeEntry(f);
        if(f===name){ n++; if(saveAs!==name) files[files.indexOf(name)] = saveAs; }
      }catch(_){}
    }
  }
  return n;
}
async function moveMaterial(src, idx, t){
  const m = src.materials[idx], dst = t && Store.get(t.jobId);
  if(!m || !dst) return;
  const name = m.quote ? `${m.supplier ? m.supplier + ' ' : ''}#${m.quote}` : (m.desc || 'This order');
  const where = x => (jid(x) ? jid(x) + ' ' : '') + x.name;
  const coName = t.co ? ` (CO ${t.co})` : '';
  if(dst===src){                                   // same job: just tag / untag a change order
    if(t.co) m.co = t.co; else delete m.co;
    changed(); toast(t.co ? `${name} is now on CO ${t.co}` : `${name} is back on the main job`); return;
  }
  const key = normKey(m.quote);
  const mine = key ? (src.materialItems||[]).filter(it=>{ const d = String(it.doc||'').split(', ').map(normKey).filter(Boolean); return d.length && d.every(x=>x===key); }) : [];
  const msg = `${name} (${money(m.cost,2)}) moves from ${where(src)} to ${where(dst)}${coName}. Its cost comes off ${src.name} and counts on ${dst.name}.`
    + (mine.length ? ` Its ${mine.length} Material on Job line${mine.length>1?'s':''} move with it.` : '')
    + (dst.bidStatus!=='Awarded' ? ` ${dst.name} isn't marked Awarded yet, so its material tab stays locked until it is.` : '');
  if(!await askSure('Move this material order?', msg, 'Move order')){ renderDrawer(); return; }
  src.materials.splice(src.materials.indexOf(m), 1);
  if(t.co) m.co = t.co; else delete m.co;
  (m.moves = m.moves || []).push({from:src.id, fromName:where(src), to:dst.id, toName:where(dst), co:t.co||'', at:new Date().toISOString(), by:(typeof Cloud!=='undefined' && Cloud.email) || ''});
  dst.materials.push(m);
  if(mine.length){
    src.materialItems = src.materialItems.filter(it=>!mine.includes(it));
    dst.materialItems = dst.materialItems || [];
    for(const it of mine){ const same = dst.materialItems.find(x=>x.key && x.key===it.key && normKey(x.doc)===normKey(it.doc)); if(!same) dst.materialItems.push(it); }
  }
  // a filing can't be undone into the old job once its order has moved
  (Store.intake.filed||[]).forEach(f=>{ if((m.files||[]).includes(f.savedAs) && f.jobId===src.id) delete f.undo; });
  const qMove = (src.quotePdfs||[]).filter(q=>(m.files||[]).includes(q.name));
  if(qMove.length){ src.quotePdfs = src.quotePdfs.filter(q=>!qMove.includes(q)); dst.quotePdfs = (dst.quotePdfs||[]).concat(qMove); }
  let moved = 0;
  try{ moved = await moveOrderFiles(src, dst, m.files || []); }catch(_){}
  changed();
  writeMaterialList(folderJob(src)).catch(()=>{}); writeMaterialList(folderJob(dst)).catch(()=>{});
  toast(`Moved to ${dst.name}${coName}` + (moved ? ` · ${moved} PDF${moved>1?'s':''} moved too` : ''));
}

/* v0.67 selection: remembered per job + list as the row objects themselves,
   so it survives re-renders (inline edits, sync) and drops rows that are gone. */
const LogSelMap = new Map();
function logSel(j, k){
  const key = j.id + '|' + k; let S = LogSelMap.get(key);
  if(!S){ S = new Set(); S.last = -1; LogSelMap.set(key, S); }
  const rows = j[LOGS[k].key] || []; for(const r of S) if(!rows.includes(r)) S.delete(r);
  return S;
}
function bindSel(j, wrap, L, k){
  const bar = wrap.querySelector('[data-selbar]'); if(!bar) return;
  const S = logSel(j, k), rows = j[L.key], all = wrap.querySelector('[data-selall]');
  const boxes = [...wrap.querySelectorAll('[data-sel]')];
  const noun = n => n===1 ? 'line' : 'lines';
  const sync = ()=>{
    const n = S.size;
    boxes.forEach(b=>{ const on = S.has(rows[+b.dataset.sel]); b.checked = on; b.closest('tr').classList.toggle('sel', on); });
    all.checked = n>0 && n===rows.length; all.indeterminate = n>0 && n<rows.length;
    bar.classList.toggle('on', n>0);
    bar.querySelector('.selmsg').innerHTML = n ? `<b>${n}</b> of ${rows.length} selected` : `Select lines to delete`;
    bar.querySelector('[data-seldel]').textContent = n ? `Delete ${n} ${noun(n)}` : 'Delete';
  };
  boxes.forEach(b=>b.onclick = e=>{
    const i = +b.dataset.sel, on = b.checked;
    if(e.shiftKey && S.last>=0 && S.last!==i){ const [a,z] = [Math.min(S.last,i), Math.max(S.last,i)]; for(let x=a; x<=z; x++) on ? S.add(rows[x]) : S.delete(rows[x]); }
    else on ? S.add(rows[i]) : S.delete(rows[i]);
    S.last = i; sync();
  });
  all.onclick = ()=>{ if(S.size===rows.length) S.clear(); else rows.forEach(r=>S.add(r)); S.last = -1; sync(); };
  bar.querySelector('[data-selclear]').onclick = ()=>{ S.clear(); S.last = -1; sync(); };
  bar.querySelector('[data-seldel]').onclick = async ()=>{
    const pick = rows.filter(r=>S.has(r)), n = pick.length; if(!n) return;
    const what = L.label.toLowerCase();
    if(!await askSure(`Delete ${n} ${noun(n)}?`, `${n===1?'This line':`These ${n} lines`} from ${what} will move to Recently deleted. You can restore them there for ${Store.TRASH_DAYS} days, or tap Undo right after.`, `Delete ${n}`)) return;
    const out = Store.trashLines(j, L, pick); S.clear(); S.last = -1;
    const touchMat = L.key==='materialItems';
    changed(); if(touchMat) writeMaterialList(j).catch(()=>{});
    undoToast(`${out.length} ${noun(out.length)} deleted`, ()=>{
      const back = Store.undoTrashLines(j, L, out); changed(); if(touchMat) writeMaterialList(j).catch(()=>{});
      toast(back ? `${back} ${noun(back)} put back` : 'Already restored');
    });
  };
  sync();
}
function bindLog(j, wrap){
  const L = LOGS[wrap.dataset.log];
  bindSel(j, wrap, L, wrap.dataset.log);
  wrap.querySelectorAll('[data-del]').forEach(b=>b.onclick=async ()=>{
    if(!await askSure('Remove this line?', `This ${L.label.replace(/s$/,'').toLowerCase()} entry will move to Recently deleted. You can restore it for ${Store.TRASH_DAYS} days.`, 'Remove')) return;
    Store.trashLine(j, L, +b.dataset.del); changed(); toast('Moved to Recently deleted');
  });
  if(wrap.dataset.log==='mat'){ const T = moveTargets();
    wrap.querySelectorAll('[data-move]').forEach(s=>s.onchange=()=>moveMaterial(j, +s.dataset.move, T[+s.value])); }
  wrap.querySelectorAll('[data-edit]').forEach(s=>s.onchange=()=>{
    const row = j[L.key][+s.dataset.edit], k = s.dataset.ek;
    if(s.dataset.et){                                   // v1.22 typed in place: saved at once, and the page is drawn again without losing your place
      s._done = s.value;
      const v = s.dataset.et==='money' ? typedMoney(s.value) : s.value.trim();
      if(v==null){ s.value = money(row[k],2); toast('Type the amount as a number, like 1250.00'); return; }
      if(v===(s.dataset.et==='money' ? +row[k]||0 : String(row[k]??''))){ if(s.dataset.et==='money') s.value = money(v,2); return; }
      row[k] = v; Store.save(); redrawInPlace(); return;
    }
    row[k] = s.type==='number' ? +s.value : s.value; changed(); if(L.key==='materialItems') writeMaterialList(j).catch(()=>{}); });
  if(wrap.querySelector('[data-addrow]')) wrap.querySelector('[data-addrow]').onclick = ()=>{
    const row = {}; let filled = false;
    wrap.querySelectorAll('[data-add]').forEach(el=>{
      const k=el.dataset.add, col=L.cols.find(c=>c[1]===k), t=col[2];
      row[k] = NUMT.has(t) ? (el.value===''?0:+el.value) : el.value;
      if(t!=='date' && t!=='select' && el.value!=='') filled = true;
    });
    if(!filled){ toast('Fill in the row first'); return; }
    j[L.key].push(row); changed(); toast(L.label+' entry added');
  };
}
function changed(){ Store.save(); render(); renderDrawer(); }
/* v1.22 A number typed into a list line (Supplier Quotes: quote # and amount).
   typedMoney: "$48,215.50", "48215.5" and "(120)" all read as a number; empty is 0; anything else is refused (null).
   redrawInPlace: the totals have to be drawn again, and a redraw throws every box away. So it waits until the tap or click that
   ended the typing is finished (a button pressed next still gets its click), then draws, and puts back the box you moved to,
   how far each list was scrolled sideways, and anything typed in an Add form that was not added yet. */
function typedMoney(v){
  let t = String(v??'').replace(/[$,\s]/g,''); if(t==='') return 0;
  const neg = /^\(.*\)$/.test(t); if(neg) t = t.slice(1,-1);
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? (neg ? -1 : 1) * +t : null;
}
let ptrDown = false, redrawWait = 0;
addEventListener('pointerdown', ()=>{ ptrDown = true; }, true);
['pointerup','pointercancel'].forEach(t=>addEventListener(t, ()=>{ ptrDown = false; }, true));
function redrawInPlace(){
  if(redrawWait) return;
  const go = ()=>{
    if(!redrawWait) return; clearTimeout(redrawWait); redrawWait = 0;
    const logs = ()=>[...document.querySelectorAll('#drawer [data-log]')];
    const a = document.activeElement, inLog = a && a.closest && a.closest('#drawer [data-log]');
    const at = !inLog ? '' : a.dataset.edit!=null ? `[data-edit="${a.dataset.edit}"][data-ek="${a.dataset.ek}"]` : a.dataset.add ? `[data-add="${a.dataset.add}"]` : '';
    let sel = null; try{ if(at && a.tagName==='INPUT' && a.selectionStart!=null) sel = [a.selectionStart, a.selectionEnd, a.value]; }catch(_){}
    const half = !!(sel && a.dataset.et && a.value!==a.defaultValue && a.value!==a._done);   // already typing in the next box: what is typed so far comes along
    const keep = logs().map(w=>({log:w.dataset.log, left:[...w.querySelectorAll('.tscroll, table')].map(x=>x.scrollLeft),
      add:[...w.querySelectorAll('[data-add]')].map(x=>[x.dataset.add, x.value])}));
    render(); renderDrawer();
    logs().forEach(w=>{ const was = keep.find(x=>x.log===w.dataset.log); if(!was) return;
      was.add.forEach(([k,v])=>{ const x = w.querySelector(`[data-add="${k}"]`); if(x && x.value!==v) x.value = v; });
      [...w.querySelectorAll('.tscroll, table')].forEach((x,i)=>{ if(was.left[i]) x.scrollLeft = was.left[i]; }); });
    const n = at && document.querySelector(`#drawer [data-log="${inLog.dataset.log}"] ${at}`);
    if(n && !n.disabled){ if(half) n.value = sel[2];
      n.focus({preventScroll:true}); try{ if(sel && n.value===sel[2]) n.setSelectionRange(sel[0], sel[1]); else if(n.select) n.select(); }catch(_){} }
  };
  redrawWait = setTimeout(go, 1500);                                                   // in case the finger or mouse button never reports back
  if(ptrDown) ['pointerup','pointercancel'].forEach(t=>addEventListener(t, ()=>setTimeout(go, 0), {capture:true, once:true}));
  else setTimeout(go, 0);
}

let bidTab = 'bq';
/* Bonding box (shown when the job's bond is on): bid bond / bid guarantee. */
function fedBox(j,b){
  const P = b.suggested, bb = j.bidBond;
  const req = P > 150000 ? `Payment &amp; performance bond is in the price above (${money(b.bond.total)}).` : `$150,000 or less: no bond premium is added.`;
  const guar = P*(+bb.pct||0)/100;
  return `<div class="fedbox"><div class="sh" style="margin-top:0">Bonding</div><div>${req}</div>
    <div class="r" style="margin-top:6px"><span>Bid bond required? <select class="inl" data-bb="req">${opts(['No','Yes'],bb.req)}</select></span></div>
    ${bb.req==='Yes'?`<div class="r"><span>Bid guarantee <input class="pct" data-bb="pct" type="number" step="any" value="${bb.pct}">% of bid</span><b>${money(Math.min(guar,3000000))}</b></div>
    <div class="note">Usually 20% (max $3,000,000). Submitted with the bid, not added to the price.</div>`:''}
  </div>`;
}
/* ---------------- Bid revisions ----------------
   Saving a revision freezes a copy of everything in "Build the bid" plus the
   bid total. The working copy is always the next revision number.           */
const SNAP_KEYS = ['quotes','subs','rentals','estLabor','estOther','markup','rates','federal','bidBond','bidTotal'];
const revName = n => n===0 ? 'Original' : 'Rev ' + n;
function snapOf(j){ const s={}; SNAP_KEYS.forEach(k=>s[k]=structuredClone(j[k])); return s; }
function buildOfSnap(j, snap){ return bidBuild(normalizeJob(Object.assign({}, structuredClone(j), structuredClone(snap)))); }
function revBar(j){
  const R = j.revisions, cur = R.length;
  const last = R[R.length-1];
  return `<div class="revbar">
    <div><span class="revcur">${revName(cur)}</span> <span class="note">working copy${last?` · last saved ${revName(last.n)} on ${fdate(last.date)}`:' · not saved yet'}</span></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      <button class="btn sm primary" id="revSave">💾 Save as ${revName(cur)}</button>
      ${R.length?`<button class="btn sm" id="revOpen">Revision history (${R.length})</button>`:''}
    </div></div>`;
}
function saveRevision(j){
  const n = j.revisions.length;
  $('#pickBox').innerHTML = `<h3>Save ${revName(n)}</h3>
    <p class="note" style="margin:0 0 10px">Freezes a copy of this bid as it is now (${money(bidBuild(j).suggested)}). You keep working on ${revName(n+1)} after this.</p>
    <div class="f"><label>What changed / why</label><textarea id="revNote" rows="3" placeholder="${n===0?'e.g. First pricing sent to GC':'e.g. Added 40\' of 4&quot; per walk-through, new Ferguson quote'}"></textarea></div>
    <div class="f" style="margin-top:8px"><label><input type="checkbox" id="revSent"> This revision was sent to the customer</label></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" id="rvCancel">Cancel</button><button class="btn primary" id="rvOk">Save ${revName(n)}</button></div>`;
  $('#pick').classList.add('open'); setTimeout(()=>$('#revNote').focus(),30);
  $('#pick').onclick = e=>{ if(e.target.id==='pick') $('#pick').classList.remove('open'); };
  $('#rvCancel').onclick = ()=>$('#pick').classList.remove('open');
  $('#rvOk').onclick = ()=>{
    const sent = $('#revSent').checked;
    j.revisions.push({n, date: today(), savedAt: Date.now(), note: $('#revNote').value.trim(), sent, total: bidBuild(j).suggested, snap: snapOf(j)});
    if(sent && !j.sentDate) j.sentDate = today();
    $('#pick').classList.remove('open'); changed(); toast(`${revName(n)} saved`);
  };
}
function revHistory(j){
  const now = bidBuild(j);
  const rows = [['Material price','matPrice'],['Labor & expenses','labExpPrice'],['Subcontracts & rentals','subPrice'],['Bond','bondT'],['Total','suggested']];
  const val = (b,k) => k==='bondT' ? b.bond.total : b[k];
  const R = j.revisions.slice().reverse();
  $('#pickBox').innerHTML = `<h3>Revision history · ${esc(j.name)}</h3>
    <div class="revlist">${R.map(r=>{ const b = buildOfSnap(j, r.snap), prev = j.revisions[r.n-1], pb = prev ? buildOfSnap(j, prev.snap) : null;
      const d = pb ? b.suggested - pb.suggested : 0;
      return `<div class="revitem"><div class="rh"><b>${revName(r.n)}</b>${r.sent?' <span class="pill ok">Sent</span>':''}<span class="note">${fdate(r.date)}</span><span class="rt">${money(b.suggested)}${pb&&Math.abs(d)>=1?` <span class="${d>0?'up':'down'}">${d>0?'▲':'▼'} ${money(Math.abs(d))}</span>`:''}</span></div>
        ${r.note?`<div class="rn">${esc(r.note)}</div>`:''}
        <table class="rc"><tr><th></th><th class="num">${revName(r.n)}</th><th class="num">Working (${revName(j.revisions.length)})</th></tr>
          ${rows.map(([l,k])=>`<tr><td>${l}</td><td class="num">${money(val(b,k))}</td><td class="num">${money(val(now,k))}</td></tr>`).join('')}</table>
        <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px">
          ${!r.sent?`<button class="btn sm" data-rsent="${r.n}">Mark as sent</button>`:''}
          <button class="btn sm" data-rrestore="${r.n}">Restore into working copy</button></div></div>`; }).join('')}</div>
    <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" id="rvClose">Close</button></div>`;
  $('#pick').classList.add('open');
  $('#pick').onclick = e=>{ if(e.target.id==='pick') $('#pick').classList.remove('open'); };
  $('#rvClose').onclick = ()=>$('#pick').classList.remove('open');
  $('#pickBox').querySelectorAll('[data-rsent]').forEach(b=>b.onclick=()=>{ j.revisions[+b.dataset.rsent].sent = true; if(!j.sentDate) j.sentDate = j.revisions[+b.dataset.rsent].date; changed(); revHistory(j); });
  $('#pickBox').querySelectorAll('[data-rrestore]').forEach(b=>b.onclick=async ()=>{
    const r = j.revisions[+b.dataset.rrestore];
    $('#pick').classList.remove('open');
    if(!await askSure(`Restore ${revName(r.n)}?`, `The working copy (${revName(j.revisions.length)}) will be replaced with ${revName(r.n)}'s quotes, subs, rentals, labor, expenses and markups. Save the working copy as a revision first if you want to keep it.`, 'Restore')) return;
    Object.assign(j, structuredClone(r.snap)); changed(); toast(`${revName(r.n)} restored into working copy`);
  });
}
const pin = (k,j) => `<input class="pct" data-mk="${k}" type="number" step="any" value="${j.markup[k]}">`;
function rateOptions(j){
  const sets = Store.settings.rateSets||[], cur = jobRates(j), own = j.rates || (parentOf(j)||{}).rates;
  return `<option value="std" ${!cur.custom?'selected':''}>Standard rates</option>`
    + (own ? `<option value="own" selected>${esc(own.name||'This job')}</option>` : '')
    + sets.map((x,i)=>`<option value="${i}">${esc(x.name)}</option>`).join('');
}
/* Edit the rates this job is priced at (a different state or local), optionally saving them for other jobs. */
function editJobRates(j){
  const s = Store.settings, cur = jobRates(j);
  const rs = {name: cur.custom ? cur.name : '', ins: cur.ins, list: structuredClone(cur.list)};
  const draw = ()=>{
    $('#pickBox').innerHTML = `<h3>Labor rates for this job</h3>
      <div class="note">For jobs in another state or local. These rates price this job's labor estimate, its labor hours and its recap. Other jobs keep their own.</div>
      <div class="form" style="margin-top:10px">
        <div class="f"><label>Local / area name</label><input id="jrName" value="${esc(rs.name)}" placeholder="e.g. Local 538 Chattanooga"></div>
        <div class="f"><label>Insurance &amp; taxes (%)</label><input id="jrIns" type="number" step="any" value="${(rs.ins*100).toFixed(2).replace(/\.?0+$/,'')}"></div></div>
      <div style="overflow:auto;margin-top:10px"><table><thead><tr><th>Classification</th><th class="num">ST rate</th><th class="num">OT rate</th><th class="num">H&amp;W</th></tr></thead><tbody>
      ${rs.list.map((r,i)=>{ const jm = rs.list.find(x=>x.cls==='Journeyman'), st = r.st==null ? (r.pctJ||0)*(jm?jm.st:0) : r.st;
        return `<tr><td>${esc(r.cls)}${r.pctJ?` <span class="note">(${Math.round(r.pctJ*1000)/10}% of JM)</span>`:''}</td>
        <td class="num">${r.st==null?money(st,2):`<input data-jr="${i}" data-jk="st" type="number" step="any" value="${r.st}" style="width:84px;text-align:right">`}</td>
        <td class="num">${money(st*s.otMultiplier,2)}</td>
        <td class="num"><input data-jr="${i}" data-jk="hw" type="number" step="any" value="${r.hw}" style="width:74px;text-align:right"></td></tr>`; }).join('')}
      </tbody></table></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:13.5px"><input type="checkbox" id="jrKeep" checked> Also save these rates so other jobs can pick them</label>
      <div style="display:flex;gap:8px;justify-content:space-between;margin-top:14px;flex-wrap:wrap">
        <button class="btn ghost" id="jrStd">Use standard rates</button>
        <span style="display:flex;gap:8px"><button class="btn" id="jrCancel">Cancel</button><button class="btn primary" id="jrSave">Save rates</button></span></div>`;
    $('#pickBox').querySelectorAll('[data-jr]').forEach(el=>el.onchange=()=>{ rs.list[+el.dataset.jr][el.dataset.jk] = +el.value; rs.name = $('#jrName').value; rs.ins = (+$('#jrIns').value||0)/100; draw(); });
    $('#jrCancel').onclick = ()=>$('#pick').classList.remove('open');
    $('#jrStd').onclick = ()=>{ j.rates = null; $('#pick').classList.remove('open'); changed(); toast('Using standard rates'); };
    $('#jrSave').onclick = ()=>{
      rs.name = $('#jrName').value.trim(); rs.ins = (+$('#jrIns').value||0)/100;
      if(!rs.name) return toast('Name the local or area');
      j.rates = structuredClone(rs);
      if($('#jrKeep').checked){ s.rateSets = s.rateSets||[]; const i = s.rateSets.findIndex(x=>x.name===rs.name);
        if(i>=0) s.rateSets[i] = structuredClone(rs); else s.rateSets.push(structuredClone(rs)); }
      $('#pick').classList.remove('open'); changed(); toast(`${rs.name} rates saved to this job`);
    };
  };
  draw(); $('#pick').classList.add('open');
}
function bidBuilderCard(j){
  const b = bidBuild(j);
  const diff = (+j.bidTotal||0) - b.suggested;
  const f = (label, val) => `<span class="bf">${label}${val!==undefined?` <b>${money(val)}</b>`:''}</span>`;
  /* only what the tab's own table and the totals box below don't already show */
  const SET = {
    bq: `${f(`Consumables ${pin('consumablesPerMH',j)} $/MH or lump $${pin('consumablesLump',j)}`, b.consumables)}${f(`Sales tax ${pin('salesTax',j)}%`, b.tax)}${f(`O&amp;P ${pin('matOP',j)}%`, b.matOP)}`,
    bs: `${f(`O&amp;P on subs &amp; rentals ${pin('subOP',j)}%`, b.subOP)}`,
    bl: `<span class="bf">Rates <select id="rateSel">${rateOptions(j)}</select><button class="btn sm" id="rateEdit">Edit rates</button></span>${f(`Escalation ${pin('escHours',j)} MH × $${pin('escRate',j)}`, b.escalation)}${f(`Clean-up ${pin('cleanup',j)}%`, b.cleanup)}${f(`O&amp;P on labor &amp; expenses ${pin('labOP',j)}%`, b.labExpOP)}`,
    bo: `${f(`Tool &amp; truck ${pin('toolTruckPerDay',j)} $/day`, b.toolTruck)}${f(`Inter office $${pin('interOffice',j)}`)}`
  };
  const bond = bondApplies(j,b.price);
  return `<div class="card"><h4>Build the bid ${j.federal?'<span class="pill fed">Bond on</span>':''}</h4>
    ${revBar(j)}
    <div class="tabs">${['bq','bs','br','bl','bo'].map(k=>`<button class="tab ${k===bidTab?'on':''}" data-btab="${k}">${LOGS[k].label}<span class="n">${j[LOGS[k].key].length}</span></button>`).join('')}</div>
    ${SET[bidTab]?`<div class="bset">${SET[bidTab]}</div>`:''}
    ${logTable(j,bidTab)}
    <div class="sum btot">
      <div class="bt3">
        <div><span>Material</span><b>${money(b.matPrice)}</b></div>
        <div><span>Labor &amp; expenses</span><b>${money(b.labExpPrice)}</b></div>
        <div><span>Subcontracts</span><b>${money(b.subPrice)}</b></div>
        <div><span>${bond?'Bond':'No bond'}</span><b>${bond?money(b.bond.total):'—'}</b></div>
      </div>
      ${bond ? `<div class="bondd">${b.bond.lines.map(l=>`<div><span>${l.label}</span><span>${money(l.amt,2)}</span></div>`).join('')}</div>`
        : `<div class="note bnote">No bond: ${j.federal?'$150,000 or less':'bond is off for this job'}. Price less bond ${money(b.price)}.</div>`}
      <div class="r big"><span>Total price with bond</span><b>${money(b.suggested)}</b></div>
      ${j.federal ? fedBox(j,b) : ''}
      <div class="bbtns">
        <button class="btn primary" id="useBid">Use as bid total</button>
        <button class="btn" id="recapImp">📥 Import a recap (.xlsx)</button>
        <button class="btn" id="recapBtn">📄 Fill recap sheet</button>
        <button class="btn" id="letterBtn">✉️ Quote letter</button>
      </div>
      ${(j.recapImports||[]).length?`<div class="riimp">Last import: ${esc(j.recapImports[j.recapImports.length-1].file)} on ${fdate(new Date(j.recapImports[j.recapImports.length-1].at).toISOString().slice(0,10))}${j.recapImports.length>1?` · ${j.recapImports.length} imports in all, see Revision history`:''}</div>`:''}
      ${j.bidTotal? `<div class="note" style="margin-top:6px;text-align:center">Current bid total ${money(j.bidTotal)}${b.suggested>0 && Math.abs(diff)>=1?` (${diff>0?'+':''}${money(diff)} vs suggested)`:''}</div>`:''}
    </div></div>`;
}

/* job drawer tabs: 5 top tabs on one row; Material holds Orders / On job / Quotes */
const MAT_TABS = ['mat','items','quotes'];
let matSub = 'mat';
function jobTabCount(j,k){
  return k==='quotes' ? (j.quotePdfs||[]).length : k==='tools' ? ToolReq.countFor(j) : j[LOGS[k].key].length;
}
function jobTabs(j){
  if(MAT_TABS.includes(openTab)) matSub = openTab;
  const inMat = MAT_TABS.includes(openTab);
  if(openTab==='co' && !(j.changeOrders||[]).length) openTab = 'mat';
  const top = [...((j.changeOrders||[]).length ? [['co','Earlier COs','Change orders typed in before v0.38']] : []),['matg','Material','Material orders, material on job and quotes'],['lab','Labor','Labor Hours'],['trav','Hotel & Per Diem','Hotel & Per Diem'],['tools','🧰 Tools','Tool Requests']];
  const n = k => k==='matg' ? MAT_TABS.reduce((s,x)=>s+jobTabCount(j,x),0) : jobTabCount(j,k);
  const on = k => k==='matg' ? inMat : k===openTab;
  const sub = [['mat','Orders'],['items','On job'],['quotes','Quotes']];
  return `<div class="tabs jt">${top.map(([k,l,t])=>`<button class="tab ${on(k)?'on':''}" data-tab="${k==='matg'?matSub:k}" title="${esc(t)}">${l}<span class="n">${n(k)||''}</span></button>`).join('')}</div>
    ${inMat?`<div class="seg">${sub.map(([k,l])=>`<button class="${k===openTab?'on':''}" data-tab="${k}">${l}<span class="n">${jobTabCount(j,k)||''}</span></button>`).join('')}</div>`:''}`;
}
function familyTabs(j){
  const P = parentOf(j) || j, kids = childrenOf(P.id);
  if(!kids.length) return '';
  const tab = (x,tag,name) => `<button class="jtab ${x.id===j.id?'on':''}" data-view="${esc(x.id)}" style="--c:${sColor(x.bidStatus)}" title="${esc(tag+(name?': '+name:'')+(x.bidTotal?' · '+money(x.bidTotal):''))}"><span class="dot" style="background:${sColor(x.bidStatus)}"></span><b>${tag}</b>${name?`<span class="jn">${esc(name)}</span>`:''}<span class="amt">${x.bidTotal?money(x.bidTotal):''}</span></button>`;
  return `<div class="jtabs"><div class="jscroll">${tab(P,'Main job','')}${kids.map((k,i)=>tab(k,`CO ${i+1}`,k.name)).join('')}</div>
    <span class="jsum">Revised <b>${money(totals(P).revised)}</b></span></div>`;
}
/* v1.17 A redraw must not move the job page. While the page is being drawn again it is shorter for a moment: cards are added
   after this function (Buyout & field, the job's sections), and answer boxes get their full height last. A browser moves a scroll
   position that no longer fits, so the page used to jump back up to one spot (iPhone and iPad), or down (Chrome, which tries to keep
   what is on screen in view while the cards arrive; that is now off for the job page in css/job-open.css). holdScroll() keeps the
   page as tall as it was until everything is drawn. db: the scrolling part. tall: how tall the page was before the redraw. */
function holdScroll(db, tall){
  if(!db || !(tall > 0)) return;
  db.style.setProperty('--hold', tall + 'px'); db.classList.add('holding');               // css/job-open.css: an empty block that tall after the last card
  queueMicrotask(()=>{ db.classList.remove('holding'); db.style.removeProperty('--hold'); });   // runs when the redraw is done, before anything is shown
}
function renderDrawer(){
  const j = Store.get(openId); if(!j) return closeJob();
  const c = sColor(shownStatus(j)), t = totals(j), awarded = j.bidStatus==='Awarded';
  const folder = FileLayer.folderPath(j);
  const oldDb = $('#drawer .db'), sameJob = !!oldDb && oldDb._job===j.id;       // another job opens at the top, not where the last one was left
  const keepScroll = sameJob ? oldDb.scrollTop : 0, wasTall = sameJob ? oldDb.scrollHeight : 0;
  $('#drawer').style.setProperty('--c', c);
  $('#drawer').innerHTML = `
  <div class="dh"><div><div class="sv"><button class="idbtn" id="dIdBtn" type="button" aria-haspopup="menu" title="${jnum(j)?'Job number':'SV number'}: tap for options">${idHTML(j)}<span class="idcaret">▾</span></button> ${j.federal?'<span class="pill fed">Federal</span>':''}</div><h2>${esc(j.name)}</h2></div>
    <select class="status-sel" style="--c:${c};width:auto" id="dStatus">${statusOpts(j)}</select>
    <button class="btn" id="dClose">Close</button></div>
  ${familyTabs(j)}
  <div class="db">
    <div class="card"><h4>Bid information</h4>
      <div class="form" id="bidForm">
        ${awarded || jnum(j) ? fld('Job number','jobNo',j.jobNo||'') : ''}
        ${fld('SV number','sv',j.sv)}
        ${fld('Job name','name',j.name)}
        ${fld('Job location','recapLocation',j.recapLocation||'')}
        ${fld('Job description','recapDesc',j.recapDesc||'')}
        ${FollowUp.field(j)}
        ${fld('P&amp;P bond','federal',null,'select',`<option value="no" ${!j.federal?'selected':''}>No bond</option><option value="yes" ${j.federal?'selected':''}>Add bond</option>`)}
        ${fld('Priority','priority',null,'select',opts(['Low','Normal','High'],j.priority))}
        ${fld('Estimate status','estStatus',null,'select',opts(['Not Started','In Progress','Deferred','Complete'],j.estStatus))}
        ${fld('Start date','startDate',j.startDate,'date')}
        ${fld('Bid due','bidDue',j.bidDue||'','date')}
        ${fld('Sent date','sentDate',j.sentDate,'date')}
        ${j.bidStatus==='Lost' ? fld('Why it was lost','lostReason',j.lostReason||'') : ''}
        ${fld('% complete','pct',null,'select',[0,25,50,75,100].map(p=>`<option value="${p}" ${+j.pct===p?'selected':''}>${p}%</option>`).join(''))}
        ${fld('Bid total ($)','bidTotal',j.bidTotal,'number')}
        ${fld('Notes','notes',j.notes,'textarea')}
      </div>
    </div>

    ${chatCard(j)}

    ${recapsCard(j)}

    ${bidBuilderCard(j)}

    ${awarded ? '' : `<div class="card"><h4>📄 Material Quotes <span class="n" style="font-weight:400;color:var(--muted)">${(j.quotePdfs||[]).length}</span></h4>${quotesTab(j)}</div>`}

    <div class="lockwrap ${awarded?'':'locked'}">
      <div class="lockover"><div class="lockbox"><div class="ic">🔒</div><b>Job tracking is locked</b>
        <p>Material, labor, travel and change orders open up once this bid is marked <b>Awarded</b>.</p>
        <button class="btn primary" id="unlock">Mark as Awarded</button></div></div>
      <div class="lockbody" style="display:flex;flex-direction:column;gap:14px">
        <div class="card"><h4>Job financials ${awarded&&j.awardDate?`<span class="pill ok">Awarded ${fdate(j.awardDate)}</span>`:''} ${folderJob(j).completedDate?`<span class="pill done">✓ Completed ${fdate(folderJob(j).completedDate)}</span>`:''}</h4>
          <div class="fin">
            <div><span>Bid total</span><b>${money(j.bidTotal)}</b></div>
            <div><span>CO total</span><b>${money(t.co)}</b></div>
            <div><span>Revised total</span><b>${money(t.revised)}</b></div>
            <div><span>Material cost</span><b>${money(t.mat)}</b></div>
            <div><span>Labor hours</span><b>${t.lh.toLocaleString()}</b></div>
            <div><span>Labor cost</span><b>${money(t.lab)}</b></div>
            <div><span>Travel cost</span><b>${money(t.trav)}</b></div>
            ${t.bond?`<div><span>Bond cost</span><b>${money(t.bond)}</b></div>`:''}
            <div class="rem ${t.remaining<0?'neg':''}"><span>Remaining</span><b>${money(t.remaining)}</b></div>
          </div>
          <div class="form" style="margin-top:12px">${fld('Award date','awardDate',j.awardDate,'date')}</div>
          ${completeRow(j)}
        </div>
        <div class="card">
          ${jobTabs(j)}
          ${openTab==='quotes' ? (awarded ? quotesTab(j) : logTable(j,'mat')) : openTab==='tools' ? (awarded ? ToolReq.tab(j) : logTable(j,'mat')) : logTable(j,openTab)}
        </div>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
      ${isChild(j) ? `<button class="btn" id="dDetach">↩ Make this its own job again</button>`
        : childrenOf(j.id).length ? `<span class="note" style="align-self:center">This job has change orders, so it can't become a change order itself.</span>`
        : `<button class="btn" id="dMakeCO">↪ Add as change order to another job</button>`}
      <button class="btn" id="dDelete" style="color:var(--lost);border-color:#efc4bf">🗑 Delete this job</button></div>
  </div>`;
  const newDb = $('#drawer .db'); newDb._job = j.id;
  if(keepScroll){ holdScroll(newDb, wasTall); newDb.scrollTop = keepScroll; }

  $('#dClose').onclick = closeJob;
  FollowUp.datalist();
  $('#dIdBtn').onclick = e=>{ e.stopPropagation(); idMenu(j, e.currentTarget); };
  document.querySelectorAll('#drawer [data-copypath]').forEach(b=>b.onclick = async ()=>{
    const t = b.dataset.copypath;
    try{ await navigator.clipboard.writeText(t); toast('Path copied. Paste it into File Explorer.'); }
    catch(_){ toast(t); }
  });
  JobChat.wire(j);
  QuoteTab.wire(j);
  DocTab.wire(j);
  ToolReq.wire(j);
  if($('#dComplete')) $('#dComplete').onclick = ()=>completeJob(j);
  if($('#dReopen')) $('#dReopen').onclick = ()=>reopenJob(j);
  $('#dStatus').onchange = e=>setStatus(j.id, e.target.value);
  $('#unlock').onclick = ()=>setStatus(j.id,'Awarded');
  $('#drawer').querySelectorAll('[data-view],[data-openjob]').forEach(b=>b.onclick=()=>{ openId = b.dataset.view||b.dataset.openjob; renderDrawer(); $('#drawer .db').scrollTop=0; });
  if($('#dMakeCO')) $('#dMakeCO').onclick = ()=>pickParent(j);
  if($('#dDetach')) $('#dDetach').onclick = async ()=>{
    const P = parentOf(j);
    if(!await askSure('Make this its own job again?', `${j.name} will no longer be a change order of ${P.name}. Its amount comes off ${P.name}'s change order total.`, 'Detach')) return;
    j.parentId = null; changed(); toast('Now its own job');
  };
  $('#dDelete').onclick = async ()=>{
    if(!await askSure('Delete this job?', `${j.name}${jid(j)?' ('+jidLabel(j)+')':''} will move to Recently deleted. You can restore it for ${Store.TRASH_DAYS} days, then it is removed for good.`, 'Delete job')) return;
    Store.trashJob(j); closeJob(); render(); toast('Moved to Recently deleted');
  };
  $('#revSave').onclick = ()=>saveRevision(j);
  if($('#revOpen')) $('#revOpen').onclick = ()=>revHistory(j);
  if($('#recapBtn')) $('#recapBtn').onclick = ()=>openRecap(j);
  if($('#letterBtn')) $('#letterBtn').onclick = ()=>openLetter(j);
  if($('#recapImp')) $('#recapImp').onclick = ()=>importRecap(j);
  if($('#rateSel')) $('#rateSel').onchange = e=>{ const v = e.target.value;
    if(v==='std') j.rates = null; else if(v==='own') return; else j.rates = structuredClone((Store.settings.rateSets||[])[+v]);
    changed(); toast(`Using ${jobRates(j).name} for this job`); };
  if($('#rateEdit')) $('#rateEdit').onclick = ()=>editJobRates(j);
  $('#useBid').onclick = ()=>{ j.bidTotal = Math.round(bidBuild(j).suggested*100)/100; changed(); toast('Bid total updated'); };

  $('#drawer').querySelectorAll('[data-k]').forEach(el=>el.onchange=()=>{
    const k = el.dataset.k; let v = el.value;
    if(k==='bidTotal'||k==='pct') v = v===''?0:+v;
    if(k==='federal') v = v==='yes';
    if(k==='sv' || k==='customer' || k==='lostReason') v = v.trim();
    if(k==='jobNo'){ v = v.trim(); if(v && !jobNoFree(j, v)) { toast(`Job ${v} is already used by another job.`); el.value = j.jobNo||''; return; } if(v !== jnum(j)) j.jobNoAt = v ? today() : ''; }
    j[k] = v; Store.save(); render();
    if(['bidTotal','name','sv','federal','jobNo'].includes(k)) renderDrawer();
  });
  $('#drawer').querySelectorAll('[data-bb]').forEach(el=>el.onchange=()=>{ j.bidBond[el.dataset.bb] = el.dataset.bb==='pct' ? (+el.value||0) : el.value; changed(); });
  $('#drawer').querySelectorAll('[data-mk]').forEach(el=>el.onchange=()=>{ j.markup[el.dataset.mk] = +el.value||0; changed(); });
  $('#drawer').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ openTab=b.dataset.tab; renderDrawer(); });
  $('#drawer').querySelectorAll('.tabs .tab.on, .jscroll .jtab.on').forEach(b=>{ const s=b.parentElement; if(s.scrollWidth>s.clientWidth){ const l=b.offsetLeft-s.offsetLeft; if(l<s.scrollLeft||l+b.offsetWidth>s.scrollLeft+s.clientWidth) s.scrollLeft=Math.max(0,l-24); } });
  $('#drawer').querySelectorAll('[data-btab]').forEach(b=>b.onclick=()=>{ bidTab=b.dataset.btab; renderDrawer(); });
  $('#drawer').querySelectorAll('[data-log]').forEach(w=>bindLog(j,w));
}
