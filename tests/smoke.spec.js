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
