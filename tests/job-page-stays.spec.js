const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.17 The foreman's job page stays where it was left, and a time sheet can always be closed.
   Run against tests/fake-firebase.js with made-up jobs. Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });
const OWNER = (/"owner":\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8')) || [])[1];
const SAM = 'sam@example.com';

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(SAM => {
    const t = Crew.today(), d = n => Crew.addDays(t, n);
    const lines = (n, tag) => Array.from({ length: n }, (_, i) => ({ id: tag + i, desc: 'Made-up fitting ' + tag + ' number ' + i + (i % 4 ? '' : ', long name that runs on to a second line on a phone'), unit: 'ea', qty: 8, g: i % 3 === 0 ? 'onsite' : i % 3 === 1 ? 'order' : 'return' }));
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', customer: 'Northside Builders', recapLocation: '100 Main St, Atlanta', bidStatus: 'Awarded', bidTotal: 5, awardDate: '2026-12-01', foremen: [SAM], mlist: lines(90, 'a'),
      /* answers of several lines: their boxes are drawn one line tall and grown afterwards, which is what made the page jump */
      openItems: Array.from({ length: 8 }, (_, i) => ({ id: 'o' + i, kind: 'field', text: 'Verify made-up thing ' + i, ans: 'first line\nsecond line\nthird line\nfourth line\nfifth line', done: false, at: '2026-12-10T10:00:00Z', by: 'boss@example.com' })),
      crew: { set: true, on: true, days: [1, 2, 3, 4, 5], hrs: 8, wkHrs: 8, otAfter: 8, members: [{ id: 'cw1', name: 'Sam Field', cls: 'Foreman', start: d(-10), thru: t }] } });
    const e = normalizeJob({ id: 'job-e', sv: 'SV26-0105', jobNo: '26-120', name: 'Echo Labs gas piping', bidStatus: 'Awarded', bidTotal: 5, awardDate: '2026-12-12', foremen: [SAM], mlist: lines(90, 'e') });
    Store.jobs = [a, e];
    const doc = j => { const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    const fld = j => ({ json: Field.json(j), who: Field.who(j), v: Field.V, by: 'boss@example.com' });
    return { jobs: { 'job-a': doc(a), 'job-e': doc(e) }, field: { 'job-a': fld(a), 'job-e': fld(e) },
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } } };
  }, SAM);
}
/* who: 'foreman' = Sam's own login. 'view' = the owner looking at the app as Sam (v1.16 view as). */
async function open(page, F, who) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  const fb = who === 'view' ? { user: OWNER, server: { members: { [SAM]: { role: 'foreman' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta, 'ws/main/field': F.field } }
    : { user: SAM, server: { members: { [SAM]: { role: 'foreman' } }, 'ws/main/field': F.field } };
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.addInitScript(([s, o]) => { try { localStorage.setItem('apHowTour:' + s, '1'); localStorage.setItem('apHowTour:' + o, '1'); } catch (_) {} }, [SAM, OWNER]);   // the first-time walk-through has its own tests
  if (who === 'view') await page.addInitScript(v => { if (location.pathname !== '/local.html') sessionStorage.setItem('apViewAs', JSON.stringify(v)); }, { role: 'foreman', who: SAM });
  await page.goto('/index.html');
  await expect(page.locator('.fmtile')).toHaveCount(2);
}
const openJob = async (page, name) => { await page.locator('.fmtile', { hasText: name }).click(); await expect(page.locator('#drawer.open .db')).toBeVisible(); await page.waitForTimeout(350); };
/* counts every time a script sets the scroll position of the job page, and marks the scrolling part so a new one is noticed */
const watchScroll = page => page.evaluate(() => {
  const d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop'); window.__sets = 0;
  Object.defineProperty(Element.prototype, 'scrollTop', { configurable: true, get() { return d.get.call(this); }, set(v) { if (this.matches && this.matches('#drawer .db')) window.__sets++; d.set.call(this, v); } });
  document.querySelector('#drawer .db').__mine = true;
});
const at = page => page.evaluate(() => { const db = document.querySelector('#drawer .db'); return { top: Math.round(db.scrollTop), max: db.scrollHeight - db.clientHeight, same: db.__mine === true, sets: window.__sets }; });
const toBottom = page => page.evaluate(() => { const db = document.querySelector('#drawer .db'); db.scrollTop = db.scrollHeight; window.__sets = 0; return Math.round(db.scrollTop); });

/* a redraw with everything on the page replaced, the way it happens when an entry comes in */
const redraw = page => page.evaluate(() => { const db = document.querySelector('#drawer .db'); delete db._html; renderDrawer(); });

for (const who of ['foreman', 'view']) {
  test(`${who}: a redraw of the open job leaves the page where it is`, async ({ page }) => {
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    const F = await fixtures(page);
    await open(page, F, who);
    await openJob(page, 'Alpha Clinic');
    await watchScroll(page);
    const bottom = await toBottom(page);
    expect(bottom).toBeGreaterThan(1500);
    await redraw(page); await redraw(page);
    expect(await at(page)).toMatchObject({ top: bottom, same: true, sets: 0 });
    await page.evaluate(() => { document.querySelector('#drawer .db').scrollTop = 2600; window.__sets = 0; });     // in the middle of the material list
    await redraw(page);
    expect(await at(page)).toMatchObject({ top: 2600, same: true, sets: 0 });
    /* a real change far up the page (an open item checked off, so the page gets shorter): still the same scrolling part, and no script moves it */
    await toBottom(page);
    await page.evaluate(() => { const c = document.querySelector('#fmOi [data-fmck]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
    await expect(page.locator('#fmOi .njchip.on .c')).toHaveText('7');
    const s = await at(page);
    expect(s).toMatchObject({ top: s.max, same: true, sets: 0 });
    expect(await page.evaluate(() => { const db = document.querySelector('#drawer .db'); return db.className + '|' + db.style.cssText; })).toBe('db fmdb|');   // nothing left behind
    expect(errs).toEqual([]);
  });
}

test('office: a redraw of the open job leaves the page where it is, and another job opens at the top', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, { writes: [], reads: [], user: 'boss@example.com', server: { members: { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta, 'ws/main/field': F.field } });
  await page.goto('/index.html');
  await page.locator('.tile', { hasText: 'Alpha Clinic' }).click();
  await expect(page.locator('#drawer.open .db')).toBeVisible();
  await page.getByText('Expand all', { exact: true }).first().click();
  await page.waitForTimeout(350);
  const set = v => page.evaluate(v => { const db = document.querySelector('#drawer .db'); db.scrollTop = v === 'bottom' ? db.scrollHeight : v; return Math.round(db.scrollTop); }, v);
  const top = () => page.evaluate(() => Math.round(document.querySelector('#drawer .db').scrollTop));
  const bottom = await set('bottom');
  expect(bottom).toBeGreaterThan(2000);                          // far past the cards that are drawn first
  await page.evaluate(() => renderDrawer()); await page.waitForTimeout(150);
  expect(await top()).toBe(bottom);
  await page.waitForTimeout(100);                                // a moment at rest, the way a person leaves it
  const mid = await set(Math.round(bottom / 2));
  await page.evaluate(() => renderDrawer()); await page.waitForTimeout(150);
  expect(await top()).toBe(mid);
  await page.keyboard.press('Escape');
  await page.locator('.tile', { hasText: 'Echo Labs' }).click();
  await expect(page.locator('#drawer h2')).toContainText('Echo Labs');
  expect(await top()).toBe(0);
  expect(errs).toEqual([]);
});

test('a redraw with nothing new does not rebuild the cards', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F, 'foreman');
  await openJob(page, 'Alpha Clinic');
  await page.evaluate(() => { document.querySelector('#fmMat').__mine = true; });
  await page.evaluate(() => renderDrawer());
  expect(await page.evaluate(() => document.querySelector('#fmMat').__mine === true)).toBe(true);
  /* closing the job and opening it again still wires it up: the chat box answers */
  await page.keyboard.press('Escape');
  await openJob(page, 'Alpha Clinic');
  await expect(page.locator('#chatList')).not.toContainText('Loading');
  await page.locator('#fmReport').click();
  await expect(page.locator('#pick.open')).toBeVisible();
});

test('a material group stays open or closed the way the foreman left it', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F, 'foreman');
  await openJob(page, 'Alpha Clinic');
  const groups = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#fmMat details.mlg')].map(d => [(/g-(\w+)/.exec(d.className) || [])[1], d.open])));
  expect(await groups()).toEqual({ return: false, order: true, onsite: true });
  await page.evaluate(() => { document.querySelector('#fmMat details.g-return').open = true; document.querySelector('#fmMat details.g-order').open = false; });
  await page.locator('#fmMat [data-fmrcv]').first().check();                                         // a tick: the page is redrawn with it
  await expect(page.locator('#fmMat .bfr.got')).toHaveCount(1);
  expect(await groups()).toEqual({ return: true, order: false, onsite: true });
});

test('another job opens at the top, not where the last one was left', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, F, 'foreman');
  await openJob(page, 'Alpha Clinic');
  await toBottom(page);
  await page.keyboard.press('Escape');
  await openJob(page, 'Echo Labs');
  await expect(page.locator('#drawer h2')).toHaveText('Echo Labs gas piping');
  expect((await at(page)).top).toBe(0);
});

for (const who of ['foreman', 'view']) {
  test(`${who}: the time sheet has a Close button, and it closes`, async ({ page }) => {
    const F = await fixtures(page);
    await open(page, F, who);
    await openJob(page, 'Alpha Clinic');
    await page.locator('#fmTs [data-crts]').first().click();
    const close = page.locator('#tsWin .tsclose');
    await expect(close).toBeVisible();
    await expect(close).toHaveText('Close');
    const box = await close.boundingBox(), bar = await page.evaluate(() => { const b = document.querySelector('#vxBar'); return b ? b.getBoundingClientRect().bottom : 0; });
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.y).toBeGreaterThanOrEqual(bar);                                                       // not under the yellow bar
    expect(await page.evaluate(() => { const b = document.querySelector('#tsWin .tsclose').getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e && e.className; })).toBe('tsclose');
    await close.click();
    await expect(page.locator('#tsWin')).toBeHidden();
    await expect(page.locator('#drawer.open #fmTs')).toBeVisible();
    /* the small "‹ Job" still works */
    await page.locator('#fmTs [data-crts]').first().click();
    await page.locator('#tsWin .tsback').click();
    await expect(page.locator('#tsWin')).toBeHidden();
  });
}

test('in a view, the space beside the camera is left once, not twice', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the camera space is set through Chromium');
  const F = await fixtures(page);
  const pads = async who => {
    await open(page, F, who);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47 } });
    await openJob(page, 'Alpha Clinic');
    await page.locator('#fmTs [data-crts]').first().click();
    await expect(page.locator('#tsWin .tsclose')).toBeVisible();
    const r = await page.evaluate(() => { const px = s => parseFloat(getComputedStyle(document.querySelector(s)).paddingTop), bar = document.querySelector('#vxBar');
      return { bar: bar ? parseFloat(getComputedStyle(bar).paddingTop) : null, header: px('header'), sheet: px('#tsWin .tshd') }; });
    await cdp.detach();
    return r;
  };
  const view = await pads('view');
  const side = page.viewportSize().width > 1180;               // on a wide screen the menu is down the side, and never left that space
  expect(view.bar).toBe(47);                                   // the bar covers the camera space
  expect(view.header).toBeLessThanOrEqual(18);
  expect(view.sheet).toBe(12);
  await page.evaluate(() => sessionStorage.clear());
  const fm = await pads('foreman');                            // a foreman's own login has no bar, so its screens keep the space
  expect(fm.bar).toBe(null);
  if (!side) expect(fm.header).toBe(47);
  expect(fm.sheet).toBe(59);
});
