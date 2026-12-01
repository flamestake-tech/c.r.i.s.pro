/* Edição de elementos da ficha: habilidades, poderes, rituais, itens (armas, munições, granadas, proteções, equipamentos),
   modificações e maldições. Regras:
   - conteúdo oficial nunca é alterado: a edição vira uma sobreposição guardada só nesta ficha ("ov") e pode ser restaurada;
   - conteúdo personalizado (criado pelo usuário) é editado e excluído de verdade;
   - toda janela de edição tem Salvar e Cancelar; nada é gravado antes de Salvar. */
(function () {
  'use strict';
  const App = window.App, D = App.D, R = App.R, esc = App.esc, IC = window.OP_ICONS;
  const ELN = R.ELEMENT_NAMES;
  const clone = (o) => JSON.parse(JSON.stringify(o == null ? null : o));
  const save = (ch) => App.saveChar(ch);
  const elOpts = R.ELEMENTS.map(e => [e, ELN[e]]);

  // ----- selo de procedência -----
  App.originBadge = function (kind) {
    const m = { oficial: ['Oficial', 'b-of'], editado: ['Editado nesta ficha', 'b-ed'], custom: ['Personalizado', 'b-cu'], homebrew: ['Homebrew', 'b-cu'] }[kind];
    return m ? `<span class="badge ${m[1]}">${m[0]}</span>` : '';
  };
  App.ritualOrigin = (r) => !r.ref ? 'custom' : (r.ov && Object.keys(r.ov).length ? 'editado' : (R.ritualBase(r, D, App.hb) || {}).book === 'homebrew' ? 'homebrew' : 'oficial');
  App.powerOrigin = (p) => !p.ref ? 'custom' : (p.ov && Object.keys(p.ov).length ? 'editado' : (R.powerBase(p, D, App.hb) || {}).book === 'homebrew' ? 'homebrew' : 'oficial');
  App.itemOrigin = (it) => !itemSrcKey(it) ? 'custom' : it.edited ? 'editado' : 'oficial';

  // ----- formulário genérico -----
  // spec: { title, badge, img (ref|undefined = sem imagem), fields:[[path,label,type,opts]], values, note, onSave(v,img), onRestore, onDelete, deleteLabel }
  function field(f, v) {
    const [k, label, type, opts] = f; const id = 'ed_' + k.replace(/\W/g, '_'); const val = v == null ? '' : v;
    if (type === 'select') return `<label class="f">${esc(label)}<select id="${id}">${opts.map(o => `<option value="${esc(o[0])}" ${String(val) === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    if (type === 'textarea') return `<label class="f span2">${esc(label)}<textarea id="${id}" style="min-height:${opts || 110}px">${esc(val)}</textarea></label>`;
    if (type === 'check') return `<label class="chk small"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${esc(label)}</label>`;
    return `<label class="f">${esc(label)}<input type="${type === 'number' ? 'number' : 'text'}" id="${id}" value="${esc(val)}" ${opts || ''}></label>`;
  }
  function read(m, fields) {
    const out = {};
    for (const [k, , type] of fields) {
      const el = m.querySelector('#ed_' + k.replace(/\W/g, '_')); if (!el) continue;
      let v = type === 'check' ? el.checked : el.value;
      if (type === 'number') v = v === '' ? '' : Number(v);
      out[k] = v;
    }
    return out;
  }
  function editForm(spec) {
    const draft = spec.values;
    const imgBlock = spec.img !== undefined ? `<div class="edimg"><div class="img">${IC.img(spec.img) || '<span class="muted tiny">sem imagem</span>'}</div><button class="btn sm" id="edImg">Trocar imagem</button>${spec.img ? '<button class="btn sm ghost" id="edImgRm">Remover</button>' : ''}</div>` : '';
    App.modal(`<div class="mh"><h3>${esc(spec.title)} ${spec.badge ? App.originBadge(spec.badge) : ''}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb">${spec.note ? `<div class="note small" style="margin-bottom:12px">${spec.note}</div>` : ''}
        <div class="edgrid">${imgBlock}<div class="edfields">${spec.fields.map(f => field(f, draft[f[0]])).join('')}</div></div>${spec.extra ? `<div class="edextra">${spec.extra.html(spec.extraState)}</div>` : ''}
        <div class="ft"><span class="grow row">${spec.onDelete ? `<button class="btn danger" id="edDel">${esc(spec.deleteLabel || 'Excluir')}</button>` : ''}${spec.onRestore ? '<button class="btn ghost" id="edRestore">Restaurar original</button>' : ''}</span>
          <button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="edSave">Salvar alterações</button></div></div>`, m => {
      const keep = () => { Object.assign(draft, read(m, spec.fields)); if (spec.extra) spec.extraState = spec.extra.read(m, spec.extraState); };
      if (spec.extra && spec.extra.mount) spec.extra.mount(m, spec);
      m.querySelector('#edSave').addEventListener('click', () => { const v = read(m, spec.fields); if ('name' in v && !String(v.name).trim()) return App.toast('Informe o nome.'); const ex = spec.extra ? spec.extra.read(m, spec.extraState) : null; App.closeModal(); spec.onSave(v, spec.img, ex); App.render(); App.toast('Alterações salvas.'); });
      const imgB = m.querySelector('#edImg'); if (imgB) imgB.addEventListener('click', () => { keep(); App.pickImage('Imagem', ref => { spec.img = ref; editForm(spec); }); });
      const rm = m.querySelector('#edImgRm'); if (rm) rm.addEventListener('click', () => { keep(); spec.img = ''; editForm(spec); });
      const rs = m.querySelector('#edRestore'); if (rs) rs.addEventListener('click', () => App.confirm('Restaurar as informações originais? As edições feitas nesta ficha serão descartadas.', () => { spec.onRestore(); App.render(); App.toast('Informações originais restauradas.'); }, 'Restaurar'));
      const dl = m.querySelector('#edDel'); if (dl) dl.addEventListener('click', () => App.confirm(spec.deleteConfirm || 'Excluir este elemento da ficha?', () => { spec.onDelete(); App.render(); App.toast('Excluído.'); }, 'Excluir'));
    }, true);
  }
  App.editForm = editForm;
  // diferença entre os valores e a base oficial (só o que mudou vira sobreposição)
  function diff(v, base) { const o = {}; for (const k of Object.keys(v)) { const b = base[k] == null ? '' : base[k]; if (String(v[k]) !== String(b)) o[k] = v[k]; } return o; }

  // ----- RITUAIS -----
  const RIT_FIELDS = (multiEl) => [['name', 'Nome'], ['el', multiEl ? 'Elemento usado' : 'Elemento', 'select', elOpts], ['circ', 'Círculo', 'select', [[1, '1º'], [2, '2º'], [3, '3º'], [4, '4º']]], ['exec', 'Execução'], ['range', 'Alcance'], ['target', 'Alvo / área / efeito'], ['dur', 'Duração'], ['res', 'Resistência'], ['dmgDice', 'Rolagem principal (ex.: 3d6)'], ['dmgType', 'Tipo da rolagem (ex.: dano de Morte)'], ['sum', 'Efeito (resumo)', 'textarea', 90], ['desc', 'Descrição completa', 'textarea', 140]];
  const ritVals = (def, r) => ({ name: def.name, el: r.el || (def.el || [])[0], circ: def.circ, exec: def.exec, range: def.range, target: def.target, dur: def.dur, res: def.res, dmgDice: def.dmg ? def.dmg.dice : '', dmgType: def.dmg ? def.dmg.type : '', sum: def.sum, desc: def.desc });
  function toRit(v) { const o = { name: v.name, circ: Number(v.circ) || 1, exec: v.exec, range: v.range, target: v.target, dur: v.dur, res: v.res, sum: v.sum, desc: v.desc }; o.dmg = v.dmgDice ? { dice: v.dmgDice, type: v.dmgType || '' } : null; return o; }
  App.editRitual = function (ch, uid) {
    const r = ch.rituals.find(x => x.uid === uid); if (!r) return;
    const base = R.ritualBase(r, D, App.hb); const cur = R.ritualDef(r, D, App.hb) || r.custom || {};
    const multi = base && (base.el || []).length > 1;
    editForm({ title: 'Editar ritual', badge: App.ritualOrigin(r), img: r.img || '', fields: RIT_FIELDS(multi), values: ritVals(cur, r),
      note: base ? 'Ritual do livro: as alterações valem só para esta ficha. A biblioteca oficial não muda e você pode restaurar o original a qualquer momento.' : 'Ritual personalizado desta ficha.',
      onSave: (v, img) => {
        r.img = img || '';
        if (base) {
          const bv = toRit(ritVals(base, {})); const nv = toRit(v); const ov = {};
          for (const k of Object.keys(nv)) if (JSON.stringify(nv[k] == null ? '' : nv[k]) !== JSON.stringify(bv[k] == null ? '' : bv[k])) ov[k] = nv[k];
          if (multi) r.el = v.el; else if (v.el !== (base.el || [])[0]) ov.el = [v.el]; else delete r.el;
          r.ov = ov;
        } else { r.custom = Object.assign(r.custom || {}, toRit(v), { el: [v.el] }); r.el = v.el; }
        if (App.ritOpen && App.ritOpen.has('init')) { const nd = R.ritualDef(r, D, App.hb) || r.custom; if (App.ritVariable(nd)) App.ritOpen.add('el:var'); else { App.ritOpen.add('el:' + nd.el[0]); App.ritOpen.delete(`xc:${nd.el[0]}:${nd.circ}`); } }
        save(ch);
      },
      onRestore: base && r.ov && Object.keys(r.ov).length ? () => { delete r.ov; save(ch); } : null,
      onDelete: () => { ch.rituals = ch.rituals.filter(x => x.uid !== uid); save(ch); }, deleteLabel: 'Remover da ficha' });
  };
  App.newCustomRitual = function (ch) {
    const r = { uid: R.uid(), ref: null, el: 'conhecimento', custom: { name: 'Novo ritual', el: ['conhecimento'], circ: 1, exec: 'padrão', range: '', target: '', dur: '', res: '', sum: '', desc: '', enh: [], book: 'custom' } };
    ch.rituals.push(r); save(ch); App.editRitual(ch, r.uid);
  };

  // ----- PODERES (classe, gerais, paranormais, especiais) -----
  App.editPower = function (ch, uid) {
    const p = ch.powers.find(x => x.uid === uid); if (!p) return;
    const base = R.powerBase(p, D, App.hb); const cur = R.powerDef(p, D, App.hb) || {}; const c = p.custom || {};
    const fields = [['name', 'Nome'], ['req', 'Requisitos'], ['cost', 'Custo em PE (vazio = sem custo)', 'number', 'min="0"'], ['action', 'Tipo de ação'], ['nex', 'NEX em que obteve', 'number']];
    if (p.source === 'paranormal') fields.push(['elem', 'Elemento', 'select', [['', '—']].concat(elOpts)]);
    fields.push(['desc', 'Descrição', 'textarea', 140], ['notes', 'Texto do livro / observações', 'textarea', 90]);
    const vals = { name: base ? cur.name : c.name, req: base ? cur.req : c.req, desc: base ? cur.desc : c.desc, cost: p.cost == null ? '' : p.cost, action: p.action || '', nex: p.nex || '', elem: p.elem || '', notes: p.notes || '' };
    editForm({ title: 'Editar ' + (p.source === 'paranormal' ? 'poder paranormal' : p.source === 'classe' ? 'poder de classe' : p.source === 'origem' ? 'habilidade de origem' : 'habilidade'), badge: App.powerOrigin(p), img: p.img || '', fields, values: vals,
      note: base ? 'Poder do livro: nome, requisitos e descrição editados ficam só nesta ficha; os efeitos automáticos oficiais continuam valendo. Use "Restaurar original" para desfazer.' : '',
      onSave: (v, img) => {
        p.img = img || ''; p.cost = v.cost === '' ? '' : Number(v.cost); p.action = v.action; p.nex = v.nex === '' ? '' : Number(v.nex); p.notes = v.notes; if ('elem' in v) p.elem = v.elem;
        if (base) { const ov = diff({ name: v.name, req: v.req, desc: v.desc }, base); if (Object.keys(ov).length) p.ov = ov; else delete p.ov; }
        else p.custom = Object.assign(p.custom || {}, { name: v.name, req: v.req, desc: v.desc });
        save(ch);
      },
      onRestore: base && p.ov ? () => { delete p.ov; save(ch); } : null,
      onDelete: () => { ch.powers = ch.powers.filter(x => x.uid !== uid); save(ch); }, deleteLabel: 'Remover da ficha' });
  };
  App.newCustomPower = function (ch, source) {
    const p = { uid: R.uid(), ref: null, source: source || 'especial', nex: ch.nex, custom: { name: 'Nova habilidade', desc: '', req: '' } };
    ch.powers.push(p); save(ch); App.editPower(ch, p.uid);
  };

  // ----- HABILIDADES de classe e trilha (oficiais; edição = sobreposição) -----
  App.abilityOv = (ch, src, a) => ((ch.abilOv || {})[src + ':' + a.name]) || null;
  App.editAbility = function (ch, src, a) {
    const key = src + ':' + a.name; const ov = (ch.abilOv || {})[key] || {};
    editForm({ title: 'Editar habilidade', badge: ov.name || ov.desc ? 'editado' : 'oficial', fields: [['name', 'Nome'], ['desc', 'Descrição', 'textarea', 160]], values: { name: ov.name || a.name, desc: ov.desc || a.desc },
      note: 'Habilidade da classe/trilha: o texto editado vale só nesta ficha. O NEX em que é liberada e os efeitos automáticos seguem a regra.',
      onSave: (v) => { ch.abilOv = ch.abilOv || {}; const o = diff(v, a); if (Object.keys(o).length) ch.abilOv[key] = o; else delete ch.abilOv[key]; save(ch); },
      onRestore: ov.name || ov.desc ? () => { delete ch.abilOv[key]; save(ch); } : null });
  };

  // ----- ITENS -----
  function itemSrcKey(it) {
    if (it.srcKey) return it.srcKey; if (!it.ref) return null;
    if (it.kind === 'arma' || it.weapon) return 'w:' + it.ref; if (it.kind === 'protecao' || it.armor) return 'a:' + it.ref;
    if (it.kind === 'paranormal') return 'p:' + it.ref; if (it.kind === 'amaldicoado') return 'c:' + it.ref; return 'g:' + it.ref;
  }
  App.itemSrcKey = itemSrcKey;
  const KIND = [['arma', 'Arma'], ['municao', 'Munição'], ['granada', 'Granada / explosivo'], ['protecao', 'Proteção'], ['equip', 'Equipamento'], ['geral', 'Item geral'], ['paranormal', 'Item paranormal'], ['amaldicoado', 'Item amaldiçoado'], ['custom', 'Personalizado']];
  function itemFields(it) {
    const f = [['name', 'Nome'], ['kind', 'Categoria do inventário', 'select', KIND], ['cat', 'Categoria (0–IV)', 'number', 'min="0" max="4"'], ['spaces', 'Espaços', 'number', 'min="0" step="0.25"'], ['qty', 'Quantidade', 'number', 'min="0"'], ['weight', 'Peso / volume']];
    if (it.weapon) f.push(['weapon.dmg', 'Dano'], ['weapon.dtype', 'Tipo de dano'], ['weapon.threat', 'Margem de ameaça', 'number', 'min="2" max="20"'], ['weapon.mult', 'Multiplicador de crítico', 'number', 'min="2"'], ['weapon.range', 'Alcance'], ['weapon.kind', 'Tipo de ataque', 'select', [['cac', 'Corpo a corpo'], ['disparo', 'Disparo'], ['fogo', 'Arma de fogo'], ['arremesso', 'Arremesso']]], ['weapon.grip', 'Empunhadura', 'select', [['leve', 'Leve'], ['uma', 'Uma mão'], ['duas', 'Duas mãos']]], ['weapon.prof', 'Proficiência', 'select', [['simples', 'Simples'], ['taticas', 'Táticas'], ['pesadas', 'Pesadas']]], ['weapon.ammo', 'Munição usada'], ['weapon.atkBonus', 'Bônus de ataque', 'number'], ['weapon.dmgBonus', 'Bônus de dano', 'number']);
    if (it.armor) f.push(['armor.type', 'Tipo de proteção', 'select', [['leve', 'Leve'], ['pesada', 'Pesada'], ['escudo', 'Escudo']]], ['armor.def', 'Defesa', 'number'], ['armor.pen', 'Penalidade', 'number'], ['armor.rd', 'Resistência a dano']);
    if (it.explosive) f.push(['explosive.dmg', 'Dano'], ['explosive.area', 'Área / alcance'], ['explosive.res', 'Resistência (ex.: Reflexos DT Agi)'], ['explosive.effect', 'Efeito', 'textarea', 70]);
    if (it.kind === 'municao') f.push(['ammoFor', 'Usada por'], ['props', 'Propriedades']);
    f.push(['desc', 'Descrição', 'textarea', 120], ['notes', 'Observações', 'textarea', 70]);
    return f;
  }
  // modificações e maldições disponíveis para o tipo do item (biblioteca oficial + personalizadas)
  App.itemModOptions = function (it) {
    const w = it.weapon, a = it.armor, ex = it.explosive;
    const want = w ? ['todas', w.kind === 'fogo' ? 'fogo' : 'cac_disparo', 'arma'] : a ? ['protecao'] : it.kind === 'municao' ? ['municao'] : ex ? ['granada'] : ['acessorio'];
    const all = D.weaponMods.map(m => Object.assign({ for_: m.for_ || (m.fire ? 'fogo' : 'todas') }, m)).concat(D.armorMods.map(m => Object.assign({}, m, { for_: 'protecao' })), D.accMods.map(m => Object.assign({}, m, { for_: 'acessorio' })), (App.hb.wmods || []).map(m => Object.assign({}, m, { for_: m.on || 'todas' })));
    const seen = new Set(); const mods = all.filter(m => want.includes(m.for_) && !seen.has(m.id) && seen.add(m.id));
    const curseOn = w ? 'arma' : a ? 'protecao' : ['geral', 'equip', 'paranormal', 'amaldicoado', 'custom'].includes(it.kind) && !ex && it.kind !== 'municao' ? 'acessorio' : null;
    const curses = curseOn ? D.curses.concat(App.hb.curses || []).filter(c => c.on === curseOn) : [];
    return { mods, curses, curseOn };
  };
  function itemExtra(ch, it) {
    const opt = App.itemModOptions(it);
    return {
      html: (st) => `<div class="label" style="margin:14px 0 6px">Modificações <span class="tiny muted">(cada uma +I de categoria)</span></div>
        ${opt.mods.length ? `<div class="optlist">${opt.mods.map(m0 => { const m = App.modText(it, m0); return `<label class="optrow"><input type="checkbox" data-x-mod value="${esc(m.id)}" ${st.mods.includes(m.id) ? 'checked' : ''}><span><b>${esc(m.name)}</b> ${m0.book === 'homebrew' ? App.originBadge('homebrew') : ''}<span class="small muted">${esc(m.desc || '')}</span></span></label>`; }).join('')}</div>` : '<div class="tiny muted">Nenhuma modificação para este tipo de item.</div>'}
        ${opt.curseOn ? `<div class="label" style="margin:14px 0 6px">Maldições <span class="tiny muted">(a 1ª +II de categoria, as demais +I)</span></div><div class="optlist">${opt.curses.map(c0 => { const c = App.curseText(it, c0); return `<label class="optrow"><input type="checkbox" data-x-curse value="${esc(c.id)}" ${st.curses.includes(c.id) ? 'checked' : ''}><span><span class="chip el-${esc(c.el)}">${esc(c.name)}</span> <span class="small muted">${esc(c.desc || '')}</span></span></label>`; }).join('')}</div>` : ''}
        <div class="label" style="margin:14px 0 6px">Propriedades personalizadas</div><div id="xcust">${st.cust.map((c, i) => `<div class="row xc" style="margin-bottom:6px;flex-wrap:nowrap"><input type="text" data-x-cn="${i}" value="${esc(c.name)}" placeholder="Nome" style="max-width:180px"><input type="text" data-x-ce="${i}" value="${esc(c.effect)}" placeholder="Efeito"><button class="btn sm ghost" type="button" data-x-crm="${i}" aria-label="Remover propriedade">×</button></div>`).join('')}</div>
        <button class="btn sm ghost" type="button" id="xcAdd">Adicionar propriedade</button>
        <div class="grid g3" style="margin-top:12px"><label class="f">Bônus em perícia (ex.: percepcao:2)<input type="text" data-x-sb value="${esc(st.sb)}"></label><label class="f">Categoria reduzida por habilidades<input type="number" data-x-cr value="${esc(st.cr)}"></label>${ch.settings.optional && ch.settings.optional.contagem_municao && it.weapon ? `<label class="f">Munição restante<input type="number" data-x-ammo value="${esc(st.ammo)}"></label>` : ''}</div>
        <label class="chk small"><input type="checkbox" data-x-carried ${st.carried ? 'checked' : ''}> Conta na carga</label>`,
      read: (m, st) => ({ mods: [...m.querySelectorAll('[data-x-mod]:checked')].map(x => x.value), curses: [...m.querySelectorAll('[data-x-curse]:checked')].map(x => x.value), cust: [...m.querySelectorAll('.xc')].map((r, i) => ({ name: (r.querySelector('[data-x-cn]') || {}).value || '', effect: (r.querySelector('[data-x-ce]') || {}).value || '' })).filter(c => c.name || c.effect), sb: (m.querySelector('[data-x-sb]') || {}).value || '', cr: Number((m.querySelector('[data-x-cr]') || {}).value) || 0, ammo: m.querySelector('[data-x-ammo]') ? Number(m.querySelector('[data-x-ammo]').value) || 0 : st.ammo, carried: !!(m.querySelector('[data-x-carried]') || {}).checked }),
      mount: (m, spec) => {
        const box = m.querySelector('#xcust');
        m.querySelector('#xcAdd').addEventListener('click', () => { const i = box.children.length; box.insertAdjacentHTML('beforeend', `<div class="row xc" style="margin-bottom:6px;flex-wrap:nowrap"><input type="text" data-x-cn="${i}" placeholder="Nome" style="max-width:180px"><input type="text" data-x-ce="${i}" placeholder="Efeito"><button class="btn sm ghost" type="button" data-x-crm="${i}" aria-label="Remover propriedade">×</button></div>`); });
        box.addEventListener('click', e => { const b = e.target.closest('[data-x-crm]'); if (b) b.closest('.xc').remove(); });
      },
    };
  }
  App.editItem = function (ch, uid) {
    const it = ch.inventory.find(x => x.uid === uid); if (!it) return;
    const fields = itemFields(it); const vals = {}; for (const [k] of fields) vals[k] = App.getPath(it, k);
    const key = itemSrcKey(it);
    const extraState = { mods: (it.mods || []).slice(), curses: (it.curses || []).slice(), cust: (it.custMods || []).map(c => ({ name: c.name, effect: c.effect })), sb: Object.entries(it.skillBonus || {}).map(([k, v]) => k + ':' + v).join(', '), cr: Number(it.catReduce) || 0, ammo: it.weapon ? Number(it.weapon.ammoCount) || 0 : 0, carried: it.carried !== false };
    editForm({ title: 'Editar item', badge: App.itemOrigin(it), img: it.img || '', fields, values: vals, extra: itemExtra(ch, it), extraState,
      note: key ? 'Item do catálogo: a cópia na sua ficha muda, o catálogo oficial não. "Restaurar original" volta aos dados do livro mantendo quantidade, modificações e maldições.' : 'Item personalizado.',
      onSave: (v, img, ex) => {
        for (const [k, , type] of fields) { let val = v[k]; if (type === 'number') val = val === '' ? 0 : Number(val); App.setPath(it, k, val); }
        it.img = img || '';
        if (ex) { it.mods = ex.mods; it.curses = ex.curses; it.custMods = ex.cust; const sb = {}; ex.sb.split(',').forEach(p => { const [a, b] = p.split(':').map(z => z && z.trim()); if (a && b) sb[a] = Number(b) || 0; }); it.skillBonus = sb; it.catReduce = ex.cr; it.carried = ex.carried; if (it.weapon && ex.ammo != null) it.weapon.ammoCount = ex.ammo; }
        if (key) { const fresh = App.itemFromKey(key, ch); if (fresh) { const nz = (x) => (x == null || x === '' || x === 0) ? '' : String(x); const changed = fields.some(([k]) => k !== 'qty' && nz(App.getPath(fresh, k)) !== nz(App.getPath(it, k))); if (changed) it.edited = true; else delete it.edited; } }
        if (it.kind === 'granada' && !it.explosive) it.explosive = { dmg: '', area: '', res: '', effect: '' };
        if (it.kind === 'arma' && !it.weapon) it.weapon = { kind: 'cac', prof: 'simples', grip: 'uma', dmg: '1d6', threat: 20, mult: 2, range: '', dtype: '' };
        if (it.kind === 'protecao' && !it.armor) it.armor = { type: 'leve', def: 0, pen: 0, rd: '' };
        save(ch);
      },
      onRestore: key && it.edited ? () => { const fresh = App.itemFromKey(key, ch); if (!fresh) return App.toast('Item original não encontrado no catálogo.'); const keepK = ['uid', 'qty', 'mods', 'curses', 'custMods', 'equipped', 'wielded', 'carried', 'img', 'modOv', 'curseOv', 'skillBonus']; const kept = {}; keepK.forEach(k => { if (it[k] !== undefined) kept[k] = it[k]; }); Object.keys(it).forEach(k => delete it[k]); Object.assign(it, fresh, kept); delete it.edited; save(ch); } : null,
      onDelete: () => { ch.inventory = ch.inventory.filter(x => x.uid !== uid); save(ch); }, deleteLabel: 'Remover do inventário' });
  };

  // ----- MODIFICAÇÕES e MALDIÇÕES no item -----
  const myHb = (type, id) => (App.hbRaw.mine || []).find(r => r.data && r.data.type === type && r.data.id === id);
  App.modText = (it, m) => Object.assign({}, m, (it.modOv || {})[m.id] || {});
  App.curseText = (it, c) => Object.assign({}, c, (it.curseOv || {})[c.id] || {});
  App.editItemMod = function (ch, uid, id, isCurse) {
    const it = ch.inventory.find(x => x.uid === uid); if (!it) return;
    const type = isCurse ? 'curses' : 'wmods';
    const own = myHb(type, id); if (own && App.hbForm) return App.hbForm(type, own.data, false);
    const list = isCurse ? D.curses.concat(App.hb.curses || []) : D.weaponMods.concat(D.armorMods, D.accMods, App.hb.wmods || []);
    const base = list.find(x => x.id === id) || { id, name: id, desc: '' };
    const bag = isCurse ? 'curseOv' : 'modOv'; const ov = (it[bag] || {})[id] || {};
    editForm({ title: isCurse ? 'Editar maldição' : 'Editar modificação', badge: ov.name || ov.desc ? 'editado' : (base.book === 'homebrew' ? 'homebrew' : 'oficial'), fields: [['name', 'Nome'], ['desc', 'Descrição / efeito', 'textarea', 130]], values: { name: ov.name || base.name, desc: ov.desc || base.desc },
      note: `${isCurse ? 'Maldição' : 'Modificação'} da biblioteca: o texto editado vale só para este item desta ficha; os efeitos automáticos oficiais e o aumento de categoria seguem a regra. Para efeitos numéricos próprios, crie ${isCurse ? 'uma maldição personalizada' : 'uma modificação personalizada'}.`,
      onSave: (v) => { it[bag] = it[bag] || {}; const o = diff(v, base); if (Object.keys(o).length) it[bag][id] = o; else delete it[bag][id]; save(ch); },
      onRestore: ov.name || ov.desc ? () => { delete it[bag][id]; save(ch); } : null,
      onDelete: () => { if (isCurse) it.curses = (it.curses || []).filter(x => x !== id); else it.mods = (it.mods || []).filter(x => x !== id); save(ch); }, deleteLabel: 'Tirar do item' });
  };
  App.newCustomMod = function (ch, uid, isCurse) {
    const it = ch.inventory.find(x => x.uid === uid); if (!it || !App.hbForm) return;
    const on = it.weapon ? (isCurse ? 'arma' : (it.weapon.kind === 'fogo' ? 'fogo' : 'cac_disparo')) : it.armor ? 'protecao' : it.kind === 'municao' ? 'municao' : it.explosive ? 'granada' : 'acessorio';
    App.hbForm(isCurse ? 'curses' : 'wmods', { on }, false, (saved) => { if (!saved) return; if (isCurse) { it.curses = (it.curses || []).concat(saved.id); } else { it.mods = (it.mods || []).concat(saved.id); } save(ch); App.render(); });
  };

  const withChar = (fn) => (el) => { const ch = App.currentChar(); if (!ch || (App.isRO ? App.isRO() : App.params.ext)) return; fn(ch, el); };
  Object.assign(App.actions, {
    'ed-ritual': withChar((ch, el) => App.editRitual(ch, el.dataset.u)),
    'ed-power': withChar((ch, el) => App.editPower(ch, el.dataset.u)),
    'ed-item': withChar((ch, el) => App.editItem(ch, el.dataset.u)),
    'ed-mod': withChar((ch, el) => App.editItemMod(ch, el.dataset.u, el.dataset.id, false)),
    'ed-curse': withChar((ch, el) => App.editItemMod(ch, el.dataset.u, el.dataset.id, true)),
    'new-mod': withChar((ch, el) => App.newCustomMod(ch, el.dataset.u, false)),
    'new-curse': withChar((ch, el) => App.newCustomMod(ch, el.dataset.u, true)),
    'new-ritual': withChar((ch) => App.newCustomRitual(ch)),
    'new-power': withChar((ch, el) => App.newCustomPower(ch, el.dataset.g)),
    'ed-ability': withChar((ch, el) => { const d = App.compute(ch); const a = (el.dataset.src === 'trail' ? d.progression.trail : d.progression.class)[Number(el.dataset.i)]; if (a) App.editAbility(ch, el.dataset.src, a); }),
  });
})();
