// Tiny static server for the tests. "/" and "/index.html" are the real page (signed-out login screen).
// "/local.html" is the same page with the cloud config switched off (it loads js/cloud.local.js, made on the fly), so the app opens in local mode with no data
// and we can click around without a Firebase sign-in.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  let body;
  if (u === '/local.html') body = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('js/cloud.js?', 'js/cloud.local.js?');
  else if (u === '/js/cloud.local.js') body = fs.readFileSync(path.join(root, 'js/cloud.js'), 'utf8').replace(/^const CLOUD_CONFIG = \{.*$/m, 'const CLOUD_CONFIG = null;');
  else { const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; return s.end(); } body = fs.readFileSync(f); }
  s.setHeader('content-type', types[path.extname(u)] || 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); s.end(body);
}).listen(4173, () => console.log('serving on 4173'));
