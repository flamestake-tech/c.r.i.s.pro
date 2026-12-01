// Simula a API db/user/room do artifact (compartilhada entre abas via localStorage) para testar o multiplayer.
(function () {
  const UID = window.__MOCK_UID || 'u_' + Math.random().toString(36).slice(2, 7);
  const KEY = '__mockdb';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { return {}; } };
  const subs = new Set();
  const notify = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  window.addEventListener('storage', e => { if (e.key === KEY) notify(); });
  const write = (fn) => { const d = load(); fn(d); localStorage.setItem(KEY, JSON.stringify(d)); setTimeout(notify, 0); };
  const meta = { fromCache: false, hasPendingWrites: false };
  const canWrite = (path) => { // regras: pcs/{self}, gm/{self} só o dono do caminho
    const s = path.split('/');
    if ((s[0] === 'pcs' || s[0] === 'gm') && s[1] !== UID) return false;
    if (s[0] === 'data' && s[1] === 'users' && s[2] !== UID) return false;
    return true;
  };
  const canRead = (path) => { const s = path.split('/'); return !(s[0] === 'data' && s[1] === 'users' && s[2] !== UID); };
  function snap(path, d) { const v = d[path]; const ok = v != null && canRead(path); return { id: path.split('/').pop(), exists: ok, data: () => ok ? JSON.parse(JSON.stringify(v)) : undefined, metadata: meta }; }
  function docRef(path) {
    return {
      id: path.split('/').pop(), path,
      get: async () => snap(path, load()),
      set: async (data) => { if (!canWrite(path)) throw { code: 'invalid_argument', message: 'rule' }; write(d => { d[path] = data; }); },
      update: async (data) => { if (!canWrite(path)) throw { code: 'invalid_argument' }; write(d => { d[path] = Object.assign({}, d[path], data); }); },
      delete: async () => { write(d => { delete d[path]; }); },
      onSnapshot(next) { const f = () => next(snap(path, load())); subs.add(f); setTimeout(f, 0); return () => subs.delete(f); },
      collection: (p) => colRef(path + '/' + p),
    };
  }
  function colRef(path, q) {
    q = q || {};
    const run = () => {
      const d = load(); const pre = path + '/';
      let rows = Object.keys(d).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/') && canRead(k)).map(k => snap(k, d));
      for (const [f, op, v] of q.where || []) rows = rows.filter(r => { const x = r.data()[f]; return op === '==' ? x === v : op === '!=' ? x !== v : true; });
      if (q.orderBy) rows.sort((a, b) => ((a.data()[q.orderBy[0]] || 0) - (b.data()[q.orderBy[0]] || 0)) * (q.orderBy[1] === 'desc' ? -1 : 1));
      if (q.limit) rows = rows.slice(0, q.limit);
      return { docs: rows, size: rows.length, empty: !rows.length, docChanges: () => [], metadata: meta };
    };
    return {
      path,
      where: (f, op, v) => colRef(path, Object.assign({}, q, { where: (q.where || []).concat([[f, op, v]]) })),
      orderBy: (f, dir) => colRef(path, Object.assign({}, q, { orderBy: [f, dir || 'asc'] })),
      limit: (n) => colRef(path, Object.assign({}, q, { limit: n })),
      get: async () => run(),
      onSnapshot(next) { const f = () => next(run()); subs.add(f); setTimeout(f, 0); return () => subs.delete(f); },
      doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
      add: async (data) => { const r = docRef(path + '/' + Math.random().toString(36).slice(2)); await r.set(data); return r; },
    };
  }
  const db = { doc: docRef, collection: (p) => colRef(p) };
  const user = { id: async () => UID, me: async () => ({ id: UID }), isOwner: async () => UID === 'mestre', canEdit: async () => UID === 'mestre', can: async () => true,
    profiles: async (ids) => Object.fromEntries(ids.map(i => [i, { id: i, name: i === 'mestre' ? 'Ana (mestre)' : 'Beto (jogador)' }])) };
  const room = { join: async () => ({ presence() {}, onPeers(fn) { fn([{ state: { uid: 'mestre' } }, { state: { uid: 'jogador' } }]); }, leave() {} }) };
  window.claude = { use: async (n) => ({ db, user, room }[n] || null) };
})();
