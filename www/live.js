/* Live classroom, play, tournaments */
VIEWS.classroom = (m, id) => {
  const room = id && byId('rooms', id);
  if (!room) {
    m.innerHTML = `<div class="card"><h3>Live classrooms</h3>${table(['Class', 'Batch', 'Coach', ''], D('rooms').filter(forMe).map(r => [esc(r.title), r.batch ? esc((byId('batches', r.batch) || {}).name) : 'Everyone', esc(nameOf(r.owner)), `<button data-a="open" data-r="classroom" data-id="${r.id}">Join</button> ${staff() ? del('rooms', r.id) : ''}`]), 'No class is open.')}</div>
    ${staff() ? `<form class="card" data-f="room"><h3>Open a classroom</h3><input name="title" placeholder="Class title" required><select name="batch">${opt(D('batches'), '', 'name', 'Everyone')}</select><input name="video" type="url" placeholder="Video call link (Google Meet, Zoom, Jitsi)"><button>Create</button></form>` : ''}`; return;
  }
  const msgs = D('messages').filter(x => x.room === id).sort((a, b) => a.at - b.at);
  const chat = msgs.filter(x => !x.answer).slice(-50), answers = msgs.filter(x => x.answer && x.fen === room.fen);
  const mayMove = staff() || room.open, S = App.state;
  const coachSet = patch => guard(() => DB.save('rooms', { ...room, ...patch }));
  m.innerHTML = `<div class="play"><div id="bd"></div><div class="card side"><h3>${esc(room.title)}</h3>
    ${/^https:\/\//.test(room.video || '') ? `<a class="btn" href="${esc(room.video)}" target="_blank" rel="noopener">🎥 Join video call</a>` : ''}
    <p class="muted">${staff() ? (room.quiz ? 'Quiz on: students send answers, the board stays still.' : 'You control the board.') : room.quiz ? 'Quiz: make your move on the board to answer.' : mayMove ? 'You may move pieces.' : 'Watch the coach.'}</p>
    <p>${esc((room.sans || []).join(' '))}</p>
    ${staff() ? `<div class="row"><button id="undo">Undo</button><button id="rst">Start position</button><button id="open">${room.open ? 'Lock board' : 'Let students move'}</button><button id="quiz">${room.quiz ? 'End quiz' : 'Ask quiz'}</button></div>
      <form data-f="roompos" class="row"><input name="t" placeholder="Paste FEN" required><button>Set</button></form><select id="pz">${opt(D('puzzles'), '', 'title', 'Load a puzzle...')}</select>
      <h4>Student answers</h4>${answers.map(a => `<div>${esc(nameOf(a.owner))}: <b>${esc(a.text)}</b></div>`).join('') || '<p class="muted">None for this position.</p>'}` : ''}
    <h4>Chat</h4><div class="chat">${chat.map(c => `<div><b>${esc(nameOf(c.owner))}:</b> ${esc(c.text)}</div>`).join('')}</div>
    <form data-f="chat" class="row"><input name="text" placeholder="Message" required autocomplete="off"><button>Send</button></form></div></div>`;
  const chatBox = $('.chat', m); chatBox.scrollTop = 1e6;
  Board($('#bd', m), { fen: room.fen, last: room.last, flip: S.flip, canMove: () => mayMove || room.quiz, onMove: (mv, fen) => guard(async () => {
    if (!staff() && room.quiz) { await DB.save('messages', { room: id, answer: true, fen: room.fen, text: mv.san, at: Date.now() }); toast('Answer sent: ' + mv.san); return render(); }
    await DB.save('rooms', { ...room, fen, last: [mv.from, mv.to], sans: [...(room.sans || []), mv.san], hist: [...(room.hist || []), room.fen] });
  }) });
  if (staff()) {
    $('#undo', m).onclick = () => { const h = (room.hist || []).slice(); if (h.length) coachSet({ fen: h.pop(), hist: h, sans: room.sans.slice(0, -1), last: null }); };
    $('#rst', m).onclick = () => coachSet({ fen: new Chess().fen(), hist: [], sans: [], last: null });
    $('#open', m).onclick = () => coachSet({ open: !room.open });
    $('#quiz', m).onclick = () => coachSet({ quiz: !room.quiz });
    $('#pz', m).onchange = e => { const p = byId('puzzles', e.target.value); if (p) coachSet({ fen: p.fen, hist: [], sans: [], last: null, quiz: true }); };
  }
};
App.forms.room = async (v, f) => { f.reset(); await DB.save('rooms', { title: v.title, batch: v.batch, video: v.video, fen: new Chess().fen(), sans: [], hist: [], open: false, quiz: false }); };
App.forms.roompos = async v => { await DB.save('rooms', { ...byId('rooms', App.arg), fen: validFen(v.t.trim()), hist: [], sans: [], last: null }); };
App.forms.chat = async (v, f) => { f.reset(); document.activeElement.blur(); await DB.save('messages', { room: App.arg, text: v.text.slice(0, 500), at: Date.now() }); };

/* ---------- Play ---------- */
const TC = ['3+2', '5+0', '10+0', '10+5', '15+10', '30+0'];
const newGame = (white, black, tc, extra = {}) => { const [min, inc] = tc.split('+').map(Number); return { white, black, tc, inc: inc * 1000, wms: min * 60000, bms: min * 60000, moves: [], fen: new Chess().fen(), result: '*', at: Date.now(), turnAt: null, ...extra }; };
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const pgnOf = g => { const c = new Chess(); g.moves.forEach(s => c.move(s)); return c.pgn(); };

VIEWS.play = (m, id) => {
  const g = id && byId('games', id);
  if (g) return gameView(m, g);
  const me = App.me.id, mine = D('games').filter(x => staff() || x.white === me || x.black === me).sort((a, b) => b.at - a.at);
  const open = D('games').filter(x => !x.tournament && x.result === '*' && (!x.white || !x.black) && x.white !== me && x.black !== me);
  const R = ratings(), row = x => [esc(x.white ? nameOf(x.white) : '?'), esc(x.black ? nameOf(x.black) : '?'), x.tc, x.result, `<button data-a="open" data-r="play" data-id="${x.id}">Open</button>`];
  m.innerHTML = `<div class="cols"><form class="card" data-f="challenge"><h3>New game</h3><select name="opp">${opt(D('profiles').filter(p => p.active && p.id !== me), '', 'name', 'Open challenge (anyone)')}</select>
      <select name="tc">${TC.map(t => `<option ${t === '10+0' ? 'selected' : ''}>${t}</option>`).join('')}</select><select name="color"><option value="w">I play White</option><option value="b">I play Black</option></select><button>Create game</button>
      <h4>Open challenges</h4>${open.map(x => `<p>${esc(nameOf(x.white || x.black))} · ${x.tc} <button data-a="join" data-id="${x.id}">Accept</button></p>`).join('') || '<p class="muted">None.</p>'}</form>
    <div class="card"><h3>Leaderboard</h3>${table(['#', 'Player', 'Rating'], students().sort((a, b) => (R[b.id] || 1200) - (R[a.id] || 1200)).map((s, i) => [i + 1, esc(s.name), R[s.id] || 1200]))}</div></div>
    <div class="card"><h3>${staff() ? 'All games' : 'My games'}</h3>${table(['White', 'Black', 'Time', 'Result', ''], mine.slice(0, 40).map(row))}</div>`;
};
App.forms.challenge = async v => { const me = App.me.id, g = await DB.save('games', newGame(v.color === 'w' ? me : v.opp, v.color === 'w' ? v.opp : me, v.tc)); go('play', g.id); };
App.actions.join = async id => { const g = byId('games', id); await DB.save('games', { ...g, white: g.white || App.me.id, black: g.black || App.me.id }); go('play', id); };

function gameView(m, g) {
  const me = App.me.id, c = new Chess(); g.moves.forEach(s => c.move(s));
  const color = g.white === me ? 'w' : g.black === me ? 'b' : null, live = g.result === '*' && g.white && g.black;
  const last = c.history({ verbose: true }).pop();
  const left = side => { let ms = side === 'w' ? g.wms : g.bms; if (live && g.turnAt && c.turn() === side) ms -= Date.now() - g.turnAt; return ms; };
  const finish = (result, reason) => DB.save('games', { ...g, result, reason, ended: Date.now() });
  const top = color === 'b' ? 'w' : 'b', tag = s => `<div class="clock" data-c="${s}"><span>${esc(g[s === 'w' ? 'white' : 'black'] ? nameOf(g[s === 'w' ? 'white' : 'black']) : 'Waiting...')}</span><b>${clock(left(s))}</b></div>`;
  m.innerHTML = `<div class="play"><div>${tag(top)}<div id="bd"></div>${tag(top === 'w' ? 'b' : 'w')}</div><div class="card side"><h3>${g.result === '*' ? (live ? (c.turn() === 'w' ? 'White' : 'Black') + ' to move' : 'Waiting for opponent') : g.result + ' · ' + esc(g.reason)}</h3>
    <p>${g.moves.map((s, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + s).join(' ')}</p>
    ${live && color ? `<div class="row"><button id="resign">Resign</button><button id="draw">${g.drawBy && g.drawBy !== me ? 'Accept draw' : g.drawBy === me ? 'Draw offered' : 'Offer draw'}</button></div>` : ''}
    ${g.result !== '*' ? '<button id="an">Analyse</button>' : ''} <button class="link" data-a="go" data-id="${g.tournament ? 'tournaments' : 'play'}">Back</button></div></div>`;
  Board($('#bd', m), { fen: c.fen(), flip: color === 'b', last: last ? [last.from, last.to] : null, canMove: () => live && color === c.turn(), onMove: mv => guard(async () => {
    const k = color === 'w' ? 'wms' : 'bms', ms = g.turnAt ? left(color) : g[k];
    if (ms <= 0) return finish(color === 'w' ? '0-1' : '1-0', 'time');
    c.move(mv.san);
    const n = { ...g, moves: [...g.moves, mv.san], fen: c.fen(), [k]: ms + (g.turnAt ? g.inc : 0), turnAt: Date.now(), drawBy: null };
    if (c.game_over()) { n.result = c.in_checkmate() ? (color === 'w' ? '1-0' : '0-1') : '1/2-1/2'; n.reason = c.in_checkmate() ? 'checkmate' : c.in_stalemate() ? 'stalemate' : 'draw'; n.ended = Date.now(); }
    await DB.save('games', n);
  }) });
  if ($('#resign', m)) {
    $('#resign', m).onclick = () => { if (confirm('Resign this game?')) guard(() => finish(color === 'w' ? '0-1' : '1-0', 'resignation')); };
    $('#draw', m).onclick = () => guard(() => g.drawBy && g.drawBy !== me ? finish('1/2-1/2', 'agreement') : DB.save('games', { ...g, drawBy: me }));
  }
  if ($('#an', m)) $('#an', m).onclick = () => go('analysis', pgnOf(g));
  if (live && g.turnAt) App.timers.push(setInterval(() => {
    const s = c.turn(), el = $(`.clock[data-c="${s}"] b`); if (el) el.textContent = clock(left(s));
    if (left(s) <= 0 && (color || staff())) { App.timers.forEach(clearInterval); guard(() => finish(s === 'w' ? '0-1' : '1-0', 'time')); }
  }, 500));
}

/* ---------- Tournaments: Swiss and round robin ---------- */
const playersOf = t => D('entries').filter(e => e.tournament === t.id).map(e => e.student);
const gamesOf = t => D('games').filter(g => g.tournament === t.id);
function standings(t) {
  const S = {}; playersOf(t).forEach(p => S[p] = { id: p, pts: 0, opp: [], whites: 0 });
  gamesOf(t).forEach(g => {
    const w = S[g.white], b = S[g.black];
    if (w && !g.black) { w.pts += 1; w.bye = true; return; }
    if (!w || !b) return;
    w.opp.push(b.id); b.opp.push(w.id); w.whites++;
    if (g.result === '1-0') w.pts++; else if (g.result === '0-1') b.pts++; else if (g.result === '1/2-1/2') { w.pts += .5; b.pts += .5; }
  });
  Object.values(S).forEach(x => x.buch = x.opp.reduce((n, o) => n + (S[o] ? S[o].pts : 0), 0));
  return Object.values(S).sort((a, b) => b.pts - a.pts || b.buch - a.buch);
}
function pairings(t) {
  if (t.type === 'roundrobin') {
    const p = playersOf(t).slice(); if (p.length % 2) p.push(null);
    const r = t.round, fixed = p[0], rest = p.slice(1), rot = rest.map((_, i) => rest[(i + r) % rest.length]), order = [fixed, ...rot];
    return Array.from({ length: order.length / 2 }, (_, i) => { const a = order[i], b = order[order.length - 1 - i]; if (!a || !b) return [a || b, null]; return (r + i) % 2 ? [b, a] : [a, b]; });
  }
  const pool = standings(t), pairs = [];
  let bye = null;
  if (pool.length % 2) { const k = [...pool].reverse().find(x => !x.bye) || pool[pool.length - 1]; pool.splice(pool.indexOf(k), 1); bye = k; }
  // backtracking pairing that avoids rematches; falls back to neighbours
  let steps = 0;
  const solve = list => {
    if (!list.length) return [];
    const [a, ...rest] = list;
    for (const b of rest) { if (a.opp.includes(b.id) || ++steps > 20000) continue; const sub = solve(rest.filter(x => x !== b)); if (sub) return [[a, b], ...sub]; }
    return null;
  };
  const res = solve(pool) || Array.from({ length: pool.length / 2 }, (_, i) => [pool[2 * i], pool[2 * i + 1]]);
  res.forEach(([a, b]) => pairs.push(a.whites <= b.whites ? [a.id, b.id] : [b.id, a.id]));
  if (bye) pairs.push([bye.id, null]);
  return pairs;
}
VIEWS.tournaments = (m, id) => {
  const t = id && byId('tournaments', id);
  if (!t) {
    m.innerHTML = `<div class="card"><h3>Tournaments</h3>${table(['Name', 'Type', 'Time', 'Round', 'Players', ''], D('tournaments').map(x => [esc(x.name), x.type === 'swiss' ? 'Swiss' : 'Round robin', x.tc, x.round + ' / ' + x.rounds, playersOf(x).length, `<button data-a="open" data-r="tournaments" data-id="${x.id}">Open</button> ${staff() ? del('tournaments', x.id) : ''}`]))}</div>
    ${staff() ? `<form class="card" data-f="tour"><h3>Create tournament</h3><input name="name" placeholder="Name" required><select name="type"><option value="swiss">Swiss</option><option value="roundrobin">Round robin</option></select><select name="tc">${TC.map(x => `<option>${x}</option>`).join('')}</select><label>Swiss rounds <input type="number" name="rounds" value="5" min="1" max="15"></label><button>Create</button></form>` : ''}`; return;
  }
  const games = gamesOf(t).sort((a, b) => b.round - a.round), joined = playersOf(t).includes(App.me.id);
  const pending = games.some(g => g.black && g.result === '*');
  m.innerHTML = `<div class="card"><h3>${esc(t.name)}</h3><p class="muted">${t.type === 'swiss' ? 'Swiss' : 'Round robin'} · ${t.tc} · round ${t.round} of ${t.rounds}</p>
    ${!staff() && !t.round ? (joined ? '<p>✅ You are registered.</p>' : `<button data-a="enter" data-id="${t.id}">Register</button>`) : ''}
    ${staff() ? `<div class="row">${!t.round ? `<select id="add">${opt(students().filter(s => !playersOf(t).includes(s.id)), '', 'name', 'Add a player...')}</select><button data-a="addall" data-id="${t.id}">Add all students</button>` : ''}
      <button data-a="pair" data-id="${t.id}" ${pending || (t.round && t.round >= t.rounds) ? 'disabled' : ''}>Start round ${t.round + 1}</button></div>` : ''}</div>
    <div class="card"><h3>Standings</h3>${table(['#', 'Player', 'Points', 'Buchholz'], standings(t).map((s, i) => [i + 1, esc(nameOf(s.id)), s.pts, s.buch]), 'No players yet.')}</div>
    <div class="card"><h3>Pairings</h3>${table(['Round', 'White', 'Black', 'Result', ''], games.map(g => [g.round, esc(nameOf(g.white)), g.black ? esc(nameOf(g.black)) : 'Bye', g.result, !g.black ? '' : `<button data-a="open" data-r="play" data-id="${g.id}">Open</button>${staff() && g.result === '*' ? ` <select class="res" data-g="${g.id}"><option value="">Set result</option><option>1-0</option><option>0-1</option><option>1/2-1/2</option></select>` : ''}`]), 'Not started.')}</div>`;
  const add = $('#add', m); if (add) add.onchange = () => guard(() => DB.save('entries', { tournament: t.id, student: add.value }));
  m.querySelectorAll('.res').forEach(s => s.onchange = () => guard(() => DB.save('games', { ...byId('games', s.dataset.g), result: s.value, reason: 'arbiter', ended: Date.now() })));
};
App.forms.tour = async (v, f) => { f.reset(); await DB.save('tournaments', { name: v.name, type: v.type, tc: v.tc, rounds: +v.rounds, round: 0 }); };
App.actions.enter = id => DB.save('entries', { tournament: id, student: App.me.id });
App.actions.addall = async id => { const t = byId('tournaments', id), have = playersOf(t); for (const s of students()) if (!have.includes(s.id)) await DB.save('entries', { tournament: id, student: s.id }); };
let pairingNow = false;
App.actions.pair = async id => {
  if (pairingNow) return; pairingNow = true;
  try {
    const t = byId('tournaments', id), n = playersOf(t).length;
    if (n < 2) throw new Error('Add at least 2 players');
    const rounds = t.type === 'roundrobin' ? (n % 2 ? n : n - 1) : t.rounds;
    for (const [w, b] of pairings(t)) await DB.save('games', newGame(w, b || '', t.tc, { tournament: id, round: t.round + 1, ...(b ? {} : { result: '1-0', reason: 'bye', ended: Date.now() }) }));
    await DB.save('tournaments', { ...t, rounds, round: t.round + 1 });
  } finally { pairingNow = false; }
};
