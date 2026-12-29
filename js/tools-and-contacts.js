/* ---------------- Tool requests: a gang box link for the crew (Cmod page) ----------------
   Each Awarded job can get a link to https://ajpirone-hash.github.io/Cmod/ with the job filled in.
   The crew checks off tools and taps Send: the list is emailed to the office (Cmod's own setting)
   and, through toollinks/{code}/lists, lands here in the job. The random code in the link is the key;
   crews don't sign in. The code is kept on the job as j.toolLink = {t, at, by}. */
const CMOD_URL = 'https://ajpirone-hash.github.io/Cmod/';
const ToolReq = {
  sel:null, forJob:null, form:{}, unsub:null, t:null, lists:[], loading:false, err:'', counts:{},
  avail(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready; },
  col(){ return Cloud.db.collection('toollinks'); },
  jobs(cur){
    const L = Store.jobs.filter(x=>x.bidStatus==='Awarded' && (x.id===cur || !folderJob(x).completedDate));
    return L.sort((a,b)=>(isChild(a)-isChild(b)) || (b.sv||'').localeCompare(a.sv||'') || a.name.localeCompare(b.name));
  },
  label(x){ return [jid(x), x.name].filter(Boolean).join(' ') + (isChild(x) ? ` (change order of ${jid(parentOf(x))||parentOf(x).name})` : ''); },
  target(j){
    if(this.forJob!==j.id){ this.forJob = j.id; this.sel = j.id; }
    const t = Store.get(this.sel); return t && t.bidStatus==='Awarded' ? t : j;
  },
  countFor(j){ const t = j.toolLink && j.toolLink.t; const n = t && this.counts[t]; return n ? n : ''; },
  addrOf(x){ return (x.recapLocation || folderJob(x).recapLocation || '').trim(); },
  url(x, f){
    const q = new URLSearchParams();
    if(x.toolLink && x.toolLink.t) q.set('t', x.toolLink.t);
    q.set('job', jid(x)); q.set('name', x.name||'');
    const addr = (f.addr!=null ? f.addr : this.addrOf(x)).trim(); if(addr) q.set('addr', addr);
    if((f.crew||'').trim()) q.set('by', f.crew.trim());
    if(f.need) q.set('need', f.need);
    return CMOD_URL + '?' + q.toString().replace(/\+/g,'%20');
  },
  fields(x){ const f = this.form[x.id] || (this.form[x.id] = {});
    if(f.addr==null) f.addr = this.addrOf(x);
    try{ if(f.to==null) f.to = localStorage.getItem('apToolTo')||''; if(f.from==null) f.from = localStorage.getItem('apInviteFrom')||''; }catch(_){ f.to = f.to||''; f.from = f.from||''; }
    return f; },
  /* Makes the job's code (once) and the toollinks doc the crew's list is written under. */
  async ensure(x){
    if(!this.avail()) return null;
    if(!Cloud.canEdit()) throw new Error('You have view-only access.');
    const cur = x.toolLink && x.toolLink.t;
    const t = cur || Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
    await this.col().doc(t).set({ws: CLOUD_CONFIG.workspace||'main', jobId: x.id, sv: x.sv||'', name: x.name||'', open: true,
      by: Cloud.email, at: firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    if(!cur){ x.toolLink = {t, at: new Date().toISOString(), by: Cloud.email}; changed(); }
    return t;
  },
  emailText(x, f, url){
    const crew = (f.crew||'').trim();
    return {
      subject: `Tool list needed: ${[jid(x), x.name].filter(Boolean).join(' ')}`,
      body: `Hi${crew?' '+crew.split(/\s+/)[0]:''},\n\nPlease send me the list of tools you need for ${[jid(x), x.name].filter(Boolean).join(' ')}${f.need?`, needed by ${fdate(f.need)}`:''}.\n\nOpen this link on your phone, tap the tools you need, then tap Send to warehouse:\n${url}\n\nThe job is already filled in. Your list comes straight back to me.\n\nThanks,\n${(f.from||'').trim()}`
    };
  },
  tab(j){
    const x = this.target(j), f = this.fields(x), on = this.avail();
    const opts = this.jobs(j.id).map(o=>`<option value="${esc(o.id)}" ${o.id===x.id?'selected':''}>${esc(this.label(o))}</option>`).join('');
    const linkNote = on ? (x.toolLink ? '' : `<div class="note" style="margin-top:6px">The link is made the first time you email or copy it. It stays the same for this job.</div>`)
      : `<div class="note" style="margin-top:6px">Lists come back by email only here. Use <a href="https://ajpirone-hash.github.io/action-project-pro/" target="_blank" rel="noopener">Action Project PRO online</a> so they also show up in the job.</div>`;
    return `<div id="trTab">
      <div class="note" style="margin-bottom:10px">Send the crew a link to the gang box list. They tap the tools they need and send it, and the list comes back to you${on?' and shows up below':''}.</div>
      <div class="tredit">
        <div class="form">
          <div class="f" style="grid-column:1/-1"><label>Job (awarded jobs only)</label><select id="trJob">${opts}</select></div>
          <div class="f"><label>Send to (name)</label><input id="trCrew" value="${esc(f.crew||'')}" placeholder="Example: Mike"></div>
          <div class="f"><label>Their email</label><input id="trTo" type="email" value="${esc(f.to||'')}" placeholder="name@company.com"></div>
          <div class="f"><label>Job address</label><input id="trAddr" value="${esc(f.addr||'')}" placeholder="Street, city"></div>
          <div class="f"><label>Tools needed by</label><input id="trNeed" type="date" value="${esc(f.need||'')}"></div>
          <div class="f"><label>Your name (signs the email)</label><input id="trFrom" value="${esc(f.from||'')}" placeholder="Your name"></div>
        </div>
        <div class="qbar"><button class="btn primary" id="trMail">✉ Email the link</button><button class="btn" id="trCopy">⧉ Copy link</button><button class="btn" id="trOpen">↗ Open it</button></div>
        <div class="trurl" id="trUrl">${esc(this.url(x, f))}</div>${linkNote}
      </div>
      ${on ? `<div class="trhead"><h5>Tool lists sent back for ${esc([jid(x), x.name].filter(Boolean).join(' '))}</h5></div><div id="trLists"></div>` : ''}
    </div>`;
  },
  watch(x){
    const t = x.toolLink && x.toolLink.t || null;
    if(this.t===t && (this.unsub || !t)) return;
    this.stop(); this.t = t; this.lists = []; this.err = '';
    if(!t || !this.avail()) return this.draw();
    this.loading = true;
    this.unsub = this.col().doc(t).collection('lists').orderBy('at','desc').limit(100).onSnapshot(snap=>{
      this.loading = false; this.err = '';
      const before = this.counts[t];
      this.lists = snap.docs.map(d=>Object.assign({id:d.id}, d.data({serverTimestamps:'estimate'})));
      this.counts[t] = this.lists.filter(l=>!l.done).length;
      this.draw();
      if(before!==this.counts[t]){ const n = $('#drawer [data-tab="tools"] .n'); if(n) n.textContent = this.counts[t] || ''; }
    }, e=>{ this.loading = false; this.err = e.code==='permission-denied' ? 'Tool lists are waiting on a one-time update to the Firestore rules.' : 'Tool lists unavailable: '+e.message; this.draw(); });
  },
  stop(){ if(this.unsub) this.unsub(); this.unsub = null; this.t = null; this.lists = []; },
  csv(l){
    const c = v=>{ v = String(v==null?'':v).replace(/\r?\n/g,' '); if(v && '=+-@'.includes(v[0])) v = "'"+v; return /[",]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; };
    const rows = [['Job #','Job Name','Job Address','Requested By','Date Needed','Send In','Category','Tool','Size / Length','Qty','Notes']];
    (l.lines||[]).forEach(i=>rows.push([l.jobNumber,l.jobName,l.jobAddress,l.requestedBy,l.dateNeeded?fdate(l.dateNeeded):'',l.container,i.category,i.tool,i.option,i.qty,i.note]));
    return '﻿' + rows.map(r=>r.map(c).join(',')).join('\r\n') + '\r\n';
  },
  /* the crew's list plus tools the office added (j.toolAdds[listId], v0.51) */
  adds(l, j){ return (((j||Store.get(this.jobFor)||{}).toolAdds||{})[l.id]) || []; },
  full(l, j){
    const A = this.adds(l, j); if(!A.length) return l;
    const lines = [...(l.lines||[]), ...A.map(a=>Object.assign({added:true}, a))];
    const text = `Gang box list (${lines.length} items)\n\n` + [l.jobNumber?`Job #: ${l.jobNumber}`:'', l.jobName?`Job: ${l.jobName}`:'', l.jobAddress?`Address: ${l.jobAddress}`:'', l.requestedBy?`Requested by: ${l.requestedBy}`:'', l.dateNeeded?`Needed: ${ToolForms.usd(l.dateNeeded)}`:'', l.container?`Send in: ${l.container}`:''].filter(Boolean).join('\n')
      + '\n\n' + lines.map(i=>`- ${i.qty} x ${i.tool}${i.option?', '+i.option:''}${i.note?' ('+i.note+')':''}${i.added?' [added by office]':''}`).join('\n') + '\n';
    return Object.assign({}, l, {lines, text});
  },
  draw(){
    const box = $('#trLists'); if(!box) return;
    if(this.err){ box.innerHTML = `<div class="note">${esc(this.err)}</div>`; return; }
    if(!this.t){ box.innerHTML = `<div class="note">No link sent for this job yet.</div>`; return; }
    if(this.loading){ box.innerHTML = `<div class="note">Loading…</div>`; return; }
    if(!this.lists.length){ box.innerHTML = `<div class="note">Nothing back yet. Lists the crew sends from the link show up here.</div>`; return; }
    box.innerHTML = this.lists.map(l0=>{
      const l = this.full(l0);
      const meta = [l.requestedBy ? '<b>'+esc(l.requestedBy)+'</b>' : '<b>Crew</b>', esc(JobChat.when(l.at)), l.dateNeeded ? 'needed '+esc(fdate(l.dateNeeded)) : '', l.container ? esc(l.container) : '', l.jobAddress ? esc(l.jobAddress) : '',
        l.done ? `<span class="pill done">✓ Pulled${l.doneBy?' by '+esc(Cloud.nameOf(l.doneBy)):''}</span>` : ''].filter(Boolean).join(' · ');
      const items = (l.lines||[]).map(i=>`<li><b>${esc(i.qty)} ×</b> ${esc(i.tool)}${i.option?', <b>'+esc(i.option)+'</b>':''}${i.note?` <span class="note">(${esc(i.note)})</span>`:''}${i.added?`<span class="tradd" title="Added by ${esc(Cloud.nameOf(i.by||''))}">added</span>`:''}</li>`).join('');
      return `<div class="tritem ${l.done?'done':''}"><div class="trmeta">${meta}</div><ul>${items || '<li>(no tools)</li>'}</ul>
        ${(()=>{ const fm = ((Store.get(this.jobFor)||{}).toolForms||{})[l.id]; return fm ? `<div class="trforms">📄 Warehouse forms made ${esc(fdate(String(fm.at).slice(0,10)))}${fm.by?' by '+esc(Cloud.nameOf(fm.by)):''}</div>` : ''; })()}
        <div class="qbar"><button class="btn sm primary tredit" data-trforms="${esc(l.id)}">📄 Warehouse forms</button><button class="btn sm tredit" data-tradd="${esc(l.id)}">＋ Add tools</button><button class="btn sm" data-trcsv="${esc(l.id)}">⬇ Spreadsheet</button><button class="btn sm" data-trcopy="${esc(l.id)}">⧉ Copy</button>
          <button class="btn sm tredit" data-trdone="${esc(l.id)}">${l.done?'↩ Not pulled yet':'✓ Mark pulled'}</button>
          <button class="btn ghost sm tredit" data-trdel="${esc(l.id)}" title="Delete this list" aria-label="Delete this list">✕</button></div></div>`;
    }).join('');
    const find = id => { const l = this.lists.find(l=>l.id===id); return l && this.full(l); }, t = this.t;
    box.querySelectorAll('[data-tradd]').forEach(b=>b.onclick=()=>{ const l = this.lists.find(x=>x.id===b.dataset.tradd), x = Store.get(this.jobFor); if(l && x) ToolAdd.open(x, l); });
    box.querySelectorAll('[data-trforms]').forEach(b=>b.onclick=()=>{ const l = find(b.dataset.trforms), x = Store.get(this.jobFor); if(l && x) ToolForms.open(x, l); });
    box.querySelectorAll('[data-trcsv]').forEach(b=>b.onclick=()=>{ const l = find(b.dataset.trcsv); if(!l) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([this.csv(l)], {type:'text/csv'}));
      a.download = ('Tools_' + [l.jobNumber, l.jobName].filter(Boolean).join('_')).replace(/[^A-Za-z0-9-]+/g,'_').slice(0,50) + '.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 10000); });
    box.querySelectorAll('[data-trcopy]').forEach(b=>b.onclick=async ()=>{ const l = find(b.dataset.trcopy); if(!l) return;
      try{ await navigator.clipboard.writeText(l.text||''); toast('Copied the tool list'); }catch(_){ toast('Could not copy'); } });
    box.querySelectorAll('[data-trdone]').forEach(b=>b.onclick=async ()=>{ const l = find(b.dataset.trdone); if(!l) return;
      try{ await this.col().doc(t).collection('lists').doc(l.id).update(l.done ? {done:false, doneBy:'', doneAt:null} : {done:true, doneBy:Cloud.email, doneAt:firebase.firestore.FieldValue.serverTimestamp()}); }
      catch(e){ toast('Could not save: '+(e.message||e)); } });
    box.querySelectorAll('[data-trdel]').forEach(b=>b.onclick=async ()=>{
      if(!await askSure('Delete this tool list?', 'It is removed from the job for everyone. The email copy is not touched.', 'Delete')) return;
      try{ await this.col().doc(t).collection('lists').doc(b.dataset.trdel).delete(); toast('Tool list deleted'); }catch(e){ toast('Could not delete: '+(e.message||e)); } });
  },
  wire(j){
    const box = $('#trTab'); if(!box){ return; }
    const x = this.target(j), f = this.fields(x);
    this.jobFor = x.id;
    this.watch(x);
    const showUrl = ()=>{ $('#trUrl').textContent = this.url(x, f); };
    $('#trJob').onchange = e=>{ this.sel = e.target.value; renderDrawer(); };
    Contacts.bind($('#trCrew'), {email: $('#trTo')});
    [['trCrew','crew'],['trTo','to'],['trAddr','addr'],['trNeed','need'],['trFrom','from']].forEach(([id,k])=>{
      $('#'+id).oninput = $('#'+id).onchange = e=>{ f[k] = e.target.value;
        try{ if(k==='to') localStorage.setItem('apToolTo', f.to.trim()); if(k==='from') localStorage.setItem('apInviteFrom', f.from.trim()); }catch(_){}
        showUrl(); };
    });
    const ready = async ()=>{
      try{ await this.ensure(x); }
      catch(e){ toast(e.code==='permission-denied' ? 'Tool links need the one-time Firestore rules update first.' : 'Could not make the link: '+(e.message||e)); return null; }
      return this.url(x, f);
    };
    $('#trMail').onclick = async ()=>{
      if(!(f.to||'').trim()){ toast('Type their email first'); return $('#trTo').focus(); }
      const u = await ready(); if(!u) return;
      const m = this.emailText(x, f, u);
      location.href = `mailto:${encodeURIComponent(f.to.trim()).replace(/%40/g,'@')}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
    };
    $('#trCopy').onclick = async ()=>{
      const u = await ready(); if(!u) return;
      try{ await navigator.clipboard.writeText(u); toast('Link copied. Paste it into a text or email.'); }catch(_){ toast(u); }
    };
    $('#trOpen').onclick = async ()=>{ const w = window.open('', '_blank'); const u = await ready(); if(!u){ if(w) w.close(); return; } if(w) w.location = u; else location.href = u; };
    this.draw();
  }
};

/* ---------------- Add tools the crew missed (v0.51) ----------------
   Uses the gang box web app's own tool list (Cmod tools.js, loaded live; GANGBOX_TOOLS_COPY if it can't load).
   Additions live on the job: j.toolAdds[listId] = [{category, tool, option, qty, note, by, at}]. */
const GANGBOX_TOOLS_COPY = [{"name":"Power Tools (Battery Operated)","tools":["Battery Drill/Driver","Battery Impact Driver","Battery Hammer Drill","Battery Rotary Hammer (SDS)","Battery Right Angle Drill","Battery Sawzall (Reciprocating Saw)","Battery Portaband (Band Saw)","Battery Circular Saw","Battery Angle Grinder","Battery Oscillating Multi-Tool","Spare Batteries","Battery Chargers"]},{"name":"Plumbing","tools":["Pipe Wrench 14\"","Pipe Wrench 18\"","Pipe Wrench 24\"","Basin Wrench","Copper Tubing Cutter","PVC Cutter","Pipe Threader","Press Tool (ProPress)","Press Jaws 1/2\"-1\"","Press Jaws 1-1/4\"-2\"","PEX Crimp Tool","PEX Expansion Tool","Torch Kit","Solder & Flux","Drain Snake/Auger","Test Plugs","Test Gauge","Pipe Vise/Tripod Stand"]},{"name":"Electrical","tools":["Multimeter","Clamp Meter","Non-Contact Voltage Tester","Wire Strippers","Lineman's Pliers","Cable Cutters","Crimpers","Conduit Bender 1/2\"","Conduit Bender 3/4\"","Conduit Bender 1\"","Knockout Set","Fish Tape","Wire Puller","Cable Lube","Label Maker"]},{"name":"Hand Tools","tools":["Screwdriver Set","Nut Driver Set","Channel Locks","Adjustable Wrench Set","Socket Set","Hex Key Set","Hammer","Utility Knife","Hacksaw","Tape Measure","Torpedo Level","4' Level","Chalk Line","Flashlight"]},{"name":"Digging","tools":["Round Point Shovel","Square Point Shovel","Trenching Shovel","Drain Spade","Pick / Mattock","Digging Bar","Post Hole Digger","Garden Rake","Hoe","Hand Trowel","Wheelbarrow","5-Gallon Buckets"]},{"name":"Layout & Measuring","tools":["Laser Level","Laser Tripod","Stud Finder","Marking Paint","Sharpies"]},{"name":"Gas Cylinders","tools":[{"name":"Acetylene Bottle","choose":{"label":"Size","options":["MC (10 cu ft)","B (40 cu ft)","#3 (75 cu ft)","#4 (145 cu ft)","#5 (300 cu ft)"]}},{"name":"Oxygen Bottle","choose":{"label":"Size","options":["R (20 cu ft)","D (40 cu ft)","80 cu ft","125 cu ft","250 cu ft"]}},"Torch Regulators (Oxy/Acetylene)","Bottle Cart","Bottle Wrench","Cylinder Caps"]},{"name":"Ladders & Access","tools":["6' Step Ladder","8' Step Ladder","10' Step Ladder","Extension Ladder","Rolling Scaffold"]},{"name":"Rigging: Hoists & Pullers","tools":[{"name":"Chain Fall 1/4 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 1/2 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 1 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 1-1/2 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 2 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 3 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Chain Fall 5 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Lever Hoist (Come-Along) 1/4 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 1/2 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 3/4 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 1 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 1-1/2 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 3 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},{"name":"Lever Hoist (Come-Along) 6 Ton","choose":{"label":"Lift length","options":["5'","10'","15'","20'"]}},"Cable Come-Along 1 Ton","Cable Come-Along 2 Ton",{"name":"Electric Chain Hoist 1/2 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Electric Chain Hoist 1 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},{"name":"Electric Chain Hoist 2 Ton","choose":{"label":"Lift length","options":["10'","15'","20'","30'"]}},"Beam Clamp 1/2 Ton","Beam Clamp 1 Ton","Beam Clamp 2 Ton","Beam Clamp 3 Ton","Beam Clamp 5 Ton","Beam Trolley 1/2 Ton","Beam Trolley 1 Ton","Beam Trolley 2 Ton","Beam Trolley 3 Ton","Beam Trolley 5 Ton",{"name":"Aluminum Gantry 1 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},{"name":"Aluminum Gantry 2 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},{"name":"Aluminum Gantry 3 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},{"name":"Steel Gantry 2 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},{"name":"Steel Gantry 3 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},{"name":"Steel Gantry 5 Ton (adjustable height)","choose":{"label":"Span","options":["8'","10'","12'","15'","20'"]}},"Tripod Hoist Stand"]},{"name":"Rigging: Slings","tools":["Nylon Sling 1\" x 4'","Nylon Sling 1\" x 6'","Nylon Sling 2\" x 6'","Nylon Sling 2\" x 10'","Nylon Sling 3\" x 10'","Round Sling 4'","Round Sling 8'","Wire Rope Sling 3/8\" x 6'","Wire Rope Sling 1/2\" x 10'","Chain Sling 3/8\" x 6'","Chain Sling 1/2\" x 10'","Sling Wear Pads / Protectors"]},{"name":"Rigging: Hardware","tools":["Shackle 3/8\"","Shackle 1/2\"","Shackle 5/8\"","Shackle 3/4\"","Eye Bolt 1/2\"","Eye Bolt 5/8\"","Eye Bolt 3/4\"","Swivel Hoist Ring","Turnbuckle","Wire Rope Clips","Grab Hooks","Snatch Block 2 Ton","Snatch Block 4 Ton","Spreader Bar"]},{"name":"Rigging: Rope & Tie-Down","tools":["Tag Lines","Rope 1/2\" x 100'","Ratchet Straps","Chain 3/8\" x 20'","Chain Binders"]},{"name":"Rigging: Moving & Jacking","tools":["Pipe Rollers","Machinery Skates","Pallet Jack","Pipe Dolly / Pipe Cart","Appliance Dolly","Bottle Jack 5 Ton","Bottle Jack 12 Ton","Toe Jack","Pry Bar / J-Bar","Cribbing / Blocking","Pipe Jack Stand (Roller Head)","Pipe Jack Stand (V-Head)"]},{"name":"Rigging: Lifts & Safety","tools":["Material Lift (Genie)","Duct / Pipe Lift","Rigging Gloves","Rigging Inspection Tags","Barricade Tape / Cones"]},{"name":"Safety","tools":["Hard Hats","Safety Glasses","Gloves","Hearing Protection","Hi-Vis Vests","Harness & Lanyard","First Aid Kit","Fire Extinguisher","Lockout/Tagout Kit"]},{"name":"Site & Power","tools":["Extension Cords","Spider Box","Work Lights","Shop Vac","Gang Box Lock"]},{"name":"Consumables","tools":["Drill Bit Set","Hole Saw Kit","Sawzall Blades","Portaband Blades","Grinder Discs","Teflon Tape","Pipe Dope","PVC Primer & Cement","Wire Nuts","Electrical Tape","Zip Ties","Anchors & Fasteners","Rags"]}];
const ToolAdd = {
  cat:null, job:null, list:null, rows:[], open_:{}, q:'',
  async catalog(){
    if(this.cat) return this.cat;
    if(!window.GANGBOX_TOOLS) await new Promise(res=>{ const sc = document.createElement('script'); sc.src = CMOD_URL + 'tools.js?v=' + Date.now().toString(36).slice(0,-3);
      sc.onload = sc.onerror = ()=>res(); setTimeout(res, 4000); document.head.appendChild(sc); });
    const src = Array.isArray(window.GANGBOX_TOOLS) && window.GANGBOX_TOOLS.length ? window.GANGBOX_TOOLS : GANGBOX_TOOLS_COPY;
    return this.cat = src.map(c=>({name:c.name, tools:c.tools.map(t=>typeof t==='string' ? {name:t} : {name:t.name, choose:t.choose||null})}));
  },
  optText(t, o){ if(!o || !t.choose) return o||''; return /^size$/i.test(t.choose.label) ? o : `${o} ${t.choose.label.toLowerCase()}`; },
  async open(j, l){
    this.job = j; this.list = l; this.q = '';
    this.rows = ((j.toolAdds||{})[l.id]||[]).map(a=>Object.assign({}, a));
    $('#taBox').innerHTML = '<div class="note">Loading the tool list…</div>'; $('#taModal').classList.add('open');
    $('#taModal').onclick = e=>{ if(e.target.id==='taModal') this.close(); };
    await this.catalog(); this.draw();
  },
  close(){ $('#taModal').classList.remove('open'); },
  find(name){ for(const c of this.cat) for(const t of c.tools) if(t.name===name) return t; return null; },
  have(name){ return (this.list.lines||[]).some(i=>i.tool===name); },
  trayHtml(){
    if(!this.rows.length) return `<div class="note" style="padding:6px 0">Nothing added yet. Tap a tool below to add it.</div>`;
    return this.rows.map((r,i)=>{ const t = this.find(r.tool);
      return `<div class="tarow ${r.at?'':'new'}" data-tai="${i}">
        <div class="taqty"><button type="button" data-taq="-1" aria-label="One less">−</button><b>${r.qty}</b><button type="button" data-taq="1" aria-label="One more">+</button></div>
        <div class="tanm">${esc(r.tool)}<small>${esc(r.category||'Other')}${r.at?' · added '+esc(fdate(String(r.at).slice(0,10)))+(r.by?' by '+esc(Cloud.nameOf(r.by)):''):''}</small></div>
        <button class="btn ghost sm" data-tarm aria-label="Remove ${esc(r.tool)}">✕</button>
        <div class="taex">${t && t.choose ? `<select data-taopt aria-label="${esc(t.choose.label)}"><option value="">${esc(t.choose.label)}…</option>${t.choose.options.map(o=>`<option value="${esc(o)}" ${r.optRaw===o?'selected':''}>${esc(o)}</option>`).join('')}</select>` : ''}
          <input data-tanote placeholder="Note (size, brand…) optional" value="${esc(r.note||'')}" maxlength="300"></div></div>`; }).join('');
  },
  catHtml(){
    const q = this.q.trim().toLowerCase();
    return this.cat.map(c=>{
      const T = c.tools.filter(t=>!q || t.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)); if(!T.length) return '';
      const open = q || this.open_[c.name];
      return `<div class="tacat ${open?'open':''}" data-tacat="${esc(c.name)}"><button type="button" aria-expanded="${open?'true':'false'}">${esc(c.name)}<span class="n">${T.length} tools ▾</span></button>
        <div class="tagrid">${T.map(t=>{ const on = this.rows.some(r=>r.tool===t.name), crew = this.have(t.name);
          return `<button type="button" class="${on?'on':''}" data-tapick="${esc(t.name)}" data-tacatn="${esc(c.name)}"><span class="plus">${on?'✓':'＋'}</span>${esc(t.name)}${crew?'<br><small class="note">already on their list</small>':''}</button>`; }).join('')}</div></div>`;
    }).join('') || `<div class="note" style="padding:8px 0">No tools match "${esc(this.q)}". Add it below as a tool that's not listed.</div>`;
  },
  draw(){
    const l = this.list;
    $('#taBox').innerHTML = `<div class="tfhead"><div><h3>Add tools</h3><p class="tfsum">To ${esc(l.requestedBy||'the crew')}'s list · ${esc([jid(this.job), this.job.name].filter(Boolean).join(' '))}</p></div><button class="btn ghost sm" id="taX" aria-label="Close">✕</button></div>
      <div class="ncostep">Adding (${this.rows.length})</div><div class="tatray" id="taTray">${this.trayHtml()}</div>
      <div class="ncostep">Gang box tool list</div>
      <input type="search" class="tasearch" id="taQ" placeholder="🔍 Search tools" value="${esc(this.q)}" autocomplete="off">
      <div id="taCats">${this.catHtml()}</div>
      <div class="tacustom"><input id="taNew" placeholder="A tool that's not listed" maxlength="160"><button class="btn" id="taNewGo">＋ Add</button></div>
      <div class="tfacts"><button class="btn" id="taCancel">Cancel</button><button class="btn primary" id="taSave">Save to the list</button></div>`;
    this.wire();
  },
  redraw(part){
    if(part!=='cats'){ $('#taTray').innerHTML = this.trayHtml(); $('#taBox .ncostep').textContent = `Adding (${this.rows.length})`; }
    if(part!=='tray') $('#taCats').innerHTML = this.catHtml();
    this.wireParts();
  },
  add(name, category, choose){
    const i = this.rows.findIndex(r=>r.tool===name);
    if(i>=0) this.rows.splice(i,1); else this.rows.push({category, tool:name, option:'', optRaw:'', qty:1, note:''});
    this.redraw();
  },
  wire(){
    $('#taX').onclick = $('#taCancel').onclick = ()=>this.close();
    $('#taQ').oninput = e=>{ this.q = e.target.value; this.redraw('cats'); };
    const addNew = ()=>{ const v = $('#taNew').value.trim(); if(!v) return $('#taNew').focus();
      if(!this.rows.some(r=>r.tool.toLowerCase()===v.toLowerCase())) this.rows.push({category:'Other', tool:v.slice(0,160), option:'', optRaw:'', qty:1, note:''});
      $('#taNew').value = ''; this.redraw('tray'); };
    $('#taNewGo').onclick = addNew; $('#taNew').onkeydown = e=>{ if(e.key==='Enter'){ e.preventDefault(); addNew(); } };
    $('#taSave').onclick = ()=>this.save();
    this.wireParts();
  },
  wireParts(){
    const box = $('#taBox');
    box.querySelectorAll('[data-tacat]>button').forEach(b=>b.onclick=()=>{ const n = b.parentElement.dataset.tacat; this.open_[n] = !this.open_[n]; b.parentElement.classList.toggle('open', this.open_[n]); b.setAttribute('aria-expanded', this.open_[n]?'true':'false'); });
    box.querySelectorAll('[data-tapick]').forEach(b=>b.onclick=()=>this.add(b.dataset.tapick, b.dataset.tacatn));
    box.querySelectorAll('[data-tai]').forEach(row=>{
      const r = this.rows[+row.dataset.tai], t = this.find(r.tool);
      row.querySelectorAll('[data-taq]').forEach(b=>b.onclick=()=>{ r.qty = Math.max(1, Math.min(999, r.qty + +b.dataset.taq)); row.querySelector('.taqty b').textContent = r.qty; });
      row.querySelector('[data-tarm]').onclick = ()=>{ this.rows.splice(+row.dataset.tai,1); this.redraw(); };
      const sel = row.querySelector('[data-taopt]'); if(sel) sel.onchange = ()=>{ r.optRaw = sel.value; r.option = this.optText(t, sel.value); };
      row.querySelector('[data-tanote]').oninput = e=>{ r.note = e.target.value; };
    });
  },
  save(){
    const j = this.job, now = new Date().toISOString(), me = (typeof Cloud!=='undefined' && Cloud.email) || '';
    const need = this.rows.find(r=>{ const t = this.find(r.tool); return t && t.choose && !r.optRaw; });
    if(need){ toast(`Pick the ${this.find(need.tool).choose.label.toLowerCase()} for ${need.tool}`); return; }
    const out = this.rows.map(r=>({category:r.category||'Other', tool:r.tool, option:r.option||'', optRaw:r.optRaw||'', qty:r.qty, note:(r.note||'').trim(), by:r.by||me, at:r.at||now}));
    j.toolAdds = j.toolAdds || {};
    if(out.length) j.toolAdds[this.list.id] = out; else delete j.toolAdds[this.list.id];
    this.close(); changed(); toast(out.length ? `${out.length} added tool${out.length>1?'s':''} saved to the list` : 'Added tools removed');
  }
};
/* ---------------- Warehouse forms from a tool list (v0.50) ----------------
   Fills the company's TOOL AND EQUIPMENT REQUISITION, TRUCK TRIP REQUEST and SHOP STOCK TICKET (.xlsx, the blank copies come from
   ToolTpl, js/toolform-store.js) from a list the crew sent back. Anything the list or job doesn't say is asked in a window.
   Remembers: per job j.truckTrip (T&M, timesheet, delivery contact/phone, truck needs),
   per pickup place Store.settings.truckSpots[place] (contact, phone, street, city), and j.toolForms[listId] = {at, by}. */
const TRUCK_PLACES = ['ACTION WAREHOUSE','SHEET METAL SHOP','MILLWRIGHT SHOP','PIPE FITTER SHOP','JOB SITE','SUPPLIER - SEE NOTES','NONE'];
const WAREHOUSE_EMAIL = 'whs@actioncontractors.com';
const ToolForms = {
  job:null, list:null, v:{},
  usd: d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d||''); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : (d||''); },
  hm(t){ const m = /^(\d{1,2}):(\d{2})/.exec(t||''); if(!m) return t||''; const h = +m[1]; return `${h%12||12}:${m[2]} ${h<12?'AM':'PM'}`; },
  isoToday(){ const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; },
  nowHM(){ const d = new Date(); return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; },
  /* "86 S Cobb Dr SE # 8213, Marietta, GA 30063" -> street + city/state/zip */
  splitAddr(a){ a = String(a||'').trim(); if(!a) return ['',''];
    const i = a.indexOf(','); if(i<0) return /^\d/.test(a) ? [a,''] : ['', a];
    const head = a.slice(0,i).trim(), rest = a.slice(i+1).trim();
    return /^\d/.test(head) || /\b(st|street|rd|road|dr|drive|ave|avenue|blvd|hwy|highway|pkwy|ln|lane|ct|way|cir|pl)\b/i.test(head) ? [head, rest] : ['', a]; },
  itemText(i){ return [i.tool, i.option].filter(Boolean).join(', ') + (i.note ? ` (${i.note})` : ''); },
  spot(place){ return ((Store.settings.truckSpots||{})[place]) || {}; },
  /* starting answers: what the list + job already say, then what was used last time */
  start(j, l){
    const tt = j.truckTrip || {}, me = (()=>{ try{ return localStorage.getItem('apInviteFrom')||''; }catch(_){ return ''; } })();
    const addr = (l.jobAddress || ToolReq.addrOf(j) || '').trim(), [st, city] = this.splitAddr(addr);
    const pick = tt.pickFrom || 'ACTION WAREHOUSE', sp = this.spot(pick), n = (l.lines||[]).length;
    const pcs = (l.lines||[]).reduce((a,i)=>a+(+i.qty||0),0);
    return {
      crew: l.requestedBy||'', reqBy: me, reqDate: this.isoToday(), reqTime: this.nowHM(),
      jobNo: jid(j), jobName: j.name||'', addr,
      tm: tt.tm||'', sheet: tt.sheet||'',
      desc: `${l.container ? l.container + ' with ' : ''}${n} tool${n===1?'':'s'} (${pcs} pcs) per attached Tool & Equipment Requisition`,
      hazards: '', deliv: l.dateNeeded ? `Needed on site by ${this.usd(l.dateNeeded)}.` : '',
      ssBy: l.requestedBy||'', ssTaken: '', ssTo: 'JOB SITE',
      pickFrom: pick, pickContact: sp.contact||'', pickPhone: sp.phone||'', pickDate: '', pickTime: '',
      pickStreet: sp.street || (pick==='JOB SITE' ? st : pick==='ACTION WAREHOUSE' ? 'ACTION WAREHOUSE' : ''), pickCity: sp.city || (pick==='JOB SITE' ? city : ''), pickTruck: sp.truck||'',
      delTo: 'JOB SITE', delContact: tt.delContact || l.requestedBy || '', delPhone: tt.delPhone || this.phoneOf(tt.delContact || l.requestedBy), delDate: l.dateNeeded||'', delTime: '',
      delStreet: st, delCity: city, delTruck: tt.delTruck||''
    };
  },
  /* v1.19: a shorter window. It asks only the 7 boxes nobody can know ahead of time (ASK). The other 24 are filled from the
     tool list, the job and what was saved before, and sit folded under "Already filled in". The crew name and the job address are
     typed once and feed every box that repeats them. The three forms still get the same cells (truckCells, toolPages, buildStock). */
  ALL: ['reqBy','crew','reqDate','reqTime','jobNo','jobName','tm','sheet','desc','hazards','pickFrom','pickContact','pickPhone','pickDate','pickTime','pickStreet','pickCity','pickTruck',
    'delTo','delContact','delPhone','delDate','delTime','delStreet','delCity','delTruck','addr','deliv','ssBy','ssTaken','ssTo'],
  ASK: ['tm','sheet','delDate','delTime','pickDate','pickTime','hazards'],
  NEED: ['tm','sheet','delDate'],          // the form says these must be answered
  /* where a starting answer came from, for the little label next to a question */
  known: {delDate:'from the tool list', tm:'from last time', sheet:'from last time'},
  NAME: {tm:'Is the job T&M?', sheet:'customer timesheet', delDate:'deliver date', reqBy:'your name', crew:'crew name', reqDate:'date of request', reqTime:'time of request', jobNo:'job #', jobName:'job name',
    desc:'items being moved', addr:'job address', deliv:'delivery instructions', pickContact:'pickup contact', pickPhone:'pickup phone', pickStreet:'pickup street', pickCity:'pickup city', pickTruck:'truck or loading at the pickup',
    delContact:'onsite contact', delPhone:'onsite phone', delStreet:'delivery street', delCity:'delivery city', delTruck:'truck or loading at the delivery', ssBy:'ordered by', ssTaken:'Taken by (warehouse)', ssTo:'shop stock deliver to'},
  nice(p){ return ({'ACTION WAREHOUSE':'Action Warehouse','SHEET METAL SHOP':'the Sheet Metal Shop','MILLWRIGHT SHOP':'the Millwright Shop','PIPE FITTER SHOP':'the Pipe Fitter Shop','JOB SITE':'the job site','SUPPLIER - SEE NOTES':'the supplier'})[p] || p; },
  phoneOf(name){ const c = typeof Contacts!=='undefined' && Contacts.find(name); return (c && c.phone) || ''; },
  open(j, l){
    this.job = j; this.list = l; this.v = this.start(j, l); this.v0 = Object.assign({}, this.v); this.x = {};
    const saved = ((j.toolSplit||{})[l.id]) || [];
    this.kind = (l.lines||[]).map((i,k)=>saved.length===(l.lines||[]).length ? saved[k] : (this.isStock(i) ? 'stock' : 'tool'));
    this.draw(); this.show();
  },
  show(){ $('#tfModal').classList.add('open'); $('#tfModal').onclick = e=>{ if(e.target.id==='tfModal') this.close(); }; },
  close(){ $('#tfModal').classList.remove('open'); },
  /* a box that is not on any form this time: no pickup, no delivery, no shop stock lines or no tools */
  off(k){
    const v = this.v;
    if(/^pick(?!From)/.test(k) && v.pickFrom==='NONE') return true;
    if(/^del(?!To|iv)/.test(k) && v.delTo==='NONE') return true;
    if(/^ss/.test(k) && !this.linesOf('stock').length) return true;
    return (k==='addr' || k==='deliv') && !this.linesOf('tool').length;
  },
  isBlank(k){ return !String(this.v[k]??'').trim(); },
  blanks(){ const blank = k => !this.off(k) && this.isBlank(k);
    return {all: this.ALL.filter(blank), need: this.NEED.filter(blank), rest: this.ALL.filter(k=>!this.ASK.includes(k) && blank(k))}; },
  fstate(k){
    const blank = this.isBlank(k), need = this.NEED.includes(k), same = String(this.v[k]??'')===String(this.v0[k]??'');
    return {cls: blank ? (need ? 'need' : '') : (same && this.known[k] ? 'known' : ''), src: blank ? (need ? 'needed' : 'if known') : (same && this.known[k]) || ''};
  },
  yn(k, label){ const v = this.v[k];
    return `<div class="yn" role="radiogroup" aria-label="${esc(label)}">${['Yes','No'].map(o=>`<label><input type="radio" id="tf_${k}_${o}" name="tf_${k}" value="${o}" ${v===o?'checked':''} data-tf="${k}"> ${o}</label>`).join('')}</div>`; },
  /* one box. ask:true = one of the 7 questions (shows where its answer came from, gold when a needed one is blank) */
  fld(k, label, type='text', o={}){
    const v = this.v[k] ?? '', st = o.ask ? this.fstate(k) : {cls:'', src:''}, src = o.ask ? `<span class="src">${esc(st.src)}</span>` : '';
    let ctl;
    if(type==='place') ctl = `<select id="tf_${k}" data-tf="${k}" aria-label="${esc(o.aria||label)}">${TRUCK_PLACES.map(p=>`<option ${p===v?'selected':''}>${p}</option>`).join('')}</select>`;
    else if(type==='area') ctl = `<textarea id="tf_${k}" data-tf="${k}" rows="2">${esc(v)}</textarea>`;
    else ctl = `<input id="tf_${k}" data-tf="${k}" type="${type}" value="${esc(v)}" ${o.extra||''}>`;
    return `<div class="f ${st.cls} ${type==='area'||o.wide?'wide':''}" data-tff="${k}" ${o.ask?'data-tfask':''}>${label ? `<label for="tf_${k}">${label}${src}</label>` : ''}${ctl}</div>`;
  },
  askYN(k, q){ const st = this.fstate(k);
    return `<div class="tfask f ${st.cls}" data-tff="${k}" data-tfask><div class="tfq">${q}<span class="src">${esc(st.src)}</span></div>${this.yn(k, q.replace(/&amp;/g,'&'))}</div>`; },
  askWhen(title, kd, kt, none){
    return `<div class="tfask"><div class="tfq">${esc(title)}</div>${none ? `<div class="note">${esc(none)}</div>` : `<div class="tfpair">${this.fld(kd,'Date','date',{ask:1})}${this.fld(kt,'Time','time',{ask:1})}</div>`}</div>`; },
  /* the lines of the window that change as you type (data-tfl="name") */
  status(){ const need = this.blanks().need;
    return need.length ? `<div class="tfbar"><span><b>${need.length}</b> needed answer${need.length===1?'':'s'} left: ${esc(need.map(k=>this.NAME[k]).join(', '))}.</span></div>`
      : `<div class="tfbar ok"><span>✓ Nothing needed is blank. Ready to make the forms.</span></div>`; },
  filledT(){ const n = this.ALL.filter(k=>!this.ASK.includes(k) && !this.off(k) && !this.isBlank(k)).length; return `${n} box${n===1?'':'es'} already filled in`; },
  filledS(){ const v = this.v, blank = this.blanks().rest;
    const trip = v.pickFrom==='NONE' ? (v.delTo==='NONE' ? 'No pickup and no delivery' : `No pickup, deliver to ${this.nice(v.delTo)}`) : v.delTo==='NONE' ? `Pick up at ${this.nice(v.pickFrom)}, no delivery` : `Pick up at ${this.nice(v.pickFrom)}, deliver to ${this.nice(v.delTo)}`;
    return esc(`${trip}, for ${v.crew||'the crew'}. Filled from the job, the tool list and what was saved before.`) + (blank.length ? ` <b class="tfblank">Left blank: ${esc(blank.map(k=>this.NAME[k]).join(', '))}.</b>` : ''); },
  splitT(){ const t = this.linesOf('tool').length, p = this.toolRows().length, s = this.linesOf('stock').length;
    return [t ? `${t} tool${t===1?'':'s'}${p!==t ? ` (${p} pieces)` : ''}` : 'No tools', s ? `${s} shop stock` : 'no shop stock'].join(' · '); },
  placeSum(p){ const v = this.v, t = x => String(x||'').trim(), a = [v[p+'Contact'], v[p+'Phone'], [v[p+'Street'], v[p+'City']].filter(t).join(', ')].filter(t);
    if(!a.length && !t(v[p+'Truck'])) return `<span class="tfnone">Nothing saved for this place yet.</span>`;
    return esc(a.join(' · ')) + (t(v[p+'Truck']) ? (a.length?' · ':'') + esc(v[p+'Truck']) : ` · <span class="tfnone">no truck or loading notes</span>`); },
  pickSum(){ return this.placeSum('pick'); },
  delSum(){ return this.placeSum('del'); },
  /* every box that will be written, read from the same cell lists make() uses */
  preview(){
    const v = this.v, row = (lab, val) => `<tr><th scope="row">${lab}</th><td>${String(val??'').trim() ? esc(val) : '<span class="tfnone">blank</span>'}</td></tr>`;
    const lines = L => L.map(i=>`${esc(i.qty)} × ${esc(this.itemText(i))}`).join('<br>');
    const T = this.truckCells(v), TL = {C3:'Pick up from', F3:'Deliver to', A6:'Requested by', H6:'Date of request', A8:'Job #', C8:'Job site name', H8:'Time of request', B10:'Is job T&amp;M?', H10:'Customer timesheet?', C11:'Items to be transported', C12:'Potential hazards',
      A15:'Pickup contact', G15:'Pickup phone', A17:'Date to pick up', D17:'Time to pick up', A19:'Pickup street', F19:'Pickup city, state, zip', A21:'Pickup truck / loading',
      A25:'Delivery contact', G25:'Delivery phone', A27:'Date to deliver', D27:'Time to deliver', A29:'Delivery street', F29:'Delivery city, state, zip', A31:'Delivery truck / loading'};
    let h = `<table class="tfprev"><caption>Truck Trip Request</caption><tbody>${Object.keys(TL).map(c=>row(TL[c], T[c])).join('')}</tbody></table>`;
    const P = this.toolPages(v), tr = this.toolRows();
    if(P.length) h += `<table class="tfprev"><caption>Tool &amp; Equipment Requisition${P.length>1?` (${P.length} pages)`:''}</caption><tbody>${row('Job name', P[0].D2)}${row('Job #', P[0].H2)}${row('Requested by', P[0].D3)}${row('Date', P[0].H3)}${row('Job address', P[0].D4)}${row('Delivery instructions', v.deliv)}
      <tr><th scope="row">${tr.length} line${tr.length===1?'':'s'}, one per tool for serial #s</th><td>${lines(tr)}</td></tr></tbody></table>`;
    const S = this.linesOf('stock'), none = v.delTo==='NONE';
    if(S.length) h += `<table class="tfprev"><caption>Shop Stock Ticket${S.length>89?` (${Math.ceil(S.length/89)} tickets)`:''}</caption><tbody>${row('Job name', v.jobName)}${row('Job #', v.jobNo)}${row('Ordered by', v.ssBy)}${row('Date', this.usd(v.reqDate))}${row('Taken by', v.ssTaken)}${row('Date required', this.usd(none?'':v.delDate))}${row('Time required', this.hm(none?'':v.delTime))}${row('Deliver to', v.ssTo)}
      <tr><th scope="row">${S.length} line${S.length===1?'':'s'}</th><td>${lines(S)}</td></tr></tbody></table>`;
    return h;
  },
  splitRows(){ return `<div class="tfsplit">${(this.list.lines||[]).map((i,k)=>`<div class="tfsrow"><span class="tfsn"><b>${esc(i.qty)} ×</b> ${esc(this.itemText(i))}</span><span class="seg" role="group" aria-label="Form for ${esc(i.tool)}"><button type="button" class="${this.kind[k]==='tool'?'on':''}" data-tfk="${k}" data-v="tool">Tool request</button><button type="button" class="${this.kind[k]==='stock'?'on':''}" data-tfk="${k}" data-v="stock">Shop stock</button></span></div>`).join('')}</div>`; },
  /* a pickup or delivery place: one line, with the details behind "Change details" */
  placeBlock(p){
    const from = p==='pick' ? 'pickFrom' : 'delTo', title = p==='pick' ? 'Pick up from' : 'Deliver to', f = this.fld.bind(this), open = !!this.x[p];
    return `<div class="tfgrp"><h4>${title}</h4><div class="form">${f(from, '', 'place', {aria:title})}</div>
      ${this.v[from]==='NONE' ? `<div class="tfline"><span>${p==='pick'?'No pickup':'No delivery'}, so that part of the Truck Trip Request is left blank.</span></div>`
      : `<div class="tfline"><span data-tfl="${p}Sum">${this.placeSum(p)}</span><button type="button" class="tflnk" data-tfa="fold" data-k="${p}" aria-expanded="${open}">Change details</button></div>
      <div class="form tfsub" data-tfb="${p}" ${open?'':'hidden'}>${f(p+'Contact','Onsite contact name')}${f(p+'Phone','Phone #','tel')}${f(p+'Street','Street address')}${f(p+'City','City, state, zip')}${f(p+'Truck','Type of truck / loading (dock height? ground only? forklift?)','area')}</div>`}</div>`;
  },
  filledBody(){
    const f = this.fld.bind(this), nS = this.linesOf('stock').length, nT = this.toolRows().length;
    return `<div class="tfgrp"><h4>Names <span>typed once, used on every form that asks</span></h4><div class="form">${f('reqBy','Your name')}${f('crew','Crew name')}</div></div>
      <div class="tfgrp"><h4>Job <span>the address is typed once</span></h4><div class="form">${f('jobNo','Job #')}${f('jobName','Job name')}${f('addr','Job address','text',{wide:1})}</div></div>
      <div class="tfgrp"><h4>Request made <span>today and now, unless you change it</span></h4><div class="form">${f('reqDate','Date','date')}${f('reqTime','Time','time')}</div></div>
      ${this.placeBlock('pick')}${this.placeBlock('del')}
      <div class="tfgrp"><h4>Wording</h4><div class="form">${f('desc','Items being moved','area')}${nT ? f('deliv','Delivery instructions','area') : ''}</div></div>
      ${nS ? `<div class="tfgrp"><h4>Shop Stock Ticket</h4><div class="form">${f('ssTaken','Taken by (warehouse)')}${f('ssTo','Deliver to')}</div></div>` : ''}`;
  },
  /* a folded line: title and note are plain text, or {l:'name'} for a line that changes as you type */
  fold(k, title, note, action, body){
    const open = !!this.x[k], part = (tag, x) => x && x.l ? `<${tag} data-tfl="${x.l}">${this[x.l]()}</${tag}>` : `<${tag}>${x}</${tag}>`;
    return `<div class="tffold"><button type="button" class="tffoldb" data-tfa="fold" data-k="${k}" aria-expanded="${open}"><span class="tffoldt">${part('b', title)}${part('small', note)}</span><span class="tffolda">${action} <i>▾</i></span></button>
      <div class="tffoldbody" data-tfb="${k}" ${open?'':'hidden'}>${body}</div></div>`;
  },
  head(sub){ const j = this.job;
    return `<div class="tfhead"><div><h3>Warehouse forms</h3><p class="tfsum">${esc([jid(j), j.name].filter(Boolean).join(' '))} · ${sub}</p></div><button class="btn ghost sm" id="tfX" aria-label="Close">✕</button></div>`; },
  draw(){
    const l = this.list, v = this.v, nT = this.toolRows().length, nS = this.linesOf('stock').length, hz = this.fstate('hazards');
    $('#tfBox').innerHTML = this.head(`${esc(l.requestedBy||'Crew')}'s list from ${esc(JobChat.when(l.at))}`) + `
      <div data-tfl="status">${this.status()}</div>
      <div class="ncostep">Your answers</div>
      <div class="tfasks">
        ${this.askYN('tm','Is the job T&amp;M?')}${this.askYN('sheet',"Put on the job timesheet for the customer's signature?")}
        ${this.askWhen('Deliver to '+this.nice(v.delTo), 'delDate', 'delTime', v.delTo==='NONE' ? 'No delivery on this trip.' : '')}
        ${this.askWhen('Pick up from '+this.nice(v.pickFrom), 'pickDate', 'pickTime', v.pickFrom==='NONE' ? 'No pickup on this trip.' : '')}
        <div class="tfask f wide ${hz.cls}" data-tff="hazards" data-tfask><div class="tfq">Any hazards?<span class="src">${esc(hz.src)}</span></div>
          <div class="tfhaz"><input id="tf_hazards" data-tf="hazards" type="text" aria-label="Any hazards" value="${esc(v.hazards)}" placeholder="Chemicals, sharp or jagged edges"><button type="button" class="btn" data-tfa="haz">None</button></div></div>
      </div>
      <div class="ncostep">Already filled in</div>
      ${this.fold('filled', {l:'filledT'}, {l:'filledS'}, 'Change', this.filledBody())}
      <div class="ncostep">On the forms</div>
      ${this.fold('split', {l:'splitT'}, 'Sorted for you from the gang box list.', 'Move something', `<p class="tfitems">Tools go on the Tool Request. Consumables go on the Shop Stock Ticket. Tap to switch any line.</p>${this.splitRows()}
        ${nT>19 ? `<p class="tfitems"><b>More than 19 tools, so the Tool Request makes ${Math.ceil(nT/19)} pages.</b></p>` : ''}${nS>89 ? `<p class="tfitems"><b>More than 89 lines, so it makes ${Math.ceil(nS/89)} Shop Stock Tickets.</b></p>` : ''}`)}
      ${this.fold('preview', 'Every box on the forms', 'The same boxes as before, filled the same way.', 'Check', `<div data-tfl="preview">${this.preview()}</div>`)}
      <div class="tfacts"><button class="btn" id="tfCancel">Cancel</button><button class="btn primary" id="tfGo">Make the forms</button></div>`;
    this.wire();
  },
  /* refreshes the lines that change as you type, without redrawing the box you are typing in */
  soft(){
    const box = $('#tfBox');
    box.querySelectorAll('[data-tfl]').forEach(el=>{ el.innerHTML = this[el.dataset.tfl](); });
    box.querySelectorAll('[data-tfask]').forEach(w=>{ const st = this.fstate(w.dataset.tff);
      w.classList.toggle('need', st.cls==='need'); w.classList.toggle('known', st.cls==='known'); const s = w.querySelector('.src'); if(s) s.textContent = st.src; });
  },
  redraw(){ const box = $('#tfBox'), keep = box.scrollTop, a = document.activeElement, id = a && box.contains(a) ? a.id : '';
    this.draw(); box.scrollTop = keep; const el = id && document.getElementById(id); if(el) el.focus({preventScroll:true}); },
  set(k, val, el){
    const v = this.v, old = v[k]; v[k] = val;
    if(k==='pickFrom' || k==='delTo') return this.placeChanged(k);
    const put = (kk, x) => { v[kk] = x; const i = document.getElementById('tf_'+kk); if(i && i!==el) i.value = x; };
    /* typed once: the crew name is also who ordered the shop stock and the onsite contact; the job address is also where it is delivered */
    if(k==='crew'){ if(v.ssBy===old) put('ssBy', val); if(v.delTo==='JOB SITE' && v.delContact===old) put('delContact', val); }
    if(k==='addr'){ const [a, b] = this.splitAddr(old), [st, city] = this.splitAddr(val);
      ['del','pick'].forEach(p=>{ if(v[p==='del'?'delTo':'pickFrom']==='JOB SITE' && v[p+'Street']===a && v[p+'City']===b){ put(p+'Street', st); put(p+'City', city); } }); }
    this.soft();
  },
  wire(){
    const box = $('#tfBox');
    $('#tfX').onclick = $('#tfCancel').onclick = ()=>this.close();
    $('#tfGo').onclick = ()=>this.make();
    box.oninput = box.onchange = e=>{ const el = e.target.closest('[data-tf]'); if(!el || (el.type==='radio' && !el.checked) || this.v[el.dataset.tf]===el.value) return; this.set(el.dataset.tf, el.value, el); };
    box.onclick = e=>{
      const sw = e.target.closest('[data-tfk]'); if(sw){ this.kind[+sw.dataset.tfk] = sw.dataset.v; return this.redraw(); }
      const b = e.target.closest('[data-tfa]'); if(!b) return;
      if(b.dataset.tfa==='haz'){ const i = $('#tf_hazards'); i.value = 'None'; return this.set('hazards', 'None', i); }
      const k = b.dataset.k; this.x[k] = !this.x[k];
      box.querySelectorAll(`[data-tfb="${k}"]`).forEach(x=>{ x.hidden = !this.x[k]; });
      box.querySelectorAll(`[data-tfa="fold"][data-k="${k}"]`).forEach(x=>x.setAttribute('aria-expanded', !!this.x[k]));
    };
    Contacts.bind($('#tf_pickContact'), {phone: $('#tf_pickPhone')}); Contacts.bind($('#tf_delContact'), {phone: $('#tf_delPhone')});
  },
  /* changing a pick-up / delivery place swaps in what's saved for that place */
  placeChanged(k){
    const v = this.v, [st, city] = this.splitAddr(v.addr);
    const P = ['Contact','Phone','Date','Time','Street','City','Truck'];
    if(k==='pickFrom' && v.pickFrom==='NONE') P.forEach(x=>v['pick'+x]='');
    else if(k==='delTo' && v.delTo==='NONE') P.forEach(x=>v['del'+x]='');
    else if(k==='pickFrom'){ const sp = this.spot(v.pickFrom);
      v.pickContact = sp.contact||''; v.pickPhone = sp.phone||''; v.pickTruck = sp.truck||'';
      v.pickStreet = sp.street || (v.pickFrom==='JOB SITE' ? st : v.pickFrom==='ACTION WAREHOUSE' ? 'ACTION WAREHOUSE' : ''); v.pickCity = sp.city || (v.pickFrom==='JOB SITE' ? city : ''); }
    else { if(v.delTo==='JOB SITE'){ const tt = this.job.truckTrip||{}; v.delStreet = st; v.delCity = city; v.delContact = tt.delContact || v.crew || this.list.requestedBy || ''; v.delPhone = tt.delPhone || this.phoneOf(v.delContact); if(!v.delDate) v.delDate = this.list.dateNeeded||''; }
      else { const sp = this.spot(v.delTo); v.delStreet = sp.street || (v.delTo==='ACTION WAREHOUSE' ? 'ACTION WAREHOUSE' : ''); v.delCity = sp.city||''; v.delContact = sp.contact||''; v.delPhone = sp.phone||''; } }
    /* a place with no contact or address saved yet opens its details, so they are not missed */
    const p = k==='pickFrom' ? 'pick' : 'del';
    if(v[k]!=='NONE' && !['Contact','Phone','City'].some(x=>String(v[p+x]||'').trim())) this.x.filled = this.x[p] = true;
    this.redraw();
  },
  /* v1.19: Actions > Warehouse forms opens the window in one tap. One list back: straight to it. Several: pick one. None: say so. */
  ms(a){ return a && a.toMillis ? a.toMillis() : a && a.seconds ? a.seconds*1000 : (+new Date(a) || 0); },
  toTools(msg){ this.close(); openTab = 'tools'; renderDrawer(); const t = $('#drawer .tabs.jt'); if(t) t.scrollIntoView({block:'start', behavior:'smooth'}); if(msg) toast(msg); },
  async fromMenu(j){
    if(!ToolReq.avail()) return this.toTools('Tool lists only come back in the online app, so the forms are made there.');
    const t = j.toolLink && j.toolLink.t;
    this.job = j; this.list = null; this.show();
    if(!t) return this.none('No link has been sent to the crew for this job yet.');
    let L = ToolReq.t===t && ToolReq.unsub && !ToolReq.loading && !ToolReq.err ? ToolReq.lists : null;
    if(!L){
      $('#tfBox').innerHTML = this.head('tool lists') + `<div class="note" style="padding:14px 0 18px">Loading the tool lists…</div>`; $('#tfX').onclick = ()=>this.close();
      try{ const snap = await ToolReq.col().doc(t).collection('lists').orderBy('at','desc').limit(100).get(); L = snap.docs.map(d=>Object.assign({id:d.id}, d.data({serverTimestamps:'estimate'}))); }
      catch(e){ if(this.job===j && !this.list) this.toTools(e.code==='permission-denied' ? 'Tool lists are waiting on a one-time update to the Firestore rules.' : 'Could not load the tool lists: '+(e.message||e)); return; }
      if(this.job!==j || this.list || !$('#tfModal').classList.contains('open')) return;      // closed, or something else opened, while it loaded
    }
    L = L.map(l=>ToolReq.full(l, j));
    if(!L.length) return this.none('Nothing has come back from the crew for this job yet.');
    if(L.length===1) return this.open(j, L[0]);
    this.pick(j, L);
  },
  none(why){
    $('#tfBox').innerHTML = this.head('no tool list yet') + `<div class="tfbar"><span>The forms are filled from the crew's tool list. ${esc(why)}</span></div>
      <p class="tfitems">Send the crew the link. When their list comes back, this opens straight to the forms.</p>
      <div class="tfacts"><button class="btn" id="tfCancel">Close</button><button class="btn primary" id="tfGo">Go to the crew link</button></div>`;
    const box = $('#tfBox'); box.oninput = box.onchange = box.onclick = null;
    $('#tfX').onclick = $('#tfCancel').onclick = ()=>this.close(); $('#tfGo').onclick = ()=>this.toTools();
  },
  /* several lists are back: the ones with no forms yet first, then newest first */
  pick(j, L){
    const made = l => (j.toolForms||{})[l.id], split = l => { const s = (j.toolSplit||{})[l.id]||[], n = (l.lines||[]).length;
      const st = (l.lines||[]).filter((i,k)=>s.length===n ? s[k]==='stock' : this.isStock(i)).length, t = n - st;
      return [t ? `${t} tool${t===1?'':'s'}` : '', st ? `${st} shop stock` : ''].filter(Boolean).join(', ') || 'no tools'; };
    L = L.slice().sort((a,b)=>(!!made(a) - !!made(b)) || (this.ms(b.at) - this.ms(a.at)));
    $('#tfBox').innerHTML = this.head(`${L.length} tool lists are back`) + `<div class="ncostep">Which tool list?</div>
      <div class="tfpicks">${L.map((l,i)=>{ const fm = made(l);
        return `<button type="button" class="tfpick ${i===0?'first':''}" data-tfpick="${esc(l.id)}"><span class="t"><span><b>${esc(l.requestedBy||'Crew')}</b> · ${esc(JobChat.when(l.at))}</span><small>${esc(split(l))}${l.dateNeeded?' · needed '+esc(this.usd(l.dateNeeded)):''}${l.done?' · pulled':''}</small></span>
          ${fm ? `<span class="pill done">Forms made ${esc(fdate(String(fm.at).slice(0,10)))}</span>` : `<span class="pill">Forms not made yet</span>`}</button>`; }).join('')}</div>
      <p class="tfitems">A list with no forms yet is at the top, then newest first.</p>
      <div class="tfacts"><button class="btn" id="tfCancel">Cancel</button></div>`;
    const box = $('#tfBox'); box.oninput = box.onchange = null;
    $('#tfX').onclick = $('#tfCancel').onclick = ()=>this.close();
    box.onclick = e=>{ const b = e.target.closest('[data-tfpick]'), l = b && L.find(x=>x.id===b.dataset.tfpick); if(l) this.open(j, l); };
  },
  b64(s){ const b = atob(s), u = new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i] = b.charCodeAt(i); return u.buffer; },
  async build(tpl, cells){
    const ents = Zip.read(this.b64(tpl)), sh = ents.find(x=>x.name==='xl/worksheets/sheet1.xml');
    let xml = await Zip.text(sh);
    for(const [ref, val] of Object.entries(cells)) if(val!=null && String(val)!=='') xml = XL.set(xml, ref, val);
    await Zip.setText(sh, xml);
    return Zip.write(ents);
  },
  truckCells(v){
    const P = ['Contact','Phone','Date','Time','Street','City','Truck'];
    v = Object.assign({}, v);
    if(v.pickFrom==='NONE') P.forEach(x=>v['pick'+x]=''); if(v.delTo==='NONE') P.forEach(x=>v['del'+x]='');
    return {C3:v.pickFrom, F3:v.delTo, A6:v.reqBy, H6:this.usd(v.reqDate), A8:v.jobNo, C8:v.jobName, H8:this.hm(v.reqTime), B10:v.tm, H10:v.sheet,
      C11:v.desc, C12:v.hazards, A15:v.pickContact, G15:v.pickPhone, A17:this.usd(v.pickDate), D17:this.hm(v.pickTime), A19:v.pickStreet, F19:v.pickCity, A21:v.pickTruck,
      A25:v.delContact, G25:v.delPhone, A27:this.usd(v.delDate), D27:this.hm(v.delTime), A29:v.delStreet, F29:v.delCity, A31:v.delTruck};
  },
  /* consumable = on the gang box list's Consumables section (by category or by name) */
  isStock(i){
    if(/^consumables?$/i.test(i.category||'')) return true;
    const cats = (Array.isArray(window.GANGBOX_TOOLS) && window.GANGBOX_TOOLS.length ? window.GANGBOX_TOOLS : GANGBOX_TOOLS_COPY);
    const c = cats.find(c=>/^consumables?$/i.test(c.name));
    return !!(c && c.tools.some(t=>(typeof t==='string'?t:t.name).toLowerCase()===String(i.tool||'').toLowerCase()));
  },
  linesOf(kind){ return (this.list.lines||[]).filter((i,k)=>this.kind[k]===kind); },
  /* SHOP STOCK 1 holds 23 lines (rows 9-31); SS 2-4 hold 22 each (rows 8-29). One workbook = up to 89 lines. */
  async buildStock(v, L, part, parts){
    const ents = Zip.read(this.b64(await ToolTpl.get('stock')));
    const get = n => ents.find(x=>x.name===n);
    const chunks = [L.slice(0,23)]; for(let i=23; i<L.length && chunks.length<4; i+=22) chunks.push(L.slice(i,i+22));
    const pages = chunks.length, date = this.usd(v.reqDate), dreq = this.usd(v.delTo==='NONE'?'':v.delDate), treq = this.hm(v.delTo==='NONE'?'':v.delTime);
    const put = (xml, ref, val)=>{ const m = xml.match(XL.cellRe(ref)); if(!m) throw new Error(`Cell ${ref} is missing from the Shop Stock Ticket.`);
      const st = (m[0].match(/ s="\d+"/)||[''])[0], e = String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const cell = typeof val==='number' ? `<c r="${ref}"${st}><v>${val}</v></c>` : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${e}</t></is></c>`;
      return xml.slice(0,m.index) + cell + xml.slice(m.index+m[0].length); };
    for(let p=0; p<4; p++){
      const sh = get(`xl/worksheets/sheet${p+1}.xml`); if(p>=pages) continue;
      let xml = await Zip.text(sh);
      const H = p===0 ? {C2:v.jobName, K2:v.jobNo, C3:v.ssBy, K3:date, C4:v.ssTaken, K4:dreq, M4:treq, C5:v.ssTo, K5:1, M5:pages}
                      : {C1:v.jobName, K1:v.jobNo, C2:v.ssBy, K2:date, C3:v.ssTaken, K3:dreq, M3:treq, C4:v.ssTo, K4:p+1, M4:pages};
      for(const [r,val] of Object.entries(H)) if(val!=null && val!=='') xml = put(xml, r, val); else if(p>0) xml = put(xml, r, '');
      const r0 = p===0 ? 9 : 8;
      chunks[p].forEach((i,k)=>{ xml = put(xml, 'A'+(r0+k), +i.qty||1); xml = put(xml, 'B'+(r0+k), this.itemText(i)); });
      await Zip.setText(sh, xml);
    }
    // drop the pages that aren't needed
    if(pages<4){
      const drop = new Set(); for(let p=pages+1; p<=4; p++) ['xl/worksheets/sheet'+p+'.xml','xl/worksheets/_rels/sheet'+p+'.xml.rels','xl/drawings/drawing'+p+'.xml','xl/drawings/_rels/drawing'+p+'.xml.rels'].forEach(n=>drop.add(n));
      const wb = get('xl/workbook.xml'), rels = get('xl/_rels/workbook.xml.rels'), ct = get('[Content_Types].xml');
      let w = await Zip.text(wb), r = await Zip.text(rels), c = await Zip.text(ct);
      for(let p=pages+1; p<=4; p++){
        const id = (r.match(new RegExp(`Id="(rId\\d+)"[^>]*Target="worksheets/sheet${p}.xml"`))||[])[1];
        if(id){ w = w.replace(new RegExp(`<sheet [^>]*r:id="${id}"/>`), ''); r = r.replace(new RegExp(`<Relationship Id="${id}"[^>]*/>`), ''); }
        c = c.replace(`<Override PartName="/xl/worksheets/sheet${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`, '')
             .replace(`<Override PartName="/xl/drawings/drawing${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`, '');
      }
      await Zip.setText(wb, w); await Zip.setText(rels, r); await Zip.setText(ct, c);
      const app = get('docProps/app.xml'); if(app) drop.add('docProps/app.xml');
      const rr = get('_rels/.rels'); if(app && rr){ await Zip.setText(rr, (await Zip.text(rr)).replace(/<Relationship [^>]*Target="docProps\/app.xml"\/>/, '')); c = c.replace(/<Override PartName="\/docProps\/app.xml"[^>]*\/>/, ''); await Zip.setText(ct, c); }
      return Zip.write(ents.filter(x=>!drop.has(x.name)));
    }
    return Zip.write(ents);
  },
  /* each tool gets its own serial number, so a tool with qty 3 goes on 3 lines of qty 1 */
  toolRows(){ return this.linesOf('tool').flatMap(i=>Array.from({length:Math.max(1, Math.min(200, +i.qty||1))}, ()=>Object.assign({}, i, {qty:1}))); },
  toolPages(v){
    const L = this.toolRows(), pages = [];
    for(let p=0; p*19 < L.length; p++){
      const c = {D2:v.jobName, H2:v.jobNo, D3:v.crew, H3:this.usd(v.reqDate), D4:v.addr, D5:v.deliv + (L.length>19 ? ` (page ${p+1} of ${Math.ceil(L.length/19)})` : '')};
      L.slice(p*19, p*19+19).forEach((i,k)=>{ c['A'+(9+k)] = +i.qty||1; c['B'+(9+k)] = this.itemText(i); });
      pages.push(c);
    }
    return pages;
  },
  fname(kind, v, p, of){ return `${kind} - ${[v.jobNo, v.jobName].filter(Boolean).join(' ')}`.replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80) + (of>1?` (page ${p} of ${of})`:'') + ` - ${v.reqDate}.xlsx`; },
  async make(){
    const v = this.v, b = this.blanks(), j = this.job, l = this.list;
    if(b.need.length && !await askSure('Some needed answers are blank', `Still blank: ${b.need.map(k=>({tm:'Is job T&M?', sheet:'Put on job timesheet?', delDate:'Date to deliver'})[k]).join(', ')}. Make the forms anyway?`, 'Make them anyway')) return;
    const go = $('#tfGo'); go.disabled = true; go.textContent = 'Making…';
    try{
      const files = [];
      files.push(new File([await this.build(await ToolTpl.get('truck'), this.truckCells(v))], this.fname('Truck Trip Request', v), {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const pages = this.toolPages(v);
      for(const [i,c] of pages.entries()) files.push(new File([await this.build(await ToolTpl.get('tool'), c)], this.fname('Tool Request', v, i+1, pages.length), {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const S = this.linesOf('stock'), sn = Math.ceil(S.length/89);
      for(let i=0; i<sn; i++) files.push(new File([await this.buildStock(v, S.slice(i*89, i*89+89), i+1, sn)], this.fname('Shop Stock Ticket', v, i+1, sn), {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      this.files = files;
      files.forEach((f,i)=>setTimeout(()=>this.download(f), i*400));
      // remember answers for next time
      const can = typeof Cloud==='undefined' || !Cloud.on || Cloud.canEdit();
      if(can){
        j.truckTrip = {tm:v.tm, sheet:v.sheet, delContact:v.delContact, delPhone:v.delPhone, delTruck:v.delTruck, pickFrom:v.pickFrom};
        const spots = Store.settings.truckSpots = Store.settings.truckSpots || {};
        if(v.pickFrom!=='JOB SITE' && v.pickFrom!=='NONE') spots[v.pickFrom] = {contact:v.pickContact, phone:v.pickPhone, street:v.pickStreet, city:v.pickCity, truck:v.pickTruck};
        (j.toolSplit = j.toolSplit || {})[l.id] = this.kind.slice();
        (j.toolForms = j.toolForms || {})[l.id] = {at:new Date().toISOString(), by:(typeof Cloud!=='undefined' && Cloud.email)||''};
      }
      let saved = 0, why = '';
      if(can && JobDocs.avail()) for(const f of files){ try{ await JobDocs.upload(j, f, 'file', 'tool forms'); saved++; }catch(e){ why = JobDocs.why(e); } }
      if(can) changed();
      this.done(saved, why);
    }catch(e){ toast('Could not make the forms: '+(e.message||e)); go.disabled = false; go.textContent = 'Make the forms'; }
  },
  download(f){ const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 20000); },
  email(){
    const v = this.v, job = [v.jobNo, v.jobName].filter(Boolean).join(' ');
    const subject = `Truck trip request: ${job}${v.delDate?` (deliver ${this.usd(v.delDate)})`:''}`;
    const body = `Hi,\n\nPlease see the attached ${this.files.map(f=>f.name.split(' - ')[0]).filter((x,i,a)=>a.indexOf(x)===i).join(', ').replace(/, ([^,]*)$/,' and $1')} for ${job}.\n\n`
      + (v.pickFrom==='NONE' ? 'Pick up from: none\n' : `Pick up from: ${v.pickFrom}${v.pickStreet&&v.pickStreet!==v.pickFrom?', '+v.pickStreet:''}${v.pickCity?', '+v.pickCity:''}\n`)
      + (v.delTo==='NONE' ? 'Deliver to: none\n' : `Deliver to: ${v.delTo}${v.delStreet?', '+v.delStreet:''}${v.delCity?', '+v.delCity:''}\n`
      + `Deliver on: ${this.usd(v.delDate)||'(date not set)'}${v.delTime?' at '+this.hm(v.delTime):''}\n`
      + `Onsite contact: ${[v.delContact, v.delPhone].filter(Boolean).join(', ')||'(not set)'}\n`)
      + `Items: ${v.desc}\n\nThanks,\n${v.reqBy}`;
    location.href = `mailto:${WAREHOUSE_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  },
  done(saved, why){
    const F = this.files||[];
    $('#tfBox').innerHTML = `<div class="tfhead"><div><h3>Forms are ready</h3><p class="tfsum">${F.length} file${F.length>1?'s':''} downloaded${saved?` and saved to this job's Documents`:''}.</p></div><button class="btn ghost sm" id="tfX" aria-label="Close">✕</button></div>
      ${why?`<div class="note qmsg err">Not saved to Documents: ${esc(why)}</div>`:''}
      <div class="tfdone">${F.map((f,i)=>`<div class="drow">${docTag(f.name)}<div class="dmain" style="flex:1;min-width:0;word-break:break-word">${esc(f.name)}</div><button class="btn sm" data-tfdl="${i}">Download again</button></div>`).join('')}</div>
      <div class="note" style="margin-top:12px">The form says to send it to <b>${WAREHOUSE_EMAIL}</b>. Outlook can't attach files from a web page, so drag the downloaded files into the email.</div>
      <div class="tfacts"><button class="btn" id="tfClose">Done</button><button class="btn primary" id="tfMail">✉ Email the warehouse</button></div>`;
    $('#tfX').onclick = $('#tfClose').onclick = ()=>this.close();
    $('#tfMail').onclick = ()=>this.email();
    $('#tfBox').querySelectorAll('[data-tfdl]').forEach(b=>b.onclick=()=>this.download(F[+b.dataset.tfdl]));
  }
};
