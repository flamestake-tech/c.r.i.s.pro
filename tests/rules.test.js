// Testes do motor de regras: node tests/rules.test.js
const assert = require('assert');
require('../js/data.js');
const R = require('../js/rules.js');
const Dice = require('../js/dice.js');
const D = globalThis.OP_DATA;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

function mk(cls, attrs, extra) {
  const c = R.newCharacter('u1'); c.classId = cls; Object.assign(c.attrs, attrs); Object.assign(c.attrCreation, attrs); return Object.assign(c, extra || {});
}

t('Combatente NEX 5%: PV 20+VIG, PE 2+PRE, SAN 12', () => {
  const d = R.compute(mk('combatente', { VIG: 2, PRE: 1 }), D);
  assert.strictEqual(d.pv.max, 22); assert.strictEqual(d.pe.max, 3); assert.strictEqual(d.san.max, 12); assert.strictEqual(d.peLimit, 1);
});
t('Especialista NEX 35%: PV 16+VIG +6×(3+VIG)', () => {
  const d = R.compute(mk('especialista', { VIG: 1, PRE: 3 }, { nex: 35 }), D);
  assert.strictEqual(d.L, 7); assert.strictEqual(d.pv.max, 16 + 1 + 6 * 4); assert.strictEqual(d.pe.max, 3 + 3 + 6 * 6); assert.strictEqual(d.san.max, 16 + 6 * 4); assert.strictEqual(d.peLimit, 7);
});
t('Ocultista NEX 99%: nível 20, limite 20, 4º círculo', () => {
  const d = R.compute(mk('ocultista', { VIG: 1, PRE: 2 }, { nex: 99 }), D);
  assert.strictEqual(d.L, 20); assert.strictEqual(d.pv.max, 12 + 1 + 19 * 3); assert.strictEqual(d.san.max, 20 + 19 * 5); assert.strictEqual(d.maxCircle, 4);
});
t('Vigor aumenta PV retroativamente', () => {
  const c = mk('combatente', { VIG: 1 }, { nex: 20 }); const a = R.compute(c, D).pv.max; c.attrs.VIG = 2; const b = R.compute(c, D).pv.max;
  assert.strictEqual(b - a, 4); // +1 por nível (4 níveis)
});
t('Sobrevivente: PV 8+VIG, +2 por estágio; limite de PE sempre 1', () => {
  const d = R.compute(mk('sobrevivente', { VIG: 2, PRE: 1 }, { stage: 3 }), D);
  assert.strictEqual(d.pv.max, 8 + 2 + 4); assert.strictEqual(d.pe.max, 2 + 1 + 2); assert.strictEqual(d.san.max, 8 + 4); assert.strictEqual(d.peLimit, 1);
});
t('Desgarrado +1 PV por 5% de NEX; Vítima +1 SAN por 5%', () => {
  const a = R.compute(mk('combatente', { VIG: 1 }, { nex: 25, originId: 'desgarrado' }), D);
  assert.strictEqual(a.pv.max, 20 + 1 + 4 * 5 + 5);
  const b = R.compute(mk('combatente', {}, { nex: 25, originId: 'vitima' }), D);
  assert.strictEqual(b.san.max, 12 + 4 * 3 + 5);
});
t('Universitário: +1 PE e +1 por NEX ímpar; limite de PE +1', () => {
  const d = R.compute(mk('ocultista', { PRE: 1 }, { nex: 25, originId: 'universitario' }), D);
  assert.strictEqual(d.pe.max, 4 + 1 + 4 * 5 + 1 + 2); assert.strictEqual(d.peLimit, 6); assert.strictEqual(d.peLimitDT, 5);
});
t('Cultista Arrependido: metade da Sanidade', () => {
  const d = R.compute(mk('especialista', {}, { originId: 'cultista_arrependido' }), D); assert.strictEqual(d.san.max, 8);
});
t('Transcender: perde a SAN daquele NEX', () => {
  const c = mk('combatente', {}, { nex: 20 }); c.powers.push({ uid: 'p', ref: 'sangue_ferro', source: 'paranormal', transcend: true });
  const d = R.compute(c, D); assert.strictEqual(d.san.max, 12 + 3 * 3 - 3); assert.strictEqual(d.pv.max, 20 + 1 + 3 * 5 + 2 * 4);
});
t('Defesa = 10 + AGI + proteção; desprevenido e vulnerável não acumulam', () => {
  const c = mk('combatente', { AGI: 2 }); c.inventory.push({ uid: 'a', kind: 'protecao', name: 'Proteção Leve', equipped: true, spaces: 2, qty: 1, armor: { type: 'leve', def: 5, pen: 0 } });
  assert.strictEqual(R.compute(c, D).defesa, 17);
  c.conditions = ['desprevenido', 'vulneravel']; assert.strictEqual(R.compute(c, D).defesa, 12);
});
t('Carga: 5 × FOR; FOR 0 = 2; sobrecarregado –5 Defesa e –3m', () => {
  const c = mk('especialista', { FOR: 0 }); assert.strictEqual(R.compute(c, D).carga.cap, 2);
  c.attrs.FOR = 2; c.inventory.push({ uid: 'x', kind: 'equip', name: 'Caixote', spaces: 11, qty: 1 });
  const d = R.compute(c, D); assert.strictEqual(d.carga.cap, 10); assert.ok(d.carga.over); assert.strictEqual(d.desloc, 6); assert.strictEqual(d.defesa, 10 + 1 - 5);
});
t('Técnico: Inventário Otimizado soma INT à FOR', () => {
  const d = R.compute(mk('especialista', { FOR: 1, INT: 3 }, { nex: 10, trailId: 'tecnico' }), D); assert.strictEqual(d.carga.cap, 20);
});
t('Perícia: dados = atributo; bônus = grau ×5; destreinado com atributo 0 rola 2 e usa o pior', () => {
  const c = mk('combatente', { AGI: 3, FOR: 0 }); c.skills.pontaria = { grade: 2 }; const d = R.compute(c, D);
  assert.strictEqual(d.skills.pontaria.dice, 3); assert.strictEqual(d.skills.pontaria.bonus, 10); assert.strictEqual(d.skills.luta.dice, 0);
  const r = Dice.test(0, 0); assert.strictEqual(r.rolls.length, 2); assert.strictEqual(r.chosen, Math.min(...r.rolls));
});
t('Proteção pesada: –5 em perícias de carga', () => {
  const c = mk('combatente', {}); c.inventory.push({ uid: 'a', kind: 'protecao', name: 'Pesada', equipped: true, spaces: 5, qty: 1, armor: { type: 'pesada', def: 10, pen: -5 } });
  const d = R.compute(c, D); assert.strictEqual(d.skills.acrobacia.bonus, -5); assert.strictEqual(d.skills.luta.bonus, 0);
  assert.ok(d.armorNonProf); assert.strictEqual(d.skills.atletismo.diceMod, -2);
});
t('Ritual: custo por círculo e DT = 10 + limite de PE + PRE', () => {
  const c = mk('ocultista', { PRE: 3 }, { nex: 25 }); c.rituals.push({ uid: 'r1', ref: 'eletrocussao' });
  const d = R.compute(c, D); const rc = R.ritualCost(c, D, null, c.rituals[0], null, d);
  assert.strictEqual(rc.cost, 1); assert.strictEqual(R.ritualDT(c, D, null, c.rituals[0], d), 10 + 5 + 3);
  const disc = R.ritualCost(c, D, null, c.rituals[0], 'Discente', d); assert.ok(disc.cost > 1);
});
t('Ataque: Luta + FOR no dano; Golpe Pesado +1 dado; sem proficiência –OO', () => {
  const c = mk('combatente', { FOR: 2 }); c.skills.luta = { grade: 1 }; c.powers.push({ uid: 'g', ref: 'golpe_pesado', source: 'classe' });
  const item = { uid: 'w', kind: 'arma', name: 'Machete', weapon: { kind: 'cac', prof: 'simples', dmg: '1d6', threat: 19, mult: 2 } };
  const a = R.attackProfile(c, D, null, item); assert.strictEqual(a.dmgDice, '2d6'); assert.strictEqual(a.dmgFlat, 2); assert.strictEqual(a.atk, 5); assert.strictEqual(a.dice, 2); assert.strictEqual(a.threat, 19);
  const heavy = { uid: 'b', kind: 'arma', name: 'Bazuca', weapon: { kind: 'fogo', prof: 'pesadas', dmg: '10d8', threat: 20, mult: 2 } };
  assert.strictEqual(R.attackProfile(c, D, null, heavy).dice, -1); // AGI 1 − 2 → rola 2 e usa o pior
});
t('Subir NEX preserva o dano sofrido (atual recebe o aumento)', () => {
  const c = mk('combatente', { VIG: 1 }); const d = R.compute(c, D); R.applyResource(c, d, 'pv', -10);
  assert.strictEqual(c.cur.pv, 11); R.levelUpKeepCurrents(c, D, null, 10); assert.strictEqual(c.cur.pv, 16); assert.strictEqual(R.compute(c, D).pv.max, 26);
});
t('Recursos: temporários gastos primeiro; cura não passa do máximo', () => {
  const c = mk('combatente', { VIG: 0, PRE: 0 }); let d = R.compute(c, D); c.temp.pv = 5; R.applyResource(c, d, 'pv', -7);
  assert.strictEqual(c.temp.pv, 0); assert.strictEqual(c.cur.pv, 18); R.applyResource(c, d, 'pv', 50); assert.strictEqual(c.cur.pv, 20);
  R.applyResource(c, d, 'pe', -99); assert.strictEqual(c.cur.pe, 0);
});
t('Jogando sem Sanidade: PD por classe', () => {
  const d = R.compute(mk('especialista', { PRE: 2 }, { nex: 10 }), D); assert.strictEqual(d.pd.max, 8 + 2 + (4 + 2));
});
t('Validação de atributos na criação', () => {
  const ok = R.compute(mk('combatente', { AGI: 3, FOR: 0, INT: 3, PRE: 1, VIG: 1 }), D); assert.strictEqual(ok.warnings.filter(w => /pontos/.test(w)).length, 0);
  const bad = R.compute(mk('combatente', { AGI: 3, FOR: 3, INT: 3 }), D); assert.ok(bad.warnings.some(w => /pontos/.test(w)));
});
t('Progressão: slots de poder e aumentos por NEX', () => {
  const d = R.compute(mk('combatente', {}, { nex: 50 }), D); assert.strictEqual(d.progression.slots.classPowers, 4); assert.strictEqual(d.progression.slots.attrIncreases, 2); assert.deepStrictEqual(d.ataqueEspecial, { pe: 3, bonus: 10 });
});
t('Dados: parser e limites', () => {
  const r = Dice.roll('3d20+10'); assert.strictEqual(r.parts[0].rolls.length, 3); assert.ok(r.total >= 13 && r.total <= 70);
  const c = Dice.roll('2d6+5', { critMult: 3 }); assert.strictEqual(c.parts[0].rolls.length, 6);
  assert.strictEqual(Dice.roll('3d10*10').mult, 10); assert.throws(() => Dice.parse('abc'));
  for (let i = 0; i < 2000; i++) { const v = Dice.randInt(20); assert.ok(v >= 1 && v <= 20); }
});
t('Dados de conteúdo: 28 perícias, 46 origens, 98 rituais', () => {
  assert.strictEqual(D.skills.length, 28); assert.strictEqual(D.origins.length, 46); assert.strictEqual(D.rituals.length, 98);
  for (const o of D.origins) for (const s of o.skills) assert.ok(D.skills.find(k => k.id === s), o.id + ':' + s);
});
t('Importação: normaliza ficha parcial', () => {
  const ch = R.normalize({ ident: { name: 'X' }, attrs: { AGI: 2 } }); assert.strictEqual(ch.ident.name, 'X'); assert.ok(Array.isArray(ch.inventory)); assert.deepStrictEqual(R.validateImport({}), ['Faltam atributos (attrs).', 'Falta identificação (ident).']);
});
t('Mundano (NEX 0%): PV 8+VIG, PE 1+PRE, SAN 8, sem progressão', () => {
  const d = R.compute(mk('mundano', { VIG: 2, PRE: 1 }, { nex: 0 }), D); assert.strictEqual(d.pv.max, 10); assert.strictEqual(d.pe.max, 2); assert.strictEqual(d.san.max, 8); assert.strictEqual(d.peLimit, 1); assert.ok(d.progression.class.some(a => a.name === 'Empenho'));
});
t('Condições: só ativas contam; machucado com metade ou menos', () => {
  const c = mk('combatente', { AGI: 1 }); c.conditions = [{ uid: 'a', id: 'vulneravel', active: false }]; assert.strictEqual(R.compute(c, D).defesa, 11);
  c.conditions[0].active = true; assert.strictEqual(R.compute(c, D).defesa, 9);
  c.cur.pv = 10; assert.ok(R.compute(c, D).cond.ids.includes('machucado'));
});
t('Esquiva = Defesa + Reflexos (treinado); Bloqueio = RD de Fortitude', () => {
  const c = mk('combatente', { AGI: 2, VIG: 2 }); assert.strictEqual(R.compute(c, D).esquiva, null);
  c.skills.reflexos = { grade: 1 }; c.skills.fortitude = { grade: 1 }; const d = R.compute(c, D); assert.strictEqual(d.esquiva, 12 + 5); assert.strictEqual(d.bloqueio, 5);
});
t('Maldições: Lancinante soma dado, Predadora duplica margem, Defesa +5 não acumula', () => {
  const c = mk('combatente', { FOR: 1 }); c.skills.luta = { grade: 1 };
  const it = { uid: 'w', kind: 'arma', name: 'Faca', equipped: true, curses: ['lancinante', 'predadora'], weapon: { kind: 'cac', prof: 'simples', dmg: '1d4', threat: 19, mult: 2 } };
  const a = R.attackProfile(c, D, null, it); assert.strictEqual(a.threat, 17); assert.strictEqual(a.extra[0].dice, '1d8'); assert.ok(a.extra[0].crit);
  c.inventory.push({ uid: 'x', kind: 'geral', name: 'Anel', wielded: true, curses: ['defesa'] }, { uid: 'y', kind: 'geral', name: 'Colar', wielded: true, curses: ['defesa'] });
  assert.strictEqual(R.compute(c, D).defesa, 11 + 5);
});
t('Espaços: modificações Discreta/Blindada ajustam', () => { assert.strictEqual(R.itemSpaces({ spaces: 2, qty: 1, mods: ['discreta'] }), 1); assert.strictEqual(R.itemSpaces({ spaces: 5, qty: 1, mods: ['blindada'] }), 6); });
t('Edição na ficha: sobreposição não altera a biblioteca e é restaurável', () => {
  const base = D.rituals[0]; const r = { uid: 'r1', ref: base.id, ov: { name: 'Nome da mesa', circ: 2 } };
  const def = R.ritualDef(r, D, null); assert.strictEqual(def.name, 'Nome da mesa'); assert.strictEqual(def.circ, 2); assert.strictEqual(D.rituals[0].name, base.name);
  assert.strictEqual(R.ritualCost(mk('ocultista', {}), D, null, r).cost, 3); delete r.ov; assert.strictEqual(R.ritualDef(r, D, null).name, base.name);
});
t('Edição de poder mantém os efeitos automáticos oficiais', () => {
  const c = mk('combatente', { VIG: 2 }); const p = { uid: 'p1', ref: 'sangue_ferro', source: 'paranormal', ov: { name: 'Outro nome', desc: 'x' } };
  const pv0 = R.compute(c, D).pv.max; c.powers.push(p); const d = R.compute(c, D); assert.ok(d.pv.max > pv0); assert.strictEqual(R.powerDef(p, D, null).name, 'Outro nome');
});
t('Rolagem: NdM gera exatamente N dados de M faces', () => { for (const [e, n] of [['1d20', [1]], ['2d20', [2]], ['1d20+1d8', [1, 1]], ['3d6+2', [3]]]) { const r = Dice.roll(e); assert.deepStrictEqual(r.parts.map(p => p.rolls.length), n); } const t1 = Dice.test(1, 0); assert.strictEqual(t1.rolls.length, 1); assert.strictEqual(Dice.test(0, 0).rolls.length, 2); });
t('Limite de rituais: ocultista 3 + 1 por NEX; Graduado; Aprender Ritual limitado ao Intelecto', () => {
  const c = mk('ocultista', { INT: 3 }); c.nex = 5; assert.strictEqual(R.ritualBudget(c, D).total, 3);
  c.nex = 25; assert.strictEqual(R.ritualBudget(c, D).total, 7);
  c.trailId = 'graduado'; c.nex = 40; const b = R.ritualBudget(c, D); assert.strictEqual(b.total, 10 + 2 + 3);
  const e = mk('especialista', { INT: 2 }); e.powers.push({ ref: 'aprender_ritual' }, { ref: 'aprender_ritual' }, { ref: 'aprender_ritual' }); assert.strictEqual(R.ritualBudget(e, D).total, 2);
  const m = mk('combatente', {}); assert.strictEqual(R.ritualBudget(m, D).total, 0); m.ritualExtra = 1; assert.strictEqual(R.ritualBudget(m, D).total, 1);
});
t('Pontos temporários são gastos primeiro e não alteram o máximo', () => {
  const c = mk('combatente', { VIG: 2 }); const d0 = R.compute(c, D); c.cur.pv = d0.pv.max; c.temp.pv = 5;
  R.applyResource(c, R.compute(c, D), 'pv', -7); const d = R.compute(c, D); assert.strictEqual(c.temp.pv, 0); assert.strictEqual(d.pv.cur, d0.pv.max - 2); assert.strictEqual(d.pv.max, d0.pv.max);
});
t('Automatização de condições desligada: condição listada, sem efeito nos cálculos', () => {
  const c = mk('combatente', { AGI: 2 }); const d0 = R.compute(c, D).defesa; c.conditions.push({ uid: 'x', id: 'desprevenido', active: true });
  assert.strictEqual(R.compute(c, D).defesa, d0 - 5); c.settings.condAuto = false; const d = R.compute(c, D); assert.strictEqual(d.defesa, d0); assert.ok(d.cond.ids.includes('desprevenido'));
});
console.log(`\n${n} testes passaram.`);
