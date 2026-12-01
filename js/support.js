/* Material de Apoio: compêndio com capítulos, navegação lateral e busca. Também abre como gaveta sobre qualquer tela. */
(function () {
  'use strict';
  const App = window.App, esc = App.esc, IC = window.OP_ICONS, C = window.OP_COMPENDIO;
  const st = App.apoio = { ch: 'basicas', tp: 'atributos', q: '' };
  const plain = (s) => String(s).replace(/<[^>]+>/g, '');
  function hl(html, q) { if (!q) return html; const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); return html.replace(/>([^<]+)</g, (m, t) => '>' + t.replace(re, '<mark>$1</mark>') + '<'); }
  function block(b) {
    const [k, v] = b;
    if (k === 'p') return `<p>${v}</p>`;
    if (k === 'opt') return `<div class="opt">${v}</div>`;
    if (k === 'ul') return `<ul>${v.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (k === 'table') return `<div class="scroll"><table><thead><tr>${v[0].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${v.slice(1).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return '';
  }
  function elementsDiagram() {
    // ciclo: Sangue → Conhecimento → Energia → Morte → Sangue ("é efetivo contra"); Medo neutro no centro
    const N = [['sangue', 'Sangue', 150, 40, '#e23b3b'], ['conhecimento', 'Conhecimento', 262, 150, '#e8c547'], ['energia', 'Energia', 150, 262, '#b06bff'], ['morte', 'Morte', 38, 150, '#cfcfcf']];
    const arrows = N.map((a, i) => { const b = N[(i + 1) % 4]; const dx = b[2] - a[2], dy = b[3] - a[3], L = Math.hypot(dx, dy); const ux = dx / L, uy = dy / L; return `<line x1="${a[2] + ux * 40}" y1="${a[3] + uy * 40}" x2="${b[2] - ux * 46}" y2="${b[3] - uy * 46}" stroke="#39ff8a" stroke-width="3" marker-end="url(#ah)"/>`; }).join('');
    return `<figure style="margin:14px 0"><svg viewBox="-12 -2 324 324" width="100%" style="max-width:400px;display:block;margin:0 auto" role="img" aria-label="Sangue é efetivo contra Conhecimento, que é efetivo contra Energia, que é efetivo contra Morte, que é efetivo contra Sangue. Medo é neutro.">
      <defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#39ff8a"/></marker></defs>${arrows}
      <defs>${N.concat([['medo', 'Medo', 150, 150]]).map(n => `<clipPath id="clip-${n[0]}"><circle cx="${n[2]}" cy="${n[3]}" r="${n[0] === 'medo' ? 26 : 33}"/></clipPath>`).join('')}</defs>
      ${N.map(n => `<g><image href="img/el/${n[0]}.jpg" x="${n[2] - 33}" y="${n[3] - 33}" width="66" height="66" clip-path="url(#clip-${n[0]})"/><circle cx="${n[2]}" cy="${n[3]}" r="35" fill="none" stroke="${n[4]}" stroke-width="3"/><text x="${n[2]}" y="${n[3] + 50}" text-anchor="middle" font-family="Roboto,sans-serif" font-size="11" font-weight="700" fill="${n[4]}">${n[1]}</text></g>`).join('')}
      <image href="img/el/medo.jpg" x="124" y="124" width="52" height="52" clip-path="url(#clip-medo)"/><circle cx="150" cy="150" r="28" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/><text x="150" y="193" text-anchor="middle" font-family="Roboto,sans-serif" font-size="10" font-weight="700" fill="#fff">Medo (neutro)</text></svg>
      <figcaption class="tiny muted" style="text-align:center">A seta aponta para o elemento contra o qual cada um é efetivo (LR p.118).</figcaption></figure>`;
  }
  function pageHTML(chId, tpId, q) {
    const ch = C.find(c => c.id === chId) || C[0]; const tp = ch.topics.find(t => t.id === tpId) || ch.topics[0];
    return `<div class="page"><span class="label">Capítulo ${ch.n} — ${esc(ch.title)}</span><h2>${esc(tp.title)}</h2><div class="src">Fonte: ${esc(tp.src)}</div>
      ${tp.diagram ? elementsDiagram() : ''}${hl(tp.body.map(block).join(''), q)}
      <p class="tiny dim" style="margin-top:18px">Resumo para consulta durante a sessão; o texto completo e os exemplos estão nos livros.</p></div>`;
  }
  function results(q) {
    const out = []; const ql = q.toLowerCase();
    for (const ch of C) for (const tp of ch.topics) { const text = plain(tp.title + ' ' + tp.body.map(b => Array.isArray(b[1]) ? b[1].flat().join(' ') : b[1]).join(' ')); const i = text.toLowerCase().indexOf(ql); if (i >= 0) out.push({ ch, tp, snip: text.slice(Math.max(0, i - 50), i + 90) }); }
    return out;
  }
  function tocHTML() {
    return `<input type="search" id="apoioQ" placeholder="Buscar no material" value="${esc(st.q)}" style="margin-bottom:8px">
      ${C.map(ch => `<div class="ch">${ch.n}. ${esc(ch.title)}</div>${ch.topics.map(tp => `<button class="${st.ch === ch.id && st.tp === tp.id ? 'on' : ''}" data-act="apoio-go" data-c="${ch.id}" data-t="${tp.id}">${esc(tp.title)}</button>`).join('')}`).join('')}`;
  }
  function bodyHTML() {
    if (st.q.trim().length >= 2) { const r = results(st.q.trim()); return `<div class="page"><h2>Busca: “${esc(st.q)}”</h2><p class="muted small">${r.length} tópico(s)</p>${r.map(x => `<div class="acc"><div class="hd" data-act="apoio-go" data-c="${x.ch.id}" data-t="${x.tp.id}"><div><div class="tt">${esc(x.tp.title)} <span class="tiny dim">cap. ${x.ch.n}</span></div><div class="meta">…${hl('>' + esc(x.snip) + '<', st.q.trim()).slice(1, -1)}…</div></div></div></div>`).join('') || '<div class="empty">Nada encontrado.</div>'}</div>`; }
    return pageHTML(st.ch, st.tp, '');
  }
  App.apoioView = function () { return `<div class="book"><nav class="toc" aria-label="Capítulos">${tocHTML()}</nav><article>${bodyHTML()}</article></div>`; };
  App.openApoioDrawer = function () {
    let dr = document.getElementById('drawer');
    if (!dr) { dr = document.createElement('aside'); dr.id = 'drawer'; dr.className = 'drawer'; document.body.appendChild(dr); }
    dr.innerHTML = `<div class="dh">${IC.book}<b>Material de Apoio</b><span style="margin-left:auto"></span><button class="btn sm ghost" data-act="go" data-r="apoio">Abrir em tela cheia</button><button class="ibtn" data-act="apoio-close" aria-label="Fechar">${IC.x}</button></div><div class="db"><details ${st.q ? '' : 'open'}><summary class="small muted" style="cursor:pointer;margin-bottom:6px">Capítulos e busca</summary><div class="toc" style="position:static;max-height:none;margin-bottom:12px">${tocHTML()}</div></details>${bodyHTML()}</div>`;
  };
  function refresh() { if (App.route === 'apoio') App.render(); if (document.getElementById('drawer')) App.openApoioDrawer(); }
  Object.assign(App.actions, {
    'apoio-go': (el) => { st.ch = el.dataset.c; st.tp = el.dataset.t; st.q = ''; refresh(); const p = document.querySelector('#drawer .db'); if (p) p.scrollTop = 0; },
    'apoio-close': () => { const d = document.getElementById('drawer'); if (d) d.remove(); },
  });
  document.addEventListener('input', e => { if (e.target.id === 'apoioQ') { st.q = e.target.value; clearTimeout(st.t); st.t = setTimeout(() => { const pos = e.target.selectionStart; refresh(); const n = document.querySelectorAll('#apoioQ'); n.forEach(x => { x.focus(); try { x.setSelectionRange(pos, pos); } catch (_) {} }); }, 250); } });
})();
