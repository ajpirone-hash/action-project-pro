const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');

/* v1.23 Every PDF on a job's Files card has a View button that opens it inside the app: supplier quotes, forms, scans, letters.
   The signed-in app, run against tests/fake-firebase.js with a made-up job and PDFs written here. Nothing here reaches the real Firebase. */
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
test.use({ serviceWorkers: 'block' });

/* A small PDF: one black bar near the top of every page. badLength writes stream lengths that do not match, a mistake some suppliers' systems make. */
function pdf(pages, badLength) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${3 + i * 2} 0 R`).join(' ')}]>>`];
  for (let i = 0; i < pages; i++) { const s = '0 0 0 rg 72 600 468 60 re f'; o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<<>>/Contents ${4 + i * 2} 0 R>>`, `<</Length ${badLength ? 9 : s.length}>>\nstream\n${s}\nendstream`); }
  let t = '%PDF-1.4\n'; const at = [];
  o.forEach((x, i) => { at.push(t.length); t += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const x = t.length;
  return Buffer.from(t + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, 'latin1');
}
const FILES = { 'q1.pdf': pdf(2, true), 'd1.pdf': pdf(1), 'd2.pdf': pdf(40), 'd3.pdf': pdf(1), 'd6.pdf': Buffer.from('this is not a pdf at all') };

const doc = (id, name, kind, more) => ({ id, path: `docs/main/SV26-9001/${id}.${name.split('.').pop()}`, name, size: 1000, kind, at: '2026-12-10T10:00:00Z', by: 'boss@example.com', from: 'upload', url: `https://files.example/${id}.${name.split('.').pop()}`, ...more });
async function open(page, role = 'manager') {
  await page.goto('/local.html');
  const F = await page.evaluate(D => ({
    job: JSON.stringify(normalizeJob({ id: 'SV26-9001', sv: 'SV26-9001', name: 'ZZ SAMPLE Maple Street clinic', bidStatus: 'Estimating', docFiles: D,
      quotePdfs: [{ id: 'q1', path: 'quotes/main/SV26-9001/q1.pdf', url: 'https://files.example/q1.pdf', name: 'Sample Supply Q-10442.pdf', size: 900, at: '2026-12-11T10:00:00Z', by: 'boss@example.com', supplier: 'Sample Supply Co', docNo: 'Q-10442', total: 1200, from: 'upload' }] })),
    settings: JSON.stringify(Store.settings)
  }), [doc('d1', 'Example Fixtures 77120-B.pdf', 'file', { url: '', from: 'claude' }), doc('d2', 'Long scan.pdf', 'file'), doc('d3', 'Recap print.pdf', 'recap'),
       doc('d4', 'Recap.xlsx', 'recap'), doc('d5', 'Scope list.docx', 'file'), doc('d6', 'Broken.pdf', 'file')]);
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.route(/^https:\/\/files\.example\//, r => { const n = r.request().url().split('/').pop(); return r.fulfill({ contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: FILES[n] || '' }); });
  await page.route(/\/sdk\/firebase-.*\.js/, r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? FAKE : '' }));
  await page.addInitScript(v => { if (location.pathname !== '/local.html') window.__fb = v; }, { user: 'boss@example.com', writes: [],
    server: { members: { 'boss@example.com': { role } }, 'ws/main/jobs': { 'SV26-9001': { json: F.job, by: 'x' } }, 'ws/main/meta': { settings: { json: F.settings, by: 'x' } } } });
  await page.goto('/index.html');
  await expect(page.locator('#syncPill')).toHaveText(role === 'manager' ? 'Saved · live' : 'Live · view only');
  await page.evaluate(() => { Cloud.storage = { ref: p => ({ getDownloadURL: async () => 'https://files.example/' + p.split('/').pop() }) }; openJob('SV26-9001'); });
  await expect(page.locator('#docCard .njrow')).toHaveCount(7);
}
const row = (page, name) => page.locator('#docCard .njrow', { hasText: name });
const view = (page, name) => row(page, name).locator('.njact button', { hasText: 'View' });
// is the black bar really there on page n of the open file?
const drawn = (page, n) => page.evaluate(n => { const c = document.querySelectorAll('.lvpage')[n].querySelector('canvas'); if (!c || !c.width) return false;
  const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height * 162 / 792), 1, 1).data; return d[3] === 255 && d[0] < 40; }, n);

for (const role of ['manager', 'viewer']) test(`every PDF has View, whatever it is filed under (${role})`, async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, role);
  for (const n of ['Sample Supply Q-10442.pdf', 'Example Fixtures 77120-B.pdf', 'Long scan.pdf', 'Recap print.pdf', 'Broken.pdf']) await expect(view(page, n)).toBeVisible();
  for (const n of ['Recap.xlsx', 'Scope list.docx']) await expect(view(page, n)).toHaveCount(0);
  await expect(row(page, 'Sample Supply').locator('a', { hasText: 'Open' })).toBeVisible();          // what was there stays
  await expect(row(page, 'Example Fixtures').locator('a', { hasText: 'Download' })).toBeVisible();

  // the supplier quote, whose PDF carries wrong lengths, opens in the app as its two pages
  await view(page, 'Sample Supply').click();
  await expect(page.locator('.lv')).toBeVisible();
  await expect(page.locator('#lvName')).toHaveText('Sample Supply Q-10442');
  await expect(page.locator('.lvpage canvas')).toHaveCount(2);
  await expect.poll(() => drawn(page, 0)).toBe(true);
  await expect(page.locator('.lverr')).toHaveCount(0);
  expect(page.context().pages().length).toBe(1);                                                        // no new tab
  const fits = await page.evaluate(() => { const r = document.querySelector('.lvpage').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
  expect(fits).toBe(true);
  await expect(page.locator('[data-lvdl="word"]:visible')).toHaveCount(0);                               // no Word copy, so no Word button
  // Download still gives the file under its own name
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-lvdl="pdf"]:visible').click()]);
  expect(dl.suggestedFilename()).toBe('Sample Supply Q-10442.pdf');
  await page.locator('#lvClose').click();
  await expect(page.locator('.lv')).toBeHidden();
  await expect(page.locator('#drawer')).toBeVisible();                                                  // back on the job

  // a file added by the Claude login has no saved link yet: View gets one
  await view(page, 'Example Fixtures').click();
  await expect.poll(() => drawn(page, 0)).toBe(true);
  await page.goBack();                                                                                  // the phone's back button closes it too
  await expect(page.locator('.lv')).toBeHidden();
  expect(await page.evaluate(() => window.__fb.writes.filter(w => w.path === 'ws/main/jobs').length)).toBe(0);   // looking saves nothing
  expect(errs).toEqual([]);
});

test('a long scan draws only the pages near the screen, and the rest as you scroll', async ({ page }) => {
  await open(page);
  await view(page, 'Long scan').click();
  await expect(page.locator('.lvpage')).toHaveCount(40);
  await expect.poll(() => drawn(page, 0)).toBe(true);
  expect(await page.locator('.lvpage canvas').count()).toBeLessThan(10);
  await page.evaluate(() => { const s = document.querySelector('#lvScroll'); s.scrollTop = s.scrollHeight; });
  await expect.poll(() => drawn(page, 39)).toBe(true);
  await expect.poll(() => drawn(page, 0)).toBe(false);
  expect(await page.locator('.lvpage canvas').count()).toBeLessThan(10);
  await page.evaluate(() => { document.querySelector('#lvScroll').scrollTop = 0; });
  await expect.poll(() => drawn(page, 0)).toBe(true);
  for (let i = 0; i < 4; i++) await page.locator('[data-lvz="1"]').click();
  await expect.poll(() => drawn(page, 0)).toBe(true);
  expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('.lvpage canvas')].map(c => c.width * c.height)))).toBeLessThanOrEqual(16e6);
});

test('a file that is not a real PDF says so, and can still be downloaded', async ({ page }) => {
  await open(page);
  await view(page, 'Broken.pdf').click();
  await expect(page.locator('.lverr')).toContainText('damaged or is not a real PDF');
  await expect(page.locator('[data-lvdl="pdf"]:visible')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lv')).toBeHidden();
});
