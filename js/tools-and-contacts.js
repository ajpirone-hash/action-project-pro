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
  adds(l){ return (((Store.get(this.jobFor)||{}).toolAdds||{})[l.id]) || []; },
  full(l){
    const A = this.adds(l); if(!A.length) return l;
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
   Fills the company's TOOL AND EQUIPMENT REQUISITION and TRUCK TRIP REQUEST (.xlsx, the blank copies come from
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
      delTo: 'JOB SITE', delContact: tt.delContact || l.requestedBy || '', delPhone: tt.delPhone||'', delDate: l.dateNeeded||'', delTime: '',
      delStreet: st, delCity: city, delTruck: tt.delTruck||''
    };
  },
  /* where each answer came from, for the little label next to it */
  known: {ssBy:'tool list', ssTo:'tool list', crew:'tool list', jobNo:'job', jobName:'job', addr:'tool list', desc:'tool list', reqDate:'today', reqTime:'now', reqBy:'you', delContact:'tool list', delDate:'tool list', delStreet:'tool list', delCity:'tool list', deliv:'tool list', pickStreet:'saved', pickFrom:'default', delTo:'default'},
  NEED: ['tm','sheet','delDate'],          // the form says these must be answered
  open(j, l){
    this.job = j; this.list = l; this.v = this.start(j, l);
    const saved = ((j.toolSplit||{})[l.id]) || [];
    this.kind = (l.lines||[]).map((i,k)=>saved.length===(l.lines||[]).length ? saved[k] : (this.isStock(i) ? 'stock' : 'tool'));
    this.draw(); $('#tfModal').classList.add('open');
    $('#tfModal').onclick = e=>{ if(e.target.id==='tfModal') this.close(); };
  },
  close(){ $('#tfModal').classList.remove('open'); },
  fld(k, label, type='text', extra=''){
    const v = this.v[k] ?? '', blank = String(v).trim()==='', src = !blank && this.known[k] && this.srcOK(k) ? this.known[k] : (blank ? (this.NEED.includes(k) ? 'needed' : 'fill in if known') : 'saved');
    const cls = blank ? 'need' : (this.known[k] && this.srcOK(k) ? 'known' : '');
    const lab = `<label for="tf_${k}">${label}<span class="src">${esc(src)}</span></label>`;
    let ctl;
    if(type==='yn') ctl = `<div class="yn" role="radiogroup" aria-label="${esc(label)}">${['Yes','No'].map(o=>`<label><input type="radio" name="tf_${k}" value="${o}" ${v===o?'checked':''} data-tf="${k}"> ${o}</label>`).join('')}</div>`;
    else if(type==='place') ctl = `<select id="tf_${k}" data-tf="${k}">${TRUCK_PLACES.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>`;
    else if(type==='area') ctl = `<textarea id="tf_${k}" data-tf="${k}" rows="2" ${extra}>${esc(v)}</textarea>`;
    else ctl = `<input id="tf_${k}" data-tf="${k}" type="${type}" value="${esc(v)}" ${extra}>`;
    return `<div class="f ${cls} ${type==='area'?'wide':''}" data-tff="${k}">${type==='yn'?`<label>${label}<span class="src">${esc(src)}</span></label>`:lab}${ctl}</div>`;
  },
  srcOK(k){ const s = this.start(this.job, this.list); return String(this.v[k]??'')===String(s[k]??''); },
  blanks(){ const all = ['tm','sheet','hazards','pickContact','pickPhone','pickDate','pickTime','pickStreet','pickCity','pickTruck','delContact','delPhone','delDate','delTime','delStreet','delCity','delTruck'];
    const off = k => (k.startsWith('pick') && this.v.pickFrom==='NONE') || (k.startsWith('del') && this.v.delTo==='NONE');
    const blank = k => !off(k) && !String(this.v[k]??'').trim();
    return {all: all.filter(blank), need: this.NEED.filter(blank)}; },
  bar(){ const b = this.blanks();
    return `<div class="tfbar" id="tfBar">${b.all.length ? `<span><b>${b.all.length}</b> answer${b.all.length===1?'':'s'} still blank${b.need.length?`, <b>${b.need.length}</b> needed`:''}.</span>` : '<span>✓ Every box is filled.</span>'}
      <span class="tfkey"><i class="k"></i>filled from the tool list or job</span><span class="tfkey"><i class="n"></i>needs your answer</span></div>`; },
  draw(){
    const j = this.job, l = this.list, f = this.fld.bind(this), n = (l.lines||[]).length;
    const nS = this.kind.filter(k=>k==='stock').length, nT = this.toolRows().length;
    $('#tfBox').innerHTML = `<div class="tfhead"><div><h3>Warehouse forms</h3>
        <p class="tfsum">${esc([jid(j), j.name].filter(Boolean).join(' '))} · ${esc(l.requestedBy||'Crew')}'s list from ${esc(JobChat.when(l.at))}</p></div>
        <button class="btn ghost sm" id="tfX" aria-label="Close">✕</button></div>
      <div class="note">Fills in the <b>Truck Trip Request</b>, the <b>Tool &amp; Equipment Requisition</b> (tools) and the <b>Shop Stock Ticket</b> (consumables). Boxes the tool list already answers are filled in; the rest are yours to fill.</div>
      ${this.bar()}
      <div class="ncostep">1 · Request</div>
      <div class="form">
        ${f('reqBy','Requested by (truck trip)')}${f('crew','Requested by (tool list)')}
        ${f('reqDate','Date of request','date')}${f('reqTime','Time of request','time')}
        ${f('jobNo','Job #')}${f('jobName','Job site name (deliver to)')}
        ${f('tm','Is job T&amp;M?','yn')}${f('sheet',"Put on job timesheet for customer's signature?",'yn')}
        ${f('desc','Description of items to be transported','area')}
        ${f('hazards','Potential hazards (chemicals, sharp / jagged edges, etc.)','area','placeholder="e.g. None, or: grinder discs, cutting blades"')}
      </div>
      <div class="ncostep">2 · Pick up from</div>
      <div class="form">
        ${f('pickFrom','Pick up from','place')}${this.v.pickFrom==='NONE' ? `<div class="f wide note">No pickup, so the Pick Up From part of the form is left blank.</div>` : `${f('pickContact','Onsite contact name')}${f('pickPhone','Phone #','tel')}
        ${f('pickDate','Date to pick up','date')}${f('pickTime','Time to pick up','time')}
        ${f('pickStreet','Pickup street address')}${f('pickCity','Pickup city, state, zip')}
        ${f('pickTruck','Type of truck / loading (dock height? ground only? forklift?)','area')}`}
      </div>
      <div class="ncostep">3 · Deliver to</div>
      <div class="form">
        ${f('delTo','Deliver to','place')}${this.v.delTo==='NONE' ? `<div class="f wide note">No delivery, so the Deliver To part of the form is left blank.</div>` : `${f('delContact','Onsite contact name')}${f('delPhone','Phone #','tel')}
        ${f('delDate','Date to deliver','date')}${f('delTime','Time to deliver','time')}
        ${f('delStreet','Delivery street address')}${f('delCity','Delivery city, state, zip')}
        ${f('delTruck','Type of truck / loading (dock height? ground only? forklift?)','area')}`}
      </div>
      <div class="ncostep">4 · Which form each line goes on</div>
      <div class="note" style="margin-bottom:6px">Tools go on the Tool Request. Consumables (the gang box list's Consumables section) go on the Shop Stock Ticket. Tap to switch any line.</div>
      <div class="tfsplit">${(l.lines||[]).map((i,k)=>`<div class="tfsrow"><span class="tfsn"><b>${esc(i.qty)} ×</b> ${esc(this.itemText(i))}</span><span class="seg" role="group" aria-label="Form for ${esc(i.tool)}"><button type="button" class="${this.kind[k]==='tool'?'on':''}" data-tfk="${k}" data-v="tool">Tool request</button><button type="button" class="${this.kind[k]==='stock'?'on':''}" data-tfk="${k}" data-v="stock">Shop stock</button></span></div>`).join('')}</div>
      ${nT ? `<div class="ncostep">5 · Tool &amp; Equipment Requisition (${nT} line${nT===1?'':'s'}, one per tool for serial #s)</div>
      <div class="form">${f('addr','Job address')}${f('deliv','Delivery instructions','area')}</div>
      ${nT>19?`<p class="tfitems"><b>More than 19 tools, so it makes ${Math.ceil(nT/19)} pages.</b></p>`:''}` : ''}
      ${nS ? `<div class="ncostep">${nT?6:5} · Shop Stock Ticket (${nS} line${nS===1?'':'s'})</div>
      <div class="form">${f('ssBy','Ordered by')}${f('ssTaken','Taken by (warehouse)')}${f('ssTo','Deliver to','area')}</div>
      <p class="tfitems">Date required and time required come from Date / Time to deliver above.${nS>89?` <b>More than 89 lines, so it makes ${Math.ceil(nS/89)} tickets.</b>`:''}</p>` : ''}
      <div class="tfacts"><button class="btn" id="tfCancel">Cancel</button><button class="btn primary" id="tfGo">Make the forms</button></div>`;
    this.wire();
  },
  wire(){
    $('#tfX').onclick = $('#tfCancel').onclick = ()=>this.close();
    const box = $('#tfBox');
    box.querySelectorAll('[data-tf]').forEach(el=>{
      const k = el.dataset.tf;
      const upd = ()=>{
        this.v[k] = el.type==='radio' ? (el.checked ? el.value : this.v[k]) : el.value;
        if(k==='pickFrom' || k==='delTo') return this.placeChanged(k);
        const w = box.querySelector(`[data-tff="${k}"]`), blank = !String(this.v[k]??'').trim();
        if(w){ const known = !blank && this.known[k] && this.srcOK(k);
          w.classList.toggle('need', blank); w.classList.toggle('known', !!known);
          const s = w.querySelector('.src'); if(s) s.textContent = blank ? (this.NEED.includes(k)?'needed':'fill in if known') : known ? this.known[k] : 'typed'; }
        $('#tfBar').outerHTML = this.bar();
      };
      el.oninput = el.onchange = upd;
    });
    $('#tfGo').onclick = ()=>this.make();
    box.querySelectorAll('[data-tfk]').forEach(b=>b.onclick=()=>{ this.kind[+b.dataset.tfk] = b.dataset.v; const keep = box.scrollTop; this.draw(); $('#tfBox').scrollTop = keep; });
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
    else { if(v.delTo==='JOB SITE'){ v.delStreet = st; v.delCity = city; v.delContact = (this.job.truckTrip||{}).delContact || this.list.requestedBy || ''; if(!v.delDate) v.delDate = this.list.dateNeeded||''; }
      else { const sp = this.spot(v.delTo); v.delStreet = sp.street || (v.delTo==='ACTION WAREHOUSE' ? 'ACTION WAREHOUSE' : ''); v.delCity = sp.city||''; v.delContact = sp.contact||''; v.delPhone = sp.phone||''; } }
    const keep = $('#tfBox').scrollTop; this.draw(); $('#tfBox').scrollTop = keep;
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
