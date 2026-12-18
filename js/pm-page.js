/* ==========================================================================
   v0.59 PROJECT MANAGER page
   Billing schedule for awarded jobs, saved on the job as j.pm:
     setup  {billTo, contact, billDay, terms, retain, retainHalf, format, firstMonth, months, notes}
     sov    [{id, desc, value, src}]      schedule of values (src 'co:<id>' = change order line)
     apps   [{id, no, periodTo, status, sentDate, paidDate, paidAmt, retain, pct:{sovId:%}, note}]
     plan   {'YYYY-MM': planned $}
   Math follows the usual application for payment (G702 / G703 style):
     completed to date = value x % complete, retainage = completed x retainage %,
     earned less retainage - previous apps = current payment due.
   View-only accounts see everything, change nothing. v0.60: Plumbing project
   manager accounts edit this page (saved in pm/<job id>) but not the jobs.
   ========================================================================== */
const PM = window.PM = {
  /* v0.96 hid billing, v1.06 removed its code (schedule of values, pay apps, retainage, billing plan). The saved billing data in j.pm (sov, apps, plan, setup) is NOT touched: it stays in every job and in backups. */
  sel: null, sec: 'bill', q: '', showDone: false,
  ed(){ return !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEditPM()); },
  rid(){ return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); },
  r2(n){ return Math.round((+n||0)*100)/100; },
  jobs(){ return Store.jobs.filter(j=>j.bidStatus==='Awarded' && !isChild(j)); },
  data(j){ if(!j.pm) j.pm = {}; return j.pm; },
  approvedCOs(j){
    const kids = childrenOf(j.id).filter(c=>c.bidStatus==='Awarded').map(c=>({key:'co:'+c.id, label:'CO · ' + (c.name||jid(c)||'Change order'), amt:+c.bidTotal||0}));
    const typed = (j.changeOrders||[]).filter(c=>c.status==='Approved').map((c,i)=>({key:'tco:'+(c.no||i)+':'+String(c.desc||'').slice(0,20), label:'CO ' + (c.no||'') + (c.desc?' · '+c.desc:''), amt:+c.amount||0}));
    return kids.concat(typed);
  },
  contract(j){
    const base = +j.bidTotal||0, cos = this.approvedCOs(j).reduce((a,c)=>a+c.amt,0);
    const pend = totals(j).co - cos;
    return {base, cos, total: base + cos, pending: Math.max(0, pend)};
  },
  save(){ Store.save(); this.render(); },

  /* ---------- page ---------- */
  show(id){
    document.body.classList.add('pmon');
    if(typeof closeJob==='function' && openId) closeJob();
    if(id!==undefined) this.sel = id;
    this.nav(true); this.render(); window.scrollTo({top:0});
    try{ history.replaceState(null,'', '#pm' + (this.sel?'/'+encodeURIComponent(this.sel):'')); }catch(_){}
  },
  hide(){
    document.body.classList.remove('pmon'); this.nav(false);
    try{ history.replaceState(null,'', location.pathname + location.search); }catch(_){}
  },
  nav(on){
    const a = $('#btnJobs'), b = $('#btnPM'); if(a) a.classList.toggle('on', !on); if(b) b.classList.toggle('on', on);
    document.querySelectorAll('#iostab button').forEach(x=>{ if(x.dataset.t==='jobs') x.classList.toggle('on', !on); if(x.dataset.t==='pm') x.classList.toggle('on', on); });
  },
  render(){
    if(!document.body.classList.contains('pmon')) return;
    const el = $('#pmPage'), ae = document.activeElement;
    if(ae && el.contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName) && !this._force){ this._pending = true; return; }
    this._force = false; this._pending = false;
    const J = this.jobs(), ed = this.ed();
    if(this.sel && Store.jobs.length && !Store.get(this.sel)) this.sel = null;
    const act = J.filter(j=>!j.completedDate);
    const listScroll = el.querySelector('.pmlist .lb') ? el.querySelector('.pmlist .lb').scrollTop : 0;
    el.innerHTML = `<div class="pm ${this.sel?'hassel':''}">
      <div class="pmhead"><div><h1>Project Manager</h1><p>Change orders, submittals, RFIs, inspections, foreman reports and meetings for awarded jobs${ed?'':' · view only'}</p></div></div>
      ${PMT.statsHTML(act)}
      <div class="pmwrap">
        <aside class="pmlist">${this.listHTML(J)}</aside>
        <section class="pmmain">${this.sel && Store.get(this.sel) ? this.jobHTML(Store.get(this.sel)) : `<div class="pmcard pmempty"><b>Pick a job</b>Choose an awarded job on the left to work its logs.</div>`}</section>
      </div>
      ${this.ideasHTML()}
    </div>`;
    const lb = el.querySelector('.pmlist .lb'); if(lb) lb.scrollTop = listScroll;
    this.wire(el);
  },
  listHTML(J){
    const q = this.q.toLowerCase();
    const m = J.filter(j=>!q || (j.name+' '+(j.sv||'')+' '+(j.jobNo||'')).toLowerCase().includes(q));
    const row = j=>PMT.rowHTML(j, this.sel===j.id);
    const act = m.filter(j=>!j.completedDate), done = m.filter(j=>j.completedDate);
    act.sort((a,b)=>PMT.rank(b)-PMT.rank(a) || String(a.name).localeCompare(String(b.name)));
    return `<div class="lh"><input type="search" id="pmQ" placeholder="Search awarded jobs" value="${esc(this.q)}" autocomplete="off"></div>
      <div class="lb">${J.length ? '' : `<div class="pmempty" style="padding:24px 12px"><b>No awarded jobs yet</b>Jobs show here once they are marked Awarded.</div>`}
      ${act.length?`<div class="grp">Active · ${act.length}</div>${act.map(row).join('')}`:''}
      ${done.length?`<button type="button" class="pmrow grp" id="pmDone" style="text-transform:uppercase">${this.showDone?'▾':'▸'} Completed · ${done.length}</button>${this.showDone?done.map(row).join(''):''}`:''}
      ${J.length && !m.length ? `<div class="pmempty" style="padding:20px 12px">No match</div>`:''}</div>`;
  },
  jobHTML(j){
    const c = this.contract(j);
    const top = `<div class="pmjh"><div><button type="button" class="btn sm pmback" id="pmBack">‹ All jobs</button>
        <div class="id" style="margin-top:6px">${esc(jidLabel(j)||'No SV #')}${j.federal?' · <span class="pill fed">Bond</span>':''}${j.completedDate?' · Completed '+fdate(j.completedDate):''}</div>
        <h2>${esc(j.name)}</h2></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="btn sm" id="pmOpenJob">Open job</button></div></div>`;
    const base = `<div><span>Original contract</span><b class="num">${money(c.base)}</b></div>
        <div><span>Approved COs</span><b class="num">${money(c.cos)}</b></div>
        <div><span>Contract to date</span><b class="num">${money(c.total)}</b></div>`;
    return `<div class="pmcard">${top}<div class="pmsum c4">${base}<div><span>Pending COs</span><b class="num">${money(c.pending)}</b></div></div></div>` + PMT.segHTML(j) + PMT.html(j, this.sec);
  },
  ideasHTML(){
    const I = [
      [4,'Schedule & 3-week look-ahead','Key dates (mobilize, underground, rough-in, top-out, trim, substantial completion) and a rolling 3-week look-ahead of crew and material needs.','The look-ahead is what the GC asks for at every weekly meeting.','Feeds the Labor tab.'],
      [8,'Certified payroll','Weekly WH-347 checklist for prevailing-wage jobs: week ending, submitted, wage decision number, apprentices.','Pay apps get held when certified payroll is late.','Turned on per job when the contract calls for it.'],
      [9,'Closeout checklist','Punch list, O&M manuals, as-builts, warranties, attic stock, owner training, final lien waiver, retainage release.','Retainage isn\'t released until closeout documents are in.','Last step before Mark job completed.'],
      [11,'Buyout tracker','Each supplier quote and sub as a purchase: budget from the bid, actual PO, savings or overrun, PO sent and signed.','Locks in material prices early and shows buyout savings.','Uses Supplier quotes and Subcontractors from the bid.']
    ];
    return `<section class="pmideas"><div class="ih"><div><h2>More tools for this page</h2><p class="s">Proposed, not built yet. Change orders, submittals, RFIs, inspections, weekly foreman reports and meetings are now on each job above. Tell me which of these you want next.</p></div><span class="pmtag prop">Proposed · ${I.length} ideas</span></div>
      <div class="pmgrid">${I.map(x=>`<div class="pmidea"><div class="t"><span class="n">${x[0]}</span><div><b>${x[1]}</b></div></div><p>${x[2]}</p><div class="why">Why: ${x[3]}</div>${x[4]?`<div class="ties">${x[4]}</div>`:''}</div>`).join('')}</div></section>`;
  },
  wire(el){
    const j = this.sel ? Store.get(this.sel) : null;
    const q = el.querySelector('#pmQ'); if(q) q.oninput = ()=>{ this.q = q.value; const lb = el.querySelector('.pmlist'); lb.innerHTML = this.listHTML(this.jobs()); this.wire(el); const nq = el.querySelector('#pmQ'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); };
    el.querySelectorAll('[data-pmjob]').forEach(b=>b.onclick=()=>{ this.sel = b.dataset.pmjob; this._force = true; this.show(); });
    const dn = el.querySelector('#pmDone'); if(dn) dn.onclick = ()=>{ this.showDone = !this.showDone; this._force = true; this.render(); };
    const bk = el.querySelector('#pmBack'); if(bk) bk.onclick = ()=>{ this.sel = null; this._force = true; this.show(); };
    if(!j) return;
    PMT.wire(el, j);
    const oj = el.querySelector('#pmOpenJob'); if(oj) oj.onclick = ()=>openJob(j.id);
  }
};
/* hook the page into the app */
(function(){
  const _render = render;
  render = function(){ _render.apply(this, arguments); PM.render(); };
  $('#btnPM').onclick = ()=>PM.show();
  $('#btnJobs').onclick = ()=>{ PM.hide(); window.scrollTo({top:0}); };
  document.querySelectorAll('#iostab button').forEach(b=>{ const t = b.dataset.t, was = b.onclick;
    if(t==='pm') b.onclick = ()=>PM.show();
    else if(t==='jobs') b.onclick = function(){ PM.hide(); if(was) was.apply(this, arguments); };
  });
  document.addEventListener('focusout', ()=>setTimeout(()=>{ if(PM._pending && !($('#pmPage').contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) PM.render(); }, 0));
  const m = /^#pm(?:\/(.+))?$/.exec(location.hash);
  if(m) PM.show(m[1] ? decodeURIComponent(m[1]) : null);
})();
