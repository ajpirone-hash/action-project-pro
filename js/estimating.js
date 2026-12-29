/* ==========================================================================
   v0.91 ESTIMATING (estimators, the owner and the Claude login)
   Data lives in its own Firestore area, est/<ws>/..., which the security rules
   close to everyone else. Nothing here goes into the job docs, the backup file,
   settings or the Action Assistant.
     est/<ws>/assemblies/<id> {name, cat, unit, mh, cls, mat, parts:[{id,desc,qty}], notes, by, at}
     est/<ws>/prices/<id>     {part, pn, desc, unit, obs:[{p,u,s,d,j,js,t}], pin, hide, by, at}
     est/<ws>/meta/seed       {at}  (starter assemblies were loaded once)
   Price book: every priced line on any job's Material on Job list is copied in
   automatically (by the first estimator's app that sees it), so the history
   stays even if a job is deleted later.
   ========================================================================== */
const Est = (()=>{
const E = {
  asm: new Map(), prices: new Map(), started:false, loaded:{a:false,p:false},
  tab:'asm', q:'', cat:'', sel:null, open:null, showHidden:false,
  allowed(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready && ['owner','estimator','reader'].includes(Cloud.role); },
  // v0.92: the Claude login (reader) can also change assemblies and the price book (not jobs)
  canEdit(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready && ['owner','estimator','reader'].includes(Cloud.role); },
  canBid(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready && ['owner','estimator'].includes(Cloud.role); },
  col(c){ return Cloud.db.collection('est').doc(CLOUD_CONFIG.workspace || 'main').collection(c); },
  rid(){ return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); },
  stamp(){ return {by: Cloud.email, at: firebase.firestore.FieldValue.serverTimestamp()}; }
};

/* ---------- starter assemblies (Claude's starting averages, 2026-12; change any of them) ---------- */
const STARTER = [
  ['Fixtures','R&R water closet, floor mount tank type','EA',3.5,425],
  ['Fixtures','R&R water closet, wall hung flush valve (carrier stays)','EA',4.5,750],
  ['Fixtures','R&R urinal, flush valve','EA',3.5,650],
  ['Fixtures','R&R lavatory, wall hung with faucet','EA',3,375],
  ['Fixtures','R&R countertop sink with faucet','EA',3,350],
  ['Fixtures','R&R mop sink faucet','EA',1.5,185],
  ['Fixtures','Combination eye wash / safety shower, new','EA',6,1600],
  ['Equipment','R&R 50 gal electric water heater','EA',6,1350],
  ['Equipment','R&R 100 gal commercial gas water heater','EA',12,8500],
  ['Equipment','RPZ backflow preventer 2", new','EA',6,1400],
  ['Drains','Floor drain 3", new in slab (saw cut by others)','EA',4,275],
  ['Drains','Floor cleanout 4"','EA',2,160],
  ['Drains','Wall hydrant / hose bibb','EA',2.5,220],
  ['Valves','Isolation ball valve 1/2" to 1", sweat','EA',0.75,55],
  ['Valves','Isolation ball valve 2", sweat','EA',1.5,260],
  ['Valves','Isolation valve 4", grooved butterfly','EA',2.5,480],
  ['Valves','Isolation valve 4", lug butterfly with flanges','EA',4,650],
  ['Valves','Isolation valve 6", grooved butterfly','EA',3.5,800],
  ['Pipe','Copper type L 1", hung with hangers','LF',0.16,9.5],
  ['Pipe','Copper type L 2", hung with hangers','LF',0.24,22],
  ['Pipe','Cast iron no-hub 4", hung with hangers','LF',0.22,28],
  ['Pipe','PVC DWV 4", underground (trench by others)','LF',0.15,9],
  ['Pipe','Steel sch 40 grooved 4", hung with hangers','LF',0.30,32],
  ['Misc','Core drill and firestop, 4" penetration','EA',1.5,95]
];
const CATS = ['Fixtures','Equipment','Drains','Valves','Pipe','Misc'];

/* ---------- price book ---------- */
const partKey = it => normKey(it.pn) || normKey(it.desc);
const hid = s => { let h = 2166136261; for(const c of String(s)){ h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return 'p' + (h>>>0).toString(36) + String(s).length.toString(36); };
const obsKey = o => [o.s,o.d,o.j,o.p].join('|');
const byDate = (a,b) => String(b.t||'').localeCompare(String(a.t||''));
E.stats = function(d){
  const o = (d.obs||[]).slice().sort(byDate), ps = o.map(x=>+x.p).filter(p=>p>0);
  const last = o[0] || null, prev = o.find((x,i)=>i>0 && x.s===(last||{}).s) || o[1] || null;
  return {o, last, price: d.pin!=null && d.pin!=='' ? +d.pin : last ? +last.p : 0, pinned: d.pin!=null && d.pin!=='',
    lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0, n: o.length,
    chg: last && prev && +prev.p ? (+last.p - +prev.p) / +prev.p : null};
};
E.priceOf = id => { const d = E.prices.get(id); return d ? E.stats(d).price : 0; };
/* what the jobs know right now: one entry per part, with each priced line as an observation */
E.observed = function(){
  const out = new Map();
  for(const j of Store.jobs){
    for(const it of (j.materialItems||[])){
      const p = +it.price; if(!(p>0)) continue;
      const part = partKey(it); if(!part || part.length < 3) continue;
      const docs = String(it.doc||'').split(', ').map(normKey).filter(Boolean);
      const mo = docs.length ? (j.materials||[]).find(m=>docs.includes(normKey(m.quote))) : null;
      const o = {p: Math.round(p*10000)/10000, u: it.unit||'', s: it.supplier||'', d: it.doc||'', j: j.id, js: j.sv || j.name || '', t: (mo && mo.date) || j.bidDate || j.date || ''};
      const id = hid(part); let e = out.get(id);
      if(!e){ e = {part, pn: it.pn||'', desc: it.desc||'', unit: it.unit||'', obs: []}; out.set(id, e); }
      if(!e.obs.some(x=>obsKey(x)===obsKey(o))) e.obs.push(o);
    }
  }
  return out;
};
/* copy new priced lines into the price book (estimators' apps only; the rules refuse anyone else) */
E.syncBook = async function(){
  if(!E.canEdit() || !E.loaded.p || E._syncing) return;
  E._syncing = true;
  try{
    const now = E.observed(), writes = [];
    now.forEach((e, id)=>{
      const cur = E.prices.get(id), have = new Set(((cur||{}).obs||[]).map(obsKey));
      const add = e.obs.filter(o=>!have.has(obsKey(o))); if(!add.length) return;
      const obs = ((cur||{}).obs||[]).concat(add).sort(byDate).slice(0, 60);
      writes.push([id, cur ? {obs, unit: cur.unit || e.unit} : {part:e.part, pn:e.pn, desc:e.desc, unit:e.unit, obs, pin:null, hide:false}]);
    });
    for(let i=0;i<writes.length;i+=400){
      const b = Cloud.db.batch();
      writes.slice(i,i+400).forEach(([id,d])=>b.set(E.col('prices').doc(id), Object.assign(d, E.stamp()), {merge:true}));
      await b.commit();
    }
    if(writes.length) console.info('Estimating: price book got', writes.length, 'new or updated parts');
  }catch(e){ console.warn('price book:', e.message); }
  finally{ E._syncing = false; }
};

/* ---------- start: listen to the estimating area once signed in ---------- */
E.start = function(){
  if(E.started || !E.allowed()) return;
  E.started = true;
  const btn = $('#btnEst'); if(btn) btn.hidden = false;
  const tb = document.querySelector('#iostab [data-t=est]'); if(tb){ tb.hidden = false; $('#iostab').classList.add('has8'); }
  document.body.classList.toggle('estro', !E.canEdit());
  const listen = (c, map, k) => E.col(c).onSnapshot(snap=>{
    snap.docChanges().forEach(ch=>{ if(ch.type==='removed') map.delete(ch.doc.id); else map.set(ch.doc.id, ch.doc.data()); });
    const first = !E.loaded[k]; E.loaded[k] = true;
    if(first && k==='a') E.seed();
    if(first && k==='p') E.syncBook();
    E.render();
  }, err=>console.warn('estimating '+c+':', err.message));
  listen('assemblies', E.asm, 'a'); listen('prices', E.prices, 'p');
  if(typeof EstFU!=='undefined') EstFU.start();                      // v1.20 follow-ups: listen from sign-in so the menu can show how many are open
  const m = /^#est(?:\/(asm|book|fu))?$/.exec(location.hash); if(m) E.show(m[1]);
};
E.seed = async function(){
  if(!E.canEdit() || E.asm.size) return;
  try{
    const s = await E.col('meta').doc('seed').get(); if(s.exists) return;
    const b = Cloud.db.batch();
    STARTER.forEach(([cat,name,unit,mh,mat],i)=>b.set(E.col('assemblies').doc('s'+String(i+1).padStart(2,'0')),
      Object.assign({cat, name, unit, mh, cls:'Journeyman', mat, parts:[], notes:'Starting average. Change it to fit how your crews really do it.', starter:true}, E.stamp())));
    b.set(E.col('meta').doc('seed'), E.stamp());
    await b.commit();
  }catch(e){ console.warn('estimating seed:', e.message); }
};

/* ---------- page show / hide ---------- */
E.show = function(tab){
  if(!E.allowed()) return;
  if(window.PM && document.body.classList.contains('pmon')) PM.hide();
  if(typeof closeJob==='function' && openId) closeJob();
  if(tab) E.tab = tab;
  document.body.classList.add('eston'); E.nav(true); E.render(); window.scrollTo({top:0});
  try{ history.replaceState(null,'','#est/'+E.tab); }catch(_){}
};
E.hide = function(){
  if(!document.body.classList.contains('eston')) return;
  document.body.classList.remove('eston'); E.nav(false);
  try{ history.replaceState(null,'', location.pathname + location.search); }catch(_){}
};
E.nav = function(on){
  const b = $('#btnEst'); if(b) b.classList.toggle('on', on);
  if(on){ const a = $('#btnJobs'), p = $('#btnPM'); if(a) a.classList.remove('on'); if(p) p.classList.remove('on'); }
  else { const a = $('#btnJobs'); if(a && !document.body.classList.contains('pmon')) a.classList.add('on'); }
  document.querySelectorAll('#iostab button').forEach(x=>{ if(x.dataset.t==='est') x.classList.toggle('on', on); else if(on) x.classList.remove('on');
    else if(x.dataset.t==='jobs' && !document.body.classList.contains('pmon')) x.classList.add('on'); });
};

/* ---------- numbers for an assembly ---------- */
E.unit = function(a){
  const parts = (a.parts||[]).reduce((s,p)=>s + (+p.qty||0)*E.priceOf(p.id), 0);
  const mat = parts + (+a.mat||0), mh = +a.mh||0;
  const r = rateFor(a.cls||'Journeyman', null), lab = mh*r.st*(1+Store.settings.insuranceTaxes) + mh*r.hw;
  return {parts, mat, mh, lab, cost: mat + lab};
};

/* ---------- render ---------- */
E.render = function(){
  if(!document.body.classList.contains('eston')) return;
  const el = $('#estPage'), ae = document.activeElement;
  if(ae && el.contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName) && !E._force){ E._pending = true; return; }
  E._force = false; E._pending = false;
  const keep = [...el.querySelectorAll('.tblwrap,.alist')].map(x=>x.scrollTop);
  const P = [...E.prices.values()], vis = P.filter(d=>!d.hide);
  const recent = vis.filter(d=>{ const s = E.stats(d); return s.last && s.last.t && (Date.now() - new Date(s.last.t+'T00:00:00')) < 90*864e5; }).length;
  const ro = !E.canEdit(), fu = typeof EstFU!=='undefined';          // v1.20 the Follow-ups tab (js/est-followups.js)
  if(E.tab==='fu' && !fu) E.tab = 'asm';
  el.innerHTML = `<div class="pm est">
    <div class="pmhead"><div><h1>Estimating</h1><p>${fu?'Assemblies, the price book and follow-ups':'Assemblies and the price book'}${ro?' · read only':''}</p>
      <span class="lock">🔒 Only the owner, Plumbing estimators and the Claude login can see this page</span></div>
      <div class="seg2" role="tablist"><button class="${E.tab==='asm'?'on':''}" data-etab="asm">Assemblies<span class="n">${E.asm.size}</span></button><button class="${E.tab==='book'?'on':''}" data-etab="book">Price book<span class="n">${vis.length}</span></button>${fu?`<button class="${E.tab==='fu'?'on':''}" data-etab="fu">Follow-ups<span class="n">${EstFU.openCount()}</span></button>`:''}</div></div>
    ${E.tab==='fu' && fu ? EstFU.html() : `<div class="pmstats">
      <div class="pmstat"><span>Assemblies</span><b class="num">${E.asm.size}</b><small>${[...E.asm.values()].filter(a=>a.starter && !a.edited).length} still at starting averages</small></div>
      <div class="pmstat"><span>Parts in price book</span><b class="num">${vis.length}</b><small>From job material lists and quotes</small></div>
      <div class="pmstat"><span>Priced in last 90 days</span><b class="num">${recent}</b><small>${vis.length?Math.round(recent/vis.length*100):0}% of the book</small></div>
      <div class="pmstat"><span>Pinned prices</span><b class="num">${vis.filter(d=>d.pin!=null&&d.pin!=='').length}</b><small>You set these by hand</small></div>
    </div>
    ${E.tab==='asm' ? E.asmHTML() : E.bookHTML()}
    <div class="pmcard soon"><h3>Coming next</h3><p class="hint" style="margin:0">Planned for this page in later versions.</p>
      <ul><li><b>Labor history:</b> hours per item from past recaps against the hours the crews really logged.</li>
      <li><b>Bid log:</b> won and lost bids and how far off the price was.</li>
      <li><b>Takeoff from prints:</b> draft counts and lengths from drawings for you to check (a bigger, later step).</li></ul></div>`}
  </div>`;
  el.querySelectorAll('.tblwrap,.alist').forEach((x,i)=>{ if(keep[i]) x.scrollTop = keep[i]; });
  E.wire(el);
};

E.asmHTML = function(){
  const q = E.q.toLowerCase(), A = [...E.asm.entries()].map(([id,a])=>Object.assign({id}, a))
    .filter(a=>(!E.cat || a.cat===E.cat) && (!q || (a.name+' '+a.cat+' '+(a.notes||'')).toLowerCase().includes(q)))
    .sort((x,y)=>CATS.indexOf(x.cat)-CATS.indexOf(y.cat) || x.name.localeCompare(y.name));
  if(E.sel && !E.asm.has(E.sel)) E.sel = null;
  if(!E.sel && A.length && innerWidth > 900) E.sel = A[0].id;
  let cat = '';
  const list = A.map(a=>{ const u = E.unit(a), h = a.cat!==cat ? `<div class="acat">${esc(a.cat||'Other')}</div>` : ''; cat = a.cat;
    return h + `<button class="arow ${a.id===E.sel?'on':''}" data-asm="${esc(a.id)}"><span><b>${esc(a.name)}</b><small>${u.mh} MH · ${money(u.mat,2)} material per ${esc(a.unit||'EA')}${a.starter && !a.edited?' · starting average':''}</small></span><span class="num"><b>${money(u.cost,2)}</b><small>per ${esc(a.unit||'EA')}</small></span></button>`; }).join('');
  const cats = [...new Set(CATS.concat([...E.asm.values()].map(a=>a.cat).filter(Boolean)))];
  return `<div class="tools"><input type="search" id="estQ" placeholder="Search assemblies" value="${esc(E.q)}">
      <select id="estCat"><option value="">All kinds</option>${cats.map(c=>`<option ${c===E.cat?'selected':''}>${esc(c)}</option>`).join('')}</select>
      <button class="btn primary estedit" id="estNewAsm">+ New assembly</button></div>
    <div class="grid2">
      <div class="pmcard" style="padding:6px"><div class="alist">${list || `<div class="empty"><b>${E.loaded.a?'No assemblies yet':'Loading…'}</b>${E.loaded.a?'Add one with + New assembly.':''}</div>`}</div></div>
      <div>${E.sel ? E.asmCard(E.sel) : `<div class="pmcard empty"><b>Pick an assembly</b>Choose one on the left to see or change its hours and material.</div>`}</div>
    </div>`;
};
E.asmCard = function(id){
  const a = E.asm.get(id); if(!a) return '';
  const u = E.unit(a), ro = !E.canEdit(), dis = ro ? 'disabled' : '';
  const cls = Store.settings.laborRates.map(r=>r.cls);
  const parts = (a.parts||[]).map((p,i)=>{ const pr = E.priceOf(p.id); return `<tr><td>${esc(p.desc)}${E.prices.has(p.id)?'':' <span class="muted">(no longer in price book)</span>'}</td>
      <td class="num"><input type="number" step="any" min="0" data-pq="${i}" value="${p.qty}" ${dis}></td><td class="num">${money(pr,2)}</td><td class="num">${money(pr*(+p.qty||0),2)}</td>
      <td class="estedit"><button class="btn sm" data-pdel="${i}" title="Take this part off">✕</button></td></tr>`; }).join('');
  return `<div class="pmcard" data-acard="${esc(id)}">
    <div class="pmjh"><div><span class="pmtag">${esc(a.cat||'Other')}</span><h2>${esc(a.name)}</h2></div>
      <div class="acts estedit"><button class="btn sm" id="estDup">Copy</button><button class="btn sm" id="estDel">Delete</button></div></div>
    <div class="unitsum">
      <div><span>Labor per ${esc(a.unit||'EA')}</span><b>${u.mh} MH</b></div>
      <div><span>Labor $ (standard rates)</span><b>${money(u.lab,2)}</b></div>
      <div><span>Material per ${esc(a.unit||'EA')}</span><b>${money(u.mat,2)}</b></div>
      <div><span>Cost per ${esc(a.unit||'EA')}</span><b>${money(u.cost,2)}</b></div>
    </div>
    <div class="form2">
      <div class="f w4"><label>Name</label><input data-af="name" value="${esc(a.name)}" ${dis}></div>
      <div class="f"><label>Kind</label><input data-af="cat" list="estCats" value="${esc(a.cat||'')}" ${dis}><datalist id="estCats">${CATS.map(c=>`<option>${c}</option>`).join('')}</datalist></div>
      <div class="f"><label>Unit</label><select data-af="unit" ${dis}>${['EA','LF','SF','LS'].map(x=>`<option ${x===(a.unit||'EA')?'selected':''}>${x}</option>`).join('')}</select></div>
      <div class="f"><label>Man-hours per unit</label><input type="number" step="any" min="0" data-af="mh" value="${a.mh??''}" ${dis}></div>
      <div class="f"><label>Labor class</label><select data-af="cls" ${dis}>${cls.map(c=>`<option ${c===(a.cls||'Journeyman')?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="f w2"><label>Other material $ per unit${(a.parts||[]).length?' (on top of the parts)':''}</label><input type="number" step="any" min="0" data-af="mat" value="${a.mat??''}" ${dis}></div>
      <div class="f w2"><label>Notes</label><input data-af="notes" value="${esc(a.notes||'')}" ${dis}></div>
    </div>
    <h3 style="margin-top:16px">Parts from the price book</h3>
    <p class="hint">Optional. Each part uses its latest (or pinned) price, so the assembly keeps up with your quotes.</p>
    ${parts?`<div class="tblwrap" style="max-height:none"><table class="et parts"><thead><tr><th>Part</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Ext</th><th class="estedit"></th></tr></thead><tbody>${parts}</tbody></table></div>`:''}
    <div class="acts estedit"><button class="btn sm" id="estAddPart">+ Add a part</button></div>
    <p class="hint" style="margin-top:12px">Labor $ uses the standard rates in Rates &amp; settings with insurance &amp; taxes. In a bid, the job's own rates are used.${a.by?` Last changed by ${esc(Cloud.nameOf ? Cloud.nameOf(a.by) : a.by)}.`:''}</p>
  </div>`;
};

E.bookHTML = function(){
  const q = E.q.toLowerCase();
  const P = [...E.prices.entries()].map(([id,d])=>Object.assign({id, st:E.stats(d)}, d))
    .filter(d=>(E.showHidden || !d.hide) && (!q || (d.desc+' '+d.pn+' '+(d.obs||[]).map(o=>o.s+' '+o.js).join(' ')).toLowerCase().includes(q)))
    .sort((x,y)=>String((y.st.last||{}).t||'').localeCompare(String((x.st.last||{}).t||'')) || String(x.desc).localeCompare(String(y.desc)));
  const shown = P.slice(0, 400);
  const rows = shown.map(d=>{ const s = d.st, l = s.last || {};
    const chg = s.chg==null ? '' : `<span class="${s.chg>0?'up':s.chg<0?'dn':'muted'}">${s.chg>0?'▲':s.chg<0?'▼':''} ${Math.abs(Math.round(s.chg*1000)/10)}%</span>`;
    return `<tr class="rowb ${d.id===E.open?'on':''}" data-prow="${esc(d.id)}"><td>${esc(d.desc)}${d.pn?`<div class="pn">${esc(d.pn)}</div>`:''}${d.hide?' <span class="pmtag">Hidden</span>':''}</td>
      <td class="hidem">${esc(d.unit||l.u||'')}</td>
      <td class="num"><b>${money(s.price,2)}</b>${s.pinned?' <span class="pmtag prop" title="You pinned this price">Pinned</span>':''}</td>
      <td class="num hidem">${chg}</td><td class="hidem">${esc(l.s||'')}</td><td class="hidem">${l.t?fdate(l.t):'—'}</td>
      <td class="num hidem">${s.n>1?`${money(s.lo,2)} – ${money(s.hi,2)}`:''}</td><td class="num hidem">${s.n}</td></tr>`
      + (d.id===E.open ? `<tr><td colspan="8">${E.histHTML(d)}</td></tr>` : ''); }).join('');
  return `<div class="tools"><input type="search" id="estQ" placeholder="Search parts, part #, supplier or job" value="${esc(E.q)}">
      <label class="muted" style="font-size:13px"><input type="checkbox" id="estHid" ${E.showHidden?'checked':''}> Show hidden</label>
      <button class="btn estedit" id="estAddPrice">+ Add a price</button></div>
    <div class="pmcard" style="padding:0">
      ${P.length ? `<div class="tblwrap" style="border:0"><table class="et"><thead><tr><th>Part</th><th class="hidem">Unit</th><th class="num">Price</th><th class="num hidem">Change</th><th class="hidem">Supplier</th><th class="hidem">Date</th><th class="num hidem">Low – high</th><th class="num hidem">Quotes</th></tr></thead><tbody>${rows}</tbody></table></div>
        ${P.length>shown.length?`<div class="empty" style="padding:12px">Showing the newest 400 of ${P.length}. Search to find the rest.</div>`:''}`
      : `<div class="empty"><b>${E.loaded.p?(q?'Nothing matches':'The price book is empty'):'Loading…'}</b>${E.loaded.p&&!q?'Prices come in by themselves from every job\'s Material on Job list as quotes are filed. You can also add one with + Add a price.':''}</div>`}
    </div>`;
};
E.histHTML = function(d){
  const s = d.st;
  return `<div class="hist"><table><tbody>${s.o.map(o=>`<tr><td>${o.t?fdate(o.t):'—'}</td><td>${esc(o.s||'')}</td><td>${esc(o.d||'')}</td><td>${esc(o.js||'')}</td><td class="num">${money(o.p,2)}${o.u?' / '+esc(o.u):''}</td></tr>`).join('')}</tbody></table>
    <div class="acts estedit"><input type="number" step="any" min="0" id="estPin" placeholder="Pin a price" value="${s.pinned?d.pin:''}" style="width:130px;background:var(--field);border:1px solid var(--line2);border-radius:var(--rs);padding:6px 8px;color:var(--ink)">
      <button class="btn sm" id="estPinGo">${s.pinned?'Change pin':'Pin price'}</button>${s.pinned?'<button class="btn sm" id="estUnpin">Use latest quote</button>':''}
      <button class="btn sm" id="estHide">${d.hide?'Show in book':'Hide from book'}</button></div></div>`;
};

/* ---------- events ---------- */
E.saveAsm = async function(id, patch){
  if(!E.canEdit()) return;
  const a = E.asm.get(id); if(a) Object.assign(a, patch, {edited:true});
  try{ await E.col('assemblies').doc(id).set(Object.assign({}, patch, {edited:true}, E.stamp()), {merge:true}); }
  catch(e){ toast('Not saved: ' + e.message); }
  E._force = true; E.render();
};
E.savePrice = async function(id, patch){
  if(!E.canEdit()) return;
  const d = E.prices.get(id); if(d) Object.assign(d, patch);
  try{ await E.col('prices').doc(id).set(Object.assign({}, patch, E.stamp()), {merge:true}); }
  catch(e){ toast('Not saved: ' + e.message); }
  E._force = true; E.render();
};
E.wire = function(el){
  el.querySelectorAll('[data-etab]').forEach(b=>b.onclick=()=>{ E.tab = b.dataset.etab; E.q = ''; E._force = true; E.render(); try{ history.replaceState(null,'','#est/'+E.tab); }catch(_){} });
  const q = el.querySelector('#estQ'); if(q) q.oninput = ()=>{ E.q = q.value; clearTimeout(E._qt); E._qt = setTimeout(()=>{ E._force = true; E.render(); const n = $('#estQ'); if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 200); };
  const c = el.querySelector('#estCat'); if(c) c.onchange = ()=>{ E.cat = c.value; E._force = true; E.render(); };
  if(typeof EstFU!=='undefined') EstFU.wire(el);
  const hd = el.querySelector('#estHid'); if(hd) hd.onchange = ()=>{ E.showHidden = hd.checked; E._force = true; E.render(); };
  el.querySelectorAll('[data-asm]').forEach(b=>b.onclick=()=>{ E.sel = b.dataset.asm; E._force = true; E.render();
    if(innerWidth<=900){ const k = $('#estPage [data-acard]'); if(k) k.scrollIntoView({behavior:'smooth', block:'start'}); } });
  el.querySelectorAll('[data-prow]').forEach(r=>r.onclick=()=>{ E.open = E.open===r.dataset.prow ? null : r.dataset.prow; E._force = true; E.render(); });
  const card = el.querySelector('[data-acard]');
  if(card){ const id = card.dataset.acard, a = E.asm.get(id);
    card.querySelectorAll('[data-af]').forEach(f=>f.onchange=()=>{ const k = f.dataset.af; let v = f.value;
      if(k==='mh' || k==='mat') v = v==='' ? 0 : Math.max(0, +v);
      if(k==='name' && !v.trim()) { toast('An assembly needs a name'); E._force = true; return E.render(); }
      E.saveAsm(id, {[k]: v}); });
    card.querySelectorAll('[data-pq]').forEach(f=>f.onchange=()=>{ const parts = structuredClone(a.parts||[]); parts[+f.dataset.pq].qty = Math.max(0, +f.value||0); E.saveAsm(id, {parts}); });
    card.querySelectorAll('[data-pdel]').forEach(b=>b.onclick=()=>{ const parts = structuredClone(a.parts||[]); parts.splice(+b.dataset.pdel, 1); E.saveAsm(id, {parts}); });
    const ap = card.querySelector('#estAddPart'); if(ap) ap.onclick = ()=>E.pickPart(id);
    const dl = card.querySelector('#estDel'); if(dl) dl.onclick = async ()=>{
      if(!await askSure('Delete this assembly?', `"${a.name}" will be deleted for everyone who uses the Estimating page. Bids it was already added to keep their lines.`, 'Delete')) return;
      try{ await E.col('assemblies').doc(id).delete(); E.asm.delete(id); E.sel = null; E._force = true; E.render(); toast('Assembly deleted'); }catch(e){ toast('Not deleted: '+e.message); } };
    const dp = card.querySelector('#estDup'); if(dp) dp.onclick = ()=>E.newAsm(Object.assign(structuredClone(a), {name: a.name + ' (copy)'}));
  }
  const na = el.querySelector('#estNewAsm'); if(na) na.onclick = ()=>E.newAsm({name:'New assembly', cat: E.cat || 'Misc', unit:'EA', mh:1, cls:'Journeyman', mat:0, parts:[], notes:''});
  const pg = el.querySelector('#estPinGo'); if(pg) pg.onclick = ()=>{ const v = $('#estPin').value; if(v==='' || !(+v>=0)) return toast('Type a price to pin'); E.savePrice(E.open, {pin: +v}); };
  const up = el.querySelector('#estUnpin'); if(up) up.onclick = ()=>E.savePrice(E.open, {pin: null});
  const hb = el.querySelector('#estHide'); if(hb) hb.onclick = ()=>{ const d = E.prices.get(E.open); E.savePrice(E.open, {hide: !d.hide}); };
  const adp = el.querySelector('#estAddPrice'); if(adp) adp.onclick = ()=>E.addPrice();
};
E.newAsm = async function(a){
  if(!E.canEdit()) return;
  const id = E.rid(); delete a.starter; delete a.edited; delete a.by; delete a.at;
  E.asm.set(id, a); E.sel = id; E._force = true; E.render();
  try{ await E.col('assemblies').doc(id).set(Object.assign({}, a, E.stamp())); }catch(e){ toast('Not saved: '+e.message); }
  setTimeout(()=>{ const f = $('#estPage [data-af=name]'); if(f){ f.focus(); f.select(); } }, 40);
};
/* modal: pick a price book part to add to an assembly */
E.modal = function(html, width){
  $('#pickBox').innerHTML = html; $('#pickBox').parentElement.style.width = width || 'min(560px,94%)';
  $('#pick').classList.add('open');
  $('#pick').onclick = e=>{ if(e.target.id==='pick') $('#pick').classList.remove('open'); };
  const x = $('#emCancel'); if(x) x.onclick = ()=>$('#pick').classList.remove('open');
};
E.pickPart = function(asmId){
  const all = [...E.prices.entries()].filter(([,d])=>!d.hide).map(([id,d])=>({id, d, p:E.stats(d).price}));
  const draw = (q) => { q = (q||'').toLowerCase();
    return all.filter(x=>!q || (x.d.desc+' '+x.d.pn).toLowerCase().includes(q)).slice(0,80)
      .map(x=>`<button data-pp="${esc(x.id)}"><span>${esc(x.d.desc)}${x.d.pn?` <small>${esc(x.d.pn)}</small>`:''}</span><small>${money(x.p,2)}${x.d.unit?' / '+esc(x.d.unit):''}</small></button>`).join('') || '<div class="empty">No parts match.</div>'; };
  E.modal(`<h3>Add a part from the price book</h3>
    <input type="search" id="ppQ" placeholder="Search parts" style="width:100%;box-sizing:border-box;padding:8px 10px">
    <div class="estpick" id="ppList">${draw('')}</div>
    <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end"><label class="note">Qty per unit <input type="number" id="ppQty" value="1" step="any" min="0" style="width:70px"></label><button class="btn" id="emCancel">Cancel</button></div>`);
  const wire = () => $('#ppList').querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>{
    const a = E.asm.get(asmId), d = E.prices.get(b.dataset.pp), parts = structuredClone((a||{}).parts||[]);
    parts.push({id: b.dataset.pp, desc: d.desc, qty: Math.max(0, +$('#ppQty').value||1)});
    $('#pick').classList.remove('open'); E.saveAsm(asmId, {parts}); });
  $('#ppQ').oninput = ()=>{ $('#ppList').innerHTML = draw($('#ppQ').value); wire(); };
  wire(); setTimeout(()=>$('#ppQ').focus(), 30);
};
E.addPrice = function(){
  E.modal(`<h3>Add a price</h3><p class="note" style="margin:0 0 10px">For a price you got by phone or email. Quotes filed to jobs come in by themselves.</p>
    <div class="form2" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="f" style="grid-column:1/-1"><label>Description</label><input id="apDesc" placeholder='e.g. 4" no-hub coupling'></div>
      <div class="f"><label>Part # (optional)</label><input id="apPn"></div><div class="f"><label>Unit</label><input id="apUnit" placeholder="EA"></div>
      <div class="f"><label>Unit price</label><input id="apPrice" type="number" step="any" min="0"></div><div class="f"><label>Supplier</label><input id="apSup"></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" id="emCancel">Cancel</button><button class="btn primary" id="apGo">Add to price book</button></div>`);
  $('#pickBox').classList.add('est');
  $('#apGo').onclick = async ()=>{
    const desc = $('#apDesc').value.trim(), pn = $('#apPn').value.trim(), p = +$('#apPrice').value;
    if(!desc || !(p>0)) return toast('Type a description and a price');
    const part = normKey(pn) || normKey(desc), id = hid(part), cur = E.prices.get(id);
    const o = {p, u: $('#apUnit').value.trim(), s: $('#apSup').value.trim(), d:'Typed in', j:'', js:'', t: today()};
    const obs = ((cur||{}).obs||[]).concat([o]).sort(byDate).slice(0,60);
    try{ await E.col('prices').doc(id).set(Object.assign(cur ? {obs} : {part, pn, desc, unit:o.u, obs, pin:null, hide:false}, E.stamp()), {merge:true});
      $('#pick').classList.remove('open'); $('#pickBox').classList.remove('est'); E.open = id; E.q = ''; toast('Added to the price book'); }
    catch(e){ toast('Not saved: '+e.message); }
  };
  const cl = $('#emCancel'); cl.onclick = ()=>{ $('#pick').classList.remove('open'); $('#pickBox').classList.remove('est'); };
  setTimeout(()=>$('#apDesc').focus(), 30);
};

/* ---------- bid builder: Add assembly × qty ---------- */
E.addToBid = function(j){
  if(!E.canBid() || !j) return;
  const A = [...E.asm.entries()].map(([id,a])=>Object.assign({id}, a)).sort((x,y)=>CATS.indexOf(x.cat)-CATS.indexOf(y.cat) || x.name.localeCompare(y.name));
  let pick = null;
  const draw = q => { q = (q||'').toLowerCase();
    return A.filter(a=>!q || (a.name+' '+a.cat).toLowerCase().includes(q)).map(a=>{ const u = E.unit(a);
      return `<button data-ap="${esc(a.id)}" class="${a.id===pick?'on':''}"><span>${esc(a.name)} <small>${esc(a.cat||'')}</small></span><small>${u.mh} MH + ${money(u.mat,2)} / ${esc(a.unit||'EA')}</small></button>`; }).join('') || '<div class="empty">No assemblies match.</div>'; };
  const sum = () => { const a = pick && E.asm.get(pick), n = +$('#abQty').value||0; if(!a) return 'Pick an assembly.';
    const u = E.unit(a), L = {cls:a.cls||'Journeyman', timeType:'Straight Time', hours:u.mh*n}, lc = laborLine(L, j).cost;
    return `Adds <b>${Math.round(u.mh*n*100)/100} MH</b> ${esc(a.cls||'Journeyman')} to Labor Estimate (${money(lc,2)} at this job's rates) and <b>${money(u.mat*n,2)}</b> material to Supplier Quotes.`; };
  E.modal(`<h3>Add an assembly to this bid</h3>
    <input type="search" id="abQ" placeholder="Search assemblies" style="width:100%;box-sizing:border-box;padding:8px 10px">
    <div class="estpick" id="abList">${draw('')}</div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label class="note">How many <input type="number" id="abQty" value="1" step="any" min="0" style="width:80px"></label><span class="note" id="abSum">Pick an assembly.</span></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" id="emCancel">Cancel</button><button class="btn primary" id="abGo" disabled>Add to bid</button></div>`, 'min(620px,94%)');
  const wire = () => $('#abList').querySelectorAll('[data-ap]').forEach(b=>b.onclick=()=>{ pick = b.dataset.ap; $('#abList').innerHTML = draw($('#abQ').value); wire(); $('#abSum').innerHTML = sum(); $('#abGo').disabled = false; });
  $('#abQ').oninput = ()=>{ $('#abList').innerHTML = draw($('#abQ').value); wire(); };
  $('#abQty').oninput = ()=>{ $('#abSum').innerHTML = sum(); };
  wire(); setTimeout(()=>$('#abQ').focus(), 30);
  $('#abGo').onclick = ()=>{
    const a = E.asm.get(pick), n = +$('#abQty').value||0; if(!a || !(n>0)) return toast('Pick an assembly and how many');
    const u = E.unit(a), tag = `${a.name} × ${n} ${a.unit||'EA'}`;
    if(u.mh>0) j.estLabor.push({cls:a.cls||'Journeyman', timeType:'Straight Time', hours: Math.round(u.mh*n*100)/100, notes:'Assembly: '+tag});
    if(u.mat>0) j.quotes.push({supplier:'Assembly (price book)', quote:'', desc:tag, cat:'Pipe, Valves, Fittings', date: today(), amount: Math.round(u.mat*n*100)/100, use:'Yes'});
    $('#pick').classList.remove('open'); changed(); toast('Added ' + tag);
  };
};
E.decorateDrawer = function(){
  if(!E.canBid() || typeof openId==='undefined' || !openId) return;
  const row = document.querySelector('#drawer .bbtns'); if(!row || row.querySelector('#estAddBtn')) return;
  const b = document.createElement('button'); b.className = 'btn'; b.id = 'estAddBtn'; b.type = 'button'; b.textContent = '🧩 Add assembly';
  b.title = 'Add an assembly from the Estimating page (labor hours + material)';
  b.onclick = ()=>E.addToBid(Store.get(openId));
  row.insertBefore(b, row.children[1] || null);
};
return E;
})();

/* hook the page into the app */
(function(){
  const main = document.querySelector('main');
  if(main && !document.getElementById('estPage')){ const s = document.createElement('section'); s.id = 'estPage'; s.setAttribute('aria-label','Estimating'); main.appendChild(s); }
  const pm = document.getElementById('btnPM');
  if(pm && !document.getElementById('btnEst')){ const b = document.createElement('button'); b.className = 'btn'; b.id = 'btnEst'; b.hidden = true; b.type = 'button';
    b.title = 'Assemblies and the price book (estimators only)'; b.textContent = '🧮 Estimating'; pm.after(b); b.onclick = ()=>Est.show(); }
  const tab = document.querySelector('#iostab [data-t=pm]');
  if(tab && !document.querySelector('#iostab [data-t=est]')){ const t = document.createElement('button'); t.dataset.t = 'est'; t.hidden = true; t.innerHTML = '<i>🧮</i>Estimate'; tab.after(t); t.onclick = ()=>Est.show(); }
  const _render = render;
  render = function(){ const r = _render.apply(this, arguments); try{ Est.start(); Est.render(); }catch(e){ console.warn('estimating:', e); } return r; };
  const _rd = renderDrawer;
  renderDrawer = function(){ const r = _rd.apply(this, arguments); try{ Est.decorateDrawer(); }catch(_){} return r; };
  if(window.PM){ const _show = PM.show.bind(PM); PM.show = function(){ Est.hide(); return _show.apply(PM, arguments); }; }
  const jb = document.getElementById('btnJobs'); if(jb){ const was = jb.onclick; jb.onclick = function(){ Est.hide(); if(was) return was.apply(this, arguments); }; }
  document.querySelectorAll('#iostab button').forEach(b=>{ const t = b.dataset.t; if(t==='est') return; const was = b.onclick;
    b.onclick = function(){ if(t==='jobs' || t==='pm') Est.hide(); if(was) return was.apply(this, arguments); }; });
  // new job lines or quotes filed while the page is open: add their prices
  let t = null; const _save = Store.save.bind(Store);
  Store.save = function(){ const r = _save.apply(Store, arguments); clearTimeout(t); t = setTimeout(()=>Est.syncBook(), 4000); return r; };
  document.addEventListener('focusout', ()=>setTimeout(()=>{ if(Est._pending && !($('#estPage').contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))){ Est._force = true; Est.render(); } }, 0));
})();
