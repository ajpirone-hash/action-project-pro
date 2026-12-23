const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.16 View as: the owner looks at the app as another title. Run against tests/fake-firebase.js with made-up jobs.
   Nothing here reaches the real Firebase. Every price in the made-up jobs is MONEY, so a leak is easy to spot. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
const MONEY = 987654;
test.use({ serviceWorkers: 'block' });
const OWNER = (/"owner":\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8')) || [])[1];
const SAM = 'sam@example.com', LEE = 'lee@example.com';
const MEMBERS = { [SAM]: { role: 'foreman' }, [LEE]: { role: 'foreman' }, 'max@example.com': { role: 'manager' }, 'dana@example.com': { role: 'dept' } };

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(([MONEY, SAM, LEE]) => {
    const t = Crew.today(), d = n => Crew.addDays(t, n), fri = FR.friday();
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', customer: 'Northside Builders', recapLocation: '100 Main St, Atlanta',
      bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-01', notes: 'secret margin note', foremen: [SAM],
      quotes: [{ supplier: 'Supply House', amount: MONEY, use: 'Yes' }], materials: [{ quote: 'PO-1', desc: 'pipe order', cost: MONEY }],
      mlist: [{ id: 'm2', desc: '2 in copper type L', unit: 'ft', qty: 240, g: 'order' }, { id: 'm3', desc: '2 in ball valve', unit: 'ea', qty: 6, g: 'onsite' }],
      openItems: [{ id: 'o1', kind: 'field', text: 'Verify wall type at the riser', ans: '', done: false, at: '2026-12-10T10:00:00Z', by: 'boss@example.com' }],
      foremanReports: [{ id: 'frold1', week: Crew.addDays(fri, -7), date: Crew.addDays(fri, -7), foreman: 'Sam Field', done: 'Roughed in first floor', next: 'Second floor', holds: '', outages: '', made: null, src: 'app', files: [], at: '2026-12-18T10:00:00Z', by: 'boss@example.com' }],
      crew: { set: true, on: true, days: [1, 2, 3, 4, 5], hrs: 8, wkHrs: 8, otAfter: 8, members: [{ id: 'cw1', name: 'Sam Field', cls: 'Foreman', start: d(-10), thru: t }] } });
    const b = normalizeJob({ id: 'job-b', sv: 'SV26-0102', name: 'Bravo School boiler', bidStatus: 'Bid Sent', bidTotal: MONEY, sentDate: '2026-12-10' });
    const e = normalizeJob({ id: 'job-e', sv: 'SV26-0105', jobNo: '26-120', name: 'Echo Labs gas piping', customer: 'Peachtree GC', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-12', foremen: ['Lee@Example.com', SAM] });
    const g = normalizeJob({ id: 'job-g', sv: 'SV26-0107', name: 'Golf Clinic med gas', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-14', foremen: [LEE] });
    Store.jobs = [a, b, e, g];
    const doc = j => { const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    const fld = j => ({ json: Field.json(j), who: Field.who(j), v: Field.V, by: 'boss@example.com' });
    return { jobs: { 'job-a': doc(a), 'job-b': doc(b), 'job-e': doc(e), 'job-g': doc(g) }, field: { 'job-a': fld(a), 'job-e': fld(e), 'job-g': fld(g) },
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } } };
  }, [MONEY, SAM, LEE]);
}
/* view: {role, who} is what picking a view remembers, set before the page loads (the same as picking it and letting the page reload) */
async function open(page, fb, view) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.addInitScript(([s, o]) => { try { localStorage.setItem('apHowTour:' + s, '1'); localStorage.setItem('apHowTour:' + o, '1'); } catch (_) {} }, [SAM, OWNER]);   // the first-time walk-through has its own tests
  if (view !== undefined) await page.addInitScript(v => { if (location.pathname !== '/local.html' && !sessionStorage.getItem('vxSet')) { sessionStorage.setItem('vxSet', '1'); sessionStorage.setItem('apViewAs', typeof v === 'string' ? v : JSON.stringify(v)); } }, view);
  await page.goto('/index.html');
}
const server = (F, extra = {}) => Object.assign({ members: MEMBERS, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta, 'ws/main/field': F.field }, extra);
const owner = (F, extra) => ({ user: OWNER, server: server(F, extra) });
const member = (F, email, role) => ({ user: email, server: Object.assign(server(F), { members: { [email]: { role } } }) });
const writes = page => page.evaluate(() => window.__fb.writes.map(w => w.path + '/' + w.id));
const noMoney = async (page, where) => {
  const t = await page.locator(where).innerText();
  expect(t).not.toContain('$'); expect(t.replace(/[,.\s]/g, '')).not.toContain(String(MONEY)); expect(t).not.toMatch(/secret|Supply House|PO-1/i);
};
/* what a person sees on the job list: the menu, the tabs, the jobs, prices, and whether the status boxes are locked */
const seen = page => page.evaluate(() => {
  const vis = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0; };
  return { body: [...document.body.classList].sort().join(' '),
    menu: [...document.querySelectorAll('header button, header .btn')].filter(e => vis(e) && e.id !== 'btnAccount' && !e.closest('#appear')).map(e => e.id || e.textContent.trim()).join('|'),
    tabs: [...document.querySelectorAll('#iostab button')].filter(vis).map(e => e.textContent.trim()).join('|'),
    jobs: [...document.querySelectorAll('.tile h3')].map(e => e.textContent).join('|'), prices: (document.querySelector('#grid').textContent.match(/\$[\d,]+/g) || []).length,
    locked: document.querySelectorAll('#grid select:disabled').length + ' of ' + document.querySelectorAll('#grid select').length };
});

test("the owner's name opens the views and Sign out; picking one shows the bar, and Back to Owner ends it", async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, owner(F));
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await expect(page.locator('#vxBar')).toHaveCount(0);
  await page.locator('#btnAccount').click();
  const M = page.locator('.vxmenu');
  await expect(M).toContainText('Signed in as');
  await expect(M.locator('.vxrow.on')).toContainText('Owner (you)');
  for (const t of ['Plumbing manager', 'Plumbing estimator', 'Plumbing project manager', 'Plumbing department', 'Foreman', 'Sign out']) await expect(M).toContainText(t);
  await expect(M).not.toContainText('Read only (Claude)');
  await expect(M.locator('.vxchip')).toHaveText(['lee', 'sam', 'All foreman jobs']);          // the foremen on the People list
  expect(await M.evaluate(m => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(M).toHaveCount(0);
  await page.locator('#btnAccount').click();
  await page.locator('[data-vx="dept"]').click();                                             // the page reloads into the view
  await expect(page.locator('#vxBar')).toContainText('Viewing as Plumbing department');
  await expect(page.locator('#vxBar')).toContainText('Nothing is saved');
  await expect(page.locator('#grid .tile')).toHaveCount(4);
  await expect(page.locator('#syncPill')).toHaveText('Viewing · not saving');
  await expect(page.locator('#btnAccount')).toContainText('View only');
  expect(await page.evaluate(() => [Cloud.role, Cloud.realRole, Cloud.canEdit(), document.documentElement.classList.contains('viewing')])).toEqual(['dept', 'owner', false, true]);
  await page.locator('#btnAccount').click();
  await expect(page.locator('.vxmenu .vxrow.on')).toContainText('Plumbing department');       // the menu shows where you are
  await page.locator('.vxmenu .vxx').click();
  await page.locator('#vxBack').click();
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await expect(page.locator('#vxBar')).toHaveCount(0);
  expect(await page.evaluate(() => [Cloud.role, sessionStorage.getItem('apViewAs')])).toEqual(['owner', null]);
  expect(errs).toEqual([]);
});

for (const [role, who] of [['manager', 'max@example.com'], ['estimator', 'erin@example.com'], ['pm', 'pat@example.com'], ['dept', 'dana@example.com'], ['foreman', SAM]]) {
  test(`viewing as ${role} shows what a real ${role} login sees`, async ({ page }) => {
    const F = await fixtures(page);
    await open(page, member(F, who, role));
    await expect(page.locator('#login')).not.toHaveClass(/open/);
    await expect(page.locator('#grid .tile').first()).toBeVisible();
    await page.waitForTimeout(300);
    const real = await seen(page);
    await page.goto('about:blank');
    await open(page, owner(F), { role, who: role === 'foreman' ? who : '' });
    await expect(page.locator('#vxBar')).toBeVisible();
    await expect(page.locator('#grid .tile').first()).toBeVisible();
    await page.waitForTimeout(300);
    expect(await seen(page)).toEqual(real);
    expect(await writes(page)).toEqual([]);                                                   // opening a view sends nothing
  });
}

test("viewing as a foreman loads that foreman's field copies and nothing else, with no prices", async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, owner(F));
  await page.locator('#btnAccount').click();
  await page.locator(`.vxchip[data-vxf="${SAM}"]`).click();
  await expect(page.locator('#vxBar')).toContainText('Viewing as Foreman · sam');
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await expect(page.locator('#grid')).toContainText('Alpha Clinic plumbing');
  await expect(page.locator('#grid')).toContainText('Echo Labs gas piping');
  await expect(page.locator('#grid')).not.toContainText('Golf Clinic');                       // Lee's job
  await expect(page.locator('#grid')).not.toContainText('Bravo School');                      // a bid
  await noMoney(page, 'main');
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  await expect(page.locator('#drawer h2')).toHaveText('Alpha Clinic plumbing');
  await noMoney(page, '#drawer');
  /* the jobs, settings and Project Manager data are never asked for, so no price can be on this screen: only the copies a foreman gets */
  const reads = await page.evaluate(() => [...new Set(window.__fb.reads)]);
  expect(reads.filter(p => /^ws\/main\/(jobs|meta|pm|trash|uploads)|^est\//.test(p))).toEqual([]);
  expect(reads).toContain(`ws/main/field?who array-contains ${SAM}`);
  expect(await page.evaluate(() => JSON.stringify(Store.jobs))).not.toContain(String(MONEY));
  expect(await page.evaluate(() => [Cloud.role, Cloud.email, Cloud.realRole, Cloud.realEmail === Cloud.email])).toEqual(['foreman', SAM, 'owner', false]);
  expect(await writes(page)).toEqual([]);
  /* All foreman jobs: every field copy */
  const top = await page.evaluate(() => { const d = document.querySelector('.drawer').getBoundingClientRect().top, b = document.querySelector('#vxBar').getBoundingClientRect().bottom; return d >= b - 1; });
  expect(top).toBe(true);                                                                     // the job page starts under the bar, not behind it
  await page.locator('#vxBack').click();
  await expect(page.locator('#vxBar')).toHaveCount(0);
  await page.locator('#btnAccount').click();
  await page.locator('.vxchip[data-vxf=""]').click();
  await expect(page.locator('#vxBar')).toContainText('Viewing as Foreman · all foreman jobs');
  await expect(page.locator('#grid .tile')).toHaveCount(3);
  await noMoney(page, 'main');
  expect(errs).toEqual([]);
});

test('nothing done in a view is saved: an editor changes a job, a foreman sends a report and answers an open item', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, owner(F), { role: 'manager', who: '' });
  await expect(page.locator('#vxBar')).toContainText('Viewing as Plumbing manager');
  await expect(page.locator('#grid .tile', { hasText: 'Bravo School' }).locator('select')).toHaveValue('Bid Sent');
  await expect(page.locator('#grid .tile', { hasText: 'Bravo School' }).locator('select')).toBeEnabled();   // a manager can change it
  await page.evaluate(() => { const j = Store.get('job-b'); j.notes = 'typed while viewing'; j.bidStatus = 'Lost'; Store.save(); render(); });   // the same save every screen ends in
  await expect(page.locator('#grid')).toContainText('Lost');
  await page.waitForTimeout(300);
  expect(await writes(page)).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(window.__fb.server['ws/main/jobs']['job-b']))).toContain('Bid Sent');   // the "server" still has it as it was
  await page.locator('#vxBack').click();
  await expect(page.locator('#vxBar')).toHaveCount(0);
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  expect(await page.evaluate(() => [Store.get('job-b').bidStatus, Store.get('job-b').notes || ''])).toEqual(['Bid Sent', '']);

  /* a foreman's entries */
  const p2 = await page.context().newPage(); p2.on('pageerror', e => errs.push(e.message));
  await open(p2, owner(F), { role: 'foreman', who: SAM });
  await p2.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  await p2.locator('#fmReport').click();
  await p2.locator('#fmNew').click();
  await p2.locator('#frForeman').fill('Sam Field');
  await p2.locator('#frT-done').fill('Set the second floor carriers');
  await p2.locator('#fmSend').click();
  await expect(p2.locator('#toast')).toContainText('Report sent');
  await expect(p2.locator('#pickBox .rfrow')).toHaveCount(2);                                 // it shows on screen, like it would for the foreman
  await p2.locator('#frClose').click();
  await p2.locator('#fmOi [data-fmck]').first().click();
  await expect(p2.locator('#toast')).toContainText('Checked off');
  await expect(p2.locator('#vxBar')).toHaveClass(/hit/);                                      // the bar says "Not saved"
  await expect(p2.locator('#vxBar')).toContainText('Not saved');
  await p2.waitForTimeout(300);
  expect(await writes(p2)).toEqual([]);
  expect(Object.keys(await p2.evaluate(() => window.__fb.server['ws/main/fieldin'] || {}))).toEqual([]);
  expect(errs).toEqual([]);
});

test('what a view keeps on the device goes away with the view', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, owner(F), { role: 'foreman', who: SAM });
  await expect(page.locator('#vxBar')).toBeVisible();
  const inView = await page.evaluate(async () => {
    localStorage.setItem('tsDraft:job-a', '[{"trial":1}]'); localStorage.setItem('frForeman', 'Trial Name'); localStorage.setItem('apAppearance', 'dark');
    await IDB.set('letterTemplate', { name: 'trial blank' });
    return [localStorage.getItem('tsDraft:job-a'), localStorage.getItem('frForeman'), (await IDB.get('letterTemplate')).name];
  });
  expect(inView).toEqual(['[{"trial":1}]', 'Trial Name', 'trial blank']);                     // the view itself works as usual
  await page.locator('#vxBack').click();
  await expect(page.locator('#vxBar')).toHaveCount(0);
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  expect(await page.evaluate(async () => [localStorage.getItem('tsDraft:job-a'), localStorage.getItem('frForeman'), await IDB.get('letterTemplate').catch(() => undefined) || null, localStorage.getItem('apAppearance')]))
    .toEqual([null, null, null, 'dark']);                                                     // the look is the one thing that is remembered
});

test("another login can't get a view, and a bad or unknown view is ignored", async ({ page }) => {
  const F = await fixtures(page);
  await open(page, member(F, 'max@example.com', 'manager'), { role: 'foreman', who: '' });     // someone sets the remembered view by hand
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await expect(page.locator('#vxBar')).toHaveCount(0);
  expect(await page.evaluate(() => [Cloud.role, Cloud.realRole || null, ViewAs.on(), sessionStorage.getItem('apViewAs')])).toEqual(['manager', null, false, null]);
  await page.locator('#btnAccount').click();
  await expect(page.locator('.vxmenu')).toHaveCount(0);                                       // their name still only offers Sign out
  await expect(page.locator('#ask.open')).toContainText('Sign out?');
  for (const bad of ['{"role":"owner"}', '{"role":"reader"}', '{"role":"admin","who":"x@y.z"}', 'not json', '[]']) {
    const p = await page.context().newPage();
    await open(p, owner(F), bad);
    await expect(p.locator('#syncPill')).toHaveText('Saved · live');
    expect(await p.evaluate(() => [Cloud.role, ViewAs.on(), !!document.querySelector('#vxBar')])).toEqual(['owner', false, false]);
    await p.close();
  }
});

test('a view-only login can confirm Sign out (the yes button used to be hidden for them)', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, member(F, 'dana@example.com', 'dept'));
  await expect(page.locator('#syncPill')).toHaveText('Live · view only');
  await page.locator('#btnAccount').click();
  await expect(page.locator('#ask.open')).toContainText('Sign out?');
  await expect(page.locator('#askYes')).toBeVisible();
  await expect(page.locator('#askYes')).toHaveText('Sign out');
});

test("the phone's Estimate tab shows only for titles that can open Estimating", async ({ page }) => {
  const F = await fixtures(page);
  for (const [who, role, can] of [['max@example.com', 'manager', false], ['dana@example.com', 'dept', false], ['pat@example.com', 'pm', false], ['erin@example.com', 'estimator', true], [OWNER, 'owner', true]]) {
    const p = await page.context().newPage();
    await open(p, role === 'owner' ? owner(F) : member(F, who, role));
    await expect(p.locator('#grid .tile').first()).toBeVisible();
    const bar = await p.locator('#iostab').isVisible();                                       // the tab bar is the phone's; wider screens use the menu
    if (can && bar) await expect(p.locator('#iostab [data-t=est]')).toBeVisible(); else await expect(p.locator('#iostab [data-t=est]')).toBeHidden();
    if (bar) await expect(p.locator('#iostab [data-t=pm]')).toBeVisible();                    // the other tabs are untouched
    await p.close();
  }
});

test('signing out from a view ends the view', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, owner(F), { role: 'pm', who: '' });
  await expect(page.locator('#vxBar')).toContainText('Viewing as Plumbing project manager');
  await page.locator('#btnAccount').click();
  await page.locator('#vxOut').click();
  await expect(page.locator('#ask.open')).toContainText(OWNER);                               // the owner's own login, whatever the view
  await page.locator('#askYes').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('apViewAs'))).toBe(null);
});

test('the guard lets reads through and stops every kind of write', async ({ page }) => {
  await page.goto('/local.html');
  const r = await page.evaluate(async () => {
    const calls = [];
    const ref = p => ({ id: p.split('/').pop(), path: p, get parent() { return col(p.split('/').slice(0, -1).join('/')); },
      collection: n => col(p + '/' + n),
      async get() { calls.push('read ' + p); return snap(p); }, onSnapshot(fn) { calls.push('listen ' + p); fn(snap(p)); return () => {}; },
      async set() { calls.push('WRITE set ' + p); }, async update() { calls.push('WRITE update ' + p); }, async delete() { calls.push('WRITE delete ' + p); } });
    const snap = p => ({ id: p.split('/').pop(), exists: true, ref: ref(p), metadata: { fromCache: false }, data: () => ({ a: 1, nested: { set: 'kept' } }), get: f => ({ a: 1 })[f] });
    const col = p => ({ id: p, path: p, doc: id => ref(p + '/' + (id || 'new1')), where: () => col(p), orderBy: () => col(p), limit: () => col(p),
      async add() { calls.push('WRITE add ' + p); return ref(p + '/x'); },
      async get() { calls.push('read ' + p); return qsnap(p); }, onSnapshot(a, b) { const fn = typeof a === 'function' ? a : b; calls.push('listen ' + p); fn(qsnap(p)); return () => {}; } });
    const qsnap = p => { const docs = [snap(p + '/d1'), snap(p + '/d2')]; return { docs, size: 2, empty: false, metadata: { fromCache: false }, forEach: fn => docs.forEach(fn), docChanges: () => docs.map(doc => ({ type: 'added', doc })) }; };
    const db = { collection: n => col(n), doc: p => ref(p), batch: () => ({ set() { calls.push('WRITE batch.set'); }, update() { calls.push('WRITE batch.update'); }, delete() { calls.push('WRITE batch.delete'); }, async commit() { calls.push('WRITE batch.commit'); } }),
      async runTransaction() { calls.push('WRITE transaction'); } };
    const sref = p => ({ fullPath: p, name: p.split('/').pop(), child: n => sref(p + '/' + n), put() { calls.push('WRITE put ' + p); return Promise.resolve({}); }, putString() { calls.push('WRITE putString ' + p); return Promise.resolve({}); },
      async delete() { calls.push('WRITE st.delete ' + p); }, async updateMetadata() { calls.push('WRITE meta ' + p); }, async getDownloadURL() { calls.push('read url ' + p); return 'https://files.example/' + p; }, async getMetadata() { calls.push('read meta ' + p); return { size: 3 }; } });
    const g = ViewAs.guard(db, 'fs'), gs = ViewAs.guard({ ref: p => sref(p) }, 'st'), out = {};
    const c = g.collection('ws').doc('main').collection('jobs');
    await c.doc('j1').set({ x: 1 }); await c.doc('j1').update({ x: 2 }); await c.doc('j1').delete(); out.added = (await c.add({ x: 3 })).id;
    const b = g.batch(); b.set(c.doc('j2'), {}); b.update(c.doc('j2'), {}); b.delete(c.doc('j2')); await b.commit();
    out.tx = await g.runTransaction(async () => {}).then(() => 'ran', e => e.code);
    const s = await c.where('a', '==', 1).orderBy('a').limit(3).get();
    out.read = [s.size, s.docs.length, s.docs[0].id, s.docs[0].data().a, s.docs[0].get('a'), s.docs[0].data().nested.set, s.metadata.fromCache];
    await s.docs[0].ref.delete(); await s.docs[1].ref.set({}); await s.docs[0].ref.parent.doc('d9').update({}); await s.docs[0].ref.collection('sub').add({});
    s.forEach(d => d.ref.delete()); s.docChanges().forEach(ch => ch.doc.ref.set({}));
    let live = 0; c.onSnapshot({ includeMetadataChanges: true }, q => { live = q.docs.length; q.docs.forEach(d => d.ref.delete()); q.docChanges().forEach(ch => ch.doc.ref.update({})); });
    out.live = live;
    c.doc('j1').onSnapshot(d => d.ref.set({})); const one = await c.doc('j1').get(); await one.ref.delete(); out.one = one.data().a;
    /* files: an upload stays in memory for the view, a delete only hides it for the view */
    const f = gs.ref('docs/main/j1/new.pdf'), blob = new Blob(['trial file'], { type: 'application/pdf' });
    const up = await f.put(blob, { contentType: 'application/pdf' }); out.up = [up.state, up.totalBytes, up.ref.fullPath];
    const url = await f.getDownloadURL(); out.kept = [url.slice(0, 5), await (await fetch(url)).text()];
    const old = gs.ref('docs').child('main/j1/old.pdf'); out.oldUrl = await old.getDownloadURL(); await old.updateMetadata({}); await old.delete();
    out.afterDelete = await old.getDownloadURL().then(() => 'still there', e => e.code);
    await gs.ref('a/b.txt').putString('data:text/plain;base64,aGk=', 'data_url');
    out.writes = calls.filter(x => /^WRITE/.test(x)); out.reads = calls.filter(x => !/^WRITE/.test(x)).length;
    return out;
  });
  expect(r.writes).toEqual([]);                                                               // not one write reached the "SDK"
  expect(r.reads).toBeGreaterThanOrEqual(5);
  expect(r.added).toBe('new1');
  expect(r.tx).toBe('view-only');
  expect(r.read).toEqual([2, 2, 'd1', 1, 1, 'kept', false]);
  expect([r.live, r.one]).toEqual([2, 1]);
  expect(r.up).toEqual(['success', 10, 'docs/main/j1/new.pdf']);
  expect(r.kept).toEqual(['blob:', 'trial file']);
  expect(r.oldUrl).toBe('https://files.example/docs/main/j1/old.pdf');
  expect(r.afterDelete).toBe('storage/object-not-found');
});

test('the bar and the job page fit the screen in a view', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, owner(F), { role: 'manager', who: '' });
  await expect(page.locator('#vxBar')).toBeVisible();
  await expect(page.locator('#vxBack')).toBeVisible();
  const fit = () => page.evaluate(() => { const b = document.querySelector('#vxBar').getBoundingClientRect(), k = document.querySelector('#vxBack').getBoundingClientRect();
    return { wide: document.documentElement.scrollWidth <= innerWidth + 1, bar: b.left === 0 && Math.round(b.width) === innerWidth && b.height <= 90, back: k.right <= innerWidth && k.height >= 36,
      room: parseFloat(getComputedStyle(document.body).paddingTop) >= b.height - 1 }; });
  expect(await fit()).toEqual({ wide: true, bar: true, back: true, room: true });
  await page.locator('#grid .tile').first().click();
  await expect(page.locator('#drawer h2')).toBeVisible();
  await page.waitForTimeout(500);                                                             // the job page slides in
  expect(await page.evaluate(() => document.querySelector('.drawer').getBoundingClientRect().top >= document.querySelector('#vxBar').getBoundingClientRect().bottom - 1)).toBe(true);
  expect(await page.evaluate(() => { const h = document.querySelector('#drawer h2').getBoundingClientRect(); const top = document.elementFromPoint(h.left + 5, h.top + 5); return !!top && top.closest('#vxBar') === null; })).toBe(true);
  await page.locator('#vxBack').click();                                                      // reachable with a job open
  await expect(page.locator('#vxBar')).toHaveCount(0);
});
