/* Action Project PRO: job folders and walkthrough photos in Google Drive.
   Runs as the Google account that owns the "Action Jobs" folder. It can only do two things:
   1. find or make one job's folder inside "Action Jobs"
   2. save one shrunk photo into that job's "Walkthrough photos" folder
   It does not open, share or delete any file, and it holds no password. The only thing it looks at is the names of the
   folders inside "Action Jobs", so that a job that already has a folder does not get a second one. */

const ACTION_JOBS_FOLDER_ID = 'PASTE_THE_ACTION_JOBS_FOLDER_ID_HERE';
const FIREBASE_PROJECT = 'action-project-pro-d38d9';
const MAX_PHOTO_BYTES = 1500000;      // a shrunk photo is about 0.3 MB
const MAX_PHOTOS_PER_JOB = 400;
const MAX_PHOTOS_PER_DAY = 1500;      // across all jobs
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT + '/databases/(default)/documents/';

function doPost(e) {
  try {
    const r = JSON.parse(e.postData.contents);
    if (r.do === 'folder') return reply(jobFolder(r));
    if (r.do === 'photo') return reply(savePhoto(r));
    return reply({ ok: false, why: 'Unknown request' });
  } catch (err) {
    return reply({ ok: false, why: String(err && err.message || err) });
  }
}
function doGet() { return reply({ ok: true, what: 'Action Project PRO photo script is running' }); }
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Who is asking? Either someone signed in to the app (the office), or a walkthrough link that is switched on. */
function officeSignedIn(idToken) {
  if (!idToken) return false;
  const res = UrlFetchApp.fetch(FIRESTORE + 'ws/main/meta/settings?mask.fieldPaths=by',
    { headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  return res.getResponseCode() === 200;           // the app's own rules only let office logins read this
}
function jobOfLink(code) {
  if (!/^[a-f0-9]{16,64}$/.test(String(code || ''))) return null;
  const res = UrlFetchApp.fetch(FIRESTORE + 'walklinks/' + code, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null; // no such link, or the office switched it off
  const f = JSON.parse(res.getContentText()).fields || {};
  const s = k => (f[k] && f[k].stringValue) || '';
  if (s('fJobId')) return { jobId: s('fJobId'), name: s('fName'), sv: s('fSv') };   // a change order: its main job's folder
  return s('jobId') ? { jobId: s('jobId'), name: s('name'), sv: s('sv') } : null;
}
function whichJob(r) {
  if (r.t) return jobOfLink(r.t);                 // the job comes from the link itself, never from the sender
  if (officeSignedIn(r.idToken) && r.jobId) return { jobId: String(r.jobId), name: String(r.name || ''), sv: String(r.sv || '') };
  return null;
}

/* 1. One folder per job. A folder that is already there is used, so there is never a second one. */
function clean(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }
function folderOf(job) {
  const props = PropertiesService.getScriptProperties(), key = 'job:' + job.jobId;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const known = props.getProperty(key);
    if (known) { try { const f = DriveApp.getFolderById(known); if (!f.isTrashed()) return { folder: f, made: false }; } catch (_) {} }
    const parent = DriveApp.getFolderById(ACTION_JOBS_FOLDER_ID), sv = clean(job.sv), name = clean(job.name) || 'Job';
    let found = null;
    const all = parent.getFolders();
    while (all.hasNext() && !found) {
      const f = all.next(), n = f.getName().toLowerCase();
      if (sv ? (n === sv.toLowerCase() || n.indexOf(sv.toLowerCase() + ' ') === 0) : n === name.toLowerCase()) found = f;
    }
    const folder = found || parent.createFolder(sv ? sv + ' - ' + name : name);
    props.setProperty(key, folder.getId());
    return { folder: folder, made: !found };
  } finally { lock.releaseLock(); }
}
function jobFolder(r) {
  const job = whichJob(r); if (!job) return { ok: false, why: 'Not allowed' };
  const x = folderOf(job);
  return { ok: true, made: x.made, id: x.folder.getId(), url: x.folder.getUrl(), name: x.folder.getName() };
}

/* 2. One shrunk photo into the job's "Walkthrough photos" folder. */
function savePhoto(r) {
  const job = whichJob(r); if (!job) return { ok: false, why: 'This link is switched off, or you are not signed in' };
  const b64 = String(r.data || '');
  if (!b64 || b64.length > MAX_PHOTO_BYTES * 1.4) return { ok: false, why: 'Photo is missing or too big' };
  const bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAX_PHOTO_BYTES || (bytes[0] & 255) !== 0xFF || (bytes[1] & 255) !== 0xD8) return { ok: false, why: 'Only shrunk JPEG photos are taken' };
  const props = PropertiesService.getScriptProperties(), tz = Session.getScriptTimeZone();
  const dayKey = 'day:' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), jobKey = 'count:' + job.jobId;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const day = +props.getProperty(dayKey) || 0, n = +props.getProperty(jobKey) || 0;
    if (day >= MAX_PHOTOS_PER_DAY || n >= MAX_PHOTOS_PER_JOB) return { ok: false, why: 'Photo limit reached. Tell the office.' };
    props.setProperty(dayKey, String(day + 1)); props.setProperty(jobKey, String(n + 1));
  } finally { lock.releaseLock(); }
  const top = folderOf(job).folder, it = top.getFoldersByName('Walkthrough photos');
  const dir = it.hasNext() ? it.next() : top.createFolder('Walkthrough photos');
  const stamp = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HHmmss');
  const file = dir.createFile(Utilities.newBlob(bytes, 'image/jpeg', (clean(r.label).slice(0, 60) || 'Photo') + ' ' + stamp + '.jpg'));
  if (r.by) file.setDescription('Taken by ' + clean(r.by).slice(0, 80));
  return { ok: true, id: file.getId(), url: file.getUrl(), folder: top.getUrl() };
}
