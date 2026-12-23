/* ==========================================================================
   v0.94 PROJECT MANAGER job logs (picked from the "More tools" list: 1, 2, 3, 5, 6 as weekly foreman reports, 12)
   Each awarded job on the Project Manager page gets: Billing | Change orders | Submittals | RFIs | Inspections |
   Foreman reports | Meetings. Nothing is kept twice:
     Change orders   = the linked change order jobs made with + New change order (+ earlier typed lines), read live.
                       Extra on j.pm: pcos [{id,no,desc,from,noticed,rom,status,note}] possible changes before they are priced,
                       coLog {<co job id>: {ref, note}} the GC's number / note for a change order.
     Submittals      = j.submittals (same list as the job's Buyout & field card). Extra on j.pm: subx {<id>: {spec, need, lead}}.
     RFIs            = j.rfis of the job and its change orders (made in the RFI maker). Read only here; opens the RFI maker.
     Inspections     = j.pm.insp [{id,type,req,date,by,result,re,note}]
     Foreman reports = j.foremanReports (the weekly report, with this job's own questions). Read only here; opens the report window.
     Meetings        = j.pm.meet [{id,date,title,who,notes,items:[{id,text,owner,due,done}]}]
   Who can change what: everything saved on j.pm follows the Project Manager page (owner, manager, estimator, project manager).
   Things saved on the job itself (submittal lines, RFIs, foreman reports, new change orders) need an account that can edit jobs.
   View-only accounts see it all and change nothing.
   ========================================================================== */
const PMT = window.PMT = {
  SECS: [['bill','Billing'],['co','Change orders'],['sub','Submittals'],['rfi','RFIs'],['insp','Inspections'],['fr','Foreman reports'],['meet','Meetings']],
  SUB_ST: ['Not submitted','Submitted','Approved','Approved as noted','Revise & resubmit','Rejected'],
  PCO_ST: ['Watching','Notice sent to GC','Pricing','Made a change order','Dropped'],
  INSP_ST: ['Requested','Scheduled','Passed','Failed','Partial pass','Cancelled'],
  INSP_TYPES: ['Underground plumbing','Rough-in','Top-out','Water pressure test','Sewer / DWV test','Gas pressure test','Above ceiling','Backflow test','Fire stopping','Final'],
  openMeet: null,
  edJob(){ return !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canLog()); },      // submittals, RFIs, new change order
  edFull(){ return !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit()); },   // foreman reports
  d(j){ const p = PM.data(j); p.pcos = p.pcos||[]; p.coLog = p.coLog||{}; p.subx = p.subx||{}; p.insp = p.insp||[]; p.meet = p.meet||[]; return p; },
  days(a, b){ if(!a) return null; const t = s => new Date(String(s).slice(0,10)+'T00:00:00'); const n = Math.round((t(b||today()) - t(a))/864e5); return isFinite(n) ? n : null; },
  short(s){ return s ? fdate(s).replace(/, \d{4}$/,'') : '—'; },
  cut(s, n){ s = String(s||'').replace(/\s+/g,' ').trim(); return s.length>n ? s.slice(0,n-1)+'…' : s; },

  /* ---------- what each log holds ---------- */
  cos(j){
    const d = this.d(j);
    const kids = childrenOf(j.id).map(c=>{ const st = coStatus(c.bidStatus), wait = st==='Pending' && c.bidStatus==='Bid Sent' ? this.days(c.sentDate) : null;
      return {kind:'job', id:c.id, c, no:jid(c)||'', desc:c.name||'Change order', amt:+c.bidTotal||0, st, stage: st==='Pending' ? (c.bidStatus==='Bid Sent' ? 'Sent, waiting' : 'Pricing') : st, started:c.startDate||'', sent:c.sentDate||'', decided: st==='Approved' ? (c.awardDate||'') : '', wait, x:d.coLog[c.id]||{}}; });
    const typed = (j.changeOrders||[]).map((c,i)=>({kind:'typed', id:'t'+i, no:c.no||'', desc:c.desc||'Change order', amt:+c.amount||0, st:c.status||'Pending', stage:c.status||'Pending', started:c.date||'', sent:c.date||'', decided:'', wait:null, x:{}}));
    return kids.concat(typed);
  },
  rfis(j){
    const out = []; [j].concat(childrenOf(j.id)).forEach(o=>(o.rfis||[]).forEach(r=>{
      const ans = !!(r.resp && String(r.resp.text||'').trim()), st = ans ? 'Answered' : r.made ? 'Open' : 'Draft';
      out.push({o, r, st, open: st==='Open' ? this.days(r.date) : null}); }));
    return out.sort((a,b)=>String(a.r.no||'').localeCompare(String(b.r.no||''), 'en', {numeric:true}));
  },
  reports(j){ return (j.foremanReports||[]).slice().sort((a,b)=>String(b.week||'').localeCompare(String(a.week||'')) || String(b.at||'').localeCompare(String(a.at||''))); },
  actions(j){ const out = []; this.d(j).meet.forEach(m=>(m.items||[]).forEach(a=>out.push({m, a}))); return out; },
  counts(j){
    const d = this.d(j), t = today();
    const C = this.cos(j).filter(x=>x.st==='Pending'), P = d.pcos.filter(p=>!/^(Made|Dropped)/.test(p.status||''));
    const S = (j.submittals||[]).filter(s=>s.status==='Submitted' || s.status==='Revise & resubmit');
    const R = this.rfis(j).filter(x=>x.st==='Open');
    const I = d.insp.filter(x=>/^(Requested|Scheduled|Failed)/.test(x.result||'Requested') && !(x.result==='Failed' && x.reDone));
    const A = this.actions(j).filter(x=>!x.a.done);
    const F = this.reports(j), late = F.length && !j.completedDate ? this.days(F[0].week) : null;
    return {
      bill: window.PMB ? PMB.counts(j) : {n:0,hot:false},
      co:  {n: C.length + P.length, hot: C.some(x=>x.wait!=null && x.wait>14)},
      sub: {n: S.length, hot: S.some(s=>s.status==='Revise & resubmit' || (this.days(s.sent)||0)>14)},
      rfi: {n: R.length, hot: R.some(x=>(x.open||0)>7)},
      insp:{n: I.length, hot: I.some(x=>x.result==='Failed')},
      fr:  {n: F.length, hot: late!=null && late>10},
      meet:{n: A.length, hot: A.some(x=>x.a.due && x.a.due<t)}
    };
  },
  /* v0.96 (no billing): the page's top numbers, the job list rows and their order come from the logs */
  att(j){ const n = this.counts(j); let open = 0, hot = 0; ['co','sub','rfi','insp','meet'].forEach(k=>{ open += n[k].n; if(n[k].hot) hot++; }); if(n.fr.hot) hot++; return {n, open, hot}; },
  rank(j){ const a = this.att(j); return a.hot*1000 + a.open; },
  rowHTML(j, on){
    const a = this.att(j), c = PM.contract(j);
    return `<button type="button" class="pmrow ${on?'on':''}" data-pmjob="${esc(j.id)}">
      <div class="t"><span class="id">${esc(jidLabel(j)||'No SV #')}</span>${a.hot ? `<span class="pmtag late">${a.hot} late</span>` : a.open ? `<span class="pmtag due">${a.open} open</span>` : '<span class="pmtag ok">Nothing open</span>'}</div>
      <div class="nm">${esc(j.name)}</div>
      <div class="sub" style="margin-top:0"><span class="num">${money(c.total)}${c.pending?` · ${money(c.pending)} pending`:''}</span><span>${a.open ? a.open + ' open' : ''}</span></div>
    </button>`;
  },
  statsHTML(J){
    const A = J.map(j=>this.att(j)), sum = k => A.reduce((t,a)=>t+a.n[k].n,0), hot = k => A.filter(a=>a.n[k].hot).length;
    const pend = J.reduce((t,j)=>t+PM.contract(j).pending,0), contract = J.reduce((t,j)=>t+PM.contract(j).total,0);
    const late = (k, word) => hot(k) ? `<span style="color:var(--lost)">${word} on ${hot(k)} job${hot(k)>1?'s':''}</span>` : 'Nothing late';
    return `<div class="pmstats">
      <div class="pmstat"><span>Contract value</span><b class="num">${money(contract)}</b><small>${J.length} active awarded job${J.length===1?'':'s'}</small></div>
      <div class="pmstat"><span>Pending change orders</span><b class="num">${money(pend)}</b><small>${late('co','Waiting over 14 days')}</small></div>
      <div class="pmstat"><span>Submittals out · open RFIs</span><b class="num">${sum('sub')} · ${sum('rfi')}</b><small>${hot('sub')||hot('rfi') ? (n=>`<span style="color:var(--lost)">Late on ${n} job${n>1?'s':''}</span>`)(A.filter(a=>a.n.sub.hot||a.n.rfi.hot).length) : 'Nothing late'}</small></div>
      <div class="pmstat"><span>Open action items</span><b class="num">${sum('meet')}</b><small>${late('meet','Past due')}</small></div>
    </div>`;
  },
  segHTML(j){
    const n = this.counts(j);
    return `<div class="seg pmsec" role="tablist" aria-label="Job sections">${this.SECS.map(([k,l])=>`<button type="button" role="tab" aria-selected="${PM.sec===k}" class="${PM.sec===k?'on':''}" data-pmsec="${k}">${l}${n[k]&&n[k].n?` <span class="n ${n[k].hot?'hot':''}">${n[k].n}</span>`:''}</button>`).join('')}</div>`;
  },
  html(j, sec){ return ({bill:j=>PMB.html(j), co:this.coHTML, sub:this.subHTML, rfi:this.rfiHTML, insp:this.inspHTML, fr:this.frHTML, meet:this.meetHTML}[sec]||this.coHTML).call(this, j); },

  /* ---------- small builders ---------- */
  inp(list, id, k, val, ed, o={}){
    const a = `data-pmt="${list}" data-id="${esc(id)}" data-k="${k}"${o.mid?` data-mid="${esc(o.mid)}"`:''}`;
    if(!ed) return o.type==='date' ? `<span class="num">${val?this.short(val):'—'}</span>` : o.type==='money' ? `<span class="num">${val!==''&&val!=null?money(val):'—'}</span>` : o.type==='check' ? (val?'Yes':'—') : `<span>${esc(val||'—')}</span>`;
    if(o.type==='select') return `<select ${a} aria-label="${esc(o.label||k)}">${o.list.map(x=>`<option ${x===val?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
    if(o.type==='check') return `<label class="chk"><input type="checkbox" ${a} ${val?'checked':''}> ${esc(o.label||'')}</label>`;
    if(o.type==='area') return `<textarea rows="${o.rows||3}" ${a} placeholder="${esc(o.ph||'')}" aria-label="${esc(o.label||k)}">${esc(val||'')}</textarea>`;
    if(o.type==='money') return `<input class="r num" type="number" step="any" inputmode="decimal" ${a} value="${val!==''&&val!=null?esc(val):''}" placeholder="${esc(o.ph||'0')}" aria-label="${esc(o.label||k)}">`;
    return `<input type="${o.type||'text'}" ${a} value="${esc(val||'')}" placeholder="${esc(o.ph||'')}" aria-label="${esc(o.label||k)}" ${o.dl?`list="${o.dl}"`:''}>`;
  },
  tag(cls, t){ return `<span class="pmtag ${cls}">${esc(t)}</span>`; },
  del(list, id, label, mid){ return `<td class="x"><button type="button" class="pmx" data-pmtdel="${list}" data-id="${esc(id)}"${mid?` data-mid="${esc(mid)}"`:''} title="${esc(label)}" aria-label="${esc(label)}">✕</button></td>`; },
  head(title, hint, btns){ return `<div class="pmth"><div><h3>${title}</h3><p class="hint">${hint}</p></div>${btns?`<div class="btns">${btns}</div>`:''}</div>`; },

  /* ---------- 1 change order log ---------- */
  coHTML(j){
    const d = this.d(j), ed = PM.ed(), edJob = this.edJob(), L = this.cos(j);
    const sum = st => L.filter(x=>x.st===st).reduce((a,x)=>a+x.amt,0), cnt = st => L.filter(x=>x.st===st).length;
    const pend = L.filter(x=>x.st==='Pending'), oldest = Math.max(0, ...pend.map(x=>x.wait||0));
    const live = d.pcos.filter(p=>!/^(Made|Dropped)/.test(p.status||'')), rom = live.reduce((a,p)=>a+(+p.rom||0),0);
    const stTag = x => x.st==='Approved' ? this.tag('ok','Approved') : x.st==='Rejected' ? this.tag('late','Rejected') : x.stage==='Sent, waiting' ? this.tag('due', 'Sent' + (x.wait!=null ? ' · ' + x.wait + ' day' + (x.wait===1?'':'s') + ' waiting' : '')) : this.tag('draft','Pricing');
    const rows = L.map(x=>`<tr>
        <td class="nw num" data-l="CO #">${esc(x.no)||'—'}</td>
        <td class="full"><b class="t">${esc(x.desc)}</b>${x.kind==='typed'?'<small class="sub">Earlier typed line</small>':''}</td>
        <td class="r num" data-l="Amount">${money(x.amt)}</td>
        <td class="nw" data-l="Status">${stTag(x)}</td>
        <td class="nw num" data-l="Sent">${x.sent?this.short(x.sent):'—'}</td>
        <td data-l="GC's CO # / note">${x.kind==='job' ? this.inp('colog', x.id, 'ref', x.x.ref, ed, {ph:"GC's number or note", label:"GC's change order number or note"}) : ''}</td>
        <td class="nw">${x.kind==='job' ? `<button type="button" class="btn sm" data-pmtopen="${esc(x.id)}">Open</button>` : ''}</td>
      </tr>`).join('');
    const prow = p => { const off = /^(Made|Dropped)/.test(p.status||''); return `<tr class="${off?'off':''}">
        <td class="full ${ed?'hasx':''}">${ed ? this.inp('pco', p.id, 'desc', p.desc, true, {ph:'What changed (e.g. owner added 2 hose bibs at dock)', label:'What changed'}) : `<b class="t">${esc(p.desc||'—')}</b>`}</td>
        <td data-l="No.">${this.inp('pco', p.id, 'no', p.no, ed, {label:'Number'})}</td>
        <td class="w2" data-l="Came from">${this.inp('pco', p.id, 'from', p.from, ed, {ph:'RFI 004, GC email, field', label:'Where it came from'})}</td>
        <td class="w-date" data-l="First noticed">${this.inp('pco', p.id, 'noticed', p.noticed, ed, {type:'date', label:'First noticed'})}</td>
        <td class="w-amt r" data-l="Rough amount">${this.inp('pco', p.id, 'rom', p.rom, ed, {type:'money', label:'Rough amount'})}</td>
        <td class="w-st" data-l="Status">${ed ? this.inp('pco', p.id, 'status', p.status||'Watching', ed, {type:'select', list:this.PCO_ST, label:'Status'}) : this.tag(off?'':'due', p.status||'Watching')}</td>
        <td class="nw act">${edJob && !off ? `<button type="button" class="btn sm" data-pmtmkco="${esc(p.id)}">Price it</button>` : ''}</td>
        ${ed?this.del('pco', p.id, 'Remove possible change'):''}
      </tr>`; };
    return `<div class="pmcard">${this.head('Change order log', 'Every change from first notice to approved. Priced change orders are the ones made with + New change order.', edJob ? `<button type="button" class="btn primary" id="pmtNewCO">+ New change order</button>` : '')}
      <div class="pmkpi"><span>Approved <b class="num">${money(sum('Approved'))}</b> · ${cnt('Approved')}</span><span class="${oldest>14?'hot':''}">Pending <b class="num">${money(sum('Pending'))}</b> · ${cnt('Pending')}${oldest?` · oldest ${oldest} days`:''}</span>${cnt('Rejected')?`<span>Rejected <b class="num">${money(sum('Rejected'))}</b> · ${cnt('Rejected')}</span>`:''}<span>Not priced yet <b class="num">${money(rom)}</b> · ${live.length}</span></div>
      <div class="pmscroll"><table class="pmtbl stack"><thead><tr><th>CO #</th><th>Change order</th><th class="r">Amount</th><th>Status</th><th>Sent</th><th>GC's CO # / note</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td class="full" colspan="7" style="color:var(--muted)">No change orders on this job yet.</td></tr>`}</tbody></table></div>
      <div class="pmsub">Possible changes, not priced yet</div>
      <div><table class="pmtbl rows"><thead><tr><th>No.</th><th>What changed</th><th>Came from</th><th>First noticed</th><th class="r">Rough amount</th><th>Status</th><th></th>${ed?'<th></th>':''}</tr></thead>
        <tbody>${d.pcos.map(prow).join('') || `<tr><td class="full" colspan="8" style="color:var(--muted)">Nothing waiting. Log a change here the day you hear about it, before it is priced.</td></tr>`}</tbody></table></div>
      ${ed?`<div class="pmbtns pmedit"><button type="button" class="btn" id="pmtAddPco">+ Possible change</button></div>`:''}
    </div>`;
  },

  /* ---------- 2 submittal log ---------- */
  subHTML(j){
    const d = this.d(j), ed = PM.ed(), edJob = this.edJob(), L = j.submittals||[];
    const docs = (typeof docsOf==='function' ? docsOf(j) : []).concat(j.quotePdfs||[]);
    const ok = s => /^Approved/.test(s.status||''), out = L.filter(s=>s.status==='Submitted');
    const lead = L.filter(s=>(d.subx[s.id]||{}).lead && !ok(s));
    const cls = s => ok(s) ? 'ok' : s.status==='Submitted' ? 'sent' : /^(Revise|Rejected)/.test(s.status||'') ? 'late' : 'draft';
    const rows = L.map(s=>{ const x = d.subx[s.id]||{}, w = s.status==='Submitted' ? this.days(s.sent) : null, f = s.file && docs.find(e=>e.id===s.file);
      return `<tr>
        <td class="full ${edJob?'hasx':''}">${edJob ? this.inp('sub', s.id, 'item', s.item, true, {ph:'What it is (e.g. Fixtures, Valves, Water heater)', label:'Submittal'}) : `<b class="t">${esc(s.item||'—')}</b>`}${x.lead && !ok(s) ? '<div style="margin-top:5px"><span class="pmtag late">Long lead, not approved</span></div>' : ''}</td>
        <td data-l="No.">${this.inp('sub', s.id, 'no', s.no, edJob, {label:'Submittal number'})}</td>
        <td class="w-sm" data-l="Spec section">${this.inp('subx', s.id, 'spec', x.spec, ed, {ph:'22 40 00', label:'Spec section'})}</td>
        <td class="w-st" data-l="Status">${edJob ? this.inp('sub', s.id, 'status', s.status||'Not submitted', true, {type:'select', list:this.SUB_ST, label:'Status'}) : this.tag(cls(s), s.status||'Not submitted')}</td>
        <td class="w-date" data-l="Sent to GC">${this.inp('sub', s.id, 'sent', s.sent, edJob, {type:'date', label:'Sent to GC'})}${w!=null && w>0 ? `<small class="sub" style="${w>14?'color:var(--lost)':''}">${w} day${w===1?'':'s'} out</small>` : ''}</td>
        <td class="w-date" data-l="Returned">${this.inp('sub', s.id, 'back', s.back, edJob, {type:'date', label:'Returned'})}</td>
        <td class="w-date" data-l="Needed on site">${this.inp('subx', s.id, 'need', x.need, ed, {type:'date', label:'Needed on site'})}</td>
        <td class="nw" data-l="Long lead">${this.inp('subx', s.id, 'lead', x.lead, ed, {type:'check', label:'Long lead'})}</td>
        <td class="w2" data-l="Stamp / comments">${this.inp('sub', s.id, 'note', s.note, edJob, {ph:'e.g. Reviewed, 7 comments', label:'Stamp or comments'})}</td>
        <td class="nw act">${f && f.url ? `<a class="btn sm" href="${esc(f.url)}" target="_blank" rel="noopener">File</a>` : ''}</td>
        ${edJob?this.del('sub', s.id, 'Delete submittal'):''}
      </tr>`; }).join('');
    return `<div class="pmcard">${this.head('Submittal log', 'What has gone to the GC and what came back. Material is not released until it is approved.', (edJob?`<button type="button" class="btn primary" id="pmtAddSub">+ Submittal</button>`:'') + `<button type="button" class="btn" data-pmtjob="1">Open job</button>`)}
      <div class="pmkpi"><span>Approved <b>${L.filter(ok).length}</b> of ${L.length}</span><span class="${out.some(s=>(this.days(s.sent)||0)>14)?'hot':''}">Out for review <b>${out.length}</b></span><span class="${L.some(s=>s.status==='Revise & resubmit')?'hot':''}">Revise &amp; resubmit <b>${L.filter(s=>s.status==='Revise & resubmit').length}</b></span><span class="${lead.length?'hot':''}">Long lead waiting <b>${lead.length}</b></span></div>
      <div><table class="pmtbl rows"><thead><tr><th>No.</th><th>Submittal</th><th>Spec</th><th>Status</th><th>Sent to GC</th><th>Returned</th><th>Needed on site</th><th>Long lead</th><th>Stamp / comments</th><th></th>${edJob?'<th></th>':''}</tr></thead>
        <tbody>${rows || `<tr><td class="full" colspan="11" style="color:var(--muted)">No submittals logged yet.</td></tr>`}</tbody></table></div>
      <p class="pmnote">Same list as the Submittals tab in the job's Buyout &amp; field card, where each one's "Covers" words and PDF are set.</p>
    </div>`;
  },

  /* ---------- 3 RFI log ---------- */
  rfiHTML(j){
    const edJob = this.edJob(), L = this.rfis(j);
    const n = st => L.filter(x=>x.st===st).length, old = Math.max(0, ...L.map(x=>x.open||0));
    const imp = r => { const c = r.costTbd ? 'Cost TBD' : String(r.cost||'').trim() ? 'Cost ' + String(r.cost).trim() : '', s = r.schedTbd ? 'Schedule TBD' : String(r.sched||'').trim() ? 'Schedule ' + String(r.sched).trim() : ''; return [c, s].filter(Boolean).join(' · '); };
    const rows = L.map(x=>{ const r = x.r, id = x.o.id + '|' + r.id;
      return `<tr>
        <td class="nw num" data-l="RFI #">${esc(r.no||'—')}</td>
        <td class="full"><b class="t">${esc(r.subject||'No subject yet')}</b>${x.o!==j?`<small class="sub">On ${esc(x.o.name||'change order')}</small>`:''}${x.st==='Answered' ? `<small class="sub">Answer: ${esc(this.cut(r.resp.text, 140))}</small>` : ''}</td>
        <td data-l="Sent to">${esc(this.cut(r.to, 40))||'—'}</td>
        <td class="nw num" data-l="Date">${r.date?this.short(r.date):'—'}</td>
        <td class="nw" data-l="Status">${x.st==='Answered' ? this.tag('ok', 'Answered' + (r.resp.date ? ' ' + this.short(r.resp.date) : '')) : x.st==='Open' ? this.tag((x.open||0)>7?'late':'due', 'Open' + (x.open!=null ? ' · ' + x.open + ' day' + (x.open===1?'':'s') : '')) : this.tag('draft','Draft')}</td>
        <td data-l="Cost / schedule">${esc(imp(r))||'—'}</td>
        <td class="nw"><button type="button" class="btn sm" data-pmtrfi="${esc(id)}">Open</button>${edJob ? ` <button type="button" class="btn sm" data-pmtrfico="${esc(id)}" title="Start a change order from this RFI">Change order</button>` : ''}</td>
      </tr>`; }).join('');
    return `<div class="pmcard">${this.head('RFI log', 'Every question sent, who has it and how long it has been open. RFIs are written in the RFI maker.', `<button type="button" class="btn ${edJob?'primary':''}" id="pmtRfi">${edJob ? (L.length ? 'RFI maker' : '+ New RFI') : 'Open RFI log'}</button>`)}
      <div class="pmkpi"><span class="${old>7?'hot':''}">Open <b>${n('Open')}</b>${old?` · oldest ${old} days`:''}</span><span>Answered <b>${n('Answered')}</b></span><span>Drafts <b>${n('Draft')}</b></span></div>
      <div class="pmscroll"><table class="pmtbl stack"><thead><tr><th>RFI #</th><th>Subject</th><th>Sent to</th><th>Date</th><th>Status</th><th>Cost / schedule</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td class="full" colspan="7" style="color:var(--muted)">No RFIs on this job yet.</td></tr>`}</tbody></table></div>
      <p class="pmnote">Open = the Word and PDF have been made and no answer is typed in yet. Type the answer in the RFI's Response section to close it.</p>
    </div>`;
  },

  /* ---------- 5 inspections ---------- */
  inspHTML(j){
    const d = this.d(j), ed = PM.ed(), L = d.insp, t = today();
    const cls = r => r==='Passed' ? 'ok' : r==='Failed' ? 'late' : r==='Scheduled' ? 'sent' : r==='Partial pass' ? 'due' : 'draft';
    const up = L.filter(x=>/^(Requested|Scheduled)/.test(x.result||'Requested')), fail = L.filter(x=>x.result==='Failed' && !x.reDone);
    const next = up.filter(x=>x.date && x.date>=t).sort((a,b)=>a.date.localeCompare(b.date))[0];
    const rows = L.map(x=>`<tr>
        <td class="full ${ed?'hasx':''}">${ed ? this.inp('insp', x.id, 'type', x.type, true, {ph:'Which inspection', dl:'pmtInspTypes', label:'Inspection'}) : `<b class="t">${esc(x.type||'—')}</b>`}</td>
        <td class="w-date" data-l="Asked for">${this.inp('insp', x.id, 'req', x.req, ed, {type:'date', label:'Date asked for'})}</td>
        <td class="w-date" data-l="Inspection date">${this.inp('insp', x.id, 'date', x.date, ed, {type:'date', label:'Inspection date'})}</td>
        <td data-l="Inspector">${this.inp('insp', x.id, 'by', x.by, ed, {ph:'Name, city or county', label:'Inspector'})}</td>
        <td class="w-st" data-l="Result">${ed ? this.inp('insp', x.id, 'result', x.result||'Requested', true, {type:'select', list:this.INSP_ST, label:'Result'}) : this.tag(cls(x.result), x.result||'Requested')}</td>
        <td class="w-date" data-l="Re-inspection">${x.result==='Failed' || x.re ? this.inp('insp', x.id, 're', x.re, ed, {type:'date', label:'Re-inspection date'}) + (x.result==='Failed' ? `<div style="margin-top:4px">${this.inp('insp', x.id, 'reDone', x.reDone, ed, {type:'check', label:'Passed on re-inspection'})}</div>` : '') : ''}</td>
        <td class="w2" data-l="Notes">${this.inp('insp', x.id, 'note', x.note, ed, {ph:'Permit #, what failed, who met the inspector', label:'Notes'})}</td>
        ${ed?this.del('insp', x.id, 'Remove inspection'):''}
      </tr>`).join('');
    return `<div class="pmcard">${this.head('Inspections', 'Each inspection from the request to pass or fail, with re-inspections.', ed ? `<button type="button" class="btn primary pmedit" id="pmtAddInsp">+ Inspection</button>` : '')}
      <div class="pmkpi"><span>Passed <b>${L.filter(x=>x.result==='Passed' || x.reDone).length}</b> of ${L.length}</span><span>Coming up <b>${up.length}</b>${next?` · next ${this.short(next.date)}`:''}</span><span class="${fail.length?'hot':''}">Failed, not cleared <b>${fail.length}</b></span></div>
      <datalist id="pmtInspTypes">${this.INSP_TYPES.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
      <div><table class="pmtbl rows"><thead><tr><th>Inspection</th><th>Asked for</th><th>Inspection date</th><th>Inspector</th><th>Result</th><th>Re-inspection</th><th>Notes</th>${ed?'<th></th>':''}</tr></thead>
        <tbody>${rows || `<tr><td class="full" colspan="8" style="color:var(--muted)">No inspections logged yet.</td></tr>`}</tbody></table></div>
      ${ed && !L.length ? `<div class="pmbtns pmedit"><button type="button" class="btn" id="pmtInspStd">Add the usual plumbing inspections</button></div>` : ''}
    </div>`;
  },

  /* ---------- 6 weekly foreman reports ---------- */
  frHTML(j){
    const edJob = this.edFull(), L = this.reports(j), last = L[0], hasFR = !!window.FR;
    const secs = r => hasFR ? FR.secsOf(j, r) : [{k:'done',t:'What was complete this week:'},{k:'next',t:'Where are we going next:'},{k:'holds',t:'Any hold-ups/ Delays encountered:'},{k:'outages',t:'Scheduled downtimes/ outages.'}];
    const ago = last && last.week ? this.days(last.week) : null, late = ago!=null && ago>10 && !j.completedDate;
    const qs = hasFR ? FR.secs(j) : [], own = Array.isArray(j.frSecs) && j.frSecs.length;
    const st = r => r.src==='upload' ? this.tag('sent','Uploaded') : r.made ? this.tag('ok','Made') : r.sent ? this.tag('sent','Sent in') : this.tag('draft','Draft');
    const rows = L.map(r=>`<tr>
        <td class="nw" data-l="Week ending"><b class="t num">${r.week?fdate(r.week):'—'}</b></td>
        <td data-l="Foreman">${esc(r.foreman||'—')}</td>
        <td class="nw" data-l="Status">${st(r)}</td>
        <td class="full" data-l="Hold-ups / delays">${esc(this.cut(r.holds, 160))||'<span style="color:var(--muted)">None noted</span>'}</td>
        <td data-l="Outages">${esc(this.cut(r.outages, 110))||'<span style="color:var(--muted)">None noted</span>'}</td>
        <td class="nw"><button type="button" class="btn sm" data-pmtfr="${esc(r.id)}">Open</button></td>
      </tr>`).join('');
    return `<div class="pmcard">${this.head('Weekly foreman reports', "The foreman's weekly report for this job, newest first. Reports are made or uploaded in the Foreman's report window.", hasFR ? `<button type="button" class="btn ${edJob?'primary':''}" id="pmtFr">${edJob ? (L.length ? "Foreman's reports" : '+ New weekly report') : "Open foreman's reports"}</button>` : '')}
      <div class="pmkpi"><span>Reports <b>${L.length}</b></span><span class="${late?'hot':''}">Last week ending <b>${last && last.week ? this.short(last.week) : '—'}</b>${ago!=null && ago>0 ? ` · ${ago} days ago` : ''}</span>${qs.length?`<span>${own?'This job\'s own questions':'Standard questions'} <b>${qs.length}</b></span>`:''}</div>
      ${late ? `<div class="pmwarn" style="margin:0 0 12px">⚠️ <span>No report since the week ending ${fdate(last.week)}. Ask the foreman for this week's.</span></div>` : ''}
      <div class="pmscroll"><table class="pmtbl stack"><thead><tr><th>Week ending</th><th>Foreman</th><th>Status</th><th>Hold-ups / delays</th><th>Outages</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td class="full" colspan="6" style="color:var(--muted)">No weekly reports on this job yet.</td></tr>`}</tbody></table></div>
      ${last ? `<div class="pmsub">Latest report · week ending ${last.week?fdate(last.week):'—'}${last.foreman?' · '+esc(last.foreman):''}</div>
        <div class="pmlatest">${secs(last).map(s=>{ const v = String(last[s.k]||'').trim(); return `<div><b>${esc(s.t)}</b><p class="${v?'':'none'}">${v?esc(v):'Nothing written'}</p></div>`; }).join('')}</div>` : ''}
    </div>`;
  },

  /* ---------- 12 meetings & action items ---------- */
  meetHTML(j){
    const d = this.d(j), ed = PM.ed(), t = today();
    const M = d.meet.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const A = this.actions(j), open = A.filter(x=>!x.a.done), late = open.filter(x=>x.a.due && x.a.due<t);
    if(this.openMeet && !M.some(m=>m.id===this.openMeet)) this.openMeet = null;
    const cur = this.openMeet || (M[0] && M[0].id);
    const dueTag = a => a.done ? this.tag('ok','Done') : !a.due ? '' : a.due<t ? this.tag('late','Late · ' + this.short(a.due)) : this.tag(this.days(t, a.due)<=7?'due':'', 'Due ' + this.short(a.due));
    const openRows = open.sort((x,y)=>String(x.a.due||'9999').localeCompare(String(y.a.due||'9999'))).map(({m,a})=>`<tr>
        <td class="full"><b class="t">${esc(a.text||'Action item')}</b><small class="sub">From ${esc(m.title||'meeting')} ${m.date?this.short(m.date):''}</small></td>
        <td data-l="Who owes it">${esc(a.owner||'—')}</td>
        <td class="nw" data-l="Due">${dueTag(a) || '—'}</td>
        <td class="nw">${ed ? this.inp('ai', a.id, 'done', a.done, true, {type:'check', label:'Done', mid:m.id}) : ''}</td>
      </tr>`).join('');
    const item = (m, a) => `<tr class="${a.done?'done':''}">
        <td class="full ${ed?'hasx':''}">${ed ? this.inp('ai', a.id, 'text', a.text, true, {ph:'What has to happen', label:'Action item', mid:m.id}) : `<b class="t">${esc(a.text||'—')}</b>`}</td>
        <td data-l="Who owes it">${this.inp('ai', a.id, 'owner', a.owner, ed, {ph:'Us, GC, engineer, name', label:'Who owes it', mid:m.id, dl:'ctList'})}</td>
        <td class="w-date" data-l="Due">${this.inp('ai', a.id, 'due', a.due, ed, {type:'date', label:'Due', mid:m.id})}${!ed || a.done ? '' : a.due && a.due<t ? '<small class="sub" style="color:var(--lost)">Late</small>' : ''}</td>
        <td class="nw act">${ed ? this.inp('ai', a.id, 'done', a.done, true, {type:'check', label:'Done', mid:m.id}) : a.done ? this.tag('ok','Done') : ''}</td>
        ${ed?this.del('ai', a.id, 'Remove action item', m.id):''}
      </tr>`;
    const meet = m => { const its = m.items||[], op = its.filter(a=>!a.done).length;
      return `<details class="pmmt" data-meet="${esc(m.id)}" ${m.id===cur?'open':''}>
        <summary><span><b>${esc(m.title||'Meeting')}</b> <span class="when">· ${m.date?fdate(m.date):'No date'}</span></span><span>${op ? this.tag(its.some(a=>!a.done && a.due && a.due<t)?'late':'due', op + ' open') : its.length ? this.tag('ok','All done') : this.tag('', 'No action items')}</span></summary>
        <div class="body">
          <div class="pmf">
            <div><label>Date</label>${ed ? this.inp('meet', m.id, 'date', m.date, true, {type:'date', label:'Meeting date'}) : `<div class="ro">${m.date?fdate(m.date):'—'}</div>`}</div>
            <div><label>Meeting</label>${ed ? this.inp('meet', m.id, 'title', m.title, true, {ph:'Weekly GC meeting', label:'Meeting name'}) : `<div class="ro">${esc(m.title||'—')}</div>`}</div>
            <div class="wide"><label>Who was there</label>${ed ? this.inp('meet', m.id, 'who', m.who, true, {ph:'Names, companies', label:'Who was there'}) : `<div class="ro">${esc(m.who||'—')}</div>`}</div>
            <div class="wide"><label>Notes</label>${ed ? this.inp('meet', m.id, 'notes', m.notes, true, {type:'area', rows:4, ph:'What was said: schedule, coordination, problems, decisions', label:'Notes'}) : `<div class="notes">${esc(m.notes||'—')}</div>`}</div>
          </div>
          <div><div class="pmsub" style="margin-top:0">Action items</div>
          <div><table class="pmtbl rows"><thead><tr><th>Done</th><th>What has to happen</th><th>Who owes it</th><th>Due</th>${ed?'<th></th>':''}</tr></thead>
            <tbody>${its.map(a=>item(m,a)).join('') || `<tr><td class="full" colspan="5" style="color:var(--muted)">No action items from this meeting.</td></tr>`}</tbody></table></div>
          ${ed?`<div class="pmbtns pmedit"><button type="button" class="btn" data-pmtaddai="${esc(m.id)}">+ Action item</button><button type="button" class="btn ghost" data-pmtdel="meet" data-id="${esc(m.id)}" style="margin-left:auto;color:var(--lost)">Delete meeting</button></div>`:''}</div>
        </div></details>`; };
    return `<div class="pmcard">${this.head('Meetings & action items', 'Notes from each GC or owner meeting, and who owes what by when.', `<button type="button" class="btn" data-pmtchat="1">Job chat</button>` + (ed ? `<button type="button" class="btn primary pmedit" id="pmtAddMeet">+ Meeting</button>` : ''))}
      <div class="pmkpi"><span>Meetings <b>${M.length}</b></span><span>Open action items <b>${open.length}</b></span><span class="${late.length?'hot':''}">Late <b>${late.length}</b></span></div>
      ${open.length ? `<div class="pmsub" style="margin-top:0">Open action items, all meetings</div><div class="pmscroll"><table class="pmtbl stack"><thead><tr><th>What has to happen</th><th>Who owes it</th><th>Due</th><th>${ed?'Done':''}</th></tr></thead><tbody>${openRows}</tbody></table></div>` : ''}
    </div>
    ${M.length ? `<div>${M.map(meet).join('')}</div>` : `<div class="pmcard pmempty"><b>No meetings logged yet</b>${ed?'Press + Meeting after the next GC meeting and type who owes what.':'Nothing has been logged for this job.'}</div>`}`;
  },

  /* ---------- actions ---------- */
  startCO(j, name, desc){
    if(typeof newChangeOrder!=='function') return;
    newChangeOrder(j.id);
    const m = document.getElementById('newCO'); if(m) m.classList.add('open');
    setTimeout(()=>{ const n = document.getElementById('ncoName'), t = document.getElementById('ncoDesc'); if(n && name && !n.value) n.value = name; if(t && desc && !t.value) t.value = desc; if(n) n.dispatchEvent(new Event('input', {bubbles:true})); }, 40);
  },
  wire(el, j){
    el.querySelectorAll('[data-pmsec]').forEach(b=>b.onclick=()=>{ PM.sec = b.dataset.pmsec; PM._force = true; PM.render(); });
    if(!j) return;
    if(window.PMB) PMB.wire(el, j);
    const d = this.d(j), ed = PM.ed(), edJob = this.edJob(), commit = ()=>{ PM._force = true; PM.save(); };
    const q = (s, fn) => el.querySelectorAll(s).forEach(fn), one = (s, fn) => { const b = el.querySelector(s); if(b) b.onclick = fn; };
    const focusLast = sel => setTimeout(()=>{ const ins = document.querySelectorAll('#pmPage ' + sel); if(ins.length) ins[ins.length-1].focus(); }, 30);
    /* things any account can do: open the windows that already exist */
    q('[data-pmtopen]', b=>b.onclick=()=>openJob(b.dataset.pmtopen));
    q('[data-pmtjob]', b=>b.onclick=()=>openJob(j.id));
    q('[data-pmtchat]', b=>b.onclick=()=>{ try{ if(window.JobSections) JobSections.set('chat', true, true); if(typeof JobChat!=='undefined') JobChat.scrollTo = j.id; }catch(_){} openJob(j.id); });
    const rfiOf = k => { const [oid, rid] = k.split('|'), o = Store.get(oid); return o ? {o, r:(o.rfis||[]).find(x=>x.id===rid)} : {}; };
    one('#pmtRfi', ()=>window.openRfi && openRfi(j));
    q('[data-pmtrfi]', b=>b.onclick=()=>{ const x = rfiOf(b.dataset.pmtrfi); if(x.o && window.openRfi) openRfi(x.o, x.r && x.r.id); });
    one('#pmtFr', ()=>window.openForemanReport && openForemanReport(j));
    q('[data-pmtfr]', b=>b.onclick=()=>window.openForemanReport && openForemanReport(j, b.dataset.pmtfr));
    q('.pmmt', m=>m.ontoggle=()=>{ if(m.open) this.openMeet = m.dataset.meet; });
    /* job edits (accounts that can edit jobs) */
    if(edJob){
      one('#pmtNewCO', ()=>this.startCO(j));
      q('[data-pmtmkco]', b=>b.onclick=()=>{ const p = d.pcos.find(x=>x.id===b.dataset.pmtmkco); if(!p) return; if(ed){ p.status = 'Pricing'; Store.save(); } this.startCO(j, String(p.desc||'').toUpperCase().slice(0,80), [p.desc, p.from ? 'From: ' + p.from : ''].filter(Boolean).join('. ')); });
      q('[data-pmtrfico]', b=>b.onclick=()=>{ const x = rfiOf(b.dataset.pmtrfico); if(!x.r) return; this.startCO(j, ('RFI ' + (x.r.no||'') + ' ' + (x.r.subject||'')).trim().toUpperCase().slice(0,80), 'Per RFI ' + (x.r.no||'') + (x.r.subject ? ': ' + x.r.subject : '') + (x.r.resp && x.r.resp.text ? '. Answer: ' + this.cut(x.r.resp.text, 300) : '')); });
      one('#pmtAddSub', ()=>{ const L = j.submittals = j.submittals||[]; L.push({id:PM.rid(), no:String(L.length+1).padStart(2,'0'), item:'', covers:'', status:'Not submitted', sent:'', back:'', note:'', file:''}); commit(); focusLast('[data-pmt="sub"][data-k="item"]'); });
    }
    if(!ed && !edJob) return;
    const lists = {pco:()=>d.pcos, insp:()=>d.insp, meet:()=>d.meet, sub:()=>j.submittals||[]};
    const find = i => { const L = i.dataset.pmt;
      if(L==='ai'){ const m = d.meet.find(x=>x.id===i.dataset.mid); return m ? (m.items||[]).find(a=>a.id===i.dataset.id) : null; }
      if(L==='subx') return d.subx[i.dataset.id] = d.subx[i.dataset.id]||{};
      if(L==='colog') return d.coLog[i.dataset.id] = d.coLog[i.dataset.id]||{};
      return lists[L] ? lists[L]().find(x=>x.id===i.dataset.id) : null; };
    q('[data-pmt]', i=>i.onchange=()=>{ const L = i.dataset.pmt, k = i.dataset.k;
      if(L==='sub' ? !edJob : !ed) return;
      const o = find(i); if(!o) return;
      let v = i.type==='checkbox' ? i.checked : i.value; if(typeof v==='string' && i.tagName!=='TEXTAREA') v = v.trim();
      if(k==='rom') v = v==='' ? '' : PM.r2(v);
      o[k] = v;
      if(L==='sub' && k==='status'){ if(v==='Submitted' && !o.sent) o.sent = today(); if(/^(Approved|Revise|Rejected)/.test(v) && !o.back) o.back = today(); }
      if(L==='insp' && k==='result' && v!=='Failed'){ o.reDone = false; }
      if(L==='meet') this.openMeet = o.id; if(L==='ai') this.openMeet = i.dataset.mid;
      commit(); });
    q('[data-pmtdel]', b=>b.onclick=async ()=>{ const L = b.dataset.pmtdel, id = b.dataset.id;
      if(L==='sub' ? !edJob : !ed) return;
      const back = (arr, set) => { const i = arr.findIndex(x=>x.id===id); if(i<0) return; const [g] = arr.splice(i,1); commit(); if(typeof undoToast==='function') undoToast('Removed', ()=>{ arr.splice(i,0,g); if(set) set(); commit(); }); };
      if(L==='ai'){ const m = d.meet.find(x=>x.id===b.dataset.mid); if(m){ this.openMeet = m.id; back(m.items||[]); } return; }
      if(L==='meet'){ const m = d.meet.find(x=>x.id===id); if(!m) return; if((m.items||[]).length || String(m.notes||'').trim()){ if(!await askSure('Delete this meeting?', 'Its notes and ' + (m.items||[]).length + ' action item' + ((m.items||[]).length===1?'':'s') + ' go away.', 'Delete meeting')) return; } back(d.meet); return; }
      if(lists[L]) back(lists[L]()); });
    if(!ed) return;
    one('#pmtAddPco', ()=>{ d.pcos.push({id:PM.rid(), no:'PCO ' + String(d.pcos.length+1).padStart(2,'0'), desc:'', from:'', noticed:today(), rom:'', status:'Watching', note:''}); commit(); focusLast('[data-pmt="pco"][data-k="desc"]'); });
    one('#pmtAddInsp', ()=>{ d.insp.push({id:PM.rid(), type:'', req:today(), date:'', by:'', result:'Requested', re:'', reDone:false, note:''}); commit(); focusLast('[data-pmt="insp"][data-k="type"]'); });
    one('#pmtInspStd', ()=>{ ['Underground plumbing','Rough-in','Top-out','Water pressure test','Final'].forEach(t=>d.insp.push({id:PM.rid(), type:t, req:'', date:'', by:'', result:'Requested', re:'', reDone:false, note:''})); commit(); toast('5 inspections added'); });
    one('#pmtAddMeet', ()=>{ const last = d.meet.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0];
      const m = {id:PM.rid(), date:today(), title: last ? last.title : 'Weekly GC meeting', who: last ? last.who : '', notes:'', items:[]}; d.meet.push(m); this.openMeet = m.id; commit(); focusLast('[data-pmt="meet"][data-k="notes"]'); });
    q('[data-pmtaddai]', b=>b.onclick=()=>{ const m = d.meet.find(x=>x.id===b.dataset.pmtaddai); if(!m) return; (m.items = m.items||[]).push({id:PM.rid(), text:'', owner:'', due:'', done:false}); this.openMeet = m.id; commit(); focusLast('.pmmt[open] [data-pmt="ai"][data-k="text"]'); });
  }
};
if(document.body.classList.contains('pmon')){ PM._force = true; PM.render(); }
