// Runs Code.gs with stand-ins for Google's services. This checks the script's own logic, not Google.
const fs = require('fs'), vm = require('vm');
let nextId = 1; const byId = {};
function mkFolder(name, parent){ const f = { id: 'F' + nextId++, name, kids: [], files: [], trashed: false,
  getId(){ return this.id; }, getName(){ return this.name; }, getUrl(){ return 'https://drive.example/' + this.id; }, isTrashed(){ return this.trashed; },
  getFolders(){ const a = this.kids.slice(); let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; },
  getFoldersByName(n){ const a = this.kids.filter(k => k.name === n); let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; },
  createFolder(n){ const k = mkFolder(n, this); this.kids.push(k); return k; },
  createFile(blob){ const x = { id: 'P' + nextId++, name: blob.name, size: blob.bytes.length, getId(){ return this.id; }, getUrl(){ return 'https://drive.example/' + this.id; }, setDescription(d){ this.d = d; } }; this.files.push(x); return x; } };
  byId[f.id] = f; return f; }
const root = mkFolder('Action Jobs'); root.id = 'ROOT'; byId.ROOT = root;
const existing = root.createFolder('SV26-0999 - Made Up Pump House');
const props = {}; const web = { office: 'good-token', links: { 'abcdef0123456789abcd': { open: true, jobId: 'job-9', name: 'LINK JOB', sv: '' }, 'ffffffffffffffffffff': { open: false, jobId: 'job-8', name: 'OFF', sv: '' } } };
const ctx = { JSON, String, Date, Math, console,
  DriveApp: { getFolderById(id){ if (!byId[id]) throw new Error('no folder'); return byId[id]; } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
  Session: { getScriptTimeZone: () => 'America/New_York' },
  Utilities: { base64Decode: s => Array.from(Buffer.from(s, 'base64')).map(b => b > 127 ? b - 256 : b), formatDate: (d, tz, f) => f.length > 10 ? '2026-12-24 143000' : '2026-12-24', newBlob: (bytes, type, name) => ({ bytes, type, name }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType(){ return this; } }) },
  UrlFetchApp: { fetch(url, o){ o = o || {};
    if (/meta\/settings/.test(url)) return { getResponseCode: () => (o.headers && o.headers.Authorization === 'Bearer ' + web.office ? 200 : 403) };
    const L = web.links[url.split('walklinks/')[1]]; if (!L || !L.open) return { getResponseCode: () => 403 };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ fields: { jobId: { stringValue: L.jobId }, name: { stringValue: L.name }, sv: { stringValue: L.sv } } }) }; } } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8').replace("'PASTE_THE_ACTION_JOBS_FOLDER_ID_HERE'", "'ROOT'"), ctx);
const post = o => JSON.parse(vm.runInContext('doPost', ctx)({ postData: { contents: JSON.stringify(o) } }).t);
const jpeg = n => Buffer.concat([Buffer.from([0xFF, 0xD8]), Buffer.alloc(n)]).toString('base64');
let fail = 0; const t = (name, ok, extra) => { console.log((ok ? 'pass' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : '')); if (!ok) fail++; };
let r = post({ do: 'folder', idToken: 'good-token', jobId: 'job-1', name: 'Test Shop Restroom', sv: '' });
t('office makes a new job folder', r.ok && r.made && r.name === 'Test Shop Restroom');
const first = r.id; r = post({ do: 'folder', idToken: 'good-token', jobId: 'job-1', name: 'Test Shop Restroom renamed', sv: '' });
t('asking again uses the same folder', r.ok && !r.made && r.id === first && root.kids.length === 2);
r = post({ do: 'folder', idToken: 'good-token', jobId: 'job-2', name: 'Other words', sv: 'SV26-0999' });
t('a folder that starts with the SV number is found, not doubled', r.ok && !r.made && r.id === existing.id && root.kids.length === 2);
r = post({ do: 'folder', idToken: 'good-token', jobId: 'job-3', name: 'New One', sv: 'SV26-2000' });
t('a new job with an SV number is named "SV - name"', r.ok && r.made && r.name === 'SV26-2000 - New One');
t('wrong sign-in is refused', post({ do: 'folder', idToken: 'bad', jobId: 'job-4', name: 'X' }).ok === false && root.kids.length === 3);
t('no sign-in and no link is refused', post({ do: 'photo', data: jpeg(1000) }).ok === false);
r = post({ do: 'photo', t: 'abcdef0123456789abcd', jobId: 'job-1', name: 'TRY TO REDIRECT', label: 'Existing water pipe: what size?', by: 'Sam', data: jpeg(300000) });
const linkFolder = root.kids.find(k => k.name === 'LINK JOB');
t('a link that is on saves the photo to its own job only', r.ok && !!linkFolder && linkFolder.kids[0].name === 'Walkthrough photos' && linkFolder.kids[0].files.length === 1 && byId[first].kids.length === 0, linkFolder && linkFolder.kids[0].files[0].name);
t('a link that is off is refused', post({ do: 'photo', t: 'ffffffffffffffffffff', data: jpeg(1000) }).ok === false && !root.kids.find(k => k.name === 'OFF'));
t('a made-up link code is refused', post({ do: 'photo', t: 'zz', data: jpeg(1000) }).ok === false);
t('a file that is not a JPEG is refused', post({ do: 'photo', t: 'abcdef0123456789abcd', data: Buffer.from('hello there').toString('base64') }).ok === false);
t('a photo that is too big is refused', post({ do: 'photo', t: 'abcdef0123456789abcd', data: jpeg(1600000) }).ok === false);
props['count:job-9'] = '400';
t('the per-job limit stops more photos', post({ do: 'photo', t: 'abcdef0123456789abcd', data: jpeg(1000) }).ok === false && linkFolder.kids[0].files.length === 1);
props['count:job-9'] = '1'; props['day:2026-12-24'] = '1500';
t('the daily limit stops more photos', post({ do: 'photo', t: 'abcdef0123456789abcd', data: jpeg(1000) }).ok === false);
t('nonsense is answered, not crashed', post({ do: 'delete everything' }).ok === false);
console.log(fail ? fail + ' FAILED' : 'all passed');
