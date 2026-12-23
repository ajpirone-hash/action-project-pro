const { test, expect } = require('@playwright/test');

/* v1.15: bid follow-up, customer on the job and the wider search, in local mode with made-up jobs. */
test.beforeEach(async ({ page }) => { await page.route(/^https?:\/\/(?!localhost)/, r => r.abort()); });
const day = n => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
async function seed(page) {
  await page.goto('/local.html');
  await page.evaluate(d => {
    const add = o => Store.jobs.push(normalizeJob(o));
    add({ id: 'j-old', sv: 'SV26-0201', name: 'Old Mill restrooms', bidStatus: 'Bid Sent', bidTotal: 40000, sentDate: d.m45, startDate: d.m45, customer: 'Harbor Builders' });
    add({ id: 'j-new', sv: 'SV26-0202', name: 'New Depot water heater', bidStatus: 'Bid Sent', bidTotal: 9000, sentDate: d.m3, startDate: d.m3 });
    add({ id: 'j-nodate', sv: 'SV26-0203', name: 'No Date Annex', bidStatus: 'Bid Sent', bidTotal: 5000, startDate: d.m3 });
    add({ id: 'j-due', sv: 'SV26-0204', name: 'Due Soon Clinic', bidStatus: 'Estimating', bidDue: d.p2, startDate: d.m3, notes: 'check the grease trap size', recapLocation: 'Marietta, GA' });
    add({ id: 'j-late', sv: 'SV26-0205', name: 'Late Tower', bidStatus: 'Estimating', bidDue: d.m3, startDate: d.m45 });
    add({ id: 'j-won', sv: 'SV26-0206', name: 'Won Plaza', bidStatus: 'Awarded', bidTotal: 70000, startDate: d.m45, docFiles: [{ id: 'f1', name: 'Backflow submittal.pdf', kind: 'file' }] });
    render();
  }, { m45: day(-45), m3: day(-3), p2: day(2) });
}
const names = page => page.locator('#grid .tile h3').allInnerTexts();
const noSideScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('sent bids show days waiting, estimates show the due date, and the top row counts both', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  const tile = id => page.locator(`#grid .tile[data-id="${id}"]`);
  await expect(tile('j-old').locator('.fu')).toHaveText('Waiting 45 days for an answer');
  await expect(tile('j-old').locator('.fu')).toHaveClass(/hot/);
  await expect(tile('j-old').locator('.cust')).toHaveText('Harbor Builders');
  await expect(tile('j-new').locator('.fu')).toHaveText('Waiting 3 days for an answer');
  await expect(tile('j-new').locator('.fu')).not.toHaveClass(/hot/);
  await expect(tile('j-nodate').locator('.fu')).toContainText('No sent date');
  await expect(tile('j-due').locator('.fu')).toContainText('in 2 days');
  await expect(tile('j-late').locator('.fu')).toContainText('3 days late');
  await expect(tile('j-won').locator('.fu')).toHaveCount(0);
  await expect(page.locator('#kpis [data-kpi="wait"]')).toContainText('3');
  await expect(page.locator('#kpis [data-kpi="wait"]')).toContainText('2 over 30 days');
  await expect(page.locator('#kpis [data-kpi="est"]')).toContainText('2 due within 7 days');
  await noSideScroll(page);
  // a tap on "Waiting on an answer" shows the sent bids, longest wait first (a bid with no sent date leads)
  await page.locator('#kpis [data-kpi="wait"]').click();
  expect(await names(page)).toEqual(['No Date Annex', 'Old Mill restrooms', 'New Depot water heater']);
  await expect(page.locator('#sort')).toHaveValue('waiting');
  await page.locator('#kpis [data-kpi="est"]').click();
  expect(await names(page)).toEqual(['Late Tower', 'Due Soon Clinic']);
  await noSideScroll(page);
  expect(errs).toEqual([]);
});

test('search finds a job by customer, location, notes or a file name', async ({ page }) => {
  await seed(page);
  const find = async q => { await page.locator('#q').fill(q); return names(page); };
  expect(await find('harbor')).toEqual(['Old Mill restrooms']);
  expect(await find('marietta')).toEqual(['Due Soon Clinic']);
  expect(await find('grease trap')).toEqual(['Due Soon Clinic']);
  expect(await find('backflow')).toEqual(['Won Plaza']);
  expect(await find('SV26-0202')).toEqual(['New Depot water heater']);
  expect(await find('depot heater')).toEqual(['New Depot water heater']);   // words in any order, not one exact phrase
  expect(await find('zzzz')).toEqual([]);
});

test('marking a bid Lost asks for a reason once, and the reason shows on the job', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await page.locator('#grid .tile[data-id="j-new"] select[data-status]').selectOption('Lost');
  await expect(page.locator('#pick')).toHaveClass(/open/);
  await expect(page.locator('#pickBox h3')).toHaveText('Why was it lost?');
  await noSideScroll(page);
  await page.locator('#pickBox [data-fur="Price"]').click();
  await page.locator('#fuSave').click();
  expect(await page.evaluate(() => ({ s: Store.get('j-new').bidStatus, r: Store.get('j-new').lostReason }))).toEqual({ s: 'Lost', r: 'Price' });
  await page.locator('#bar .chip[data-f="Lost"]').click();
  await expect(page.locator('#grid .tile[data-id="j-new"] .fu')).toHaveText('Lost: Price');
  // skipping leaves the job Lost with no reason
  await page.locator('#bar .chip[data-f="All"]').click();
  await page.locator('#grid .tile[data-id="j-old"] select[data-status]').selectOption('Lost');
  await page.locator('#fuSkip').click();
  expect(await page.evaluate(() => ({ s: Store.get('j-old').bidStatus, r: Store.get('j-old').lostReason }))).toEqual({ s: 'Lost', r: undefined });
  expect(errs).toEqual([]);
});

test('customer and bid due are on the job page and on New bid, and an old job without them opens fine', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await page.evaluate(() => { JobSections.set('info', true, true); openJob('j-won'); });   // a job saved before v1.15: no customer, no due date
  await expect(page.locator('#drawer [data-k="customer"]')).toHaveValue('');
  await expect(page.locator('#drawer [data-k="bidDue"]')).toHaveValue('');
  await page.locator('#drawer [data-k="customer"]').fill('Harbor Builders');
  await page.locator('#drawer [data-k="customer"]').blur();
  expect(await page.evaluate(() => Store.get('j-won').customer)).toBe('Harbor Builders');
  expect(await page.evaluate(() => [...document.querySelectorAll('#custList option')].map(o => o.value))).toContain('Harbor Builders');
  await noSideScroll(page);
  await page.evaluate(() => closeJob());
  // a new letter for a job with a customer starts from that customer's last letter address
  const addr = await page.evaluate(() => { Store.get('j-old').letter = { address: 'Harbor Builders\n12 Dock St\nSavannah, GA 31401' }; return FollowUp.addressFor(Store.get('j-won')); });
  expect(addr).toBe('Harbor Builders\n12 Dock St\nSavannah, GA 31401');
  // New bid
  await page.locator('#btnNew').or(page.locator('#iostab [data-t="new"]')).locator('visible=true').first().click();
  await expect(page.locator('#nName')).toBeFocused();                  // the window puts the cursor in Job name a moment after it opens
  await page.locator('#nName').fill('Fresh Bid Annex');
  await page.locator('#nCust').fill('Harbor Builders');
  await page.locator('#nDue').fill(day(5));
  await noSideScroll(page);
  await page.locator('#njNext').click();
  const made = await page.evaluate(() => { const j = Store.jobs.find(x => x.name === 'Fresh Bid Annex'); return { c: j.customer, d: FollowUp.dueIn(j) }; });
  expect(made).toEqual({ c: 'Harbor Builders', d: 5 });
  expect(errs).toEqual([]);
});
