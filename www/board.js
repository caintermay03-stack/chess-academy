/* Small dependency-free chess board (click to move, drag also works). */
(function () {
  const G = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  window.Board = function (el, opts) {
    const o = Object.assign({ fen: 'start', flip: false, canMove: () => false, onMove: () => {}, last: null, editor: null }, opts);
    let sel = null;
    const game = () => { const c = new Chess(); if (o.fen !== 'start') c.load(o.fen); return c; };
    function draw() {
      const c = game(), files = 'abcdefgh'.split(''), ranks = [8, 7, 6, 5, 4, 3, 2, 1];
      if (o.flip) { files.reverse(); ranks.reverse(); }
      const targets = sel ? c.moves({ square: sel, verbose: true }).map(m => m.to) : [];
      el.className = 'board'; el.innerHTML = '';
      ranks.forEach((r, ri) => files.forEach((f, fi) => {
        const sq = f + r, p = c.get(sq), d = document.createElement('div');
        d.className = 'sq ' + (('abcdefgh'.indexOf(f) + r) % 2 ? 'dark' : 'light') + (sq === sel ? ' sel' : '') + (o.last && o.last.includes(sq) ? ' last' : '') + (targets.includes(sq) ? ' tgt' : '');
        d.dataset.sq = sq;
        if (p) d.innerHTML = `<span class="pc ${p.color}">${G[p.type]}︎</span>`;
        if (fi === 0) d.insertAdjacentHTML('beforeend', `<i class="rk">${r}</i>`);
        if (ri === 7) d.insertAdjacentHTML('beforeend', `<i class="fl">${f}</i>`);
        el.appendChild(d);
      }));
    }
    function tryMove(from, to) {
      const c = game(), m = c.moves({ square: from, verbose: true }).filter(x => x.to === to);
      if (!m.length) return false;
      let promotion;
      if (m[0].flags.includes('p')) promotion = (prompt('Promote to q, r, b or n', 'q') || 'q').toLowerCase().replace(/[^qrbn]/g, '') || 'q';
      const mv = c.move({ from, to, promotion }); if (!mv) return false;
      sel = null; o.onMove(mv, c.fen()); return true;
    }
    let down = null;
    el.onpointerdown = e => {
      const s = e.target.closest('.sq'); if (!s) return; const sq = s.dataset.sq;
      if (o.editor) return o.editor(sq);
      if (!o.canMove()) return;
      if (sel && sel !== sq && tryMove(sel, sq)) return;
      const c = game(), p = c.get(sq);
      sel = p && p.color === c.turn() ? sq : null; down = sel; draw();
    };
    el.onpointerup = e => {
      const t = document.elementFromPoint(e.clientX, e.clientY), s = t && t.closest('.sq');
      if (down && s && s.dataset.sq !== down) tryMove(down, s.dataset.sq);
      down = null;
    };
    draw();
    return { set(n) { Object.assign(o, n); sel = null; draw(); }, fen: () => game().fen() };
  };
})();
