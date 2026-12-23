/* v0.78 collapsible job sections
   Every card in an open job (Bid steps, Bid information, Job chat, Files, Build the bid, Job financials, Job tracking,
   and later ones) gets a chevron in its title. Tap the title to fold the card down to one line with a short summary.
   Open / closed is remembered per section for the person signed in, on this device (localStorage).
   Key sections start open; the rest start folded. Expand all / Collapse all sit above the first card.
   Nothing about the job's data changes. */
(function(){
const CHEV = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
const JS = window.JobSections = {
  // key -> [title, open by default on a bid, open by default on an awarded job]
  DEF: {steps:['Bid steps',1,1], info:['Bid information',0,0], chat:['Job chat',0,0], files:['Files',1,1], build:['Build the bid',1,0],
        fin:['Job financials',1,1], track:['Job tracking',1,1], tools:['Buyout & field',0,0]},
  who(){ return (typeof Cloud!=='undefined' && Cloud.email) || 'local'; },
  load(){ try{ return JSON.parse(localStorage.getItem('jobSections.v1:' + this.who())) || {}; }catch(_){ return {}; } },
  store(s){ try{ localStorage.setItem('jobSections.v1:' + this.who(), JSON.stringify(s)); }catch(_){} },
  sk(key, aw){ return key==='build' ? key + (aw ? '.job' : '.bid') : key; },          // the bid builder is wanted on a bid, rarely once awarded
  isOpen(key, aw){ const s = this.load(), v = s[this.sk(key, aw)]; if(typeof v==='boolean') return v; const d = this.DEF[key]; return d ? !!d[aw?2:1] : true; },
  set(key, aw, open){ const s = this.load(); s[this.sk(key, aw)] = open; this.store(s); },

  // the cards of the open job, with their key and title element
  cards(j){
    const D = document.getElementById('drawer'), out = [];
    const db = D && D.querySelector('.db'); if(!db) return out;
    const add = (card, key, h) => { if(card && h && !out.some(x=>x.card===card)) out.push({card, key, h}); };
    add(db.querySelector('.njsteps-card'), 'steps', db.querySelector('.njsteps-card > h4'));
    const bf = db.querySelector('#bidForm'); if(bf){ const c = bf.closest('.card'); add(c, 'info', c && c.querySelector(':scope > h4')); }
    const ch = db.querySelector('.chatcard') || [...db.querySelectorAll(':scope > .card')].find(c=>/Job chat/.test((c.querySelector('h4')||{}).textContent||''));
    if(ch) add(ch, 'chat', ch.querySelector(':scope > h4'));
    const fc = db.querySelector('#docCard'); if(fc && !fc.closest('.lockwrap.locked')) add(fc, 'files', fc.querySelector('h4'));
    const bb = db.querySelector('[data-btab]'); if(bb){ const c = bb.closest('.card'); add(c, 'build', c && c.querySelector(':scope > h4')); }
    const lw = db.querySelector('.lockwrap:not(.locked) .lockbody');
    if(lw){
      const fin = [...lw.querySelectorAll(':scope > .card')].find(c=>c.querySelector('.fin')); if(fin) add(fin, 'fin', fin.querySelector(':scope > h4'));
      const tr = lw.querySelector('.tabs.jt'); if(tr){ const c = tr.closest('.card');
        let h = c.querySelector(':scope > h4.czadd'); if(!h){ c.insertAdjacentHTML('afterbegin', '<h4 class="czadd">Job tracking</h4>'); h = c.querySelector(':scope > h4.czadd'); }
        add(c, 'track', h); }
    }
    db.querySelectorAll('.card[data-cz]').forEach(c=>add(c, c.dataset.cz, c.querySelector('h4')));   // later sections mark themselves
    return out;
  },

  // one line shown in the title when a section is folded
  summary(key, j){
    try{
      const aw = j.bidStatus==='Awarded', t = typeof totals==='function' ? totals(j) : {};
      if(key==='info') return [j.customer, j.bidStatus, j.estStatus, +j.bidTotal ? money(j.bidTotal) : '', j.bidStatus==='Estimating' && j.bidDue ? 'Due ' + fdate(String(j.bidDue).slice(0,10)) : '', j.startDate ? 'Start ' + fdate(j.startDate) : ''].filter(Boolean).map(esc).join(' · ');   // v1.15: customer and bid due
      if(key==='chat'){
        const s = typeof JobChat!=='undefined' && JobChat.unread && JobChat.unread(j);
        if(s) return `<span class="hot">New from ${esc(Cloud.nameOf(s.by))}</span>`;
        const k = typeof Cloud!=='undefined' && Cloud.enc ? Cloud.enc(j.id) : '', m = typeof JobChat!=='undefined' && JobChat.sums && JobChat.sums[k];
        return m && m.text ? esc(Cloud.nameOf(m.by) + ': ' + m.text) : 'No messages yet';
      }
      if(key==='files'){
        const c = {quote:(j.quotePdfs||[]).length, recap:(j.recaps||[]).length, letter:0, rfi:0, foreman:0, form:0};
        (typeof docsOf==='function' ? docsOf(j) : []).forEach(e=>{ const k = ['letter','recap','rfi','foreman'].includes(e.kind) ? e.kind : 'form'; c[k]++; });
        const w = (n, a, b) => n ? n + ' ' + (n>1 ? b : a) : '';
        return [w(c.quote,'quote','quotes'), w(c.letter,'letter','letters'), w(c.recap,'recap','recaps'), w(c.rfi,'RFI','RFIs'), w(c.foreman,"foreman's report","foreman's reports"), w(c.form,'form','forms')].filter(Boolean).join(' · ') || 'No files yet';
      }
      if(key==='fin') return '<span class="czl">Revised ' + money(t.revised) + ' · </span><span class="' + (t.remaining<0?'hot':'') + '">Remaining ' + money(t.remaining) + '</span>';
      if(key==='build'){ const b = bidBuild(j); return '<span class="czl">Suggested ' + money(b.suggested) + ' · </span>Bid ' + money(+j.bidTotal||b.suggested); }
      if(key==='track'){ const n = k => (j[LOGS[k].key]||[]).length; return [n('mat') ? n('mat') + ' orders' : '', n('lab') ? n('lab') + ' labor' : '', n('trav') ? n('trav') + ' travel' : ''].filter(Boolean).join(' · ') || 'Material, labor, hotel, tools'; }
      if(key==='steps'){ const done = (j.letter && j.letter.made) ? 4 : (j.recapImports||[]).length ? 3 : 1; return 'Step ' + Math.min(done+1, 4) + ' of 4'; }
      const f = this.sums[key]; return f ? f(j) : '';
    }catch(_){ return ''; }
  },
  sums: {},   // later sections add their own summary: JobSections.sums.key = j => 'text'

  // hide everything in the card except the path down to its title
  fold(card, h, shut){
    card.querySelectorAll('.cz-x').forEach(e=>e.classList.remove('cz-x'));
    card.querySelectorAll('.czhost').forEach(e=>e.classList.remove('czhost'));
    card.classList.toggle('cz-shut', shut);
    if(!shut) return;
    for(let n = h; n && n!==card; n = n.parentElement){
      if(n!==h) n.classList.add('czhost');
      [...n.parentElement.children].forEach(s=>{ if(s!==n && !(s.tagName==='STYLE' || s.tagName==='SCRIPT')) s.classList.add('cz-x'); });
    }
  },
  apply(){
    const j = typeof Store!=='undefined' && Store.get(openId); if(!j) return;
    const aw = j.bidStatus==='Awarded', L = this.cards(j); if(!L.length) return;
    L.forEach(({card, key, h}, i)=>{
      const title = (this.DEF[key]||[card.dataset.czt||key])[0], open = this.isOpen(key, aw), id = 'czb-' + key;
      if(!card.id) card.id = 'czc-' + key;
      h.classList.add('czh');
      if(!h.querySelector('.czt')) h.insertAdjacentHTML('afterbegin', `<button type="button" class="czt" id="${id}">${CHEV}</button>`);
      if(!h.querySelector('.czsum')) h.insertAdjacentHTML('beforeend', '<span class="czsum"></span>');
      const b = h.querySelector('.czt');
      b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-controls', card.id);
      b.setAttribute('aria-label', (open ? 'Fold ' : 'Open ') + title);
      h.querySelector('.czsum').innerHTML = open ? '' : this.summary(key, j);
      this.fold(card, h, !open);
      h.onclick = ev=>{
        const t = ev.target.closest('a,button,input,select,textarea,label,[data-njf]');
        if(t && t!==b) return;                       // the title's own buttons and pills keep working
        ev.preventDefault(); this.toggle(key, aw);
        const nb = document.getElementById(id); if(nb && ev.detail===0) nb.focus({preventScroll:true});
      };
    });
    // Expand all / Collapse all
    const db = document.querySelector('#drawer .db');
    if(db && !db.querySelector(':scope > .czbar')){
      db.insertAdjacentHTML('afterbegin', `<div class="czbar" role="group" aria-label="Job sections"><button type="button" data-cz-all="1">Expand all</button><span class="sep" aria-hidden="true"></span><button type="button" data-cz-all="0">Collapse all</button></div>`);
      db.querySelectorAll(':scope > .czbar [data-cz-all]').forEach(x=>x.onclick = ()=>this.all(x.dataset.czAll==='1'));
    }
  },
  toggle(key, aw){ this.set(key, aw, !this.isOpen(key, aw)); this.apply(); },
  all(open){
    const j = Store.get(openId); if(!j) return; const aw = j.bidStatus==='Awarded';
    this.cards(j).forEach(({key})=>this.set(key, aw, open)); this.apply();
  },
  // open a section and bring it into view (used by menus that jump to a section)
  show(key){
    const j = Store.get(openId); if(!j) return; const aw = j.bidStatus==='Awarded';
    if(!this.isOpen(key, aw)){ this.set(key, aw, true); this.apply(); }
    const c = this.cards(j).find(x=>x.key===key); if(c) c.card.scrollIntoView({block:'start', behavior:'smooth'});
  }
};
const _rd = renderDrawer;
renderDrawer = function(){ const r = _rd.apply(this, arguments); try{ JS.apply(); }catch(e){ console.warn('job sections', e); } return r; };
// a new chat message re-draws the badges: keep the folded chat summary fresh
if(typeof JobChat!=='undefined' && JobChat.badgesChanged){ const bc = JobChat.badgesChanged; JobChat.badgesChanged = function(){ const r = bc.apply(this, arguments); try{ if(openId) JS.apply(); }catch(_){} return r; }; }
})();
