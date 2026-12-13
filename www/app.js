/* Core: routing, helpers, login, dashboard. Views register themselves in VIEWS. */
window.VIEWS = {};
const App = window.App = { me: null, route: 'home', arg: null, data: {}, timers: [] };
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const staff = () => App.me.role !== 'student';
const isAdmin = () => App.me.role === 'admin';
const D = t => App.data[t] || [];
const byId = (t, id) => D(t).find(x => x.id === id);
const nameOf = id => (byId('profiles', id) || {}).name || '-';
const students = () => D('profiles').filter(p => p.role === 'student' && p.active);
const coaches = () => D('profiles').filter(p => p.role !== 'student' && p.active);
const forMe = x => staff() || (!x.batch && !x.student) || x.batch === App.me.batch && !x.student || x.student === App.me.id;
const today = () => new Date().toLocaleDateString('en-CA');
const opt = (rows, val, label = 'name', blank) => (blank != null ? `<option value="">${blank}</option>` : '') + rows.map(r => `<option value="${esc(r.id)}" ${r.id === val ? 'selected' : ''}>${esc(r[label])}</option>`).join('');
const table = (heads, rows, empty = 'Nothing here yet.') => rows.length ? `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>` : `<p class="muted">${empty}</p>`;
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function go(route, arg = null) { App.route = route; App.arg = arg; App.state = {}; render(); window.scrollTo(0, 0); }
async function guard(fn) { try { await fn(); } catch (e) { toast(e.message || String(e)); console.error(e); } }
/* actions: elements with data-a="name" call App.actions[name](id, element) */
App.actions = { go: (id) => go(id), open: (id, el) => go(el.dataset.r, id), logout: async () => { await DB.logout(); App.me = null; render(); },
  del: async (id, el) => { if (confirm('Delete this item?')) await DB.remove(el.dataset.t, id); } };
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el) guard(() => App.actions[el.dataset.a](el.dataset.id, el)); });
const del = (t, id) => `<button class="link danger" data-a="del" data-t="${t}" data-id="${esc(id)}">Delete</button>`;
/* forms: <form data-f="name"> calls App.forms[name](values, form) */
App.forms = {};
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, v = {};
  new FormData(f).forEach((val, k) => { v[k] = k in v ? [].concat(v[k], val) : val; });
  guard(async () => { await App.forms[f.dataset.f](v, f); });
});

const TABLES = ['profiles', 'batches', 'classes', 'attendance', 'fees', 'announcements', 'puzzles', 'homework', 'attempts', 'studies', 'openings', 'drills', 'games', 'tournaments', 'entries', 'rooms', 'messages', 'contacts'];
async function loadAll() { const r = await Promise.all(TABLES.map(t => DB.list(t))); TABLES.forEach((t, i) => App.data[t] = r[i]); const me = byId('profiles', App.me.id); if (me) App.me = me; }

const NAV = [['home', '🏠 Home'], ['train', '🧩 Homework'], ['classroom', '🎓 Classroom'], ['play', '♟ Play'], ['tournaments', '🏆 Tournaments'], ['studies', '📚 Study'], ['openings', '📖 Openings'], ['analysis', '🔍 Analysis'], ['manage', '🗂 Academy']];

let painting = false, again = false;
async function render(fromSync) {
  if (painting) { again = true; return; }
  painting = true;
  try {
    const root = $('#app');
    if (!App.me) {
      root.innerHTML = `<form class="login card" data-f="login"><img src="logo.png" alt=""><h1>${esc(CONFIG.academyName)}</h1>
        <input name="u" placeholder="Username" autocomplete="username" required><input name="p" type="password" placeholder="Password" autocomplete="current-password" required><button>Log in</button><p class="muted"><a href="licenses.txt" target="_blank" rel="noopener">Open-source licences</a></p>
        ${DB.live ? '' : '<p class="muted">Demo mode. Users: <b>admin</b>, <b>coach</b>, <b>student</b>, <b>student2</b>. Password: <b>demo123</b></p>'}</form>`;
      return;
    }
    await loadAll();
    // do not wipe a form the user is typing into when remote data changes
    const a = document.activeElement;
    if (fromSync && a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && root.contains(a)) return;
    App.timers.forEach(clearInterval); App.timers = [];
    root.innerHTML = `<header><b class="brand"><img src="logo.png" alt="">${esc(CONFIG.academyName)}</b><span>${esc(App.me.name)} · ${esc(App.me.role)} <button class="link" data-a="password">Change password</button> <button class="link" data-a="logout">Log out</button></span></header>
      <nav>${NAV.map(([r, l]) => `<button class="${App.route === r ? 'on' : ''}" data-a="go" data-id="${r}">${l}</button>`).join('')}</nav><main></main>`;
    VIEWS[App.route]($('main'), App.arg);
    const on = $('nav .on'); if (on) $('nav').scrollLeft = on.offsetLeft - 80;
  } catch (e) { console.error(e); toast(e.message); }
  finally { painting = false; if (again) { again = false; render(true); } }
}

App.forms.login = async v => { App.me = await DB.login(v.u.trim().toLowerCase(), v.p); App.route = 'home'; App.state = {}; render(); };

VIEWS.home = m => {
  const me = App.me, news = D('announcements').slice().sort((a, b) => b.at - a.at).slice(0, 5);
  const classes = D('classes').filter(c => forMe(c) && c.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5);
  let stats;
  if (me.role === 'student') {
    const hw = D('homework').filter(forMe), ids = [...new Set(hw.flatMap(h => h.puzzles))], solved = ids.filter(i => D('attempts').some(a => a.owner === me.id && a.puzzle === i && a.correct));
    const att = D('attendance').filter(a => a.student === me.id), due = D('fees').filter(f => f.student === me.id && !f.paid).reduce((s, f) => s + +f.amount, 0);
    stats = [['Rating', ratings()[me.id] || 1200], ['Pending puzzles', ids.length - solved.length], ['Attendance', att.length ? Math.round(100 * att.filter(a => a.present).length / att.length) + '%' : '-'], ['Fees due', '₹' + due]];
  } else stats = [['Students', students().length], ['Batches', D('batches').length], ['Homework sets', D('homework').length], isAdmin() ? ['Fees pending', '₹' + D('fees').filter(f => !f.paid).reduce((s, f) => s + +f.amount, 0)] : ['Puzzles', D('puzzles').length]];
  m.innerHTML = `<div class="stats">${stats.map(([l, v]) => `<div class="card"><small>${l}</small><h2>${v}</h2></div>`).join('')}</div>
    <div class="cols"><div class="card"><h3>Upcoming classes</h3>${table(['Date', 'Time', 'Class', 'Link'], classes.map(c => [esc(c.date), esc(c.time), esc(c.title), /^https:\/\//.test(c.link || '') ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">Join</a>` : '-']))}</div>
    <div class="card"><h3>Announcements</h3>${news.map(n => `<p>${esc(n.text)}<br><small class="muted">${new Date(n.at).toLocaleDateString('en-IN')}</small> ${staff() ? del('announcements', n.id) : ''}</p>`).join('') || '<p class="muted">No announcements.</p>'}
    ${staff() ? '<form data-f="announce" class="row"><input name="text" placeholder="New announcement" required><button>Post</button></form>' : ''}</div></div>`;
};
App.forms.announce = v => DB.save('announcements', { text: v.text, at: Date.now() });

/* Elo ratings recalculated from all finished rated games */
function ratings() {
  const R = {};
  D('games').filter(g => g.result && g.result !== '*' && g.white && g.black && g.white !== g.black && g.moves.length > 1).sort((a, b) => a.ended - b.ended).forEach(g => {
    const w = R[g.white] || 1200, b = R[g.black] || 1200, s = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5, d = Math.round(32 * (s - 1 / (1 + 10 ** ((b - w) / 400))));
    R[g.white] = w + d; R[g.black] = b - d;
  });
  return R;
}

window.addEventListener('load', () => guard(async () => {
  document.title = CONFIG.academyName;
  App.me = await DB.init(); App.state = {};
  DB.onChange(() => render(true));
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.Capacitor) navigator.serviceWorker.register('sw.js');
}));
