/* v1.15 A link that opens one job, to send by text, email or the job chat.
   The link is the app's address plus #job/<job id>, for example .../action-project-pro/#job/job-1765000000000.
   It carries only the app's own job id: no job name, customer or price. Whoever opens it still has to be signed in
   (the sign-in box comes first, then the job opens), so the link gives nobody access they don't already have.
   Actions menu on a job: "Send a link to this job" (the phone's share sheet: Messages, email, ...) and "Copy job link". */
(function(){
const JL = window.JobLink = {
  url(j){ return location.origin + location.pathname + '#job/' + encodeURIComponent(j.id); },
  fromHash(){ const m = /^#job\/(.+)$/.exec(location.hash); if(!m) return null; try{ return decodeURIComponent(m[1]); }catch(_){ return m[1]; } },
  ready(){ return typeof Cloud==='undefined' || !Cloud.on || Cloud.ready; },
  clear(){ try{ history.replaceState(null, '', location.pathname + location.search); }catch(_){} },
  /* Called when the jobs are on screen, again when the server's copy has arrived, and when the address changes. */
  arrive(){
    const id = this.fromHash(); if(!id || !this.ready()) return;
    const j = Store.get(id);
    if(!j){
      if(typeof Cloud!=='undefined' && Cloud.on && !Cloud.fresh) return;      // the saved copy may be older than the link: look again when the server answers
      this.clear(); return toast(window.Foreman && Foreman.on() ? 'That job isn\'t one of the awarded jobs you can open.' : 'That job isn\'t in the app anymore.');
    }
    this.clear();
    if(document.body.classList.contains('pmon') && window.PM) PM.hide();
    openJob(j.id);
  },
  async copy(j){
    const u = this.url(j);
    try{ await navigator.clipboard.writeText(u); toast('Job link copied'); }
    catch(_){ toast(u); }
  },
  /* Phones and tablets: the share sheet, so the link goes straight into a text. Anywhere else: copy it. */
  async send(j){
    const touch = document.documentElement.classList.contains('touch');
    if(touch && navigator.share){
      try{ await navigator.share({title:'Action Project PRO', text:[jidLabel(j), j.name].filter(Boolean).join(' · '), url:this.url(j)}); return; }
      catch(e){ if(e && e.name==='AbortError') return; }
    }
    return this.copy(j);
  }
};
window.addEventListener('hashchange', ()=>JL.arrive());
if(JL.ready()) JL.arrive();          // the copy that keeps its data in this browser: jobs are already loaded
})();
