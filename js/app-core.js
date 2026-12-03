/* Núcleo da interface: estado, utilidades, navegação, tela inicial, assistente de criação e rolador. */
(function () {
  'use strict';
  const D = window.OP_DATA, R = window.OP_RULES, Dice = window.OP_DICE, Store = window.OP_STORE;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sg = (n) => (n >= 0 ? '+' : '') + n;
  const ELN = R.ELEMENT_NAMES;

  const App = window.App = {
    D, R, Dice, Store, esc, sg, $,
    route: 'home', params: {}, chars: new Map(), hb: emptyHB(), hbRaw: { mine: [], global: [] },
    camps: { gm: [], joins: [] }, rollsLocal: [], trayOpen: false, actions: {}, unsub: {}, saveState: 'idle', lastError: '',
    wiz: null, sheetTab: 'resumo', activeCampKey: null,
  };
  function emptyHB() { return { origins: [], classes: [], trails: [], powers: [], rituals: [], weapons: [], armor: [], gear: [], cursed: [], skills: [], wmods: [], curses: [] }; }
  App.isAdmin = () => Store.S.isOwner || Store.S.canEdit;

  // ---------- conteúdo combinado (oficial + homebrew) ----------
  App.rebuildHB = function () {
    const hb = emptyHB();
    for (const scope of ['global', 'mine']) for (const r of App.hbRaw[scope]) {
      const it = r.data; if (!it || !it.type || !hb[it.type]) continue;
      const o = Object.assign({}, it, { _scope: scope, book: 'homebrew' });
      if (it.type === 'powers') o.type = it.ptype || 'especial';
      if (it.type === 'curses') { o.on = it.on || 'arma'; o.fx = Object.assign({}, it.fx || {}); if (Number(it.def)) o.fx.defesa = Number(it.def); }
      if (it.type === 'armor') { o.type = it.atype || 'leve'; o.def_ = Number(it.def) || 0; }
      if (it.type === 'rituals') { o.el = Array.isArray(it.el) ? it.el : [it.el || 'conhecimento']; o.circ = Number(it.circ) || 1; o.enh = it.enh || []; }
      if (it.type === 'classes') { o.pv0 = Number(it.pv0) || 0; o.pvN = Number(it.pvN) || 0; o.pe0 = Number(it.pe0) || 0; o.peN = Number(it.peN) || 0; o.san0 = Number(it.san0) || 0; o.sanN = Number(it.sanN) || 0; o.freeSkills = Number(it.freeSkills) || 0; o.grauBase = Number(it.grauBase) || 0; }
      hb[it.type].push(o);
    }
    App.hb = hb;
  };
  App.list = function (type, ch) { // conteúdo disponível conforme configurações da ficha
    const s = (ch && ch.settings) || { sah: true, homebrew: true };
    const off = { origins: D.origins, trails: D.trails, powers: D.powers, rituals: D.rituals, weapons: D.weapons, armor: D.armor, gear: D.gear }[type] || [];
    const base = off.filter(x => x.book !== 'sah' || s.sah !== false);
    return s.homebrew === false ? base : base.concat(App.hb[type] || []);
  };
  App.classList = function (ch) {
    const s = (ch && ch.settings) || {};
    const out = Object.entries(D.classes).filter(([k, v]) => v.book !== 'sah' || s.sah !== false).map(([k, v]) => Object.assign({ id: k }, v));
    return s.homebrew === false ? out : out.concat(App.hb.classes || []);
  };
  App.compute = (ch) => R.compute(ch, D, App.hb);

  // ---------- feedback ----------
  App.toast = function (msg, ms) {
    const box = $('#toasts'); while (box.children.length >= 2) box.firstChild.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.remove(), ms || 2200);
  };
  App.modal = function (html, onMount, raw) {
    App.closeModal();
    const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov';
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${raw ? html : `<div class="mb" style="padding-top:18px">${html}</div>`}</div>`;
    ov.addEventListener('mousedown', e => { if (e.target === ov) App.closeModal(); });
    document.body.appendChild(ov);
    const f = ov.querySelector('input,select,textarea,button.primary'); if (f) setTimeout(() => f.focus(), 30);
    if (onMount) onMount(ov.querySelector('.modal'));
  };
  App.closeModal = () => { const o = $('#ov'); if (o) o.remove(); App._modalBack = null; };
  App.confirm = function (msg, yes, label) {
    App.modal(`<h3>Confirmar</h3><p>${esc(msg)}</p><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="cfy">${esc(label || 'Confirmar')}</button></div>`,
      m => m.querySelector('#cfy').addEventListener('click', () => { App.closeModal(); yes(); }));
  };
  App.ask = function (title, fields, onOk, okLabel) { // fields: [{id,label,type,value,options}]
    const f = fields.map(x => x.type === 'select'
      ? `<label class="f">${esc(x.label)}<select id="ask_${x.id}">${x.options.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(x.value) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`
      : x.type === 'textarea' ? `<label class="f">${esc(x.label)}<textarea id="ask_${x.id}">${esc(x.value || '')}</textarea></label>`
      : `<label class="f">${esc(x.label)}<input id="ask_${x.id}" type="${x.type || 'text'}" value="${esc(x.value == null ? '' : x.value)}"></label>`).join('');
    App.modal(`<h3>${esc(title)}</h3><div class="col" style="margin-top:12px">${f}</div><div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="askok">${esc(okLabel || 'OK')}</button></div>`, m => {
      const go = () => { const v = {}; fields.forEach(x => { const el = m.querySelector('#ask_' + x.id); v[x.id] = x.type === 'number' ? Number(el.value) : el.value; }); App.closeModal(); onOk(v); };
      m.querySelector('#askok').addEventListener('click', go);
      m.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); } });
    });
  };

  // ---------- rolagens ----------
  App.rollCtx = function (cid) { // em que campanha publicar a rolagem deste personagem
    const joins = App.camps.joins.map(j => j.data).filter(Boolean);
    if (App.activeCampKey) {
      const [gm, campId] = App.activeCampKey.split(':');
      const j = joins.find(x => x.campId === campId);
      if (gm === Store.S.uid || !cid || (j && j.cid === cid)) return { gm, campId };
    }
    const j = joins.find(x => x.cid === cid); return j ? { gm: j.gm, campId: j.campId } : null;
  };
  // ---------- som dos dados (só em rolagens feitas aqui; atualizações do banco não tocam som) ----------
  const snd = { el: null, last: 0 };
  App.soundOn = () => { try { return localStorage.getItem('op_sound') !== '0'; } catch (_) { return true; } };
  App.setSound = (on) => { try { localStorage.setItem('op_sound', on ? '1' : '0'); } catch (_) { } };
  App.playDice = function () {
    if (!App.soundOn()) return; const now = Date.now(); if (now - snd.last < 150) return; snd.last = now;
    try { if (!snd.el) { snd.el = new Audio('audio/dice.mp3'); snd.el.preload = 'auto'; } const a = snd.el.cloneNode(); a.volume = 0.45; const p = a.play(); if (p && p.catch) p.catch(() => { }); } catch (_) { }
  };
  // resultados ocultos dos jogadores (configuração da campanha; aplicada no banco pelo Firebase)
  App.campOf = (campId) => (App._cx && App._cx.campDocs && App._cx.campDocs.get(campId)) || (App.cv && App.cv.camp && App.cv.camp.id === campId ? App.cv.camp : null);
  App.sealedFor = (ctx) => { if (!ctx || ctx.gm === Store.S.uid || Store.S.backend !== 'firebase') return false; const c = App.campOf(ctx.campId); return !!(c && c.settings && c.settings.hideResults); };
  App.publishRoll = async function (ev, cid, opts) {
    opts = opts || {};
    if (ev._pub) return; Object.defineProperty(ev, '_pub', { value: true }); // cada evento é publicado uma única vez
    ev.ts = Date.now(); ev.rid = ev.rid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const ctx = opts.ctx || App.rollCtx(cid);
    const sealed = !opts.hidden && App.sealedFor(ctx); App._lastSealed = sealed;
    const blind = sealed && ((App.campOf(ctx.campId).settings || {}).blindSelf !== false);
    App.rollsLocal.unshift(Object.assign({ local: true }, ev, blind ? { sealed: true } : {})); App.rollsLocal = App.rollsLocal.slice(0, 60);
    showRollCard(ev);
    if (!ctx) return;
    try {
      if (opts.hidden) { await Store.postHidden(ctx.campId, ev); await Store.postEvent(ctx.campId, { type: 'roll', hiddenMark: true, label: 'Rolagem oculta do mestre', kind: ev.kind }); }
      else if (sealed) { await Store.postSealed(ctx.campId, ev); await Store.postEvent(ctx.campId, { type: 'roll', sealed: true, label: ev.label, kind: ev.kind, charName: ev.charName, rid: ev.rid }); }
      else await Store.postEvent(ctx.campId, ev);
    } catch (e) { App.toast('Não foi possível publicar a rolagem na campanha.'); }
  };
  App.rollTest = function (o) { // o: {label, kind, dice, bonus, cid, charName, parts, ctx, hidden}
    const r = Dice.test(o.dice, o.bonus); App.playDice();
    const ev = { type: 'roll', kind: o.kind || 'pericia', label: o.label, charName: o.charName || '', cid: o.cid || '', mode: 'test',
      rolls: r.rolls, chosen: r.chosen, worst: r.worst, bonus: r.bonus, total: r.total, parts: o.parts || [], nDice: o.dice, extra: o.extra || null, dt: o.dt != null ? o.dt : null, threat: o.threat || null, attr: o.attr || null, attrChanged: !!o.attrChanged };
    App.publishRoll(ev, o.cid, { ctx: o.ctx, hidden: o.hidden });
    return r;
  };
  App.rollExpr = function (o) { // o: {label, kind, expr, cid, charName, critMult, parts}
    let r; try { r = Dice.roll(o.expr, { critMult: o.critMult }); } catch (e) { App.toast(e.message); return null; } App.playDice();
    const ev = { type: 'roll', kind: o.kind || 'livre', label: o.label || o.expr, charName: o.charName || '', cid: o.cid || '', mode: 'expr', expr: o.expr,
      groups: r.parts.map(p => ({ label: p.label, rolls: p.rolls, sides: p.sides })), mod: r.mod, mult: r.mult, total: r.total, crit: !!o.critMult, parts: o.parts || [] };
    App.publishRoll(ev, o.cid, { ctx: o.ctx, hidden: o.hidden });
    return r;
  };
  // Resumo compacto: resultado, dados, bônus e penalidades
  App.rollSummary = function (ev) {
    if (ev.mode === 'test') { const parts = (ev.parts || []).map(p => Number(p[1]) || 0); const ps = parts.reduce((a, b) => a + b, 0); const rest = (Number(ev.bonus) || 0) - ps; const all = parts.concat(rest ? [rest] : []);
      return { dice: ev.chosen, bonus: all.filter(x => x > 0).reduce((a, b) => a + b, 0), pen: -all.filter(x => x < 0).reduce((a, b) => a + b, 0), total: ev.total }; }
    const g = (ev.groups || []).map(gp => gp.rolls.reduce((a, b) => a + b, 0) * (String(gp.label).startsWith('-') ? -1 : 1));
    const mod = Number(ev.mod) || 0; return { dice: g.filter(x => x > 0).reduce((a, b) => a + b, 0), bonus: mod > 0 ? mod : 0, pen: (mod < 0 ? -mod : 0) - g.filter(x => x < 0).reduce((a, b) => a + b, 0), total: ev.total, mult: ev.mult > 1 ? ev.mult : 0 };
  };
  App.rollSummaryHTML = function (ev, isNew) {
    if (ev.sealed && !ev.sealedFull) return App.rollCardHTML(ev);
    const s = App.rollSummary(ev); const { state } = App.rollState(ev);
    const dl = ev.mode === 'test' ? `${(ev.rolls || []).length}d20` : (ev.groups || []).map(g => g.label).join(' ');
    return `<div class="rsum ${state} ${isNew ? 'new' : ''}"><div class="rs-t"><span>Resultado</span><b class="num">${esc(s.total)}</b></div>
      <div class="rs-c">Dados <b>${s.dice}</b>${s.bonus ? ` + bônus <b>${s.bonus}</b>` : ''}${s.pen ? ` − penalidades <b>${s.pen}</b>` : ''}${s.mult ? ` × ${s.mult}` : ''}</div>
      <div class="rs-d">${esc(dl)}${ev.mode === 'test' ? ' · ' + (ev.rolls || []).map(v => v === ev.chosen ? `<b>${v}</b>` : v).join(' ') : ' · ' + (ev.groups || []).map(g => g.rolls.join(' ')).join(' | ')}${ev.label && ev.kind !== 'livre' ? ' · ' + esc(ev.label) : ''}</div></div>`;
  };
  // Cartão de resultado. Destaque: o total; abaixo, os dados (quantidade e tipo), os modificadores e a situação especial.
  App.rollState = function (ev) {
    const tags = []; let state = '';
    if (ev.mode === 'test') {
      if (ev.worst) tags.push(['warn', 'Sem dados: pior de 2d20']);
      if (ev.attr) tags.push([ev.attrChanged ? 'hlt' : 'nat1', `Atributo: ${ev.attr}${ev.attrChanged ? ' (trocado)' : ''}`]);
      if (ev.threat && !ev.worst && ev.chosen >= ev.threat) { tags.push(['crit', `Ameaça de crítico (${ev.chosen} ≥ ${ev.threat})`]); state = 'crit'; }
      else if (ev.chosen === 20) tags.push(['nat', '20 natural']);
      else if (ev.chosen === 1) tags.push(['nat1', '1 natural']);
      if (ev.dt != null && ev.dt !== '') { const ok = Number(ev.total) >= Number(ev.dt); tags.unshift([ok ? 'ok' : 'fail', `${ok ? 'Sucesso' : 'Falha'} contra DT ${ev.dt}`]); state = state || (ok ? 'ok' : 'fail'); }
    } else if (ev.crit) { tags.push(['crit', 'Crítico: dados multiplicados']); state = 'crit'; }
    return { tags, state };
  };
  App.rollCardHTML = function (ev, isNew, big) {
    const who = [ev.charName, ev.playerName].filter(Boolean).map(esc).join(' · ');
    if (ev.sealed && !ev.sealedFull) return `<div class="rc compact sealed"><div class="rc-h"><div class="rc-t">${esc(ev.label)}</div><div class="rc-w">${who}${who ? ' · ' : ''}${time(ev.ts)}</div></div><p class="tiny muted" style="margin:4px 0 0">Resultado visível só para o mestre.</p></div>`;
    if (ev.hiddenMark) return `<div class="rc compact"><div class="rc-h"><div class="rc-t">${esc(ev.label)}</div><div class="rc-w">${who} · ${time(ev.ts)}</div></div><p class="tiny muted" style="margin:4px 0 0">O resultado fica só com o mestre.</p></div>`;
    const { tags, state } = App.rollState(ev);
    const dieChip = (v, s, cls) => `<span class="die ${cls || ''}" title="d${s}"><b>${v}</b><i>d${s}</i></span>`;
    let diceHTML = '', mods = [];
    if (ev.mode === 'test') {
      const n = (ev.rolls || []).length; const ci = (ev.rolls || []).indexOf(ev.chosen);
      diceHTML = `<div class="rc-dl">${n}d20 · ${ev.worst ? 'usa o menor' : n > 1 ? 'usa o maior' : 'um dado'}</div><div class="rc-dice">${(ev.rolls || []).map((v, i) => dieChip(v, 20, (i === ci ? 'hi' : 'lo') + (v === 20 ? ' nat20' : v === 1 ? ' nat1' : ''))).join('')}</div>`;
      mods.push(['Dado usado', ev.chosen, 'base']);
      const parts = (ev.parts || []).filter(p => Number(p[1])); const ps = parts.reduce((t, p) => t + Number(p[1]), 0);
      parts.forEach(p => mods.push([p[0], Number(p[1])]));
      if ((Number(ev.bonus) || 0) !== ps) mods.push([parts.length ? 'Outros' : 'Bônus', (Number(ev.bonus) || 0) - ps]);
    } else {
      diceHTML = (ev.groups || []).map(gp => `<div class="rc-dl">${esc(gp.label)}${gp.rolls.length > 1 ? ' = ' + gp.rolls.reduce((a, b) => a + b, 0) * (String(gp.label).startsWith('-') ? -1 : 1) : ''}</div><div class="rc-dice">${gp.rolls.map(v => dieChip(v, gp.sides, v === gp.sides ? 'max' : v === 1 ? 'min' : '')).join('')}</div>`).join('');
      (ev.groups || []).forEach(gp => mods.push([gp.label, gp.rolls.reduce((a, b) => a + b, 0) * (String(gp.label).startsWith('-') ? -1 : 1), 'base']));
      if (ev.mod) mods.push(['Modificador', ev.mod]);
      (ev.parts || []).filter(p => p[0] !== 'DT').forEach(p => mods.push([p[0], Number(p[1]), 'info']));
      if (ev.mult > 1) mods.push(['Multiplicador', '×' + ev.mult, 'x']);
    }
    const modsHTML = mods.length ? `<div class="rc-mods">${mods.map(m => `<span class="${m[2] === 'base' ? 'b' : m[2] === 'info' ? 'inf' : (Number(m[1]) < 0 ? 'neg' : 'pos')}"><em>${esc(m[0])}</em> ${m[2] === 'base' || m[2] === 'x' ? esc(m[1]) : sg(Number(m[1]))}</span>`).join('')}<span class="eq"><em>Total</em> ${esc(ev.total)}</span></div>` : '';
    const extra = ev.extra ? `<div class="rc-x">${esc(ev.extra)}</div>` : '';
    return `<div class="rc ${big ? 'big' : 'compact'} ${state} ${isNew ? 'new' : ''} ${ev.hidden ? 'hid' : ''}">
      <div class="rc-h"><div class="rc-t">${esc(ev.label)}${ev.hidden ? ' <span class="chip">oculta</span>' : ''}</div><div class="rc-w">${who ? who + ' · ' : ''}${time(ev.ts)}</div></div>
      <div class="rc-main"><div class="rc-total num" aria-label="Resultado ${esc(ev.total)}">${esc(ev.total)}</div><div class="rc-tags">${tags.map(t => `<span class="tag ${t[0]}">${esc(t[1])}</span>`).join('')}</div></div>
      ${diceHTML}${modsHTML}${extra}</div>`;
  };
  function time(ts) { try { return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } }
  App.time = time;
  function showRollCard(ev) { // a bandeja é desenhada a partir de App.rollsLocal, onde o evento já está: nada é inserido de novo
    App.trayOpen = true; App._trayFresh = ev; renderTray();
  }

  // ---------- bandeja de dados ----------
  const tray = { n: 1, mod: 0 };
  const DIE_POLY = { 4: '20,4 37,34 3,34', 6: '6,6 34,6 34,34 6,34', 8: '20,2 37,20 20,38 3,20', 10: '20,2 37,16 30,36 10,36 3,16', 12: '20,2 37,14 31,35 9,35 3,14', 20: '20,2 36,11 36,29 20,38 4,29 4,11', 100: '20,2 36,11 36,29 20,38 4,29 4,11' };
  function dieSvg(s) { return `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="${DIE_POLY[s]}"/>${s === 20 ? '<path d="M20 2V14M20 14L36 29M20 14L4 29" fill="none"/><polygon points="20,14 36,29 4,29" fill="none"/>' : s === 100 ? '<polygon points="20,8 31,14 31,26 20,32 9,26 9,14" fill="none"/>' : ''}</svg>`; }
  // bandeja simplificada: toque no dado e a rolagem acontece na hora (quantidade e modificador por botões, sem digitar)
  function renderTray() {
    const el = $('#tray'); const fd = document.querySelector('.feed'); if (fd) fd.classList.toggle('withtray', !!App.trayOpen);
    if (!App.trayOpen) { el.hidden = true; return; }
    el.hidden = false;
    const isGmCtx = App.activeCampKey && App.activeCampKey.startsWith(Store.S.uid + ':');
    const last = App.rollsLocal[0];
    el.innerHTML = `<div class="ph"><h3>Dados</h3><div class="row" style="gap:4px"><button class="ibtn sm snd ${App.soundOn() ? 'on' : ''}" data-act="snd-tog" title="Som dos dados" aria-label="Som dos dados ${App.soundOn() ? 'ligado' : 'desligado'}">${App.soundOn() ? '🔊' : '🔈'}</button><button class="btn sm ghost" data-act="tray-close" aria-label="Fechar">Fechar</button></div></div>
      <div class="dice-row">${[4, 6, 8, 10, 12, 20, 100].map(s => `<button class="die-b d${s}" data-act="tray-die" data-s="${s}" aria-label="Rolar ${tray.n}d${s}">${dieSvg(s)}<span>d${s}</span></button>`).join('')}</div>
      <div class="tray-q"><span class="tiny muted">Dados</span><button class="ibtn sm" data-act="tray-n" data-v="-1" aria-label="Menos um dado">−</button><b class="num">${tray.n}</b><button class="ibtn sm" data-act="tray-n" data-v="1" aria-label="Mais um dado">+</button>
        <span class="tiny muted" style="margin-left:10px">Mod.</span><button class="ibtn sm" data-act="tray-m" data-v="-1" aria-label="Diminuir modificador">−</button><b class="num">${tray.mod > 0 ? '+' : ''}${tray.mod}</b><button class="ibtn sm" data-act="tray-m" data-v="1" aria-label="Aumentar modificador">+</button>
        ${isGmCtx ? `<label class="chk tiny" style="margin-left:auto"><input type="checkbox" id="thid" ${tray.hid ? 'checked' : ''}> oculta</label>` : ''}</div>
      <div id="trayResults">${last ? App.rollSummaryHTML(last, App._trayFresh === last) + (App.rollsLocal.length > 1 ? `<div class="tray-h">${App.rollsLocal.slice(1, 8).map(ev => `<div class="th-r">${ev.sealed && !ev.sealedFull ? `<span>${esc(ev.label)}</span><b>?</b>` : `<span>${esc(ev.label)}</span><b class="num">${esc(ev.total)}</b>`}</div>`).join('')}</div>` : '') : '<p class="tiny muted" style="text-align:center;margin:14px 0 4px">Toque em um dado para rolar.</p>'}</div>
      <button class="btn sm ghost" style="margin-top:8px;width:100%" data-act="go" data-r="roll">Rolagem Livre completa (expressões)</button>`;
    const h = el.querySelector('#thid'); if (h) h.addEventListener('change', () => { tray.hid = h.checked; });
  }
  App.renderTray = renderTray;
  function trayVals() { return { hidden: !!(tray.hid && App.activeCampKey && App.activeCampKey.startsWith(Store.S.uid + ':')) }; }
  const ctxFromActive = () => App.activeCampKey ? { gm: App.activeCampKey.split(':')[0], campId: App.activeCampKey.split(':')[1] } : null;
  Object.assign(App.actions, {
    'tray-toggle': () => { App.trayOpen = !App.trayOpen; renderTray(); },
    'tray-close': () => { App.trayOpen = false; renderTray(); },
    'tray-die': (el) => { const o = trayVals(); const e = `${tray.n}d${el.dataset.s}${tray.mod ? sg(tray.mod) : ''}`; App.rollExpr({ expr: e, label: e, kind: 'livre', ctx: ctxFromActive(), hidden: o.hidden, charName: App.myRollName() }); },
    'tray-n': (el) => { tray.n = Math.max(1, Math.min(50, tray.n + Number(el.dataset.v))); renderTray(); },
    'tray-m': (el) => { tray.mod = Math.max(-99, Math.min(99, tray.mod + Number(el.dataset.v))); renderTray(); },
    'snd-tog': () => { App.setSound(!App.soundOn()); renderTray(); if (App.soundOn()) App.playDice(); },
    'modal-close': () => App.closeModal(),
  });
  App.myRollName = function () {
    if (!App.activeCampKey) return '';
    const [gm, campId] = App.activeCampKey.split(':');
    if (gm === Store.S.uid) return 'Mestre';
    const j = App.camps.joins.map(x => x.data).find(x => x && x.campId === campId); const ch = j && App.chars.get(j.cid);
    return ch ? ch.ident.name : '';
  };

  // ---------- navegação ----------
  const ROUTES = { home: 'Minhas Fichas', camps: 'Campanhas', roll: 'Rolagem Livre', apoio: 'Material de Apoio', content: 'Conteúdo', admin: 'Admin' };
  App.go = function (route, params) {
    const inCamp = (r) => r === 'camp' || r === 'shield';
    if (inCamp(App.route) && !inCamp(route) && !(params && params.backTo) && App.leaveCamp) App.leaveCamp();
    if (App.route === 'sheet' && App.params && App.params.backTo && !inCamp(route) && route !== 'sheet' && App.leaveCamp) App.leaveCamp();
    App.route = route; App.params = params || {};
    try { const h = route === 'sheet' ? '' : route === 'home' ? '' : route; history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (_) {}
    App.render(); window.scrollTo(0, 0);
  };
  function header() {
    const S = Store.S;
    const nav = Object.entries(ROUTES).filter(([k]) => k !== 'admin' || App.isAdmin())
      .map(([k, v]) => `<button data-act="go" data-r="${k}" ${(App.route === k || (k === 'home' && ['sheet', 'wizard'].includes(App.route)) || (k === 'camps' && ['camp', 'shield', 'gm'].includes(App.route)) || (k === 'gm' && App.route === 'shield')) ? 'aria-current="page"' : ''}>${v}</button>`).join('');
    const st = S.mode === 'cloud' ? (App.saveState === 'error' ? ['err', 'Erro ao salvar'] : App.saveState === 'dirty' ? ['warn', 'Salvando…'] : ['ok', 'Sincronizado na nuvem'])
      : S.mode === 'local' ? ['warn', 'Somente neste navegador'] : ['', 'Conectando…'];
    const top = $('#top');
    const navHTML = `<button class="brand" data-act="go" data-r="home" aria-label="C.R.I.S. PRO — início"><img class="logo" src="img/logo.png" alt="C.R.I.S. PRO" width="640" height="205"></button><nav class="nav">${nav}</nav><div class="status"><button class="ibtn" title="Material de Apoio" data-act="apoio-open" aria-label="Material de Apoio">${window.OP_ICONS.book}</button><span id="saveSt" class="row" style="gap:6px"></span>${S.me ? `<span class="uchip" title="${esc(S.me.name)}">${S.me.photo ? `<img src="${esc(S.me.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="uini">${esc((S.me.name || '?').charAt(0))}</span>`}<span class="unm">${esc(S.me.name)}</span></span><button class="btn sm ghost" data-act="sign-out">Sair</button>` : ''}</div>`;
    if (top._nav !== navHTML) { top.innerHTML = navHTML; top._nav = navHTML; }
    const ss = $('#saveSt'); ss.title = App.lastError || S.note || ''; ss.innerHTML = `<span class="dot ${st[0]}"></span><span class="lbl">${st[1]}</span>`;
  }
  function sigil() { return `<svg class="sigil" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="#c7372c" stroke-width="1.6"/><circle cx="20" cy="20" r="11" fill="none" stroke="#c7372c" stroke-width="1"/><path d="M20 3v34M3 20h34M8 8l24 24M32 8L8 32" stroke="#c7372c" stroke-width=".8" opacity=".55"/><circle cx="20" cy="20" r="3.2" fill="#c7372c"/></svg>`; }
  App.sigil = sigil;

  App.render = function () {
    header();
    const main = $('#main');
    const focusId = document.activeElement && document.activeElement.id; const selStart = document.activeElement && document.activeElement.selectionStart;
    const y = window.scrollY;
    let html = '';
    try {
      if (Store.S.mode === 'starting') html = `<div class="empty">Abrindo os arquivos da Ordem…</div>`;
      else if (App.route === 'home') html = homeView();
      else if (App.route === 'wizard') html = App.wizardView();
      else if (App.route === 'sheet') html = App.sheetView();
      else if (App.route === 'camps') html = App.campsView();
      else if (App.route === 'camp') html = App.campView();
      else if (App.route === 'shield') html = App.shieldView();
      else if (App.route === 'gm') html = App.gmView();
      else if (App.route === 'roll') html = App.freeRollView();
      else if (App.route === 'apoio') html = App.apoioView();
      else if (App.route === 'content') html = App.contentView();
      else if (App.route === 'admin') html = App.adminView();
    } catch (e) { console.error(e); html = `<div class="note err">Erro ao montar a tela: ${esc(e.message)}</div>`; }
    main.innerHTML = html;
    if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); try { if (selStart != null && el.setSelectionRange) el.setSelectionRange(selStart, selStart); } catch (_) {} } }
    window.scrollTo(0, y);
    renderTray();
    if (App.afterRender) App.afterRender();
  };

  // ---------- tela inicial ----------
  function homeView() {
    const S = Store.S;
    const list = [...App.chars.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const modeNote = S.mode === 'local' ? `<div class="note warn" style="margin-bottom:18px">${esc(S.note)} Exporte as fichas em JSON para não perdê-las.</div>`
      : (S.canWrite === false ? `<div class="note warn" style="margin-bottom:18px">Seu acesso a esta plataforma é somente leitura. Peça ao administrador acesso de Colaborador para criar fichas.</div>` : '');
    const cards = list.map(ch => {
      const cls = R.getClass(ch, D, App.hb); const d = App.compute(ch);
      const prog = cls && cls.mundane ? 'NEX 0%' : cls && cls.survivor ? `Estágio ${ch.stage}` : `NEX ${ch.nex}%`;
      const pct = (r) => r.max ? Math.max(0, Math.min(100, r.cur / r.max * 100)) : 0;
      return `<article class="agent" data-act="open-sheet" data-id="${esc(ch.id)}" tabindex="0">${portrait(ch)}
        <div class="col grow" style="gap:4px"><span class="nm">${esc(ch.ident.name || 'Agente sem nome')}</span><span class="small muted">${esc(cls ? cls.name : 'Sem classe')}${d.trail ? ' - ' + esc(d.trail.name) : ''} · ${esc(prog)}</span>
        <div class="tiny muted">PV ${d.pv.cur}/${d.pv.max}${d.semSan ? ` · PD ${d.pd.cur}/${d.pd.max}` : ` · SAN ${d.san.cur}/${d.san.max} · PE ${d.pe.cur}/${d.pe.max}`}</div>
        <div class="mini"><i style="width:${pct(d.pv)}%"></i></div>
        <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-act="edit-wizard" data-id="${esc(ch.id)}">Editar</button><button class="btn sm" data-act="dup-char" data-id="${esc(ch.id)}">Duplicar</button><button class="btn sm" data-act="export-char" data-id="${esc(ch.id)}">Exportar</button><button class="btn sm danger" data-act="del-char" data-id="${esc(ch.id)}">Excluir</button></div></div></article>`;
    }).join('');
    return `${modeNote}<section class="hero"><div class="hero-bg" aria-hidden="true"></div><div class="hero-in"><img class="hero-logo" src="img/logo.png" alt="C.R.I.S. PRO" width="640" height="205"><h1>Agentes</h1>
      <p style="margin-top:10px">Fichas de Ordem Paranormal RPG com cálculo automático (LR v1.2 e Sobrevivendo ao Horror), rolagens na mesa e campanhas em tempo real.</p>
      <div class="row" style="margin-top:16px"><button class="btn primary" data-act="new-char">Criar personagem</button><label class="btn" tabindex="0">Importar JSON<input type="file" accept="application/json,.json" id="importFile" hidden></label><button class="btn ghost" data-act="go" data-r="roll">Rolagem livre</button></div></div></section>
      ${list.length ? `<div class="agents">${cards}</div>` : `<div class="empty">Nenhum agente registrado. Crie o primeiro ou importe uma ficha.</div>`}`;
  }
  function portrait(ch, lg) {
    const img = window.OP_ICONS.img(ch.ident.portrait);
    return `<div class="portrait ${lg ? 'lg' : ''}">${img || esc((ch.ident.name || '?').trim().charAt(0).toUpperCase() || '?')}</div>`;
  }
  App.portrait = portrait;
  App.pentagramArt = function () { const P = [[150, 50], [245, 120], [208, 235], [92, 235], [55, 120]]; return `<svg viewBox="0 0 300 300" width="100%"><g fill="none" stroke="#9b5cff" opacity=".85"><circle cx="150" cy="150" r="140" stroke-width="2"/><circle cx="150" cy="150" r="118" opacity=".4"/><polyline points="${[0, 2, 4, 1, 3, 0].map(i => P[i].join(',')).join(' ')}" stroke-width="2"/>${P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="30" fill="#111" stroke-width="2.5"/>`).join('')}</g><circle cx="150" cy="150" r="44" fill="#f1f1f1"/><text x="150" y="156" text-anchor="middle" font-family="Special Elite,monospace" font-size="16" fill="#111">ORDO</text>${['AGI', 'INT', 'VIG', 'PRE', 'FOR'].map((k, i) => `<text x="${P[i][0]}" y="${P[i][1] + 6}" text-anchor="middle" font-family="Special Elite,monospace" font-size="16" fill="#fff">${k}</text>`).join('')}</svg>`; };
  function heroArt() {
    return `<svg viewBox="0 0 420 300" width="100%" style="max-height:300px" role="img" aria-label="Pasta de arquivo com ficha e sigilo">
      <defs><linearGradient id="fo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2321"/><stop offset="1" stop-color="#151111"/></linearGradient><linearGradient id="pp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2d7c2"/><stop offset="1" stop-color="#bfb197"/></linearGradient></defs>
      <path d="M30 60h120l18 -18h220v236H30z" fill="url(#fo)" stroke="#3d3532"/>
      <g transform="rotate(-5 210 170)"><rect x="80" y="70" width="250" height="190" fill="url(#pp)" rx="2"/><rect x="80" y="70" width="250" height="190" fill="none" stroke="#8d7f68" opacity=".5"/>
      <rect x="100" y="92" width="62" height="78" fill="#2a2321"/><path d="M118 108c8-6 18-6 26 0v16c0 10-26 10-26 0z" fill="#4a3f3a"/><circle cx="131" cy="118" r="9" fill="#5a4d47"/>
      ${[0, 1, 2, 3, 4].map(i => `<rect x="178" y="${96 + i * 14}" width="${120 - i * 12}" height="4" fill="#5b5146" opacity=".6"/>`).join('')}
      ${[0, 1, 2, 3].map(i => `<rect x="100" y="${190 + i * 12}" width="${210 - i * 30}" height="4" fill="#5b5146" opacity=".5"/>`).join('')}
      <g transform="rotate(-12 260 220)" opacity=".85"><rect x="215" y="200" width="104" height="30" fill="none" stroke="#a3201c" stroke-width="3"/><text x="267" y="221" text-anchor="middle" font-family="Special Elite,monospace" font-size="15" fill="#a3201c">CONFIDENCIAL</text></g></g>
      <g transform="translate(330 70)"><circle r="40" fill="#0b0a0a" stroke="#c7372c" stroke-width="2"/><circle r="26" fill="none" stroke="#c7372c"/><path d="M0-40V40M-40 0H40M-28-28l56 56M28-28l-56 56" stroke="#c7372c" opacity=".5"/><circle r="5" fill="#c7372c"/></g>
      <rect x="30" y="270" width="358" height="8" fill="#d2a72a" opacity=".25"/></svg>`;
  }

  // ---------- ações da tela inicial ----------
  Object.assign(App.actions, {
    'go': (el) => App.go(el.dataset.r),
    'new-char': () => { const ch = R.newCharacter(Store.S.uid); App.wiz = { ch, step: 0, isNew: true }; App.go('wizard'); },
    'edit-wizard': (el, e) => { e.stopPropagation(); const ch = App.chars.get(el.dataset.id); if (!ch) return; App.wiz = { ch: JSON.parse(JSON.stringify(ch)), step: 0, isNew: false }; App.go('wizard'); },
    'open-sheet': (el) => { App.sheetTab = 'resumo'; App.go('sheet', { id: el.dataset.id }); },
    'dup-char': (el, e) => {
      e.stopPropagation(); const ch = App.chars.get(el.dataset.id); if (!ch) return;
      const copy = JSON.parse(JSON.stringify(ch)); copy.id = R.uid(); copy.ident.name = (copy.ident.name || 'Agente') + ' (cópia)'; copy.createdAt = Date.now(); copy.owner = Store.S.uid;
      App.chars.set(copy.id, copy); Store.saveSheet(copy, true); App.toast('Ficha duplicada.'); App.render();
    },
    'del-char': (el, e) => {
      e.stopPropagation(); const ch = App.chars.get(el.dataset.id); if (!ch) return;
      App.confirm(`Excluir definitivamente a ficha de ${ch.ident.name || 'agente sem nome'}? Isso não pode ser desfeito (exporte antes, se quiser guardar).`, async () => {
        App.chars.delete(ch.id); App.render(); try { await Store.deleteSheet(ch.id); App.toast('Ficha excluída.'); } catch (_) { App.toast('Falha ao excluir na nuvem.'); }
      }, 'Excluir');
    },
    'export-char': (el, e) => { if (e) e.stopPropagation(); App.exportChar(App.chars.get(el.dataset.id)); },
  });
  App.exportChar = async function (ch) {
    if (!ch) return;
    const data = JSON.stringify({ format: 'ordem-paranormal-ficha', version: 1, exportedAt: new Date().toISOString(), character: ch }, null, 2);
    const filename = (ch.ident.name || 'agente').replace(/[^\w\-À-ú ]+/g, '').trim().replace(/\s+/g, '_') + '.json';
    const ok = await App.download(filename, data, 'application/json');
    if (!ok) App.modal(`<h3>Exportar ficha</h3><p class="muted small">O download direto não está disponível aqui. Copie o JSON abaixo e salve num arquivo .json.</p><textarea id="expjson" style="min-height:280px">${esc(data)}</textarea><div class="ft"><button class="btn" data-act="copy-exp">Copiar</button><button class="btn primary" data-act="modal-close">Fechar</button></div>`);
  };
  App.actions['copy-exp'] = async () => { const t = $('#expjson'); try { await navigator.clipboard.writeText(t.value); App.toast('Copiado.'); } catch (_) { t.select(); App.toast('Selecione e copie com Ctrl+C.'); } };
  App.download = async function (filename, data, type) {
    try { const dl = window.claude && await window.claude.use('downloads'); if (dl) { await dl.save({ filename, data: new Blob([data], { type: type || 'application/octet-stream' }) }); return true; } } catch (e) { if (e && e.code === 'declined') return true; }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); return false; } catch (_) { return false; }
  };
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'importFile') return;
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try {
      const obj = JSON.parse(await f.text()); const errs = R.validateImport(obj);
      if (errs.length) return App.toast('Arquivo inválido: ' + errs.join(' '), 5000);
      const ch = R.normalize(obj.character || obj); ch.id = R.uid(); ch.owner = Store.S.uid; ch.updatedAt = Date.now();
      App.chars.set(ch.id, ch); await Store.saveSheet(ch, true); App.toast(`Ficha "${ch.ident.name || 'sem nome'}" importada.`); App.render();
    } catch (err) { App.toast('Não foi possível ler o JSON: ' + err.message, 5000); }
    e.target.value = '';
  });

  // ---------- Assistente de criação ----------
  // Etapas do assistente (chaves). "trilha" só aparece para classes que têm trilha.
  const STEP_DEF = [['ident', 'Identificação'], ['campanha', 'Campanha'], ['origem', 'Origem'], ['classe', 'Classe'], ['trilha', 'Trilha'], ['atributos', 'Atributos'], ['pericias', 'Perícias'], ['revisao', 'Revisão']];
  function wizSteps(ch) { const cls = R.getClass(ch, D, App.hb); return STEP_DEF.filter(([k]) => k !== 'trilha' || !(cls && cls.mundane)); }
  App.wizSteps = wizSteps;
  function stepDone(ch, k) {
    const cls = R.getClass(ch, D, App.hb);
    if (k === 'ident') return !!(ch.ident.name || '').trim();
    if (k === 'campanha') return true;
    if (k === 'origem') return !!ch.originId;
    if (k === 'classe') return !!ch.classId;
    if (k === 'trilha') return !!ch.trailId;
    if (k === 'atributos') { const ac = ch.attrCreation; const z = R.ATTRS.filter(a => ac[a] === 0).length; const pts = ((cls && (cls.survivor || cls.mundane)) ? 3 : 4) + (z ? 1 : 0); return R.ATTRS.reduce((t, a) => t + Math.max(0, ac[a] - 1), 0) === pts; }
    if (k === 'pericias') { const d = App.compute(ch); return d.expectedTrained == null || d.trainedCount === d.expectedTrained; }
    return false;
  }
  App.wizardView = function () {
    const w = App.wiz; if (!w) return `<div class="empty">Nada para editar.</div>`;
    const ch = w.ch; const steps = wizSteps(ch);
    if (typeof w.step === 'number') w.step = (steps[w.step] || steps[0])[0];
    if (!steps.some(x => x[0] === w.step)) w.step = 'classe';
    const idx = steps.findIndex(x => x[0] === w.step);
    const body = { ident: wIdent, campanha: wSettings, origem: wOrigin, classe: wClass, trilha: wTrail, atributos: wAttrs, pericias: wSkills, revisao: wReview }[w.step](ch);
    const prev = steps[idx - 1], next = steps[idx + 1];
    return `<div class="ph"><div><span class="label">${w.isNew ? 'NOVO RECRUTAMENTO' : 'REVISÃO DE DOSSIÊ'}</span><h1>${esc(ch.ident.name || 'Novo agente')}</h1></div>
      <div class="row"><button class="btn ghost" data-act="wiz-cancel">Cancelar</button><button class="btn primary" data-act="wiz-finish">${w.isNew ? 'Concluir e abrir ficha' : 'Salvar alterações'}</button></div></div>
      <nav class="wsteps" aria-label="Etapas da criação">${steps.map(([k, l], i) => { const blocked = (k === 'trilha' && !ch.classId); return `<button class="${k === w.step ? 'on' : ''} ${stepDone(ch, k) && k !== w.step ? 'done' : ''}" data-act="wiz-step" data-k="${k}" ${blocked ? 'disabled title="Escolha a classe primeiro"' : ''} aria-current="${k === w.step ? 'step' : 'false'}"><span class="n">${stepDone(ch, k) && k !== 'revisao' ? '✓' : i + 1}</span><span class="t">${l}</span></button>`; }).join('')}</nav>
      <section class="panel">${body}</section>
      <div class="row" style="justify-content:space-between;margin-top:14px">${prev ? `<button class="btn" data-act="wiz-step" data-k="${prev[0]}">← ${prev[1]}</button>` : '<span></span>'}
      ${next ? `<button class="btn primary" data-act="wiz-step" data-k="${next[0]}" ${next[0] === 'trilha' && !ch.classId ? 'disabled' : ''}>${next[1]} →</button>` : `<button class="btn primary" data-act="wiz-finish">${w.isNew ? 'Concluir e abrir ficha' : 'Salvar alterações'}</button>`}</div>`;
  };
  const inp = (path, label, val, type, extra) => `<label class="f">${esc(label)}<input type="${type || 'text'}" id="w_${path.replace(/\W/g, '_')}" data-wbind="${path}" value="${esc(val == null ? '' : val)}" ${extra || ''}></label>`;
  const ta = (path, label, val) => `<label class="f">${esc(label)}<textarea id="w_${path.replace(/\W/g, '_')}" data-wbind="${path}">${esc(val || '')}</textarea></label>`;
  App.inp = inp; App.ta = ta;
  // campo com unidade (só indicador visual: o valor salvo é o que foi digitado, sem a unidade)
  const unitInp = (path, label, val, unit, ph) => { const v = String(val == null ? '' : val).replace(/\s*(kg|m)\s*$/i, ''); return `<label class="f unit">${esc(label)}<span class="uwrap"><input type="text" inputmode="decimal" id="w_${path.replace(/\W/g, '_')}" data-wbind="${path}" value="${esc(v)}" placeholder="${esc(ph || '')}" autocomplete="off"><span class="u-s" aria-hidden="true">${unit}</span></span></label>`; };
  App.unitInp = unitInp;
  function wIdent(ch) {
    const i = ch.ident;
    return `<h2>Identificação</h2><div class="dossier" style="margin-top:14px"><div class="col" style="align-items:center">${portrait(ch, true)}<button class="btn sm" data-act="wiz-portrait">Escolher retrato</button></div>
      <div class="col" style="gap:12px"><div class="grid g2">${inp('ident.name', 'Nome do personagem', i.name)}${inp('ident.player', 'Nome do jogador', i.player)}</div>
      <div class="idrow">${inp('ident.age', 'Idade', i.age)}${inp('ident.gender', 'Gênero', i.gender)}${unitInp('ident.height', 'Altura', i.height, 'm', 'ex.: 1,75')}${unitInp('ident.weight', 'Peso', i.weight, 'kg', 'ex.: 70')}</div></div></div>
      <div class="grid g2">${ta('ident.history', 'História', i.history)}${ta('ident.personality', 'Personalidade', i.personality)}${ta('ident.appearance', 'Aparência', i.appearance)}${ta('ident.goals', 'Objetivos', i.goals)}${ta('ident.fears', 'Medos', i.fears)}${ta('ident.notes', 'Anotações', i.notes)}</div>`;
  }
  function wSettings(ch) {
    const s = ch.settings; const opt = s.optional || {};
    const choice = (path, cur, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, l, sub]) => `<button role="radio" aria-checked="${String(cur) === String(v)}" class="${String(cur) === String(v) ? 'on' : ''}" data-act="wiz-set" data-k="${path}" data-v="${v}"><b>${l}</b>${sub ? `<span>${sub}</span>` : ''}</button>`).join('')}</div>`;
    const card = (title, desc, html, tag) => `<article class="setcard"><div class="sc-h"><h3>${title}</h3>${tag || ''}</div><p class="small muted">${desc}</p>${html}</article>`;
    return `<h2>Configurações da campanha</h2><p class="muted small">Defina as regras da mesa antes de criar o personagem. Elas decidem que conteúdos aparecem nas próximas etapas. Na dúvida, pergunte ao mestre.</p>
      <div class="note small" style="margin:12px 0">Sistema: <b>Ordem Paranormal RPG</b> · LR <b>versão 1.2</b></div>
      <div class="setgrid">
        ${card('Sobrevivendo ao Horror', 'Libera as origens, trilhas, rituais, itens e a classe Sobrevivente do suplemento.', choice('settings.sah', s.sah !== false, [[true, 'Usar', 'conteúdo SaH liberado'], [false, 'Não usar', 'só o LR']]), '<span class="badge b-sah">SaH</span>')}
        ${card('Conteúdo homebrew', 'Mostra o conteúdo personalizado cadastrado por você ou publicado pelo administrador.', choice('settings.homebrew', s.homebrew !== false, [[true, 'Usar', 'inclui o conteúdo da mesa'], [false, 'Não usar', 'apenas conteúdo oficial']]))}
        ${card('Sistema de progressão', 'Como o personagem evolui entre missões.', choice('settings.progression', s.progression === 'patentes' ? 'patentes' : 'nex', [['nex', 'NEX padrão', 'LR'], ['patentes', 'Por patentes', 'SaH p.108']]))}
      </div>
      <div class="label" style="margin:18px 0 8px">Regras opcionais</div>
      <div class="setgrid">${D.optional.filter(o => o.book !== 'sah' || s.sah !== false).map(o => `<button class="optcard ${opt[o.id] ? 'on' : ''}" role="switch" aria-checked="${!!opt[o.id]}" data-act="wiz-set" data-k="settings.optional.${o.id}" data-v="${!opt[o.id]}">
        <span class="sw" aria-hidden="true"><i></i></span><span class="oc-b"><b>${esc(o.name)}</b> <span class="badge ${o.book === 'sah' ? 'b-sah' : 'b-of'}">${o.book === 'sah' ? 'SaH' : 'LR'} p.${o.page}</span><span class="small muted">${esc(o.desc)}</span><span class="tiny oc-st">${opt[o.id] ? 'Ativada' : 'Desativada'}</span></span></button>`).join('')}</div>`;
  }
  const INFO = () => window.OP_INFO || {};
  const skName = id => (D.skills.find(s => s.id === id) || (App.hb.skills || []).find(s => s.id === id) || { name: id }).name;
  App.skName = skName;
  // emblema da origem: iniciais dentro de um selo, cor pelo livro (verde LR, amarelo SaH, azul homebrew)
  App.originEmblem = function (o, big) {
    if (o.img) return `<span class="oemb ${big ? 'big' : ''}">${window.OP_ICONS.img(o.img)}</span>`;
    const ini = o.name.replace(/[^A-Za-zÀ-ÿ ]/g, ' ').split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || o.name[0];
    const c = o.book === 'sah' ? '#ffd23f' : o.book === 'homebrew' ? '#6fd3ff' : '#39ff8a';
    return `<span class="oemb ${big ? 'big' : ''}" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="#030805" stroke="${c}" stroke-width="2"/><circle cx="32" cy="32" r="23" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/><text x="32" y="39" text-anchor="middle" font-family="Cinzel,serif" font-size="${ini.length > 1 ? 19 : 23}" font-weight="700" fill="${c}">${esc(ini)}</text></svg></span>`;
  };
  const bookBadge = (b) => b === 'sah' ? '<span class="badge b-sah">SaH</span>' : b === 'homebrew' ? '<span class="badge b-cu">Homebrew</span>' : '<span class="badge b-of">LR</span>';
  App.bookBadge = bookBadge;
  function wOrigin(ch) {
    const list = App.list('origins', ch); const q = (App.wiz.q || '').toLowerCase(); const fb = App.wiz.ob || '';
    const shown = list.filter(o => (!q || o.name.toLowerCase().includes(q)) && (!fb || o.book === fb));
    return `<div class="ph"><h2>Origem</h2><div class="row"><input type="search" id="oq" placeholder="Buscar origem" style="width:220px" value="${esc(App.wiz.q || '')}"><button class="btn sm ghost" data-act="go-content" data-t="origins">Criar origem personalizada</button></div></div>
      <p class="muted small">A origem é o que o personagem fazia antes da Ordem. Ela dá <b>duas perícias treinadas</b> (marcadas automaticamente) e um <b>poder</b>. Toque num cartão para ver os detalhes e confirmar.</p>
      <div class="seg sm" style="margin:10px 0 14px">${[['', 'Todas'], ['base', 'LR'], ['sah', 'Sobrevivendo ao Horror'], ['homebrew', 'Homebrew']].filter(([k]) => k !== 'sah' || ch.settings.sah !== false).map(([k, l]) => `<button class="${fb === k ? 'on' : ''}" data-act="wiz-ob" data-v="${k}"><b>${l}</b></button>`).join('')}</div>
      ${ch.originId && R.getOrigin(ch, D, App.hb) ? `<div class="note acc small" style="margin-bottom:12px">Origem escolhida: <b>${esc(R.getOrigin(ch, D, App.hb).name)}</b>. Perícias treinadas aplicadas: ${(R.getOrigin(ch, D, App.hb).skills || []).map(skName).map(esc).join(' e ') || 'à escolha do mestre'}.</div>` : ''}
      <div class="ocards">${shown.map(o => `<button class="ocard ${ch.originId === o.id ? 'on' : ''} ${o.book === 'sah' ? 'sah' : ''}" data-act="wiz-origin-info" data-id="${esc(o.id)}">
        ${App.originEmblem(o)}<span class="oc-c"><span class="oc-n">${esc(o.name)}${ch.originId === o.id ? ' <span class="badge b-ed">Escolhida</span>' : ''}</span>
        <span class="small muted">${esc(INFO().ORI && INFO().ORI[o.id] || o.desc || '')}</span>
        <span class="tiny oc-sk">${(o.skills || []).map(skName).map(esc).join(' · ') || 'perícias à escolha do mestre'} · <b>${esc(o.power || '')}</b></span></span>
        <span class="oc-b">${bookBadge(o.book)}</span></button>`).join('') || '<div class="empty">Nenhuma origem encontrada.</div>'}</div>`;
  }
  function originModal(o, ch) {
    const sk = (o.skills || []);
    App.modal(`<div class="mh"><h3>${esc(o.name)} ${bookBadge(o.book)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${window.OP_ICONS.x}</button></div>
      <div class="mb"><div class="det"><div><div class="img oimg">${App.originEmblem(o, true)}</div></div>
        <div><p>${esc(INFO().ORI && INFO().ORI[o.id] || '')}</p><div class="facts"><div class="fact hl"><div class="k">Perícias treinadas</div><div class="v">${sk.map(skName).map(esc).join(' e ') || 'à escolha do mestre'}</div></div><div class="fact hl"><div class="k">Poder</div><div class="v">${esc(o.power || '—')}</div></div>${o.req ? `<div class="fact"><div class="k">Requisito</div><div class="v">${esc(o.req)}</div></div>` : ''}<div class="fact"><div class="k">Livro</div><div class="v">${o.book === 'sah' ? 'Sobrevivendo ao Horror' : o.book === 'homebrew' ? 'Conteúdo homebrew' : 'LR v1.2'}</div></div></div></div></div>
        <div class="sec"><span class="label">Poder: ${esc(o.power || '')}</span><p style="white-space:pre-wrap">${esc(o.desc || '')}</p></div>
        <div class="sec"><span class="label">Regras ao escolher</span><ul class="small"><li>As perícias ${sk.map(skName).map(esc).join(' e ') || 'da origem'} ficam treinadas automaticamente (+5).</li><li>Se a classe também der uma dessas perícias, escolha outra perícia no lugar (LR, capítulo 1).</li><li>O poder entra sozinho na aba Habilidades da ficha.</li></ul></div>
        ${o.book !== 'homebrew' && App.bookTextSection ? App.bookTextSection('origin:' + o.id, o.book === 'sah' ? 'SaH' : 'LR') : ''}
        <div class="ft"><button class="btn ghost" data-act="modal-close">Voltar</button><button class="btn primary" data-act="wiz-origin" data-id="${esc(o.id)}">${ch.originId === o.id ? 'Manter esta origem' : 'Escolher esta origem'}</button></div></div>`, null, true);
  }
  // perícias automáticas (origem e classe): marca como treinada e guarda a fonte; ao trocar, desfaz só o que foi automático
  function syncAutoSkills(ch) {
    const o = R.getOrigin(ch, D, App.hb); const cls = R.getClass(ch, D, App.hb);
    const want = { origem: new Set((o && o.skills) || []), classe: new Set((cls && cls.fixedSkills) || []) };
    for (const [id, st] of Object.entries(ch.skills || {})) {
      if (!st || !st.auto) continue;
      for (const k of Object.keys(st.auto)) if (!want[k] || !want[k].has(id)) delete st.auto[k];
      if (!Object.keys(st.auto).length) { delete st.auto; if ((st.grade || 0) === 1) st.grade = 0; }
    }
    for (const k of Object.keys(want)) for (const id of want[k]) { const st = ch.skills[id] = Object.assign({}, ch.skills[id]); st.auto = Object.assign({}, st.auto, { [k]: true }); if ((st.grade || 0) < 1) st.grade = 1; }
  }
  App.syncAutoSkills = syncAutoSkills;
  // Descrições curtas das classes (texto próprio da plataforma, não reproduz o livro).
  const CLS_DESC = {
    combatente: 'Agente de linha de frente, treinado em armas e em enfrentar ameaças de perto. Tem mais vida, mais resistência e poderes que melhoram ataques, dano e a proteção do grupo.',
    especialista: 'Agente que resolve missões com conhecimento técnico, perícia e improviso. Treina mais perícias que as outras classes e gasta PE para somar dados extras nos testes.',
    ocultista: 'Agente que estuda o Outro Lado para combatê-lo com as próprias armas: começa conjurando rituais de 1º círculo, tem a maior Sanidade e libera círculos mais altos com o NEX.',
    mundano: 'Pessoa comum que ainda não entrou para a Ordem (NEX 0%). Ideal para prólogos e para começar a campanha antes do primeiro contato com o paranormal.',
    sobrevivente: 'Pessoa comum que enfrenta o paranormal sem o apoio da Ordem (Sobrevivendo ao Horror). Evolui por estágios em vez de NEX e conta com trilhas próprias.',
  };
  const CLS_HOW = {
    combatente: 'PV altos e proficiência com armas táticas e proteções leves. Ataque Especial gasta PE para somar bônus no ataque ou no dano. Ganha um poder de combatente a cada 15% de NEX e escolhe uma trilha em NEX 10%.',
    especialista: 'Treina 7 + Intelecto perícias. Eclético permite agir como treinado em qualquer perícia e Perito gasta PE para rolar dados extras. Ganha um poder de especialista a cada 15% de NEX e escolhe uma trilha em NEX 10%.',
    ocultista: 'Conjura rituais pagando PE (DT 10 + limite de PE + Presença). Começa com rituais de 1º círculo e libera o 2º, o 3º e o 4º com o NEX. Ganha um poder de ocultista a cada 15% de NEX e escolhe uma trilha em NEX 10%.',
    mundano: 'Começa com 3 pontos de atributo, PV, PE e SAN reduzidos, armas simples e a habilidade Empenho. Não tem trilha nem progressão de NEX: ao chegar a NEX 5%, o personagem troca para Combatente, Especialista ou Ocultista.',
    sobrevivente: 'Evolui do 1º ao 5º estágio, com 3 pontos de atributo, limite de 1 PE por turno, a habilidade Empenho e trilha a partir do 2º estágio. Não é equilibrado para jogar junto com as três classes de agente.',
  };
  function clsRows(c) {
    if (c.mundane) return (c.abilities || []).map(a => ['NEX 0%', a.name]);
    if (c.survivor) { const g = {}; (c.abilities || []).forEach(a => { (g[a.nex] = g[a.nex] || []).push(a.name); }); return Object.keys(g).sort((a, b) => a - b).map(k => ['Estágio ' + k, g[k].join(', ')]); }
    const g = {}; const add = (n, t) => { (g[n] = g[n] || []).push(t); };
    (c.abilities || []).forEach(a => add(a.nex, a.name));
    const pw = ['combatente', 'especialista', 'ocultista'].includes(c.id) ? 'Poder de ' + c.id : 'Poder de classe';
    [10, 40, 65, 99].forEach(n => add(n, 'Habilidade de trilha')); [15, 30, 45, 60, 75, 90].forEach(n => add(n, pw)); [20, 50, 80, 95].forEach(n => add(n, 'Aumento de atributo')); [35, 70].forEach(n => add(n, 'Grau de treinamento')); add(50, 'Versatilidade');
    return Object.keys(g).map(Number).sort((a, b) => a - b).map(k => [k + '%', g[k].join(', ')]);
  }
  function clsCard(c, ch) {
    const on = ch.classId === c.id; const kind = c.mundane ? 'mundano' : c.survivor ? 'sobrevivente' : (['combatente', 'especialista', 'ocultista'].includes(c.id) ? c.id : 'hb');
    const step = c.mundane ? 'Sem progressão (NEX 0%)' : c.survivor ? 'A cada estágio' : 'A cada novo nível de exposição';
    const pvN = c.mundane ? '—' : c.survivor ? `+${c.pvN} PV` : `${c.pvN} PV (+Vig)`, peN = c.mundane ? '—' : c.survivor ? `+${c.peN} PE` : `${c.peN} PE (+Pre)`, sanN = c.mundane ? '—' : `${c.sanN} SAN`;
    return `<article class="clscard k-${kind} ${on ? 'on' : ''}"><h3>${esc(c.name)}${on ? ' <span class="badge b-ed">Escolhida</span>' : ''}</h3>
      <div class="clsbody" tabindex="0" aria-label="Detalhes de ${esc(c.name)}">
        <p><b>${esc(CLS_DESC[c.id] || c.desc || 'Classe personalizada.')}</b></p>
        <p class="tiny dim">${c.book === 'sah' ? 'Sobrevivendo ao Horror' : c.book === 'homebrew' ? 'Homebrew' : 'LR'}</p>
        <div class="carac"><div class="ct">Características</div>
          <div class="cr"><span>Pontos de vida iniciais</span><b>${c.pv0}+Vigor</b></div><div class="cs"><span>${step}</span><span>${pvN}</span></div>
          <div class="cr"><span>Pontos de esforço iniciais</span><b>${c.pe0}+Presença</b></div><div class="cs"><span>${step}</span><span>${peN}</span></div>
          <div class="cr"><span>Sanidade inicial</span><b>${c.san0}</b></div><div class="cs"><span>${step}</span><span>${sanN}</span></div>
          <div class="cr"><span>Perícias treinadas</span></div><div class="cs"><span>${esc(c.skillsText || '—')}</span></div>
          <div class="cr"><span>Proficiências</span></div><div class="cs"><span>${esc(c.prof || '—')}</span></div></div>
        <table class="nextab"><thead><tr><th>${c.survivor ? 'Estágio' : 'NEX'}</th><th>Habilidades</th></tr></thead><tbody>${clsRows(c).map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>
      </div>
      <button class="btn ${on ? 'outline' : 'primary'} esc" data-act="wiz-class" data-id="${esc(c.id)}">${on ? 'Escolhida' : 'Escolher'}</button></article>`;
  }
  function wClass(ch) {
    const list = App.classList(ch);
    const cls = R.getClass(ch, D, App.hb);
    const agents = list.filter(c => !c.mundane && !c.survivor), commons = list.filter(c => c.mundane || c.survivor);
    return `<h2>Classe</h2><p class="muted small">Toque em <b>Escolher</b> no cartão da classe. A rolagem do cartão mostra a descrição, as características e a progressão.</p>
      <div class="clsgroup"><div class="label">Classes de agente</div><div class="clscards">${agents.map(c => clsCard(c, ch)).join('')}</div></div>
      ${commons.length ? `<div class="clsgroup commons"><div class="label">Classes para pessoas comuns</div><p class="tiny muted" style="margin:2px 0 10px">Mundano e Sobrevivente são classes próprias, com regras e progressão independentes (não são subclasses nem origens).</p><div class="clscards">${commons.map(c => clsCard(c, ch)).join('')}</div></div>` : ''}
      ${cls ? `<section class="clshow cls-${esc(cls.mundane ? 'mundano' : cls.survivor ? 'sobrevivente' : ch.classId)}"><div class="label">Como funciona</div><h3 style="margin:4px 0 6px">${esc(cls.name)}</h3><p class="small">${esc(CLS_HOW[ch.classId] || CLS_DESC[ch.classId] || cls.desc || 'Classe personalizada.')}</p></section>` : ''}
      ${cls ? `<div class="nexauto"><span class="label">NEX inicial</span><b class="num">${cls.mundane || cls.survivor ? '0%' : '5%'}</b><span class="small muted">Definido automaticamente pela classe${cls.survivor ? ' (o Sobrevivente evolui por estágios, começando no 1º)' : ''}. Acompanhe e evolua o NEX na ficha pronta.</span></div>` : ''}`;
  }
  function trailUnlock(cls, t) { return cls && cls.survivor ? 'estágio' : 'NEX'; }
  function wTrail(ch) {
    const cls = R.getClass(ch, D, App.hb);
    if (!cls) return `<h2>Trilha</h2><div class="empty">Escolha a classe primeiro. <button class="btn sm" data-act="wiz-step" data-k="classe">Ir para Classe</button></div>`;
    const list = App.list('trails', ch).filter(t => t.cls === ch.classId);
    const unit = cls.survivor ? 'estágio' : 'NEX'; const cur = cls.survivor ? (ch.stage || 1) : ch.nex;
    const min = cls.survivor ? 2 : 10;
    return `<div class="ph"><h2>Trilha</h2>${ch.trailId ? `<button class="btn sm ghost" data-act="wiz-trail" data-id="">Ficar sem trilha por enquanto</button>` : ''}</div>
      <p class="muted small">A trilha é a especialização de <b>${esc(cls.name)}</b>. Só aparecem trilhas desta classe. As habilidades são liberadas em ${cls.survivor ? '2º, 4º estágio…' : 'NEX 10%, 40%, 65% e 99%'}; ${cur < min ? `com ${cls.survivor ? cur + 'º estágio' : 'NEX ' + cur + '%'} nenhuma habilidade da trilha está ativa ainda: você pode escolher agora e ela começa a valer quando o personagem chegar lá.` : 'as já alcançadas valem imediatamente.'}</p>
      <div class="tcards">${list.map((t, i) => `<button class="tcard tc${i % 5} ${ch.trailId === t.id ? 'on' : ''}" data-act="wiz-trail-info" data-id="${esc(t.id)}"><span class="tc-h"><b>${esc(t.name)}</b>${ch.trailId === t.id ? '<span class="badge b-ed">Escolhida</span>' : ''}${bookBadge(t.book)}</span>
        <span class="small muted">${esc((INFO().TRI || {})[t.id] || '')}</span>
        <span class="tc-ab">${(t.abilities || []).map(a => `<span class="${a.nex <= cur ? 'ok' : ''}"><i>${cls.survivor ? a.nex + 'º' : a.nex + '%'}</i>${esc(a.name)}</span>`).join('')}</span>
        ${t.special ? `<span class="tiny tc-req">Requisito: ${esc(t.special)}</span>` : ''}</button>`).join('') || '<div class="empty">Nenhuma trilha disponível para esta classe com as configurações atuais.</div>'}</div>`;
  }
  function trailModal(t, ch) {
    const cls = R.getClass(ch, D, App.hb); const cur = cls && cls.survivor ? (ch.stage || 1) : ch.nex; const lbl = (n) => cls && cls.survivor ? n + 'º estágio' : 'NEX ' + n + '%';
    App.modal(`<div class="mh"><h3>${esc(t.name)} ${bookBadge(t.book)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${window.OP_ICONS.x}</button></div>
      <div class="mb"><p>${esc((INFO().TRI || {})[t.id] || '')}</p>
        <div class="facts"><div class="fact hl"><div class="k">Classe</div><div class="v">${esc(cls ? cls.name : t.cls)}</div></div><div class="fact"><div class="k">Requisitos</div><div class="v">${esc(t.special || 'Ser da classe ' + (cls ? cls.name : t.cls))}</div></div><div class="fact"><div class="k">Livro</div><div class="v">${t.book === 'sah' ? 'Sobrevivendo ao Horror' : t.book === 'homebrew' ? 'Homebrew' : 'LR v1.2'}</div></div><div class="fact"><div class="k">Seu ${cls && cls.survivor ? 'estágio' : 'NEX'} atual</div><div class="v">${lbl(cur)}</div></div></div>
        <div class="sec"><span class="label">Progressão e habilidades</span>${(t.abilities || []).map(a => `<div class="tprog ${a.nex <= cur ? 'ok' : ''}"><span class="tp-n num">${cls && cls.survivor ? a.nex + 'º' : a.nex + '%'}</span><div><b>${esc(a.name)}</b> <span class="tiny ${a.nex <= cur ? '' : 'muted'}">${a.nex <= cur ? 'liberada' : 'liberada em ' + lbl(a.nex)}</span><div class="small">${esc(a.desc)}</div>${a.fx && Object.keys(a.fx).length ? `<div class="tiny" style="color:var(--hl)">Efeito aplicado automaticamente na ficha quando liberada.</div>` : ''}</div></div>`).join('')}</div>
        <p class="tiny dim">Habilidades não são liberadas antes do ${cls && cls.survivor ? 'estágio' : 'NEX'} indicado.</p>
        ${t.book !== 'homebrew' && App.bookTextSection ? App.bookTextSection('trail:' + t.id, t.book === 'sah' ? 'SaH' : 'LR') : ''}
        <div class="ft"><button class="btn ghost" data-act="modal-close">Voltar</button><button class="btn primary" data-act="wiz-trail" data-id="${esc(t.id)}">${ch.trailId === t.id ? 'Manter esta trilha' : 'Escolher esta trilha'}</button></div></div>`, null, true);
  }
  function wReview(ch) {
    const d = App.compute(ch); const cls = d.cls; const steps = wizSteps(ch).filter(x => x[0] !== 'revisao');
    const val = { ident: ch.ident.name || '—', campanha: [ch.settings.sah !== false ? 'SaH' : 'sem SaH', ch.settings.homebrew !== false ? 'homebrew' : 'sem homebrew', ch.settings.progression === 'patentes' ? 'patentes' : 'NEX padrão'].join(' · '), origem: d.origin ? d.origin.name : 'não escolhida', classe: cls ? `${cls.name} · NEX ${cls.mundane || cls.survivor ? 0 : ch.nex}%` : 'não escolhida', trilha: d.trail ? d.trail.name : 'sem trilha', atributos: R.ATTRS.map(a => a + ' ' + ch.attrCreation[a]).join(' · '), pericias: `${d.trainedCount}${d.expectedTrained != null ? ' de ' + d.expectedTrained : ''} treinadas` };
    const optional = { trilha: true, campanha: true };
    return `<h2>Revisão final</h2><p class="muted small">Confira cada etapa. Itens em amarelo ainda pedem atenção; você pode concluir mesmo assim e ajustar na ficha.</p>
      <div class="review">${steps.map(([k, l]) => { const ok = stepDone(ch, k); return `<div class="rv ${ok ? 'ok' : optional[k] ? 'opt' : 'pend'}"><span class="rv-i">${ok ? '✓' : '!'}</span><div><b>${l}</b><div class="small muted">${esc(val[k])}</div></div><button class="btn sm ghost" data-act="wiz-step" data-k="${k}">Editar</button></div>`; }).join('')}</div>
      ${cls ? `<div class="stats" style="margin-top:16px">${stat('PV', d.pv.max)}${d.semSan ? stat('PD', d.pd.max) : stat('PE', d.pe.max) + stat('SAN', d.san.max)}${stat('Defesa', d.defesa)}${stat('NEX', (cls.mundane || cls.survivor ? 0 : ch.nex) + '%')}${stat('Deslocamento', d.desloc + ' m')}</div>` : ''}
      ${d.warnings.length ? `<div class="note warn small" style="margin-top:12px"><ul style="margin:0;padding-left:18px">${d.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}`;
  }
  function wAttrs(ch) {
    const cls = R.getClass(ch, D, App.hb); const survivor = cls && (cls.survivor || cls.mundane);
    const d = App.compute(ch);
    const ac = ch.attrCreation; const zeros = R.ATTRS.filter(a => ac[a] === 0).length;
    const pts = (survivor ? 3 : 4) + (zeros ? 1 : 0); const used = R.ATTRS.reduce((s, a) => s + Math.max(0, ac[a] - 1), 0);
    return `<h2>Atributos</h2><p class="muted small">Todos começam em 1. Distribua ${survivor ? 3 : 4} pontos; reduzir um atributo a 0 dá 1 ponto extra. Máximo inicial: 3. ${survivor ? '' : 'Aumentos por NEX (20%, 50%, 80%, 95%) são feitos na ficha.'}</p>
      <div class="row" style="margin:12px 0"><span class="chip ${used === pts ? 'on' : ''}">Pontos usados: <b class="num">${used}</b> de <b class="num">${pts}</b></span></div>
      <div class="wattrs"><div class="penta" style="max-width:300px">${App.pentaSVG(ac)}</div>
        <div>${App.attrControls(ac, { act: 'wiz-attr', canDec: a => !(ac[a] <= 0 || (ac[a] === 1 && zeros >= 1)), canInc: a => !(ac[a] >= 3 || used >= pts) })}</div></div>
      <div class="stats" style="margin-top:16px">${stat('PV', d.pv.max)}${d.semSan ? stat('PD', d.pd.max) : stat('PE', d.pe.max) + stat('SAN', d.san.max)}${stat('Defesa', d.defesa)}${stat('Carga', d.carga.cap + ' espaços')}${stat('Perícias extras (INT)', d.A.INT)}</div>
      <label class="chk small" style="margin-top:10px"><input type="checkbox" data-act-check="attr-free" ${App.wiz.free ? 'checked' : ''}> Edição livre (homebrew / regra da mesa): permite valores fora da regra</label>
      ${App.wiz.free ? `<div class="grid g5">${R.ATTRS.map(a => inp('attrs.' + a, a + ' atual', ch.attrs[a], 'number', 'min="0" max="9" data-num="1"')).join('')}</div>` : ''}`;
  }
  const stat = (k, v) => `<div class="stat"><div class="label">${esc(k)}</div><div class="n">${esc(v)}</div></div>`;
  App.stat = stat;
  function wSkills(ch) {
    syncAutoSkills(ch);
    const d = App.compute(ch); const o = d.origin; const cls = d.cls;
    const fromOrigin = new Set((o && o.skills) || []); const fixed = new Set((cls && cls.fixedSkills) || []);
    const dup = [...fromOrigin].filter(x => fixed.has(x));
    const free = d.expectedTrained != null ? d.expectedTrained - d.trainedCount : null;
    return `<h2>Perícias</h2><p class="muted small">Toque no nome de uma perícia para ver para que ela serve. As perícias da origem e as fixas da classe já vêm treinadas e não precisam ser marcadas.</p>
      <div class="skbudget"><div><span class="label">Origem</span><b>${fromOrigin.size ? [...fromOrigin].map(skName).map(esc).join(', ') : '—'}</b></div><div><span class="label">Classe</span><b>${esc(cls ? cls.skillsText || '—' : 'escolha a classe')}</b></div>
        <div class="${free != null && free > 0 ? 'hl' : ''}"><span class="label">Para escolher</span><b class="num">${free == null ? '—' : Math.max(0, free)}</b><span class="tiny muted">${d.trainedCount}${d.expectedTrained != null ? ' de ' + d.expectedTrained : ''} treinadas</span></div></div>
      ${dup.length ? `<div class="note warn small">${dup.map(skName).map(esc).join(', ')} vem da origem e da classe: escolha outra perícia no lugar (o total previsto já considera isso).</div>` : ''}
      ${free != null && free < 0 ? `<div class="note warn small">Há ${-free} perícia(s) treinada(s) acima do previsto.</div>` : ''}
      ${App.skillTable(ch, d, { wizard: true, fromOrigin, fixed })}`;
  }
  Object.assign(App.actions, {
    'wiz-step': (el) => { const k = el.dataset.k || (wizSteps(App.wiz.ch)[Number(el.dataset.i)] || [])[0]; if (!k || el.disabled) return; App.wiz.step = k; App.render(); window.scrollTo({ top: 0 }); },
    'wiz-set': (el) => { let v = el.dataset.v; v = v === 'true' ? true : v === 'false' ? false : v; App.setPath(App.wiz.ch, el.dataset.k, v); App.render(); },
    'wiz-ob': (el) => { App.wiz.ob = el.dataset.v; App.render(); },
    'wiz-origin-info': (el) => { const o = App.list('origins', App.wiz.ch).find(x => x.id === el.dataset.id); if (o) originModal(o, App.wiz.ch); },
    'wiz-trail-info': (el) => { const t = App.list('trails', App.wiz.ch).find(x => x.id === el.dataset.id); if (t) trailModal(t, App.wiz.ch); },
    'wiz-trail': (el) => { App.wiz.ch.trailId = el.dataset.id || ''; App.closeModal(); App.render(); App.toast(el.dataset.id ? 'Trilha escolhida.' : 'Sem trilha por enquanto.'); },
    'wiz-cancel': () => { App.wiz = null; App.go('home'); },
    'wiz-origin': (el) => { const ch = App.wiz.ch; ch.originId = el.dataset.id; syncAutoSkills(ch); App.closeModal(); App.render(); const o = R.getOrigin(ch, D, App.hb); App.toast(`Origem ${o ? o.name : ''} escolhida: perícias da origem marcadas como treinadas.`); },
    'wiz-class': (el) => {
      const ch = App.wiz.ch; ch.classId = el.dataset.id; const cls = R.getClass(ch, D, App.hb);
      if (ch.trailId) { const t = R.getTrail(ch, D, App.hb); if (!t || t.cls !== ch.classId) ch.trailId = ''; }
      // NEX inicial automático: agentes 5%, Mundano e Sobrevivente 0% (o Sobrevivente começa no 1º estágio)
      if (cls && cls.mundane) { ch.nex = 0; ch.trailId = ''; } else if (cls && cls.survivor) { ch.nex = 0; ch.stage = App.wiz.isNew ? 1 : (ch.stage || 1); } else if (App.wiz.isNew || !ch.nex) ch.nex = 5;
      syncAutoSkills(ch);
      App.render();
    },
    'wiz-attr': (el) => { const ch = App.wiz.ch; const a = el.dataset.a; const v = Math.max(0, Math.min(3, ch.attrCreation[a] + Number(el.dataset.d))); const diff = v - ch.attrCreation[a]; ch.attrCreation[a] = v; ch.attrs[a] = Math.max(0, ch.attrs[a] + diff); App.render(); },
    'wiz-origin-skills': () => { const ch = App.wiz.ch; const o = R.getOrigin(ch, D, App.hb); for (const s of (o && o.skills) || []) ch.skills[s] = Object.assign({}, ch.skills[s], { grade: Math.max(1, (ch.skills[s] || {}).grade || 0) }); App.render(); },
    'wiz-portrait': () => App.pickImage('Retrato do personagem', ref => { App.wiz.ch.ident.portrait = ref; App.render(); }),
    'apoio-open': () => App.openApoioDrawer && App.openApoioDrawer(),
    'go-content': (el) => { App.contentType = el.dataset.t; App.go('content'); },
    'wiz-finish': async () => {
      const w = App.wiz; const ch = w.ch;
      if (!ch.ident.name.trim()) { w.step = 'ident'; App.render(); return App.toast('Dê um nome ao personagem.'); }
      if (!ch.classId) { w.step = 'classe'; App.render(); return App.toast('Escolha uma classe.'); }
      syncAutoSkills(ch);
      // habilidades de origem entram automaticamente na aba de habilidades
      const o = R.getOrigin(ch, D, App.hb);
      ch.powers = ch.powers.filter(p => p.source !== 'origem');
      if (o) ch.powers.unshift({ uid: R.uid(), source: 'origem', custom: { name: o.power, desc: o.desc, req: o.req || '' }, auto: true });
      const d = App.compute(ch);
      if (w.isNew) { ch.cur = { pv: d.pv.max, pe: d.pe.max, san: d.san.max, pd: d.pd.max }; }
      ch.owner = Store.S.uid;
      App.chars.set(ch.id, ch);
      try { await Store.saveSheet(ch, true); } catch (_) {}
      App.wiz = null; App.sheetTab = 'resumo'; App.go('sheet', { id: ch.id }); App.toast('Dossiê salvo.');
    },
  });
  // vínculo de campos do assistente
  function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; }
  function getPath(obj, path) { return path.split('.').reduce((o, k) => o == null ? undefined : o[k], obj); }
  App.setPath = setPath; App.getPath = getPath;
  function readVal(el) { if (el.type === 'checkbox') return el.checked; if (el.dataset.num || el.type === 'number') { const n = Number(el.value); return Number.isFinite(n) ? n : 0; } return el.value; }
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.wbind && App.wiz && (el.tagName === 'TEXTAREA' || el.type === 'text')) { setPath(App.wiz.ch, el.dataset.wbind, readVal(el)); if (el.dataset.wbind === 'ident.name') { const h = document.querySelector('main h1'); if (h) h.textContent = el.value || 'Novo agente'; } }
    if (el.id === 'oq' && App.wiz) { App.wiz.q = el.value; clearTimeout(App._oqT); App._oqT = setTimeout(() => App.render(), 250); }
    if (App.onInput) App.onInput(e);
  });
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.wbind && App.wiz) {
      let v = readVal(el);
      if (el.dataset.wbind === 'nex') v = Number(v);
      setPath(App.wiz.ch, el.dataset.wbind, v);
      if (el.tagName !== 'TEXTAREA' && el.type !== 'text') App.render();
    }
    if (el.dataset.actCheck === 'attr-free') { App.wiz.free = el.checked; App.render(); }
    if (el.id === 'portraitFile' && el.files && el.files[0]) {
      try { const url = await App.resizeImage(el.files[0], 220, 280); const ch = App.wiz ? App.wiz.ch : App.chars.get(App.params.id); ch.ident.portrait = url; if (!App.wiz) Store.saveSheet(ch); App.render(); }
      catch (_) { App.toast('Imagem inválida.'); }
    }
    if (App.onChange) App.onChange(e);
  });
  App.resizeImage = function (file, w, h) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const s = Math.max(w / img.width, h / img.height); const dw = img.width * s, dh = img.height * s; x.fillStyle = '#111'; x.fillRect(0, 0, w, h); x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82)); };
      img.onerror = rej; img.src = url;
    });
  };

  // ---------- delegação de cliques ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = App.actions[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'A') e.preventDefault();
    // rolagens: um toque = uma rolagem (ignora clique repetido do mesmo botão em menos de 350 ms, ex.: toque duplo/clique fantasma)
    if (/^(roll-(?!skill)|attack$|cattack|damage|cdamage|throw|tray-die|tray-expr|tray-op|fr-roll|ritual-dmg|my-init|npc-init|use-power|cast$)/.test(el.dataset.act)) {
      const now = Date.now(); if (App._lastRoll && App._lastRoll.el === el && now - App._lastRoll.t < 350) return; App._lastRoll = { el, t: now };
    }
    try { fn(el, e); } catch (err) { console.error(err); App.toast('Erro: ' + err.message); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if ($('#ov')) App.closeModal(); else if ($('#drawer')) $('#drawer').remove(); else if (App.trayOpen) { App.trayOpen = false; renderTray(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('article[data-act],[role=button][data-act],.node[data-act]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });

  // ---------- inicialização ----------
  App.boot = async function () {
    App.render();
    Store.on((type, p) => {
      if (type === 'dirty') { App.saveState = 'dirty'; header(); }
      if (type === 'saved') { App.saveState = 'idle'; header(); }
      if (type === 'error') { App.saveState = 'error'; const e = p && p.error; App.lastError = (e && (e.code || e.message)) || 'erro'; header();
        if (e && e.code === 'quota_exceeded') App.toast('O banco de dados atingiu o limite de capacidade. Exclua fichas ou registros antigos.', 6000);
        else if (e && e.code === 'invalid_argument') App.toast('Sem permissão para gravar aqui (é preciso acesso de Colaborador ou ser o dono).', 5000); }
      if (type === 'slow') { App.lastError = 'Servidor demorando a responder; os dados podem estar desatualizados.'; header(); }
    });
    await Store.init();
    App.unsub.sheets = Store.watchMySheets(rows => {
      let changed = false;
      for (const r of rows) {
        const incoming = r.data && r.data.data; if (!incoming) continue;
        const cur = App.chars.get(r.id);
        if (!cur || (incoming.updatedAt || 0) > (cur.updatedAt || 0)) { App.chars.set(r.id, R.normalize(incoming)); changed = true; }
      }
      const ids = new Set(rows.map(r => r.id)); for (const k of [...App.chars.keys()]) if (!ids.has(k) && App.chars.get(k).owner === Store.S.uid && !App._pendingNew) { App.chars.delete(k); changed = true; }
      if (changed && App.route !== 'wizard' && !(document.activeElement && document.activeElement.matches('textarea,input[type=text],input[type=search]'))) setTimeout(() => App.render(), 0);
    });
    App.unsub.hbm = Store.watchMyHomebrew(rows => { App.hbRaw.mine = rows; App.rebuildHB(); });
    App.unsub.hbg = Store.watchGlobalContent(rows => { App.hbRaw.global = rows; App.rebuildHB(); if (App.route === 'content') App.render(); });
    App.unsub.cgm = Store.watchMyCampaignsGM(rows => { App.camps.gm = rows; if (['camps', 'camp'].includes(App.route)) App.render(); });
    App.unsub.joins = Store.watchMyJoins(rows => { App.camps.joins = rows; if (['camps', 'camp'].includes(App.route)) App.render(); });
    if (App.startRequests) App.startRequests();
    const h = (location.hash || '').slice(1);
    if (ROUTES[h]) App.route = h;
    App.render();
  };
})();
