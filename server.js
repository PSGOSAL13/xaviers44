// Self-hosted server (Raspberry Pi / any machine): serves /public and /api/pins.
// Env: PORT (3000), HOST (0.0.0.0; use 127.0.0.1 behind a tunnel), DATA_FILE, ADMIN_KEY,
//      ENABLE_EDIT=1 (allow saving face circles; localhost-only, never via a proxy)
const http = require('http'), fs = require('fs'), path = require('path');
const pins = require('./api/pins');

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUB = path.join(__dirname, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const MAX_BODY = 20 * 1024;

function readBody(req, res, cb) {
  let raw = '', over = false;
  req.on('data', (c) => { raw += c; if (raw.length > MAX_BODY && !over) { over = true; res.statusCode = 413; res.end('Too large'); req.destroy(); } });
  req.on('end', () => { if (!over) cb(raw); });
}

http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  let u;
  try { u = new URL(req.url, 'http://localhost'); } catch { res.statusCode = 400; return res.end('Bad request'); }

  if (u.pathname === '/api/pins') {
    return readBody(req, res, (raw) => {
      req.body = raw; req.query = Object.fromEntries(u.searchParams);
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      pins(req, res);
    });
  }

  if (u.pathname === '/api/save-faces' && req.method === 'POST') {
    const viaProxy = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'];
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    if (process.env.ENABLE_EDIT !== '1' || !local || viaProxy) { res.statusCode = 404; return res.end('Not found'); }
    return readBody(req, res, (raw) => {
      try {
        const { id, faces, faceR } = JSON.parse(raw);
        const file = path.join(PUB, 'photos.json');
        const all = JSON.parse(fs.readFileSync(file, 'utf8'));
        const p = all.find((x) => x.id === id);
        if (!p || !Array.isArray(faces)) throw new Error('bad');
        p.faces = faces.map((f, i) => ({ id: String(f.id || 'f' + (i + 1)), x: +f.x, y: +f.y }));
        p.faceR = +faceR || 2.4;
        fs.writeFileSync(file, JSON.stringify(all, null, 1));
        res.end('ok');
      } catch { res.statusCode = 400; res.end('bad'); }
    });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end('Method not allowed'); }
  let rel;
  try { rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname); } catch { res.statusCode = 400; return res.end('Bad request'); }
  const f = path.join(PUB, path.normalize(rel));
  if (!f.startsWith(PUB + path.sep) || path.basename(f).startsWith('.')) { res.statusCode = 404; return res.end('Not found'); }
  fs.readFile(f, (e, d) => {
    if (e) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', types[path.extname(f).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', /\.(jpg|png|svg)$/.test(f) ? 'public, max-age=86400' : 'no-cache');
    res.end(d);
  });
}).listen(PORT, HOST, () => console.log(`Xavier Connect on http://${HOST}:${PORT}`));
