/* Campanhas em tempo real: lista, mesa (rolagens, chat, combate, grupo), pedidos do mestre, conteúdo homebrew e administração. */
(function () {
  'use strict';
  const App = window.App, D = App.D, R = App.R, Store = App.Store, esc = App.esc, sg = App.sg;
  const campDocs = new Map(); // campId → doc (cache para nomes)
  // Link do mapa: fica no documento da campanha (definido só pelo mestre) e chega em tempo real a todos os participantes.
  const safeUrl = (u) => { try { const x = new URL(String(u || '').trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (_) { return ''; } };
  App.campMapUrl = (campId) => { const c = campDocs.get(campId) || (App.camps.gm.find(x => x.id === campId) || {}).data || (cv && cv.campId === campId ? cv.camp : null); return c ? safeUrl(c.mapUrl) : ''; };
  App.campName = (campId) => { const c = campDocs.get(campId) || (App.camps.gm.find(x => x.id === campId) || {}).data; return c && c.name; };

  // ---------- Lista de campanhas ----------
  App.campsView = function () {
    const gm = App.camps.gm.map(r => r.data).filter(Boolean);
    const joins = App.camps.joins.map(r => r.data).filter(Boolean);
    const chars = [...App.chars.values()];
    const charOpts = chars.map(c => `<option value="${esc(c.id)}">${esc(c.ident.name || 'Sem nome')}</option>`).join('');
    const ro = Store.S.canWrite === false;
    return `<div class="ph"><div><span class="label">MISSÕES</span><h1>Campanhas</h1></div></div>
      ${Store.S.mode === 'local' ? `<div class="note warn" style="margin:12px 0">Modo local: campanhas funcionam apenas neste navegador, sem outros jogadores. Abra a plataforma conectado à sua conta para jogar em grupo.</div>` : ''}
      <div class="grid g2" style="margin-top:16px"><section class="panel"><h3>Criar campanha (mestre)</h3><div class="col" style="margin-top:10px"><label class="f">Nome<input type="text" id="cNome" placeholder="ex.: O Segredo na Floresta"></label><label class="f">Descrição<textarea id="cDesc" style="min-height:70px"></textarea></label><button class="btn primary" data-act="camp-create" ${ro ? 'disabled' : ''}>Criar campanha</button></div></section>
      <section class="panel"><h3>Entrar com código de convite</h3><div class="col" style="margin-top:10px"><label class="f">Código<input type="text" id="jCode" placeholder="ex.: K7QX2M" style="text-transform:uppercase;letter-spacing:.2em"></label>
      <label class="f">Personagem<select id="jChar"><option value="">Escolher depois / criar novo</option>${charOpts}</select></label><button class="btn primary" data-act="camp-join" ${ro ? 'disabled' : ''}>Entrar</button></div></section></div>
      <h2 style="margin:24px 0 10px">Como mestre</h2>${gm.length ? `<div class="folders">${gm.map(c => campCard(c, Store.S.uid)).join('')}</div>` : '<div class="empty">Você ainda não mestra nenhuma campanha.</div>'}
      <h2 style="margin:24px 0 10px">Como jogador</h2>${joins.length ? `<div class="folders">${joins.map(j => campCard(campDocs.get(j.campId) || { id: j.campId, name: 'Campanha', gm: j.gm }, j.gm, j)).join('')}</div>` : '<div class="empty">Você ainda não entrou em nenhuma campanha.</div>'}`;
  };
  function campCard(c, gm, j) {
    const ch = j && j.cid ? App.chars.get(j.cid) : null;
    return `<article class="folder" data-act="camp-open" data-gm="${esc(gm)}" data-id="${esc(c.id)}" tabindex="0"><div class="portrait" style="width:60px;height:76px">${App.sigil()}</div>
      <div class="meta"><span class="label">${gm === Store.S.uid ? 'MESTRE' : 'JOGADOR'}${c.code && gm === Store.S.uid ? ' · ' + esc(c.code) : ''}</span><span class="nm">${esc(c.name)}</span><span class="small muted">${esc((c.desc || '').slice(0, 90))}</span>${ch ? `<span class="tiny muted">Personagem: ${esc(ch.ident.name)}</span>` : ''}
      <div class="acts"><button class="btn sm primary" data-act="camp-open" data-gm="${esc(gm)}" data-id="${esc(c.id)}">Abrir mesa</button>${gm !== Store.S.uid ? `<button class="btn sm danger" data-act="camp-leave" data-id="${esc(c.id)}">Sair</button>` : ''}</div></div></article>`;
  }
  // pré-carrega nomes das campanhas em que entrou
  const joinWatch = new Map();
  App.afterRender = function () {
    for (const r of App.camps.joins) {
      const j = r.data; if (!j || joinWatch.has(j.campId)) continue;
      joinWatch.set(j.campId, Store.watchCampaign(j.gm, j.campId, s => { if (s.exists) { const old = campDocs.get(j.campId); campDocs.set(j.campId, s.data); if (App.route === 'camps' || ((App.route === 'sheet' || App.route === 'camp') && (!old || old.mapUrl !== s.data.mapUrl || old.name !== s.data.name))) App.render(); } }));
    }
    for (const r of App.camps.gm) if (r.data) campDocs.set(r.id, r.data);
  };

  Object.assign(App.actions, {
    'camp-create': async () => {
      const name = document.getElementById('cNome').value.trim(); if (!name) return App.toast('Dê um nome à campanha.');
      try { const c = await Store.createCampaign({ name, desc: document.getElementById('cDesc').value }); App.toast('Campanha criada. Código de convite: ' + c.code, 6000); App.go('shield', { gm: Store.S.uid, campId: c.id }); }
      catch (e) { App.toast('Não foi possível criar a campanha (permissão de escrita?).'); }
    },
    'camp-join': async () => {
      const code = document.getElementById('jCode').value.trim(); if (!code) return App.toast('Digite o código.');
      const cid = document.getElementById('jChar').value;
      try {
        const ref = await Store.findByCode(code); if (!ref) return App.toast('Código não encontrado.');
        if (ref.gm === Store.S.uid) return App.go('shield', { gm: ref.gm, campId: ref.campId });
        await Store.joinCampaign(ref.gm, ref.campId, cid);
        App.toast('Você entrou na campanha.'); App.go('camp', { gm: ref.gm, campId: ref.campId });
      } catch (e) { App.toast('Falha ao entrar: ' + (e.code || e.message || e)); }
    },
    'camp-open': (el, e) => { e.stopPropagation(); App.go(el.dataset.gm === Store.S.uid ? 'shield' : 'camp', { gm: el.dataset.gm, campId: el.dataset.id }); },
    'camp-leave': (el, e) => { e.stopPropagation(); App.confirm('Sair desta campanha? Sua ficha continua salva.', async () => { await Store.leaveCampaign(el.dataset.id); App.toast('Você saiu da campanha.'); App.render(); }, 'Sair'); },
  });

  // ---------- Mesa ----------
  const cv = App.cv = { rf: {}, stab: 'painel', key: null, camp: null, roster: [], events: new Map(), sheets: new Map(), hidden: [], reqs: [], names: {}, peers: [], tab: 'mesa', filter: 'tudo', draft: '', subs: [] };
  function enterCamp(gm, campId) {
    const key = gm + ':' + campId; if (cv.key === key) return;
    App.leaveCamp();
    Object.assign(cv, { key, gm, campId, camp: null, roster: [], events: new Map(), sheets: new Map(), hidden: [], reqs: [], peers: [], memberSubs: new Map(), sealed: new Map() });
    App.activeCampKey = key;
    const isGM = gm === Store.S.uid;
    cv.subs.push(Store.watchCampaign(gm, campId, s => { cv.camp = s.exists ? s.data : null; if (cv.camp) campDocs.set(campId, cv.camp); rerender(); }));
    cv.subs.push(Store.watchRoster(campId, rows => { cv.roster = rows.map(r => r.data).filter(Boolean); syncMembers(); loadNames(); rerender(); }));
    if (isGM) { cv.sealed = new Map(); cv.subs.push(Store.watchSealed(campId, rows => { cv.sealed = new Map(rows.filter(r => r.data).map(r => [r.data.rid || r.id, r.data])); rerender(); }));
      cv.subs.push(Store.watchHidden(campId, rows => { cv.hidden = rows.map(r => r.data); rerender(); })); cv.subs.push(Store.watchRequests(campId, rows => { cv.reqs = rows; rerender(); })); }
    watchMember(gm); // eventos do mestre
    Store.joinPresence(campId, { uid: Store.S.uid }, peers => { cv.peers = (peers || []).map(p => p.state && p.state.uid).filter(Boolean); rerender(); });
  }
  function watchMember(uid) {
    if (cv.memberSubs.has(uid + ':ev')) return;
    cv.memberSubs.set(uid + ':ev', Store.watchEvents(uid, cv.campId, rows => { cv.events.set(uid, rows.map(r => r.data)); rerender(); }));
  }
  function syncMembers() {
    for (const m of cv.roster) {
      watchMember(m.uid);
      const k = m.uid + ':sheet:' + (m.cid || '');
      if (m.cid && !cv.memberSubs.has(k)) {
        for (const key of [...cv.memberSubs.keys()]) if (key.startsWith(m.uid + ':sheet:') && key !== k) { cv.memberSubs.get(key)(); cv.memberSubs.delete(key); }
        cv.memberSubs.set(k, Store.watchSheet(m.uid, m.cid, s => { if (s.exists && s.data && s.data.data) cv.sheets.set(m.uid, R.normalize(s.data.data)); else cv.sheets.delete(m.uid); if (App.route === 'sheet' && App.params.ext && App.params.extUid === m.uid && cv.sheets.get(m.uid)) App.params.ext = cv.sheets.get(m.uid); rerender(); }));
      }
    }
  }
  async function loadNames() { const ids = [cv.gm].concat(cv.roster.map(m => m.uid)); cv.names = Object.assign({}, await Store.names(ids)); rerender(); }
  let rr = null;
  function rerender() { if (!['camp', 'sheet', 'shield'].includes(App.route)) return; clearTimeout(rr); rr = setTimeout(() => { const a = document.activeElement; if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type === 'text')) && a.id !== 'chatIn') return; App.render(); }, 60); }
  App.leaveCamp = function () {
    cv.subs.forEach(u => { try { u(); } catch (_) {} }); cv.subs = [];
    if (cv.memberSubs) { cv.memberSubs.forEach(u => { try { u(); } catch (_) {} }); cv.memberSubs.clear(); }
    if (cv.notesSub) { try { cv.notesSub(); } catch (_) {} cv.notesSub = null; }
    cv.key = null; App.activeCampKey = null;
  };
  const playerName = (uid) => uid === Store.S.uid ? 'Você' : (cv.names[uid] || (uid === cv.gm ? 'Mestre' : 'Jogador'));
  const myRoster = () => cv.roster.find(m => m.uid === Store.S.uid);

  App.campView = function () {
    const { gm, campId } = App.params; if (gm === Store.S.uid) { App.route = 'shield'; return App.shieldView(); } enterCamp(gm, campId);
    const c = cv.camp; const isGM = gm === Store.S.uid;
    if (!c) return `<div class="empty">Carregando a mesa… (se demorar, a campanha pode ter sido excluída)</div><div class="row" style="margin-top:10px"><button class="btn" data-act="go" data-r="camps">Voltar</button></div>`;
    if (!isGM && (c.banned || []).includes(Store.S.uid)) return `<div class="note err">Você foi removido desta campanha pelo mestre.</div>`;
    const me = myRoster(); const myCid = me && me.cid; const myChar = myCid && App.chars.get(myCid);
    delete App.params.ext; delete App.params.extEdit; App.params.id = myCid; App.params.embedded = true;
    const tabs = [['mesa', 'Mesa'], ['ficha', 'Minha ficha'], ['grupo', 'Fichas do grupo']];
    if (!['mesa', 'ficha', 'grupo'].includes(cv.tab)) cv.tab = 'mesa';
    return `<div class="ph"><div><span class="label">${isGM ? 'VOCÊ É O MESTRE' : 'MESA DE ' + esc(playerName(gm).toUpperCase())}</span><h1>${esc(c.name)}</h1>${c.desc ? `<p class="muted small" style="margin-top:6px;max-width:70ch">${esc(c.desc)}</p>` : ''}</div>
      <div class="row">${isGM ? `<span class="tiny muted">Convite</span><span class="code">${esc(c.code)}</span><button class="btn sm" data-act="copy-code">Copiar</button>` : ''}${App.mapBtn ? App.mapBtn(cv.campId) : ''}<button class="btn sm ghost" data-act="go" data-r="camps">Campanhas</button></div></div>
      ${!isGM && !myChar ? `<div class="note warn" style="margin:12px 0">Escolha o personagem que vai usar nesta campanha: <select id="pickCampChar" style="width:240px;display:inline-block"><option value="">—</option>${[...App.chars.values()].map(ch => `<option value="${esc(ch.id)}" ${myCid === ch.id ? 'selected' : ''}>${esc(ch.ident.name || 'Sem nome')}</option>`).join('')}</select> ou <button class="btn sm" data-act="new-char">crie um novo</button></div>` : ''}
      <div class="tabs">${tabs.map(([k, v]) => `<button class="${cv.tab === k ? 'on' : ''}" data-act="ctab" data-t="${k}">${v}</button>`).join('')}<button data-act="apoio-open">Material de Apoio</button></div>
      ${cv.tab === 'grupo' && App.groupSheetsView ? App.groupSheetsView() : cv.tab === 'ficha' ? (myChar ? `<div class="row" style="margin-bottom:10px"><span class="small muted">Sua ficha — as rolagens vão direto para a mesa.</span><select id="pickCampChar" style="width:220px"><option value="">Trocar personagem…</option>${[...App.chars.values()].map(ch => `<option value="${esc(ch.id)}">${esc(ch.ident.name)}</option>`).join('')}</select></div>` + App.sheetView() : '<div class="empty">Nenhum personagem escolhido.</div>') : mesaView(c, false, myChar)}`;
  };

  // ---------- Sou o Mestre ----------
  App.gmView = function () {
    const gm = App.camps.gm.map(r => r.data).filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return `<div class="ph"><div><h1>Sou o Mestre</h1><p class="muted small" style="margin-top:6px">Suas campanhas. Abra uma para usar o Escudo do Mestre: fichas do grupo em tempo real, combate, NPCs, rolagens ocultas e anotações privadas.</p></div></div>
      <div class="grid g2" style="margin-top:16px"><section class="panel"><h3>Nova campanha</h3><div class="col" style="margin-top:10px"><label class="f">Nome<input type="text" id="cNome" placeholder="ex.: Reflexo do Outro Lado"></label><label class="f">Descrição<textarea id="cDesc" style="min-height:70px"></textarea></label><button class="btn primary" data-act="camp-create" ${Store.S.canWrite === false ? 'disabled' : ''}>Criar campanha</button></div></section>
      <section class="panel"><h3>Campanhas que você mestra</h3><div class="col" style="margin-top:10px">${gm.map(c => `<div class="acc"><div class="hd" data-act="camp-open" data-gm="${esc(Store.S.uid)}" data-id="${esc(c.id)}"><div><div class="tt">${esc(c.name)}</div><div class="meta"><b>Código:</b> <i>${esc(c.code)}</i> &nbsp;<b>NPCs:</b> <i>${(c.npcs || []).length}</i> &nbsp;${c.combat && c.combat.active ? '<b>Em combate</b>' : ''}</div></div><span style="margin-left:auto"><button class="btn sm primary" data-act="camp-open" data-gm="${esc(Store.S.uid)}" data-id="${esc(c.id)}">Abrir Escudo</button></span></div></div>`).join('') || '<div class="empty">Nenhuma campanha ainda.</div>'}</div></section></div>`;
  };
  App.shieldView = function () {
    const { gm, campId } = App.params; enterCamp(gm, campId);
    const c = cv.camp;
    if (!c) return `<div class="empty">Carregando o Escudo do Mestre…</div><div class="row" style="margin-top:10px"><button class="btn" data-act="go" data-r="gm">Voltar</button></div>`;
    if (gm !== Store.S.uid) return `<div class="note err">Só o mestre desta campanha acessa o Escudo.</div>`;
    const tabs = [['painel', 'Painel'], ['fichas', 'Fichas'], ['rolagens', 'Rolagens'], ['npcs', 'NPCs e criaturas'], ['notas', 'Notas privadas'], ['cfg', 'Campanha']];
    if (!tabs.some(t => t[0] === cv.stab)) cv.stab = 'painel';
    delete App.params.ext; delete App.params.extEdit; delete App.params.id;
    let body = '';
    if (cv.stab === 'painel') body = `<div class="pcards" style="margin-bottom:16px">${partyCards(c)}</div><div class="table3">${mesaLog(c, true, null)}${combatPanel(c, true, null)}${hiddenTools()}</div>`;
    else if (cv.stab === 'fichas') body = fichasTab();
    else if (cv.stab === 'rolagens') body = rollsTab();
    else if (cv.stab === 'npcs') body = npcsView(c);
    else if (cv.stab === 'notas') body = notesTab();
    else body = cfgView(c);
    return `<div class="ph"><div><span class="label">Escudo do Mestre</span><h1>${esc(c.name)}</h1></div>
      <div class="row"><span class="tiny muted">Convite</span><span class="code">${esc(c.code)}</span><button class="btn sm" data-act="copy-code">Copiar</button>${App.campMapUrl(cv.campId) ? App.mapBtn(cv.campId) : '<button class="btn sm ghost" data-act="stab" data-t="cfg" title="Cadastre o link do mapa">Definir mapa</button>'}<button class="btn sm ghost" data-act="go" data-r="gm">Campanhas</button></div></div>
      <div class="tabs" style="margin-top:12px">${tabs.map(([k, v]) => `<button class="${cv.stab === k ? 'on' : ''}" data-act="stab" data-t="${k}">${v}</button>`).join('')}<button data-act="apoio-open">Material de Apoio</button></div>${body}`;
  };
  function partyCards(c) {
    const ms = cv.roster.filter(m => !(c.banned || []).includes(m.uid));
    if (!ms.length) return '<div class="empty">Ninguém entrou ainda. Compartilhe o código de convite.</div>';
    return ms.map(m => { const ch = cv.sheets.get(m.uid); const online = cv.peers.includes(m.uid);
      if (!ch) return `<div class="pcard"><b>${esc(playerName(m.uid))}</b><div class="tiny muted">sem personagem escolhido</div></div>`;
      const d = App.compute(ch); const bar = (k, r, col) => `<div class="mb"><span>${k}</span><div><i style="width:${r.max ? Math.max(0, Math.min(100, r.cur / r.max * 100)) : 0}%;background:${col}"></i></div><span class="num">${r.cur}/${r.max}${r.temp ? ` <b class="tmpv">+${r.temp}</b>` : ''}</span></div>`;
      return `<div class="pcard" data-act="view-sheet" data-u="${esc(m.uid)}" tabindex="0"><div class="row" style="gap:10px;flex-wrap:nowrap">${App.portrait(ch)}<div class="grow"><div class="row" style="gap:6px"><span class="dot ${online ? 'ok' : ''}" title="${online ? 'online' : 'offline'}"></span><b>${esc(ch.ident.name)}</b></div><div class="tiny muted">${esc(playerName(m.uid))} · ${esc(d.cls ? d.cls.name : '')} · ${d.survivor ? 'Estágio ' + d.stage : 'NEX ' + d.nex + '%'} · <span style="color:var(--hl)">${esc(d.patente ? d.patente.name : '')}</span></div><div class="tiny muted">Defesa ${d.defesa} · Iniciativa ${sg(d.skills.iniciativa.bonus)} · ${R.ATTRS.map(a => a + ' ' + d.A[a]).join(' ')}</div></div></div>
        <div class="bars3">${bar('PV', d.pv, 'var(--vida)')}${d.semSan ? bar('PD', d.pd, 'var(--pd)') : bar('SAN', d.san, 'var(--san)') + bar('PE', d.pe, 'var(--esf)')}</div>
        ${d.cond.ids.length ? `<div class="row" style="margin-top:6px;gap:4px">${d.cond.ids.map(id => `<span class="chip on">${esc((D.conditions.find(x => x.id === id) || { name: id }).name)}</span>`).join('')}</div>` : ''}
        <div class="row" style="margin-top:8px"><button class="btn sm" data-act="gm-hit" data-u="${esc(m.uid)}">PV/PE/SAN…</button><button class="btn sm ghost" data-act="kick" data-u="${esc(m.uid)}">Remover</button></div></div>`; }).join('');
  }
  function fichasTab() {
    const ms = cv.roster.filter(m => cv.sheets.get(m.uid));
    if (!ms.length) return '<div class="empty">Nenhuma ficha vinculada ainda.</div>';
    if (!cv.selUid || !cv.sheets.get(cv.selUid)) cv.selUid = ms[0].uid;
    const ch = cv.sheets.get(cv.selUid);
    App.params.ext = ch; App.params.extUid = cv.selUid; App.params.embedded = true;
    const html = App.sheetView().replace(/<div class="note acc"[\s\S]*?<\/div>/, '');
    return `<div class="row" style="margin-bottom:12px">${ms.map(m => `<button class="btn sm ${cv.selUid === m.uid ? 'primary' : 'outline'}" data-act="sel-sheet" data-u="${esc(m.uid)}">${esc(cv.sheets.get(m.uid).ident.name)}</button>`).join('')}<span class="tiny muted">Atualiza em tempo real. Somente leitura — use “PV/PE/SAN…” no Painel para enviar alterações.</span></div>${html}`;
  }
  function rollsTab() {
    const ev = allEvents().filter(e => e.type === 'roll' && !e.hiddenMark).filter(e => (!cv.rf.who || e._uid === cv.rf.who) && (!cv.rf.kind || e.kind === cv.rf.kind));
    const kinds = [['', 'Todas'], ['pericia', 'Perícia'], ['atributo', 'Atributo'], ['resistencia', 'Resistência'], ['iniciativa', 'Iniciativa'], ['ataque', 'Ataque'], ['dano', 'Dano'], ['ritual', 'Ritual'], ['habilidade', 'Habilidade'], ['livre', 'Livre']];
    return `<div class="panel"><div class="row" style="margin-bottom:12px"><label class="f" style="width:220px">Jogador<select id="rfWho"><option value="">Todos</option><option value="${esc(cv.gm)}" ${cv.rf.who === cv.gm ? 'selected' : ''}>Mestre</option>${cv.roster.map(m => `<option value="${esc(m.uid)}" ${cv.rf.who === m.uid ? 'selected' : ''}>${esc(playerName(m.uid))}${cv.sheets.get(m.uid) ? ' — ' + esc(cv.sheets.get(m.uid).ident.name) : ''}</option>`).join('')}</select></label>
      <label class="f" style="width:200px">Tipo<select id="rfKind">${kinds.map(k => `<option value="${k[0]}" ${cv.rf.kind === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select></label></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Hora</th><th>Quem</th><th>Finalidade</th><th>Dados</th><th>Bônus aplicados</th><th class="r">Resultado</th></tr></thead><tbody>
      ${ev.map(e => `<tr><td class="tiny muted">${App.time(e.ts)}</td><td><b>${esc(e.charName || playerName(e._uid))}</b><div class="tiny muted">${esc(playerName(e._uid))}${e.hidden ? ' · oculta' : ''}</div></td><td>${esc(e.label)}${e.crit ? ' <span class="chip on">crítico</span>' : ''}</td>
        <td class="num small">${e.mode === 'test' ? (e.rolls || []).map(v => v === e.chosen ? `<b>${v}</b>` : v).join(', ') + (e.worst ? ' (pior)' : '') : (e.groups || []).map(g => esc(g.label) + ': ' + g.rolls.join(', ')).join(' · ')}</td>
        <td class="tiny">${(e.parts || []).map(p => esc(p[0]) + ' ' + sg(Number(p[1]))).join(' · ') || (e.bonus ? sg(e.bonus) : e.mod ? sg(e.mod) : '—')}</td><td class="r num" style="font-size:20px;font-weight:700">${esc(e.total)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Sem rolagens.</td></tr>'}</tbody></table></div></div>`;
  }
  function notesTab() {
    if (!cv.notesSub) cv.notesSub = Store.watchDoc(`data/users/${Store.S.uid}/gmnotes_${cv.campId}`, s => { if (!cv.notesDirty) { cv.notes = s.exists ? (s.data.text || '') : ''; if (cv.stab === 'notas' && document.activeElement && document.activeElement.id !== 'gmNotes') rerender(); } });
    return `<div class="panel"><div class="ph"><h3>Notas privadas</h3><span class="tiny muted">Visíveis apenas para você — gravadas na sua área privada do banco.</span></div><textarea id="gmNotes" style="min-height:420px" placeholder="Segredos, ganchos, estatísticas, planos para a próxima sessão…">${esc(cv.notes || '')}</textarea></div>`;
  }
  function hiddenTools() {
    return `<section class="panel"><h3>Rolagem do mestre</h3><form class="col" data-form="gmroll" style="margin-top:8px"><label class="f">Expressão<input type="text" id="gmExpr" placeholder="ex.: 2d20+5 ou 3d6+2"></label><label class="f">Finalidade<input type="text" id="gmLabel" placeholder="ex.: Percepção do cultista"></label>
      <label class="f">Tipo<select id="gmMode"><option value="test">Teste OP (d20s, maior)</option><option value="expr">Soma</option></select></label><label class="chk small"><input type="checkbox" id="gmHidden" checked> Oculta (não aparece para os jogadores)</label><button class="btn primary">Rolar</button></form>
      <div class="label" style="margin:14px 0 6px">Grupo</div><div class="col">${cv.roster.map(m => { const ch = cv.sheets.get(m.uid); return ch ? `<button class="btn sm outline" data-act="view-sheet" data-u="${esc(m.uid)}">${esc(ch.ident.name)}</button>` : ''; }).join('') || '<span class="tiny muted">—</span>'}</div></section>`;
  }
  function allEvents() {
    let ev = []; for (const [uid, list] of cv.events) for (const e of list) ev.push(Object.assign({ _uid: uid }, e));
    if (Store.S.uid === cv.gm && cv.sealed && cv.sealed.size) ev = ev.map(e => e.sealed && cv.sealed.get(e.rid) ? Object.assign({ _uid: e._uid }, cv.sealed.get(e.rid), { sealedFull: true, sealed: true }) : e);
    if (Store.S.uid === cv.gm) ev = ev.filter(e => !e.hiddenMark).concat(cv.hidden.map(h => Object.assign({ _uid: cv.gm }, h)));
    ev.sort((a, b) => b.ts - a.ts); const seen = new Set(); ev = ev.filter(e => !e.rid || (!seen.has(e.rid) && seen.add(e.rid))); return ev.slice(0, 120);
  }
  function eventHTML(e, big) {
    const who = playerName(e._uid);
    if (e.type === 'chat') return `<div class="msg"><b>${esc(e.charName || who)}</b> <span class="tiny dim">${e.charName ? esc(who) + ' · ' : ''}${App.time(e.ts)}</span><div>${esc(e.text)}</div></div>`;
    if (e.type === 'act') return `<div class="msg tiny muted">${App.time(e.ts)} · <b>${esc(e.charName || who)}</b> ${esc(e.text)}</div>`;
    return App.rollCardHTML(Object.assign({}, e, { playerName: who }), false, big);
  }
  function mesaView(c, isGM, myChar) { return `<div class="table3">${mesaLog(c, isGM, myChar)}${combatPanel(c, isGM, myChar)}${partyPanel(c, isGM, myChar)}</div>`; }
  function mesaLog(c, isGM, myChar) {
    const ev = allEvents().filter(e => cv.filter === 'tudo' || (cv.filter === 'rolagens' ? e.type === 'roll' : cv.filter === 'chat' ? e.type === 'chat' : e.type === 'act'));
    const log = `<section class="panel logcol"><div class="ph"><h3>Registro da mesa</h3><div class="row">${[['tudo', 'Tudo'], ['rolagens', 'Rolagens'], ['chat', 'Chat'], ['atividade', 'Atividade']].map(([k, v]) => `<button class="chip ${cv.filter === k ? 'on' : ''}" style="cursor:pointer" data-act="cfilter" data-f="${k}">${v}</button>`).join('')}</div></div>
      <form class="row" data-form="chat" style="margin:6px 0 12px"><input type="text" id="chatIn" placeholder="${isGM ? 'Mensagem do mestre' : 'Mensagem' + (myChar ? ' como ' + esc(myChar.ident.name) : '')}" value="${esc(cv.draft)}" style="flex:1" autocomplete="off"><button class="btn primary" data-act="chat-send">Enviar</button></form>
      <div class="log" style="flex-direction:column">${(() => { const fr = ev.findIndex(e => e.type === 'roll' && !e.hiddenMark); return ev.map((e, i) => eventHTML(e, i === fr)).join(''); })() || '<div class="empty">Nenhuma rolagem ainda. Use os botões de rolagem da ficha ou o botão de dados.</div>'}</div></section>`;
    return log;
  }

  // ---------- Grupo ----------
  function partyPanel(c, isGM, myChar) {
    const rows = cv.roster.filter(m => !(c.banned || []).includes(m.uid)).map(m => {
      const ch = m.uid === Store.S.uid && m.cid ? App.chars.get(m.cid) : cv.sheets.get(m.uid);
      const online = cv.peers.includes(m.uid);
      if (!ch) return `<div class="item"><div class="ph"><b>${esc(playerName(m.uid))}</b><span class="tiny muted">sem personagem</span></div></div>`;
      const d = App.compute(ch);
      const bar = (k, r, color) => `<div class="tiny muted num" style="margin-top:4px">${k} ${r.cur}/${r.max}${r.temp ? ' (+' + r.temp + ')' : ''}</div><div class="mini"><i style="width:${r.max ? Math.max(0, Math.min(100, r.cur / r.max * 100)) : 0}%;background:${color}"></i></div>`;
      return `<div class="item"><div class="ph"><span class="row" style="gap:8px"><span class="dot ${online ? 'ok' : ''}" title="${online ? 'online' : 'offline'}"></span><b>${esc(ch.ident.name)}</b></span><span class="tiny muted">${esc(playerName(m.uid))}</span></div>
        <div class="tiny muted">${esc(d.cls ? d.cls.name : '')} · ${d.survivor ? 'Estágio ' + d.stage : 'NEX ' + d.nex + '%'} · Def ${d.defesa}</div>
        ${bar('PV', d.pv, 'var(--pv)')}${d.semSan ? bar('PD', d.pd, 'var(--pd)') : bar('PE', d.pe, 'var(--pe)') + bar('SAN', d.san, 'var(--san)')}
        ${d.cond.ids.length ? `<div class="row" style="margin-top:6px">${d.cond.ids.map(id => `<span class="chip">${esc((D.conditions.find(x => x.id === id) || { name: id }).name)}</span>`).join('')}</div>` : ''}
        ${isGM ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="view-sheet" data-u="${esc(m.uid)}">Ver ficha</button><button class="btn sm" data-act="gm-hit" data-u="${esc(m.uid)}">PV/PE/SAN…</button><button class="btn sm ghost" data-act="kick" data-u="${esc(m.uid)}">Remover</button></div>` : ''}</div>`;
    }).join('');
    return `<section class="panel"><div class="ph"><h3>Grupo</h3><span class="tiny muted">${cv.roster.length} jogador(es)</span></div><div class="col">${rows || '<div class="empty">Ninguém entrou ainda. Compartilhe o código de convite.</div>'}</div>
      ${isGM && cv.reqs.length ? `<p class="tiny muted" style="margin-top:8px">${cv.reqs.length} pedido(s) aguardando o jogador aplicar.</p>` : ''}</section>`;
  }
  function groupView() {
    return `<section class="panel"><h3>Fichas do grupo</h3><p class="small muted">Visualização em tempo real. Para alterar recursos, use "PV/PE/SAN…" (o pedido é aplicado pela ficha do jogador, conforme a permissão dele).</p>
      <div class="folders" style="margin-top:12px">${cv.roster.map(m => { const ch = cv.sheets.get(m.uid); return ch ? `<article class="folder" data-act="view-sheet" data-u="${esc(m.uid)}" tabindex="0">${App.portrait(ch)}<div class="meta"><span class="nm">${esc(ch.ident.name)}</span><span class="small muted">${esc(playerName(m.uid))}</span></div></article>` : ''; }).join('') || '<div class="empty">Sem fichas.</div>'}</div></section>`;
  }

  // ---------- Combate ----------
  function combatPanel(c, isGM, myChar) {
    const cb = c.combat || { active: false, list: [] };
    const rosterInit = (uid) => { const m = cv.roster.find(x => x.uid === uid); return m && m.init != null ? m.init : null; };
    const list = (cb.list || []).filter(x => isGM || !x.hidden);
    const rows = list.map(x => {
      const idx = (cb.list || []).indexOf(x);
      const turn = cb.active && idx === cb.turn;
      let pv = '', def = '';
      if (x.kind === 'pc') { const ch = x.uid === Store.S.uid ? App.chars.get(x.cid) : cv.sheets.get(x.uid); if (ch) { const d = App.compute(ch); pv = `${d.pv.cur}/${d.pv.max}`; def = d.defesa; } }
      else if (isGM || x.showPv) { pv = `${x.pv}/${x.pvMax}`; def = x.def; }
      const init = x.init != null ? x.init : (x.kind === 'pc' ? rosterInit(x.uid) : null);
      const pct = x.kind === 'npc' && x.pvMax ? Math.max(0, Math.min(100, x.pv / x.pvMax * 100)) : null;
      return `<div class="ini ${turn ? 'turn' : ''}"><div class="iv num">${init == null ? '—' : esc(init)}</div><div><div class="nm">${esc(x.name)} ${x.hidden ? '<span class="chip">oculto</span>' : ''}</div><div class="tiny muted">${x.kind === 'pc' ? 'Agente' : 'NPC/criatura'}${pv ? ' · PV ' + esc(pv) : ''}${def !== '' ? ' · Def ' + esc(def) : ''}${(x.conds || []).length ? ' · ' + x.conds.map(esc).join(', ') : ''}</div>${pct != null && (isGM || x.showPv) ? `<div class="mini"><i style="width:${pct}%"></i></div>` : ''}</div>
        <div class="row" style="gap:4px">${isGM ? `${x.kind === 'npc' ? `<button class="btn sm" data-act="npc-hp" data-i="${idx}">PV</button><button class="btn sm ghost" data-act="npc-init" data-i="${idx}" title="Rolar iniciativa">⟳</button>` : `<button class="btn sm" data-act="gm-hit" data-u="${esc(x.uid)}">PV</button>`}<button class="btn sm ghost" data-act="init-set" data-i="${idx}" title="Definir iniciativa">#</button><button class="btn sm ghost" data-act="cb-up" data-i="${idx}" aria-label="Subir">↑</button><button class="btn sm ghost" data-act="cb-rm" data-i="${idx}" aria-label="Remover">×</button>` : ''}</div></div>`;
    }).join('');
    const myInit = rosterInit(Store.S.uid);
    return `<section class="panel"><div class="ph"><h3>Combate ${cb.active ? `<span class="chip on">Rodada ${cb.round}</span>` : '<span class="chip">sem combate</span>'}</h3>
      ${isGM ? (cb.active ? `<div class="row"><button class="btn sm primary" data-act="cb-next">Próximo turno</button><button class="btn sm" data-act="cb-prev">Voltar</button><button class="btn sm" data-act="cb-sort">Ordenar</button><button class="btn sm danger" data-act="cb-end">Encerrar</button></div>` : `<button class="btn sm primary" data-act="cb-start">Iniciar combate</button>`) : ''}</div>
      ${!isGM && myChar ? `<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="my-init">Rolar iniciativa</button><span class="tiny muted">${myInit != null ? 'Sua iniciativa: ' + esc(myInit) : 'Iniciativa ainda não rolada'}</span><button class="btn sm ghost" data-act="ctab" data-t="ficha">Abrir minha ficha</button></div>` : ''}
      ${isGM ? `<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="cb-add-pcs">Adicionar agentes</button><button class="btn sm" data-act="cb-add-npc">Adicionar NPC/criatura</button><button class="btn sm ghost" data-act="cb-pull">Puxar iniciativas dos jogadores</button></div>` : ''}
      <div class="init">${rows || '<div class="empty">Ninguém na ordem de iniciativa.</div>'}</div>
      ${cb.active && list[cb.turn] ? `<p class="small" style="margin-top:10px">Vez de <b>${esc((cb.list[cb.turn] || {}).name || '')}</b>.</p>` : ''}</section>`;
  }
  function saveCamp(mut, activity) {
    const c = JSON.parse(JSON.stringify(cv.camp)); mut(c);
    if (activity) { c.activity = (c.activity || []).concat({ ts: Date.now(), text: activity }).slice(-100); Store.postEvent(cv.campId, { type: 'act', text: activity, charName: 'Mestre' }).catch(() => {}); }
    cv.camp = c; App.render(); return Store.saveCampaign(c).catch(() => App.toast('Falha ao salvar a campanha.'));
  }
  function npcForm(title, n, onOk) {
    App.ask(title, [{ id: 'name', label: 'Nome', value: n.name || '' }, { id: 'pvMax', label: 'PV máximo', type: 'number', value: n.pvMax || 10 }, { id: 'def', label: 'Defesa', type: 'number', value: n.def || 10 },
      { id: 'initDice', label: 'Iniciativa: dados (d20)', type: 'number', value: n.initDice || 1 }, { id: 'initBonus', label: 'Iniciativa: bônus', type: 'number', value: n.initBonus || 0 },
      { id: 'hidden', label: 'Visibilidade', type: 'select', value: n.hidden ? '1' : '0', options: [['0', 'Visível para os jogadores'], ['1', 'Oculto dos jogadores']] },
      { id: 'showPv', label: 'PV visíveis aos jogadores?', type: 'select', value: n.showPv ? '1' : '0', options: [['0', 'Não'], ['1', 'Sim']] }, { id: 'notes', label: 'Notas (só o mestre vê)', type: 'textarea', value: n.notes || '' }],
      v => onOk(Object.assign({}, n, v, { hidden: v.hidden === '1', showPv: v.showPv === '1', pv: n.pv != null ? Math.min(n.pv, v.pvMax) : v.pvMax })), 'Salvar');
  }
  Object.assign(App.actions, {
    'ctab': (el) => { cv.tab = el.dataset.t; App.render(); },
    'stab': (el) => { cv.stab = el.dataset.t; App.render(); },
    'sel-sheet': (el) => { cv.selUid = el.dataset.u; App.render(); },
    'cfilter': (el) => { cv.filter = el.dataset.f; App.render(); },
    'copy-code': async () => { try { await navigator.clipboard.writeText(cv.camp.code); App.toast('Código copiado.'); } catch (_) { App.toast('Código: ' + cv.camp.code); } },
    'chat-send': async (el, e) => {
      e.preventDefault(); const inp = document.getElementById('chatIn'); const text = inp.value.trim(); if (!text) return;
      const me = myRoster(); const ch = me && App.chars.get(me.cid);
      cv.draft = ''; inp.value = '';
      try { await Store.postEvent(cv.campId, { type: 'chat', text: text.slice(0, 1000), charName: cv.gm === Store.S.uid ? 'Mestre' : (ch ? ch.ident.name : '') }); } catch (_) { App.toast('Mensagem não enviada.'); }
    },
    'cb-start': () => saveCamp(c => { c.combat = { active: true, round: 1, turn: 0, list: (c.combat && c.combat.list) || [] }; if (!c.combat.list.length) addPcs(c); }, 'iniciou um combate'),
    'cb-end': () => App.confirm('Encerrar o combate e limpar a ordem de iniciativa?', () => saveCamp(c => { c.combat = { active: false, round: 1, turn: 0, list: [] }; }, 'encerrou o combate'), 'Encerrar'),
    'cb-next': () => saveCamp(c => { const n = c.combat.list.length; if (!n) return; c.combat.turn++; if (c.combat.turn >= n) { c.combat.turn = 0; c.combat.round++; } }),
    'cb-prev': () => saveCamp(c => { const n = c.combat.list.length; if (!n) return; c.combat.turn--; if (c.combat.turn < 0) { c.combat.turn = n - 1; c.combat.round = Math.max(1, c.combat.round - 1); } }),
    'cb-sort': () => saveCamp(c => { pull(c); c.combat.list.sort((a, b) => (b.init == null ? -999 : b.init) - (a.init == null ? -999 : a.init)); c.combat.turn = 0; }),
    'cb-pull': () => saveCamp(c => pull(c)),
    'cb-add-pcs': () => saveCamp(c => addPcs(c)),
    'cb-add-npc': () => {
      const lib = (cv.camp.npcs || []);
      if (lib.length) App.modal(`<h3>Adicionar à iniciativa</h3><div class="pick" style="margin-top:10px">${lib.map((n, i) => `<button class="card" data-act="npc-to-cb" data-i="${i}"><b>${esc(n.name)}</b><span class="small muted">PV ${n.pvMax} · Def ${n.def}</span></button>`).join('')}</div><div class="ft"><button class="btn" data-act="npc-new-cb">Novo NPC</button></div>`);
      else App.actions['npc-new-cb']();
    },
    'npc-new-cb': () => { App.closeModal(); npcForm('Novo NPC/criatura', {}, n => saveCamp(c => { n.id = R.uid(); c.npcs = (c.npcs || []).concat(n); c.combat.list.push(Object.assign({ kind: 'npc', init: null, conds: [] }, n, { id: R.uid(), npcId: n.id })); }, n.hidden ? null : `adicionou ${n.name} ao combate`)); },
    'npc-to-cb': (el) => { App.closeModal(); const n = cv.camp.npcs[Number(el.dataset.i)]; saveCamp(c => { c.combat.list.push(Object.assign({ kind: 'npc', init: null, conds: [] }, n, { id: R.uid(), npcId: n.id, pv: n.pvMax })); }, n.hidden ? null : `adicionou ${n.name} ao combate`); },
    'npc-init': (el) => { const i = Number(el.dataset.i); const x = cv.camp.combat.list[i]; const r = App.rollTest({ label: `Iniciativa: ${x.name}`, kind: 'iniciativa', dice: Number(x.initDice) || 1, bonus: Number(x.initBonus) || 0, ctx: { gm: cv.gm, campId: cv.campId }, hidden: !!x.hidden, charName: 'Mestre' }); saveCamp(c => { c.combat.list[i].init = r.total; }); },
    'init-set': (el) => { const i = Number(el.dataset.i); App.ask('Definir iniciativa', [{ id: 'v', label: 'Valor', type: 'number', value: cv.camp.combat.list[i].init || 0 }], v => saveCamp(c => { c.combat.list[i].init = v.v; })); },
    'cb-up': (el) => { const i = Number(el.dataset.i); if (i <= 0) return; saveCamp(c => { const l = c.combat.list; [l[i - 1], l[i]] = [l[i], l[i - 1]]; }); },
    'cb-rm': (el) => { const i = Number(el.dataset.i); saveCamp(c => { c.combat.list.splice(i, 1); if (c.combat.turn >= c.combat.list.length) c.combat.turn = 0; }); },
    'npc-hp': (el) => {
      const i = Number(el.dataset.i); const x = cv.camp.combat.list[i];
      App.ask(`PV de ${x.name} (${x.pv}/${x.pvMax})`, [{ id: 'op', label: 'Operação', type: 'select', value: 'dmg', options: [['dmg', 'Causar dano'], ['heal', 'Curar'], ['set', 'Definir valor']] }, { id: 'v', label: 'Valor', type: 'number', value: 0 }, { id: 'conds', label: 'Condições (separadas por vírgula)', value: (x.conds || []).join(', ') }], v => saveCamp(c => {
        const t = c.combat.list[i]; if (v.op === 'dmg') t.pv = Math.max(0, t.pv - v.v); else if (v.op === 'heal') t.pv = Math.min(t.pvMax, t.pv + v.v); else t.pv = Math.max(0, Math.min(t.pvMax, v.v));
        t.conds = v.conds.split(',').map(s => s.trim()).filter(Boolean);
      }, !x.hidden && v.v ? `${v.op === 'dmg' ? 'causou ' + v.v + ' de dano em' : v.op === 'heal' ? 'curou ' + v.v + ' PV de' : 'ajustou os PV de'} ${x.name}` : null), 'Aplicar');
    },
    'my-init': () => { const me = myRoster(); const ch = me && App.chars.get(me.cid); if (!ch) return App.toast('Escolha um personagem.'); const d = App.compute(ch); const s = d.skills.iniciativa; const r = App.rollTest({ label: 'Iniciativa', kind: 'iniciativa', dice: s.dice, bonus: s.bonus, cid: ch.id, charName: ch.ident.name, parts: s.parts, ctx: { gm: cv.gm, campId: cv.campId } }); if (!App._lastSealed) Store.setRoster(cv.campId, { init: r.total }, me); },
    'gm-hit': (el) => {
      const uid = el.dataset.u; const m = cv.roster.find(x => x.uid === uid); const ch = cv.sheets.get(uid); if (!m || !ch) return App.toast('Ficha indisponível.');
      App.ask(`Alterar recursos de ${ch.ident.name}`, [{ id: 'k', label: 'Recurso', type: 'select', value: 'pv', options: [['pv', 'PV'], ['pe', 'PE'], ['san', 'SAN'], ['pd', 'PD']] }, { id: 'op', label: 'Operação', type: 'select', value: 'dmg', options: [['dmg', 'Reduzir (dano/gasto)'], ['heal', 'Recuperar']] }, { id: 'v', label: 'Valor', type: 'number', value: 1 }, { id: 'cond', label: 'Adicionar condição (opcional)', type: 'select', value: '', options: [['', '—']].concat(D.conditions.map(x => [x.id, x.name])) }],
        async v => { await Store.postRequest(cv.campId, { target: uid, cid: m.cid, op: 'res', k: v.k, delta: v.op === 'dmg' ? -Math.abs(v.v) : Math.abs(v.v), cond: v.cond || '' }); App.toast('Pedido enviado: será aplicado na ficha do jogador.'); }, 'Enviar');
    },
    'gm-req': (el) => { // botões "Pedir" na ficha somente leitura
      const k = el.dataset.k, op = el.dataset.op; const v = Math.max(0, Number(document.getElementById('q_' + k).value) || 0); const uid = App.params.extUid; const m = cv.roster.find(x => x.uid === uid); if (!m || !v) return;
      Store.postRequest(cv.campId, { target: uid, cid: m.cid, op: 'res', k, delta: op === 'dmg' ? -v : v }).then(() => App.toast('Pedido enviado.'));
    },
    'view-sheet': (el, e) => { if (e && e.target.closest('button') && e.target.closest('button') !== el) return; cv.selUid = el.dataset.u; cv.stab = 'fichas'; if (App.route !== 'shield') App.go('shield', { gm: cv.gm, campId: cv.campId }); else App.render(); },
    'kick': (el) => { const uid = el.dataset.u; App.confirm(`Remover ${playerName(uid)} da campanha?`, () => { Store.delDoc(`rost/${cv.campId}/m/${uid}`).catch(() => {}); saveCamp(c => { c.banned = [...new Set((c.banned || []).concat(uid))]; c.combat.list = (c.combat.list || []).filter(x => x.uid !== uid); }, 'removeu um jogador'); }, 'Remover'); },
  });
  function pull(c) { for (const x of c.combat.list) if (x.kind === 'pc') { const m = cv.roster.find(r => r.uid === x.uid); if (m && m.init != null) x.init = m.init; } }
  function addPcs(c) {
    for (const m of cv.roster) {
      if ((c.banned || []).includes(m.uid) || c.combat.list.some(x => x.kind === 'pc' && x.uid === m.uid)) continue;
      const ch = cv.sheets.get(m.uid); c.combat.list.push({ id: R.uid(), kind: 'pc', uid: m.uid, cid: m.cid, name: ch ? ch.ident.name : playerName(m.uid), init: m.init != null ? m.init : null, conds: [] });
    }
  }
  document.addEventListener('submit', e => { if (e.target.dataset.form === 'chat') { e.preventDefault(); App.actions['chat-send'](null, e); } });
  document.addEventListener('input', e => { if (e.target.id === 'chatIn') cv.draft = e.target.value; });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'pickCampChar' || !e.target.value) return;
    const cid = e.target.value; const me = myRoster();
    await Store.joinCampaign(cv.gm, cv.campId, cid); if (me && me.init != null) await Store.setRoster(cv.campId, { cid, init: me.init }, me);
    App.toast('Personagem vinculado à campanha.');
  });

  // ---------- NPCs ----------
  function npcsView(c) {
    return `<section class="panel"><div class="ph"><h3>NPCs e criaturas</h3><button class="btn sm primary" data-act="npc-new">Novo</button></div><p class="small muted">Biblioteca da campanha. Notas e NPCs ocultos ficam visíveis apenas para você.</p>
      <div class="col" style="margin-top:10px">${(c.npcs || []).map((n, i) => `<div class="item"><div class="ph"><b>${esc(n.name)} ${n.hidden ? '<span class="chip">oculto</span>' : ''}</b><span class="row"><span class="tiny muted num">PV ${n.pvMax} · Def ${n.def} · Ini ${n.initDice}d20${sg(Number(n.initBonus) || 0)}</span><button class="btn sm" data-act="npc-edit" data-i="${i}">Editar</button><button class="btn sm" data-act="npc-to-cb" data-i="${i}">Para a iniciativa</button><button class="btn sm" data-act="npc-roll" data-i="${i}">Rolagem oculta</button><button class="btn sm danger" data-act="npc-del" data-i="${i}">Excluir</button></span></div>${n.notes ? `<p class="small muted">${esc(n.notes)}</p>` : ''}</div>`).join('') || '<div class="empty">Nenhum NPC cadastrado.</div>'}</div></section>`;
  }
  Object.assign(App.actions, {
    'npc-new': () => npcForm('Novo NPC/criatura', {}, n => saveCamp(c => { n.id = R.uid(); c.npcs = (c.npcs || []).concat(n); })),
    'npc-edit': (el) => { const i = Number(el.dataset.i); npcForm('Editar NPC', cv.camp.npcs[i], n => saveCamp(c => { c.npcs[i] = n; })); },
    'npc-del': (el) => { const i = Number(el.dataset.i); App.confirm('Excluir este NPC da biblioteca?', () => saveCamp(c => { c.npcs.splice(i, 1); }), 'Excluir'); },
    'npc-roll': (el) => { const n = cv.camp.npcs[Number(el.dataset.i)]; App.ask(`Rolagem oculta: ${n.name}`, [{ id: 'expr', label: 'Expressão (ex.: 2d20+5 ou 3d6+2)', value: '1d20' }, { id: 'test', label: 'Tipo', type: 'select', value: 'test', options: [['test', 'Teste OP (N d20, maior + bônus)'], ['expr', 'Soma da expressão']] }], v => {
      if (v.test === 'test') { const m = String(v.expr).replace(/\s/g, '').match(/^(\d*)d20([+-]\d+)?$/i); if (!m) return App.toast('Use o formato Nd20+bônus.'); App.rollTest({ label: `${n.name}`, kind: 'livre', dice: Number(m[1] || 1), bonus: Number(m[2] || 0), ctx: { gm: cv.gm, campId: cv.campId }, hidden: true, charName: 'Mestre' }); }
      else App.rollExpr({ expr: v.expr, label: n.name, kind: 'livre', ctx: { gm: cv.gm, campId: cv.campId }, hidden: true, charName: 'Mestre' });
    }, 'Rolar'); },
  });

  // ---------- Configuração da campanha ----------
  function cfgView(c) {
    return `<div class="grid g2"><section class="panel"><h3>Campanha</h3><div class="col" style="margin-top:10px"><label class="f">Nome<input type="text" id="cfgName" value="${esc(c.name)}"></label><label class="f">Descrição<textarea id="cfgDesc">${esc(c.desc || '')}</textarea></label>
      <label class="f">Link do mapa da campanha<input type="url" id="cfgMap" value="${esc(c.mapUrl || '')}" placeholder="https://… (Owlbear, Google Drive, imagem…)" inputmode="url"></label><span class="tiny muted">Aparece como botão "Mapa" na ficha e na mesa de todos os jogadores. Atualize aqui sem mexer nas fichas.</span>
      <button class="btn primary" data-act="cfg-save">Salvar</button></div></section>
      <section class="panel"><h3>Convite e acesso</h3><p class="small muted">Jogadores entram em Campanhas → "Entrar com código". Para acessar esta plataforma, cada pessoa precisa ter acesso de <b>Colaborador</b> à página (menu Compartilhar no claude.ai).</p><div class="row" style="margin:10px 0"><span class="code">${esc(c.code)}</span><button class="btn sm" data-act="cfg-code">Gerar novo código</button></div>
      <h3 style="margin-top:14px">Histórico de atividades</h3><div class="log" style="max-height:240px;flex-direction:column">${(c.activity || []).slice().reverse().map(a => `<div class="msg tiny">${App.time(a.ts)} · ${esc(a.text)}</div>`).join('') || '<span class="muted small">Sem atividades.</span>'}</div>
      <button class="btn danger" style="margin-top:14px" data-act="cfg-del">Excluir campanha</button></section></div>`;
  }
  Object.assign(App.actions, {
    'cfg-save': () => { const raw = (document.getElementById('cfgMap') || {}).value || ''; if (raw.trim() && !safeUrl(raw)) return App.toast('Link do mapa inválido: use um endereço começando com https://'); return saveCamp(c => { c.name = document.getElementById('cfgName').value.trim() || c.name; c.desc = document.getElementById('cfgDesc').value; c.mapUrl = safeUrl(raw); }, 'atualizou a campanha').then(() => Store.setDoc(`idx/${cv.campId}`, { gm: cv.gm, name: cv.camp.name, code: cv.camp.code, createdAt: cv.camp.createdAt })); },
    'cfg-code': async () => { const old = cv.camp.code; const code = await Store.genCode(); await Store.setDoc(`codes/${code}`, { gm: cv.gm, campId: cv.campId, createdAt: Date.now() }); Store.delDoc(`codes/${old}`).catch(() => {}); saveCamp(c => { c.code = code; }); },
    'cfg-del': () => App.confirm('Excluir a campanha para todos? Fichas dos jogadores não são apagadas.', async () => { const c = cv.camp; App.leaveCamp(); await Store.deleteCampaign(c); App.toast('Campanha excluída.'); App.go('camps'); }, 'Excluir'),
  });

  // ---------- Pedidos do mestre aplicados pela ficha do jogador ----------
  const reqSubs = new Map();
  // exportado para o módulo do Escudo (shield.js)
  App.enterCamp = enterCamp;
  App._cx = { partyCards, mesaLog, hiddenTools, fichasTab, rollsTab, notesTab, cfgView, playerName, saveCamp, allEvents, rerender, combatPanel, campDocs, safeUrl };
  App.startRequests = function () {
    const tick = () => {
      for (const r of App.camps.joins) {
        const j = r.data; if (!j || reqSubs.has(j.campId)) continue;
        reqSubs.set(j.campId, Store.watchRequests(j.campId, rows => handleRequests(j, rows)));
      }
    };
    tick(); setInterval(tick, 4000);
  };
  const handled = new Set();
  function handleRequests(j, rows) {
    for (const row of rows) {
      const q = row.data; if (!q || q.target !== Store.S.uid || handled.has(row.id)) continue;
      const ch = App.chars.get(q.cid); if (!ch) continue;
      if (q.from !== j.gm) { Store.deleteRequest(j.campId, row.id).catch(() => {}); continue; } // só o mestre da campanha
      handled.add(row.id);
      const apply = () => {
        const d = App.compute(ch);
        if (q.op === 'res' && ['pv', 'pe', 'san', 'pd'].includes(q.k)) R.applyResource(ch, d, q.k, Number(q.delta) || 0);
        if (q.cond && !ch.conditions.includes(q.cond)) ch.conditions.push(q.cond);
        Store.saveSheet(ch); Store.deleteRequest(j.campId, row.id).catch(() => {});
        Store.postEvent(j.campId, { type: 'act', charName: ch.ident.name, text: `recebeu do mestre ${q.delta > 0 ? '+' : ''}${q.delta} ${String(q.k).toUpperCase()}${q.cond ? ' e a condição ' + q.cond : ''}` }).catch(() => {});
        if (['sheet', 'camp'].includes(App.route)) App.render();
      };
      if (ch.settings.allowGmEdit !== false) { apply(); App.toast(`O mestre alterou ${String(q.k).toUpperCase()} de ${ch.ident.name} (${q.delta > 0 ? '+' : ''}${q.delta}).`); }
      else App.confirm(`O mestre quer aplicar ${q.delta > 0 ? '+' : ''}${q.delta} ${String(q.k).toUpperCase()}${q.cond ? ' e ' + q.cond : ''} em ${ch.ident.name}. Aceitar?`, apply, 'Aplicar');
    }
  }
  // atividade do jogador publicada na campanha da ficha
  App.activity = function (ch, text) { const ctx = App.rollCtx(ch.id); if (ctx) Store.postEvent(ctx.campId, { type: 'act', charName: ch.ident.name, text }).catch(() => {}); };
  App.onInitiative = function (ch, total) { const ctx = App.rollCtx(ch.id); if (!ctx || ctx.gm === Store.S.uid) return; if (App._lastSealed) return; /* resultado oculto: o mestre puxa a iniciativa da rolagem selada */ Store.getDoc(`rost/${ctx.campId}/m/${Store.S.uid}`).then(r => Store.setRoster(ctx.campId, { init: total }, r.data)).catch(() => {}); };

  // ---------- Conteúdo personalizado ----------
  const TYPES = {
    origins: { label: 'Origens', fields: [['name', 'Nome'], ['skills', 'Perícias (ids separados por vírgula)', 'list'], ['power', 'Nome do poder'], ['desc', 'Descrição do poder', 'textarea'], ['req', 'Requisitos']] },
    classes: { label: 'Classes', fields: [['name', 'Nome'], ['pv0', 'PV iniciais (sem VIG)', 'number'], ['pvN', 'PV por NEX (sem VIG)', 'number'], ['pe0', 'PE iniciais (sem PRE)', 'number'], ['peN', 'PE por NEX (sem PRE)', 'number'], ['san0', 'SAN inicial', 'number'], ['sanN', 'SAN por NEX', 'number'], ['freeSkills', 'Perícias à escolha (sem INT)', 'number'], ['grauBase', 'Grau de Treinamento (base sem INT)', 'number'], ['skillsText', 'Texto das perícias'], ['prof', 'Proficiências (texto)'], ['profs', 'Proficiências (simples, taticas, pesadas, leves, pesada)', 'list'], ['abilities', 'Habilidades por NEX (uma por linha: NEX | Nome | Descrição)', 'abil']] },
    trails: { label: 'Trilhas', fields: [['name', 'Nome'], ['cls', 'Classe (id: combatente, especialista, ocultista, sobrevivente ou id homebrew)'], ['special', 'Requisito especial'], ['abilities', 'Habilidades (uma por linha: NEX | Nome | Descrição)', 'abil']] },
    powers: { label: 'Poderes e habilidades', fields: [['name', 'Nome'], ['ptype', 'Tipo', 'select', [['combatente', 'Combatente'], ['especialista', 'Especialista'], ['ocultista', 'Ocultista'], ['todas', 'Todas as classes'], ['geral', 'Geral'], ['paranormal', 'Paranormal'], ['especial', 'Especial']]], ['req', 'Requisitos'], ['desc', 'Descrição', 'textarea'], ['fx', 'Efeitos automáticos (opcional)', 'fx']] },
    rituals: { label: 'Rituais', fields: [['name', 'Nome'], ['el', 'Elemento', 'select', R.ELEMENTS.map(e => [e, R.ELEMENT_NAMES[e]])], ['circ', 'Círculo (1–4)', 'number'], ['exec', 'Execução'], ['range', 'Alcance'], ['target', 'Alvo/Área/Efeito'], ['dur', 'Duração'], ['res', 'Resistência'], ['sum', 'Resumo', 'textarea'], ['desc', 'Descrição completa', 'textarea'], ['enhText', 'Aprimoramentos (uma por linha: Discente | PE | círculo exigido)', 'textarea'], ['dmgDice', 'Rolagem principal (ex.: 3d6)']] },
    weapons: { label: 'Armas', fields: [['name', 'Nome'], ['prof', 'Proficiência', 'select', [['simples', 'Simples'], ['taticas', 'Táticas'], ['pesadas', 'Pesadas']]], ['kind', 'Ataque', 'select', [['cac', 'Corpo a corpo'], ['disparo', 'Disparo'], ['fogo', 'Fogo'], ['arremesso', 'Arremesso']]], ['grip', 'Empunhadura', 'select', [['leve', 'Leve'], ['uma', 'Uma mão'], ['duas', 'Duas mãos']]], ['cat', 'Categoria', 'number'], ['dmg', 'Dano'], ['threat', 'Margem de ameaça', 'number'], ['mult', 'Multiplicador', 'number'], ['range', 'Alcance'], ['dtype', 'Tipo de dano'], ['spaces', 'Espaços', 'number'], ['desc', 'Descrição', 'textarea']] },
    armor: { label: 'Proteções', fields: [['name', 'Nome'], ['atype', 'Tipo', 'select', [['leve', 'Leve'], ['pesada', 'Pesada'], ['escudo', 'Escudo']]], ['def', 'Defesa', 'number'], ['pen', 'Penalidade (perícias de carga)', 'number'], ['cat', 'Categoria', 'number'], ['spaces', 'Espaços', 'number'], ['desc', 'Descrição', 'textarea']] },
    gear: { label: 'Equipamentos', fields: [['name', 'Nome'], ['group', 'Grupo (Acessório, Operacional, Explosivo…)'], ['cat', 'Categoria', 'number'], ['spaces', 'Espaços', 'number'], ['desc', 'Descrição', 'textarea']] },
    wmods: { label: 'Modificações', fields: [['name', 'Nome'], ['on', 'Aplica-se a', 'select', [['todas', 'Todas as armas'], ['cac_disparo', 'Armas corpo a corpo e de disparo'], ['fogo', 'Armas de fogo'], ['municao', 'Munições'], ['granada', 'Granadas / explosivos'], ['protecao', 'Proteções'], ['acessorio', 'Acessórios']]], ['desc', 'Descrição / efeito', 'textarea'], ['atk', 'Bônus em ataque (automático)', 'number'], ['dmg', 'Bônus em dano (automático)', 'number'], ['threat', 'Aumento da margem de ameaça (automático)', 'number'], ['def', 'Bônus em Defesa, para proteções (automático)', 'number']] },
    curses: { label: 'Maldições', fields: [['name', 'Nome'], ['el', 'Elemento', 'select', R.ELEMENTS.map(e => [e, R.ELEMENT_NAMES[e]])], ['on', 'Aplica-se a', 'select', [['arma', 'Armas'], ['protecao', 'Proteções'], ['acessorio', 'Acessórios']]], ['desc', 'Descrição / efeito', 'textarea'], ['def', 'Bônus em Defesa (automático)', 'number']] },
    cursed: { label: 'Itens amaldiçoados', fields: [['name', 'Nome'], ['el', 'Elemento', 'select', R.ELEMENTS.map(e => [e, R.ELEMENT_NAMES[e]])], ['cat', 'Categoria', 'number'], ['spaces', 'Espaços', 'number'], ['desc', 'Descrição e efeito', 'textarea']] },
  };
  App.contentView = function () {
    const t = App.contentType || 'origins'; const T = TYPES[t];
    const rows = App.hbRaw.mine.concat(App.isAdmin() ? App.hbRaw.global.map(r => Object.assign({ _g: true }, r)) : App.hbRaw.global.map(r => Object.assign({ _g: true, _ro: true }, r))).filter(r => r.data && r.data.type === t);
    return `<div class="ph"><div><span class="label">ARQUIVO DE PESQUISA</span><h1>Conteúdo personalizado</h1></div><button class="btn primary" data-act="hb-new">Cadastrar ${esc(T.label.toLowerCase())}</button></div>
      <p class="muted small" style="margin:8px 0 14px">Homebrew e regras da mesa. O conteúdo aparece na criação e edição das fichas quando "conteúdo homebrew" está ativo. ${App.isAdmin() ? 'Como administrador, você pode publicar itens globais para todos os usuários.' : ''}</p>
      <div class="tabs">${Object.entries(TYPES).map(([k, v]) => `<button class="${k === t ? 'on' : ''}" data-act="hb-type" data-t="${k}">${v.label}</button>`).join('')}</div>
      <div class="col">${rows.map(r => `<div class="item"><div class="ph"><span><b>${esc(r.data.name)}</b> <span class="chip">${r._g ? 'global' : 'meu'}</span></span><span class="row">${!r._ro ? `<button class="btn sm" data-act="hb-edit" data-id="${esc(r.id)}" data-g="${r._g ? 1 : 0}">Editar</button><button class="btn sm danger" data-act="hb-del" data-id="${esc(r.id)}" data-g="${r._g ? 1 : 0}">Excluir</button>` : ''}</span></div><p class="small muted">${esc(r.data.desc || r.data.sum || r.data.skillsText || '')}</p></div>`).join('') || '<div class="empty">Nada cadastrado nesta categoria.</div>'}</div>`;
  };
  App.hbForm = hbForm;
  function hbForm(t, item, isGlobal, cb) {
    const T = TYPES[t]; item = item || {};
    const val = (k) => { const v = item[k]; if (k === 'abilities') return (v || []).map(a => `${a.nex} | ${a.name} | ${a.desc}`).join('\n'); if (k === 'enhText') return (item.enh || []).map(e => `${e.k} | ${e.pe} | ${e.circ || ''}`).join('\n'); if (k === 'dmgDice') return item.dmg ? item.dmg.dice : ''; if (Array.isArray(v)) return v.join(', '); return v == null ? '' : v; };
    const f = T.fields.map(([k, l, kind, opts]) => kind === 'select' ? `<label class="f">${esc(l)}<select id="hb_${k}">${opts.map(o => `<option value="${esc(o[0])}" ${String(val(k)) === o[0] || (Array.isArray(item[k]) && item[k][0] === o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`
      : kind === 'textarea' || kind === 'abil' ? `<label class="f">${esc(l)}<textarea id="hb_${k}">${esc(val(k))}</textarea></label>`
      : kind === 'fx' ? `<div class="grid g3">${[['defesa', 'Defesa'], ['pvFlat', 'PV fixos'], ['pvPerLevel', 'PV por 5% de NEX'], ['pe', 'PE fixos'], ['pePerLevel', 'PE por 5% de NEX'], ['desloc', 'Deslocamento (m)'], ['carga', 'Carga (espaços)'], ['resist', 'Testes de resistência']].map(([fk, fl]) => `<label class="f">${fl}<input type="number" id="hbfx_${fk}" value="${esc((item.fx || {})[fk] || '')}"></label>`).join('')}<label class="f">Bônus em perícias (ex.: luta:2)<input type="text" id="hbfx_skill" value="${esc(Object.entries((item.fx || {}).skillBonus || {}).map(([a, b]) => a + ':' + b).join(', '))}"></label></div>`
      : `<label class="f">${esc(l)}<input type="${kind === 'number' ? 'number' : 'text'}" id="hb_${k}" value="${esc(val(k))}"></label>`).join('');
    const IC2 = window.OP_ICONS; const imgRow = `<div class="row" style="gap:12px"><div class="thumb" style="width:64px;height:64px">${IC2.img(item.img) || ''}</div><button class="btn sm" id="hbImg" type="button">${item.img ? 'Trocar imagem' : 'Adicionar imagem'}</button>${item.img ? '<button class="btn sm ghost" id="hbImgRm" type="button">Remover</button>' : ''}</div>`;
    App.modal(`<h3>${item.id ? 'Editar' : 'Cadastrar'}: ${esc(T.label)} ${App.originBadge ? App.originBadge(isGlobal ? 'homebrew' : 'custom') : ''}</h3><div class="col" style="margin-top:10px">${imgRow}${f}${App.isAdmin() && !item.id ? `<label class="chk"><input type="checkbox" id="hb_global"> Publicar como conteúdo global (todos os usuários)</label>` : ''}</div>
      <p class="tiny dim">Ids de perícias: ${D.skills.map(s => s.id).join(', ')}.</p><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="hbok">Salvar</button></div>`, m => {
      const collect = () => { for (const [k, , kind] of T.fields) { const el = m.querySelector('#hb_' + k); if (el && kind !== 'fx' && kind !== 'abil' && kind !== 'list') item[k] = kind === 'number' ? (Number(el.value) || 0) : el.value; } };
      const ib = m.querySelector('#hbImg'); if (ib) ib.addEventListener('click', () => { collect(); App.pickImage('Imagem', ref => { item.img = ref; hbForm(t, item, isGlobal, cb); }); });
      const ir = m.querySelector('#hbImgRm'); if (ir) ir.addEventListener('click', () => { collect(); item.img = ''; hbForm(t, item, isGlobal, cb); });
      m.querySelector('#hbok').addEventListener('click', async () => {
        const out = Object.assign({}, item, { type: t, id: item.id || ('hb_' + Store.newId()), updatedAt: Date.now() });
        for (const [k, , kind] of T.fields) {
          if (kind === 'fx') { const fx = {}; for (const fk of ['defesa', 'pvFlat', 'pvPerLevel', 'pe', 'pePerLevel', 'desloc', 'carga', 'resist']) { const v = Number(m.querySelector('#hbfx_' + fk).value); if (v) fx[fk] = v; } const sb = {}; m.querySelector('#hbfx_skill').value.split(',').forEach(p => { const [a, b] = p.split(':').map(s => s && s.trim()); if (a && b) sb[a] = Number(b) || 0; }); if (Object.keys(sb).length) fx.skillBonus = sb; out.fx = fx; continue; }
          const el = m.querySelector('#hb_' + k); let v = el.value;
          if (kind === 'number') v = Number(v) || 0;
          if (kind === 'list') v = v.split(',').map(s => s.trim()).filter(Boolean);
          if (kind === 'abil') v = v.split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[1]).map(p => ({ nex: Number(p[0]) || 0, name: p[1], desc: p[2] || '', fx: {} }));
          if (k === 'enhText') { out.enh = v.split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0]).map(p => ({ k: p[0], pe: Number(p[1]) || 0, circ: Number(p[2]) || null, af: false })); continue; }
          if (k === 'dmgDice') { out.dmg = v.trim() ? { dice: v.trim(), type: '' } : null; continue; }
          if (t === 'rituals' && k === 'el') v = [v];
          out[k] = v;
        }
        if (!out.name) return App.toast('Informe o nome.');
        const g = isGlobal || (m.querySelector('#hb_global') && m.querySelector('#hb_global').checked);
        App.closeModal();
        try { await Store.saveHomebrew(out, g); App.toast('Conteúdo salvo.'); if (cb) cb(out); } catch (_) { App.toast('Falha ao salvar (permissão?).'); if (cb) cb(null); }
      });
    });
  }
  Object.assign(App.actions, {
    'hb-type': (el) => { App.contentType = el.dataset.t; App.render(); },
    'hb-new': () => hbForm(App.contentType || 'origins', null, false),
    'hb-edit': (el) => { const g = el.dataset.g === '1'; const r = (g ? App.hbRaw.global : App.hbRaw.mine).find(x => x.id === el.dataset.id); if (r) hbForm(r.data.type, r.data, g); },
    'hb-del': (el) => { const g = el.dataset.g === '1'; App.confirm('Excluir este conteúdo? Fichas que o usam passam a mostrá-lo como ausente.', () => Store.deleteHomebrew(el.dataset.id, g).then(() => App.toast('Excluído.')), 'Excluir'); },
  });

  // ---------- Administração ----------
  let idxRows = null, idxSub = null;
  App.adminView = function () {
    if (!App.isAdmin()) return '<div class="note err">Acesso restrito a administradores.</div>';
    if (!idxSub) idxSub = Store.watchIndex(rows => { idxRows = rows; if (App.route === 'admin') App.render(); });
    const S = Store.S;
    return `<div class="ph"><div><span class="label">DIRETORIA</span><h1>Administração</h1></div></div>
      <div class="grid g2" style="margin-top:14px"><section class="panel"><h3>Usuários e acesso</h3><p class="small">As contas são as contas Claude das pessoas com quem você compartilha esta página. Para gerenciar quem entra e o nível de cada um, use o menu <b>Compartilhar</b> da página no claude.ai:</p>
      <ul class="small"><li><b>Colaborador</b>: joga — cria fichas, entra e mestra campanhas.</li><li><b>Editor</b>: administrador — publica conteúdo global e gerencia campanhas.</li><li><b>Leitor</b>: só visualiza; não consegue salvar.</li></ul>
      <p class="tiny muted">Seu nível: ${S.isOwner ? 'dono' : S.canEdit ? 'editor' : 'colaborador'} · Modo: ${S.mode === 'cloud' ? 'nuvem' : 'local'}</p></section>
      <section class="panel"><h3>Conteúdo global</h3><p class="small muted">${App.hbRaw.global.length} item(ns) publicados para todos.</p><button class="btn" data-act="go" data-r="content">Gerenciar conteúdo</button></section></div>
      <section class="panel" style="margin-top:16px"><h3>Campanhas da plataforma</h3><div class="scroll"><table><thead><tr><th>Nome</th><th>Código</th><th>Criada</th><th></th></tr></thead><tbody>
      ${(idxRows || []).map(r => `<tr><td>${esc(r.data.name)}</td><td class="num">${esc(r.data.code)}</td><td class="small muted">${r.data.createdAt ? new Date(r.data.createdAt).toLocaleDateString('pt-BR') : ''}</td><td class="r"><button class="btn sm danger" data-act="adm-del-camp" data-id="${esc(r.id)}">Excluir</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nenhuma campanha.</td></tr>'}</tbody></table></div>
      <p class="tiny dim">Excluir aqui apaga a campanha e o convite. Só o dono da página pode excluir campanhas de outros mestres (regra do banco).</p></section>`;
  };
  App.actions['adm-del-camp'] = (el) => { const r = (idxRows || []).find(x => x.id === el.dataset.id); if (!r) return; App.confirm(`Excluir a campanha "${r.data.name}"?`, () => Store.deleteCampaign({ gm: r.data.gm, id: r.id, code: r.data.code }).then(() => App.toast('Campanha excluída.')).catch(() => App.toast('Sem permissão para excluir.')), 'Excluir'); };
})();
(function () {
  const App = window.App, Store = App.Store;
  document.addEventListener('change', e => { const cv = App.cv; if (e.target.id === 'rfWho') { cv.rf.who = e.target.value; App.render(); } if (e.target.id === 'rfKind') { cv.rf.kind = e.target.value; App.render(); } });
  let nt = null;
  document.addEventListener('input', e => { if (e.target.id !== 'gmNotes') return; const cv = App.cv; cv.notes = e.target.value; cv.notesDirty = true; clearTimeout(nt); nt = setTimeout(async () => { try { await Store.setDoc(`data/users/${Store.S.uid}/gmnotes_${cv.campId}`, { text: cv.notes, updatedAt: Date.now() }); } catch (_) { App.toast('Não foi possível salvar as notas.'); } cv.notesDirty = false; }, 700); });
  document.addEventListener('submit', e => {
    if (e.target.dataset.form !== 'gmroll') return; e.preventDefault(); const cv = App.cv;
    const ex = document.getElementById('gmExpr').value.trim(); if (!ex) return App.toast('Digite a expressão.');
    const label = document.getElementById('gmLabel').value.trim() || ex; const hidden = document.getElementById('gmHidden').checked; const ctx = { gm: cv.gm, campId: cv.campId };
    if (document.getElementById('gmMode').value === 'test') { const m = ex.replace(/\s/g, '').match(/^(\d*)d20([+-]\d+)?$/i); if (!m) return App.toast('Para Teste OP use Nd20+bônus.'); App.rollTest({ label, kind: 'livre', dice: Number(m[1] || 1), bonus: Number(m[2] || 0), ctx, hidden, charName: 'Mestre' }); }
    else App.rollExpr({ expr: ex, label, kind: 'livre', ctx, hidden, charName: 'Mestre' });
  });
})();
