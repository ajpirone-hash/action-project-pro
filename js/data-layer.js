/* ==========================================================================
   DATA LAYER
   Everything the UI reads or writes goes through `Store`, and Store persists
   through a pluggable adapter. Today: LocalAdapter (browser storage).
   Later: swap in a GoogleDriveAdapter or LocalFolderAdapter with the same
   load()/save() shape. No UI code has to change.
   ========================================================================== */
const SEED = [];

const DEFAULT_SETTINGS = {
  otMultiplier: 1.5,
  insuranceTaxes: 0.27,      // added on top of wages
  hotelRate: 200,
  perDiem: 75,
  rootFolder: 'Documents/Action Projects',
  // Recap defaults (from the 2026 RECAP template). Each bid can override them.
  recap: { consumablesPerMH: 3, consumablesLump: 0, salesTax: 8.9, matOP: 20, labOP: 20, subOP: 20, cleanup: 0, toolTruckPerDay: 100, interOffice: 200, escHours: 0, escRate: 2.5 },
  laborRates: [
    {cls:'Project Manager / Supervision', st:131.60, hw:17.51},
    {cls:'General Foreman',  st:46.73, hw:17.51},
    {cls:'Foreman',          st:45.48, hw:17.51},
    {cls:'Journeyman',       st:43.23, hw:17.51},
    {cls:'Helper',           st:16.00, hw:2.70},
    {cls:'1st Yr Apprentice',st:null, pctJ:0.50, hw:11.55},
    {cls:'2nd Yr Apprentice',st:null, pctJ:0.55, hw:11.55},
    {cls:'3rd Yr Apprentice',st:null, pctJ:0.60, hw:11.55},
    {cls:'4th Yr Apprentice',st:null, pctJ:0.70, hw:11.55},
    {cls:'5th Yr Apprentice',st:null, pctJ:0.80, hw:11.55},
  ]
};

const LocalAdapter = {
  key: 'actionem.bidtracker.v1',
  mem: null,
  load(){
    try{ const s = localStorage.getItem(this.key); return s ? JSON.parse(s) : null; }
    catch(e){ return this.mem; }
  },
  save(data){
    try{ localStorage.setItem(this.key, JSON.stringify(data)); }
    catch(e){ this.mem = data; }
  }
};

/* Fills in any field a job is missing, so older saved data and backups keep working. */
/* v0.33 job numbers: once a job is awarded the company gives it a job number.
   j.jobNo becomes the main ID people see; j.sv stays as it was, so everything
   that keys off the SV # (folders, material moves, quote PDFs, chat, tool
   requests, change orders, recap import, PDF intake) keeps working. */
const jnum = j => String((j && j.jobNo) || '').trim();
const jid = j => jnum(j) || (j && j.sv) || '';                  // main ID: job # if set, else SV #
const jidLabel = j => jnum(j) ? 'Job ' + jnum(j) : ((j && j.sv) || '');
const idHTML = (j, none='No SV # yet') => jnum(j) ? `<span class="jno">Job ${esc(jnum(j))}</span>${j.sv?` <span class="svsec">${esc(j.sv)}</span>`:''}` : (esc(j.sv) || none);
const sameJobRef = (j, ref) => { const k = normKey(ref); return !!k && (normKey(j.sv)===k || (!!jnum(j) && normKey(jnum(j))===k)); };
function normalizeJob(j){
  const s = (typeof Store!=='undefined' && Store.settings) || DEFAULT_SETTINGS;
  return Object.assign({sv:'', name:'', priority:'Normal', estStatus:'Not Started', startDate:'', sentDate:'', pct:0, notes:'',
    bidTotal:0, bidStatus:'Estimating', awardDate:'', federal:false, parentId:null, revisions:[], bidBond:{req:'No', pct:20},
    changeOrders:[], materials:[], materialItems:[], labor:[], travel:[], quotePdfs:[], docFiles:[], completedDate:'',
    quotes:[], subs:[], rentals:[], estLabor:[], estOther:[],
    markup:{}}, j, {markup: Object.assign({}, DEFAULT_SETTINGS.recap, s.recap, j.markup||{})});
}
const Store = {
  jobs: [], settings: null, trash: [],
  init(saved = LocalAdapter.load()){
    if(saved){ this.jobs = saved.jobs; this.settings = Object.assign(structuredClone(DEFAULT_SETTINGS), saved.settings); }
    else { this.jobs = structuredClone(SEED); this.settings = structuredClone(DEFAULT_SETTINGS); }
    this.trash = (saved && saved.trash) || [];
    this.intake = Object.assign({assign:{}, filed:[]}, saved && saved.intake);
    this.jobs = this.jobs.map(normalizeJob); this.purgeTrash(); this.save();
  },
  intake: {assign:{}, filed:[]},
  save(){ if(typeof Cloud!=='undefined' && Cloud.on) Cloud.save(); else LocalAdapter.save({version:1, savedAt:new Date().toISOString(), jobs:this.jobs, settings:this.settings, trash:this.trash, intake:this.intake}); if(typeof FileLayer!=='undefined') FileLayer.scheduleIndex(); },
  /* Recently deleted: items stay 30 days, then are removed for good. */
  TRASH_DAYS: 30,
  trashJob(j){ this.jobs.forEach(x=>{ if(x.parentId===j.id) x.parentId=null; }); this.jobs = this.jobs.filter(x=>x.id!==j.id); this.trash.unshift({tid:'t'+Date.now()+Math.random().toString(36).slice(2,6), kind:'job', deletedAt:Date.now(), job:j}); this.save(); },
  trashLine(j, L, idx){ const row = j[L.key].splice(idx,1)[0]; this.trash.unshift({tid:'t'+Date.now()+Math.random().toString(36).slice(2,6), kind:'line', deletedAt:Date.now(), jobId:j.id, jobName:j.name, sv:j.sv, key:L.key, label:L.label, row}); this.save(); },
  /* v0.67: several lines at once, one save. Returns what Undo needs. */
  trashLines(j, L, rows){
    const list = j[L.key], now = Date.now();
    const out = rows.map(r=>({row:r, idx:list.indexOf(r)})).filter(x=>x.idx>=0).sort((a,b)=>a.idx-b.idx);
    out.forEach((x,n)=>{ x.tid = 't'+now+n+Math.random().toString(36).slice(2,6);
      this.trash.unshift({tid:x.tid, kind:'line', deletedAt:now, jobId:j.id, jobName:j.name, sv:j.sv, key:L.key, label:L.label, row:x.row}); });
    const gone = new Set(out.map(x=>x.row)); j[L.key] = list.filter(r=>!gone.has(r));
    this.save(); return out;
  },
  undoTrashLines(j, L, out){
    const live = out.filter(x=>this.trash.some(t=>t.tid===x.tid));
    const tids = new Set(live.map(x=>x.tid)); this.trash = this.trash.filter(t=>!tids.has(t.tid));
    live.forEach(x=>j[L.key].splice(Math.min(x.idx, j[L.key].length), 0, x.row));
    this.save(); return live.length;
  },
  daysLeft(it){ return Math.max(0, Math.ceil(this.TRASH_DAYS - (Date.now()-it.deletedAt)/864e5)); },
  purgeTrash(){ const cut = Date.now() - this.TRASH_DAYS*864e5; this.trash = this.trash.filter(it=>it.deletedAt > cut); },
  restore(tid){
    const it = this.trash.find(x=>x.tid===tid); if(!it) return 'gone';
    if(it.kind==='job'){ if(this.get(it.job.id)) it.job.id += '-restored'; this.jobs.unshift(normalizeJob(it.job)); }
    else { const j = this.get(it.jobId); if(!j) return 'nojob'; j[it.key].push(it.row); }
    this.trash = this.trash.filter(x=>x.tid!==tid); this.save(); return 'ok';
  },
  forget(tid){ this.trash = this.trash.filter(x=>x.tid!==tid); this.save(); },
  /* v0.97: files saved online (quote PDFs, job documents) that only these deleted items still point to.
     A file a live job or another deleted item still uses is left alone. */
  trashFiles(items){
    const grab = (o, set, seen=new Set()) => { if(!o || typeof o!=='object' || seen.has(o)) return set; seen.add(o);
      if(typeof o.path==='string' && /^(quotes|docs)\//.test(o.path)) set.add(o.path);
      for(const v of (Array.isArray(o) ? o : Object.values(o))) if(v && typeof v==='object') grab(v, set, seen);
      return set; };
    const mine = new Set(); items.forEach(it=>grab(it, mine));
    if(!mine.size) return [];
    const gone = new Set(items), used = new Set();
    this.jobs.forEach(j=>grab(j, used)); this.trash.forEach(t=>{ if(!gone.has(t)) grab(t, used); });
    return [...mine].filter(p=>!used.has(p));
  },
  /* Removes items for good, online files first. An item whose file could not be removed stays so it can be tried again. */
  async forgetForGood(items){
    const online = typeof Cloud!=='undefined' && Cloud.on && Cloud.storage, bad = new Set(); let files = 0;
    for(const p of this.trashFiles(items)){
      if(!online){ if(typeof Cloud!=='undefined' && Cloud.on) bad.add(p); continue; }   // not signed in to the shared app: no online files to reach
      try{ await Cloud.storage.ref(p).delete(); files++; }
      catch(err){ if(err && err.code==='storage/object-not-found') files++; else bad.add(p); }
    }
    const kept = bad.size ? new Set(items.filter(it=>this.trashFiles([it]).some(p=>bad.has(p)))) : new Set();
    const out = new Set(items.filter(it=>!kept.has(it)));
    this.trash = this.trash.filter(t=>!out.has(t)); this.save();
    return {gone:out.size, kept:kept.size, files};
  },
  get(id){ return this.jobs.find(j=>j.id===id); }
};
