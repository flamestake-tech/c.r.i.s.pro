/* Adaptador Firebase (Authentication com Google + Cloud Firestore) para o C.R.I.S. PRO.
   Ativa quando window.FIREBASE_CONFIG existe (definido no index.html). O SDK modular é carregado da CDN do Google
   pelo próprio index.html (sem Node, npm ou build) e entregue aqui por window.__fbReady.

   O app interno usa caminhos lógicos; aqui eles viram a estrutura do Firestore:
     fichas/{fichaId}                          ficha (ownerId, ownerName, campanhaId)  ← "Minhas Fichas" = fichas onde ownerId == você
     usuarios/{uid}                            nome e foto do usuário
     usuarios/{uid}/campanhas/{campanha}       campanhas em que entrou (com a ficha escolhida)
     usuarios/{uid}/privado/{id}               área privada (notas do mestre, missões, NPCs, criaturas, combates, rolagens ocultas…)
     usuarios/{uid}/homebrew/{id}              conteúdo personalizado
     campanhas/{codigo}                        campanha (gmId, gmName, código, projeção do combate)
     campanhas/{codigo}/membros/{uid}          participantes
     campanhas/{codigo}/rolagens/{id}          rolagens públicas (feed ao vivo; horário com serverTimestamp)
     campanhas/{codigo}/eventos/{id}           chat e atividade
     campanhas/{codigo}/documentos/{id}        documentos de missão compartilhados
     campanhas/{codigo}/pedidos/{id}           pedidos do mestre (dano/cura) aplicados pela ficha do jogador
     codigos/{codigo}, indice/{campanha}, conteudo/{id}, presenca/{sala}/p/{uid}
   As permissões valem no servidor: veja firestore.rules. */
(function (g) {
  'use strict';
  // não ativa dentro do runtime de artefatos (que já tem banco próprio): só no seu site (GitHub Pages etc.)
  const enabled = () => !!(g.FIREBASE_CONFIG && g.FIREBASE_CONFIG.apiKey && g.FIREBASE_CONFIG.projectId) && !g.claude;
  if (!enabled()) return;
  let F = null, auth = null, fs = null, me = null;
  const meta = (m) => ({ fromCache: !!(m && m.fromCache), hasPendingWrites: !!(m && m.hasPendingWrites) });
  // ---------- codificação (o Firestore não aceita listas dentro de listas nem chave vazia) ----------
  function enc(v) {
    if (Array.isArray(v)) return v.map(x => Array.isArray(x) ? { __arr: enc(x) } : enc(x));
    if (v && typeof v === 'object' && !(v instanceof Date) && !(F && v instanceof F.Timestamp) && !(v && v._methodName)) { const o = {}; for (const k in v) { if (v[k] === undefined) continue; o[k === '' ? '__empty' : k] = enc(v[k]); } return o; }
    return v;
  }
  function dec(v) {
    if (Array.isArray(v)) return v.map(dec);
    if (v && typeof v === 'object') {
      if (F && v instanceof F.Timestamp) return v.toMillis();
      if ('__arr' in v && Object.keys(v).length === 1) return dec(v.__arr);
      const o = {}; for (const k in v) o[k === '__empty' ? '' : k] = dec(v[k]); return o;
    }
    return v;
  }
  // ---------- mapeamento de caminhos ----------
  const cidCamp = new Map();     // minha ficha → campanha (a partir de usuarios/{eu}/campanhas)
  const campCid = new Map();     // campanha → minha ficha
  let joinsLoaded = false;
  const sheetMeta = new Map();   // ficha → {ownerId, campanhaId} lido do banco
  const evLoc = new Map();       // id do evento → caminho no Firestore
  const myName = () => (me && (me.displayName || (me.email || '').split('@')[0])) || 'Agente';
  const evSub = (d) => (d && d.type === 'roll' && !d.hiddenMark) ? 'rolagens' : 'eventos';
  function docPath(path, data) {
    const s = path.split('/');
    if (s[0] === 'pcs' && s.length === 4) {
      if (s[2] === 'sheets') return `fichas/${s[3]}`;
      if (s[2] === 'joins') return `usuarios/${s[1]}/campanhas/${s[3]}`;
      if (s[2] === 'hb') return `usuarios/${s[1]}/homebrew/${s[3]}`;
      if (s[2] === 'ev') { const loc = evLoc.get(s[3]); if (loc) return loc; if (data && data.campId) return `campanhas/${data.campId}/${evSub(data)}/${s[3]}`; return null; }
    }
    if (s[0] === 'gm' && s[2] === 'camps') { if (s.length === 4) return `campanhas/${s[3]}`; if (s.length === 6 && s[4] === 'docs') return `campanhas/${s[3]}/documentos/${s[5]}`; }
    if (s[0] === 'rost' && s.length === 4) return `campanhas/${s[1]}/membros/${s[3]}`;
    if (s[0] === 'req' && s.length === 4) return `campanhas/${s[1]}/pedidos/${s[3]}`;
    if (s[0] === 'sealed' && s.length === 4) return `campanhas/${s[1]}/rolagensMestre/${s[3]}`;
    if (s.length === 2 && s[0] === 'codes') return `codigos/${s[1]}`;
    if (s.length === 2 && s[0] === 'idx') return `indice/${s[1]}`;
    if (s.length === 2 && s[0] === 'content') return `conteudo/${s[1]}`;
    if (s[0] === 'data' && s[1] === 'users' && s.length === 4) return `usuarios/${s[2]}/privado/${s[3]}`;
    return `outros/${path.replace(/\//g, '|')}`;
  }
  // consulta → lista de {fp, where[]} (mais de uma quando o app lê eventos: rolagens + eventos)
  function colPaths(path, q) {
    const s = path.split('/'); const w = (q.where || []).slice();
    if (s[0] === 'pcs' && s.length === 3) {
      if (s[2] === 'sheets') return [{ fp: 'fichas', where: [['ownerId', '==', s[1]]] }];
      if (s[2] === 'joins') return [{ fp: `usuarios/${s[1]}/campanhas`, where: w }];
      if (s[2] === 'hb') return [{ fp: `usuarios/${s[1]}/homebrew`, where: w }];
      if (s[2] === 'ev') { const c = (w.find(x => x[0] === 'campId') || [])[2]; if (!c) return []; const rest = w.filter(x => x[0] !== 'campId').concat([['ownerId', '==', s[1]]]); return ['rolagens', 'eventos'].map(sub => ({ fp: `campanhas/${c}/${sub}`, where: rest, ev: true })); }
    }
    if (s[0] === 'gm' && s[2] === 'camps') { if (s.length === 3) return [{ fp: 'campanhas', where: [['gmId', '==', s[1]]].concat(w) }]; if (s.length === 5 && s[4] === 'docs') return [{ fp: `campanhas/${s[3]}/documentos`, where: w }]; }
    if (s[0] === 'rost' && s.length === 3) return [{ fp: `campanhas/${s[1]}/membros`, where: w }];
    if (s[0] === 'req' && s.length === 3) return [{ fp: `campanhas/${s[1]}/pedidos`, where: w }];
    if (s[0] === 'sealed' && s.length === 3) return [{ fp: `campanhas/${s[1]}/rolagensMestre`, where: w }];
    if (s.length === 1 && s[0] === 'codes') return [{ fp: 'codigos', where: w }];
    if (s.length === 1 && s[0] === 'idx') return [{ fp: 'indice', where: w }];
    if (s.length === 1 && s[0] === 'content') return [{ fp: 'conteudo', where: w }];
    if (s[0] === 'data' && s[1] === 'users' && s.length === 3) return [{ fp: `usuarios/${s[2]}/privado`, where: w }];
    return [];
  }
  // dados extras gravados junto (uid e nome do autor, vínculo com a campanha, campos do feed de rolagens)
  function augment(path, fp, data) {
    const s = path.split('/'); const out = Object.assign({}, data);
    if (fp.startsWith('fichas/')) {
      const cid = s[3]; const m = sheetMeta.get(cid) || {};
      out.ownerId = s[1]; out.ownerName = s[1] === me.uid ? myName() : (m.ownerName || '');
      out.privacidade = (data && data.data && data.data.privacy === 'privada') ? 'privada' : 'publica';
      out.campanhaId = s[1] === me.uid ? (joinsLoaded ? (cidCamp.get(cid) || '') : (m.campanhaId || cidCamp.get(cid) || '')) : (m.campanhaId || '');
    } else if (/^campanhas\/[^/]+$/.test(fp)) { out.gmId = s[1]; out.gmName = out.gmName || myName(); }
    else if (/^campanhas\/[^/]+\/(rolagens|eventos|rolagensMestre)\//.test(fp)) {
      out.ownerId = data.uid || me.uid;
      if (fp.includes('/rolagens/') && data.sealed) Object.assign(out, { personagem: data.charName || myName(), jogador: myName(), teste: data.label || '', oculta: true, horario: F.serverTimestamp() });
      else if (fp.includes('/rolagens/') || fp.includes('/rolagensMestre/')) {
        const isGm = data.isGm || (data.charName == null);
        const used = data.mode === 'test' ? data.chosen : null;
        Object.assign(out, {
          personagem: data.charName || (isGm ? 'Mestre' : myName()), jogador: myName(), teste: data.label || '',
          formula: data.mode === 'test' ? `${(data.rolls || []).length}d20${data.worst ? ' (pior)' : ' (maior)'}${data.bonus ? (data.bonus > 0 ? '+' : '') + data.bonus : ''}` : (data.expr || ''),
          dados: data.mode === 'test' ? (data.rolls || []) : [].concat(...(data.groups || []).map(x => x.rolls || [])),
          resultado: data.total, critico: !!data.crit, desastre: used === 1, horario: F.serverTimestamp(),
        });
      }
    }
    return out;
  }
  function afterWrite(path, data) {
    const s = path.split('/');
    // vínculo ficha ↔ campanha (quem pode ler/editar a ficha depende dele)
    if (s[0] === 'pcs' && s[2] === 'joins' && s[1] === me.uid) { const c = s[3]; const cid = data && data.cid; if (cid) { campCid.set(c, cid); cidCamp.set(cid, c); link(cid, c); } }
    if (s[0] === 'rost' && s[3] === me.uid && data && data.cid) { const c = s[1]; const old = campCid.get(c); if (old && old !== data.cid && cidCamp.get(old) === c) { cidCamp.delete(old); link(old, ''); } campCid.set(c, data.cid); cidCamp.set(data.cid, c); link(data.cid, c); }
  }
  function link(cid, c) { const r = F.doc(fs, 'fichas', cid); F.updateDoc(r, { campanhaId: c }).then(() => { const m = sheetMeta.get(cid) || {}; m.campanhaId = c; sheetMeta.set(cid, m); }).catch(() => { }); }
  function noteRead(fp, d) {
    if (!d) return;
    if (fp.startsWith('fichas/')) sheetMeta.set(fp.slice(7), { ownerId: d.ownerId, ownerName: d.ownerName, campanhaId: d.campanhaId || '' });
  }
  // ---------- db (mesma interface do runtime original) ----------
  const snapDoc = (path, s) => { const ex = s.exists(); const raw = ex ? s.data() : null; if (ex) noteRead(s.ref.path, raw); return { id: path.split('/').pop(), exists: ex, data: () => ex ? dec(raw) : undefined, metadata: meta(s.metadata) }; };
  const missing = (path) => ({ id: path.split('/').pop(), exists: false, data: () => undefined, metadata: meta() });
  const denied = (e) => e && (e.code === 'permission-denied' || /permission/i.test(e.message || ''));
  function docRef(path) {
    return {
      id: path.split('/').pop(), path,
      async get() { const fp = docPath(path); if (!fp) return missing(path); try { return snapDoc(path, await F.getDoc(F.doc(fs, fp))); } catch (e) { if (denied(e)) return missing(path); throw e; } },
      async set(data) {
        const fp = docPath(path, data); if (!fp) throw new Error('Caminho sem campanha: ' + path);
        if (path.startsWith('pcs/') && path.includes('/ev/')) evLoc.set(path.split('/').pop(), fp);
        await F.setDoc(F.doc(fs, fp), enc(augment(path, fp, data))); afterWrite(path, data);
      },
      async update(patch) { const s = await this.get(); return this.set(Object.assign({}, s.exists ? s.data() : {}, patch)); },
      async delete() {
        const fp = docPath(path); if (!fp) return;
        const s = path.split('/');
        if (s[0] === 'pcs' && s[2] === 'joins' && s[1] === me.uid) { const cid = campCid.get(s[3]); if (cid && cidCamp.get(cid) === s[3]) { cidCamp.delete(cid); link(cid, ''); } campCid.delete(s[3]); }
        await F.deleteDoc(F.doc(fs, fp));
      },
      onSnapshot(next, err) {
        const fp = docPath(path); if (!fp) { next(missing(path)); return () => { }; }
        let un = null, stop = false, t = null;
        const sub = () => { un = F.onSnapshot(F.doc(fs, fp), s => next(snapDoc(path, s)), e => { if (denied(e)) { next(missing(path)); if (!stop) t = setTimeout(sub, 5000); } else if (err) err(e); }); };
        sub(); return () => { stop = true; clearTimeout(t); if (un) un(); };
      },
      collection: (p) => colRef(path + '/' + p),
    };
  }
  function buildQuery(part, q) {
    let ref = F.collection(fs, part.fp); const cons = [];
    for (const [f, op, v] of part.where || []) cons.push(F.where(f, op, v));
    // ordenação e limite no próprio navegador quando há filtro: evita exigir índices compostos no Firestore
    const local = (part.where || []).length > 0;
    if (!local && q.orderBy) cons.push(F.orderBy(q.orderBy[0], q.orderBy[1] || 'asc'));
    if (!local && q.limit) cons.push(F.limit(q.limit));
    return { ref: cons.length ? F.query(ref, ...cons) : ref, local };
  }
  function finish(path, rows, q, local) {
    let out = rows;
    if (q.orderBy && (local || out.length > 1)) { const [f, dir] = q.orderBy; out.sort((a, b) => { const x = a.data()[f], y = b.data()[f]; return ((x > y) - (x < y)) * (dir === 'desc' ? -1 : 1); }); }
    if (q.limit) out = out.slice(0, q.limit);
    return { docs: out, size: out.length, empty: !out.length, docChanges: () => [], metadata: meta() };
  }
  const rowOf = (part) => (d) => { const raw = d.data(); noteRead(d.ref.path, raw); if (part.ev) evLoc.set(d.id, d.ref.path); const v = dec(raw); return { id: d.id, data: () => JSON.parse(JSON.stringify(v)) }; };
  function colRef(path, q) {
    q = q || {};
    const with_ = (k, v) => colRef(path, Object.assign({}, q, { [k]: v }));
    return {
      path,
      where: (f, op, v) => with_('where', (q.where || []).concat([[f, op, v]])),
      orderBy: (f, dir) => with_('orderBy', [f, dir || 'asc']),
      limit: (n) => with_('limit', n),
      async get() {
        const parts = colPaths(path, q); let rows = [], local = false;
        for (const p of parts) { const b = buildQuery(p, q); local = local || b.local || parts.length > 1; try { const s = await F.getDocs(b.ref); rows = rows.concat(s.docs.map(rowOf(p))); } catch (e) { if (!denied(e)) throw e; } }
        return finish(path, rows, q, local);
      },
      onSnapshot(next, err) {
        const parts = colPaths(path, q); if (!parts.length) { next(finish(path, [], q, true)); return () => { }; }
        const got = parts.map(() => null); let local = parts.length > 1;
        const unsubs = parts.map((p, i) => { const b = buildQuery(p, q); local = local || b.local;
          return F.onSnapshot(b.ref, s => { got[i] = s.docs.map(rowOf(p)); if (got.every(x => x)) next(finish(path, [].concat(...got), q, local)); },
            e => { if (denied(e)) { got[i] = []; if (got.every(x => x)) next(finish(path, [].concat(...got), q, local)); } else if (err) err(e); }); });
        return () => unsubs.forEach(u => u());
      },
      doc: (id) => docRef(path + '/' + id),
    };
  }
  const db = { doc: docRef, collection: (p) => colRef(p) };
  // minhas campanhas: carrega o vínculo ficha ↔ campanha antes de gravar fichas
  function watchJoins() {
    F.onSnapshot(F.collection(fs, `usuarios/${me.uid}/campanhas`), s => {
      cidCamp.clear(); campCid.clear();
      s.docs.map(d => [d.id, d.data()]).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0)).forEach(([c, j]) => { if (j.cid) { campCid.set(c, j.cid); cidCamp.set(j.cid, c); } });
      joinsLoaded = true;
    }, () => { joinsLoaded = true; });
  }
  // ---------- usuário ----------
  const profCache = {};
  const user = {
    id: async () => me.uid, me: async () => ({ id: me.uid, name: myName(), photo: me.photoURL || '' }),
    isOwner: async () => { try { return (await F.getDoc(F.doc(fs, 'admins', me.uid))).exists(); } catch (_) { return false; } },
    canEdit: async () => false, can: async () => true, // administrador = documento admins/{uid} (ver firestore.rules)
    profiles: async (ids) => { const out = {}; await Promise.all(ids.map(async id => { if (!profCache[id]) { try { const s = await F.getDoc(F.doc(fs, 'usuarios', id)); profCache[id] = s.exists() ? { id, name: s.data().nome || '', photo: s.data().foto || '' } : { id, name: '' }; } catch (_) { profCache[id] = { id, name: '' }; } } out[id] = profCache[id]; })); return out; },
  };
  // ---------- presença (quem está online na mesa) ----------
  const room = { join: async (name) => {
    const col = F.collection(fs, `presenca/${name}/p`); const mine = F.doc(fs, `presenca/${name}/p/${me.uid}`);
    let state = null, fn = null, last = []; const beat = () => state && F.setDoc(mine, { state, ts: Date.now() }).catch(() => { });
    const iv = setInterval(beat, 25000); const emit = () => fn && fn(last.filter(x => Date.now() - x.ts < 70000).map(x => ({ state: x.state })));
    const iv2 = setInterval(emit, 30000);
    const un = F.onSnapshot(col, s => { last = s.docs.map(d => d.data()); emit(); }, () => { });
    g.addEventListener('pagehide', () => { F.deleteDoc(mine).catch(() => { }); });
    return { presence(st) { state = st; beat(); }, onPeers(f) { fn = f; emit(); }, leave() { clearInterval(iv); clearInterval(iv2); un(); F.deleteDoc(mine).catch(() => { }); } };
  } };
  // ---------- arquivos: sem Firebase Storage, ficam dentro do próprio documento (protegidos pelas mesmas regras) ----------
  const MAX_INLINE = 700 * 1024;
  const assets = {
    upload: async (blob) => {
      if (blob.size > MAX_INLINE) throw new Error(`Arquivo de ${(blob.size / 1048576).toFixed(1)} MB: sem o Firebase Storage, o limite por arquivo é 700 KB.`);
      const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
      return { id: 'inline', url, sizeBytes: blob.size, contentType: blob.type || 'application/octet-stream', inline: true };
    },
    delete: async () => { },
  };
  // ---------- login ----------
  function loginScreen(msg) {
    return new Promise(resolve => {
      const d = document.createElement('div'); d.className = 'ov login-ov'; d.id = 'login';
      d.innerHTML = `<div class="modal login" role="dialog" aria-label="Entrar"><div class="mb"><img src="img/logo.png" alt="C.R.I.S. PRO" class="login-logo"><h2>Entrar</h2><p class="small muted">Suas fichas e campanhas ficam salvas na sua conta Google e sincronizam em tempo real com a mesa.</p>
        <button class="btn primary gbtn" id="gIn"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Entrar com Google</button>
        <p class="tiny err-t" id="gMsg">${msg || ''}</p></div></div>`;
      document.body.appendChild(d);
      const btn = d.querySelector('#gIn'), out = d.querySelector('#gMsg');
      btn.addEventListener('click', async () => {
        btn.disabled = true; out.textContent = '';
        const prov = new F.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
        try { const r = await F.signInWithPopup(auth, prov); d.remove(); resolve(r.user); }
        catch (e) {
          if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported', 'auth/cancelled-popup-request'].includes(e.code)) { out.textContent = 'Pop-up bloqueado: redirecionando para o Google…'; try { await F.signInWithRedirect(auth, prov); } catch (e2) { out.textContent = e2.message; btn.disabled = false; } return; }
          btn.disabled = false;
          out.textContent = e.code === 'auth/popup-closed-by-user' ? 'Janela fechada antes de concluir.' : e.code === 'auth/unauthorized-domain' ? 'Este domínio não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).' : (e.message || 'Falha no login.');
        }
      });
    });
  }
  async function connect() {
    F = await g.__fbReady;
    const app = F.initializeApp(g.FIREBASE_CONFIG);
    auth = F.getAuth(app); auth.languageCode = 'pt';
    fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
    let msg = '';
    try { await F.getRedirectResult(auth); } catch (e) { msg = e.code === 'auth/unauthorized-domain' ? 'Domínio não autorizado no Firebase.' : (e.message || ''); }
    me = await new Promise(r => { const un = F.onAuthStateChanged(auth, u => { un(); r(u); }); });
    if (!me) me = await loginScreen(msg);
    F.onAuthStateChanged(auth, u => { if (!u) location.reload(); });
    F.setDoc(F.doc(fs, 'usuarios', me.uid), { uid: me.uid, nome: myName(), foto: me.photoURL || '', atualizadoEm: F.serverTimestamp() }, { merge: true }).catch(() => { });
    watchJoins();
    return { name: 'firebase', db, user, room, assets, me: { uid: me.uid, name: myName(), photo: me.photoURL || '' }, signOut: () => F.signOut(auth) };
  }
  g.OP_BACKEND = { enabled, connect };
})(typeof globalThis !== 'undefined' ? globalThis : this);
