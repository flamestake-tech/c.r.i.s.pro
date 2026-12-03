/* Escudo do Mestre — menu de campanhas, missões, documentos de missão, bibliotecas de NPCs e criaturas, combates e painel de iniciativa.
   Onde cada coisa fica no banco:
   - Privado do mestre (só o dono lê/escreve): data/users/{mestre}/{tipo}_{id} com o campo scamp = id da campanha.
       mis_ (missões, com blocos de notas), mdoc_ (documentos de missão), npc_, cre_ (criaturas), cbt_ (combates).
   - Público da campanha (participantes leem): gm/{mestre}/camps/{campanha}            → dados gerais + projeção do combate ativo (sem PV/fichas ocultas).
                                               gm/{mestre}/camps/{campanha}/docs/{id}  → só os documentos que o mestre COMPARTILHOU.
   NPCs e criaturas entram em missões e combates por referência (id); o combate guarda o estado local (PV, condições) sem tocar no registro base,
   a menos que o mestre clique em "Salvar no registro". */
(function () {
  'use strict';
  const App = window.App, D = App.D, R = App.R, Store = App.Store, esc = App.esc, IC = window.OP_ICONS;
  const cv = App.cv; const X = () => App._cx;
  const BEST = () => window.OP_BESTIARY || [];
  const ELS = ['conhecimento', 'sangue', 'morte', 'energia', 'medo'];
  const ELN = { conhecimento: 'Conhecimento', sangue: 'Sangue', morte: 'Morte', energia: 'Energia', medo: 'Medo' };
  const STATUS = [['planejada', 'Planejada'], ['andamento', 'Em andamento'], ['concluida', 'Concluída']];
  const sh = App.sh = { campId: null, sub: null, ents: new Map(), loaded: false, mis: null, misF: '', q: { npc: '', cre: '' }, fichaOpen: false, fipMin: false, mesaOpen: false, counts: {}, cntSubs: new Map(), gmNames: {}, archived: false, rl: { who: '', ch: '', kind: '', per: '' } };
  const uidP = () => `data/users/${Store.S.uid}`;
  const pathOf = (e) => `${uidP()}/${e.k}_${e.id}`;
  const list = (k) => [...sh.ents.values()].filter(e => e.k === k);
  const byId = (id) => sh.ents.get(id);
  const rr = () => X() && X().rerender();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const pct = (c, m) => m ? Math.max(0, Math.min(100, c / m * 100)) : 0;
  const condName = (id) => (D.conditions.find(x => x.id === id) || { name: id }).name;

  // ---------- dados privados do mestre ----------
  function watchEnts(campId) {
    if (sh.campId === campId && sh.sub) return;
    if (sh.sub) { try { sh.sub(); } catch (_) { } }
    sh.campId = campId; sh.ents = new Map(); sh.loaded = false; sh.mis = null;
    sh.sub = Store.watchCol(uidP(), rows => {
      const m = new Map(); for (const r of rows) if (r.data && r.data.k && r.data.id) m.set(r.data.id, r.data);
      // mantém a versão local de documentos com gravação pendente (autosave das notas)
      for (const [id, e] of sh.ents) if (e._dirty) m.set(id, e);
      sh.ents = m; sh.loaded = true; migrateOldNpcs(); rr();
    }, { where: ['scamp', '==', campId] });
  }
  const leave0 = App.leaveCamp;
  App.leaveCamp = function () { if (sh.sub) { try { sh.sub(); } catch (_) { } sh.sub = null; } sh.campId = null; sh.ents = new Map(); sh.mis = null; sh.fichaOpen = false; return leave0.apply(this, arguments); };
  function save(e, quiet) {
    e.updatedAt = Date.now(); e.scamp = e.scamp || sh.campId; sh.ents.set(e.id, e);
    const body = clone(e); delete body._dirty;
    const p = Store.setDoc(pathOf(e), body).then(() => { delete e._dirty; }).catch(() => App.toast('Falha ao salvar.'));
    touchCamp(); if (!quiet) App.render(); return p;
  }
  function remove(e) { sh.ents.delete(e.id); return Store.delDoc(pathOf(e)).catch(() => { }); }
  function newEnt(k, data) { return Object.assign({ id: Store.newId(), k, scamp: sh.campId, createdAt: Date.now() }, data); }
  let lastTouch = 0;
  function touchCamp() { if (!cv.camp || Date.now() - lastTouch < 60000) return; lastTouch = Date.now(); const c = clone(cv.camp); c.lastActivity = Date.now(); cv.camp = c; Store.saveCampaign(c).catch(() => { }); }
  function migrateOldNpcs() { // NPCs da versão anterior (dentro do documento da campanha) viram registros da biblioteca, sem apagar os antigos
    const c = cv.camp; if (!c || c.npcsMigrated || !(c.npcs || []).length || cv.campId !== sh.campId) return;
    for (const n of c.npcs) save(newEnt('npc', { name: n.name || 'NPC', pvMax: Number(n.pvMax) || 0, pv: n.pv != null ? Number(n.pv) : Number(n.pvMax) || 0, def: Number(n.def) || 0, initDice: n.initDice || 1, initBonus: n.initBonus || 0, gmNotes: n.notes || '', attacks: [], conds: [] }), true);
    X().saveCamp(x => { x.npcsMigrated = true; });
  }

  // ---------- arquivos ----------
  async function getAssets() { try { if (Store.assets) return await Store.assets(); return window.claude && await window.claude.use('assets'); } catch (_) { return null; } }
  App.getAssets = getAssets;
  const MAXF = 20 * 1024 * 1024;
  async function uploadAny(file) {
    if (file.size > MAXF) throw new Error('Arquivo acima de 20 MB.');
    const a = await getAssets(); if (!a) throw new Error('Armazenamento online indisponível neste acesso.');
    try { const r = await (Store.S.backend === 'supabase' ? a.upload(file, { private: true }) : a.upload(file)); if (r && r.id) return { url: r.inline ? r.url : '/_blob/' + r.id, assetId: r.inline ? '' : r.id, mime: r.contentType || file.type || 'application/octet-stream', size: r.sizeBytes || file.size, fileName: file.name }; }
    catch (e) { throw new Error(/type|format|content/i.test(String(e && e.message)) ? `Formato "${file.type || file.name.split('.').pop()}" não aceito por este armazenamento. Aceitos aqui: imagens, PDF, vídeo, áudio, texto, CSV, JSON e Markdown. Na hospedagem própria (Supabase) qualquer formato é aceito.` : (e.message || 'Falha no envio.')); }
    throw new Error('Falha no envio.');
  }
  async function delAsset(id) { if (!id) return; try { const a = await getAssets(); if (a) await a.delete(id); } catch (_) { } }
  async function uploadImg(file, side) { const r = await IC.upload(file, side || 900); return r.ref; }
  const safeSrc = (u) => (/^\/_blob\/[\w.\-]+$/.test(u || '') || /^data:[\w\/+.-]+;base64,/.test(u || '')) ? u : '';
  const kindOf = (mime, name) => /^image\//.test(mime) ? 'img' : mime === 'application/pdf' ? 'pdf' : /^video\//.test(mime) ? 'vid' : /^audio\//.test(mime) ? 'aud' : (/^text\/|json|csv|markdown/.test(mime) || /\.(txt|md|csv|json)$/i.test(name || '')) ? 'txt' : 'bin';
  const extOf = (d) => ((d.fileName || '').split('.').pop() || kindOf(d.mime, d.fileName)).slice(0, 5).toUpperCase();
  const fmtSize = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB';
  App.fileViewer = function (d, extra) {
    const src = safeSrc(d.url); const k = kindOf(d.mime || '', d.fileName);
    App.modal(`<div class="mh"><button class="btn sm ghost mback" data-act="modal-close">← Voltar</button><h3>${esc(d.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb">${extra || ''}${d.desc ? `<p class="small" style="margin-top:0">${esc(d.desc)}</p>` : ''}
      ${!src ? '<div class="empty">Arquivo indisponível.</div>' : k === 'img' ? `<img class="docprev" src="${src}" alt="${esc(d.name)}">` : k === 'pdf' ? `<iframe class="docpdf" src="${src}" title="${esc(d.name)}"></iframe>` : k === 'vid' ? `<video class="docprev" src="${src}" controls></video>` : k === 'aud' ? `<audio src="${src}" controls style="width:100%"></audio>` : k === 'txt' ? '<pre class="doctxt" id="fvTxt">Carregando…</pre>' : '<div class="empty">Este formato não tem pré-visualização. Use “Baixar”.</div>'}
      <p class="tiny dim">${esc(d.fileName || '')} · ${fmtSize(d.size)}${d.ts ? ' · enviado em ' + fmtDT(d.ts) : ''}</p>
      <div class="ft">${src.startsWith('/_blob/') ? `<a class="btn ghost" href="${src}" target="_blank" rel="noopener">Abrir em nova aba</a>` : ''}<button class="btn primary" id="fvDl">Baixar</button></div></div>`, async m => {
      m.querySelector('#fvDl').addEventListener('click', () => App.fileDownload(d));
      const t = m.querySelector('#fvTxt'); if (t && src) { try { const s = await (await fetch(src)).text(); t.textContent = s.slice(0, 200000); } catch (_) { t.textContent = 'Não foi possível carregar.'; } }
    }, true);
  };
  App.fileDownload = async function (d) {
    const src = safeSrc(d.url); if (!src) return App.toast('Arquivo indisponível.');
    try { const b = await (await fetch(src)).blob(); await App.download(d.fileName || (d.name || 'arquivo'), b, d.mime); } catch (e) { App.toast('Não foi possível baixar.'); }
  };

  // ---------- datas no fuso da campanha ----------
  const tzOf = (c) => (c && c.settings && c.settings.tz) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  function fmtDT(ts, c, opt) { try { return new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: tzOf(c || cv.camp), day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }, opt || {})).format(new Date(ts)); } catch (_) { return new Date(ts).toLocaleString('pt-BR'); } }
  App.fmtDT = fmtDT;
  function ago(ts) { if (!ts) return '—'; const s = (Date.now() - ts) / 1000; if (s < 90) return 'agora'; if (s < 3600) return Math.round(s / 60) + ' min atrás'; if (s < 86400) return Math.round(s / 3600) + ' h atrás'; if (s < 86400 * 30) return Math.round(s / 86400) + ' dia(s) atrás'; return fmtDT(ts, null, { hour: undefined, minute: undefined }); }

  // ================= MENU DE CAMPANHAS =================
  function watchCount(campId) {
    if (sh.cntSubs.has(campId)) return; sh.cntSubs.set(campId, Store.watchRoster(campId, rows => { const n = rows.filter(r => r.data).length; if (sh.counts[campId] !== n) { sh.counts[campId] = n; if (App.route === 'camps' || App.route === 'gm') App.render(); } }));
  }
  async function loadGmNames(ids) { const want = ids.filter(i => !(i in sh.gmNames)); if (!want.length) return; want.forEach(i => sh.gmNames[i] = ''); const n = await Store.names(want); want.forEach(i => sh.gmNames[i] = n[i] || ''); App.render(); }
  App.campsView = function () {
    const me = Store.S.uid; const cd = X().campDocs;
    const gm = App.camps.gm.map(r => r.data).filter(Boolean).map(c => ({ c, role: 'gm', arch: !!c.archived }));
    const pl = App.camps.joins.map(r => r.data).filter(Boolean).map(j => ({ c: cd.get(j.campId) || { id: j.campId, name: 'Campanha', gm: j.gm }, j, role: 'pl', arch: !!j.archived }));
    const all = gm.concat(pl).filter(x => x.arch === sh.archived).sort((a, b) => (b.c.lastActivity || b.c.createdAt || 0) - (a.c.lastActivity || a.c.createdAt || 0));
    all.forEach(x => watchCount(x.c.id)); loadGmNames([...new Set(all.map(x => x.c.gm).filter(g => g && g !== me))]);
    const ro = Store.S.canWrite === false; const nArch = gm.concat(pl).filter(x => x.arch).length;
    return `<div class="ph"><div><span class="label">MESA</span><h1>Campanhas</h1><p class="muted small" style="margin-top:6px">Campanhas que você mestra e das quais participa. Abra o Escudo do Mestre ou a mesa do jogador.</p></div>
      <div class="row"><button class="btn primary" data-act="cm-new" ${ro ? 'disabled' : ''}>Criar campanha</button><button class="btn" data-act="cm-join" ${ro ? 'disabled' : ''}>Entrar com código</button></div></div>
      ${Store.S.mode === 'local' ? `<div class="note warn" style="margin:12px 0">Modo local: campanhas funcionam apenas neste navegador, sem outros jogadores.</div>` : ''}
      <div class="filt" style="margin:14px 0"><button class="chip ${!sh.archived ? 'on' : ''}" data-act="cm-arch-f" data-v="0">Ativas</button><button class="chip ${sh.archived ? 'on' : ''}" data-act="cm-arch-f" data-v="1">Arquivadas${nArch ? ' (' + nArch + ')' : ''}</button></div>
      ${all.length ? `<div class="ccards">${all.map(campCard).join('')}</div>` : `<div class="empty">${sh.archived ? 'Nenhuma campanha arquivada.' : 'Nenhuma campanha ainda. Crie uma como mestre ou entre com o código de convite do seu mestre.'}</div>`}`;
  };
  App.gmView = App.campsView;
  function campCard(x) {
    const c = x.c, gmRole = x.role === 'gm'; const cover = IC.src(c.cover);
    const ch = x.j && x.j.cid ? App.chars.get(x.j.cid) : null;
    const gmName = gmRole ? 'Você' : (sh.gmNames[c.gm] || 'Mestre');
    const n = sh.counts[c.id];
    return `<article class="ccard ${x.arch ? 'arch' : ''}">
      <div class="ccover" ${cover ? `style="background-image:url('${cover.replace(/'/g, '%27')}')"` : ''} data-act="cm-open" data-gm="${esc(c.gm)}" data-id="${esc(c.id)}" role="button" tabindex="0" aria-label="Abrir ${esc(c.name)}">${cover ? '' : App.sigil()}<span class="rbadge ${gmRole ? 'gm' : ''}">${gmRole ? 'Mestre' : 'Jogador'}</span>${c.combat && c.combat.active ? '<span class="cbadge">Em combate</span>' : ''}</div>
      <div class="cbody"><h3>${esc(c.name)}</h3>${c.desc ? `<p class="cdesc">${esc(c.desc)}</p>` : ''}
        <div class="cmeta"><span><em>Mestre</em> ${esc(gmName)}</span><span><em>Participantes</em> ${n == null ? '…' : n}</span><span><em>Última atividade</em> ${ago(c.lastActivity || c.createdAt)}</span>${ch ? `<span><em>Personagem</em> ${esc(ch.ident.name)}</span>` : ''}${gmRole && c.code ? `<span><em>Código</em> <b class="code sm">${esc(c.code)}</b></span>` : ''}</div>
        <div class="cacts"><button class="btn sm primary" data-act="cm-open" data-gm="${esc(c.gm)}" data-id="${esc(c.id)}">${gmRole ? 'Abrir Escudo' : 'Abrir mesa'}</button>
          ${gmRole ? `<button class="btn sm" data-act="cm-edit" data-id="${esc(c.id)}">Editar</button><button class="btn sm" data-act="cm-invite" data-id="${esc(c.id)}">Convidar</button>` : ''}
          <button class="btn sm ghost" data-act="cm-arch" data-id="${esc(c.id)}" data-r="${x.role}">${x.arch ? 'Desarquivar' : 'Arquivar'}</button>
          ${gmRole ? `<button class="btn sm danger" data-act="cm-del" data-id="${esc(c.id)}">Excluir</button>` : `<button class="btn sm danger" data-act="camp-leave" data-id="${esc(c.id)}">Sair</button>`}</div></div></article>`;
  }
  const gmCamp = (id) => (App.camps.gm.find(r => r.id === id) || {}).data;
  // ----- capa com recorte 16:9 -----
  function coverPicker(m, cur, onChange) {
    const box = m.querySelector('#cvBox'); let state = null; let val = cur || '';
    const show = () => { box.innerHTML = val ? `<img src="${IC.src(val)}" alt="Capa">` : '<span class="tiny muted">Sem capa</span>'; };
    show();
    m.querySelector('#cvRm').addEventListener('click', () => { val = ''; show(); onChange(''); });
    m.querySelector('#cvFile').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return; const img = new Image(); const url = URL.createObjectURL(f);
      img.onload = () => {
        state = { img, z: 1, ox: 0, oy: 0 };
        box.innerHTML = `<div class="crop"><canvas id="cvCan" width="640" height="360"></canvas></div><div class="row" style="margin-top:8px"><span class="tiny muted">Zoom</span><input type="range" id="cvZ" min="1" max="4" step="0.01" value="1" style="flex:1"><button class="btn sm primary" type="button" id="cvOk">Aplicar recorte</button></div><p class="tiny muted">Arraste a imagem para enquadrar (proporção 16:9).</p>`;
        const can = box.querySelector('#cvCan'); const g = can.getContext('2d');
        const base = () => Math.max(640 / img.width, 360 / img.height);
        const clamp = () => { const s = base() * state.z; const w = img.width * s, h = img.height * s; state.ox = Math.min(0, Math.max(640 - w, state.ox)); state.oy = Math.min(0, Math.max(360 - h, state.oy)); };
        const draw = () => { clamp(); const s = base() * state.z; g.fillStyle = '#000'; g.fillRect(0, 0, 640, 360); g.drawImage(img, state.ox, state.oy, img.width * s, img.height * s); };
        const s0 = base(); state.ox = (640 - img.width * s0) / 2; state.oy = (360 - img.height * s0) / 2; draw();
        let d = null; const sc = () => can.getBoundingClientRect().width / 640;
        can.addEventListener('pointerdown', ev => { d = { x: ev.clientX, y: ev.clientY, ox: state.ox, oy: state.oy }; can.setPointerCapture(ev.pointerId); });
        can.addEventListener('pointermove', ev => { if (!d) return; state.ox = d.ox + (ev.clientX - d.x) / sc(); state.oy = d.oy + (ev.clientY - d.y) / sc(); draw(); });
        can.addEventListener('pointerup', () => { d = null; });
        box.querySelector('#cvZ').addEventListener('input', ev => { const z0 = state.z; state.z = Number(ev.target.value); const k = state.z / z0; state.ox = 320 - (320 - state.ox) * k; state.oy = 180 - (180 - state.oy) * k; draw(); });
        box.querySelector('#cvOk').addEventListener('click', async () => {
          const out = document.createElement('canvas'); out.width = 1280; out.height = 720; const k = 2; const s = base() * state.z;
          out.getContext('2d').drawImage(img, state.ox * k, state.oy * k, img.width * s * k, img.height * s * k);
          const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.86));
          box.innerHTML = '<span class="tiny muted">Enviando capa…</span>';
          const a = await getAssets(); let ref = '';
          try { if (a) { const r = await a.upload(new File([blob], 'capa.jpg', { type: 'image/jpeg' })); if (r && r.id && !r.inline) ref = '/_blob/' + r.id; } } catch (_) { }
          if (!ref) { const sm = document.createElement('canvas'); sm.width = 480; sm.height = 270; sm.getContext('2d').drawImage(out, 0, 0, 480, 270); ref = sm.toDataURL('image/jpeg', 0.72); }
          val = ref; show(); onChange(ref);
        });
        URL.revokeObjectURL(url);
      };
      img.onerror = () => App.toast('Imagem inválida.'); img.src = url;
    });
  }
  const TZS = (() => { try { return Intl.supportedValuesOf('timeZone'); } catch (_) { return ['America/Sao_Paulo', 'America/Manaus', 'America/Fortaleza', 'America/Noronha', 'America/Rio_Branco', 'Europe/Lisbon', 'UTC']; } })();
  function campForm(c) {
    const isNew = !c; c = c || { name: '', desc: '', settings: {} };
    const tz = tzOf(c); let cover = c.cover || '';
    App.modal(`<div class="mh"><h3>${isNew ? 'Criar campanha' : 'Editar campanha'}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb"><div class="col" style="gap:12px">
        <label class="f">Nome<input type="text" id="cNome" value="${esc(c.name)}" placeholder="ex.: O Segredo na Floresta"></label>
        <label class="f">Descrição<textarea id="cDesc" style="min-height:70px">${esc(c.desc || '')}</textarea></label>
        <div class="f"><span>Imagem de capa (horizontal)</span><div class="cvbox" id="cvBox"></div><div class="row"><label class="btn sm">Escolher imagem<input type="file" id="cvFile" accept="image/*" hidden></label><button class="btn sm ghost" type="button" id="cvRm">Remover capa</button></div></div>
        <label class="f">Fuso horário da campanha<select id="cTz">${TZS.map(z => `<option ${z === tz ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
      </div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="cOk">${isNew ? 'Criar campanha' : 'Salvar'}</button></div></div>`, m => {
      coverPicker(m, cover, v => { cover = v; });
      m.querySelector('#cOk').addEventListener('click', async (e) => {
        e.stopPropagation();
        const name = m.querySelector('#cNome').value.trim(); if (!name) return App.toast('Dê um nome à campanha.');
        const desc = m.querySelector('#cDesc').value; const tzv = m.querySelector('#cTz').value;
        try {
          if (isNew) {
            const nc = await Store.createCampaign({ name, desc });
            Object.assign(nc, { cover, lastActivity: Date.now(), settings: Object.assign({}, nc.settings, { tz: tzv }) }); await Store.saveCampaign(nc);
            App.closeModal(); App.toast('Campanha criada. Código de convite: ' + nc.code, 6000); App.go('shield', { gm: Store.S.uid, campId: nc.id });
          } else {
            const x = clone(gmCamp(c.id) || c); Object.assign(x, { name, desc, cover, lastActivity: Date.now() }); x.settings = Object.assign({}, x.settings, { tz: tzv });
            if (c.cover && c.cover !== cover && /^\/_blob\//.test(c.cover)) delAsset(c.cover.slice(7));
            await Store.saveCampaign(x); Store.setDoc(`idx/${x.id}`, { gm: x.gm, name: x.name, code: x.code, createdAt: x.createdAt || Date.now() }).catch(() => { });
            if (cv.camp && cv.camp.id === x.id) cv.camp = x; App.closeModal(); App.render(); App.toast('Campanha atualizada.');
          }
        } catch (err) { App.toast('Não foi possível salvar a campanha (permissão de escrita?).'); }
      });
    }, true);
  }
  function joinForm(code) {
    const charOpts = [...App.chars.values()].map(c => `<option value="${esc(c.id)}">${esc(c.ident.name || 'Sem nome')}</option>`).join('');
    App.modal(`<h3>Entrar com código</h3><div class="col" style="margin-top:12px"><label class="f">Código de convite<input type="text" id="jCode" value="${esc(code || '')}" placeholder="ex.: K7QX2M" style="text-transform:uppercase;letter-spacing:.2em"></label>
      <label class="f">Personagem<select id="jChar"><option value="">Escolher depois / criar novo</option>${charOpts}</select></label></div>
      <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" data-act="camp-join">Entrar</button></div>`);
  }
  function inviteModal(c) {
    const link = location.origin + location.pathname + '#join=' + c.code;
    App.modal(`<div class="mh"><h3>Convidar jogadores</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      <p class="small">Envie o código ou o link. Quem entrar escolhe o personagem e aparece no Escudo em tempo real.</p>
      <div class="invcode num">${esc(c.code)}</div>
      <div class="row" style="justify-content:center;margin:10px 0"><button class="btn" id="ivC">Copiar código</button><button class="btn" id="ivL">Copiar link de convite</button></div>
      <p class="tiny muted" style="word-break:break-all;text-align:center">${esc(link)}</p>
      <p class="tiny muted">Para invalidar o código atual, gere um novo em Configurações da campanha.</p>
      <div class="ft"><button class="btn primary" data-act="modal-close">Fechar</button></div></div>`, m => {
      const cp = async (t, msg) => { try { await navigator.clipboard.writeText(t); App.toast(msg); } catch (_) { App.toast('Copie manualmente: ' + t, 5000); } };
      m.querySelector('#ivC').addEventListener('click', () => cp(c.code, 'Código copiado.'));
      m.querySelector('#ivL').addEventListener('click', () => cp(link, 'Link copiado.'));
    }, true);
  }
  async function deleteCampaignFull(c) {
    App.toast('Excluindo campanha…');
    try {
      const rows = await Store.getCol(uidP(), { where: ['scamp', '==', c.id] });
      for (const r of rows) { if (r.data && r.data.assetId) await delAsset(r.data.assetId); if (r.data && r.data.img && /^\/_blob\//.test(r.data.img)) await delAsset(r.data.img.slice(7)); await Store.delDoc(`${uidP()}/${r.id}`).catch(() => { }); }
      const pub = await Store.getCol(`gm/${c.gm}/camps/${c.id}/docs`).catch(() => []);
      for (const r of pub) await Store.delDoc(`gm/${c.gm}/camps/${c.id}/docs/${r.id}`).catch(() => { });
      await Store.delDoc(`${uidP()}/gmnotes_${c.id}`).catch(() => { });
      if (c.cover && /^\/_blob\//.test(c.cover)) await delAsset(c.cover.slice(7));
    } catch (_) { }
    await Store.deleteCampaign(c);
    if (cv.campId === c.id) App.leaveCamp();
    App.go('camps'); App.toast('Campanha excluída.');
  }
  function deleteModal(c) {
    App.modal(`<h3>Excluir campanha</h3><p class="small">Isto apaga a campanha <b>${esc(c.name)}</b> para todos: missões, notas, documentos, NPCs, criaturas e combates. As fichas dos jogadores <b>não</b> são apagadas.</p>
      <label class="f">Digite o nome da campanha para confirmar<input type="text" id="delNm" autocomplete="off"></label>
      <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn danger" id="delOk" disabled>Excluir definitivamente</button></div>`, m => {
      const i = m.querySelector('#delNm'), b = m.querySelector('#delOk');
      i.addEventListener('input', () => { b.disabled = i.value.trim() !== c.name.trim(); });
      b.addEventListener('click', () => { App.closeModal(); deleteCampaignFull(c); });
    });
  }
  Object.assign(App.actions, {
    'cm-new': () => campForm(null),
    'cm-join': () => joinForm(''),
    'cm-open': (el, e) => { if (e) e.stopPropagation(); App.go(el.dataset.gm === Store.S.uid ? 'shield' : 'camp', { gm: el.dataset.gm, campId: el.dataset.id }); },
    'cm-edit': (el) => { const c = gmCamp(el.dataset.id) || (cv.camp && cv.camp.id === el.dataset.id ? cv.camp : null); if (c) campForm(c); },
    'cm-invite': (el) => { const c = gmCamp(el.dataset.id) || cv.camp; if (c) inviteModal(c); },
    'cm-del': (el) => { const c = gmCamp(el.dataset.id) || cv.camp; if (c) deleteModal(c); },
    'cm-arch-f': (el) => { sh.archived = el.dataset.v === '1'; App.render(); },
    'cm-arch': async (el) => {
      const id = el.dataset.id;
      if (el.dataset.r === 'gm') { const c = clone(gmCamp(id)); c.archived = !c.archived; await Store.saveCampaign(c); App.toast(c.archived ? 'Campanha arquivada.' : 'Campanha reativada.'); }
      else { const j = (App.camps.joins.find(r => r.data && r.data.campId === id) || {}).data; if (!j) return; await Store.setDoc(`pcs/${Store.S.uid}/joins/${id}`, Object.assign({}, j, { archived: !j.archived })); App.toast(j.archived ? 'Campanha reativada.' : 'Campanha arquivada (só para você).'); }
    },
  });
  const join0 = App.actions['camp-join'];
  App.actions['camp-join'] = async function () { await join0.apply(this, arguments); if (App.route !== 'camps' && App.route !== 'gm') App.closeModal(); };
  // link de convite (#join=CODIGO)
  const m0 = /^#join=([A-Za-z0-9-]{4,12})$/.exec(location.hash || ''); if (m0) App.pendingJoin = m0[1].toUpperCase();
  const after0 = App.afterRender;
  App.afterRender = function () {
    if (after0) after0.apply(this, arguments);
    if (App.pendingJoin && Store.S.mode !== 'starting' && Store.S.uid) { const code = App.pendingJoin; App.pendingJoin = null; setTimeout(() => { if (App.route !== 'camps') App.go('camps'); joinForm(code); }, 50); }
  };

  // ================= ESCUDO =================
  const TABS = [['painel', 'Painel'], ['fichas', 'Fichas'], ['rolagens', 'Rolagens'], ['npcs', 'NPCs'], ['criaturas', 'Criaturas']];
  App.shieldView = function () {
    const { gm, campId } = App.params; App.enterCamp(gm, campId);
    const c = cv.camp;
    if (!c) return `<div class="empty">Carregando o Escudo do Mestre…</div><div class="row" style="margin-top:10px"><button class="btn" data-act="go" data-r="camps">Voltar</button></div>`;
    if (gm !== Store.S.uid) return `<div class="note err">Só o mestre desta campanha acessa o Escudo.</div>`;
    watchEnts(campId);
    if (!TABS.some(t => t[0] === cv.stab) && !['cfg', 'notas'].includes(cv.stab)) cv.stab = 'painel';
    delete App.params.ext; delete App.params.extEdit; delete App.params.id;
    let body = '';
    try {
      if (cv.stab === 'painel') body = sh.mis && byId(sh.mis) ? missionView(byId(sh.mis)) : painelView(c);
      else if (cv.stab === 'fichas') body = fichasView();
      else if (cv.stab === 'rolagens') body = rollsView(c);
      else if (cv.stab === 'npcs') body = npcLib();
      else if (cv.stab === 'criaturas') body = creLib();
      else if (cv.stab === 'notas') body = `<div class="row" style="margin-bottom:10px"><button class="btn sm ghost" data-act="stab" data-t="painel">← Painel</button></div>` + X().notesTab();
      else body = `<div class="row" style="margin-bottom:10px"><button class="btn sm ghost" data-act="stab" data-t="painel">← Painel</button></div>` + X().cfgView(c);
    } catch (e) { console.error(e); body = `<div class="note err">Erro ao montar esta área: ${esc(e.message)}</div>`; }
    const cover = IC.src(c.cover);
    return `<div class="shhead ${cover ? 'hasc' : ''}" ${cover ? `style="--cv:url('${cover.replace(/'/g, '%27')}')"` : ''}><div><span class="label">Escudo do Mestre</span><h1>${esc(c.name)}</h1>${!sh.loaded ? '<span class="tiny muted">Carregando dados privados…</span>' : ''}</div>
      <div class="row"><button class="btn sm" data-act="cm-invite" data-id="${esc(c.id)}">Convidar</button>${App.campMapUrl(cv.campId) ? App.mapBtn(cv.campId) : ''}<button class="btn sm ghost" data-act="stab" data-t="notas">Notas gerais</button><button class="btn sm ghost" data-act="cm-edit" data-id="${esc(c.id)}">Editar</button><button class="btn sm ghost" data-act="stab" data-t="cfg">Configurações</button><button class="btn sm ghost" data-act="go" data-r="camps">Campanhas</button></div></div>
      <nav class="shnav" aria-label="Escudo">${TABS.map(([k, v]) => `<button class="${cv.stab === k ? 'on' : ''}" data-act="sh-tab" data-t="${k}">${v}</button>`).join('')}<button data-act="apoio-open" class="aux">Material de Apoio</button></nav>
      ${body}${combatFloat(c)}${rollFeed()}`;
  };

  // ---------- Painel / Missões ----------
  function painelView(c) {
    const ms = list('mis').filter(m => !sh.misF || m.status === sh.misF).sort((a, b) => (STATUS.findIndex(s => s[0] === a.status) - STATUS.findIndex(s => s[0] === b.status)) || ((b.date || '').localeCompare(a.date || '')) || (b.createdAt - a.createdAt));
    const st = (s) => (STATUS.find(x => x[0] === s) || STATUS[0])[1];
    return `<div class="ph" style="margin-top:6px"><h2>Missões</h2><div class="row"><div class="filt">${[['', 'Todas']].concat(STATUS).map(([k, v]) => `<button class="chip ${sh.misF === k ? 'on' : ''}" data-act="mis-f" data-v="${k}">${v}</button>`).join('')}</div><button class="btn primary sm" data-act="mis-new">Nova missão</button></div></div>
      ${ms.length ? `<div class="mcards">${ms.map(m => { const img = IC.src(m.img); const nd = list('mdoc').filter(d => d.mis === m.id).length;
        return `<article class="mcard"><div class="mimg" data-act="mis-open" data-id="${m.id}" role="button" tabindex="0" ${img ? `style="background-image:url('${img.replace(/'/g, '%27')}')"` : ''}>${img ? '' : '<span class="ini0">' + esc((m.name || '?').charAt(0)) + '</span>'}<span class="mst s-${m.status || 'planejada'}">${st(m.status)}</span></div>
          <div class="cbody"><h3><button class="lnk" data-act="mis-open" data-id="${m.id}">${esc(m.name)}</button></h3>${m.date ? `<div class="tiny muted">${esc(fmtDay(m.date))}</div>` : ''}${m.desc ? `<p class="cdesc">${esc(m.desc)}</p>` : ''}
          <div class="cmeta"><span><em>NPCs</em> ${(m.npcs || []).length}</span><span><em>Criaturas</em> ${(m.cres || []).length}</span><span><em>Documentos</em> ${nd}</span><span><em>Notas</em> ${(m.notes || []).length}</span></div>
          <div class="cacts"><button class="btn sm primary" data-act="mis-open" data-id="${m.id}">Abrir</button><button class="btn sm" data-act="mis-edit" data-id="${m.id}">Editar</button><select class="sm" data-chg="mis-status" data-id="${m.id}" aria-label="Status">${STATUS.map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn sm danger" data-act="mis-del" data-id="${m.id}">Excluir</button></div></div></article>`; }).join('')}</div>`
        : `<div class="empty">${sh.loaded ? (sh.misF ? 'Nenhuma missão com este status.' : 'Nenhuma missão ainda. Crie a primeira para organizar notas, documentos, NPCs, criaturas e combates.') : 'Carregando…'}</div>`}
      <section class="panel" style="margin-top:22px"><div class="ph"><h3>Mesa ao vivo</h3><button class="btn sm ghost" data-act="sh-mesa">${sh.mesaOpen ? 'Recolher' : 'Mostrar grupo, registro e rolagem do mestre'}</button></div>
      ${sh.mesaOpen ? `<div class="pcards" style="margin:10px 0 16px">${X().partyCards(c)}</div><div class="table3 two">${X().mesaLog(c, true, null)}${X().hiddenTools()}</div>` : `<p class="tiny muted">${cv.roster.length} jogador(es) na campanha · registro da mesa, chat e rolagens ocultas.</p>`}</section>`;
  }
  function fmtDay(d) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : d; }
  function missionForm(m) {
    const isNew = !m; m = m || { name: '', desc: '', status: 'planejada', date: '', img: '' }; let img = m.img || '';
    App.modal(`<div class="mh"><h3>${isNew ? 'Nova missão' : 'Editar missão'}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:12px">
      <label class="f">Nome<input type="text" id="mfN" value="${esc(m.name)}"></label>
      <label class="f">Descrição<textarea id="mfD" style="min-height:80px">${esc(m.desc || '')}</textarea></label>
      <div class="grid g2"><label class="f">Status<select id="mfS">${STATUS.map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">Data<input type="date" id="mfT" value="${esc(m.date || '')}"></label></div>
      <div class="f"><span>Imagem (opcional)</span><div class="row"><div class="thumb" id="mfI">${img ? IC.img(img) : ''}</div><label class="btn sm">Escolher<input type="file" accept="image/*" id="mfF" hidden></label><button class="btn sm ghost" type="button" id="mfR">Remover</button></div></div>
      </div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="mfOk">${isNew ? 'Criar missão' : 'Salvar'}</button></div></div>`, md => {
      md.querySelector('#mfF').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; md.querySelector('#mfI').textContent = '…'; try { img = await uploadImg(f, 1200); md.querySelector('#mfI').innerHTML = IC.img(img); } catch (_) { App.toast('Imagem inválida.'); } });
      md.querySelector('#mfR').addEventListener('click', () => { img = ''; md.querySelector('#mfI').innerHTML = ''; });
      md.querySelector('#mfOk').addEventListener('click', () => {
        const name = md.querySelector('#mfN').value.trim(); if (!name) return App.toast('Dê um nome à missão.');
        const e = isNew ? newEnt('mis', { notes: [{ id: R.uid(), title: 'Notas', text: '' }], npcs: [], cres: [] }) : byId(m.id);
        Object.assign(e, { name, desc: md.querySelector('#mfD').value, status: md.querySelector('#mfS').value, date: md.querySelector('#mfT').value, img });
        App.closeModal(); save(e); App.toast(isNew ? 'Missão criada.' : 'Missão salva.'); if (isNew) { sh.mis = e.id; App.render(); }
      });
    }, true);
  }
  function missionView(m) {
    const docs = list('mdoc').filter(d => d.mis === m.id).sort((a, b) => b.ts - a.ts);
    const cbts = list('cbt').filter(x => x.mis === m.id).sort((a, b) => b.createdAt - a.createdAt);
    const img = IC.src(m.img);
    const refCard = (k, id) => { const r = byId(id); if (!r) return ''; const e = k === 'cre' ? eff(r) : r;
      return `<div class="refc"><div class="thumb sm">${IC.img(e.img) || esc((e.name || '?').charAt(0))}</div><div class="grow"><b>${esc(e.name)}</b><div class="tiny muted">${k === 'cre' ? `VD ${esc(e.vd || '—')} ${elIcons(e.el)}` : `Def ${esc(e.def || '—')}`}</div>${lifeBar(r.pv, e.pvMax != null ? e.pvMax : e.pv)}</div>
        <div class="row" style="gap:4px"><button class="btn sm" data-act="${k}-open" data-id="${id}">Abrir</button><button class="btn sm ghost" data-act="mis-unref" data-k="${k}" data-id="${id}" title="Remove da missão sem excluir o registro">Remover</button></div></div>`; };
    return `<div class="row" style="margin:4px 0 12px"><button class="btn sm ghost" data-act="mis-close">← Missões</button></div>
      <div class="mhero">${img ? `<div class="mhimg" style="background-image:url('${img.replace(/'/g, '%27')}')"></div>` : ''}<div class="grow"><span class="label">Missão</span><h2>${esc(m.name)}</h2>${m.date ? `<div class="tiny muted">${esc(fmtDay(m.date))}</div>` : ''}${m.desc ? `<p class="small" style="white-space:pre-wrap;margin:6px 0 0">${esc(m.desc)}</p>` : ''}</div>
        <div class="col" style="gap:6px;align-items:flex-end"><select data-chg="mis-status" data-id="${m.id}" aria-label="Status">${STATUS.map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><div class="row"><button class="btn sm" data-act="mis-edit" data-id="${m.id}">Editar</button><button class="btn sm danger" data-act="mis-del" data-id="${m.id}">Excluir</button></div></div></div>
      <div class="msecs">
      <section class="panel msec wide"><div class="ph"><h3>Notas <span class="tiny muted">· privadas do mestre · salvamento automático</span></h3><div class="row"><span class="tiny muted" id="nSave"></span><button class="btn sm" data-act="note-add">Novo bloco</button></div></div>
        <div class="nblocks">${(m.notes || []).map((b, i) => `<div class="nblock"><div class="row"><input type="text" class="nb-t" value="${esc(b.title || '')}" placeholder="Título do bloco" data-inp="note-t" data-b="${b.id}" id="nbt_${b.id}"><button class="ibtn sm" data-act="note-up" data-b="${b.id}" ${i ? '' : 'disabled'} aria-label="Subir bloco">↑</button><button class="ibtn sm" data-act="note-del" data-b="${b.id}" aria-label="Excluir bloco">${IC.x}</button></div>
          <textarea data-inp="note-x" data-b="${b.id}" id="nbx_${b.id}" placeholder="Ganchos, pistas, falas, cenas, segredos…">${esc(b.text || '')}</textarea></div>`).join('') || '<div class="empty">Sem blocos de notas.</div>'}</div></section>
      <section class="panel msec wide"><div class="ph"><h3>Documentos da missão</h3><button class="btn sm primary" data-act="mdoc-new">Enviar documento</button></div>
        <div class="doclist">${docs.map(d => `<div class="docrow"><button class="doc-ic" data-act="mdoc-view" data-id="${d.id}" aria-label="Abrir ${esc(d.name)}">${kindOf(d.mime, d.fileName) === 'img' && safeSrc(d.url) ? `<img src="${safeSrc(d.url)}" alt="">` : `<span class="doc-ext">${esc(extOf(d))}</span>`}</button>
          <div class="doc-b"><button class="doc-n" data-act="mdoc-view" data-id="${d.id}">${esc(d.name)}</button>${d.desc ? `<div class="doc-d">${esc(d.desc)}</div>` : ''}<div class="doc-m"><span>${esc(d.fileName || '')}</span><span>${fmtSize(d.size)}</span><span>${fmtDT(d.ts)}</span><span class="tag-s ${d.shared ? 'hl' : ''}">${d.shared ? 'Compartilhado com os jogadores' : 'Privado'}</span></div></div>
          <span class="row doc-a"><label class="switch sm" title="Compartilhar com os jogadores"><input type="checkbox" data-chg="mdoc-share" data-id="${d.id}" ${d.shared ? 'checked' : ''}><i></i><span class="tiny">Compartilhar</span></label><button class="btn sm ghost" data-act="mdoc-dl" data-id="${d.id}">Baixar</button><button class="btn sm ghost" data-act="mdoc-edit" data-id="${d.id}">Editar</button><button class="btn sm ghost" data-act="mdoc-rep" data-id="${d.id}">Substituir</button><button class="ibtn sm" data-act="mdoc-del" data-id="${d.id}" aria-label="Excluir">${IC.x}</button></span></div>`).join('') || '<div class="empty">Nenhum documento. Envie mapas, cartas, relatórios, fotos, áudios…</div>'}</div></section>
      <section class="panel msec"><div class="ph"><h3>NPCs</h3><button class="btn sm" data-act="mis-addref" data-k="npc">Adicionar</button></div><div class="col">${(m.npcs || []).map(id => refCard('npc', id)).join('') || '<div class="empty">Nenhum NPC vinculado.</div>'}</div></section>
      <section class="panel msec"><div class="ph"><h3>Criaturas</h3><button class="btn sm" data-act="mis-addref" data-k="cre">Adicionar</button></div><div class="col">${(m.cres || []).map(id => refCard('cre', id)).join('') || '<div class="empty">Nenhuma criatura vinculada.</div>'}</div></section>
      <section class="panel msec wide"><div class="ph"><h3>Combates</h3><button class="btn sm primary" data-act="cbt-new">Criar combate</button></div>
        <div class="col">${cbts.map(b => `<div class="refc"><div class="grow"><b>${esc(b.name)}</b><div class="tiny muted">${b.state === 'ended' ? 'Encerrado' : b.state === 'prep' ? 'Em preparação' : b.state === 'paused' ? 'Pausado' : 'Em andamento'} · Rodada ${b.round || 1} · ${(b.list || []).length} participante(s)${cv.camp.combatId === b.id && b.state !== 'ended' ? ' · <b style="color:var(--hl)">no painel</b>' : ''}</div></div>
          <div class="row" style="gap:4px">${b.state === 'ended' ? `<button class="btn sm" data-act="cbt-reopen" data-id="${b.id}">Reabrir</button>` : `<button class="btn sm primary" data-act="cbt-show" data-id="${b.id}">${b.state === 'prep' ? 'Iniciar' : 'Mostrar no painel'}</button>`}<button class="btn sm" data-act="cbt-edit" data-id="${b.id}">Participantes</button><button class="btn sm danger" data-act="cbt-del" data-id="${b.id}">Excluir</button></div></div>`).join('') || '<div class="empty">Nenhum combate nesta missão.</div>'}</div></section>
      </div>`;
  }
  // autosave das notas
  const noteTimers = {};
  function noteSave(m) { m._dirty = true; const el = document.getElementById('nSave'); if (el) el.textContent = 'Salvando…'; clearTimeout(noteTimers[m.id]); noteTimers[m.id] = setTimeout(() => { save(m, true).then(() => { const e2 = document.getElementById('nSave'); if (e2) e2.textContent = 'Salvo ' + fmtDT(Date.now(), null, { day: undefined, month: undefined, year: undefined }); }); }, 700); }
  let qT = null;
  document.addEventListener('input', e => { const q = e.target.dataset && e.target.dataset.inq; if (q === 'hpstep') { const v = Math.max(1, Math.min(999, Number(e.target.value) || 0)); if (v) sh.hpStep = v; return; } if (!q) return; sh.q[q] = e.target.value; clearTimeout(qT); qT = setTimeout(() => App.render(), 250); });
  document.addEventListener('input', e => {
    const el = e.target.closest && e.target.closest('[data-inp]'); if (!el || App.route !== 'shield') return;
    const m = byId(sh.mis); if (!m) return; const b = (m.notes || []).find(x => x.id === el.dataset.b); if (!b) return;
    if (el.dataset.inp === 'note-t') b.title = el.value; else if (el.dataset.inp === 'note-x') b.text = el.value; noteSave(m);
  });
  // ---------- documentos da missão ----------
  const pubDocPath = (id) => `gm/${Store.S.uid}/camps/${sh.campId}/docs/${id}`;
  function publish(d) {
    if (d.shared) { const m = byId(d.mis); return Store.setDoc(pubDocPath(d.id), { id: d.id, mis: d.mis, misName: m ? m.name : '', name: d.name, desc: d.desc || '', fileName: d.fileName || '', url: d.url, mime: d.mime || '', size: d.size || 0, ts: d.ts }).then(() => Store.shareFile && Store.shareFile(d.assetId, sh.campId, true)); }
    return Store.delDoc(pubDocPath(d.id)).catch(() => { }).then(() => Store.shareFile && Store.shareFile(d.assetId, sh.campId, false));
  }
  function mdocForm(d, replace) {
    const isNew = !d; d = d || { name: '', desc: '', shared: false, mis: sh.mis };
    App.modal(`<div class="mh"><h3>${isNew ? 'Enviar documento' : replace ? 'Substituir arquivo' : 'Editar documento'}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:12px">
      ${isNew || replace ? `<label class="f">Arquivo (até 20 MB)<input type="file" id="mdF"></label>` : ''}
      ${replace ? '' : `<label class="f">Nome<input type="text" id="mdN" value="${esc(d.name)}"></label><label class="f">Descrição<textarea id="mdD" style="min-height:70px">${esc(d.desc || '')}</textarea></label>
      <label class="f">Missão<select id="mdM">${list('mis').map(x => `<option value="${x.id}" ${x.id === d.mis ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="mdS" ${d.shared ? 'checked' : ''}> Compartilhar com os jogadores (aparece na aba Documentos das fichas)</label>`}
      <p class="tiny muted" id="mdMsg"></p></div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="mdOk">${isNew ? 'Enviar' : 'Salvar'}</button></div></div>`, md => {
      const fi = md.querySelector('#mdF'); if (fi && md.querySelector('#mdN')) fi.addEventListener('change', () => { const f = fi.files[0]; if (f && !md.querySelector('#mdN').value) md.querySelector('#mdN').value = f.name.replace(/\.[^.]+$/, ''); });
      md.querySelector('#mdOk').addEventListener('click', async () => {
        const btn = md.querySelector('#mdOk'), msg = md.querySelector('#mdMsg');
        let up = null;
        if (fi) { const f = fi.files[0]; if (!f) { msg.textContent = 'Escolha um arquivo.'; return; } btn.disabled = true; msg.textContent = 'Enviando…'; try { up = await uploadAny(f); } catch (e) { btn.disabled = false; msg.textContent = e.message; return; } }
        const e = isNew ? newEnt('mdoc', {}) : byId(d.id); const oldAsset = e.assetId;
        if (up) Object.assign(e, up, { ts: Date.now() });
        if (!replace) Object.assign(e, { name: md.querySelector('#mdN').value.trim() || (up && up.fileName) || 'Documento', desc: md.querySelector('#mdD').value, mis: md.querySelector('#mdM').value, shared: md.querySelector('#mdS').checked });
        App.closeModal(); await save(e); await publish(e).catch(() => App.toast('Falha ao atualizar o compartilhamento.'));
        if (replace && oldAsset && oldAsset !== e.assetId) delAsset(oldAsset);
        App.toast(isNew ? 'Documento enviado.' : replace ? 'Arquivo substituído.' : 'Documento salvo.');
      });
    }, true);
  }
  // ---------- referências ----------
  function refPicker(k) {
    const m = byId(sh.mis); if (!m) return; const key = k === 'npc' ? 'npcs' : 'cres'; const have = new Set(m[key] || []);
    const all = list(k).filter(r => !have.has(r.id)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    App.modal(`<div class="mh"><h3>Adicionar ${k === 'npc' ? 'NPC' : 'criatura'} à missão</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      <div class="row" style="margin-bottom:10px"><button class="btn sm primary" data-act="${k}-new" data-tomis="1">Criar ${k === 'npc' ? 'novo NPC' : 'criatura personalizada'}</button>${k === 'cre' ? '<button class="btn sm" data-act="cre-official" data-tomis="1">Do bestiário oficial</button>' : ''}</div>
      <div class="col">${all.map(r => { const e = k === 'cre' ? eff(r) : r; return `<label class="refc chk"><input type="checkbox" value="${r.id}"><div class="thumb sm">${IC.img(e.img) || esc((e.name || '?').charAt(0))}</div><div class="grow"><b>${esc(e.name)}</b><div class="tiny muted">${k === 'cre' ? 'VD ' + esc(e.vd || '—') : esc((e.desc || '').slice(0, 80))}</div></div></label>`; }).join('') || `<div class="empty">Todos os registros da biblioteca já estão nesta missão (ou a biblioteca está vazia).</div>`}</div>
      <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="rpOk">Adicionar selecionados</button></div></div>`, md => {
      md.querySelector('#rpOk').addEventListener('click', () => { const ids = [...md.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value); if (ids.length) { m[key] = (m[key] || []).concat(ids); save(m); } App.closeModal(); });
    }, true);
  }
  function addRefToMission(k, id) { const m = byId(sh.mis); if (!m) return; const key = k === 'npc' ? 'npcs' : 'cres'; if (!(m[key] || []).includes(id)) { m[key] = (m[key] || []).concat(id); save(m, true); } }

  Object.assign(App.actions, {
    'sh-tab': (el) => { if (cv.stab === 'painel' && el.dataset.t === 'painel') sh.mis = null; cv.stab = el.dataset.t; sh.fichaOpen = false; App.render(); },
    'sh-mesa': () => { sh.mesaOpen = !sh.mesaOpen; App.render(); },
    'mis-f': (el) => { sh.misF = el.dataset.v; App.render(); },
    'mis-new': () => missionForm(null),
    'mis-open': (el) => { sh.mis = el.dataset.id; cv.stab = 'painel'; App.render(); window.scrollTo(0, 0); },
    'mis-close': () => { sh.mis = null; App.render(); },
    'mis-edit': (el) => { const m = byId(el.dataset.id); if (m) missionForm(m); },
    'mis-del': (el) => { const m = byId(el.dataset.id); if (!m) return; const docs = list('mdoc').filter(d => d.mis === m.id);
      App.confirm(`Excluir a missão "${m.name}"? ${docs.length ? docs.length + ' documento(s) da missão também serão apagados. ' : ''}NPCs e criaturas continuam na biblioteca.`, async () => {
        for (const d of docs) { if (d.shared) { d.shared = false; await publish(d); } await delAsset(d.assetId); await remove(d); }
        for (const b of list('cbt').filter(b => b.mis === m.id)) { if (cv.camp.combatId === b.id) await endProjection(); await remove(b); }
        if (m.img && /^\/_blob\//.test(m.img)) delAsset(m.img.slice(7));
        await remove(m); if (sh.mis === m.id) sh.mis = null; App.render(); App.toast('Missão excluída.');
      }, 'Excluir'); },
    'note-add': () => { const m = byId(sh.mis); if (!m) return; m.notes = (m.notes || []).concat({ id: R.uid(), title: '', text: '' }); save(m); setTimeout(() => { const l = m.notes[m.notes.length - 1]; const el = document.getElementById('nbt_' + l.id); if (el) el.focus(); }, 80); },
    'note-del': (el) => { const m = byId(sh.mis); if (!m) return; const b = m.notes.find(x => x.id === el.dataset.b); App.confirm(`Excluir o bloco "${(b && b.title) || 'sem título'}"?`, () => { m.notes = m.notes.filter(x => x.id !== el.dataset.b); save(m); }, 'Excluir'); },
    'note-up': (el) => { const m = byId(sh.mis); if (!m) return; const i = m.notes.findIndex(x => x.id === el.dataset.b); if (i > 0) { [m.notes[i - 1], m.notes[i]] = [m.notes[i], m.notes[i - 1]]; save(m); } },
    'mdoc-new': () => mdocForm(null),
    'mdoc-edit': (el) => { const d = byId(el.dataset.id); if (d) mdocForm(d); },
    'mdoc-rep': (el) => { const d = byId(el.dataset.id); if (d) mdocForm(d, true); },
    'mdoc-view': (el) => { const d = byId(el.dataset.id); if (d) App.fileViewer(d); },
    'mdoc-dl': (el) => { const d = byId(el.dataset.id); if (d) App.fileDownload(d); },
    'mdoc-del': (el) => { const d = byId(el.dataset.id); if (!d) return; App.confirm(`Excluir "${d.name}"? ${d.shared ? 'Ele deixa de aparecer para os jogadores. ' : ''}O arquivo é apagado do armazenamento.`, async () => { if (d.shared) { d.shared = false; await publish(d); } await delAsset(d.assetId); await remove(d); App.render(); App.toast('Documento excluído.'); }, 'Excluir'); },
    'mis-addref': (el) => refPicker(el.dataset.k),
    'mis-unref': (el) => { const m = byId(sh.mis); if (!m) return; const key = el.dataset.k === 'npc' ? 'npcs' : 'cres'; m[key] = (m[key] || []).filter(x => x !== el.dataset.id); save(m); App.toast('Removido da missão (o registro continua na biblioteca).'); },
  });
  const CHG = {
    'mis-status': (el) => { const m = byId(el.dataset.id); if (m) { m.status = el.value; save(m); } },
    'mdoc-share': async (el) => { const d = byId(el.dataset.id); if (!d) return; d.shared = el.checked; await save(d); try { await publish(d); App.toast(d.shared ? 'Compartilhado: aparece na aba Documentos das fichas.' : 'Compartilhamento revogado.'); } catch (_) { App.toast('Falha ao atualizar o compartilhamento.'); } },
    'rl': (el) => { sh.rl[el.dataset.f] = el.value; App.render(); },
    'lib-q': (el) => { sh.q[el.dataset.k] = el.value; App.render(); },
  };
  document.addEventListener('change', e => { const el = e.target.closest && e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, e); });

  // ---------- Fichas ----------
  function fichasView() {
    const ms = cv.roster.filter(m => !(cv.camp.banned || []).includes(m.uid));
    if (sh.fichaOpen && cv.selUid && cv.sheets.get(cv.selUid)) {
      const canEdit = Store.S.backend === 'firebase' && ((cv.camp.settings || {}).allowGmEdit !== false); // o banco (firestore.rules) permite ao mestre gravar fichas da campanha
      App.params.extEdit = canEdit && sh.gmEdit === cv.selUid;
      const html = X().fichasTab().replace(/^<div class="row" style="margin-bottom:12px">[\s\S]*?<\/span><\/div>/, '');
      return `<div class="row" style="margin-bottom:10px"><button class="btn sm ghost" data-act="fi-back">← Fichas</button><span class="tiny muted">${App.params.extEdit ? 'Editando como mestre: cada alteração vai direto para a ficha do jogador.' : 'Somente leitura, em tempo real.'}</span>${canEdit ? `<button class="btn sm ${App.params.extEdit ? 'primary' : ''}" data-act="fi-gmedit">${App.params.extEdit ? 'Concluir edição' : 'Editar como mestre'}</button>` : ''}<button class="btn sm" data-act="gm-hit" data-u="${esc(cv.selUid)}">PV/PE/SAN…</button></div>` + html;
    }
    if (!ms.length) return '<div class="empty">Ninguém entrou ainda. Use “Convidar”.</div>';
    const bar = (k, r, col) => `<div class="mb"><span>${k}</span><div><i style="width:${pct(r.cur, r.max)}%;background:${col}"></i></div><span class="num">${r.cur}${r.temp ? `<b class="tmpv">+${r.temp}</b>` : ''}/${r.max}</span></div>`;
    return sheetCards(ms, 'fi-open');
  }
  function sheetCards(ms, act) {
    const bar = (k, r, col) => `<div class="mb"><span>${k}</span><div><i style="width:${pct(r.cur, r.max)}%;background:${col}"></i></div><span class="num">${r.cur}${r.temp ? `<b class="tmpv">+${r.temp}</b>` : ''}/${r.max}</span></div>`;
    return `<div class="fcards">${ms.map(m => { const ch = (m.uid === Store.S.uid && m.cid && App.chars.get(m.cid)) || cv.sheets.get(m.uid); const on = cv.peers.includes(m.uid); const pn = X().playerName(m.uid);
      if (!ch) return `<div class="fcard empty-c"><b>${esc(pn)}</b><span class="tiny muted">${m.cid ? '🔒 ficha privada' : 'sem personagem escolhido'}</span></div>`;
      const d = App.compute(ch);
      return `<article class="fcard ${m.uid === Store.S.uid ? 'mine' : ''}" data-act="${act}" data-u="${esc(m.uid)}" tabindex="0" role="button"><div class="row" style="gap:10px;flex-wrap:nowrap">${App.portrait(ch)}<div class="grow"><b class="nm">${esc(ch.ident.name)}</b><div class="tiny muted"><span class="dot ${on ? 'ok' : ''}"></span> ${esc(pn)}</div>
        <div class="tiny">${esc(d.cls ? d.cls.name : '—')}${d.trail ? ' · ' + esc(d.trail.name) : ''} · <b>${d.survivor ? 'Estágio ' + d.stage : 'NEX ' + d.nex + '%'}</b></div></div></div>
        <div class="bars3">${bar('PV', d.pv, 'var(--vida)')}${d.semSan ? bar('PD', d.pd, 'var(--pd)') : bar('PE', d.pe, 'var(--esf)') + bar('SAN', d.san, 'var(--san)')}</div>
        ${d.cond.ids.length ? `<div class="row" style="gap:4px;margin-top:6px">${d.cond.ids.map(id => `<span class="chip on">${esc(condName(id))}</span>`).join('')}</div>` : '<div class="tiny dim" style="margin-top:6px">Sem condições</div>'}</article>`; }).join('')}</div>`;
  }
  Object.assign(App.actions, {
    'fi-open': (el, e) => { if (e && e.target.closest('button') && e.target.closest('button') !== el) return; cv.selUid = el.dataset.u; sh.fichaOpen = true; cv.stab = 'fichas'; App.render(); window.scrollTo(0, 0); },
    'fi-back': () => { sh.fichaOpen = false; sh.gmEdit = null; App.render(); },
    'fi-gmedit': () => { sh.gmEdit = sh.gmEdit === cv.selUid ? null : cv.selUid; App.render(); },
    'grp-open': (el, e) => { if (el.dataset.u === Store.S.uid) { cv.tab = 'ficha'; App.render(); return; } sh.grpOpen = el.dataset.u; App.render(); window.scrollTo(0, 0); },
    'grp-back': () => { sh.grpOpen = null; App.render(); },
    'sign-out': () => App.confirm('Sair da sua conta neste dispositivo?', async () => { try { await Store.S.signOut(); } catch (_) { } location.reload(); }, 'Sair'),
    'feed-tog': () => { sh.feedOpen = !sh.feedOpen; if (sh.feedOpen && App.trayOpen && App.actions['tray-close']) App.actions['tray-close'](); App.render(); },
  });
  // ---------- Fichas do grupo (visão do jogador): todas as fichas da mesa, em tempo real, somente leitura ----------
  App.groupSheetsView = function () {
    const ms = cv.roster.filter(m => !(cv.camp.banned || []).includes(m.uid));
    if (sh.grpOpen && cv.sheets.get(sh.grpOpen)) {
      App.params.ext = cv.sheets.get(sh.grpOpen); App.params.extUid = sh.grpOpen; App.params.embedded = true; App.params.extEdit = false;
      return `<div class="row" style="margin-bottom:10px"><button class="btn sm ghost" data-act="grp-back">← Fichas do grupo</button><span class="tiny muted">Ficha de ${esc(X().playerName(sh.grpOpen))} · somente leitura, atualiza em tempo real.</span></div>` + App.sheetView().replace(/<div class="note acc"[\s\S]*?<\/div>/, '');
    }
    if (!ms.length) return '<div class="empty">Ninguém na mesa ainda.</div>';
    return sheetCards(ms, 'grp-open');
  };
  // abrir ficha a partir do painel antigo (Mesa ao vivo) mantém funcionando
  const vs0 = App.actions['view-sheet'];
  App.actions['view-sheet'] = function (el, e) { if (App.route === 'shield') { cv.selUid = el.dataset.u; sh.fichaOpen = true; cv.stab = 'fichas'; App.render(); return; } return vs0 && vs0.apply(this, arguments); };

  // ---------- Rolagens ----------
  const KINDS = [['', 'Todos'], ['pericia', 'Perícia'], ['atributo', 'Atributo'], ['resistencia', 'Resistência'], ['iniciativa', 'Iniciativa'], ['ataque', 'Ataque'], ['dano', 'Dano'], ['ritual', 'Ritual'], ['habilidade', 'Habilidade'], ['livre', 'Livre']];
  const KN = Object.fromEntries(KINDS);
  function rollsView(c) {
    const f = sh.rl; const now = Date.now(); const per = { h: 3600e3, d: 86400e3, w: 7 * 86400e3, m: 30 * 86400e3 }[f.per];
    const ev = X().allEvents().filter(e => e.type === 'roll' && !e.hiddenMark).filter(e => (!f.who || e._uid === f.who) && (!f.ch || (e.charName || '') === f.ch) && (!f.kind || e.kind === f.kind) && (!per || now - e.ts <= per));
    const chars = [...new Set(X().allEvents().filter(e => e.type === 'roll' && e.charName).map(e => e.charName))].sort();
    const sel = (k, opts) => `<select data-chg="rl" data-f="${k}">${opts.map(o => `<option value="${esc(o[0])}" ${f[k] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    return `<div class="panel"><div class="filt" style="flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <label class="f">Jogador${sel('who', [['', 'Todos'], [cv.gm, 'Mestre']].concat(cv.roster.map(m => [m.uid, X().playerName(m.uid)])))}</label>
      <label class="f">Personagem${sel('ch', [['', 'Todos']].concat(chars.map(n => [n, n])))}</label>
      <label class="f">Tipo${sel('kind', KINDS)}</label>
      <label class="f">Período${sel('per', [['', 'Tudo'], ['h', 'Última hora'], ['d', 'Últimas 24 h'], ['w', 'Últimos 7 dias'], ['m', 'Últimos 30 dias']])}</label>
      <span class="tiny muted" style="align-self:flex-end">Horários em ${esc(tzOf(c))}. Rolagens ocultas do mestre só aparecem aqui.</span></div>
      ${Store.S.backend === 'firebase' ? `<div class="hideres"><label class="switch sm"><input type="checkbox" data-act="hide-res" ${(c.settings || {}).hideResults ? 'checked' : ''}><i></i><span>Ocultar resultados dos jogadores</span></label>${(c.settings || {}).hideResults ? `<label class="switch sm"><input type="checkbox" data-act="blind-self" ${(c.settings || {}).blindSelf !== false ? 'checked' : ''}><i></i><span>Nem quem rolou vê o resultado</span></label>` : ''}<span class="tiny muted">Os jogadores veem que alguém rolou, mas o resultado, os dados e os bônus ficam numa coleção que só o mestre lê.</span></div>` : ''}
      <div class="scroll"><table class="stack rtab"><thead><tr><th>Data e hora</th><th>Jogador</th><th>Personagem</th><th>Tipo</th><th>Perícia / ritual / finalidade</th><th>Dados</th><th>Resultados</th><th>Modificadores</th><th class="r">Total</th></tr></thead><tbody>
      ${ev.map(e => `<tr class="${e.hidden ? 'hid' : ''}"><td class="tiny num">${fmtDT(e.ts, c, { second: '2-digit' })}</td><td>${esc(X().playerName(e._uid))}</td><td><b>${esc(e.charName || '—')}</b></td><td><span class="chip">${esc(KN[e.kind] || e.kind || '—')}</span>${e.hidden ? ' <span class="chip">oculta</span>' : ''}</td><td>${esc(e.label)}${e.crit ? ' <span class="chip on">crítico</span>' : ''}</td>
        <td class="num small">${e.mode === 'test' ? (e.rolls || []).length + 'd20' + (e.worst ? ' (pior)' : '') : esc(e.expr || (e.groups || []).map(g => g.label).join(' + '))}</td>
        <td class="num small">${e.mode === 'test' ? (e.rolls || []).map(v => v === e.chosen ? `<b>${v}</b>` : v).join(', ') : (e.groups || []).map(g => g.rolls.join(', ')).join(' · ')}</td>
        <td class="tiny">${(e.parts || []).filter(p => Number(p[1])).map(p => esc(p[0]) + ' ' + App.sg(Number(p[1]))).join(' · ') || (e.bonus ? App.sg(e.bonus) : e.mod ? App.sg(e.mod) : '—')}</td><td class="r num" style="font-size:20px;font-weight:700">${esc(e.total)}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">Nenhuma rolagem com estes filtros.</td></tr>'}</tbody></table></div></div>`;
  }

  // ================= NPCs =================
  const ATTRS = ['AGI', 'FOR', 'INT', 'PRE', 'VIG'];
  function lifeBar(cur, max) { cur = Number(cur) || 0; max = Number(max) || 0; return `<div class="lbar" title="PV ${cur}/${max}"><i style="width:${pct(cur, max)}%" class="${pct(cur, max) <= 25 ? 'low' : pct(cur, max) <= 50 ? 'mid' : ''}"></i><span class="num">${cur}/${max}</span></div>`; }
  function elIcons(els) { return (els || []).map(e => `<span class="elb" title="${ELN[e] || e}">${IC.el(e)}</span>`).join(''); }
  function libCard(k, r) {
    const e = k === 'cre' ? eff(r) : r; const img = IC.src(e.img); const max = k === 'cre' ? e.pvMax : r.pvMax;
    return `<article class="lcard"><div class="limg" data-act="${k}-open" data-id="${r.id}" role="button" tabindex="0" ${img ? `style="background-image:url('${img.replace(/'/g, '%27')}')"` : ''}>${img ? '' : `<span class="ini0">${esc((e.name || '?').charAt(0))}</span>`}${k === 'cre' ? `<span class="vd">VD ${esc(e.vd || '—')}</span><span class="els">${elIcons(e.el)}</span>` : ''}</div>
      <div class="cbody"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3><button class="lnk" data-act="${k}-open" data-id="${r.id}">${esc(e.name)}</button></h3>${k === 'cre' ? `<span class="tag-s ${r.off ? 'off' : 'cus'}">${r.off ? (r.ov && Object.keys(r.ov).length ? 'Oficial · editada' : 'Oficial') : 'Personalizada'}</span>` : ''}</div>
      <div class="tiny muted">${k === 'cre' ? esc([e.kind, e.size].filter(Boolean).join(' · ')) : esc((e.desc || '').slice(0, 90))}</div>
      ${lifeBar(r.pv, max)}<div class="row" style="gap:4px;margin-top:6px"><button class="btn sm" data-act="hp-dmg" data-k="${k}" data-id="${r.id}">Dano</button><button class="btn sm" data-act="hp-heal" data-k="${k}" data-id="${r.id}">Cura</button><span class="tiny muted" style="margin-left:auto">Def ${esc(e.def || '—')}</span></div>
      <div class="cacts"><button class="btn sm primary" data-act="${k}-open" data-id="${r.id}">Abrir</button><button class="btn sm" data-act="${k}-edit" data-id="${r.id}">Editar</button><button class="btn sm" data-act="lib-dup" data-id="${r.id}">Duplicar</button><button class="btn sm danger" data-act="lib-del" data-id="${r.id}">Excluir</button></div></div></article>`;
  }
  function npcLib() {
    const q = (sh.q.npc || '').toLowerCase(); const rows = list('npc').filter(r => !q || (r.name || '').toLowerCase().includes(q)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return `<div class="ph"><h2>NPCs</h2><div class="row"><input type="search" placeholder="Buscar NPC" value="${esc(sh.q.npc || '')}" data-inq="npc" id="libq_npc" style="width:220px"><button class="btn primary sm" data-act="npc-new">Novo NPC</button></div></div>
      ${rows.length ? `<div class="lcards">${rows.map(r => libCard('npc', r)).join('')}</div>` : `<div class="empty">${sh.loaded ? 'Nenhum NPC. Crie pessoas, aliados, suspeitos e antagonistas desta campanha.' : 'Carregando…'}</div>`}`;
  }
  // formulário com seções (NPC e criatura personalizada)
  const FIELD_TXT = [['desc', 'Descrição'], ['appearance', 'Aparência'], ['personality', 'Personalidade'], ['history', 'História'], ['goals', 'Objetivos'], ['extra', 'Informações adicionais'], ['gmNotes', 'Notas privadas do mestre']];
  function attackRows(atks) { return (atks || []).map((a, i) => `<div class="atkrow" data-i="${i}"><input type="text" data-a="name" placeholder="Nome (ex.: Mordida)" value="${esc(a.name || '')}"><input type="text" data-a="kind" placeholder="Corpo a corpo / Distância" value="${esc(a.kind || '')}"><input type="text" data-a="test" placeholder="Teste (ex.: 2O+15)" value="${esc(a.test || '')}"><input type="text" data-a="dmg" placeholder="Dano (ex.: 2d10+10 perfuração)" value="${esc(a.dmg || '')}"><input type="text" data-a="crit" placeholder="Crítico (ex.: 19/x3)" value="${esc(a.crit || '')}"><button class="ibtn sm" type="button" data-rm-atk aria-label="Remover ataque">${IC.x}</button></div>`).join(''); }
  function readAttacks(md) { return [...md.querySelectorAll('.atkrow')].map(r => { const o = {}; r.querySelectorAll('[data-a]').forEach(i => { o[i.dataset.a] = i.value.trim(); }); return o; }).filter(a => a.name || a.dmg || a.test); }
  function bindAttacks(md, start) {
    const box = md.querySelector('#atkBox'); let atks = start || [];
    const draw = () => { box.innerHTML = attackRows(atks) || '<p class="tiny muted">Nenhum ataque.</p>'; box.querySelectorAll('[data-rm-atk]').forEach(b => b.addEventListener('click', () => { atks = readAttacks(md); atks.splice(Number(b.closest('.atkrow').dataset.i), 1); draw(); })); };
    md.querySelector('#atkAdd').addEventListener('click', () => { atks = readAttacks(md).concat({}); draw(); }); draw();
  }
  function condPick(sel) { return `<div class="row" style="gap:4px" id="cpBox">${D.conditions.map(c => `<button type="button" class="chip ${(sel || []).includes(c.id) ? 'on' : ''}" data-cond="${c.id}">${esc(c.name)}</button>`).join('')}</div>`; }
  function bindCond(md) { md.querySelectorAll('[data-cond]').forEach(b => b.addEventListener('click', () => b.classList.toggle('on'))); return () => [...md.querySelectorAll('[data-cond].on')].map(b => b.dataset.cond); }
  function npcForm(n, cb) {
    const isNew = !n; n = n ? clone(n) : { attrs: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 }, pvMax: 10, pv: 10, def: 10, attacks: [], conds: [] }; let img = n.img || '';
    const v = (k) => esc(n[k] == null ? '' : n[k]);
    App.modal(`<div class="mh"><h3>${isNew ? 'Novo NPC' : 'Editar NPC'}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:12px">
      <div class="row" style="gap:12px;align-items:flex-start"><div class="col" style="gap:6px"><div class="thumb lg" id="nfI">${IC.img(img) || ''}</div><label class="btn sm">Imagem<input type="file" accept="image/*" id="nfF" hidden></label><button class="btn sm ghost" type="button" id="nfR">Remover</button></div>
        <div class="col grow" style="gap:10px"><label class="f">Nome<input type="text" id="nf_name" value="${v('name')}"></label>${FIELD_TXT.slice(0, 1).map(([k, l]) => `<label class="f">${l}<textarea id="nf_${k}">${v(k)}</textarea></label>`).join('')}</div></div>
      <details class="fsec" open><summary>Interpretação</summary><div class="grid g2">${FIELD_TXT.slice(1).map(([k, l]) => `<label class="f">${l}<textarea id="nf_${k}">${v(k)}</textarea></label>`).join('')}</div></details>
      <details class="fsec" open><summary>Mecânica</summary>
        <div class="grid g5">${ATTRS.map(a => `<label class="f">${a}<input type="number" id="nfa_${a}" value="${esc((n.attrs || {})[a] != null ? n.attrs[a] : '')}"></label>`).join('')}</div>
        <div class="grid g4"><label class="f">Defesa<input type="number" id="nf_def" value="${v('def')}"></label><label class="f">PV máximo<input type="number" id="nf_pvMax" value="${v('pvMax')}"></label><label class="f">PV atual<input type="number" id="nf_pv" value="${v('pv')}"></label><label class="f">Deslocamento<input type="text" id="nf_desloc" value="${v('desloc')}" placeholder="ex.: 9m"></label></div>
        <div class="grid g4"><label class="f">Iniciativa (dados)<input type="number" id="nf_initDice" value="${esc(n.initDice || 1)}"></label><label class="f">Iniciativa (bônus)<input type="number" id="nf_initBonus" value="${esc(n.initBonus || 0)}"></label><label class="f">Resistências<input type="text" id="nf_resist" value="${v('resist')}"></label><label class="f">Imunidades<input type="text" id="nf_imun" value="${v('imun')}"></label></div>
        <label class="f">Perícias<textarea id="nf_skills" placeholder="ex.: Luta 2O+5, Percepção O+3">${v('skills')}</textarea></label>
        <label class="f">Habilidades<textarea id="nf_abil">${v('abil')}</textarea></label>
        <div class="f"><span>Condições atuais</span>${condPick(n.conds)}</div>
        <div class="f"><span>Ataques</span><div id="atkBox"></div><button class="btn sm" type="button" id="atkAdd">Adicionar ataque</button></div></details>
      </div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="nfOk">Salvar</button></div></div>`, md => {
      bindAttacks(md, n.attacks); const conds = bindCond(md);
      md.querySelector('#nfF').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { img = await uploadImg(f, 900); md.querySelector('#nfI').innerHTML = IC.img(img); } catch (_) { App.toast('Imagem inválida.'); } });
      md.querySelector('#nfR').addEventListener('click', () => { img = ''; md.querySelector('#nfI').innerHTML = ''; });
      md.querySelector('#nfOk').addEventListener('click', () => {
        const g = (k) => md.querySelector('#nf_' + k).value; const num = (k) => { const x = g(k); return x === '' ? null : Number(x); };
        const name = g('name').trim(); if (!name) return App.toast('Dê um nome ao NPC.');
        const out = Object.assign(n, { name, img, def: num('def'), pvMax: num('pvMax') || 0, pv: num('pv') == null ? num('pvMax') || 0 : num('pv'), desloc: g('desloc'), initDice: num('initDice') || 1, initBonus: num('initBonus') || 0, resist: g('resist'), imun: g('imun'), skills: g('skills'), abil: g('abil'), conds: conds(), attacks: readAttacks(md) });
        FIELD_TXT.forEach(([k]) => out[k] = g(k)); out.attrs = {}; ATTRS.forEach(a => { const x = md.querySelector('#nfa_' + a).value; if (x !== '') out.attrs[a] = Number(x); });
        App.closeModal(); cb(out);
      });
    }, true);
  }
  function rollCtx() { return { gm: Store.S.uid, campId: sh.campId }; }
  function parseTest(s) { const t = String(s || '').replace(/\s/g, ''); let m = /^(\d*)O([+-]\d+)?$/i.exec(t); if (m) return { dice: Number(m[1]) || 1, bonus: Number(m[2] || 0) }; m = /^([+-]?\d+)$/.exec(t); if (m) return { dice: 1, bonus: Number(m[1]) }; return null; }
  const dmgExpr = (s) => { const m = /^\s*([0-9d+\-\s]+)/i.exec(String(s || '')); return m ? m[1].replace(/\s/g, '').replace(/[+-]$/, '') : ''; };
  function atkHTML(atks, k, id, ck) { return (atks || []).map((a, i) => `<div class="atk"><div><b>${esc(a.name || 'Ataque')}</b> <span class="tiny muted">${esc(a.kind || '')}</span><div class="tiny">${a.test ? 'Teste ' + esc(a.test) : ''}${a.dmg ? ' · Dano ' + esc(a.dmg) : ''}${a.crit ? ' · Crítico ' + esc(a.crit) : ''}</div></div><div class="row" style="gap:4px">${parseTest(a.test) ? `<button class="btn sm" data-act="atk-roll" data-k="${k}" data-id="${id}" data-i="${i}" data-w="t" ${ck ? `data-ck="${ck}"` : ''}>Teste</button>` : ''}${dmgExpr(a.dmg) ? `<button class="btn sm" data-act="atk-roll" data-k="${k}" data-id="${id}" data-i="${i}" data-w="d" ${ck ? `data-ck="${ck}"` : ''}>Dano</button>` : ''}</div></div>`).join(''); }
  function statRow(label, val) { return val || val === 0 ? `<div class="srow"><em>${label}</em><span>${esc(val)}</span></div>` : ''; }
  function npcDetail(r) {
    App.modal(`<div class="mh"><button class="btn sm ghost mback" data-act="modal-close">← Voltar</button><h3>${esc(r.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:nowrap">${r.img ? `<div class="thumb lg">${IC.img(r.img)}</div>` : ''}<div class="grow">${lifeBar(r.pv, r.pvMax)}<div class="row" style="gap:6px;margin:8px 0"><button class="btn sm" data-act="hp-dmg" data-k="npc" data-id="${r.id}">Dano</button><button class="btn sm" data-act="hp-heal" data-k="npc" data-id="${r.id}">Cura</button><button class="btn sm ghost" data-act="npc-edit" data-id="${r.id}">Editar</button></div>
        <div class="sgrid">${statRow('Defesa', r.def)}${statRow('Deslocamento', r.desloc)}${statRow('Iniciativa', (r.initDice || 1) + 'O' + (r.initBonus ? App.sg(r.initBonus) : ''))}${statRow('Resistências', r.resist)}${statRow('Imunidades', r.imun)}</div>
        ${r.attrs && Object.keys(r.attrs).length ? `<div class="attrs5">${ATTRS.map(a => `<span><em>${a}</em><b>${r.attrs[a] != null ? r.attrs[a] : '—'}</b></span>`).join('')}</div>` : ''}
        ${(r.conds || []).length ? `<div class="row" style="gap:4px;margin-top:6px">${r.conds.map(id => `<span class="chip on">${esc(condName(id))}</span>`).join('')}</div>` : ''}</div></div>
      ${r.skills ? `<div class="sec"><span class="label">Perícias</span><p class="small pre">${esc(r.skills)}</p></div>` : ''}
      ${(r.attacks || []).length ? `<div class="sec"><span class="label">Ataques</span>${atkHTML(r.attacks, 'npc', r.id)}</div>` : ''}
      ${r.abil ? `<div class="sec"><span class="label">Habilidades</span><p class="small pre">${esc(r.abil)}</p></div>` : ''}
      ${FIELD_TXT.map(([k, l]) => r[k] ? `<div class="sec ${k === 'gmNotes' ? 'priv' : ''}"><span class="label">${l}</span><p class="small pre">${esc(r[k])}</p></div>` : '').join('')}
      </div>`, null, true);
  }
  // ================= CRIATURAS =================
  const OFF = () => { const m = new Map(); BEST().forEach(c => m.set(c.id, c)); return m; };
  let offMap = null; const off = (id) => (offMap || (offMap = OFF())).get(id);
  const OFF_FIELDS = ['name', 'vd', 'el', 'kind', 'size', 'pp', 'senses', 'init', 'def', 'fort', 'ref', 'von', 'pv', 'imun', 'resist', 'vuln', 'desloc', 'skills', 'attrs', 'attacks'];
  function eff(r) { // valores efetivos: oficial + alterações do mestre (ov), ou personalizada
    if (!r.off) return Object.assign({}, r);
    const o = off(r.off); if (!o) return Object.assign({ missing: true }, r);
    const base = { name: o.name, vd: o.vd, el: o.el, kind: o.kind, size: o.size, pp: o.pp, senses: o.senses, init: o.init, def: o.def, fort: o.fort, ref: o.ref, von: o.von, pvMax: o.pv, imun: o.imun, resist: o.resist, vuln: o.vuln, desloc: o.desloc, skills: o.skills, attrs: o.attrs, attacks: o.attacks, src: o.src, page: o.page, partial: o.partial };
    const ov = r.ov || {}; const e = Object.assign(base, ov); if ('pv' in ov) e.pvMax = ov.pv;
    return Object.assign(e, { id: r.id, img: r.img, abil: r.abil, gmNotes: r.gmNotes, desc: r.desc, conds: r.conds, off: r.off });
  }
  function creLib() {
    const q = (sh.q.cre || '').toLowerCase(); const rows = list('cre').filter(r => !q || (eff(r).name || '').toLowerCase().includes(q)).sort((a, b) => (eff(a).name || '').localeCompare(eff(b).name || ''));
    return `<div class="ph"><h2>Criaturas</h2><div class="row"><input type="search" placeholder="Buscar criatura" value="${esc(sh.q.cre || '')}" data-inq="cre" id="libq_cre" style="width:220px"><button class="btn sm" data-act="cre-official">Adicionar do bestiário oficial</button><button class="btn primary sm" data-act="cre-new">Criatura personalizada</button></div></div>
      ${rows.length ? `<div class="lcards">${rows.map(r => libCard('cre', r)).join('')}</div>` : `<div class="empty">${sh.loaded ? 'Nenhuma criatura nesta campanha. Adicione do bestiário oficial (LR e SaH) ou crie uma personalizada.' : 'Carregando…'}</div>`}`;
  }
  function officialPicker(toMis) {
    let q = '', fe = '', fb = '';
    const draw = (md) => { const rows = BEST().filter(c => (!q || c.name.toLowerCase().includes(q)) && (!fe || (fe === 'none' ? !c.el.length : c.el.includes(fe))) && (!fb || c.src === fb)).sort((a, b) => a.vd - b.vd || a.name.localeCompare(b.name));
      md.querySelector('#opL').innerHTML = rows.map(c => `<div class="refc"><div class="grow"><b>${esc(c.name)}</b> ${elIcons(c.el)}<div class="tiny muted">VD ${c.vd} · ${esc([c.kind, c.size].filter(Boolean).join(' · '))} · PV ${c.pv} · Def ${c.def} · ${c.src === 'sah' ? 'SaH' : 'LR'} p. ${c.page}</div></div><button class="btn sm primary" data-add="${c.id}">Adicionar</button></div>`).join('') || '<div class="empty">Nada encontrado.</div>';
      md.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => { const o = off(b.dataset.add); const r = newEnt('cre', { off: o.id, pv: o.pv, conds: [], ov: {} }); save(r, true); if (toMis) addRefToMission('cre', r.id); b.textContent = 'Adicionada'; b.disabled = true; App.toast(o.name + ' adicionada.'); })); };
    App.modal(`<div class="mh"><h3>Bestiário oficial</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      <p class="tiny muted" style="margin-top:0">Somente os números de ficha extraídos do LR e do SaH. Descrições, ações especiais e habilidades não são reproduzidas: consulte a página indicada (ou cole o texto do seu livro no campo “Texto do livro” da criatura). Campos não extraídos com segurança ficam marcados para conferência.</p>
      <div class="row" style="margin-bottom:10px"><input type="search" id="opQ" placeholder="Buscar" style="flex:1"><select id="opE"><option value="">Todos os elementos</option>${ELS.map(e => `<option value="${e}">${ELN[e]}</option>`).join('')}<option value="none">Sem elemento (pessoas e animais)</option></select><select id="opB"><option value="">LR e SaH</option><option value="base">LR</option><option value="sah">SaH</option></select></div>
      <div class="col" id="opL" style="max-height:55vh;overflow:auto"></div><div class="ft"><button class="btn primary" data-act="modal-close">Concluir</button></div></div>`, md => {
      draw(md); md.querySelector('#opQ').addEventListener('input', e => { q = e.target.value.toLowerCase(); draw(md); }); md.querySelector('#opE').addEventListener('change', e => { fe = e.target.value; draw(md); }); md.querySelector('#opB').addEventListener('change', e => { fb = e.target.value; draw(md); });
    }, true);
  }
  function creForm(r, cb) {
    const isNew = !r; r = r ? clone(r) : { el: [], attrs: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 }, attacks: [], conds: [], pv: 10 };
    const e = eff(r); const isOff = !!r.off; let img = r.img || '';
    const v = (k) => esc(e[k] == null ? '' : e[k]);
    const T = [['kind', 'Tipo (ex.: Criatura)'], ['size', 'Tamanho'], ['pp', 'Presença Perturbadora'], ['senses', 'Sentidos'], ['init', 'Iniciativa (ex.: 3O+10)'], ['fort', 'Fortitude'], ['ref', 'Reflexos'], ['von', 'Vontade'], ['desloc', 'Deslocamento'], ['resist', 'Resistências'], ['imun', 'Imunidades'], ['vuln', 'Vulnerabilidades']];
    App.modal(`<div class="mh"><h3>${isNew ? 'Criatura personalizada' : 'Editar ' + esc(e.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:12px">
      ${isOff ? `<div class="note">Criatura oficial (${e.src === 'sah' ? 'SaH' : 'LR'} p. ${e.page}). Valores alterados aqui ficam marcados como “editada” e podem ser restaurados.</div>` : ''}
      <div class="row" style="gap:12px;align-items:flex-start"><div class="col" style="gap:6px"><div class="thumb lg" id="cfI">${IC.img(img) || ''}</div><label class="btn sm">Imagem<input type="file" accept="image/*" id="cfF" hidden></label><button class="btn sm ghost" type="button" id="cfR">Remover</button></div>
        <div class="col grow" style="gap:10px"><label class="f">Nome<input type="text" id="cf_name" value="${v('name')}"></label><div class="grid g3"><label class="f">VD<input type="number" id="cf_vd" value="${v('vd')}"></label><label class="f">Defesa<input type="number" id="cf_def" value="${v('def')}"></label><label class="f">PV máximo<input type="number" id="cf_pv" value="${esc(e.pvMax == null ? '' : e.pvMax)}"></label></div>
        <div class="f"><span>Elementos</span><div class="row" style="gap:6px">${ELS.map(x => `<label class="chk elchk"><input type="checkbox" value="${x}" data-el ${(e.el || []).includes(x) ? 'checked' : ''}>${IC.el(x)} ${ELN[x]}</label>`).join('')}</div></div></div></div>
      <label class="f">Descrição<textarea id="cf_desc">${esc(r.desc || '')}</textarea></label>
      <div class="grid g3">${T.map(([k, l]) => `<label class="f">${l}<input type="text" id="cf_${k}" value="${v(k)}"></label>`).join('')}</div>
      <div class="grid g5">${ATTRS.map(a => `<label class="f">${a}<input type="number" id="cfa_${a}" value="${esc((e.attrs || {})[a] != null ? e.attrs[a] : '')}"></label>`).join('')}</div>
      <label class="f">Perícias<input type="text" id="cf_skills" value="${v('skills')}"></label>
      <label class="f">Habilidades e efeitos${isOff ? ' (suas anotações)' : ''}<textarea id="cf_abil">${esc(r.abil || '')}</textarea></label>
      <div class="f"><span>Ataques</span><div id="atkBox"></div><button class="btn sm" type="button" id="atkAdd">Adicionar ataque</button></div>
      <div class="f"><span>Condições atuais</span>${condPick(r.conds)}</div>
      <label class="f">Notas privadas do mestre<textarea id="cf_gmNotes">${esc(r.gmNotes || '')}</textarea></label>
      </div><div class="ft">${isOff && r.ov && Object.keys(r.ov).length ? '<button class="btn ghost" id="cfRest">Restaurar valores oficiais</button>' : ''}<button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="cfOk">Salvar</button></div></div>`, md => {
      bindAttacks(md, e.attacks); const conds = bindCond(md);
      md.querySelector('#cfF').addEventListener('change', async ev => { const f = ev.target.files[0]; if (!f) return; try { img = await uploadImg(f, 900); md.querySelector('#cfI').innerHTML = IC.img(img); } catch (_) { App.toast('Imagem inválida.'); } });
      md.querySelector('#cfR').addEventListener('click', () => { img = ''; md.querySelector('#cfI').innerHTML = ''; });
      const rest = md.querySelector('#cfRest'); if (rest) rest.addEventListener('click', () => { r.ov = {}; App.closeModal(); cb(r); });
      md.querySelector('#cfOk').addEventListener('click', () => {
        const g = (k) => md.querySelector('#cf_' + k).value; const n = (k) => g(k) === '' ? null : Number(g(k));
        const vals = { name: g('name').trim(), vd: n('vd'), def: n('def'), pv: n('pv'), el: [...md.querySelectorAll('[data-el]:checked')].map(i => i.value), skills: g('skills'), attacks: readAttacks(md), attrs: {} };
        T.forEach(([k]) => vals[k] = g(k)); ATTRS.forEach(a => { const x = md.querySelector('#cfa_' + a).value; if (x !== '') vals.attrs[a] = Number(x); });
        if (!vals.name) return App.toast('Dê um nome à criatura.');
        Object.assign(r, { img, desc: g('desc'), abil: g('abil'), gmNotes: g('gmNotes'), conds: conds() });
        if (isOff) { // guarda só o que difere do oficial
          const o = off(r.off); const ov = {};
          for (const k of OFF_FIELDS) { const ov0 = o[k] == null ? (Array.isArray(vals[k]) ? [] : '') : o[k]; if (k in vals && JSON.stringify(vals[k] == null ? '' : vals[k]) !== JSON.stringify(ov0 == null ? '' : ov0)) ov[k] = vals[k]; }
          if (ov.attrs && JSON.stringify(ov.attrs) === JSON.stringify(o.attrs || {})) delete ov.attrs;
          r.ov = ov; const max = 'pv' in ov ? ov.pv : o.pv; if (r.pv == null || r.pv > max) r.pv = max;
        } else { Object.assign(r, vals, { pvMax: vals.pv || 0 }); r.pv = isNew ? r.pvMax : Math.min(r.pv == null ? r.pvMax : r.pv, r.pvMax); }
        App.closeModal(); cb(r);
      });
    }, true);
  }
  function creDetail(r) {
    const e = eff(r); const o = r.off && off(r.off); const edited = Object.keys(r.ov || {});
    const mark = (k) => edited.includes(k) ? ' <span class="tag-s hl" title="Alterado pelo mestre">editado</span>' : (o && (o.partial || []).includes(k) ? ' <span class="tag-s warn" title="Não extraído automaticamente: confira no livro">conferir</span>' : '');
    const row = (l, k, val) => { val = val == null ? e[k] : val; return (val || val === 0 || mark(k)) ? `<div class="srow"><em>${l}</em><span>${esc(val == null || val === '' ? '—' : val)}${mark(k)}</span></div>` : ''; };
    App.modal(`<div class="mh"><button class="btn sm ghost mback" data-act="modal-close">← Voltar</button><h3>${esc(e.name)} ${elIcons(e.el)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      <div class="row" style="gap:6px;margin-bottom:8px"><span class="tag-s ${r.off ? 'off' : 'cus'}">${r.off ? 'Oficial' + (edited.length ? ' · editada' : '') : 'Personalizada'}</span>${o ? `<span class="tiny muted">${o.src === 'sah' ? 'Sobrevivendo ao Horror' : 'LR'} · p. ${o.page}</span>` : ''}${e.missing ? '<span class="tag-s warn">registro oficial não encontrado</span>' : ''}</div>
      <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:nowrap">${r.img ? `<div class="thumb lg">${IC.img(r.img)}</div>` : ''}<div class="grow">${lifeBar(r.pv, e.pvMax)}<div class="row" style="gap:6px;margin:8px 0"><button class="btn sm" data-act="hp-dmg" data-k="cre" data-id="${r.id}">Dano</button><button class="btn sm" data-act="hp-heal" data-k="cre" data-id="${r.id}">Cura</button><button class="btn sm ghost" data-act="cre-edit" data-id="${r.id}">Editar</button></div>
        ${(r.conds || []).length ? `<div class="row" style="gap:4px">${r.conds.map(id => `<span class="chip on">${esc(condName(id))}</span>`).join('')}</div>` : ''}</div></div>
      <div class="sgrid">${row('VD', 'vd')}${row('Elementos', 'el', (e.el || []).map(x => ELN[x]).join(', ') || '—')}${row('Tipo', 'kind', [e.kind, e.size].filter(Boolean).join(' · '))}${row('Presença Perturbadora', 'pp')}${row('Sentidos', 'senses')}${row('Iniciativa', 'init')}${row('Defesa', 'def')}${row('Fortitude', 'fort')}${row('Reflexos', 'ref')}${row('Vontade', 'von')}${row('Pontos de vida', 'pv', e.pvMax)}${row('Deslocamento', 'desloc')}${row('Resistências', 'resist')}${row('Imunidades', 'imun')}${row('Vulnerabilidades', 'vuln')}${row('Perícias', 'skills')}</div>
      ${e.attrs ? `<div class="attrs5">${ATTRS.map(a => `<span><em>${a}</em><b>${e.attrs[a] != null ? e.attrs[a] : '—'}</b></span>`).join('')}</div>` : ''}
      <div class="sec"><span class="label">Ataques${mark('attacks')}</span>${atkHTML(e.attacks, 'cre', r.id) || '<p class="tiny muted">Nenhum ataque cadastrado.</p>'}</div>
      ${r.abil ? `<div class="sec"><span class="label">Habilidades e efeitos</span><p class="small pre">${esc(r.abil)}</p></div>` : ''}
      ${o ? `<div class="sec"><p class="tiny muted">Descrição, ações especiais, enigma de medo e demais habilidades: consulte ${o.src === 'sah' ? 'o SaH' : 'o LR'}, p. ${o.page}.</p></div>${App.bookTextSection ? App.bookTextSection('cre:' + o.id, o.src === 'sah' ? 'SaH' : 'LR') : ''}` : ''}
      ${r.desc ? `<div class="sec"><span class="label">Descrição</span><p class="small pre">${esc(r.desc)}</p></div>` : ''}
      ${r.gmNotes ? `<div class="sec priv"><span class="label">Notas privadas</span><p class="small pre">${esc(r.gmNotes)}</p></div>` : ''}
      </div>`, null, true);
    App._lastDet = { act: 'cre-open', id: r.id };
  }
  function hpChange(k, id, sign) {
    const r = byId(id); if (!r) return; const max = k === 'cre' ? eff(r).pvMax : r.pvMax;
    App.ask(sign < 0 ? 'Aplicar dano' : 'Curar', [{ id: 'v', label: 'Quantidade', type: 'number', value: '' }], v => { const n = Math.abs(Number(v.v) || 0); if (!n) return; r.pv = Math.max(0, Math.min(Number(max) || 0, (Number(r.pv) || 0) + sign * n)); save(r); App.toast(`${sign < 0 ? 'Dano' : 'Cura'} de ${n}: PV ${r.pv}/${max}.`); }, 'Aplicar');
  }
  Object.assign(App.actions, {
    'npc-new': (el) => npcForm(null, n => { const r = newEnt('npc', n); save(r); if (el && el.dataset.tomis) addRefToMission('npc', r.id); App.toast('NPC criado.'); }),
    'npc-edit': (el) => { const r = byId(el.dataset.id); if (r) npcForm(r, n => { Object.assign(r, n); save(r); }); },
    'npc-open': (el) => { const r = byId(el.dataset.id); if (r) npcDetail(r); },
    'cre-new': (el) => creForm(null, n => { const r = newEnt('cre', n); save(r); if (el && el.dataset.tomis) addRefToMission('cre', r.id); App.toast('Criatura criada.'); }),
    'cre-edit': (el) => { const r = byId(el.dataset.id); if (r) creForm(r, n => { Object.assign(r, n); save(r); }); },
    'cre-open': (el) => { const r = byId(el.dataset.id); if (r) creDetail(r); },
    'cre-official': (el) => officialPicker(!!(el && el.dataset.tomis)),
    'lib-dup': (el) => { const r = byId(el.dataset.id); if (!r) return; const c = clone(r); delete c.id; const n = newEnt(r.k, c); n.name = (r.k === 'cre' && r.off ? eff(r).name : r.name) + ' (cópia)'; if (r.off) n.ov = Object.assign({}, r.ov, { name: n.name }); save(n); App.toast('Duplicado.'); },
    'lib-del': (el) => { const r = byId(el.dataset.id); if (!r) return; const nm = r.k === 'cre' ? eff(r).name : r.name;
      const inMis = list('mis').filter(m => (m.npcs || []).concat(m.cres || []).includes(r.id));
      App.confirm(`Excluir "${nm}" da biblioteca?${inMis.length ? ` Ele será removido de ${inMis.length} missão(ões).` : ''} Combates já montados mantêm o participante.`, async () => {
        for (const m of inMis) { m.npcs = (m.npcs || []).filter(x => x !== r.id); m.cres = (m.cres || []).filter(x => x !== r.id); await save(m, true); }
        if (r.img && /^\/_blob\//.test(r.img) && !list(r.k).some(x => x.id !== r.id && x.img === r.img)) delAsset(r.img.slice(7));
        await remove(r); App.render(); App.toast('Excluído.'); }, 'Excluir'); },
    'hp-dmg': (el) => hpChange(el.dataset.k, el.dataset.id, -1),
    'hp-heal': (el) => hpChange(el.dataset.k, el.dataset.id, 1),
    'atk-roll': (el) => {
      let a, name;
      if (el.dataset.ck) { const cb = curCombat(); const p = cb && cb.list.find(x => x.key === el.dataset.ck); if (!p) return; const r = byId(p.ref); const e = r ? (p.kind === 'cre' ? eff(r) : r) : p; a = (e.attacks || [])[Number(el.dataset.i)]; name = p.name; }
      else { const r = byId(el.dataset.id); if (!r) return; const e = el.dataset.k === 'cre' ? eff(r) : r; a = (e.attacks || [])[Number(el.dataset.i)]; name = e.name; }
      if (!a) return;
      if (el.dataset.w === 't') { const t = parseTest(a.test); App.rollTest({ label: `${name}: ${a.name || 'ataque'}`, kind: 'ataque', dice: t.dice, bonus: t.bonus, charName: name, ctx: rollCtx(), hidden: true }); }
      else App.rollExpr({ label: `${name}: dano de ${a.name || 'ataque'}`, kind: 'dano', expr: dmgExpr(a.dmg), charName: name, ctx: rollCtx(), hidden: true });
    },
  });

  // ================= COMBATE =================
  const curCombat = () => { const id = cv.camp && cv.camp.combatId; const b = id && byId(id); return b && b.state !== 'ended' ? b : null; };
  function project(b) {
    const vis = b.list.filter(x => !x.hidden); const cur = b.list[b.turn];
    return { active: b.state === 'active' || b.state === 'paused', paused: b.state === 'paused', id: b.id, name: b.name, round: b.round || 1, turn: cur ? vis.indexOf(cur) : -1,
      list: vis.map(x => { const o = { key: x.key, kind: x.kind === 'pc' ? 'pc' : 'npc', name: x.kind !== 'pc' && x.maskName ? (x.alias || 'Criatura desconhecida') : x.name, init: x.init == null ? null : x.init, conds: (x.conds || []).map(condName), showPv: !!x.showPv };
        if (x.kind === 'pc') { o.uid = x.uid; o.cid = x.cid || ''; } else if (x.showPv) { o.pv = x.pv; o.pvMax = x.pvMax; if (x.def != null) o.def = x.def; } return o; }) };
  }
  async function pushProjection(b) { await X().saveCamp(c => { c.combatId = b.id; c.combat = project(b); }); }
  async function endProjection() { await X().saveCamp(c => { c.combat = { active: false, round: 1, turn: 0, list: [] }; c.combatId = null; }); }
  let cbT = null;
  function saveCombat(b, fast) {
    if (fast) { sh.ents.set(b.id, b); App.render(); clearTimeout(cbT); cbT = setTimeout(() => saveCombat(b), 350); return; }
    clearTimeout(cbT); save(b, true); if (cv.camp.combatId === b.id && b.state !== 'prep') pushProjection(b); else App.render();
  }
  function mkPart(kind, src, n) {
    const key = R.uid();
    if (kind === 'pc') { const ch = cv.sheets.get(src.uid); const m = cv.roster.find(r => r.uid === src.uid); return { key, kind, uid: src.uid, cid: src.cid, name: ch ? ch.ident.name : X().playerName(src.uid), init: m && m.init != null ? m.init : null }; }
    const e = kind === 'cre' ? eff(src) : src; const max = kind === 'cre' ? e.pvMax : src.pvMax;
    return { key, kind, ref: src.id, n: n || 0, name: e.name + (n ? ' ' + n : ''), pv: src.pv != null ? Math.min(src.pv, max) : max, pvMax: max, def: e.def, conds: (src.conds || []).slice(), init: null, hidden: false, showPv: false };
  }
  function combatSetup(b) {
    const isNew = !b; const m = byId(sh.mis) || (b && byId(b.mis));
    const pcs = cv.roster.filter(r => r.cid && cv.sheets.get(r.uid) && !(cv.camp.banned || []).includes(r.uid));
    const misRefs = (k) => new Set((m && m[k === 'npc' ? 'npcs' : 'cres']) || []);
    const opts = (k) => { const mr = misRefs(k); return list(k).sort((a, b2) => (mr.has(b2.id) - mr.has(a.id)) || (eff(a).name || '').localeCompare(eff(b2).name || '')); };
    const inList = (kind, ref) => b ? b.list.filter(x => x.kind === kind && (kind === 'pc' ? x.uid === ref : x.ref === ref)).length : 0;
    App.modal(`<div class="mh"><h3>${isNew ? 'Criar combate' : 'Participantes — ' + esc(b.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:12px">
      ${isNew ? `<label class="f">Nome do combate<input type="text" id="cbN" value="Combate ${list('cbt').filter(x => x.mis === (m && m.id)).length + 1}"></label>` : ''}
      <div class="sec"><span class="label">Agentes</span><div class="col">${pcs.map(r => `<label class="chk"><input type="checkbox" data-pc="${esc(r.uid)}" ${isNew || inList('pc', r.uid) ? 'checked' : ''} ${!isNew && inList('pc', r.uid) ? 'disabled' : ''}> ${esc(cv.sheets.get(r.uid).ident.name)} <span class="tiny muted">${esc(X().playerName(r.uid))}</span></label>`).join('') || '<span class="tiny muted">Nenhum agente com ficha escolhida.</span>'}</div></div>
      ${['npc', 'cre'].map(k => `<div class="sec"><span class="label">${k === 'npc' ? 'NPCs' : 'Criaturas'} <span class="tiny muted">(quantidade; os da missão aparecem primeiro)</span></span><div class="col">${opts(k).map(r => { const e = k === 'cre' ? eff(r) : r; const mr = misRefs(k).has(r.id); return `<div class="qrow"><input type="number" min="0" max="30" value="${isNew && mr ? 1 : 0}" data-q="${k}" data-id="${r.id}" aria-label="Quantidade de ${esc(e.name)}"><span class="grow">${esc(e.name)}${k === 'cre' ? ` <span class="tiny muted">VD ${esc(e.vd || '—')}</span>` : ''}${mr ? ' <span class="tag-s hl">nesta missão</span>' : ''}${inList(k, r.id) ? ` <span class="tiny muted">(${inList(k, r.id)} no combate)</span>` : ''}</span></div>`; }).join('') || '<span class="tiny muted">Biblioteca vazia.</span>'}</div></div>`).join('')}
      </div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button>${isNew ? '<button class="btn" id="cbPrep">Salvar preparação</button>' : ''}<button class="btn primary" id="cbGo">${isNew ? 'Iniciar combate' : 'Adicionar'}</button></div></div>`, md => {
      const go = async (start) => {
        const tgt = b || newEnt('cbt', { mis: m ? m.id : '', name: md.querySelector('#cbN').value.trim() || 'Combate', state: 'prep', round: 1, turn: 0, list: [] });
        md.querySelectorAll('[data-pc]:checked:not(:disabled)').forEach(i => { const r = cv.roster.find(x => x.uid === i.dataset.pc); tgt.list.push(mkPart('pc', r)); });
        md.querySelectorAll('[data-q]').forEach(i => { const q = Math.max(0, Math.min(30, Number(i.value) || 0)); const r = byId(i.dataset.id); if (!r || !q) return; const k = i.dataset.q; const have = tgt.list.filter(x => x.ref === r.id).length; for (let j = 1; j <= q; j++) tgt.list.push(mkPart(k, r, (q + have) > 1 ? have + j : 0)); });
        App.closeModal();
        if (start) await startCombat(tgt); else saveCombat(tgt);
        App.toast(isNew ? (start ? 'Combate iniciado.' : 'Combate salvo em preparação.') : 'Participantes adicionados.');
      };
      md.querySelector('#cbGo').addEventListener('click', () => go(isNew));
      const p = md.querySelector('#cbPrep'); if (p) p.addEventListener('click', () => go(false));
    }, true);
  }
  async function startCombat(b) {
    const cur = curCombat();
    if (cur && cur.id !== b.id && cur.state === 'active') { cur.state = 'paused'; save(cur, true); App.toast(`"${cur.name}" foi pausado.`); }
    if (b.state === 'prep' || b.state === 'ended') { b.startedAt = b.startedAt || Date.now(); b.state = 'active'; b.round = b.round || 1; b.turn = Math.min(b.turn || 0, Math.max(0, b.list.length - 1)); }
    sh.fipMin = false; save(b, true); await pushProjection(b);
  }
  function move(b, dir) {
    const n = b.list.length; if (!n) return;
    if (dir > 0) { b.turn++; if (b.turn >= n) { b.turn = 0; b.round = (b.round || 1) + 1; } }
    else { b.turn--; if (b.turn < 0) { if ((b.round || 1) > 1) { b.turn = n - 1; b.round--; } else b.turn = 0; } }
    saveCombat(b);
  }
  function reorder(b, fromKey, toKey) {
    const l = b.list; const fresh = notStarted(b); const curKey = l[b.turn] && l[b.turn].key;
    const fi = l.findIndex(x => x.key === fromKey), ti = l.findIndex(x => x.key === toKey); if (fi < 0 || ti < 0 || fi === ti) return;
    const [it] = l.splice(fi, 1); const t2 = l.findIndex(x => x.key === toKey);
    l.splice(fi < ti ? t2 + 1 : t2, 0, it); // descendo: entra depois do alvo; subindo: antes
    b.turn = fresh ? 0 : Math.max(0, l.findIndex(x => x.key === curKey)); saveCombat(b);
  }
  App._reorderCombat = (from, to) => { const b = curCombat(); if (b) reorder(b, from, to); };
  function pcRes(x) { const ch = cv.sheets.get(x.uid); if (!ch) return null; const d = App.compute(ch); return d; }
  function combatFloat(c) {
    const b = curCombat(); if (!b || b.state === 'prep') return '';
    if (sh.fipMin) return `<button class="fip-min" data-act="fip-tog" aria-label="Abrir painel de iniciativa">⚔ Rodada ${b.round} · ${esc((b.list[b.turn] || {}).name || '—')}</button>`;
    const li = b.list.map((x, i) => { let res = '';
      if (x.kind === 'pc') { const d = pcRes(x); if (d) res = `<span class="fres"><b class="pv">PV ${d.pv.cur}/${d.pv.max}</b>${d.semSan ? ` <b>PD ${d.pd.cur}</b>` : ` <b class="pe">PE ${d.pe.cur}</b> <b class="sn">SAN ${d.san.cur}</b>`}</span>${d.cond.ids.length ? `<span class="fcond">${d.cond.ids.map(condName).map(esc).join(', ')}</span>` : ''}`; }
      else res = `${lifeBar(x.pv, x.pvMax)}${(x.conds || []).length ? `<span class="fcond">${x.conds.map(condName).map(esc).join(', ')}</span>` : ''}`;
      return `<li data-key="${x.key}" class="${i === b.turn ? 'turn' : ''} k-${x.kind} ${x.hidden ? 'hid' : ''}"><span class="grip" aria-label="Arrastar para reordenar" title="Arrastar">⋮⋮</span><button class="fini num" data-act="fp-init" data-key="${x.key}" title="Iniciativa">${x.init == null ? '—' : esc(x.init)}</button>
        <button class="fnm" data-act="fp-open" data-key="${x.key}"><b>${esc(x.name)}</b>${x.hidden ? ' <i class="tiny">oculto</i>' : ''}${x.maskName ? ` <i class="tiny" title="Jogadores veem: ${esc(x.alias || 'Criatura desconhecida')}">nome oculto</i>` : ''}${res}</button></li>`; }).join('');
    const tab = sh.fipTab || 'ordem'; const step = sh.hpStep || 1;
    let body = `<ol class="fip-l">${li || '<li class="tiny muted" style="padding:8px">Sem participantes.</li>'}</ol>`;
    if (tab === 'vida') {
      const foes = b.list.filter(x => x.kind !== 'pc');
      body = `<div class="hp-step"><span class="tiny muted">Passo</span>${[1, 5, 10].map(n => `<button class="chip ${step === n ? 'on' : ''}" data-act="hp-step" data-v="${n}">${n}</button>`).join('')}<input type="number" min="1" max="999" value="${[1, 5, 10].includes(step) ? '' : step}" placeholder="outro" data-inq="hpstep" aria-label="Outro passo" style="width:64px"></div>
        <div class="hp-l">${foes.map(x => `<div class="hp-r ${x.pv <= 0 ? 'down' : ''}"><div class="hp-n"><b>${esc(x.name)}</b>${x.maskName ? `<span class="tiny muted"> · jogadores veem “${esc(x.alias || 'Criatura desconhecida')}”</span>` : ''}${x.pv <= 0 ? '<span class="tag-s warn">0 PV</span>' : ''}</div>
          <div class="hp-c"><button class="hpb" data-act="hp-q" data-key="${x.key}" data-v="-1" aria-label="Retirar ${step} PV de ${esc(x.name)}">−</button>${lifeBar(x.pv, x.pvMax)}<button class="hpb" data-act="hp-q" data-key="${x.key}" data-v="1" aria-label="Adicionar ${step} PV a ${esc(x.name)}">+</button></div></div>`).join('') || '<p class="tiny muted" style="padding:8px">Nenhum NPC ou criatura neste combate.</p>'}</div>`;
    } else if (tab === 'rol') {
      const since = b.startedAt || b.createdAt || 0;
      const ev = X().allEvents().filter(e => e.type === 'roll' && !e.hiddenMark && (e.ts || 0) >= since).slice(0, 60);
      body = `<ol class="fip-r">${ev.map(e => { const sm = App.rollSummary(e); const pl = e._uid === cv.gm ? 'Mestre' : X().playerName(e._uid);
        return `<li class="${e.crit ? 'crit' : ''}"><div class="fr-h"><b>${esc(pl)}</b>${e.charName && e.charName !== pl ? ` · ${esc(e.charName)}` : ''}<span>${fmtDT(e.ts, null, { day: undefined, month: undefined, year: undefined, second: '2-digit' })}</span></div>
          <div class="fr-b"><span class="grow">${esc(e.label || 'Rolagem')}${e.hidden ? ' <i class="tiny">oculta</i>' : ''}${e.sealedFull ? ' <i class="tiny">só mestre</i>' : ''}</span><span class="tiny muted">${sm.bonus ? '+' + sm.bonus : ''}${sm.pen ? ' −' + sm.pen : ''}</span><b class="num">${esc(e.total)}</b></div></li>`; }).join('') || '<li class="tiny muted" style="padding:8px">Nenhuma rolagem desde o início do combate.</li>'}</ol>`;
    }
    return `<aside class="fip ${b.state === 'paused' ? 'paused' : ''}" aria-label="Painel de combate do mestre"><div class="fip-h"><b>${esc(b.name)}</b><span class="chip on">Rodada ${b.round}</span>${b.state === 'paused' ? '<span class="chip">pausado</span>' : ''}<button class="ibtn sm" data-act="fip-tog" aria-label="Minimizar">–</button></div>
      <div class="fip-t">${[['ordem', 'Iniciativa'], ['vida', 'Vida'], ['rol', 'Histórico de Rolagens']].map(([k, v]) => `<button class="${tab === k ? 'on' : ''}" data-act="fip-tab" data-t="${k}">${v}</button>`).join('')}</div>
      ${body}
      <div class="fip-f"><button class="btn sm" data-act="fp-prev" aria-label="Turno anterior">◀</button><button class="btn sm primary" data-act="fp-next">Próximo ▶</button><button class="btn sm ghost" data-act="fp-more" title="Mais ações">⋯</button></div></aside>`;
  }
  function partModal(key) {
    const b = curCombat(); if (!b) return; const x = b.list.find(p => p.key === key); if (!x) return;
    if (x.kind === 'pc') { App.modal(`<div class="mh"><h3>${esc(x.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">${(() => { const d = pcRes(x); return d ? `<div class="sgrid">${statRow('PV', d.pv.cur + '/' + d.pv.max)}${d.semSan ? statRow('PD', d.pd.cur + '/' + d.pd.max) : statRow('PE', d.pe.cur + '/' + d.pe.max) + statRow('SAN', d.san.cur + '/' + d.san.max)}${statRow('Defesa', d.defesa)}${statRow('Condições', d.cond.ids.map(condName).join(', ') || '—')}</div>` : '<p class="muted">Ficha indisponível.</p>'; })()}
      <div class="ft" style="flex-wrap:wrap"><button class="btn" data-act="fp-sheet" data-u="${esc(x.uid)}">Abrir ficha</button><button class="btn" data-act="gm-hit" data-u="${esc(x.uid)}">PV/PE/SAN…</button><button class="btn danger" data-act="fp-rm" data-key="${key}">Remover do combate</button></div></div>`, null, true); return; }
    const r = byId(x.ref); const e = r ? (x.kind === 'cre' ? eff(r) : r) : {};
    App.modal(`<div class="mh"><h3>${esc(x.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb">
      ${lifeBar(x.pv, x.pvMax)}<div class="row" style="gap:6px;margin:8px 0"><input type="number" id="fpV" placeholder="Valor" style="width:90px"><button class="btn sm danger" id="fpD">Dano</button><button class="btn sm" id="fpH">Cura</button><button class="btn sm ghost" id="fpS">Definir PV</button></div>
      <div class="f"><span>Condições (neste combate)</span>${condPick(x.conds)}</div>
      <div class="row" style="gap:12px;margin-top:8px"><label class="chk"><input type="checkbox" id="fpHid" ${x.hidden ? 'checked' : ''}> Oculto dos jogadores</label><label class="chk"><input type="checkbox" id="fpMask" ${x.maskName ? 'checked' : ''}> Ocultar o nome</label><input type="text" id="fpAlias" value="${esc(x.alias || 'Criatura desconhecida')}" aria-label="Nome que os jogadores veem" style="width:200px"><label class="chk"><input type="checkbox" id="fpShow" ${x.showPv ? 'checked' : ''}> PV visíveis aos jogadores</label></div>
      ${(e.attacks || []).length ? `<div class="sec"><span class="label">Ataques</span>${atkHTML(e.attacks, x.kind, x.ref, key)}</div>` : ''}
      <p class="tiny muted">As mudanças valem só para este combate. O registro base ${r ? 'só muda se você clicar em “Salvar no registro”' : 'foi excluído da biblioteca'}.</p>
      <div class="ft" style="flex-wrap:wrap">${r ? `<button class="btn ghost" data-act="${x.kind}-open" data-id="${r.id}">Abrir registro</button><button class="btn ghost" id="fpBase">Salvar no registro</button>` : ''}<button class="btn danger" data-act="fp-rm" data-key="${key}">Remover</button><button class="btn primary" id="fpOk">Aplicar</button></div></div>`, md => {
      const conds = bindCond(md); const val = () => Math.abs(Number(md.querySelector('#fpV').value) || 0);
      const apply = (close) => { x.conds = conds(); x.hidden = md.querySelector('#fpHid').checked; x.maskName = md.querySelector('#fpMask').checked; x.alias = md.querySelector('#fpAlias').value.trim() || 'Criatura desconhecida'; x.showPv = md.querySelector('#fpShow').checked; saveCombat(b); if (close) App.closeModal(); else partModal(key); };
      md.querySelector('#fpD').addEventListener('click', () => { x.pv = Math.max(0, (x.pv || 0) - val()); apply(false); });
      md.querySelector('#fpH').addEventListener('click', () => { x.pv = Math.min(x.pvMax || 0, (x.pv || 0) + val()); apply(false); });
      md.querySelector('#fpS').addEventListener('click', () => { x.pv = Math.max(0, Math.min(x.pvMax || 0, Number(md.querySelector('#fpV').value) || 0)); apply(false); });
      md.querySelector('#fpOk').addEventListener('click', () => apply(true));
      const bs = md.querySelector('#fpBase'); if (bs) bs.addEventListener('click', () => { apply(false); r.pv = x.pv; r.conds = (x.conds || []).slice(); save(r, true); App.toast('PV e condições salvos no registro.'); });
    }, true);
  }
  function moreModal() {
    const b = curCombat(); if (!b) return;
    App.modal(`<div class="mh"><h3>${esc(b.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="col" style="gap:8px">
      <button class="btn" data-act="fp-pause">${b.state === 'paused' ? 'Retomar combate' : 'Pausar combate'}</button>
      <button class="btn" data-act="fp-add">Adicionar participantes</button>
      <button class="btn" data-act="fp-rollall">Rolar iniciativa de NPCs e criaturas (oculta)</button>
      <button class="btn" data-act="fp-pull">Puxar iniciativas roladas pelos jogadores</button>
      <button class="btn" data-act="fp-sort">Ordenar por iniciativa</button>
      <button class="btn" data-act="fp-round">Definir rodada</button>
      ${Store.S.backend === 'firebase' ? `<button class="btn" data-act="hide-res">${(cv.camp.settings || {}).hideResults ? 'Mostrar resultados dos jogadores' : 'Ocultar resultados dos jogadores'}</button>` : ''}
      <button class="btn danger" data-act="fp-end">Encerrar combate</button></div></div>`, null, true);
  }
  function rollInitFor(x) {
    const r = byId(x.ref); const e = r ? (x.kind === 'cre' ? eff(r) : r) : {};
    const t = x.kind === 'cre' ? parseTest(e.init) : { dice: e.initDice || 1, bonus: e.initBonus || 0 };
    if (!t) { App.toast(`${x.name}: iniciativa sem valor numérico (${e.init || 'vazia'}). Defina manualmente.`); return null; }
    return App.rollTest({ label: `Iniciativa: ${x.name}`, kind: 'iniciativa', dice: t.dice, bonus: t.bonus, charName: x.name, ctx: rollCtx(), hidden: true }).total;
  }
  const notStarted = (b) => (b.round || 1) === 1 && !b.turn; // antes do primeiro turno, a vez é sempre de quem está no topo
  const sortInit = (b) => { const fresh = notStarted(b); const curKey = b.list[b.turn] && b.list[b.turn].key; b.list.sort((p, q) => (q.init == null ? -999 : q.init) - (p.init == null ? -999 : p.init)); b.turn = fresh ? 0 : Math.max(0, b.list.findIndex(x => x.key === curKey)); };
  Object.assign(App.actions, {
    'cbt-new': () => combatSetup(null),
    'cbt-edit': (el) => { const b = byId(el.dataset.id); if (b) combatSetup(b); },
    'cbt-show': async (el) => { const b = byId(el.dataset.id); if (b) { await startCombat(b); } },
    'cbt-reopen': async (el) => { const b = byId(el.dataset.id); if (b) { b.state = 'paused'; await startCombat(b); App.toast('Combate reaberto (pausado).'); } },
    'cbt-del': (el) => { const b = byId(el.dataset.id); if (!b) return; App.confirm(`Excluir o combate "${b.name}"?`, async () => { if (cv.camp.combatId === b.id) await endProjection(); await remove(b); App.render(); }, 'Excluir'); },
    'fip-tog': () => { sh.fipMin = !sh.fipMin; App.render(); },
    'hide-res': () => { App.closeModal(); X().saveCamp(c => { c.settings = Object.assign({}, c.settings); c.settings.hideResults = !c.settings.hideResults; if (c.settings.blindSelf == null) c.settings.blindSelf = true; }); App.toast((cv.camp.settings || {}).hideResults ? 'Resultados dos jogadores visíveis de novo.' : 'Resultados dos jogadores agora só para o mestre.'); },
    'blind-self': () => X().saveCamp(c => { c.settings = Object.assign({}, c.settings); c.settings.blindSelf = c.settings.blindSelf === false; }),
    'fip-tab': (el) => { sh.fipTab = el.dataset.t; App.render(); },
    'hp-step': (el) => { sh.hpStep = Number(el.dataset.v) || 1; App.render(); },
    'hp-q': (el) => { const b = curCombat(); const x = b && b.list.find(p => p.key === el.dataset.key); if (!x) return; const st = sh.hpStep || 1;
      x.pv = Math.max(0, Math.min(Number(x.pvMax) || 0, (Number(x.pv) || 0) + Number(el.dataset.v) * st)); saveCombat(b, true); },
    'fp-mask': (el) => { const b = curCombat(); const x = b && b.list.find(p => p.key === el.dataset.key); if (!x) return; x.maskName = !x.maskName; x.alias = x.alias || 'Criatura desconhecida'; saveCombat(b); },
    'fp-next': () => { const b = curCombat(); if (b) move(b, 1); },
    'fp-prev': () => { const b = curCombat(); if (b) move(b, -1); },
    'fp-more': () => moreModal(),
    'fp-open': (el) => partModal(el.dataset.key),
    'fp-sheet': (el) => { App.closeModal(); cv.selUid = el.dataset.u; sh.fichaOpen = true; cv.stab = 'fichas'; App.render(); },
    'fp-init': (el) => { const b = curCombat(); const x = b && b.list.find(p => p.key === el.dataset.key); if (!x) return;
      App.ask(`Iniciativa: ${x.name}`, [{ id: 'v', label: 'Valor (deixe vazio para rolar' + (x.kind === 'pc' ? ' — agentes: o jogador rola na ficha' : '') + ')', type: 'text', value: x.init == null ? '' : x.init }], v => {
        if (String(v.v).trim() === '') { if (x.kind === 'pc') { const m = cv.roster.find(r => r.uid === x.uid); x.init = m && m.init != null ? m.init : null; } else x.init = rollInitFor(x); } else x.init = Number(v.v);
        saveCombat(b); }, 'OK'); },
    'fp-rm': (el) => { const b = curCombat(); if (!b) return; const i = b.list.findIndex(p => p.key === el.dataset.key); if (i < 0) return; App.confirm(`Remover ${b.list[i].name} do combate?`, () => { b.list.splice(i, 1); if (b.turn > i || b.turn >= b.list.length) b.turn = Math.max(0, b.turn - 1); saveCombat(b); }, 'Remover'); },
    'fp-pause': () => { const b = curCombat(); if (!b) return; b.state = b.state === 'paused' ? 'active' : 'paused'; App.closeModal(); saveCombat(b); },
    'fp-add': () => { const b = curCombat(); if (b) combatSetup(b); },
    'fp-rollall': () => { const b = curCombat(); if (!b) return; b.list.filter(x => x.kind !== 'pc').forEach(x => { const t = rollInitFor(x); if (t != null) x.init = t; }); App.closeModal(); saveCombat(b); },
    'fp-pull': () => { const b = curCombat(); if (!b) return; let n = 0; const ev = X().allEvents(); b.list.filter(x => x.kind === 'pc').forEach(x => { const m = cv.roster.find(r => r.uid === x.uid); const sl = ev.find(e => e.sealedFull && e._uid === x.uid && e.kind === 'iniciativa'); if (sl && (!m || m.init == null || (m.ts || 0) < sl.ts)) { x.init = sl.total; n++; } else if (m && m.init != null) { x.init = m.init; n++; } }); App.closeModal(); saveCombat(b); App.toast(n + ' iniciativa(s) puxada(s).'); },
    'fp-sort': () => { const b = curCombat(); if (!b) return; sortInit(b); App.closeModal(); saveCombat(b); },
    'fp-round': () => { const b = curCombat(); if (!b) return; App.ask('Rodada atual', [{ id: 'v', label: 'Rodada', type: 'number', value: b.round }], v => { b.round = Math.max(1, Number(v.v) || 1); saveCombat(b); }); },
    'fp-end': () => { const b = curCombat(); if (!b) return;
      App.modal(`<h3>Encerrar combate</h3><p class="small">O painel de iniciativa some para todos. O combate fica guardado na missão e pode ser reaberto.</p><label class="chk"><input type="checkbox" id="feSave"> Salvar PV e condições atuais de NPCs e criaturas nos registros base</label>
        <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn danger" id="feOk">Encerrar</button></div>`, md => md.querySelector('#feOk').addEventListener('click', async () => {
          if (md.querySelector('#feSave').checked) for (const x of b.list) { const r = x.ref && byId(x.ref); if (r && x.n <= 1) { r.pv = x.pv; r.conds = (x.conds || []).slice(); save(r, true); } }
          b.state = 'ended'; App.closeModal(); save(b, true); await endProjection(); App.toast('Combate encerrado.'); })); },
  });
  // arrastar para reordenar (mouse e toque)
  let drag = null;
  document.addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('.fip .grip'); if (!g) return; const li = g.closest('li'); drag = { key: li.dataset.key, li, target: null }; li.classList.add('drag'); e.preventDefault(); });
  document.addEventListener('pointermove', e => { if (!drag) return; const over = document.elementFromPoint(e.clientX, e.clientY); const li = over && over.closest && over.closest('.fip li[data-key]'); document.querySelectorAll('.fip li.over').forEach(x => x.classList.remove('over')); if (li && li !== drag.li) { li.classList.add('over'); drag.target = li.dataset.key; } else drag.target = null; });
  document.addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; document.querySelectorAll('.fip li.drag,.fip li.over').forEach(x => x.classList.remove('drag', 'over')); if (d.target && d.target !== d.key) App._reorderCombat(d.key, d.target); });

  // ---------- painel flutuante dos jogadores (somente leitura, sincronizado) ----------
  const cview0 = App.campView;
  App.campView = function () {
    const html0 = cview0.apply(this, arguments); const c = cv.camp; if (App.route !== 'camp') return html0; const html = html0 + rollFeed();
    if (!c || !c.combat || !c.combat.active || cv.tab === 'mesa') return html; // na aba Mesa o painel de combate já aparece na página
    const cb = c.combat; const myUid = Store.S.uid;
    const li = (cb.list || []).map((x, i) => { let res = '';
      if (x.kind === 'pc') { const ch = x.uid === myUid ? App.chars.get(x.cid) : cv.sheets.get(x.uid); if (ch) { const d = App.compute(ch); res = `<span class="fres"><b class="pv">PV ${d.pv.cur}/${d.pv.max}</b></span>`; } }
      else if (x.showPv && x.pvMax) res = lifeBar(x.pv, x.pvMax);
      return `<li class="${i === cb.turn ? 'turn' : ''} k-${x.kind} ${x.uid === myUid ? 'me' : ''}"><span class="fini num">${x.init == null ? '—' : esc(x.init)}</span><span class="fnm"><b>${esc(x.name)}</b>${res}${(x.conds || []).length ? `<span class="fcond">${x.conds.map(esc).join(', ')}</span>` : ''}</span></li>`; }).join('');
    if (sh.fipMin) return html + `<button class="fip-min" data-act="fip-tog">⚔ Rodada ${cb.round}${cb.list[cb.turn] ? ' · ' + esc(cb.list[cb.turn].name) : ''}</button>`;
    return html + `<aside class="fip ro ${cb.paused ? 'paused' : ''}" aria-label="Ordem de iniciativa"><div class="fip-h"><b>${esc(cb.name || 'Combate')}</b><span class="chip on">Rodada ${cb.round}</span>${cb.paused ? '<span class="chip">pausado</span>' : ''}<button class="ibtn sm" data-act="fip-tog" aria-label="Minimizar">–</button></div><ol class="fip-l">${li}</ol>
      <div class="fip-f"><button class="btn sm" data-act="my-init">Rolar minha iniciativa</button></div></aside>`;
  };

  // ---------- Feed de rolagens da campanha (lateral, para todos, em tempo real) ----------
  function rollFeed() {
    if (!cv.camp || !X()) return '';
    const ev = X().allEvents().filter(e => e.type === 'roll').sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 40);
    const fresh = ev.filter(e => Date.now() - (e.ts || 0) < 15000).length;
    if (!sh.feedOpen) return `<button class="feed-tab" data-act="feed-tog" aria-label="Abrir rolagens da campanha">Rolagens${fresh ? ` <b>${fresh}</b>` : ''}</button>`;
    const who = (e) => e.charName || (e._uid === cv.gm ? 'Mestre' : X().playerName(e._uid));
    const item = (e) => {
      if (e.hiddenMark) return `<li class="fd hid"><div class="fd-h"><b>${esc(who(e) || 'Mestre')}</b><span>${fmtDT(e.ts, null, { day: undefined, month: undefined, year: undefined })}</span></div><div class="tiny muted">Rolagem oculta do mestre</div></li>`;
      const dis = e.mode === 'test' && e.chosen === 1;
      const dice = e.mode === 'test' ? (e.rolls || []).map(v => `<i class="${v === e.chosen ? 'u' : ''}">${v}</i>`).join('') : (e.groups || []).map(g => (g.rolls || []).map(v => `<i>${v}</i>`).join('')).join('');
      const f = e.mode === 'test' ? `${(e.rolls || []).length}d20 ${e.worst ? '(pior)' : '(maior)'}${e.bonus ? ' ' + App.sg(e.bonus) : ''}` : (e.expr || '');
      return `<li class="fd ${e.crit ? 'crit' : ''} ${dis ? 'dis' : ''} ${Date.now() - (e.ts || 0) < 6000 ? 'new' : ''} ${e.hidden ? 'hid' : ''}"><div class="fd-h"><b>${esc(who(e))}</b><span>${fmtDT(e.ts, null, { day: undefined, month: undefined, year: undefined })}</span></div>
        <div class="fd-l">${esc(e.label || 'Rolagem')}${e.hidden ? ' <span class="chip">oculta</span>' : ''}</div><div class="fd-r"><span class="fd-f num">${esc(f)}</span><span class="fd-d">${dice}</span><span class="fd-t num">${esc(e.total)}</span></div>
        ${e.crit ? '<span class="fd-tag c">Crítico</span>' : ''}${dis ? '<span class="fd-tag d" title="1 natural no dado usado. Marcação visual: o efeito, se houver, é decidido pelo mestre.">Desastre (1 natural)</span>' : ''}</li>`;
    };
    return `<aside class="feed ${App.trayOpen ? 'withtray' : ''}" aria-label="Rolagens da campanha"><div class="feed-h"><b>Rolagens da campanha</b><span class="tiny muted">ao vivo</span><button class="ibtn sm" data-act="feed-tog" aria-label="Fechar">${IC.x}</button></div><ol>${ev.map(item).join('') || '<li class="tiny muted" style="padding:12px">Nenhuma rolagem ainda.</li>'}</ol></aside>`;
  }
  App.rollFeed = rollFeed;
  // ---------- documentos de missão compartilhados → aba Documentos da ficha do jogador ----------
  const campShared = App.campShared = new Map(); // campId → {sub, rows}
  App.sharedCampDocs = function (ch) {
    const joins = App.camps.joins.map(r => r.data).filter(j => j && j.cid === ch.id);
    const out = [];
    for (const j of joins) {
      if (!campShared.has(j.campId)) { const e = { rows: [], loaded: false }; campShared.set(j.campId, e); e.sub = Store.watchCol(`gm/${j.gm}/camps/${j.campId}/docs`, rows => { e.rows = rows.map(r => r.data).filter(Boolean); e.loaded = true; if (App.route === 'sheet' || App.route === 'camp') { const a = document.activeElement; if (!a || !['TEXTAREA', 'INPUT'].includes(a.tagName)) App.render(); } }); }
      const e = campShared.get(j.campId); out.push({ campId: j.campId, name: (X().campDocs.get(j.campId) || {}).name || 'Campanha', rows: e.rows.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)), loaded: e.loaded });
    }
    return out;
  };
  App.sharedDocsHTML = function (ch) {
    const groups = App.sharedCampDocs(ch).filter(g => g.rows.length || !g.loaded); if (!groups.length) return '';
    return groups.map(g => `<div class="sec"><span class="label">Entregue pelo mestre · ${esc(g.name)}</span><div class="doclist">${g.rows.map(d => `<div class="docrow"><button class="doc-ic" data-act="cdoc-view" data-c="${esc(g.campId)}" data-u="${esc(d.id)}" aria-label="Abrir ${esc(d.name)}">${kindOf(d.mime, d.fileName) === 'img' && safeSrc(d.url) ? `<img src="${safeSrc(d.url)}" alt="">` : `<span class="doc-ext">${esc(extOf(d))}</span>`}</button>
      <div class="doc-b"><button class="doc-n" data-act="cdoc-view" data-c="${esc(g.campId)}" data-u="${esc(d.id)}">${esc(d.name)}</button>${d.desc ? `<div class="doc-d">${esc(d.desc)}</div>` : ''}<div class="doc-m"><span class="tag-s hl">Missão: ${esc(d.misName || '—')}</span><span>${esc(d.fileName || '')}</span><span>${fmtSize(d.size)}</span></div></div>
      <span class="row doc-a"><button class="btn sm ghost" data-act="cdoc-dl" data-c="${esc(g.campId)}" data-u="${esc(d.id)}">Baixar</button></span></div>`).join('') || '<p class="tiny dim">Carregando…</p>'}</div></div>`).join('');
  };
  const cdoc = (el) => { const e = campShared.get(el.dataset.c); return e && e.rows.find(d => d.id === el.dataset.u); };
  Object.assign(App.actions, {
    'cdoc-view': (el) => { const d = cdoc(el); if (d) App.fileViewer(d, `<div class="tag-s hl" style="margin-bottom:8px">Missão: ${esc(d.misName || '—')}</div>`); },
    'cdoc-dl': (el) => { const d = cdoc(el); if (d) App.fileDownload(d); },
  });
})();
