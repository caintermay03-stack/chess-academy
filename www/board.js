/* Lichess board (Chessground) with sounds. Same interface for every page: Board(el, options). */
(function () {
  const audio = {};
  function sound(name) {
    const a = audio[name] || (audio[name] = new Audio(`lib/sfx-${name}.mp3`));
    a.currentTime = 0; const p = a.play(); if (p) p.catch(() => {});
  }
  const soundFor = (c, san) => c.in_checkmate() ? 'checkmate' : c.in_check() ? 'check' : /x/.test(san || '') ? 'capture' : 'move';
  const pieces = fen => (fen.split(' ')[0].match(/[a-z]/gi) || []).length;
  // the pages rebuild their boards after every change, so remember what each board showed last
  const seen = {};
  let boards = [];

  function dests(c) {
    const map = new Map();
    c.moves({ verbose: true }).forEach(m => map.set(m.from, [...(map.get(m.from) || []), m.to]));
    return map;
  }
  function askPromotion(el, color, done) {
    const box = document.createElement('div'); box.className = 'promo cg-wrap';
    [['q', 'queen'], ['n', 'knight'], ['r', 'rook'], ['b', 'bishop']].forEach(([k, name]) => {
      const b = document.createElement('button'); b.type = 'button'; b.title = name;
      b.innerHTML = `<piece class="${name} ${color}"></piece>`;
      b.onclick = e => { e.stopPropagation(); box.remove(); done(k); };
      box.appendChild(b);
    });
    box.onclick = () => { box.remove(); done(null); };
    el.appendChild(box);
  }

  window.Board = function (el, opts) {
    const o = Object.assign({ fen: 'start', flip: false, canMove: () => false, onMove: () => {}, last: null }, opts);
    boards = boards.filter(b => b.el.isConnected || (b.cg.destroy(), false));
    const key = [App.route, App.arg && App.arg.id || '', el.id].join('|');
    el.className = 'board'; el.innerHTML = '';
    const wrap = el.appendChild(document.createElement('div'));
    const game = () => { const c = new Chess(); if (o.fen !== 'start') c.load(o.fen); return c; };

    function config() {
      const c = game(), turn = c.turn() === 'w' ? 'white' : 'black', mine = o.canMove();
      return {
        fen: c.fen(), orientation: o.flip ? 'black' : 'white', turnColor: turn, check: c.in_check() ? turn : false,
        lastMove: o.last || undefined,
        movable: { free: false, color: mine ? turn : undefined, dests: mine ? dests(c) : new Map(), showDests: true, events: { after: moved } }
      };
    }
    function moved(from, to) {
      const c = game(), before = c.fen(), list = c.moves({ verbose: true }).filter(m => m.from === from && m.to === to);
      if (!list.length) return cg.set(config());
      const finish = promotion => {
        const mv = c.move({ from, to, promotion });
        seen[key] = { fen: c.fen(), before, at: Date.now() };
        cg.set({ fen: c.fen(), check: c.in_check(), movable: { color: undefined } });
        sound(soundFor(c, mv.san));
        o.onMove(mv, c.fen());
      };
      if (!list[0].flags.includes('p')) return finish();
      askPromotion(el, c.turn() === 'w' ? 'white' : 'black', p => p ? finish(p) : cg.set(config()));
    }

    const now = game().fen(), old = seen[key], changed = old && old.fen !== now;
    // start from the previous position so that the new move slides into place
    const start = config(); if (changed) start.fen = old.fen;
    const cg = CG.Chessground(wrap, Object.assign({
      coordinates: true, animation: { enabled: true, duration: 250 }, highlight: { lastMove: true, check: true },
      draggable: { enabled: true, showGhost: true }, selectable: { enabled: true }, premovable: { enabled: false }
    }, start));
    boards.push({ el, cg });
    if (changed) {
      const rejected = now === old.before && Date.now() - old.at < 2000, ownMove = Date.now() - old.at < 600;
      setTimeout(() => {
        if (!el.isConnected) return;
        cg.set(config());
        if (rejected) sound('error');
        else if (o.last) { const c = game(); sound(soundFor(c, pieces(now) < pieces(old.fen) ? 'x' : '')); }
      }, ownMove ? 350 : 30);
    }
    seen[key] = { fen: now, before: old && old.before, at: old && old.at };
    return { set(n) { Object.assign(o, n); cg.set(config()); }, fen: () => game().fen() };
  };
})();
