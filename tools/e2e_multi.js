// Multiplayer com banco simulado: mestre (Escudo) e jogador em abas.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'); const mock = fs.readFileSync('/home/claude/tools/mockdb.js', 'utf8');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)|cdnjs/, r => r.abort());
  const errors = []; const log = (...a) => console.log(...a);
  const mk = async (uid) => { const p = await ctx.newPage(); await p.addInitScript(`window.__MOCK_UID=${JSON.stringify(uid)};` + mock); p.on('pageerror', e => errors.push(uid + ': ' + e.message)); await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('text=Sincronizado na nuvem', { timeout: 15000 }); return p; };
  const gm = await mk('mestre'); const pl = await mk('jogador');
  await pl.click('text=Criar personagem'); await pl.fill('#w_ident_name', 'Rafael Vasconcelos'); await pl.click('button[data-act="wiz-step"][data-k="classe"]'); await pl.click('.clscard:has(h3:has-text("Combatente")) button.esc'); await pl.click('button[data-act="wiz-finish"] >> nth=0'); await pl.waitForSelector('.sheet');
  // mestre: Sou o Mestre
  await gm.click('.nav button:has-text("Sou o Mestre")'); await gm.fill('#cNome', 'Reflexo do Outro Lado'); await gm.click('button[data-act="camp-create"]');
  await gm.waitForSelector('text=Escudo do Mestre'); const code = (await gm.textContent('.code')).trim(); log('código', code);
  await pl.click('.nav button:has-text("Campanhas")'); await pl.fill('#jCode', code); await pl.selectOption('#jChar', { label: 'Rafael Vasconcelos' }); await pl.click('button[data-act="camp-join"]');
  await pl.waitForSelector('text=MESA DE', { timeout: 8000 });
  await gm.waitForSelector('.pcard:has-text("Rafael Vasconcelos")', { timeout: 8000 }); log('Escudo mostra o personagem: ok');
  // jogador: condição + rolagem pública pela ficha embutida
  await pl.click('button[data-act="ctab"][data-t="ficha"]');
  await pl.click('.c2 button[data-act="roll-skill"][data-s="vontade"]'); await pl.click('#rpGo'); await pl.click('button[data-act="tray-close"]');
  await pl.click('.tabs button[data-t="condicoes"]'); await pl.click('.csec-mental .cadd summary'); await pl.click('button[data-act="cond-add"][data-id="abalado"]');
  await gm.waitForTimeout(900);
  log('mestre vê condição do jogador:', /Abalado/.test(await gm.textContent('.pcard')));
  log('mestre vê rolagem no registro:', /Vontade/.test(await gm.textContent('.logcol')));
  // aba Rolagens com bônus aplicados
  await gm.click('button[data-act="stab"][data-t="rolagens"]'); const rt = (await gm.textContent('table')).replace(/\s+/g, ' '); log('histórico de rolagens:', /Resistência: Vontade/.test(rt), '| bônus listados:', /Treinado|—/.test(rt));
  // aba Fichas: ficha completa em tempo real
  await gm.click('button[data-act="stab"][data-t="fichas"]'); await gm.waitForSelector('.sheet'); log('ficha embutida no Escudo: ok');
  await pl.click('.bar.vida button[data-v="-5"]'); await gm.waitForTimeout(900);
  log('mestre vê PV atualizado em tempo real:', (await gm.textContent('.bar.vida .v')).trim());
  await gm.screenshot({ path: '/home/claude/tools/shot_shield_fichas.png' });
  // notas privadas
  await gm.click('button[data-act="stab"][data-t="notas"]'); await gm.fill('#gmNotes', 'O cultista é o prefeito.'); await gm.waitForTimeout(1200);
  const leaked = await pl.evaluate(async () => { const db = await window.claude.use('db'); const s = await db.doc('data/users/mestre/gmnotes_x').get(); return s.exists; });
  log('notas privadas inacessíveis ao jogador:', !leaked);
  // painel: combate, NPC oculto, rolagem oculta, pedido de dano
  await gm.click('button[data-act="stab"][data-t="painel"]');
  await gm.click('button[data-act="cb-start"]'); await gm.waitForTimeout(300);
  await gm.click('button[data-act="cb-add-npc"]'); await gm.fill('#ask_name', 'Aberração de Carne'); await gm.selectOption('#ask_hidden', '1'); await gm.click('#askok'); await gm.waitForTimeout(300);
  await gm.fill('#gmExpr', '2d20+5'); await gm.fill('#gmLabel', 'Percepção do cultista'); await gm.click('form[data-form="gmroll"] button'); await gm.waitForTimeout(300); await gm.click('button[data-act="tray-close"]').catch(() => {});
  await gm.click('.pcard button[data-act="gm-hit"]'); await gm.fill('#ask_v', '3'); await gm.click('#askok');
  await pl.click('button[data-act="ctab"][data-t="mesa"]'); await pl.waitForTimeout(5000);
  const plTxt = (await pl.textContent('main')).replace(/\s+/g, ' ');
  log('jogador não vê NPC oculto:', !/Aberração/.test(plTxt), '| não vê resultado oculto:', !/Percepção do cultista/.test(plTxt));
  log('PV do jogador após pedido do mestre:', await pl.evaluate(() => { const ch = [...App.chars.values()][0]; return App.compute(ch).pv.cur; }));
  await gm.screenshot({ path: '/home/claude/tools/shot_shield.png' }); await pl.screenshot({ path: '/home/claude/tools/shot_player.png' });
  // material de apoio dentro da campanha
  await pl.click('.tabs button[data-act="apoio-open"]'); log('apoio na campanha:', await pl.locator('#drawer').count());
  await pl.click('#drawer button[data-act="apoio-close"]');
  // sem resultados duplicados no registro da mesa
  await gm.click('button[data-act="stab"][data-t="painel"]').catch(() => {});
  const ids = await gm.evaluate(() => [...document.querySelectorAll('.logcol .rc')].map(e => e.textContent.replace(/\s+/g, ' ').slice(0, 60)));
  log('cartões no registro do mestre:', ids.length, '| repetidos:', ids.length - new Set(ids).size);
  // edição numa ficha não altera a biblioteca do outro usuário
  await pl.click('button[data-act="ctab"][data-t="ficha"]').catch(() => {});
  await pl.click('.tabs button[data-t="rituais"]'); await pl.click('button[data-act="add-ritual"]'); await pl.fill('#rq', 'Amaldiçoar Arma'); await pl.click('#rlist .acc:has-text("Amaldiçoar Arma") .addplus'); await pl.click('.modal button[data-act="modal-close"]').catch(() => {});
  await pl.click('.acc:has-text("Amaldiçoar Arma") button[data-act="ed-ritual"]'); await pl.fill('#ed_name', 'Arma Benta da Mesa'); await pl.click('#edSave'); await gm.waitForTimeout(900);
  await gm.click('button[data-act="stab"][data-t="fichas"]'); await gm.click('.tabs button[data-t="rituais"]'); await gm.waitForTimeout(500);
  log('mestre vê a edição na ficha do jogador:', await gm.locator('text=Arma Benta da Mesa').count() > 0, '| biblioteca do mestre intacta:', await gm.evaluate(() => App.D.rituals.find(r => r.name === 'Amaldiçoar Arma') ? 'sim' : 'não'));
  await pl.click('.tabs button[data-t="inventario"]'); await pl.selectOption('#patSel', 'Agente especial'); await gm.click('button[data-act="stab"][data-t="painel"]'); await gm.waitForTimeout(900);
  log('patente sincronizada no Escudo:', /Agente especial/.test(await gm.textContent('.pcard')));
  // mapa da campanha: mestre cadastra, jogador abre
  await pl.click('.nav button:has-text("Agentes")'); await pl.click('.agent .nm >> nth=0'); await pl.waitForSelector('.sheet');
  await pl.click('.shead button.mapbtn'); log('jogador sem mapa vê aviso:', await pl.locator('text=ainda não foi disponibilizado').count());
  await gm.click('button[data-act="stab"][data-t="cfg"]'); await gm.fill('#cfgMap', 'https://owlbear.example/mapa-1'); await gm.click('button[data-act="cfg-save"]'); await pl.waitForTimeout(1200);
  log('jogador vê o link do mapa em tempo real:', await pl.getAttribute('.shead a.mapbtn', 'href'));
  await gm.fill('#cfgMap', 'https://owlbear.example/mapa-2'); await gm.click('button[data-act="cfg-save"]'); await pl.waitForTimeout(1200); log('link atualizado:', await pl.getAttribute('.shead a.mapbtn', 'href'));
  await gm.fill('#cfgMap', 'javascript:alert(1)'); await gm.click('button[data-act="cfg-save"]'); await gm.waitForTimeout(300); log('link inválido recusado:', await gm.locator('text=Link do mapa inválido').count());
  // temporários visíveis ao mestre
  await pl.click('.bar.vida .tmpbtn'); await pl.fill('#ask_n', '4'); await pl.click('#askok'); await gm.click('button[data-act="stab"][data-t="painel"]'); await gm.waitForTimeout(900); log('mestre vê PV temporários:', await gm.locator('.pcard .tmpv').first().textContent().catch(() => 'não'));
  log('ERROS:', errors.length ? errors : 'nenhum');
  await browser.close();
})().catch(e => { console.error('FALHA', e); process.exit(1); });
