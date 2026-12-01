/* Rolador de dados. Usa crypto.getRandomValues (amostragem sem viés). */
(function (g) {
  'use strict';
  function randInt(sides) {
    const c = g.crypto || (typeof require !== 'undefined' ? require('crypto').webcrypto : null);
    const max = 0x100000000; const lim = max - (max % sides); const a = new Uint32Array(1);
    for (;;) { c.getRandomValues(a); if (a[0] < lim) return (a[0] % sides) + 1; }
  }
  // Expressão: termos NdM, números, separados por + ou -, e um multiplicador opcional final "*k" (ex.: 3d10*10).
  function parse(expr) {
    const src = String(expr || '').toLowerCase().replace(/\s+/g, '').replace(/×/g, '*');
    if (!src) throw new Error('Expressão vazia');
    let mult = 1; let body = src;
    const mm = src.match(/^(.*)\*(\d+)$/); if (mm) { body = mm[1]; mult = Number(mm[2]); }
    const terms = []; const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g; let m, pos = 0;
    while ((m = re.exec(body))) {
      if (m.index !== pos) throw new Error('Expressão inválida: ' + expr);
      pos = re.lastIndex;
      if (m[3]) { const n = Number(m[2] || 1), s = Number(m[3]); if (n < 1 || n > 200 || s < 2 || s > 1000) throw new Error('Dados fora do limite'); terms.push({ t: 'd', sign: m[1] === '-' ? -1 : 1, n, s }); }
      else terms.push({ t: 'n', sign: m[4] === '-' ? -1 : 1, v: Number(m[5]) });
    }
    if (pos !== body.length || !terms.length) throw new Error('Expressão inválida: ' + expr);
    return { terms, mult };
  }
  function roll(expr, opts) {
    opts = opts || {};
    const p = parse(expr); const parts = []; let total = 0; let mod = 0;
    for (const t of p.terms) {
      if (t.t === 'd') {
        const n = t.n * (opts.critMult && t.sign > 0 && !opts.noCritOn ? opts.critMult : 1);
        const rolls = []; for (let i = 0; i < n; i++) rolls.push(randInt(t.s));
        const sum = rolls.reduce((a, b) => a + b, 0) * t.sign;
        parts.push({ label: (t.sign < 0 ? '-' : '') + n + 'd' + t.s, rolls, sum, sides: t.s }); total += sum;
      } else { mod += t.sign * t.v; total += t.sign * t.v; }
    }
    total *= p.mult;
    return { expr: String(expr), parts, mod, mult: p.mult, total };
  }
  // Teste de Ordem Paranormal: rola N d20 e usa o maior; com 0 ou menos dados, rola 2d20 e usa o menor (LR p.14).
  function test(nDice, bonus) {
    const worst = nDice < 1; const n = worst ? 2 : Math.min(nDice, 20);
    const rolls = []; for (let i = 0; i < n; i++) rolls.push(randInt(20));
    const chosen = worst ? Math.min(...rolls) : Math.max(...rolls);
    return { rolls, chosen, worst, bonus: Number(bonus) || 0, total: chosen + (Number(bonus) || 0), nDice };
  }
  const API = { randInt, parse, roll, test };
  g.OP_DICE = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
