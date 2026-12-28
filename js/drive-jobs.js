/* v1.18 Google Drive for jobs: one folder per job in the owner's "Action Jobs" Drive folder, and walkthrough photos saved in it.
   Nothing here talks to Drive directly. A small Google script, set up once by the owner, does that; this file only calls it.
   The script's address is NOT in the code (the repo is public). The owner pastes it into Rates & settings, and it is kept
   with the other settings in Firebase (Store.settings.driveUrl). With no address saved, none of this shows and nothing is sent.
   - A new job (New bid, or "New job" in the walkthrough) asks the script for its folder. A folder already there is used.
     With no signal, or if Google doesn't answer, the job is still made; the folder is asked for again later (j.driveWait).
   - On the job: j.drive = {id, url, name, at}. A change order uses its main job's folder.
   - Photos: js/walk-photos.js shrinks and queues them; here they are sent with the signed-in person's own sign-in,
     which the script checks against the app's Firebase rules. The answer keeps {k, i (Drive file id), v (tiny preview)}.
   - In a "view as" view nothing is sent: no folder is asked for and the camera buttons don't show. */
(function(){
const cloudOn = () => typeof Cloud!=='undefined' && Cloud.on && Cloud.ready;
const inView = () => !!(window.ViewAs && ViewAs.on && ViewAs.on());
const url = () => String((typeof Store!=='undefined' && Store.settings && Store.settings.driveUrl) || '').trim();
const top = j => (typeof folderJob==='function' && folderJob(j)) || j;
const DJ = window.DriveJobs = {busy:{}, why:{}, sizes:{}};
DJ.url = url;
DJ.on = () => cloudOn() && !inView() && WalkPhotos.okUrl(url());
DJ.canPhoto = () => DJ.on() && Cloud.canEdit();
/* 'off' (not set up) | 'made' | 'busy' | 'wait' (asked for, not made yet) | 'none' */
DJ.state = j => { const F = top(j); return F.drive ? 'made' : !DJ.on() ? 'off' : DJ.busy[F.id] ? 'busy' : F.driveWait ? 'wait' : 'none'; };
DJ.folder = j => top(j).drive || null;
DJ.reason = j => DJ.why[top(j).id] || '';       // why the last try failed, when Google answered and said no
async function who(F){ return {idToken: await Cloud.auth.currentUser.getIdToken(), jobId: F.id, name: F.name || '', sv: F.sv || ''}; }
function changed(){ try{ if(window.Walk && Walk.refresh) Walk.refresh(true); }catch(_){} }
function wait(F){ if(!F.driveWait){ F.driveWait = 1; Store.save(); } }

/* find or make the job's Drive folder. Never throws: a job must be usable whether or not Drive answers. */
DJ.ensure = async function(j, say){
  const F = top(j);
  if(F.drive || !DJ.on() || !Cloud.canEdit() || DJ.busy[F.id]) return F.drive || null;
  if(navigator.onLine===false){ wait(F); changed(); return null; }
  DJ.busy[F.id] = true; delete DJ.why[F.id]; changed();
  try{
    const a = await WalkPhotos.call(url(), Object.assign({do:'folder'}, await who(F)));
    if(!a || !a.ok) throw new Error((a && a.why) || 'Google did not make the folder');
    F.drive = {id: String(a.id), url: String(a.url), name: String(a.name||''), at: new Date().toISOString()}; delete F.driveWait; Store.save();
    if(say && typeof toast==='function') toast(a.made ? 'Google Drive folder made: ' + F.drive.name : 'Using the Google Drive folder already there: ' + F.drive.name);
  }catch(e){ if(!(e instanceof TypeError)) DJ.why[F.id] = String(e && e.message || e).slice(0, 160); wait(F); }   // a TypeError is the browser saying it could not reach Google at all
  finally{ delete DJ.busy[F.id]; changed(); }
  return F.drive || null;
};
DJ.newJob = function(j){ if(DJ.on() && Cloud.canEdit()) DJ.ensure(j, true); };
/* folders that were asked for with no signal */
DJ.retry = async function(){
  if(!DJ.on() || !Cloud.canEdit() || navigator.onLine===false) return;
  for(const j of Store.jobs.filter(x=>x.driveWait && !x.drive && !x.deleted).slice(0, 8)) await DJ.ensure(j);
};

/* ----- photos on a walkthrough question ----- */
DJ.addPhoto = async function(j, it, file){
  const F = top(j), by = (Cloud.nameOf ? Cloud.nameOf(Cloud.email) : Cloud.email) || '';
  const p = await WalkPhotos.add({file, scope:'job:' + F.id, qid: it.id, label: it.q, by, extra:{jid: j.id}});
  DJ.sizes[p.k] = [p.before, p.after];
  return {k: p.k, v: p.v};
};
DJ.drain = function(j){
  const F = top(j);
  return WalkPhotos.drain({scope:'job:' + F.id, url: url(), who: ()=>who(F),
    done(rec, a){ const J = Store.get(rec.jid) || j, e = (((J.walk||{}).ans||{})[rec.qid] || {}).p;
      const x = e && e.find(p=>p.k===rec.k); if(x){ x.i = String(a.id); delete x.e; Store.save(); }
      changed(); },
    refused(rec){ const J = Store.get(rec.jid) || j, e = (((J.walk||{}).ans||{})[rec.qid] || {}).p, x = e && e.find(p=>p.k===rec.k); if(x){ x.e = rec.err; } changed(); }});
};
DJ.drainAll = async function(){
  if(!DJ.canPhoto()) return;
  const ids = [...new Set((await WalkPhotos.all()).map(r=>r.scope).filter(s=>/^job:/.test(s)).map(s=>s.slice(4)))];
  for(const id of ids){ const j = Store.get(id); if(j) await DJ.drain(j); }
};
DJ.dropPhoto = k => WalkPhotos.del(k);

/* ----- the owner's card in Rates & settings ----- */
DJ.card = function(){
  if(!cloudOn() || Cloud.role!=='owner' || inView()) return;
  const box = document.querySelector('#settingsBox'); if(!box || document.querySelector('#driveCard')) return;
  const esc2 = s => String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const d = document.createElement('div'); d.id = 'driveCard';
  d.innerHTML = `<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Google Drive for job folders and photos</h4>
    <div class="note">Each new job gets a folder in your "Action Jobs" Google Drive folder, and walkthrough photos are saved there. Paste the web address Google gave you when you set up the photo script. Leave it empty to switch this off.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input id="driveUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="${esc2(url())}" style="flex:1 1 260px;min-width:0" aria-label="Google script web address">
      <button type="button" class="btn sm primary" id="driveSave">Save</button><button type="button" class="btn sm" id="driveTest">Test</button></div>
    <div class="note" id="driveMsg" role="status" style="margin-top:6px">${url() ? 'On.' : 'Off. No address saved.'}</div>`;
  box.insertBefore(d, box.lastElementChild);
  const inp = d.querySelector('#driveUrl'), msg = t => { d.querySelector('#driveMsg').textContent = t; };
  d.querySelector('#driveSave').onclick = ()=>{
    const v = inp.value.trim();
    if(v && !WalkPhotos.okUrl(v)) return msg('That is not a Google script web address. It starts with https://script.google.com/macros/s/ and ends with /exec.');
    Store.settings.driveUrl = v; Store.save(); msg(v ? 'Saved. Job folders and photo buttons are on.' : 'Saved. Switched off.');
    if(v){ DJ.retry(); DJ.drainAll(); }
  };
  d.querySelector('#driveTest').onclick = async ()=>{
    const v = inp.value.trim(); if(!WalkPhotos.okUrl(v)) return msg('Paste the address first.');
    msg('Asking Google…');
    try{ const r = await fetch(v, {redirect:'follow'}), a = await r.json(); msg(a && a.ok ? '✓ The script answered. Press Save if you have not yet.' : 'The script answered, but not the way this app expects. Check that the newest script code is deployed.'); }
    catch(e){ msg("Could not reach the script. Check the address, and that it was deployed with access set to Anyone."); }
  };
};
(function(){
  const b = document.querySelector('#btnSettings'); if(!b) return;
  const _s = b.onclick; b.onclick = function(){ if(_s) _s.apply(this, arguments); setTimeout(()=>DJ.card(), 0); };
})();
/* once the data is in: folders and photos that were waiting. And again whenever the signal comes back. */
const kick = ()=>{ DJ.retry().then(()=>DJ.drainAll()).catch(()=>{}); };
const iv = setInterval(()=>{ if(cloudOn()){ clearInterval(iv); setTimeout(kick, 4000); } }, 1000); setTimeout(()=>clearInterval(iv), 120000);
window.addEventListener('online', ()=>setTimeout(kick, 1500));
})();
