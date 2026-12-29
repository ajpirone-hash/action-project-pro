const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.20 Follow-ups tab on the Estimating page. Run against tests/fake-firebase.js with made-up jobs and lines.
   Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });
const EST = 'erin@example.com', MGR = 'max@example.com', COL = 'est/main/followups';
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const CLINIC = 'ZZ SAMPLE Clinic Remodel', SCHOOL = 'ZZ SAMPLE School Boiler Room';
const lines = () => ({
  e1: { kind: 'owe', job: SCHOOL, text: 'Turn in the bid', note: 'The bid form asks for an alternate price.', due: day(3), first: true, order: 1, done: false, src: 'email' },
  e2: { kind: 'owe', job: CLINIC, who: 'Pat, Sample Builders', text: 'send the revised quote', due: day(-2), order: 2, done: false, src: 'email' },
  e3: { kind: 'owe', job: CLINIC, text: 'Answer the water heater question', since: day(-3), order: 3, done: true, doneAt: '2026-12-28T15:00:00.000Z', src: 'email' },
  e4: { kind: 'wait', job: SCHOOL, who: 'Sample Supply Co.', text: 'boiler quote', since: day(-15), order: 1, done: false, src: 'email' },
  e5: { kind: 'date', job: SCHOOL, text: 'Bid due at 2:00 PM', start: day(3), order: 1 },
  e6: { kind: 'date', job: CLINIC, text: 'Old meeting', start: day(-4), order: 2 },
  m1: { kind: 'owe', job: '', text: 'Renew the plan room login', since: day(-1), order: 50, done: false, src: 'app', by: EST }
});
const server = (role, extra = {}) => Object.assign({ members: { [EST]: { role: 'estimator' }, [MGR]: { role: 'manager' } },
  'ws/main/jobs': { 'job-a': { json: JSON.stringify({ id: 'job-a', sv: 'SV26-0000', name: CLINIC, bidStatus: 'Estimating' }), by: 'boss@example.com' } },
  'ws/main/meta': {}, [COL]: lines(), 'est/main/meta': { followups: { source: 'From your email, updated today at 3:30 PM.' } } }, extra);

async function open(page, user, srv) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { window.__fb = v; }, { writes: [], reads: [], user, server: srv || server() });
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof Cloud !== 'undefined' && Cloud.ready);
}
/* open Estimating the way a person does (the side button, or the phone's tab), then the Follow-ups tab */
async function openTab(page) {
  const b = page.locator('#btnEst');
  if (await b.isVisible()) await b.click(); else await page.locator('#iostab [data-t=est]').click();
  await page.locator('[data-etab="fu"]').click();
  await expect(page.locator('#fuOwe')).toBeVisible();
}
const writes = page => page.evaluate(c => window.__fb.writes.filter(w => w.path === c), COL);
const noSideScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('an estimator sees the Follow-ups tab, the lists and how many are open', async ({ page }) => {
  await open(page, EST);
  await expect(page.locator('#btnEst .fuN, #iostab [data-t=est] .fuN').first()).toHaveText('4');      // before the page is even opened
  await openTab(page);
  await expect(page.locator('[data-etab="fu"] .n')).toHaveText('4');
  await expect(page.locator('#estPage .lock')).toContainText('Only the owner');
  await expect(page.locator('.funext')).toContainText('In 3 days, ' + SCHOOL);
  await expect(page.locator('.funext')).toContainText('Bid due at 2:00 PM');
  await expect(page.locator('#fuFirst')).toContainText('Turn in the bid');
  await expect(page.locator('#fuFirst .fuhead span')).toHaveText('1 open of 1');
  await expect(page.locator('#fuOwe')).not.toContainText('Turn in the bid');                           // a First up line is not listed twice
  await expect(page.locator('#fuOwe .fuhead span')).toHaveText('2 open of 3');
  await expect(page.locator('#fuOwe .fugroup h3')).toHaveText([CLINIC, 'Not tied to a job']);
  await expect(page.locator('#fuOwe')).toContainText('Pat, Sample Builders: send the revised quote');
  await expect(page.locator('#fuOwe .fupill.fulate')).toContainText('Was due');
  await expect(page.locator('#fuWait .fupill.fusoon')).toHaveText('Waiting 15 days');
  await expect(page.locator('#fuDates .fuhead span')).toHaveText('1 coming up');
  await expect(page.locator('#fuDates li.past')).toContainText('Old meeting');
  await expect(page.locator('.fufoot')).toContainText('1 of 5 checked off. From your email, updated today at 3:30 PM.');
  await expect(page.locator('[data-fuchk="e3"]')).toHaveAttribute('aria-checked', 'true');
  expect(await writes(page)).toEqual([]);                                                               // looking changes nothing
  await noSideScroll(page);
});

test('checking a line off saves it and the count drops; checking again puts it back', async ({ page }) => {
  await open(page, EST); await openTab(page);
  await page.locator('[data-fuchk="e2"]').click();
  await expect(page.locator('[data-fuchk="e2"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-etab="fu"] .n')).toHaveText('3');
  let w = await writes(page);
  expect(w.length).toBe(1); expect(w[0].id).toBe('e2'); expect(w[0].data.done).toBe(true); expect(w[0].data.doneAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  expect(w[0].data.text).toBe('send the revised quote'); expect(w[0].data.src).toBe('email');           // the rest of the line is untouched
  await page.locator('[data-fuchk="e2"]').click();
  await expect(page.locator('[data-fuchk="e2"]')).toHaveAttribute('aria-checked', 'false');
  w = await writes(page); expect(w[1].data.done).toBe(false); expect(w[1].data.doneAt).toBe(null);
  await page.locator('[data-fuchk="e2"]').click();
  await page.locator('#fuHide').click();                                                                // hide checked lines
  await expect(page.locator('[data-fuchk="e2"]')).toHaveCount(0); await expect(page.locator('[data-fuchk="e3"]')).toHaveCount(0);
  await page.locator('#fuHide').click();
  await expect(page.locator('[data-fuchk="e2"]')).toHaveCount(1);
});

test('adding a line: it needs words, a date line needs a date, and what is saved', async ({ page }) => {
  await open(page, EST); await openTab(page);
  await page.locator('#fuAdd button[type=submit]').click();
  await expect(page.locator('#fuErr')).toHaveText('Type what needs following up, then tap Add.');
  expect(await writes(page)).toEqual([]);
  await page.locator('#fuText').fill('Call the inspector');
  await page.locator('#fuJob').fill(CLINIC);
  await page.locator('#fuDue').fill(day(2));
  await page.locator('[data-fukind="wait"]').click();                                                   // switching the kind keeps what was typed
  await expect(page.locator('#fuText')).toHaveValue('Call the inspector');
  await page.locator('[data-fukind="owe"]').click();
  await page.locator('#fuAdd button[type=submit]').click();
  const added = page.locator('#fuOwe .furow', { hasText: 'Call the inspector' });
  await expect(added).toContainText('You added'); await expect(added).toContainText('Due');
  await expect(page.locator('[data-etab="fu"] .n')).toHaveText('5');
  await expect(page.locator('#fuText')).toHaveValue('');
  let w = await writes(page); expect(w.length).toBe(1);
  expect(w[0].data).toMatchObject({ kind: 'owe', job: CLINIC, jobId: 'job-a', text: 'Call the inspector', due: day(2), since: day(0), done: false, first: false, src: 'app', by: EST });
  // a date
  await page.locator('[data-fukind="date"]').click();
  await page.locator('#fuText').fill('Site visit');
  await page.locator('#fuAdd button[type=submit]').click();
  await expect(page.locator('#fuErr')).toHaveText('Pick the date, then tap Add.');
  await page.locator('#fuDue').fill(day(1));
  await page.locator('#fuAdd button[type=submit]').click();
  await expect(page.locator('#fuDates')).toContainText('Site visit');
  await expect(page.locator('.funext')).toContainText('Tomorrow');
  w = await writes(page); expect(w.length).toBe(2); expect(w[1].data).toMatchObject({ kind: 'date', text: 'Site visit', start: day(1), job: '', src: 'app' });
  await noSideScroll(page);
});

test('a line you added can be changed or removed; lines from outside can only be checked', async ({ page }) => {
  await open(page, EST); await openTab(page);
  await expect(page.locator('[data-fuedit]')).toHaveCount(1);                                           // only the one typed in the app
  await page.locator('[data-fuedit="m1"]').click();
  await page.locator('#fuEText').fill('Renew the plan room login today');
  await page.locator('#fuEDue').fill(day(4));
  await page.locator('.fuedit button[type=submit]').click();
  await expect(page.locator('#fuOwe')).toContainText('Renew the plan room login today');
  let w = await writes(page); expect(w.length).toBe(1);
  expect(w[0].data).toMatchObject({ text: 'Renew the plan room login today', due: day(4), kind: 'owe', src: 'app', since: day(-1) });
  await page.locator('[data-fuedit="m1"]').click();
  await page.locator('[data-fudel="m1"]').click();
  await expect(page.locator('#askTitle')).toHaveText('Remove this line?');
  await page.locator('#askYes').click();
  await expect(page.locator('#fuOwe')).not.toContainText('Renew the plan room login');
  w = await writes(page); expect(w.length).toBe(2); expect(w[1]).toMatchObject({ id: 'm1', data: null });
  expect(await page.evaluate(c => Object.keys(window.__fb.server[c]).sort().join(), COL)).toBe('e1,e2,e3,e4,e5,e6');   // nothing else was touched
});

test('a save that fails puts the line back and says so', async ({ page }) => {
  await open(page, EST); await openTab(page);
  await page.evaluate(() => { const c = Est.col('followups'), d = c.doc.bind(c); Est.col = () => Object.assign({}, c, { doc: id => Object.assign(d(id), { update: async () => { throw new Error('offline'); } }) }); });
  await page.locator('[data-fuchk="e2"]').click();
  await expect(page.locator('#toast')).toContainText('Not saved');
  await expect(page.locator('[data-fuchk="e2"]')).toHaveAttribute('aria-checked', 'false');
});

test('no follow-ups saved yet: the tab opens empty and the other tabs still work', async ({ page }) => {
  const s = server(); delete s[COL]; delete s['est/main/meta'];
  await open(page, EST, s); await openTab(page);
  await expect(page.locator('#fuOwe')).toContainText('Nothing on this list yet.');
  await expect(page.locator('.funext')).toHaveCount(0);
  await expect(page.locator('#btnEst .fuN, #iostab [data-t=est] .fuN').first()).toBeHidden();
  await page.locator('[data-etab="asm"]').click();
  await expect(page.locator('#estPage .pmstats')).toBeVisible();
  await expect(page.locator('#estPage h1')).toHaveText('Estimating');
});

test('a title that cannot open Estimating never asks for the follow-ups', async ({ page }) => {
  await open(page, MGR);
  await page.waitForTimeout(400);
  await expect(page.locator('#btnEst')).toBeHidden();
  expect(await page.evaluate(() => window.__fb.reads.filter(r => /^est\//.test(r)))).toEqual([]);
  expect(await page.evaluate(() => document.querySelectorAll('.fuN:not([hidden])').length)).toBe(0);
  await page.evaluate(() => { location.hash = '#est/fu'; Est.show('fu'); });
  await expect(page.locator('#estPage')).toBeHidden();
});

test('the tab in dark mode fits the screen', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('apAppearance', 'dark'); } catch (_) {} });
  await open(page, EST); await openTab(page);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.locator('[data-fuedit="m1"]').click();
  await noSideScroll(page);
});
