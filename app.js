// Workout tracker. Everything is saved on this phone (localStorage), so it works offline.
{
const DAILY = window.DAILY;
const ORIG = JSON.parse(JSON.stringify(window.PLAN));
// Each exercise keeps a permanent key (item[7]) so history stays linked when the plan is edited.
// Original exercises use their original position (e.g. s1-4) as the key.
function keyify(plan) {
  for (const s of plan) { let n = 0; for (const b of s.blocks) for (const it of b[1]) { n++; if (!it[7]) it[7] = s.id + '-' + n; it.key = it[7]; } }
  return plan;
}
function loadPlan() {
  try { const c = JSON.parse(localStorage.getItem('wk-plan') || 'null'); if (Array.isArray(c) && c.length) return keyify(c); } catch (e) {}
  return keyify(JSON.parse(JSON.stringify(ORIG)));
}
let PLAN = loadPlan();
// exercises removed from the plan, kept so their history still shows
let GONE = {};
try { GONE = JSON.parse(localStorage.getItem('wk-gone') || '{}') || {}; } catch (e) {}
let EX = {};
function buildEX() {
  EX = {};
  for (const [k, g] of Object.entries(GONE)) EX[k] = {name: g.name, sid: g.sid, kind: g.kind, it: ['', g.name, 0, '', g.kind], gone: true};
  for (const s of PLAN) for (const b of s.blocks) for (const it of b[1]) EX[it.key] = {name: it[1], sid: s.id, kind: it[4] || 'l', it};
}
buildEX();
function savePlan() {
  try { localStorage.setItem('wk-plan', JSON.stringify(PLAN)); localStorage.setItem('wk-gone', JSON.stringify(GONE)); setStatus('Plan saved'); } catch (e) { setStatus('Plan not saved', true); }
  buildEX();
}
const S = id => PLAN.find(s => s.id === id);
const isBar = it => it[8] !== undefined && it[8] !== null ? !!it[8] : /\b(BB|Front Squat|Power Clean|Bench|Trap Bar|ATG)/i.test(it[1]);
const holdSecs = reps => /sec/i.test(reps) ? parseInt(reps, 10) || 0 : 0;

const $ = id => document.getElementById(id);
const app = $('app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtD = s => parseD(s).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
// weight to try: last session's top weight, +5 lbs if every set hit its reps
function suggest(it, excludeId) {
  if ((it[4] || 'l') !== 'l') return null;
  for (const l of realLogs()) {
    if (l.id === excludeId) continue;
    const arr = (l.sets || {})[it.key]; if (!arr) continue;
    const ws = arr.filter(s => s && parseFloat(s.w) > 0); if (!ws.length) continue;
    const top = Math.max(...ws.map(s => parseFloat(s.w))), tgt = parseInt(it[3], 10), done = arr.filter(s => s && s.d);
    const hit = done.length >= it[2] && (!tgt || !!holdSecs(it[3]) || done.every(s => (parseInt(s.r, 10) || tgt) >= tgt));
    return {w: hit ? top + 5 : top, up: hit, last: top};
  }
  return null;
}
function weightFor(it, i, sg) {
  const arr = active && active.sets[it.key] || [];
  for (let j = i - 1; j >= 0; j--) if (arr[j] && parseFloat(arr[j].w) > 0) return arr[j].w;
  return sg ? String(sg.w) : '';
}
const sugLine = sg => sg ? (sg.up ? `<p class="sug">↑ Try <b>${sg.w} lbs</b> · you hit every rep last time</p>` : `<p class="sug same">Start at <b>${sg.w} lbs</b> · match last time</p>`) : '';
function bestBefore(key, excludeId) {
  let best = 0;
  for (const l of logs.values()) {
    if (l.id === excludeId) continue;
    for (const s of (l.sets || {})[key] || []) { const w = parseFloat(s && s.w); if (w > best) best = w; }
  }
  return best;
}
const volume = l => Object.values(l.sets || {}).reduce((a, arr) => a + arr.reduce((b, s) => { const w = parseFloat(s && s.w), r = parseInt(s && s.r, 10); return b + (w > 0 && r > 0 ? w * r : 0); }, 0), 0);
const mobDone = d => { const m = mob.get(d); return m ? DAILY.filter(x => m.done && m.done[x[0]]).length : 0; };
function mobStreak() { let n = 0, i = mobDone(today()) === DAILY.length ? 0 : 1; while (mobDone(daysAgo(i)) === DAILY.length) { n++; i++; } return n; }

// superset order: within each block go round by round (1a, 2a, 3a, then round 2...)
function steps(s) {
  const out = [];
  for (const [t, items] of s.blocks) {
    const max = Math.max(...items.map(i => i[2]));
    for (let r = 0; r < max; r++) for (const it of items) if (r < it[2]) out.push({t, it, i: r, round: r + 1, rounds: max});
  }
  return out;
}

// ---------- views ----------
let view = 'home', active = null, restT = 0, restI = 0, focus = -1, summaryId = '';

function home() {
  const nu = S(nextUp()), t = today();
  const trained = new Set(realLogs().map(l => l.date));
  const wk = [];
  for (let i = 6; i >= 0; i--) { const d = daysAgo(i); wk.push(`<div>${parseD(d).toLocaleDateString(undefined, {weekday: 'narrow'})}<i class="${trained.has(d) ? 'on' : ''} ${d === t ? 'today' : ''}">${parseD(d).getDate()}</i></div>`); }
  const last = id => { const l = realLogs().find(x => x.sid === id); return l ? 'Last done ' + fmtD(l.date) : 'Not done yet'; };
  const md = mobDone(t);
  // up-next session first, then the rest in plan order
  const i0 = PLAN.indexOf(nu), order = PLAN.slice(i0).concat(PLAN.slice(0, i0));
  const card = (s, n) => {
    const items = s.blocks.flatMap(b => b[1]);
    return `<section class="hero" data-sid="${s.id}"><div class="htop"><small>${n === 0 ? 'Up next' : esc(last(s.id))}</small><small>${n + 1}/${order.length}</small></div><h1>${s.name}</h1><p>${s.focus}${n === 0 ? ' · ' + esc(last(s.id)) : ''}</p>
     <ol>${items.map(it => `<li><span>${esc(it[0])}</span>${esc(it[1])}<em>${(it[4] || 'l') === 'c' ? esc(it[3]) : it[2] + ' × ' + esc(it[3])}</em></li>`).join('')}</ol>
     <a class="go" href="#${s.id}">Start ${s.name}</a></section>`;
  };
  return `<p class="date">${new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'})}</p>
  <div class="swipe" id="swipe" aria-label="Sessions, swipe for more">${order.map(card).join('')}</div>
  <div class="dots" id="dots">${order.map((s, n) => `<button aria-label="Show ${s.name}" data-dot="${n}" class="${n ? '' : 'on'}"></button>`).join('')}</div>
  <div class="week">${wk.join('')}</div>
  <a class="mini" href="#daily"><b>Daily mobility</b><div class="bar"><i style="width:${md / DAILY.length * 100}%"></i></div><span>${md}/${DAILY.length}</span></a>`;
}

function getActive(sid) {
  if (active && active.sid === sid && !active.finished && active.date === today()) return active;
  const t = today();
  const open = [...logs.values()].filter(l => l.sid === sid && l.date === t && !l.finished).sort((a, b) => b.started - a.started)[0];
  return open || {id: 'l' + Date.now().toString(36), sid, date: t, started: Date.now(), finished: false, sets: {}, note: '', prs: {}};
}

function setRow(it, i, v, sg) {
  const k = it.key, kind = it[4] || 'l', hs = holdSecs(it[3]), ph = weightFor(it, i, sg) || 'lbs';
  if (kind === 'c') return `<div class="crow" data-k="${k}" data-i="${i}"><span>Set ${i + 1}<small>${esc(it[3])}</small></span><button class="ck" aria-pressed="${!!v.d}" aria-label="Set ${i + 1} done">✓</button></div>`;
  const reps = hs
    ? `<button class="hold" data-sec="${hs}" aria-label="Start ${hs} second hold">⏱ ${hs}s</button>`
    : `<input data-f="r" placeholder="${esc(it[3])}" aria-label="${esc(it[1])} set ${i + 1} reps" value="${esc(v.r)}">`;
  return `<div class="row${v.d ? ' done' : ''}" data-k="${k}" data-i="${i}"><span class="n">${i + 1}</span><input inputmode="decimal" data-f="w" placeholder="${esc(ph)}" aria-label="${esc(it[1])} set ${i + 1} weight" value="${esc(v.w)}"><span class="x">×</span>${reps}<button class="ck" aria-pressed="${!!v.d}" aria-label="Set ${i + 1} done">✓</button></div>`;
}

function session(sid) {
  const s = S(sid); active = getActive(sid);
  if (editing) return editView(s);
  if (focus >= 0) return focusView(s);
  const blocks = s.blocks.map(([t, items]) => `<section class="blk"><h2>${t.length === 1 ? 'Block ' + t : esc(t)}</h2>${items.map(it => {
    const arr = active.sets[it.key] || [], lt = lastFor(it.key, active.id), sg = suggest(it, active.id);
    let rows = '';
    for (let i = 0; i < it[2]; i++) rows += setRow(it, i, arr[i] || {}, sg);
    const pl = (it[4] || 'l') === 'l' && isBar(it) ? `<button class="platesbtn" data-plates="${it.key}">Plates</button>` : '';
    return `<article class="ex"><div class="exh"><span class="lb">${esc(it[0])}</span><div class="exi"><h3>${esc(it[1])}</h3>${it[6] ? `<p class="cn">${esc(it[6])}</p>` : ''}<p>${it[2]} × ${esc(it[3])}${it[5] ? ' · ' + esc(it[5]) : ''}${lt ? `<br>Last: <b>${lt}</b>` : ''}</p>${sugLine(sg)}</div>${pl}</div>${rows}</article>`;
  }).join('')}</section>`).join('');
  return `<header class="sh"><a class="back" href="#home">‹ Workouts</a><h1>${s.name}</h1><p>${s.focus} · ${fmtD(active.date)}</p>
   <div class="shb"><button class="focusbtn" id="focusgo"><b>Focus mode</b><span>One exercise at a time, in superset order</span></button><button class="editbtn" id="editgo">Edit plan</button></div></header>
  ${blocks}
  <section class="blk"><h2>Notes</h2><textarea class="note" id="note" placeholder="How did it feel? Knees, energy, PRs…">${esc(active.note)}</textarea></section>
  <button class="fin" id="finish">Finish workout</button>
  ${logs.has(active.id) ? '<button class="sub" id="discard">Discard this workout</button>' : ''}`;
}

function focusView(s) {
  const st = steps(s);
  if (focus >= st.length) focus = st.length - 1;
  const p = st[focus], it = p.it, k = it.key, v = (active.sets[k] || [])[p.i] || {};
  const kind = it[4] || 'l', hs = holdSecs(it[3]), lt = lastFor(k, active.id), nx = st[focus + 1], sg = suggest(it, active.id), ph = weightFor(it, p.i, sg) || 'lbs';
  let inputs = '';
  if (kind === 'l') inputs = `<div class="fin2" data-k="${k}" data-i="${p.i}">
     <label>Weight${isBar(it) ? `<button class="platesbtn sm" data-plates="${k}">Plates</button>` : ''}<input inputmode="decimal" data-f="w" placeholder="${esc(ph)}" value="${esc(v.w)}"></label>
     ${hs ? `<button class="hold big" data-sec="${hs}">⏱ Start ${hs}s hold</button>` : `<label>Reps<input inputmode="numeric" data-f="r" placeholder="${esc(it[3])}" value="${esc(v.r)}"></label>`}
   </div>`;
  const pct = Math.round(focus / st.length * 100);
  return `<div class="fx">
   <div class="ftop"><button class="back" id="fexit">‹ Full list</button><span>${focus + 1} of ${st.length}</span></div>
   <div class="bar"><i style="width:${pct}%"></i></div>
   <p class="fblk">${p.t.length === 1 ? 'Block ' + p.t : esc(p.t)} · Round ${p.round} of ${p.rounds}</p>
   <div class="fhead"><span class="lb">${esc(it[0])}</span><h1>${esc(it[1])}</h1></div>
   ${it[6] ? `<p class="cn">${esc(it[6])}</p>` : ''}
   <p class="fmeta">Set <b>${p.i + 1}</b> of ${it[2]} · Target <b>${esc(it[3])}</b>${it[5] ? '<br>' + esc(it[5]) : ''}${lt ? `<br>Last: <b>${lt}</b>` : ''}</p>
   ${sugLine(sg)}
   ${inputs}
   <div data-k="${k}" data-i="${p.i}"><button class="fin" id="fdone">${v.d ? 'Done ✓ · Next →' : 'Done → Next'}</button></div>
   <div class="fnav"><button id="fprev" ${focus ? '' : 'disabled'}>← Back</button><button id="fskip">Skip →</button></div>
   <p class="fnext">${nx ? `Up next: <b>${esc(nx.it[0])} ${esc(nx.it[1])}</b> · set ${nx.i + 1}` : 'Last one. Finish strong.'}</p>
  </div>`;
}

// ---------- plan editor ----------
let editing = false;
function editView(s) {
  const typ = it => (it[4] || 'l') === 'c' ? 'c' : isBar(it) ? 'b' : 'l';
  const opt = (v, cur, lab) => `<option value="${v}"${v === cur ? ' selected' : ''}>${lab}</option>`;
  return `<header class="sh"><button class="back" id="edone">‹ Done editing</button><h1>Edit ${s.name}</h1><p>Changes save as you type. Your history stays linked to each exercise.</p></header>
  ${s.blocks.map(([t, items], bi) => `<section class="blk"><h2>${t.length === 1 ? 'Block ' + t : esc(t)}</h2>
   ${items.map((it, ii) => `<article class="ed" data-b="${bi}" data-x="${ii}">
     <div class="edr"><input class="el" data-e="0" value="${esc(it[0])}" aria-label="Label" placeholder="1a"><input data-e="1" value="${esc(it[1])}" aria-label="Exercise name" placeholder="Exercise name"></div>
     <div class="edr3"><label>Sets<input data-e="2" inputmode="numeric" value="${it[2]}"></label><label>Reps<input data-e="3" value="${esc(it[3])}"></label><label>Type<select data-e="4">${opt('l', typ(it), 'Weight')}${opt('b', typ(it), 'Barbell')}${opt('c', typ(it), 'Check off')}</select></label></div>
     <input data-e="6" value="${esc(it[6] || '')}" placeholder="Coach note (optional)" aria-label="Note">
     <div class="edb"><button data-mv="-1" ${ii ? '' : 'disabled'} aria-label="Move up">↑ Up</button><button data-mv="1" ${ii < items.length - 1 ? '' : 'disabled'} aria-label="Move down">↓ Down</button><button data-rm="1">Remove</button></div>
   </article>`).join('')}
   <button class="addex" data-add="${bi}">+ Add exercise to ${t.length === 1 ? 'Block ' + t : esc(t)}</button></section>`).join('')}
  <p class="hint">Tip: "4e" means each side. Put "sec" in reps (like "30 sec") to get a hold timer.</p>
  <button class="sub" id="ereset">Reset ${s.name} to the original plan</button>`;
}
function editItem(t) {
  const ed = t.closest('.ed'); if (!ed) return null;
  return S(view).blocks[+ed.dataset.b][1][+ed.dataset.x];
}

// ---------- plate calculator ----------
const PLATES = [45, 35, 25, 10, 5, 2.5];
const PCOL = {45: '#2b2622', 35: '#e2412b', 25: '#f2b600', 10: '#2f8f5b', 5: '#6f7782', 2.5: '#b9bec6'};
let bars = {};
try { bars = JSON.parse(localStorage.getItem('wk-bars') || '{}') || {}; } catch (e) {}
const sheet = $('sheet');
let plateKey = '';
function openPlates(k, w) {
  plateKey = k;
  const it = EX[k].it, bar = bars[k] || (/trap bar/i.test(it[1]) ? 55 : 45);
  sheet.innerHTML = `<div class="sh2" role="dialog" aria-label="Plate calculator">
    <div class="shh"><div><small>Plate calculator</small><h2>${esc(it[1])}</h2></div><button data-close aria-label="Close">✕</button></div>
    <label class="pwl">Total weight (lbs)<input id="pw" inputmode="decimal" value="${esc(w || '')}" placeholder="e.g. 185"></label>
    <div class="bars">${[45, 35, 55, 65, 0].map(b => `<button data-bar="${b}" class="${b === bar ? 'on' : ''}">${b ? b + ' lb ' + (b >= 55 ? 'trap' : 'bar') : 'No bar'}</button>`).join('')}</div>
    <div id="pout"></div></div>`;
  sheet.dataset.bar = bar;
  sheet.hidden = false; drawPlates();
}
function drawPlates() {
  const w = parseFloat($('pw').value), bar = +sheet.dataset.bar, out = $('pout');
  if (!(w > 0)) { out.innerHTML = '<p class="hint">Type the total weight you want on the bar.</p>'; return; }
  if (w < bar) { out.innerHTML = `<p class="hint">That's less than the ${bar} lb bar.</p>`; return; }
  let side = (w - bar) / 2; const use = [];
  for (const p of PLATES) while (side >= p - 1e-9) { use.push(p); side -= p; }
  const made = bar + use.reduce((a, b) => a + b, 0) * 2;
  const plate = p => `<i style="background:${PCOL[p]};height:${40 + p * 1.9}px" title="${p}"><span>${p}</span></i>`;
  out.innerHTML = `<div class="bb"><div class="sleeve l">${use.slice().reverse().map(plate).join('')}</div><div class="shaft"></div><div class="sleeve">${use.map(plate).join('')}</div></div>
    <p class="each">${use.length ? 'Each side: <b>' + use.join(' + ') + '</b>' : 'Just the bar'}</p>
    ${Math.abs(made - w) > 1e-6 ? `<p class="hint">Closest you can load: <b>${made} lbs</b></p>` : `<p class="hint">${bar ? bar + ' lb bar + ' : ''}${use.length * 2} plates = <b>${made} lbs</b></p>`}`;
}
sheet.addEventListener('input', e => { if (e.target.id === 'pw') drawPlates(); });
sheet.addEventListener('click', e => {
  if (e.target === sheet || e.target.closest('[data-close]')) { sheet.hidden = true; return; }
  const b = e.target.closest('[data-bar]');
  if (b) { sheet.dataset.bar = b.dataset.bar; bars[plateKey] = +b.dataset.bar; try { localStorage.setItem('wk-bars', JSON.stringify(bars)); } catch (er) {} for (const x of sheet.querySelectorAll('[data-bar]')) x.classList.toggle('on', x === b); drawPlates(); }
});

function summary() {
  const l = logs.get(summaryId) || realLogs().find(x => x.finished);
  if (!l) return '<p class="empty">No finished workouts yet.</p>';
  const s = S(l.sid), mins = l.ended && l.started ? Math.max(1, Math.round((l.ended - l.started) / 60000)) : 0;
  const prs = Object.entries(l.prs || {}).filter(([k]) => EX[k]);
  const exs = Object.entries(l.sets || {}).filter(([, a]) => a.some(x => x && (x.d || x.w))).length;
  return `<section class="sum" id="sumcard">
    <small>Workout complete · ${fmtD(l.date)}</small>
    <h1>${s ? s.name : 'Workout'}</h1>
    <div class="sg"><div><b>${mins ? mins + '<i>min</i>' : '–'}</b><span>Time</span></div><div><b>${Math.round(volume(l)).toLocaleString()}<i>lbs</i></b><span>Total lifted</span></div><div><b>${doneSets(l)}</b><span>Sets</span></div><div><b>${exs}</b><span>Exercises</span></div></div>
    ${prs.length ? `<div class="prs"><p>🏆 ${prs.length === 1 ? 'New PR' : prs.length + ' new PRs'}</p>${prs.map(([k, w]) => `<div><span>${esc(EX[k].name)}</span><b>${esc(w)} lbs</b></div>`).join('')}</div>` : '<p class="nopr">No PRs today. Consistency is what builds them.</p>'}
  </section>
  <button class="fin" id="sharesum">Share summary</button>
  <a class="sub" href="#home">Done</a>`;
}

function daily() {
  const t = today(), m = mob.get(t) || {done: {}}, n = mobDone(t), st = mobStreak();
  const cells = [];
  for (let i = 13; i >= 0; i--) { const d = daysAgo(i), c = mobDone(d); cells.push(`<i class="${c === DAILY.length ? 'full' : c ? 'part' : ''}" title="${fmtD(d)}">${parseD(d).getDate()}</i>`); }
  return `<p class="date">Every single day</p>
  <section class="ring"><b>${n}/${DAILY.length}</b><p>${n === DAILY.length ? 'All done today.' : 'Done today'}<br>${st ? st + '-day streak' : 'Finish all 6 to start a streak'}</p></section>
  <div class="mob">${DAILY.map(([name, url, notes, secs]) => `<div class="mitem"><div class="mrow"><span>${esc(name)}</span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">Watch</a>` : ''}<button class="ck" data-m="${esc(name)}" aria-pressed="${!!(m.done && m.done[name])}" aria-label="${esc(name)} done">✓</button></div>${secs ? `<button class="hold dh" data-sec="${secs}" data-sides="1">⏱ ${secs}s hold, each leg</button>` : ''}${notes && notes.length ? `<ul>${notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</div>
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
      return `<div><span>${esc(e.name)}${l.prs && l.prs[k] ? ' 🏆' : ''}</span><em>${txt}</em></div>`;
    }).join('');
    return `<details class="lg"><summary><b>${S(l.sid) ? S(l.sid).name : 'Workout'}</b><span>${fmtD(l.date)}<br>${doneSets(l)} sets${l.finished ? '' : ' · in progress'}</span></summary><div class="lgb">${lines}${l.note ? `<div><span>Notes</span><em>${esc(l.note)}</em></div>` : ''}${l.finished ? `<button class="del" data-sum="${esc(l.id)}">View summary</button> · ` : ''}<button class="del" data-del="${esc(l.id)}">Delete workout</button></div></details>`;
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
  const nv = ['home', 'daily', 'history', 'summary', 's1', 's2', 's3', 'runs'].includes(h) ? h : 'home';
  if (nv !== view) { focus = -1; editing = false; }
  view = nv;
  app.innerHTML = view === 'home' ? home() : view === 'daily' ? daily() : view === 'history' ? history() : view === 'summary' ? summary() : session(view);
  document.body.classList.toggle('focusing', focus >= 0 && !!S(view));
  for (const a of document.querySelectorAll('#tabs a')) {
    const on = a.dataset.t === view || (a.dataset.t === 'home' && (!!S(view) || view === 'summary'));
    a.removeAttribute('aria-current'); if (on) a.setAttribute('aria-current', 'page');
  }
  if (!S(view)) { hideRest(); wake(false); }
  if (view === 'home') wireSwipe();
}
function wireSwipe() {
  const sw = $('swipe'), dots = [...document.querySelectorAll('#dots button')];
  if (!sw) return;
  const cur = () => Math.round(sw.scrollLeft / (sw.firstElementChild.offsetWidth + 12));
  sw.addEventListener('scroll', () => { const c = cur(); dots.forEach((d, n) => d.classList.toggle('on', n === c)); }, {passive: true});
  dots.forEach((d, n) => d.addEventListener('click', () => sw.children[n].scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'nearest', inline: 'start'})));
  sw.tabIndex = 0;
  sw.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const n = Math.max(0, Math.min(sw.children.length - 1, cur() + (e.key === 'ArrowRight' ? 1 : -1))); sw.children[n].scrollIntoView({behavior: 'smooth', block: 'nearest', inline: 'start'}); } });
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

// ---------- sound, wake lock, hold timer ----------
let ac = null;
function audio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
function beep(n = 1, f = 880) {
  if (!ac) return;
  for (let i = 0; i < n; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.28;
    o.frequency.value = f; o.connect(g); g.connect(ac.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
  }
  try { navigator.vibrate && navigator.vibrate(n > 1 ? [200, 100, 200, 100, 200] : 120); } catch (e) {}
}
let lock = null;
async function wake(on) {
  try {
    if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { lock.release(); lock = null; }
  } catch (e) { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (focus >= 0 || !$('hold').hidden)) wake(true); });

const hold = $('hold');
let H = null;
function startHold(secs, opts) {
  audio(); wake(true);
  H = {secs, end: Date.now() + 3000, phase: 'ready', side: 1, sides: opts.sides ? 2 : 1, onDone: opts.onDone, last: -1};
  hold.hidden = false; tickHold(); clearInterval(H.iv); H.iv = setInterval(tickHold, 100);
}
function tickHold() {
  if (!H) return;
  const left = Math.max(0, Math.ceil((H.end - Date.now()) / 1000));
  if (H.phase === 'ready') {
    if (left !== H.last && left > 0) beep(1, 660);
    if (left === 0) { H.phase = 'hold'; H.end = Date.now() + H.secs * 1000; beep(1, 990); }
  } else if (H.phase === 'hold') {
    if (left === 0) {
      H.phase = 'done'; beep(3);
      if (H.onDone) { H.onDone(); H.onDone = null; }
    }
  }
  H.last = left;
  const L = Math.max(0, Math.ceil((H.end - Date.now()) / 1000));
  const sideTxt = H.sides > 1 ? (H.side === 1 ? 'First leg' : 'Second leg') : '';
  hold.innerHTML = H.phase === 'ready'
    ? `<p>${sideTxt ? sideTxt + ' · ' : ''}Get ready</p><b>${L}</b><div><button data-h="cancel">Cancel</button></div>`
    : H.phase === 'hold'
    ? `<p>${sideTxt ? sideTxt + ' · ' : ''}Hold</p><b>${L}</b><div><button data-h="add">+15s</button><button data-h="cancel">Stop</button></div>`
    : `<p>Done!</p><b>✓</b><div>${H.sides > 1 && H.side === 1 ? '<button data-h="side" class="pri">Second leg</button>' : '<button data-h="again">Again</button>'}<button data-h="close" class="${H.sides > 1 && H.side === 1 ? '' : 'pri'}">Close</button></div>`;
  hold.className = 'hold-' + H.phase;
  if (H.phase === 'done') clearInterval(H.iv);
}
hold.addEventListener('click', e => {
  const a = e.target.closest('button'); if (!a || !H) return;
  const act = a.dataset.h;
  if (act === 'add') { H.end += 15000; return; }
  if (act === 'side' || act === 'again') { if (act === 'side') H.side = 2; H.phase = 'ready'; H.end = Date.now() + 3000; H.last = -1; clearInterval(H.iv); H.iv = setInterval(tickHold, 100); tickHold(); return; }
  clearInterval(H.iv); H = null; hold.hidden = true; if (focus < 0) wake(false);
});

// ---------- PRs + confetti ----------
function checkPR(k, s) {
  const w = parseFloat(s.w); if (!(w > 0) || EX[k].kind !== 'l') return;
  const best = bestBefore(k, active.id);
  active.prs = active.prs || {};
  if (best > 0 && w > best && w > (active.prs[k] || 0)) { active.prs[k] = w; celebrate(EX[k].name, w); }
}
const toast = $('toast');
function celebrate(name, w) {
  audio(); beep(2, 1180);
  toast.innerHTML = `<b>🏆 New PR</b><span>${esc(name)} · ${esc(w)} lbs</span>`;
  toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { toast.hidden = true; }, 3200);
  if (!reduced()) confetti();
}
function confetti() {
  const c = $('confetti'), x = c.getContext('2d'), dpr = devicePixelRatio || 1;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; c.hidden = false;
  const cols = ['#e2412b', '#ffc93c', '#16120f', '#ffffff', '#ff8a65'];
  const P = Array.from({length: 140}, () => ({x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6, s: Math.random() * 6 + 5, c: cols[Math.random() * cols.length | 0], a: Math.random() * 6}));
  const t0 = performance.now();
  const step = t => {
    const el = t - t0; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of P) { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.r * .05; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.globalAlpha = Math.max(0, 1 - el / 2200); x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    if (el < 2200) requestAnimationFrame(step); else c.hidden = true;
  };
  requestAnimationFrame(step);
}

// ---------- summary share card ----------
async function shareSummary() {
  const l = logs.get(summaryId) || realLogs().find(x => x.finished); if (!l) return;
  const s = S(l.sid), mins = l.ended && l.started ? Math.max(1, Math.round((l.ended - l.started) / 60000)) : 0;
  const prs = Object.entries(l.prs || {}).filter(([k]) => EX[k]);
  const W = 1080, Hh = 1350, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const x = c.getContext('2d'), F = '-apple-system,BlinkMacSystemFont,system-ui,sans-serif';
  x.fillStyle = '#e2412b'; x.fillRect(0, 0, W, Hh);
  x.fillStyle = '#fff'; x.font = `700 40px ${F}`; x.fillText('WORKOUT COMPLETE · ' + fmtD(l.date).toUpperCase(), 80, 140);
  x.font = `800 150px ${F}`; x.fillText(s ? s.name : 'Workout', 80, 300);
  const stats = [[mins ? mins + ' min' : '–', 'Time'], [Math.round(volume(l)).toLocaleString() + ' lbs', 'Total lifted'], [String(doneSets(l)), 'Sets'], [String(prs.length), 'PRs']];
  stats.forEach(([v, lab], i) => { const cx = 80 + (i % 2) * 470, cy = 470 + Math.floor(i / 2) * 210; x.font = `800 84px ${F}`; x.fillText(v, cx, cy); x.font = `500 38px ${F}`; x.globalAlpha = .85; x.fillText(lab, cx, cy + 56); x.globalAlpha = 1; });
  let y = 960;
  if (prs.length) { x.font = `800 52px ${F}`; x.fillText('🏆 New PRs', 80, y); y += 76; x.font = `500 44px ${F}`; for (const [k, w] of prs.slice(0, 4)) { x.fillText(EX[k].name + ' · ' + w + ' lbs', 80, y); y += 62; } }
  x.font = `700 36px ${F}`; x.globalAlpha = .8; x.fillText('Deeds 2027', 80, Hh - 80);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  await shareFile('workout-' + l.date + '.png', 'image/png', blob);
}

// ---------- backup ----------
async function shareFile(name, type, data) {
  const blob = data instanceof Blob ? data : new Blob([data], {type});
  try {
    const file = new File([blob], name, {type});
    if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function csv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Date', 'Session', 'Exercise', 'Set', 'Weight (lbs)', 'Reps', 'Done', 'PR', 'Notes'].map(q).join(',')];
  for (const l of realLogs().slice().reverse()) {
    for (const [k, arr] of Object.entries(l.sets || {})) {
      const e = EX[k]; if (!e) continue;
      arr.forEach((s, i) => { if (s && (s.w || s.r || s.d)) rows.push([l.date, S(l.sid).name, e.name, i + 1, s.w, s.r, s.d ? 'yes' : '', l.prs && l.prs[k] && parseFloat(s.w) === l.prs[k] ? 'PR' : '', ''].map(q).join(',')); });
    }
    if (l.note) rows.push([l.date, S(l.sid) ? S(l.sid).name : '', 'Notes', '', '', '', '', '', l.note].map(q).join(','));
  }
  return rows.join('\n');
}

// ---------- events ----------
function setOf(k, i) { const arr = active.sets[k] || (active.sets[k] = []); while (arr.length <= i) arr.push({w: '', r: '', d: false}); return arr[i]; }
function saveActive() { if (!logs.has(active.id)) active.started = Date.now(); logs.set(active.id, active); persist(); }
function markDone(k, i, row, force) {
  const s = setOf(k, i), was = s.d;
  s.d = force ? true : !s.d;
  if (s.d && !s.w && EX[k].kind === 'l') {
    const fill = weightFor(EX[k].it, i, suggest(EX[k].it, active.id));
    if (fill) { s.w = fill; const wi = row && row.querySelector('[data-f=w]'); if (wi) wi.value = fill; }
  }
  if (s.d && !s.r && EX[k].kind === 'l') {
    const it = EX[k].it, num = parseInt(it[3], 10);
    if (num) { s.r = holdSecs(it[3]) ? it[3] : String(num); const r = row && row.querySelector('[data-f=r]'); if (r) r.value = s.r; }
  }
  if (row) { const b = row.querySelector('.ck'); if (b) b.setAttribute('aria-pressed', s.d); row.classList.toggle('done', s.d); }
  saveActive();
  if (s.d && !was) { checkPR(k, s); startRest(); }
}
function finishWorkout() {
  if (!doneSets(active)) return false;
  active.finished = true; active.ended = Date.now(); saveActive(); hideRest(); wake(false);
  summaryId = active.id; focus = -1; active = null;
  if (!reduced()) confetti();
  location.hash = '#summary';
  return true;
}

app.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.e !== undefined && editing) {
    const it = editItem(t); if (!it) return;
    const f = +t.dataset.e;
    if (f === 2) { const n = parseInt(t.value, 10); if (n > 0) it[2] = Math.min(n, 12); }
    else if (f !== 4) it[f] = t.value;
    savePlan(); return;
  }
  if (t.id === 'note' && active) { active.note = t.value; saveActive(); return; }
  const f = t.dataset.f; if (!f || !active) return;
  const row = t.closest('[data-k]'); const s = setOf(row.dataset.k, +row.dataset.i); s[f] = t.value; saveActive();
});
app.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'pk') { progKey = t.value; render(); }
  if (t.dataset.e === '4' && editing) { const it = editItem(t); if (it) { it[4] = t.value === 'c' ? 'c' : 'l'; it[8] = t.value === 'b'; savePlan(); } }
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
  if (b.dataset.plates) {
    const k = b.dataset.plates, row = b.closest('[data-k]');
    let w = row ? (row.querySelector('[data-f=w]') || {}).value : '';
    if (!w && active) { const arr = active.sets[k] || []; const last = arr.filter(x => x && parseFloat(x.w) > 0).pop(); w = last ? last.w : ''; }
    if (!w && active) { const sg = suggest(EX[k].it, active.id); w = sg ? String(sg.w) : ''; }
    openPlates(k, w); return;
  }
  if (b.id === 'editgo') { editing = true; render(); scrollTo(0, 0); return; }
  if (b.id === 'edone') { editing = false; render(); scrollTo(0, 0); return; }
  if (b.id === 'ereset') {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to reset (history is kept)'; return; }
    const s = S(view), o = keyify(JSON.parse(JSON.stringify(ORIG))).find(x => x.id === view);
    const keep = new Set(o.blocks.flatMap(x => x[1]).map(it => it[7]));
    for (const it of s.blocks.flatMap(x => x[1])) if (!keep.has(it[7])) GONE[it[7]] = {name: it[1], sid: view, kind: it[4] || 'l'};
    for (const k of keep) delete GONE[k];
    s.blocks = o.blocks; keyify(PLAN); savePlan(); render(); return;
  }
  if (editing && b.dataset.mv) {
    const ed = b.closest('.ed'), list = S(view).blocks[+ed.dataset.b][1], i = +ed.dataset.x, j = i + +b.dataset.mv;
    if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; savePlan(); render(); }
    return;
  }
  if (editing && b.dataset.rm) {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap to confirm'; return; }
    const ed = b.closest('.ed'), list = S(view).blocks[+ed.dataset.b][1], it = list[+ed.dataset.x];
    GONE[it[7]] = {name: it[1], sid: view, kind: it[4] || 'l'};
    list.splice(+ed.dataset.x, 1); savePlan(); render(); return;
  }
  if (editing && b.dataset.add) {
    const list = S(view).blocks[+b.dataset.add][1];
    list.push(['•', 'New exercise', 3, '10', 'l', '', '', 'x' + Date.now().toString(36)]);
    keyify(PLAN); savePlan(); render();
    const eds = document.querySelectorAll('.ed'); const last = [...eds].filter(x => x.dataset.b === b.dataset.add).pop();
    if (last) { last.scrollIntoView({block: 'center'}); const n = last.querySelector('[data-e="1"]'); n.focus(); n.select(); }
    return;
  }
  if (b.classList.contains('hold')) {
    const row = b.closest('[data-k]');
    startHold(+b.dataset.sec, {sides: !!b.dataset.sides || (row && (/e$/.test(EX[row.dataset.k].it[3]) || /^SL\b/.test(EX[row.dataset.k].name))), onDone: row ? () => {
      markDone(row.dataset.k, +row.dataset.i, focus >= 0 ? null : row, true);
      if (focus >= 0) render();
    } : null});
    return;
  }
  if (b.dataset.m) {
    const t = today(), m = mob.get(t) || {date: t, done: {}}; m.done = m.done || {};
    m.done[b.dataset.m] = !m.done[b.dataset.m]; mob.set(t, m); persist();
    if (mobDone(t) === DAILY.length && m.done[b.dataset.m] && !reduced()) confetti();
    render(); return;
  }
  if (b.dataset.sum) { summaryId = b.dataset.sum; location.hash = '#summary'; return; }
  if (b.dataset.del) {
    if (b.dataset.sure) { logs.delete(b.dataset.del); persist(); render(); } else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; }
    return;
  }
  if (b.id === 'csv') { shareFile('workouts-' + today() + '.csv', 'text/csv', csv()); return; }
  if (b.id === 'backup') { shareFile('workout-backup-' + today() + '.json', 'application/json', JSON.stringify({logs: [...logs.values()], mob: [...mob.values()]})); return; }
  if (b.id === 'sharesum') { shareSummary(); return; }
  if (b.id === 'focusgo') {
    audio(); wake(true);
    const st = steps(S(view)); focus = Math.max(0, st.findIndex(p => !((active.sets[p.it.key] || [])[p.i] || {}).d));
    if (focus < 0) focus = 0;
    render(); scrollTo(0, 0); return;
  }
  if (b.id === 'fexit') { focus = -1; wake(false); render(); scrollTo(0, 0); return; }
  if (b.id === 'fprev') { focus = Math.max(0, focus - 1); render(); return; }
  if (b.id === 'fskip' || b.id === 'fdone') {
    const st = steps(S(view)), p = st[focus];
    if (b.id === 'fdone') { const v = (active.sets[p.it.key] || [])[p.i]; if (!v || !v.d) markDone(p.it.key, p.i, null, true); }
    if (focus + 1 >= st.length) {
      if (!finishWorkout()) { focus = -1; render(); }
      return;
    }
    focus++; render(); scrollTo(0, 0); return;
  }
  if (b.id === 'finish') {
    if (!finishWorkout()) b.textContent = 'Log at least one set first';
    return;
  }
  if (b.id === 'discard') {
    if (b.dataset.sure) { logs.delete(active.id); persist(); active = null; location.hash = '#home'; } else { b.dataset.sure = '1'; b.textContent = 'Tap again to discard'; }
    return;
  }
  if (b.classList.contains('ck')) {
    const row = b.closest('[data-k]'); if (!row || !active) return;
    markDone(row.dataset.k, +row.dataset.i, row);
  }
});

const rest = $('rest');
function startRest() { restT = Date.now(); rest.hidden = false; clearInterval(restI); tick(); restI = setInterval(tick, 1000); }
function tick() { const s = Math.floor((Date.now() - restT) / 1000); rest.textContent = 'Rest ' + Math.floor(s / 60) + ':' + pad(s % 60) + '  ✕'; }
function hideRest() { clearInterval(restI); rest.hidden = true; }
rest.setAttribute('role', 'button'); rest.tabIndex = 0; rest.addEventListener('click', hideRest);

load();
render();

// check for a new version each time the app opens, and reload once when it arrives
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(r => {
    r.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || reloaded || focus >= 0 || (H && H.phase !== 'done')) return;
    reloaded = true; location.reload();
  });
}
}
