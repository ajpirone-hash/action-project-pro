const { test, expect } = require('@playwright/test');

/* v1.15: the weekly time sheet, in local mode with made-up people and a made-up job.
   The company's blank Timesheet is never in the repo, so these tests build a stand-in PDF with the same box names. */
test.beforeEach(async ({ page }) => { await page.route(/^https?:\/\/(?!localhost)/, r => r.abort()); });

async function standIn(opts) {
  await LetterPdf.loadScript('sdk/pdf-lib.min.js');
  const { PDFDocument, degrees } = PDFLib, pdf = await PDFDocument.create(), page = pdf.addPage([612, 792]); page.setRotation(degrees(90));
  const form = pdf.getForm(), names = ['JOB NAME', 'LOCATION', 'WEEK ENDING', 'PM', 'FOREMAN', 'Job Number', 'Phase', 'Total Hrs 1', 'Total Hrs 2', 'Total Hrs 3'];
  const col = (b, i) => b + (i ? '_' + (i + 1) : '');
  for (let r = 1; r <= 18; r++) { names.push('SHIFT  1 2 3Row' + r, 'XXXXRow' + r, 'CLRow' + (r + 1), 'TRow' + (r + 1));
    for (const k of ['ST', 'TH', 'DT']) for (let i = 0; i < 8; i++) names.push(col(k + 'Row' + r, i)); }
  for (let i = 0; i < 7; i++) names.push(col('ACTIVITIES   ACTIVITIES   ACTIVITIESRow1', i));
  for (let k = 1; k <= 4; k++) { names.push('ACTION  EQUIPMENT  USEDRow' + k); for (let i = 0; i < 7; i++) names.push(col('EQUIPMENT HOURSRow' + k, i)); }
  names.forEach((n, i) => form.createTextField(n).addToPage(page, { x: 20 + (i % 9) * 46, y: 20 + Math.floor(i / 9) * 11, width: 45, height: 10, borderWidth: 0 }));
  form.createTextField('CUSTOMER APPROVAL SIGNATURE').addToPage(page, { x: 459, y: 222, width: 23, height: 276, borderWidth: 0 });
  if (opts && opts.filled) form.getTextField('JOB NAME').setText('Somebody else');
  const u8 = await pdf.save();
  if (opts && opts.store) await IDB.set('timesheetTemplate', { name: 'Test form.pdf', at: new Date().toISOString(), size: u8.length, by: '', buf: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) });
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s);
}
/* a Wednesday, so the week is Mon Dec 14 to Sun Dec 20, 2026 */
async function seed(page, form = true) {
  await page.goto('/local.html');
  await page.evaluate(() => {
    Crew._today = TS._today = '2026-12-16';
    Store.settings.contacts = [{ id: 'c1', name: 'Pat Example', empId: '1001', role: 'Foreman', cls: 'Foreman' }, { id: 'c2', name: 'Sam Sample', empId: '1002', cls: 'Journeyman' }, { id: 'c3', name: 'Lee Madeup', empId: '1003' }];
    Store.jobs.push(normalizeJob({ id: 'j1', sv: 'SV26-0900', name: 'Test Tower plumbing', bidStatus: 'Awarded', recapLocation: 'Nowhere, GA', startDate: '2026-12-01',
      /* saved by an older version: auto hours on, with its schedule and "filled through" marks */
      crew: { set: true, on: true, days: [1, 2, 3, 4, 5], hrs: 8, wkHrs: 8, otAfter: 8, members: [
        { id: 'm1', cid: 'c1', name: 'Pat Example', empId: '1001', cls: 'Foreman', start: '2026-12-01', thru: '2026-12-10' },
        { id: 'm2', cid: 'c2', name: 'Sam Sample', empId: '1002', cls: 'Journeyman', start: '2026-12-01' },
        { id: 'm3', cid: 'c3', name: 'Lee Madeup', empId: '1003', cls: '', start: '2026-12-14' }] },
      labor: [{ date: '2026-12-14', cls: 'Foreman', employee: 'Pat Example', timeType: 'Straight Time', hours: 8, notes: '', crew: 'm1' },
        { date: '2026-12-15', cls: 'Helper', employee: 'Walk On', timeType: 'Straight Time', hours: 6, notes: '' }] }));
    Store.jobs.push(normalizeJob({ id: 'j2', sv: 'SV26-0901', name: 'Empty Annex', bidStatus: 'Awarded', startDate: '2026-12-01' }));
    render(); openJob('j1');
  });
  if (form) await page.evaluate(standIn, { store: true });
}
const labor = (page, id = 'j1') => page.evaluate(id => Store.get(id).labor.map(r => [r.date.slice(5), r.employee, r.timeType === 'Overtime' ? 'OT' : r.timeType === 'Double Time' ? 'DT' : 'ST', r.hours, r.crew || ''].join(' ')), id);
const sheets = page => page.evaluate(() => JSON.parse(JSON.stringify(Store.get('j1').timesheets || [])));
const box = (page, who, d) => page.locator(`#tsWin .tsp[data-n="${who}"] .tsh:not([data-ot])[data-d="2026-12-${d}"]`);
const obox = (page, who, d, k = 'th') => page.locator(`#tsWin .tsp[data-n="${who}"] .tsh[data-ot="${k}"][data-d="2026-12-${d}"]`);      // the Overtime row, or 'dt' for Double time
const fits = async page => {
  const o = await page.evaluate(() => { const m = document.querySelector('#tsWin .tsmain'); return Math.max(m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - window.innerWidth); });
  expect(o, 'the time sheet scrolls sideways by ' + o + 'px').toBeLessThanOrEqual(1);
};
async function openSheet(page) {
  await page.locator('#drawer [data-tab="lab"]').first().click();
  await page.locator('#crewPanel [data-crts]').first().click();
  await expect(page.locator('#tsWin')).toBeVisible();
}
/* what the made PDF says, read back with the app's own PDF reader */
const pdfText = page => page.evaluate(async () => {
  const j = Store.get('j1'), r = TS.rec(j, TS.mon), b = await TS.blob(j, r), lib = await LetterView.lib();
  const doc = await lib.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }).promise, t = await (await doc.getPage(1)).getTextContent();
  const { PDFDocument } = PDFLib, left = (await PDFDocument.load(await b.arrayBuffer())).getForm().getFields().length;
  return { text: t.items.map(i => i.str).join(' | '), pages: doc.numPages, boxesLeft: left };
});

test('the Labor tab lists the crew, auto hours are gone and an older job keeps its hours', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await page.locator('#drawer [data-tab="lab"]').first().click();
  const P = page.locator('#crewPanel');
  await expect(P.locator('button[data-crts]')).toHaveText('Time sheet');
  await expect(P.locator('button[data-crassign]')).toBeVisible();
  await expect(P).not.toContainText(/auto hours|schedule/i);
  await expect(P).toContainText('Pat Example');
  // the job was saved with auto hours on and two days still unfilled: nothing fills in by itself any more
  expect(await labor(page)).toEqual(['12-14 Pat Example ST 8 m1', '12-15 Walk On ST 6 ']);
  expect(await page.evaluate(() => Store.get('j1').crew.on)).toBe(true);          // the old settings are left as saved
  expect(errs).toEqual([]);
});

test('hours typed on the time sheet go into Labor hours as typed: straight time and overtime apart, nothing split for you', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await openSheet(page);
  await expect(page.locator('#tsWin .tsweek > b')).toHaveText('Dec 14 to Dec 20');
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  await fits(page);
  await box(page, 'pat example', '15').fill('10'); await box(page, 'pat example', '15').press('Enter');
  await expect(box(page, 'pat example', '16')).toBeFocused();                       // Enter moves to the next box
  await box(page, 'sam sample', '14').fill('7.5'); await box(page, 'sam sample', '14').blur();
  await box(page, 'sam sample', '19').fill('4'); await box(page, 'sam sample', '19').blur();      // a Saturday: straight time unless typed as overtime
  // 10 hours in a day and Saturday hours stay where they were typed
  expect(await labor(page)).toEqual(['12-14 Pat Example ST 8 m1', '12-14 Sam Sample ST 7.5 m2', '12-15 Walk On ST 6 ', '12-15 Pat Example ST 10 m1', '12-19 Sam Sample ST 4 m2']);
  await expect(page.locator('#tsWin .tsp[data-n="pat example"] [data-tot]')).toHaveText('18 h');
  await expect(page.locator('#tsStats .ot')).toContainText('0 h');
  // overtime has its own row, opened per person
  await expect(obox(page, 'pat example', '15')).toHaveCount(0);
  await page.locator('#tsWin .tsp[data-n="pat example"] [data-ts="otrow"][data-k="th"]').click();
  await expect(obox(page, 'pat example', '14')).toBeFocused();
  await obox(page, 'pat example', '15').fill('2'); await obox(page, 'pat example', '15').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-15 Pat'))).toEqual(['12-15 Pat Example ST 10 m1', '12-15 Pat Example OT 2 m1']);
  await expect(page.locator('#tsWin .tsp[data-n="pat example"] [data-tot]')).toHaveText('20 h2 overtime');
  await expect(page.locator('#tsStats')).toContainText('35.5 h');                   // 8 + 10 + 7.5 + 4 + the walk-on's 6
  await expect(page.locator('#tsStats .ot')).toContainText('2 h');
  await expect(page.locator('#tsWin .tsp[data-n="pat example"] .tsotr .tsd').nth(1)).toHaveClass(/ot/);
  await expect(page.locator('#tsWin .tsp[data-n="pat example"] .tsotr .tsd').nth(1)).not.toHaveClass(/off/);
  await fits(page);
  await obox(page, 'pat example', '15').fill('20'); await obox(page, 'pat example', '15').blur();     // 10 + 20 is more than a day holds
  await expect(obox(page, 'pat example', '15')).toHaveValue('2');
  // double time is a third row, costed at twice the straight wage
  await page.locator('#tsWin .tsp[data-n="pat example"] [data-ts="otrow"][data-k="dt"]').click();
  await expect(obox(page, 'pat example', '14', 'dt')).toBeFocused();
  await obox(page, 'pat example', '14', 'dt').fill('4'); await obox(page, 'pat example', '14', 'dt').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-14 Pat'))).toEqual(['12-14 Pat Example ST 8 m1', '12-14 Pat Example DT 4 m1']);
  await expect(page.locator('#tsWin .tsp[data-n="pat example"] [data-tot]')).toHaveText('24 h2 overtime4 double');
  await expect(page.locator('#tsStats')).toContainText('Double time');
  const pay = await page.evaluate(() => { const j = Store.get('j1'), L = k => laborLine(j.labor.find(r => r.employee === 'Pat Example' && r.date === '2026-12-14' && r.timeType === k), j), r = rateFor('Foreman', j), ins = jobRates(j).ins;
    return { st: L('Straight Time'), dt: L('Double Time'), want: 4 * r.st * 2 * (1 + ins) + 4 * r.hw, wage: r.st }; });
  expect(pay.dt.wage).toBeCloseTo(pay.wage * 2, 6); expect(pay.dt.cost).toBeCloseTo(pay.want, 6); expect(pay.st.wage).toBeCloseTo(pay.wage, 6);
  await fits(page);
  await obox(page, 'pat example', '14', 'dt').fill(''); await obox(page, 'pat example', '14', 'dt').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-14 Pat'))).toEqual(['12-14 Pat Example ST 8 m1']);
  // a redraw while an overtime box is being typed in keeps the person in that box, not the straight time one above it
  await obox(page, 'pat example', '16').fill('1');
  await page.evaluate(() => TS.draw());
  await expect(obox(page, 'pat example', '16')).toBeFocused();
  await expect(obox(page, 'pat example', '16')).toHaveValue('1');
  await obox(page, 'pat example', '16').fill(''); await obox(page, 'pat example', '16').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-16'))).toEqual([]);
  // a cleared box takes only its own line back out; a wrong entry is refused and the box goes back
  await box(page, 'pat example', '15').fill(''); await box(page, 'pat example', '15').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-15 Pat'))).toEqual(['12-15 Pat Example OT 2 m1']);
  await obox(page, 'pat example', '15').fill(''); await obox(page, 'pat example', '15').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-15 Pat'))).toEqual([]);
  await box(page, 'pat example', '14').fill('30'); await box(page, 'pat example', '14').blur();
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  await box(page, 'pat example', '14').fill('abc'); await box(page, 'pat example', '14').blur();
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  // nobody without a rate class gets hours; picking the class opens the boxes
  await expect(box(page, 'lee madeup', '14')).toBeDisabled();
  await page.locator('#tsWin [data-tscls]').selectOption('Journeyman');
  await box(page, 'lee madeup', '14').fill('8'); await box(page, 'lee madeup', '14').blur();
  expect((await labor(page)).filter(x => x.includes('Lee'))).toEqual(['12-14 Lee Madeup ST 8 m3']);
  // a person typed straight into the Labor list shows, but is changed there
  await expect(page.locator('#tsWin .tsp[data-n="walk on"] .tsh')).toHaveCount(0);
  await expect(page.locator('#tsWin .tsp[data-n="walk on"]')).toContainText('Typed in the Labor list');
  // the old "overtime starts after" setting is gone
  await page.locator('#tsWin [data-k="head"]').click();
  await expect(page.locator('#tsf_ot')).toHaveCount(0);
  await box(page, 'pat example', '16').fill('10'); await box(page, 'pat example', '16').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-16'))).toEqual(['12-16 Pat Example ST 10 m1']);
  await fits(page);
  // back on the Labor tab the same hours are in the list
  await page.locator('#tsWin [data-ts="close"]').click();
  await expect(page.locator('#tsWin')).toBeHidden();
  await expect(page.locator('#drawer [data-log="lab"]')).toContainText('Lee Madeup');
  expect(errs).toEqual([]);
});

/* Found on PR 71's check at tablet size: the sheet redraws when the blank form finishes loading (and when an older sheet is filed
   in the background). If that landed while a box was being typed in, the hours were saved but the box came back empty and
   the totals stayed behind. A redraw is forced here at the worst moment, with the box still being typed in. */
test('a redraw that lands while hours are being typed loses nothing and leaves the person in the same box', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await openSheet(page);
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  // a Saturday box typed but not left yet
  await box(page, 'sam sample', '19').fill('4');
  await page.evaluate(() => TS.draw());
  expect((await labor(page)).filter(x => x.startsWith('12-19'))).toEqual(['12-19 Sam Sample ST 4 m2']);
  await expect(page.locator('#tsStats')).toContainText('18 h');                     // the totals include what was just typed: 8 + 4 + the walk-on's 6
  await expect(box(page, 'sam sample', '19')).toHaveValue('4');                     // and the box still shows it
  await expect(box(page, 'sam sample', '19')).toBeFocused();
  // half way through a number: "7." and then the 5 after the redraw
  await box(page, 'sam sample', '14').pressSequentially('7.');
  await page.evaluate(() => TS.draw());
  await expect(box(page, 'sam sample', '14')).toBeFocused();
  await expect(box(page, 'sam sample', '14')).toHaveValue('7.');
  await box(page, 'sam sample', '14').pressSequentially('5'); await box(page, 'sam sample', '14').blur();
  expect((await labor(page)).filter(x => x.startsWith('12-14 Sam'))).toEqual(['12-14 Sam Sample ST 7.5 m2']);
  await expect(page.locator('#tsStats')).toContainText('25.5 h');                   // 8 + 7.5 + 4 + the walk-on's 6
  // something that is not a number is still refused, and the box goes back to what is saved
  await box(page, 'pat example', '14').fill('abc');
  await page.evaluate(() => TS.draw());
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  expect((await labor(page)).filter(x => x.startsWith('12-14 Pat'))).toEqual(['12-14 Pat Example ST 8 m1']);
  // a text box on the sheet keeps its words too
  await page.locator('#tsWin [data-ts="row"][data-k="head"]').click();
  await page.locator('#tsf_pm').fill('Nick Test');
  await page.evaluate(() => TS.draw());
  await expect(page.locator('#tsf_pm')).toHaveValue('Nick Test');
  await expect(page.locator('#tsf_pm')).toBeFocused();
  expect((await sheets(page))[0].pm).toBe('Nick Test');
  await fits(page);
  expect(errs).toEqual([]);
});

test('Fill 8s fills only the empty weekday boxes up to today, and Add people puts someone on the job', async ({ page }) => {
  await seed(page);
  await openSheet(page);
  await page.getByRole('button', { name: 'Fill 8s Mon to Fri' }).click();
  await expect(page.locator('.modal.open')).toContainText('5 empty boxes');     // Pat Tue + Wed, Sam Mon to Wed; Lee has no class
  await page.locator('.modal.open').getByRole('button', { name: 'Fill 8s' }).click();
  await expect(box(page, 'sam sample', '16')).toHaveValue('8');
  await expect(box(page, 'sam sample', '17')).toHaveValue('');                    // tomorrow stays empty
  await expect(box(page, 'pat example', '14')).toHaveValue('8');
  expect((await labor(page)).length).toBe(7);
  // a job with nobody on it starts with Add people
  await page.locator('#tsWin [data-ts="close"]').click();
  await page.evaluate(() => { openJob('j2'); });
  await openSheet(page);
  await expect(page.locator('#tsWin .tsempty')).toContainText('Nobody is on this job yet');
  await page.getByRole('button', { name: '+ Add people' }).click();
  await page.locator('#crewPick').getByText('Sam Sample').click();
  await page.locator('#crewPick').getByRole('button', { name: /^Assign/ }).click();
  await expect(page.locator('#tsWin .tsp[data-n="sam sample"]')).toBeVisible();
  await page.locator('#tsWin .tsp[data-n="sam sample"] .tsh').first().fill('8'); await page.locator('#tsWin .tsp[data-n="sam sample"] .tsh').first().blur();
  expect(await labor(page, 'j2')).toHaveLength(1);
  await fits(page);
});

test('the customer signs, the sheet is made on the form and locks', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await seed(page);
  await openSheet(page);
  await box(page, 'sam sample', '15').fill('8'); await box(page, 'sam sample', '15').blur();
  await page.locator('#tsWin .tsp[data-n="sam sample"] [data-ts="otrow"][data-k="th"]').click();
  await obox(page, 'sam sample', '15').fill('1'); await obox(page, 'sam sample', '15').blur();
  await page.locator('#tsWin .tsp[data-n="sam sample"] [data-ts="otrow"][data-k="dt"]').click();
  await obox(page, 'sam sample', '16', 'dt').fill('3'); await obox(page, 'sam sample', '16', 'dt').blur();
  await page.locator('#tsWin [data-k="head"]').click();
  await page.locator('#tsf_phase').fill('02'); await page.locator('#tsf_pm').fill('Nick Test'); await page.locator('#tsf_foreman').fill('Pat Example'); await page.locator('#tsf_foreman').blur();
  await page.locator('#tsWin [data-k="acts"]').click();
  await page.locator('#tsf_act0').fill('Set water heater'); await page.locator('#tsf_act0').blur();
  await page.locator('#tsWin [data-ts="sign"]').click();
  await expect(page.locator('#tsWin .tspad')).toContainText('26 hours (22 straight, 1 overtime, 3 double time)');           // 8 + 6 + 8, 1 and 3
  await fits(page);
  await page.locator('#tsWin [data-ts="paduse"]').click();                         // no name, no signature: refused
  await expect(page.locator('#tsWin .tspad')).toBeVisible();
  await page.locator('#tsSigName').fill('Casey Customer');
  const c = await page.locator('#tsCv').boundingBox();
  await page.mouse.move(c.x + 40, c.y + c.height * 0.5); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(c.x + 40 + i * 14, c.y + c.height * 0.5 + (i % 2 ? -22 : 18));
  await page.mouse.up();
  await page.evaluate(() => TS.draw());                                             // a redraw under the pad (data arriving) leaves the name and the signature alone
  await expect(page.locator('#tsSigName')).toHaveValue('Casey Customer');
  expect(await page.evaluate(() => TS.strokes.flat().length)).toBeGreaterThan(5);
  await page.locator('#tsWin [data-ts="paduse"]').click();
  await expect(page.locator('#tsWin .tssigned')).toContainText('Signed by Casey Customer');
  const [r] = await sheets(page);
  expect(r.week).toBe('2026-12-14'); expect(r.signed.name).toBe('Casey Customer'); expect(r.made).toBeTruthy(); expect(r.sent).toBeNull();
  expect(r.sum).toEqual({ st: 22, th: 1, n: 3, dt: 3 });
  const out = await pdfText(page);
  expect(out.boxesLeft).toBe(0);                                                    // locked: nothing on it can be retyped
  for (const s of ['Test Tower plumbing', 'Nowhere, GA', '12/20/26', 'SV26-0900', 'Nick Test', 'Pat Example', 'Sam Sample', 'Walk On', '1002', 'JM', 'Set water', 'Casey Customer']) expect(out.text).toContain(s);
  // View form shows the made PDF in the app's viewer; Escape closes the viewer and leaves the time sheet open
  await page.locator('#tsWin [data-ts="view"]').click();
  await expect(page.locator('.lv')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lv')).toBeHidden();
  await expect(page.locator('#tsWin')).toBeVisible();
  // made sheets lock their boxes; a new sheet opens them again and keeps the first one
  await expect(page.locator('#tsWin .tsh')).toHaveCount(0);
  await expect(page.locator('#tsNote')).toContainText('locked');
  await page.locator('#tsNote [data-ts="redo"]').click();
  await page.locator('.modal.open').getByRole('button', { name: 'Make a new sheet' }).click();
  await expect(box(page, 'sam sample', '15')).toHaveValue('8');
  await expect(obox(page, 'sam sample', '15')).toHaveValue('1');                    // rows with hours show without being opened
  await expect(obox(page, 'sam sample', '16', 'dt')).toHaveValue('3');
  expect((await sheets(page)).map(x => !!x.made)).toEqual([true, false]);
  expect(errs).toEqual([]);
});

test('sending opens the person\'s own mail with both addresses and is marked as sent', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => { Store.settings.tsTo = 'office@example.com, service@example.com'; window.__shared = null; window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } }, configurable: true }); });
  await openSheet(page);
  // a PC: the PDF downloads and a new email opens to both addresses
  await page.evaluate(() => { TS.canShare = () => false; });
  await page.locator('#tsWin [data-ts="send"]').click();
  await expect(page.locator('#tsAddr')).toContainText('office@example.com');
  await expect(page.locator('#tsAddr')).toContainText('service@example.com');
  await fits(page);
  await page.evaluate(() => { window.__mail = ''; TS.go = u => { window.__mail = u; }; });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#tsWin [data-ts="mail"]').click()]);
  expect(dl.suggestedFilename()).toBe('SV26-0900 - Time sheet - week ending 12-20-26.pdf');
  await expect.poll(() => page.evaluate(() => window.__mail)).toContain('mailto:office@example.com,service@example.com?subject=Time%20sheet');
  await page.locator('#tsWin [data-ts="sent"]').click();
  await expect(page.locator('#tsWin .tschip')).toContainText('Sent');
  expect((await sheets(page))[0].sent.how).toBe('mail');
  // a phone: the share list gets the PDF, and the addresses are copied to paste into To
  await page.evaluate(() => { TS.canShare = () => true; navigator.share = async d => { window.__shared = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, title: d.title }; }; });
  await page.locator('#tsWin [data-ts="send"]').click();
  await page.locator('#tsWin [data-ts="mail"]').click();
  const sh = await page.evaluate(() => window.__shared);
  expect(sh.name).toBe('SV26-0900 - Time sheet - week ending 12-20-26.pdf'); expect(sh.type).toBe('application/pdf'); expect(sh.size).toBeGreaterThan(1000);
  expect(await page.evaluate(() => window.__copied)).toBe('office@example.com, service@example.com');
  // last week's sheet with hours and no email shows on the Labor tab
  await page.locator('#tsWin [data-ts="sendx"]').click();
  await page.locator('#tsWin [data-ts="close"]').click();
  await page.evaluate(() => { const j = Store.get('j1'); j.labor.push({ date: '2026-12-09', cls: 'Foreman', employee: 'Pat Example', timeType: 'Straight Time', hours: 8, notes: '', crew: 'm1' }); renderDrawer(); });
  await expect(page.locator('#crewPanel .crts')).toContainText("Last week's time sheet");
  await page.locator('#crewPanel .crts button').click();
  await expect(page.locator('#tsWin .tsweek > b')).toHaveText('Dec 7 to Dec 13');
});

test('Rates & settings takes the blank form and the addresses, and refuses a filled copy', async ({ page }) => {
  await seed(page, false);
  await openSheet(page);
  await expect(page.locator('#tsWin .tswarn')).toContainText('has not been uploaded yet');
  await expect(page.locator('#tsWin [data-ts="send"]')).toBeDisabled();
  await page.locator('#tsWin [data-ts="close"]').click();
  await page.evaluate(() => { closeJob(); document.querySelector('#btnSettings').onclick(); });
  const B = page.locator('#tsBox');
  await expect(B).toContainText('Upload the blank');
  const filled = await page.evaluate(standIn, { filled: true }), blank = await page.evaluate(standIn, {});
  await page.locator('#tsFile').setInputFiles({ name: 'Filled.pdf', mimeType: 'application/pdf', buffer: Buffer.from(filled, 'base64') });
  await expect(page.locator('#toast')).toContainText('has boxes filled in');
  await page.locator('#tsFile').setInputFiles({ name: 'Not a form.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') });
  await expect(page.locator('#toast')).toContainText('could not be read');
  await page.locator('#tsFile').setInputFiles({ name: 'Blank form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(blank, 'base64') });
  await expect(B).toContainText('Using Blank form.pdf');
  await page.locator('#tsTo').fill('office@example.com, not-an-address'); await page.locator('#tsTo').blur();
  await expect(page.locator('#toast')).toContainText('does not look like an email address');
  await page.locator('#tsTo').fill('office@example.com; service@example.com'); await page.locator('#tsTo').blur();
  expect(await page.evaluate(() => Store.settings.tsTo)).toBe('office@example.com, service@example.com');
});
