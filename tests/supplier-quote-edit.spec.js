const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.22 The quote # and the amount of a supplier quote already on a bid can be typed right in the list (Build the bid, Supplier Quotes).
   The signed-in app, run against tests/fake-firebase.js with a made-up job. Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });

// A job as the app saves it. The last quote is an old short line with no quote # and no amount: it must still open and take typing.
async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(() => ({
    job: JSON.stringify(normalizeJob({ id: 'SV26-9001', sv: 'SV26-9001', name: 'ZZ SAMPLE Maple Street clinic', bidStatus: 'Estimating',
      quotes: [
        { supplier: 'Sample Supply Co', quote: 'Q-10442', desc: 'Copper pipe, valves and fittings', cat: 'Pipe, Valves, Fittings', date: '2026-12-10', amount: 48215.5, use: 'Yes' },
        { supplier: 'Example Fixtures', quote: '77120-B', desc: 'Fixtures and trim', cat: 'Equipment', date: '2026-12-12', amount: 23980, use: 'Yes' },
        { supplier: 'Old Short Line Co', desc: 'Typed in long ago' }] })),
    settings: JSON.stringify(Store.settings), intake: JSON.stringify({ assign: {}, filed: [] })
  }));
}
const world = (F, role) => ({ members: { 'boss@example.com': { role } }, 'ws/main/jobs': { 'SV26-9001': { json: F.job, by: 'x' } }, 'ws/main/meta': { settings: { json: F.settings, by: 'x' }, intake: { json: F.intake, by: 'x' } } });
async function open(page, F, role = 'manager') {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, { user: 'boss@example.com', writes: [], server: world(F, role) });
  await page.goto('/index.html');
  await expect(page.locator('#syncPill')).toHaveText(role === 'manager' ? 'Saved · live' : 'Live · view only');
  await page.evaluate(() => { bidTab = 'bq'; openJob('SV26-9001'); });
  await expect(page.locator('[data-log="bq"] tbody tr')).toHaveCount(3);
}
const box = (page, line, key) => page.locator(`[data-log="bq"] [data-edit="${line}"][data-ek="${key}"]`);
const total = page => page.locator('[data-log="bq"] tfoot td.num');
const quotes = page => page.evaluate(() => Store.get('SV26-9001').quotes);
// the job as it was last sent to the server
const sent = page => page.evaluate(() => { const w = window.__fb.writes.filter(x => x.path === 'ws/main/jobs' && x.id === 'SV26-9001').pop(); return w ? JSON.parse(w.data.json).quotes : null; });

test('the amount of a saved quote can be typed over, and the bid adds up again', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, F);
  await expect(box(page, 0, 'amount')).toHaveValue('$48,215.50');
  await expect(total(page)).toHaveText('$72,195.50');
  expect(await page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/jobs').length)).toBe(0);   // opening saves nothing
  const before = await page.evaluate(() => bidBuild(Store.get('SV26-9001')).suggested);

  // on a phone the list is wider than the screen: it must not slide back to the left when the page is drawn again
  const slid = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('[data-log="bq"] .tscroll, [data-log="bq"] table')].map(x => x.scrollLeft)));
  await box(page, 0, 'amount').fill('50,000');
  const left = await slid();
  await box(page, 0, 'amount').press('Enter');
  await expect(total(page)).toHaveText('$73,980.00');
  expect(await slid()).toBe(left);
  await expect(box(page, 0, 'amount')).toBeInViewport();
  await expect(box(page, 0, 'amount')).toHaveValue('$50,000.00');
  await expect(box(page, 0, 'amount')).toBeFocused();                       // the page was drawn again and you are still in the box
  expect((await quotes(page))[0].amount).toBe(50000);
  await expect.poll(() => sent(page).then(q => q && q[0].amount)).toBe(50000);
  expect(await page.evaluate(() => bidBuild(Store.get('SV26-9001')).suggested)).toBeGreaterThan(before);
  await expect(page.locator('#drawer .btot .r.big b')).toHaveText(await page.evaluate(() => money(bidBuild(Store.get('SV26-9001')).suggested)));

  // every other part of the three quotes is as it was
  const q = await sent(page), was = JSON.parse(JSON.parse(F.job) && F.job).quotes;
  expect(q.map(x => ({ ...x, amount: 0 }))).toEqual(was.map(x => ({ ...x, amount: 0 })));

  // the old short line: an empty amount shows $0.00 and takes a number
  await expect(box(page, 2, 'amount')).toHaveValue('$0.00');
  await box(page, 2, 'amount').fill('$1,250.75');
  await box(page, 2, 'amount').press('Enter');
  await expect(total(page)).toHaveText('$75,230.75');
  expect((await quotes(page))[2].amount).toBe(1250.75);
  expect(errs).toEqual([]);
});

test('the quote # can be typed over, and moving to the next box keeps your place', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F);
  await box(page, 1, 'quote').fill('77120-C');
  await page.keyboard.press('Tab');                                         // on to the next box on the line: the page is drawn again under you
  await expect.poll(() => quotes(page).then(q => q[1].quote)).toBe('77120-C');
  await expect(box(page, 1, 'quote')).toHaveValue('77120-C');
  await expect(box(page, 1, 'cat')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box(page, 1, 'amount')).toBeFocused();
  await page.keyboard.type('24100');                                        // the box is selected, so typing replaces the number
  await page.keyboard.press('Enter');
  await expect(box(page, 1, 'amount')).toHaveValue('$24,100.00');
  await expect.poll(() => sent(page).then(q => q && [q[1].quote, q[1].amount])).toEqual(['77120-C', 24100]);

  // a quote # can be given to the old line that never had one
  await box(page, 2, 'quote').fill('  OLD-7 ');
  await box(page, 2, 'quote').press('Enter');
  await expect.poll(() => quotes(page).then(q => q[2].quote)).toBe('OLD-7');

  // a tap or click straight into another box lands in that box, with the caret where it was put
  await box(page, 0, 'quote').fill('Q-10443');
  await box(page, 0, 'amount').click();
  await expect.poll(() => quotes(page).then(q => q[0].quote)).toBe('Q-10443');
  await expect(box(page, 0, 'amount')).toBeFocused();
  await expect(box(page, 0, 'amount')).toHaveValue('$48,215.50');
});

test('something that is not a number is refused and the old amount stays', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F);
  await box(page, 0, 'amount').fill('about 50k');
  await box(page, 0, 'amount').press('Enter');
  await expect(page.locator('#toast')).toContainText('Type the amount as a number');
  await expect(box(page, 0, 'amount')).toHaveValue('$48,215.50');
  expect((await quotes(page))[0].amount).toBe(48215.5);
  expect(await sent(page)).toBe(null);                                      // nothing was saved

  // the same number typed another way saves nothing either
  await box(page, 0, 'amount').fill('48215.50');
  await box(page, 0, 'amount').press('Enter');
  await expect(box(page, 0, 'amount')).toHaveValue('$48,215.50');
  expect(await sent(page)).toBe(null);

  expect(await page.evaluate(() => ['$1,234.5', '1234.50', ' 12 ', '', '(120)', '-45.10', '.5', '7.', '1.2.3', '12abc', '$', '-'].map(typedMoney)))
    .toEqual([1234.5, 1234.5, 12, 0, -120, -45.1, 0.5, 7, null, null, 0, null]);
});

test('a button pressed right after typing still works, and a half-filled new line is kept', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F);
  await page.fill('[data-log="bq"] [data-add="supplier"]', 'Half Typed Supply');   // a new line being filled in, not added yet
  await box(page, 0, 'amount').fill('40000');
  await page.locator('#useBid').click();                                          // straight from the box to a button
  await expect(page.locator('#toast')).toContainText('Bid total updated');
  expect(await page.evaluate(() => { const j = Store.get('SV26-9001'); return [j.quotes[0].amount, j.bidTotal === Math.round(bidBuild(j).suggested * 100) / 100]; })).toEqual([40000, true]);

  await page.fill('[data-log="bq"] [data-add="supplier"]', 'Half Typed Supply');
  await box(page, 1, 'amount').fill('20000');
  await box(page, 1, 'amount').press('Enter');
  await expect(total(page)).toHaveText('$60,000.00');
  await expect(page.locator('[data-log="bq"] [data-add="supplier"]')).toHaveValue('Half Typed Supply');
  await page.fill('[data-log="bq"] [data-add="amount"]', '500');
  await page.click('[data-log="bq"] [data-addrow]');
  await expect(page.locator('[data-log="bq"] tbody tr')).toHaveCount(4);
  await expect(box(page, 3, 'amount')).toHaveValue('$500.00');
});

test('typing in the next box before the page has been drawn again loses nothing', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F);
  // all in one go, faster than any hand: change the quote #, move to the amount and start typing before the redraw
  await page.evaluate(() => {
    const q = document.querySelector('[data-log="bq"] [data-edit="1"][data-ek="quote"]'), a = document.querySelector('[data-log="bq"] [data-edit="1"][data-ek="amount"]');
    q.focus(); q.value = '77120-D'; q.dispatchEvent(new Event('change', { bubbles: true }));
    a.focus(); a.value = '24'; a.setSelectionRange(2, 2);
  });
  await expect.poll(() => page.evaluate(() => document.querySelector('[data-log="bq"] [data-edit="1"][data-ek="quote"]').defaultValue)).toBe('77120-D');   // drawn again
  await expect(box(page, 1, 'amount')).toBeFocused();
  await expect(box(page, 1, 'amount')).toHaveValue('24');
  await page.keyboard.type('100');
  await page.keyboard.press('Enter');
  await expect(box(page, 1, 'amount')).toHaveValue('$24,100.00');
  expect((await quotes(page))[1]).toMatchObject({ quote: '77120-D', amount: 24100 });
});

test('a view only login sees the numbers but cannot type in them', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F, 'dept');
  await expect(box(page, 0, 'amount')).toHaveValue('$48,215.50');
  await expect(box(page, 0, 'amount')).toBeDisabled();
  await expect(box(page, 0, 'quote')).toBeDisabled();
  expect(await page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/jobs').length)).toBe(0);
});

test('the boxes fit their column and can be read in light and dark', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F);
  for (const mode of ['light', 'dark']) {
    await page.evaluate(m => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
    for (const key of ['quote', 'amount']) {
      const r = await box(page, 0, key).evaluate(el => {
        const td = el.closest('td').getBoundingClientRect(), b = el.getBoundingClientRect(), cs = getComputedStyle(el);
        const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        let bg = cs.backgroundColor, n = el; while (/rgba\(.*, 0\)|transparent/.test(bg) && (n = n.parentElement)) bg = getComputedStyle(n).backgroundColor;
        const a = lum(rgb(cs.color)), z = lum(rgb(bg));
        return { inside: b.left >= td.left - 1 && b.right <= td.right + 1, shows: el.scrollWidth <= el.clientWidth + 1, tall: b.height, contrast: (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) };
      });
      expect(r.inside, `${key} box stays inside its column (${mode})`).toBe(true);
      expect(r.shows, `${key} shows in full (${mode})`).toBe(true);
      expect(r.contrast, `${key} can be read (${mode})`).toBeGreaterThan(4.5);
    }
  }
});
