/* v1.15 Bid follow-up, customer on the job and a wider search.
   Three new boxes on a job. All are optional and old jobs simply don't have them, so nothing saved before changes:
     j.bidDue      'YYYY-MM-DD'  the day the bid is due (shown while Estimating)
     j.customer    who the bid is for. Fills from the quote letter's first address line when left empty.
     j.lostReason  why a bid was lost (asked once when a job is marked Lost; can be skipped)
   On the Jobs page: a sent bid shows how many days it has waited for an answer, a bid being estimated shows its due
   date, the top row counts both, and the sort list has "Waiting longest" and "Bid due soonest".
   Search looks at the customer, location, description, notes, lost reason and file names as well as name and numbers. */
const FollowUp = {
  LONG: 30,                                                   // days waiting before a sent bid is flagged
  REASONS: ['Price', 'Went to another contractor', 'Job cancelled or on hold', 'Scope changed', 'No answer'],
  isDay: s => /^\d{4}-\d\d-\d\d/.test(String(s||'')),
  today(){ const d = new Date(); return new Date(d - d.getTimezoneOffset()*6e4).toISOString().slice(0,10); },   // this device's day, not UTC
  gap(a, b){ return Math.round((Date.parse(b.slice(0,10)+'T00:00:00Z') - Date.parse(a.slice(0,10)+'T00:00:00Z')) / 864e5); },
  days: n => n + (n===1 ? ' day' : ' days'),
  /* days a sent bid has waited; null when the job isn't a sent bid or has no sent date */
  waiting(j){ return j && j.bidStatus==='Bid Sent' && this.isDay(j.sentDate) ? Math.max(0, this.gap(j.sentDate, this.today())) : null; },
  /* days until the bid is due (negative = late); null when not estimating or no due date */
  dueIn(j){ return j && j.bidStatus==='Estimating' && this.isDay(j.bidDue) ? this.gap(this.today(), j.bidDue) : null; },
  dueText(n){ return n < 0 ? this.days(-n) + ' late' : n===0 ? 'today' : n===1 ? 'tomorrow' : 'in ' + this.days(n); },
  /* the extra lines on a job box */
  tile(j){
    const w = this.waiting(j), d = this.dueIn(j); let h = '';
    if(j.bidStatus==='Bid Sent') h += w===null ? `<div class="fu hot">No sent date. Add it to track the wait.</div>`
      : `<div class="fu ${w>=this.LONG?'hot':''}">${w===0 ? 'Sent today' : 'Waiting ' + this.days(w) + ' for an answer'}</div>`;
    if(d!==null) h += `<div class="fu ${d<0?'hot':d<=3?'soon':''}">Bid due ${esc(fdate(j.bidDue.slice(0,10)))} · ${this.dueText(d)}</div>`;
    if(j.bidStatus==='Lost' && (j.lostReason||'').trim()) h += `<div class="fu">Lost: ${esc(j.lostReason)}</div>`;
    return h;
  },
  /* the top row: [label, number, small line, what a tap does] */
  kpis(J){
    const est = J.filter(j=>j.bidStatus==='Estimating'), sent = J.filter(j=>j.bidStatus==='Bid Sent');
    const due = est.filter(j=>{ const d = this.dueIn(j); return d!==null && d<=7; }).length;
    const long = sent.filter(j=>{ const w = this.waiting(j); return w===null || w>=this.LONG; }).length;
    return [
      ['Estimating', est.length, due ? `${due} due within 7 days` : 'bids being worked up', 'est'],
      ['Waiting on an answer', sent.length, sent.length ? (long ? `${long} over ${this.LONG} days` : `none over ${this.LONG} days`) : 'no sent bids', 'wait']
    ];
  },
  sorts: {
    waiting(a, b){ const x = FollowUp.waiting(a), y = FollowUp.waiting(b), s = j => j.bidStatus==='Bid Sent' ? 0 : 1;
      return (s(a)-s(b)) || ((y===null?1e9:y) - (x===null?1e9:x)) || (b.startDate||'').localeCompare(a.startDate||''); },
    due(a, b){ const x = FollowUp.dueIn(a), y = FollowUp.dueIn(b);
      return ((x===null?1e9:x) - (y===null?1e9:y)) || (b.startDate||'').localeCompare(a.startDate||''); }
  },
  /* everything search looks through for one job */
  text(j){
    const files = [...(j.docFiles||[]), ...(j.quotePdfs||[])].map(f=>[f && f.name, f && f.supplier].filter(Boolean).join(' '));
    return [j.name, j.sv, jnum(j), j.customer, j.recapLocation, j.recapDesc, j.notes, j.lostReason, ...files].filter(Boolean).join(' \n ').toLowerCase();
  },
  match(j, q){ const t = this.text(j); return String(q||'').toLowerCase().split(/\s+/).filter(Boolean).every(w=>t.includes(w)); },
  /* customers typed before: on jobs, and the first address line of quote letters */
  firstLine: s => String(s||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)[0] || '',
  customers(){
    const seen = new Map();
    Store.jobs.forEach(j=>[j.customer, this.firstLine(j.letter && j.letter.address)].forEach(c=>{ c = String(c||'').trim(); if(c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c); }));
    return [...seen.values()].sort((a,b)=>a.localeCompare(b, undefined, {sensitivity:'base'}));
  },
  datalist(){ let dl = document.getElementById('custList');
    if(!dl){ dl = document.createElement('datalist'); dl.id = 'custList'; document.body.appendChild(dl); }
    dl.innerHTML = this.customers().map(c=>`<option value="${esc(c)}"></option>`).join(''); },
  field(j){ return `<div class="f"><label>Customer</label><input type="text" data-k="customer" list="custList" autocomplete="off" value="${esc(j.customer||'')}" placeholder="Who the bid is for"></div>`; },
  /* the address block of the last quote letter made for this customer (another job), to start a new letter from */
  addressFor(j){
    const c = String(j.customer||'').trim().toLowerCase(); if(!c) return '';
    const hit = Store.jobs.filter(x=>x.id!==j.id && x.letter && (x.letter.address||'').trim() &&
      (String(x.customer||'').trim().toLowerCase()===c || this.firstLine(x.letter.address).toLowerCase()===c))
      .sort((a,b)=>String((b.letter.made||{}).at||b.startDate||'').localeCompare(String((a.letter.made||{}).at||a.startDate||'')))[0];
    return hit ? hit.letter.address : (j.customer||'').trim();
  },
  /* asked once when a job is marked Lost. Skipping is fine; the job is already Lost either way. */
  askLost(j){
    const box = $('#pickBox'); if(!box) return;
    box.innerHTML = `<h3>Why was it lost?</h3>
      <p class="note" style="margin:0 0 12px">${esc(j.name)} is marked Lost. A short reason helps show which bids are worth chasing. You can skip this.</p>
      <div class="fureasons">${this.REASONS.map(r=>`<button type="button" class="btn sm" data-fur="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <div class="f" style="margin-top:10px"><label for="fuWhy">Reason</label><input id="fuWhy" maxlength="120" autocomplete="off" placeholder="Pick one above or type your own" value="${esc(j.lostReason||'')}"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" id="fuSkip">Skip</button><button class="btn primary" id="fuSave">Save reason</button></div>`;
    box.parentElement.style.width = '';
    const close = ()=>$('#pick').classList.remove('open');
    box.querySelectorAll('[data-fur]').forEach(b=>b.onclick = ()=>{ $('#fuWhy').value = b.dataset.fur; $('#fuWhy').focus(); });
    $('#fuSkip').onclick = close;
    $('#pick').onclick = e=>{ if(e.target.id==='pick') close(); };
    const save = ()=>{ const v = $('#fuWhy').value.trim(); close(); if(v===(j.lostReason||'')) return;
      j.lostReason = v; Store.save(); render(); if(openId===j.id) renderDrawer(); };
    $('#fuSave').onclick = save; $('#fuWhy').onkeydown = e=>{ if(e.key==='Enter') save(); };
    $('#pick').classList.add('open');
  }
};
