const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mine = () => { try { return JSON.parse(localStorage.getItem('xc-mine') || '{}'); } catch { return {}; } };
const saveMine = (m) => { try { localStorage.setItem('xc-mine', JSON.stringify(m)); } catch {} };
const counts = {};
let placing = null, pending = null;

function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; setTimeout(() => (el.hidden = true), 2500); }
function updateTotal() { $('#total').textContent = Object.values(counts).reduce((a, b) => a + b, 0); }
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

async function api(photo, opts = {}, extra = '') {
  const r = await fetch(`/api/pins?photo=${encodeURIComponent(photo)}${extra}`, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

function build(p) {
  const sec = document.createElement('section');
  sec.className = 'chapter';
  sec.innerHTML = `<div class="year">${esc(p.year)}</div><h2>${esc(p.title)}</h2><p class="cap">${esc(p.caption)}</p>
  <div class="bar"><button class="primary find">📍 Find me</button><span class="status" style="color:var(--mute)"></span></div>
  <div class="stage"><img alt="${esc(p.title)}"></div><div class="list"></div>`;
  const img = $('img', sec);
  img.onerror = () => { if (p.fallback && !img.src.endsWith(p.fallback)) img.src = p.fallback; };
  img.src = p.src;
  const stage = $('.stage', sec);
  let tip = null;
  const closeTip = () => { tip?.remove(); tip = null; stage.querySelectorAll('.pin.open').forEach((e) => e.classList.remove('open')); };

  function render(list, fresh) {
    const m = mine()[p.id] || {};
    closeTip();
    stage.querySelectorAll('.pin').forEach((e) => e.remove());
    list.sort((a, b) => a.at - b.at).forEach((pin) => {
      const b = document.createElement('button');
      b.className = 'pin' + (m[pin.id] ? ' mine' : '') + (pin.id === fresh ? ' new' : '');
      b.style.left = pin.x + '%'; b.style.top = pin.y + '%';
      b.textContent = initials(pin.name); b.title = pin.name;
      b.onclick = (e) => {
        e.stopPropagation(); closeTip(); b.classList.add('open');
        tip = document.createElement('div'); tip.className = 'tip';
        tip.style.left = Math.min(88, Math.max(12, pin.x)) + '%'; tip.style.top = pin.y + '%';
        tip.innerHTML = `<b>${esc(pin.name)}</b><br><a href="https://instagram.com/${encodeURIComponent(pin.insta)}" target="_blank" rel="noopener noreferrer">@${esc(pin.insta)}</a>${pin.note ? `<small>${esc(pin.note)}</small>` : ''}`;
        if (m[pin.id]) {
          const d = document.createElement('button'); d.className = 'del'; d.textContent = 'Remove me';
          d.onclick = async () => {
            try {
              await api(p.id, { method: 'DELETE', headers: { 'x-token': m[pin.id] } }, `&id=${pin.id}`);
              const all = mine(); delete all[p.id][pin.id]; saveMine(all); load();
            } catch (er) { toast(er.message); }
          };
          tip.appendChild(d);
        }
        stage.appendChild(tip);
      };
      stage.appendChild(b);
    });
    $('.list', sec).innerHTML = list.map((x) => `<a href="https://instagram.com/${encodeURIComponent(x.insta)}" target="_blank" rel="noopener noreferrer">${esc(x.name)}<span>@${esc(x.insta)}</span></a>`).join('');
    $('.status', sec).textContent = list.length ? `${list.length} tagged` : 'Be the first to tag yourself!';
    counts[p.id] = list.length; updateTotal();
  }
  async function load(fresh) { try { render(await api(p.id), fresh); } catch { $('.status', sec).textContent = 'Could not load tags'; } }

  $('.find', sec).onclick = () => { closeTip(); placing = p.id; stage.classList.add('placing'); toast('Now tap your face in the photo'); };
  stage.addEventListener('click', (e) => {
    if (placing !== p.id) return closeTip();
    const r = img.getBoundingClientRect();
    pending = { photo: p.id, x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, reload: load };
    placing = null; stage.classList.remove('placing');
    $('#modal').hidden = false; $('#form [name=name]').focus();
  });
  load();
  return sec;
}

$('#cancel').onclick = () => { $('#modal').hidden = true; pending = null; };
$('#form').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target), err = $('#err'); err.textContent = '';
  try {
    const res = await api(pending.photo, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: f.get('name'), insta: f.get('insta'), note: f.get('note'), x: pending.x, y: pending.y }),
    });
    const all = mine(); (all[pending.photo] ||= {})[res.id] = res.token; saveMine(all);
    $('#modal').hidden = true; e.target.reset(); toast("You're on the wall! 🎉");
    const r = pending; pending = null; r.reload(res.id);
  } catch (er) { err.textContent = er.message; }
};

fetch('photos.json').then((r) => r.json()).then((ps) => ps.forEach((p) => $('#timeline').appendChild(build(p))));
