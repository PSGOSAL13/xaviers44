// Local preview: serves /public and /api/pins (file-backed). Run: npm run dev
const http = require('http'), fs = require('fs'), path = require('path');
const pins = require('./api/pins');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/api/pins') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      req.body = raw; req.query = Object.fromEntries(u.searchParams);
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      pins(req, res);
    });
    return;
  }
  const f = path.join(__dirname, 'public', path.normalize(u.pathname === '/' ? 'index.html' : u.pathname).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(f, (e, d) => {
    if (e) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
    res.end(d);
  });
}).listen(3000, () => console.log('http://localhost:3000'));
