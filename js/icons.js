/* Ícones, biblioteca de imagens e envio de imagens (armazenamento online via capacidade "assets"). */
(function () {
  'use strict';
  const I = window.OP_ICONS = {
    d20: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l9 5.2v9.6L12 22l-9-5.2V7.2z"/><path d="M12 2v6M3 7.2l9 .8 9-.8M12 8l-5.5 9h11z M6.5 17L3 16.8M17.5 17l3.5-.2M12 22v-5"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 9h10M7 13h6M8 18l-2 3"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4h6a3 3 0 013 3v13a2 2 0 00-2-2H4zM20 4h-6a3 3 0 00-3 3v13a2 2 0 012-2h7z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 12l3.5 3.5L17 9"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>',
    die: { 4: '<path d="M12 3l9 16H3z"/>', 6: '<rect x="4" y="4" width="16" height="16" rx="2"/>', 8: '<path d="M12 2l8 10-8 10-8-10z"/><path d="M4 12h16"/>', 10: '<path d="M12 2l9 8-9 12-9-12z"/><path d="M3 10l9 3 9-3M12 13v9"/>', 12: '<path d="M12 2l8.5 6.2-3.2 10H6.7L3.5 8.2z"/>', 20: '<path d="M12 2l9 5.2v9.6L12 22l-9-5.2V7.2z"/><path d="M12 8l-5.5 9h11z"/>', 100: '<circle cx="9" cy="12" r="6"/><circle cx="16" cy="12" r="6"/>' },
  };
  I.dieSVG = (s) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${I.die[s] || I.die[20]}</svg>`;
  // Biblioteca de imagens: sigilos dos elementos e símbolos de itens (desenhos próprios)
  const sig = (stroke, inner) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#07110b"/><g fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
  I.library = [
    { id: 'lib:sangue', name: 'Sangue', url: 'img/el/sangue.jpg' },
    { id: 'lib:morte', name: 'Morte', url: 'img/el/morte.jpg' },
    { id: 'lib:conhecimento', name: 'Conhecimento', url: 'img/el/conhecimento.jpg' },
    { id: 'lib:energia', name: 'Energia', url: 'img/el/energia.jpg' },
    { id: 'lib:medo', name: 'Medo', url: 'img/el/medo.jpg' },
    { id: 'lib:arma', name: 'Arma', svg: sig('#8dffbf', '<path d="M22 70l30-30M52 40l18-18 8 8-18 18M40 52l8 8M26 76l-6 6"/>') },
    { id: 'lib:fogo', name: 'Arma de fogo', svg: sig('#8dffbf', '<path d="M18 40h56v10H44l-6 22H26l4-22H18z"/><path d="M74 42h8"/>') },
    { id: 'lib:protecao', name: 'Proteção', svg: sig('#8dffbf', '<path d="M50 16l28 10v20c0 20-12 32-28 38-16-6-28-18-28-38V26z"/>') },
    { id: 'lib:municao', name: 'Munição', svg: sig('#8dffbf', '<path d="M30 30h10v44H30zM45 30h10v44H45zM60 30h10v44H60zM30 30l5-12 5 12M45 30l5-12 5 12M60 30l5-12 5 12"/>') },
    { id: 'lib:granada', name: 'Granada', svg: sig('#8dffbf', '<ellipse cx="50" cy="58" rx="20" ry="24"/><path d="M42 34h16v-8H42zM58 28l12-8M38 52h24M38 64h24"/>') },
    { id: 'lib:item', name: 'Equipamento', svg: sig('#8dffbf', '<rect x="24" y="30" width="52" height="44" rx="4"/><path d="M38 30v-8h24v8M24 46h52"/>') },
    { id: 'lib:paranormal', name: 'Item paranormal', svg: sig('#b06bff', '<path d="M50 14l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z"/>') },
    { id: 'lib:amaldicoado', name: 'Item amaldiçoado', svg: sig('#e23b3b', '<circle cx="50" cy="44" r="22"/><path d="M40 42h4M56 42h4M42 56c6 4 10 4 16 0M38 66l-6 16M62 66l6 16M50 66v18"/>') },
    { id: 'lib:livro', name: 'Livro', svg: sig('#e8c547', '<path d="M22 24h22a8 8 0 018 8v46a6 6 0 00-6-6H22zM78 24H56a8 8 0 00-8 8v46a6 6 0 016-6h24z"/>') },
  ];
  const libById = Object.fromEntries(I.library.map(x => [x.id, x]));
  const svgURL = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  // Referência de imagem salva na ficha: "lib:..." | "/_blob/<id>" | "data:image/..."
  I.src = function (ref) {
    if (!ref) return '';
    if (typeof ref === 'object') ref = ref.url || (ref.id ? '/_blob/' + ref.id : '');
    if (libById[ref]) return libById[ref].url || svgURL(libById[ref].svg);
    if (/^img\/[\w\/.\-]+$/.test(ref)) return ref;
    if (/^\/_blob\/[\w.\-]+$/.test(ref) || /^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/.test(ref)) return ref;
    return '';
  };
  I.img = function (ref, cls, alt) { const s = I.src(ref); return s ? `<img class="${cls || ''}" src="${s.replace(/"/g, '%22')}" alt="${(alt || '').replace(/"/g, '')}">` : ''; };
  // símbolo oficial de cada elemento (arquivos enviados pelo usuário, sem alteração)
  I.EL = { sangue: 'img/el/sangue.jpg', morte: 'img/el/morte.jpg', conhecimento: 'img/el/conhecimento.jpg', energia: 'img/el/energia.jpg', medo: 'img/el/medo.jpg' };
  I.el = (el, cls) => I.EL[el] ? `<img class="elic ${cls || ''}" src="${I.EL[el]}" alt="">` : '';
  I.defaultFor = function (kind, el) {
    if (el && libById['lib:' + el]) return 'lib:' + el;
    return { arma: 'lib:arma', fogo: 'lib:fogo', protecao: 'lib:protecao', municao: 'lib:municao', granada: 'lib:granada', paranormal: 'lib:paranormal', amaldicoado: 'lib:amaldicoado', ritual: 'lib:livro' }[kind] || 'lib:item';
  };
  // Envio: reduz a imagem e guarda no armazenamento online (assets). Sem acesso, cai para imagem embutida pequena.
  I.upload = async function (file, maxSide) {
    maxSide = maxSide || 640;
    const blob = await new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const s = Math.min(1, maxSide / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? res({ b, c }) : rej(new Error('falha ao converter')), 'image/jpeg', 0.85); };
      img.onerror = () => rej(new Error('Imagem inválida')); img.src = url;
    });
    try {
      const assets = (window.OP_STORE && window.OP_STORE.assets) ? await window.OP_STORE.assets() : (window.claude && await window.claude.use('assets'));
      if (assets) { const r = await assets.upload(blob.b); if (r && r.id) return { ref: r.inline ? r.url : '/_blob/' + r.id, online: true }; }
    } catch (e) { console.warn('assets', e); }
    // fallback: miniatura embutida
    const c = document.createElement('canvas'); const s = Math.min(1, 220 / Math.max(blob.c.width, blob.c.height)); c.width = Math.round(blob.c.width * s); c.height = Math.round(blob.c.height * s); c.getContext('2d').drawImage(blob.c, 0, 0, c.width, c.height);
    return { ref: c.toDataURL('image/jpeg', 0.8), online: false };
  };
})();
