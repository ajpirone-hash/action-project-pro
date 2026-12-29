const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.21 A change order's number (the CO 1, CO 2 tabs on a job) must not move when another one is added.
   The signed-in app, run against tests/fake-firebase.js with made-up jobs. Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });   // one test opens the app twice: the offline worker would hand the second visit the real Firebase files

// Jobs exactly as the app saves them. The three change orders carry no coAt, like every change order saved before v1.21.
async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(() => {
    const job = o => JSON.stringify(normalizeJob(o));
    return {
      m: job({ id: 'SV25-0500', sv: 'SV25-0500', name: 'Mike Tower plumbing', bidStatus: 'Awarded', bidTotal: 90000, awardDate: '2026-10-01' }),
      co1: job({ id: 'SV26-0201', sv: 'SV26-0201', name: 'FIRST CHANGE', parentId: 'SV25-0500', bidStatus: 'Awarded', bidTotal: 1000 }),
      co2: job({ id: 'job-1790000000001', sv: 'SV26-0300', name: 'SECOND CHANGE', parentId: 'SV25-0500', bidStatus: 'Awarded', bidTotal: 2000 }),
      co3: job({ id: 'job-1790000000002', sv: 'SV26-0400', name: 'THIRD CHANGE', parentId: 'SV25-0500', bidStatus: 'Awarded', bidTotal: 3000 }),
      late: job({ id: 'job-1790000000003', sv: 'SV26-0450', name: 'FROM THE OTHER DEVICE', parentId: 'SV25-0500', bidStatus: 'Estimating', coAt: 1790000000003 }),
      old: job({ id: 'SV24-0050', sv: 'SV24-0050', name: 'OLDER BID', bidStatus: 'Bid Sent', bidTotal: 500 }),
      settings: JSON.stringify(Store.settings), intake: JSON.stringify({ assign: {}, filed: [] })
    };
  });
}
const members = { 'boss@example.com': { role: 'manager' } };
// the server hands jobs over in the order of their saved ids, so the made-up server does too
const jobsOf = (F, keys) => Object.fromEntries(keys.map(k => [JSON.parse(F[k]).id, { json: F[k], by: 'x' }]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
const world = (F, keys) => ({ 'members': members, 'ws/main/jobs': jobsOf(F, keys), 'ws/main/meta': { settings: { json: F.settings, by: 'x' }, intake: { json: F.intake, by: 'x' } } });
async function open(page, fb) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ user: 'boss@example.com', writes: [] }, fb));
  await page.goto('/index.html');
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
}
// the change order tabs on the open job, as read on screen: ['CO 1 FIRST CHANGE', ...]
const tabs = async page => {
  await page.evaluate(() => openJob('SV25-0500'));
  return page.evaluate(() => [...document.querySelectorAll('#drawer .jtab')].map(b => b.querySelector('b').textContent + ' ' + ((b.querySelector('.jn') || {}).textContent || '')).filter(t => /^CO /.test(t)));
};
const OLD = ['CO 1 FIRST CHANGE', 'CO 2 SECOND CHANGE', 'CO 3 THIRD CHANGE'];
const jobWrites = page => page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/jobs').map(w => w.id));

test('a new change order goes last and the others keep their numbers', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, { server: world(F, ['m', 'co1', 'co2', 'co3']) });
  expect(await tabs(page)).toEqual(OLD);
  expect(await jobWrites(page)).toEqual([]);                                      // opening changes nothing on change orders saved before v1.21

  await page.evaluate(() => newChangeOrder('SV25-0500'));
  await expect(page.locator('#ncoJob')).toContainText('this will be CO 4');
  await page.fill('#ncoName', 'NEW CHANGE');
  await page.click('#ncoCreate');
  await expect(page.locator('#toast')).toContainText('Change order 4 added');
  expect(await tabs(page)).toEqual([...OLD, 'CO 4 NEW CHANGE']);

  // only the new change order was saved, and the old ones were not touched
  const ids = await jobWrites(page);
  expect(ids).toHaveLength(1);
  expect(ids[0]).toMatch(/^job-\d+$/);

  // the app opened again, on this device or another: same numbers
  const saved = await page.evaluate(() => window.__fb.server);
  saved['ws/main/jobs'] = Object.fromEntries(Object.entries(saved['ws/main/jobs']).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  await open(page, { server: saved });
  expect(await page.evaluate(() => Store.jobs.length)).toBe(5);
  expect(await tabs(page)).toEqual([...OLD, 'CO 4 NEW CHANGE']);
  expect(errs).toEqual([]);
});

test('a change order made on another device arrives last, not as CO 1', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, { delay: 400, cache: world(F, ['m', 'co1', 'co2', 'co3']), server: world(F, ['m', 'co1', 'co2', 'co3', 'late']) });
  await expect.poll(() => page.evaluate(() => Store.jobs.length)).toBe(5);
  expect(await tabs(page)).toEqual([...OLD, 'CO 4 FROM THE OTHER DEVICE']);
});

test('an older job added as a change order goes last too', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, { server: world(F, ['m', 'co1', 'co2', 'co3', 'old']) });
  await page.evaluate(() => pickParent(Store.get('SV24-0050')));
  await page.click('[data-pk="SV25-0500"]');
  await page.click('#pkOk');
  await expect(page.locator('#toast')).toContainText('Added as a change order');
  expect(await tabs(page)).toEqual([...OLD, 'CO 4 OLDER BID']);
  expect(await jobWrites(page)).toEqual(['SV24-0050']);                           // the old change orders were not saved again

  // one more after it still goes to the end, even on a device whose clock runs behind
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() - 86400000; });
  await page.evaluate(() => newChangeOrder('SV25-0500'));
  await page.fill('#ncoName', 'LAST ONE');
  await page.click('#ncoCreate');
  expect(await tabs(page)).toEqual([...OLD, 'CO 4 OLDER BID', 'CO 5 LAST ONE']);
});
