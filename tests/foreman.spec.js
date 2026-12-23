const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.15 Foreman login, run against tests/fake-firebase.js with made-up jobs. Nothing here reaches the real Firebase.
   Every price in the made-up job is MONEY (or a number made of the same digits), so a leak is easy to spot. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
const MONEY = 987654;
test.use({ serviceWorkers: 'block' });   // some tests open the app twice; a service worker from the first visit would hand back the real SDK files
const OWNER = (/"owner":\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8')) || [])[1];

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(MONEY => {
    const t = Crew.today(), d = n => Crew.addDays(t, n), fri = FR.friday();
    const wd = [d(-1), d(-2), d(-3)].find(x => { const w = new Date(x + 'T00:00:00').getDay(); return w >= 1 && w <= 5; });   // the last weekday before today
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', customer: 'Northside Builders', recapLocation: '100 Main St, Atlanta',
      recapDesc: 'Domestic water and waste for a clinic', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-01', notes: 'secret margin note', foremen: ['sam@example.com'],
      markup: { matOP: 98.7654 }, rates: { name: 'Own rates', list: [{ cls: 'Journeyman', st: 987.654, hw: 9.87654 }] },
      quotes: [{ supplier: 'Supply House', amount: MONEY, use: 'Yes' }], materials: [{ quote: 'PO-1', desc: 'pipe order', cost: MONEY }],
      materialItems: [{ pn: 'BV2', desc: 'valve', qty: 2, price: MONEY }], changeOrders: [{ no: '1', desc: 'added sink', amount: MONEY, status: 'Approved' }],
      estLabor: [{ cls: 'Journeyman', timeType: 'Straight Time', hours: 100 }], travel: [{ date: d(-1), employee: 'Lee Pipe', nights: 1, days: 1 }],
      pm: { billing: [{ amount: MONEY, note: 'billing secret' }] },
      mlist: [{ id: 'm1', t: 'sec', desc: 'First floor', g: 'order' }, { id: 'm2', desc: '2 in copper type L', unit: 'ft', qty: 240, g: 'order' }, { id: 'm3', desc: '2 in ball valve', unit: 'ea', qty: 6, g: 'onsite' }],
      openItems: [{ id: 'o1', kind: 'field', text: 'Verify wall type at the riser', ans: '', done: false, at: '2026-12-10T10:00:00Z', by: 'boss@example.com' }],
      foremanReports: [{ id: 'frold1', week: Crew.addDays(fri, -7), date: Crew.addDays(fri, -7), foreman: 'Sam Field', done: 'Roughed in first floor', next: 'Second floor', holds: '', outages: '', made: null, src: 'app', files: [], at: '2026-12-18T10:00:00Z', by: 'boss@example.com' }],
      crew: { set: true, on: true, days: [1, 2, 3, 4, 5], hrs: 8, wkHrs: 8, otAfter: 8, members: [{ id: 'cw1', name: 'Sam Field', cls: 'Foreman', start: d(-10), thru: t }, { id: 'cw2', name: 'Lee Pipe', cls: 'Journeyman', start: d(-10), thru: t }] },   // filled through today, so opening the app adds no hours
      labor: [{ date: wd, cls: 'Foreman', employee: 'Sam Field', timeType: 'Straight Time', hours: 8, notes: 'rate note', crew: 'cw1' }],
      walk: { t: 'walkcode123', open: true, prints: ['d3'] }, toolLink: { t: 'toolcode123', at: '2026-12-02', by: 'boss@example.com' },
      docFiles: [
        { id: 'd1', path: 'docs/main/job-a/d1.pdf', url: 'https://files.example/d1', name: 'P-101 plumbing plan.pdf', size: 345000, kind: 'file', at: '2026-12-05T10:00:00Z', by: 'boss@example.com', from: 'upload' },
        { id: 'd2', path: 'docs/main/job-a/d2.docx', url: 'https://files.example/d2', name: 'Quote letter for Alpha.docx', size: 45000, kind: 'letter', at: '2026-12-01T10:00:00Z', by: 'boss@example.com', from: 'generated' },
        { id: 'd3', path: 'docs/main/job-a/d3.pdf', url: 'https://files.example/d3', name: 'Riser diagram.pdf', size: 99000, kind: 'file', at: '2026-12-06T10:00:00Z', by: 'boss@example.com', from: 'upload' },
        { id: 'd4', path: 'docs/main/job-a/d4.pdf', url: 'https://files.example/d4', name: 'RFI 001 cost impact.pdf', size: 88000, kind: 'rfi', at: '2026-12-07T10:00:00Z', by: 'boss@example.com', from: 'generated' }] });
    const b = normalizeJob({ id: 'job-b', sv: 'SV26-0102', name: 'Bravo School boiler', bidStatus: 'Bid Sent', bidTotal: MONEY, sentDate: '2026-12-10' });
    const c = normalizeJob({ id: 'job-c', sv: 'SV26-0103', name: 'Charlie Lofts repipe', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-11-01', completedDate: '2026-12-15' });
    const e = normalizeJob({ id: 'job-e', sv: 'SV26-0105', jobNo: '26-120', name: 'Echo Labs gas piping', customer: 'Peachtree GC', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-12', foremen: ['Lee@Example.com', 'sam@example.com'] });
    const g = normalizeJob({ id: 'job-g', sv: 'SV26-0107', name: 'Golf Clinic med gas', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-14', foremen: ['lee@example.com'] });   // another foreman's job
    Store.jobs = [a, b, c, e, g];
    const doc = j => { const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    const fld = j => ({ json: Field.json(j), who: Field.who(j), v: Field.V, by: 'boss@example.com' });
    return { jobs: { 'job-a': doc(a), 'job-b': doc(b), 'job-c': doc(c), 'job-e': doc(e), 'job-g': doc(g) }, pm: { 'job-a': { json: JSON.stringify(a.pm), by: 'x' } },
      field: { 'job-a': fld(a), 'job-e': fld(e), 'job-g': fld(g) }, fieldC: fld(Object.assign({}, c, { completedDate: '' })),
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } },
      today: t, workday: wd, friday: fri };
  }, MONEY);
}
async function open(page, fb, url = '/index.html') {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.addInitScript(() => { try { localStorage.setItem('apHowTour:sam@example.com', '1'); } catch (_) {} });   // the first-time walk-through has its own tests (foreman-guide.spec.js)
  await page.goto(url);
}
const office = (F, role, extra = {}) => ({ user: 'boss@example.com', server: Object.assign({ 'members': { 'boss@example.com': { role } }, 'ws/main/jobs': F.jobs, 'ws/main/pm': F.pm, 'ws/main/meta': F.meta }, extra) });
/* a foreman's Firebase: the rules refuse everything but the field copies of that foreman's own jobs, asked for by name (the real rules do the same) */
const MINE = { 'ws/main/field': 'who array-contains sam@example.com', 'ws/main/fieldin': 'by == sam@example.com' };
const OFFICE_ONLY = ['ws/main/jobs', 'ws/main/meta', 'ws/main/pm', 'ws/main/trash', 'ws/main/uploads', 'ws/main/files', 'jobchat/main/jobs', 'toollinks', 'walklinks', 'est/main/prices', 'est/main/assemblies'];
const foreman = (F, extra = {}) => ({ user: 'sam@example.com', deny: OFFICE_ONLY, must: MINE, server: Object.assign({ 'members': { 'sam@example.com': { role: 'foreman' } }, 'ws/main/field': F.field }, extra) });
const writes = (page, p) => page.evaluate(p => window.__fb.writes.filter(w => w.path === p), p);
const noMoney = async (page, where) => {
  const t = await page.locator(where).innerText();
  expect(t).not.toContain('$'); expect(t.replace(/[,.\s]/g, '')).not.toContain(String(MONEY)); expect(t).not.toMatch(/secret|Quote letter|Bid total|Labor cost/i);
};

test("a job's field copy carries no prices", async ({ page }) => {
  const F = await fixtures(page);
  const s = F.field['job-a'].json, o = JSON.parse(s);
  expect(s.replace(/[.,]/g, '')).not.toContain(String(MONEY));
  expect(s).not.toMatch(/secret|Quote letter|cost impact|rate note|Supply House|PO-1/);
  expect(Object.keys(o).sort()).toEqual(['awardDate', 'bidStatus', 'crew', 'customer', 'docFiles', 'foremanReports', 'id', 'jobNo', 'labor', 'mlist', 'name', 'openItems', 'recapDesc', 'recapLocation', 'sv', 'toolLink', 'v', 'walk']);
  expect(Object.keys(o.labor[0]).sort()).toEqual(['cls', 'crew', 'date', 'employee', 'hours', 'timeType']);
  expect(o.mlist[1]).toEqual({ id: 'm2', desc: '2 in copper type L', unit: 'ft', qty: 240, g: 'order' });
  expect(o.docFiles.map(f => f.name)).toEqual(['Riser diagram.pdf']);             // only the walkthrough print: nothing else was turned on for foremen
  expect(o.docFiles[0].path).toBeUndefined();
});

test('an office login keeps a field copy of each awarded, open job and of nothing else', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, office(F, 'manager', { 'ws/main/field': { 'job-c': F.fieldC } }));   // job-c was completed since its copy was made
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await expect.poll(async () => (await writes(page, 'ws/main/field')).length).toBe(4);
  const w = await writes(page, 'ws/main/field');
  expect(w.map(x => [x.id, x.data === null ? 'removed' : 'saved']).sort()).toEqual([['job-a', 'saved'], ['job-c', 'removed'], ['job-e', 'saved'], ['job-g', 'saved']]);
  expect(w.find(x => x.id === 'job-a').data.json).toBe(F.field['job-a'].json);
  expect(['job-a', 'job-e', 'job-g'].map(id => w.find(x => x.id === id).data.who)).toEqual([['sam@example.com'], ['lee@example.com', 'sam@example.com'], ['lee@example.com']]);   // who each copy is for
  expect(await writes(page, 'ws/main/jobs')).toEqual([]);                             // jobs themselves are not touched
  expect(errs).toEqual([]);
});

test('copies that are already right are left alone, and a view-only login writes none', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, office(F, 'manager', { 'ws/main/field': F.field }));
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await page.waitForTimeout(400);
  expect(await writes(page, 'ws/main/field')).toEqual([]);
  await open(page, office(F, 'dept'));
  await expect(page.locator('#syncPill')).toHaveText('Live · view only');
  await page.waitForTimeout(400);
  expect(await writes(page, 'ws/main/field')).toEqual([]);
});

test('a foreman opens the jobs assigned to them, reads only those field copies and sees no prices', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, foreman(F));
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await expect(page.locator('#login')).not.toHaveClass(/open/);
  await expect(page.locator('#syncPill')).toHaveText('Live');
  await expect(page.locator('#btnAccount')).toContainText('Foreman');
  for (const id of ['#btnNew', '#btnNewCO', '#btnPM', '#btnSettings', '#btnIntake', '#btnExport', '#btnImport', '#btnWalk']) await expect(page.locator(id)).toBeHidden();
  await expect(page.locator('#grid')).toContainText('Alpha Clinic plumbing');
  await expect(page.locator('#grid')).not.toContainText('Bravo School');              // a bid
  await expect(page.locator('#grid')).not.toContainText('Charlie Lofts');             // completed
  await expect(page.locator('#grid')).not.toContainText('Golf Clinic');               // another foreman's job
  await noMoney(page, 'main');
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  const D = page.locator('#drawer');
  await expect(D.locator('h2')).toHaveText('Alpha Clinic plumbing');
  for (const t of ['100 Main St, Atlanta', 'Weekly report', 'Site walkthrough', 'Request tools', 'Verify wall type at the riser', '2 in copper type L', 'Time sheet', 'Riser diagram.pdf', 'Job chat']) await expect(D).toContainText(t);
  await expect(D).not.toContainText('P-101');                                         // a file nobody turned on for foremen
  await expect(D.locator('a.fmact[href^="walk.html?t=walkcode123"]')).toBeVisible();
  await expect(D.locator('a.fmact[href*="Cmod"]')).toHaveAttribute('href', /t=toolcode123/);
  await noMoney(page, '#drawer');
  expect(await page.evaluate(() => document.querySelector('#drawer').scrollWidth <= innerWidth + 1)).toBe(true);   // nothing pushes the page sideways
  const reads = await page.evaluate(() => [...new Set(window.__fb.reads)]);
  expect(reads.filter(p => !/^(members\/sam@example\.com|ws\/main\/field\?who array-contains sam@example\.com|ws\/main\/fieldin\?by == sam@example\.com|jobchat\/main\/jobs\/job-a\/msgs|jobchat\/main\/seen\/sam@example\.com)$/.test(p))).toEqual([]);
  expect(await page.evaluate(() => window.__fb.writes.length)).toBe(0);               // looking around sends nothing
  expect(errs).toEqual([]);
});

test("a job link opens that job for a foreman; a link to a bid or to another foreman's job opens nothing", async ({ page }) => {
  const F = await fixtures(page);
  await open(page, foreman(F), '/index.html#job/job-e');
  await expect(page.locator('#drawer h2')).toHaveText('Echo Labs gas piping');
  await page.goto('about:blank');
  await open(page, foreman(F), '/index.html#job/job-b');
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await expect(page.locator('#toast')).toContainText("isn't one of the jobs assigned to you");
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  await page.goto('about:blank');
  await open(page, foreman(F), '/index.html#job/job-g');
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await expect(page.locator('#toast')).toContainText("isn't one of the jobs assigned to you");
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
});

test('a foreman sends the weekly report; a report that is started is kept on the phone', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, foreman(F));
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  await page.locator('#fmReport').click();
  await expect(page.locator('#pickBox .rfrow')).toHaveCount(1);
  await page.locator('#fmNew').click();
  await page.locator('#frForeman').fill('Sam Field');
  await page.locator('#frT-done').fill('Set the second floor carriers');
  await page.locator('#frX').click();                                                 // closed by mistake before sending
  expect(await writes(page, 'ws/main/fieldin')).toEqual([]);
  await page.locator('#fmReport').click();
  await page.locator('#fmDraftGo').click();
  await expect(page.locator('#frT-done')).toHaveValue('Set the second floor carriers');
  await page.locator('#frT-next').fill('Hang the third floor mains');
  await page.locator('#fmSend').click();
  await expect(page.locator('#toast')).toContainText('Report sent');
  const w = await writes(page, 'ws/main/fieldin');
  expect(w.length).toBe(1);
  expect(Object.keys(w[0].data).sort()).toEqual(['at', 'by', 'job', 'json', 'op']);
  expect([w[0].data.job, w[0].data.op, w[0].data.by]).toEqual(['job-a', 'fr', 'sam@example.com']);
  const r = JSON.parse(w[0].data.json);
  expect([r.week, r.foreman, r.done, r.next]).toEqual([F.friday, 'Sam Field', 'Set the second floor carriers', 'Hang the third floor mains']);
  await expect(page.locator('#pickBox .rfrow')).toHaveCount(2);                       // it shows right away
  await expect(page.locator('#fmDraftGo')).toHaveCount(0);
  await page.locator('#frClose').click();
  await expect(page.locator('#fmReport')).toContainText('Sent for the week ending');
  expect(await page.evaluate(() => window.__fb.writes.filter(w => w.path !== 'ws/main/fieldin').length)).toBe(0);
  expect(errs).toEqual([]);
});

test('a foreman answers and checks off a field check, and fixes a day of hours', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, foreman(F));
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  const row = page.locator('#fmOi [data-oi="o1"]');
  await row.locator('[data-fmans]').fill('CMU, 8 inch');
  await row.locator('[data-fmans]').blur();
  await row.locator('.ck').click();
  await expect(page.locator('#fmOi [data-oi]')).toHaveCount(0);                       // moved to Done
  await page.locator('#fmOi [data-fmoif="done"]').click();
  await expect(page.locator('#fmOi [data-oi="o1"] [data-fmans]')).toHaveValue('CMU, 8 inch');
  let w = await writes(page, 'ws/main/fieldin');
  expect(w.map(x => [x.data.op, JSON.parse(x.data.json)])).toEqual([['oi', { id: 'o1', ans: 'CMU, 8 inch', done: false }], ['oi', { id: 'o1', ans: 'CMU, 8 inch', done: true }]]);
  // hours are typed on the time sheet: the last workday, Sam, 8 -> 10
  await page.locator('#fmTs [data-crts]').first().click();
  await page.evaluate(d => { TS.mon = TS.monday(d); TS.draw(); }, F.workday);
  const cell = page.locator(`#tsWin .tsp[data-n="sam field"] .tsh[data-d="${F.workday}"]`);
  await expect(cell).toHaveValue('8');
  await cell.fill('10'); await cell.blur();
  await expect(cell).toHaveValue('10');
  w = await writes(page, 'ws/main/fieldin');
  expect([w[2].data.op, JSON.parse(w[2].data.json)]).toEqual(['hrs', { m: 'cw1', d: F.workday, h: 10 }]);
  expect(await page.evaluate(d => Store.get('job-a').labor.filter(r => r.date === d && r.crew === 'cw1').map(r => [r.timeType, r.hours]), F.workday)).toEqual([['Straight Time', 10]]);       // as typed: nothing is moved to overtime
  // a day too far back, and a day still to come, can't be changed
  const shut = await page.evaluate(() => { const t = Crew.today(), n = () => document.querySelectorAll('#tsWin .tsh').length;
    TS.mon = TS.monday(t); TS.draw(); const later = document.querySelectorAll(`#tsWin .tsh[data-d="${Crew.addDays(t, 1)}"]`).length;
    TS.mon = TS.monday(Crew.addDays(t, -28)); TS.draw(); return [later, n()]; });
  expect(shut).toEqual([0, 0]);
  expect(errs).toEqual([]);
});

test('the office app files what foremen sent into the job, then clears it', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  const ent = (op, o, n) => ({ job: 'job-a', op, json: JSON.stringify(o), by: 'sam@example.com', at: `2026-12-23T1${n}:00:00.000Z` });
  await open(page, office(F, 'manager', { 'ws/main/field': F.field, 'ws/main/fieldin': {
    e1: ent('fr', { id: 'frnew123', week: F.friday, date: F.today, foreman: 'Sam Field', done: 'Set carriers', next: 'Mains', bidTotal: 5, made: { at: 'x' } }, 1),
    e2: ent('oi', { id: 'o1', ans: 'CMU', done: true }, 2),
    e3: ent('hrs', { m: 'cw1', d: F.workday, h: 10 }, 3),
    e4: ent('hrs', { m: 'nobody', d: F.workday, h: 99 }, 4),                       // nonsense is dropped, not filed
    e5: { job: 'job-b', op: 'fr', json: '{"id":"frx12345","week":"2026-12-25","done":"x"}', by: 'sam@example.com', at: '2026-12-23T15:00:00.000Z' } } }));
  await expect.poll(async () => (await writes(page, 'ws/main/fieldin')).length).toBe(5);
  expect((await writes(page, 'ws/main/fieldin')).every(w => w.data === null)).toBe(true);     // all five cleared
  const j = await page.evaluate(() => { const j = Store.get('job-a'); return { r: j.foremanReports.find(r => r.id === 'frnew123'), o: j.openItems[0], l: j.labor.filter(r => r.crew === 'cw1').map(r => [r.timeType, r.hours]), total: j.bidTotal, n: j.foremanReports.length }; });
  expect([j.r.week, j.r.foreman, j.r.done, j.r.next, j.r.made, j.r.sent.by, j.r.bidTotal]).toEqual([F.friday, 'Sam Field', 'Set carriers', 'Mains', null, 'sam@example.com', undefined]);
  expect([j.o.ans, j.o.done, j.o.doneBy]).toEqual(['CMU', true, 'sam@example.com']);
  expect(j.l).toEqual([['Straight Time', 10]]);
  expect([j.total, j.n]).toEqual([MONEY, 2]);
  const jw = await writes(page, 'ws/main/jobs');
  expect([...new Set(jw.map(w => w.id))]).toEqual(['job-a']);                          // the bid (job-b) took nothing from a foreman
  expect(JSON.parse(jw[jw.length - 1].data.json).foremanReports.length).toBe(2);
  const fw = await writes(page, 'ws/main/field');
  expect(JSON.parse(fw[fw.length - 1].data.json).foremanReports.map(r => r.id).sort()).toEqual(['frnew123', 'frold1']);   // the foremen's copy follows
  expect(errs).toEqual([]);
});

test('a report whose PDF the office already made is not changed by a late entry', async ({ page }) => {
  const F = await fixtures(page);
  const out = await page.evaluate(() => {
    const j = Store.get('job-a'), r = j.foremanReports[0]; r.made = { at: '2026-12-19T10:00:00Z', name: 'x.pdf' };
    const what = Field.apply(j, { op: 'fr', json: JSON.stringify({ id: r.id, week: r.week, done: 'changed later' }), by: 'sam@example.com', at: '2026-12-23T10:00:00Z' });
    return [what, r.done];
  });
  expect(out).toEqual(['', 'Roughed in first floor']);
});

test('the Foreman title is held back until the new Firebase rules are live', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  const fb = deny => ({ user: OWNER, deny, server: { 'members': { 'sam@example.com': { role: 'dept' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta } });
  await open(page, fb(['rulesrev']));                                                  // older rules: they refuse the new check
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await page.evaluate(() => document.querySelector('#btnSettings').click());
  const sel = page.locator('#pplRows [data-prole="sam@example.com"]');
  await sel.selectOption('foreman');
  await expect(page.locator('#toast')).toContainText('Publish the new Firebase rules first');
  await expect(sel).toHaveValue('dept');
  expect(await writes(page, 'members')).toEqual([]);
  await open(page, fb([]));                                                            // new rules published
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await page.evaluate(() => document.querySelector('#btnSettings').click());
  await page.locator('#pplRows [data-prole="sam@example.com"]').selectOption('foreman');
  await expect(page.locator('#toast')).toContainText('is now Foreman');
  expect((await writes(page, 'members')).map(w => [w.id, w.data.role])).toEqual([['sam@example.com', 'foreman']]);
  expect(errs).toEqual([]);
});

test('the owner picks which jobs a foreman sees, from the People list', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, { user: OWNER, server: { 'members': { 'sam@example.com': { role: 'foreman' }, 'pat@example.com': { role: 'dept' } }, 'ws/main/jobs': F.jobs, 'ws/main/pm': F.pm, 'ws/main/meta': F.meta, 'ws/main/field': F.field } });
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await page.evaluate(() => document.querySelector('#btnSettings').click());
  await expect(page.locator('#pplRows [data-pjobs]')).toHaveCount(1);                 // only next to a foreman
  const btn = page.locator('#pplRows [data-pjobs="sam@example.com"]');
  await expect(btn).toHaveText('Jobs (2)');
  await btn.click();
  const rows = page.locator('#fmAsg .fmasr');
  await expect(rows).toHaveCount(3);                                                  // awarded and open only: no bid, no completed job
  await expect(page.locator('#fmAsg')).not.toContainText('Bravo School'); await expect(page.locator('#fmAsg')).not.toContainText('Charlie Lofts');
  expect(await page.locator('#fmAsg input').evaluateAll(L => L.map(c => [c.value, c.checked]))).toEqual([['job-a', true], ['job-e', true], ['job-g', false]]);
  await page.locator('#fmAsg input[value="job-a"]').uncheck();
  await page.locator('#fmAsg input[value="job-g"]').check();
  await page.locator('#fmAsgOk').click();
  await expect(page.locator('#pick')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => ['job-a', 'job-e', 'job-g'].map(id => Store.get(id).foremen))).toEqual([undefined, ['Lee@Example.com', 'sam@example.com'], ['lee@example.com', 'sam@example.com']]);
  await expect.poll(async () => (await writes(page, 'ws/main/field')).map(w => [w.id, w.data.who]).sort()).toEqual([['job-a', []], ['job-g', ['lee@example.com', 'sam@example.com']]]);
  const jw = await writes(page, 'ws/main/jobs');
  expect([...new Set(jw.map(w => w.id))].sort()).toEqual(['job-a', 'job-g']);
  expect(JSON.parse(jw.find(w => w.id === 'job-a').data.json).bidTotal).toBe(MONEY);  // the job itself is saved whole, as always
  await expect(page.locator('#pplRows [data-pjobs="sam@example.com"]')).toHaveText('Jobs (2)');
  expect(errs).toEqual([]);
});

test('the office turns a file on for foremen from the Files card; price files have no switch', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, office(F, 'manager', { 'ws/main/field': F.field }));
  await expect(page.locator('#syncPill')).toHaveText('Saved · live');
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  const files = page.locator('#docCard');
  await expect(files.locator('[data-fmshare]')).toHaveCount(3);                        // the two plain files and the RFI, not the quote letter
  await expect(files.locator('[data-fmshare="d2"]')).toHaveCount(0);
  await expect(files.locator('[data-fmshare="d3"]')).toHaveAttribute('aria-pressed', 'true');    // a walkthrough print is on already
  await expect(files.locator('[data-fmshare="d1"]')).toHaveAttribute('aria-pressed', 'false');
  await files.locator('[data-fmshare="d1"]').click();
  await expect(page.locator('#docCard [data-fmshare="d1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await writes(page, 'ws/main/field')).length).toBe(1);
  const fw = await writes(page, 'ws/main/field');
  expect(JSON.parse(fw[0].data.json).docFiles.map(f => f.name).sort()).toEqual(['P-101 plumbing plan.pdf', 'Riser diagram.pdf']);
  expect(await page.evaluate(() => Store.get('job-a').docFiles.map(f => f.field))).toEqual([true, undefined, undefined, undefined]);
  expect(errs).toEqual([]);
});

test('a foreman ticks what arrived on the On site list only, and adds material the crew had to get', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, foreman(F));
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  const mat = page.locator('#fmMat');
  await expect(mat.locator('.g-order [data-fmrcv]')).toHaveCount(0);                  // the Order list (what RFQs are made from) can't be ticked
  await expect(mat.locator('.g-onsite .gn')).toHaveText('0 of 1 here');
  await mat.locator('.g-onsite [data-fmrcv="m3"]').check();
  await expect(mat.locator('.g-onsite .gn')).toHaveText('1 of 1 here');
  await expect(mat.locator('.g-onsite .fmgot')).toContainText('Here');
  // material the crew had to get
  await mat.locator('#fbAdd').click();                                                // nothing typed: nothing sent
  await mat.locator('#fbDesc').fill('3/4 in copper 90'); await mat.locator('#fbQty').fill('12'); await mat.locator('#fbFrom').fill('Supply House');
  await mat.locator('#fbAdd').click();
  await expect(mat.locator('.fmbr')).toHaveCount(1);
  await expect(mat.locator('.fmbr')).toContainText('3/4 in copper 90'); await expect(mat.locator('.fmbr .meta')).toContainText('12 ea · from Supply House');
  await expect(mat.locator('#fbDesc')).toHaveValue('');
  let w = await writes(page, 'ws/main/fieldin');
  expect(w.map(x => x.data.op)).toEqual(['ms', 'ma']);
  expect(JSON.parse(w[0].data.json)).toEqual({ id: 'm3', on: true });
  const add = JSON.parse(w[1].data.json);
  expect([add.desc, add.qty, add.unit, add.from, /^fb[a-z0-9]{4,30}$/.test(add.id)]).toEqual(['3/4 in copper 90', 12, 'ea', 'Supply House', true]);
  await mat.locator('.fmbr [data-fbdel]').click();                                    // and takes their own line back off
  await expect(mat.locator('.fmbr')).toHaveCount(0);
  w = await writes(page, 'ws/main/fieldin');
  expect([w[2].data.op, JSON.parse(w[2].data.json)]).toEqual(['md', { id: add.id }]);
  await mat.locator('.g-onsite [data-fmrcv="m3"]').uncheck();
  await expect(mat.locator('.g-onsite .gn')).toHaveText('0 of 1 here');
  await noMoney(page, '#drawer');
  expect(errs).toEqual([]);
});

test('another feature can add its own kind of foreman entry and its own fields on the field copy', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await page.addInitScript(() => { window.addEventListener('DOMContentLoaded', () => {
    Field.ext.zz = async (j, d, x) => { if (d.n === 'boom') throw new Error('upload failed'); await new Promise(r => setTimeout(r, 30)); (j.zzLog = j.zzLog || []).push([String(d.n).slice(0, 5), x.by, x.office]); return 'a test entry'; };
    Field.more.push((j, o) => { if (j.zzLog) o.zzLog = j.zzLog; });
  }); });
  await open(page, office(F, 'manager', { 'ws/main/field': F.field, 'ws/main/fieldin': {
    e1: { job: 'job-a', op: 'zz', json: '{"n":"seven"}', by: 'sam@example.com', at: '2026-12-23T11:00:00.000Z' },
    e2: { job: 'job-a', op: 'yy', json: '{"n":"x"}', by: 'sam@example.com', at: '2026-12-23T12:00:00.000Z' },
    e3: { job: 'job-a', op: 'zz', json: '{"n":"boom"}', by: 'sam@example.com', at: '2026-12-23T13:00:00.000Z' } } }));
  await expect.poll(async () => (await writes(page, 'ws/main/fieldin')).length).toBe(1);
  await page.waitForTimeout(300);
  expect((await writes(page, 'ws/main/fieldin')).map(w => w.id)).toEqual(['e1']);       // the unknown kind (yy) stays for an app that knows it; the one that failed (e3) stays for another try
  expect(await page.evaluate(() => Store.get('job-a').zzLog)).toEqual([['seven', 'sam@example.com', true]]);
  const fw = await writes(page, 'ws/main/field');
  expect(JSON.parse(fw[fw.length - 1].data.json).zzLog).toEqual([['seven', 'sam@example.com', true]]);
  expect(errs).toEqual([]);
});

test("the office files the foremen's material marks: only On site lines take a tick, and the Order list is untouched", async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  const ent = (op, o, n, by = 'sam@example.com') => ({ job: 'job-a', op, json: JSON.stringify(o), by, at: `2026-12-23T1${n}:00:00.000Z` });
  await open(page, office(F, 'manager', { 'ws/main/field': F.field, 'ws/main/fieldin': {
    e1: ent('ms', { id: 'm3', on: true }, 1),
    e2: ent('ms', { id: 'm2', on: true }, 2),                                        // an Order line: refused
    e3: ent('ma', { id: 'fbabc123', desc: '3/4 in copper 90', qty: 12, unit: 'ea', from: 'Supply House', price: 5, g: 'order' }, 3),
    e4: ent('ma', { id: 'fbzzz999', desc: 'Hanger rod', qty: 4, unit: 'ea' }, 4, 'lee@example.com'),
    e5: ent('md', { id: 'fbzzz999' }, 5),                                            // not Sam's line: stays
    e6: ent('ma', { id: 'bad id', desc: 'x' }, 6),
    e7: ent('zz', { id: 'x' }, 7) } }));                                             // a kind this version doesn't know: left alone, not cleared
  await expect.poll(async () => (await writes(page, 'ws/main/fieldin')).length).toBe(6);
  expect((await writes(page, 'ws/main/fieldin')).map(w => w.id).sort()).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6']);
  const j = await page.evaluate(() => { const j = Store.get('job-a'); return { m: j.mlist.map(r => [r.id, r.g, !!r.rcv, r.rcv && r.rcv.by]), b: j.fieldBuys }; });
  expect(j.m).toEqual([['m1', 'order', false, undefined], ['m2', 'order', false, undefined], ['m3', 'onsite', true, 'sam@example.com']]);
  expect(j.b.map(b => [b.id, b.desc, b.qty, b.unit, b.from, b.by, b.price, b.g])).toEqual([['fbabc123', '3/4 in copper 90', 12, 'ea', 'Supply House', 'sam@example.com', undefined, undefined], ['fbzzz999', 'Hanger rod', 4, 'ea', '', 'lee@example.com', undefined, undefined]]);
  const fw = await writes(page, 'ws/main/field'), copy = JSON.parse(fw[fw.length - 1].data.json);
  expect([copy.mlist[2].rcv.by, copy.fieldBuys.length]).toEqual(['sam@example.com', 2]);       // the foremen's copy follows
  // the office sees both on the job's Material list
  await page.evaluate(() => { location.hash = '#job/job-a'; });
  await expect(page.locator('#bfCard .g-crew')).toHaveCount(1);                       // (the section may be folded shut, so look at what is drawn)
  await expect(page.locator('#bfCard .g-crew .gt b')).toHaveText('Picked up by the crew');
  await expect(page.locator('#bfCard .g-onsite .bfgot')).toContainText('On the job');
  await expect(page.locator('#bfCard .g-order .bfgot')).toHaveCount(0);
  await expect(page.locator('#bfCard .g-crew .bfr:not(.hd)')).toHaveCount(2);
  await page.locator('#bfCard .g-crew [data-fbdel="fbzzz999"]').evaluate(el => el.click());
  expect(await page.evaluate(() => Store.get('job-a').fieldBuys.map(b => b.id))).toEqual(['fbabc123']);
  expect(errs).toEqual([]);
});
