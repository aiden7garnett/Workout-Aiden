// Workout tracker. Everything is saved on this phone (localStorage), so it works offline.
{
const PLAN = window.PLAN, DAILY = window.DAILY;

// flatten exercises with stable keys
const EX = {};
for (const s of PLAN) {
  let n = 0;
  for (const b of s.blocks) for (const it of b[1]) { n++; const k = s.id + '-' + n; it.key = k; EX[k] = {name: it[1], sid: s.id, kind: it[4] || 'l'}; }
}
const S = id => PLAN.find(s => s.id === id);

const $ = id => document.getElementById(id);
const app = $('app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtD = s => parseD(s).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };

// ---------- storage (on this phone) ----------
let logs = new Map(), mob = new Map();
function load() {
  try {
    for (const l of JSON.parse(localStorage.getItem('wk-logs') || '[]')) logs.set(l.id, l);
    for (const m of JSON.parse(localStorage.getItem('wk-mob') || '[]')) mob.set(m.date, m);
  } catch (e) { setStatus('Could not read saved data', true); }
}
let saveT = 0;
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      localStorage.setItem('wk-logs', JSON.stringify([...logs.values()]));
      localStorage.setItem('wk-mob', JSON.stringify([...mob.values()]));
      setStatus('Saved on this phone');
    } catch (e) { setStatus('Not saved: phone storage full?', true); }
  }, 250);
}
function setStatus(t, warn) { const p = $('status'); p.textContent = t; p.classList.toggle('warn', !!warn); }
// ask the phone not to clear our data
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

// ---------- helpers ----------
const doneSets = l => Object.values(l.sets || {}).reduce((a, arr) => a + arr.filter(s => s && (s.d || s.w)).length, 0);
const realLogs = () => [...logs.values()].filter(l => doneSets(l) > 0 || l.finished).sort((a, b) => (b.date + b.started) > (a.date + a.started) ? 1 : -1);
function nextUp() {
  const last = realLogs().find(l => ['s1', 's2', 's3'].includes(l.sid));
  if (!last) return 's1';
  return {s1: 's2', s2: 's3', s3: 's1'}[last.sid];
}
function lastFor(key, excludeId) {
  for (const l of realLogs()) {
    if (l.id === excludeId) continue;
    const arr = (l.sets || {})[key]; if (!arr) continue;
    const w = arr.filter(s => s && s.w);
    if (w.length) { const top = w.reduce((a, b) => parseFloat(b.w) > parseFloat(a.w) ? b : a); return esc(top.w) + ' lbs' + (top.r ? ' × ' + esc(top.r) : '') + ' · ' + fmtD(l.date); }
    const d = arr.filter(s => s && s.d).length; if (d) return d + ' sets · ' + fmtD(l.date);
  }
  return '';
}
const mobDone = d => { const m = mob.get(d); return m ? DAILY.filter(x => m.done && m.done[x[0]]).length : 0; };
function mobStreak() { let n = 0, i = mobDone(today()) === DAILY.length ? 0 : 1; while (mobDone(daysAgo(i)) === DAILY.length) { n++; i++; } return n; }

// ---------- views ----------
let view = 'home', active = null, restT = 0, restI = 0;

function home() {
  const nu = S(nextUp()), t = today();
  const trained = new Set(realLogs().map(l => l.date));
  const wk = [];
  for (let i = 6; i >= 0; i--) { const d = daysAgo(i); wk.push(`<div>${parseD(d).toLocaleDateString(undefined, {weekday: 'narrow'})}<i class="${trained.has(d) ? 'on' : ''} ${d === t ? 'today' : ''}">${parseD(d).getDate()}</i></div>`); }
  const items = nu.blocks.flatMap(b => b[1]);
  const last = id => { const l = realLogs().find(x => x.sid === id); return l ? 'Last done ' + fmtD(l.date) : 'Not done yet'; };
  const md = mobDone(t);
  return `<p class="date">${new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'})}</p>
  <section class="hero"><small>Up next</small><h1>${nu.name}</h1><p>${nu.focus}</p>
   <ol>${items.map(it => `<li><span>${it[0]}</span>${esc(it[1])}<em>${it[2]} × ${esc(it[3])}</em></li>`).join('')}</ol>
   <a class="go" href="#${nu.id}">Start ${nu.name}</a></section>
  <div class="week">${wk.join('')}</div>
  <a class="mini" href="#daily"><b>Daily mobility</b><div class="bar"><i style="width:${md / DAILY.length * 100}%"></i></div><span>${md}/${DAILY.length}</span></a>
  <h2 class="sec">All sessions</h2>
  <div class="list">${PLAN.map(s => `<a class="card" href="#${s.id}"><span class="ic">${s.id === 'runs' ? 'R' : s.id.slice(1)}</span><div><h3>${s.name}</h3><p>${s.focus}<br>${last(s.id)}</p></div><span class="ar">›</span></a>`).join('')}</div>`;
}

function getActive(sid) {
  const t = today();
  const open = [...logs.values()].filter(l => l.sid === sid && l.date === t && !l.finished).sort((a, b) => b.started - a.started)[0];
  return open || {id: 'l' + Date.now().toString(36), sid, date: t, started: Date.now(), finished: false, sets: {}, note: ''};
}

function session(sid) {
  const s = S(sid); active = getActive(sid);
  const blocks = s.blocks.map(([t, items]) => `<section class="blk"><h2>${t.length === 1 ? 'Block ' + t : esc(t)}</h2>${items.map(it => {
    const k = it.key, arr = active.sets[k] || [], kind = it[4] || 'l', lt = lastFor(k, active.id);
    let rows = '';
    for (let i = 0; i < it[2]; i++) {
      const v = arr[i] || {};
      rows += kind === 'c'
        ? `<div class="crow" data-k="${k}" data-i="${i}"><span>Set ${i + 1}<small>${esc(it[3])}</small></span><button class="ck" aria-pressed="${!!v.d}" aria-label="Set ${i + 1} done">✓</button></div>`
        : `<div class="row${v.d ? ' done' : ''}" data-k="${k}" data-i="${i}"><span class="n">${i + 1}</span><input inputmode="decimal" data-f="w" placeholder="lbs" aria-label="${esc(it[1])} set ${i + 1} weight" value="${esc(v.w)}"><span class="x">×</span><input data-f="r" placeholder="${esc(it[3])}" aria-label="${esc(it[1])} set ${i + 1} reps" value="${esc(v.r)}"><button class="ck" aria-pressed="${!!v.d}" aria-label="Set ${i + 1} done">✓</button></div>`;
    }
    return `<article class="ex"><div class="exh"><span class="lb">${esc(it[0])}</span><div><h3>${esc(it[1])}</h3>${it[6] ? `<p class="cn">${esc(it[6])}</p>` : ''}<p>${it[2]} × ${esc(it[3])}${it[5] ? ' · ' + esc(it[5]) : ''}${lt ? `<br>Last: <b>${lt}</b>` : ''}</p></div></div>${rows}</article>`;
  }).join('')}</section>`).join('');
  return `<header class="sh"><a class="back" href="#home">‹ Workouts</a><h1>${s.name}</h1><p>${s.focus} · ${fmtD(active.date)}</p></header>
  ${blocks}
  <section class="blk"><h2>Notes</h2><textarea class="note" id="note" placeholder="How did it feel? Knees, energy, PRs…">${esc(active.note)}</textarea></section>
  <button class="fin" id="finish">Finish workout</button>
  ${logs.has(active.id) ? '<button class="sub" id="discard">Discard this workout</button>' : ''}`;
}

function daily() {
  const t = today(), m = mob.get(t) || {done: {}}, n = mobDone(t), st = mobStreak();
  const cells = [];
  for (let i = 13; i >= 0; i--) { const d = daysAgo(i), c = mobDone(d); cells.push(`<i class="${c === DAILY.length ? 'full' : c ? 'part' : ''}" title="${fmtD(d)}">${parseD(d).getDate()}</i>`); }
  return `<p class="date">Every single day</p>
  <section class="ring"><b>${n}/${DAILY.length}</b><p>${n === DAILY.length ? 'All done today.' : 'Done today'}<br>${st ? st + '-day streak' : 'Finish all 6 to start a streak'}</p></section>
  <div class="mob">${DAILY.map(([name, url, notes]) => `<div class="mitem"><div class="mrow"><span>${esc(name)}</span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">Watch</a>` : ''}<button class="ck" data-m="${esc(name)}" aria-pressed="${!!(m.done && m.done[name])}" aria-label="${esc(name)} done">✓</button></div>${notes && notes.length ? `<ul>${notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</div>
  <h2 class="sec">Last 2 weeks</h2><div class="grid14">${cells.join('')}</div>`;
}

let progKey = '';
function history() {
  const L = realLogs(), mo = today().slice(0, 7);
  const month = L.filter(l => l.date.startsWith(mo)).length, sets = L.reduce((a, l) => a + doneSets(l), 0);
  const keys = Object.keys(EX).filter(k => EX[k].kind === 'l' && L.some(l => (l.sets[k] || []).some(s => s && parseFloat(s.w))));
  if (!keys.includes(progKey)) progKey = keys[0] || '';
  let prog = '<p class="empty">Log a weight on any lift and its progress shows here.</p>';
  if (progKey) {
    const pts = L.map(l => ({d: l.date, w: Math.max(...(l.sets[progKey] || []).map(s => parseFloat(s && s.w) || 0))})).filter(p => p.w > 0).slice(0, 10).reverse();
    const max = Math.max(...pts.map(p => p.w));
    prog = `<select id="pk" aria-label="Lift">${keys.map(k => `<option value="${k}"${k === progKey ? ' selected' : ''}>${esc(EX[k].name)} (${S(EX[k].sid).name})</option>`).join('')}</select>
    <div class="prog">${pts.map(p => `<div class="prow"><span>${fmtD(p.d)}</span><i style="width:${Math.max(6, p.w / max * 100)}%"></i><b>${p.w} lbs</b></div>`).join('')}</div>`;
  }
  const list = L.length ? L.map(l => {
    const lines = Object.entries(l.sets || {}).map(([k, arr]) => {
      const e = EX[k]; if (!e) return '';
      const sd = arr.filter(s => s && (s.d || s.w)); if (!sd.length) return '';
      const txt = e.kind === 'c' ? sd.length + ' sets' : sd.map(s => s.w ? esc(s.w) + (s.r ? '×' + esc(s.r) : '') : '✓').join(', ');
      return `<div><span>${esc(e.name)}</span><em>${txt}</em></div>`;
    }).join('');
    return `<details class="lg"><summary><b>${S(l.sid) ? S(l.sid).name : 'Workout'}</b><span>${fmtD(l.date)}<br>${doneSets(l)} sets${l.finished ? '' : ' · in progress'}</span></summary><div class="lgb">${lines}${l.note ? `<div><span>Notes</span><em>${esc(l.note)}</em></div>` : ''}<button class="del" data-del="${esc(l.id)}">Delete workout</button></div></details>`;
  }).join('') : '<p class="empty">No workouts logged yet. Start one from the Workouts tab.</p>';
  return `<p class="date">Your training</p>
  <div class="stats"><div><b>${month}</b><span>Workouts this month</span></div><div><b>${sets}</b><span>Sets logged</span></div><div><b>${mobStreak()}</b><span>Mobility streak</span></div></div>
  <h2 class="sec">Lift progress</h2>${prog}
  <h2 class="sec">Past workouts</h2>${list}
  <h2 class="sec">Backup</h2>
  <div class="tools">
    <button id="csv">Export workouts as spreadsheet (CSV)</button>
    <button id="backup">Save a full backup file</button>
    <label>Restore from a backup file<input type="file" id="restore" accept=".json,application/json"></label>
  </div>
  <p class="hint">Your data lives on this phone. Save a backup now and then (to Files or iCloud Drive) so you never lose it.</p>`;
}

function render() {
  const h = (location.hash || '#home').slice(1);
  view = ['home', 'daily', 'history', 's1', 's2', 's3', 'runs'].includes(h) ? h : 'home';
  app.innerHTML = view === 'home' ? home() : view === 'daily' ? daily() : view === 'history' ? history() : session(view);
  for (const a of document.querySelectorAll('#tabs a')) {
    const on = a.dataset.t === view || (a.dataset.t === 'home' && !!S(view));
    a.removeAttribute('aria-current'); if (on) a.setAttribute('aria-current', 'page');
  }
  if (!S(view)) hideRest();
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

// ---------- backup ----------
async function shareFile(name, type, text) {
  const blob = new Blob([text], {type});
  try {
    const file = new File([blob], name, {type});
    if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function csv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Date', 'Session', 'Exercise', 'Set', 'Weight (lbs)', 'Reps', 'Done', 'Notes'].map(q).join(',')];
  for (const l of realLogs().slice().reverse()) {
    for (const [k, arr] of Object.entries(l.sets || {})) {
      const e = EX[k]; if (!e) continue;
      arr.forEach((s, i) => { if (s && (s.w || s.r || s.d)) rows.push([l.date, S(l.sid).name, e.name, i + 1, s.w, s.r, s.d ? 'yes' : '', ''].map(q).join(',')); });
    }
    if (l.note) rows.push([l.date, S(l.sid) ? S(l.sid).name : '', 'Notes', '', '', '', '', l.note].map(q).join(','));
  }
  return rows.join('\n');
}

// ---------- events ----------
function setOf(k, i) { const arr = active.sets[k] || (active.sets[k] = []); while (arr.length <= i) arr.push({w: '', r: '', d: false}); return arr[i]; }
function saveActive() { logs.set(active.id, active); persist(); }

app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'note' && active) { active.note = t.value; saveActive(); return; }
  const f = t.dataset.f; if (!f || !active) return;
  const row = t.closest('[data-k]'); const s = setOf(row.dataset.k, +row.dataset.i); s[f] = t.value; saveActive();
});
app.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'pk') { progKey = t.value; render(); }
  if (t.id === 'restore' && t.files[0]) {
    t.files[0].text().then(txt => {
      const d = JSON.parse(txt);
      if (!d || !Array.isArray(d.logs) || !Array.isArray(d.mob)) throw new Error('bad');
      for (const l of d.logs) if (l && l.id && l.sid) logs.set(l.id, l);
      for (const m of d.mob) if (m && m.date) mob.set(m.date, m);
      persist(); render(); setStatus('Backup restored');
    }).catch(() => setStatus('That file is not a workout backup', true));
  }
});
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m) {
    const t = today(), m = mob.get(t) || {date: t, done: {}}; m.done = m.done || {};
    m.done[b.dataset.m] = !m.done[b.dataset.m]; mob.set(t, m); persist(); render(); return;
  }
  if (b.dataset.del) {
    if (b.dataset.sure) { logs.delete(b.dataset.del); persist(); render(); } else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; }
    return;
  }
  if (b.id === 'csv') { shareFile('workouts-' + today() + '.csv', 'text/csv', csv()); return; }
  if (b.id === 'backup') { shareFile('workout-backup-' + today() + '.json', 'application/json', JSON.stringify({logs: [...logs.values()], mob: [...mob.values()]})); return; }
  if (b.id === 'finish') {
    if (!doneSets(active)) { b.textContent = 'Log at least one set first'; return; }
    active.finished = true; saveActive(); hideRest(); location.hash = '#history'; return;
  }
  if (b.id === 'discard') {
    if (b.dataset.sure) { logs.delete(active.id); persist(); active = null; location.hash = '#home'; } else { b.dataset.sure = '1'; b.textContent = 'Tap again to discard'; }
    return;
  }
  if (b.classList.contains('ck')) {
    const row = b.closest('[data-k]'); if (!row || !active) return;
    const k = row.dataset.k, i = +row.dataset.i, s = setOf(k, i); s.d = !s.d;
    if (s.d && !s.r && EX[k].kind === 'l') {
      const it = S(EX[k].sid).blocks.flatMap(x => x[1]).find(x => x.key === k);
      const num = parseInt(it[3], 10);
      if (num) { s.r = String(num); const r = row.querySelector('[data-f=r]'); if (r) r.value = s.r; }
    }
    b.setAttribute('aria-pressed', s.d); row.classList.toggle('done', s.d); saveActive();
    if (s.d) startRest();
  }
});

const rest = $('rest');
function startRest() { restT = Date.now(); rest.hidden = false; clearInterval(restI); tick(); restI = setInterval(tick, 1000); }
function tick() { const s = Math.floor((Date.now() - restT) / 1000); rest.textContent = 'Rest ' + Math.floor(s / 60) + ':' + pad(s % 60) + '  ✕'; }
function hideRest() { clearInterval(restI); rest.hidden = true; }
rest.setAttribute('role', 'button'); rest.tabIndex = 0; rest.addEventListener('click', hideRest);

load();
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
