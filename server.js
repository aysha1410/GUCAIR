const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const SECRET = process.env.TOKEN_SECRET || 'dev-secret-change-me';
const STORE = path.join(__dirname, 'data', 'store.json');

// ---------- tiny JSON store (swap for Postgres/MongoDB in production) ----------
const load = () => { try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch { return { assessments: [], applications: [], messages: [] }; } };
const save = (db) => { fs.mkdirSync(path.dirname(STORE), { recursive: true }); fs.writeFileSync(STORE, JSON.stringify(db, null, 2)); };

// ---------- demo content (replace with real consortium data) ----------
const members = [
  { id: 1, name: 'Northgate Institute of Technology', country: 'Canada', region: 'Americas', focus: 'AI curriculum design', joined: 2023 },
  { id: 2, name: 'Meridian University', country: 'Brazil', region: 'Americas', focus: 'Responsible AI policy', joined: 2023 },
  { id: 3, name: 'Eastbridge University', country: 'United Kingdom', region: 'Europe', focus: 'AI ethics and governance', joined: 2022 },
  { id: 4, name: 'Lakeshore Technical University', country: 'Germany', region: 'Europe', focus: 'Industry AI labs', joined: 2024 },
  { id: 5, name: 'Savanna Federal University', country: 'Kenya', region: 'Africa', focus: 'AI for agriculture and health', joined: 2024 },
  { id: 6, name: 'Cape Meridian College', country: 'South Africa', region: 'Africa', focus: 'Faculty AI training', joined: 2023 },
  { id: 7, name: 'Delta River University', country: 'Bangladesh', region: 'Asia-Pacific', focus: 'AI skills for graduates', joined: 2024 },
  { id: 8, name: 'Harbourlight University', country: 'Australia', region: 'Asia-Pacific', focus: 'Research data infrastructure', joined: 2022 }
];
const events = [
  { id: 1, title: 'Faculty AI Literacy Bootcamp', date: '2027-01-20', mode: 'Online', summary: 'Four-week hands-on programme for teaching staff.' },
  { id: 2, title: 'Responsible AI in Admissions and Assessment', date: '2027-02-18', mode: 'Online', summary: 'Case studies on fairness, transparency and appeals.' },
  { id: 3, title: 'Annual Consortium Summit', date: '2027-04-08', mode: 'In person, Nairobi', summary: 'Members share readiness results and joint projects.' }
];
const resources = [
  { id: 1, title: 'Campus AI Policy Starter Kit', type: 'Template', pillar: 'Governance', summary: 'Editable policy covering acceptable use, data and academic integrity.' },
  { id: 2, title: 'AI Across the Curriculum Framework', type: 'Guide', pillar: 'Curriculum', summary: 'Map AI competencies to every programme level.' },
  { id: 3, title: 'Compute and Data Readiness Checklist', type: 'Checklist', pillar: 'Infrastructure', summary: 'What your campus needs before launching AI courses and research.' },
  { id: 4, title: 'Institutional AI Strategy Canvas', type: 'Workshop', pillar: 'Strategy', summary: 'One-page canvas for leadership planning sessions.' }
];

// ---------- assessment (scored on the server so results can't be tampered with) ----------
const pillars = ['Strategy', 'Curriculum', 'Infrastructure', 'Governance'];
const questions = [
  { id: 'q1', pillar: 'Strategy', text: 'Does your university have a written AI strategy?', options: ['No plan', 'Under discussion', 'Drafted', 'Approved and funded'] },
  { id: 'q2', pillar: 'Strategy', text: 'Who leads AI decisions on campus?', options: ['Nobody', 'Individual departments', 'A committee', 'A senior leader with budget'] },
  { id: 'q3', pillar: 'Curriculum', text: 'How many programmes teach AI skills?', options: ['None', 'One or two', 'Several', 'Most programmes'] },
  { id: 'q4', pillar: 'Curriculum', text: 'How prepared are faculty to teach with AI?', options: ['Not trained', 'A few trained', 'Many trained', 'Ongoing training for all'] },
  { id: 'q5', pillar: 'Infrastructure', text: 'Do students and researchers have access to compute?', options: ['No access', 'Personal devices only', 'Shared lab or cloud credits', 'Dedicated GPU or cloud platform'] },
  { id: 'q6', pillar: 'Infrastructure', text: 'How well managed is your research and campus data?', options: ['Scattered', 'Partly organised', 'Central catalogue', 'Governed and shareable'] },
  { id: 'q7', pillar: 'Governance', text: 'Is there a policy for AI use in teaching and assessment?', options: ['None', 'Informal guidance', 'Published policy', 'Policy with training and review'] },
  { id: 'q8', pillar: 'Governance', text: 'Do you review AI tools for privacy, bias and security?', options: ['Never', 'Occasionally', 'Standard process', 'Process with audits'] }
];
const levelFor = (p) => p >= 80 ? 'Leading' : p >= 55 ? 'Advancing' : p >= 30 ? 'Developing' : 'Beginning';
const nextStep = { Strategy: 'Run the Strategy Canvas workshop with senior leaders.', Curriculum: 'Start with faculty training, then map skills to programmes.', Infrastructure: 'Use the Compute and Data Checklist to find your biggest gap.', Governance: 'Adopt the Policy Starter Kit and set a yearly review.' };

// ---------- helpers ----------
const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const sign = (payload) => { const b = Buffer.from(JSON.stringify(payload)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); };
const verify = (t) => { try { const [b, s] = t.split('.'); const ok = crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); if (s.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(ok))) return false; return JSON.parse(Buffer.from(b, 'base64url').toString()).exp > Date.now(); } catch { return false; } };
const hits = new Map();
const limit = (max, ms) => (req, res, next) => { const k = req.ip + req.path, n = Date.now(); const a = (hits.get(k) || []).filter(t => n - t < ms); a.push(n); hits.set(k, a); a.length > max ? res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' }) : next(); };
const auth = (req, res, next) => verify((req.headers.authorization || '').replace('Bearer ', '')) ? next() : res.status(401).json({ error: 'Please sign in as admin.' });

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }); next(); });
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_, res) => res.json({ ok: true }));
app.get('/api/members', (req, res) => {
  const q = clean(req.query.q, 60).toLowerCase(), r = clean(req.query.region, 30);
  res.json(members.filter(m => (!r || m.region === r) && (!q || (m.name + m.country + m.focus).toLowerCase().includes(q))));
});
app.get('/api/events', (_, res) => res.json(events));
app.get('/api/resources', (_, res) => res.json(resources));
app.get('/api/assessment/questions', (_, res) => res.json(questions));

app.post('/api/assessment', limit(10, 60000), (req, res) => {
  const answers = req.body.answers || {};
  const totals = Object.fromEntries(pillars.map(p => [p, { got: 0, max: 0 }]));
  for (const q of questions) {
    const a = Number(answers[q.id]);
    if (!Number.isInteger(a) || a < 0 || a > 3) return res.status(400).json({ error: 'Please answer every question.' });
    totals[q.pillar].got += a; totals[q.pillar].max += 3;
  }
  const byPillar = pillars.map(p => ({ pillar: p, percent: Math.round(100 * totals[p].got / totals[p].max) }));
  const overall = Math.round(byPillar.reduce((s, p) => s + p.percent, 0) / pillars.length);
  const weakest = [...byPillar].sort((a, b) => a.percent - b.percent)[0].pillar;
  const result = { overall, level: levelFor(overall), byPillar, weakest, nextStep: nextStep[weakest] };
  const db = load();
  db.assessments.push({ at: new Date().toISOString(), university: clean(req.body.university, 120), overall, level: result.level, byPillar });
  save(db);
  res.json(result);
});

const collect = (kind, fields, required) => [limit(5, 60000), (req, res) => {
  const rec = { at: new Date().toISOString() };
  for (const [f, max] of Object.entries(fields)) rec[f] = clean(req.body[f], max);
  for (const f of required) if (!rec[f]) return res.status(400).json({ error: `Please fill in: ${f}.` });
  if (!emailOk(rec.email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const db = load(); db[kind].push(rec); save(db);
  res.status(201).json({ ok: true });
}];
app.post('/api/join', ...collect('applications', { university: 120, country: 60, contact: 80, email: 120, motivation: 800 }, ['university', 'country', 'contact', 'email']));
app.post('/api/contact', ...collect('messages', { name: 80, email: 120, message: 1000 }, ['name', 'email', 'message']));

app.post('/api/admin/login', limit(5, 60000), (req, res) => {
  const a = Buffer.from(String(req.body.password || '')), b = Buffer.from(ADMIN_PASSWORD);
  a.length === b.length && crypto.timingSafeEqual(a, b) ? res.json({ token: sign({ exp: Date.now() + 8 * 3600e3 }) }) : res.status(401).json({ error: 'Wrong password.' });
});
app.get('/api/admin/data', auth, (_, res) => res.json(load()));

app.use('/api', (_, res) => res.status(404).json({ error: 'Not found.' }));
app.listen(PORT, () => console.log(`GUCAIR running on http://localhost:${PORT}`));