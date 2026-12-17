/* ==========================================================================
   FILE LAYER  (Documents\Action Projects on this computer)
   Uses the browser's folder access (Edge / Chrome, file opened directly).
   You pick your Documents folder once; the dashboard remembers it.
     Action Projects\
       _Intake\            <- drop supplier PDFs here (email PDFs land here too)
       _system\            jobs.json (written here), intake-log.json (written by
                           Claude after reading the PDFs), filed-log.json
       SV# - JOB NAME\     created when a job is Awarded, with 8 subfolders
   The dashboard only creates new folders/files and moves PDFs out of _Intake.
   It never touches anything else in Documents.
   ========================================================================== */
const IDB = {
  open(){ return new Promise((res,rej)=>{ const r=indexedDB.open('actionem.files',1); r.onupgradeneeded=()=>r.result.createObjectStore('h'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); },
  async get(k){ const db=await this.open(); return new Promise((res,rej)=>{ const q=db.transaction('h').objectStore('h').get(k); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error); }); },
  async set(k,v){ const db=await this.open(); return new Promise((res,rej)=>{ const t=db.transaction('h','readwrite'); t.objectStore('h').put(v,k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }); }
};
const safeName = s => String(s||'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/\s+/g,' ').trim().replace(/[. ]+$/,'') || 'Unnamed job';
if(typeof window.showDirectoryPicker !== 'function') document.documentElement.classList.add('nofs');
const FileLayer = {
  connected: false, root: null, state: 'off',   // off | unsupported | needs-permission | on
  INTAKE: '_Intake', SYS: '_system', MAT_SUB: '04 Material Quotes & POs',
  subfolders: ['01 Bid Documents','02 Drawings & Specs','03 Change Orders','04 Material Quotes & POs','05 Labor & Timesheets','06 Travel & Receipts','07 Photos','08 Closeout'],
  folderName(job){ return (job.folder && job.folder.name) || safeName((job.sv ? job.sv + ' - ' : '') + job.name); },
  folderPath(job){ return Store.settings.rootFolder + '/' + this.folderName(job); },
  supported(){ return typeof window.showDirectoryPicker === 'function'; },
  async init(){
    if(!this.supported()){ this.state='unsupported'; return; }
    try{
      const h = await IDB.get('root'); if(!h){ this.state='off'; return; }
      this.root = h;
      if(await h.queryPermission({mode:'readwrite'}) === 'granted') await this._on(); else this.state='needs-permission';
    }catch(e){ this.state='off'; }
  },
  /* Must run from a button click. */
  async changeFolder(){ this.state='off'; this.root=null; this.connected=false; return this.connect(); },
  async connect(){
    if(!this.supported()){ toast('Open this file in Edge or Chrome to connect folders'); return false; }
    try{
      if(this.root && this.state==='needs-permission'){
        if(await this.root.requestPermission({mode:'readwrite'}) === 'granted'){ await this._on(); return true; }
        return false;
      }
      let h = await window.showDirectoryPicker({id:'actionprojects', mode:'readwrite', startIn:'documents'});
      if(/^(_intake|_system)$/i.test(h.name) || /^SV\d/i.test(h.name) || /^0\d /.test(h.name)){
        toast(`That's the "${h.name}" folder. Pick the Action Projects folder (inside Documents) instead.`); return false;
      }
      if(h.name !== 'Action Projects') h = await h.getDirectoryHandle('Action Projects', {create:true});
      this.root = h; await IDB.set('root', h).catch(()=>{}); await this._on(); return true;
    }catch(e){ if(e && e.name!=='AbortError') toast('Could not connect: '+(e.message||e)); return false; }
  },
  async useRoot(h){ this.root = h; await this._on(); },          // used by tests
  async _on(){
    await this.root.getDirectoryHandle(this.INTAKE, {create:true});
    await this.root.getDirectoryHandle(this.SYS, {create:true});
    this.connected = true; this.state = 'on';
    await this.cleanupNested().catch(()=>{});
  },
  /* If the folder was once connected to _Intake by mistake, the dashboard made an empty
     "Action Projects" inside it. Remove it, but only if it holds nothing except what the
     dashboard itself writes (empty job folders and its .json files). */
  async cleanupNested(){
    const intake = await this.root.getDirectoryHandle(this.INTAKE);
    let nested; try{ nested = await intake.getDirectoryHandle('Action Projects'); }catch(_){ return; }
    const ours = /^(job|jobs|intake-log|filed-log)\.json$/i;
    const onlyOurs = async d => { for await (const [n,x] of d.entries()){ if(x.kind==='file'){ if(!ours.test(n)) return false; } else if(!await onlyOurs(x)) return false; } return true; };
    if(await onlyOurs(nested)) await intake.removeEntry('Action Projects', {recursive:true});
  },
  async dir(path, create=true){ let d=this.root; for(const p of path) d = await d.getDirectoryHandle(p, {create}); return d; },
  async exists(d, name){ try{ await d.getFileHandle(name); return true; }catch(e){ return false; } },
  async readJSON(path){
    try{ const d = await this.dir(path.slice(0,-1), false); const f = await (await d.getFileHandle(path.at(-1))).getFile(); return JSON.parse(await f.text()); }
    catch(e){ return null; }
  },
  async writeFile(path, data){
    const d = await this.dir(path.slice(0,-1)); const fh = await d.getFileHandle(path.at(-1), {create:true});
    const w = await fh.createWritable(); await w.write(data); await w.close();
  },
  /* Creates <SV# - JOB NAME>\ and its subfolders, only once the job is Awarded. */
  async ensureJobFolder(job){
    job.folder = job.folder || {status:'planned'};
    if(!this.connected || job.bidStatus!=='Awarded') return job.folder;
    try{
      const name = job.folder.status==='created' && job.folder.name ? job.folder.name : safeName((job.sv ? job.sv + ' - ' : '') + job.name);
      const d = await this.dir([name]);
      for(const s of this.subfolders) await d.getDirectoryHandle(s, {create:true});
      if(!await this.exists(d,'job.json')) await this.writeFile([name,'job.json'], JSON.stringify({id:job.id, sv:job.sv, name:job.name, awardDate:job.awardDate, createdBy:'Action Project PRO', createdAt:new Date().toISOString()}, null, 2));
      job.folder = {status:'created', name, at: job.folder.at || today()};
    }catch(e){ job.folder = {status:'error', msg:String(e.message||e)}; }
    return job.folder;
  },
  /* _system\jobs.json tells Claude which jobs exist, so PDFs can be matched. */
  _t: null,
  scheduleIndex(){ if(!this.connected) return; clearTimeout(this._t); this._t = setTimeout(()=>this.writeIndex().catch(()=>{}), 800); },
  async writeIndex(){
    const jobs = Store.jobs.map(j=>({id:j.id, sv:j.sv, jobNo:jnum(j), name:j.name, status:j.bidStatus, awardDate:j.awardDate||'', folder: j.folder&&j.folder.status==='created' ? j.folder.name : '',
      quoteNos: [...j.materials.map(m=>m.quote), ...(j.quotes||[]).map(q=>q.quote)].filter(Boolean)}));
    await this.writeFile([this.SYS,'jobs.json'], JSON.stringify({updatedAt:new Date().toISOString(), jobs}, null, 2));
  }
};
