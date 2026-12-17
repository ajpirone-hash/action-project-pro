/* ---------------- Teams chat in the job chat card (v1.10, beta) ----------------
   Shows a Microsoft Teams GROUP CHAT inside the job drawer and lets people send to it, through Microsoft Graph.
   Each person signs in with their own Microsoft work account (MSAL.js, in the browser). No server, no Power Automate.
   - Off by default. Settings: Store.settings.teams = {on, clientId, tenantId} (shared, set once in the card's Teams setup).
   - Per job: j.teamsChat = the chat id (19:...@thread.v2), pasted as a Teams "Copy link" link.
   - Delegated permissions only: User.Read, Chat.Read, ChatMessage.Read, ChatMessage.Send (no admin consent listed by Microsoft).
   - The app's own job chat stays as the "App chat" tab, so nothing is lost. */
const TeamsChat = {
  SCOPES: ['User.Read', 'Chat.Read', 'ChatMessage.Read', 'ChatMessage.Send'],
  POLL_MS: 15000,
  timer: null, draft: {}, jobId: null, msgs: [], err: '', loading: false, signedIn: false, me: '', _app: null, _lib: null,
  cfg(){ const s = Store.settings; return (s && s.teams) || {}; },
  enabled(){ const c = this.cfg(); return !!(c.on && c.clientId && c.tenantId); },
  /* A Teams "Copy link" link (or the bare id) -> '19:...@thread.v2', or '' */
  parse(text){
    let t = String(text || '').trim(); if(!t) return '';
    try{ t = decodeURIComponent(t); }catch(_){}
    const m = t.match(/19:[A-Za-z0-9._\-]+@(?:thread\.v2|thread\.skype|unq\.gbl\.spaces)/);
    return m ? m[0] : '';
  },
  tab(){ if(!JobChat.avail()) return 'teams'; try{ return localStorage.getItem('ap.teamsTab') === 'app' ? 'app' : 'teams'; }catch(_){ return 'teams'; } },
  setTab(v){ try{ localStorage.setItem('ap.teamsTab', v); }catch(_){} },
  redirectUri(){ return location.origin + location.pathname.replace(/index\.html$/, ''); },
  loadLib(){
    if(window.msal) return Promise.resolve();
    return this._lib || (this._lib = new Promise((res, rej)=>{
      const s = document.createElement('script'); s.src = 'sdk/msal-browser.min.js?v=4.30.0';
      s.onload = res; s.onerror = ()=>{ this._lib = null; rej(new Error('Could not load the Microsoft sign-in library.')); };
      document.head.appendChild(s);
    }));
  },
  async client(){
    if(this._app) return this._app;
    await this.loadLib(); const c = this.cfg();
    const app = new msal.PublicClientApplication({ auth:{ clientId:c.clientId, authority:'https://login.microsoftonline.com/' + c.tenantId, redirectUri:this.redirectUri() }, cache:{ cacheLocation:'localStorage' } });
    await app.initialize(); this._app = app; return app;
  },
  account(app){ return app.getActiveAccount() || app.getAllAccounts()[0] || null; },
  async token(interactive){
    const app = await this.client(); let acc = this.account(app);
    if(acc){ try{ return (await app.acquireTokenSilent({ scopes:this.SCOPES, account:acc })).accessToken; }catch(e){ if(!interactive) throw e; } }
    else if(!interactive){ const e = new Error('signin'); e.code = 'signin'; throw e; }
    const r = await app.loginPopup({ scopes:this.SCOPES, prompt: acc ? undefined : 'select_account' });
    app.setActiveAccount(r.account); this.me = r.account.name || r.account.username || ''; return r.accessToken;
  },
  friendly(e){
    const m = String((e && (e.message || e.errorMessage)) || e || '');
    if(/AADSTS65001|AADSTS90094|AADSTS700016|consent_required|interaction_required.*consent/i.test(m)) return 'Your Microsoft tenant needs an admin to approve this app for chats. Ask IT to approve the app (Chat.Read, ChatMessage.Read, ChatMessage.Send).';
    if(/AADSTS50020|AADSTS700016/i.test(m)) return 'This Microsoft account is not in the tenant the app was registered in.';
    if(/popup_window_error|empty_window_error|user_cancelled/i.test(m)) return 'The Microsoft sign-in window was closed or blocked. Allow pop-ups for this site and try again.';
    return m.slice(0, 300) || 'Something went wrong.';
  },
  async graph(path, opt){
    const t = await this.token(false);
    const r = await fetch('https://graph.microsoft.com/v1.0' + path, Object.assign({ headers:{ Authorization:'Bearer ' + t, 'Content-Type':'application/json' } }, opt || {}));
    if(!r.ok){
      let d = ''; try{ d = (await r.json()).error.message; }catch(_){}
      const e = new Error(r.status === 403 || r.status === 404 ? 'Microsoft says this account can not use that chat (' + r.status + '). Are you a member of the Teams chat, and is the link right? ' + d : 'Microsoft Graph ' + r.status + ' ' + d);
      e.status = r.status; throw e;
    }
    return r.status === 204 ? null : r.json();
  },
  plain(html){
    const d = new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n'), 'text/html');
    return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  },
  when(s){
    const d = new Date(s), now = new Date(), tm = d.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
    return d.toDateString() === now.toDateString() ? tm : d.toLocaleDateString([], { month:'short', day:'numeric' }) + ' ' + tm;
  },
  /* ---- card ---- */
  card(j){
    const c = this.cfg(), ro = typeof Cloud !== 'undefined' && Cloud.isReader && Cloud.isReader();
    const setup = ro ? '' : `<details class="tmsetup"><summary>Teams chat setup (beta)</summary>
      <div class="tmform">
        <label class="tmrow"><input type="checkbox" id="tmOn" ${c.on ? 'checked' : ''}> Show the Teams chat in the job chat card</label>
        <label>Application (client) ID<input id="tmClient" value="${esc(c.clientId || '')}" autocomplete="off" spellcheck="false"></label>
        <label>Directory (tenant) ID<input id="tmTenant" value="${esc(c.tenantId || '')}" autocomplete="off" spellcheck="false"></label>
        <label>This job's Teams group chat link<input id="tmLink" placeholder="Paste the Teams chat link (hover a message, ⋯, Copy link)" value="${j.teamsChat ? esc(j.teamsChat) : ''}" autocomplete="off" spellcheck="false"></label>
        <div class="tmbtns"><button class="btn" id="tmSave">Save</button></div>
        <div class="note">Redirect address to register in Microsoft Entra: <code>${esc(this.redirectUri())}</code></div>
      </div></details>`;
    if(!this.enabled() || !j.teamsChat) return `<div class="tmwrap">${setup}</div>`;
    const tab = this.tab();
    return `<div class="card tmcard${tab === 'teams' ? '' : ' tmhide'}" id="tmCard" data-cz="tmchat" data-czt="Teams chat">
      <h4 style="margin-bottom:2px">💬 Teams chat <span class="tmbadge">Microsoft</span></h4>
      ${JobChat.avail() ? `<div class="tmtabs"><button class="on" data-tmtab="teams">Teams</button><button data-tmtab="app">App chat</button></div>` : ''}
      <div id="tmList" class="chatlist" aria-live="polite"><div class="note chatempty">Loading…</div></div>
      <div id="tmSign" class="tmsign" hidden><button class="btn primary" id="tmSignBtn">Sign in with Microsoft</button><div class="note">Sign in once with your work account to read and send in the Teams chat.</div></div>
      <div class="chatin" id="tmIn"><textarea id="tmText" rows="2" maxlength="2000" placeholder="Type a message to the Teams chat…"></textarea><button class="btn chatsend" id="tmSend">Send</button></div>
      <div class="note chathint">Messages go to Teams as you. New messages show within about 15 seconds. <a href="#" id="tmSignOut">Sign out of Microsoft</a></div>
      ${setup}
    </div>`;
  },
  draw(){
    const box = $('#tmList'); if(!box || openId !== this.jobId) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    const sign = $('#tmSign'), inp = $('#tmIn');
    if(sign) sign.hidden = this.signedIn; if(inp) inp.hidden = !this.signedIn;
    if(this.err) box.innerHTML = `<div class="note chatempty">${esc(this.err)}</div>`;
    else if(!this.signedIn) box.innerHTML = `<div class="note chatempty">Not signed in to Microsoft yet.</div>`;
    else if(this.loading) box.innerHTML = `<div class="note chatempty">Loading…</div>`;
    else if(!this.msgs.length) box.innerHTML = `<div class="note chatempty">No messages in the Teams chat yet.</div>`;
    else box.innerHTML = this.msgs.map(m=>{
      const name = (m.from && m.from.user && m.from.user.displayName) || (m.from && m.from.application && m.from.application.displayName) || 'Teams';
      const me = this.me && name === this.me;
      let text = this.plain(m.body && m.body.content);
      if(!text && (m.attachments || []).length) text = '[attachment: ' + m.attachments.map(a=>a.name || 'file').join(', ') + ']';
      else if(/<img/i.test((m.body && m.body.content) || '')) text += (text ? '\n' : '') + '[picture, open in Teams to see it]';
      return `<div class="cmsg ${me ? 'me' : ''}"><div class="cmeta"><b>${esc(me ? 'You' : name)}</b> · ${esc(this.when(m.createdDateTime))}</div><div class="ctext">${esc(text).replace(/\n/g, '<br>')}</div></div>`;
    }).join('');
    if(atBottom || this.justSent){ box.scrollTop = box.scrollHeight; this.justSent = false; }
  },
  async refresh(id){
    if(!this.signedIn || openId !== this.jobId) return;
    const j = Store.get(this.jobId); if(!j || !j.teamsChat) return;
    try{
      const d = await this.graph('/chats/' + j.teamsChat + '/messages?$top=50');
      this.msgs = (d.value || []).filter(m=>m.messageType === 'message' && !m.deletedDateTime).reverse();
      this.err = '';
    }catch(e){
      if(e.code === 'signin' || /interaction_required|login_required|no_account/i.test(e.errorCode || '')){ this.signedIn = false; this.err = ''; }
      else this.err = this.friendly(e);
    }
    this.loading = false; this.draw();
    try{ if(window.JobSections && JobSections.apply) JobSections.apply(); }catch(_){}
  },
  async trySilent(){
    try{ await this.token(false); this.signedIn = true; const a = (await this.client()).getActiveAccount() || (await this.client()).getAllAccounts()[0]; if(a && !this.me) this.me = a.name || a.username || ''; }
    catch(_){ this.signedIn = false; }
  },
  async signIn(){
    try{ await this.token(true); this.signedIn = true; this.err = ''; this.loading = true; this.draw(); await this.refresh(); }
    catch(e){ this.err = this.friendly(e); this.draw(); }
  },
  async send(){
    const ta = $('#tmText'); if(!ta) return; const text = ta.value.trim(); if(!text) return;
    const j = Store.get(this.jobId); if(!j || !j.teamsChat) return;
    ta.value = ''; delete this.draft[this.jobId]; this.justSent = true;
    try{ await this.graph('/chats/' + j.teamsChat + '/messages', { method:'POST', body:JSON.stringify({ body:{ contentType:'text', content:text } }) }); await this.refresh(); }
    catch(e){ ta.value = text; toast('Could not send to Teams: ' + this.friendly(e)); }
  },
  stop(){ if(this.timer) clearInterval(this.timer); this.timer = null; this.jobId = null; },
  wireSetup(j){
    const sv = $('#tmSave'); if(!sv) return;
    sv.onclick = ()=>{
      const link = $('#tmLink').value.trim(), id = this.parse(link);
      if(link && !id) return toast('That does not look like a Teams chat link. In Teams, hover a message in the chat, tap ⋯, then Copy link.');
      const s = Store.settings, client = $('#tmClient').value.trim(), tenant = $('#tmTenant').value.trim();
      s.teams = { on:$('#tmOn').checked, clientId:client, tenantId:tenant };
      if(s.teams.on && (!client || !tenant)) { s.teams.on = false; toast('Paste the client ID and tenant ID from Microsoft Entra first.'); }
      this._app = null;
      j.teamsChat = id; Store.save(); toast('Saved.'); render(); openJob(j.id);
    };
  },
  wire(j){
    this.wireSetup(j);
    if(this.jobId !== j.id){ this.stop(); this.msgs = []; this.err = ''; }
    if(!this.enabled() || !j.teamsChat || !$('#tmCard')){ if(this.timer){ clearInterval(this.timer); this.timer = null; } return; }
    if(this.timer) clearInterval(this.timer);
    this.jobId = j.id; this.loading = !this.msgs.length;
    document.querySelectorAll('#drawer [data-tmtab]').forEach(b=>b.onclick = ()=>{ this.setTab(b.dataset.tmtab); this.applyTab(); });
    this.applyTab();
    const ta = $('#tmText'); if(ta){ ta.value = this.draft[j.id] || ''; ta.oninput = ()=>{ this.draft[j.id] = ta.value; }; }
    if(ta) ta.onkeydown = e=>{ if(e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); this.send(); } };
    $('#tmSend').onclick = ()=>this.send();
    $('#tmSignBtn').onclick = ()=>this.signIn();
    $('#tmSignOut').onclick = async e=>{ e.preventDefault(); try{ const app = await this.client(); const a = this.account(app); if(a) await app.clearCache({ account:a }); }catch(_){} this.signedIn = false; this.me = ''; this.msgs = []; this.draw(); };
    this.draw();
    this.trySilent().then(()=>{ this.draw(); return this.refresh(); });
    this.timer = setInterval(()=>{ if(!document.hidden && !$('#tmCard')?.classList.contains('tmhide')) this.refresh(); }, this.POLL_MS);
  },
  /* The Teams card and the app's own chat card are both on the page; one shows at a time. */
  applyTab(){
    const t = this.tab(), tm = $('#tmCard'), app = $('#drawer .chatcard:not(#tmCard)');
    if(tm) tm.classList.toggle('tmhide', t !== 'teams');
    if(app) app.classList.toggle('tmhide', t === 'teams' && !!tm);
    document.querySelectorAll('#drawer [data-tmtab]').forEach(b=>b.classList.toggle('on', b.dataset.tmtab === t));
    if(t === 'teams') this.refresh();
  }
};
(function(){
  const css = document.createElement('style'); css.id = 'teamsChatCss';
  css.textContent = `.tmhide{display:none!important}
  .tmbadge{font-size:11px;font-weight:700;background:#5b5fc7;color:#fff;border-radius:99px;padding:2px 8px;vertical-align:middle;margin-left:6px}
  .tmtabs{display:flex;gap:6px;margin:8px 0}.tmtabs button{border:1px solid var(--line);background:var(--panel-solid,transparent);color:inherit;border-radius:9px;padding:5px 12px;font:inherit;font-size:12.5px;cursor:pointer}
  .tmtabs button.on{background:#5b5fc7;border-color:#5b5fc7;color:#fff;font-weight:600}
  .tmsign{display:grid;gap:8px;justify-items:start;margin:8px 0}
  .tmsetup{margin-top:10px;font-size:13px}.tmsetup summary{cursor:pointer;color:var(--muted)}
  .tmform{display:grid;gap:8px;margin-top:8px}.tmform label{display:grid;gap:3px;font-size:12px;color:var(--muted)}
  .tmform input:not([type=checkbox]){font:12px ui-monospace,Menlo,monospace;padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--field,transparent);color:inherit;width:100%}
  .tmform .tmrow{display:flex;gap:8px;align-items:center;color:inherit;font-size:13px}.tmbtns{display:flex;gap:8px}
  .tmwrap{margin:-6px 0 0}.tmsign[hidden],.tmcard .chatin[hidden]{display:none!important}`;
  document.head.appendChild(css);
  if(window.JobSections) JobSections.sums.tmchat = j=>{ const m = TeamsChat.msgs[TeamsChat.msgs.length-1]; return m ? esc(((m.from && m.from.user && m.from.user.displayName) || 'Teams') + ': ' + TeamsChat.plain(m.body && m.body.content).slice(0, 80)) : 'Teams chat'; };
  const baseCard = chatCard;
  chatCard = function(j){ return TeamsChat.card(j) + baseCard(j); };
  const bw = JobChat.wire; JobChat.wire = function(j){ const r = bw.apply(this, arguments); try{ TeamsChat.wire(j); }catch(e){ console.warn('teams chat:', e.message); } return r; };
  const bs = JobChat.stop; JobChat.stop = function(){ TeamsChat.stop(); return bs.apply(this, arguments); };
})();
