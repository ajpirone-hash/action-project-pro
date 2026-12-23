const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* The signed-in app, run against tests/fake-firebase.js with made-up jobs. Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');

// Jobs exactly as the app saves them, so an untouched job is never seen as changed.
async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(() => {
    const job = o => JSON.stringify(normalizeJob(o));
    return {
      a: job({ id: 'job-a', sv: 'SV26-0101', name: 'Alpha Clinic plumbing', bidStatus: 'Awarded', bidTotal: 50000, awardDate: '2026-12-01', notes: 'saved on this device' }),
      aNew: job({ id: 'job-a', sv: 'SV26-0101', name: 'Alpha Clinic plumbing', bidStatus: 'Awarded', bidTotal: 50000, awardDate: '2026-12-01', notes: 'changed by someone else' }),
      b: job({ id: 'job-b', sv: 'SV26-0102', name: 'Bravo School boiler', bidStatus: 'Bid Sent', bidTotal: 20000, sentDate: '2026-12-10' }),
      c: job({ id: 'job-c', sv: 'SV26-0103', name: 'Charlie Lofts repipe', bidStatus: 'Estimating' }),
      settings: JSON.stringify(Store.settings), intake: JSON.stringify({ assign: {}, filed: [] })
    };
  });
}
const meta = F => ({ settings: { json: F.settings, by: 'x' }, intake: { json: F.intake, by: 'x' } });
async function open(page, fb, url = '/index.html') {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ user: 'boss@example.com', writes: [] }, fb));
  await page.goto(url);
}
const jobWrites = page => page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/jobs').map(w => w.id));

test('opens with the jobs saved on this device, then takes the server changes', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await page.addInitScript(() => { window.__t0 = Date.now(); });
  await open(page, {
    delay: 2500,
    cache: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' }, 'job-b': { json: F.b, by: 'x' } }, 'ws/main/meta': meta(F) },
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.aNew, by: 'pat@example.com' }, 'job-b': { json: F.b, by: 'x' }, 'job-c': { json: F.c, by: 'pat@example.com' } }, 'ws/main/meta': meta(F) }
  });
  await expect(page.locator('#grid .tile')).toHaveCount(2);                       // saved jobs are up before the server has answered
  expect(await page.evaluate(() => Date.now() - window.__t0)).toBeLessThan(2000);
  await expect(page.locator('#login')).not.toHaveClass(/open/);
  await expect(page.locator('#syncPill')).toHaveText('Checking for updates…');
  expect(await page.evaluate(() => Store.get('job-a').notes)).toBe('saved on this device');
  await expect(page.locator('#grid .tile')).toHaveCount(3);                       // the server's new job arrives
  expect(await page.evaluate(() => Store.get('job-a').notes)).toBe('changed by someone else');
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  expect(await jobWrites(page)).toEqual([]);                                      // opening the app sends nothing
  expect(errs).toEqual([]);
});

test('a change made before the server answers never overwrites newer work', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, {
    delay: 2000,
    cache: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' }, 'job-b': { json: F.b, by: 'x' } }, 'ws/main/meta': meta(F) },
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.aNew, by: 'pat@example.com' }, 'job-b': { json: F.b, by: 'x' } }, 'ws/main/meta': meta(F) }
  });
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await page.evaluate(() => { Store.get('job-a').priority = 'High'; Store.get('job-b').priority = 'High'; Store.save(); });
  expect(await jobWrites(page)).toEqual([]);                                      // held until the server's copy is in
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  expect(await jobWrites(page)).toEqual(['job-b']);                               // job-b was unchanged on the server, so its edit is sent
  const a = await page.evaluate(() => ({ notes: Store.get('job-a').notes, pri: Store.get('job-a').priority, srv: JSON.parse(window.__fb.server['ws/main/jobs']['job-a'].json).notes }));
  expect(a).toEqual({ notes: 'changed by someone else', pri: 'Normal', srv: 'changed by someone else' });   // job-a keeps the newer server copy
});

test('with no signal the saved jobs show right away, not after 8 seconds', async ({ page }) => {
  const F = await fixtures(page);
  await page.addInitScript(() => { window.__t0 = Date.now(); });
  await open(page, { delay: -1, user: 'crew@example.com',
    cache: { 'members': { 'crew@example.com': { role: 'dept' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F) }, server: {} });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => Date.now() - window.__t0)).toBeLessThan(3000);
  expect(await page.evaluate(() => window.__fb.writes.length)).toBe(0);
});

test('a device with nothing saved still waits for the server', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, { delay: 600, cache: {},
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F) } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => Store.settings.contacts === undefined || Array.isArray(Store.settings.contacts))).toBeTruthy();
  expect(await jobWrites(page)).toEqual([]);
});

test('a job link opens that job after sign-in', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  const data = { 'members': { 'crew@example.com': { role: 'dept' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' }, 'job-b': { json: F.b, by: 'x' } }, 'ws/main/meta': meta(F) };
  await open(page, { delay: 300, user: 'crew@example.com', cache: {}, server: data }, '/index.html#job/job-b');
  await expect(page.locator('#drawer')).toHaveClass(/open/);
  await expect(page.locator('#drawer h2')).toContainText('Bravo School boiler');
  expect(await page.evaluate(() => location.hash)).toBe('');
  // a link to a job that is gone says so and opens nothing
  await page.evaluate(() => { closeJob(); location.hash = '#job/job-zzz'; });
  await expect(page.locator('#toast')).toContainText("isn't in the app anymore");
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  expect(errs).toEqual([]);
});

test('Actions menu copies a link to the job', async ({ page }) => {
  await page.goto('/local.html');
  await page.evaluate(() => {
    Store.jobs.unshift(normalizeJob({ id: 'job-test', sv: 'SV26-0001', name: 'Test Plaza plumbing', bidStatus: 'Awarded', bidTotal: 120000 }));
    render(); openJob('job-test');
    window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } }, configurable: true });
  });
  await page.locator('#njAct').click();
  await page.locator('.njmenu [data-act="copylink"]').click();
  await expect(page.locator('#toast')).toContainText('Job link copied');
  expect(await page.evaluate(() => window.__copied)).toMatch(/\/local\.html#job\/job-test$/);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(o).toBeLessThanOrEqual(1);
});

/* v1.15: the blank warehouse forms move out of the page and into Firebase (js/toolform-store.js) */
const formDocs = page => page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/files').map(w => w.id).sort());

test('the blank warehouse forms are no longer loaded with the page, and still open when needed', async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const asked = []; page.on('request', r => { if (/toolform-templates/.test(r.url())) asked.push(r.url()); });
  await page.goto('/local.html');
  await expect(page.locator('#btnNew')).toBeAttached();
  expect(asked).toEqual([]);                                             // not part of opening the app
  const parts = await page.evaluate(async () => Promise.all(['truck', 'tool', 'stock'].map(async k => Zip.read(ToolForms.b64(await ToolTpl.get(k))).length)));
  parts.forEach(n => expect(n).toBeGreaterThan(3));                       // each one is a real workbook
  expect(asked.length).toBe(1);                                          // fetched once, only when a form is made
});

test('the first editor to open the app copies the forms into Firebase, once', async ({ page }) => {
  test.setTimeout(45000);
  const F = await fixtures(page);
  const base = { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F) };
  await open(page, { delay: 100, cache: {}, server: base });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  await expect.poll(() => formDocs(page), { timeout: 15000 }).toEqual(['toolform-meta', 'toolform-stock', 'toolform-tool', 'toolform-truck']);
  const saved = await page.evaluate(() => { const s = window.__fb.server['ws/main/files']; return { truck: s['toolform-truck'].b64.length, by: s['toolform-meta'].by }; });
  expect(saved.truck).toBeGreaterThan(50000);
  expect(saved.by).toBe('boss@example.com');
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('there');     // a second run finds them and writes nothing
  expect((await formDocs(page)).length).toBe(4);
});

test('forms already in Firebase are used as they are; a view-only login copies nothing', async ({ page }) => {
  const F = await fixtures(page);
  const fake = 'A'.repeat(2000);
  const files = { 'toolform-meta': { at: '2026-12-01T00:00:00.000Z', by: 'boss@example.com' }, 'toolform-truck': { b64: fake + 'T' }, 'toolform-stock': { b64: fake + 'S' }, 'toolform-tool': { b64: fake + 'L' } };
  const asked = []; page.on('request', r => { if (/toolform-templates/.test(r.url())) asked.push(r.url()); });
  await open(page, { delay: 100, user: 'crew@example.com', cache: {},
    server: { 'members': { 'crew@example.com': { role: 'dept' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F), 'ws/main/files': files } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('skip');
  expect(await page.evaluate(async () => (await ToolTpl.get('truck')).slice(-1))).toBe('T');
  expect(asked).toEqual([]);                                             // the copy in the app's code is not touched
  expect(await page.evaluate(() => window.__fb.writes.length)).toBe(0);
});
