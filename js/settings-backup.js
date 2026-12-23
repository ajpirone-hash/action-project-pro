/* ---------------- Settings ---------------- */
$('#btnSettings').onclick = ()=>{
  const s = Store.settings;
  $('#settingsBox').innerHTML = `<h3>Rates &amp; settings</h3>
    <div id="ctSec">${Contacts.section()}</div>
    <h4 style="margin:18px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Rates</h4>
    <div class="form" id="sForm">
      <div class="f"><label>OT multiplier</label><input data-s="otMultiplier" type="number" step="any" value="${s.otMultiplier}"></div>
      <div class="f"><label>Insurance &amp; taxes (%)</label><input data-s="insuranceTaxes" data-pct type="number" step="any" value="${(s.insuranceTaxes*100).toFixed(1)}"></div>
      <div class="f"><label>Hotel rate / night</label><input data-s="hotelRate" type="number" step="any" value="${s.hotelRate}"></div>
      <div class="f"><label>Per diem / day</label><input data-s="perDiem" type="number" step="any" value="${s.perDiem}"></div>
    </div>
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Payment &amp; performance bond</h4>
    <div class="note">Same formula as the CALCULATION sheet in your 2026 RECAP: 2.5% on the first $100,000, 1.5% from $100,000 to $500,000, 1.0% above $500,000. Only added on jobs where Bid information has P&amp;P bond set to Add bond, over $150,000, figured from each bid's own total.</div>
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Labor rates</h4>
    <table><thead><tr><th>Classification</th><th class="num">ST rate</th><th class="num">OT rate</th><th class="num">H&amp;W</th></tr></thead><tbody>
    ${s.laborRates.map((r,i)=>{const x=rateFor(r.cls); return `<tr><td>${esc(r.cls)}${r.pctJ?` <span class="note">(${Math.round(r.pctJ*1000)/10}% of Journeyman)</span>`:''}</td>
      <td class="num">${r.pctJ?money(x.st,2):`<input data-r="${i}" data-rk="st" type="number" step="any" value="${r.st}" style="width:90px;text-align:right">`}</td>
      <td class="num">${money(x.ot,2)}</td>
      <td class="num"><input data-r="${i}" data-rk="hw" type="number" step="any" value="${r.hw}" style="width:80px;text-align:right"></td></tr>`;}).join('')}
    </tbody></table>
    <div class="note" style="margin-top:8px">These are the standard rates. Jobs in another state or local get their own rates from <b>Edit rates</b> in the bid builder.</div>
    ${(s.rateSets||[]).length ? `<h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Saved locals</h4>
      ${(s.rateSets||[]).map((x,i)=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0"><span>${esc(x.name)} <span class="note">JM ${money((x.list.find(r=>r.cls==='Journeyman')||{}).st,2)} · H&amp;W ${money((x.list.find(r=>r.cls==='Journeyman')||{}).hw,2)} · ins. ${+(x.ins*100).toFixed(2)}%</span></span><button class="btn ghost sm" data-rsdel="${i}">Remove</button></div>`).join('')}
      <div class="note">Removing one here doesn't change jobs already using it.</div>` : ''}
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Recap form</h4>
    <div id="rtBox"><div class="note">Loading…</div></div>
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Quote letter form</h4>
    <div id="ltBox"><div class="note">Loading…</div></div>
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">RFI form</h4>
    <div id="rfBox"><div class="note">Loading…</div></div>
    <h4 style="margin:16px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase">Time sheet form</h4>
    <div id="tsBox"><div class="note">Loading…</div></div>
    <div style="display:flex;justify-content:space-between;margin-top:16px">
      <button class="btn ghost" id="sReset">Reset demo data</button>
      <button class="btn primary" id="sDone">Done</button></div>`;
  $('#settings').classList.add('open'); RecapTpl.box(); LetterTpl.box(); if(window.RfiTpl) RfiTpl.box(); if(window.TimeTpl) TimeTpl.box();
  $('#settingsBox').querySelectorAll('[data-s]').forEach(el=>el.onchange=()=>{
    const k=el.dataset.s; s[k] = k==='rootFolder' ? el.value : (+el.value)/(el.dataset.pct!==undefined?100:1);
    Store.save(); render(); if(openId) renderDrawer(); $('#btnSettings').onclick();
  });
  $('#settingsBox').querySelectorAll('[data-r]').forEach(el=>el.onchange=()=>{
    s.laborRates[+el.dataset.r][el.dataset.rk] = +el.value; Store.save(); render(); if(openId) renderDrawer(); $('#btnSettings').onclick();
  });
  $('#settingsBox').querySelectorAll('[data-rsdel]').forEach(b=>b.onclick=()=>{ s.rateSets.splice(+b.dataset.rsdel,1); Store.save(); render(); if(openId) renderDrawer(); $('#btnSettings').onclick(); });
  Contacts.wire(()=>{ const b = $('#settingsBox'), top = b.scrollTop; $('#btnSettings').onclick(); b.scrollTop = top; });
  $('#sDone').onclick = ()=>{ $('#settings').classList.remove('open'); Contacts.edit = null; Contacts.imp = null; Contacts.q = ''; };
  $('#sReset').onclick = async ()=>{ if(await askSure('Reset all data?','Every job and change will be replaced with the original data from the spreadsheet, and Recently deleted will be emptied. This cannot be undone.','Reset')){ Store.settings=structuredClone(DEFAULT_SETTINGS); Store.jobs=structuredClone(SEED).map(normalizeJob); Store.trash=[]; Store.save(); $('#settings').classList.remove('open'); closeJob(); render(); toast('Demo data restored'); } };
};
$('#settings').onclick = e=>{ if(e.target.id==='settings'){ $('#settings').classList.remove('open'); Contacts.edit = null; Contacts.imp = null; Contacts.q = ''; } };

/* ---------------- Backup ---------------- */
$('#btnExport').onclick = ()=>{
  const blob = new Blob([JSON.stringify({version:1, exportedAt:new Date().toISOString(), jobs:Store.jobs, settings:Store.settings, trash:Store.trash},null,2)],{type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bid-tracker-backup-${today()}.json`; a.click();
};
$('#btnImport').onclick = ()=>$('#fileImport').click();
$('#fileImport').onchange = async e=>{
  const f = e.target.files[0]; if(!f) return;
  if(typeof Cloud!=='undefined' && Cloud.on && Store.jobs.length && !await askSure('Replace the shared jobs?','Everything in the shared workspace will be replaced with this backup, for everyone who signs in. Jobs that are not in the backup are removed.','Replace')){ e.target.value=''; return; }
  try{ const d = JSON.parse(await f.text()); if(!Array.isArray(d.jobs)) throw 0;
    Store.settings = Object.assign(structuredClone(DEFAULT_SETTINGS), d.settings); Store.jobs = d.jobs.map(normalizeJob); Store.trash = d.trash||[]; Store.purgeTrash(); Store.save(); render(); toast(`Loaded ${d.jobs.length} jobs`); }
  catch(_){ toast('That file is not a tracker backup'); }
  e.target.value='';
};
