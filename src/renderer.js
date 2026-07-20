import { ACTIVITIES } from './data.js';
import { TEACHER_EMAIL, CHAPTER, SUBMIT_URL } from './data.js';
import { playClick, playCorrect, playWrong, playComplete, playSubmit } from './sounds.js';
import { fireConfetti } from './particles.js';

const LS_KEY = 'ch10-exam-v3';

/* helpers */
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const shuffle = a => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function hashCode(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36).toUpperCase(); }

/* state */
export const state = {
  name: '', cls: '',
  answers: {},
  order: {},
  touched: {},
  startedAt: null,
  submittedAt: null,
  results: null
};

function maxOf(act) {
  switch (act.type) {
    case 'mcq': case 'choose': case 'multi': return act.questions.length;
    case 'connect': return act.left.length;
    case 'sort': return act.cards.length;
    case 'order': return act.items.length;
  }
  return 0;
}
export const TOTAL_MAX = ACTIVITIES.reduce((s, a) => s + maxOf(a), 0);

/* ====== State persistence ====== */
export function commit() { save(); updateProgress(); }

function save() {
  state.name = $('#stName').value;
  state.cls = $('#stClass').value;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      name: state.name, cls: state.cls,
      answers: state.answers, order: state.order,
      touched: state.touched,
      startedAt: state.startedAt, submittedAt: state.submittedAt,
      results: state.results
    }));
  } catch (e) { }
}

export function restore() {
  let d;
  try { d = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { return; }
  if (!d) return;
  state.name = d.name || '';
  state.cls = d.cls || '';
  state.answers = d.answers || {};
  state.order = d.order || {};
  state.touched = d.touched || {};
  state.startedAt = d.startedAt || null;
  state.submittedAt = d.submittedAt || null;
  state.results = d.results || null;
  $('#stName').value = state.name;
  $('#stClass').value = state.cls || '';

  ACTIVITIES.forEach(act => {
    if (act.type === 'mcq' || act.type === 'choose') {
      const a = state.answers[act.id] || {};
      Object.entries(a).forEach(([qi, oi]) => {
        const inp = document.querySelector(`input[name="${act.id}_q${qi}"][value="${oi}"]`);
        if (inp) { inp.checked = true; inp.closest('.opt').classList.add('sel'); }
      });
    } else if (act.type === 'multi') {
      const a = state.answers[act.id] || {};
      Object.entries(a).forEach(([qi, arr]) => {
        (arr || []).forEach(oi => {
          const cb = document.querySelector(`input[name="${act.id}_q${qi}"][value="${oi}"]`);
          if (cb) { cb.checked = true; cb.closest('.opt').classList.add('sel'); }
        });
      });
    } else if (act.type === 'connect') { refreshConnect(act); } 
    else if (act.type === 'sort') {
      const a = state.answers[act.id] || {};
      Object.entries(a).forEach(([cid, bid]) => {
        const chip = act._tray.parentElement.querySelector(`.chip-card[data-cid="${cid}"][data-act="${act.id}"]`);
        const bucket = act._buckets.querySelector(`.bucket[data-bid="${bid}"]`);
        if (chip && bucket) bucket.querySelector('.bbody').append(chip);
      });
      updateTrayEmpty(act._tray);
    } else if (act.type === 'order') { paintOrder(act); }
  });
}

/* ====== Progress ====== */
function countAnswered() {
  let c = 0;
  ACTIVITIES.forEach(act => {
    const a = state.answers[act.id] || {};
    if (act.type === 'mcq' || act.type === 'choose' || act.type === 'multi') c += Object.keys(a).length;
    else if (act.type === 'connect') c += Object.keys(a).length;
    else if (act.type === 'sort') c += Object.keys(a).length;
    else if (act.type === 'order') c += state.touched[act.id] ? act.items.length : 0;
  });
  return c;
}

export function updateProgress() {
  const c = Math.min(countAnswered(), TOTAL_MAX);
  const pct = TOTAL_MAX ? c / TOTAL_MAX : 0;
  $('#progText').textContent = Math.round(pct * 100) + '%';
  $('#progCount').textContent = c + ' / ' + TOTAL_MAX;
  const circ = $('#progCircle');
  if (circ) {
    const len = 326.7;
    circ.style.strokeDashoffset = len - (len * pct);
  }
}

/* ====== Toast ====== */
let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.className = 'toast', 3200);
}

/* ====== Grading ====== */
function gradeActivity(act) {
  const det = [];
  let score = 0;
  if (act.type === 'mcq' || act.type === 'choose') {
    const a = state.answers[act.id] || {};
    act.questions.forEach((qd, qi) => {
      const chosen = a[qi];
      const ok = chosen === qd.correct;
      if (ok) score++;
      det.push({ label: qd.q, student: chosen != null ? qd.options[chosen] : '— لم يُجب —', correct: qd.options[qd.correct], ok });
    });
  } else if (act.type === 'connect') {
    const a = state.answers[act.id] || {};
    const rmap = Object.fromEntries(act.right.map(r => [r.id, r.text]));
    const lmap = Object.fromEntries(act.left.map(l => [l.id, l.text]));
    act.left.forEach(l => {
      const chosen = a[l.id];
      const ok = chosen === act.solution[l.id];
      if (ok) score++;
      det.push({ label: lmap[l.id], student: chosen ? rmap[chosen] : '— لم يُوصل —', correct: rmap[act.solution[l.id]], ok });
    });
  } else if (act.type === 'sort') {
    const a = state.answers[act.id] || {};
    const blab = Object.fromEntries(act.buckets.map(b => [b.id, b.label]));
    act.cards.forEach(c => {
      const chosen = a[c.id];
      const ok = chosen === c.correct;
      if (ok) score++;
      det.push({ label: c.text, student: chosen ? blab[chosen] : '— لم يُصنَّف —', correct: blab[c.correct], ok });
    });
  } else if (act.type === 'order') {
    const cur = state.order[act.id] || [];
    const byId = Object.fromEntries(act.items.map((i, idx) => [i.id, { text: i.text, pos: idx }]));
    cur.forEach((id, idx) => {
      const ok = byId[id].pos === idx;
      if (ok) score++;
      det.push({ label: 'الموضع ' + (idx + 1), student: byId[id].text, correct: 'العنصر رقم ' + (byId[id].pos + 1) + ' في الترتيب الصحيح', ok });
    });
  } else if (act.type === 'multi') {
    const a = state.answers[act.id] || {};
    act.questions.forEach((qd, qi) => {
      const chosen = a[qi] || [];
      const correct = (qd.correct || []).slice().sort((x, y) => x - y);
      const cs = chosen.slice().sort((x, y) => x - y);
      const ok = cs.length === correct.length && cs.every((v, i) => v === correct[i]);
      if (ok) score++;
      det.push({
        label: qd.q,
        student: chosen.length ? chosen.map(i => qd.options[i]).join('، ') : '— لم يُختر —',
        correct: correct.map(i => qd.options[i]).join('، '),
        ok
      });
    });
  }
  return { score, max: maxOf(act), details: det };
}

function gradeAll() {
  const per = {};
  let total = 0;
  ACTIVITIES.forEach(act => { const g = gradeActivity(act); per[act.id] = g; total += g.score; });
  return { per, total, max: TOTAL_MAX };
}

/* ====== Show result ====== */
function showResult() {
  const r = state.results || gradeAll();
  $('#result').style.display = 'block';
  $('#finalScore').textContent = r.total;
  $('#scoreOf').textContent = 'من ' + r.max;

  const ring = $('#resultRing');
  const deg = r.max ? (r.total / r.max) * 360 : 0;
  ring.style.background = `conic-gradient(var(--red) ${deg}deg, var(--line) 0deg)`;

  $('#scoreBreakdown').innerHTML = ACTIVITIES.map(act => {
    const g = r.per[act.id];
    const pct = g.max ? (g.score / g.max) * 100 : 0;
    return `<li><span>${act.icon} ${esc(act.title.replace(/^النشاط \d+: /, ''))}</span>
      <span class="bar"><i style="width:0%"></i></span><b>${g.score}/${g.max}</b></li>`;
  }).join('');
  // animate bars after render
  requestAnimationFrame(() => {
    $('#scoreBreakdown').querySelectorAll('.bar i').forEach((bar, i) => {
      const g = r.per[ACTIVITIES[i].id];
      const pct = g.max ? (g.score / g.max) * 100 : 0;
      setTimeout(() => bar.style.width = pct + '%', 100 + i * 80);
    });
  });

  const code = hashCode(state.name + state.cls + r.total + new Date().toDateString());
  $('#verifyCode').textContent = 'رمز التحقق للمعلم: ' + code;
  $('#result').scrollIntoView({ behavior: 'smooth' });
  fireConfetti(100);
  playComplete();
}

function lockExam() {
  document.querySelectorAll('input,select,.chip-card,.order-item button,.node')
    .forEach(e => { e.disabled = true; e.style.pointerEvents = 'none'; });
  const fb = $('#finishBtn');
  fb.disabled = true;
  fb.textContent = '✅ تم إرسال هذا الاختبار';
  $('#resetBtn').disabled = true;
}

/* ====== Submission ====== */
function reportHTML() {
  const r = state.results || gradeAll();
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ' — ' + now.toLocaleTimeString('ar-EG');
  const code = hashCode(state.name + state.cls + r.total + now.toDateString());
  const sections = ACTIVITIES.map(act => {
    const g = r.per[act.id];
    const rows = g.details.map(d =>
      `<tr><td>${d.ok ? '✅' : '❌'}</td><td>${esc(d.label)}</td>
      <td>${esc(d.student)}</td><td style="color:#15803d">${esc(d.correct)}</td></tr>`
    ).join('');
    return `<h3>${act.icon} ${esc(act.title.replace(/^النشاط \d+: /, ''))} — <span style="color:#dc2626">${g.score} / ${g.max}</span></h3>
      <table><tr><th style="width:34px"></th><th>السؤال / الموقف</th><th>إجابة الطالب</th><th>الصحيح</th></tr>${rows}</table>`;
  }).join('');
  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>تقرير ${esc(state.name)}</title>
  <style>body{font-family:'Cairo',Tahoma,sans-serif;max-width:820px;margin:20px auto;padding:0 16px;color:#1f2937;line-height:1.8}
  h1{color:#991b1b;border-bottom:3px solid #dc2626;padding-bottom:8px;font-size:1.3rem}
  .meta{background:#fee2e2;border:1px solid #f87171;border-radius:10px;padding:12px 16px;margin:12px 0}
  .meta b{color:#991b1b} h3{color:#991b1b;margin-top:22px;font-size:1rem}
  table{width:100%;border-collapse:collapse;font-size:.84rem;margin-top:6px}
  th,td{border:1px solid #d1d5db;padding:6px 10px;text-align:right;vertical-align:top} th{background:#f3f4f6}
  .total{font-size:1.2rem;font-weight:900;background:#fee2e2;border:2px solid #dc2626;border-radius:10px;padding:12px 16px;margin:14px 0;color:#991b1b}
  .verify{color:#6b7280;font-size:.8rem;text-align:center;margin-top:18px}</style></head><body>
  <h1>📄 تقرير نتائج — ${CHAPTER}: حقوق المستهلكين</h1>
  <div class="meta"><b>الطالب/ة:</b> ${esc(state.name)} &nbsp;|&nbsp; <b>الصف:</b> ${esc(state.cls)}<br>
  <b>تاريخ الإنجاز:</b> ${dateStr}<br><b>مدة الحل:</b> ${durationMinutes() || '—'} دقيقة تقريباً</div>
  <div class="total">النتيجة النهائية: ${r.total} من ${r.max}</div>
  ${sections}<div class="verify">رمز التحقق: ${code} — أُنشئ هذا التقرير تلقائياً.</div></body></html>`;
}

function durationMinutes() {
  if (!state.startedAt) return '';
  return Math.max(1, Math.round((Date.now() - new Date(state.startedAt).getTime()) / 60000));
}

function downloadReport() {
  const blob = new Blob([reportHTML()], { type: 'text/html;charset=utf-8' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'تقرير-الفصل-العاشر-' + (state.name || 'طالب').replace(/\s+/g, '-') + '.html';
  document.body.append(a);
  a.click();
  a.remove();
  toast('✅ تم تحميل التقرير. أرفقه في Google Classroom إن لزم.', 'ok');
}

let sending = false;
function sendToTeacher() {
  if (!state.results) state.results = gradeAll();
  const name = $('#stName').value.trim(), cls = $('#stClass').value.trim();
  if (!name || !cls) { toast('⚠ اكتب اسمك واختر صفك أولاً.', 'err'); return; }

  const insideAppsScript = (typeof google !== 'undefined' && google.script);
  if (!insideAppsScript && !SUBMIT_URL) {
    toast('لا يوجد رابط إرسال — سيتم تحميل التقرير بدلاً من ذلك.', 'err');
    downloadReport();
    return;
  }
  if (sending) return;
  sending = true;

  const r = state.results, now = new Date();
  const btn = $('#sendBtn');
  btn.disabled = true;
  btn.textContent = '⏳ جارٍ الإرسال…';

  const payload = {
    name, cls, chapter: CHAPTER,
    auto: r.total, autoMax: r.max,
    scores: Object.fromEntries(ACTIVITIES.map(a => [a.id, r.per[a.id].score])),
    activities: ACTIVITIES.map(a => ({ id: a.id, title: a.title.replace(/^النشاط \d+: /, ''), score: r.per[a.id].score, max: r.per[a.id].max })),
    duration: durationMinutes(),
    verify: hashCode(name + cls + r.total + now.toDateString()),
    details: Object.fromEntries(ACTIVITIES.map(a => [a.id, r.per[a.id].details])),
    report: reportHTML()
  };

  const onOk = () => {
    state.submittedAt = new Date().toISOString();
    save();
    lockExam();
    btn.textContent = '✅ تم الإرسال للمعلم بنجاح';
    btn.style.background = 'var(--green)';
    toast('✅ وصلت إجاباتك للمعلم بنجاح!', 'ok');
    playSubmit();
  };
  const onErr = err => {
    sending = false;
    btn.disabled = false;
    btn.textContent = '📤 إعادة إرسال النتائج للمعلم';
    toast('⚠ تعذّر الإرسال: ' + ((err && err.message) || 'مشكلة اتصال') + ' — حمّل التقرير وأرفقه في Classroom.', 'err');
  };

  if (insideAppsScript) {
    google.script.run.withSuccessHandler(onOk).withFailureHandler(onErr).saveResults(payload);
  } else {
    fetch(SUBMIT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(onOk).catch(() => { state.submittedAt = new Date().toISOString(); save(); lockExam(); onOk(); });
  }
}

/* ====== Finish exam ====== */
function finishExam() {
  if (state.submittedAt) { toast('✅ تم إرسال اختبارك مسبقاً — لا يمكن الإرسال مجدداً.', 'ok'); return; }
  const name = $('#stName').value.trim(), cls = $('#stClass').value.trim();
  if (!name || !cls) { toast('⚠ اكتب اسمك واختر صفك في الأعلى أولاً.', 'err'); $('#stName').focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const un = TOTAL_MAX - Math.min(countAnswered(), TOTAL_MAX);
  if (un > 0) { toast('⚠ بقي ' + un + ' سؤالاً دون إجابة — أجب عن جميع الأسئلة أولاً.', 'err'); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (!confirm('سيتم إرسال إجاباتك للمعلم نهائياً ولا يمكن تعديلها.\nهل أنت متأكد؟')) return;

  state.results = gradeAll();
  showResult();
  sendToTeacher();
}

/* ====== Render activities ====== */
const host = $('#activities');

function activityShell(act) {
  const card = el('section', 'card');
  card.id = act.id;
  const h2 = el('h2');
  h2.innerHTML = `${act.icon} ${esc(act.title)} <span class="badge">${maxOf(act)} علامات</span>`;
  card.append(h2);
  card.append(el('p', '', esc(act.sub)));
  return card;
}

/* MCQs / choose */
function renderMCQ(act, card) {
  const wrap = el('div', 'q-wrap');
  const isChoose = act.type === 'choose';
  act.questions.forEach((qd, qi) => {
    const q = el('div', 'q');
    q.append(el('div', 'qhead', `<span class="qnum">${qi + 1}</span><span>${esc(qd.q)}</span>`));
    const opts = el('div', isChoose ? 'choose' : '');
    qd.options.forEach((txt, oi) => {
      const lab = el('label', 'opt');
      lab.dataset.qi = qi;
      lab.dataset.oi = oi;
      lab.innerHTML = `<input type="radio" name="${act.id}_q${qi}" value="${oi}">
                       <span>${esc(txt)}</span>${isChoose ? '' : `<span class="key">${['أ', 'ب', 'ج', 'د'][oi] || ''}</span>`}`;
      lab.querySelector('input').addEventListener('change', () => {
        opts.querySelectorAll('.opt').forEach(o => o.classList.remove('sel'));
        lab.classList.add('sel');
        (state.answers[act.id] ||= {})[qi] = oi;
        playClick();
        commit();
      });
      opts.append(lab);
    });
    q.append(opts);
    wrap.append(q);
  });
  card.append(wrap);
}

/* Multi (checkboxes) */
function renderMulti(act, card) {
  const wrap = el('div', 'q-wrap');
  act.questions.forEach((qd, qi) => {
    const q = el('div', 'q');
    q.append(el('div', 'qhead', `<span class="qnum">${qi + 1}</span><span>${esc(qd.q)}</span>`));
    qd.options.forEach((txt, oi) => {
      const lab = el('label', 'opt');
      lab.dataset.qi = qi;
      lab.dataset.oi = oi;
      lab.innerHTML = `<input type="checkbox" name="${act.id}_q${qi}" value="${oi}">
                       <span>${esc(txt)}</span>`;
      lab.querySelector('input').addEventListener('change', () => {
        lab.classList.toggle('sel');
        const a = (state.answers[act.id] ||= {});
        const arr = (a[qi] ||= []);
        const idx = arr.indexOf(oi);
        if (idx > -1) arr.splice(idx, 1);
        else arr.push(oi);
        if (arr.length === 0) delete a[qi];
        playClick();
        commit();
      });
      q.append(lab);
    });
    wrap.append(q);
  });
  card.append(wrap);
}

/* Connect */
let activeNode = null;

function renderConnect(act, card) {
  const box = el('div', 'connect');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const grid = el('div', 'cgrid');
  const mid = el('div', 'cmid', '◂ صِلْ ▸');

  const rightShuffled = shuffle(act.left);
  const leftShuffled = shuffle(act.right);

  const colRight = el('div', 'col-r'), colLeft = el('div', 'col-l');
  rightShuffled.forEach(it => colRight.append(makeNode(it, 'src')));
  leftShuffled.forEach(it => colLeft.append(makeNode(it, 'dst')));

  grid.append(colRight, mid, colLeft);
  box.append(svg, grid);
  card.append(box);

  function makeNode(it, role) {
    const n = el('div', 'node', `<span>${esc(it.text)}</span><i class="dot"></i>`);
    n.dataset.nid = it.id;
    n.dataset.role = role;
    n.addEventListener('click', () => onNodeClick(act, n));
    return n;
  }
  act._svg = svg;
  act._box = box;
  redrawConnect(act);
}

function onNodeClick(act, node) {
  const ans = state.answers[act.id] ||= {};
  const role = node.dataset.role, id = node.dataset.nid;
  const isLinked = role === 'src' ? !!ans[id] : Object.values(ans).includes(id);
  if (isLinked && (!activeNode || activeNode === node)) {
    if (role === 'src') delete ans[id];
    else for (const k in ans) if (ans[k] === id) delete ans[k];
    activeNode = null;
    refreshConnect(act);
    commit();
    return;
  }
  if (!activeNode) { activeNode = node; node.classList.add('active'); return; }
  if (activeNode.dataset.role === role) {
    activeNode.classList.remove('active');
    activeNode = node;
    node.classList.add('active');
    return;
  }
  const src = role === 'src' ? id : activeNode.dataset.nid;
  const dst = role === 'dst' ? id : activeNode.dataset.nid;
  delete ans[src];
  for (const k in ans) if (ans[k] === dst) delete ans[k];
  ans[src] = dst;
  activeNode.classList.remove('active');
  activeNode = null;
  refreshConnect(act);
  playClick();
  commit();
}

function refreshConnect(act) {
  const ans = state.answers[act.id] || {};
  act._box.querySelectorAll('.node').forEach(n => {
    const id = n.dataset.nid, role = n.dataset.role;
    const linked = role === 'src' ? !!ans[id] : Object.values(ans).includes(id);
    n.classList.toggle('linked', linked);
    n.classList.remove('active');
  });
  redrawConnect(act);
}

function redrawConnect(act) {
  const svg = act._svg, box = act._box;
  if (!svg) return;
  const ans = state.answers[act.id] || {};
  const br = box.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${br.width} ${br.height}`);
  svg.innerHTML = '';
  Object.entries(ans).forEach(([src, dst]) => {
    const sNode = box.querySelector(`.node[data-nid="${src}"]`);
    const dNode = box.querySelector(`.node[data-nid="${dst}"]`);
    if (!sNode || !dNode) return;
    const sr = sNode.getBoundingClientRect(), dr = dNode.getBoundingClientRect();
    const p1 = { x: sr.left - br.left, y: sr.top - br.top + sr.height / 2 };
    const p2 = { x: dr.right - br.left, y: dr.top - br.top + dr.height / 2 };
    const mx = (p1.x + p2.x) / 2;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#0891b2');
    path.setAttribute('stroke-width', '2.5');
    path.setAttribute('stroke-linecap', 'round');
    svg.append(path);
  });
}

/* Sort (drag & drop) */
function renderSort(act, card) {
  const tray = el('div', 'sort-tray');
  tray.dataset.zone = 'tray';
  tray.dataset.act = act.id;
  tray.append(el('span', 'empty', 'اسحب البطاقات إلى الصناديق ↓'));
  shuffle(act.cards).forEach(c => tray.append(makeCard(act, c)));

  const buckets = el('div', 'buckets');
  act.buckets.forEach(b => {
    const bk = el('div', 'bucket');
    bk.dataset.zone = 'bucket';
    bk.dataset.bid = b.id;
    bk.dataset.act = act.id;
    bk.dataset.tone = b.tone;
    bk.append(el('div', 'bhead', esc(b.label)));
    bk.append(el('div', 'bbody'));
    buckets.append(bk);
  });
  card.append(tray, buckets);
  act._tray = tray;
  act._buckets = buckets;
  updateTrayEmpty(tray);
}

function makeCard(act, c) {
  const chip = el('div', 'chip-card', `<span>${esc(c.text)}</span>`);
  chip.dataset.cid = c.id;
  chip.dataset.act = act.id;
  attachDrag(chip, act);
  return chip;
}

function updateTrayEmpty(tray) {
  const has = tray.querySelector('.chip-card');
  let e = tray.querySelector('.empty');
  if (has && e) e.remove();
  else if (!has && !e) tray.append(el('span', 'empty', 'كل البطاقات في الصناديق ✓'));
}

function attachDrag(chip, act) {
  let ghost = null, sx = 0, sy = 0, dragging = false;
  chip.addEventListener('pointerdown', e => {
    if (state.submittedAt) return;
    e.preventDefault();
    dragging = false;
    sx = e.clientX;
    sy = e.clientY;
    chip.setPointerCapture(e.pointerId);
    const move = ev => {
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      if (!dragging) {
        dragging = true;
        const r = chip.getBoundingClientRect();
        ghost = chip.cloneNode(true);
        ghost.classList.add('chip-ghost');
        ghost.style.width = r.width + 'px';
        document.body.append(ghost);
        chip.classList.add('dragging');
        ghost._ox = ev.clientX - r.left;
        ghost._oy = ev.clientY - r.top;
      }
      ghost.style.left = (ev.clientX - ghost._ox) + 'px';
      ghost.style.top = (ev.clientY - ghost._oy) + 'px';
      highlightZone(ev, act);
    };
    const up = ev => {
      chip.releasePointerCapture(e.pointerId);
      chip.removeEventListener('pointermove', move);
      chip.removeEventListener('pointerup', up);
      if (dragging) {
        const zone = zoneAt(ev, act);
        chip.classList.remove('dragging');
        if (ghost) ghost.remove();
        ghost = null;
        clearZoneHL(act);
        if (zone) {
          const body = zone.dataset.zone === 'bucket' ? zone.querySelector('.bbody') : zone;
          body.append(chip);
          updateTrayEmpty(act._tray);
          recordSort(act);
          playClick();
          commit();
        }
      }
      dragging = false;
    };
    chip.addEventListener('pointermove', move);
    chip.addEventListener('pointerup', up);
  });
}

function zonesOf(act) { return [act._tray, ...act._buckets.querySelectorAll('.bucket')]; }

function zoneAt(ev, act) {
  for (const z of zonesOf(act)) {
    const r = z.getBoundingClientRect();
    if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) return z;
  }
  return null;
}

function highlightZone(ev, act) { clearZoneHL(act); const z = zoneAt(ev, act); if (z) z.classList.add('over'); }

function clearZoneHL(act) { zonesOf(act).forEach(z => z.classList.remove('over')); }

function recordSort(act) {
  const ans = state.answers[act.id] = {};
  act._buckets.querySelectorAll('.bucket').forEach(bk => {
    bk.querySelectorAll('.chip-card').forEach(ch => ans[ch.dataset.cid] = bk.dataset.bid);
  });
}

/* Order (sequencing) */
function renderOrder(act, card) {
  const list = el('ol', 'order-list');
  list.dataset.act = act.id;
  const start = state.order[act.id] ? state.order[act.id] : shuffle(act.items.map(i => i.id));
  state.order[act.id] = start;
  card.append(list);
  act._list = list;
  paintOrder(act);
}

function paintOrder(act) {
  const list = act._list;
  list.innerHTML = '';
  const byId = Object.fromEntries(act.items.map(i => [i.id, i]));
  state.order[act.id].forEach((id, idx) => {
    const it = byId[id];
    const li = el('li', 'order-item');
    li.dataset.id = id;
    li.innerHTML = `<span class="rank">${idx + 1}</span><span class="otext">${esc(it.text)}</span>
      <span class="arrows">
        <button data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="لأعلى">▲</button>
        <button data-dir="1" ${idx === state.order[act.id].length - 1 ? 'disabled' : ''} aria-label="لأسفل">▼</button>
      </span>`;
    if (state.touched[act.id]) li.classList.add('moved');
    li.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      if (state.submittedAt) return;
      moveOrder(act, idx, +b.dataset.dir);
    }));
    list.append(li);
  });
}

function moveOrder(act, idx, dir) {
  const arr = state.order[act.id];
  const j = idx + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[idx], arr[j]] = [arr[j], arr[idx]];
  state.touched[act.id] = true;
  playClick();
  paintOrder(act);
  commit();
}

/* Router */
export function buildActivities() {
  ACTIVITIES.forEach(act => {
    const card = activityShell(act);
    host.append(card);
    if (act.type === 'mcq' || act.type === 'choose') renderMCQ(act, card);
    else if (act.type === 'multi') renderMulti(act, card);
    else if (act.type === 'connect') renderConnect(act, card);
    else if (act.type === 'sort') renderSort(act, card);
    else if (act.type === 'order') renderOrder(act, card);
  });
}

/* ====== Init ====== */
export function init({ CLASSES }) {
  const sel = $('#stClass');
  CLASSES.forEach(c => { const o = el('option'); o.value = c; o.textContent = c; sel.append(o); });

  $('#stName').addEventListener('input', commit);
  $('#stClass').addEventListener('change', () => { state.cls = $('#stClass').value; commit(); });

  $('#startBtn').addEventListener('click', () => {
    playClick();
    $('#splash').style.transition = 'opacity .5s, transform .5s';
    $('#splash').style.opacity = '0';
    $('#splash').style.transform = 'scale(1.1)';
    setTimeout(() => {
      $('#splash').style.display = 'none';
      $('#app').style.display = 'block';
      document.body.style.overflow = 'auto';
    }, 500);
  });

  $('#finishBtn').addEventListener('click', finishExam);
  $('#sendBtn').addEventListener('click', () => { if (!state.submittedAt) sendToTeacher(); else toast('✅ تم الإرسال مسبقاً.', 'ok'); });
  $('#dlBtn').addEventListener('click', downloadReport);
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('هل أنت متأكد؟ سيتم مسح كل إجاباتك نهائياً.')) return;
    localStorage.removeItem(LS_KEY);
    location.reload();
  });

  buildActivities();
  restore();
  $('#stClass').value = state.cls || '';
  if (!state.startedAt) { state.startedAt = new Date().toISOString(); save(); }
  updateProgress();
  if (state.submittedAt) { showResult(); lockExam(); }
  requestAnimationFrame(() => ACTIVITIES.forEach(a => { if (a.type === 'connect') redrawConnect(a); }));

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => ACTIVITIES.forEach(a => { if (a.type === 'connect') redrawConnect(a); }), 120);
  });
}
