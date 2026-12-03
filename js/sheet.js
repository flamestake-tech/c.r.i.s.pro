/* Ficha (layout em três colunas): status + pentagrama · perícias · abas (combate, habilidades, rituais, inventário, condições, descrição, ajustes). */
(function () {
  'use strict';
  const App = window.App, D = App.D, R = App.R, Store = App.Store, esc = App.esc, sg = App.sg, IC = window.OP_ICONS;
  const ELN = R.ELEMENT_NAMES;
  const CAT = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI'];
  const TABS = [['pericias', 'Perícias', 'tab-pericias-only'], ['combate', 'Combate'], ['habilidades', 'Habilidades'], ['rituais', 'Rituais'], ['inventario', 'Inventário'], ['condicoes', 'Condições'], ['descricao', 'Descrição'], ['documentos', 'Documentos'], ['ajustes', 'Ajustes']];

  // somente leitura: ficha de outra pessoa, exceto quando o mestre ativou "Editar como mestre" (permitido pelo banco no Firebase)
  App.isRO = () => !!App.params.ext && !App.params.extEdit;
  function current() { if (App.params.ext) return { ch: App.params.ext, ro: App.isRO() }; return { ch: App.chars.get(App.params.id), ro: false }; }
  App.currentChar = () => current().ch;
  function save(ch) { if (!App.params.ext) Store.saveSheet(ch); else if (App.params.extEdit && App.params.extUid) Store.saveSheetOf(App.params.extUid, ch); }
  App.saveChar = save;
  document.addEventListener('change', e => { const el = e.target.closest && e.target.closest('select[data-chg="nex"]'); if (el && App.actions['nex-set']) App.actions['nex-set'](el); });
  // − / + : um toque = 1 ponto; segurar repete (sem digitar)
  let hold = null;
  const stopHold = () => { if (hold) { clearTimeout(hold.t); clearInterval(hold.iv); } };
  document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button[data-hold]'); if (!b) return; stopHold(); const act = b.dataset.act, k = b.dataset.k, v = b.dataset.v;
    hold = { fired: 0 }; hold.t = setTimeout(() => { hold.iv = setInterval(() => { const el = document.querySelector(`button[data-hold][data-act="${act}"][data-k="${k}"][data-v="${v}"]`); if (!el || !App.actions[act]) return stopHold(); hold.fired++; App.actions[act](el); }, 110); }, 420); });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, stopHold, true));
  document.addEventListener('click', e => { if (hold && hold.fired && e.target.closest && e.target.closest('button[data-hold]')) { e.stopImmediatePropagation(); e.preventDefault(); hold = null; } }, true);
  const allCurses = () => D.curses.concat(App.hb.curses || []);
  const allMods = () => D.weaponMods.map(m => Object.assign({ kind: 'arma' }, m)).concat(D.armorMods.map(m => Object.assign({ kind: 'protecao', for_: 'protecao' }, m)), D.accMods.map(m => Object.assign({ kind: 'acessorio', for_: 'acessorio' }, m)), (App.hb.wmods || []).map(m => Object.assign({ for_: m.on || 'todas' }, m)));
  const findMod = (id) => allMods().find(m => m.id === id);
  const findCurse = (id) => allCurses().find(c => c.id === id);
  const condDef = (id) => D.conditions.find(c => c.id === id);
  const sk = (d, id) => d.skills[id];
  const pv = (n) => (n == null || n === '' ? '—' : n);

  App.sheetView = function () {
    const { ch, ro } = current();
    if (!ch) return `<div class="empty">Ficha não encontrada. <button class="btn sm" data-act="go" data-r="home">Voltar</button></div>`;
    const d = App.compute(ch);
    if (!TABS.some(t => t[0] === App.sheetTab)) App.sheetTab = 'combate';
    const tab = App.sheetTab;
    const body = { pericias: () => `<div class="panel">${skillsBlock(ch, d, ro)}</div>`, combate, habilidades, rituais, inventario, condicoes, descricao, documentos: (ch, d, ro) => App.docsTab(ch, d, ro), ajustes }[tab] || combate;
    return `${App.params.extEdit ? `<div class="note warn" style="margin-bottom:12px">Editando como mestre: as alterações vão direto para a ficha do jogador, em tempo real.</div>` : ''}${ro ? `<div class="note acc" style="margin-bottom:12px">Ficha de outro jogador em tempo real (somente leitura). Alterações de PV/PE/SAN vão como pedido para a ficha do jogador. <button class="btn sm" data-act="back-camp">Voltar ao Escudo</button></div>` : ''}
      ${head(ch, d, ro)}
      <div class="sheet"><section class="c1">${status(ch, d, ro)}</section><section class="c2">${skillsBlock(ch, d, ro)}</section>
      <section class="c3"><div class="tabs" role="tablist">${TABS.filter(t => !(ro && t[0] === 'ajustes')).map(([k, v, cls]) => `<button role="tab" class="${tab === k ? 'on' : ''} ${cls || ''}" data-act="tab" data-t="${k}">${v}</button>`).join('')}</div>${body(ch, d, ro)}</section></div>`;
  };

  // ---------- cabeçalho ----------
  function head(ch, d, ro) {
    const cls = d.cls, t = d.trail;
    const js = App.camps.joins.map(j => j.data).filter(j => j && j.cid === ch.id);
    const camp = js[0];
    return `<div class="shead"><button class="portrait sm" style="cursor:${ro ? 'default' : 'pointer'};padding:0" ${ro ? '' : 'data-act="img-portrait"'} aria-label="Retrato">${IC.img(ch.ident.portrait) || esc((ch.ident.name || '?').charAt(0).toUpperCase())}</button>
      <div class="idf"><span>Personagem</span><input class="u" type="text" id="h_name" data-bind="ident.name" value="${esc(ch.ident.name)}" ${ro ? 'disabled' : ''}>
        <span>Origem</span><button class="u" style="text-align:left;cursor:pointer" data-act="det-origin">${esc(d.origin ? d.origin.name : '— escolher —')}</button></div>
      <div class="idf b"><span>Jogador</span><input class="u" type="text" id="h_player" data-bind="ident.player" value="${esc(ch.ident.player)}" ${ro ? 'disabled' : ''}>
        <span>Classe</span><button class="u" style="text-align:left;cursor:pointer" data-act="det-class">${esc(cls ? cls.name : '— escolher —')}${t ? ' - ' + esc(t.name) : ''}</button></div>
      <div class="tools">${camp ? `<button class="ibtn" title="Abrir a mesa da campanha" data-act="camp-open" data-gm="${esc(camp.gm)}" data-id="${esc(camp.campId)}">${IC.chat}</button><span class="small muted">Campanha: <b style="color:var(--ink)">${esc(App.campName(camp.campId) || '…')}</b>${!ro && Store.S.backend === 'firebase' ? `<button class="privtog ${ch.privacy === 'privada' ? 'priv' : ''}" data-act="sheet-priv" title="${ch.privacy === 'privada' ? 'Ficha privada: só você e o mestre veem' : 'Ficha pública: todos da campanha veem'}">${ch.privacy === 'privada' ? '🔒 Privada' : '👁 Pública'}</button>` : ''}</span>${mapBtn(camp.campId)}` : ''}
        <button class="ibtn" title="Material de Apoio" data-act="apoio-open">${IC.book}</button>${!ro ? `<button class="btn sm outline" data-act="tab" data-t="ajustes">Personalização</button><button class="ibtn" title="Ajustes" data-act="tab" data-t="ajustes">${IC.gear}</button>` : ''}</div></div>`;
  }

  function mapBtn(campId) { const url = App.campMapUrl && App.campMapUrl(campId); return url ? `<a class="btn sm outline mapbtn" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="Abrir o mapa da campanha">Mapa</a>` : `<button class="btn sm ghost mapbtn" data-act="map-none" title="Mapa da campanha">Mapa</button>`; }
  App.mapBtn = mapBtn;
  // ---------- coluna de status ----------
  // Pentagrama de atributos no modelo da ficha oficial: AGI no topo, FOR à esquerda, INT à direita, PRE embaixo à esquerda, VIG embaixo à direita,
  // nós ligados por um anel, círculo central "ATRIBUTOS" e anel externo de inscrições. Tudo dentro do viewBox (nada é cortado).
  const PENTA_POS = (() => { const P = {}; const ang = { AGI: -90, INT: -18, VIG: 54, PRE: 126, FOR: 198 }; for (const k in ang) { const r = ang[k] * Math.PI / 180; P[k] = [160 + Math.cos(r) * 100, 160 + Math.sin(r) * 100]; } return P; })();
  const PENTA_DECOR = (() => {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const marks = []; const N = 84;
    for (let i = 0; i < N; i++) { // pequenas inscrições ao redor, como na ficha impressa
      const a = i / N * Math.PI * 2; const cx = 160 + Math.cos(a) * 150, cy = 160 + Math.sin(a) * 150; const rot = a * 180 / Math.PI + 90;
      const h = 4 + rnd() * 4, w = 2 + rnd() * 3; const t = Math.floor(rnd() * 4);
      const d = t === 0 ? `M${-w} ${h}L0 ${-h}L${w} ${h}` : t === 1 ? `M0 ${-h}V${h}M${-w} 0H${w}` : t === 2 ? `M${-w} ${-h}Q${w} 0 ${-w} ${h}` : `M${-w} ${-h}L${w} ${h}M${w} ${-h}V0`;
      marks.push(`<path transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${rot.toFixed(1)})" d="${d}"/>`);
    }
    const blob = []; const M = 30; for (let i = 0; i < M; i++) { const a = i / M * Math.PI * 2; const r = 52 + (rnd() - .5) * 9 + (i % 5 === 0 ? 5 : 0); blob.push((160 + Math.cos(a) * r).toFixed(1) + ',' + (160 + Math.sin(a) * r).toFixed(1)); }
    return { marks: marks.join(''), blob: blob.join(' ') };
  })();
  // Imagem original do pentagrama (estática). Só os números mudam; ficam sobre cada hexágono, em % da imagem (alinhados em qualquer tamanho).
  const PENTA_NUM = { AGI: [49.7, 15.9], FOR: [19.8, 36.2], INT: [80.2, 36.2], PRE: [28.4, 71.6], VIG: [71.1, 71.6] };
  App.pentaSVG = function (vals, opts) {
    opts = opts || {};
    return `<div class="pimg" role="group" aria-label="Pentagrama de atributos"><img src="img/pentagrama.png" alt="" draggable="false" width="1200" height="1200">
      ${R.ATTRS.map(k => { const [x, y] = PENTA_NUM[k]; const v = vals[k]; const extra = opts.extra && opts.extra[k]; const tag = opts.act ? 'button' : 'span';
        return `<${tag} class="pv node" style="left:${x}%;top:${y}%" ${opts.act ? `data-act="${opts.act}" data-a="${k}" aria-label="Rolar ${R.ATTR_NAMES[k]} (${v})" title="Rolar ${R.ATTR_NAMES[k]}"` : `aria-label="${R.ATTR_NAMES[k]} ${v}"`}><b class="nv">${v}</b>${extra ? `<i>+${extra}</i>` : ''}</${tag}>`; }).join('')}</div>`;
  };
  // Controles de atributos: cinco cartões iguais, sempre dentro da largura disponível (sem cortes ou sobreposição)
  App.attrControls = function (vals, opts) {
    return `<div class="attrctl" role="group" aria-label="Alterar atributos">${R.ATTRS.map(a => `<div class="ac"><span class="k">${a}</span><span class="n num">${vals[a]}</span><span class="nm">${R.ATTR_NAMES[a]}</span>
      <div class="pm"><button class="pmb" data-act="${opts.act}" data-a="${a}" data-d="-1" aria-label="Diminuir ${R.ATTR_NAMES[a]}" ${opts.canDec && !opts.canDec(a) ? 'disabled' : ''}>−</button><button class="pmb" data-act="${opts.act}" data-a="${a}" data-d="1" aria-label="Aumentar ${R.ATTR_NAMES[a]}" ${opts.canInc && !opts.canInc(a) ? 'disabled' : ''}>+</button></div></div>`).join('')}</div>`;
  };
  App.pentagram = function (ch, d, ro) {
    const used = R.ATTRS.reduce((s, a) => s + Math.max(0, ch.attrs[a] - ch.attrCreation[a]), 0);
    return `<div class="penta-wrap"><div class="penta">${App.pentaSVG(d.A, { act: ro ? '' : 'roll-attr', extra: d.curses.attrTest })}</div>
      ${!ro ? `<button class="btn sm ${App.attrEdit ? 'primary' : 'outline'} penta-edit" data-act="attr-edit" aria-pressed="${App.attrEdit ? 'true' : 'false'}">${IC.pencil}<span>${App.attrEdit ? 'Concluir' : 'Editar atributos'}</span></button>` : ''}</div>
      ${App.attrEdit && !ro ? App.attrControls(ch.attrs, { act: 'attr', canDec: a => ch.attrs[a] > 0, canInc: a => ch.attrs[a] < 9 }) + `<p class="tiny muted" style="text-align:center;margin:6px 0 0">Aumentos por NEX usados: ${used} de ${d.progression.slots.attrIncreases}. Toque num atributo do pentagrama para rolar.</p>` : `<p class="tiny dim" style="text-align:center;margin:4px 0 0">${ro ? '' : 'Toque num atributo para rolar o teste.'}</p>`}
      ${Object.keys(d.curses.attrTest).length ? `<p class="tiny" style="text-align:center;color:var(--acc2)">Itens amaldiçoados: ${Object.entries(d.curses.attrTest).map(([k, v]) => `+${v} ${k} em testes`).join(', ')}</p>` : ''}`;
  };
  function bar(ch, k, cls, label, r, ro) {
    const pct = r.max > 0 ? Math.max(0, Math.min(100, r.cur / r.max * 100)) : 0;
    const tpct = r.max > 0 ? Math.min(100 - pct, r.temp / r.max * 100) : 0;
    const a = ro ? 'gm-req' : 'res-step';
    return `<div class="bar ${cls}"><div class="cap">${label}</div><div class="barrow"><button class="pm" data-act="${a}" data-k="${k}" data-v="-1" data-hold="1" aria-label="−1 ${label} (segure para repetir)">−</button><div class="track"><i class="fill" style="width:${pct}%"></i>${tpct ? `<i class="tmp" style="left:${pct}%;width:${tpct}%"></i>` : ''}
      <span class="v" role="button" tabindex="0" data-act="${ro ? '' : 'res-edit'}" data-k="${k}" title="Editar ${label}${r.temp ? ` (${r.cur} atuais + ${r.temp} temporários de ${r.max})` : ''}"><b>${r.cur}</b>${r.temp ? `<span class="tmpv" title="Pontos temporários">+${r.temp}</span>` : ''}<span class="sl">/</span><span class="mx">${r.max}</span></span></div>
      <button class="pm" data-act="${a}" data-k="${k}" data-v="1" data-hold="1" aria-label="+1 ${label} (segure para repetir)">+</button>
      ${!ro ? `<button class="tmpbtn ${r.temp ? 'on' : ''}" data-act="res-temp" data-k="${k}" title="Pontos temporários de ${label}" aria-label="Pontos temporários de ${label}">T</button>` : `<span class="tmpbtn ${r.temp ? 'on' : ''}" aria-hidden="true"></span>`}</div>
</div>`;
  }
  function status(ch, d, ro) {
    const prot = ch.inventory.filter(i => i.kind === 'protecao' && i.equipped).map(i => i.name).join(', ');
    const equip = d.defParts.filter(p => !['Base', 'Agilidade', 'Modificadores', 'Condições', 'Sobrecarregado'].includes(p[0])).reduce((s, p) => s + p[1], 0);
    const outros = d.defParts.filter(p => ['Modificadores', 'Condições', 'Sobrecarregado'].includes(p[0])).reduce((s, p) => s + p[1], 0);
    return `${App.pentagram(ch, d, ro)}
      <div class="sboxes"><div class="sb">${ro || d.mundane ? `<button class="sbv hl" ${ro ? 'disabled' : 'data-act="nex-edit"'} aria-label="NEX">${d.survivor ? 'E' + d.stage : (d.mundane ? 0 : ch.nex) + '%'}</button>` : `<label class="sbv hl nexsel" title="${d.survivor ? 'Estágio' : 'NEX'}"><select data-chg="nex" aria-label="${d.survivor ? 'Estágio' : 'NEX'}">${d.survivor ? [1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === ch.stage ? 'selected' : ''}>E${n}</option>`).join('') : R.NEX_STEPS.map(n => `<option value="${n}" ${n === ch.nex ? 'selected' : ''}>${n}%</option>`).join('')}</select><span aria-hidden="true">▾</span></label>`}<span class="sbc">${d.survivor ? 'Estágio' : 'NEX'}</span></div>
        <div class="sb"><button class="sbv" data-act="det-pelimit" aria-label="Limite de PE por turno">${d.peLimit}</button><span class="sbc">PE / turno</span></div>
        <div class="sb"><span class="sbv">${d.desloc} m <small>/ ${Math.floor(d.desloc / 1.5)} q</small></span><span class="sbc">Deslocamento</span></div></div>
      ${bar(ch, 'pv', 'vida', 'Vida', d.pv, ro)}${d.semSan ? bar(ch, 'pd', 'pd', 'Determinação', d.pd, ro) : bar(ch, 'san', 'san', 'Sanidade', d.san, ro) + bar(ch, 'pe', 'esf', 'Esforço', d.pe, ro)}
      ${d.pv.cur <= 0 && d.pv.max > 0 ? `<div class="note err small">Morrendo: três turnos assim na mesma cena = morte (LR p.88). Turnos: <b>${ch.deathTurns || 0}</b> ${!ro ? '<button class="btn sm" data-act="death" data-d="1">+1</button><button class="btn sm ghost" data-act="death" data-d="0">Zerar</button>' : ''}</div>` : ''}
      ${!d.semSan && d.san.cur <= 0 && d.san.max > 0 ? `<div class="note err small">Enlouquecendo: três turnos assim na mesma cena = insano (LR p.88).</div>` : ''}
      <div class="defrow"><button class="shield" style="border:0;background:none;color:inherit;cursor:pointer" data-act="det-defesa" title="Detalhes da Defesa"><svg viewBox="0 0 60 68"><path d="M30 3l25 9v18c0 18-11 29-25 35C16 59 5 48 5 30V12z" fill="none" stroke="#f1f1f1" stroke-width="3"/></svg><span>${d.defesa}</span></button>
        <div><div class="k">Defesa</div><div class="eq">= 10 + AGI + <b>${equip}</b> equip. + <b>${outros}</b> outros</div></div>
        <div class="minis"><div class="mini" title="Bloqueio: RD igual ao bônus de Fortitude (exige treino)"><div class="k">Bloqueio</div><span class="n">${d.bloqueio == null ? '—' : d.bloqueio}</span></div>
        <div class="mini" title="Esquiva: Defesa + bônus de Reflexos (exige treino)"><div class="k">Esquiva</div><span class="n">${d.esquiva == null ? '—' : d.esquiva}</span></div></div></div>
      <div class="kv"><span>Proteção</span><div>${esc(prot || '—')}</div></div>
      <div class="rpblock"><label class="label" for="resistText">Resistências</label><textarea id="resistText" class="restxt" data-bind="resistText" ${ro ? 'readonly' : ''} placeholder="Anote as resistências do personagem (ex.: Mental 3 pela origem; corte 5; Sangue 10…)">${esc(ch.resistText || '')}</textarea>
        <div class="label" style="margin-top:10px">Proficiências</div>${profChips(d)}</div>
      ${d.warnings.length && !ro ? `<details class="note warn" style="margin-top:12px"><summary class="small">${d.warnings.length} aviso(s) de regra</summary><ul class="small">${d.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}`;
  }

  function autoResist(d) { const o = d.origin && d.origin.fx || {}; const out = []; if (o.rdMentalInt) out.push('Mental ' + d.A.INT + ' (Eu Já Sabia)'); if (o.rd) out.push('Dano ' + o.rd + ' (' + d.origin.power + ')'); return out.join('; '); }
  // ---------- perícias ----------
  function skillsBlock(ch, d, ro) {
    const rows = Object.values(d.skills).map(s => {
      const st = ch.skills[s.id] || {};
      const marks = (s.trainedOnly ? '*' : '') + (s.carga ? '+' : '');
      return `<tr class="${s.grade > 0 ? 'tr g' + Math.min(3, s.grade) : ''}"><td><button class="rollicon" ${ro ? 'disabled' : `data-act="roll-skill" data-s="${s.id}"`} aria-label="Rolar ${esc(s.name)}">${IC.d20}</button></td>
        <td class="nm" ${ro ? '' : `data-act="det-skill" data-s="${s.id}"`} title="${esc(s.parts.map(p => p[0] + ' ' + sg(p[1])).join(' · '))}">${esc(s.name)}${marks}</td>
        <td class="at">( ${s.attr} )${s.diceMod ? `<span class="tiny" style="color:${s.diceMod > 0 ? 'var(--acc2)' : 'var(--hl)'}" title="${s.diceMod > 0 ? 'Dados extras' : 'Dados a menos (condições/penalidades)'}"> ${s.diceMod > 0 ? '+' : '−'}${Math.abs(s.diceMod)}d20</span>` : ''}</td><td class="bn">( ${s.bonus} )</td>
        <td><select class="u" ${ro ? 'disabled' : `data-bind="skills.${s.id}.grade" data-num="1"`} aria-label="Treino em ${esc(s.name)}">${[0, 1, 2, 3].map(g => `<option value="${g}" ${g === s.grade ? 'selected' : ''}>${g * 5}</option>`).join('')}</select></td>
        <td><input class="u" type="number" ${ro ? 'disabled' : `data-bind="skills.${s.id}.misc" data-num="1"`} value="${Number(st.misc) || 0}" aria-label="Outros bônus em ${esc(s.name)}"></td></tr>`;
    }).join('');
    return `<div class="skhead">PERÍCIAS</div><table class="sk"><thead><tr><th></th><th>Perícia</th><th>Dados</th><th>Bônus</th><th>Treino</th><th>Outros</th></tr></thead><tbody>${rows}</tbody></table>
<div class="sklegend"><span><i style="background:var(--g1)"></i>Treinado (+5)</span><span><i style="background:var(--g2)"></i>Veterano (+10)</span><span><i style="background:var(--g3)"></i>Expert (+15)</span></div>      <div class="legend">+ Penalidade de carga. * Somente treinada. Clique no nome para detalhes; no dado para rolar. ${d.expectedTrained != null ? `Treinadas: ${d.trainedCount}/${d.expectedTrained}.` : ''}</div>`;
  }

  App.skillTable = function (ch, d, opts) { // usado no assistente de criação
    opts = opts || {};
    const rows = Object.values(d.skills).map(s => { const auto = (ch.skills[s.id] || {}).auto || {}; const locked = auto.origem || auto.classe;
      return `<tr class="${s.grade > 0 ? 'tr g' + Math.min(3, s.grade) : ''}"><td class="nm" data-act="det-skill" data-s="${s.id}" role="button" tabindex="0" title="O que é ${esc(s.name)}?">${esc(s.name)}${s.trainedOnly ? '*' : ''}${s.carga ? '+' : ''} ${auto.origem ? '<span class="badge b-hl">origem</span>' : ''}${auto.classe ? '<span class="badge b-cu">classe</span>' : ''}</td><td class="at">( ${s.attr} )</td><td class="bn">( ${s.bonus} )</td>
      <td><select class="u" data-wbind="skills.${s.id}.grade" data-num="1" aria-label="Treino em ${esc(s.name)}" ${locked ? 'title="Treinada automaticamente; pode subir de grau, não desmarcar"' : ''}>${[0, 1, 2, 3].filter(g => !locked || g >= 1).map(g => `<option value="${g}" ${g === s.grade ? 'selected' : ''}>${g * 5}</option>`).join('')}</select></td></tr>`; }).join('');
    return `<div class="scroll" style="max-width:560px"><table class="sk"><thead><tr><th>Perícia</th><th>Dados</th><th>Bônus</th><th>Treino</th></tr></thead><tbody>${rows}</tbody></table></div><div class="sklegend"><span><i style="background:var(--g1)"></i>Treinado (+5)</span><span><i style="background:var(--g2)"></i>Veterano (+10)</span><span><i style="background:var(--g3)"></i>Expert (+15)</span></div><div class="legend">Toque no nome para ver a explicação. + Penalidade de carga. * Somente treinada. Treino: 0 destreinado, 5 treinado, 10 veterano, 15 expert.</div>`;
  };
  // ---------- acordeões ----------
  const openSet = App.openAcc = App.openAcc || new Set();
  function acc(key, head, bodyFn, right) {
    const open = openSet.has(key);
    return `<div class="acc ${open ? 'open' : ''}"><div class="hd" data-act="acc" data-k="${esc(key)}">${IC.chev}${head}<span style="margin-left:auto" class="row">${right || ''}</span></div>${open ? `<div class="bd">${bodyFn()}</div>` : ''}</div>`;
  }

  // ---------- COMBATE ----------
  function combate(ch, d, ro) {
    const q = (App.filt.combate || '').toLowerCase();
    const weapons = ch.inventory.filter(i => i.weapon && (!q || i.name.toLowerCase().includes(q)));
    const explos = ch.inventory.filter(i => i.explosive && (!q || i.name.toLowerCase().includes(q)));
    const attacks = (ch.attacks || []).filter(a => !q || a.name.toLowerCase().includes(q));
    return `<div class="filt"><input class="u" type="search" id="f_combate" data-filt="combate" placeholder="Filtrar ataques" value="${esc(App.filt.combate || '')}"></div>
      ${!ro ? `<form class="filt" data-form="quickroll"><input class="u" type="text" id="quickExpr" placeholder="Rolar dados (ex.: 2d6+1d8+5)"><button class="rollicon" aria-label="Rolar">${IC.d20}</button></form>` : ''}
      <div class="row" style="justify-content:space-between;margin:6px 0 12px"><span class="small muted">${d.ataqueEspecial ? `Ataque Especial: até ${d.ataqueEspecial.pe} PE para +${d.ataqueEspecial.bonus}` : ''}</span>${!ro ? '<button class="btn sm outline" data-act="add-attack">Novo Ataque</button>' : ''}</div>
      ${weapons.map(it => { const a = R.attackProfile(ch, D, App.hb, it, d); return acc('w:' + it.uid, `${thumb(it)}<div><div class="tt">${esc(it.name)}${it.equipped ? '' : ' <span class="tiny dim">(não equipada)</span>'}</div><div class="meta"><b>Dano:</b> <i>${esc(a.dmgDice)}${a.dmgFlat ? sg(a.dmgFlat) : ''}${a.extra.map(x => '+' + x.dice).join('')}</i> &nbsp;<b>Crítico:</b> <i>${a.threat}${a.mult !== 2 ? '/x' + a.mult : ''}</i></div></div>`,
        () => `<div class="facts">${fact('Teste', (a.dice < 1 ? '2d20 (pior)' : a.dice + 'd20') + sg(a.atk) + ' · ' + a.skillName)}${fact('Dano', a.dmgDice + (a.dmgFlat ? sg(a.dmgFlat) : '') + ' ' + (a.dtype || ''))}${a.extra.map(x => fact(x.src, '+' + x.dice + ' ' + x.type + (x.crit ? ' (multiplica no crítico)' : ''))).join('')}${fact('Crítico', a.threat + '/x' + a.mult)}${fact('Alcance', a.range || 'corpo a corpo')}${a.proficient ? '' : fact('Proficiência', 'Não proficiente: −OO')}</div>
          <p class="tiny dim">${a.atkParts.concat(a.dmgParts).map(p => esc(p[0]) + ' ' + sg(p[1])).join(' · ')}</p>
          ${!ro ? `<div class="row"><button class="btn sm primary" data-act="attack" data-u="${it.uid}">Atacar</button><button class="btn sm" data-act="damage" data-u="${it.uid}">Rolar dano</button><button class="btn sm ghost" data-act="det-item" data-u="${it.uid}">Detalhes</button></div>` : ''}`,
        !ro ? `<button class="rollicon" data-act="attack" data-u="${it.uid}" aria-label="Atacar com ${esc(it.name)}">${IC.d20}</button>` : ''); }).join('')}
      ${attacks.map(at => acc('a:' + at.uid, `<div><div class="tt">${esc(at.name)} <span class="tiny dim">personalizado</span></div><div class="meta"><b>Dano:</b> <i>${esc(at.dmg)}</i> &nbsp;<b>Crítico:</b> <i>${esc(at.threat || 20)}/x${esc(at.mult || 2)}</i></div></div>`,
        () => `<div class="facts">${fact('Perícia', (sk(d, at.skill) || {}).name || '—')}${fact('Bônus extra', sg(Number(at.bonus) || 0))}${fact('Alcance', at.range || '—')}</div>${!ro ? `<div class="row"><button class="btn sm primary" data-act="cattack" data-u="${at.uid}">Atacar</button><button class="btn sm" data-act="cdamage" data-u="${at.uid}">Rolar dano</button><button class="btn sm danger" data-act="del-attack" data-u="${at.uid}">Remover</button></div>` : ''}`,
        !ro ? `<button class="rollicon" data-act="cattack" data-u="${at.uid}" aria-label="Atacar">${IC.d20}</button>` : '')).join('')}
      ${explos.length ? `<div class="label" style="margin:14px 0 8px">Explosivos</div>` + explos.map(it => acc('x:' + it.uid, `${thumb(it)}<div><div class="tt">${esc(it.name)} <span class="tiny dim">×${it.qty}</span></div><div class="meta">${it.explosive.dmg ? `<b>Dano:</b> <i>${esc(it.explosive.dmg)}</i> &nbsp;` : ''}<b>Área:</b> <i>${esc(it.explosive.area)}</i></div></div>`,
        () => explosiveFacts(it, d) + (!ro ? `<div class="row"><button class="btn sm primary" data-act="throw" data-u="${it.uid}">Usar / arremessar</button></div>` : ''), !ro ? `<button class="rollicon" data-act="throw" data-u="${it.uid}" aria-label="Usar">${IC.d20}</button>` : '')).join('') : ''}
      ${!weapons.length && !attacks.length && !explos.length ? '<div class="empty">Sem ataques. Adicione armas no Inventário ou crie um ataque personalizado.</div>' : ''}`;
  }
  const fact = (k, v, hl) => `<div class="fact ${hl ? 'hl' : ''}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`;
  function explosiveDT(it, d) { const m = String(it.explosive.res || '').match(/DT (Agi|Int|\d+)/i); if (!m) return null; return /^\d+$/.test(m[1]) ? Number(m[1]) : d.abilityDT(m[1].toUpperCase() === 'AGI' ? 'AGI' : 'INT'); }
  function explosiveFacts(it, d) { const e = it.explosive; const dt = explosiveDT(it, d); return `<div class="facts">${e.dmg ? fact('Dano', e.dmg) : ''}${fact('Área', e.area)}${e.res ? fact('Resistência', e.res + (dt ? ` (DT ${dt})` : ''), true) : ''}${fact('Quantidade', it.qty)}</div><p class="small">${esc(e.effect || '')}</p>`; }
  function thumb(it) { const s = IC.src(it.img || IC.defaultFor(it.explosive ? 'granada' : it.kind === 'municao' ? 'municao' : it.weapon && it.weapon.kind === 'fogo' ? 'fogo' : it.kind, it.el)); return s ? `<img class="thumb" src="${s.replace(/"/g, '%22')}" alt="">` : ''; }

  // ---------- HABILIDADES ----------
  const POWER_GROUPS = [['origem', 'Habilidade de origem'], ['classe', 'Poderes de classe'], ['geral', 'Poderes gerais'], ['paranormal', 'Poderes paranormais'], ['variavel', 'Variáveis (poderes de elemento escolhido)'], ['especial', 'Habilidades especiais'], ['homebrew', 'Conteúdo homebrew']];
  function powerInfo(p) { const def = R.powerDef(p, D, App.hb) || {}; const c = p.custom || {}; return { def, name: c.name || def.name || 'Poder', desc: c.desc || def.desc || '', req: c.req || def.req || '' }; }
  // Habilidades: uma barra (filtrar · adicionar · nova) e só as categorias que têm conteúdo.
  // Marcadores de fonte: origem (verde), classe (rosa), trilha (azul), paranormal (roxo), outras (amarelo).
  const SRC_DOT = { o: 'Origem', c: 'Classe', t: 'Trilha', p: 'Poder paranormal', x: 'Outras fontes' };
  const dots = (ks) => `<span class="sdots" aria-label="Fonte: ${[...new Set(ks)].map(k => SRC_DOT[k]).join(', ')}">${[...new Set(ks)].map(k => `<i class="sd sd-${k}" title="${SRC_DOT[k]}"></i>`).join('')}</span>`;
  function powerSources(p) { const def = R.powerDef(p, D, App.hb) || {}; const k = []; const s0 = p.source || 'especial';
    if (s0 === 'origem') k.push('o'); else if (s0 === 'classe') k.push('c'); else if (s0 === 'trilha') k.push('t'); else if (s0 === 'paranormal') k.push('p'); else k.push('x');
    if ((def.type === 'paranormal' || p.transcend) && !k.includes('p')) k.push('p'); return k; }
  function habilidades(ch, d, ro) {
    const prog = d.progression; const q = (App.filt.hab || '').toLowerCase(); const showLocked = !!App.showLockedAbil;
    const match = (name, desc) => !q || String(name || '').toLowerCase().includes(q) || String(desc || '').toLowerCase().includes(q);
    const abilRows = (list, src) => list.map((a, i) => ({ a, i, ov: App.abilityOv(ch, src, a) || {} })).filter(x => (x.a.unlocked || showLocked) && match(x.ov.name || x.a.name, x.ov.desc || x.a.desc))
      .map(({ a, i, ov }) => `<div class="hrow ${a.unlocked ? '' : 'locked'}"><button class="hr-main" data-act="det-ability" data-src="${src}" data-i="${i}"><span class="hr-nex num">${esc(a.label)}</span><span class="hr-t"><b>${dots([src === 'trail' ? 't' : 'c'])}${esc(ov.name || a.name)}</b>${ov.name || ov.desc ? ' ' + App.originBadge('editado') : ''}<span class="hr-d">${esc(ov.desc || a.desc)}</span></span></button>${!ro ? `<button class="ibtn sm" data-act="ed-ability" data-src="${src}" data-i="${i}" title="Editar" aria-label="Editar ${esc(a.name)}">${IC.pencil}</button>` : ''}</div>`).join('');
    const isVar = (p) => p.source === 'paranormal' && ((R.powerDef(p, D, App.hb) || {}).fx || {}).elem === 'var';
    const powerRow = (p) => { const pi = powerInfo(p); const cost = p.cost != null && p.cost !== '' ? p.cost : ''; const el = pi.def.fx && pi.def.fx.elem && pi.def.fx.elem !== 'var' ? pi.def.fx.elem : p.elem;
      return `<div class="hrow"><button class="hr-main" data-act="det-power" data-u="${p.uid}">${p.img ? `<img class="thumb" src="${IC.src(p.img).replace(/"/g, '%22')}" alt="">` : `<span class="hr-nex num">${p.nex != null && p.nex !== '' ? esc(p.nex) + '%' : '—'}</span>`}<span class="hr-t"><b>${dots(powerSources(p))}${esc(pi.name)}</b>${el ? ` <span class="chip el-${esc(el)}">${esc(ELN[el] || el)}</span>` : ''}${p.transcend ? ' <span class="chip">Transcender</span>' : ''}${App.powerOrigin(p) !== 'oficial' ? ' ' + App.originBadge(App.powerOrigin(p)) : ''}<span class="hr-d">${esc(pi.desc)}</span></span></button>
        ${cost !== '' && !ro ? `<button class="btn sm" data-act="use-power" data-u="${p.uid}">Usar · ${esc(cost)} PE</button>` : ''}${!ro ? `<button class="ibtn sm" data-act="ed-power" data-u="${p.uid}" title="Editar" aria-label="Editar ${esc(pi.name)}">${IC.pencil}</button>` : ''}</div>`; };
    const groups = [];
    if (d.cls) { const rows = abilRows(prog.class, 'class'); if (rows) groups.push([`Habilidades de classe · ${esc(d.cls.name)}`, rows]); }
    if (d.trail) { const rows = abilRows(prog.trail, 'trail'); if (rows) groups.push([`Trilha · ${esc(d.trail.name)}`, (d.trail.special ? `<p class="tiny" style="color:var(--hl);margin:0 0 6px">${esc(d.trail.special)}</p>` : '') + rows]); }
    const nPow = (ch.powers || []).filter(p => ['classe', 'geral'].includes(p.source)).length;
    for (const [g, title] of POWER_GROUPS) {
      const ps = (ch.powers || []).filter(p => g === 'variavel' ? isVar(p) : (p.source || 'especial') === g && !(g === 'paranormal' && isVar(p))).filter(p => { const pi = powerInfo(p); return match(pi.name, pi.desc); });
      if (ps.length) groups.push([title + (g === 'classe' ? ` <span class="muted">· ${nPow}/${prog.slots.classPowers} poderes</span>` : ''), ps.map(powerRow).join('')]);
    }
    const locked = (prog.class || []).concat(prog.trail || []).filter(a => !a.unlocked).length;
    return `<div class="filt"><input class="u" type="search" id="f_hab" data-filt="hab" placeholder="Filtrar habilidades" value="${esc(App.filt.hab || '')}">${!ro ? '<button class="btn sm primary" data-act="hab-add">Adicionar</button><button class="btn sm outline" data-act="hab-new">Nova habilidade</button>' : ''}</div>
      ${groups.length ? `<div class="sdlegend">${Object.entries(SRC_DOT).map(([k, l]) => `<span><i class="sd sd-${k}"></i>${l}</span>`).join('')}</div>` : ''}
      ${groups.map(([t, html]) => `<section class="hgroup"><h4>${t}</h4>${html}</section>`).join('') || `<div class="empty">${q ? 'Nenhuma habilidade com esse nome.' : 'Nenhuma habilidade ainda.'}</div>`}
      ${locked ? `<button class="btn sm ghost" data-act="hab-locked" style="margin-top:6px">${showLocked ? 'Ocultar' : 'Mostrar'} habilidades ainda bloqueadas (${locked})</button>` : ''}`;
  }

  // ---------- RITUAIS ----------
  // Ritual "variável": pertence a mais de um elemento (o elemento é escolhido ao aprender/conjurar).
  const ritVariable = (def) => (def.el || []).length !== 1 || (def.el || [])[0] === 'var';
  App.ritVariable = ritVariable;
  const ritOpen = App.ritOpen = App.ritOpen || new Set();
  function ritRow(ch, d, r, def, ro) {
    const vari = ritVariable(def); const el = r.el || (def.el || [])[0]; const rc = R.ritualCost(ch, D, App.hb, r, null, d);
    const img = r.img || (vari ? '' : IC.defaultFor('ritual', el)); const src = img ? IC.src(img) : '';
    return `<div class="acc rit"><div class="hd" data-act="det-ritual" data-u="${r.uid}">${src ? `<img class="thumb" src="${src.replace(/"/g, '%22')}" alt="">` : ''}<div><div class="tt">${esc(def.name)}</div><div class="meta">${vari ? `<span class="chip">Variável</span> ` : `<span class="chip el-${esc(el)}">${esc(ELN[el] || el)} ${def.circ}º</span> `}<b>Custo:</b> <i>${rc.cost} PE</i> &nbsp;<b>Execução:</b> <i>${esc(def.exec || '—')}</i> &nbsp;<b>Alcance:</b> <i>${esc(def.range || '—')}</i></div></div>
      <span style="margin-left:auto" class="row">${App.ritualOrigin(r) !== 'oficial' ? App.originBadge(App.ritualOrigin(r)) : ''}${!ro ? `<button class="btn sm primary" data-act="cast" data-u="${r.uid}">Conjurar</button><button class="ibtn" data-act="ed-ritual" data-u="${r.uid}" title="Editar" aria-label="Editar ${esc(def.name)}">${IC.pencil}</button>` : ''}</span></div></div>`;
  }
  // Indicador discreto do limite (o cálculo continua automático: classe, NEX, trilha e poderes).
  function ritualBudgetBlock(ch, d, ro) {
    const b = R.ritualBudget(ch, D, App.hb, d);
    return `<div class="ritlimit ${b.free < 0 ? 'over' : ''}"><span><span class="muted">Rituais</span> <b class="num">${b.known} / ${b.total}</b></span><span class="sep"></span><span><span class="muted">Espaços</span> <b class="num">${Math.max(0, b.free)}</b></span><span class="sep"></span><span><span class="muted">DT</span> <b class="num">${d.ritualDTBase}</b></span><span class="sep"></span><span><span class="muted">Limite de PE</span> <b class="num">${d.ritualPeLimit}</b></span>${d.maxCircle != null ? `<span class="sep"></span><span><span class="muted">Círculo máx.</span> <b class="num">${d.maxCircle}º</b></span>` : ''}
      <details class="rl-how"><summary title="Como o limite foi calculado">?</summary><div class="rl-pop">${b.parts.length ? `<ul class="small">${b.parts.map(p => `<li><b>${esc(p[0])}:</b> +${p[1]} <span class="muted">${esc(p[2])}</span></li>`).join('')}</ul>` : '<p class="small muted">Sem fontes de rituais. Ocultistas aprendem pela classe; outras classes, pelo poder Aprender Ritual (até Intelecto rituais) ou por trilhas.</p>'}
        ${b.free < 0 ? `<p class="small" style="color:var(--hl)">${-b.free} ritual(is) acima do limite. Confira com o mestre.</p>` : ''}
        ${!ro ? `<label class="f" style="max-width:240px;margin-top:6px">Ajuste manual (mestre, selos, estudo)<input type="number" data-bind="ritualExtra" data-num="1" value="${Number(ch.ritualExtra) || 0}"></label>` : ''}
        <p class="tiny dim" style="margin:6px 0 0">LR p.32, 34-35, 114, 126; SaH p.108.</p></div></details></div>`;
  }
  // Rituais: Elemento (Conhecimento, Sangue, Morte, Energia, Medo) → Círculo → ordem alfabética. Seções recolhíveis; Variáveis à parte.
  const RIT_EL_ORDER = ['conhecimento', 'sangue', 'morte', 'energia', 'medo'];
  App.ritClosed = App.ritClosed || new Set();
  function rituais(ch, d, ro) {
    const q = (App.filt.rituais || '').toLowerCase(); const C = App.ritClosed;
    const all = (ch.rituals || []).map(r => ({ r, def: R.ritualDef(r, D, App.hb) || r.custom || {} })).filter(x => x.def.name && (!q || x.def.name.toLowerCase().includes(q)));
    const abc = (a, b) => a.def.name.localeCompare(b.def.name, 'pt-BR');
    const open = (k) => q || !C.has(k);
    const els = RIT_EL_ORDER.map(el => {
      const mine = all.filter(x => !ritVariable(x.def) && x.def.el[0] === el); if (!mine.length) return '';
      const kE = 'e:' + el;
      const circles = [1, 2, 3, 4].map(c => { const rs = mine.filter(x => Number(x.def.circ) === c).sort(abc); if (!rs.length) return ''; const kC = `c:${el}:${c}`;
        return `<div class="rcirc ${open(kC) ? 'open' : ''}"><button class="rc-hd" data-act="rit-tog" data-k="${kC}" aria-expanded="${open(kC)}">${IC.chev}<b>${c}º círculo</b><span class="cnt">${rs.length}</span></button>${open(kC) ? `<div class="rc-bd">${rs.map(x => ritRow(ch, d, x.r, x.def, ro)).join('')}</div>` : ''}</div>`; }).join('');
      return `<section class="relem el-${el} ${open(kE) ? 'open' : ''}"><button class="re-hd" data-act="rit-tog" data-k="${kE}" aria-expanded="${open(kE)}">${IC.el(el)}<b>${esc(ELN[el])}</b><span class="cnt">${mine.length}</span>${IC.chev}</button>${open(kE) ? `<div class="re-bd">${circles}</div>` : ''}</section>`;
    }).join('');
    const vari = all.filter(x => ritVariable(x.def)).sort(abc);
    const varSec = vari.length ? `<section class="relem el-var ${open('e:var') ? 'open' : ''}"><button class="re-hd" data-act="rit-tog" data-k="e:var" aria-expanded="${open('e:var')}"><span class="elic var" aria-hidden="true">?</span><b>Variáveis</b><span class="cnt">${vari.length}</span>${IC.chev}</button>${open('e:var') ? `<div class="re-bd"><p class="tiny muted" style="margin:0 0 6px">Rituais de mais de um elemento. Ficam fora da organização por elemento e não usam símbolo.</p>${vari.map(x => ritRow(ch, d, x.r, x.def, ro)).join('')}</div>` : ''}</section>` : '';
    return `<div class="filt"><input class="u" type="search" id="f_rituais" data-filt="rituais" placeholder="Pesquisar ritual" value="${esc(App.filt.rituais || '')}">${!ro ? '<button class="btn sm primary" data-act="add-ritual">Adicionar</button><button class="btn sm outline" data-act="new-ritual">Personalizado</button>' : ''}</div>
      ${ritualBudgetBlock(ch, d, ro)}
      ${all.length ? `<div class="rtree">${els}${varSec}</div>` : `<div class="empty">${(ch.rituals || []).length ? 'Nenhum ritual com esse nome.' : 'Nenhum ritual conhecido.'}</div>`}`;
  }

  // ---------- INVENTÁRIO ----------
  App.itemCategory = function (it) { let c = Number(it.cat) || 0; c += (it.mods || []).length; const n = (it.curses || []).length; if (n) c += 2 + (n - 1); c -= Number(it.catReduce) || 0; return Math.max(0, c); };
  function inventario(ch, d, ro) {
    const cnt = [0, 0, 0, 0, 0]; for (const it of ch.inventory) { const c = App.itemCategory(it); if (c >= 1 && c <= 4) cnt[c] += Math.max(1, Number(it.qty) || 1); }
    const lim = d.patente.limits; const q = (App.filt.inv || '').toLowerCase();
    const items = ch.inventory.filter(i => !q || i.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    const box = (v, bad) => `<span class="box" ${bad ? 'style="border-color:var(--danger);color:#ffb3b3"' : ''}>${esc(v)}</span>`;
    return `<div class="filt"><input class="u" type="search" id="f_inv" data-filt="inv" placeholder="Filtrar itens" value="${esc(App.filt.inv || '')}">${!ro ? '<button class="btn primary" data-act="add-item" data-t="armas">Adicionar</button>' : ''}</div>
      <div class="invhead"><span class="label">Pontos de prestígio</span><div class="row">${ro ? box(ch.prestige || 0) : `<input class="u" type="number" style="width:70px" data-bind="prestige" data-num="1" value="${Number(ch.prestige) || 0}">`}<span class="label" style="margin-left:10px">Patente</span>${ro ? `<span class="box hlbox" style="padding:0 12px">${esc(d.patente.name)}</span>` : `<select class="patsel" id="patSel" data-bind="patenteOverride" aria-label="Patente">${[['', `Automática pelos PP (${esc(d.patenteAuto ? d.patenteAuto.name : d.patente.name)})`]].concat((D.patentes || []).map(p => [p.name, `${p.name} (${p.pp}+ PP)`])).map(o => `<option value="${esc(o[0])}" ${(ch.patenteOverride || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`}</div>
        ${d.patenteWarn ? `<span></span><div class="tiny" style="color:var(--hl)">${esc(d.patenteWarn)}</div>` : ''}
        <span class="label">Limite de itens (I–IV)</span><div class="row">${lim.map(v => box(v)).join('')}</div>
        <span class="label">No inventário</span><div class="row">${[1, 2, 3, 4].map(c => box(cnt[c], cnt[c] > lim[c - 1])).join('')}</div>
        <span class="label">Limite de crédito</span><div class="row"><span class="box" style="padding:0 12px">${esc(d.patente.credit)}</span><span class="label" style="margin-left:10px">Carga</span>${box(d.carga.used, d.carga.over)}<span class="muted">/</span>${box(d.carga.cap)}<span class="tiny muted">máx. ${d.carga.max}</span></div></div>
      ${d.carga.over ? '<div class="note warn small" style="margin-bottom:10px">Sobrecarregado: −5 na Defesa e em perícias de carga, −3m de deslocamento (LR p.53).</div>' : ''}
      ${!ro ? `<div class="row" style="margin-bottom:12px"><span class="label">Novo</span>${[['armas', 'Arma'], ['municoes', 'Munição'], ['protecoes', 'Proteção'], ['geral', 'Geral'], ['amaldicoados', 'Item Amald.']].map(([t, l]) => `<button class="btn sm outline" data-act="add-item" data-t="${t}">${l}</button>`).join('')}<button class="btn sm ghost" data-act="add-custom-item">Personalizado</button></div>` : ''}
      ${items.map(it => itemAcc(ch, it, d, ro)).join('') || '<div class="empty">Inventário vazio.</div>'}`;
  }
  function itemMeta(ch, it, d) {
    if (it.weapon) { const a = R.attackProfile(ch, D, App.hb, it, d); return `<b>Dano:</b> <i>${esc(a.dmgDice)}${a.dmgFlat ? sg(a.dmgFlat) : ''}</i> &nbsp;<b>Crítico:</b> <i>${a.threat}/x${a.mult}</i> &nbsp;<b>Categoria:</b> <i>${CAT[App.itemCategory(it)]}</i>`; }
    if (it.armor) return `<b>Defesa:</b> <i>+${it.armor.def}</i> &nbsp;<b>Categoria:</b> <i>${CAT[App.itemCategory(it)]}</i> &nbsp;<b>Espaços:</b> <i>${R.itemSpaces(it)}</i>`;
    return `<b>Categoria:</b> <i>${CAT[App.itemCategory(it)]}</i> &nbsp;<b>Espaços:</b> <i>${R.itemSpaces(it)}</i>${it.qty > 1 ? ` &nbsp;<b>Qtd.:</b> <i>${it.qty}</i>` : ''}`;
  }
  function itemAcc(ch, it, d, ro) {
    const canEquip = it.weapon || it.armor || it.kind === 'amaldicoado' || it.kind === 'geral' || it.kind === 'paranormal';
    const on = it.equipped || it.wielded;
    return `<div class="acc k-${esc(it.kind || 'custom')} ${openSet.has('i:' + it.uid) ? 'open' : ''}"><div class="hd" data-act="acc" data-k="i:${it.uid}">${IC.chev}${thumb(it)}<div><div class="tt">${esc(it.name)}${(it.curses || []).length ? ' <span class="chip el-sangue">amaldiçoado</span>' : ''} ${App.itemOrigin(it) !== 'oficial' ? App.originBadge(App.itemOrigin(it)) : ''}</div><div class="meta">${itemMeta(ch, it, d)}</div></div>
      <span style="margin-left:auto" class="row">${!ro ? `<button class="ibtn" data-act="ed-item" data-u="${it.uid}" title="Editar" aria-label="Editar ${esc(it.name)}">${IC.pencil}</button>` : ''}${canEquip && !ro ? `<button class="ibtn" data-act="equip" data-u="${it.uid}" title="${on ? 'Equipado/em uso' : 'Equipar/usar'}" style="color:${on ? 'var(--acc2)' : 'var(--dim)'}">${on ? IC.check : IC.box}</button>` : ''}</span></div>
      ${openSet.has('i:' + it.uid) ? `<div class="bd">${itemView(ch, it, d, ro)}</div>` : ''}</div>`;
  }
  // Visualização do item: só o que é relevante. Modificações/maldições aparecem apenas quando existem, separadas da descrição original.
  function itemView(ch, it, d, ro) {
    const f = [fact('Categoria', CAT[App.itemCategory(it)], true), fact('Espaços', R.itemSpaces(it))];
    if (Number(it.qty) !== 1) f.push(fact('Quantidade', it.qty));
    if (it.weapon) { const a = R.attackProfile(ch, D, App.hb, it, d); f.push(fact('Dano', a.dmgDice + (a.dmgFlat ? sg(a.dmgFlat) : '') + a.extra.map(x => ' +' + x.dice + ' ' + x.type).join(''), true), fact('Crítico', a.threat + '/x' + a.mult), fact('Alcance', a.range || 'corpo a corpo'), fact('Teste', (a.dice < 1 ? '2d20↓' : a.dice + 'd20') + sg(a.atk))); if (a.dtype) f.push(fact('Tipo de dano', a.dtype)); }
    if (it.armor) f.push(fact('Defesa', '+' + it.armor.def, true), it.armor.rd ? fact('RD', it.armor.rd) : '', it.armor.pen ? fact('Penalidade', it.armor.pen) : '');
    if (it.explosive) { const dt = explosiveDT(it, d); if (it.explosive.dmg) f.push(fact('Dano', it.explosive.dmg, true)); f.push(fact('Área', it.explosive.area || '—'), it.explosive.res ? fact('Resistência', it.explosive.res + (dt ? ` (DT ${dt})` : '')) : ''); }
    if (it.kind === 'municao' && (it.ammoFor || it.props)) f.push(fact('Munição', [it.ammoFor, it.props].filter(Boolean).join(' · ')));
    const mods = (it.mods || []).map(id => { const m = App.modText(it, findMod(id) || { id, name: id, desc: '' }); return `<li><span class="fx-k">Modificação</span><b>${esc(m.name)}</b> — ${esc(m.desc)}${!ro ? ` <button class="ibtn sm" data-act="ed-mod" data-u="${it.uid}" data-id="${esc(id)}" title="Editar texto" aria-label="Editar ${esc(m.name)}">${IC.pencil}</button>` : ''}</li>`; });
    const curses = (it.curses || []).map(id => { const c = App.curseText(it, findCurse(id) || { id, name: id, desc: '' }); return `<li><span class="fx-k cur">Maldição</span><span class="chip el-${esc(c.el)}">${esc(c.name)}</span> ${esc(c.desc || '')}${!ro ? ` <button class="ibtn sm" data-act="ed-curse" data-u="${it.uid}" data-id="${esc(id)}" title="Editar texto" aria-label="Editar ${esc(c.name)}">${IC.pencil}</button>` : ''}</li>`; });
    const cust = (it.custMods || []).map(m => `<li><span class="fx-k">Propriedade</span><b>${esc(m.name)}</b> — ${esc(m.effect)}</li>`);
    const price = (it.curses || []).length ? `<p class="tiny" style="color:var(--hl);margin:6px 0 0">Preço da maldição: ${[...new Set((it.curses || []).map(id => (findCurse(id) || {}).el).filter(Boolean))].map(el => esc((D.cursePrice[el] || {}).desc || '')).join(' ')}</p>` : '';
    const fxList = mods.concat(curses, cust);
    return `<div class="facts">${f.filter(Boolean).join('')}</div>
      ${it.desc ? `<div class="idesc"><span class="label">Descrição</span><p class="small" style="white-space:pre-wrap;margin:4px 0 0">${esc(it.desc)}</p></div>` : ''}
      ${it.explosive && it.explosive.effect ? `<p class="small">${esc(it.explosive.effect)}</p>` : ''}
      ${fxList.length ? `<div class="fxbox"><span class="label">Efeitos adicionais</span><ul>${fxList.join('')}</ul>${price}</div>` : ''}
      ${it.notes ? `<p class="small muted"><b>Observações:</b> ${esc(it.notes)}</p>` : ''}
      ${!ro ? `<div class="row" style="margin-top:10px"><button class="btn sm primary" data-act="ed-item" data-u="${it.uid}">Editar${fxList.length ? '' : ' / adicionar modificações'}</button><button class="btn sm" data-act="det-item" data-u="${it.uid}">Detalhes</button><button class="btn sm" data-act="img-item" data-u="${it.uid}">Imagem</button>${it.weapon ? `<button class="btn sm" data-act="attack" data-u="${it.uid}">Atacar</button>` : ''}${it.explosive ? `<button class="btn sm" data-act="throw" data-u="${it.uid}">Usar</button>` : ''}<button class="btn sm ghost" data-act="dup-item" data-u="${it.uid}">Duplicar</button><button class="btn sm danger" data-act="del-item" data-u="${it.uid}">Remover</button></div>` : ''}`;
  }
  function itemEditor(ch, it, d, ro) {
    const b = (k, v, t, ex) => `<label class="f">${esc(k)}<input type="${t || 'text'}" data-ibind="${it.uid}.${v}" value="${esc(App.getPath(it, v) == null ? '' : App.getPath(it, v))}" ${ex || ''} ${ro ? 'disabled' : ''}></label>`;
    const w = it.weapon, a = it.armor, ex = it.explosive;
    const want = w ? ['todas', w.kind === 'fogo' ? 'fogo' : 'cac_disparo', 'arma'] : a ? ['protecao'] : it.kind === 'municao' ? ['municao'] : ex ? ['granada'] : ['acessorio'];
    const seenM = new Set(); const mods = allMods().filter(m => want.includes(m.for_) && !seenM.has(m.id) && seenM.add(m.id));
    const curseOn = w ? 'arma' : a ? 'protecao' : ['geral', 'equip'].includes(it.kind) ? 'acessorio' : null;
    const curses = curseOn ? allCurses().filter(c => c.on === curseOn) : [];
    return `<div class="row" style="margin-bottom:8px">${!ro ? `<button class="btn sm primary" data-act="ed-item" data-u="${it.uid}">Editar</button><button class="btn sm" data-act="det-item" data-u="${it.uid}">Ver detalhes</button><button class="btn sm" data-act="img-item" data-u="${it.uid}">Imagem</button>` : ''}</div>
      <div class="grid g4">${b('Nome', 'name')}${b('Categoria base', 'cat', 'number', 'min="0" max="4" data-num="1"')}${b('Espaços', 'spaces', 'number', 'step="0.25" min="0" data-num="1"')}${b('Quantidade', 'qty', 'number', 'min="0" data-num="1"')}${b('Peso', 'weight')}
        <label class="f">Categoria do inventário<select data-ibind="${it.uid}.kind" ${ro ? 'disabled' : ''}>${[['arma', 'Arma'], ['municao', 'Munição'], ['protecao', 'Proteção'], ['equip', 'Equipamento'], ['geral', 'Item geral'], ['granada', 'Explosivo/granada'], ['paranormal', 'Item paranormal'], ['amaldicoado', 'Item amaldiçoado'], ['custom', 'Personalizado']].map(o => `<option value="${o[0]}" ${it.kind === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
        <label class="chk small" style="align-self:end"><input type="checkbox" data-ibind="${it.uid}.carried" ${it.carried !== false ? 'checked' : ''} ${ro ? 'disabled' : ''}> Conta na carga</label></div>
      ${w ? `<div class="label" style="margin:12px 0 6px">Arma</div><div class="grid g4">${b('Dano base', 'weapon.dmg')}${b('Margem de ameaça', 'weapon.threat', 'number', 'min="2" max="20" data-num="1"')}${b('Multiplicador', 'weapon.mult', 'number', 'min="2" data-num="1"')}${b('Alcance', 'weapon.range')}${b('Tipo de dano', 'weapon.dtype')}
        <label class="f">Tipo<select data-ibind="${it.uid}.weapon.kind" ${ro ? 'disabled' : ''}>${[['cac', 'Corpo a corpo'], ['disparo', 'Disparo'], ['fogo', 'Arma de fogo'], ['arremesso', 'Arremesso']].map(o => `<option value="${o[0]}" ${w.kind === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
        <label class="f">Empunhadura<select data-ibind="${it.uid}.weapon.grip" ${ro ? 'disabled' : ''}>${[['leve', 'Leve'], ['uma', 'Uma mão'], ['duas', 'Duas mãos']].map(o => `<option value="${o[0]}" ${w.grip === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
        <label class="f">Proficiência<select data-ibind="${it.uid}.weapon.prof" ${ro ? 'disabled' : ''}>${[['simples', 'Simples'], ['taticas', 'Táticas'], ['pesadas', 'Pesadas']].map(o => `<option value="${o[0]}" ${w.prof === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
        ${b('Munição', 'weapon.ammo')}${ch.settings.optional.contagem_municao ? b('Munição restante', 'weapon.ammoCount', 'number', 'data-num="1"') : ''}${b('Bônus de ataque', 'weapon.atkBonus', 'number', 'data-num="1"')}${b('Bônus de dano', 'weapon.dmgBonus', 'number', 'data-num="1"')}</div>` : ''}
      ${a ? `<div class="label" style="margin:12px 0 6px">Proteção</div><div class="grid g4"><label class="f">Tipo<select data-ibind="${it.uid}.armor.type" ${ro ? 'disabled' : ''}>${[['leve', 'Leve'], ['pesada', 'Pesada'], ['escudo', 'Escudo']].map(o => `<option value="${o[0]}" ${a.type === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>${b('Defesa', 'armor.def', 'number', 'data-num="1"')}${b('Penalidade', 'armor.pen', 'number', 'data-num="1"')}${b('Resistência a dano', 'armor.rd')}</div>` : ''}
      ${ex ? `<div class="label" style="margin:12px 0 6px">Explosivo</div><div class="grid g4">${b('Dano', 'explosive.dmg')}${b('Área/alcance', 'explosive.area')}${b('Resistência', 'explosive.res')}${b('Efeito', 'explosive.effect')}</div>` : ''}
      ${it.kind === 'municao' ? `<div class="label" style="margin:12px 0 6px">Munição</div><div class="grid g2">${b('Usada por', 'ammoFor')}${b('Propriedades', 'props')}</div>` : ''}
      ${mods.length ? `<div class="label" style="margin:12px 0 6px">Modificações (+I de categoria cada)</div><div class="col">${mods.map(m0 => { const m = App.modText(it, m0); const on = (it.mods || []).includes(m.id); return `<div class="row" style="gap:4px;flex-wrap:nowrap;align-items:flex-start"><label class="chk small grow"><input type="checkbox" data-imod="${it.uid}" value="${esc(m.id)}" ${on ? 'checked' : ''} ${ro ? 'disabled' : ''}><span><b>${esc(m.name)}</b> — ${esc(m.desc)} ${m0.book === 'homebrew' ? App.originBadge('homebrew') : ''}${(it.modOv || {})[m.id] ? App.originBadge('editado') : ''}</span></label>${on && !ro ? `<button class="ibtn" data-act="ed-mod" data-u="${it.uid}" data-id="${esc(m.id)}" title="Editar modificação" aria-label="Editar ${esc(m.name)}">${IC.pencil}</button>` : ''}</div>`; }).join('')}</div>` : ''}${!ro ? `<button class="btn sm ghost" style="margin-top:6px" data-act="new-mod" data-u="${it.uid}">Nova modificação personalizada</button>` : ''}
      ${curses.length || (it.curses || []).length ? `<div class="label" style="margin:12px 0 6px">Maldições (1ª +II de categoria, demais +I)</div>${(it.curses || []).map(id => { const c = App.curseText(it, findCurse(id) || { id, name: id, desc: '' }); return `<div class="row small" style="margin:4px 0"><span class="chip el-${esc(c.el)}">${esc(c.name)}</span><span class="muted grow">${esc(c.desc || '')} ${(it.curseOv || {})[id] ? App.originBadge('editado') : ''}</span>${!ro ? `<button class="ibtn" data-act="ed-curse" data-u="${it.uid}" data-id="${esc(id)}" title="Editar maldição" aria-label="Editar ${esc(c.name)}">${IC.pencil}</button><button class="btn sm ghost" data-act="rm-curse" data-u="${it.uid}" data-c="${esc(id)}">Remover</button>` : ''}</div>`; }).join('')}
        ${!ro && curses.length ? `<select data-icurse="${it.uid}" style="max-width:340px;margin-top:6px"><option value="">Adicionar maldição…</option>${curses.filter(c => !(it.curses || []).includes(c.id)).map(c => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(ELN[c.el] || 'variável')})</option>`).join('')}</select>` : ''}
        ${!ro && curseOn ? `<button class="btn sm ghost" style="margin-top:6px" data-act="new-curse" data-u="${it.uid}">Nova maldição personalizada</button>` : ''}${(it.curses || []).length ? `<p class="tiny" style="color:var(--warn);margin-top:6px">Preço da maldição (LR p.144): ${[...new Set((it.curses || []).map(id => (findCurse(id) || {}).el).filter(Boolean))].map(el => esc((D.cursePrice[el] || {}).desc || '')).join(' ')}</p>` : ''}` : ''}
      <div class="label" style="margin:12px 0 6px">Modificações e propriedades personalizadas</div>
      ${(it.custMods || []).map((m, i) => `<div class="row small" style="margin:4px 0"><b>${esc(m.name)}</b><span class="muted grow">${esc(m.effect)}</span>${!ro ? `<button class="btn sm ghost" data-act="rm-custmod" data-u="${it.uid}" data-i="${i}">Remover</button>` : ''}</div>`).join('') || '<div class="tiny dim">Nenhuma.</div>'}
      ${!ro ? `<button class="btn sm ghost" data-act="add-custmod" data-u="${it.uid}">Adicionar propriedade</button>` : ''}
      <div class="grid g2" style="margin-top:10px"><label class="f">Bônus em perícia (ex.: percepcao:2)<input type="text" data-ibonus="${it.uid}" value="${esc(Object.entries(it.skillBonus || {}).map(([k, v]) => k + ':' + v).join(', '))}" ${ro ? 'disabled' : ''}></label>${b('Categoria reduzida por habilidades', 'catReduce', 'number', 'data-num="1"')}</div>
      <label class="f" style="margin-top:8px">Descrição<textarea data-ibind="${it.uid}.desc" style="min-height:60px" ${ro ? 'disabled' : ''}>${esc(it.desc || '')}</textarea></label>
      <label class="f" style="margin-top:8px">Observações<textarea data-ibind="${it.uid}.notes" style="min-height:50px" ${ro ? 'disabled' : ''}>${esc(it.notes || '')}</textarea></label>
      ${!ro ? `<div class="row" style="margin-top:8px">${w ? `<button class="btn sm primary" data-act="attack" data-u="${it.uid}">Atacar</button>` : ''}${ex ? `<button class="btn sm primary" data-act="throw" data-u="${it.uid}">Usar</button>` : ''}<button class="btn sm" data-act="dup-item" data-u="${it.uid}">Duplicar</button><button class="btn sm danger" data-act="del-item" data-u="${it.uid}">Remover</button></div>` : ''}`;
  }

  // catálogo de itens (estilo CRIS)
  function catalog(t, ch) {
    const own = App.catalogOwn;
    const src = (list, hb) => own ? (hb || []) : list;
    const books = (x) => x.book === 'sah' ? 'SaH' : x.book === 'homebrew' ? 'Homebrew' : 'LR';
    if (t === 'armas') return src(D.weapons.filter(w => w.book !== 'sah' || ch.settings.sah !== false), App.hb.weapons).map(w => ({ key: 'w:' + w.id, name: w.name, sub: `${{ simples: 'Armas Simples', taticas: 'Armas Táticas', pesadas: 'Armas Pesadas' }[w.prof]} - ${{ cac: 'Corpo a Corpo', disparo: 'Arma de Disparo', fogo: 'Arma de Fogo', arremesso: 'Arremesso' }[w.kind]} - ${{ leve: 'Leve', uma: 'Uma Mão', duas: 'Duas Mãos' }[w.grip]}`, meta: [['Dano', w.dmg], ['Crítico', (w.threat < 20 ? w.threat + '/' : '') + 'x' + w.mult], ['Categoria', CAT[w.cat]], ['Espaços', w.spaces], ['Alcance', w.range], ['Tipo', w.dtype], ['Munição', w.ammo]], desc: w.desc || '', book: books(w) }));
    if (t === 'municoes') return src(D.gear.filter(g => g.ammo), (App.hb.gear || []).filter(g => /muni/i.test(g.group || ''))).map(g => ({ key: 'g:' + g.id, name: g.name, sub: g.ammo || '', meta: [['Categoria', CAT[g.cat]], ['Espaços', g.spaces]], book: books(g) }));
    if (t === 'protecoes') return src(D.armor, App.hb.armor).map(a => ({ key: 'a:' + a.id, name: a.name, sub: { leve: 'Proteção leve', pesada: 'Proteção pesada', escudo: 'Escudo' }[a.type] || 'Proteção', meta: [['Defesa', '+' + (a.def_ != null ? a.def_ : a.def)], ['Categoria', CAT[a.cat]], ['Espaços', a.spaces]], desc: a.desc || '', book: books(a) }));
    if (t === 'geral') return src(D.gear.filter(g => !g.ammo && (g.book !== 'sah' || ch.settings.sah !== false)).concat(D.paranormalItems.map(p => Object.assign({ group: 'Paranormal', _p: true }, p))), (App.hb.gear || []).filter(g => !/muni/i.test(g.group || ''))).map(g => ({ key: (g._p ? 'p:' : 'g:') + g.id, name: g.name, sub: g.group || '', meta: [['Categoria', CAT[g.cat]], ['Espaços', g.spaces]].concat(g.explosive ? [['Dano', g.explosive.dmg || '—'], ['Área', g.explosive.area]] : []), desc: g.desc || (g.explosive ? g.explosive.effect : ''), book: books(g) }));
    if (t === 'amaldicoados') return src(ch.settings.sah !== false ? D.cursedItems : [], App.hb.cursed).map(c => ({ key: 'c:' + c.id, name: c.name, sub: ELN[c.el] || '', meta: [['Categoria', CAT[c.cat]], ['Espaços', c.spaces]], desc: c.desc || (c.book === 'sah' ? 'Efeito descrito em Sobrevivendo ao Horror.' : ''), book: books(c) }));
    return [];
  }
  const CAT_TABS = [['armas', 'Armas'], ['municoes', 'Munições'], ['protecoes', 'Proteções'], ['geral', 'Geral'], ['amaldicoados', 'Amaldiçoados']];
  // texto revisado do conteúdo oficial que originou um item do inventário (fonte central: js/revisao.js)
  App.revOfItem = function (it) { const k = App.itemSrcKey && App.itemSrcKey(it); if (!k) return null; const src = catSource({ key: k }); return src && src.rev ? src.rev : null; };
  function catSource(x) { const [t, id] = x.key.split(':'); const pool = { w: D.weapons.concat(App.hb.weapons || []), a: D.armor.concat(App.hb.armor || []), g: D.gear.concat(App.hb.gear || []), p: D.paranormalItems, c: D.cursedItems.concat(App.hb.cursed || []) }[t] || []; return pool.find(i => i.id === id) || {}; }
  function addToInventory(ch, key, qty) {
    const it = itemFromKey(key, ch); if (!it) return; it.qty = Math.max(1, Number(qty) || 1); ch.inventory.push(it); save(ch); App.render();
    App.toast(`${it.name}${it.qty > 1 ? ' ×' + it.qty : ''} adicionado ao inventário. Use o lápis para editar.`);
  }
  // Catálogo em cartões: busca, categorias, detalhes antes de adicionar e quantidade.
  function addItemModal(t) {
    const { ch } = current(); App.catTab = t || App.catTab || 'armas';
    const card = (x) => { const src = catSource(x); const img = src.img ? IC.src(src.img) : ''; const desc = (x.desc || (x.sub && !/ - /.test(x.sub) ? '' : '') || '').trim();
      return `<article class="icard t-${App.catTab}">${img ? `<img class="ic-img" src="${img.replace(/"/g, '%22')}" alt="">` : ''}<button class="ic-body" data-cat-det="${esc(x.key)}" aria-label="Detalhes de ${esc(x.name)}"><span class="ic-n">${esc(x.name)}</span><span class="ic-s">${esc(x.sub || '')}</span>
        ${desc ? `<span class="ic-d">${esc(desc.length > 110 ? desc.slice(0, 108) + '…' : desc)}</span>` : ''}
        <span class="ic-m">${x.meta.filter(z => z[1] !== '' && z[1] != null).slice(0, 4).map(z => `<span><i>${esc(z[0])}</i> ${esc(z[1])}</span>`).join('')}</span></button>
        <div class="ic-f"><span class="tiny dim">${x.book}</span><button class="btn sm ghost" data-cat-det="${esc(x.key)}">Detalhes</button><button class="btn sm outline addplus" data-cat-add="${esc(x.key)}">Adicionar</button></div></article>`; };
    const draw = (m) => {
      const list = catalog(App.catTab, ch); const q = (App.catQ || '').toLowerCase(); const shown = list.filter(x => !q || x.name.toLowerCase().includes(q));
      m.querySelector('#catBody').innerHTML = `<div class="cattop"><div class="seg sm">${CAT_TABS.map(([k, l]) => `<button class="${App.catTab === k ? 'on' : ''}" data-cat-tab="${k}"><b>${l}</b></button>`).join('')}</div>
        <div class="seg sm"><button class="${!App.catalogOwn ? 'on' : ''}" data-cat-own="0"><b>Catálogo</b></button><button class="${App.catalogOwn ? 'on' : ''}" data-cat-own="1"><b>Meus itens</b></button></div></div>
        <div class="tiny muted" style="margin:6px 0 10px">${shown.length} item(ns)</div>
        <div class="icards">${shown.map(card).join('') || `<div class="empty">${App.catalogOwn ? 'Nenhum item personalizado nesta categoria. Cadastre em Conteúdo ou use "Personalizado" no inventário.' : 'Nada encontrado.'}</div>`}</div>`;
    };
    const detail = (key) => {
      const x = catalog(App.catTab, ch).find(i => i.key === key); if (!x) return; const src = catSource(x); const desc = x.desc || src.desc || (src.explosive && src.explosive.effect) || '';
      App.modal(`<div class="mh"><h3>${esc(x.name)} <span class="badge b-of">${x.book}</span></h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
        <div class="mb"><p class="small muted" style="margin-top:0">${esc(x.sub || '')}</p>${src.img ? `<div class="det"><div><div class="img">${IC.img(src.img)}</div></div><div>` : '<div>'}
          <div class="facts">${x.meta.filter(z => z[1] !== '' && z[1] != null).map(z => fact(z[0], z[1], z[0] === 'Dano' || z[0] === 'Defesa')).join('')}${src.explosive && src.explosive.res ? fact('Resistência', src.explosive.res) : ''}</div>${src.img ? '</div></div>' : '</div>'}
          ${src.rev && window.OP_REV_HTML ? window.OP_REV_HTML(src.rev) : (desc ? sec('Descrição', `<p style="white-space:pre-wrap">${esc(desc)}</p>`) : '')}
          ${!src.rev && x.key.startsWith('c:') && src.book === 'sah' ? '<p class="tiny dim">Efeito completo em Sobrevivendo ao Horror.</p>' : ''}
          ${App.bookTextSection ? App.bookTextSection('item:' + key, x.book) : ''}
          <div class="ft"><button class="btn ghost" id="catBack">← Catálogo</button><label class="row small" style="gap:6px">Quantidade <input type="number" id="dq" min="1" value="1" style="width:80px"></label><button class="btn primary" id="dAdd">Adicionar ao inventário</button></div></div>`, m => {
        m.querySelector('#catBack').addEventListener('click', () => addItemModal(App.catTab));
        m.querySelector('#dAdd').addEventListener('click', () => { addToInventory(ch, key, m.querySelector('#dq').value); addItemModal(App.catTab); });
      }, true);
    };
    App.modal(`<div class="mh"><h3>Adicionar itens</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><input type="search" id="catQ" placeholder="Pesquisar pelo nome" value="${esc(App.catQ || '')}" style="margin-bottom:10px"><div id="catBody"></div></div>`, m => {
      m.closest('.modal') && m.closest('.modal').classList.add('wide');
      draw(m);
      m.querySelector('#catQ').addEventListener('input', e => { App.catQ = e.target.value; draw(m); });
      m.addEventListener('click', e => {
        const tb = e.target.closest('[data-cat-tab]'); if (tb) { App.catTab = tb.dataset.catTab; return draw(m); }
        const ow = e.target.closest('[data-cat-own]'); if (ow) { App.catalogOwn = ow.dataset.catOwn === '1'; return draw(m); }
        const ad = e.target.closest('[data-cat-add]'); if (ad) { addToInventory(ch, ad.dataset.catAdd, 1); ad.textContent = 'Adicionado ✓'; setTimeout(() => { if (ad.isConnected) ad.textContent = 'Adicionar'; }, 1200); return; }
        const dt = e.target.closest('[data-cat-det]'); if (dt) return detail(dt.dataset.catDet);
      });
    }, true);
  }
  App.itemFromKey = (key, ch) => itemFromKey(key, ch);
  function itemFromKey(key, ch) {
    const [t, id] = key.split(':'); const base = { uid: R.uid(), srcKey: key, qty: 1, carried: true, mods: [], curses: [], custMods: [] };
    if (t === 'w') { const w = D.weapons.concat(App.hb.weapons || []).find(x => x.id === id); return Object.assign(base, { kind: 'arma', ref: w.id, name: w.name, cat: w.cat, spaces: w.spaces, desc: w.desc || '', weapon: { kind: w.kind, prof: w.prof, grip: w.grip, dmg: w.dmg, threat: w.threat, mult: w.mult, range: w.range, dtype: w.dtype, ammo: w.ammo } }); }
    if (t === 'a') { const a = D.armor.concat(App.hb.armor || []).find(x => x.id === id); return Object.assign(base, { kind: 'protecao', ref: a.id, name: a.name, cat: a.cat, spaces: a.spaces, desc: a.desc || '', armor: { type: a.type, def: a.def_ != null ? a.def_ : a.def, pen: a.pen || 0, rd: a.id === 'pesada' ? '2 (balístico, corte, impacto, perfuração)' : '' } }); }
    if (t === 'g') { const g = D.gear.concat(App.hb.gear || []).find(x => x.id === id); const kind = g.ammo || /muni/i.test(g.group || '') ? 'municao' : g.explosive ? 'granada' : ['Acessório', 'Medicamento'].includes(g.group) ? 'geral' : 'equip'; return Object.assign(base, { kind, ref: g.id, name: g.name, cat: g.cat, spaces: g.spaces, desc: g.desc || '', explosive: g.explosive ? Object.assign({}, g.explosive) : undefined, ammoFor: g.ammo || '' }); }
    if (t === 'p') { const p = D.paranormalItems.find(x => x.id === id); return Object.assign(base, { kind: 'paranormal', ref: p.id, name: p.name, cat: p.cat, spaces: p.spaces, desc: p.desc || '' }); }
    if (t === 'c') { const c = D.cursedItems.concat(App.hb.cursed || []).find(x => x.id === id); return Object.assign(base, { kind: 'amaldicoado', ref: c.id, name: c.name, cat: c.cat, spaces: c.spaces, el: c.el, desc: c.desc || (c.book === 'sah' ? 'Item amaldiçoado de Sobrevivendo ao Horror — veja o efeito no livro.' : '') }); }
  }

  // ---------- CONDIÇÕES ----------
  // Condições: Físicas e Mentais. A divisão segue as marcações do LR (p.310): condições marcadas como
  // "mental" ou "medo" são mentais; as demais são físicas. Condições personalizadas usam a categoria escolhida ao criar.
  const condCat = (c) => { if (c.cat) return c.cat; const def = condDef(c.id || c) || {}; return ['mental', 'medo'].includes(def.kind) ? 'mental' : 'fisica'; };
  App.condCat = condCat;
  function condicoes(ch, d, ro) {
    const row = (c) => { const def = condDef(c.id) || {}; const name = c.name || def.name || c.id; const desc = c.desc || def.desc || ''; const on = c.active !== false;
      return `<div class="crow ${on ? 'on' : 'off'}"><div class="cr-h"><button class="cr-n" data-act="det-cond" data-id="${esc(c.id || '')}" data-u="${c.uid}">${esc(name)}</button>${def.kind && !['mental', 'medo'].includes(def.kind) ? `<span class="tag-s">${esc(def.kind)}</span>` : def.kind === 'medo' ? '<span class="tag-s">medo</span>' : ''}${on ? '' : '<span class="tag-s">encerrada</span>'}
        ${!ro ? `<span class="row cr-a">${on && c.rounds ? `<button class="btn sm" data-act="cond-tick" data-u="${c.uid}">−1 rodada</button>` : ''}<button class="btn sm ghost" data-act="cond-toggle" data-u="${c.uid}">${on ? 'Encerrar' : 'Reativar'}</button><button class="ibtn sm" data-act="cond-del" data-u="${c.uid}" aria-label="Remover ${esc(name)}">${IC.x}</button></span>` : ''}</div>
        <div class="cr-d">${esc(desc)}</div>
        <div class="cr-dur"><span>Duração</span>${ro ? `<b>${esc(c.duration || (c.rounds ? c.rounds + ' rodada(s)' : 'até o fim da cena'))}</b>` : `<input class="u" type="text" data-cbind="${c.uid}.duration" value="${esc(c.duration || '')}" placeholder="fim da cena"><span>Rodadas</span><input class="u" type="number" min="0" style="width:60px" data-cbind="${c.uid}.rounds" value="${c.rounds || ''}">`}</div></div>`; };
    const sec = (cat, title, hint) => {
      const autos = d.cond.auto.filter(id => condCat(id) === cat).map(id => { const def = condDef(id) || { name: id, desc: '' }; return `<div class="crow on auto"><div class="cr-h"><b class="cr-n">${esc(def.name)}</b><span class="tag-s hl">automática</span>${d.cond.automate ? '' : '<span class="tag-s">sem efeito (automatização desligada)</span>'}</div><div class="cr-d">${esc(def.desc)}</div></div>`; }).join('');
      const act = ch.conditions.filter(c => c.active !== false && condCat(c) === cat), ended = ch.conditions.filter(c => c.active === false && condCat(c) === cat);
      const lib = D.conditions.filter(c => condCat(c.id) === cat && !['machucado', 'morrendo', 'perturbado', 'enlouquecendo'].includes(c.id));
      return `<section class="csec csec-${cat}"><div class="cs-h"><h4>${title}</h4><span class="cnt">${act.length + d.cond.auto.filter(id => condCat(id) === cat).length} ativa(s)</span></div><p class="tiny muted" style="margin:0 0 8px">${hint}</p>
        ${autos}${act.map(row).join('') || (autos ? '' : '<div class="tiny muted" style="padding:6px 0">Nenhuma condição ativa.</div>')}
        ${!ro ? `<details class="cadd"><summary>Adicionar condição ${cat === 'mental' ? 'mental' : 'física'}</summary><div class="chips" style="margin-top:8px">${lib.map(c => `<button class="rchip" data-act="cond-add" data-id="${c.id}" title="${esc(c.desc)}">${esc(c.name)}</button>`).join('')}<button class="rchip" data-act="cond-custom" data-cat="${cat}">+ Personalizada</button></div></details>` : ''}
        ${ended.length ? `<details class="cadd"><summary>Encerradas (${ended.length})</summary>${ended.map(row).join('')}</details>` : ''}</section>`;
    };
    const autoOn = !(ch.settings && ch.settings.condAuto === false);
    return `<div class="condauto ${autoOn ? 'on' : 'off'}"><button class="switch ${autoOn ? 'on' : ''}" role="switch" aria-checked="${autoOn}" ${ro ? 'disabled' : 'data-act="cond-auto"'} aria-label="Automatizar efeitos das condições"><i></i></button>
        <div><b>Automatizar efeitos das condições: ${autoOn ? 'LIGADO' : 'DESLIGADO'}</b><div class="tiny muted">${autoOn ? 'Penalidades em Defesa, dados, deslocamento e custos entram sozinhas nos cálculos e saem quando a condição termina (vale a mais severa, sem acumular).' : 'As condições continuam listadas, mas nenhum efeito é aplicado. Ajuste os valores manualmente (ex.: em Outros nas perícias).'}</div></div></div>
      <p class="small muted" style="margin-top:0">Lista do LR (p.310). Encerram no fim da cena, salvo indicação. Efeitos iguais não se acumulam: vale o mais severo.</p>
      <div class="csplit">${sec('fisica', 'Condições físicas', 'Corpo, movimento, sentidos e saúde.')}${sec('mental', 'Condições mentais', 'Marcadas no livro como mentais ou de medo.')}</div>`;
  }

  // ---------- DESCRIÇÃO ----------
  function descricao(ch, d, ro) {
    const f = (k, l, ph) => `<div class="sec"><span class="label">${l}</span><textarea id="h_${k}" data-bind="ident.${k}" placeholder="${esc(ph || '')}" ${ro ? 'disabled' : ''}>${esc(ch.ident[k] || '')}</textarea></div>`;
    return `<div class="grid g3" style="margin-bottom:8px">${['concept:Conceito', 'age:Idade', 'gender:Gênero', 'height:Altura', 'weight:Peso'].map(x => { const [k, l] = x.split(':'); return `<label class="f">${l}<input class="u" type="text" id="h_${k}" data-bind="ident.${k}" value="${esc(ch.ident[k] || '')}" ${ro ? 'disabled' : ''}></label>`; }).join('')}</div>
      ${f('notes', 'Anotações')}${f('appearance', 'Aparência')}${f('personality', 'Personalidade')}${f('history', 'Histórico')}${f('goals', 'Objetivo', 'Por que ele faz parte da Ordem? Por que luta contra o Outro Lado?')}${f('fears', 'Medos')}${f('relationships', 'Relacionamentos')}${f('clues', 'Pistas descobertas')}${f('campaignInfo', 'Informações importantes da campanha')}${f('other', 'Outros detalhes')}`;
  }

  // ---------- AJUSTES ----------
  function ajustes(ch, d) {
    const s = ch.settings;
    const modTargets = [['pvMax', 'PV máximo'], ['peMax', 'PE máximo'], ['sanMax', 'SAN máxima'], ['pdMax', 'PD máximo'], ['defesa', 'Defesa'], ['desloc', 'Deslocamento (m)'], ['carga', 'Carga (espaços)'], ['peLimit', 'Limite de PE'], ['resist', 'Testes de resistência'], ['atk', 'Ataques'], ['dmg', 'Dano'], ['ritualDT', 'DT de rituais']].concat(D.skills.map(x => ['skill:' + x.id, 'Perícia: ' + x.name]));
    return `<div class="panel"><h3>Progressão</h3>
      ${d.mundane ? `<p class="small">Mundano (NEX 0%): ao atingir NEX 5%, troque a classe (no topo da ficha) e ajuste o NEX.</p>` : d.survivor ? `<div class="row"><span class="chip on">Estágio ${ch.stage}</span><button class="btn sm primary" data-act="level" data-d="1" ${ch.stage >= 5 ? 'disabled' : ''}>Subir estágio</button><button class="btn sm" data-act="level" data-d="-1" ${ch.stage <= 1 ? 'disabled' : ''}>Descer</button></div>`
        : `<div class="row"><span class="chip on">NEX ${ch.nex}%</span><button class="btn sm primary" data-act="level" data-d="1" ${ch.nex >= 99 ? 'disabled' : ''}>Subir NEX</button><button class="btn sm" data-act="level" data-d="-1" ${ch.nex <= 5 ? 'disabled' : ''}>Descer NEX</button></div>`}
      <p class="tiny muted">Ao subir, os valores atuais recebem o mesmo aumento do máximo (dano sofrido é preservado).</p>
      <div class="grid g3" style="margin-top:8px"><label class="f">Patente fixa<select data-bind="patenteOverride"><option value="">Automática (${esc(d.patente.name)})</option>${D.patentes.map(p => `<option ${ch.patenteOverride === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      ${['pv:PV perdidos permanentemente', 'pe:PE perdidos permanentemente', 'san:SAN perdida permanentemente'].map(x => { const [k, l] = x.split(':'); return `<label class="f">${l}<input type="number" min="0" data-bind="permLoss.${k}" data-num="1" value="${Number(ch.permLoss[k]) || 0}"></label>`; }).join('')}
      <label class="f">Especialista em Elemento<select data-bind="choices.elementSpecialist"><option value="">—</option>${R.ELEMENTS.map(e => `<option value="${e}" ${ch.choices.elementSpecialist === e ? 'selected' : ''}>${ELN[e]}</option>`).join('')}</select></label>
      <label class="f">Mestre em Elemento<select data-bind="choices.elementMaster"><option value="">—</option>${R.ELEMENTS.map(e => `<option value="${e}" ${ch.choices.elementMaster === e ? 'selected' : ''}>${ELN[e]}</option>`).join('')}</select></label>
      ${d.cls && d.cls.id === 'especialista' ? [0, 1].map(i => `<label class="f">Perito ${i + 1}<select data-bind="choices.periteSkills.${i}"><option value="">—</option>${D.skills.filter(x => !['luta', 'pontaria'].includes(x.id)).map(x => `<option value="${x.id}" ${(ch.choices.periteSkills || [])[i] === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`).join('') : ''}
      <label class="f">Nome da Profissão<input type="text" id="profName" data-bind="profName" value="${esc(ch.profName || '')}"></label></div></div>
      <div class="panel" style="margin-top:14px"><div class="ph"><h3>Modificadores</h3><button class="btn sm" data-act="add-mod">Adicionar</button></div><p class="tiny muted">Regras da mesa, homebrew e efeitos temporários. Entram em todos os cálculos.</p>
      ${(ch.mods || []).map(m => `<div class="row" style="margin:6px 0"><input type="checkbox" data-mbind="${m.uid}.active" ${m.active !== false ? 'checked' : ''} aria-label="Ativo" style="width:20px;height:20px;accent-color:var(--acc)"><input type="text" data-mbind="${m.uid}.name" value="${esc(m.name)}" style="flex:1;min-width:120px"><select data-mbind="${m.uid}.target" style="width:180px">${modTargets.map(t => `<option value="${t[0]}" ${m.target === t[0] ? 'selected' : ''}>${esc(t[1])}</option>`).join('')}</select><input type="number" data-mbind="${m.uid}.value" value="${Number(m.value) || 0}" style="width:80px"><button class="ibtn" data-act="del-mod" data-u="${m.uid}" aria-label="Remover">${IC.x}</button></div>`).join('') || '<span class="muted small">Nenhum.</span>'}</div>
      <div class="panel" style="margin-top:14px"><h3>Conteúdo e regras opcionais</h3>
      <label class="chk"><input type="checkbox" data-bind="settings.sah" ${s.sah !== false ? 'checked' : ''}> Sobrevivendo ao Horror</label><label class="chk"><input type="checkbox" data-bind="settings.homebrew" ${s.homebrew !== false ? 'checked' : ''}> Conteúdo homebrew</label>
      <label class="chk"><input type="checkbox" data-bind="settings.allowGmEdit" ${s.allowGmEdit !== false ? 'checked' : ''}> O mestre pode alterar meus PV/PE/SAN e condições automaticamente</label>
      ${D.optional.map(o => `<label class="chk small"><input type="checkbox" data-bind="settings.optional.${o.id}" ${s.optional[o.id] ? 'checked' : ''}> <span><b>${esc(o.name)}</b> <span class="dim">(${o.book === 'sah' ? 'SaH' : 'LR'} p.${o.page})</span> — ${esc(o.desc)}</span></label>`).join('')}</div>
      <div class="panel" style="margin-top:14px"><h3>Arquivo</h3><div class="row" style="margin-top:8px"><button class="btn" data-act="edit-wizard" data-id="${esc(ch.id)}">Revisar criação</button><button class="btn" data-act="export-char" data-id="${esc(ch.id)}">Exportar JSON</button><button class="btn" data-act="print">Versão para impressão</button><button class="btn" data-act="pdf">Exportar PDF</button><button class="btn danger" data-act="del-char" data-id="${esc(ch.id)}">Excluir ficha</button></div>
      <p class="tiny muted" style="margin-top:8px">${Store.S.mode === 'cloud' ? 'Salvo automaticamente na nuvem e sincronizado entre dispositivos.' : 'Modo local: os dados ficam só neste navegador. Exporte em JSON.'}</p></div>`;
  }

  // ---------- Rolagem de perícia: escolha do atributo no momento (não altera a ficha) ----------
  // rolagem de perícia: um toque rola na hora com o atributo da ficha; trocar atributo/bônus fica na janela de detalhes da perícia
  function doSkillRoll(ch, id, cur, extra) {
    const d = App.compute(ch); const s = d.skills[id]; if (!s) return;
    const res = ['fortitude', 'reflexos', 'vontade'].includes(s.id) ? 'resistencia' : s.id === 'iniciativa' ? 'iniciativa' : 'pericia';
    const at = (d.curses && d.curses.attrTest) || {}; cur = cur || s.attr; extra = extra || 0;
    const diceFor = (a) => s.dice - (d.A[s.attr] + (at[s.attr] || 0)) + (d.A[a] + (at[a] || 0));
    const notes = [s.blocked ? 'Perícia somente treinada: o personagem não é treinado.' : null, cur !== s.attr ? `Atributo trocado para esta rolagem: ${R.ATTR_NAMES[cur]} (padrão ${R.ATTR_NAMES[s.attr]}).` : null, priceNote(ch, d, s.id)].filter(Boolean).join(' ');
    const r = App.rollTest({ label: `${res === 'resistencia' ? 'Resistência' : 'Teste'}: ${s.name} (${cur})`, kind: res, dice: diceFor(cur), bonus: s.bonus + extra, cid: ch.id, charName: ch.ident.name, parts: s.parts.concat(extra ? [['Situação', extra]] : []), extra: notes || null, attr: cur, attrChanged: cur !== s.attr });
    if (s.id === 'iniciativa' && App.onInitiative) App.onInitiative(ch, r.total);
    return r;
  }
  function skillRollModal(ch, id) {
    const d = App.compute(ch); const s = d.skills[id]; if (!s) return;
    const res = ['fortitude', 'reflexos', 'vontade'].includes(s.id) ? 'resistencia' : s.id === 'iniciativa' ? 'iniciativa' : 'pericia';
    const at = (d.curses && d.curses.attrTest) || {};
    const diceFor = (a) => s.dice - (d.A[s.attr] + (at[s.attr] || 0)) + (d.A[a] + (at[a] || 0));
    const def = (D.skills.find(x => x.id === id) || {}).attr;
    App.modal(`<div class="mh"><h3>Rolar ${esc(s.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb"><div class="label" style="margin-bottom:6px">Atributo desta rolagem</div>
        <div class="attrpick" role="radiogroup">${R.ATTRS.map(a => `<button role="radio" class="${a === s.attr ? 'on' : ''}" data-at="${a}" aria-checked="${a === s.attr}"><b>${a}</b><span class="num">${d.A[a]}</span>${a === def ? '<i>padrão</i>' : a === s.attr ? '<i>da ficha</i>' : ''}</button>`).join('')}</div>
        <div class="rprev"><span class="label">Rolagem</span><b class="num" id="rpDice"></b><span class="small muted" id="rpNote"></span></div>
        <label class="f" style="max-width:220px">Bônus ou penalidade da situação<input type="number" id="rpBon" value="0"></label>
        <p class="tiny muted" style="margin-top:8px">Trocar o atributo vale só para esta rolagem (quando o mestre pedir). O bônus de treinamento e os demais modificadores continuam aplicados.</p>
        <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="rpGo">Rolar</button></div></div>`, m => {
      let cur = s.attr;
      const upd = () => { const n = diceFor(cur); const b = s.bonus + (Number(m.querySelector('#rpBon').value) || 0); m.querySelector('#rpDice').textContent = `${n < 1 ? '2d20 (pior)' : n + 'd20'} ${sg(b)}`; m.querySelector('#rpNote').textContent = cur !== s.attr ? `usando ${R.ATTR_NAMES[cur]} no lugar de ${R.ATTR_NAMES[s.attr]}` : `atributo ${R.ATTR_NAMES[cur]}`; m.querySelectorAll('[data-at]').forEach(b2 => { b2.classList.toggle('on', b2.dataset.at === cur); b2.setAttribute('aria-checked', b2.dataset.at === cur); }); };
      m.querySelectorAll('[data-at]').forEach(b2 => b2.addEventListener('click', () => { cur = b2.dataset.at; upd(); }));
      m.querySelector('#rpBon').addEventListener('input', upd); upd();
      const go = () => { const extra = Number(m.querySelector('#rpBon').value) || 0; App.closeModal(); doSkillRoll(ch, id, cur, extra); };
      m.querySelector('#rpGo').addEventListener('click', go);
      m.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      setTimeout(() => m.querySelector('#rpGo').focus(), 0);
    }, true);
  }
  App.skillRollModal = skillRollModal;

  // ---------- Perícia: janela explicativa (compacta) ----------
  App.skillInfo = function (id, ch, ro) {
    const def = D.skills.find(x => x.id === id) || (App.hb.skills || []).find(x => x.id === id); if (!def) return;
    const I = (window.OP_INFO || {}); const info = (I.skills || {})[id] || { desc: def.desc || '', uses: [], notes: '' };
    const d = ch ? App.compute(ch) : null; const s = d && d.skills[id]; const st = ch && ch.skills[id] || {};
    const flags = [def.trainedOnly ? 'Somente treinada' : '', def.carga ? 'Penalidade de carga' : '', def.kit ? 'Usa kit' : ''].filter(Boolean);
    App.modal(`<div class="mh"><h3>${esc(def.name)} <span class="chip">${esc(R.ATTR_NAMES[def.attr] || def.attr)}</span></h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb skinfo"><p class="lead">${esc(info.desc)}</p>
        <div class="row" style="gap:6px;margin:6px 0 10px">${flags.map(f => `<span class="badge b-hl">${f}</span>`).join('')}${s ? `<span class="badge b-cu">${s.dice < 1 ? '2d20 (pior)' : s.dice + 'd20'} ${sg(s.bonus)}</span><span class="badge grade g${Math.min(3, s.grade || 0)}">${esc(s.gradeName || '')}</span>` : ''}</div>
        ${info.uses.length ? `<div class="sec"><span class="label">Como usar</span>${info.uses.map(u => `<div class="use"><div><b class="u-n">${esc(u[0])}.</b> <span class="u-t">${esc(u[1])}</span></div><div class="small">${esc(u[2])}</div></div>`).join('')}</div>` : ''}
        <div class="sec"><span class="label">Como funciona o teste</span><p class="small">${esc(I.TEST || '')}</p></div>
        ${info.notes ? `<div class="sec"><span class="label">Regras especiais</span><p class="small">${esc(info.notes)}</p></div>` : ''}
        ${s ? `<details class="sec"><summary class="label" style="cursor:pointer">Composição do bônus e ajustes desta ficha</summary><p class="small">${s.parts.map(p => esc(p[0]) + ' ' + sg(p[1])).join(' · ') || '—'}</p>
          ${!ro ? `<div class="grid g3" style="margin-top:8px"><label class="f">Atributo usado<select data-bind="skills.${id}.attr">${R.ATTRS.map(a => `<option ${a === s.attr ? 'selected' : ''}>${a}</option>`).join('')}</select></label><label class="f">Dados extras (±O)<input type="number" data-bind="skills.${id}.dice" data-num="1" value="${Number(st.dice) || 0}"></label><label class="f">Exige kit e não tem<select data-bind="skills.${id}.needsKit"><option value="" ${!st.needsKit ? 'selected' : ''}>Não</option><option value="1" ${st.needsKit ? 'selected' : ''}>Sim (−5)</option></select></label></div>` : ''}</details>` : ''}
        <p class="tiny dim" style="margin-top:10px">Resumo do LR v1.2, capítulo 2 (Perícias).</p>
        <div class="ft">${s && !ro && App.route === 'sheet' ? `<button class="btn primary" data-act="roll-skill" data-s="${id}">Rolar ${esc(def.name)}</button>` : ''}<button class="btn ghost" data-act="modal-close">Fechar</button></div></div>`, null, true);
  };

  // ---------- Resistências e proficiências (clicáveis) ----------
  function resistChips(ch, d, ro) {
    const tests = ['fortitude', 'reflexos', 'vontade'].map(id => { const s = d.skills[id]; return `<button class="rchip" data-act="det-res" data-k="${id}"><b>${esc(s.name)}</b><span class="num">${s.dice < 1 ? '2d20↓' : s.dice + 'd20'}${sg(s.bonus)}</span></button>`; });
    const rds = []; const o = d.origin && d.origin.fx || {};
    if (o.rdMentalInt) rds.push(['Mental ' + d.A.INT, 'Eu Já Sabia (origem)']); if (o.rd) rds.push(['Dano ' + o.rd, d.origin.power]);
    ch.inventory.filter(i => i.armor && i.equipped && i.armor.rd).forEach(i => rds.push([String(i.armor.rd), i.name]));
    String(ch.resistText || '').split(/[;,]/).map(x => x.trim()).filter(Boolean).forEach(x => rds.push([x, 'anotado na ficha']));
    return `<div class="chips">${tests.join('')}${rds.map(r => `<button class="rchip rd" data-act="det-res" data-k="rd" data-v="${esc(r[0])}" data-src="${esc(r[1])}"><b>RD</b><span>${esc(r[0])}</span></button>`).join('')}</div>
      ${!ro ? `<input class="u" type="text" id="resistText" data-bind="resistText" value="${esc(ch.resistText || '')}" placeholder="Outras resistências (ex.: corte 5; Morte 10)" style="width:100%;margin-top:4px">` : ''}`;
  }
  function profChips(d) {
    const order = ['simples', 'taticas', 'pesadas', 'leves', 'pesada'];
    const I = (window.OP_INFO || {}).PROF || {};
    return `<div class="chips">${order.filter(p => d.profs.has(p)).concat([...d.profs].filter(p => !order.includes(p))).map(p => `<button class="rchip pf" data-act="det-prof" data-k="${esc(p)}">${esc((I[p] || {}).name || p)}</button>`).join('') || '<span class="muted small">—</span>'}</div>`;
  }

  // ---------- JANELAS DE DETALHES ----------
  function detailShell(title, imgRef, imgAct, facts, sections, foot) {
    const bt = App._bt; App._bt = null; if (bt && App.bookTextSection) sections = (sections || '') + App.bookTextSection(bt[0], bt[1]);
    App.modal(`<div class="mh"><button class="btn sm ghost mback" data-act="modal-back" aria-label="Voltar">← Voltar</button><h3>${esc(title)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb"><div class="det">${imgRef !== null ? `<div><div class="img">${IC.img(imgRef) || ''}</div>${imgAct ? `<button class="btn sm ghost" style="width:120px;margin-top:6px" ${imgAct}>Trocar imagem</button>` : ''}</div>` : ''}
      <div style="${imgRef === null ? 'grid-column:1/-1' : ''}"><div class="facts">${facts}</div></div></div>${sections}${foot ? `<div class="ft">${foot}</div>` : ''}</div>`, null, true);
  }
  App.detailShell = detailShell;
  const sec = (label, html) => html ? `<div class="sec"><span class="label">${esc(label)}</span>${html}</div>` : '';
  function ritualDetail(ch, r, def, d, ro) {
    const el = ritVariable(def) ? null : (r ? (r.el || def.el[0]) : def.el[0]);
    const rc = r ? R.ritualCost(ch, D, App.hb, r, null, d) : { cost: R.RITUAL_COST[def.circ], parts: [] };
    const dt = r ? R.ritualDT(ch, D, App.hb, r, d) : null;
    const facts = [fact('Elemento', ritVariable(def) ? 'Variável' : (def.el || []).map(e => ELN[e]).join(' / '), true), fact('Círculo', def.circ + 'º', true), fact('Custo', rc.cost + ' PE', true), dt ? fact('DT', dt, true) : '', fact('Execução', def.exec), fact('Alcance', def.range), fact(def.targetKind || 'Alvo', def.target), fact('Duração', def.dur), def.res ? fact('Resistência', def.res) : ''].join('');
    const enh = (def.enh || []).map(e => { const ok = !e.circ || d.maxCircle == null || e.circ <= d.maxCircle; return `<div class="row small" style="margin:4px 0"><span class="chip ${ok ? 'on' : ''}">${esc(e.k)}</span><span>+${e.pe} PE (total ${rc.cost + e.pe} PE)${e.circ ? ` · requer ${e.circ}º círculo` : ''}${e.af ? ' e afinidade' : ''}</span>${!ok ? '<span class="tiny" style="color:var(--warn)">ainda indisponível</span>' : ''}</div>`; }).join('');
    const src = def.book === 'homebrew' ? 'Conteúdo personalizado' : `${def.book === 'sah' ? 'SaH' : 'LR'}${def.page ? ', p.' + def.page : ''}`;
    const sections = sec('Efeito (resumo)', `<p>${esc(def.sum || '')}</p>`) + (def.desc ? sec('Descrição completa', `<p style="white-space:pre-wrap">${esc(def.desc)}</p>`) : '')
      + sec('Efeitos mecânicos', `<div class="small">${def.dmg ? `Rolagem principal: <b>${esc(def.dmg.dice)}</b> ${esc(def.dmg.type || '')}${d.fx.some(e => e.fx.ritualDmgInt) ? ' (+INT pelo Ritual Potente)' : ''}. ` : ''}Custo do Paranormal: ${el === 'medo' ? 'perde SAN igual ao custo e SAN permanente (1/2/3).' : `Ocultismo DT ${20 + rc.cost}; falha perde ${rc.cost} SAN.`}</div>`)
      + sec('Aprimoramentos', enh || '<span class="small muted">Sem formas avançadas.</span>')
      + (r ? sec('Anotações desta ficha', `<textarea data-rbind="${r.uid}.fullText" placeholder="Anotações sobre este ritual nesta ficha (o texto oficial vai em Texto do livro, abaixo)." ${ro ? 'disabled' : ''} style="min-height:80px">${esc(r.fullText || '')}</textarea>`) : '')
      + `<p class="tiny dim" style="margin-top:8px">Fonte: ${esc(src)}. Os efeitos detalhados das formas Discente e Verdadeira estão no livro.</p>`;
    const foot = r && !ro ? `<button class="btn danger" data-act="del-ritual" data-u="${r.uid}">Esquecer ritual</button><button class="btn" data-act="ed-ritual" data-u="${r.uid}">Editar</button>${def.dmg ? `<button class="btn" data-act="ritual-dmg" data-u="${r.uid}">Rolar ${esc(def.dmg.dice)}</button>` : ''}<button class="btn primary" data-act="cast" data-u="${r.uid}">Conjurar</button>` : '';
    const vImg = ritVariable(def) ? (r && r.img ? r.img : null) : (r ? (r.img || IC.defaultFor('ritual', el)) : IC.defaultFor('ritual', el));
    App._bt = def.id && !['homebrew', 'custom'].includes(def.book) ? ['ritual:' + def.id, (def.book === 'sah' ? 'SaH' : 'LR') + (def.page ? ' p.' + def.page : '')] : null;
    detailShell(def.name + (r && App.ritualOrigin(r) === 'editado' ? ' (editado)' : ''), vImg, r && !ro ? `data-act="img-ritual" data-u="${r.uid}"` : '', facts, sections, foot);
  }
  function itemDetail(ch, it, d, ro) {
    const facts = [fact('Categoria', CAT[App.itemCategory(it)], true), fact('Espaços', R.itemSpaces(it), true), fact('Quantidade', it.qty), it.weight ? fact('Peso', it.weight) : '', it.equipped || it.wielded ? fact('Estado', 'Equipado') : ''];
    if (it.weapon) { const a = R.attackProfile(ch, D, App.hb, it, d); facts.push(fact('Dano', a.dmgDice + (a.dmgFlat ? sg(a.dmgFlat) : '') + a.extra.map(x => ' +' + x.dice + ' ' + x.type).join(''), true), fact('Crítico', a.threat + '/x' + a.mult, true), fact('Alcance', a.range || 'corpo a corpo'), fact('Tipo de dano', a.dtype || '—'), fact('Teste', (a.dice < 1 ? '2d20↓' : a.dice + 'd20') + sg(a.atk)), fact('Proficiência', ({ simples: 'Simples', taticas: 'Táticas', pesadas: 'Pesadas' })[it.weapon.prof] + (a.proficient ? '' : ' (você não tem)')), fact('Empunhadura', ({ leve: 'Leve', uma: 'Uma mão', duas: 'Duas mãos' })[it.weapon.grip] || '—')); }
    if (it.armor) facts.push(fact('Defesa', '+' + it.armor.def, true), fact('Penalidade', it.armor.pen || 0), fact('RD', it.armor.rd || '—'));
    if (it.explosive) { const dt = explosiveDT(it, d); facts.push(fact('Dano', it.explosive.dmg || '—', true), fact('Área', it.explosive.area), fact('Resistência', (it.explosive.res || '—') + (dt ? ` (DT ${dt})` : ''))); }
    const mods = (it.mods || []).map(id => { const m = App.modText(it, findMod(id) || { id, name: id, desc: '' }); return `<li><b>${esc(m.name)}</b> — ${esc(m.desc)}</li>`; }).join('') + (it.custMods || []).map(m => `<li><b>${esc(m.name)}</b> — ${esc(m.effect)}</li>`).join('');
    const curses = (it.curses || []).map(id => { const c = App.curseText(it, findCurse(id) || { id, name: id, desc: '' }); return `<li><b>${esc(c.name)}</b> (${esc(ELN[c.el] || 'variável')}) — ${esc(c.desc || '')}</li>`; }).join('');
    App._bt = App.itemSrcKey && App.itemSrcKey(it) ? ['item:' + App.itemSrcKey(it), ''] : null; detailShell(it.name, it.img || IC.defaultFor(it.explosive ? 'granada' : it.kind === 'municao' ? 'municao' : it.weapon && it.weapon.kind === 'fogo' ? 'fogo' : it.kind, it.el), !ro ? `data-act="img-item" data-u="${it.uid}"` : '', facts.join(''),
      ((() => { const rv = App.revOfItem ? App.revOfItem(it) : null; return rv && window.OP_REV_HTML ? window.OP_REV_HTML(rv) + (it.descEdited && it.desc ? sec('Anotação desta ficha', `<p style="white-space:pre-wrap">${esc(it.desc)}</p>`) : '') : (it.desc ? sec('Descrição', `<p style="white-space:pre-wrap">${esc(it.desc)}</p>`) : ''); })()) + (it.explosive ? sec('Efeito', `<p>${esc(it.explosive.effect || '')}</p>`) : '') + (it.ammoFor || it.props ? sec('Munição', `<p>${esc([it.ammoFor, it.props].filter(Boolean).join(' · '))}</p>`) : '') + (mods ? sec('Modificações (efeitos adicionais)', `<ul class="small fxlist">${mods}</ul>`) : '') + (curses ? sec('Maldições (efeitos adicionais)', `<ul class="small fxlist">${curses}</ul>`) : '') + (it.notes ? sec('Observações', `<p>${esc(it.notes)}</p>`) : ''),
      !ro ? `<button class="btn" data-act="ed-item" data-u="${it.uid}">Editar</button>${it.weapon ? `<button class="btn primary" data-act="attack" data-u="${it.uid}">Atacar</button>` : ''}${it.explosive ? `<button class="btn primary" data-act="throw" data-u="${it.uid}">Usar</button>` : ''}` : '');
  }
  function powerDetail(ch, p, def, ro) {
    const pi = p ? powerInfo(p) : { def, name: def.name, desc: def.desc, req: def.req };
    const facts = [fact('Tipo', ({ combatente: 'Poder de combatente', especialista: 'Poder de especialista', ocultista: 'Poder de ocultista', todas: 'Poder de classe (todas)', geral: 'Poder geral', paranormal: 'Poder paranormal' })[pi.def.type] || (p ? p.source : '') || '—', true), fact('Requisitos', pi.req || 'nenhum'), p && p.cost !== '' && p.cost != null ? fact('Custo', p.cost + ' PE', true) : '', p && p.action ? fact('Ação', p.action) : '', p && p.nex ? fact('Obtido em', 'NEX ' + p.nex + '%') : '', pi.def.book ? fact('Fonte', pi.def.book === 'sah' ? 'Sobrevivendo ao Horror' : pi.def.book === 'base' ? 'LR' : 'Homebrew') : ''].join('');
    const fx = pi.def.fx && Object.keys(pi.def.fx).filter(k => k !== 'elem').length ? `<p class="small">Aplicado automaticamente na ficha: ${Object.entries(pi.def.fx).filter(([k]) => k !== 'elem').map(([k, v]) => esc(k) + (typeof v === 'object' ? ' ' + esc(JSON.stringify(v)) : ' ' + esc(v))).join('; ')}</p>` : '';
    const edit = p && !ro ? `<div class="grid g3" style="margin-top:10px"><label class="f">Custo em PE<input type="number" data-pbind="${p.uid}.cost" value="${esc(p.cost == null ? '' : p.cost)}" min="0"></label><label class="f">Tipo de ação<input type="text" data-pbind="${p.uid}.action" value="${esc(p.action || '')}"></label><label class="f">NEX em que obteve<input type="number" data-pbind="${p.uid}.nex" value="${esc(p.nex || '')}"></label>
      ${p.source === 'paranormal' || (pi.def.fx && pi.def.fx.elem === 'var') ? `<label class="f">Elemento<select data-pbind="${p.uid}.elem"><option value="">—</option>${R.ELEMENTS.filter(e => e !== 'medo').map(e => `<option value="${e}" ${p.elem === e ? 'selected' : ''}>${ELN[e]}</option>`).join('')}</select></label>` : ''}</div>
      ${p.source === 'paranormal' ? `<label class="chk small"><input type="checkbox" data-pbind="${p.uid}.transcend" ${p.transcend ? 'checked' : ''}> Obtido por Transcender (sem a SAN daquele NEX)</label>` : ''}
      ${!p.ref ? `<div class="grid g2"><label class="f">Nome<input type="text" data-pbind="${p.uid}.custom.name" value="${esc((p.custom || {}).name || '')}"></label><label class="f">Requisitos<input type="text" data-pbind="${p.uid}.custom.req" value="${esc((p.custom || {}).req || '')}"></label></div><label class="f">Descrição<textarea data-pbind="${p.uid}.custom.desc">${esc((p.custom || {}).desc || '')}</textarea></label>` : ''}
      <label class="f">Texto do livro / observações<textarea data-pbind="${p.uid}.notes" style="min-height:80px">${esc(p.notes || '')}</textarea></label>` : (p && p.notes ? sec('Observações', `<p>${esc(p.notes)}</p>`) : '');
    App._bt = pi.def && pi.def.id && pi.def.book !== 'homebrew' ? ['power:' + pi.def.id, pi.def.book === 'sah' ? 'SaH' : 'LR'] : null;
    detailShell(pi.name + (p ? '' : ''), p ? (p.img || '') : '', p && !ro ? `data-act="img-power" data-u="${p.uid}"` : '', facts, sec('Descrição', `<p>${esc(pi.desc)}</p>`) + fx + edit,
      p && !ro ? `<button class="btn danger" data-act="del-power" data-u="${p.uid}">Remover</button><button class="btn" data-act="ed-power" data-u="${p.uid}">Editar</button>${p.cost !== '' && p.cost != null ? `<button class="btn primary" data-act="use-power" data-u="${p.uid}">Usar (${esc(p.cost)} PE)</button>` : ''}` : '');
  }
  App.powerDetail = powerDetail; App.ritualDetail = ritualDetail;

  // ---------- conjurar ----------
  function castModal(uid) {
    const { ch } = current(); const r = ch.rituals.find(x => x.uid === uid); if (!r) return;
    const d = App.compute(ch); const def = R.ritualDef(r, D, App.hb) || r.custom || {}; const el = r.el || def.el[0];
    const forms = [['', 'Básica']].concat((def.enh || []).map(e => [e.k, `${e.k} (+${e.pe} PE${e.circ ? ', requer ' + e.circ + 'º' : ''}${e.af ? ' + afinidade' : ''})`]));
    const draw = (m) => {
      const form = m.querySelector('#cform').value || null; const rc = R.ritualCost(ch, D, App.hb, r, form, d); const e = (def.enh || []).find(x => x.k === form); const warn = [];
      if (rc.cost > d.ritualPeLimit) warn.push(`Custo ${rc.cost} acima do limite de PE por turno (${d.ritualPeLimit}).`);
      if (d.maxCircle != null && def.circ > d.maxCircle) warn.push(`Ritual de ${def.circ}º círculo: você conjura até o ${d.maxCircle}º.`);
      if (e && e.circ && d.maxCircle != null && e.circ > d.maxCircle) warn.push(`A forma ${e.k} exige ${e.circ}º círculo.`);
      const cur = d.semSan ? d.pd.cur + d.pd.temp : d.pe.cur + d.pe.temp; if (rc.cost > cur) warn.push(`Você tem ${cur} ${d.semSan ? 'PD' : 'PE'}.`);
      m.querySelector('#ccost').innerHTML = `<div class="facts">${fact('Custo', rc.cost + (d.semSan ? ' PD' : ' PE'), true)}${fact('DT', R.ritualDT(ch, D, App.hb, r, d), true)}${fact('Execução', def.exec || '—')}</div><p class="tiny dim">${rc.parts.map(p => esc(p[0]) + ' ' + sg(p[1])).join(' · ')}</p>${warn.map(w => `<div class="note warn small" style="margin-top:6px">${esc(w)}</div>`).join('')}
        <p class="small muted" style="margin-top:8px">${el === 'medo' ? `Medo: perde SAN igual ao custo e ${form === 'Verdadeiro' ? 3 : form === 'Discente' ? 2 : 1} SAN permanente (LR p.121).` : `Custo do Paranormal: Ocultismo contra DT ${20 + rc.cost}; falha: −${rc.cost} SAN (por 5+: −1 SAN permanente).`}</p>`;
      m._rc = rc; m._form = form;
    };
    App.modal(`<div class="mh"><h3>Conjurar ${esc(def.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><label class="f">Forma<select id="cform">${forms.map(f => `<option value="${esc(f[0])}">${esc(f[1])}</option>`).join('')}</select></label><div id="ccost" style="margin-top:10px"></div>
      <label class="chk"><input type="checkbox" id="cpay" checked> Descontar ${d.semSan ? 'PD' : 'PE'} automaticamente</label>
      ${el !== 'medo' && !d.semSan ? '<label class="chk"><input type="checkbox" id="ctest" checked> Rolar o Custo do Paranormal e aplicar a perda de SAN se falhar</label>' : ''}
      ${def.dmg ? `<label class="chk"><input type="checkbox" id="cdmg" checked> Rolar ${esc(def.dmg.dice)}</label>` : ''}
      <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="cgo">Conjurar</button></div></div>`, m => {
      draw(m); m.querySelector('#cform').addEventListener('change', () => draw(m));
      m.querySelector('#cgo').addEventListener('click', () => {
        const rc = m._rc, form = m._form; const pay = m.querySelector('#cpay').checked; const test = m.querySelector('#ctest') && m.querySelector('#ctest').checked; const dmg = m.querySelector('#cdmg') && m.querySelector('#cdmg').checked;
        App.closeModal(); const key = d.semSan ? 'pd' : 'pe';
        if (pay) R.applyResource(ch, d, key, -rc.cost);
        if (App.activity) App.activity(ch, `conjurou ${def.name}${form ? ' (' + form + ')' : ''} · ${rc.cost} PE · DT ${R.ritualDT(ch, D, App.hb, r, d)}`); App.toast(`${def.name}: ${rc.cost} PE gastos. DT ${R.ritualDT(ch, D, App.hb, r, d)}.`);
        if (el === 'medo' && !d.semSan) { const perm = form === 'Verdadeiro' ? 3 : form === 'Discente' ? 2 : 1; R.applyResource(ch, d, 'san', -rc.cost); ch.permLoss.san = (Number(ch.permLoss.san) || 0) + perm; App.toast(`Medo: −${rc.cost} SAN e −${perm} SAN permanente.`); }
        else if (test) { const s = d.skills.ocultismo; const res = App.rollTest({ label: `Custo do Paranormal: Ocultismo`, kind: 'resistencia', dice: s.dice, bonus: s.bonus, cid: ch.id, charName: ch.ident.name, parts: s.parts, dt: 20 + rc.cost }); const dtv = 20 + rc.cost;
          if (res.total < dtv) { R.applyResource(ch, d, 'san', -rc.cost); if (dtv - res.total >= 5) ch.permLoss.san = (Number(ch.permLoss.san) || 0) + 1; App.toast(`Falhou no Custo do Paranormal: −${rc.cost} SAN${dtv - res.total >= 5 ? ' e −1 SAN permanente' : ''}.`, 4500); } }
        if (dmg) { const add = d.fx.some(e => e.fx.ritualDmgInt) ? '+' + d.A.INT : ''; App.rollExpr({ expr: def.dmg.dice + add, label: `${def.name}: ${def.dmg.type || 'efeito'}`, kind: 'dano', cid: ch.id, charName: ch.ident.name }); }
        save(ch); App.render();
      });
    }, true);
  }
  function addRitualModal() {
    const { ch } = current(); const d = App.compute(ch); const known = new Set(ch.rituals.map(r => r.ref)); const all = App.list('rituals', ch);
    App.modal(`<div class="mh"><h3>Adicionar ritual</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="row" style="margin-bottom:10px"><input type="search" id="rq" placeholder="Buscar" style="flex:1"><input type="hidden" id="re" value=""><select id="rcirc" style="width:130px"><option value="">Todos</option>${[1, 2, 3, 4].map(c => `<option value="${c}">${c}º círculo</option>`).join('')}</select></div>
      <div class="elfilter" role="group" aria-label="Filtrar por elemento"><button class="on" data-elf="">Todos</button>${R.ELEMENTS.map(e => `<button data-elf="${e}" class="el-${e}">${IC.el(e)}<span>${ELN[e]}</span></button>`).join('')}<button data-elf="var"><span>Variáveis</span></button></div>
      <div id="rlist">${all.map(r => `<div class="acc" data-el="${esc(ritVariable(r) ? 'var' : (r.el || []).join(' '))}" data-c="${r.circ}"><div class="hd" data-act="det-catritual" data-id="${esc(r.id)}">${ritVariable(r) ? '' : `<img class="thumb" src="${IC.src(IC.defaultFor('ritual', r.el[0])).replace(/"/g, '%22')}" alt="">`}<div><div class="tt">${esc(r.name)}</div><div class="meta"><span class="chip el-${esc(r.el[0])}">${(r.el || []).map(e => ELN[e]).join('/')} ${r.circ}</span> ${esc(r.sum || '')}${d.maxCircle != null && r.circ > d.maxCircle ? ' <span style="color:var(--warn)">· acima do seu círculo</span>' : ''}</div></div><span style="margin-left:auto">${known.has(r.id) ? '<span class="tiny dim">já conhece</span>' : `<button class="addplus" data-act="pick-ritual" data-id="${esc(r.id)}" aria-label="Aprender ${esc(r.name)}">+</button>`}</span></div></div>`).join('')}</div>
      <p class="tiny muted">Ritual que não está no catálogo? Cadastre em Conteúdo → Rituais.</p></div>`, m => {
      const f = () => { const q = m.querySelector('#rq').value.toLowerCase(), e = m.querySelector('#re').value, c = m.querySelector('#rcirc').value; m.querySelectorAll('#rlist .acc').forEach(x => x.hidden = (q && !x.textContent.toLowerCase().includes(q)) || (e && !x.dataset.el.split(' ').includes(e)) || (c && x.dataset.c !== c)); };
      const st = App.ritCat || {}; const save = () => { const mb = m.querySelector('.mb'); App.ritCat = { q: m.querySelector('#rq').value, e: m.querySelector('#re').value, c: m.querySelector('#rcirc').value, top: mb ? mb.scrollTop : 0 }; };
      ['#rq', '#rcirc'].forEach(s => m.querySelector(s).addEventListener('input', () => { f(); save(); }));
      m.querySelectorAll('[data-elf]').forEach(b => b.addEventListener('click', () => { m.querySelector('#re').value = b.dataset.elf; m.querySelectorAll('[data-elf]').forEach(x => x.classList.toggle('on', x === b)); f(); save(); }));
      // reabrindo pelo "Voltar": mesma busca, filtros e posição
      if (st.q != null) { m.querySelector('#rq').value = st.q || ''; m.querySelector('#rcirc').value = st.c || ''; m.querySelector('#re').value = st.e || ''; m.querySelectorAll('[data-elf]').forEach(x => x.classList.toggle('on', x.dataset.elf === (st.e || ''))); f(); const mb = m.querySelector('.mb'); if (mb) setTimeout(() => { mb.scrollTop = st.top || 0; }, 0); }
      m.addEventListener('click', e => { if (e.target.closest('[data-act="det-catritual"]')) save(); }, true);
      const mb0 = m.querySelector('.mb'); if (mb0) mb0.addEventListener('scroll', () => { if (App.ritCat) App.ritCat.top = mb0.scrollTop; });
    }, true);
  }
  function addPowerModal(g) {
    const { ch } = current(); const typeMap = { classe: [ch.classId, 'todas'], geral: ['geral'], paranormal: ['paranormal'] };
    let list = App.list('powers', ch); if (typeMap[g]) list = list.filter(p => typeMap[g].includes(p.type)); if (g === 'homebrew') list = App.hb.powers || []; if (g === 'especial') list = [];
    App.modal(`<div class="mh"><h3>Adicionar poder</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="row" style="margin-bottom:10px"><input type="search" id="pq" placeholder="Buscar" style="flex:1"><button class="btn sm outline" data-act="pick-power" data-id="" data-g="${g}">Criar personalizado</button></div>
      <div id="plist">${list.map(p => `<div class="acc"><div class="hd" data-act="det-catpower" data-id="${esc(p.id)}"><div><div class="tt">${esc(p.name)} <span class="tiny dim">${p.book === 'sah' ? 'SaH' : p.book === 'homebrew' ? 'homebrew' : 'LR'}</span></div><div class="meta">${p.req ? '<b>Req.:</b> <i>' + esc(p.req) + '</i> · ' : ''}${esc(p.desc)}</div></div><span style="margin-left:auto"><button class="addplus" data-act="pick-power" data-id="${esc(p.id)}" data-g="${g}" aria-label="Adicionar ${esc(p.name)}">+</button></span></div></div>`).join('') || '<div class="empty">Crie uma habilidade personalizada.</div>'}</div></div>`, m => {
      App._lastPowerGroup = g; const pst = (App.powCat && App.powCat.g === g) ? App.powCat : { g, q: '', top: 0 }; App.powCat = pst;
      const pf = () => { const q = m.querySelector('#pq').value.toLowerCase(); m.querySelectorAll('#plist .acc').forEach(c => c.hidden = !c.textContent.toLowerCase().includes(q)); };
      m.querySelector('#pq').addEventListener('input', e => { pst.q = e.target.value; pf(); });
      if (pst.q) { m.querySelector('#pq').value = pst.q; pf(); } const mb = m.querySelector('.mb'); if (mb) { setTimeout(() => { mb.scrollTop = pst.top || 0; }, 0); mb.addEventListener('scroll', () => { pst.top = mb.scrollTop; }); }
    }, true);
  }
  // seletor de imagem
  App.pickImage = function (title, onPick) {
    App.modal(`<div class="mh"><h3>${esc(title)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="row" style="margin-bottom:12px"><label class="btn primary">Enviar imagem<input type="file" accept="image/*" id="imgUp" hidden></label><button class="btn" id="imgRm">Remover imagem</button></div>
      <span class="label">Biblioteca</span><div class="libgrid" style="margin-top:8px">${IC.library.map(x => `<button data-lib="${x.id}" title="${esc(x.name)}"><img src="${IC.src(x.id).replace(/"/g, '%22')}" alt="${esc(x.name)}"></button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:10px">${Store.S.mode === 'cloud' ? 'Imagens enviadas ficam no armazenamento online da plataforma.' : 'Modo local: a imagem é guardada em tamanho reduzido na ficha.'}</p></div>`, m => {
      m.addEventListener('click', e => { const b = e.target.closest('[data-lib]'); if (b) { App.closeModal(); onPick(b.dataset.lib); } });
      m.querySelector('#imgRm').addEventListener('click', () => { App.closeModal(); onPick(''); });
      m.querySelector('#imgUp').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; App.toast('Enviando imagem…'); try { const r = await IC.upload(f); App.closeModal(); onPick(r.ref); if (!r.online && Store.S.mode === 'cloud') App.toast('Armazenamento online indisponível para você; a imagem foi guardada reduzida na ficha.', 5000); } catch (err) { App.toast('Não foi possível enviar: ' + err.message); } });
    }, true);
  };

  // ---------- dano ----------
  function rollDamage(ch, it, a, crit, extraFlat) {
    const flat = a.dmgFlat + (extraFlat || 0);
    let base; try { base = App.Dice.roll(a.dmgDice + (flat ? sg(flat) : ''), { critMult: crit ? a.mult : null }); } catch (e) { return App.toast(e.message); }
    const groups = base.parts.map(p => ({ label: p.label, rolls: p.rolls, sides: p.sides })); let total = base.total;
    for (const x of a.extra) { const r = App.Dice.roll(x.dice, { critMult: crit && x.crit ? a.mult : null }); total += r.total; r.parts.forEach(p => groups.push({ label: p.label + ' ' + x.type, rolls: p.rolls, sides: p.sides })); }
    App.publishRoll({ type: 'roll', kind: 'dano', label: `Dano: ${it.name}${a.dtype ? ' (' + a.dtype + ')' : ''}`, charName: ch.ident.name, cid: ch.id, mode: 'expr', groups, mod: base.mod, mult: 1, total, crit: !!crit, parts: a.dmgParts }, ch.id);
  }
  function attackModal(it) {
    const { ch } = current(); const d = App.compute(ch); const a = R.attackProfile(ch, D, App.hb, it, d); const ae = d.ataqueEspecial;
    App.modal(`<div class="mh"><h3>Atacar com ${esc(it.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><div class="facts">${fact('Teste', (a.dice < 1 ? '2d20 (pior)' : a.dice + 'd20') + sg(a.atk), true)}${fact('Dano', a.dmgDice + (a.dmgFlat ? sg(a.dmgFlat) : '') + a.extra.map(x => '+' + x.dice).join(''), true)}${fact('Crítico', a.threat + '/x' + a.mult, true)}</div>
      <div class="grid g3"><label class="f">Bônus no ataque<input type="number" id="abon" value="0"></label><label class="f">Dados ±O no ataque<input type="number" id="adice" value="0"></label><label class="f">Bônus no dano<input type="number" id="dbon" value="0"></label></div>
      ${ae ? `<div class="grid g2" style="margin-top:8px"><label class="f">Ataque Especial: +5 no ataque ×<input type="number" id="aeA" min="0" value="0"></label><label class="f">Ataque Especial: +5 no dano ×<input type="number" id="aeD" min="0" value="0"></label></div><p class="tiny dim">Primeiro +5 custa 2 PE, cada +5 seguinte +1 PE. Máximo agora: ${ae.bonus / 5} (${ae.pe} PE).</p>` : ''}
      <label class="chk"><input type="checkbox" id="adm" checked> Rolar o dano logo após (dobra os dados se o d20 atingir a margem)</label>
      <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="ago">Rolar ataque</button></div></div>`, m => {
      m.querySelector('#ago').addEventListener('click', () => {
        const ab = Number(m.querySelector('#abon').value) || 0, adice = Number(m.querySelector('#adice').value) || 0, db = Number(m.querySelector('#dbon').value) || 0;
        let aeA = 0, aeD = 0, pe = 0;
        if (ae) { aeA = Math.max(0, Number(m.querySelector('#aeA').value) || 0); aeD = Math.max(0, Number(m.querySelector('#aeD').value) || 0); const n = aeA + aeD; if (n > ae.bonus / 5) return App.toast(`Máximo de ${ae.bonus / 5} bônus neste NEX.`); if (n) pe = 1 + n; if (pe > d.peLimit && n > 1) return App.toast(`Custo ${pe} PE acima do limite por turno (${d.peLimit}).`); }
        App.closeModal(); if (pe) { R.applyResource(ch, d, d.semSan ? 'pd' : 'pe', -pe); save(ch); }
        const r = App.rollTest({ label: `Ataque: ${it.name}`, kind: 'ataque', dice: a.dice + adice, bonus: a.atk + ab + aeA * 5, cid: ch.id, charName: ch.ident.name, parts: a.atkParts.concat(ab ? [['Situacional', ab]] : [], aeA ? [['Ataque Especial', aeA * 5]] : []), extra: priceNote(ch, d, a.skillId), threat: a.threat });
        const crit = !r.worst && r.chosen >= a.threat;
        if (m.querySelector('#adm').checked) rollDamage(ch, it, a, crit, db + aeD * 5); App.render();
      });
    }, true);
  }
  function priceNote(ch, d, skillId) {
    const s = d.skills[skillId]; if (!s) return null; const n = d.cursePrice; const map = { INT: 'conhecimento', AGI: 'energia', PRE: 'morte', FOR: 'sangue', VIG: 'sangue' };
    const el = map[s.attr]; return el && n[el] ? `Preço da maldição: se falhar, −${2 * n[el]} SAN (${n[el]} maldição(ões) de ${ELN[el]}).` : null;
  }

  // ---------- impressão / PDF ----------
  function printableHTML(ch) {
    const d = App.compute(ch);
    const skr = Object.values(d.skills).map(s => `<tr><td>${esc(s.name)}</td><td>${s.attr}</td><td>${s.gradeName}</td><td style="text-align:right">${sg(s.bonus)}</td></tr>`).join('');
    const pw = ch.powers.map(p => { const pi = powerInfo(p); return `<li><b>${esc(pi.name)}</b> — ${esc(pi.desc)}</li>`; }).join('');
    const rt = ch.rituals.map(r => { const def = R.ritualDef(r, D, App.hb) || r.custom || {}; return `<li><b>${esc(def.name)}</b> (${esc(ELN[r.el || def.el[0]])} ${def.circ}) — ${esc(def.exec)}, ${esc(def.range)}, ${esc(def.dur)}. ${esc(def.sum || '')}</li>`; }).join('');
    const inv = ch.inventory.map(i => `<li>${esc(i.name)} ×${i.qty} — cat. ${CAT[App.itemCategory(i)]}, ${R.itemSpaces(i)} esp.${i.weapon ? ` — ${esc(i.weapon.dmg)} ${i.weapon.threat}/x${i.weapon.mult}` : ''}</li>`).join('');
    const conds = d.cond.ids.map(id => (condDef(id) || { name: id }).name).join(', ');
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(ch.ident.name)}</title><style>body{font:12px/1.4 Arial,sans-serif;color:#111;margin:24px}h1{margin:0}h2{font-size:14px;border-bottom:1px solid #999;margin:14px 0 6px}table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #ddd;padding:2px 4px}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.b{border:1px solid #999;padding:6px}.c2{columns:2}</style></head><body>
      <h1>${esc(ch.ident.name)}</h1><p>${esc(d.cls ? d.cls.name : '')} · ${esc(d.origin ? d.origin.name : '')} · ${esc(d.trail ? d.trail.name : '')} · NEX ${d.nex}% · ${esc(d.patente.name)} · Jogador: ${esc(ch.ident.player)}</p>
      <div class="g">${R.ATTRS.map(a => `<div class="b">${a}: <b>${ch.attrs[a]}</b></div>`).join('')}<div class="b">PV ${d.pv.cur}/${d.pv.max}</div><div class="b">PE ${d.pe.cur}/${d.pe.max}</div><div class="b">SAN ${d.san.cur}/${d.san.max}</div><div class="b">Defesa ${d.defesa}</div><div class="b">Desloc. ${d.desloc}m</div><div class="b">Limite PE ${d.peLimit}</div><div class="b">Carga ${d.carga.used}/${d.carga.cap}</div></div>
      <h2>Perícias</h2><div class="c2"><table>${skr}</table></div><h2>Habilidades e poderes</h2><ul>${d.progression.class.concat(d.progression.trail).filter(a => a.unlocked).map(a => `<li><b>${esc(a.name)}</b> — ${esc(a.desc)}</li>`).join('')}${pw}</ul>
      <h2>Rituais</h2><ul>${rt || '<li>—</li>'}</ul><h2>Inventário</h2><ul>${inv || '<li>—</li>'}</ul><h2>Condições</h2><p>${esc(conds || '—')}</p>
      <h2>Aparência</h2><p>${esc(ch.ident.appearance)}</p><h2>Personalidade</h2><p>${esc(ch.ident.personality)}</p><h2>Histórico</h2><p>${esc(ch.ident.history)}</p><h2>Objetivo</h2><p>${esc(ch.ident.goals)}</p><h2>Anotações</h2><p>${esc(ch.ident.notes)}</p>
      <script>window.onload=function(){try{window.print()}catch(e){}}<\/script></body></html>`;
  }
  async function exportPDF(ch) {
    App.toast('Gerando PDF…');
    try {
      if (!window.jspdf) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4' }); const d = App.compute(ch); let y = 48; const L = 48, W = 500;
      const line = (t, size, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size || 10); for (const l of doc.splitTextToSize(String(t || ''), W)) { if (y > 790) { doc.addPage(); y = 48; } doc.text(l, L, y); y += (size || 10) * 1.35; } };
      line(ch.ident.name || 'Agente', 20, true); line(`${d.cls ? d.cls.name : ''} · ${d.origin ? d.origin.name : ''} · ${d.trail ? d.trail.name : ''} · NEX ${d.nex}% · ${d.patente.name}`, 10);
      line(R.ATTRS.map(a => `${a} ${ch.attrs[a]}`).join('   '), 11, true);
      line(`PV ${d.pv.cur}/${d.pv.max}   PE ${d.pe.cur}/${d.pe.max}   SAN ${d.san.cur}/${d.san.max}   Defesa ${d.defesa}   Desloc. ${d.desloc}m   Limite PE ${d.peLimit}`, 10);
      y += 6; line('PERÍCIAS', 12, true); line(Object.values(d.skills).map(s => `${s.name} (${s.attr}) ${sg(s.bonus)}`).join(' · '), 9);
      y += 6; line('HABILIDADES E PODERES', 12, true); for (const a of d.progression.class.concat(d.progression.trail).filter(a => a.unlocked)) line(`${a.name}: ${a.desc}`, 9); for (const p of ch.powers) { const pi = powerInfo(p); line(`${pi.name}: ${pi.desc}`, 9); }
      y += 6; line('RITUAIS', 12, true); for (const r of ch.rituals) { const def = R.ritualDef(r, D, App.hb) || r.custom || {}; line(`${def.name} (${ELN[r.el || def.el[0]]} ${def.circ}) — ${def.exec}, ${def.range}, ${def.dur}. ${def.sum || ''}`, 9); }
      y += 6; line('INVENTÁRIO', 12, true); for (const i of ch.inventory) line(`${i.name} ×${i.qty} — cat. ${CAT[App.itemCategory(i)]}, ${R.itemSpaces(i)} esp.`, 9);
      y += 6; line('HISTÓRICO', 12, true); line(ch.ident.history, 9); line('ANOTAÇÕES', 12, true); line(ch.ident.notes, 9);
      const ok = await App.download((ch.ident.name || 'ficha').replace(/\s+/g, '_') + '.pdf', doc.output('blob'), 'application/pdf'); if (!ok) App.toast('Download não liberado neste navegador.');
    } catch (e) { App.toast('Não foi possível gerar o PDF: ' + (e.message || e)); }
  }
  App.download = (function (orig) { return async function (filename, data, type) { if (data instanceof Blob) { try { const dl = window.claude && await window.claude.use('downloads'); if (dl) { await dl.save({ filename, data }); return true; } } catch (e) { if (e && e.code === 'declined') return true; } return false; } return orig(filename, data, type); }; })(App.download);

  // ---------- ações ----------
  App.filt = App.filt || {};
  function withChar(fn, allowRo) { return (el, e) => { const { ch, ro } = current(); if (!ch) return; if (ro && !allowRo) return; fn(ch, el, e); }; }
  const resLabel = { pv: 'PV', pe: 'PE', san: 'SAN', pd: 'PD' };
  Object.assign(App.actions, {
    'tab': (el) => { App.sheetTab = el.dataset.t; App.render(); },
    'acc': (el) => { const k = el.dataset.k; openSet.has(k) ? openSet.delete(k) : openSet.add(k); App.render(); },
    'attr-edit': () => { App.attrEdit = !App.attrEdit; App.render(); },
    'res-step': withChar((ch, el) => { const k = el.dataset.k, v = Number(el.dataset.v); const d = App.compute(ch); R.applyResource(ch, d, k, v); if (k === 'pv' && ch.cur.pv > 0) ch.deathTurns = 0; save(ch); App.render(); clearTimeout(App._actT); App._actAcc = (App._actAcc || 0) + v; App._actK = k; App._actT = setTimeout(() => { if (App._actAcc && App.activity) App.activity(ch, `${App._actAcc > 0 ? '+' : ''}${App._actAcc} ${resLabel[App._actK]}`); App._actAcc = 0; }, 1500); }),
    'res-edit': withChar((ch, el) => { const k = el.dataset.k; const d = App.compute(ch); const r = d[k];
      App.ask(`${resLabel[k]}: ${r.cur}/${r.max}${r.temp ? ' (+' + r.temp + ' temp.)' : ''}`, [{ id: 'op', label: 'Operação', type: 'select', value: 'dmg', options: [['dmg', k === 'pv' ? 'Receber dano' : 'Gastar / perder'], ['heal', 'Recuperar'], ['set', 'Definir valor atual'], ['temp', 'Adicionar temporários'], ['tempset', 'Definir temporários']] }, { id: 'v', label: 'Valor', type: 'number', value: 1 }],
        v => { const n = Math.max(0, Number(v.v) || 0); if (v.op === 'dmg') R.applyResource(ch, d, k, -n); else if (v.op === 'heal') R.applyResource(ch, d, k, n); else if (v.op === 'set') ch.cur[k] = Math.min(n, r.max); else if (v.op === 'temp') ch.temp[k] = (Number(ch.temp[k]) || 0) + n; else ch.temp[k] = n; if (k === 'pv' && ch.cur.pv > 0) ch.deathTurns = 0; save(ch); App.render(); App.activity && App.activity(ch, `${resLabel[k]} ${v.op === 'dmg' ? '−' + n : v.op === 'heal' ? '+' + n : '→ ' + n}`); }, 'Aplicar'); }),
    'sheet-priv': withChar((ch) => { ch.privacy = ch.privacy === 'privada' ? 'publica' : 'privada'; Store.saveSheet(ch, true); App.render(); App.toast(ch.privacy === 'privada' ? 'Ficha privada: só você e o mestre veem.' : 'Ficha pública: todos da campanha podem ver.'); }),
    'nex-set': withChar((ch, el) => { const d = App.compute(ch); const n = Number(el.value);
      if (d.survivor) { if (n > ch.stage) R.levelUpKeepCurrents(ch, D, App.hb, null, n); else ch.stage = n; }
      else { if (n > ch.nex) R.levelUpKeepCurrents(ch, D, App.hb, n); else { ch.nex = n; const a = App.compute(ch); for (const k of ['pv', 'pe', 'san', 'pd']) if (ch.cur[k] > a[k].max) ch.cur[k] = a[k].max; } }
      save(ch); App.render(); App.toast(d.survivor ? `Estágio ${n}` : `NEX ${n}%`); }),
    'nex-edit': withChar((ch) => { const d = App.compute(ch); if (d.survivor) return App.ask('Estágio', [{ id: 's', label: 'Estágio', type: 'select', value: ch.stage, options: [1, 2, 3, 4, 5].map(s => [s, s]) }], v => { const n = Number(v.s); if (n > ch.stage) R.levelUpKeepCurrents(ch, D, App.hb, null, n); else ch.stage = n; save(ch); App.render(); });
      if (d.mundane) return App.toast('Mundano tem NEX 0%. Para virar agente, troque a classe no topo da ficha.');
      App.ask('NEX', [{ id: 'n', label: 'NEX', type: 'select', value: ch.nex, options: R.NEX_STEPS.map(n => [n, n + '%']) }], v => { const n = Number(v.n); if (n > ch.nex) R.levelUpKeepCurrents(ch, D, App.hb, n); else { ch.nex = n; const a = App.compute(ch); for (const k of ['pv', 'pe', 'san', 'pd']) if (ch.cur[k] > a[k].max) ch.cur[k] = a[k].max; } save(ch); App.render(); }, 'Aplicar'); }),
    'death': withChar((ch, el) => { ch.deathTurns = el.dataset.d === '0' ? 0 : (ch.deathTurns || 0) + 1; save(ch); App.render(); if (ch.deathTurns >= 3) App.toast('Três turnos morrendo na mesma cena: o personagem morre (LR p.88).', 6000); }),
    'attr': withChar((ch, el) => { const a = el.dataset.a; ch.attrs[a] = Math.max(0, Math.min(9, ch.attrs[a] + Number(el.dataset.d))); save(ch); App.render(); }),
    'roll-attr': withChar((ch, el) => { const a = el.dataset.a; const d = App.compute(ch); const dice = ch.attrs[a] + (d.curses.attrTest[a] || 0) + (d.cond.dice.all || 0) + Math.min(0, d.cond.dice.attr[a] || 0); App.rollTest({ label: `Teste de ${R.ATTR_NAMES[a]}`, kind: 'atributo', dice, bonus: 0, cid: ch.id, charName: ch.ident.name }); }),
    'roll-skill': withChar((ch, el) => doSkillRoll(ch, el.dataset.s)),
    'roll-skill-alt': withChar((ch, el) => skillRollModal(ch, el.dataset.s)),
    'rit-tog': (el) => { const k = el.dataset.k; const C = App.ritClosed; if (C.has(k)) C.delete(k); else C.add(k); App.render(); },
    'cond-auto': withChar((ch) => { ch.settings = ch.settings || {}; ch.settings.condAuto = ch.settings.condAuto === false ? true : false; save(ch); App.render(); App.toast(`Automatização de condições ${ch.settings.condAuto === false ? 'desligada' : 'ligada'}.`); }),
    'hab-locked': () => { App.showLockedAbil = !App.showLockedAbil; App.render(); },
    'hab-add': () => { const opts = POWER_GROUPS.filter(([g]) => !['origem', 'variavel'].includes(g)); App.modal(`<div class="mh"><h3>Adicionar habilidade</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div><div class="mb"><p class="small muted" style="margin-top:0">Escolha o tipo para abrir a biblioteca.</p><div class="pickgrid">${opts.map(([g, t]) => `<button class="pickbtn" data-act="add-power" data-g="${g}"><b>${esc(t)}</b></button>`).join('')}</div></div>`, null, true); },
    'hab-new': withChar((ch) => { const opts = POWER_GROUPS.filter(([g]) => !['origem', 'variavel'].includes(g)); App.ask('Nova habilidade personalizada', [{ id: 'g', label: 'Categoria', type: 'select', value: 'especial', options: opts.map(([g, t]) => [g, t]) }], v => App.newCustomPower(ch, v.g), 'Criar'); }),
    'res-temp': withChar((ch, el) => { const k = el.dataset.k; const d = App.compute(ch); const r = d[k]; const names = { pv: 'PV', pe: 'PE', san: 'SAN', pd: 'PD' };
      App.ask(`Pontos temporários de ${names[k]}`, [{ id: 'n', label: `Quantidade (atual ${r.cur}/${r.max}${r.temp ? ', temporários ' + r.temp : ''})`, type: 'number', value: '' },
        { id: 'mode', label: 'Se já houver temporários', type: 'select', value: 'maior', options: [['maior', 'Ficar com o maior valor (efeitos diferentes)'], ['somar', 'Somar (o efeito diz que é cumulativo)']].concat(r.temp ? [['zerar', `Remover os ${r.temp} temporários (efeito encerrado)`]] : []) }],
        v => { if (v.mode === 'zerar') { ch.temp = ch.temp || {}; ch.temp[k] = 0; save(ch); App.render(); return App.toast(`${names[k]} temporários removidos.`); } const n = Math.max(0, Math.floor(Number(v.n) || 0)); if (!n) return; ch.temp = ch.temp || {}; const cur = Number(ch.temp[k]) || 0; ch.temp[k] = v.mode === 'somar' ? cur + n : Math.max(cur, n); save(ch); App.render(); App.toast(`${names[k]} temporários: ${ch.temp[k]}. São gastos antes dos pontos normais e somem no fim da cena.`, 4000); }, 'Adicionar'); }),
    'res-temp-clear': withChar((ch, el) => { ch.temp = ch.temp || {}; ch.temp[el.dataset.k] = 0; save(ch); App.render(); }),
    'map-none': () => App.toast('O mapa da campanha ainda não foi disponibilizado pelo mestre.', 3500),
    'det-skill': (el) => App.skillInfo(el.dataset.s, App.route === 'wizard' && App.wiz ? App.wiz.ch : App.currentChar(), App.route === 'wizard' || App.isRO()),
    'det-res': (el) => { const ch = App.currentChar(); const d = App.compute(ch); const I = (window.OP_INFO || {}).RES || {}; const k = el.dataset.k; const r = I[k] || {};
      if (k === 'rd') return detailShell('Resistência a dano: ' + el.dataset.v, null, '', [fact('Valor', el.dataset.v, true), fact('Fonte', el.dataset.src || '—')].join(''), sec('O que é', `<p>${esc(r.text)}</p>`) + sec('Como funciona', `<p class="small">${esc(r.how)}</p>`));
      const s = d.skills[k]; detailShell(r.name || s.name, null, '', [fact('Teste', (s.dice < 1 ? '2d20 (pior)' : s.dice + 'd20') + sg(s.bonus), true), fact('Atributo', R.ATTR_NAMES[s.attr] || s.attr), fact('Grau', s.gradeName || '—'), d.resistBonus ? fact('Bônus em resistências', sg(d.resistBonus)) : ''].join(''),
        sec('O que é', `<p>${esc(r.text)}</p>`) + sec('Como funciona', `<p class="small">${esc(r.how)} ${esc((window.OP_INFO.TEST) || '')}</p>`) + sec('Composição do bônus', `<p class="small">${s.parts.map(p => esc(p[0]) + ' ' + sg(p[1])).join(' · ') || '—'}</p>`),
        !App.isRO() ? `<button class="btn ghost" data-act="roll-skill-alt" data-s="${k}">Outro atributo ou bônus…</button><button class="btn primary" data-act="roll-skill" data-s="${k}">Rolar ${esc(s.name)}</button>` : ''); },
    'det-prof': (el) => { const k = el.dataset.k; const P = (window.OP_INFO || {}).PROF || {}; const pen = (window.OP_INFO || {}).PROF_PEN || {}; const p = P[k] || { name: k, text: '' };
      const isArmor = ['leves', 'pesada'].includes(k); const ch = App.currentChar();
      const list = isArmor ? D.armor.filter(a => (k === 'leves' ? a.type === 'leve' : a.type !== 'leve')).map(a => a.name) : D.weapons.filter(w => w.prof === k && (w.book !== 'sah' || (ch && ch.settings.sah !== false))).map(w => w.name);
      detailShell(p.name, null, '', [fact('Tipo', isArmor ? 'Proteção' : 'Arma', true), fact('Itens no catálogo', list.length, true)].join(''), sec('Descrição', `<p>${esc(p.text)}</p>`) + sec('Permite usar sem penalidade', `<p class="small">${list.map(esc).join(', ') || '—'}</p>`) + sec('Sem proficiência', `<p class="small">${esc(isArmor ? pen.protecao : pen.arma)}</p>`)); },
    'det-defesa': withChar((ch) => { const d = App.compute(ch); detailShell('Defesa', null, '', [fact('Defesa', d.defesa, true), fact('Esquiva', d.esquiva == null ? 'exige treino em Reflexos' : d.esquiva, true), fact('Bloqueio (RD)', d.bloqueio == null ? 'exige treino em Fortitude' : d.bloqueio, true)].join(''), sec('Composição', `<p class="small">${d.defParts.map(p => esc(p[0]) + ' ' + sg(p[1])).join(' · ')}</p>`) + sec('Regras', '<p class="small">Uma ação especial de defesa por rodada, antes da rolagem do inimigo. Bloqueio: contra corpo a corpo, RD = bônus de Fortitude. Esquiva: + bônus de Reflexos na Defesa. Contra-ataque (treinado em Luta): se o ataque corpo a corpo errar, ataque de volta. LR p.88.</p>')); }, true),
    'det-pelimit': withChar((ch) => { const d = App.compute(ch); detailShell('Limite de PE por turno', null, '', [fact('Limite', d.peLimit, true), fact('Para DT', d.peLimitDT), fact('Para rituais', d.ritualPeLimit)].join(''), sec('Regra', `<p class="small">Máximo de PE gastos por turno (LR Tabela 1.2). Sempre é possível usar pelo menos uma habilidade em seu custo mínimo. ${d.mundane ? 'NEX 0% não consta na tabela; a plataforma usa 1.' : ''}</p>`)); }, true),
    'det-origin': withChar((ch) => { const d = App.compute(ch); const o = d.origin; const ro = App.isRO();
      const list = App.list('origins', ch);
      detailShell(o ? o.name : 'Origem', null, '', o ? [fact('Perícias', (o.skills || []).map(s => (D.skills.find(k => k.id === s) || { name: s }).name).join(', ') || 'à escolha', true), fact('Poder', o.power, true), fact('Fonte', o.book === 'sah' ? 'Sobrevivendo ao Horror' : o.book === 'homebrew' ? 'Homebrew' : 'LR')].join('') : '',
        (o ? sec('Poder de origem', `<p>${esc(o.desc)}</p>`) : '') + (!ro ? sec('Trocar origem', `<select id="pickOrigin"><option value="">—</option>${list.map(x => `<option value="${esc(x.id)}" ${x.id === ch.originId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><p class="tiny muted">Trocar a origem atualiza o poder de origem; marque as perícias novas na coluna de perícias.</p>`) : ''));
      const sel = document.getElementById('pickOrigin'); if (sel) sel.addEventListener('change', () => { ch.originId = sel.value; const no = R.getOrigin(ch, D, App.hb); ch.powers = ch.powers.filter(p => p.source !== 'origem'); if (no) ch.powers.unshift({ uid: R.uid(), source: 'origem', custom: { name: no.power, desc: no.desc, req: no.req || '' }, auto: true }); save(ch); App.closeModal(); App.render(); }); }, true),
    'det-class': withChar((ch) => { const d = App.compute(ch); const c = d.cls; const ro = App.isRO();
      App._bt = c && c.book !== 'homebrew' ? ['class:' + c.id, c.book === 'sah' ? 'SaH' : 'LR'] : null; detailShell(c ? c.name : 'Classe', null, '', c ? [fact('PV', `${c.pv0}+VIG${c.mundane ? '' : c.survivor ? ' (+' + c.pvN + '/estágio)' : ` (+${c.pvN}+VIG/NEX)`}`, true), fact('PE', `${c.pe0}+PRE${c.mundane ? '' : ' (+' + c.peN + (c.survivor ? '/estágio)' : '+PRE/NEX)')}`, true), fact('SAN', `${c.san0}${c.mundane ? '' : ' (+' + c.sanN + ')'}`, true), fact('Perícias', c.skillsText || ''), fact('Proficiências', c.prof || '')].join('') : '',
        (c ? sec('Habilidades', d.progression.class.map(a => `<div class="ability ${a.unlocked ? 'on' : 'off'}"><b>${esc(a.name)}</b> <span class="tiny dim">${esc(a.label)}</span><div class="small muted">${esc(a.desc)}</div></div>`).join('')) : '')
        + (!ro ? sec('Classe e trilha', `<div class="grid g2"><select id="pickClass">${App.classList(ch).map(x => `<option value="${esc(x.id)}" ${x.id === ch.classId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><select id="pickTrail"><option value="">— trilha —</option>${App.list('trails', ch).filter(t => t.cls === ch.classId).map(t => `<option value="${esc(t.id)}" ${t.id === ch.trailId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>`) : ''));
      const pc = document.getElementById('pickClass'), pt = document.getElementById('pickTrail');
      if (pc) pc.addEventListener('change', () => { ch.classId = pc.value; const nc = R.getClass(ch, D, App.hb); if (nc && nc.mundane) ch.nex = 0; else if (nc && nc.survivor) { ch.nex = 0; ch.stage = ch.stage || 1; } else if (!ch.nex) ch.nex = 5; const t = R.getTrail(ch, D, App.hb); if (t && t.cls !== ch.classId) ch.trailId = ''; save(ch); App.closeModal(); App.render(); });
      if (pt) pt.addEventListener('change', () => { ch.trailId = pt.value; save(ch); App.closeModal(); App.render(); }); }, true),
    'det-ability': withChar((ch, el) => { const d = App.compute(ch); const a = (el.dataset.src === 'trail' ? d.progression.trail : d.progression.class)[Number(el.dataset.i)]; if (!a) return; const ov = App.abilityOv(ch, el.dataset.src, a) || {}; const ro = App.isRO(); App._bt = ['abil:' + el.dataset.src + ':' + a.name, '']; detailShell(ov.name || a.name, null, '', [fact('Fonte', el.dataset.src === 'trail' ? 'Trilha ' + (d.trail ? d.trail.name : '') : 'Classe ' + (d.cls ? d.cls.name : ''), true), fact('Liberada em', a.label, true), fact('Situação', a.unlocked ? 'Liberada' : 'Bloqueada')].join(''), sec('Descrição', `<p style="white-space:pre-wrap">${esc(ov.desc || a.desc)}</p>`) + (ov.name || ov.desc ? `<p class="tiny" style="color:var(--acc2)">Texto editado nesta ficha.</p>` : '') + (a.fx && Object.keys(a.fx).length ? `<p class="small muted">Aplicado automaticamente: ${esc(JSON.stringify(a.fx))}</p>` : ''), !ro ? `<button class="btn primary" data-act="ed-ability" data-src="${el.dataset.src}" data-i="${el.dataset.i}">Editar</button>` : ''); }, true),
    'det-power': withChar((ch, el) => { const p = ch.powers.find(x => x.uid === el.dataset.u); if (p) powerDetail(ch, p, null, App.isRO()); }, true),
    'det-catpower': (el) => { const p = App.list('powers', App.currentChar()).concat(App.hb.powers || []).find(x => x.id === el.dataset.id); if (p) { const g = App._lastPowerGroup; powerDetail(App.currentChar(), null, p, true); App._modalBack = () => addPowerModal(g); } },
    'det-ritual': withChar((ch, el) => { const r = ch.rituals.find(x => x.uid === el.dataset.u); if (!r) return; ritualDetail(ch, r, R.ritualDef(r, D, App.hb) || r.custom || {}, App.compute(ch), App.isRO()); }, true),
    'det-catritual': (el) => { const ch = App.currentChar(); const def = App.list('rituals', ch).find(r => r.id === el.dataset.id); if (def) { ritualDetail(ch, null, def, App.compute(ch), true); App._modalBack = () => addRitualModal(); } },
    // Voltar: retorna ao catálogo de onde a janela veio; vindo da ficha, só fecha (a lista e a posição continuam iguais)
    'modal-back': () => { const fn = App._modalBack; App._modalBack = null; if (fn) fn(); else App.closeModal(); },
    'det-item': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); if (it) itemDetail(ch, it, App.compute(ch), App.isRO()); }, true),
    'det-cond': (el) => { const ch = App.currentChar(); const c = (ch.conditions || []).find(x => x.uid === el.dataset.u) || {}; const def = condDef(el.dataset.id) || {}; App._bt = def && def.id && !String(def.id).startsWith('custom_') ? ['cond:' + def.id, 'LR p.310'] : null; detailShell(c.name || def.name || 'Condição', null, '', [fact('Tipo', def.kind || '—', true), fact('Duração', c.duration || (c.rounds ? c.rounds + ' rodada(s)' : 'até o fim da cena')), fact('Situação', c.active !== false ? 'Ativa' : 'Encerrada', true)].join(''), sec('Efeitos', `<p>${esc(c.desc || def.desc || '')}</p>`) + `<p class="tiny dim">LR p.310. Condições iguais não se acumulam.</p>`); },
    'add-power': (el) => addPowerModal(el.dataset.g),
    'pick-power': withChar((ch, el) => { const g = el.dataset.g, id = el.dataset.id; const def = id ? App.list('powers', ch).concat(App.hb.powers || []).find(p => p.id === id) : null;
      const p = { uid: R.uid(), ref: id || null, source: g, nex: ch.nex, custom: id ? null : { name: 'Nova habilidade', desc: '', req: '' } };
      if (g === 'paranormal' && def && def.type === 'paranormal') p.transcend = true; if (def && def.fx && def.fx.elem && def.fx.elem !== 'var') p.elem = def.fx.elem;
      ch.powers.push(p); App.closeModal(); save(ch); App.render(); if (!id) powerDetail(ch, p, null, false); }),
    'del-power': withChar((ch, el) => { ch.powers = ch.powers.filter(p => p.uid !== el.dataset.u); App.closeModal(); save(ch); App.render(); }),
    'use-power': withChar((ch, el) => { const p = ch.powers.find(x => x.uid === el.dataset.u); const d = App.compute(ch); const cost = Number(p.cost) || 0; const key = d.semSan ? 'pd' : 'pe'; const avail = d[key].cur + d[key].temp;
      if (cost > avail) return App.toast(`${resLabel[key]} insuficientes (${avail}).`); if (cost > d.peLimit) App.toast(`Atenção: acima do limite por turno (${d.peLimit}).`);
      R.applyResource(ch, d, key, -cost); save(ch); App.closeModal();
      App.publishRoll({ type: 'roll', kind: 'habilidade', label: `Usou ${powerInfo(p).name}`, charName: ch.ident.name, cid: ch.id, mode: 'expr', groups: [], mod: 0, mult: 1, total: `−${cost} ${resLabel[key]}` }, ch.id); App.render(); }),
    'add-ritual': () => addRitualModal(),
    'pick-ritual': withChar((ch, el) => { const def = App.list('rituals', ch).find(r => r.id === el.dataset.id); ch.rituals.push(ritVariable(def) ? { uid: R.uid(), ref: def.id } : { uid: R.uid(), ref: def.id, el: def.el[0] }); if (App.ritOpen.has('init')) { if (ritVariable(def)) App.ritOpen.add('el:var'); else { App.ritOpen.add('el:' + def.el[0]); App.ritOpen.delete(`xc:${def.el[0]}:${def.circ}`); } } App.closeModal(); save(ch); App.render(); App.toast(`${def.name} aprendido.`); }),
    'del-ritual': withChar((ch, el) => { ch.rituals = ch.rituals.filter(r => r.uid !== el.dataset.u); App.closeModal(); save(ch); App.render(); }),
    'cast': (el) => castModal(el.dataset.u),
    'ritual-dmg': withChar((ch, el) => { const r = ch.rituals.find(x => x.uid === el.dataset.u); const def = R.ritualDef(r, D, App.hb) || r.custom; App.rollExpr({ expr: def.dmg.dice, label: def.name, kind: 'dano', cid: ch.id, charName: ch.ident.name }); }),
    'add-item': (el) => addItemModal(el.dataset.t),
    'pick-item': withChar((ch, el) => { const it = itemFromKey(el.dataset.k, ch); if (!it) return; ch.inventory.push(it); save(ch); App.render(); App.toast(`${it.name} adicionado.`); }),
    'add-custom-item': withChar((ch) => { App.ask('Item personalizado', [{ id: 'name', label: 'Nome', value: '' }, { id: 'kind', label: 'Categoria do inventário', type: 'select', value: 'custom', options: [['arma', 'Arma'], ['municao', 'Munição'], ['protecao', 'Proteção'], ['granada', 'Granada/explosivo'], ['geral', 'Item geral'], ['paranormal', 'Item paranormal'], ['amaldicoado', 'Item amaldiçoado'], ['custom', 'Personalizado']] }, { id: 'cat', label: 'Categoria (0–IV)', type: 'number', value: 0 }, { id: 'spaces', label: 'Espaços', type: 'number', value: 1 }], v => {
      const it = { uid: R.uid(), kind: v.kind, name: v.name || 'Item', cat: v.cat, spaces: v.spaces, qty: 1, carried: true, mods: [], curses: [], custMods: [], desc: '' };
      if (v.kind === 'arma') it.weapon = { kind: 'cac', prof: 'simples', grip: 'uma', dmg: '1d6', threat: 20, mult: 2, range: '', dtype: '' };
      if (v.kind === 'protecao') it.armor = { type: 'leve', def: 5, pen: 0, rd: '' }; if (v.kind === 'granada') it.explosive = { dmg: '', area: 'raio 6m (alcance médio)', res: '', effect: '' };
      ch.inventory.push(it); openSet.add('i:' + it.uid); save(ch); App.render(); }, 'Adicionar'); }),
    'del-item': withChar((ch, el) => { ch.inventory = ch.inventory.filter(i => i.uid !== el.dataset.u); save(ch); App.render(); }),
    'dup-item': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); const c = JSON.parse(JSON.stringify(it)); c.uid = R.uid(); ch.inventory.push(c); save(ch); App.render(); }),
    'equip': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); if (it.weapon || it.armor || it.kind === 'amaldicoado') it.equipped = !it.equipped; else it.wielded = !it.wielded; save(ch); App.render(); }),
    'rm-curse': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); it.curses = (it.curses || []).filter(c => c !== el.dataset.c); save(ch); App.render(); }),
    'add-custmod': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); App.ask('Propriedade ou modificação personalizada', [{ id: 'name', label: 'Nome', value: '' }, { id: 'effect', label: 'Efeito (texto)', value: '' }], v => { if (!v.name) return; it.custMods = (it.custMods || []).concat({ name: v.name, effect: v.effect }); save(ch); App.render(); }, 'Adicionar'); }),
    'rm-custmod': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); it.custMods.splice(Number(el.dataset.i), 1); save(ch); App.render(); }),
    'attack': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); if (it) { App.closeModal(); attackModal(it); } }),
    'damage': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); const a = R.attackProfile(ch, D, App.hb, it); App.ask('Rolar dano', [{ id: 'crit', label: 'Crítico?', type: 'select', value: '0', options: [['0', 'Não'], ['1', `Sim (dados ×${a.mult})`]] }, { id: 'b', label: 'Bônus situacional', type: 'number', value: 0 }], v => rollDamage(ch, it, a, v.crit === '1', v.b), 'Rolar'); }),
    'throw': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); const d = App.compute(ch); const dt = explosiveDT(it, d); App.closeModal();
      if (it.explosive.dmg) { const exprs = String(it.explosive.dmg).split('+'); App.rollExpr({ expr: exprs.join('+'), label: `${it.name}${dt ? ` · ${it.explosive.res.split(' DT')[0]} DT ${dt}` : ''}`, kind: 'dano', cid: ch.id, charName: ch.ident.name, parts: dt ? [['DT', dt]] : [] }); }
      else App.publishRoll({ type: 'roll', kind: 'habilidade', label: `Usou ${it.name}${dt ? ` (DT ${dt})` : ''}`, charName: ch.ident.name, cid: ch.id, mode: 'expr', groups: [], mod: 0, mult: 1, total: '—', extra: it.explosive.effect }, ch.id);
      it.qty = Math.max(0, (Number(it.qty) || 1) - 1); save(ch); App.render(); }),
    'add-attack': withChar((ch) => App.ask('Novo ataque', [{ id: 'name', label: 'Nome', value: '' }, { id: 'skill', label: 'Perícia', type: 'select', value: 'luta', options: D.skills.map(s => [s.id, s.name]) }, { id: 'bonus', label: 'Bônus extra no teste', type: 'number', value: 0 }, { id: 'dmg', label: 'Dano (ex.: 1d8+2)', value: '1d6' }, { id: 'threat', label: 'Margem de ameaça', type: 'number', value: 20 }, { id: 'mult', label: 'Multiplicador', type: 'number', value: 2 }, { id: 'range', label: 'Alcance', value: '' }], v => { ch.attacks.push(Object.assign({ uid: R.uid() }, v)); save(ch); App.render(); }, 'Adicionar')),
    'del-attack': withChar((ch, el) => { ch.attacks = ch.attacks.filter(a => a.uid !== el.dataset.u); save(ch); App.render(); }),
    'cattack': withChar((ch, el) => { const at = ch.attacks.find(a => a.uid === el.dataset.u); const d = App.compute(ch); const s = d.skills[at.skill] || d.skills.luta; const r = App.rollTest({ label: `Ataque: ${at.name}`, kind: 'ataque', dice: s.dice + (d.cond.dice.atk || 0), bonus: s.bonus + (Number(at.bonus) || 0), cid: ch.id, charName: ch.ident.name, parts: s.parts.concat(Number(at.bonus) ? [['Bônus do ataque', Number(at.bonus)]] : []), threat: Number(at.threat) || 20 }); }),
    'cdamage': withChar((ch, el) => { const at = ch.attacks.find(a => a.uid === el.dataset.u); App.ask('Rolar dano', [{ id: 'crit', label: 'Crítico?', type: 'select', value: '0', options: [['0', 'Não'], ['1', 'Sim']] }], v => App.rollExpr({ expr: at.dmg, label: `Dano: ${at.name}`, kind: 'dano', cid: ch.id, charName: ch.ident.name, critMult: v.crit === '1' ? Number(at.mult) || 2 : null }), 'Rolar'); }),
    'cond-add': withChar((ch, el) => { const id = el.dataset.id; const ex = ch.conditions.find(c => c.id === id && c.active !== false); if (ex) return App.toast('Essa condição já está ativa.'); ch.conditions.push({ uid: R.uid(), id, active: true, duration: '', rounds: '', startedAt: Date.now() }); save(ch); App.render(); App.activity && App.activity(ch, `ficou ${(condDef(id) || { name: id }).name.toLowerCase()}`); }),
    'cond-custom': withChar((ch, el) => App.ask('Condição personalizada', [{ id: 'name', label: 'Nome', value: '' }, { id: 'cat', label: 'Categoria', type: 'select', value: el.dataset.cat || 'fisica', options: [['fisica', 'Física'], ['mental', 'Mental']] }, { id: 'desc', label: 'Efeitos', type: 'textarea', value: '' }, { id: 'duration', label: 'Duração', value: '' }, { id: 'rounds', label: 'Rodadas (opcional)', type: 'number', value: '' }], v => { if (!v.name) return; ch.conditions.push({ uid: R.uid(), id: 'custom_' + R.uid(), cat: v.cat || 'fisica', name: v.name, desc: v.desc, duration: v.duration, rounds: v.rounds || '', active: true, startedAt: Date.now() }); save(ch); App.render(); }, 'Adicionar')),
    'cond-toggle': withChar((ch, el) => { const c = ch.conditions.find(x => x.uid === el.dataset.u); c.active = c.active === false; if (c.active) c.startedAt = Date.now(); else c.endedAt = Date.now(); save(ch); App.render(); }),
    'cond-tick': withChar((ch, el) => { const c = ch.conditions.find(x => x.uid === el.dataset.u); c.rounds = Math.max(0, (Number(c.rounds) || 0) - 1); if (!c.rounds) { c.active = false; c.endedAt = Date.now(); App.toast(`${c.name || (condDef(c.id) || {}).name} encerrada.`); } save(ch); App.render(); }),
    'cond-del': withChar((ch, el) => { ch.conditions = ch.conditions.filter(x => x.uid !== el.dataset.u); save(ch); App.render(); }),
    'add-mod': withChar((ch) => { ch.mods.push({ uid: R.uid(), name: 'Modificador', target: 'defesa', value: 0, active: true }); save(ch); App.render(); }),
    'del-mod': withChar((ch, el) => { ch.mods = ch.mods.filter(m => m.uid !== el.dataset.u); save(ch); App.render(); }),
    'level': withChar((ch, el) => { const up = el.dataset.d === '1'; const d = App.compute(ch);
      if (d.survivor) { const ns = Math.max(1, Math.min(5, ch.stage + (up ? 1 : -1))); if (up) R.levelUpKeepCurrents(ch, D, App.hb, null, ns); else ch.stage = ns; }
      else { const i = R.NEX_STEPS.indexOf(ch.nex); const nn = R.NEX_STEPS[Math.max(0, Math.min(R.NEX_STEPS.length - 1, (i < 0 ? 0 : i) + (up ? 1 : -1)))]; if (up) R.levelUpKeepCurrents(ch, D, App.hb, nn); else ch.nex = nn; }
      const after = App.compute(ch); for (const k of ['pv', 'pe', 'san', 'pd']) if (ch.cur[k] != null && ch.cur[k] > after[k].max) ch.cur[k] = after[k].max;
      save(ch); App.render(); const lvl = after.survivor ? ch.stage : ch.nex; const nov = after.progression.class.concat(after.progression.trail).filter(a => a.nex === lvl); if (up && nov.length) App.toast('Liberado: ' + nov.map(a => a.name).join(', '), 5000);
      App.activity && App.activity(ch, up ? `subiu para ${after.survivor ? 'estágio ' + ch.stage : 'NEX ' + ch.nex + '%'}` : 'teve a progressão reduzida'); }),
    'img-portrait': withChar((ch) => App.pickImage('Retrato do personagem', ref => { ch.ident.portrait = ref; save(ch); App.render(); })),
    'img-item': withChar((ch, el) => { const it = ch.inventory.find(i => i.uid === el.dataset.u); App.pickImage('Imagem do item', ref => { it.img = ref; save(ch); App.render(); }); }),
    'img-ritual': withChar((ch, el) => { const r = ch.rituals.find(i => i.uid === el.dataset.u); App.pickImage('Símbolo do ritual', ref => { r.img = ref; save(ch); App.render(); }); }),
    'img-power': withChar((ch, el) => { const p = ch.powers.find(i => i.uid === el.dataset.u); App.pickImage('Imagem da habilidade', ref => { p.img = ref; save(ch); App.render(); }); }),
    'print': withChar(async (ch) => { const ok = await App.download((ch.ident.name || 'ficha').replace(/\s+/g, '_') + '_impressao.html', printableHTML(ch), 'text/html'); App.toast(ok ? 'Abra o arquivo baixado e use Imprimir (ou Salvar como PDF).' : 'Download indisponível neste navegador.', 5000); }),
    'pdf': withChar((ch) => exportPDF(ch)),
    'back-camp': () => { const p = App.params.backTo || {}; App.go(p.route || 'shield', p); },
  });
  document.addEventListener('submit', e => { if (e.target.dataset.form === 'quickroll') { e.preventDefault(); const v = document.getElementById('quickExpr').value.trim(); const ch = App.currentChar(); if (v && ch) App.rollExpr({ expr: v, label: v, kind: 'livre', cid: ch.id, charName: ch.ident.name }); } });

  // vínculos
  function bindTarget(el) {
    const { ch, ro } = current(); if (!ch || ro) return null;
    if (el.dataset.bind) return { obj: ch, path: el.dataset.bind, ch };
    for (const [attr, list] of [['pbind', 'powers'], ['rbind', 'rituals'], ['ibind', 'inventory'], ['mbind', 'mods'], ['cbind', 'conditions']]) {
      const v = el.dataset[attr]; if (!v) continue; const [u, ...rest] = v.split('.'); const obj = ch[list].find(x => x.uid === u); if (!obj) return null; return { obj, path: rest.join('.'), ch };
    }
    return null;
  }
  function readVal(el) { if (el.type === 'checkbox') return el.checked; if (el.type === 'number' || el.dataset.num) { if (el.value === '') return ''; const n = Number(el.value); return Number.isFinite(n) ? n : 0; } return el.value; }
  App.onInput = function (e) {
    const el = e.target; if (!['sheet', 'camp', 'shield'].includes(App.route)) return;
    if (el.dataset.filt) { App.filt[el.dataset.filt] = el.value; clearTimeout(App._fT); App._fT = setTimeout(() => App.render(), 200); return; }
    if (!(el.tagName === 'TEXTAREA' || el.type === 'text')) return;
    const t = bindTarget(el); if (!t) return; App.setPath(t.obj, t.path, readVal(el)); save(t.ch);
  };
  App.onChange = function (e) {
    const el = e.target; if (!['sheet', 'camp', 'shield'].includes(App.route)) return;
    if (el.id === 'ritSort') { App.ritSort = el.value; return App.render(); }
    if (el.id === 'ritEl') { App.ritEl = el.value; return App.render(); }
    if (el.id === 'ritCirc') { App.ritCirc = el.value; return App.render(); }
    const { ch, ro } = current(); if (!ch || ro) return;
    if (el.dataset.imod) { const it = ch.inventory.find(i => i.uid === el.dataset.imod); it.mods = el.checked ? [...new Set((it.mods || []).concat(el.value))] : (it.mods || []).filter(m => m !== el.value); it.spacesAdj = (it.mods || []).reduce((s, id) => { const m = findMod(id); return s + (m && m.book === 'homebrew' ? Number(m.spaces) || 0 : 0); }, 0); save(ch); return App.render(); }
    if (el.dataset.icurse) { if (!el.value) return; const it = ch.inventory.find(i => i.uid === el.dataset.icurse); it.curses = [...new Set((it.curses || []).concat(el.value))]; save(ch); return App.render(); }
    if (el.dataset.ibonus) { const it = ch.inventory.find(i => i.uid === el.dataset.ibonus); const o = {}; el.value.split(',').forEach(p => { const [k, v] = p.split(':').map(s => s && s.trim()); if (k && v) o[k] = Number(v) || 0; }); it.skillBonus = o; save(ch); return App.render(); }
    const t = bindTarget(el); if (!t) return;
    const v = readVal(el);
    if (t.path.startsWith('choices.periteSkills.')) { const i = Number(t.path.split('.').pop()); ch.choices.periteSkills = (ch.choices.periteSkills || []).slice(); ch.choices.periteSkills[i] = v; }
    else App.setPath(t.obj, t.path, v);
    save(t.ch);
    const inModal = !!el.closest('.modal');
    if (!(el.tagName === 'TEXTAREA' || el.type === 'text')) { App.render(); }
    if (inModal && el.tagName === 'SELECT' && el.dataset.pbind) { /* mantém o modal aberto */ }
  };
})();
