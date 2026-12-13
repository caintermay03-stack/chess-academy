/* Homework, puzzles, studies, openings, analysis */
const clone = fen => { const c = new Chess(); if (fen && fen !== 'start') c.load(fen); return c; };
/* strip move numbers, comments and results from typed move text */
const sans = text => String(text).replace(/\{[^}]*\}/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ').split(/\s+/).filter(Boolean);
function checkLine(fen, moves) {
  const c = clone(fen);
  return moves.map(s => { const m = c.move(s, { sloppy: true }); if (!m) throw new Error('Illegal move: ' + s); return m.san; });
}
function validFen(f) { const r = new Chess().validate_fen(f); if (!r.valid) throw new Error('Invalid position: ' + r.error); return f; }

VIEWS.train = (m, hwId) => {
  if (hwId) return solveView(m, byId('homework', hwId));
  const list = D('homework').filter(forMe);
  const done = (h, s) => h.puzzles.filter(p => D('attempts').some(a => a.owner === s && a.puzzle === p && a.correct)).length;
  m.innerHTML = `<div class="card"><h3>Homework</h3>${table(staff() ? ['Title', 'Batch', 'Due', 'Puzzles', ''] : ['Title', 'Due', 'Solved', ''], list.map(h => staff()
      ? [esc(h.title), h.batch ? esc((byId('batches', h.batch) || {}).name) : 'Everyone', esc(h.due || '-'), h.puzzles.length, `<button data-a="open" data-r="train" data-id="${h.id}">Open</button> ${del('homework', h.id)}`]
      : [esc(h.title), esc(h.due || '-'), `${done(h, App.me.id)} / ${h.puzzles.length}`, `<button data-a="open" data-r="train" data-id="${h.id}">Solve</button>`]))}</div>
    ${staff() ? `<div class="card"><h3>Student reports</h3>${table(['Student', 'Solved', 'Wrong tries', 'Rating'], students().map(s => { const a = D('attempts').filter(x => x.owner === s.id); return [esc(s.name), new Set(a.filter(x => x.correct).map(x => x.puzzle)).size, a.filter(x => !x.correct).length, ratings()[s.id] || 1200]; }))}</div>
    <div class="cols"><form class="card" data-f="puzzle"><h3>Add puzzle</h3><input name="title" placeholder="Title" required><input name="theme" placeholder="Theme (fork, pin, endgame...)">
      <input name="fen" placeholder="FEN position" required><input name="solution" placeholder="Solution moves, e.g. Qxf7+ Kd8 Qf8#" required><button>Save puzzle</button>
      <details><summary>Import many puzzles from PGN</summary><p class="muted">Each game needs a [FEN] tag; its moves become the solution.</p><input type="file" id="pgnfile" accept=".pgn,.txt"></details></form>
    <form class="card" data-f="homework"><h3>Assign homework</h3><input name="title" placeholder="Title" required><select name="batch">${opt(D('batches'), '', 'name', 'Everyone')}</select><label>Due date <input type="date" name="due"></label>
      <div class="checks">${D('puzzles').map(p => `<label><input type="checkbox" name="puzzles" value="${p.id}"> ${esc(p.title)} <small class="muted">${esc(p.theme)}</small> ${del('puzzles', p.id)}</label>`).join('')}</div><button>Assign</button></form></div>` : ''}`;
  const file = $('#pgnfile', m);
  if (file) file.onchange = () => guard(async () => {
    const games = (await file.files[0].text()).split(/\n(?=\[Event )/); let n = 0;
    for (const g of games) {
      const fen = (g.match(/\[FEN "([^"]+)"\]/) || [])[1]; if (!fen) continue;
      const moves = sans(g.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/\([^()]*\)/g, ' ').replace(/[!?]+|\$\d+/g, ''));
      try { await DB.save('puzzles', { title: (g.match(/\[Event "([^"]*)"\]/) || [])[1] || 'Puzzle ' + (n + 1), theme: 'Imported', fen: validFen(fen), solution: checkLine(fen, moves) }); n++; } catch (e) { console.warn(e); }
    }
    toast(n + ' puzzles imported');
  });
};
App.forms.puzzle = async (v, f) => { const fen = validFen(v.fen.trim()), s = checkLine(fen, sans(v.solution)); if (!s.length) throw new Error('Enter the solution'); f.reset(); await DB.save('puzzles', { title: v.title, theme: v.theme, fen, solution: s }); toast('Puzzle saved'); };
App.forms.homework = async (v, f) => { const p = [].concat(v.puzzles || []); if (!p.length) throw new Error('Select at least one puzzle'); f.reset(); await DB.save('homework', { title: v.title, batch: v.batch, due: v.due, puzzles: p }); toast('Homework assigned'); };

function solveView(m, hw) {
  if (!hw) return go('train');
  const puzzles = hw.puzzles.map(i => byId('puzzles', i)).filter(Boolean);
  if (!puzzles.length) { m.innerHTML = '<p>No puzzles in this homework.</p>'; return; }
  const solved = p => D('attempts').some(a => a.owner === App.me.id && a.puzzle === p.id && a.correct);
  const S = App.state;
  if (S.i == null) S.i = Math.max(0, puzzles.findIndex(p => !solved(p)));
  const p = puzzles[S.i];
  if (S.id !== p.id) Object.assign(S, { id: p.id, fen: p.fen, step: 0, msg: (p.fen.split(' ')[1] === 'w' ? 'White' : 'Black') + ' to move', last: null });
  m.innerHTML = `<div class="play"><div id="bd"></div><div class="card side"><h3>${esc(p.title)}</h3><p class="muted">${esc(p.theme)} · ${S.i + 1} of ${puzzles.length} ${solved(p) ? '✅' : ''}</p><p class="msg">${esc(S.msg)}</p>
    <div class="row"><button id="prev">Previous</button><button id="retry">Retry</button><button id="next">Next</button></div>${staff() ? `<p class="muted">Solution: ${esc(p.solution.join(' '))}</p>` : ''}
    <button class="link" data-a="go" data-id="train">Back to list</button></div></div>`;
  const b = Board($('#bd', m), { fen: S.fen, last: S.last, flip: p.fen.split(' ')[1] === 'b', canMove: () => S.step < p.solution.length,
    onMove: (mv, fen) => guard(async () => {
      const want = p.solution[S.step], strip = s => s.replace(/[+#]/g, '');
      // any checkmate counts on the final move
      const right = strip(mv.san) === strip(want) || (S.step === p.solution.length - 1 && clone(fen).in_checkmate());
      if (!right) { S.msg = `❌ ${mv.san} is not correct. Try again.`; await record(p, false); return render(); }
      S.step++; S.fen = fen; S.last = [mv.from, mv.to];
      if (S.step >= p.solution.length) { S.msg = '✅ Correct! Puzzle solved.'; await record(p, true); return render(); }
      const c = clone(fen), r = c.move(p.solution[S.step], { sloppy: true }); S.step++; S.fen = c.fen(); S.last = [r.from, r.to]; S.msg = '👍 Good. Keep going.';
      if (S.step >= p.solution.length) { S.msg = '✅ Correct! Puzzle solved.'; await record(p, true); }
      render();
    }) });
  const move = i => { App.state = { i: (i + puzzles.length) % puzzles.length }; render(); };
  $('#prev', m).onclick = () => move(S.i - 1); $('#next', m).onclick = () => move(S.i + 1); $('#retry', m).onclick = () => move(S.i);
}
const record = (p, correct) => App.me.role === 'student' ? DB.save('attempts', { puzzle: p.id, correct, at: Date.now() }) : null;

/* ---------- Studies ---------- */
function parsePgn(text) {
  const fen = (text.match(/\[FEN "([^"]+)"\]/) || [])[1] || 'start';
  let body = text.replace(/\[[^\]]*\]/g, ' '), prev;
  do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
  const c = clone(fen), steps = [{ fen: c.fen(), note: '', san: '', last: null }];
  for (const t of body.match(/\{[^}]*\}|[^\s{}]+/g) || []) {
    if (t[0] === '{') { steps[steps.length - 1].note = t.slice(1, -1).trim(); continue; }
    const s = t.replace(/^\d+\.+/, '').replace(/[!?]+$/, ''); if (!s || /^(\$\d+|\*|1-0|0-1|1\/2-1\/2)$/.test(s)) continue;
    const mv = c.move(s, { sloppy: true }); if (!mv) throw new Error('Illegal move in PGN: ' + s);
    steps.push({ fen: c.fen(), note: '', san: mv.san, last: [mv.from, mv.to] });
  }
  return steps;
}
VIEWS.studies = (m, id) => {
  const st = id && byId('studies', id);
  if (!st) {
    m.innerHTML = `<div class="card"><h3>Study library</h3>${table(['Study', 'Chapters', ''], D('studies').filter(forMe).map(s => [esc(s.title), s.chapters.length, `<button data-a="open" data-r="studies" data-id="${s.id}">Open</button> ${staff() ? del('studies', s.id) : ''}`]))}</div>
    ${staff() ? `<form class="card" data-f="study"><h3>Add study or chapter</h3><select name="id">${opt(D('studies'), '', 'title', 'New study')}</select><input name="title" placeholder="Study title (for a new study)"><input name="name" placeholder="Chapter name" required>
    <textarea name="pgn" rows="5" placeholder="Paste PGN. Comments in {braces} are shown to students." required></textarea><button>Save</button></form>` : ''}`; return;
  }
  const S = App.state; S.ch = Math.min(S.ch || 0, st.chapters.length - 1);
  const steps = parsePgn(st.chapters[S.ch].pgn); S.n = Math.min(S.n || 0, steps.length - 1);
  const x = steps[S.n];
  m.innerHTML = `<div class="play"><div id="bd"></div><div class="card side"><h3>${esc(st.title)}</h3><select id="ch">${st.chapters.map((c, i) => `<option value="${i}" ${i === S.ch ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="moves">${steps.slice(1).map((s, i) => `<button class="mv ${S.n === i + 1 ? 'on' : ''}" data-n="${i + 1}">${esc(s.san)}</button>`).join('')}</div><p class="msg">${esc(x.note)}</p>
    <div class="row"><button data-n="0">⏮</button><button data-n="${Math.max(0, S.n - 1)}">◀ Back</button><button data-n="${S.n + 1}">Next ▶</button></div><button class="link" data-a="go" data-id="studies">All studies</button></div></div>`;
  Board($('#bd', m), { fen: x.fen, last: x.last });
  m.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { S.n = +b.dataset.n; render(); });
  $('#ch', m).onchange = e => { S.ch = +e.target.value; S.n = 0; render(); };
};
App.forms.study = async (v, f) => {
  parsePgn(v.pgn); const old = v.id && byId('studies', v.id);
  if (!old && !v.title) throw new Error('Enter a study title');
  f.reset(); await DB.save('studies', old ? { ...old, chapters: [...old.chapters, { name: v.name, pgn: v.pgn }] } : { title: v.title, chapters: [{ name: v.name, pgn: v.pgn }] }); toast('Saved');
};

/* ---------- Opening preparation with spaced repetition ---------- */
const DAY = 864e5, GAPS = [0, 1, 3, 7, 14, 30, 60];
const drillFor = (o, i) => D('drills').find(d => d.owner === App.me.id && d.opening === o.id && d.line === i);
VIEWS.openings = (m, id) => {
  const op = id && byId('openings', id);
  if (!op) {
    const due = o => o.lines.filter((_, i) => { const d = drillFor(o, i); return !d || d.due <= Date.now(); }).length;
    m.innerHTML = `<div class="card"><h3>Repertoires</h3>${table(['Opening', 'You play', 'Lines', 'Due now', ''], D('openings').filter(forMe).map(o => [esc(o.name), o.color === 'w' ? 'White' : 'Black', o.lines.length, due(o), `<button data-a="open" data-r="openings" data-id="${o.id}">Train</button> ${staff() ? del('openings', o.id) : ''}`]))}</div>
    ${staff() ? `<form class="card" data-f="opening"><h3>Add repertoire</h3><input name="name" placeholder="Name, e.g. Sicilian Najdorf" required><select name="color"><option value="w">Student plays White</option><option value="b">Student plays Black</option></select><select name="batch">${opt(D('batches'), '', 'name', 'Everyone')}</select>
    <textarea name="lines" rows="6" placeholder="One line of moves per row, e.g.&#10;1. e4 c5 2. Nf3 d6 3. d4 cxd4" required></textarea><button>Save</button></form>` : ''}`; return;
  }
  const S = App.state;
  const reset = i => Object.assign(S, { line: i, n: 0, miss: 0, fen: new Chess().fen(), last: null, msg: 'Play the repertoire move.', saved: false });
  if (S.line == null) { const i = op.lines.findIndex((_, k) => { const d = drillFor(op, k); return !d || d.due <= Date.now(); }); reset(Math.max(0, i)); }
  const line = sans(op.lines[S.line]), mine = () => (S.n % 2 === 0) === (op.color === 'w');
  const play = () => { const c = clone(S.fen), r = c.move(line[S.n]); S.fen = c.fen(); S.last = [r.from, r.to]; S.n++; };
  while (S.n < line.length && !mine()) play();
  const finished = S.n >= line.length;
  if (finished && !S.saved) {
    S.saved = true; const d = drillFor(op, S.line) || { opening: op.id, line: S.line, box: 0 };
    d.box = S.miss ? 0 : Math.min(d.box + 1, GAPS.length - 1); d.due = Date.now() + GAPS[d.box] * DAY;
    S.msg = S.miss ? `Line finished with ${S.miss} mistake(s). It stays due.` : `✅ Perfect. Next review in ${GAPS[d.box]} day(s).`;
    guard(() => DB.save('drills', d));
  }
  m.innerHTML = `<div class="play"><div id="bd"></div><div class="card side"><h3>${esc(op.name)}</h3><p class="muted">Line ${S.line + 1} of ${op.lines.length}</p><p class="msg">${esc(S.msg)}</p><p>${esc(line.slice(0, S.n).join(' '))}</p>
    <div class="row"><button id="hint" ${finished ? 'disabled' : ''}>Hint</button><button id="again">Restart</button><button id="nxt">Next line</button></div><button class="link" data-a="go" data-id="openings">All openings</button></div></div>`;
  Board($('#bd', m), { fen: S.fen, last: S.last, flip: op.color === 'b', canMove: () => !finished && mine(), onMove: mv => {
    if (mv.san !== line[S.n]) { S.miss++; S.msg = `❌ ${mv.san} is not in this line.`; } else { play(); S.msg = 'Good.'; }
    render();
  } });
  $('#hint', m).onclick = () => { S.miss++; S.msg = 'Hint: ' + line[S.n]; render(); };
  $('#again', m).onclick = () => { reset(S.line); render(); };
  $('#nxt', m).onclick = () => { reset((S.line + 1) % op.lines.length); render(); };
};
App.forms.opening = async (v, f) => {
  const lines = v.lines.split('\n').map(sans).filter(l => l.length).map(l => checkLine('start', l).join(' '));
  if (!lines.length) throw new Error('Add at least one line'); f.reset();
  await DB.save('openings', { name: v.name, color: v.color, batch: v.batch, lines }); toast('Repertoire saved');
};

/* ---------- Analysis board with Stockfish ---------- */
let engine = null;
function getEngine() { if (!engine) { engine = new Worker('lib/stockfish.js'); engine.postMessage('uci'); } return engine; }
VIEWS.analysis = (m, pgn) => {
  const S = App.state;
  if (!S.hist) { S.hist = [{ fen: new Chess().fen(), san: '', last: null }]; S.at = 0; S.flip = false;
    if (pgn) { try { S.hist = parsePgn(pgn); S.at = S.hist.length - 1; } catch (e) { toast(e.message); } } }
  const x = S.hist[S.at];
  m.innerHTML = `<div class="play"><div id="bd"></div><div class="card side"><h3>Analysis board</h3>
    <div class="moves">${S.hist.slice(1).map((s, i) => `<button class="mv ${S.at === i + 1 ? 'on' : ''}" data-n="${i + 1}">${esc(s.san)}</button>`).join('')}</div>
    <div class="row"><button data-n="0">⏮</button><button data-n="${Math.max(0, S.at - 1)}">◀</button><button data-n="${Math.min(S.hist.length - 1, S.at + 1)}">▶</button><button id="flip">Flip</button></div>
    <p class="msg" id="eval">${S.engine ? 'Thinking...' : ''}</p><button id="eng">${S.engine ? 'Stop engine' : 'Start Stockfish'}</button>
    <form data-f="loadpos"><textarea name="t" rows="3" placeholder="Paste FEN or PGN" required></textarea><button>Load</button></form><p class="muted">${esc(x.fen)}</p></div></div>`;
  Board($('#bd', m), { fen: x.fen, last: x.last, flip: S.flip, canMove: () => true, onMove: (mv, fen) => { S.hist = S.hist.slice(0, S.at + 1); S.hist.push({ fen, san: mv.san, last: [mv.from, mv.to], note: '' }); S.at++; render(); } });
  m.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { S.at = +b.dataset.n; render(); });
  $('#flip', m).onclick = () => { S.flip = !S.flip; render(); };
  $('#eng', m).onclick = () => { S.engine = !S.engine; if (!S.engine && engine) engine.postMessage('stop'); render(); };
  if (S.engine) {
    const e = getEngine(), black = x.fen.split(' ')[1] === 'b';
    e.onmessage = ev => {
      const line = String(ev.data), s = line.match(/depth (\d+).*score (cp|mate) (-?\d+).* pv (.+)/), out = $('#eval');
      if (!s || !out || App.route !== 'analysis') return;
      const val = +s[3] * (black ? -1 : 1), c = clone(x.fen);
      const pv = s[4].split(' ').slice(0, 6).map(u => { const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return mv ? mv.san : ''; }).join(' ');
      out.textContent = `${s[2] === 'mate' ? 'Mate in ' + Math.abs(val) : (val > 0 ? '+' : '') + (val / 100).toFixed(2)} (depth ${s[1]}) ${pv}`;
    };
    e.postMessage('stop'); e.postMessage('position fen ' + x.fen); e.postMessage('go depth 16');
  }
};
App.forms.loadpos = v => {
  const t = v.t.trim(), S = App.state;
  if (new Chess().validate_fen(t).valid) S.hist = [{ fen: t, san: '', last: null }]; else S.hist = parsePgn(t);
  if (S.hist.length < 2 && !new Chess().validate_fen(t).valid) throw new Error('Could not read that FEN or PGN');
  S.at = S.hist.length - 1; render();
};
