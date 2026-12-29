const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.19 The shorter Warehouse forms window: 7 questions, the rest folded, names and address typed once, and one tap from Actions.
   Run against tests/fake-firebase.js with made-up jobs, tool lists and stand-in workbooks. Nothing here reaches the real Firebase,
   and the company's blank forms are not in the repo. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });

const LINES = [
  { category: 'Power Tools (Battery Operated)', tool: 'Battery Hammer Drill', option: '', qty: 1, note: '' },
  { category: 'Plumbing', tool: 'Pipe Wrench 18"', option: '', qty: 2, note: '' },
  { category: 'Gas Cylinders', tool: 'Acetylene Bottle', option: 'B (40 cu ft)', qty: 1, note: '' },
  { category: 'Consumables', tool: 'Teflon Tape', option: '', qty: 6, note: '' },
  { category: 'Consumables', tool: 'Sawzall Blades', option: '', qty: 2, note: 'metal' }
];
const list = (o = {}) => Object.assign({ requestedBy: 'Sam Field', dateNeeded: '2027-01-06', container: 'Gang box', jobNumber: '26-114', jobName: 'Alpha Clinic plumbing', jobAddress: '', lines: LINES, at: { seconds: 1798000000 } }, o);

async function fixtures(page) {
  await page.goto('/local.html');
  return page.evaluate(async () => {
    const job = o => { const { pm, ...rest } = normalizeJob(Object.assign({ bidStatus: 'Awarded', bidTotal: 5, awardDate: '2026-12-01' }, o)); return { json: JSON.stringify(rest), by: 'boss@example.com' }; };
    Store.settings.contacts = [{ id: 'c1', name: 'Sam Field', phone: '(404) 555-0117' }];
    Store.settings.truckSpots = { 'ACTION WAREHOUSE': { contact: 'Warehouse desk', phone: '(404) 555-0142', street: '2200 Depot Rd', city: 'Atlanta, GA 30318', truck: 'Dock height' } };
    /* three made-up workbooks with the cells the app writes to, built with the app's own zip writer */
    const enc = new TextEncoder(), files = { 'toolform-meta': { at: '2026-12-01T00:00:00.000Z', by: 'boss@example.com', from: 'test' } };
    const sheet = refs => '<worksheet><sheetData>' + refs.map(r => `<c r="${r}" s="1"/>`).join('') + '</sheetData></worksheet>';
    const rows = (cols, a, b) => { const out = []; for (let r = a; r <= b; r++) cols.forEach(c => out.push(c + r)); return out; };
    const zip = async parts => { const ents = Object.entries(parts).map(([n, text]) => { const data = enc.encode(text); return { flags: 0x800, method: 0, time: 0, date: 33, crc: Zip.crc(data), csize: data.length, usize: data.length, nameBytes: enc.encode(n), data }; });
      const u8 = new Uint8Array(await Zip.write(ents).arrayBuffer()); let bin = ''; u8.forEach(c => bin += String.fromCharCode(c)); return btoa(bin); };
    files['toolform-truck'] = { b64: await zip({ '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '<workbook/>',
      'xl/worksheets/sheet1.xml': sheet(['C3', 'F3', 'A6', 'H6', 'A8', 'C8', 'H8', 'B10', 'H10', 'C11', 'C12', 'A15', 'G15', 'A17', 'D17', 'A19', 'F19', 'A21', 'A25', 'G25', 'A27', 'D27', 'A29', 'F29', 'A31']) + ' '.repeat(900) }) };
    files['toolform-tool'] = { b64: await zip({ '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '<workbook/>', 'xl/worksheets/sheet1.xml': sheet(['D2', 'H2', 'D3', 'H3', 'D4', 'D5'].concat(rows(['A', 'B'], 9, 27))) }) };
    const ss = { '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '<workbook><sheets>' + [1, 2, 3, 4].map(n => `<sheet name="SS${n}" sheetId="${n}" r:id="rId${n}"/>`).join('') + '</sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships>' + [1, 2, 3, 4].map(n => `<Relationship Id="rId${n}" Type="sheet" Target="worksheets/sheet${n}.xml"/>`).join('') + '</Relationships>' };
    ss['xl/worksheets/sheet1.xml'] = sheet(['C2', 'K2', 'C3', 'K3', 'C4', 'K4', 'M4', 'C5', 'K5', 'M5'].concat(rows(['A', 'B'], 9, 31)));
    for (const n of [2, 3, 4]) ss[`xl/worksheets/sheet${n}.xml`] = sheet(['C1', 'K1', 'C2', 'K2', 'C3', 'K3', 'M3', 'C4', 'K4', 'M4'].concat(rows(['A', 'B'], 8, 29)));
    files['toolform-stock'] = { b64: await zip(ss) };
    return {
      jobs: {
        'job-a': job({ id: 'job-a', sv: 'SV26-0101', jobNo: '26-114', name: 'Alpha Clinic plumbing', recapLocation: '100 Main St, Atlanta, GA 30303', toolLink: { t: 'tok1', at: '2026-12-20T10:00:00Z', by: 'boss@example.com' } }),
        'job-b': job({ id: 'job-b', sv: 'SV26-0102', jobNo: '26-115', name: 'Bravo School boiler', recapLocation: '20 Oak Ave, Macon, GA 31201', toolLink: { t: 'tok2' }, toolForms: { l3: { at: '2026-12-18T15:00:00Z', by: 'boss@example.com' } } }),
        'job-c': job({ id: 'job-c', sv: 'SV26-0103', jobNo: '26-116', name: 'Charlie Lofts repipe', toolLink: { t: 'tok3' } }),
        'job-d': job({ id: 'job-d', sv: 'SV26-0104', jobNo: '26-117', name: 'Delta Dental gas' }),
        /* a job saved by the old window: its remembered answers and its tool / shop stock sorting must still be used */
        'job-e': job({ id: 'job-e', sv: 'SV26-0105', jobNo: '26-118', name: 'Echo Labs piping', recapLocation: '5 Pine Rd, Rome, GA 30161', toolLink: { t: 'tok5' },
          truckTrip: { tm: 'No', sheet: 'Yes', delContact: 'Lee Pipe', delPhone: '(404) 555-0188', delTruck: 'Ground only', pickFrom: 'SHEET METAL SHOP' }, toolSplit: { l5: ['stock', 'tool'] } })
      },
      meta: { settings: { json: JSON.stringify(Store.settings), by: 'x' }, intake: { json: JSON.stringify({ assign: {}, filed: [] }), by: 'x' } }, files
    };
  });
}
async function open(page, F) {
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, { user: 'boss@example.com', writes: [], reads: [], delay: 50, cache: {}, server: {
    members: { 'boss@example.com': { role: 'manager' } }, 'ws/main/jobs': F.jobs, 'ws/main/meta': F.meta, 'ws/main/files': F.files,
    'toollinks/tok1/lists': { l1: list() },
    'toollinks/tok2/lists': { l2: list({ requestedBy: 'Lee Pipe', at: { seconds: 1797000000 }, lines: LINES.slice(0, 2) }), l3: list({ at: { seconds: 1799000000 }, done: true, lines: LINES.slice(0, 1) }), l4: list({ requestedBy: 'Jo Park', at: { seconds: 1798000000 }, lines: LINES.slice(3) }) },
    'toollinks/tok5/lists': { l5: list({ requestedBy: 'Lee Pipe', dateNeeded: '', container: '', lines: [LINES[0], LINES[3]] }) } } });
  await page.addInitScript(() => { try { localStorage.setItem('apInviteFrom', 'Pat Office'); localStorage.setItem('apHowTour:boss@example.com', '1'); } catch (_) {} });
  await page.goto('/index.html');
  await expect(page.locator('#grid .tile')).toHaveCount(5);
}
const openJob = async (page, name) => { await page.locator('#grid .tile', { hasText: name }).click(); await expect(page.locator('#drawer.open #njAct')).toBeVisible(); };
const fromActions = async page => { await page.locator('#njAct').click(); await page.locator('.njmenu [data-act="forms"]').click(); };
const fromList = async page => { await page.locator('#drawer .tab[data-tab="tools"]').click(); await page.locator('[data-trforms]').first().click(); };
/* the boxes on screen, by name */
const boxes = page => page.evaluate(() => [...new Set([...document.querySelectorAll('#tfBox [data-tf]')].filter(e => e.offsetParent !== null).map(e => e.dataset.tf))]);
const sideways = page => page.evaluate(() => { const b = document.querySelector('#tfBox'); return b.scrollWidth > b.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1; });
/* makes the forms without downloading, then reads back every cell the app wrote: {form name: {cell: text}} */
async function make(page) {
  await page.evaluate(() => { ToolForms.download = () => {}; });
  await page.locator('#tfGo').click();
  await expect(page.locator('#tfBox h3')).toHaveText('Forms are ready');
  return page.evaluate(async () => {
    const out = {};
    for (const f of ToolForms.files) {
      const ents = Zip.read(await f.arrayBuffer()), cells = {};
      const xml = await Zip.text(ents.find(e => e.name === 'xl/worksheets/sheet1.xml'));
      for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = m[2] && (/<t[^>]*>([\s\S]*?)<\/t>/.exec(m[2]) || /<v>([\s\S]*?)<\/v>/.exec(m[2]));
        if (t) cells[m[1]] = t[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      }
      out[f.name.split(' - ')[0]] = cells;
    }
    return out;
  });
}

test('the window opens with 7 questions and the other boxes folded away', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page); await open(page, F);
  await openJob(page, 'Alpha Clinic'); await fromList(page);
  await expect(page.locator('#tfBox h3')).toHaveText('Warehouse forms');
  expect((await boxes(page)).sort()).toEqual(['delDate', 'delTime', 'hazards', 'pickDate', 'pickTime', 'sheet', 'tm']);
  await expect(page.locator('#tfBox .tfsrow:visible')).toHaveCount(0);                       // no switch per tool until asked for
  await expect(page.locator('[data-tfl="status"]')).toContainText('2 needed answers left: Is the job T&M?, customer timesheet.');
  await expect(page.locator('#tf_delDate')).toHaveValue('2027-01-06');                       // from the tool list
  await expect(page.locator('[data-tff="delDate"] .src')).toHaveText('from the tool list');
  await expect(page.locator('[data-tfl="filledT"]')).toHaveText('22 boxes already filled in');
  await expect(page.locator('[data-tfl="filledS"]')).toContainText('Pick up at Action Warehouse, deliver to the job site, for Sam Field.');
  await expect(page.locator('[data-tfl="filledS"]')).toContainText('Left blank: truck or loading at the delivery, Taken by (warehouse).');
  await expect(page.locator('[data-tfl="splitT"]')).toHaveText('3 tools (4 pieces) · 2 shop stock');
  expect(await sideways(page)).toBe(false);
  // the folded parts open in place, and nothing is hidden for good
  await page.locator('[data-tfa="fold"][data-k="filled"]').click();
  await expect(page.locator('#tf_crew')).toHaveValue('Sam Field');
  await expect(page.locator('#tf_reqBy')).toHaveValue('Pat Office');
  await expect(page.locator('[data-tfl="pickSum"]')).toHaveText('Warehouse desk · (404) 555-0142 · 2200 Depot Rd, Atlanta, GA 30318 · Dock height');
  await expect(page.locator('[data-tfl="delSum"]')).toContainText('Sam Field · (404) 555-0117 · 100 Main St, Atlanta, GA 30303');   // the phone comes from Contacts
  await expect(page.locator('#tf_pickContact')).toBeHidden();
  await page.locator('[data-tfa="fold"][data-k="pick"]').click();
  await expect(page.locator('#tf_pickContact')).toHaveValue('Warehouse desk');
  await page.locator('[data-tfa="fold"][data-k="split"]').click();
  await expect(page.locator('#tfBox .tfsrow:visible')).toHaveCount(5);
  await page.locator('[data-tfk="0"][data-v="stock"]').click();
  await expect(page.locator('[data-tfl="splitT"]')).toHaveText('2 tools (3 pieces) · 3 shop stock');
  expect(await sideways(page)).toBe(false);
  expect(errs).toEqual([]);
});

test('the three forms get every box, and a name or address typed once lands everywhere it is used', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page); await open(page, F);
  await openJob(page, 'Alpha Clinic'); await fromList(page);
  await page.locator('label:has(#tf_tm_Yes)').click();
  await page.locator('label:has(#tf_sheet_No)').click();
  await expect(page.locator('[data-tfl="status"]')).toContainText('Nothing needed is blank');
  await page.locator('#tf_delTime').fill('07:30');
  await page.locator('#tf_pickDate').fill('2027-01-05');
  await page.locator('#tf_pickTime').fill('14:00');
  await page.locator('[data-tfa="haz"]').click();
  await expect(page.locator('#tf_hazards')).toHaveValue('None');
  await page.locator('[data-tfa="fold"][data-k="filled"]').click();
  await page.locator('#tf_crew').fill('Riley Stone');
  await page.locator('#tf_addr').fill('55 Other Rd, Decatur, GA 30030');
  // what the check list shows is what gets written
  await page.locator('[data-tfa="fold"][data-k="preview"]').click();
  const prev = await page.locator('[data-tfl="preview"]').innerText();
  expect(prev.match(/Riley Stone/g).length).toBe(3);
  expect(prev).toContain('7:30 AM');
  const day = await page.evaluate(() => ({ d: ToolForms.usd(ToolForms.v.reqDate), t: ToolForms.hm(ToolForms.v.reqTime) }));
  const got = await make(page);
  expect(Object.keys(got)).toEqual(['Truck Trip Request', 'Tool Request', 'Shop Stock Ticket']);
  expect(got['Truck Trip Request']).toEqual({ C3: 'ACTION WAREHOUSE', F3: 'JOB SITE', A6: 'Pat Office', H6: day.d, A8: '26-114', C8: 'Alpha Clinic plumbing', H8: day.t, B10: 'Yes', H10: 'No',
    C11: 'Gang box with 5 tools (12 pcs) per attached Tool & Equipment Requisition', C12: 'None',
    A15: 'Warehouse desk', G15: '(404) 555-0142', A17: '1/5/2027', D17: '2:00 PM', A19: '2200 Depot Rd', F19: 'Atlanta, GA 30318', A21: 'Dock height',
    A25: 'Riley Stone', G25: '(404) 555-0117', A27: '1/6/2027', D27: '7:30 AM', A29: '55 Other Rd', F29: 'Decatur, GA 30030' });
  expect(got['Tool Request']).toEqual({ D2: 'Alpha Clinic plumbing', H2: '26-114', D3: 'Riley Stone', H3: day.d, D4: '55 Other Rd, Decatur, GA 30030', D5: 'Needed on site by 1/6/2027.',
    A9: '1', B9: 'Battery Hammer Drill', A10: '1', B10: 'Pipe Wrench 18"', A11: '1', B11: 'Pipe Wrench 18"', A12: '1', B12: 'Acetylene Bottle, B (40 cu ft)' });
  expect(got['Shop Stock Ticket']).toEqual({ C2: 'Alpha Clinic plumbing', K2: '26-114', C3: 'Riley Stone', K3: day.d, K4: '1/6/2027', M4: '7:30 AM', C5: 'JOB SITE', K5: '1', M5: '1',
    A9: '6', B9: 'Teflon Tape', A10: '2', B10: 'Sawzall Blades (metal)' });
  // remembered the same way as before, for next time
  const j = await page.evaluate(() => { const j = Store.get('job-a'); return { tt: j.truckTrip, split: j.toolSplit.l1, by: j.toolForms.l1.by, spot: Store.settings.truckSpots['ACTION WAREHOUSE'] }; });
  expect(j.tt).toEqual({ tm: 'Yes', sheet: 'No', delContact: 'Riley Stone', delPhone: '(404) 555-0117', delTruck: '', pickFrom: 'ACTION WAREHOUSE' });
  expect(j.split).toEqual(['tool', 'tool', 'tool', 'stock', 'stock']);
  expect(j.by).toBe('boss@example.com');
  expect(j.spot).toEqual({ contact: 'Warehouse desk', phone: '(404) 555-0142', street: '2200 Depot Rd', city: 'Atlanta, GA 30318', truck: 'Dock height' });
  expect(errs).toEqual([]);
});

test('a job saved by the old window keeps its answers and its tool and shop stock sorting', async ({ page }) => {
  const F = await fixtures(page); await open(page, F);
  await openJob(page, 'Echo Labs'); await fromList(page);
  await expect(page.locator('#tf_tm_No')).toBeChecked();
  await expect(page.locator('#tf_sheet_Yes')).toBeChecked();
  await expect(page.locator('[data-tff="tm"] .src')).toHaveText('from last time');
  await expect(page.locator('[data-tfl="status"]')).toContainText('1 needed answer left: deliver date.');
  await expect(page.locator('#tfBox .tfasks')).toContainText('Pick up from the Sheet Metal Shop');
  await expect(page.locator('[data-tfl="splitT"]')).toHaveText('1 tool (6 pieces) · 1 shop stock');
  await expect(page.locator('[data-tfl="filledS"]')).toContainText('Left blank: pickup contact, pickup phone, pickup street, pickup city, truck or loading at the pickup');
  expect(await page.evaluate(() => ToolForms.kind)).toEqual(['stock', 'tool']);
  expect(await page.evaluate(() => ({ c: ToolForms.v.delContact, p: ToolForms.v.delPhone, t: ToolForms.v.delTruck }))).toEqual({ c: 'Lee Pipe', p: '(404) 555-0188', t: 'Ground only' });
  // a needed answer left blank still asks before making
  await page.locator('#tfGo').click();
  await expect(page.locator('#ask.open #askMsg')).toContainText('Still blank: Date to deliver');
  await page.locator('#askNo').click();
  await expect(page.locator('#tfBox h3')).toHaveText('Warehouse forms');
  // a place with nothing saved opens its details; no pickup blanks that part
  await page.locator('[data-tfa="fold"][data-k="filled"]').click();
  await page.locator('#tf_pickFrom').selectOption('MILLWRIGHT SHOP');
  await expect(page.locator('#tf_pickContact')).toBeVisible();
  await page.locator('#tf_pickFrom').selectOption('NONE');
  await expect(page.locator('#tfBox .tfasks')).toContainText('No pickup on this trip.');
  await expect(page.locator('#tf_pickDate')).toHaveCount(0);
  await page.locator('#tf_delDate').fill('2027-01-08');
  const got = await make(page);
  expect(got['Truck Trip Request'].C3).toBe('NONE');
  expect(['A15', 'G15', 'A17', 'D17', 'A19', 'F19', 'A21'].filter(c => c in got['Truck Trip Request'])).toEqual([]);
  expect(got['Truck Trip Request'].A31).toBe('Ground only');
  expect(got['Tool Request'].B9).toBe('Teflon Tape');                       // the saved sorting put it with the tools
  expect(got['Shop Stock Ticket'].B9).toBe('Battery Hammer Drill');
});

test('Actions, then Warehouse forms, opens the window in one tap', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const F = await fixtures(page); await open(page, F);
  // one list back: straight to the questions, without going to the Tools tab
  await openJob(page, 'Alpha Clinic'); await fromActions(page);
  await expect(page.locator('#tfModal.open #tf_tm_Yes')).toBeVisible();
  await expect(page.locator('#tfBox .tfsum')).toContainText("Sam Field's list");
  await page.locator('#tfX').click(); await expect(page.locator('#tfModal')).not.toHaveClass(/open/);
  await page.evaluate(() => closeJob());
  // several lists: pick one. Lists with no forms yet come first, then newest first.
  await openJob(page, 'Bravo School'); await fromActions(page);
  await expect(page.locator('#tfBox .tfpick')).toHaveCount(3);
  expect(await page.locator('#tfBox .tfpick b').allInnerTexts()).toEqual(['Jo Park', 'Lee Pipe', 'Sam Field']);
  await expect(page.locator('#tfBox .tfpick').nth(0)).toContainText('2 shop stock');
  await expect(page.locator('#tfBox .tfpick').nth(0)).toContainText('Forms not made yet');
  await expect(page.locator('#tfBox .tfpick').nth(2)).toContainText('Forms made');
  expect(await sideways(page)).toBe(false);
  await page.locator('#tfBox .tfpick').nth(1).click();
  await expect(page.locator('#tfBox .tfsum')).toContainText("Lee Pipe's list");
  await expect(page.locator('[data-tfl="splitT"]')).toHaveText('2 tools (3 pieces) · no shop stock');
  await page.locator('#tfCancel').click(); await page.evaluate(() => closeJob());
  // a link was sent but nothing is back: it says so and points to the crew link
  await openJob(page, 'Charlie Lofts'); await fromActions(page);
  await expect(page.locator('#tfBox')).toContainText('Nothing has come back from the crew for this job yet.');
  await page.locator('#tfGo').click();
  await expect(page.locator('#tfModal')).not.toHaveClass(/open/);
  await expect(page.locator('#trTab #trMail')).toBeVisible();
  await page.evaluate(() => closeJob());
  // no link sent yet
  await openJob(page, 'Delta Dental'); await fromActions(page);
  await expect(page.locator('#tfBox')).toContainText('No link has been sent to the crew for this job yet.');
  expect(errs).toEqual([]);
});
