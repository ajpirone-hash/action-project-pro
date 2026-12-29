/* ---------------- Make a job a change order of another ---------------- */
function pickParent(j){
  const cands = topJobs().filter(x=>x.id!==j.id).sort((a,b)=>(b.sv||'').localeCompare(a.sv||'')||a.name.localeCompare(b.name));
  $('#pickBox').innerHTML = `<h3>Add as a change order</h3>
    <p class="note" style="margin:0 0 12px">${esc(j.name)} will become a change order on the job you pick. It keeps its own bid, and its bid total (${money(j.bidTotal)}) is added to that job's change order total.</p>
    <div class="f"><label>Search</label><input id="pkQ" placeholder="Job name or SV #"></div>
    <div class="pklist" id="pkList"></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" id="pkCancel">Cancel</button><button class="btn primary" id="pkOk" disabled>Add as change order</button></div>`;
  let chosen = null;
  const draw = ()=>{ const q=$('#pkQ').value.trim().toLowerCase();
    $('#pkList').innerHTML = cands.filter(x=>(x.name+' '+x.sv+' '+jnum(x)).toLowerCase().includes(q)).map(x=>`<button class="pkitem ${chosen===x.id?'on':''}" data-pk="${esc(x.id)}"><span class="dot" style="background:${sColor(x.bidStatus)}"></span><b>${esc(x.name)}</b><span class="note">${esc(x.sv)||'No SV #'} · ${esc(x.bidStatus)}${childrenOf(x.id).length?` · ${childrenOf(x.id).length} CO`:''}</span></button>`).join('') || '<div class="note">No matching jobs.</div>';
    $('#pkList').querySelectorAll('[data-pk]').forEach(b=>b.onclick=()=>{ chosen=b.dataset.pk; $('#pkOk').disabled=false; draw(); });
  };
  $('#pick').classList.add('open'); draw(); $('#pkQ').oninput = draw; setTimeout(()=>$('#pkQ').focus(),30);
  $('#pkCancel').onclick = ()=>$('#pick').classList.remove('open');
  $('#pick').onclick = e=>{ if(e.target.id==='pick') $('#pick').classList.remove('open'); };
  $('#pkOk').onclick = ()=>{ const P = Store.get(chosen); j.coAt = coStamp(P.id); j.parentId = P.id; $('#pick').classList.remove('open'); changed(); toast(`Added as a change order to ${P.name}`); };
}

/* ---------------- New bid ---------------- */
$('#btnNew').onclick = ()=>{
  $('#newCOBox').innerHTML = '';
  $('#newBox').innerHTML = `<h3>New bid</h3>
    <div class="form">
      <div class="f"><label>Job name</label><input id="nName" placeholder="e.g. VA HOSPITAL RESTROOMS"></div>
      <div class="f"><label>SV number</label><input id="nSv" placeholder="SV26-____"></div>
      <div class="f"><label>Job location</label><input id="nLoc" placeholder="City, State"></div>
      <div class="f"><label>Priority</label><select id="nPri">${opts(['Low','Normal','High'],'Normal')}</select></div>
    </div>
    <details class="svreq" id="svReq"><summary>✉ Need an SV #? Email a request</summary>
      <div class="form">
        <div class="f"><label>Send to (name)</label><input id="svTo" placeholder="e.g. Sarah"></div>
        <div class="f"><label>Their email (optional)</label><input id="svToEmail" type="email" placeholder="name@actioncontractors.com"></div>
        <div class="f wide"><label>Short description of the job</label><textarea id="svDesc" rows="2" placeholder="e.g. Replace restroom fixtures and add 2 floor drains"></textarea></div>
        <div class="f wide"><label>Your name</label><input id="svFrom" placeholder="Your name"></div>
      </div>
      <div class="svprev" id="svPrev"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn" id="svCopy">Copy email</button><button class="btn primary" id="svMail">Open in Outlook</button></div>
    </details>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">
      <button class="btn" id="nCancel">Cancel</button><button class="btn primary" id="nCreate">Create bid</button></div>`;
  $('#newBox h3').insertAdjacentHTML('afterend', `<div class="note" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px"><span>Already have a recap for this job?</span><button class="btn sm" id="nFromRecap">📥 Start from a recap (.xlsx)</button></div>`);
  $('#newBid').classList.add('open'); setTimeout(()=>{ if($('#nName')) $('#nName').focus(); },50);
  $('#nFromRecap').onclick = ()=>{ $('#newBid').classList.remove('open'); importRecap(null); };
  svRequestWire('newBox');
  $('#nCancel').onclick = ()=>$('#newBid').classList.remove('open');
  $('#nCreate').onclick = ()=>{
    const name = $('#nName').value.trim();
    if(!name){ toast('Enter a job name'); return; }
    const j = normalizeJob({id:'job-'+Date.now(), sv:$('#nSv').value.trim(), name, priority:$('#nPri').value, estStatus:'In Progress', startDate:today(), bidStatus:'Estimating', federal: false,
      recapLocation:($('#nLoc').value||'').trim(), recapDesc:($('#svDesc').value||'').trim()});
    Store.jobs.unshift(j); Store.save();
    $('#newBid').classList.remove('open'); filter='Active'; bidTab='bq'; render(); openJob(j.id);
    if(window.DriveJobs) DriveJobs.newJob(j);                 // v1.18: its folder in Google Drive, when that is set up
  };
};
$('#newBid').onclick = e=>{ if(e.target.id==='newBid') $('#newBid').classList.remove('open'); };

/* ---------------- New change order (side menu, next to + New bid) ----------------
   Only awarded main jobs can get one. It becomes a linked change-order job
   (parentId) with its own bid builder, like the MLK water heater CO.          */
function newChangeOrder(preId){
  const done = j => !!folderJob(j).completedDate;
  const jobs = topJobs().filter(x=>x.bidStatus==='Awarded')
    .sort((a,b)=>(done(a)-done(b)) || String(b.awardDate||'').localeCompare(String(a.awardDate||'')) || a.name.localeCompare(b.name));
  let chosen = preId && jobs.find(x=>x.id===preId) ? preId : (jobs.length===1 ? jobs[0].id : null);
  const idLine = x => `${esc(jid(x))||'No SV #'}${jnum(x)&&x.sv?` · ${esc(x.sv)}`:''}`;
  const right = x => { const n = childrenOf(x.id).length;
    return `${n?`${n} CO${n>1?'s':''} · `:''}${money(totals(x).revised)}${done(x)?'<br>Completed':''}`; };
  $('#newCOBox').innerHTML = `<h3>New change order</h3>
    <div class="ncostep">1 · Awarded job</div>
    <div id="ncoJob"></div>
    <div class="ncostep">2 · Change order</div>
    <div class="form">
      <div class="f wide"><label>Change order name</label><input id="ncoName" placeholder="e.g. ADD 2 FLOOR DRAINS"></div>
      <div class="f"><label>SV number</label><div class="svrow"><input id="ncoSv" placeholder="SV26-____"><button type="button" class="btn sm svask" id="ncoSvAsk" aria-controls="svReq">✉ Email for SV #</button></div></div>
      <div class="f"><label>Priority</label><select id="ncoPri">${opts(['Low','Normal','High'],'Normal')}</select></div>
      <div class="f wide"><label>Short description</label><textarea id="ncoDesc" rows="2" placeholder="What changed and why"></textarea></div>
    </div>
    <details class="svreq" id="svReq"><summary>✉ Need an SV # for this change order? Email a request</summary>
      <div class="form">
        <div class="f"><label>Send to (name)</label><input id="svTo" placeholder="e.g. Sarah"></div>
        <div class="f"><label>Their email (optional)</label><input id="svToEmail" type="email" placeholder="name@actioncontractors.com"></div>
        <div class="f wide"><label>Your name</label><input id="svFrom" placeholder="Your name"></div>
      </div>
      <div class="note" style="margin:0 0 6px">Uses the change order name and short description above.</div>
      <div class="svprev" id="svPrev"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn" id="svCopy">Copy email</button><button class="btn primary" id="svMail">Open in Outlook</button></div>
    </details>
    <div class="ncofoot"><button class="btn" id="ncoCancel">Cancel</button><button class="btn primary" id="ncoCreate">Create change order</button></div>`;
  $('#newBox').innerHTML = '';
  const drawJob = ()=>{
    ncoParent = chosen;
    const P = chosen && Store.get(chosen);
    if(P){
      $('#ncoJob').innerHTML = `<div class="ncopicked"><span class="dot" style="background:${sColor(P.bidStatus)}"></span><div class="pkmain"><b>${esc(P.name)}</b><span class="note">${idLine(P)} · Revised ${money(totals(P).revised)}${childrenOf(P.id).length?` · this will be CO ${childrenOf(P.id).length+1}`:' · this will be CO 1'}</span></div>${jobs.length>1?'<button class="btn sm" id="ncoChange">Change</button>':''}</div>`;
      if($('#ncoChange')) $('#ncoChange').onclick = ()=>{ chosen=null; drawJob(); setTimeout(()=>$('#ncoQ')&&$('#ncoQ').focus(),30); };
      return;
    }
    if(!jobs.length){ $('#ncoJob').innerHTML = `<div class="ncoempty">No awarded jobs yet. Mark a bid <b>Awarded</b> first, then you can add change orders to it.</div>`; return; }
    $('#ncoJob').innerHTML = `<div class="f"><input id="ncoQ" placeholder="Search job name, job # or SV #" autocomplete="off" aria-label="Search awarded jobs"></div><div class="pklist" id="ncoList"></div>`;
    const list = ()=>{ const q = $('#ncoQ').value.trim().toLowerCase();
      const hits = jobs.filter(x=>(x.name+' '+x.sv+' '+jnum(x)).toLowerCase().includes(q));
      $('#ncoList').innerHTML = hits.map(x=>`<button class="pkitem" data-nco="${esc(x.id)}"><span class="dot" style="background:${sColor(x.bidStatus)}"></span><span class="pkmain"><b>${esc(x.name)}</b><span class="pkid">${idLine(x)}</span></span><span class="pkr">${right(x)}</span></button>`).join('') || '<div class="note">No awarded job matches.</div>';
      $('#ncoList').querySelectorAll('[data-nco]').forEach(b=>b.onclick=()=>{ chosen=b.dataset.nco; drawJob(); $('#ncoName').focus(); });
    };
    $('#ncoQ').oninput = list; list();
  };
  drawJob(); svRequestWire('newCOBox');
  $('#ncoSvAsk').onclick = ()=>{ const d = $('#svReq'); d.open = !d.open; if(d.open){ d.scrollIntoView({block:'nearest', behavior:'smooth'}); setTimeout(()=>$('#svTo').focus({preventScroll:true}),250); } };
  $('#newCO').classList.add('open');
  setTimeout(()=>{ const f = chosen ? $('#ncoName') : $('#ncoQ'); if(f) f.focus(); },50);
  $('#ncoCancel').onclick = ()=>$('#newCO').classList.remove('open');
  $('#ncoCreate').onclick = ()=>{
    const P = chosen && Store.get(chosen), name = $('#ncoName').value.trim();
    if(!P){ toast('Pick the awarded job this change order is for'); return; }
    if(!name){ toast('Enter a change order name'); return $('#ncoName').focus(); }
    const j = normalizeJob({id:'job-'+Date.now(), sv:$('#ncoSv').value.trim(), name, priority:$('#ncoPri').value, estStatus:'In Progress', startDate:today(), bidStatus:'Estimating',
      federal: !!P.federal, parentId: P.id, coAt: coStamp(P.id), recapLocation: P.recapLocation||'', recapDesc:($('#ncoDesc').value||'').trim()});
    Store.jobs.unshift(j); Store.save();
    $('#newCO').classList.remove('open'); bidTab='bq'; render(); openJob(j.id);
    toast(`Change order ${childrenOf(P.id).length} added to ${P.name}`);
  };
}
$('#btnNewCO').onclick = ()=>{ const o = Store.get(openId); newChangeOrder(o ? folderJob(o).id : null); };
$('#newCO').onclick = e=>{ if(e.target.id==='newCO') $('#newCO').classList.remove('open'); };

/* "Need an SV #?" in the New bid box: a simple request email built from what's typed in. */
function svRequestEmail(){
  const v = id => ($('#'+id) ? $('#'+id).value.trim() : '');
  // same tool in the New change order box: it names the awarded job the CO goes on
  const co = !!$('#ncoName'), P = co && ncoParent ? Store.get(ncoParent) : null;
  const job = v(co ? 'ncoName' : 'nName') || (co ? '(change order name)' : '(job name)');
  const desc = v(co ? 'ncoDesc' : 'svDesc') || '(short description)';
  const lines = co
    ? `Main job: ${P ? P.name + ' (' + [jnum(P) ? 'Job ' + jnum(P) : '', P.sv].filter(Boolean).join(' / ') + ')' : '(pick the awarded job)'}\nChange order: ${job}\nDescription: ${desc}`
    : `Job name: ${job}\nDescription: ${desc}`;
  const subject = co ? `SV # request: change order ${job}${P ? ' on ' + (jnum(P) || P.name) : ''}` : `SV # request: ${job}`;
  const body = `Hi ${v('svTo') || '(name)'},\n\nCould you please set up an SV number for ${co ? 'a change order' : 'a new bid'}?\n\n${lines}\n\nPlease reply with the SV number when it's ready.\n\nThanks,\n${v('svFrom') || '(your name)'}`;
  return {subject, body, to: v('svToEmail')};
}
let ncoParent = null;
function svRequestWire(boxId){
  const box = $('#'+(boxId||'newBox'));
  const keep = (id, key)=>{ const el=$('#'+id); try{ el.value = localStorage.getItem(key)||''; }catch(_){} el.addEventListener('input', ()=>{ try{ localStorage.setItem(key, el.value.trim()); }catch(_){} }); };
  const list = Contacts.sorted().filter(x=>x.email);
  box.querySelector('#svReq .form').insertAdjacentHTML('afterbegin', list.length
    ? `<div class="f wide"><label>Send to</label><select id="svPick"><option value="">Choose a contact…</option>${list.map((x,i)=>`<option value="${i}">${esc(x.name)}${x.role?' ('+esc(x.role)+')':''} · ${esc(x.email)}</option>`).join('')}<option value="other">Someone else (type below)</option></select></div>`
    : `<div class="f wide note" style="margin:0">Tip: save the people you ask for SV numbers under <b>Contacts</b> in Settings and pick them here.</div>`);
  keep('svFrom', 'apInviteFrom'); keep('svTo', 'apSvTo'); keep('svToEmail', 'apSvToEmail');
  if($('#svPick')){
    const cur = list.findIndex(x=>x.email.toLowerCase()===$('#svToEmail').value.trim().toLowerCase());
    $('#svPick').value = cur>=0 ? String(cur) : '';
    $('#svPick').onchange = ()=>{ const x = list[+$('#svPick').value];
      if(x){ $('#svTo').value = x.name.split(/\s+/)[0]; $('#svToEmail').value = x.email; }
      else if($('#svPick').value==='other'){ $('#svTo').value=''; $('#svToEmail').value=''; $('#svTo').focus(); }
      ['svTo','svToEmail'].forEach(id=>$('#'+id).dispatchEvent(new Event('input',{bubbles:true}))); };
  }
  const show = ()=>{ const m = svRequestEmail(); $('#svPrev').textContent = 'Subject: ' + m.subject + '\n\n' + m.body; };
  box.addEventListener('input', show); box.addEventListener('change', show); box.addEventListener('click', ()=>setTimeout(show,0)); show();
  $('#svMail').onclick = ()=>{
    if(!$('#svTo').value.trim()) { toast('Type who the request is going to'); return $('#svTo').focus(); }
    const m = svRequestEmail(); location.href = `mailto:${encodeURIComponent(m.to).replace(/%40/g,'@')}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
  };
  $('#svCopy').onclick = async ()=>{
    const m = svRequestEmail(), t = 'Subject: ' + m.subject + '\n\n' + m.body;
    try{ await navigator.clipboard.writeText(t); }catch(_){ const r=document.createRange(); r.selectNodeContents($('#svPrev')); const s=getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); }
    toast('Copied. Paste it into a new email.');
  };
}

/* ---------------- Contacts (v0.53) ----------------
   Store.settings.contacts = [{id, name, company, role, email, phone, empId}], kept in Settings.
   v0.98: empId (employee ID) + Import list (paste or .csv, read by Contacts.parse).
   Starts from the older SV # request list (settings.svContacts) until the first edit.
   Name boxes elsewhere get a type-ahead (<datalist id="ctList">) plus a "Contacts" pick
   button; picking someone fills the email / phone boxes next to it. */
const Contacts = {
  q: '', edit: null, imp: null,
  all(){ const s = Store.settings;
    if(Array.isArray(s.contacts)) return s.contacts;
    return (s.svContacts||[]).map((x,i)=>({id:'sv'+i, name:x.name||'', company:'', role:'SV # requests', email:x.email||'', phone:''})); },
  own(){ const s = Store.settings; if(!Array.isArray(s.contacts)) s.contacts = this.all().map(x=>Object.assign({}, x, {id:this.newId()})); return s.contacts; },
  newId(){ return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); },
  sorted(list){ return (list||this.all()).slice().sort((a,b)=>(a.name||'').localeCompare(b.name||'', undefined, {sensitivity:'base'})); },
  find(name){ const n = String(name||'').trim().toLowerCase(); return n ? this.all().find(x=>(x.name||'').trim().toLowerCase()===n) || null : null; },
  sub(x){ return [x.role, x.company, x.empId ? 'ID ' + x.empId : ''].filter(Boolean).join(' · '); },
  initials(x){ const w = String(x.name||'?').trim().split(/\s+/); return ((w[0]||'?')[0] + (w.length>1 ? w[w.length-1][0] : '')).toUpperCase(); },
  text(x){ return [x.name, x.company, x.role, x.empId, x.email, x.phone, String(x.phone||'').replace(/\D/g,'')].join(' ').toLowerCase(); },
  match(x, q){ q = String(q||'').trim().toLowerCase(); return !q || q.split(/\s+/).every(w=>this.text(x).includes(w)); },
  phone(v){ v = String(v||'').trim(); const d = v.replace(/\D/g,''), t = d.length===11 && d[0]==='1' ? d.slice(1) : d;
    return t.length===10 && /^[\d\s().+-]+$/.test(v) ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : v; },
  /* v0.98 Import list: one person per line, in any column order (pasted from an email, Excel or a .csv).
     The email, phone and employee ID are picked out by their shape; what is left of the first column is the name.
     Lines with nothing but a name (titles, column headings) are skipped. */
  parse(txt){
    const out = [], skipped = [];
    String(txt||'').split(/\r?\n/).forEach(raw=>{
      let line = raw.replace(/[—–]/g, ' ').replace(/"/g, '').trim(); if(!line) return;
      let email = '', phone = '', empId = '';
      line = line.replace(/[^\s,;<>()]+@[^\s,;<>()]+\.[A-Za-z]{2,}/, m=>{ email = m; return '\t'; });
      line = line.replace(/(?<![A-Za-z0-9])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/, m=>{ phone = this.phone(m.replace(/^\+?1[\s.-]?(?=\(?\d{3})/, '')); return '\t'; });
      const cells = line.split(/\t|,|;|\s{2,}/).map(c=>c.trim()).filter(Boolean);
      const isId = t=>/^(?:[A-Za-z]{1,2}-?\d{3,8}|\d{3,8})$/.test(t);
      let name = '';
      cells.forEach(c=>{
        if(!empId && isId(c)){ empId = c.toUpperCase(); return; }
        if(name) return;
        const w = c.split(/\s+/), i = w.findIndex(isId);
        if(i > 0 && !empId){ empId = w[i].toUpperCase(); w.splice(i, 1); }
        name = w.join(' ');
      });
      if(!name || !/[A-Za-z]/.test(name) || !(email || phone || empId)){ skipped.push(raw.trim()); return; }
      out.push({name, empId, phone, email});
    });
    return {rows: out, skipped};
  },
  /* the shared type-ahead list */
  datalist(){ let dl = document.getElementById('ctList');
    if(!dl){ dl = document.createElement('datalist'); dl.id = 'ctList'; document.body.appendChild(dl); }
    dl.innerHTML = this.sorted().map(x=>`<option value="${esc(x.name)}">${esc([this.sub(x), x.phone||x.email].filter(Boolean).join(' · '))}</option>`).join(''); },
  /* fill: {email: inputEl, phone: inputEl}. Adds the type-ahead and a "Contacts" pick button on the box's label. */
  bind(nameEl, fill){
    if(!nameEl || nameEl.dataset.ct) return; nameEl.dataset.ct = '1';
    this.datalist(); nameEl.setAttribute('list','ctList'); nameEl.setAttribute('autocomplete','off');
    const put = x=>{ const set = (el, v)=>{ if(!el || el.value===v) return; el.value = v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); };
      set(nameEl, x.name); Object.entries(fill||{}).forEach(([k, el])=>{ if(x[k]) set(el, x[k]); }); };
    nameEl.addEventListener('input', ()=>{ const x = this.find(nameEl.value); if(x) put(x); });
    const lab = nameEl.closest('.f') && nameEl.closest('.f').querySelector('label');
    if(lab && !lab.querySelector('.ctbtn')){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ctbtn'; b.textContent = 'Contacts';
      b.title = 'Pick from your contact list'; b.onclick = e=>{ e.preventDefault(); e.stopPropagation(); this.pick(x=>{ put(x); nameEl.focus(); }, Object.keys(fill||{})); };
      lab.appendChild(b);
    }
  },
  row(x, i, pick){
    const links = pick ? [x.phone, x.email].filter(Boolean).map(v=>`<span>${esc(v)}</span>`).join('')
      : (x.phone ? `<a href="tel:${esc(String(x.phone).replace(/[^\d+]/g,''))}">${esc(x.phone)}</a>` : '') + (x.email ? `<a href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : '');
    return `<div class="cti" ${pick?`role="button" tabindex="0" data-ctp="${i}"`:''} data-ctrow="${esc(x.id)}">
      <span class="ctav" aria-hidden="true">${esc(this.initials(x))}</span>
      <div class="ctmain"><b>${esc(x.name)}</b>${this.sub(x)?`<div class="ctsub">${esc(this.sub(x))}</div>`:''}${links?`<div class="ctlinks">${links}</div>`:''}</div>
      ${pick ? '' : `<div class="ctacts ctedit"><button class="btn ghost sm" data-ctedit="${esc(x.id)}">Edit</button><button class="btn ghost sm" data-ctdel="${esc(x.id)}">Remove</button></div>`}
    </div>`;
  },
  /* the picker window; need = which boxes it fills, contacts missing all of them go last */
  pick(cb, need){
    const draw = ()=>{
      const q = ($('#ctPq')||{}).value || '';
      const list = this.sorted().filter(x=>this.match(x, q));
      const has = x=>!need || !need.length || need.some(k=>x[k]);
      const L = [...list.filter(has), ...list.filter(x=>!has(x))];
      $('#ctPl').innerHTML = L.length ? L.map((x,i)=>this.row(x, i, true)).join('')
        : `<div class="ctempty">${this.all().length ? 'Nobody matches that.' : 'No contacts yet. Add them in <b>Settings</b> under Contacts.'}</div>`;
      $('#ctPl').querySelectorAll('[data-ctp]').forEach(el=>{ const go = ()=>{ $('#ctPick').classList.remove('open'); cb(L[+el.dataset.ctp]); };
        el.onclick = go; el.onkeydown = e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); go(); } }; });
    };
    $('#ctPickBox').innerHTML = `<div class="cthead"><h3 style="margin:0">Pick a contact</h3><button class="btn ghost sm" id="ctPx" aria-label="Close">✕</button></div>
      <input class="ctsearch" id="ctPq" type="search" placeholder="Search name, company, phone or email" autocomplete="off">
      <div class="ctl" id="ctPl"></div>`;
    $('#ctPick').classList.add('open'); draw();
    $('#ctPq').oninput = draw; $('#ctPx').onclick = ()=>$('#ctPick').classList.remove('open');
    $('#ctPick').onclick = e=>{ if(e.target.id==='ctPick') $('#ctPick').classList.remove('open'); };
    if(matchMedia('(pointer:fine)').matches) setTimeout(()=>$('#ctPq').focus(), 30);
  },
  /* Settings section */
  section(){
    const all = this.sorted(), L = all.filter(x=>this.match(x, this.q)), e = this.edit;
    const ef = e ? (e==='new' ? {} : this.all().find(x=>x.id===e) || {}) : null;
    const inp = (k, label, type='text', ph='')=>`<div class="f"><label for="ctf_${k}">${label}</label><input id="ctf_${k}" type="${type}" value="${esc(ef[k]||'')}" placeholder="${esc(ph)}" autocomplete="off"${type==='tel'?' inputmode="tel"':''}></div>`;
    return `<div class="cthead"><h4>Contacts</h4><span class="ctn">${all.length||''}</span>${e || this.imp ? '' : '<span class="cthbtns ctedit"><button class="btn ghost sm" id="ctImp">Import list</button><button class="btn sm" id="ctNew">+ New contact</button></span>'}</div>
      <div class="note">People you email or call for jobs: office staff for SV numbers, crews, the warehouse, onsite contacts. They show up in the Send to list in New bid and New change order, and behind the <b>Contacts</b> button in the Tools tab and Warehouse forms.</div>
      ${ef ? `<div class="ctform ctedit" id="ctForm"><div class="form">
          ${inp('name','Name','text','First and last name')}${inp('company','Company','text','e.g. Action, GC, supplier')}
          ${inp('role','Role','text','e.g. Foreman, Warehouse, PM')}${inp('empId','Employee ID','text','Action crew only')}${inp('phone','Phone','tel','(555) 555-5555')}
          <div class="f" style="grid-column:1/-1"><label for="ctf_email">Email</label><input id="ctf_email" type="email" value="${esc(ef.email||'')}" placeholder="name@actioncontractors.com" autocomplete="off"></div>
        </div><div class="ctfoot"><button class="btn" id="ctCancel">Cancel</button><button class="btn primary" id="ctSave">${e==='new'?'Add contact':'Save'}</button></div></div>` : ''}
      ${this.imp ? this.impForm() : ''}
      ${all.length > 5 ? `<input class="ctsearch" id="ctQ" type="search" value="${esc(this.q)}" placeholder="Search name, company, phone or email" autocomplete="off">` : ''}
      ${all.length ? `<div class="ctl" id="ctl">${L.map(x=>this.row(x)).join('') || '<div class="ctempty">Nobody matches that.</div>'}</div>`
        : (ef || this.imp ? '' : '<div class="ctempty">No contacts yet. Add the people you email and call most.</div>')}`;
  },
  impForm(){
    const m = this.imp, P = this.parse(m.text), have = new Set(this.all().map(c=>(c.name||'').trim().toLowerCase())), seen = new Set();
    const rows = P.rows.map(r=>{ const k = r.name.toLowerCase(), dup = have.has(k) || seen.has(k); seen.add(k); return Object.assign({dup}, r); });
    const fresh = rows.filter(r=>!r.dup).length, dups = rows.length - fresh;
    m.rows = rows;
    return `<div class="ctform ctedit" id="ctImpForm">
      <div class="f wide"><label for="ctImpT">Paste the list, one person per line</label>
        <textarea id="ctImpT" rows="6" placeholder="Name, employee ID, phone, email. Any order. Paste it straight from an email or Excel." spellcheck="false">${esc(m.text)}</textarea></div>
      <div class="form">
        <div class="f"><label for="ctImpCo">Company for all of them</label><input id="ctImpCo" value="${esc(m.company)}" placeholder="e.g. Action" autocomplete="off"></div>
        <div class="f"><label for="ctImpRole">Role for all of them</label><input id="ctImpRole" value="${esc(m.role)}" placeholder="e.g. Tech, Apprentice" autocomplete="off"></div>
      </div>
      <div id="ctImpPrev">${this.impPrev()}</div>
      <div class="ctfoot"><label class="btn ghost sm ctfile">Open a .csv file<input type="file" id="ctImpFile" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden></label>
        <span style="flex:1"></span><button class="btn" id="ctImpCancel">Cancel</button><button class="btn primary" id="ctImpGo"${fresh ? '' : ' disabled'}>${fresh ? `Add ${fresh} contact${fresh===1?'':'s'}` : 'Add contacts'}</button></div></div>`;
  },
  impPrev(){
    const rows = (this.imp && this.imp.rows) || [], P = this.parse(this.imp.text);
    if(!this.imp.text.trim()) return '';
    const fresh = rows.filter(r=>!r.dup).length, dups = rows.length - fresh;
    const say = [`${fresh} to add`, dups ? `${dups} already in your contacts (left alone)` : '', P.skipped.length ? `${P.skipped.length} line${P.skipped.length===1?'':'s'} skipped (no phone, email or ID)` : ''].filter(Boolean).join(' · ');
    return `<div class="note" style="margin:8px 0 4px">${esc(say)}</div>
      ${rows.length ? `<div class="ctimpwrap"><table class="ctimp"><thead><tr><th>Name</th><th>ID</th><th>Phone</th><th>Email</th></tr></thead><tbody>
        ${rows.map(r=>`<tr class="${r.dup?'dup':''}"><td>${esc(r.name)}${r.dup?' <i>(already there)</i>':''}</td><td>${esc(r.empId)}</td><td>${esc(r.phone)}</td><td>${esc(r.email)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  },
  wire(again){
    const box = $('#settingsBox');
    if($('#ctNew')) $('#ctNew').onclick = ()=>{ this.edit = 'new'; again(); const n = $('#ctf_name'); if(n){ n.focus(); n.scrollIntoView({block:'nearest'}); } };
    if($('#ctImp')) $('#ctImp').onclick = ()=>{ this.imp = {text:'', company:'', role:''}; again(); const t = $('#ctImpT'); if(t){ t.focus(); t.scrollIntoView({block:'nearest'}); } };
    if($('#ctImpForm')){
      const m = this.imp, redo = ()=>{ const P = this.parse(m.text), have = new Set(this.all().map(c=>(c.name||'').trim().toLowerCase())), seen = new Set();
        m.rows = P.rows.map(r=>{ const k = r.name.toLowerCase(), dup = have.has(k) || seen.has(k); seen.add(k); return Object.assign({dup}, r); });
        const fresh = m.rows.filter(r=>!r.dup).length, go = $('#ctImpGo');
        $('#ctImpPrev').innerHTML = this.impPrev(); go.disabled = !fresh; go.textContent = fresh ? `Add ${fresh} contact${fresh===1?'':'s'}` : 'Add contacts'; };
      $('#ctImpT').oninput = e=>{ m.text = e.target.value; redo(); };
      $('#ctImpCo').oninput = e=>{ m.company = e.target.value; };
      $('#ctImpRole').oninput = e=>{ m.role = e.target.value; };
      $('#ctImpFile').onchange = e=>{ const f = e.target.files[0]; if(!f) return;
        const rd = new FileReader(); rd.onload = ()=>{ m.text = String(rd.result||''); $('#ctImpT').value = m.text; redo(); }; rd.readAsText(f); };
      $('#ctImpCancel').onclick = ()=>{ this.imp = null; again(); };
      $('#ctImpGo').onclick = ()=>{
        const add = (m.rows||[]).filter(r=>!r.dup); if(!add.length) return;
        const list = this.own(), co = m.company.trim(), role = m.role.trim();
        add.forEach(r=>list.push({id: this.newId(), name: r.name, company: co, role, email: r.email, phone: r.phone, empId: r.empId}));
        this.imp = null; Store.save(); this.datalist(); again(); toast(add.length + ' contact' + (add.length===1?'':'s') + ' added');
      };
    }
    if($('#ctQ')) $('#ctQ').oninput = e=>{ this.q = e.target.value;
      box.querySelectorAll('[data-ctrow]').forEach(r=>{ const x = this.all().find(c=>c.id===r.dataset.ctrow); r.hidden = !(x && this.match(x, this.q)); }); };
    box.querySelectorAll('[data-ctedit]').forEach(b=>b.onclick=()=>{ this.edit = b.dataset.ctedit; again(); const f = $('#ctForm'); if(f) f.scrollIntoView({block:'nearest'}); if($('#ctf_name')) $('#ctf_name').focus(); });
    box.querySelectorAll('[data-ctdel]').forEach(b=>b.onclick=async ()=>{
      const list = this.own(), x = list.find(c=>c.id===b.dataset.ctdel) || list[this.all().findIndex(c=>c.id===b.dataset.ctdel)];
      if(!x) return;
      if(!await askSure('Remove ' + x.name + '?', 'They come off your contact list. Nothing already filled in on jobs or forms changes.', 'Remove')) return;
      list.splice(list.indexOf(x), 1); Store.save(); again(); toast(x.name + ' removed'); });
    if($('#ctCancel')) $('#ctCancel').onclick = ()=>{ this.edit = null; again(); };
    if($('#ctForm')) $('#ctForm').onkeydown = e=>{ if(e.key==='Enter' && e.target.tagName==='INPUT'){ e.preventDefault(); $('#ctSave').click(); } };
    if($('#ctSave')) $('#ctSave').onclick = ()=>{
      const v = k=>$('#ctf_'+k).value.trim();
      const x = {name: v('name'), company: v('company'), role: v('role'), email: v('email'), phone: this.phone(v('phone')), empId: v('empId')};
      if(!x.name){ toast('Type their name'); return $('#ctf_name').focus(); }
      if(x.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)){ toast('That email doesn’t look right'); return $('#ctf_email').focus(); }
      const list = this.own(), idx = this.edit==='new' ? -1 : this.all().findIndex(c=>c.id===this.edit);
      const dup = list.find((c,i)=>i!==idx && c.name.trim().toLowerCase()===x.name.toLowerCase());
      if(dup){ toast(x.name + ' is already in your contacts'); return $('#ctf_name').focus(); }
      if(idx>=0) Object.assign(list[idx], x); else list.push(Object.assign({id: this.newId()}, x));
      this.edit = null; Store.save(); this.datalist(); again(); toast(idx>=0 ? 'Saved' : x.name + ' added');
    };
  }
};
