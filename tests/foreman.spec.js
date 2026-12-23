const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.16 Foreman login, run against tests/fake-firebase.js with made-up jobs. Nothing here reaches the real Firebase.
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
      recapDesc: 'Domestic water and waste for a clinic', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-01', notes: 'secret margin note',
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
    const e = normalizeJob({ id: 'job-e', sv: 'SV26-0105', jobNo: '26-120', name: 'Echo Labs gas piping', customer: 'Peachtree GC', bidStatus: 'Awarded', bidTotal: MONEY, awardDate: '2026-12-12' });
    Store.jobs = [a, b, c, e];
    const doc = j => { const { pm, ...rest } = j; return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    const fld = j => ({ json: Field.json(j), v: Field.V, by: 'boss@example.com' });
    return { jobs: { 'job-a': doc(a), 'job-b': doc(b), 'job-c': doc(c), 'job-e': doc(e) }, pm: { 'job-a': { json: JSON.stringify(a.pm), by: 'x' } },
      field: { 'job-a': fld(a), 'job-e': fld(e) }, fieldC: fld(Object.assign({}, c, { completedDate: '' })),
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } },
      today: t, workday: wd, friday: fri };
  }, MONEY);
}
async function open(page, fb, url = '/index.html') {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.goto(url);
}
const office = (F, role, extra = {}) => ({ user: 'boss@example.com', server: Object.assign({ 'members': { 'boss@example.com': { role } }, 'ws/main/jobs': F.jobs, 'ws/main/pm': F.pm, 'ws/main/meta': F.meta }, extra) });
/* a foreman's Firebase: the rules refuse everything but the field copies (the real rules do the same) */
const OFFICE_ONLY = ['ws/main/jobs', 'ws/main/meta', 'ws/main/pm', 'ws/main/trash', 'ws/main/uploads', 'ws/main/files', 'jobchat/main/jobs', 'toollinks', 'walklinks', 'est/main/prices', 'est/main/assemblies'];
const foreman = (F, extra = {}) => ({ user: 'sam@example.com', deny: OFFICE_ONLY, server: Object.assign({ 'members': { 'sam@example.com': { role: 'foreman' } }, 'ws/main/field': F.field }, extra) });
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
  await expect.poll(async () => (await writes(page, 'ws/main/field')).length).toBe(3);
  const w = await writes(page, 'ws/main/field');
  expect(w.map(x => [x.id, x.data === null ? 'removed' : 'saved']).sort()).toEqual([['job-a', 'saved'], ['job-c', 'removed'], ['job-e', 'saved']]);
  expect(w.find(x => x.id === 'job-a').data.json).toBe(F.field['job-a'].json);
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

test('a foreman opens the awarded jobs, reads only the field copies and sees no prices', async ({ page }) => {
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
  await noMoney(page, 'main');
  await page.locator('#grid .tile', { hasText: 'Alpha Clinic' }).click();
  const D = page.locator('#drawer');
  await expect(D.locator('h2')).toHaveText('Alpha Clinic plumbing');
  for (const t of ['100 Main St, Atlanta', 'Weekly report', 'Site walkthrough', 'Request tools', 'Verify wall type at the riser', '2 in copper type L', 'Crew hours', 'Riser diagram.pdf', 'Job chat']) await expect(D).toContainText(t);
  await expect(D).not.toContainText('P-101');                                         // a file nobody turned on for foremen
  await expect(D.locator('a.fmact[href^="walk.html?t=walkcode123"]')).toBeVisible();
  await expect(D.locator('a.fmact[href*="Cmod"]')).toHaveAttribute('href', /t=toolcode123/);
  await noMoney(page, '#drawer');
  expect(await page.evaluate(() => document.querySelector('#drawer').scrollWidth <= innerWidth + 1)).toBe(true);   // nothing pushes the page sideways
  const reads = await page.evaluate(() => [...new Set(window.__fb.reads)]);
  expect(reads.filter(p => !/^(members\/sam@example\.com|ws\/main\/field|ws\/main\/fieldin|jobchat\/main\/jobs\/job-a\/msgs|jobchat\/main\/seen\/sam@example\.com)$/.test(p))).toEqual([]);
  expect(await page.evaluate(() => window.__fb.writes.length)).toBe(0);               // looking around sends nothing
  expect(errs).toEqual([]);
});

test('a job link opens that job for a foreman; a link to a bid opens nothing', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, foreman(F), '/index.html#job/job-e');
  await expect(page.locator('#drawer h2')).toHaveText('Echo Labs gas piping');
  await page.goto('about:blank');
  await open(page, foreman(F), '/index.html#job/job-b');
  await expect(page.locator('#grid .tile')).toHaveCount(2);
  await expect(page.locator('#toast')).toContainText("isn't one of the awarded jobs");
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
  // hours: the last workday, Sam, 8 -> 10
  await page.evaluate(d => { Crew.week = Crew.monday(d); renderDrawer(); }, F.workday);
  const cell = page.locator(`#crewPanel [data-crc="0"][data-d="${F.workday}"]`);
  await expect(cell).toHaveValue('8');
  await cell.fill('10'); await cell.blur();
  await expect(page.locator(`#crewPanel [data-crc="0"][data-d="${F.workday}"]`)).toHaveValue('10');
  w = await writes(page, 'ws/main/fieldin');
  expect([w[2].data.op, JSON.parse(w[2].data.json)]).toEqual(['hrs', { m: 'cw1', d: F.workday, h: 10 }]);
  expect(await page.evaluate(d => Store.get('job-a').labor.filter(r => r.date === d && r.crew === 'cw1').map(r => [r.timeType, r.hours]), F.workday)).toEqual([['Straight Time', 8], ['Overtime', 2]]);
  // a day too far back, and a day still to come, can't be changed
  const old = await page.evaluate(() => { Crew.week = Crew.monday(Crew.addDays(Crew.today(), -28)); renderDrawer(); return [...document.querySelectorAll('#crewPanel [data-crc]')].every(e => e.disabled); });
  expect(old).toBe(true);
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
  expect(j.l).toEqual([['Straight Time', 8], ['Overtime', 2]]);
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
