/* v1.15 Where the three blank warehouse forms live (Truck Trip Request, Tool & Equipment Requisition, Shop Stock Ticket).
   They used to ride inside the app's code (js/toolform-templates.js, loaded on every visit). Blank company forms don't
   belong in the public code, so they now live in Firebase next to the quote letter, recap and RFI blanks:
     ws/<workspace>/files/toolform-meta  {at, by, from}
     ws/<workspace>/files/toolform-truck | toolform-stock | toolform-tool  {b64}
   and a copy is kept on each device (IDB 'toolformTpl') so the forms can still be made with no signal.
   Moving them takes two versions, so nobody is ever without the forms:
     v1.15 (this one): the app no longer loads the forms on every visit. The first time someone who can edit opens the
       app, it copies the forms into Firebase (migrate). js/toolform-templates.js stays as the fallback until then.
     next version: once the copy is in Firebase, js/toolform-templates.js is deleted from the repo and fromCode() goes with it. */
const ToolTpl = {
  KINDS: ['truck', 'stock', 'tool'], mem: null,
  cloud(){ return typeof Cloud!=='undefined' && Cloud.on && Cloud.ready ? Cloud.ws.collection('files') : null; },
  ok(t){ return !!t && this.KINDS.every(k=>typeof t[k]==='string' && t[k].length > 1000); },
  keep(t){ this.mem = t; if(typeof IDB!=='undefined') IDB.set('toolformTpl', t).catch(()=>{}); return t; },
  async local(){ return typeof IDB!=='undefined' ? await IDB.get('toolformTpl').catch(()=>null) : null; },
  async fromCloud(src){
    const col = this.cloud(); if(!col) return null;
    const meta = await col.doc('toolform-meta').get(src ? {source:src} : undefined); if(!meta.exists) return null;
    const t = {at: meta.data().at};
    for(const k of this.KINDS){ const d = await col.doc('toolform-' + k).get(); if(!d.exists) return null; t[k] = d.data().b64; }
    return this.ok(t) ? t : null;
  },
  /* the fallback while the copy in the app's code still exists (see the note at the top) */
  async fromCode(){
    if(typeof TOOLFORM_TPL==='undefined'){
      const v = (document.querySelector('meta[name="app-version"]')||{}).content || 'dev';
      await new Promise((ok, no)=>{ const s = document.createElement('script'); s.src = 'js/toolform-templates.js?v=' + encodeURIComponent(v); s.onload = ok; s.onerror = ()=>no(new Error('could not load the forms')); document.head.appendChild(s); });
    }
    return typeof TOOLFORM_TPL!=='undefined' ? Object.assign({at:'code'}, TOOLFORM_TPL) : null;
  },
  async all(){
    if(this.ok(this.mem)) return this.mem;
    let t = await this.local();
    if(this.ok(t)) return this.mem = t;
    t = await this.fromCloud().catch(()=>null);
    if(this.ok(t)) return this.keep(t);
    t = await this.fromCode().catch(()=>null);
    if(this.ok(t)) return this.mem = t;
    throw new Error('The blank warehouse forms could not be loaded. Check your connection and try again.');
  },
  async get(kind){ return (await this.all())[kind]; },
  /* Runs once the app has opened for someone who can edit. Copies the forms into Firebase if they aren't there yet,
     and keeps this device's copy in step with Firebase. Never deletes or replaces a copy that is already there. */
  async migrate(){
    const col = this.cloud(); if(!col || !Cloud.canEdit()) return 'skip';
    try{
      const inCloud = await this.fromCloud('server');
      if(inCloud){ const mine = await this.local(); if(!this.ok(mine) || mine.at!==inCloud.at) this.keep(inCloud); return 'there'; }
      const t = await this.fromCode(); if(!this.ok(t)) return 'none';
      const at = new Date().toISOString();
      for(const k of this.KINDS) await col.doc('toolform-' + k).set({b64: t[k]});
      await col.doc('toolform-meta').set({at, by: Cloud.email || '', from: 'app code'});
      this.keep(Object.assign({}, t, {at})); return 'copied';
    }catch(e){ console.warn('warehouse forms:', (e && e.message) || e); return 'failed'; }
  }
};
