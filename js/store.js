/* Camada de persistência.
   Nuvem: banco de dados do artifact (contas Claude, tempo real, regras de acesso por caminho).
   Local: fallback no navegador quando o banco não está disponível (ex.: visualização sem login).
   Estrutura de caminhos (veja docs/ARQUITETURA.md):
     pcs/{uid}/sheets/{cid}      fichas (só o dono grava)
     pcs/{uid}/hb/{id}           conteúdo homebrew do usuário
     pcs/{uid}/joins/{campId}    campanhas em que o usuário entrou
     pcs/{uid}/ev/{id}           rolagens/chat/atividade publicados pelo usuário (com campId)
     gm/{uid}/camps/{campId}     campanhas do mestre (só o mestre grava): combate, NPCs, configurações
     rost/{campId}/m/{uid}       participação na campanha (personagem escolhido, iniciativa)
     codes/{code}                código de convite → campanha
     idx/{campId}                índice de campanhas (painel do administrador)
     req/{campId}/r/{id}         pedidos do mestre para alterar fichas (aplicados pelo dono)
     content/{id}                conteúdo personalizado global (só administradores gravam)
     data/users/{uid}/{id}       rolagens ocultas do mestre (privadas) */
(function (g) {
  'use strict';
  const LS_KEY = 'op-vtt-local-v1';
  const listeners = new Set();
  const S = { mode: 'starting', db: null, user: null, room: null, uid: null, isOwner: false, canEdit: false, canWrite: null, note: '' };

  // ---------- fila de escrita: uma por documento, coalescendo ----------
  const queue = new Map();
  function writeDoc(path, data) {
    let q = queue.get(path);
    if (!q) { q = { busy: false, next: null, waiters: [] }; queue.set(path, q); }
    q.next = data;
    const p = new Promise((res, rej) => q.waiters.push({ res, rej }));
    if (!q.busy) flush(path, q);
    return p;
  }
  async function flush(path, q) {
    q.busy = true;
    while (q.next) {
      const data = q.next; q.next = null; const ws = q.waiters; q.waiters = [];
      let err = null;
      try { await S.db.doc(path).set(data); }
      catch (e) {
        err = e;
        if (e && e.code === 'unavailable') { await sleep(400 + Math.random() * 600); try { await S.db.doc(path).set(data); err = null; } catch (e2) { err = e2; } }
      }
      if (err) { emit('error', { path, error: err }); ws.forEach(w => w.rej(err)); } else { emit('saved', path); ws.forEach(w => w.res()); }
    }
    q.busy = false;
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  function emit(type, payload) { listeners.forEach(fn => { try { fn(type, payload); } catch (_) {} }); }

  // ---------- modo local ----------
  const L = {
    data: null, subs: [],
    load() { if (this.data) return this.data; try { this.data = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (_) { this.data = {}; } return this.data; },
    persist() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.data)); } catch (_) { emit('error', { error: { message: 'Não foi possível gravar no navegador.' } }); } this.subs.forEach(s => s()); },
    col(path) { const d = this.load(); const pre = path + '/'; return Object.keys(d).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => ({ id: k.slice(pre.length), data: d[k] })); },
  };

  async function init() {
    S.mode = 'starting';
    const timer = new Promise(r => setTimeout(() => r('timeout'), 10000));
    let db = null, user = null, room = null;
    try {
      if (g.OP_BACKEND && g.OP_BACKEND.enabled()) { // hospedagem própria (Supabase): mesmo formato de API
        const b = await g.OP_BACKEND.connect(); db = b.db; user = b.user; room = b.room; S.assetsObj = b.assets; S.shareFileFn = b.shareFile; S.backend = b.name || 'supabase'; S.me = b.me || null; S.signOut = b.signOut || null;
      } else if (g.claude && typeof g.claude.use === 'function') {
        [db, user] = await Promise.race([Promise.all([g.claude.use('db'), g.claude.use('user')]), timer.then(() => [null, null])]);
        try { room = await Promise.race([g.claude.use('room'), sleep(4000).then(() => null)]); } catch (_) { room = null; }
      }
    } catch (e) { db = null; S.connErr = (e && e.message) || String(e); }
    if (db && user) {
      S.db = db; S.user = user; S.room = room;
      try { S.uid = await user.id(); } catch (_) { S.uid = null; }
      try { S.isOwner = !!(await user.isOwner()); } catch (_) {}
      try { S.canEdit = !!(await user.canEdit()); } catch (_) {}
      try { S.canWrite = await user.can('data.write'); } catch (_) { S.canWrite = null; }
      if (S.uid) { S.mode = 'cloud'; emit('mode', S.mode); return S; }
    }
    S.mode = 'local'; S.uid = 'local-user'; S.isOwner = true; S.canEdit = true; S.canWrite = true;
    S.note = S.connErr ? 'Não foi possível conectar ao banco (' + S.connErr + '). Os dados ficam somente neste navegador até a conexão voltar.' : 'Banco de dados indisponível nesta visualização: os dados ficam somente neste navegador.';
    emit('mode', S.mode);
    return S;
  }

  // ---------- assinaturas genéricas ----------
  function watchDoc(path, cb) {
    if (S.mode === 'local') {
      const fn = () => { const d = L.load()[path]; cb(d ? { exists: true, data: d, id: path.split('/').pop() } : { exists: false }); };
      L.subs.push(fn); fn(); return () => { L.subs = L.subs.filter(x => x !== fn); };
    }
    let done = false; const t = setTimeout(() => { if (!done) emit('slow', path); }, 10000);
    return S.db.doc(path).onSnapshot(s => { if (!s.metadata.fromCache) { done = true; clearTimeout(t); } cb({ exists: s.exists, data: s.exists ? s.data() : null, id: s.id, pending: s.metadata.hasPendingWrites }); },
      e => { done = true; clearTimeout(t); emit('error', { path, error: e }); });
  }
  function watchCol(path, cb, q) {
    q = q || {};
    if (S.mode === 'local') {
      const fn = () => {
        let rows = L.col(path);
        if (q.where) rows = rows.filter(r => r.data && r.data[q.where[0]] === q.where[2]);
        if (q.orderBy) rows.sort((a, b) => ((a.data[q.orderBy[0]] || 0) - (b.data[q.orderBy[0]] || 0)) * (q.orderBy[1] === 'desc' ? -1 : 1));
        if (q.limit) rows = rows.slice(0, q.limit);
        cb(rows);
      };
      L.subs.push(fn); fn(); return () => { L.subs = L.subs.filter(x => x !== fn); };
    }
    let ref = S.db.collection(path);
    if (q.where) ref = ref.where(q.where[0], q.where[1], q.where[2]);
    if (q.orderBy) ref = ref.orderBy(q.orderBy[0], q.orderBy[1]);
    if (q.limit) ref = ref.limit(q.limit);
    let done = false; const t = setTimeout(() => { if (!done) emit('slow', path); }, 10000);
    return ref.onSnapshot(s => { if (!s.metadata.fromCache) { done = true; clearTimeout(t); } cb(s.docs.map(d => ({ id: d.id, data: d.data() }))); },
      e => { done = true; clearTimeout(t); emit('error', { path, error: e }); });
  }
  async function getDoc(path) {
    if (S.mode === 'local') { const d = L.load()[path]; return d ? { exists: true, data: d } : { exists: false }; }
    const s = await S.db.doc(path).get(); return { exists: s.exists, data: s.exists ? s.data() : null };
  }
  async function getCol(path, q) {
    q = q || {};
    if (S.mode === 'local') { let rows = L.col(path); if (q.where) rows = rows.filter(r => r.data[q.where[0]] === q.where[2]); if (q.orderBy) rows.sort((a, b) => ((a.data[q.orderBy[0]] || 0) - (b.data[q.orderBy[0]] || 0)) * (q.orderBy[1] === 'desc' ? -1 : 1)); return q.limit ? rows.slice(0, q.limit) : rows; }
    let ref = S.db.collection(path); if (q.where) ref = ref.where(...q.where); if (q.orderBy) ref = ref.orderBy(...q.orderBy); if (q.limit) ref = ref.limit(q.limit);
    const s = await ref.get(); return s.docs.map(d => ({ id: d.id, data: d.data() }));
  }
  function setDoc(path, data) {
    if (S.mode === 'local') { L.load()[path] = JSON.parse(JSON.stringify(data)); L.persist(); emit('saved', path); return Promise.resolve(); }
    return writeDoc(path, data);
  }
  async function delDoc(path) {
    if (S.mode === 'local') { delete L.load()[path]; L.persist(); return; }
    try { await S.db.doc(path).delete(); } catch (e) { emit('error', { path, error: e }); throw e; }
  }
  const newId = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 9));

  // ---------- Fichas ----------
  const sheetPath = (uid, cid) => `pcs/${uid}/sheets/${cid}`;
  function sheetDoc(ch) {
    return { data: ch, name: ch.ident.name || 'Sem nome', classId: ch.classId || '', nex: ch.nex, stage: ch.stage, portrait: ch.ident.portrait || '', updatedAt: Date.now() };
  }
  const saveTimers = new Map();
  // o mestre editando a ficha de um jogador (só onde o banco permite: Firebase)
  function saveSheetOf(uid, ch) { ch.updatedAt = Date.now(); const path = sheetPath(uid, ch.id); clearTimeout(saveTimers.get(path)); emit('dirty', path); saveTimers.set(path, setTimeout(() => setDoc(path, sheetDoc(ch)), 700)); }
  function saveSheet(ch, immediate) {
    ch.updatedAt = Date.now(); ch.owner = ch.owner || S.uid;
    const path = sheetPath(S.uid, ch.id);
    clearTimeout(saveTimers.get(path));
    emit('dirty', path);
    if (immediate) return setDoc(path, sheetDoc(ch));
    saveTimers.set(path, setTimeout(() => setDoc(path, sheetDoc(ch)), 700));
  }
  const watchMySheets = (cb) => watchCol(`pcs/${S.uid}/sheets`, cb);
  const watchSheet = (uid, cid, cb) => watchDoc(sheetPath(uid, cid), cb);
  const deleteSheet = (cid) => delDoc(sheetPath(S.uid, cid));

  // ---------- Conteúdo personalizado ----------
  const watchMyHomebrew = (cb) => watchCol(`pcs/${S.uid}/hb`, cb);
  const watchGlobalContent = (cb) => watchCol('content', cb);
  const saveHomebrew = (item, global) => setDoc(global ? `content/${item.id}` : `pcs/${S.uid}/hb/${item.id}`, item);
  const deleteHomebrew = (id, global) => delDoc(global ? `content/${id}` : `pcs/${S.uid}/hb/${id}`);

  // ---------- Campanhas ----------
  function code6() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = new Uint32Array(6); crypto.getRandomValues(r); r.forEach(x => s += a[x % a.length]); return s; }
  // código de convite: no Firebase, "MESA-1234" (e a campanha usa o próprio código como id); nos outros modos, 6 caracteres
  async function genCode() {
    if (S.backend !== 'firebase') return code6();
    for (let i = 0; i < 25; i++) { const n = new Uint32Array(1); crypto.getRandomValues(n); const c = 'MESA-' + String(1000 + n[0] % 9000); const r = await getDoc(`codes/${c}`).catch(() => ({ exists: false })); if (!r.exists) return c; }
    return 'MESA-' + code6().slice(0, 5);
  }
  async function createCampaign(info) {
    const code = await genCode(); const campId = S.backend === 'firebase' ? code : newId();
    const doc = { id: campId, gm: S.uid, name: info.name || 'Campanha sem nome', desc: info.desc || '', code, createdAt: Date.now(),
      settings: { allowGmEdit: true, sah: true }, combat: { active: false, round: 1, turn: 0, list: [] }, npcs: [], activity: [], banned: [] };
    await setDoc(`gm/${S.uid}/camps/${campId}`, doc);
    await setDoc(`codes/${code}`, { gm: S.uid, campId, createdAt: Date.now() });
    await setDoc(`idx/${campId}`, { gm: S.uid, name: doc.name, code, createdAt: Date.now() });
    return doc;
  }
  const watchMyCampaignsGM = (cb) => watchCol(`gm/${S.uid}/camps`, cb);
  const watchMyJoins = (cb) => watchCol(`pcs/${S.uid}/joins`, cb);
  const watchCampaign = (gm, campId, cb) => watchDoc(`gm/${gm}/camps/${campId}`, cb);
  const saveCampaign = (camp) => setDoc(`gm/${camp.gm}/camps/${camp.id}`, camp);
  async function findByCode(code) { let c = String(code || '').trim().toUpperCase().replace(/\s+/g, ''); if (S.backend === 'firebase' && /^\d{4}$/.test(c)) c = 'MESA-' + c; if (/^MESA\d{4}$/.test(c)) c = 'MESA-' + c.slice(4); const r = await getDoc(`codes/${c}`); return r.exists ? r.data : null; }
  async function joinCampaign(gm, campId, cid) {
    await setDoc(`pcs/${S.uid}/joins/${campId}`, { gm, campId, cid: cid || '', joinedAt: Date.now() });
    await setDoc(`rost/${campId}/m/${S.uid}`, { uid: S.uid, cid: cid || '', joinedAt: Date.now() });
  }
  async function setRoster(campId, patch, prev) { await setDoc(`rost/${campId}/m/${S.uid}`, Object.assign({ uid: S.uid }, prev || {}, patch)); }
  async function leaveCampaign(campId) { await delDoc(`pcs/${S.uid}/joins/${campId}`); await delDoc(`rost/${campId}/m/${S.uid}`); }
  const watchRoster = (campId, cb) => watchCol(`rost/${campId}/m`, cb);
  async function deleteCampaign(camp) {
    await delDoc(`gm/${camp.gm}/camps/${camp.id}`).catch(() => {});
    await delDoc(`codes/${camp.code}`).catch(() => {});
    await delDoc(`idx/${camp.id}`).catch(() => {});
  }
  const watchIndex = (cb) => watchCol('idx', cb);

  // ---------- Eventos (rolagens, chat, atividade) ----------
  let postCount = 0;
  async function postEvent(campId, ev) {
    const id = newId();
    const body = Object.assign({ campId, uid: S.uid, ts: Date.now() }, ev);
    await setDoc(`pcs/${S.uid}/ev/${id}`, body);
    if (++postCount % 25 === 0) prune(campId);
    return body;
  }
  async function prune(campId) {
    try {
      const rows = await getCol(`pcs/${S.uid}/ev`, { where: ['campId', '==', campId], orderBy: ['ts', 'desc'], limit: 1000 });
      for (const r of rows.slice(150)) await delDoc(`pcs/${S.uid}/ev/${r.id}`);
    } catch (_) {}
  }
  const watchEvents = (uid, campId, cb) => watchCol(`pcs/${uid}/ev`, cb, { where: ['campId', '==', campId], orderBy: ['ts', 'desc'], limit: 80 });
  async function postHidden(campId, ev) {
    const id = newId(); const body = Object.assign({ campId, uid: S.uid, ts: Date.now(), hidden: true }, ev);
    await setDoc(`data/users/${S.uid}/hr_${id}`, body); return body;
  }
  // rolagem de jogador com resultado oculto: o resultado completo vai para uma coleção que só o mestre lê (regras do Firestore)
  async function postSealed(campId, ev) { const body = Object.assign({ campId, uid: S.uid, ts: Date.now() }, ev); await setDoc(`sealed/${campId}/r/${ev.rid || newId()}`, body); return body; }
  const watchSealed = (campId, cb) => watchCol(`sealed/${campId}/r`, cb, { orderBy: ['ts', 'desc'], limit: 150 });
  const watchHidden = (campId, cb) => watchCol(`data/users/${S.uid}`, cb, { where: ['campId', '==', campId], orderBy: ['ts', 'desc'], limit: 60 });

  // ---------- Pedidos do mestre ----------
  const postRequest = (campId, req) => setDoc(`req/${campId}/r/${newId()}`, Object.assign({ from: S.uid, ts: Date.now() }, req));
  const watchRequests = (campId, cb) => watchCol(`req/${campId}/r`, cb);
  const deleteRequest = (campId, id) => delDoc(`req/${campId}/r/${id}`);

  // ---------- Pessoas ----------
  const nameCache = {};
  async function names(ids) {
    const want = [...new Set(ids.filter(Boolean))];
    if (S.mode === 'local') { want.forEach(i => nameCache[i] = 'Você (local)'); return nameCache; }
    if (!S.user || !want.length) return nameCache;
    try { const ps = await S.user.profiles(want); for (const i of want) nameCache[i] = (ps && ps[i] && ps[i].name) || nameCache[i] || ''; } catch (_) {}
    return nameCache;
  }

  // ---------- Presença ----------
  const rooms = {};
  async function joinPresence(campId, state, onPeers) {
    if (!S.room) return null;
    try {
      const r = rooms[campId] || (rooms[campId] = await S.room.join('camp-' + campId));
      r.presence(state); r.onPeers(onPeers); return r;
    } catch (_) { return null; }
  }

  // armazenamento de arquivos: o do runtime (claude assets) ou o da hospedagem própria
  async function assets() { if (S.assetsObj) return S.assetsObj; if (S.mode === 'local') return null; try { return g.claude && await g.claude.use('assets'); } catch (_) { return null; } }
  // compartilhamento de arquivo com os participantes de uma campanha (aplicado no backend próprio; no runtime claude os arquivos não têm ACL)
  async function shareFile(assetId, campId, on) { if (S.shareFileFn && assetId) return S.shareFileFn(assetId, campId, on); }
  g.OP_STORE = { S, init, assets, shareFile, on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }, newId,
    watchDoc, watchCol, getDoc, getCol, setDoc, delDoc,
    saveSheet, saveSheetOf, genCode, watchMySheets, watchSheet, deleteSheet, sheetPath,
    watchMyHomebrew, watchGlobalContent, saveHomebrew, deleteHomebrew,
    createCampaign, watchMyCampaignsGM, watchMyJoins, watchCampaign, saveCampaign, findByCode, joinCampaign, setRoster, leaveCampaign, watchRoster, deleteCampaign, watchIndex,
    postEvent, watchEvents, postHidden, watchHidden, postSealed, watchSealed, postRequest, watchRequests, deleteRequest, names, joinPresence };
})(typeof globalThis !== 'undefined' ? globalThis : this);
