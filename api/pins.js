const crypto = require('crypto');
const store = require('../lib/store');
const photos = require('../public/photos.json');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const clean = (s, n) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n);
const num = (v) => Math.min(100, Math.max(0, Number(v)));
const publicPin = ({ tokenHash, ...p }) => p;

function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    const photo = clean(q.photo, 40);
    const meta = photos.find((p) => p.id === photo);
    if (!meta) return res.status(400).json({ error: 'Unknown photo' });

    if (req.method === 'GET') {
      return res.status(200).json((await store.list(photo)).map(publicPin));
    }

    if (req.method === 'POST') {
      const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();
      if (!(await store.hit(`post:${ip}`, 8, 3600))) return res.status(429).json({ error: 'Too many submissions, try later.' });
      const b = body(req);
      const name = clean(b.name, 60);
      const insta = clean(b.insta, 40).replace(/^@/, '').replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, '');
      if (!name) return res.status(400).json({ error: 'Name is required' });
      if (!/^(?!.*\.\.)(?!\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/.test(insta)) return res.status(400).json({ error: 'Enter a valid Instagram username' });
      let x, y, faceId = '';
      if (meta.faces && meta.faces.length) {
        const face = meta.faces.find((f) => f.id === b.faceId);
        if (!face) return res.status(400).json({ error: 'Pick one of the face blocks on the photo' });
        if ((await store.list(photo)).some((p) => p.faceId === face.id)) return res.status(409).json({ error: 'Someone already claimed that face. Pick another.' });
        faceId = face.id; x = face.x; y = face.y;
      } else {
        if (![b.x, b.y].every((v) => Number.isFinite(Number(v)))) return res.status(400).json({ error: 'Tap your face on the photo' });
        x = num(b.x); y = num(b.y);
      }
      const token = crypto.randomBytes(16).toString('hex');
      const pin = {
        id: crypto.randomBytes(6).toString('hex'),
        name, insta,
        note: clean(b.note, 120),
        faceId, x, y,
        at: Date.now(),
        tokenHash: sha(token),
      };
      await store.put(photo, pin);
      return res.status(201).json({ ...publicPin(pin), token });
    }

    if (req.method === 'DELETE') {
      const id = clean(q.id, 20);
      const pin = await store.get(photo, id);
      if (!pin) return res.status(404).json({ error: 'Not found' });
      const token = req.headers['x-token'] || '';
      const admin = process.env.ADMIN_KEY && req.headers['x-admin-key'] === process.env.ADMIN_KEY;
      if (!admin && sha(String(token)) !== pin.tokenHash) return res.status(403).json({ error: 'Not allowed' });
      await store.del(photo, id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};
