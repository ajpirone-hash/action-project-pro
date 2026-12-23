const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.15 How to, for foremen (js/foreman-guide.js): the How to page, the ? on each card, the first-time walk-through,
   the home screen reminder and the home screen steps in the invite email. Runs against tests/fake-firebase.js with a made-up job. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });
const SEEN = 'apHowTour:sam@example.com';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(() => {
    const t = Crew.today(), d = n => Crew.addDays(t, n);
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', customer: 'Northside Builders', recapLocation: '100 Main St, Atlanta',
      bidStatus: 'Awarded', awardDate: '2026-12-01', foremen: ['sam@example.com'],
      mlist: [{ id: 'm2', desc: '2 in copper type L', unit: 'ft', qty: 240, g: 'order' }, { id: 'm3', desc: '2 in ball valve', unit: 'ea', qty: 6, g: 'onsite' }],
      openItems: [{ id: 'o1', kind: 'field', text: 'Verify wall type at the riser', ans: '', done: false, at: '2026-12-10T10:00:00Z', by: 'boss@example.com' }],
      crew: { set: true, on: true, days: [1, 2, 3, 4, 5], hrs: 8, wkHrs: 8, otAfter: 8, members: [{ id: 'cw1', name: 'Sam Field', cls: 'Foreman', start: d(-10), thru: t }] },
      labor: [], walk: { t: 'walkcode123', open: true, prints: ['d1'] },
      docFiles: [{ id: 'd1', path: 'docs/main/job-a/d1.pdf', url: 'https://files.example/d1', name: 'Riser diagram.pdf', size: 99000, kind: 'file', at: '2026-12-06T10:00:00Z', by: 'boss@example.com', from: 'upload' }] });
    const fld = j => ({ json: Field.json(j), who: Field.who(j), v: Field.V, by: 'boss@example.com' });
    const doc = j => ({ json: JSON.stringify(j), by: 'boss@example.com' });
    return { field: { 'job-a': fld(a) }, jobs: { 'job-a': doc(a) }, meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } } };
  });
}
const MINE = { 'ws/main/field': 'who array-contains sam@example.com', 'ws/main/fieldin': 'by == sam@example.com' };
const OFFICE_ONLY = ['ws/main/jobs', 'ws/main/meta', 'ws/main/pm', 'ws/main/trash', 'ws/main/uploads', 'ws/main/files', 'jobchat/main/jobs', 'toollinks', 'walklinks', 'est/main/prices', 'est/main/assemblies'];
const foreman = (F, field = F.field) => ({ user: 'sam@example.com', deny: OFFICE_ONLY, must: MINE, server: { 'members': { 'sam@example.com': { role: 'foreman' } }, 'ws/main/field': field } });
/* seen=true: this sign-in has had its walk-through, so the app opens straight on the jobs */
async function open(page, fb, { seen = true, ua } = {}) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(([v, key, ua]) => {
    if (location.pathname === '/local.html') return;
    window.__fb = v;
    if (key && !sessionStorage.getItem('fgOnce')) { sessionStorage.setItem('fgOnce', '1'); localStorage.setItem(key, '1'); }
    if (ua) Object.defineProperty(navigator, 'userAgent', { get: () => ua });
  }, [Object.assign({ writes: [], reads: [] }, fb), seen ? SEEN : '', ua || '']);
  await page.goto('/index.html');
}
const errors = page => { const e = []; page.on('pageerror', x => e.push(x.message)); return e; };

test('a foreman gets a How to page with every task, and can get back to the jobs', async ({ page }) => {
  const errs = errors(page);
  const F = await fixtures(page);
  await open(page, foreman(F));
  await expect(page.locator('.fmtile')).toHaveCount(1);
  await expect(page.locator('#howTour')).toHaveCount(0);
  await page.locator('#btnHow').click();
  const P = page.locator('#howPage');
  await expect(P).toBeVisible();
  await expect(page.locator('#grid')).toBeHidden();
  const n = await page.evaluate(() => HowTo.TOPICS.length);
  expect(n).toBeGreaterThanOrEqual(10);
  const wide = await page.evaluate(() => matchMedia('(min-width:900px)').matches);
  if (wide) {
    await expect(P.locator('.hxitem')).toHaveCount(n);
    await P.locator('.hxitem', { hasText: 'Send the weekly report' }).click();
    await expect(P.locator('.hxread h3')).toHaveText('Send the weekly report');
    await expect(P.locator('.hxread .hxsteps li')).toHaveCount(4);
    await page.locator('#btnJobs').click();
  } else {
    await expect(P.locator('details.hxt')).toHaveCount(n);
    await P.locator('summary', { hasText: 'Send the weekly report' }).click();
    await expect(P.locator('details[data-hx="report"] .hxsteps li')).toHaveCount(4);
    await P.locator('summary', { hasText: 'Answer a field check' }).click();                 // one open at a time
    await expect(P.locator('details.hxt[open]')).toHaveCount(1);
    if (await P.locator('.hxback').isVisible()) await P.locator('.hxback').click(); else await page.locator('#btnJobs').click();
  }
  await expect(P).toBeHidden();
  await expect(page.locator('.fmtile')).toBeVisible();
  /* every step names something that is really on the foreman's screens */
  await page.locator('.fmtile').click();
  const D = page.locator('#drawer');
  for (const word of ['Weekly report', 'Site walkthrough', 'Request tools', 'Open items & field checks', 'Material list', 'Material we had to get', 'Time sheet', 'Files', 'Job chat'])
    await expect(D.getByText(word, { exact: false }).first()).toBeVisible();
  await page.locator('#fmReport').click();
  await expect(page.locator('#fmNew')).toContainText('New report');
  await page.locator('#fmNew').click();
  await expect(page.locator('#fmSend')).toHaveText('Send to the office');
  expect(errs).toEqual([]);
});

test('the office does not get the foreman How to button, reminder or walk-through', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, { user: 'boss@example.com', server: { 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta } }, { seen: false, ua: ANDROID });
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await expect(page.locator('#btnHow')).toBeHidden();
  await page.waitForTimeout(1000);
  await expect(page.locator('#howTour')).toHaveCount(0);
  await expect(page.locator('#howInstall')).toHaveCount(0);
});

test('each card of a job has a ? that shows the steps for that card', async ({ page }) => {
  const errs = errors(page);
  const F = await fixtures(page);
  await open(page, foreman(F));
  await page.locator('.fmtile').click();
  await expect(page.locator('#fmReport')).toBeVisible();
  const cards = await page.evaluate(() => HowTo.CARDS.map(c => !!c.h(document.querySelector('#drawer'))));
  expect(cards).toEqual(cards.map(() => true));                                  // a card was renamed or removed: fix CARDS in js/foreman-guide.js
  await expect(page.locator('#drawer .hxq')).toHaveCount(cards.length);
  const S = page.locator('#howSheet .hxsheet');
  await page.locator('#drawer .card:has(#fmReport) .hxq').click();
  await expect(S).toBeVisible();
  await expect(S.locator('h3')).toHaveText('Send the weekly report');
  await S.locator('.hxpick .njchip', { hasText: 'Tools' }).click();              // the Field card holds three tasks
  await expect(S.locator('h3')).toHaveText('Request tools');
  await page.keyboard.press('Escape');
  await expect(S).toBeHidden();
  await expect(page.locator('#drawer')).toHaveClass(/open/);                      // Escape closed the help, not the job
  await page.locator('#fmMat .hxq').click();
  await expect(S.locator('h3')).toHaveText('Check material and mark it on site');
  await S.locator('[data-hxclose]').click();
  await expect(S).toBeHidden();
  await page.locator('#fmTs .hxq').click();                                       // hours are typed on the time sheet
  await expect(S.locator('h3')).toHaveText('Fill out the time sheet');
  await expect(S.getByText('Open time sheet')).toBeVisible();
  await S.locator('[data-hxclose]').click();
  await expect(S).toBeHidden();
  /* the time sheet steps name what is really on the time sheet screen */
  await page.locator('#fmTs [data-crts]').click();
  const W = page.locator('#tsWin');
  await expect(W).toBeVisible();
  for (const word of ['Fill 8s Mon to Fri', 'Phase, PM and foreman', 'Work done each day', 'Equipment used', 'Tap for the customer to sign', 'Send time sheet'])
    await expect(W.getByText(word, { exact: false }).first()).toBeVisible();
  await expect(page.locator('#howSheet .hxsheet')).toBeHidden();
  await W.getByRole('button', { name: /Job/ }).first().click();                   // back to the job
  await expect(W).toBeHidden();
  await page.locator('#fmOi .hxq').click();
  await S.locator('[data-hxall]').click();                                        // on to the whole page, opened at that task
  await expect(page.locator('#howPage')).toBeVisible();
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  await expect(page.locator('#howPage').getByText('Type what you found in the box under the item.')).toBeVisible();
  expect(errs).toEqual([]);
});

test('the first sign-in gets a walk-through, once', async ({ page }) => {
  const errs = errors(page);
  const F = await fixtures(page);
  await open(page, foreman(F), { seen: false });
  const C = page.locator('#howTour .hxcoach');
  await expect(C).toBeVisible();
  await expect(C.locator('h3')).toHaveText('These are your jobs');
  await expect(C.locator('.n')).toHaveText('1 of 5');
  await C.locator('[data-hxnext]').click();
  await expect(C.locator('h3')).toHaveText('Start with the Field card');
  await expect(page.locator('#drawer')).toHaveClass(/open/);                      // it opens the first job to point inside it
  await expect(C).toBeVisible();
  await C.locator('[data-hxnext]').click();
  await expect(C.locator('h3')).toHaveText('Hours go on the time sheet');
  await expect(page.locator('#fmTs')).toBeInViewport();                           // the job scrolls to the card it points at
  await expect(C).toBeInViewport({ ratio: 1 });
  await C.locator('[data-hxnext]').click();
  await expect(C.locator('h3')).toHaveText('Stuck? Tap the ?');
  await expect(C).toBeVisible();
  await C.locator('[data-hxnext]').click();
  await expect(C.locator('h3')).toHaveText('Every task is in How to');
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  await expect(C.locator('[data-hxnext]')).toHaveText('Done');
  await expect(C).toBeVisible();
  const box = await C.boundingBox(), vp = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1); expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
  await C.locator('[data-hxnext]').click();
  await expect(page.locator('#howTour')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.fmtile')).toHaveCount(1);
  await page.waitForTimeout(1200);
  await expect(page.locator('#howTour')).toHaveCount(0);                          // not again
  await page.locator('#btnHow').click();
  await page.locator('[data-hxtour]').click();                                    // but it plays again when asked
  await expect(C.locator('h3')).toHaveText('These are your jobs');
  await C.locator('[data-hxskip]').click();
  await expect(page.locator('#howTour')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('a foreman with no jobs yet still gets a short walk-through', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, foreman(F, {}), { seen: false });
  const C = page.locator('#howTour .hxcoach');
  await expect(C.locator('h3')).toHaveText('These are your jobs');
  await expect(C.locator('.n')).toHaveText('1 of 2');
  await expect(C.locator('p')).toContainText('as soon as the office gives you one');
  await C.locator('[data-hxnext]').click();
  await C.locator('[data-hxnext]').click();
  await expect(page.locator('#howTour')).toHaveCount(0);
});

test('a phone gets a home screen reminder with the steps for that phone', async ({ page }) => {
  const errs = errors(page);
  const F = await fixtures(page);
  await open(page, foreman(F), { ua: IPHONE });
  const B = page.locator('#howInstall');
  await expect(B).toBeVisible();
  await B.locator('[data-hxhow]').click();
  const S = page.locator('#howSheet .hxsheet');
  await expect(S.locator('h3')).toHaveText('Save the app to your home screen');
  await expect(S.locator('.hxtabs .njchip.on')).toHaveText('iPhone or iPad');
  await expect(S.locator('.hxsteps')).toContainText('Safari');
  await expect(S.locator('.hxsteps')).toContainText('Add to Home Screen');
  await S.locator('.hxtabs .njchip', { hasText: 'Android' }).click();
  await expect(S.locator('.hxsteps')).toContainText('Chrome');
  await expect(S.locator('.hxsteps')).toContainText('Install');
  await S.locator('[data-hxclose]').click();
  await B.locator('[data-hxlater]').click();
  await expect(B).toBeHidden();
  await page.reload();
  await expect(page.locator('.fmtile')).toHaveCount(1);
  await expect(page.locator('#howInstall')).toHaveCount(0);                       // "Not now" holds for a week
  expect(errs).toEqual([]);
});

test('an Android phone starts on the Android steps, a computer gets no reminder', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, foreman(F), { ua: ANDROID });
  await expect(page.locator('#howInstall')).toBeVisible();
  await page.locator('#howInstall [data-hxhow]').click();
  await expect(page.locator('#howSheet .hxtabs .njchip.on')).toHaveText('Android');
  await expect(page.locator('#howSheet .hxsteps')).toContainText('three dots');
  const ctx = await page.context().browser().newContext({ baseURL: 'http://localhost:4173', serviceWorkers: 'block' });
  const p2 = await ctx.newPage();
  await open(p2, foreman(F));
  await expect(p2.locator('.fmtile')).toHaveCount(1);
  await expect(p2.locator('#howInstall')).toHaveCount(0);
  await ctx.close();
});

test('the invite email carries the home screen steps for iPhone and Android', async ({ page }) => {
  await page.goto('/local.html');
  const m = await page.evaluate(() => ({ html: Cloud.inviteHTML('new@example.com', 'foreman', 'Temp-1234'), text: Cloud.inviteText('new@example.com', 'foreman', 'Temp-1234'),
    old: Cloud.inviteText('new@example.com', 'viewer', ''), same: HowTo.home('the link').map(o => o.text.join(' ')) }));
  for (const s of [m.html.replace(/<[^>]+>/g, ''), m.text]) {
    expect(s).toMatch(/iPhone/i); expect(s).toContain('Safari'); expect(s).toContain('Add to Home Screen');
    expect(s).toMatch(/Android/i); expect(s).toContain('Chrome'); expect(s).toContain('Install');
    expect(s).toContain('Tap How to in the app');
  }
  expect(m.text).toContain('3. Put the app on your phone\'s home screen');
  expect(m.text).toContain('  1. Open the link in Safari.');
  expect(m.old).toContain('2. Put the app on your phone\'s home screen');       // someone who already has a password
  expect(m.old).not.toContain('How to in the app');                               // that line is for foremen
  expect(m.text).not.toContain('<b>');
  expect(m.same.length).toBe(2);
});
