/* Motor de regras de Ordem Paranormal RPG — independente da interface.
   Todas as funções são puras: recebem a ficha (char) e o conteúdo (D) e devolvem valores derivados.
   Referências: Livro de Regras v1.2 (LR) e Sobrevivendo ao Horror (SaH). */
(function (g) {
  'use strict';
  const ATTRS = ['AGI', 'FOR', 'INT', 'PRE', 'VIG'];
  const ATTR_NAMES = { AGI: 'Agilidade', FOR: 'Força', INT: 'Intelecto', PRE: 'Presença', VIG: 'Vigor' };
  const GRADES = [
    { id: 0, name: 'Destreinado', bonus: 0 },
    { id: 1, name: 'Treinado', bonus: 5 },
    { id: 2, name: 'Veterano', bonus: 10 },
    { id: 3, name: 'Expert', bonus: 15 },
  ];
  const NEX_STEPS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99];
  const RITUAL_COST = [0, 1, 3, 6, 10]; // LR Tabela 5.2
  const ELEMENTS = ['sangue', 'morte', 'conhecimento', 'energia', 'medo'];
  const ELEMENT_NAMES = { sangue: 'Sangue', morte: 'Morte', conhecimento: 'Conhecimento', energia: 'Energia', medo: 'Medo' };
  // Pontos de Determinação (SaH p.104)
  const PD_TABLE = { combatente: [6, 3], especialista: [8, 4], ocultista: [10, 5], sobrevivente: [4, 2] };
  // Valores por NEX das habilidades de classe (LR Tabelas 1.3 e 1.4)
  const ATAQUE_ESPECIAL = [[85, 5, 20], [55, 4, 15], [25, 3, 10], [5, 2, 5]];
  const PERITO = [[85, 5, '1d12'], [55, 4, '1d10'], [25, 3, '1d8'], [5, 2, '1d6']];

  const uid = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function nexLevel(nex) { // 5%→1 … 95%→19, 99%→20
    nex = num(nex, 5);
    if (nex >= 99) return 20;
    return clamp(Math.floor(nex / 5), 0, 20);
  }
  function countReached(list, nex) { return list.filter(n => n <= nex).length; }

  function newCharacter(owner) {
    const skills = {};
    return {
      id: uid(), schema: 1, owner: owner || null, createdAt: Date.now(), updatedAt: Date.now(),
      ident: { name: '', player: '', age: '', gender: '', height: '', weight: '', portrait: '', concept: '', history: '',
        personality: '', appearance: '', goals: '', fears: '', notes: '', relationships: '', clues: '', campaignInfo: '' },
      settings: { sah: true, homebrew: true, progression: 'nex', optional: {} },
      originId: '', classId: '', trailId: '',
      nex: 5, stage: 1, level: 1, prestige: 0, patenteOverride: '',
      attrs: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
      attrCreation: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
      skills, profName: '',
      powers: [], rituals: [], inventory: [], attacks: [],
      cur: { pv: null, pe: null, san: null, pd: null }, temp: { pv: 0, pe: 0, san: 0, pd: 0 },
      permLoss: { pv: 0, pe: 0, san: 0 },
      mods: [], conditions: [], resistText: '', deathTurns: 0,
      choices: { periteSkills: [], favoriteWeapon: '', elementSpecialist: '', elementMaster: '', predileto: '' },
    };
  }

  // ---------- Coleta de efeitos (origem, trilha, poderes) ----------
  function findById(list, id) { return (list || []).find(x => x.id === id); }
  function getOrigin(c, D, hb) { return findById(D.origins, c.originId) || findById(hb && hb.origins, c.originId) || null; }
  function getClass(c, D, hb) { return (D.classes[c.classId] ? Object.assign({ id: c.classId }, D.classes[c.classId]) : null) || findById(hb && hb.classes, c.classId) || null; }
  function getTrail(c, D, hb) { return findById(D.trails, c.trailId) || findById(hb && hb.trails, c.trailId) || null; }
  // Edições feitas na ficha ficam em "ov" (sobreposição local). A biblioteca oficial/homebrew nunca é alterada.
  function baseOf(list1, list2, ref) { return ref ? (findById(list1, ref) || findById(list2, ref)) : null; }
  function withOv(base, ov) { if (!base) return null; if (!ov || !Object.keys(ov).length) return base; return Object.assign({}, base, ov, { _edited: true, _base: base }); }
  function powerDef(p, D, hb) { return withOv(baseOf(D.powers, hb && hb.powers, p.ref), p.ov); }
  function ritualDef(r, D, hb) { return withOv(baseOf(D.rituals, hb && hb.rituals, r.ref), r.ov); }
  function powerBase(p, D, hb) { return baseOf(D.powers, hb && hb.powers, p.ref); }
  function ritualBase(r, D, hb) { return baseOf(D.rituals, hb && hb.rituals, r.ref); }

  function activeEffects(c, D, hb) {
    const fx = [];
    const o = getOrigin(c, D, hb);
    if (o && o.fx) fx.push({ src: 'Origem: ' + o.power, fx: o.fx });
    const t = getTrail(c, D, hb);
    const prog = c.classId === 'sobrevivente' ? num(c.stage, 1) : num(c.nex, 5);
    if (t) for (const a of t.abilities || []) if (a.nex <= prog && a.fx && Object.keys(a.fx).length) fx.push({ src: 'Trilha: ' + a.name, fx: a.fx });
    for (const p of c.powers || []) {
      const d = powerDef(p, D, hb);
      const f = Object.assign({}, d && d.fx, p.fx || {});
      if (Object.keys(f).length && p.active !== false) fx.push({ src: (d ? d.name : (p.custom && p.custom.name) || 'Poder'), fx: f, power: p });
    }
    return fx;
  }
  const sumFx = (fx, key) => fx.reduce((s, e) => s + num(e.fx[key]), 0);
  const hasFx = (fx, key) => fx.some(e => e.fx[key]);
  function manualMods(c, target) {
    return (c.mods || []).filter(m => m.active !== false && m.target === target).reduce((s, m) => s + num(m.value), 0);
  }

  // ---------- Itens ----------
  const SPACE_MODS = { discreta: -1, discreto: -1, blindada: 1, reforcada: 1 };
  function itemSpaces(it) { let s = num(it.spaces, 0) + num(it.spacesAdj); (it.mods || []).forEach(m => { if (SPACE_MODS[m]) s += SPACE_MODS[m]; }); return Math.max(0, s) * Math.max(0, num(it.qty, 1)); }
  const itemActive = (it) => !!(it.equipped || it.wielded);
  function curseEffects(c, D) { // efeitos incondicionais de maldições em itens empunhados/vestidos (LR p.145-147)
    const seen = new Set(); const out = { defesa: 0, desloc: 0, pe: 0, pvFlat: 0, ritualDT: 0, skillBonus: {}, attrTest: {}, list: [] };
    for (const it of (c.inventory || [])) {
      if (!itemActive(it)) continue;
      for (const id of (it.curses || [])) {
        if (seen.has(id)) continue; seen.add(id); // maldições iguais não acumulam
        const cd = findById(D.curses, id); if (!cd || !cd.fx) continue; const f = cd.fx; out.list.push({ item: it.name, curse: cd.name });
        if (f.defesa) out.defesa = Math.max(out.defesa, f.defesa); // bônus de itens não acumulam (LR p.313)
        if (f.desloc) out.desloc = Math.max(out.desloc, f.desloc);
        if (f.pe) out.pe += f.pe; if (f.pvFlat) out.pvFlat += f.pvFlat; if (f.ritualDT) out.ritualDT = Math.max(out.ritualDT, f.ritualDT);
        for (const [k, v] of Object.entries(f.skillBonus || {})) out.skillBonus[k] = Math.max(out.skillBonus[k] || 0, v);
        for (const [k, v] of Object.entries(f.attrTest || {})) out.attrTest[k] = Math.max(out.attrTest[k] || 0, v);
      }
    }
    return out;
  }
  function cursePrice(c, D) { // contagem por elemento das maldições carregadas (o preço vale mesmo à distância, LR p.144)
    const n = {}; for (const it of (c.inventory || [])) { for (const id of (it.curses || [])) { const cd = findById(D.curses, id); const el = cd && (cd.el === 'var' ? (it.curseEl || {})[id] : cd.el); if (el) n[el] = (n[el] || 0) + 1; } if (it.kind === 'amaldicoado' && it.el) n[it.el] = (n[it.el] || 0) + 1; }
    return n;
  }
  function equippedArmor(c) { return (c.inventory || []).filter(i => i.kind === 'protecao' && i.equipped); }

  // ---------- Condições ----------
  function expandConditions(c, D) {
    const set = new Set();
    const add = (id) => { if (set.has(id)) return; set.add(id); const cd = findById(D.conditions, id); if (cd && cd.fx && cd.fx.implies) cd.fx.implies.forEach(add); };
    (c.conditions || []).forEach(x => { if (typeof x === 'string') add(x); else if (x && x.active !== false && x.id) add(x.id); });
    return [...set];
  }
  function conditionPenalties(c, D, derivedPV, derivedSAN) {
    const ids = expandConditions(c, D);
    const auto = [];
    if (derivedPV && derivedPV.max > 0) { if (derivedPV.cur <= derivedPV.max / 2) auto.push('machucado'); if (derivedPV.cur <= 0) auto.push('morrendo', 'inconsciente'); } // LR p.88
    if (derivedSAN && derivedSAN.max > 0) { if (derivedSAN.cur < derivedSAN.max / 2) auto.push('perturbado'); if (derivedSAN.cur <= 0) auto.push('enlouquecendo'); }
    for (const a of auto) if (!ids.includes(a)) { ids.push(a); const cd = findById(D.conditions, a); if (cd && cd.fx && cd.fx.implies) cd.fx.implies.forEach(x => { if (!ids.includes(x)) ids.push(x); }); }
    let def = 0; const dice = { all: 0, atk: 0, melee: 0, attr: {}, skill: {} };
    let desloc0 = false, deslocHalf = false, peCost = 0;
    // Automatização desligada na ficha: as condições continuam listadas, mas nenhum efeito entra nos cálculos.
    const automate = !(c.settings && c.settings.condAuto === false);
    if (automate) for (const id of ids) {
      const cd = findById(D.conditions, id); if (!cd) continue; const f = cd.fx || {};
      if (f.defesa) def = Math.min(def, f.defesa); // efeitos iguais não acumulam: aplica o mais severo (LR p.313)
      if (f.dice) dice.all = Math.min(dice.all, f.dice);
      if (f.atkDice) dice.atk = Math.min(dice.atk, f.atkDice);
      if (f.meleeAtkDice) dice.melee = Math.min(dice.melee, f.meleeAtkDice);
      for (const [a, v] of Object.entries(f.attrDice || {})) dice.attr[a] = Math.min(dice.attr[a] || 0, v);
      for (const [s, v] of Object.entries(f.skillDice || {})) dice.skill[s] = Math.min(dice.skill[s] || 0, v);
      if (f.desloc0) desloc0 = true; if (f.deslocHalf) deslocHalf = true; if (f.peCost) peCost = Math.max(peCost, f.peCost);
    }
    return { ids, auto, def, dice, desloc0, deslocHalf, peCost, automate };
  }

  // ---------- Cálculo principal ----------
  function compute(c, D, hb) {
    const W = []; // avisos de validação
    const cls = getClass(c, D, hb);
    const origin = getOrigin(c, D, hb);
    const trail = getTrail(c, D, hb);
    const A = {}; ATTRS.forEach(a => A[a] = num(c.attrs && c.attrs[a], 0));
    const survivor = !!(cls && cls.survivor);
    const mundane = !!(cls && cls.mundane);
    const nex = num(c.nex, 5);
    const L = (survivor || mundane) ? 0 : nexLevel(nex);
    const stage = clamp(num(c.stage, 1), 1, 5);
    const fx = activeEffects(c, D, hb);
    const opt = (c.settings && c.settings.optional) || {};
    const semSan = !!opt.sem_sanidade;

    // PV (LR p.24-35; SaH p.30)
    let pvMax = 0, peMax = 0, sanMax = 0, pdMax = 0;
    const pvParts = [], peParts = [], sanParts = [];
    const peAttrKey = (fx.find(e => e.fx.peAttr) || { fx: { peAttr: 'PRE' } }).fx.peAttr;
    const PEA = A[peAttrKey];
    if (cls) {
      if (mundane) { // LR p.172: valores fixos em NEX 0%
        pvMax = num(cls.pv0) + A.VIG; pvParts.push(['Classe (Mundano)', pvMax]);
        peMax = num(cls.pe0) + PEA; peParts.push(['Classe (Mundano)', peMax]);
        sanMax = num(cls.san0); sanParts.push(['Classe (Mundano)', sanMax]);
      } else if (survivor) {
        pvMax = num(cls.pv0) + A.VIG + (stage - 1) * num(cls.pvN); pvParts.push(['Classe (estágio ' + stage + ')', pvMax]);
        peMax = num(cls.pe0) + PEA + (stage - 1) * num(cls.peN); peParts.push(['Classe (estágio ' + stage + ')', peMax]);
        sanMax = num(cls.san0) + (stage - 1) * num(cls.sanN); sanParts.push(['Classe (estágio ' + stage + ')', sanMax]);
      } else {
        const lv = Math.max(L, 1);
        pvMax = num(cls.pv0) + A.VIG + (lv - 1) * (num(cls.pvN) + A.VIG); pvParts.push(['Classe e Vigor', pvMax]);
        peMax = num(cls.pe0) + PEA + (lv - 1) * (num(cls.peN) + PEA); peParts.push(['Classe e ' + ATTR_NAMES[peAttrKey], peMax]);
        sanMax = num(cls.san0) + (lv - 1) * num(cls.sanN); sanParts.push(['Classe', sanMax]);
      }
      const pdT = PD_TABLE[c.classId] || [num(cls.pd0, 0), num(cls.pdN, 0)];
      pdMax = survivor ? pdT[0] + PEA + (stage - 1) * pdT[1] : pdT[0] + PEA + (Math.max(L, 1) - 1) * (pdT[1] + PEA);
    }
    const perLevel = survivor ? 0 : L;
    for (const e of fx) {
      if (e.fx.pvPerLevel) { const v = e.fx.pvPerLevel * perLevel; pvMax += v; pvParts.push([e.src, v]); }
      if (e.fx.pvFlat) { pvMax += e.fx.pvFlat; pvParts.push([e.src, e.fx.pvFlat]); }
      if (e.fx.durao) { const v = 4 + (stage >= 3 ? 2 : 0); pvMax += v; pvParts.push([e.src, v]); }
      if (e.fx.pePerLevel) { const v = e.fx.pePerLevel * perLevel; peMax += v; peParts.push([e.src, v]); }
      if (e.fx.pePer10) { const v = e.fx.pePer10 * Math.floor(nex / 10); peMax += v; peParts.push([e.src, v]); }
      if (e.fx.pe) { peMax += e.fx.pe; peParts.push([e.src, e.fx.pe]); }
      if (e.fx.universitario) { const v = 1 + (survivor ? 0 : countReached([15, 25, 35, 45, 55, 65, 75, 85, 95], nex)); peMax += v; peParts.push([e.src, v]); }
      if (e.fx.sanPerLevel) { const v = e.fx.sanPerLevel * perLevel; sanMax += v; sanParts.push([e.src, v]); }
    }
    if (origin && origin.fx && origin.fx.sanHalf) { const before = sanMax; sanMax = Math.floor(sanMax / 2); sanParts.push(['Traços do Outro Lado (metade)', sanMax - before]); }
    // Transcender: não ganha a Sanidade daquele aumento de NEX (LR p.114)
    const transc = (c.powers || []).filter(p => p.transcend).length;
    if (transc && cls && !survivor) { const v = -transc * num(cls.sanN); sanMax += v; sanParts.push(['Transcender ×' + transc, v]); }
    const DC = hb && hb.curses && hb.curses.length ? Object.assign({}, D, { curses: D.curses.concat(hb.curses) }) : D;
    const CF = curseEffects(c, DC);
    if (CF.pvFlat) { pvMax += CF.pvFlat; pvParts.push(['Maldição de item', CF.pvFlat]); }
    if (CF.pe) { peMax += CF.pe; peParts.push(['Maldição de item', CF.pe]); }
    const mPv = manualMods(c, 'pvMax'), mPe = manualMods(c, 'peMax'), mSan = manualMods(c, 'sanMax');
    if (mPv) { pvMax += mPv; pvParts.push(['Modificadores', mPv]); }
    if (mPe) { peMax += mPe; peParts.push(['Modificadores', mPe]); }
    if (mSan) { sanMax += mSan; sanParts.push(['Modificadores', mSan]); }
    const pl = c.permLoss || {};
    if (num(pl.pv)) { pvMax -= num(pl.pv); pvParts.push(['Perda permanente', -num(pl.pv)]); }
    if (num(pl.pe)) { peMax -= num(pl.pe); peParts.push(['Perda permanente', -num(pl.pe)]); }
    if (num(pl.san)) { sanMax -= num(pl.san); sanParts.push(['Perda permanente', -num(pl.san)]); }
    pdMax += manualMods(c, 'pdMax');

    // Limite de PE (LR Tabela 1.2; SaH p.30)
    let peLimit = (survivor || mundane) ? 1 : Math.max(L, 1);
    if (hasFx(fx, 'universitario')) peLimit += 1;
    peLimit += manualMods(c, 'peLimit');
    const peLimitDT = (survivor || mundane) ? 1 : Math.max(L, 1) + manualMods(c, 'peLimit'); // Universitário não afeta DT
    const ritualPeLimit = peLimit + (hasFx(fx, 'ritualPeLimitPre') ? A.PRE : 0);

    // Atual (nunca acima do máximo; temporários à parte)
    const cur = c.cur || {};
    const curOf = (k, max) => clamp(cur[k] == null ? max : num(cur[k]), -9999, max);
    const pv = { max: pvMax, cur: curOf('pv', pvMax), temp: num(c.temp && c.temp.pv), parts: pvParts };
    const pe = { max: peMax, cur: curOf('pe', peMax), temp: num(c.temp && c.temp.pe), parts: peParts };
    const san = { max: sanMax, cur: curOf('san', sanMax), temp: num(c.temp && c.temp.san), parts: sanParts };
    const pd = { max: pdMax, cur: curOf('pd', pdMax), temp: num(c.temp && c.temp.pd), parts: [] };

    const cond = conditionPenalties(c, D, pv, semSan ? null : san);

    // Carga (LR p.53)
    const addInt = hasFx(fx, 'cargaAddInt');
    let cargaCap = addInt ? 5 * (A.FOR + A.INT) : (A.FOR <= 0 ? 2 : 5 * A.FOR);
    const cargaParts = [[addInt ? '5 × (FOR + INT) — Inventário Otimizado' : (A.FOR <= 0 ? 'Força 0' : '5 × Força'), cargaCap]];
    if (hasFx(fx, 'cargaInt')) { cargaCap += A.INT; cargaParts.push(['Inventário Organizado (+INT)', A.INT]); }
    const fxC = sumFx(fx, 'carga'); if (fxC) { cargaCap += fxC; cargaParts.push(['Poderes/trilha', fxC]); }
    const mochila = (c.inventory || []).some(i => i.ref === 'mochila_militar' && i.carried !== false);
    if (mochila) { cargaCap += 2; cargaParts.push(['Mochila militar', 2]); }
    const mC = manualMods(c, 'carga'); if (mC) { cargaCap += mC; cargaParts.push(['Modificadores', mC]); }
    const used = (c.inventory || []).filter(i => i.carried !== false).reduce((s, i) => s + itemSpaces(i), 0);
    const over = used > cargaCap;
    const carga = { cap: cargaCap, max: cargaCap * 2, used: Math.round(used * 100) / 100, over, overMax: used > cargaCap * 2, parts: cargaParts };
    if (carga.overMax) W.push('Inventário acima do dobro da capacidade de carga: não é possível carregar tudo (LR p.53).');

    // Proficiências
    const profs = new Set((cls && cls.profs) || []);
    for (const e of fx) { if (e.fx.prof === 'pesadas') profs.add('pesadas'); if (e.fx.prof === 'pesadas_prot') profs.add('pesada'); }
    (c.extraProfs || []).forEach(p => profs.add(p));
    const armors = equippedArmor(c);
    const body = armors.filter(a => a.armor && a.armor.type !== 'escudo');
    const shield = armors.filter(a => a.armor && a.armor.type === 'escudo');
    if (body.length > 1) W.push('Mais de uma proteção equipada: apenas uma conta (LR p.313).');
    if (shield.length > 1) W.push('Mais de um escudo equipado: apenas um conta.');
    const armorNonProf = armors.some(a => { const t = a.armor && a.armor.type; return t === 'leve' ? !profs.has('leves') && !profs.has('leve') : (t === 'pesada' || t === 'escudo') ? !profs.has('pesada') : false; });
    const heavyOn = body.some(a => a.armor.type === 'pesada');
    const armorPen = Math.min(0, ...body.map(a => num(a.armor.pen)));

    // Defesa (LR p.36)
    const defParts = [['Base', 10], ['Agilidade', A.AGI]];
    let defesa = 10 + A.AGI;
    const pick = (arr) => arr[0];
    const bArm = pick(body), sArm = pick(shield);
    for (const a of [bArm, sArm].filter(Boolean)) {
      let v = num(a.armor.def);
      (a.mods || []).forEach(m => { if (m === 'reforcada') v += 2; const hm = ((hb && hb.wmods) || []).find(x => x.id === m); if (hm) v += num(hm.def); });
      if (a.armor.type === 'pesada' && hasFx(fx, 'heavyArmor')) v += 2;
      defesa += v; defParts.push([a.name, v]);
    }
    for (const e of fx) if (e.fx.defesa) { defesa += e.fx.defesa; defParts.push([e.src, e.fx.defesa]); }
    if (CF.defesa) { defesa += CF.defesa; defParts.push(['Maldição de item', CF.defesa]); }
    const mD = manualMods(c, 'defesa'); if (mD) { defesa += mD; defParts.push(['Modificadores', mD]); }
    if (cond.def) { defesa += cond.def; defParts.push(['Condições', cond.def]); }
    if (over) { defesa -= 5; defParts.push(['Sobrecarregado', -5]); }

    // Deslocamento
    let desloc = 9 + sumFx(fx, 'desloc') + CF.desloc + manualMods(c, 'desloc');
    if (over) desloc -= 3;
    if (cond.deslocHalf) desloc = Math.floor(desloc / 2 / 1.5) * 1.5;
    if (cond.desloc0) desloc = 0;

    // Perícias (LR cap.2)
    const resistBonus = sumFx(fx, 'resist') + manualMods(c, 'resist');
    const skills = {};
    const itemBonus = {};
    for (const it of (c.inventory || [])) {
      if (!it.skillBonus || !itemActive(it)) continue;
      for (const [s, v] of Object.entries(it.skillBonus)) itemBonus[s] = Math.max(itemBonus[s] || 0, num(v)); // bônus de itens não acumulam
    }
    for (const [k, v] of Object.entries(CF.skillBonus)) itemBonus[k] = Math.max(itemBonus[k] || 0, v);
    const allSkills = (D.skills || []).concat((hb && hb.skills) || []);
    for (const s of allSkills) {
      const st = (c.skills && c.skills[s.id]) || {};
      const grade = clamp(num(st.grade), 0, 3);
      let attr = st.attr || s.attr;
      for (const e of fx) if (e.fx.skillAttr && e.fx.skillAttr[s.id]) attr = e.fx.skillAttr[s.id];
      const parts = [];
      let bonus = GRADES[grade].bonus; if (bonus) parts.push([GRADES[grade].name, bonus]);
      for (const e of fx) {
        const v = e.fx.skillBonus && num(e.fx.skillBonus[s.id]); if (v) { bonus += v; parts.push([e.src, v]); }
        const aa = e.fx.skillAttrAdd && e.fx.skillAttrAdd[s.id]; if (aa) { bonus += A[aa]; parts.push([e.src + ' (+' + aa + ')', A[aa]]); }
      }
      if (itemBonus[s.id]) { bonus += itemBonus[s.id]; parts.push(['Item', itemBonus[s.id]]); }
      const misc = num(st.misc); if (misc) { bonus += misc; parts.push(['Outros', misc]); }
      const mm = manualMods(c, 'skill:' + s.id); if (mm) { bonus += mm; parts.push(['Modificadores', mm]); }
      if (['fortitude', 'reflexos', 'vontade'].includes(s.id) && resistBonus) { bonus += resistBonus; parts.push(['Resistência', resistBonus]); }
      if (s.carga) {
        if (armorPen) { bonus += armorPen; parts.push(['Proteção pesada', armorPen]); }
        if (over) { bonus -= 5; parts.push(['Sobrecarregado', -5]); }
      }
      if (s.kit) {
        const hasKit = (c.inventory || []).some(i => i.ref === 'kit_pericia' && (i.kitFor === s.id || (i.name || '').toLowerCase().includes(s.name.toLowerCase())));
        if (!hasKit && st.needsKit) { bonus -= 5; parts.push(['Sem kit', -5]); }
      }
      let dice = A[attr] || 0;
      let dmod = num(CF.attrTest[attr]) + num(st.dice) + (cond.dice.all || 0) + Math.min(cond.dice.attr[attr] || 0, 0) + (cond.dice.skill[s.id] || 0);
      for (const e of fx) if (e.fx.skillDice && e.fx.skillDice[s.id]) dmod += e.fx.skillDice[s.id];
      if (armorNonProf && (attr === 'FOR' || attr === 'AGI')) dmod -= 2;
      skills[s.id] = { id: s.id, name: s.id === 'profissao' && c.profName ? 'Profissão (' + c.profName + ')' : s.name, attr, attrValue: A[attr] || 0, grade,
        gradeName: GRADES[grade].name, bonus, parts, diceMod: dmod, dice: (A[attr] || 0) + dmod, trainedOnly: s.trainedOnly, carga: s.carga, kit: s.kit,
        blocked: s.trainedOnly && grade === 0 };
    }

    // Contagem de perícias treinadas (validação)
    const trainedCount = Object.values(skills).filter(s => s.grade >= 1).length;
    let expectedTrained = null;
    if (cls) {
      const oSk = origin ? (origin.skills || []).length + num(origin.fx && origin.fx.skillsChoice) : 0;
      const fixed = ((cls.fixedSkills || []).length) + ((cls.fixedChoices || []).length);
      expectedTrained = oSk + fixed + num(cls.freeSkills) + A.INT + sumFx(fx, 'extraSkill') + 2 * (c.powers || []).filter(p => p.ref === 'treinamento_pericia').length;
    }

    // Ataque especial / perito
    let ataqueEspecial = null, perito = null;
    if (c.classId === 'combatente') { const r = ATAQUE_ESPECIAL.find(x => nex >= x[0]); if (r) ataqueEspecial = { pe: r[1], bonus: r[2] }; }
    if (c.classId === 'especialista') { const r = PERITO.find(x => nex >= x[0]); if (r) perito = { pe: r[1], die: r[2] }; }

    // Rituais
    const elemDT = {};
    const ritualDTBase = 10 + peLimitDT + A.PRE + sumFx(fx, 'ritualDT') + CF.ritualDT + manualMods(c, 'ritualDT');
    if (c.choices && c.choices.elementSpecialist && (c.powers || []).some(p => p.ref === 'especialista_elemento')) elemDT[c.choices.elementSpecialist] = 2;
    const maxCircle = !cls ? 0 : c.classId === 'ocultista' ? (nex >= 85 ? 4 : nex >= 55 ? 3 : nex >= 25 ? 2 : 1) : null;
    const learned = (c.powers || []).filter(p => p.ref === 'aprender_ritual').length;
    const ritualsLimit = { aprender: Math.min(learned, A.INT), aprenderMax: A.INT, ocultista: c.classId === 'ocultista' ? 3 + Math.max(L - 1, 0) : 0 };

    // Progressão
    const prog = progression(c, D, hb, cls, trail, nex, stage, A);

    // Validações de atributos (LR p.15; SaH p.30)
    const ac = c.attrCreation || c.attrs;
    const creationPts = (survivor || mundane) ? 3 : 4;
    const zeros = ATTRS.filter(a => num(ac[a]) === 0).length;
    const allowed = creationPts + Math.min(zeros, 1);
    if (zeros > 1) W.push('Na criação, apenas um atributo pode ser reduzido a 0.');
    const usedPts = ATTRS.reduce((s, a) => s + Math.max(0, num(ac[a]) - 1), 0);
    if (usedPts > allowed) W.push(`Distribuição inicial usa ${usedPts} pontos; o permitido é ${allowed}.`);
    if (ATTRS.some(a => num(ac[a]) > 3)) W.push('Na criação, nenhum atributo pode passar de 3.');
    const incAvail = mundane ? 0 : survivor ? (stage >= 3 ? 1 : 0) : countReached([20, 50, 80, 95], nex);
    const incUsed = ATTRS.reduce((s, a) => s + Math.max(0, A[a] - num(ac[a])), 0);
    if (incUsed > incAvail) W.push(`Atributos aumentados em ${incUsed} acima da criação; o NEX atual permite ${incAvail} aumento(s).`);
    if (ATTRS.some(a => A[a] > ((survivor || mundane) ? 3 : 5))) W.push(`Atributo acima do máximo (${(survivor || mundane) ? 3 : 5}).`);
    if (expectedTrained != null && trainedCount > expectedTrained) W.push(`${trainedCount} perícias treinadas; a ficha prevê ${expectedTrained} (origem + classe + Intelecto + poderes). Confira com o mestre.`);
    const classPowers = (c.powers || []).filter(p => ['classe', 'geral'].includes(p.source)).length;
    if (!survivor && !mundane && classPowers > prog.slots.classPowers) W.push(`${classPowers} poderes de classe/gerais escolhidos; o NEX permite ${prog.slots.classPowers}.`);
    if (learned > A.INT) W.push(`Aprender Ritual escolhido ${learned} vezes; o limite é igual ao Intelecto (${A.INT}).`);

    // Patente (LR Tabela 3.1)
    const pats = D.patentes || [];
    let patente = pats.slice().reverse().find(p => num(c.prestige) >= p.pp) || pats[0];
    const patenteAuto = patente; let patenteWarn = '';
    if (c.patenteOverride) { const po = pats.find(p => p.name === c.patenteOverride); if (po) { patente = po; if (po.pp > num(c.prestige)) patenteWarn = `${po.name} exige ${po.pp} PP; o personagem tem ${num(c.prestige)}. Patente definida manualmente (o mestre pode conceder).`; } }

    // Ações especiais de defesa (LR p.88): exigem treino
    const esquiva = skills.reflexos && skills.reflexos.grade >= 1 ? defesa + skills.reflexos.bonus : null;
    const bloqueio = skills.fortitude && skills.fortitude.grade >= 1 ? skills.fortitude.bonus : null;
    const abilityDT = (attr) => 10 + peLimitDT + (A[attr] || 0);
    return {
      esquiva, bloqueio, abilityDT, curses: CF, cursePrice: cursePrice(c, DC), mundane,
      A, cls, origin, trail, survivor, nex, L, stage, fx, semSan,
      pv, pe, san, pd, peLimit, peLimitDT, ritualPeLimit, defesa, defParts, desloc, carga,
      skills, trainedCount, expectedTrained, resistBonus, cond, profs, armorNonProf, heavyOn,
      ataqueEspecial, perito, ritualDTBase, elemDT, maxCircle, ritualsLimit,
      progression: prog, warnings: W, patente, patenteAuto, patenteWarn,
      iniciativa: skills.iniciativa, resist: { fortitude: skills.fortitude, reflexos: skills.reflexos, vontade: skills.vontade },
    };
  }

  function progression(c, D, hb, cls, trail, nex, stage, A) {
    const out = { class: [], trail: [], slots: { classPowers: 0, attrIncreases: 0, grau: 0, grauSkills: 0 } };
    if (!cls) return out;
    if (cls.mundane) { out.class = (cls.abilities || []).map(a => ({ ...a, unlocked: true, label: 'NEX 0%' })); return out; }
    if (cls.survivor) {
      out.class = (cls.abilities || []).map(a => ({ ...a, unlocked: a.nex <= stage, label: 'Estágio ' + a.nex }));
      if (trail) out.trail = (trail.abilities || []).map(a => ({ ...a, unlocked: a.nex <= stage, label: 'Estágio ' + a.nex }));
      out.slots.attrIncreases = stage >= 3 ? 1 : 0;
      return out;
    }
    const base = (cls.abilities || []).map(a => ({ ...a }));
    const common = (D.common || []).map(a => ({ ...a }));
    out.class = base.concat(common).sort((a, b) => a.nex - b.nex).map(a => ({ ...a, unlocked: a.nex <= nex, label: a.nex + '%' }));
    if (trail) out.trail = (trail.abilities || []).map(a => ({ ...a, unlocked: a.nex <= nex, label: a.nex + '%' }));
    out.slots.classPowers = countReached([15, 30, 45, 60, 75, 90], nex) + (nex >= 50 ? 1 : 0);
    out.slots.attrIncreases = countReached([20, 50, 80, 95], nex);
    out.slots.grau = countReached([35, 70], nex);
    out.slots.grauSkills = num(cls.grauBase) + A.INT;
    out.trailUnlocked = nex >= 10;
    return out;
  }

  // ---------- Rituais ----------
  function ritualCost(c, D, hb, r, enhKind, derived) {
    const def = ritualDef(r, D, hb) || r.custom || {};
    const circ = num(def.circ, 1);
    let cost = num(def.cost, RITUAL_COST[circ] || 1);
    const parts = [['Círculo ' + circ, cost]];
    if (enhKind) { const e = (def.enh || []).find(x => x.k === enhKind); if (e) { cost += e.pe; parts.push([enhKind, e.pe]); } }
    const el = r.el || (def.el || [])[0];
    if (c.choices && c.choices.elementMaster === el && (c.powers || []).some(p => p.ref === 'mestre_elemento')) { cost -= 1; parts.push(['Mestre em Elemento', -1]); }
    if (c.choices && c.choices.predileto === r.uid && (c.powers || []).some(p => p.ref === 'ritual_predileto')) { cost -= 1; parts.push(['Ritual Predileto', -1]); }
    if (num(r.discount)) { cost -= num(r.discount); parts.push(['Redução', -num(r.discount)]); }
    const d = derived || compute(c, D, hb);
    if (d.cond.peCost) { cost += d.cond.peCost; parts.push(['Alquebrado', d.cond.peCost]); }
    cost = Math.max(0, cost);
    return { cost, parts, circ, el, def };
  }
  function ritualDT(c, D, hb, r, derived) {
    const d = derived || compute(c, D, hb);
    const def = ritualDef(r, D, hb) || r.custom || {};
    const el = r.el || (def.el || [])[0];
    return d.ritualDTBase + (d.elemDT[el] || 0);
  }
  // Limite de rituais conhecidos (LR p.32, 34-35, 114, 126; SaH p.108):
  // - Ocultista: 3 rituais iniciais + 1 a cada NEX avançado (Evolução por patentes: +2 a cada patente). Não contam no limite do Aprender Ritual.
  // - Aprender Ritual (poder paranormal): 1 ritual por escolha, no máximo Intelecto rituais aprendidos dessa forma.
  // - Graduado: Saber Ampliado (+1 e +1 a cada novo círculo) e Grimório Ritualístico (+Intelecto e +1 por círculo novo depois dele).
  // - Habilidades de trilha que ensinam um ritual específico (+1 cada), incluindo a do Esotérico.
  // - Ajuste manual (mestre, selos, estudo de rituais) é somado à parte.
  function ritualBudget(c, D, hb, derived) {
    const d = derived || compute(c, D, hb); const A = d.A; const parts = []; let total = 0;
    const add = (label, n, note) => { if (!n) return; parts.push([label, n, note || '']); total += n; };
    if (c.classId === 'ocultista') {
      if (c.settings && c.settings.progression === 'patentes') { const pats = D.patentes || []; const pi = Math.max(0, pats.findIndex(p => p.name === (d.patente && d.patente.name))); add('Escolhido pelo Outro Lado', 3 + 2 * pi, `3 iniciais + 2 por patente acima de recruta (${pi})`); }
      else { const steps = Math.max(0, NEX_STEPS.indexOf(num(c.nex, 5)) >= 0 ? NEX_STEPS.indexOf(num(c.nex, 5)) : NEX_STEPS.filter(n => n <= num(c.nex, 5)).length - 1); add('Escolhido pelo Outro Lado', 3 + steps, `3 iniciais + 1 por NEX avançado (${steps})`); }
    }
    const nAR = (c.powers || []).filter(p => p.ref === 'aprender_ritual').length;
    if (nAR) add('Aprender Ritual', Math.min(nAR, A.INT), nAR > A.INT ? `escolhido ${nAR}×, mas o máximo é Intelecto (${A.INT})` : `escolhido ${nAR}× (máximo Intelecto = ${A.INT})`);
    const tr = (d.progression && d.progression.trail) || []; const on = (name) => tr.some(a => a.unlocked && a.name === name);
    const mc = d.maxCircle || 1;
    if (on('Saber Ampliado')) add('Saber Ampliado (Graduado)', 1 + Math.max(0, mc - 1), `1 de 1º círculo + 1 por círculo novo (${Math.max(0, mc - 1)})`);
    if (on('Grimório Ritualístico')) add('Grimório Ritualístico (Graduado)', A.INT + Math.max(0, mc - 2), `Intelecto (${A.INT}) + 1 por círculo novo depois de NEX 40% (${Math.max(0, mc - 2)})`);
    for (const a of tr) if (a.unlocked && /^Aprende (e conjura )?(o|um) ritual/i.test(a.desc || '') && a.name !== 'Saber Ampliado') add(a.name + ' (trilha)', 1, a.desc);
    if (num(c.ritualExtra)) add('Ajuste manual', num(c.ritualExtra), 'definido na ficha (mestre, selos, estudo)');
    const known = (c.rituals || []).length;
    return { total, known, free: total - known, parts, aprender: { n: nAR, max: A.INT } };
  }
  function canCastCircle(d, circ) { return d.maxCircle == null ? true : circ <= d.maxCircle; }

  // ---------- Ataques ----------
  function attackProfile(c, D, hb, item, derived) {
    const d = derived || compute(c, D, hb);
    const w = item.weapon || {};
    const kind = w.kind || 'cac';
    const melee = kind === 'cac';
    const skillId = w.skill || (melee ? 'luta' : 'pontaria');
    const sk = d.skills[skillId];
    const mods = item.mods || [];
    let atk = sk.bonus + num(w.atkBonus) + manualMods(c, 'atk');
    const atkParts = sk.parts.slice();
    if (mods.includes('certeira') || mods.includes('alongada')) { atk += 2; atkParts.push(['Modificação', 2]); }
    const hmods = mods.map(id => ((hb && hb.wmods) || []).find(x => x.id === id)).filter(Boolean);
    for (const hm of hmods) if (num(hm.atk)) { atk += num(hm.atk); atkParts.push([hm.name, num(hm.atk)]); }
    let dice = sk.dice + (d.cond.dice.atk || 0) + (melee ? (d.cond.dice.melee || 0) : 0);
    const prof = w.prof || 'simples';
    const proficient = d.profs.has(prof) || item.proficient === true;
    if (!proficient) dice -= 2; // LR p.54: –OO sem proficiência
    // Dano
    let baseDice = String(w.dmg || '1d4');
    let extraDice = 0;
    if (melee && d.fx.some(e => e.fx.meleeExtraDie)) extraDice += 1; // Golpe Pesado
    if (mods.includes('calibre_grosso')) extraDice += 1;
    if (extraDice) baseDice = addDieCount(baseDice, extraDice);
    let flat = num(w.dmgBonus) + manualMods(c, 'dmg');
    const dmgParts = [];
    if (melee || kind === 'arremesso') { flat += d.A.FOR; dmgParts.push(['Força', d.A.FOR]); }
    if (mods.includes('cruel')) { flat += 2; dmgParts.push(['Cruel', 2]); }
    for (const hm of hmods) if (num(hm.dmg)) { flat += num(hm.dmg); dmgParts.push([hm.name, num(hm.dmg)]); }
    for (const e of d.fx) {
      if (melee && e.fx.dmgMelee) { flat += e.fx.dmgMelee; dmgParts.push([e.src, e.fx.dmgMelee]); }
      if (kind === 'fogo' && e.fx.dmgFire) { flat += e.fx.dmgFire; dmgParts.push([e.src, e.fx.dmgFire]); }
      if (kind === 'disparo' && e.fx.dmgDisparo) { flat += e.fx.dmgDisparo; dmgParts.push([e.src, e.fx.dmgDisparo]); }
      if (kind === 'disparo' && e.fx.agiDmgDisparo) { flat += d.A.AGI; dmgParts.push([e.src + ' (AGI)', d.A.AGI]); }
    }
    const curses = (item.curses || []).map(id => findById(D.curses, id) || findById(hb && hb.curses, id)).filter(Boolean);
    const extra = curses.filter(cd => cd.fx && cd.fx.dmgDie).map(cd => ({ dice: cd.fx.dmgDie, type: cd.fx.dmgType, crit: !!cd.fx.critMult, src: cd.name }));
    let threat = num(w.threat, 20);
    if (curses.some(cd => cd.fx && cd.fx.threatDouble)) { const m = 21 - threat; threat = 21 - 2 * m; } // duplica antes dos aumentos
    if (curses.some(cd => cd.fx && cd.fx.defesa)) {} // Repulsora entra na Defesa pelo item empunhado
    if (mods.includes('perigosa') || mods.includes('mira_laser')) threat -= 2;
    for (const e of d.fx) { if (melee && e.fx.meleeThreat) threat -= e.fx.meleeThreat; if (e.fx.threat) threat -= e.fx.threat; }
    threat -= num(w.threatBonus);
    for (const hm of hmods) threat -= num(hm.threat);
    const mult = num(w.mult, 2) + num(w.multBonus);
    return { extra, curses: curses.map(x => x.name), skillId, skillName: sk.name, dice, atk, atkParts, proficient, dmgDice: baseDice, dmgFlat: flat, dmgParts, threat: clamp(threat, 2, 20), mult, dtype: w.dtype || '', range: w.range || '' };
  }
  function addDieCount(expr, n) { // "1d8" + 1 dado do mesmo tipo → "2d8"
    const m = String(expr).match(/^(\d*)d(\d+)(.*)$/i);
    if (!m) return expr;
    return (num(m[1] || 1) + n) + 'd' + m[2] + m[3];
  }

  // ---------- Recursos (dano, cura, gasto) ----------
  function applyResource(c, derived, key, delta, opts) {
    // key: pv|pe|san|pd; delta negativo = dano/gasto. Temporários são gastos primeiro (LR p.36).
    opts = opts || {};
    const res = derived[key];
    c.cur = c.cur || {}; c.temp = c.temp || {};
    let cur = c.cur[key] == null ? res.max : num(c.cur[key]);
    let temp = num(c.temp[key]);
    if (delta < 0) {
      let rem = -delta;
      const fromTemp = Math.min(temp, rem); temp -= fromTemp; rem -= fromTemp;
      cur = Math.max(0, cur - rem); // PV em 0 = morrendo (LR p.36); PE/SAN/PD não ficam negativos
    } else if (delta > 0) {
      if (opts.temp) temp += delta;
      else cur = Math.min(res.max, cur + delta); // nunca acima do máximo
    }
    c.cur[key] = cur; c.temp[key] = temp;
    return { cur, temp };
  }
  // Ao subir de NEX/estágio: o atual recebe o mesmo aumento do máximo (regra do app, documentada).
  function levelUpKeepCurrents(c, D, hb, newNex, newStage) {
    const before = compute(c, D, hb);
    if (newNex != null) c.nex = newNex;
    if (newStage != null) c.stage = newStage;
    const after = compute(c, D, hb);
    for (const k of ['pv', 'pe', 'san', 'pd']) {
      const diff = after[k].max - before[k].max;
      const cur = c.cur[k] == null ? before[k].max : num(c.cur[k]);
      c.cur[k] = clamp(cur + Math.max(0, diff), -9999, after[k].max);
    }
    return after;
  }

  // ---------- Exportação / importação ----------
  function validateImport(obj) {
    const errs = [];
    if (!obj || typeof obj !== 'object') return ['Arquivo não contém um objeto JSON.'];
    const ch = obj.character || obj;
    if (!ch.attrs || typeof ch.attrs !== 'object') errs.push('Faltam atributos (attrs).');
    if (!ch.ident || typeof ch.ident !== 'object') errs.push('Falta identificação (ident).');
    return errs;
  }
  function normalize(ch) {
    const base = newCharacter(ch.owner);
    const out = Object.assign(base, ch);
    for (const k of ['ident', 'settings', 'attrs', 'attrCreation', 'cur', 'temp', 'permLoss', 'choices']) out[k] = Object.assign({}, base[k], ch[k] || {});
    out.settings.optional = Object.assign({}, (ch.settings && ch.settings.optional) || {});
    for (const k of ['powers', 'rituals', 'inventory', 'attacks', 'mods', 'conditions']) out[k] = Array.isArray(ch[k]) ? ch[k] : [];
    out.skills = ch.skills && typeof ch.skills === 'object' ? ch.skills : {};
    out.conditions = out.conditions.map(x => typeof x === 'string' ? { uid: uid(), id: x, active: true, duration: '', startedAt: Date.now() } : x).filter(Boolean);
    return out;
  }

  const API = { ATTRS, ATTR_NAMES, GRADES, NEX_STEPS, RITUAL_COST, ELEMENTS, ELEMENT_NAMES, PD_TABLE,
    uid, nexLevel, newCharacter, compute, progression, ritualCost, ritualDT, canCastCircle, attackProfile,
    applyResource, levelUpKeepCurrents, validateImport, normalize, getOrigin, getClass, getTrail, powerDef, ritualDef, ritualBudget, powerBase, ritualBase, withOv,
    expandConditions, addDieCount, itemSpaces, itemActive, curseEffects };
  g.OP_RULES = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
