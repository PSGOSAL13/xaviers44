const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mine = () => { try { return JSON.parse(localStorage.getItem('xc-mine') || '{}'); } catch { return {}; } };
const saveMine = (m) => { try { localStorage.setItem('xc-mine', JSON.stringify(m)); } catch {} };
const counts = {};
const HINT = 'Tap the photo to show the circles · double-tap to zoom';
const IGI = '<svg class="igi" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.3" fill="#fff"/></svg>';
let placing = null, pending = null;
const EDIT = new URLSearchParams(location.search).has('edit');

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
  <div class="bar"><button class="primary find">✍️ Add your details</button><button class="ghost tg">Hide names</button><span class="status" style="color:var(--mute)"></span></div>
  <p class="swipe">${HINT}</p><div class="scroller"><div class="stage"><img alt="${esc(p.title)}"></div></div><div class="list"></div>`;
  const img = $('img', sec);
  img.onerror = () => { if (p.fallback && !img.src.endsWith(p.fallback)) img.src = p.fallback; };
  img.src = p.src;
  const stage = $('.stage', sec);
  let tip = null;
  const closeTip = () => { tip?.remove(); tip = null; stage.querySelectorAll('.pin.open').forEach((e) => e.classList.remove('open')); };

  function render(list, fresh) {
    const m = mine()[p.id] || {};
    closeTip();
    stage.querySelectorAll('.pin,.nm').forEach((e) => e.remove());
    list.sort((a, b) => a.at - b.at).forEach((pin) => {
      const b = document.createElement('button');
      b.className = 'pin' + (m[pin.id] ? ' mine' : '') + (pin.id === fresh ? ' new' : '');
      b.style.left = pin.x + '%'; b.style.top = pin.y + '%';
      b.textContent = initials(pin.name); b.title = pin.name;
      b.onclick = (e) => {
        e.stopPropagation(); closeTip(); b.classList.add('open');
        tip = document.createElement('div'); tip.className = 'tip';
        tip.style.left = Math.min(88, Math.max(12, pin.x)) + '%'; tip.style.top = pin.y + '%';
        tip.innerHTML = `<b>${esc(pin.name)}</b><br><a href="https://instagram.com/${encodeURIComponent(pin.insta)}" target="_blank" rel="noopener noreferrer"><span class="igbadge s">${IGI}</span>@${esc(pin.insta)}</a>${pin.note ? `<small>${esc(pin.note)}</small>` : ''}`;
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
      const n = document.createElement('span');
      n.className = 'nm' + (pin.x < 8 ? ' l' : pin.x > 92 ? ' r' : '');
      n.style.left = pin.x + '%'; n.style.top = pin.y + '%';
      n.textContent = pin.name.split(/\s+/)[0];
      stage.appendChild(n);
    });
    $('.list', sec).innerHTML = list.map((x) => `<a href="https://instagram.com/${encodeURIComponent(x.insta)}" target="_blank" rel="noopener noreferrer">${esc(x.name)}<span><i class="igbadge s">${IGI}</i> @${esc(x.insta)}</span></a>`).join('');
    $('.status', sec).textContent = list.length ? `${list.length} tagged` : 'Be the first to tag yourself!';
    counts[p.id] = list.length; updateTotal();
  }
  $('.tg', sec).onclick = (e) => { const h = stage.classList.toggle('nonames'); e.target.textContent = h ? 'Show names' : 'Hide names'; };
  const faces = p.faces || [];
  let taken = new Set();
  function drawBlocks() {
    stage.querySelectorAll('.block').forEach((e) => e.remove());
    faces.forEach((f) => {
      if (taken.has(f.id) && !EDIT) return;
      const b = document.createElement('button');
      b.className = 'block' + (taken.has(f.id) ? ' taken' : '');
      b.style.left = f.x + '%'; b.style.top = f.y + '%'; b.style.width = (p.faceR || 2.4) * 2 + '%';
      b.setAttribute('aria-label', 'Choose this face');
      b.onclick = (e) => {
        e.stopPropagation();
        if (EDIT) return;
        if (placing !== p.id || taken.has(f.id)) return;
        pending = { photo: p.id, faceId: f.id, reload: load };
        placing = null; stage.classList.remove('placing');
        $('#modal').hidden = false; $('#form [name=name]').focus();
      };
      if (EDIT) {
        b.title = 'Drag to move, double-click to delete';
        b.ondblclick = (e) => { e.stopPropagation(); faces.splice(faces.indexOf(f), 1); drawBlocks(); };
        b.onpointerdown = (e) => {
          e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId);
          const r = img.getBoundingClientRect();
          b.onpointermove = (m) => {
            f.x = +Math.min(100, Math.max(0, ((m.clientX - r.left) / r.width) * 100)).toFixed(2);
            f.y = +Math.min(100, Math.max(0, ((m.clientY - r.top) / r.height) * 100)).toFixed(2);
            b.style.left = f.x + '%'; b.style.top = f.y + '%';
          };
          b.onpointerup = () => { b.onpointermove = null; b.onpointerup = null; };
        };
      }
      stage.appendChild(b);
    });
  }
  async function load(fresh) { try { const l = await api(p.id); taken = new Set(l.map((x) => x.faceId)); render(l, fresh); drawBlocks(); } catch { $('.status', sec).textContent = 'Could not load tags'; } }

  $('.find', sec).onclick = () => { closeTip(); showCircles(true); };
  const scroller = $('.scroller', sec);
  const showCircles = (on) => {
    placing = on ? p.id : null;
    stage.classList.toggle('placing', on);
    if (on) toast(faces.length ? 'Tap the circle on your face' : 'Now tap your face in the photo');
  };
  let clickTimer = null;
  stage.addEventListener('click', (e) => {
    if (e.target.closest('.tip')) return;
    const r = img.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
    if (EDIT) { faces.push({ id: 'f' + Date.now().toString(36), x: +px.toFixed(2), y: +py.toFixed(2) }); drawBlocks(); return; }
    closeTip();
    if (!faces.length && placing === p.id) {
      pending = { photo: p.id, x: px, y: py, reload: load };
      showCircles(false);
      $('#modal').hidden = false; $('#form [name=name]').focus();
      return;
    }
    // single click: show / hide the circles (delayed so a double-click can zoom instead)
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => showCircles(placing !== p.id), 260);
  });
  stage.addEventListener('dblclick', (e) => {
    if (EDIT || e.target.closest('.pin,.block,.tip')) return;
    clearTimeout(clickTimer);
    const r = stage.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const z = scroller.classList.toggle('zoom');
    $('.swipe', sec).textContent = z ? 'Double-tap again to zoom out · drag to look around' : HINT;
    if (z) { scroller.scrollLeft = fx * stage.offsetWidth - scroller.clientWidth / 2; scroller.scrollTop = fy * stage.offsetHeight - scroller.clientHeight / 2; }
    else scroller.scrollLeft = scroller.scrollTop = 0;
  });
  if (EDIT) {
    $('.bar', sec).insertAdjacentHTML('beforeend', '<button class="primary save">💾 Save faces</button><label style="color:var(--mute)">Size <input type="range" class="sz" min="1.2" max="4" step="0.1" value="${p.faceR || 2.4}"></label><span style="color:var(--gold)">EDIT: click photo = add · drag = move · double-click = delete</span>');
    $('.sz', sec).oninput = (e) => { p.faceR = +e.target.value; drawBlocks(); };
    $('.save', sec).onclick = async () => {
      try {
        const r = await fetch('/api/save-faces', { method: 'POST', body: JSON.stringify({ id: p.id, faces, faceR: p.faceR || 2.4 }) });
        if (!r.ok) throw 0; toast('Saved ' + faces.length + ' faces to photos.json ✔');
      } catch { toast('Save failed (only works on the local dev server)'); }
    };
  }
  load();
  return sec;
}

const IG = /^(?!.*\.\.)(?!\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/;
const normIg = (v) => v.trim().replace(/^https?:\/\//i, '').replace(/^(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
const igInput = $('#form [name=insta]'), imsg = $('#imsg');
function checkIg() {
  const v = normIg(igInput.value);
  if (!v) { imsg.innerHTML = ''; return false; }
  if (!IG.test(v)) {
    imsg.innerHTML = '❌ Use only letters, numbers, . and _ (max 30, no “..”, cannot start or end with “.”)';
    imsg.style.color = '#ff8a7a'; return false;
  }
  imsg.style.color = '#6fe0a8';
  imsg.innerHTML = `<span class="chip"><span class="igbadge">${IGI}</span><b>@${esc(v)}</b></span> ✅ valid format · <a href="https://instagram.com/${encodeURIComponent(v)}" target="_blank" rel="noopener noreferrer" style="color:var(--gold)">open profile to confirm ↗</a>`;
  return true;
}
igInput.addEventListener('input', checkIg);
igInput.addEventListener('blur', () => { const v = normIg(igInput.value); if (v) igInput.value = '@' + v; });

$('#cancel').onclick = () => { $('#modal').hidden = true; pending = null; };
$('#form').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target), err = $('#err'); err.textContent = '';
  if (!checkIg()) { err.textContent = 'Please fix your Instagram username'; return; }
  try {
    const res = await api(pending.photo, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: f.get('name'), insta: normIg(f.get('insta')), note: f.get('note'), faceId: pending.faceId, x: pending.x, y: pending.y }),
    });
    const all = mine(); (all[pending.photo] ||= {})[res.id] = res.token; saveMine(all);
    $('#modal').hidden = true; e.target.reset(); imsg.innerHTML = ''; toast("You're on the wall! 🎉");
    const r = pending; pending = null; r.reload(res.id);
  } catch (er) { err.textContent = er.message; }
};

fetch('photos.json').then((r) => r.json()).then((ps) => ps.forEach((p) => $('#timeline').appendChild(build(p))));
