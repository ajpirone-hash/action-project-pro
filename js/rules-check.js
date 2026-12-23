/* v1.07 Rules check (owner only). The published Firebase rules can't be read from the app, so the rules files carry a "canary":
   a read-only path named after the rules revision (rulecheck/<RULES_REV>). If the rules that are live include that revision, the read
   is allowed; older rules refuse it. When the rules change, bump RULES_REV here and in firestore.rules / storage.rules together.
   v1.15: the path is now rulesrev/<RULES_REV>, and the rules allow that one name only. Before this the rules allowed
   rulecheck/<any name>, so rules that were out of date still showed as Current after a bump. */
(function(){
  if(typeof Cloud==='undefined' || !Cloud.on) return;
  Cloud.RULES_REV = '2026-12-23';
  /* returns {fs, st}: each 'ok' (current) | 'old' (needs republishing) | 'unknown' (couldn't tell, e.g. offline) | 'none' (no Storage) */
  Cloud.checkRules = async function(){
    const rev = this.RULES_REV, r = {fs:'unknown', st:'none'};
    try{ await this.db.collection('rulesrev').doc(rev).get({source:'server'}); r.fs = 'ok'; }
    catch(e){ r.fs = e && e.code==='permission-denied' ? 'old' : 'unknown'; }
    if(this.storage){
      r.st = 'unknown';
      try{ await this.storage.ref('rulesrev/'+rev).getMetadata(); r.st = 'ok'; }
      catch(e){ const c = e && e.code; r.st = c==='storage/object-not-found' ? 'ok' : c==='storage/unauthorized' ? 'old' : 'unknown'; }
    }
    this.rules = r; return r;
  };
  const LBL = {ok:['✓ Current','ok'], old:['✗ Out of date: needs republishing','bad'], unknown:["? Couldn't check (offline?)",'mid'], none:['Not used','mid']};
  Cloud.rulesCard = function(){
    if(!(this.role==='owner')) return;
    const box = $('#settingsBox'); if(!box || $('#rulesCard')) return;
    const row = box.lastElementChild, d = document.createElement('div'); d.id = 'rulesCard';
    d.innerHTML = `<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Firebase rules check</h4>
      <div class="note">Firebase rules decide who can read and change what. Some updates need new rules pasted in by you. This checks whether the rules that are live are the newest ones (revision ${this.RULES_REV}).</div>
      <div id="rcRows" style="margin-top:8px"></div>
      <div style="margin-top:8px"><button type="button" class="btn sm" id="rcAgain">Check again</button></div>`;
    box.insertBefore(d, row);
    const paint = r=>{
      const line = (name, what, k)=>`<div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--line)"><b style="min-width:150px">${name}</b><span class="rc-${LBL[k][1]}" style="font-weight:600;${LBL[k][1]==='bad'?'color:var(--lost)':LBL[k][1]==='ok'?'color:var(--won)':'color:var(--muted)'}">${LBL[k][0]}</span><span class="note" style="flex-basis:100%;margin:0">${what}</span></div>`;
      $('#rcRows').innerHTML = line('Firestore rules','Jobs, chat, links, Project Manager logs, Estimating, uploads, people, what foremen can open.', r.fs) + line('Storage rules','Quote PDFs, job Documents, letters, renamed files.', r.st)
        + (r.fs==='old'||r.st==='old' ? `<div class="note" style="margin-top:8px"><b>Out of date.</b> Ask Claude in the project for the current rules code, then paste it into Firebase and publish. Run this check again after.</div>` : '');
    };
    const run = async ()=>{ $('#rcRows').innerHTML = '<div class="note">Checking…</div>'; paint(await this.checkRules()); };
    $('#rcAgain').onclick = run; if(this.rules) paint(this.rules); else run();
  };
  const _s = $('#btnSettings').onclick; $('#btnSettings').onclick = function(){ _s.apply(this, arguments); setTimeout(()=>Cloud.rulesCard(), 0); };
  /* once per visit, quietly, for the owner: warn if the live rules are behind */
  let tried = false;
  const auto = ()=>{ if(tried || !Cloud.ready || Cloud.role!=='owner') return; tried = true;
    setTimeout(async ()=>{ const r = await Cloud.checkRules(); if(r.fs==='old' || r.st==='old') { toast('Firebase rules are out of date. Details in Rates & settings.'); const t = $('#toast'); clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('show'), 8000); } }, 6000); };
  const iv = setInterval(()=>{ if(Cloud.ready){ clearInterval(iv); auto(); } }, 1000); setTimeout(()=>clearInterval(iv), 120000);
})();
