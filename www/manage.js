/* Academy management: users, batches, schedule, attendance, fees */
VIEWS.manage = m => {
  const S = App.state;
  const tabs = staff() ? [['schedule', 'Schedule'], ['attendance', 'Attendance'], ['batches', 'Batches'], ...(isAdmin() ? [['users', 'Users'], ['fees', 'Fees']] : [])] : [['schedule', 'Schedule'], ['attendance', 'My attendance'], ['fees', 'My fees']];
  S.tab = S.tab || tabs[0][0];
  m.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button class="${S.tab === k ? 'on' : ''}" data-t2="${k}">${l}</button>`).join('')}</div><div id="tab"></div>`;
  m.querySelectorAll('[data-t2]').forEach(b => b.onclick = () => { S.tab = b.dataset.t2; render(); });
  TABS[S.tab]($('#tab', m), S);
};
const newestFirst = list => list.slice().reverse().sort((a, b) => (b.created || '').localeCompare(a.created || ''));
const batchName = id => id ? (byId('batches', id) || {}).name || '-' : 'Everyone';
const TABS = {
  schedule(m) {
    const rows = D('classes').filter(forMe).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    m.innerHTML = `<div class="card">${table(['Date', 'Time', 'Class', 'Batch', 'Coach', ''], rows.map(c => [esc(c.date), esc(c.time), esc(c.title), esc(batchName(c.batch)), esc(nameOf(c.coach)), staff() ? del('classes', c.id) : /^https:\/\//.test(c.link || '') ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">Join</a>` : '']))}</div>
    ${staff() ? `<form class="card" data-f="class"><h3>Schedule a class</h3><input name="title" placeholder="Title" required><div class="row"><input type="date" name="date" value="${today()}" required><input type="time" name="time" required></div><select name="batch">${opt(D('batches'), '', 'name', 'Everyone')}</select><select name="coach">${opt(coaches(), App.me.id)}</select><input name="link" type="url" placeholder="Meeting link"><label>Repeat weekly for <input type="number" name="weeks" value="1" min="1" max="26"> week(s)</label><button>Add</button></form>` : ''}`;
  },
  attendance(m, S) {
    if (!staff()) {
      const rows = D('attendance').filter(a => a.student === App.me.id).sort((a, b) => b.date.localeCompare(a.date));
      m.innerHTML = `<div class="card">${table(['Date', 'Status'], rows.map(a => [a.date, a.present ? '✅ Present' : '❌ Absent']))}</div>`; return;
    }
    S.date = S.date || today(); S.batch = S.batch || (D('batches')[0] || {}).id || '';
    const list = students().filter(s => s.batch === S.batch), rec = s => D('attendance').find(a => a.student === s && a.date === S.date);
    m.innerHTML = `<div class="card"><div class="row"><select id="b">${opt(D('batches'), S.batch)}</select><input type="date" id="d" value="${S.date}"></div>
      ${table(['Student', 'Mark', 'Overall'], list.map(s => { const r = rec(s.id), all = D('attendance').filter(a => a.student === s.id); return [esc(s.name), `<button class="${r && r.present ? 'on' : ''}" data-s="${s.id}" data-p="1">Present</button> <button class="${r && !r.present ? 'on' : ''}" data-s="${s.id}" data-p="0">Absent</button>`, all.length ? Math.round(100 * all.filter(a => a.present).length / all.length) + '%' : '-']; }), 'No students in this batch.')}
      <button id="csv">Download attendance CSV</button></div>`;
    $('#b', m).onchange = e => { S.batch = e.target.value; render(); };
    $('#d', m).onchange = e => { S.date = e.target.value; render(); };
    m.querySelectorAll('[data-s]').forEach(b => b.onclick = () => guard(() => DB.save('attendance', { ...(rec(b.dataset.s) || { student: b.dataset.s, date: S.date }), present: b.dataset.p === '1' })));
    $('#csv', m).onclick = () => csv('attendance.csv', [['Date', 'Student', 'Batch', 'Present'], ...D('attendance').map(a => [a.date, nameOf(a.student), batchName((byId('profiles', a.student) || {}).batch), a.present ? 'Yes' : 'No'])]);
  },
  batches(m) {
    m.innerHTML = `<div class="card">${table(['Batch', 'Coach', 'Students', ''], D('batches').map(b => [esc(b.name), esc(nameOf(b.coach)), students().filter(s => s.batch === b.id).length, del('batches', b.id)]))}</div>
    <form class="card" data-f="batch"><h3>New batch</h3><input name="name" placeholder="Batch name" required><select name="coach">${opt(coaches(), App.me.id)}</select><button>Create</button></form>`;
  },
  users(m) {
    m.innerHTML = `<div class="card">${table(['Name', 'Username', 'Role', 'Batch', 'FIDE ID', 'Guardian', ''], newestFirst(D('profiles')).map(p => [esc(p.name), esc(p.username), esc(p.role),
      p.role === 'student' ? `<select data-batch="${p.id}">${opt(D('batches'), p.batch, 'name', 'None')}</select>` : '-', esc(p.fide || '-'), guardian(p.id),
      p.id === App.me.id ? '' : `<button data-a="share" data-id="${p.id}">📤 Share</button> <button data-a="toggle" data-id="${p.id}">${p.active ? 'Disable' : 'Enable'}</button> <button data-a="pwd" data-id="${p.id}">Reset password</button>`]))}</div>
    <form class="card" data-f="user"><h3>Create login</h3><input name="name" placeholder="Full name" required><input name="username" placeholder="Username (letters and numbers)" pattern="[A-Za-z0-9._\\-]{3,30}" required><input name="password" placeholder="Password (min 6)" minlength="6" required>
    <select name="role"><option value="student">Student</option><option value="coach">Coach</option><option value="admin">Admin</option></select><select name="batch">${opt(D('batches'), '', 'name', 'No batch')}</select><input name="fide" placeholder="FIDE ID (optional)"><button>Create</button></form>
    ${importCard()}`;
    bindImport(m);
    m.querySelectorAll('[data-batch]').forEach(s => s.onchange = () => guard(() => DB.save('profiles', { id: s.dataset.batch, batch: s.value })));
  },
  fees(m) {
    const rows = D('fees').filter(f => isAdmin() || f.student === App.me.id).sort((a, b) => b.due.localeCompare(a.due));
    m.innerHTML = `<div class="card">${table(['Student', 'For', 'Amount', 'Due', 'Status', ''], rows.map(f => [esc(nameOf(f.student)), esc(f.title), '₹' + esc(f.amount), esc(f.due),
      f.paid ? '✅ Paid ' + esc(f.paid) : f.due < today() ? '<span class="danger">Overdue</span>' : 'Pending',
      isAdmin() ? `<button data-a="paid" data-id="${f.id}">${f.paid ? 'Mark unpaid' : 'Mark paid'}</button> ${del('fees', f.id)}` : '']))}${isAdmin() ? '<button id="csv">Download fees CSV</button>' : ''}</div>
    ${isAdmin() ? `<form class="card" data-f="fee"><h3>Raise fee</h3><input name="title" placeholder="e.g. January tuition" required><input type="number" name="amount" placeholder="Amount (₹)" min="1" required><label>Due date <input type="date" name="due" value="${today()}" required></label>
    <select name="who"><option value="all">All students</option>${D('batches').map(b => `<option value="b:${b.id}">Batch: ${esc(b.name)}</option>`).join('')}${students().map(s => `<option value="s:${s.id}">${esc(s.name)}</option>`).join('')}</select><button>Raise</button></form>` : ''}`;
    if ($('#csv', m)) $('#csv', m).onclick = () => csv('fees.csv', [['Student', 'For', 'Amount', 'Due', 'Paid on'], ...D('fees').map(f => [nameOf(f.student), f.title, f.amount, f.due, f.paid || ''])]);
  }
};
function csv(name, rows) {
  // leading = + - @ would run as a formula in Excel
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const text = '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  const file = new File([text], name, { type: 'text/csv' });
  if (window.Capacitor && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] });
  if (window.Capacitor) return navigator.clipboard.writeText(text).then(() => toast('CSV copied. Paste it into a sheet.'));
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
}
App.forms.class = async (v, f) => {
  f.reset();
  for (let i = 0; i < +v.weeks; i++) { const d = new Date(v.date + 'T12:00'); d.setDate(d.getDate() + 7 * i); await DB.save('classes', { title: v.title, date: d.toLocaleDateString('en-CA'), time: v.time, batch: v.batch, coach: v.coach, link: v.link }); }
  toast('Scheduled');
};
App.forms.batch = async (v, f) => { f.reset(); await DB.save('batches', { name: v.name, coach: v.coach }); };
App.forms.user = async (v, f) => { const id = await DB.createUser({ ...v, username: v.username.toLowerCase() }); App.passwords[id] = v.password; f.reset(); document.activeElement.blur(); toast('Login created'); render(); };
App.forms.fee = async (v, f) => {
  const list = v.who === 'all' ? students() : v.who.startsWith('b:') ? students().filter(s => s.batch === v.who.slice(2)) : students().filter(s => s.id === v.who.slice(2));
  if (!list.length) throw new Error('No students selected'); f.reset();
  for (const s of list) await DB.save('fees', { student: s.id, title: v.title, amount: +v.amount, due: v.due, paid: '' });
  toast(list.length + ' fee record(s) raised');
};
App.actions.toggle = id => DB.save('profiles', { id, active: !byId('profiles', id).active });
App.actions.paid = id => { const f = byId('fees', id); return DB.save('fees', { ...f, paid: f.paid ? '' : today() }); };
App.actions.pwd = async id => { const p = prompt('New password (min 6 characters)'); if (!p) return; if (p.length < 6) throw new Error('Too short'); await DB.resetPassword(id, p); App.passwords[id] = p; toast('Password changed'); };
