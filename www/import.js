/* Bulk student import from CSV, guardian details, and self-service password change */
function parseCsv(text) {
  const rows = [[]]; let cell = '', quoted = false;
  text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows[rows.length - 1].push(cell); cell = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows[rows.length - 1].push(cell);
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()));
  return body.map(r => Object.fromEntries((head || []).map((h, i) => [h.trim().toLowerCase(), (r[i] || '').trim()])));
}
function guardian(id) {
  const c = byId('contacts', id);
  if (!c || !(c.guardian || c.whatsapp)) return '-';
  const digits = String(c.whatsapp || '').replace(/\D/g, '');
  return esc(c.guardian) + (digits ? `<br><a href="https://wa.me/${digits.length === 10 ? '91' + digits : digits}" target="_blank" rel="noopener">${esc(c.whatsapp)}</a>` : '');
}
const importCard = () => `<div class="card"><h3>Import students from CSV</h3>
  <p class="muted">Columns used: Name, Username, Email, Status, Coach, Batches, Guardian, Guardian WhatsApp, Student mobile, Fees, Puzzle rating. Each new student's password is <b>username@123</b>. Ask them to change it after the first login.</p>
  <input type="file" id="impfile" accept=".csv,text/csv"></div>`;
function bindImport(m) {
  $('#impfile', m).onchange = e => {
    const input = e.target, file = input.files[0];
    if (file) guard(async () => {
      const rows = parseCsv(await file.text()).filter(r => r.username && r.name);
      input.value = ''; input.blur();
      if (!rows.length) throw new Error('No rows with Name and Username found');
      if (confirm(`Import ${rows.length} students from ${file.name}?`)) await importStudents(rows);
    });
  };
}
async function importStudents(rows) {
  const box = document.createElement('div'); box.id = 'impbox';
  box.innerHTML = '<div class="card"><h3>Importing students</h3><p></p><button hidden>Close</button></div>';
  document.body.appendChild(box);
  const say = t => box.querySelector('p').textContent = t, sleep = ms => new Promise(r => setTimeout(r, ms));
  const done = { added: 0, updated: 0 }, problems = [], batches = D('batches').slice(), noCoach = new Set();
  // a batch has one coach, so the same batch name under two coaches becomes two batches
  const batchFor = async (name, coachName) => {
    if (!name) return '';
    const coach = coaches().find(c => c.name.trim().toLowerCase() === coachName.toLowerCase());
    if (coachName && !coach) noCoach.add(coachName);
    const label = coachName ? `${name} (${coachName})` : name;
    let b = batches.find(x => x.name === label);
    if (!b) batches.push(b = await DB.save('batches', { name: label, coach: coach ? coach.id : App.me.id }));
    else if (coach && b.coach !== coach.id) await DB.save('batches', Object.assign(b, { coach: coach.id }));
    return b.id;
  };
  const yesterday = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
  for (const [n, r] of rows.entries()) {
    const username = r.username.toLowerCase();
    say(`${n + 1} of ${rows.length}: ${r.name}`);
    try {
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Error('Username must be 3 to 30 letters or numbers');
      const old = D('profiles').find(p => p.username === username);
      // a half-finished earlier import leaves an inactive login whose name is still the username
      const unfinished = old && !old.active && old.name === old.username;
      if (old && old.role !== 'student') throw new Error('Username already belongs to a ' + old.role);
      const active = !/inactive|disabled/i.test(r.status || '');
      const batch = await batchFor(r.batches, r.coach || '');
      let id = old && old.id;
      if (old) {
        await DB.save('profiles', { id, name: r.name, batch: batch || old.batch || '', ...(unfinished ? { active } : {}) });
        done.updated++;
      } else {
        for (let tries = 0; !id; tries++) {
          try { id = await DB.createUser({ username, name: r.name, password: username + '@123', role: 'student', batch }); }
          catch (e) {
            if (tries >= 12 || !/rate limit|too many|security purposes/i.test(e.message)) throw e;
            say(`Server limit reached. Waiting 30 seconds, then continuing with ${r.name}. Keep this page open.`); await sleep(30000);
          }
        }
        if (!active) await DB.save('profiles', { id, active });
        done.added++;
      }
      await DB.save('contacts', { id, guardian: r.guardian || '', whatsapp: r['guardian whatsapp'] || '', mobile: r['student mobile'] || '', email: r.email || '', coach: r.coach || '', puzzleRating: r['puzzle rating'] || '' });
      const due = /overdue|pending|due/i.test(r.fees || '') ? +(r.fees.match(/[\d,]+/) || [''])[0].replace(/,/g, '') : 0;
      // fixed id so that importing the same file again does not add the fee twice
      if (due && !D('fees').some(f => f.id === 'imp-' + id)) await DB.save('fees', { id: 'imp-' + id, student: id, title: 'Overdue fee (imported)', amount: due, due: yesterday, paid: '' });
    } catch (e) { problems.push(`${r.name}: ${e.message}`); }
  }
  await render();
  say(`Finished. Added ${done.added}, updated ${done.updated}, failed ${problems.length}.`
    + (problems.length ? '\n' + problems.join('\n') : '')
    + (noCoach.size ? `\nNo coach login named: ${[...noCoach].join(', ')}. Those batches are under your name. Create the coach logins with exactly these names and import the file again.` : ''));
  const close = box.querySelector('button'); close.hidden = false; close.onclick = () => box.remove();
}
App.actions.password = async () => {
  const p = prompt('New password (at least 8 characters)'); if (!p) return;
  if (p.length < 8) throw new Error('Too short');
  if (prompt('Type the new password again') !== p) throw new Error('The two passwords do not match');
  await DB.changePassword(p); toast('Password changed');
};
