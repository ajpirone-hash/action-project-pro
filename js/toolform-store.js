/* Where the three blank warehouse forms live (Truck Trip Request, Tool & Equipment Requisition, Shop Stock Ticket).
   Blank company forms don't belong in the public code, so they live in Firebase next to the quote letter, recap and RFI blanks:
     ws/<workspace>/files/toolform-meta  {at, by, from}
     ws/<workspace>/files/toolform-truck | toolform-stock | toolform-tool  {b64}   (each an Excel workbook, base64)
   and a copy is kept on each device (IDB 'toolformTpl') so the forms can still be made with no signal.
   History: up to v1.12 they rode inside the app's code (js/toolform-templates.js). v1.15 copied them into Firebase the first
   time someone who can edit opened the app. v1.16 took the copy in the code away, so Firebase is now the only source.
   The app never writes, replaces or deletes these four docs. */
const ToolTpl = {
  KINDS: ['truck', 'stock', 'tool'], mem: null,
  cloud(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready ? Cloud.ws.collection('files') : null; },
  ok(t){ return !!t && this.KINDS.every(k=>typeof t[k]==='string' && t[k].length > 1000); },
  keep(t){ this.mem = t; if(typeof IDB!=='undefined') IDB.set('toolformTpl', t).catch(()=>{}); return t; },
  async local(){ return typeof IDB!=='undefined' ? await IDB.get('toolformTpl').catch(()=>null) : null; },
  /* have = the copy this device already holds. When Firebase holds the same one (same 'at'), the three big docs are not read again. */
  async fromCloud(src, have){
    const col = this.cloud(); if(!col) return null;
    const meta = await col.doc('toolform-meta').get(src ? {source:src} : undefined); if(!meta.exists) return null;
    const at = meta.data().at;
    if(this.ok(have) && have.at===at) return have;
    const t = {at};
    for(const k of this.KINDS){ const d = await col.doc('toolform-' + k).get(); if(!d.exists) return null; t[k] = d.data().b64; }
    return this.ok(t) ? t : null;
  },
  async all(){
    if(this.ok(this.mem)) return this.mem;
    let t = await this.local();
    if(this.ok(t)) return this.mem = t;
    t = await this.fromCloud().catch(()=>null);
    if(this.ok(t)) return this.keep(t);
    throw new Error('The blank warehouse forms could not be loaded. Check your connection and try again.');
  },
  async get(kind){ return (await this.all())[kind]; },
  /* Runs once the app has opened for someone who can edit (js/cloud.js). Keeps this device's copy in step with Firebase, so the
     forms can be made later with no signal. It only reads. The name is from v1.15, when it also made the one-time copy. */
  async migrate(){
    const col = this.cloud(); if(!col || !Cloud.canEdit()) return 'skip';
    try{
      const mine = await this.local(), inCloud = await this.fromCloud('server', mine);
      if(!inCloud) return 'none';
      if(inCloud!==mine) this.keep(inCloud); else this.mem = mine;
      return 'there';
    }catch(e){ console.warn('warehouse forms:', (e && e.message) || e); return 'failed'; }
  }
};
