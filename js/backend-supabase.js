/* Adaptador para hospedagem própria no Supabase.
   Expõe as MESMAS interfaces usadas pelo app no runtime original (db, user, room, assets), então o resto do código não muda.
   Ativa somente quando js/config.js tem supabaseUrl e supabaseAnonKey preenchidos.
   - Login: Google (Supabase Auth).
   - Banco: tabela public.docs (caminho → JSON), com permissões verificadas por RLS no PostgreSQL (server/supabase/schema.sql).
   - Tempo real: Supabase Realtime (postgres_changes); cada mudança refaz as consultas afetadas.
   - Arquivos: bucket privado "files"; o service worker (sw.js) atende /_blob/{id} baixando com o token do usuário. */
(function (g) {
  'use strict';
  const C = g.OP_CONFIG || {};
  let sb = null, session = null, uid = null;
  const enabled = () => !!(C.supabaseUrl && C.supabaseAnonKey);
  const parentOf = (p) => p.replace(/\/[^/]+$/, '');
  const meta = { fromCache: false, hasPendingWrites: false };
  const watchers = new Set(); // {kind:'doc'|'col', path, run}
  let timer = null; const dirty = new Set();
  function bump(path) {
    const par = parentOf(path);
    for (const w of watchers) if ((w.kind === 'doc' && w.path === path) || (w.kind === 'col' && w.path === par)) dirty.add(w);
    clearTimeout(timer); timer = setTimeout(() => { const l = [...dirty]; dirty.clear(); l.forEach(w => w.run()); }, 60);
  }
  function refreshAll() { watchers.forEach(w => w.run()); }

  // ---------- db ----------
  function docSnap(path, row) { return { id: path.split('/').pop(), exists: !!row, data: () => row ? JSON.parse(JSON.stringify(row.data)) : undefined, metadata: meta }; }
  function docRef(path) {
    const get = async () => { const { data, error } = await sb.from('docs').select('path,data').eq('path', path).maybeSingle(); if (error) throw error; return docSnap(path, data); };
    return {
      id: path.split('/').pop(), path, get,
      set: async (data) => { const { error } = await sb.from('docs').upsert({ path, parent: parentOf(path), data }); if (error) throw error; bump(path); },
      update: async (patch) => { const s = await get(); const { error } = await sb.from('docs').upsert({ path, parent: parentOf(path), data: Object.assign({}, s.exists ? s.data() : {}, patch) }); if (error) throw error; bump(path); },
      delete: async () => { const { error } = await sb.from('docs').delete().eq('path', path); if (error) throw error; bump(path); },
      onSnapshot(next, err) { const w = { kind: 'doc', path, run: () => get().then(next, e => err && err(e)) }; watchers.add(w); w.run(); return () => watchers.delete(w); },
      collection: (p) => colRef(path + '/' + p),
    };
  }
  function colRef(path, q) {
    q = q || {};
    const run = async () => {
      let r = sb.from('docs').select('path,data').eq('parent', path);
      for (const [f, op, v] of q.where || []) { const col = 'data->>' + f; r = op === '==' ? r.eq(col, String(v)) : op === '!=' ? r.neq(col, String(v)) : r; }
      if (q.orderBy) r = r.order('data->' + q.orderBy[0], { ascending: q.orderBy[1] !== 'desc' });
      if (q.limit) r = r.limit(q.limit);
      const { data, error } = await r; if (error) throw error;
      const docs = (data || []).map(row => docSnap(row.path, row));
      return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta };
    };
    return {
      path,
      where: (f, op, v) => colRef(path, Object.assign({}, q, { where: (q.where || []).concat([[f, op, v]]) })),
      orderBy: (f, dir) => colRef(path, Object.assign({}, q, { orderBy: [f, dir || 'asc'] })),
      limit: (n) => colRef(path, Object.assign({}, q, { limit: n })),
      get: run,
      onSnapshot(next, err) { const w = { kind: 'col', path, run: () => run().then(next, e => err && err(e)) }; watchers.add(w); w.run(); return () => watchers.delete(w); },
      doc: (id) => docRef(path + '/' + (id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 9)))),
    };
  }
  const db = { doc: docRef, collection: (p) => colRef(p) };

  // ---------- user ----------
  const user = {
    id: async () => uid, me: async () => ({ id: uid }),
    isOwner: async () => { const { data } = await sb.from('admins').select('uid').eq('uid', uid).maybeSingle(); return !!data; },
    canEdit: async () => true, can: async () => true,
    profiles: async (ids) => { const { data } = await sb.from('profiles').select('id,name,avatar').in('id', ids.filter(i => /^[0-9a-f-]{36}$/.test(i))); return Object.fromEntries((data || []).map(p => [p.id, { id: p.id, name: p.name || '', avatar: p.avatar }])); },
    signOut: async () => { await sb.auth.signOut(); location.reload(); },
  };

  // ---------- presença ----------
  const room = { join: async (name) => {
    const ch = sb.channel(name, { config: { presence: { key: uid } } }); let peersFn = null; let st = null;
    ch.on('presence', { event: 'sync' }, () => { if (peersFn) peersFn(Object.values(ch.presenceState()).flat().map(s => ({ state: s }))); });
    await new Promise(res => ch.subscribe(s => { if (s === 'SUBSCRIBED') res(); }));
    return { presence(state) { st = state; ch.track(state); }, onPeers(fn) { peersFn = fn; }, leave() { ch.unsubscribe(); } };
  } };

  // ---------- arquivos ----------
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
  const nameOf = (id) => { const m = /^([0-9a-f-]{36})_([px])_([a-z0-9]+)$/.exec(id || ''); return m ? `${m[1]}/${m[2]}/${m[3]}` : null; };
  const assets = {
    // opts.private = true → só o dono (e campanhas liberadas em file_acl) pode ler
    upload: async (blob, opts) => {
      const kind = opts && opts.private ? 'x' : 'p'; const r = rid(); const name = `${uid}/${kind}/${r}`;
      const { error } = await sb.storage.from('files').upload(name, blob, { contentType: blob.type || 'application/octet-stream', upsert: false });
      if (error) throw error; const id = `${uid}_${kind}_${r}`;
      return { id, url: '/_blob/' + id, sizeBytes: blob.size, contentType: blob.type || 'application/octet-stream' };
    },
    delete: async (id) => { const n = nameOf(id); if (n) await sb.storage.from('files').remove([n]); },
  };
  async function shareFile(id, campId, on) {
    const n = nameOf(id); if (!n || !campId) return;
    if (on) await sb.from('file_acl').upsert({ file: n, camp: campId }); else await sb.from('file_acl').delete().eq('file', n).eq('camp', campId);
  }

  // ---------- service worker para /_blob/ ----------
  async function setupSW() {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 3000); });
    const send = () => { const t = navigator.serviceWorker.controller || reg.active; if (t && session) t.postMessage({ type: 'auth', url: C.supabaseUrl, key: C.supabaseAnonKey, token: session.access_token }); };
    send(); navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'need-auth') send(); });
    g.__opSendAuth = send;
  }

  // ---------- tela de login ----------
  function loginScreen() {
    return new Promise(() => {
      const d = document.createElement('div'); d.className = 'ov'; d.id = 'login';
      d.innerHTML = `<div class="modal" style="max-width:420px;text-align:center"><div class="mb" style="padding:28px"><img src="img/logo.png" alt="C.R.I.S. PRO" style="max-width:240px;height:auto"><h2 style="margin:16px 0 8px">Entrar</h2><p class="small muted">Use sua conta Google para acessar suas fichas e campanhas.</p><button class="btn primary" id="gIn" style="margin-top:14px;width:100%">Entrar com Google</button><p class="tiny muted" id="gMsg" style="margin-top:10px"></p></div></div>`;
      document.body.appendChild(d);
      d.querySelector('#gIn').addEventListener('click', async () => { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.search } }); if (error) d.querySelector('#gMsg').textContent = error.message; });
    });
  }

  async function connect() {
    const mod = await import(C.supabaseJs || 'https://esm.sh/@supabase/supabase-js@2');
    sb = mod.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    ({ data: { session } } = await sb.auth.getSession());
    if (!session) await loginScreen(); // a página é redirecionada para o Google; volta já com sessão
    uid = session.user.id;
    sb.auth.onAuthStateChange((_e, s) => { if (s) { session = s; sb.realtime.setAuth(s.access_token); if (g.__opSendAuth) g.__opSendAuth(); } });
    sb.realtime.setAuth(session.access_token);
    sb.channel('docs-all').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => { const path = (p.new && p.new.path) || (p.old && p.old.path); if (path) bump(path); }).subscribe();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });
    try { await setupSW(); } catch (e) { console.warn('service worker', e); }
    return { db, user, room, assets, shareFile };
  }
  g.OP_BACKEND = { enabled, connect, client: () => sb };
})(typeof globalThis !== 'undefined' ? globalThis : this);
