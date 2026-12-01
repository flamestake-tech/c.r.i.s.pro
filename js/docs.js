/* Aba "Documentos" da ficha.
   - Compartilhados com o mestre: guardados na própria ficha (ch.docs) → aparecem no Escudo do Mestre.
   - Privados: guardados na área privada do jogador (data/users/{uid}/docs_{ficha}), que só o dono lê.
   - Arquivos (PDF e imagens) vão para o armazenamento online (assets) e a ficha guarda só a referência. */
(function () {
  'use strict';
  const App = window.App, R = App.R, esc = App.esc, IC = window.OP_ICONS, Store = window.OP_STORE;
  const MAX = 20 * 1024 * 1024; const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp,image/gif';
  const priv = App.privDocs = App.privDocs || { cid: null, items: [], sub: null, loaded: false };
  const privPath = (cid) => `data/users/${Store.S.uid}/docs_${cid}`;
  function watchPrivate(ch) {
    if (priv.cid === ch.id) return;
    if (priv.sub) { try { priv.sub(); } catch (_) { } }
    priv.cid = ch.id; priv.items = []; priv.loaded = false;
    priv.sub = Store.watchDoc(privPath(ch.id), s => { priv.items = (s.exists && s.data.items) || []; priv.loaded = true; setTimeout(() => { if (App.route === 'sheet' && App.sheetTab === 'documentos' && !document.querySelector('#ov')) App.render(); }, 0); });
  }
  const savePrivate = (cid) => Store.setDoc(privPath(cid), { items: priv.items, updatedAt: Date.now() });
  const fmtSize = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const fmtDate = (ts) => { try { return new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };
  const isImg = (doc) => /^image\//.test(doc.mime || '');
  const safeSrc = (u) => (/^\/_blob\/[\w-]+$/.test(u || '') || /^data:(image\/(png|jpeg|webp|gif)|application\/pdf);base64,/.test(u || '')) ? u : '';

  App.docsTab = function (ch, d, ro) {
    const shared = ch.docs || [];
    if (!ro) watchPrivate(ch);
    const mine = !ro ? priv.items : [];
    const row = (doc, isPriv) => { const src = safeSrc(doc.url);
      return `<div class="docrow"><button class="doc-ic" data-act="doc-view" data-u="${doc.uid}" data-p="${isPriv ? 1 : 0}" aria-label="Abrir ${esc(doc.name)}">${isImg(doc) && src ? `<img src="${src.replace(/"/g, '%22')}" alt="">` : `<span class="doc-ext">${isImg(doc) ? 'IMG' : 'PDF'}</span>`}</button>
        <div class="doc-b"><button class="doc-n" data-act="doc-view" data-u="${doc.uid}" data-p="${isPriv ? 1 : 0}">${esc(doc.name)}</button>${doc.desc ? `<div class="doc-d">${esc(doc.desc)}</div>` : ''}
          <div class="doc-m"><span>${fmtDate(doc.ts)}</span><span>${fmtSize(doc.size || 0)}</span><span class="tag-s ${isPriv ? '' : 'hl'}">${isPriv ? 'Privado' : 'Compartilhado com o mestre'}</span>${doc.notes ? '<span>com anotações</span>' : ''}</div></div>
        <span class="row doc-a"><button class="btn sm ghost" data-act="doc-dl" data-u="${doc.uid}" data-p="${isPriv ? 1 : 0}">Baixar</button>${!ro ? `<button class="ibtn sm" data-act="doc-edit" data-u="${doc.uid}" data-p="${isPriv ? 1 : 0}" title="Editar" aria-label="Editar ${esc(doc.name)}">${IC.pencil}</button><button class="ibtn sm" data-act="doc-del" data-u="${doc.uid}" data-p="${isPriv ? 1 : 0}" title="Excluir" aria-label="Excluir ${esc(doc.name)}">${IC.x}</button>` : ''}</span></div>`; };
    const list = shared.map(x => [x, false]).concat(mine.map(x => [x, true])).sort((a, b) => (b[0].ts || 0) - (a[0].ts || 0));
    return `<div class="filt">${!ro ? `<button class="btn sm primary" data-act="doc-new">Enviar documento</button><span class="tiny muted">PDF ou imagem (PNG, JPG, WEBP, GIF), até 20 MB.</span>` : `<span class="small muted">Documentos que o jogador compartilhou com o mestre.</span>`}</div>
      ${(() => { const sh = !ro && App.sharedDocsHTML ? App.sharedDocsHTML(ch) : ''; return sh ? sh + '<div class="sec"><span class="label">Seus documentos</span></div>' : ''; })()}
      <div class="doclist">${list.map(([doc, p]) => row(doc, p)).join('') || `<div class="empty">${ro ? 'Nenhum documento compartilhado.' : 'Nenhum documento ainda. Envie históricos, cartas, fotos, relatórios ou arquivos entregues pelo mestre.'}</div>`}</div>
      ${!ro && !priv.loaded ? '<p class="tiny dim">Carregando documentos privados…</p>' : ''}`;
  };

  function find(ch, uid, isPriv) { return (isPriv ? priv.items : (ch.docs || [])).find(x => x.uid === uid); }
  async function uploadFile(file) {
    if (file.size > MAX) throw new Error('Arquivo acima de 20 MB.');
    if (!/^(application\/pdf|image\/(png|jpeg|webp|gif))$/.test(file.type)) throw new Error('Formato não aceito: use PDF ou imagem.');
    let assets = null; try { assets = App.getAssets ? await App.getAssets() : (window.claude && await window.claude.use('assets')); } catch (_) { }
    const fbx = Store.S.backend === 'firebase'; // no Firebase sem Storage, os documentos ficam dentro da ficha (limite do Firestore: 1 MB por documento)
    if (fbx && !/^image\//.test(file.type) && file.size > 300 * 1024) throw new Error('No Firebase sem Storage, documentos da ficha têm limite de 300 KB (imagens são reduzidas automaticamente).');
    if (assets && !(fbx && /^image\//.test(file.type))) { const r = await (Store.S.backend === 'supabase' ? assets.upload(file, { private: true }) : assets.upload(file)); if (r && r.id) return { url: r.inline ? r.url : '/_blob/' + r.id, assetId: r.inline ? '' : r.id, mime: r.contentType || file.type, size: r.sizeBytes || file.size, online: true }; }
    // sem armazenamento online: imagens viram miniatura embutida; PDFs pequenos (até 150 KB) ficam embutidos
    if (/^image\//.test(file.type)) { const r = await IC.upload(file, 1200); return { url: r.ref, mime: r.ref.startsWith('data:') ? 'image/jpeg' : file.type, size: file.size, online: !!r.online }; }
    if (file.size <= 150 * 1024) { const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); }); return { url, mime: file.type, size: file.size, online: false }; }
    throw new Error('Armazenamento online indisponível para este acesso (precisa de permissão de Colaborador).');
  }
  function form(ch, doc, isPriv) {
    const isNew = !doc; doc = doc || { name: '', desc: '', notes: '' };
    App.modal(`<div class="mh"><h3>${isNew ? 'Enviar documento' : 'Editar documento'}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb"><div class="col" style="gap:12px">
        ${isNew ? `<label class="f">Arquivo (PDF ou imagem, até 20 MB)<input type="file" id="dfFile" accept="${ACCEPT}"></label>` : ''}
        <label class="f">Nome<input type="text" id="dfName" value="${esc(doc.name)}" placeholder="Ex.: Carta encontrada no porão"></label>
        <label class="f">Descrição<input type="text" id="dfDesc" value="${esc(doc.desc || '')}" placeholder="Opcional"></label>
        <label class="f">Anotações<textarea id="dfNotes" style="min-height:90px" placeholder="Pistas, observações, onde foi encontrado…">${esc(doc.notes || '')}</textarea></label>
        <div class="seg" role="radiogroup"><button class="${isPriv ? 'on' : ''}" data-vis="priv" type="button"><b>Privado</b><span>só você vê</span></button><button class="${!isPriv ? 'on' : ''}" data-vis="shared" type="button"><b>Compartilhado</b><span>o mestre da campanha vê</span></button></div>
        <p class="tiny muted" id="dfMsg"></p></div>
        <div class="ft"><button class="btn ghost" data-act="modal-close">Cancelar</button><button class="btn primary" id="dfOk">${isNew ? 'Enviar' : 'Salvar'}</button></div></div>`, m => {
      let vis = isPriv ? 'priv' : 'shared';
      m.querySelectorAll('[data-vis]').forEach(b => b.addEventListener('click', () => { vis = b.dataset.vis; m.querySelectorAll('[data-vis]').forEach(x => x.classList.toggle('on', x === b)); }));
      const fi = m.querySelector('#dfFile'); if (fi) fi.addEventListener('change', () => { const f = fi.files[0]; if (f && !m.querySelector('#dfName').value) m.querySelector('#dfName').value = f.name.replace(/\.[^.]+$/, ''); });
      m.querySelector('#dfOk').addEventListener('click', async () => {
        const btn = m.querySelector('#dfOk'); const msg = m.querySelector('#dfMsg');
        const meta = { name: m.querySelector('#dfName').value.trim() || 'Documento', desc: m.querySelector('#dfDesc').value.trim(), notes: m.querySelector('#dfNotes').value };
        let entry = doc;
        if (isNew) {
          const f = fi.files[0]; if (!f) { msg.textContent = 'Escolha um arquivo.'; return; }
          btn.disabled = true; msg.textContent = 'Enviando…';
          try { const up = await uploadFile(f); entry = Object.assign({ uid: R.uid(), ts: Date.now(), fileName: f.name }, up); }
          catch (e) { btn.disabled = false; msg.textContent = e.message || 'Falha no envio.'; return; }
        }
        Object.assign(entry, meta);
        // remove da lista antiga e coloca na lista da visibilidade escolhida
        if (!isNew) { if (isPriv) priv.items = priv.items.filter(x => x.uid !== entry.uid); else ch.docs = (ch.docs || []).filter(x => x.uid !== entry.uid); }
        if (vis === 'priv') { priv.items = priv.items.concat(entry); await savePrivate(ch.id); }
        else { ch.docs = (ch.docs || []).concat(entry); }
        if (!isNew && isPriv !== (vis === 'priv')) { if (isPriv) await savePrivate(ch.id); }
        if (entry.assetId && Store.shareFile) { const camps = App.camps.joins.map(r => r.data).filter(j => j && j.cid === ch.id); for (const j of camps) Store.shareFile(entry.assetId, j.campId, vis !== 'priv').catch(() => { }); }
        App.saveChar(ch); App.closeModal(); App.render(); App.toast(isNew ? 'Documento enviado.' : 'Documento atualizado.');
      });
    }, true);
  }
  function viewer(doc) {
    const src = safeSrc(doc.url);
    App.modal(`<div class="mh"><button class="btn sm ghost mback" data-act="modal-close">← Voltar</button><h3>${esc(doc.name)}</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
      <div class="mb">${doc.desc ? `<p class="small" style="margin-top:0">${esc(doc.desc)}</p>` : ''}
        ${!src ? '<div class="empty">Arquivo indisponível.</div>' : isImg(doc) ? `<img class="docprev" src="${src.replace(/"/g, '%22')}" alt="${esc(doc.name)}">` : `<iframe class="docpdf" src="${src.replace(/"/g, '%22')}" title="${esc(doc.name)}"></iframe><p class="tiny muted">Se o PDF não aparecer aqui, use Abrir ou Baixar.</p>`}
        ${doc.notes ? `<div class="sec"><span class="label">Anotações</span><p class="small" style="white-space:pre-wrap">${esc(doc.notes)}</p></div>` : ''}
        <p class="tiny dim">${esc(doc.fileName || '')} · ${fmtSize(doc.size || 0)} · enviado em ${fmtDate(doc.ts)}</p>
        <div class="ft">${src && src.startsWith('/_blob/') ? `<a class="btn ghost" href="${src}" target="_blank" rel="noopener">Abrir em nova aba</a>` : ''}<button class="btn primary" id="dvDl">Baixar</button></div></div>`, m => {
      m.querySelector('#dvDl').addEventListener('click', () => download(doc));
    }, true);
  }
  async function download(doc) {
    const src = safeSrc(doc.url); if (!src) return App.toast('Arquivo indisponível.');
    try { const b = await (await fetch(src)).blob(); const ext = isImg(doc) ? (doc.mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg') : 'pdf';
      const fn = (doc.fileName && /\.\w+$/.test(doc.fileName)) ? doc.fileName : (doc.name || 'documento').replace(/[\\/:*?"<>|]+/g, '_') + '.' + ext;
      await App.download(fn, b, doc.mime); } catch (e) { App.toast('Não foi possível baixar: ' + (e.message || e)); }
  }
  const ctx = (el) => { const ch = App.currentChar(); return { ch, isPriv: el.dataset.p === '1', doc: ch && find(ch, el.dataset.u, el.dataset.p === '1') }; };
  Object.assign(App.actions, {
    'doc-new': () => { const ch = App.currentChar(); if (ch && !App.isRO()) form(ch, null, true); },
    'doc-view': (el) => { const { doc } = ctx(el); if (doc) viewer(doc); },
    'doc-dl': (el) => { const { doc } = ctx(el); if (doc) download(doc); },
    'doc-edit': (el) => { const { ch, doc, isPriv } = ctx(el); if (doc && !App.isRO()) form(ch, doc, isPriv); },
    'doc-del': (el) => { const { ch, doc, isPriv } = ctx(el); if (!doc || App.isRO()) return;
      App.confirm(`Excluir "${doc.name}"? O arquivo também é apagado do armazenamento online.`, async () => {
        if (isPriv) { priv.items = priv.items.filter(x => x.uid !== doc.uid); await savePrivate(ch.id); } else { ch.docs = (ch.docs || []).filter(x => x.uid !== doc.uid); App.saveChar(ch); }
        if (doc.assetId) { try { const a = App.getAssets ? await App.getAssets() : await window.claude.use('assets'); if (a) await a.delete(doc.assetId); } catch (_) { } }
        App.render(); App.toast('Documento excluído.');
      }, 'Excluir'); },
  });
})();
