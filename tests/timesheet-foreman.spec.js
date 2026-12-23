const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.15: the time sheet for the Foreman login, against tests/fake-firebase.js with made-up people. Nothing reaches the real Firebase.
   The company's blank form is never in the repo: the tests build a stand-in PDF with the same box names. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });
const N = 700000;

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(async N => {
    await LetterPdf.loadScript('sdk/pdf-lib.min.js');
    const { PDFDocument, degrees } = PDFLib, pdf = await PDFDocument.create(), pg = pdf.addPage([612, 792]); pg.setRotation(degrees(90));
    const form = pdf.getForm(), names = ['JOB NAME', 'LOCATION', 'WEEK ENDING', 'PM', 'FOREMAN', 'Job Number', 'Phase', 'Total Hrs 1', 'Total Hrs 2', 'Total Hrs 3'];
    const col = (b, i) => b + (i ? '_' + (i + 1) : '');
    for (let r = 1; r <= 18; r++) { names.push('SHIFT  1 2 3Row' + r, 'XXXXRow' + r, 'CLRow' + (r + 1), 'TRow' + (r + 1));
      for (const k of ['ST', 'TH', 'DT']) for (let i = 0; i < 8; i++) names.push(col(k + 'Row' + r, i)); }
    for (let i = 0; i < 7; i++) names.push(col('ACTIVITIES   ACTIVITIES   ACTIVITIESRow1', i));
    for (let k = 1; k <= 4; k++) { names.push('ACTION  EQUIPMENT  USEDRow' + k); for (let i = 0; i < 7; i++) names.push(col('EQUIPMENT HOURSRow' + k, i)); }
    names.forEach((n, i) => form.createTextField(n).addToPage(pg, { x: 20 + (i % 9) * 46, y: 20 + Math.floor(i / 9) * 11, width: 45, height: 10, borderWidth: 0 }));
    form.createTextField('CUSTOMER APPROVAL SIGNATURE').addToPage(pg, { x: 459, y: 222, width: 23, height: 276, borderWidth: 0 });
    const u8 = await pdf.save(), b64 = TimeTpl.b64(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)), parts = Math.ceil(b64.length / N), files = { 'timesheet-meta': { name: 'Test form.pdf', at: '2026-12-20T10:00:00.000Z', size: u8.length, by: 'boss@example.com', parts } };
    for (let i = 0; i < parts; i++) files['timesheet-' + i] = { b64: b64.slice(i * N, (i + 1) * N) };

    const t = Crew.today(), mon = Crew.monday(t);
    Store.settings.tsTo = 'office@example.com, service@example.com';
    Store.settings.contacts = [{ id: 'c1', name: 'Sam Field', empId: '2001', cls: 'Foreman' }, { id: 'c2', name: 'Lee Pipe', empId: '2002', cls: 'Journeyman' }];
    /* a crew put on the job after auto hours were removed: people only, no schedule */
    const a = normalizeJob({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', customer: 'Northside Builders', recapLocation: '100 Main St, Atlanta', bidStatus: 'Awarded', bidTotal: 987654, awardDate: '2026-12-01', foremen: ['sam@example.com'],
      crew: { otAfter: 8, members: [{ id: 'cw1', cid: 'c1', name: 'Sam Field', cls: 'Foreman', start: mon }, { id: 'cw2', cid: 'c2', name: 'Lee Pipe', cls: 'Journeyman', start: mon }, { id: 'cw3', name: 'New Hand', cls: '', start: mon }] },
      labor: [{ date: mon, cls: 'Foreman', employee: 'Sam Field', timeType: 'Straight Time', hours: 8, notes: 'rate note', crew: 'cw1' }],
      timesheets: [{ id: 'tsdraft01', week: Crew.addDays(mon, -7), at: '2026-12-15T10:00:00.000Z', phase: '01', made: null, signed: null, sent: null, file: null },
        { id: 'tsmade001', week: Crew.addDays(mon, -14), at: '2026-12-08T10:00:00.000Z', phase: '01', pm: 'Nick Test', foreman: 'Sam Field', acts: [], equip: [], made: { at: '2026-12-08T10:00:00.000Z', by: 'boss@example.com' }, signed: null, sent: null, file: 'd9', fp: 'x', sum: { st: 8, th: 0, n: 1 } }],
      docFiles: [{ id: 'd9', path: 'docs/main/job-a/d9.pdf', url: 'https://files.example/d9', name: 'SV26-0101 - Time sheet.pdf', size: 150000, kind: 'timesheet', at: '2026-12-08T10:00:00Z', by: 'boss@example.com', from: 'generated' },
        { id: 'd2', path: 'docs/main/job-a/d2.docx', url: 'https://files.example/d2', name: 'Quote letter for Alpha.docx', size: 45000, kind: 'letter', at: '2026-12-01T10:00:00Z', by: 'boss@example.com', from: 'generated' }] });
    Store.jobs = [a];
    const o = Field.copy(a);
    return { files, mon, today: t, copy: o,
      jobs: { 'job-a': { json: JSON.stringify(a), by: 'boss@example.com' } },
      field: { 'job-a': { json: JSON.stringify(o), who: Field.who(a), v: Field.V, by: 'boss@example.com' } },
      fieldmeta: { timesheet: { json: JSON.stringify({ to: Store.settings.tsTo }), v: 1, by: 'boss@example.com' } },
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } } };
  }, N);
}
async function open(page, fb, url = '/index.html') {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, Object.assign({ writes: [], reads: [] }, fb));
  await page.addInitScript(() => { try { localStorage.setItem('apHowTour:sam@example.com', '1'); } catch (_) {} });   // the first-time walk-through has its own tests
  await page.goto(url);
}
/* the rules let a foreman read their own jobs' copies, their own entries, the blank time sheet and the field settings, and nothing else */
const MINE = { 'ws/main/field': 'who array-contains sam@example.com', 'ws/main/fieldin': 'by == sam@example.com' };
const OFFICE_ONLY = ['ws/main/jobs', 'ws/main/meta', 'ws/main/pm', 'ws/main/trash', 'ws/main/uploads', 'jobchat/main/jobs', 'toollinks', 'walklinks', 'est/main/prices', 'est/main/assemblies'];
const foreman = (F, extra = {}) => ({ user: 'sam@example.com', deny: OFFICE_ONLY, must: MINE, server: Object.assign({ 'members': { 'sam@example.com': { role: 'foreman' } }, 'ws/main/field': F.field, 'ws/main/files': F.files, 'ws/main/fieldmeta': F.fieldmeta }, extra) });
const office = (F, extra = {}) => ({ user: 'boss@example.com', server: Object.assign({ 'members': { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta, 'ws/main/field': F.field }, extra) });
const writes = (page, p) => page.evaluate(p => window.__fb.writes.filter(w => w.path === p), p);
const box = (page, who, d) => page.locator(`#tsWin .tsp[data-n="${who}"] .tsh:not([data-ot])[data-d="${d}"]`);
const obox = (page, who, d, k = 'th') => page.locator(`#tsWin .tsp[data-n="${who}"] .tsh[data-ot="${k}"][data-d="${d}"]`);      // the Overtime row, or 'dt' for Double time
const fits = async page => {
  const o = await page.evaluate(() => { const m = document.querySelector('#tsWin .tsmain'); return Math.max(m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - window.innerWidth); });
  expect(o, 'the time sheet scrolls sideways by ' + o + 'px').toBeLessThanOrEqual(1);
};

test('the foremen\'s copy of a job carries what the time sheet needs and nothing with a price', async ({ page }) => {
  const F = await fixtures(page), o = F.copy;
  expect(o.crew.members.map(m => [m.id, m.name, m.cls || '', m.empId || ''])).toEqual([['cw1', 'Sam Field', 'Foreman', '2001'], ['cw2', 'Lee Pipe', 'Journeyman', '2002'], ['cw3', 'New Hand', '', '']]);
  expect(o.labor).toEqual([{ date: F.mon, cls: 'Foreman', employee: 'Sam Field', timeType: 'Straight Time', hours: 8, crew: 'cw1' }]);
  expect(o.timesheets.map(r => r.id)).toEqual(['tsmade001']);                          // made sheets only, not the office's unfinished one
  expect(o.docFiles.map(e => e.id)).toEqual(['d9']);                                    // the made sheet's PDF, not the quote letter
  expect(JSON.stringify(o)).not.toMatch(/987654|rate note|bidTotal/);
});

test('a foreman types hours, gets the customer to sign and sends the sheet from their own mail', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  await open(page, foreman(F));
  await page.locator('#grid .tile[data-id="job-a"]').click();
  const card = page.locator('#fmTs');
  await expect(card).toContainText('8 hours typed for 1 person');
  await expect(page.locator('#crewPanel')).toHaveCount(0);                              // the old week grid is gone from the foreman's page
  await expect(card.locator('button[data-crts]').first()).toHaveText('Open time sheet');
  await card.locator('button[data-crts]').first().click();
  await expect(page.locator('#tsWin')).toBeVisible();
  await fits(page);
  // what a foreman can't do: put people on the job, pick a rate class, change the overtime rule
  await expect(page.locator('#tsWin [data-ts="people"]')).toHaveCount(0);
  await expect(page.locator('#tsWin [data-tscls]')).toHaveCount(0);
  await expect(page.locator('#tsWin .tsp[data-n="new hand"]')).toContainText('The office has to pick');
  // hours go to the office as entries and show at once
  await expect(box(page, 'sam field', F.mon)).toHaveValue('8');
  await box(page, 'lee pipe', F.mon).fill('10'); await box(page, 'lee pipe', F.mon).blur();
  await expect(page.locator('#tsWin .tsp[data-n="lee pipe"] [data-tot]')).toHaveText('10 h');      // as typed: nothing is moved to overtime
  await page.locator('#tsWin .tsp[data-n="lee pipe"] [data-ts="otrow"][data-k="th"]').click();
  await obox(page, 'lee pipe', F.mon).fill('2'); await obox(page, 'lee pipe', F.mon).blur();
  await page.locator('#tsWin .tsp[data-n="lee pipe"] [data-ts="otrow"][data-k="dt"]').click();
  await obox(page, 'lee pipe', F.mon, 'dt').fill('1'); await obox(page, 'lee pipe', F.mon, 'dt').blur();
  await expect(page.locator('#tsWin .tsp[data-n="lee pipe"] [data-tot]')).toHaveText('13 h2 overtime1 double');
  await fits(page);
  let w = await writes(page, 'ws/main/fieldin');
  expect(w.map(x => [x.data.op, JSON.parse(x.data.json)])).toEqual([['hrs', { m: 'cw2', d: F.mon, h: 10 }], ['hrs', { m: 'cw2', d: F.mon, h: 2, t: 'ot' }], ['hrs', { m: 'cw2', d: F.mon, h: 1, t: 'dt' }]]);
  // phase and foreman stay on the phone until the sheet is made
  await page.locator('#tsWin [data-k="head"]').click();
  await page.locator('#tsf_phase').fill('02'); await page.locator('#tsf_foreman').fill('Sam Field'); await page.locator('#tsf_foreman').blur();
  expect((await writes(page, 'ws/main/fieldin')).length).toBe(3);
  // the customer signs: the blank form was read from the office's copy, the PDF is made on the phone and sent in whole
  await page.locator('#tsWin [data-ts="sign"]').click();
  await page.locator('#tsSigName').fill('Casey Customer');
  const c = await page.locator('#tsCv').boundingBox();
  await page.mouse.move(c.x + 40, c.y + c.height * 0.5); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(c.x + 40 + i * 14, c.y + c.height * 0.5 + (i % 2 ? -22 : 18));
  await page.mouse.up();
  await page.locator('#tsWin [data-ts="paduse"]').click();
  await expect(page.locator('#tsWin .tssigned')).toContainText('Signed by Casey Customer');
  await expect(page.locator('#tsWin .tsh')).toHaveCount(0);                             // made: locked
  w = await writes(page, 'ws/main/fieldin');
  expect(w.map(x => x.data.op)).toEqual(['hrs', 'hrs', 'hrs', 'ts']);
  const sent = JSON.parse(w[3].data.json);
  expect([sent.week, sent.phase, sent.foreman, sent.signed.name, sent.sum]).toEqual([F.mon, '02', 'Sam Field', 'Casey Customer', { st: 18, th: 2, n: 2, dt: 1 }]);
  expect(sent.id).toMatch(/^ts[a-z0-9]{4,30}$/);
  expect(Buffer.from(sent.pdf, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
  expect(w[3].data.json.length).toBeLessThan(700000);
  expect(await page.evaluate(() => localStorage.getItem('tsDraft:job-a'))).toBeNull();
  // sending: the two addresses come from the field settings, the PDF goes to the phone's share list
  await page.evaluate(() => { TS.canShare = () => true; window.__shared = null; navigator.share = async d => { window.__shared = d.files[0].name; };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } }, configurable: true }); });
  await page.locator('#tsWin [data-ts="send"]').click();
  await expect(page.locator('#tsAddr')).toContainText('service@example.com');
  await page.locator('#tsWin [data-ts="mail"]').click();
  expect(await page.evaluate(() => [window.__shared, window.__copied])).toEqual([`26-114 - Time sheet - week ending ${await page.evaluate(() => TS.test.mdy(TS.add(TS.mon, 6)).replace(/\//g, '-'))} signed.pdf`, 'office@example.com, service@example.com']);
  await page.locator('#tsWin [data-ts="sent"]').click();
  await expect(page.locator('#tsWin .tschip')).toContainText('Sent');
  w = await writes(page, 'ws/main/fieldin');
  expect(JSON.parse(w[4].data.json)).toEqual({ id: sent.id, sent: { how: 'share' } });
  // back on the job page the card shows it
  await page.locator('#tsWin [data-ts="close"]').click();
  await expect(page.locator('#fmTs')).toContainText('Sent');
  // the foreman never asked for anything the rules keep from them
  expect(await page.evaluate(() => window.__fb.reads.filter(r => r.denied).map(r => r.path))).toEqual([]);
  expect(errs).toEqual([]);
});

test('the office app files a foreman\'s sheet: hours, the sheet, its PDF in Files and the sent mark', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page);
  const pdf = Buffer.from('%PDF-1.7 made-up sheet').toString('base64');
  const ent = (op, o, n) => ({ job: 'job-a', op, json: JSON.stringify(o), by: 'sam@example.com', at: `2026-12-23T1${n}:00:00.000Z` });
  const sheet = { id: 'tsnew1234', week: F.mon, phase: '02', pm: 'Nick Test', foreman: 'Sam Field', acts: ['Set carriers'], equip: [{ name: 'Lift', hrs: [4, 99] }], signed: { name: 'Casey Customer' }, sum: { st: 16, th: 2, n: 2 }, fp: 'abc', pdf, bidTotal: 5, made: { by: 'someone else' }, file: 'd2' };
  await page.addInitScript(() => { window.__puts = []; const t = setInterval(() => { if (typeof Cloud !== 'undefined' && Cloud.on && !Cloud.storage) { Cloud.storage = { ref: p => ({ put: async f => { window.__puts.push([p.split('/').slice(0, 3).join('/'), f.name, f.size]); }, getDownloadURL: async () => 'https://files.example/new' }) }; clearInterval(t); } }, 5); });
  await open(page, office(F, { 'ws/main/fieldin': {
    e1: ent('hrs', { m: 'cw2', d: F.mon, h: 10 }, 1),
    e0: ent('hrs', { m: 'cw2', d: F.mon, h: 2, t: 'ot' }, 1),
    e9: ent('hrs', { m: 'cw2', d: F.mon, h: 1, t: 'dt' }, 1),
    e2: ent('ts', sheet, 2),
    e3: ent('ts', { id: 'tsnew1234', sent: { how: 'share' } }, 3),
    e4: ent('ts', { id: 'tsbad!', week: F.mon, pdf }, 4),                                // nonsense is dropped, not filed
    e5: ent('ts', sheet, 5) } }));                                                     // the same sheet again changes nothing
  await expect.poll(async () => (await writes(page, 'ws/main/fieldin')).length).toBe(7);
  expect((await writes(page, 'ws/main/fieldin')).every(w => w.data === null)).toBe(true);
  const j = await page.evaluate(() => { const j = Store.get('job-a'); return { T: j.timesheets, l: j.labor.filter(r => r.crew === 'cw2').map(r => [r.timeType, r.hours]), f: j.docFiles.filter(e => e.kind === 'timesheet'), total: j.bidTotal, puts: window.__puts }; });
  expect(j.l).toEqual([['Straight Time', 10], ['Overtime', 2], ['Double Time', 1]]);                        // filed as the foreman typed them
  expect(j.T.map(r => r.id)).toEqual(['tsdraft01', 'tsmade001', 'tsnew1234']);
  const r = j.T[2], e = j.f.find(e => e.ts === 'tsnew1234');
  expect([r.week, r.phase, r.pm, r.foreman, r.acts[0], r.signed.name, r.made.by, r.sent.how, r.sent.by, r.fp, r.bidTotal]).toEqual([F.mon, '02', 'Nick Test', 'Sam Field', 'Set carriers', 'Casey Customer', 'sam@example.com', 'share', 'sam@example.com', 'abc', undefined]);
  expect(r.equip).toEqual([{ name: 'Lift', hrs: [4, 0, 0, 0, 0, 0, 0] }]);            // hours out of range are dropped
  expect(r.sum).toEqual({ st: 16, th: 2, n: 2 });
  expect(e.name).toMatch(/^26-114 - Time sheet - week ending .* signed\.pdf$/);
  expect(r.file).toBe(e.id);
  expect(j.puts).toEqual([['docs/main/job-a', e.name, 22]]);                            // one upload, though the sheet came twice
  expect(j.total).toBe(987654);
  const fw = await writes(page, 'ws/main/field');
  const copy = JSON.parse(fw[fw.length - 1].data.json);
  expect(copy.timesheets.map(r => r.id).sort()).toEqual(['tsmade001', 'tsnew1234']);   // the foremen's copy follows
  expect(copy.docFiles.map(e => e.id).sort()).toEqual(['d9', e.id].sort());
  expect(errs).toEqual([]);
});

test('typing the addresses in Rates & settings also puts them where foremen can read them', async ({ page }) => {
  const F = await fixtures(page);
  await open(page, office(F));
  await expect(page.locator('#grid .tile').first()).toBeVisible();
  await page.evaluate(() => document.querySelector('#btnSettings').onclick());
  await page.locator('#tsTo').fill('office@example.com, field@example.com'); await page.locator('#tsTo').blur();
  await expect.poll(async () => (await writes(page, 'ws/main/fieldmeta')).length).toBeGreaterThan(0);
  const w = await writes(page, 'ws/main/fieldmeta'), last = w[w.length - 1];
  expect([last.id, JSON.parse(last.data.json), Object.keys(last.data).sort()]).toEqual(['timesheet', { to: 'office@example.com, field@example.com' }, ['at', 'by', 'json', 'v']]);
});
