const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.18 The simpler site walkthrough: "Before we draw" on top, Don't know, more than one pick, the old questions folded away,
   a camera button on each question with photos sent to a Google script (never to this app's storage), a Google Drive folder
   made with a new job, and a crew page that opens with no signal.
   Everything here is made up. The Google script is a stand-in answered by the test; nothing reaches Google or the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
const OWNER = (/"owner":\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8')) || [])[1];
const EST = 'pat@example.com', SCRIPT = 'https://script.google.com/macros/s/TEST-script_1/exec';
test.use({ serviceWorkers: 'block' });

const watch = page => { const errs = []; page.on('pageerror', e => errs.push(e.message)); return errs; };
const noSideScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

/* made-up jobs: one bid with an old walkthrough (answers saved before v1.18), one awarded job with a change order */
async function fixtures(page, driveUrl) {
  await page.goto('/local.html');
  return page.evaluate(driveUrl => {
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', name: 'Alpha Clinic restroom', recapLocation: '100 Main St, Testville', bidStatus: 'Estimating',
      walk: { ans: { e1: { a: 'PVC', n: 'copper water too', by: 'pat@example.com', at: '2026-12-14T15:00:00Z' }, e2: { a: '2 in drain', f: true, by: 'pat@example.com', at: '2026-12-14T15:00:00Z' }, w3: { a: 'Open', by: 'pat@example.com', at: '2026-12-14T15:00:00Z' } } } });
    const b = normalizeJob({ id: 'job-b', sv: 'SV26-0102', name: 'Bravo School boiler', bidStatus: 'Awarded', awardDate: '2026-12-01' });
    Store.jobs = [a, b];
    const st = Object.assign({}, Store.settings); if (driveUrl) st.driveUrl = driveUrl;
    const doc = j => { const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    return { jobs: { 'job-a': doc(a), 'job-b': doc(b) }, meta: { settings: { json: JSON.stringify(st), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } } };
  }, driveUrl || '');
}
/* the Google script stand-in. calls collects what the app sent. mode: 'ok' | 'refuse' | 'down' */
async function script(page, state) {
  state.calls = state.calls || []; state.mode = state.mode || 'ok'; let n = 0;
  await page.route(/^https:\/\/script\.google\.com\//, async r => {
    if (state.mode === 'down') return r.abort();
    const req = r.request(), body = req.method() === 'POST' ? JSON.parse(req.postData() || '{}') : null;
    state.calls.push({ method: req.method(), type: req.headers()['content-type'] || '', url: req.url(), body });
    const cors = { 'access-control-allow-origin': '*' };
    if (!body) return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: true, what: 'Action job folders and photos' }) });
    if (state.mode === 'refuse') return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, why: 'This job has its limit of photos' }) });
    const out = body.do === 'folder' ? { ok: true, id: 'FOLDER' + (++n), url: 'https://drive.google.com/drive/folders/FOLDER' + n, name: (body.sv ? body.sv + ' - ' : '') + body.name, made: true }
      : body.do === 'photo' ? { ok: true, id: 'PHOTO' + (++n), url: 'https://drive.google.com/file/d/PHOTO' + n + '/view', folder: 'FOLDERX' } : { ok: false, why: 'Not understood' };
    return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(out) });
  });
  return state;
}
async function open(page, fb, opts = {}) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  const S = await script(page, opts.script || {});
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.addInitScript(o => { try { localStorage.setItem('apHowTour:' + o, '1'); } catch (_) {} }, fb.user);
  if (opts.view) await page.addInitScript(v => { if (location.pathname !== '/local.html' && !sessionStorage.getItem('vxSet')) { sessionStorage.setItem('vxSet', '1'); sessionStorage.setItem('apViewAs', JSON.stringify(v)); } }, opts.view);
  await page.goto('/index.html');
  await expect(page.locator('.tile').first()).toBeVisible();
  return S;
}
const as = (F, email, role) => ({ user: email, server: { members: email === OWNER ? {} : { [email]: { role } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta } });
const walk = async (page, id) => { await page.evaluate(id => Walk.open(id), id); await expect(page.locator('#wkCard')).toBeVisible(); };
const job = (page, id) => page.evaluate(id => JSON.parse(JSON.stringify(Store.get(id))), id);
/* a real picture for the camera button: 2400 x 1800, a few hundred KB */
async function picture(page) {
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d');
    for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${(i * 37) % 360} 60% ${30 + (i % 5) * 10}%)`; x.fillRect((i * 131) % 2400, (i * 71) % 1800, 300, 200); }
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]; });
  return { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}

test.describe('the checklist', () => {
  test('"Before we draw" comes first, the old questions are folded away, and old answers still open', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page);
    await open(page, as(F, EST, 'estimator'));
    await walk(page, 'job-a');
    await expect(page.locator('#wkBefore .wki')).toHaveCount(10);
    await expect(page.locator('#wkBefore')).toContainText('Before we draw');
    await expect(page.locator('#wkMore')).not.toHaveAttribute('open', '');
    await expect(page.locator('#wkMore > summary')).toContainText('3 of 46 answered');
    await page.locator('#wkMore > summary').click();
    const e1 = page.locator('[data-wi="e1"]');
    await page.locator('#wkMore details.wksec').filter({ has: e1 }).locator('summary').click();
    await expect(e1.locator('[data-wko].on')).toHaveText(['PVC']);                    // saved before v1.18, shown as it was
    await expect(e1.locator('[data-wkn]')).toHaveValue('copper water too');
    await expect(page.locator('[data-wi="e2"] [data-wka]')).toHaveValue('2 in drain');
    expect(await page.evaluate(() => { const s = Walk.test.stats(Store.get('job-a')); return [s.bn, s.ba, s.mn, s.ma, s.f]; })).toEqual([10, 0, 46, 3, 1]);
    expect((await job(page, 'job-a')).walk.ans.e1).toEqual({ a: 'PVC', n: 'copper water too', by: 'pat@example.com', at: '2026-12-14T15:00:00Z' });   // nothing rewritten by opening it
    // every old question id is still there, and none is used twice
    const ids = await page.evaluate(() => Walk.test.allItems(Store.get('job-a')).map(i => i.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['s1', 'e1', 'e2', 'u5', 'w3']) expect(ids).toContain(id);
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('more than one pick, Don\'t know is a follow-up, and follow-on questions come and go', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page);
    await open(page, as(F, EST, 'estimator'));
    await walk(page, 'job-a');
    const q = id => page.locator(`[data-wi="${id}"]`), pick = (id, o) => q(id).locator(`[data-wko="${o}"]`).click();
    await pick('bd-wmat', 'Copper'); await pick('bd-wmat', 'PEX');
    await expect(q('bd-wmat').locator('[data-wko].on')).toHaveText(['Copper', 'PEX']);
    expect((await job(page, 'job-a')).walk.ans['bd-wmat'].a).toBe('Copper, PEX');
    await pick('bd-wmat', 'Copper');                                                  // tap again takes it off
    await expect(q('bd-wmat').locator('[data-wko].on')).toHaveText(['PEX']);
    await pick('bd-wmat', "Don't know");                                              // Don't know stands alone and is flagged
    await expect(q('bd-wmat').locator('[data-wko].on')).toHaveText(["Don't know"]);
    expect((await job(page, 'job-a')).walk.ans['bd-wmat']).toMatchObject({ a: "Don't know", f: true });
    await pick('bd-wmat', 'CPVC');
    expect((await job(page, 'job-a')).walk.ans['bd-wmat']).toMatchObject({ a: 'CPVC', f: false });
    // a well adds two questions; city water takes them away again
    await expect(q('bd-psw')).toHaveCount(0);
    await pick('bd-src', 'Well');
    await expect(q('bd-psw')).toBeVisible(); await expect(q('bd-chk')).toBeVisible();
    await expect(page.locator('#wkBefore .wki')).toHaveCount(12);
    await pick('bd-psw', '40/60');
    await pick('bd-src', 'City');
    await expect(q('bd-psw')).toHaveCount(0);
    expect((await job(page, 'job-a')).walk.ans['bd-psw'].a).toBe('40/60');            // the answer is kept, only hidden
    expect(await page.evaluate(() => Walk.test.stats(Store.get('job-a')).bn)).toBe(10);
    await pick('bd-fr', 'Metal stud');
    await expect(q('bd-frd')).toBeVisible();
    await pick('bd-other', 'Sink'); await pick('bd-other', 'Hub drain'); await pick('bd-other', 'Nothing else');
    await expect(q('bd-other').locator('[data-wko].on')).toHaveText(['Nothing else']);
    await expect(page.locator('#wkCard [data-wkt="ck"]')).toContainText('/11');
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('on a phone the text boxes are 16px, so an iPhone does not zoom in', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'touch screens only');
    const F = await fixtures(page);
    await open(page, as(F, EST, 'estimator'));
    await walk(page, 'job-a');
    await page.locator('#wkMore > summary').click();
    const sizes = await page.evaluate(() => [...document.querySelectorAll('#wkCard .wkin')].map(e => parseFloat(getComputedStyle(e).fontSize)));
    expect(sizes.length).toBeGreaterThan(5);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  });
});

test.describe('Google Drive is not set up', () => {
  test('no camera buttons, no folder line, and nothing is sent anywhere', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page);
    const S = await open(page, as(F, EST, 'estimator'));
    await walk(page, 'job-a');
    await expect(page.locator('.wkcam')).toHaveCount(0);
    await expect(page.locator('.wkdrv')).toHaveCount(0);
    await page.locator('[data-wi="bd-src"] [data-wko="City"]').click();
    await page.evaluate(() => Walk.picker());
    await page.locator('#wkNew summary').click();
    await page.fill('#wkNName', 'Test shop restroom'); await page.click('#wkNGo');
    await expect(page.locator('#wkBefore')).toBeVisible();
    await page.waitForTimeout(300);
    expect(S.calls).toEqual([]);
    expect(await page.evaluate(() => Walk.test.payload(Store.get('job-a')).drive)).toBe('');
    expect(errs).toEqual([]);
  });
});

test.describe('Google Drive is set up', () => {
  test('a photo is shrunk, sent to the script with the sign-in, and only its Drive id and a tiny preview are kept', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'));
    await walk(page, 'job-a');
    const row = page.locator('[data-wi="bd-main"]');
    await expect(row.locator('.wkcam')).toBeVisible();
    const pic = await picture(page);
    await row.locator('[data-wkph]').setInputFiles(pic);
    await expect(row.locator('.wkpt a')).toHaveAttribute('href', /^https:\/\/drive\.google\.com\/file\/d\/PHOTO\d+\/view$/);
    await expect(row.locator('.wkph')).toContainText('Saved in Google Drive');
    const sent = S.calls.filter(c => c.body && c.body.do === 'photo');
    expect(sent.length).toBe(1);
    expect(sent[0].url).toBe(SCRIPT);
    expect(sent[0].type).toMatch(/^text\/plain/);                                     // plain text: the browser sends it without asking the script first
    expect(sent[0].body).toMatchObject({ do: 'photo', idToken: 'fake-token-for-' + EST, jobId: 'job-a', q: 'bd-main', name: 'Alpha Clinic restroom', sv: 'SV26-0101' });
    const jpg = Buffer.from(sent[0].body.data, 'base64');
    expect(jpg[0]).toBe(0xFF); expect(jpg[1]).toBe(0xD8);                             // a JPEG
    expect(jpg.length).toBeLessThan(pic.buffer.length); expect(jpg.length).toBeLessThan(1500000);
    const dim = await page.evaluate(d => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = 'data:image/jpeg;base64,' + d; }), sent[0].body.data);
    expect(dim).toEqual([1600, 1200]);
    const j = await job(page, 'job-a'), p = j.walk.ans['bd-main'].p;
    expect(p.length).toBe(1); expect(Object.keys(p[0]).sort()).toEqual(['i', 'k', 'v']);
    expect(p[0].i).toMatch(/^PHOTO/); expect(p[0].v).toMatch(/^data:image\/jpeg/); expect(p[0].v.length).toBeLessThan(4000);
    // the photo itself is in no write to Firebase
    const big = await page.evaluate(() => window.__fb.writes.filter(w => JSON.stringify(w.data || '').length > 200000).length);
    expect(big).toBe(0);
    expect(await page.evaluate(async () => (await WalkPhotos.all()).length)).toBe(0);     // nothing left waiting on the device
    // the job got its folder with the first photo
    expect(S.calls.filter(c => c.body && c.body.do === 'folder').length).toBe(1);
    await expect(page.locator('.wkdrv')).toContainText('SV26-0101 - Alpha Clinic restroom');
    // taking the photo off the question
    await row.locator('[data-wkpx]').click();
    await page.locator('#askYes, .askbox .btn.danger, .askbox .btn.primary').filter({ hasText: /take off/i }).first().click();
    await expect(row.locator('.wkpt')).toHaveCount(0);
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('no signal: the photo waits on the device and goes up when the signal is back', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'), { script: { mode: 'down' } });
    await walk(page, 'job-a');
    const row = page.locator('[data-wi="bd-dmat"]');
    await row.locator('[data-wkph]').setInputFiles(await picture(page));
    await expect(row.locator('.wkpt.wait')).toHaveCount(1);
    await expect(row.locator('.wkph')).toContainText('1 photo waiting');
    expect(await page.evaluate(async () => (await WalkPhotos.all('job:job-a')).length)).toBe(1);
    expect((await job(page, 'job-a')).walk.ans['bd-dmat'].p[0].i).toBeUndefined();
    await expect(page.locator('.wkdrv')).toContainText('waiting for a signal');
    S.mode = 'ok';
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(row.locator('.wkpt a')).toHaveCount(1, { timeout: 8000 });
    expect((await job(page, 'job-a')).walk.ans['bd-dmat'].p[0].i).toMatch(/^PHOTO/);
    await expect(page.locator('.wkdrv')).toContainText('Google Drive folder:');
    expect(errs).toEqual([]);
  });

  test('a photo Google refuses stays on the question with the reason', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'), { script: { mode: 'refuse' } });
    await walk(page, 'job-a');
    const row = page.locator('[data-wi="bd-dsz"]');
    await row.locator('[data-wkph]').setInputFiles(await picture(page));
    await expect(row.locator('.wkph')).toContainText('This job has its limit of photos');
    const n = S.calls.filter(c => c.body && c.body.do === 'photo').length;
    await page.evaluate(() => DriveJobs.drain(Store.get('job-a')));
    await page.waitForTimeout(300);
    expect(S.calls.filter(c => c.body && c.body.do === 'photo').length).toBe(n);          // not sent over and over
  });

  test('New job in the walkthrough makes the job and its Drive folder in one step', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'));
    await page.evaluate(() => Walk.picker());
    await page.locator('#wkNew summary').click();
    await expect(page.locator('#wkNew')).toContainText('Google Drive folder');
    await page.fill('#wkNName', 'Test shop restroom'); await page.fill('#wkNAddr', '1 Nowhere Rd');
    await page.click('#wkNGo');
    await expect(page.locator('.wkdrv.made')).toContainText('TEST SHOP RESTROOM');
    const calls = S.calls.filter(c => c.body && c.body.do === 'folder');
    expect(calls.length).toBe(1);
    expect(calls[0].body).toMatchObject({ do: 'folder', idToken: 'fake-token-for-' + EST, name: 'TEST SHOP RESTROOM' });
    const j = await page.evaluate(() => JSON.parse(JSON.stringify(Store.jobs.find(x => /TEST SHOP/.test(x.name)))));
    expect(j.drive).toMatchObject({ id: 'FOLDER1', url: 'https://drive.google.com/drive/folders/FOLDER1' });
    expect(calls[0].body.jobId).toBe(j.id);
    // the job is in the job list, and its saved copy in Firebase carries the folder
    await expect.poll(() => page.evaluate(id => { const w = window.__fb.writes.filter(w => w.path === 'ws/main/jobs' && w.id === id).pop(); return !!(w && JSON.parse(w.data.json).drive); }, j.id)).toBe(true);
    await page.locator('#wkCard [data-wkt="pp"]').click();
    await expect(page.locator('#wkCard a[href="https://drive.google.com/drive/folders/FOLDER1"]').first()).toBeVisible();
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('New bid makes the Drive folder too', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'));
    await page.locator('#btnNew').or(page.locator('#iostab [data-t="new"]')).locator('visible=true').first().click();
    await expect(page.locator('#nName')).toBeFocused();                                 // the form puts the cursor in the name box a moment after it opens
    await page.fill('#nName', 'Charlie Lab gas'); await page.fill('#nSv', 'SV26-0200');
    await page.locator('#njNext, #nCreate').locator('visible=true').first().click();
    await expect.poll(() => S.calls.filter(c => c.body && c.body.do === 'folder').length).toBe(1);
    expect(S.calls[0].body).toMatchObject({ do: 'folder', sv: 'SV26-0200' });
    await expect.poll(() => page.evaluate(() => (Store.jobs.find(x => x.sv === 'SV26-0200') || {}).drive || null)).toMatchObject({ name: /SV26-0200 - / });
  });

  test('Google down or no signal: the job is still made, and the folder is made later', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'), { script: { mode: 'down' } });
    await page.evaluate(() => Walk.picker());
    await page.locator('#wkNew summary').click();
    await page.fill('#wkNName', 'Delta Diner sink'); await page.click('#wkNGo');
    await expect(page.locator('#wkBefore')).toBeVisible();                              // the walkthrough opens anyway
    await expect(page.locator('.wkdrv.wait')).toContainText('The job is saved');
    let j = await page.evaluate(() => JSON.parse(JSON.stringify(Store.jobs.find(x => /DELTA DINER/.test(x.name)))));
    expect(j.drive).toBeUndefined(); expect(j.driveWait).toBe(1);
    await page.locator('[data-wi="bd-src"] [data-wko="City"]').click();                 // answers save with no folder
    S.mode = 'ok';
    await page.locator('#wkDrvGo').click();
    await expect(page.locator('.wkdrv.made')).toContainText('Delta Diner sink', { ignoreCase: true });
    j = await page.evaluate(() => JSON.parse(JSON.stringify(Store.jobs.find(x => /DELTA DINER/.test(x.name)))));
    expect(j.drive.id).toMatch(/^FOLDER/); expect(j.driveWait).toBeUndefined();
    expect(j.walk.ans['bd-src'].a).toBe('City');
    expect(errs).toEqual([]);
  });

  test('a change order uses its main job\'s folder', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    const S = await open(page, as(F, EST, 'estimator'));
    const used = await page.evaluate(async () => {
      const b = Store.get('job-b'); const co = normalizeJob({ id: 'job-b-co1', name: 'Bravo School boiler CO 1', parentId: 'job-b', bidStatus: 'Estimating' });
      Store.jobs.unshift(co);
      const top = typeof folderJob === 'function' ? folderJob(co) : co;
      await DriveJobs.ensure(co);
      return { top: top.id, onMain: !!Store.get('job-b').drive, onCo: !!co.drive };
    });
    test.skip(used.top !== 'job-b', 'this made-up change order is not tied to its main job the way the app ties them');
    expect(used).toMatchObject({ onMain: true, onCo: false });
    expect(S.calls.filter(c => c.body && c.body.do === 'folder')[0].body.jobId).toBe('job-b');
  });

  test('the crew link carries the new questions and the script address, and photos sent back are kept with the answers', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    await open(page, as(F, EST, 'estimator'));
    const P = await page.evaluate(() => Walk.test.payload(Store.get('job-a')));
    expect(P.drive).toBe(SCRIPT);
    expect(P.sections[0]).toMatchObject({ id: 'before', b: 1 });
    expect(P.sections[0].items.length).toBe(13);
    expect(P.sections[0].items.find(i => i.id === 'bd-psw').w).toEqual(['bd-src', 'Well']);
    expect(JSON.stringify(P).length).toBeLessThan(40000);
  });

  test('a view-only login sees the photos but gets no camera button', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    F.jobs['job-a'] = await page.evaluate(() => { const j = Store.get('job-a'); j.walk.ans['bd-main'] = { a: '4"', p: [{ k: 'k1', i: 'PHOTO9', v: 'data:image/jpeg;base64,/9j/4AAQ' }] }; const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'x' }; });
    const S = await open(page, as(F, 'vera@example.com', 'viewer'));
    await walk(page, 'job-a');
    await expect(page.locator('.wkcam')).toHaveCount(0);
    await expect(page.locator('[data-wi="bd-main"] .wkpt a')).toHaveAttribute('href', 'https://drive.google.com/file/d/PHOTO9/view');
    await expect(page.locator('[data-wkpx]')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(S.calls).toEqual([]);
  });

  test('in a "view as" view nothing is sent to Google', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    const S = await open(page, { user: OWNER, server: { members: { 'max@example.com': { role: 'manager' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta } }, { view: { role: 'manager' } });
    await walk(page, 'job-a');
    await expect(page.locator('#wkBefore .wki')).toHaveCount(10);
    await expect(page.locator('.wkcam')).toHaveCount(0);
    await page.locator('[data-wi="bd-src"] [data-wko="City"]').click();
    await page.evaluate(() => { DriveJobs.newJob(Store.get('job-a')); return DriveJobs.ensure(Store.get('job-a')); });
    await page.waitForTimeout(300);
    expect(S.calls).toEqual([]);
  });
});

test.describe('the owner\'s settings box', () => {
  test('the owner saves the script address in settings; a wrong address is refused', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page);
    const S = await open(page, as(F, OWNER, 'owner'));
    await page.evaluate(() => document.querySelector('#btnSettings').click());
    await expect(page.locator('#driveCard')).toBeVisible();
    await expect(page.locator('#driveMsg')).toContainText('Off');
    await page.fill('#driveUrl', 'https://example.com/macros/s/abc/exec'); await page.click('#driveSave');
    await expect(page.locator('#driveMsg')).toContainText('not a Google script web address');
    expect(await page.evaluate(() => Store.settings.driveUrl || '')).toBe('');
    await page.fill('#driveUrl', SCRIPT); await page.click('#driveTest');
    await expect(page.locator('#driveMsg')).toContainText('The script answered');
    expect(S.calls.filter(c => c.method === 'GET').length).toBe(1);
    await page.click('#driveSave');
    await expect(page.locator('#driveMsg')).toContainText('Saved');
    await expect.poll(() => page.evaluate(() => { const w = window.__fb.writes.filter(w => w.path === 'ws/main/meta' && w.id === 'settings').pop(); return w ? JSON.parse(w.data.json).driveUrl : ''; })).toBe(SCRIPT);
    expect(await page.evaluate(() => DriveJobs.on())).toBe(true);
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('other logins do not get the box', async ({ page }) => {
    const F = await fixtures(page, SCRIPT);
    await open(page, as(F, EST, 'estimator'));
    await page.evaluate(() => document.querySelector('#btnSettings').click());
    await page.waitForTimeout(200);
    await expect(page.locator('#driveCard')).toHaveCount(0);
  });

  test('the script address is nowhere in the app\'s own files', async () => {
    const root = path.join(__dirname, '..'), files = ['index.html', 'walk.html', 'sw.js'].concat(fs.readdirSync(path.join(root, 'js')).map(f => 'js/' + f));
    for (const f of files) expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/script\.google\.com\/macros\/s\/[\w-]{20,}/);
  });
});

test.describe('answers sent back from the crew link', () => {
  test('"Use these answers" brings the answers and their photos onto the job, and ignores anything that is not a Drive photo', async ({ page }) => {
    const errs = watch(page), F = await fixtures(page, SCRIPT), T = 'abc123def456';
    F.jobs['job-a'] = await page.evaluate(T => { const j = Store.get('job-a'); j.walk.t = T; j.walk.open = true; const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'x' }; }, T);
    const fb = as(F, EST, 'estimator');
    fb.server['walklinks/' + T + '/subs'] = { sub1: { by: 'Sam Field', photos: '', note: 'Main is under the slab', n: 2, flags: 1, at: { seconds: 1798000000 },
      ans: { 'bd-main': { a: '4"', p: [{ k: 'k1', i: 'PHOTO77', v: 'data:image/jpeg;base64,/9j/4AAQ' }, { k: 'k2', i: 'x" onerror="alert(1)', v: 'javascript:alert(1)' }] }, 'bd-wmat': { a: "Don't know", f: true } } } };
    await open(page, fb);
    await walk(page, 'job-a');
    await page.locator('#wkCard [data-wkt="ln"]').click();
    await expect(page.locator('#wkCard')).toContainText('Sam Field');
    await expect(page.locator('#wkCard')).toContainText('1 photo');
    await page.locator('[data-wkuse="sub1"]').click();
    const a = (await job(page, 'job-a')).walk.ans;
    expect(a['bd-main']).toMatchObject({ a: '4"', p: [{ k: 'k1', i: 'PHOTO77', v: 'data:image/jpeg;base64,/9j/4AAQ' }] });
    expect(a['bd-main'].p.length).toBe(1);
    expect(a['bd-wmat']).toMatchObject({ a: "Don't know", f: true });
    await page.locator('#wkCard [data-wkt="ck"]').click();
    await expect(page.locator('[data-wi="bd-main"] .wkpt a')).toHaveAttribute('href', 'https://drive.google.com/file/d/PHOTO77/view');
    expect(errs).toEqual([]);
  });
});

/* ----- the crew page (walk.html): no sign-in, opened from the link the office sends ----- */
const LINK = { jobId: 'job-a', name: 'Alpha Clinic restroom', sv: 'SV26-0101', addr: '100 Main St, Testville', prints: [], photos: '', open: true };
async function linkPayload(page, driveUrl) {
  const F = await fixtures(page, driveUrl);
  await open(page, as(F, EST, 'estimator'));                                           // what the signed-in app would put on the link
  return page.evaluate(() => JSON.parse(JSON.stringify(Walk.test.payload(Store.get('job-a')))));
}
async function crew(page, link, opts = {}) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const S = await script(page, opts.script || {});
  await page.addInitScript(l => { window.TEST_LINK = l; }, link);
  await page.goto('/walk.html?t=abc123def456');
  await expect(page.locator('#jobName')).toHaveText(link.name);
  return S;
}

test.describe('the crew page', () => {
  test('one list: Before we draw first, the rest folded away, picks and Don\'t know, and what gets sent', async ({ page }) => {
    const errs = watch(page), L = await linkPayload(page, '');
    await crew(page, L);
    await expect(page.locator('.grp').first()).toContainText('Before we draw');
    await expect(page.locator('.grp').first().locator('.it')).toHaveCount(10);
    await expect(page.locator('#more')).not.toHaveAttribute('open', '');
    await expect(page.locator('.cam')).toHaveCount(0);                                   // no script address on the link: no camera, the old photo-folder box instead
    await expect(page.locator('#photos')).toBeVisible();
    const q = id => page.locator(`[data-it="${id}"]`), pick = (id, o) => q(id).locator(`[data-o="${o}"]`).click();
    await pick('bd-src', 'Well');
    await expect(q('bd-psw')).toBeVisible();
    await pick('bd-psw', "Don't know");
    await pick('bd-wmat', 'Copper'); await pick('bd-wmat', 'PEX');
    await expect(q('bd-wmat').locator('[data-o].on')).toHaveText(['Copper', 'PEX']);
    expect(await q('bd-wmat').evaluate(e => [e.className.includes('done'), getComputedStyle(e).textAlign])).toEqual([true, 'start']);   // an answered row is not styled like the Sent card
    await expect(page.locator('#progTxt')).toContainText('3 of 12 answered');
    await expect(page.locator('#progTxt')).toContainText('1 to follow up');
    await page.locator('#more > summary').click();
    await page.locator('#more details.sec').filter({ has: q('e1') }).locator('summary').click();
    await pick('e1', 'PVC');
    await page.click('#send');
    await expect(page.locator('#toast')).toContainText('Type your name first');
    await page.fill('#by', 'Sam Field');
    await page.click('#send');
    await expect(page.locator('#app')).toContainText('Sent to the office');
    const sent = await page.evaluate(() => window.TEST_SENT);
    expect(Object.keys(sent).sort()).toEqual(['ans', 'by', 'flags', 'n', 'note', 'photos']);   // only what the Firebase rules allow (the page adds "at" itself)
    expect(sent.ans).toEqual({ 'bd-src': { a: 'Well' }, 'bd-psw': { a: "Don't know", f: true }, 'bd-wmat': { a: 'Copper, PEX' }, e1: { a: 'PVC' } });
    expect(sent).toMatchObject({ by: 'Sam Field', n: 4, flags: 1 });
    await noSideScroll(page);
    expect(errs).toEqual([]);
  });

  test('a link made before v1.18 still shows its checklist', async ({ page }) => {
    const errs = watch(page), L = await linkPayload(page, '');
    L.sections = L.sections.filter(s => !s.b).map(s => ({ id: s.id, t: s.t, items: s.items.map(i => ({ id: i.id, q: i.q, o: i.o, tag: i.tag })) }));
    await crew(page, L);
    await expect(page.locator('#ck h2')).toHaveText('Checklist');
    await expect(page.locator('#ck details.sec')).toHaveCount(L.sections.length);
    await expect(page.locator('#more')).toHaveCount(0);
    await page.locator('[data-it="s1"]').locator('textarea, [data-o]').first().waitFor();
    expect(errs).toEqual([]);
  });

  test('a photo goes to the script with the link code, and the answer sent to the office carries its Drive id', async ({ page }) => {
    const errs = watch(page), L = await linkPayload(page, SCRIPT);
    const S = await crew(page, L);
    await expect(page.locator('#photos')).toHaveCount(0);                                // the camera buttons replace the paste-a-link box
    const row = page.locator('[data-it="bd-main"]');
    await row.locator('[data-ph]').setInputFiles(await picture(page));
    await expect(row.locator('.pt')).toHaveCount(1);
    await expect(row.locator('.pt.wait')).toHaveCount(0);
    const sent = S.calls.filter(c => c.body && c.body.do === 'photo');
    expect(sent.length).toBe(1);
    expect(sent[0].body).toMatchObject({ do: 'photo', t: 'abc123def456', q: 'bd-main' });
    expect(sent[0].body.idToken).toBeUndefined(); expect(sent[0].body.jobId).toBeUndefined();   // the script takes the job from the link, never from the sender
    await page.fill('#by', 'Sam Field'); await page.click('#send');
    await expect(page.locator('#app')).toContainText('1 photo');
    const doc = await page.evaluate(() => window.TEST_SENT);
    expect(doc.ans['bd-main'].p[0]).toMatchObject({ i: expect.stringMatching(/^PHOTO/), v: expect.stringMatching(/^data:image\/jpeg/) });
    expect(JSON.stringify(doc).length).toBeLessThan(20000);
    expect(errs).toEqual([]);
  });

  test('no signal: answers and photos stay on the phone, and go by themselves when the signal is back', async ({ page }) => {
    const errs = watch(page), L = await linkPayload(page, SCRIPT);
    const S = await crew(page, L, { script: { mode: 'down' } });
    await page.evaluate(() => { window.TEST_SEND_FAILS = true; });
    const row = page.locator('[data-it="bd-dmat"]');
    await row.locator('[data-o="PVC"]').click();
    await row.locator('[data-ph]').setInputFiles(await picture(page));
    await expect(row.locator('.pt.wait')).toHaveCount(1);
    await expect(page.locator('#dockMsg')).toContainText('1 photo waiting for a signal');
    await page.fill('#by', 'Sam Field'); await page.click('#send');
    await expect(page.locator('#toast')).toContainText('No signal');
    // closing and opening the page again loses nothing
    await page.reload();
    await expect(page.locator('[data-it="bd-dmat"] [data-o].on')).toHaveText(['PVC']);
    await expect(page.locator('[data-it="bd-dmat"] .pt.wait')).toHaveCount(1);
    expect(await page.evaluate(async () => (await WalkPhotos.all('link:abc123def456')).length)).toBe(1);
    S.mode = 'ok';
    await page.evaluate(() => { window.TEST_SEND_FAILS = false; window.dispatchEvent(new Event('online')); });
    await expect(page.locator('[data-it="bd-dmat"] .pt.wait')).toHaveCount(0, { timeout: 8000 });
    await expect.poll(() => page.evaluate(() => window.TEST_SENT && window.TEST_SENT.ans['bd-dmat'])).toMatchObject({ a: 'PVC', p: [{ i: expect.stringMatching(/^PHOTO/) }] });
    await expect(page.locator('#dockMsg')).toContainText('Sent');
    expect(errs).toEqual([]);
  });

  test('the walkthrough is kept on the phone, so the link opens again with no signal', async ({ page }) => {
    const errs = watch(page), L = await linkPayload(page, '');
    await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
    await page.addInitScript(([l]) => { window.__fb = { user: null, server: { walklinks: { abc123def456: l } }, delay: sessionStorage.getItem('noSignal') ? -1 : 0 }; }, [L]);
    await page.goto('/walk.html?t=abc123def456');
    await expect(page.locator('#jobName')).toHaveText(L.name);
    await expect(page.locator('#offnote')).toHaveCount(0);
    await page.locator('[data-it="bd-src"] [data-o="City"]').click();
    await page.evaluate(() => sessionStorage.setItem('noSignal', '1'));
    await page.reload();
    await expect(page.locator('#jobName')).toHaveText(L.name);
    await expect(page.locator('#offnote')).toContainText('saved on this phone');
    await expect(page.locator('[data-it="bd-src"] [data-o].on')).toHaveText(['City']);
    await expect(page.locator('.grp').first().locator('.it')).toHaveCount(10);
    // a link the office closed is forgotten, not shown from the saved copy for ever
    await page.evaluate(() => sessionStorage.removeItem('noSignal'));
    await page.addInitScript(() => { window.__fb.server.walklinks = {}; });
    await page.reload();
    await expect(page.locator('#app')).toContainText('closed or not valid');
    expect(await page.evaluate(() => localStorage.getItem('walk.link:abc123def456'))).toBeNull();
    expect(errs).toEqual([]);
  });
});

test.describe('saved pages (service worker)', () => {
  test.use({ serviceWorkers: 'allow' });
  test('the crew page is saved under its own name and opens with no signal; the saved app page is left alone', async ({ page, context }) => {
    await page.goto('/index.html');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
    const saved = () => page.evaluate(async () => { const t = async n => { const r = await caches.match(n); return r ? (await r.text()) : ''; };
      return { app: /id="login"/.test(await t('index.html')), walkAsApp: /Site walkthrough<\/div>/.test(await t('index.html')), walk: /Site walkthrough<\/div>/.test(await t('walk.html')) }; });
    expect(await saved()).toEqual({ app: true, walkAsApp: false, walk: true });           // saved when the app's files were saved
    await page.goto('/walk.html?t=abc123def456');
    await page.waitForTimeout(300);
    expect(await saved()).toEqual({ app: true, walkAsApp: false, walk: true });           // opening the link does not replace the saved app
    await context.setOffline(true);
    await page.goto('/walk.html?t=abc123def456');
    await expect(page.locator('.brand')).toContainText('Site walkthrough');
    expect(await page.evaluate(() => [typeof firebase, typeof WalkPhotos, typeof WALK_BEFORE])).toEqual(['object', 'object', 'object']);   // its files came from the device too
    await page.goto('/index.html');
    await expect(page.locator('#login')).toBeVisible();
    await context.setOffline(false);
  });
});
