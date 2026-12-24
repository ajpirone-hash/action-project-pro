/* ==========================================================================
   v1.15 HOW TO, FOR FOREMEN
   Short steps for what a foreman does in the app. One list (TOPICS below) is shown three ways:
   A  the How to page: a "How to" button in the menu, every task on one page
   B  a ? on each card of an open job: the steps for that card slide up
   C  a walk-through the first time a foreman signs in on a device (it plays again from the How to page)
   Phones and tablets also get a reminder to put the app on the home screen, with the steps for iPhone and Android.
   The invite email (js/cloud.js) takes its home screen steps from HowTo.home(), so there is one place to change them.

   Keep TOPICS in step with js/foreman.js: when a foreman screen changes, change its steps here.
   CARDS below ties each card of the open job to its topics. tests/foreman-guide.spec.js fails if a card loses its ?.

   Nothing here reads or writes a job. What it remembers stays on the device (localStorage):
   apHowTour:<email>  the walk-through was shown to this sign-in      apHowLater  when "Not now" was tapped on the reminder
   ========================================================================== */
(function(){
const $1 = s => document.querySelector(s);
const LATER_DAYS = 7;                    // "Not now" hides the home screen reminder this long

/* The home screen steps. `what` is "the app" on the How to page and "the link" in the invite email. */
const HOME = {
  ios: { name:'iPhone or iPad',
    steps: what => [`Open ${what} in <b>Safari</b>.`,
      `Tap <b>Share</b>, the square with the arrow. Don't see it? Tap the three dots first.`,
      `Scroll down and tap <b>Add to Home Screen</b>. Not in the list? Tap <b>View More</b>.`,
      `Tap <b>Add</b>.`],
    tip: [`<b>After that</b> open the app from the Action PRO icon. The first time, it asks you to sign in once more.`] },
  android: { name:'Android',
    steps: what => [`Open ${what} in <b>Chrome</b>.`,
      `Tap the <b>three dots</b> at the top right.`,
      `Tap <b>Add to Home screen</b>. On some phones it says <b>Install app</b>.`,
      `Tap <b>Install</b>.`],
    tip: [`<b>Using Samsung Internet?</b> Tap the three lines at the bottom, then <b>Add to</b>, then <b>Home screen</b>.`] }
};

/* One topic = one task. steps are done in order; notes are facts with no order; tip lines sit under them.
   s is the short name used where two or three topics share one card. */
const GROUPS = [['start','Start here'], ['week','Every week'], ['job','On the job']];
const TOPICS = [
  { id:'home', g:'start', i:'📱', t:'Save the app to your home screen', sub:'It then opens like any other app, with one tap.', home:true },
  { id:'sign', g:'start', i:'🔑', t:'Sign in or reset your password',
    steps:[`Open the app and type your email.`,
      `Type your password and tap <b>Sign in</b>. The first time, use the temporary password from your invite email.`,
      `First time only: choose your own password when the app asks.`],
    tip:[`<b>Forgot your password?</b> Type your email on the sign-in page and tap <b>Forgot your password, or first time here?</b> Then open the link in the email. It can land in spam.`,
      `<b>To sign out</b> tap your name at the top.`] },
  { id:'jobs', g:'start', i:'📋', t:'Find and open a job',
    steps:[`Your jobs are on the first page, <b>Jobs</b>.`,
      `To find one fast, type part of its name, number or customer in the search box.`,
      `Tap a job to open it. Tap <b>Close</b> to go back.`],
    tip:[`<b>Missing a job?</b> You only see the jobs the office gave you. Ask the office to add you to it.`,
      `<b>Need directions?</b> Open the job and tap <b>Map</b> next to the address.`] },
  { id:'report', g:'week', i:'▦', t:'Send the weekly report', s:'Weekly report', sub:'Once a week, for each job you run.',
    steps:[`Open the job and tap <b>Weekly report</b>.`,
      `Tap <b>New report</b>.`,
      `Check your name and the week ending date. Then fill in what got done, what's next and anything holding you up.`,
      `Tap <b>Send to the office</b>.`],
    tip:[`<b>Not done yet?</b> Just close it. What you typed stays on this phone. Open Weekly report again and tap <b>Keep going</b>.`,
      `<b>No signal?</b> Send it anyway. It goes by itself when your phone is back online.`] },
  { id:'time', g:'week', i:'🕒', t:'Fill out the time sheet', sub:'Hours for each person, each day. Sign and send.',
    steps:[`Open the job and scroll to <b>Time sheet</b>. Tap <b>Open time sheet</b>.`,
      `Use the arrows at the top to pick the week.`,
      `Tap a box and type that person's straight time hours for the day. Clear the box for a day off. <b>Fill 8s Mon to Fri</b> fills the empty weekdays up to today.`,
      `Overtime or double time? Tap <b>+ Overtime</b> or <b>+ Double time</b> under the person and type those hours in the row that opens. The app does not work out overtime for you.`,
      `Fill in <b>Phase, PM and foreman</b>, <b>Work done each day</b> and <b>Equipment used</b>.`,
      `If the job needs a signature, tap <b>Tap for the customer to sign</b>. They type their name and sign with a finger. Then tap <b>Use this signature</b>.`,
      `Tap <b>Send time sheet</b>, then <b>Open mail with the PDF</b>. Pick your mail app and paste the addresses into To. They are already copied for you. Send it.`,
      `Back in the app, tap <b>Mark as sent</b>.`],
    tip:[`You can type hours for the last 14 days, up to today. The office sees every change.`,
      `<b>Someone missing?</b> Ask the office to add them to the job's crew.`,
      `A sheet that is signed or sent is locked. To change it, tap <b>Make a new sheet</b>.`,
      `<b>On a computer?</b> The button says <b>Download the PDF and open an email</b>. Drag the PDF into the email, then send it.`,
      `<b>No signal?</b> Hours and the sheet go to the office by themselves when your phone is back online. The email needs a signal.`] },
  { id:'check', g:'job', i:'✓', t:'Answer a field check',
    steps:[`Open the job and find <b>Open items &amp; field checks</b>.`,
      `Type what you found in the box under the item.`,
      `Tick the box when it's done. It moves to <b>Done</b>.`],
    tip:[`<b>Ticked the wrong one?</b> Tap <b>Done</b> and untick it.`] },
  { id:'mat', g:'job', i:'📦', t:'Check material and mark it on site',
    steps:[`Open the job and scroll to <b>Material list</b>.`,
      `<b>On site</b> is what the office sent to the job. Tick each line when it shows up.`,
      `Had to go get something? Under <b>Material we had to get</b>, type what you got, how many and where from. Then tap <b>Add</b>.`],
    tip:[`<b>Order</b> and <b>Return</b> are for looking only. The office keeps those lists.`] },
  { id:'files', g:'job', i:'📄', t:'Open prints and files',
    steps:[`Open the job and scroll to <b>Files</b>.`,
      `Tap <b>Open</b> next to the print or file you need.`],
    tip:[`<b>Missing a print?</b> The office picks which files show here. Ask for it in the Job chat.`,
      `Files need a signal to open.`] },
  { id:'walk', g:'job', i:'🚶', t:'Do the site walkthrough', s:'Walkthrough',
    steps:[`Open the job and tap <b>Site walkthrough</b>.`,
      `Start with <b>Before we draw</b>: tap an answer for each question. Tap <b>Don't know</b> if you can't tell. The office follows up on those.`,
      `If a question has a camera button, tap it to add a photo. It goes to the job's photo folder.`,
      `Type your name and tap <b>Send</b>.`],
    tip:[`<b>Greyed out?</b> The office hasn't turned on the walkthrough for this job yet.`,
      `<b>No signal?</b> Once the page has opened with a signal it opens again without one. Answers and photos stay on the phone and send when you are back in range.`,
      `<b>More questions</b> at the bottom is the long list. Open it only if the office asks.`] },
  { id:'tools', g:'job', i:'🧰', t:'Request tools', s:'Tools',
    steps:[`Open the job and tap <b>Request tools</b>.`,
      `The gang box list opens with this job already filled in. Pick what you need and send it.`] },
  { id:'chat', g:'job', i:'💬', t:'Ask the office a question',
    steps:[`Open the job and scroll to <b>Job chat</b> at the bottom.`,
      `Type your question and tap <b>Send</b>.`],
    tip:[`Everyone who can sign in sees the chat, so keep it about the job.`] },
  { id:'signal', g:'job', i:'📶', t:'No signal on the job', sub:'The app keeps working with a weak signal or none.',
    notes:[`Your jobs are saved on the phone, so they still open.`,
      `Keep working. Reports, field checks, hours and material you send wait on the phone.`,
      `They go to the office by themselves when you're back online. The pill at the top says <b>Offline · will sync</b> until then.`,
      `Prints and files need a signal to open.`] }
];
const T = {}; TOPICS.forEach(t=>{ T[t.id] = t; });

/* Each card of a foreman's open job: how to find its title, and the topics its ? shows. */
const CARDS = [
  { ids:['report','walk','tools'], h:D=>{ const b = D.querySelector('#fmReport'), c = b && b.closest('.card'); return c && c.querySelector('h4'); } },
  { ids:['check'], h:D=>D.querySelector('#fmOi h4') },
  { ids:['mat'],   h:D=>D.querySelector('#fmMat h4') },
  { ids:['time'],  h:D=>{ const c = D.querySelector('#fmTs'); return c && c.querySelector('h4'); } },
  { ids:['files'], h:D=>D.querySelector('.njfiles h4') },
  { ids:['chat'],  h:D=>D.querySelector('.chatcard h4') }
];

const wide = window.matchMedia ? matchMedia('(min-width:900px)') : {matches:false};
const plain = s => String(s).replace(/<[^>]+>/g,'').replace(/&amp;/g,'&');
const stepsHTML = L => `<ol class="hxsteps">${L.map(s=>`<li><div>${s}</div></li>`).join('')}</ol>`;
const notesHTML = L => `<ul class="hxnotes">${L.map(s=>`<li>${s}</li>`).join('')}</ul>`;
const tipsHTML = L => (L||[]).map(s=>`<div class="hxtip">${s}</div>`).join('');

const H = window.HowTo = {
  TOPICS, CARDS, cur:null, tab:null, prompt:null, sh:null, tr:null, asked:false, gone:false,

  on(){ return !!(window.Foreman && Foreman.on()); },
  os(){ const u = navigator.userAgent || '';
    if(/android/i.test(u)) return 'android';
    if(/iphone|ipad|ipod/i.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'other'; },
  installed(){ return !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)); },
  canInstall(){ return this.os()!=='other' && !this.installed() && !this.gone; },

  /* the home screen steps, for the invite email too: [{name, steps:[html], text:[plain]}] for iPhone then Android */
  home(what){ return ['ios','android'].map(k=>{ const s = HOME[k].steps(what || 'the app'); return {key:k, name:HOME[k].name, steps:s, text:s.map(plain)}; }); },

  /* ---------- one topic's steps ---------- */
  body(t){
    if(t.home){
      const k = this.tab || (this.os()==='android' ? 'android' : 'ios'), o = HOME[k];
      return `<div class="hxtabs njchips" role="group" aria-label="Your phone">${['ios','android'].map(x=>`<button type="button" class="njchip ${x===k?'on':''}" data-hxos="${x}" aria-pressed="${x===k}">${HOME[x].name}</button>`).join('')}</div>
        ${k==='android' && this.prompt ? `<div class="hxnow"><button type="button" class="btn primary" data-hxinstall>Install it now</button><span>or do it by hand:</span></div>` : ''}
        ${stepsHTML(o.steps('the app'))}${tipsHTML(o.tip)}`;
    }
    return (t.steps ? stepsHTML(t.steps) : '') + (t.notes ? notesHTML(t.notes) : '') + tipsHTML(t.tip);
  },
  redraw(id){ document.querySelectorAll(`[data-hxbody="${id}"]`).forEach(el=>{ el.innerHTML = this.body(T[id]); }); },

  /* ---------- A: the How to page ---------- */
  pageEl(){
    let P = $1('#howPage');
    if(!P){ P = document.createElement('section'); P.id = 'howPage'; P.setAttribute('aria-label','How to'); P.hidden = true;
      $1('#grid').after(P);
      P.addEventListener('click', e=>this.click(e));
      P.addEventListener('toggle', e=>{ const d = e.target; if(!d.matches || !d.matches('details.hxt')) return;
        if(d.open){ this.cur = d.dataset.hx; P.querySelectorAll('details.hxt[open]').forEach(x=>{ if(x!==d) x.open = false; }); }
        else if(this.cur===d.dataset.hx) this.cur = null; }, true);
    }
    return P;
  },
  page(){
    const P = this.pageEl(), foot = `<div class="hxfoot"><button type="button" class="btn" data-hxtour>Show me around again</button><span>Still stuck? Ask in the Job chat on any job.</span></div>`;
    if(wide.matches){
      const cur = T[this.cur] ? this.cur : (this.canInstall() ? 'home' : 'report'), t = T[cur];
      P.innerHTML = `<p class="hxlead">Short steps for what you do in this app. Pick one on the left.</p>
        <div class="hxtwo"><nav class="hxlist" aria-label="Tasks">${GROUPS.map(([g, name])=>`<div class="card hxgroup"><h4>${name}</h4>${TOPICS.filter(x=>x.g===g).map(x=>
          `<button type="button" class="hxitem ${x.id===cur?'on':''}" data-hxgo="${x.id}" aria-current="${x.id===cur}"><i aria-hidden="true">${x.i}</i><span>${x.t}</span></button>`).join('')}</div>`).join('')}</nav>
        <div class="card hxread" aria-live="polite"><h3>${t.t}</h3>${t.sub ? `<p class="hxsub">${t.sub}</p>` : ''}<div data-hxbody="${t.id}">${this.body(t)}</div></div></div>${foot}`;
    } else {
      P.innerHTML = `<button type="button" class="btn hxback" data-hxjobs>‹ Jobs</button>
        <p class="hxlead">Short steps for what you do in this app. Tap one to open it.</p>
        ${GROUPS.map(([g, name])=>`<div class="card hxgroup"><h4>${name}</h4>${TOPICS.filter(x=>x.g===g).map(x=>
          `<details class="hxt" data-hx="${x.id}" ${x.id===this.cur?'open':''}><summary><i aria-hidden="true">${x.i}</i><span>${x.t}</span></summary>${x.sub ? `<p class="hxsub">${x.sub}</p>` : ''}<div data-hxbody="${x.id}">${this.body(x)}</div></details>`).join('')}</div>`).join('')}${foot}`;
    }
    P.hidden = false;
  },
  showing(){ return document.body.classList.contains('howon'); },
  show(id){
    if(!this.on()) return;
    if(typeof openId!=='undefined' && openId) closeJob();
    if(id && T[id]) this.cur = id;
    document.body.classList.add('howon');
    const b = $1('#btnHow'), jb = $1('#btnJobs'); if(b) b.classList.add('on'); if(jb) jb.classList.remove('on');
    this.page(); this.banner();
    const at = id && !wide.matches && this.pageEl().querySelector(`[data-hx="${id}"]`);
    if(at && at.scrollIntoView) at.scrollIntoView({block:'start'}); else { window.scrollTo(0, 0); const m = $1('main'); if(m) m.scrollTop = 0; }
  },
  hide(){
    if(!this.showing()) return;
    document.body.classList.remove('howon');
    const b = $1('#btnHow'), jb = $1('#btnJobs'), P = $1('#howPage'); if(b) b.classList.remove('on'); if(jb) jb.classList.add('on'); if(P) P.hidden = true;
    this.banner(); window.scrollTo(0, 0);
  },

  /* taps inside the page, the sheet and the reminder */
  click(e){
    const el = e.target.closest ? e.target.closest('[data-hxgo],[data-hxos],[data-hxinstall],[data-hxjobs],[data-hxtour],[data-hxsh],[data-hxall],[data-hxclose],[data-hxlater],[data-hxhow]') : null;
    if(!el) return;
    const d = el.dataset;
    if('hxgo' in d){ this.cur = d.hxgo; this.page(); }
    else if('hxos' in d){ this.tab = d.hxos; this.redraw('home'); }
    else if('hxinstall' in d) this.install();
    else if('hxjobs' in d) this.hide();
    else if('hxtour' in d) this.tour();
    else if('hxsh' in d){ this.sh.cur = d.hxsh; this.drawSheet(); }
    else if('hxall' in d){ const id = this.sh && this.sh.cur; this.closeSheet(true); this.show(id); }
    else if('hxclose' in d) this.closeSheet();
    else if('hxlater' in d){ try{ localStorage.setItem('apHowLater', String(Date.now())); }catch(_){} this.gone = true; this.banner(); }
    else if('hxhow' in d) this.sheet(['home'], el);
  },

  /* ---------- B: a ? on each card of the open job, and the sheet it opens ---------- */
  marks(){
    const D = $1('#drawer'); if(!D) return;
    CARDS.forEach(c=>{ let h = null; try{ h = c.h(D); }catch(_){}
      if(!h || h.querySelector('.hxq')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hxq'; b.textContent = '?';
      b.setAttribute('aria-label', 'How to: ' + c.ids.map(id=>T[id].s || T[id].t).join(', '));
      b.onclick = ev=>{ ev.preventDefault(); ev.stopPropagation(); this.sheet(c.ids, b); };
      h.classList.add('hxh'); h.appendChild(b); });
  },
  sheetEl(){
    let S = $1('#howSheet');
    if(!S){ S = document.createElement('div'); S.id = 'howSheet'; S.hidden = true;
      S.innerHTML = `<div class="hxscrim" data-hxclose></div><div class="hxsheet" role="dialog" aria-modal="true" aria-labelledby="hxShT" tabindex="-1"></div>`;
      document.body.appendChild(S); S.addEventListener('click', e=>this.click(e)); }
    return S;
  },
  sheet(ids, from){
    ids = (ids||[]).filter(id=>T[id]); if(!ids.length) return;
    this.sh = {ids, cur:ids[0], from:from||document.activeElement};
    const S = this.sheetEl(); this.drawSheet(); S.hidden = false;
    S.querySelector('.hxsheet').focus();
  },
  drawSheet(){
    const {ids, cur} = this.sh, t = T[cur], box = this.sheetEl().querySelector('.hxsheet');
    box.innerHTML = `<div class="grab" aria-hidden="true"></div>
      ${ids.length > 1 ? `<div class="hxpick njchips" role="group" aria-label="What do you need?">${ids.map(id=>`<button type="button" class="njchip ${id===cur?'on':''}" data-hxsh="${id}" aria-pressed="${id===cur}">${T[id].s || T[id].t}</button>`).join('')}</div>` : ''}
      <h3 id="hxShT">${t.t}</h3><div class="hxscroll" data-hxbody="${t.id}">${this.body(t)}</div>
      <div class="row">${this.on() ? `<button type="button" class="hxmore" data-hxall>All how-to steps ›</button>` : '<span></span>'}<button type="button" class="btn primary" data-hxclose>Got it</button></div>`;
  },
  closeSheet(quiet){
    const S = $1('#howSheet'); if(!S || S.hidden) return;
    S.hidden = true;
    const f = this.sh && this.sh.from; this.sh = null;
    if(!quiet && f && f.focus && document.contains(f)) try{ f.focus(); }catch(_){}
  },

  /* ---------- the home screen reminder ---------- */
  later(){ try{ const t = +localStorage.getItem('apHowLater') || 0; return t && Date.now() - t < LATER_DAYS*86400000; }catch(_){ return false; } },
  banner(){
    let B = $1('#howInstall');
    const want = this.on() && this.canInstall() && !this.later() && !this.showing();
    if(!want){ if(B) B.hidden = true; return; }
    const mode = this.prompt ? 'prompt' : 'steps';
    if(!B){ B = document.createElement('div'); B.id = 'howInstall'; B.className = 'hxinstall'; $1('#bar').before(B); B.addEventListener('click', e=>this.click(e)); }
    if(B.dataset.mode!==mode){ B.dataset.mode = mode;
      B.innerHTML = `<img src="icons/icon-192.png" alt=""><div class="t"><b>Put Action PRO on your home screen</b><small>It then opens like any other app, with one tap.</small></div>
        <div class="acts"><button type="button" class="btn" data-hxlater>Not now</button>${mode==='prompt' ? `<button type="button" class="btn primary" data-hxinstall>Install</button>` : `<button type="button" class="btn primary" data-hxhow>Show me how</button>`}</div>`; }
    B.hidden = false;
  },
  /* Android Chrome can install it in one tap when it has offered to. Anything else: show the steps. */
  async install(){
    const p = this.prompt; if(!p) return this.sheet(['home']);
    try{ p.prompt(); const c = await p.userChoice; this.prompt = null; if(c && c.outcome==='accepted') this.gone = true; }
    catch(_){ this.prompt = null; this.sheet(['home']); }
    this.banner(); this.redraw('home');
  },

  /* ---------- C: the walk-through ---------- */
  tourKey(){ return 'apHowTour:' + ((typeof Cloud!=='undefined' && Cloud.email) || ''); },
  tourSeen(){ try{ return !!localStorage.getItem(this.tourKey()); }catch(_){ return true; } },      // can't remember it: never nag
  maybeTour(){
    if(this.tr || this.asked || this.tourSeen() || this.showing()) return;
    const busy = () => (typeof openId!=='undefined' && openId) || $1('#login.open') || $1('.modal.open') || !$1('#grid');
    if(busy()) return;                                                        // something else is on screen: look again at the next redraw
    if(!Cloud.fresh && !Store.jobs.length){                                   // still checking for jobs: look again shortly (nothing redraws when a foreman has none)
      if((this.waits = (this.waits||0) + 1) <= 20){ clearTimeout(this.wt); this.wt = setTimeout(()=>this.maybeTour(), 500); }
      return; }
    this.asked = true;
    setTimeout(()=>{ if(busy() || this.tr || this.tourSeen()){ this.asked = false; return; } this.tour(); }, 700);
  },
  tour(){
    if(this.tr || !this.on()) return;
    this.closeSheet(true); this.hide();
    if(typeof openId!=='undefined' && openId) closeJob();
    try{ localStorage.setItem(this.tourKey(), '1'); }catch(_){}
    const tile = $1('#grid .fmtile'), id = tile && tile.dataset.id, S = [];
    const inJob = () => { if(openId!==id) openJob(id); }, out = () => { if(openId) closeJob(); };
    S.push({pre:out, at:()=>$1('#grid .fmtile') || $1('#grid'), h:'These are your jobs',
      p: tile ? 'You only see the jobs the office gave you. Tap one to open it.' : 'Your jobs show up here as soon as the office gives you one.'});
    if(id){
      S.push({pre:inJob, at:()=>{ const b = $1('#fmReport'); return b && b.closest('.card'); }, h:'Start with the Field card', p:'Send the weekly report, open the site walkthrough and ask for tools from here.'});
      S.push({pre:inJob, at:()=>$1('#fmTs'), h:'Hours go on the time sheet', p:'Open it each week. Type each person\'s hours, get it signed if the job needs it, and send it.'});
      S.push({pre:inJob, at:()=>$1('#drawer .hxq'), h:'Stuck? Tap the ?', p:'Every card has one. It shows the steps for that card.'});
    }
    S.push({pre:out, at:()=>$1('#btnHow'), h:'Every task is in How to', p:'Short steps for everything you do here. You can play this again from there.'});
    if(this.canInstall()) S.push({pre:out, at:()=>null, h:'Put the app on your home screen', p:'It then opens like any other app, with one tap.', home:true});
    const el = document.createElement('div'); el.id = 'howTour';
    el.innerHTML = `<div class="hxblock"></div><div class="hxhole"></div><div class="hxcoach" role="dialog" aria-modal="true" aria-labelledby="hxTrT" tabindex="-1"></div>`;
    document.body.appendChild(el);
    this.tr = {S, i:0, el, opened:false, place:()=>this.place()};
    window.addEventListener('resize', this.tr.place);
    this.step(0);
  },
  step(i){
    const R = this.tr; if(!R) return;
    if(i >= R.S.length) return this.endTour();
    R.i = i; const st = R.S[i], last = i===R.S.length-1, was = typeof openId!=='undefined' ? openId : null;
    try{ st.pre(); }catch(e){ console.warn('how to', e); }
    if(openId && !was) R.opened = true;
    const C = R.el.querySelector('.hxcoach');
    C.innerHTML = `<i class="arr" aria-hidden="true"></i><h3 id="hxTrT">${st.h}</h3><p>${st.p}</p>
      <div class="row"><span class="n">${i+1} of ${R.S.length}</span>${last ? '' : `<button type="button" class="btn" data-hxskip>Skip</button>`}
      ${st.home ? `<button type="button" class="btn" data-hxdone>Done</button><button type="button" class="btn primary" data-hxshow>Show me how</button>` : `<button type="button" class="btn primary" data-hxnext>${last ? 'Done' : 'Next'}</button>`}</div>`;
    C.querySelectorAll('button').forEach(b=>b.onclick = ()=>{ const d = b.dataset;
      if('hxnext' in d) this.step(i+1); else if('hxshow' in d){ this.endTour(); this.sheet(['home']); } else this.endTour(); });
    R.el.classList.add('moving');
    clearTimeout(R.t); R.t = setTimeout(()=>{ this.place(); R.el.classList.remove('moving'); const b = C.querySelector('.btn.primary'); if(b) b.focus(); }, openId!==was ? 340 : 30);   // a job slides in or out first
  },
  /* puts the ring round what the step points at, and the note next to it */
  place(){
    const R = this.tr; if(!R) return;
    const st = R.S[R.i], hole = R.el.querySelector('.hxhole'), C = R.el.querySelector('.hxcoach'), arr = C.querySelector('.arr');
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    let t = null; try{ t = st.at(); }catch(_){}
    if(t && t.scrollIntoView) t.scrollIntoView({block:'center', inline:'nearest'});
    const w = Math.min(380, vw - 24); C.style.width = w + 'px';
    const r = t && t.getBoundingClientRect();
    if(!r || (!r.width && !r.height)){                                         // nothing to point at: the note sits in the middle
      hole.className = 'hxhole none'; hole.style.cssText = `left:${vw/2}px;top:${vh/2}px;width:0;height:0`;
      C.style.left = (vw - w)/2 + 'px'; C.style.top = Math.max(12, (vh - C.offsetHeight)/2) + 'px'; arr.className = 'arr none'; return;
    }
    const pad = 6, x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), x2 = Math.min(vw - 4, r.right + pad), y2 = Math.min(vh - 4, r.bottom + pad);
    hole.className = 'hxhole'; hole.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, x2 - x)}px;height:${Math.max(0, y2 - y)}px`;
    const h = C.offsetHeight, left = Math.min(Math.max(12, x), vw - w - 12);
    const below = y2 + 14 + h <= vh - 8, above = y - 14 - h >= 8;
    C.style.left = left + 'px'; C.style.top = (below ? y2 + 14 : above ? y - 14 - h : Math.max(8, vh - h - 12)) + 'px';
    arr.className = 'arr ' + (below ? 'up' : above ? 'down' : 'none');
    arr.style.left = Math.min(Math.max(18, x + Math.min((x2 - x)/2, 44) - left - 8), w - 34) + 'px';
  },
  endTour(){
    const R = this.tr; if(!R) return;
    this.tr = null; clearTimeout(R.t); window.removeEventListener('resize', R.place); R.el.remove();
    if(R.opened && typeof openId!=='undefined' && openId) closeJob();
  },

  /* ---------- into the app ---------- */
  afterRender(){
    const on = this.on() && Cloud.ready, b = $1('#btnHow');
    if(b) b.hidden = !on;
    if(!on){ if(this.showing()) this.hide(); return; }
    this.banner(); this.maybeTour();
  }
};

document.addEventListener('keydown', e=>{
  if(e.key!=='Escape') return;
  if(H.tr){ e.stopPropagation(); H.endTour(); }
  else if(H.sh){ e.stopPropagation(); H.closeSheet(); }
}, true);
window.addEventListener('beforeinstallprompt', e=>{ H.prompt = e; if(H.on()){ H.banner(); H.redraw('home'); } });
window.addEventListener('appinstalled', ()=>{ H.gone = true; H.prompt = null; H.banner(); });
if(wide.addEventListener) wide.addEventListener('change', ()=>{ if(H.showing()) H.page(); });

const hb = $1('#btnHow'), jb = $1('#btnJobs');
if(hb) hb.onclick = ()=>{ if(H.showing()){ window.scrollTo(0, 0); return; } H.show(); };
if(jb){ const was = jb.onclick; jb.onclick = function(){ H.hide(); if(was) return was.apply(this, arguments); }; }
if(typeof render==='function' && typeof renderDrawer==='function'){
  const _r = render, _rd = renderDrawer;
  render = function(){ const r = _r.apply(this, arguments); try{ H.afterRender(); }catch(e){ console.warn('how to', e); } return r; };
  renderDrawer = function(){ const r = _rd.apply(this, arguments); try{ if(H.on()) H.marks(); }catch(e){ console.warn('how to', e); } return r; };
}
})();
