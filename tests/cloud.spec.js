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

/* The blank warehouse forms live in Firebase, never in the app's code (js/toolform-store.js). v1.15 moved them there;
   v1.16 took the copy out of the code. The tests use made-up stand-in workbooks: our real blanks must not be in the repo. */
const formDocs = page => page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/files').map(w => w.id).sort());
const formReads = page => page.evaluate(() => window.__fb.reads.filter(r => /^ws\/main\/files\/toolform-/.test(r)));
const AT = '2026-12-01T00:00:00.000Z';
// Three small made-up Excel-style zip files, built with the app's own zip writer. Call after fixtures() (it loads a page).
const standIns = page => page.evaluate(async at => {
  const enc = new TextEncoder(), files = { 'toolform-meta': { at, by: 'boss@example.com', from: 'test' } };
  for (const k of ['truck', 'stock', 'tool']) {
    const ents = ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml', 'made-up-' + k + '.txt'].map(n => {
      const data = enc.encode('<x>' + (n + ' ').repeat(12) + '</x>');
      return { flags: 0x800, method: 0, time: 0, date: 33, crc: Zip.crc(data), csize: data.length, usize: data.length, nameBytes: enc.encode(n), data };
    });
    const u8 = new Uint8Array(await Zip.write(ents).arrayBuffer()); let bin = ''; u8.forEach(c => bin += String.fromCharCode(c));
    files['toolform-' + k] = { b64: btoa(bin) };
  }
  return files;
}, AT);
const noFormsInCode = page => { const asked = []; page.on('request', r => { if (/toolform-templates/.test(r.url())) asked.push(r.url()); }); return asked; };

test('the blank warehouse forms are not in the app\'s code', async ({ request }) => {
  expect(fs.existsSync(path.join(__dirname, '..', 'js', 'toolform-templates.js'))).toBe(false);
  expect((await request.get('/js/toolform-templates.js')).status()).toBe(404);
  for (const f of ['index.html', 'sw.js', 'js/toolform-store.js', 'js/tools-and-contacts.js'])
    expect(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).not.toMatch(/TOOLFORM_TPL|toolform-templates\.js['"?]/);
});

test('the blank warehouse forms come from Firebase and are kept on the device for when there is no signal', async ({ page }) => {
  test.setTimeout(45000);
  const F = await fixtures(page), files = await standIns(page), asked = noFormsInCode(page);
  await open(page, { delay: 100, cache: {},
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F), 'ws/main/files': files } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  // a few seconds after opening, the forms are on this device without anyone asking for them
  await expect.poll(() => page.evaluate(() => IDB.get('toolformTpl').then(t => (t && t.at) || '')), { timeout: 15000 }).toBe(AT);
  const got = await page.evaluate(async () => Promise.all(['truck', 'tool', 'stock'].map(async k => Zip.read(ToolForms.b64(await ToolTpl.get(k))).map(e => e.name).pop())));
  expect(got).toEqual(['made-up-truck.txt', 'made-up-tool.txt', 'made-up-stock.txt']);   // each is the workbook Firebase holds, whole
  // later visits only ask Firebase which copy it holds; the three big files are not read again
  await page.evaluate(() => { window.__fb.reads.length = 0; });
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('there');
  expect(await formReads(page)).toEqual(['ws/main/files/toolform-meta']);
  // no signal and nothing in memory: the device's own copy still makes the forms
  await page.evaluate(() => { window.__fb.deny = ['ws/main/files']; ToolTpl.mem = null; });
  expect(await page.evaluate(async () => Zip.read(ToolForms.b64(await ToolTpl.get('truck'))).length)).toBe(5);
  expect(await formDocs(page)).toEqual([]);                               // the app never writes these docs
  expect(asked).toEqual([]);
});

test('a newer copy in Firebase replaces the one on the device', async ({ page }) => {
  const F = await fixtures(page), files = await standIns(page);
  await open(page, { delay: 100, cache: {},
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F), 'ws/main/files': files } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('there');
  const before = await page.evaluate(async () => (await ToolTpl.get('truck')).length);
  await page.evaluate(() => { const f = window.__fb.server['ws/main/files']; f['toolform-meta'].at = '2027-01-05T00:00:00.000Z'; f['toolform-truck'].b64 += 'QUJD'; });
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('there');
  expect(await page.evaluate(async () => (await ToolTpl.get('truck')).length)).toBe(before + 4);
  expect(await page.evaluate(() => IDB.get('toolformTpl').then(t => t.at))).toBe('2027-01-05T00:00:00.000Z');
  expect(await formDocs(page)).toEqual([]);
});

test('with no copy in Firebase and none on the device, the app says so and writes nothing', async ({ page }) => {
  const F = await fixtures(page), asked = noFormsInCode(page);
  await open(page, { delay: 100, cache: {},
    server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F) } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('none');
  expect(await page.evaluate(() => ToolTpl.get('truck').then(() => 'got one', e => e.message))).toMatch(/blank warehouse forms could not be loaded/);
  expect(await formDocs(page)).toEqual([]);
  expect(asked).toEqual([]);
});

test('a view-only login reads the forms from Firebase when it needs them and writes nothing', async ({ page }) => {
  const F = await fixtures(page);
  const fake = 'A'.repeat(2000);
  const files = { 'toolform-meta': { at: '2026-12-01T00:00:00.000Z', by: 'boss@example.com' }, 'toolform-truck': { b64: fake + 'T' }, 'toolform-stock': { b64: fake + 'S' }, 'toolform-tool': { b64: fake + 'L' } };
  const asked = noFormsInCode(page);
  await open(page, { delay: 100, user: 'crew@example.com', cache: {},
    server: { 'members': { 'crew@example.com': { role: 'dept' } }, 'ws/main/jobs': { 'job-a': { json: F.a, by: 'x' } }, 'ws/main/meta': meta(F), 'ws/main/files': files } });
  await expect(page.locator('#grid .tile')).toHaveCount(1);
  expect(await page.evaluate(() => ToolTpl.migrate())).toBe('skip');
  expect(await page.evaluate(async () => (await ToolTpl.get('truck')).slice(-1))).toBe('T');
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => window.__fb.writes.length)).toBe(0);
});
