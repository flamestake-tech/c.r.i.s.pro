/* Rolagem Livre: monte combinações de dados, escolha a visibilidade e mantenha o histórico (privado, salvo na nuvem). */
(function () {
  'use strict';
  const App = window.App, esc = App.esc, sg = App.sg, Store = App.Store, IC = window.OP_ICONS;
  const st = App.fr = { terms: [], mod: 0, mode: 'soma', vis: 'privada', label: '', hist: [], sub: null };
  const SIDES = [4, 6, 8, 10, 12, 20, 100];
  const expr = () => { const t = st.terms.filter(x => x.n > 0).map(x => `${x.n}d${x.s}`).join('+'); return t ? t + (st.mod ? sg(st.mod) : '') : ''; };
  function visOptions() {
    const o = [['privada', 'Privada (só você vê)']];
    for (const r of App.camps.gm) if (r.data) { o.push([`camp:${Store.S.uid}:${r.id}`, `Campanha: ${r.data.name} (pública)`]); o.push([`hidden:${Store.S.uid}:${r.id}`, `Campanha: ${r.data.name} (oculta, só você)`]); }
    for (const r of App.camps.joins) if (r.data) o.push([`camp:${r.data.gm}:${r.data.campId}`, `Campanha: ${App.campName(r.data.campId) || 'campanha'} (pública)`]);
    return o;
  }
  function watchHist() {
    if (st.sub || !Store.S.uid || Store.S.mode === 'starting') return;
    st.sub = true;
    st.sub = Store.watchCol(`data/users/${Store.S.uid}`, rows => { st.hist = rows.map(r => r.data).filter(Boolean); clearTimeout(st.rt); st.rt = setTimeout(() => { if (App.route === 'roll') App.render(); }, 0); }, { where: ['kind', '==', 'free'], orderBy: ['ts', 'desc'], limit: 40 });
  }
  App.freeRollView = function () {
    watchHist();
    const e = expr();
    return `<div class="ph" style="margin-bottom:14px"><h1>Rolagem Livre</h1><span class="small muted">Funciona sem abrir ficha. O histórico fica salvo só para você.</span></div>
      <div class="fr"><section class="panel">
        <div class="bigdice">${SIDES.map(s => `<button data-act="fr-add" data-s="${s}" aria-label="Adicionar d${s}">${IC.dieSVG(s)}<b>d${s}</b></button>`).join('')}</div>
        <div class="label" style="margin:14px 0 6px">Combinação</div>
        <div class="exprbox">${st.terms.filter(t => t.n > 0).map((t, i) => `<span class="term"><button data-act="fr-n" data-i="${st.terms.indexOf(t)}" data-d="-1" aria-label="Menos um d${t.s}">−</button>${t.n}d${t.s}<button data-act="fr-n" data-i="${st.terms.indexOf(t)}" data-d="1" aria-label="Mais um d${t.s}">+</button></span>`).join('<span class="muted">+</span>') || '<span class="muted" style="font-size:16px;font-weight:400">Toque nos dados acima para montar a rolagem</span>'}${st.mod ? `<span class="muted">${sg(st.mod)}</span>` : ''}</div>
        <div class="grid g3" style="margin-top:12px"><label class="f">Modificador<input type="number" id="frMod" value="${st.mod}"></label>
          <label class="f">Modo<select id="frMode"><option value="soma" ${st.mode === 'soma' ? 'selected' : ''}>Somar todos os dados</option><option value="op" ${st.mode === 'op' ? 'selected' : ''}>Teste OP: d20s, usa o maior</option></select></label>
          <label class="f">Finalidade (opcional)<input type="text" id="frLabel" value="${esc(st.label)}" placeholder="ex.: dano do zumbi"></label></div>
        <label class="f" style="margin-top:10px">Ou digite a expressão<input type="text" id="frExpr" placeholder="ex.: 2d6+1d8+5" value=""></label>
        <label class="f" style="margin-top:10px">Visibilidade<select id="frVis">${visOptions().map(o => `<option value="${esc(o[0])}" ${st.vis === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>
        <div class="row" style="margin-top:14px"><button class="btn primary" data-act="fr-roll" style="min-width:160px">Rolar ${esc(e)}</button><button class="btn ghost" data-act="fr-clear">Limpar</button></div>
        ${st.mode === 'op' ? '<p class="tiny muted" style="margin-top:8px">Teste OP: rola só os d20 da combinação e usa o maior (com nenhum d20, rola 2d20 e usa o pior); soma o modificador (LR p.14).</p>' : ''}
      </section>
      <section class="panel">${st.last ? `<div class="label" style="margin-bottom:6px">Resultado</div>${App.rollCardHTML(Object.assign({}, st.last, { playerName: st.last.visName || '' }), st.lastNew, true)}` : ''}<div class="ph" style="margin-top:${st.last ? 16 : 0}px"><h3>Histórico</h3><span class="tiny muted">${st.hist.filter(h => !st.last || h.rid !== st.last.rid).length} anterior(es)</span></div><div class="log">${st.hist.filter(h => !st.last || h.rid !== st.last.rid).map(h => App.rollCardHTML(Object.assign({}, h, { playerName: h.vis === 'privada' ? 'privada' : h.visName }))).join('') || '<div class="empty">Nenhuma rolagem ainda.</div>'}</div></section></div>`;
  };
  function readInputs() { const m = document.getElementById('frMod'); if (m) st.mod = Number(m.value) || 0; const md = document.getElementById('frMode'); if (md) st.mode = md.value; const l = document.getElementById('frLabel'); if (l) st.label = l.value; const v = document.getElementById('frVis'); if (v) st.vis = v.value; }
  Object.assign(App.actions, {
    'fr-add': (el) => { readInputs(); const s = Number(el.dataset.s); const t = st.terms.find(x => x.s === s); if (t) t.n++; else st.terms.push({ n: 1, s }); App.render(); },
    'fr-n': (el) => { readInputs(); const t = st.terms[Number(el.dataset.i)]; t.n = Math.max(0, Math.min(50, t.n + Number(el.dataset.d))); st.terms = st.terms.filter(x => x.n > 0); App.render(); },
    'fr-clear': () => { st.terms = []; st.mod = 0; st.label = ''; App.render(); },
    'fr-roll': async () => {
      readInputs(); const typed = (document.getElementById('frExpr') || {}).value || ''; const ex = typed.trim() || expr();
      if (!ex) return App.toast('Escolha os dados ou digite uma expressão.');
      const [vk, gm, campId] = st.vis.split(':'); const ctx = vk === 'privada' ? null : { gm, campId };
      const label = st.label || ex; let ev;
      if (st.mode === 'op') {
        let n = 0, bonus = 0; try { App.Dice.parse(ex).terms.forEach(t => { if (t.t === 'd' && t.s === 20) n += t.sign > 0 ? t.n : 0; if (t.t === 'n') bonus += t.sign * t.v; }); } catch (e) { return App.toast(e.message); }
        const r = App.Dice.test(n, bonus); ev = { type: 'roll', kind: 'livre', label, mode: 'test', rolls: r.rolls, chosen: r.chosen, worst: r.worst, bonus: r.bonus, total: r.total, charName: App.myRollName(), parts: r.bonus ? [['Modificador', r.bonus]] : [] };
      } else { let r; try { r = App.Dice.roll(ex); } catch (e) { return App.toast(e.message); } ev = { type: 'roll', kind: 'livre', label, mode: 'expr', expr: ex, groups: r.parts.map(p => ({ label: p.label, rolls: p.rolls, sides: p.sides })), mod: r.mod, mult: r.mult, total: r.total, charName: App.myRollName() }; }
      ev.ts = Date.now(); ev.rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      App.rollsLocal.unshift(ev);
      if (ctx) { try { if (vk === 'hidden') await Store.postHidden(campId, ev); else await Store.postEvent(campId, ev); } catch (_) { App.toast('Não foi possível enviar à campanha.'); } }
      const visName = (visOptions().find(o => o[0] === st.vis) || [0, ''])[1];
      try { await Store.setDoc(`data/users/${Store.S.uid}/fr_${Store.newId()}`, Object.assign({}, ev, { kind: 'free', vis: vk, visName })); } catch (_) {}
      st.last = Object.assign({}, ev, { visName: vk === 'privada' ? 'privada' : visName }); st.lastNew = true; App.render(); st.lastNew = false;

    },
  });
  document.addEventListener('change', e => { if (['frMode', 'frVis'].includes(e.target.id)) { readInputs(); App.render(); } });
})();
