/* "Texto do livro": o usuário cola o texto oficial do próprio livro uma vez por conteúdo (ritual, poder, origem,
   trilha, habilidade, item, condição) e ele passa a aparecer nas janelas de detalhes de todas as fichas.
   Fica na área privada da conta (data/users/{uid}/booktext). A plataforma não reproduz o texto dos livros por conta própria. */
(function () {
  'use strict';
  const App = window.App, esc = App.esc, IC = window.OP_ICONS, Store = window.OP_STORE;
  const BT = App.bookTextStore = { data: {}, sub: null, uid: null };
  const path = () => `data/users/${Store.S.uid}/booktext`;
  function ensure() {
    if (BT.uid === Store.S.uid && BT.sub) return;
    if (BT.sub) { try { BT.sub(); } catch (_) { } }
    BT.uid = Store.S.uid; BT.sub = Store.watchDoc(path(), s => { BT.data = (s.exists && s.data.texts) || {}; });
  }
  App.bookText = (key) => { ensure(); return BT.data[key] || ''; };
  // Seção para as janelas de detalhes
  App.bookTextSection = function (key, src) {
    ensure(); const t = BT.data[key] || '';
    return `<div class="sec booktxt"><div class="row" style="justify-content:space-between"><span class="label">Texto do livro${src ? ' · ' + esc(src) : ''}</span><button class="btn sm ghost" data-act="bt-edit" data-k="${esc(key)}">${t ? 'Editar' : 'Colar texto do seu livro'}</button></div>
      ${t ? `<p class="small bt-t">${esc(t)}</p>` : `<p class="tiny muted" style="margin:4px 0 0">O resumo acima é da plataforma e mantém custos, requisitos e efeitos mecânicos. Para ver a redação oficial completa aqui, cole o texto do seu livro: ele fica salvo na sua conta e aparece em todas as fichas.</p>`}</div>`;
  };
  Object.assign(App.actions, {
    'bt-edit': (el) => {
      const key = el.dataset.k; const back = App._lastDet; ensure();
      App.modal(`<div class="mh"><button class="btn sm ghost mback" id="btBack">← Voltar</button><h3>Texto do livro</h3><button class="ibtn" data-act="modal-close" aria-label="Fechar">${IC.x}</button></div>
        <div class="mb"><p class="small muted" style="margin-top:0">Cole o texto oficial deste conteúdo, do seu exemplar do livro. Fica na sua conta (privado) e aparece nas janelas de detalhes.</p>
          <textarea id="btText" style="min-height:260px">${esc(BT.data[key] || '')}</textarea>
          <div class="ft">${BT.data[key] ? '<button class="btn danger" id="btDel">Apagar texto</button><span class="grow"></span>' : ''}<button class="btn ghost" id="btCancel">Cancelar</button><button class="btn primary" id="btSave">Salvar</button></div></div>`, m => {
        const ret = () => { if (back && App.actions[back.act]) App.actions[back.act](back.el); else App.closeModal(); };
        const put = async (txt) => { const next = Object.assign({}, BT.data); if (txt) next[key] = txt; else delete next[key]; BT.data = next; try { await Store.setDoc(path(), { texts: next, updatedAt: Date.now() }); App.toast(txt ? 'Texto do livro salvo.' : 'Texto apagado.'); } catch (_) { App.toast('Não foi possível salvar o texto.'); } ret(); };
        m.querySelector('#btSave').addEventListener('click', () => put(m.querySelector('#btText').value.trim()));
        m.querySelector('#btCancel').addEventListener('click', ret); m.querySelector('#btBack').addEventListener('click', ret);
        const del = m.querySelector('#btDel'); if (del) del.addEventListener('click', () => put(''));
      }, true);
    },
  });
  // Lembra a última janela de detalhes aberta (para o "Voltar" do editor de texto)
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const a = el.dataset.act; if (/^det-|^wiz-origin-info$|^wiz-trail-info$/.test(a)) App._lastDet = { act: a, el }; }, true);
})();
