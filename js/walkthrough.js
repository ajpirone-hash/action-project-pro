/* v0.80 Site walkthrough, v0.81 moved out of the job page into its own menu item (like + New bid / + New change order).
   "Site walkthrough" in the menu (phone: Walk in the bottom bar) opens a window: pick a job (bid or awarded) or start a new job
   that isn't in the app yet, then the walkthrough has three tabs. "Open job" goes to the job; the job's Actions menu has
   "Site walkthrough" to come back.
   - Checklist: Action's standard walk questions (WALK_CHECKLIST) plus this job's own: the open "Field check" items from
     Buyout & field > Open items, and questions added here. Answer with quick picks or typing; flag anything to follow up,
     then send the follow-ups to Open items.
   - Prints & photos: PDFs shown to whoever walks the job (uploaded here or picked from Files), and the OneDrive photo folder link.
   - Crew link: works like the tool link. A random code (j.walk.t) keys walklinks/{code}; the crew page walk.html needs no sign-in,
     shows the job name, prints, photo folder and checklist, and sends answers to walklinks/{code}/subs. They land here,
     and "Use these answers" copies them into the job's checklist (and answers the matching open items).
   Data on the job: j.walk = {t, at, by, open, photos, prints:[docId], custom:[{id,q}], ans:{itemId:{a,n,f,by,at}}}. */
(function(){
const WALK_URL = 'https://ajpirone-hash.github.io/action-project-pro/walk.html';
const WK = window.Walk = {tab:'ck', jobId:null, ui:{}, unsub:null, t:null, subs:[], counts:{}, err:'', loading:false, sent:{}, form:{}};
const $1 = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const cloudOn = () => typeof Cloud!=='undefined' && Cloud.on && Cloud.ready;
const canEdit = () => !(typeof Cloud!=='undefined' && Cloud.on && !Cloud.canEdit());
const me = () => (typeof Cloud!=='undefined' && Cloud.email) || '';
const who = e => e ? (typeof Cloud!=='undefined' && Cloud.nameOf ? Cloud.nameOf(e) : e) : '';
const nowIso = () => new Date().toISOString();
const FLAG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 14V2.5M3.5 3h8l-1.6 3 1.6 3h-8"/></svg>';

function W(j){ const w = j.walk || {}; w.ans = w.ans || {}; w.custom = w.custom || []; w.prints = w.prints || []; return w; }
function mine(j){ if(!j.walk) j.walk = {}; return W(j); }          // only when saving a change

/* ----- the questions ----- */
function jobItems(j){
  const w = W(j);
  const oi = (j.openItems||[]).filter(x=>x.kind==='field').map(x=>({id:'oi:'+x.id, q:x.text, tag:'Field check', oi:x}));
  return oi.concat(w.custom.map(c=>({id:'c:'+c.id, q:c.q, custom:c})));
}
function sections(j){
  return [{id:'job', t:'This job', items:jobItems(j), job:true}].concat((window.WALK_CHECKLIST||[]).map(s=>({id:s.id, t:s.t, items:s.items})));
}
function allItems(j){ return sections(j).flatMap(s=>s.items); }
function ans(j, it){
  const a = W(j).ans[it.id] || {};
  if(it.oi) return Object.assign({}, a, {a: it.oi.ans || ''});
  return a;
}
function setAns(j, it, patch, by){
  const w = mine(j), cur = Object.assign({}, w.ans[it.id]||{}, patch);
  cur.by = by || me(); cur.at = nowIso();
  if(!cur.a && !cur.n && !cur.f) delete w.ans[it.id]; else w.ans[it.id] = cur;
  if(it.oi && 'a' in patch){
    const x = it.oi; x.ans = cur.a || '';
    if(x.ans && !x.done){ x.done = true; x.doneAt = nowIso(); x.doneBy = by || me(); }
  }
}
function stats(j){
  const L = allItems(j); let a = 0, f = 0;
  L.forEach(it=>{ const v = ans(j, it); if(v.a) a++; if(v.f) f++; });
  return {n:L.length, a, f, p:(j.walk && j.walk.prints || []).length, photos:!!(j.walk && j.walk.photos)};
}

/* ----- the card ----- */
const TABS = [['ck','Checklist'],['pp','Prints & photos'],['ln','Crew link']];
const keyOf = j => JSON.stringify([j.name, j.sv, j.recapLocation, j.walk||null, (j.openItems||[]).filter(x=>x.kind==='field'), (j.docFiles||[]).length]);
function card(j){
  if(WK.jobId!==j.id){ WK.jobId = j.id; WK.ui = {open:new Set(['job'])}; }
  WK.key = keyOf(j);
  const s = stats(j), back = WK.t && WK.t===(j.walk && j.walk.t) ? WK.subs.filter(x=>!x.used).length : 0;
  const n = {ck: s.a ? s.a + '/' + s.n : '', pp: s.p || '', ln: back || ''};
  const idl = [typeof jid==='function' ? jid(j) : j.sv, addrOf(j)].filter(Boolean).map(esc).join(' · ');
  return `<div class="wkview" id="wkCard">
    <div class="wkhd"><button type="button" class="wkback" id="wkBack" aria-label="All walkthroughs">‹ <span>All</span></button>
      <div class="wkttl"><small>Site walkthrough</small><b>${esc(j.name||'Job')}</b>${idl?`<span>${idl}</span>`:''}</div>
      <button type="button" class="btn sm" id="wkOpenJob">Open job</button><button type="button" class="wkx wkclose" data-wkclose aria-label="Close">✕</button></div>
    <div class="seg wkseg" role="tablist" aria-label="Site walkthrough">${TABS.map(([k,l])=>`<button type="button" role="tab" aria-selected="${WK.tab===k}" class="${WK.tab===k?'on':''}" data-wkt="${k}">${l}<span class="n">${n[k]}</span></button>`).join('')}</div>
    <div id="wkBody">${body(j)}</div></div>`;
}
function body(j){
  try{ return WK.tab==='pp' ? ppView(j) : WK.tab==='ln' ? lnView(j) : ckView(j); }
  catch(e){ console.error(e); return `<div class="note">Could not show this: ${esc(e.message)}</div>`; }
}
function redraw(j){
  const c = $1('#wkCard'); if(!c) return;
  const keep = document.activeElement && c.contains(document.activeElement) && document.activeElement.id;
  const B = $1('#walkBox'), sc = B ? B.scrollTop : 0;
  c.outerHTML = card(j); wire(j);
  if(B) B.scrollTop = sc;
  if(keep){ const e = document.getElementById(keep); if(e) e.focus({preventScroll:true}); }
}
function save(j){ Store.save(); if(typeof render==='function') render(); sync(j); }

/* ----- 1 Checklist ----- */
function itemHtml(j, it, ed){
  const v = ans(j, it), o = it.o || null;
  const by = v.by && v.at && (v.a || v.n) ? `<div class="by">${esc(who(v.by))} · ${esc(fdate(String(v.at).slice(0,10)))}</div>` : '';
  const ctl = o
    ? `<div class="opts" role="group" aria-label="${esc(it.q)}">${o.map(x=>`<button type="button" data-wko="${esc(x)}" class="${v.a===x?'on':''}" aria-pressed="${v.a===x}" ${ed?'':'disabled'}>${esc(x)}</button>`).join('')}</div>
       <input class="wkin ${v.n?'':'blank'}" data-wkn value="${esc(v.n||'')}" placeholder="Note (optional)" ${ed?'':'disabled'} aria-label="Note" enterkeyhint="done">`
    : `<input class="wkin ${v.a?'':'blank'}" data-wka value="${esc(v.a||'')}" placeholder="${it.oi ? 'What you found' : 'Answer'}" ${ed?'':'disabled'} aria-label="Answer" enterkeyhint="done">`;
  return `<div class="wki ${v.f?'f':''}" data-wi="${esc(it.id)}">
    <div class="q">${it.tag?`<span class="tag">${esc(it.tag)}</span>`:''}${esc(it.q)}${it.h?`<small>${esc(it.h)}</small>`:''}</div>
    <div class="wkrow" style="gap:2px;align-self:start"><button type="button" class="wkflag ${v.f?'on':''}" data-wkf aria-pressed="${!!v.f}" ${ed?'':'disabled'} title="Follow up">${FLAG}<span class="lb">${v.f?'Follow up':'Flag'}</span></button>${it.custom && ed?`<button type="button" class="wkx" data-wkdel="${esc(it.custom.id)}" aria-label="Delete question">✕</button>`:''}</div>
    <div class="ctl">${ctl}${by}</div></div>`;
}
function ckView(j){
  const ed = canEdit(), s = stats(j), f = WK.ui.f || 'all', open = WK.ui.open;
  const keep = it => { const v = ans(j, it); return f==='all' || (f==='todo' ? !v.a : !!v.f); };
  const secs = sections(j).map(sec=>{
    const L = sec.items.filter(keep), done = sec.items.filter(it=>ans(j,it).a).length, fl = sec.items.filter(it=>ans(j,it).f).length;
    if(!L.length && !(sec.job && ed && f==='all')) return '';
    const isOpen = f!=='all' || open.has(sec.id);
    return `<details class="wksec" data-wks="${sec.id}" ${isOpen?'open':''}><summary>${esc(sec.t)}${fl?`<span class="fl">${fl} flagged</span>`:''}<span class="c ${sec.items.length && done===sec.items.length?'full':''}">${done}/${sec.items.length}</span></summary>
      ${sec.job && !sec.items.length ? `<div class="wki"><div class="q" style="color:var(--muted);font-size:12.5px">Add questions only this job needs. Open "Field check" items from Buyout &amp; field show up here too.</div></div>` : ''}
      ${L.map(it=>itemHtml(j, it, ed)).join('')}
      ${sec.job && ed && f==='all' ? `<form class="wkadd" id="wkAdd"><input class="wkin" id="wkAddQ" placeholder="Add a question for this job (e.g. Is the 4&quot; run on a wall?)" autocomplete="off" enterkeyhint="done"><button class="btn sm primary">Add</button></form>` : ''}
    </details>`;
  }).join('');
  const toOi = allItems(j).filter(it=>{ const v = ans(j,it); return v.f && !it.oi && !v.oi; }).length;
  return `<div class="wktool">
    <div class="wkprog"><div class="wkbar" aria-hidden="true"><i style="width:${s.n ? Math.round(100*s.a/s.n) : 0}%"></i></div><span><b>${s.a}</b> of ${s.n} answered${s.f?` · <span class="hot">${s.f} to follow up</span>`:''}</span></div>
    <div class="wkrow"><div class="wkchips">${[['all','All'],['todo','Not answered'],['flag','Follow ups']].map(([k,l])=>`<button type="button" class="njchip ${f===k?'on':''}" data-wkfil="${k}">${l}<span class="c">${k==='all'?s.n:k==='todo'?s.n-s.a:s.f}</span></button>`).join('')}</div>
      <span class="sp"></span>${ed && toOi ? `<button type="button" class="btn sm" id="wkToOi">Add ${toOi} follow up${toOi>1?'s':''} to Open items</button>` : ''}</div>
    ${secs || `<div class="wkempty">${f==='flag' ? 'Nothing flagged to follow up.' : 'Every question is answered.'}</div>`}
  </div>`;
}

/* ----- 2 Prints & photos ----- */
function prints(j){ const D = typeof docsOf==='function' ? docsOf(j) : (j.docFiles||[]); return W(j).prints.map(id=>D.find(e=>e.id===id)).filter(Boolean); }
function ppView(j){
  const ed = canEdit(), w = W(j), P = prints(j), on = cloudOn();
  const pdfs = (typeof docsOf==='function' ? docsOf(j) : []).filter(e=>/\.pdf$/i.test(e.name) && !w.prints.includes(e.id));
  return `<div class="wktool">
    <div class="wkh">Photo folder (OneDrive)</div>
    <div class="wkrow"><input class="wkin" id="wkPhotos" type="url" inputmode="url" value="${esc(w.photos||'')}" placeholder="Paste the OneDrive share link for this job's photo folder" ${ed?'':'disabled'} style="flex:1 1 260px;width:auto">
      ${w.photos ? `<a class="btn sm" href="${esc(w.photos)}" target="_blank" rel="noopener">↗ Open</a><button type="button" class="btn sm" id="wkPhCopy">⧉ Copy</button>` : ''}</div>
    <div class="note">In OneDrive, share the job's photo folder with "Can edit" so whoever walks the job can add pictures to it from their phone. The link shows on the crew page.</div>
    <div class="wkh" style="margin-top:6px">Prints for the walk ${P.length?`<span style="font-weight:500;letter-spacing:0;text-transform:none">(${P.length})</span>`:''}</div>
    ${P.length ? P.map(e=>`<div class="wkfile">${typeof docTag==='function'?docTag(e.name):''}<div class="nm">${esc(e.name)}<small>${esc(fdate(String(e.at).slice(0,10)))}${e.by?' · '+esc(who(e.by)):''}</small></div>
        <a class="btn sm" href="${esc(e.url||'#')}" target="_blank" rel="noopener" data-wkopen="${esc(e.id)}">Open</a>${ed?`<button type="button" class="wkx" data-wkrm="${esc(e.id)}" title="Take off the walkthrough (the file stays in Files)" aria-label="Take ${esc(e.name)} off the walkthrough">✕</button>`:''}</div>`).join('')
      : `<div class="wkempty">No prints yet. Upload the sheets the crew needs on site, or pick PDFs already in Files.</div>`}
    ${ed ? (on ? `<div class="wkrow"><label class="btn sm primary">⬆ Upload prints (PDF)<input type="file" accept="application/pdf,.pdf" multiple id="wkUp" hidden></label>
        ${pdfs.length ? `<select class="wkin" id="wkPick" style="width:auto;max-width:320px"><option value="">Add a PDF from Files…</option>${pdfs.map(e=>`<option value="${esc(e.id)}">${esc(e.name.slice(0,70))}</option>`).join('')}</select>` : ''}</div>
        <div class="note" id="wkUpMsg">Uploaded prints are saved in the job's Files too.</div>`
      : `<div class="note">Prints are saved online. Use <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a> to add them.</div>`) : ''}
  </div>`;
}

/* ----- 3 Crew link ----- */
function addrOf(j){ return (j.recapLocation || (typeof folderJob==='function' ? folderJob(j).recapLocation : '') || '').trim(); }
function url(j){ const t = j.walk && j.walk.t; return t ? WALK_URL + '?t=' + t : WALK_URL + '?t=(made when you copy or email it)'; }
function fields(j){
  const f = WK.form[j.id] || (WK.form[j.id] = {});
  try{ if(f.from==null) f.from = localStorage.getItem('apInviteFrom')||''; }catch(_){ f.from = f.from||''; }
  return f;
}
function lnView(j){
  const ed = canEdit(), on = cloudOn(), w = W(j), f = fields(j), live = w.t && w.open!==false;
  if(!on) return `<div class="wktool"><div class="note">The crew link works in <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a>, where walkthroughs sent back show up in the job.</div></div>`;
  return `<div class="wktool">
    <div class="note">Send whoever walks the job a link. On their phone they see the job name and address, the prints, the photo folder and the checklist, and their answers come back here. No sign-in needed.</div>
    ${ed ? `<div class="wkform">
      <label>Send to (name)<input class="wkin" id="wkTo" value="${esc(f.to||'')}" placeholder="Example: Mike"></label>
      <label>Their email<input class="wkin" id="wkEm" type="email" value="${esc(f.em||'')}" placeholder="name@company.com"></label>
      <label>Walk date<input class="wkin" id="wkDate" type="date" value="${esc(f.date||'')}"></label>
      <label>Your name (signs the email)<input class="wkin" id="wkFrom" value="${esc(f.from||'')}" placeholder="Your name"></label></div>
      <div class="wkrow"><button type="button" class="btn primary" id="wkMail">✉ Email the link</button><button type="button" class="btn" id="wkCopy">⧉ Copy link</button><button type="button" class="btn" id="wkOpen">↗ Open it</button>
        ${w.t ? `<span class="sp"></span><label class="wkswitch"><input type="checkbox" id="wkLive" ${live?'checked':''}> Link is on</label>` : ''}</div>
      <div class="wkurl">${esc(url(j))}</div>
      ${w.t ? '' : '<div class="note">The link is made the first time you email or copy it. It stays the same for this job.</div>'}`
      : (w.t ? `<div class="wkurl">${esc(url(j))}</div>` : '<div class="note">No crew link made for this job yet.</div>')}
    <div class="wkh" style="margin-top:6px">Walkthroughs sent back</div>
    <div id="wkSubs">${subsHtml(j)}</div>
  </div>`;
}
function subsHtml(j){
  const w = W(j), ed = canEdit();
  if(WK.err) return `<div class="note">${esc(WK.err)}</div>`;
  if(!w.t) return `<div class="wkempty">Nothing yet. Answers sent from the crew link show up here.</div>`;
  if(WK.loading) return '<div class="note">Loading…</div>';
  if(!WK.subs.length) return `<div class="wkempty">Nothing back yet. Answers sent from the link show up here.</div>`;
  const byId = new Map(allItems(j).map(it=>[it.id, it]));
  return WK.subs.map(s=>{
    const A = Object.entries(s.ans||{}).filter(([,v])=>v && (v.a || v.n || v.f));
    const fl = A.filter(([,v])=>v.f).length;
    const line = ([id,v]) => { const it = byId.get(id); return `<li class="${v.f?'f':''}"><b>${esc(it ? it.q : 'Question no longer on the list')}:</b> ${esc([v.a, v.n].filter(Boolean).join(', ') || '(flagged)')}${v.f?' ⚑':''}</li>`; };
    return `<div class="wksub ${s.used?'used':''}" data-wksub="${esc(s.id)}">
      <div class="meta"><b>${esc(s.by||'Crew')}</b> · ${esc(typeof JobChat!=='undefined' ? JobChat.when(s.at) : '')} · ${A.length} answered${fl?` · <span class="hot">${fl} flagged</span>`:''}${s.used?` · <span class="pill">✓ Added to the checklist${s.usedBy?' by '+esc(who(s.usedBy)):''}</span>`:''}</div>
      ${s.photos ? `<div class="meta">Photos: <a href="${esc(s.photos)}" target="_blank" rel="noopener">${esc(s.photos.length>60 ? s.photos.slice(0,57)+'…' : s.photos)}</a></div>` : ''}
      ${s.note ? `<div class="meta">Note: ${esc(s.note)}</div>` : ''}
      ${A.length ? `<details><summary>See the answers</summary><ul>${A.map(line).join('')}</ul></details>` : ''}
      <div class="wkrow">${ed ? `<button type="button" class="btn sm ${s.used?'':'primary'}" data-wkuse="${esc(s.id)}">${s.used?'Add again':'Use these answers'}</button>` : ''}<button type="button" class="btn sm" data-wkcopy="${esc(s.id)}">⧉ Copy</button><span class="sp"></span>${ed?`<button type="button" class="wkx" data-wksdel="${esc(s.id)}" aria-label="Delete this walkthrough">✕</button>`:''}</div></div>`;
  }).join('');
}
function subText(j, s){
  const byId = new Map(allItems(j).map(it=>[it.id, it]));
  const A = Object.entries(s.ans||{}).filter(([,v])=>v && (v.a || v.n || v.f));
  return [`Site walkthrough: ${[typeof jid==='function'?jid(j):j.sv, j.name].filter(Boolean).join(' ')}`, `By ${s.by||'crew'}`, s.photos ? 'Photos: ' + s.photos : '', s.note ? 'Note: ' + s.note : '', '',
    ...A.map(([id,v])=>`- ${(byId.get(id)||{}).q || id}: ${[v.a, v.n].filter(Boolean).join(', ')}${v.f?' [FOLLOW UP]':''}`)].filter(x=>x!==null).join('\n');
}

/* ----- the crew link in Firestore ----- */
function col(){ return Cloud.db.collection('walklinks'); }
function payload(j){
  const w = W(j);
  return {ws: CLOUD_CONFIG.workspace||'main', jobId: j.id, sv: (typeof jid==='function' ? jid(j) : j.sv) || '', name: j.name||'', addr: addrOf(j), open: w.open!==false,
    photos: w.photos||'', prints: prints(j).filter(e=>e.url).map(e=>({name:e.name, url:e.url})),
    sections: sections(j).map(s=>({id:s.id, t:s.t, items:s.items.map(it=>{ const o = {id:it.id, q:it.q}; if(it.o) o.o = it.o; if(it.h) o.h = it.h; if(it.tag) o.tag = it.tag; return o; })})).filter(s=>s.items.length)};
}
async function ensure(j){
  if(!cloudOn()) return null;
  if(!Cloud.canEdit()) throw new Error('You have view-only access.');
  const w = mine(j), cur = w.t;
  const t = cur || Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
  const p = payload(j); if(!cur) p.open = true;
  await col().doc(t).set(Object.assign(p, {by: Cloud.email, at: firebase.firestore.FieldValue.serverTimestamp()}), {merge:true});
  WK.sent[t] = JSON.stringify(payload(Object.assign({}, j, {walk:Object.assign({}, w, {open:p.open})})));
  if(!cur){ w.t = t; w.at = nowIso(); w.by = Cloud.email; w.open = true; Store.save(); }
  return t;
}
let syncT = null;
function sync(j){
  const t = j.walk && j.walk.t; if(!t || !cloudOn() || !Cloud.canEdit()) return;
  clearTimeout(syncT); syncT = setTimeout(()=>{
    const p = payload(j), k = JSON.stringify(p); if(WK.sent[t]===k) return;
    col().doc(t).set(p, {merge:true}).then(()=>{ WK.sent[t] = k; }).catch(e=>console.warn('walk link sync', e));
  }, 1200);
}
function watch(j){
  const t = j.walk && j.walk.t || null;
  if(WK.t===t && (WK.unsub || !t)) return;
  if(WK.unsub) WK.unsub(); WK.unsub = null; WK.t = t; WK.subs = []; WK.err = '';
  if(!t || !cloudOn()) return;
  WK.loading = true;
  WK.unsub = col().doc(t).collection('subs').orderBy('at','desc').limit(50).onSnapshot(snap=>{
    WK.loading = false; WK.err = '';
    WK.subs = snap.docs.map(d=>Object.assign({id:d.id}, d.data({serverTimestamps:'estimate'})));
    WK.counts[t] = WK.subs.filter(s=>!s.used).length;
    const J = Store.get(WK.jobId); if(J && J.walk && J.walk.t===t) redraw(J);
  }, e=>{ WK.loading = false; WK.err = e.code==='permission-denied' ? 'Walkthroughs sent back are waiting on a one-time update to the Firestore rules.' : 'Walkthroughs unavailable: ' + e.message; const J = Store.get(WK.jobId); if(J) redraw(J); });
}
function useSub(j, s){
  const byId = new Map(allItems(j).map(it=>[it.id, it])); let n = 0;
  Object.entries(s.ans||{}).forEach(([id,v])=>{ const it = byId.get(id); if(!it || !v || !(v.a || v.n || v.f)) return;
    const p = {}; if(v.a) p.a = String(v.a).slice(0,500); if(v.n) p.n = String(v.n).slice(0,1000); if(v.f) p.f = true;
    setAns(j, it, p, s.by ? s.by + ' (crew link)' : 'Crew link'); n++; });
  const w = mine(j); if(s.photos && !w.photos) w.photos = s.photos;
  save(j);
  col().doc(w.t).collection('subs').doc(s.id).update({used:true, usedBy:Cloud.email, usedAt:firebase.firestore.FieldValue.serverTimestamp()}).catch(()=>{});
  toast(`Added ${n} answer${n===1?'':'s'} to the checklist`);
}

/* ----- wiring ----- */
function wire(j){
  const C = $1('#wkCard'); if(!C) return;
  const on = (sel, ev, fn) => C.querySelectorAll(sel).forEach(el=>el[ev] = e=>fn(el, e));
  watch(j);
  const bk = $1('#wkBack'); if(bk) bk.onclick = ()=>WK.picker();
  const oj = $1('#wkOpenJob'); if(oj) oj.onclick = ()=>{ WK.close(); if(openId!==j.id) openJob(j.id); };
  on('[data-wkclose]', 'onclick', ()=>WK.close());
  on('[data-wkt]', 'onclick', el=>{ WK.tab = el.dataset.wkt; try{ localStorage.setItem('wkTab', WK.tab); }catch(_){} redraw(j); });
  /* checklist */
  on('[data-wkfil]', 'onclick', el=>{ WK.ui.f = el.dataset.wkfil; redraw(j); });
  C.querySelectorAll('details[data-wks]').forEach(d=>d.ontoggle = ()=>{ if((WK.ui.f||'all')!=='all') return; d.open ? WK.ui.open.add(d.dataset.wks) : WK.ui.open.delete(d.dataset.wks); });
  const item = el => { const id = el.closest('[data-wi]').dataset.wi; return allItems(j).find(it=>it.id===id); };
  on('[data-wko]', 'onclick', el=>{ const it = item(el); if(!it) return; const v = ans(j, it); setAns(j, it, {a: v.a===el.dataset.wko ? '' : el.dataset.wko}); save(j); redraw(j); });
  on('[data-wka]', 'onchange', el=>{ const it = item(el); if(!it) return; setAns(j, it, {a: el.value.trim().slice(0,500)}); save(j); redraw(j); });
  on('[data-wkn]', 'onchange', el=>{ const it = item(el); if(!it) return; setAns(j, it, {n: el.value.trim().slice(0,1000)}); save(j); });
  on('[data-wkf]', 'onclick', el=>{ const it = item(el); if(!it) return; setAns(j, it, {f: !ans(j, it).f}); save(j); redraw(j); });
  on('[data-wkdel]', 'onclick', el=>{ const w = mine(j), i = w.custom.findIndex(c=>c.id===el.dataset.wkdel); if(i<0) return; const [g] = w.custom.splice(i,1), a = w.ans['c:'+g.id];
    delete w.ans['c:'+g.id]; save(j); redraw(j);
    (typeof undoToast==='function' ? undoToast : toast)('Deleted question', ()=>{ w.custom.splice(i,0,g); if(a) w.ans['c:'+g.id] = a; save(j); redraw(j); }); });
  const add = $1('#wkAdd'); if(add) add.onsubmit = e=>{ e.preventDefault(); const q = $1('#wkAddQ').value.trim().slice(0,300); if(!q) return $1('#wkAddQ').focus();
    mine(j).custom.push({id:uid(), q, at:nowIso(), by:me()}); WK.ui.open.add('job'); save(j); redraw(j); const i = $1('#wkAddQ'); if(i) i.focus(); };
  const toOi = $1('#wkToOi'); if(toOi) toOi.onclick = ()=>{
    const L = allItems(j).filter(it=>{ const v = ans(j,it); return v.f && !it.oi && !v.oi; }); if(!L.length) return;
    j.openItems = j.openItems || [];
    L.forEach(it=>{ const v = ans(j, it), id = uid();
      j.openItems.unshift({id, kind:'item', text:`Walkthrough: ${it.q}${v.a||v.n ? ' (' + [v.a, v.n].filter(Boolean).join(', ') + ')' : ''}`, ans:'', done:false, at:nowIso(), by:me()});
      mine(j).ans[it.id] = Object.assign({}, v, {oi:id}); });
    save(j); redraw(j); toast(`Added ${L.length} to Buyout & field › Open items`); };
  /* prints & photos */
  const ph = $1('#wkPhotos'); if(ph) ph.onchange = ()=>{ let v = ph.value.trim().slice(0,600); if(v && !/^https?:\/\//i.test(v)) v = 'https://' + v; mine(j).photos = v; save(j); redraw(j); };
  const pc = $1('#wkPhCopy'); if(pc) pc.onclick = async ()=>{ try{ await navigator.clipboard.writeText(W(j).photos); toast('Photo folder link copied'); }catch(_){ toast(W(j).photos); } };
  on('[data-wkrm]', 'onclick', el=>{ const w = mine(j); w.prints = w.prints.filter(x=>x!==el.dataset.wkrm); save(j); redraw(j); });
  on('[data-wkopen]', 'onclick', async (el, ev)=>{ const e = docsOf(j).find(x=>x.id===el.dataset.wkopen); if(!e || e.url) return; ev.preventDefault();
    try{ e.url = await Cloud.storage.ref(e.path).getDownloadURL(); window.open(e.url, '_blank', 'noopener'); }catch(err){ toast('Could not open it: ' + JobDocs.why(err)); } });
  const pk = $1('#wkPick'); if(pk) pk.onchange = async ()=>{ const id = pk.value; if(!id) return; const e = docsOf(j).find(x=>x.id===id);
    if(e && !e.url && e.path){ try{ e.url = await Cloud.storage.ref(e.path).getDownloadURL(); }catch(_){} }
    mine(j).prints.push(id); save(j); redraw(j); };
  const up = $1('#wkUp'); if(up) up.onchange = async ()=>{
    const fs = [...up.files]; up.value = ''; const msg = t=>{ const m = $1('#wkUpMsg'); if(m) m.textContent = t; }; let n = 0; const bad = [];
    for(const [i,f] of fs.entries()){
      if(!/\.pdf$/i.test(f.name)){ bad.push(`${f.name} is not a PDF`); continue; }
      msg(`Uploading ${i+1} of ${fs.length}: ${f.name}…`);
      try{ const e = await JobDocs.upload(j, f, 'file', 'walk'); mine(j).prints.push(e.id); n++; }catch(err){ bad.push(`${f.name}: ${JobDocs.why(err)}`); }
    }
    if(n){ save(j); toast(`Added ${n} print${n>1?'s':''}`); redraw(j); }
    if(bad.length) msg(bad.join(' · '));
  };
  /* crew link */
  const f = fields(j);
  [['wkTo','to'],['wkEm','em'],['wkDate','date'],['wkFrom','from']].forEach(([id,k])=>{ const el = $1('#'+id); if(el) el.oninput = el.onchange = ()=>{ f[k] = el.value; if(k==='from') try{ localStorage.setItem('apInviteFrom', f.from.trim()); }catch(_){} }; });
  if($1('#wkTo') && typeof Contacts!=='undefined' && Contacts.bind) try{ Contacts.bind($1('#wkTo'), {email: $1('#wkEm')}); }catch(_){}
  const ready = async ()=>{ try{ await ensure(j); return url(j); }
    catch(e){ toast(e.code==='permission-denied' ? 'Walkthrough links need the one-time Firestore rules update first.' : 'Could not make the link: ' + (e.message||e)); return null; } };
  const mail = $1('#wkMail'); if(mail) mail.onclick = async ()=>{
    f.em = ($1('#wkEm').value||'').trim(); if(!f.em){ toast('Type their email first'); return $1('#wkEm').focus(); }
    const u = await ready(); if(!u) return; const crew = (f.to||'').trim(), job = [typeof jid==='function'?jid(j):j.sv, j.name].filter(Boolean).join(' ');
    const sub = `Site walkthrough: ${job}`;
    const bodyT = `Hi${crew?' '+crew.split(/\s+/)[0]:''},\n\nPlease walk ${job}${f.date?` on ${fdate(f.date)}`:''}${addrOf(j)?` (${addrOf(j)})`:''} and fill out the checklist.\n\nOpen this link on your phone:\n${u}\n\nThe prints and the photo folder are on the page. Put your pictures in the photo folder, answer what you can, flag anything we need to follow up on, then tap Send. Your answers come straight back to me.\n\nThanks,\n${(f.from||'').trim()}`;
    location.href = `mailto:${encodeURIComponent(f.em).replace(/%40/g,'@')}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(bodyT)}`;
    redraw(j); };
  const cp = $1('#wkCopy'); if(cp) cp.onclick = async ()=>{ const u = await ready(); if(!u) return; try{ await navigator.clipboard.writeText(u); toast('Link copied. Paste it into a text or email.'); }catch(_){ toast(u); } redraw(j); };
  const op = $1('#wkOpen'); if(op) op.onclick = async ()=>{ const w = window.open('', '_blank'); const u = await ready(); if(!u){ if(w) w.close(); return; } if(w) w.location = u; else location.href = u; redraw(j); };
  const lv = $1('#wkLive'); if(lv) lv.onchange = async ()=>{ const w = mine(j); w.open = lv.checked; Store.save();
    try{ await col().doc(w.t).set({open: w.open}, {merge:true}); WK.sent[w.t] = ''; toast(w.open ? 'Link is on' : 'Link is off. The crew page now says the link is closed.'); }catch(e){ toast('Could not save: ' + (e.message||e)); } };
  on('[data-wkuse]', 'onclick', el=>{ const s = WK.subs.find(x=>x.id===el.dataset.wkuse); if(s) useSub(j, s); });
  on('[data-wkcopy]', 'onclick', async el=>{ const s = WK.subs.find(x=>x.id===el.dataset.wkcopy); if(!s) return; try{ await navigator.clipboard.writeText(subText(j, s)); toast('Copied'); }catch(_){ toast('Could not copy'); } });
  on('[data-wksdel]', 'onclick', async el=>{ if(!await askSure('Delete this walkthrough?', 'The answers it sent are removed for everyone. Answers already added to the checklist stay.', 'Delete')) return;
    try{ await col().doc(W(j).t).collection('subs').doc(el.dataset.wksdel).delete(); toast('Deleted'); }catch(e){ toast('Could not delete: ' + (e.message||e)); } });
  sync(j);
}

/* ----- the Site walkthrough window (menu item, like + New bid) ----- */
function ensureModal(){
  if($1('#walkM')) return;
  document.body.insertAdjacentHTML('beforeend', '<div class="modal" id="walkM"><div class="box wkbox" id="walkBox" role="dialog" aria-label="Site walkthrough"></div></div>');
  $1('#walkM').onclick = e=>{ if(e.target.id==='walkM') WK.close(); };
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && $1('#walkM.open') && !document.querySelector('.modal.open:not(#walkM)')) WK.close(); });
}
const done = j => typeof folderJob==='function' && !!folderJob(j).completedDate;
function pickJobs(){
  const L = Store.jobs.filter(x=>!x.deleted && (!done(x) || (x.walk && x.walk.t)));
  const started = x => { const w = x.walk; return w && (w.t || Object.keys(w.ans||{}).length || (w.custom||[]).length || (w.prints||[]).length || w.photos) ? 1 : 0; };
  return L.sort((a,b)=>(started(b)-started(a)) || String((b.walk||{}).at||b.startDate||'').localeCompare(String((a.walk||{}).at||a.startDate||'')) || a.name.localeCompare(b.name)).map(x=>({x, s:started(x)}));
}
WK.picker = function(){
  ensureModal(); WK.view = 'pick';
  if(WK.unsub){ WK.unsub(); WK.unsub = null; WK.t = null; WK.subs = []; }
  const ed = canEdit(), q = WK.q || '';
  $1('#walkBox').innerHTML = `<div class="wkpick" id="wkPickView">
    <div class="wkhd"><div class="wkttl"><small>Action Project PRO</small><b>Site walkthrough</b><span>Pick the job you're walking, or start one that isn't in the app yet.</span></div><button type="button" class="wkx wkclose" data-wkclose aria-label="Close">✕</button></div>
    <input class="wkin wkq" id="wkQ" placeholder="Search job name, job # or SV #" autocomplete="off" aria-label="Search jobs" value="${esc(q)}">
    <div class="wklist" id="wkJobs"></div>
    ${ed ? `<details class="wknew" id="wkNew" ${WK.newOpen?'open':''}><summary>＋ New job that isn't in the app yet</summary>
      <div class="wkform">
        <label class="w">Job name<input class="wkin" id="wkNName" placeholder="e.g. KROGER STORE 412 RESTROOMS"></label>
        <label class="w">Address<input class="wkin" id="wkNAddr" placeholder="Street, city"></label>
        <label>SV number (optional)<input class="wkin" id="wkNSv" placeholder="SV26-____"></label>
      </div>
      <div class="wkrow"><span class="note" style="flex:1;min-width:200px">Adds it to the job list as a bid (Estimating), then opens its walkthrough.</span><button type="button" class="btn primary" id="wkNGo">Start walkthrough</button></div>
    </details>` : ''}
  </div>`;
  const list = ()=>{ const v = ($1('#wkQ').value||'').trim().toLowerCase(); WK.q = v;
    const hits = pickJobs().filter(({x})=>!v || [x.name, x.sv, typeof jnum==='function' ? jnum(x) : '', x.recapLocation].join(' ').toLowerCase().includes(v)).slice(0, 80);
    let lastS = null;
    $1('#wkJobs').innerHTML = hits.length ? hits.map(({x, s})=>{
      const st = stats(x), head = s!==lastS ? `<div class="wkgrp">${s ? 'Walkthroughs started' : 'Other jobs'}</div>` : ''; lastS = s;
      const right = s ? `<b>${st.a}/${st.n}</b> answered${st.f?`<br><span class="hot">${st.f} to follow up</span>`:''}` : 'Not started';
      return `${head}<button type="button" class="wkjob" data-wkjob="${esc(x.id)}"><span class="dot" style="background:${typeof sColor==='function' ? sColor(x.bidStatus) : 'var(--muted)'}"></span>
        <span class="m"><b>${esc(x.name||'Job')}</b><small>${[typeof jid==='function' ? jid(x) : x.sv, x.bidStatus, typeof isChild==='function' && isChild(x) ? 'change order' : ''].filter(Boolean).map(esc).join(' · ')}</small></span><span class="r">${right}</span></button>`; }).join('')
      : `<div class="wkempty">No job matches "${esc(v)}".${ed ? ' Start it as a new job below.' : ''}</div>`;
    $1('#wkJobs').querySelectorAll('[data-wkjob]').forEach(b=>b.onclick = ()=>WK.open(b.dataset.wkjob));
  };
  $1('#wkQ').oninput = list; list();
  $1('#walkBox').querySelectorAll('[data-wkclose]').forEach(b=>b.onclick = ()=>WK.close());
  const nw = $1('#wkNew'); if(nw) nw.ontoggle = ()=>{ WK.newOpen = nw.open; if(nw.open) setTimeout(()=>$1('#wkNName').focus(), 30); };
  const go = $1('#wkNGo'); if(go) go.onclick = ()=>{
    const name = $1('#wkNName').value.trim();
    if(!name){ toast('Enter the job name'); return $1('#wkNName').focus(); }
    const j = normalizeJob({id:'job-'+Date.now(), sv:$1('#wkNSv').value.trim(), name: name.toUpperCase(), priority:'Normal', estStatus:'Not Started', startDate:today(), bidStatus:'Estimating',
      federal: false, recapLocation: $1('#wkNAddr').value.trim()});
    Store.jobs.unshift(j); Store.save(); if(typeof render==='function') render();
    WK.newOpen = false; WK.q = ''; WK.open(j.id); toast('Added ' + j.name + ' to the job list');
  };
  $1('#walkM').classList.add('open');
  if(innerWidth>640) setTimeout(()=>{ const f = $1('#wkQ'); if(f) f.focus(); }, 40);
};
WK.open = function(id){
  const j = id && Store.get(id); if(!j) return WK.picker();
  ensureModal(); WK.view = 'job';
  $1('#walkBox').innerHTML = card(j); $1('#walkBox').scrollTop = 0; wire(j);
  $1('#walkM').classList.add('open');
};
WK.close = function(){
  const m = $1('#walkM'); if(m) m.classList.remove('open');
  if(WK.unsub){ WK.unsub(); WK.unsub = null; } WK.t = null; WK.subs = []; WK.view = null;
};
// a job changed elsewhere (another person, or this tab): keep an open walkthrough current
WK.refresh = function(){ if(WK.view!=='job') return; const j = Store.get(WK.jobId); if(!j){ return WK.picker(); }
  if(WK.key===keyOf(j) || (document.activeElement && document.activeElement.closest('#wkCard input,#wkCard textarea'))) return; redraw(j); };
if(typeof render==='function'){ const _r = render; render = function(){ const r = _r.apply(this, arguments); try{ WK.refresh(); }catch(_){} return r; }; }
WK.sum = function(j){ const s = stats(j); return s.a || s.p || (j.walk && j.walk.t) ? `${s.a}/${s.n} answered${s.f?` · ${s.f} to follow up`:''}` : 'Checklist, prints, photo folder, crew link'; };

/* the menu button (rail / top bar) and Walk in the phone bottom bar */
(function(){
  const b = document.getElementById('btnWalk'); if(b) b.onclick = ()=>{ const o = typeof openId!=='undefined' && openId && Store.get(openId); o ? WK.open(o.id) : WK.picker(); };
  const t = document.querySelector('#iostab [data-t=walk]'); if(t) t.onclick = ()=>WK.picker();
})();
WK.test = {sections, allItems, stats, payload, setAns, ans};
})();
