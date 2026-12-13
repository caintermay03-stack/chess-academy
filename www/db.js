/* Data layer: same interface for Demo (localStorage) and Supabase. */
(function () {
  const C = window.CONFIG, live = !!(C.supabaseUrl && C.supabaseAnonKey);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const listeners = [];
  const changed = () => listeners.forEach(f => f());
  const DB = window.DB = { live, uid, onChange: f => listeners.push(f) };

  if (!live) {
    const KEY = 'academy-demo-v1';
    const load = () => JSON.parse(localStorage.getItem(KEY) || 'null') || seed();
    const save = s => localStorage.setItem(KEY, JSON.stringify(s));
    function seed() {
      const s = { profiles: [
        { id: 'a1', username: 'admin', name: 'Admin', role: 'admin', active: true, password: 'demo123' },
        { id: 'c1', username: 'coach', name: 'Demo Coach', role: 'coach', active: true, password: 'demo123' },
        { id: 's1', username: 'student', name: 'Demo Student', role: 'student', active: true, batch: 'b1', password: 'demo123' },
        { id: 's2', username: 'student2', name: 'Second Student', role: 'student', active: true, batch: 'b1', password: 'demo123' }],
        batches: [{ id: 'b1', name: 'Beginners', coach: 'c1' }],
        puzzles: [
          { id: 'p1', title: 'Back rank mate', theme: 'Mate in 1', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', solution: ['Rd8#'] },
          { id: 'p2', title: 'Scholar finish', theme: 'Mate in 1', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['Qxf7#'] }],
        homework: [{ id: 'h1', title: 'Week 1: Checkmates', batch: 'b1', puzzles: ['p1', 'p2'], due: '' }],
        openings: [{ id: 'o1', name: 'Italian Game', color: 'w', lines: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5'] }],
        studies: [{ id: 't1', title: 'Opening principles', chapters: [{ name: 'Control the centre', pgn: '1. e4 {Take space in the centre.} e5 2. Nf3 {Develop and attack.} Nc6 3. Bc4 {Aim at f7.}' }] }],
        announcements: [{ id: 'n1', text: 'Welcome to the academy!', at: Date.now() }] };
      save(s); return s;
    }
    const clean = p => { const { password, ...r } = p; return r; };
    let me = null;
    Object.assign(DB, {
      async init() { const id = sessionStorage.getItem('uid'); const p = id && (load().profiles || []).find(x => x.id === id); me = p && p.active ? clean(p) : null; return me; },
      async login(u, pw) { const p = load().profiles.find(x => x.username === u && x.password === pw);
        if (!p) throw new Error('Wrong username or password'); if (!p.active) throw new Error('Account is disabled');
        sessionStorage.setItem('uid', p.id); return (me = clean(p)); },
      async logout() { sessionStorage.removeItem('uid'); me = null; },
      async list(t) { const rows = load()[t] || []; return t === 'profiles' ? rows.map(clean) : rows; },
      async save(t, row) { const s = load(); s[t] = s[t] || []; row.id = row.id || uid(); row.owner = row.owner || me.id;
        const i = s[t].findIndex(x => x.id === row.id); if (i < 0) s[t].push(row); else s[t][i] = { ...s[t][i], ...row };
        save(s); changed(); return row; },
      async remove(t, id) { const s = load(); s[t] = (s[t] || []).filter(x => x.id !== id); save(s); changed(); },
      async createUser(d) { if (load().profiles.some(x => x.username === d.username)) throw new Error('Username already taken');
        return (await DB.save('profiles', { ...d, active: true, created: new Date().toISOString() })).id; },
      async resetPassword(id, password) { return DB.save('profiles', { id, password }); },
      async changePassword(password) { return DB.save('profiles', { id: me.id, password }); },
      async checkPassword(u, password) { return load().profiles.some(x => x.username === u && x.password === password); }
    });
    window.addEventListener('storage', e => { if (e.key === KEY) changed(); });
    return;
  }

  const sb = supabase.createClient(C.supabaseUrl, C.supabaseAnonKey);
  const email = u => u + '@' + C.loginDomain;
  const PCOLS = ['id', 'username', 'name', 'role', 'active', 'batch', 'fide'];
  let me = null;
  const ok = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  Object.assign(DB, {
    async init() {
      const { data } = await sb.auth.getSession(); if (!data.session) return (me = null);
      me = ok(await sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle());
      if (!me || !me.active) { await sb.auth.signOut(); return (me = null); }
      let timer; sb.channel('all').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(timer); timer = setTimeout(changed, 150); }).subscribe();
      return me;
    },
    async login(u, pw) { ok(await sb.auth.signInWithPassword({ email: email(u), password: pw }));
      if (!(await DB.init())) throw new Error('Account is not active. Ask the admin.'); return me; },
    async logout() { await sb.removeAllChannels(); await sb.auth.signOut(); me = null; },
    async list(t) {
      let out = [], from = 0;
      for (;;) { const rows = ok(await sb.from(t).select('*').order('id').range(from, from + 999)); out = out.concat(rows); if (rows.length < 1000) break; from += 1000; }
      return t === 'profiles' ? out : out.map(r => ({ ...r.data, id: r.id, owner: r.owner }));
    },
    async save(t, row) {
      if (t === 'profiles') { const u = {}; PCOLS.forEach(k => { if (k in row) u[k] = row[k]; }); ok(await sb.from(t).update(u).eq('id', row.id)); changed(); return row; }
      const isNew = !row.id; row.id = row.id || uid(); row.owner = row.owner || me.id;
      const { id, owner, ...data } = row;
      // insert and update are separate so that each security rule applies cleanly
      if (isNew) ok(await sb.from(t).insert({ id, owner, data }));
      else { const r = ok(await sb.from(t).update({ data }).eq('id', id).select('id')); if (!r.length) ok(await sb.from(t).insert({ id, owner, data })); }
      changed(); return row;
    },
    async remove(t, id) { ok(await sb.from(t).delete().eq('id', id)); changed(); },
    async createUser(d) {
      // separate client so the admin stays signed in
      const tmp = supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'tmp' } });
      const r = await tmp.auth.signUp({ email: email(d.username), password: d.password });
      if (r.error) throw new Error(r.error.message);
      const { password, ...p } = d;
      await DB.save('profiles', { ...p, id: r.data.user.id, active: true });
      return r.data.user.id;
    },
    async resetPassword(id, pw) { ok(await sb.rpc('admin_set_password', { target: id, new_password: pw })); },
    async changePassword(password) { ok(await sb.auth.updateUser({ password })); },
    async checkPassword(u, password) {
      // separate client so the admin stays signed in; no sign-out, which would end the user's own sessions
      const tmp = supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'tmp' } });
      const r = await tmp.auth.signInWithPassword({ email: email(u), password });
      if (!r.error) return true;
      if (/invalid login/i.test(r.error.message)) return false;
      throw new Error(r.error.message);
    }
  });
})();
