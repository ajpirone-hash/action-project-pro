const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

// Outside sites (Firebase, fonts) are blocked so the tests are fast and never touch real data.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
});
function watch(page) {
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  return errs;
}
async function noSideScroll(page) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(o, 'page scrolls sideways by ' + o + 'px').toBeLessThanOrEqual(1);
}

test('signed-out login screen loads with no script errors', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/index.html');
  await expect(page.locator('#login')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await noSideScroll(page);
  expect(errs).toEqual([]);
});

test('page version in header matches the app-version tag', async ({ page }) => {
  await page.goto('/local.html');
  const meta = await page.locator('meta[name="app-version"]').getAttribute('content');
  expect(meta).toMatch(/^v\d+\.\d+$/);
  expect(await page.locator('.tag .ver').first().innerText()).toContain(meta);
});

test('app opens in local mode and the main screens render', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/local.html');
  await expect(page.locator('#btnNew')).toBeAttached();
  await noSideScroll(page);
  for (const name of ['Project Manager', 'Jobs']) {
    const el = page.getByRole('button', { name: new RegExp(name) }).first();
    if (await el.isVisible().catch(() => false)) { await el.click(); await page.waitForTimeout(150); await noSideScroll(page); }
  }
  expect(errs).toEqual([]);
});

test('New bid opens and closes', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/local.html');
  const nb = page.locator('#btnNew').or(page.locator('#iostab [data-t="new"]')).locator('visible=true').first();
  await nb.click();
  await expect(page.locator('#newBox')).toBeVisible();
  await noSideScroll(page);
  await page.keyboard.press('Escape');
  expect(errs).toEqual([]);
});

test('update banner shows when the site has a newer version', async ({ page }) => {
  const cur = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const v = /name="app-version" content="([^"]+)"/.exec(cur)[1];
  let newer = false;
  await page.route(/\?chk=/, r => r.fulfill({ contentType: 'text/html', body: cur.replace('content="' + v + '"', 'content="' + (newer ? 'v99.99' : v) + '"') }));
  await page.goto('/index.html');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(400);
  await expect(page.locator('#updBar.show')).toHaveCount(0);
  newer = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#updBar.show')).toContainText('v99.99');
  await expect(page.getByRole('button', { name: 'Tap to reload' })).toBeVisible();
  await noSideScroll(page);
});

test('walk.html (crew walkthrough link) loads', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/walk.html');
  await expect(page.locator('body')).not.toBeEmpty();
  await noSideScroll(page);
  expect(errs).toEqual([]);
});

// Local-mode job used by the next tests: one awarded job, so the Project Manager page and the job drawer have something to show.
async function withJob(page) {
  await page.goto('/local.html');
  await page.evaluate(() => {
    Store.jobs.unshift(normalizeJob({ id: 'job-test', sv: 'SV26-0001', name: 'Test Plaza plumbing', bidStatus: 'Awarded', bidTotal: 120000, awardDate: '2026-12-01' }));
    render();
  });
}

test('Project Manager page: job list, log sections, no script errors', async ({ page }) => {
  const errs = watch(page);
  await withJob(page);
  await page.evaluate(() => PM.show('job-test'));
  await expect(page.locator('#pmPage')).toContainText('Test Plaza plumbing');
  for (const sec of ['Change orders', 'Submittals', 'RFIs', 'Inspections', 'Foreman reports', 'Meetings']) {
    await page.locator('#pmPage [data-pmsec]').filter({ hasText: sec }).first().click();
    await expect(page.locator('#pmPage .pmcard').nth(1)).toBeVisible();
    await noSideScroll(page);
  }
  expect(errs).toEqual([]);
});

test('job page opens for an awarded job', async ({ page }) => {
  const errs = watch(page);
  await withJob(page);
  await page.evaluate(() => openJob('job-test'));
  await expect(page.locator('#drawer, .drawer').first()).toBeVisible();
  await noSideScroll(page);
  expect(errs).toEqual([]);
});

test('rules check tells current rules from old ones', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/index.html');
  const out = await page.evaluate(async () => {
    const fsOk = { collection: () => ({ doc: () => ({ get: async () => ({}) }) }) };
    const fsOld = { collection: () => ({ doc: () => ({ get: async () => { throw { code: 'permission-denied' }; } }) }) };
    const stOk = { ref: () => ({ getMetadata: async () => { throw { code: 'storage/object-not-found' }; } }) };
    const stOld = { ref: () => ({ getMetadata: async () => { throw { code: 'storage/unauthorized' }; } }) };
    const res = {};
    Cloud.db = fsOk; Cloud.storage = stOk; res.allOk = await Cloud.checkRules();
    Cloud.db = fsOld; Cloud.storage = stOld; res.allOld = await Cloud.checkRules();
    Cloud.db = { collection: () => ({ doc: () => ({ get: async () => { throw { code: 'unavailable' }; } }) }) }; Cloud.storage = null; res.offline = await Cloud.checkRules();
    return res;
  });
  expect(out.allOk).toEqual({ fs: 'ok', st: 'ok' });
  expect(out.allOld).toEqual({ fs: 'old', st: 'old' });
  expect(out.offline).toEqual({ fs: 'unknown', st: 'none' });
  expect(errs).toEqual([]);
});

test('every script/style file loads and carries the current version stamp', async ({ page, request }) => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const v = /name="app-version" content="([^"]+)"/.exec(html)[1];
  const refs = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)\?v=([^"]+)"/g)];
  expect(refs.length).toBeGreaterThan(20);
  for (const [, file, ver] of refs) {
    expect(ver, file + ' has an old ?v= (run tools/bump-version.py)').toBe(v);
    expect((await request.get('/' + file)).ok(), file + ' is missing').toBeTruthy();
  }
});

test('the app opens with no signal after one visit (service worker)', async ({ page, context }) => {
  const errs = watch(page);
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
  const saved = await page.evaluate(async () => (await (await caches.open((await caches.keys()).find(k => k.startsWith('ap-shell-')))).keys()).length);
  expect(saved).toBeGreaterThan(30);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#login')).toBeVisible();
  await expect(page.locator('meta[name="app-version"]')).toHaveAttribute('content', /^v\d+\.\d+$/);
  expect(await page.evaluate(() => typeof firebase)).toBe('object');   // the saved Firebase SDK loaded too
  await context.setOffline(false);
  expect(errs).toEqual([]);
});

test('a file opened from Firebase Storage still opens with no signal', async ({ page, context }) => {
  const url = 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/docs%2Fmain%2Fjob%2Fletter.pdf?alt=media&token=abc';
  await context.route(url, r => r.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: '%PDF-1.4 test file' }));
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
  const online = await page.evaluate(u => fetch(u).then(r => r.text()), url);
  expect(online).toContain('%PDF');
  await page.waitForTimeout(300);
  await context.unroute(url);                    // from here on only the saved copy can answer
  await context.setOffline(true);
  const offline = await page.evaluate(u => fetch(u).then(r => r.text()), url);
  expect(offline).toContain('%PDF');
  await context.setOffline(false);
});

test('Teams chat: link parser finds the chat id, and the card is off until set up', async ({ page }) => {
  const errs = watch(page);
  await page.goto('/local.html');
  await expect(page.locator('#btnNew')).toBeAttached();
  const r = await page.evaluate(() => ({
    a: TeamsChat.parse('https://teams.microsoft.com/l/chat/19%3Aabc123-def_456%40thread.v2/conversations?context=%7B%7D'),
    b: TeamsChat.parse('https://teams.microsoft.com/l/message/19:12ab3c4d-a123_12a3bcd4-1234@unq.gbl.spaces/1743033793614?context=x'),
    c: TeamsChat.parse('https://example.com/nothing'),
    off: TeamsChat.enabled(),
  }));
  expect(r.a).toBe('19:abc123-def_456@thread.v2');
  expect(r.b).toBe('19:12ab3c4d-a123_12a3bcd4-1234@unq.gbl.spaces');
  expect(r.c).toBe('');
  expect(r.off).toBe(false);
  expect(errs).toEqual([]);
});
