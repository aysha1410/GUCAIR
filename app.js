const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) k === 'class' ? n.className = v : n.setAttribute(k, v); kids.flat().forEach(c => n.append(c)); return n; };
const api = async (url, opts = {}) => {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
};
const say = (form, text, ok) => { const m = $('.msg', form); m.textContent = text; m.className = 'msg ' + (ok ? 'ok' : 'err'); };

// gauge
const setGauge = (n, label) => { $('#gArc').setAttribute('stroke-dasharray', `${n} 100`); $('#gNum').textContent = n; $('#gLvl').textContent = label; };

// members
let t;
const loadMembers = async () => {
  const q = encodeURIComponent($('#mq').value), r = encodeURIComponent($('#mr').value);
  const box = $('#memberList');
  try {
    const list = await api(`/api/members?q=${q}&region=${r}`);
    box.replaceChildren(...(list.length ? list.map(m => el('article', { class: 'card' }, el('h3', {}, m.name), el('p', {}, `${m.country}, ${m.region}`), el('p', {}, m.focus), el('span', { class: 'tag' }, `Member since ${m.joined}`))) : [el('p', { class: 'muted' }, 'No members match. Try a different search or region.')]));
  } catch (e) { box.textContent = e.message; }
};
$('#mq').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadMembers, 250); });
$('#mr').addEventListener('change', loadMembers);

// resources + events
api('/api/resources').then(l => $('#resList').replaceChildren(...l.map(r => el('article', { class: 'card' }, el('span', { class: 'tag' }, `${r.type}, ${r.pillar}`), el('h3', {}, r.title), el('p', {}, r.summary))))).catch(() => {});
api('/api/events').then(l => $('#evList').replaceChildren(...l.map(e => el('li', {}, el('time', { datetime: e.date }, new Date(e.date + 'T00:00').toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })), el('div', {}, el('h3', {}, e.title), el('p', { class: 'muted' }, `${e.mode}. ${e.summary}`)))))).catch(() => {});

// assessment
api('/api/assessment/questions').then(qs => {
  $('#qs').replaceChildren(...qs.map((q, i) => el('fieldset', {}, el('legend', {}, `${i + 1}. ${q.text} `, el('span', { class: 'pill' }, `(${q.pillar})`)),
    ...q.options.map((o, v) => el('label', { class: 'opt' }, el('input', { type: 'radio', name: q.id, value: v }), o)))));
}).catch(e => { $('#qs').textContent = e.message; });

$('#quiz').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, fd = new FormData(f), answers = {};
  for (const [k, v] of fd) if (/^q\d+$/.test(k)) answers[k] = Number(v);
  try {
    const r = await api('/api/assessment', { method: 'POST', body: JSON.stringify({ university: fd.get('university'), answers }) });
    say(f, '', true); setGauge(r.overall, r.level + ' readiness');
    const box = $('#result');
    box.replaceChildren(el('h3', {}, `${r.level}: ${r.overall} out of 100`),
      ...r.byPillar.flatMap(p => [el('div', {}, `${p.pillar}: ${p.percent}%`), el('div', { class: 'bar' }, el('i', { style: `width:${p.percent}%` }))]),
      el('p', {}, el('strong', {}, `Focus on ${r.weakest} first. `), r.nextStep), el('a', { class: 'btn small', href: '#join' }, 'Join to get support'));
    box.hidden = false; box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) { say(f, e.message); }
});

// forms
const wire = (id, url, done) => $(id).addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target;
  try { await api(url, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(f))) }); f.reset(); say(f, done, true); }
  catch (e) { say(f, e.message); }
});
wire('#joinForm', '/api/join', 'Application sent. We will email you within five working days.');
wire('#contactForm', '/api/contact', 'Message sent. Thank you.');

// admin (open with #admin)
let token = '';
const showAdmin = () => { const on = location.hash === '#admin'; $('#admin').hidden = !on; if (on) $('#admin').scrollIntoView(); };
window.addEventListener('hashchange', showAdmin); showAdmin();
const table = (title, rows, cols) => el('div', {}, el('h3', {}, `${title} (${rows.length})`),
  el('table', {}, el('thead', {}, el('tr', {}, ...cols.map(c => el('th', {}, c)))), el('tbody', {}, ...rows.slice().reverse().map(r => el('tr', {}, ...cols.map(c => el('td', {}, String(r[c] ?? '')))))))); 
$('#loginForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target;
  try {
    token = (await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: new FormData(f).get('password') }) })).token;
    const d = await api('/api/admin/data', { headers: { Authorization: 'Bearer ' + token } });
    f.hidden = true; const box = $('#adminData'); box.hidden = false;
    box.replaceChildren(table('Applications', d.applications, ['at', 'university', 'country', 'contact', 'email', 'motivation']), table('Assessments', d.assessments, ['at', 'university', 'overall', 'level']), table('Messages', d.messages, ['at', 'name', 'email', 'message']));
  } catch (e) { say(f, e.message); }
});