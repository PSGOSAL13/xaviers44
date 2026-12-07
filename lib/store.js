// Tiny storage layer: Upstash/Vercel Redis over REST (no dependencies).
// Falls back to a local JSON file when no Redis env vars are set (local dev only).
const fs = require('fs');
const path = require('path');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const FILE = path.join(__dirname, '..', '.data.json');

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

function readFile() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; }
}

const key = (photo) => `pins:${photo}`;

async function list(photo) {
  if (URL_ && TOKEN) {
    const flat = (await redis(['HGETALL', key(photo)])) || [];
    const out = [];
    for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i]));
    return out;
  }
  return Object.values(readFile()[photo] || {});
}

async function get(photo, id) {
  if (URL_ && TOKEN) {
    const v = await redis(['HGET', key(photo), id]);
    return v ? JSON.parse(v) : null;
  }
  return (readFile()[photo] || {})[id] || null;
}

async function put(photo, pin) {
  if (URL_ && TOKEN) return redis(['HSET', key(photo), pin.id, JSON.stringify(pin)]);
  const db = readFile();
  (db[photo] ||= {})[pin.id] = pin;
  fs.writeFileSync(FILE, JSON.stringify(db));
}

async function del(photo, id) {
  if (URL_ && TOKEN) return redis(['HDEL', key(photo), id]);
  const db = readFile();
  if (db[photo]) delete db[photo][id];
  fs.writeFileSync(FILE, JSON.stringify(db));
}

// crude per-IP rate limit (Redis only; skipped locally)
async function hit(bucket, limit, seconds) {
  if (!(URL_ && TOKEN)) return true;
  const k = `rl:${bucket}`;
  const n = await redis(['INCR', k]);
  if (n === 1) await redis(['EXPIRE', k, String(seconds)]);
  return n <= limit;
}

module.exports = { list, get, put, del, hit };
