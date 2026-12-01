// E2E local (sem banco): criação (agente e Mundano), ficha, cálculos, rolagens, inventário, condições, rituais, detalhes, rolagem livre, apoio, mobile.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)|cdnjs/, r => r.abort());
  await page.goto('http://localhost:8765/index.html');
  await page.waitForSelector('text=Criar personagem', { timeout: 15000 });
  const shot = (n) => page.screenshot({ path: `/home/claude/tools/shot_${n}.png` });
  const log = (...a) => console.log(...a);
  // agente
  await page.click('text=Criar personagem');
  await page.fill('#w_ident_name', 'Olívia Hartmann'); await page.fill('#w_ident_player', 'Flame');
  log('unidades altura/peso:', await page.locator('.u-s').allTextContents(), '| campo Conceito existe?', await page.locator('#w_ident_concept').count());
  await page.fill('#w_ident_height', '1,68'); await page.fill('#w_ident_weight', '58');
  await page.click('button[data-act="wiz-step"][data-k="campanha"]');
  await page.click('button[data-act="wiz-set"][data-k="settings.optional.contagem_municao"]').catch(() => {}); log('regra opcional ligada (cartão):', await page.locator('.optcard.on').count());
  await shot('settings');
  await page.click('button[data-act="wiz-step"][data-k="origem"]');
  log('origens SaH com selo:', await page.locator('.ocard.sah .b-sah').count());
  await page.click('.ocard:has-text("Teórico da Conspiração")'); await page.waitForSelector('.modal');
  log('pop-up origem:', (await page.textContent('.modal .mh h3')).trim(), '| perícias:', (await page.textContent('.modal .fact.hl .v')).trim(), '| ainda não escolhida:', await page.evaluate(() => App.wiz.ch.originId === ''|| !App.wiz.ch.originId));
  await shot('origin_modal');
  await page.click('.modal button[data-act="wiz-origin"]');
  log('perícias da origem treinadas automaticamente:', await page.evaluate(() => ['investigacao', 'ocultismo'].map(s => (App.wiz.ch.skills[s] || {}).grade).join(',')));
  await page.click('button[data-act="wiz-step"][data-k="classe"]');
  await page.click('.clscard:has(h3:has-text("Especialista")) button.esc');
  log('seletor de NEX removido:', await page.locator('select[data-wbind="nex"]').count() === 0, '| NEX automático:', await page.evaluate(() => App.wiz.ch.nex));
  await page.click('button[data-act="wiz-step"][data-k="trilha"]');
  log('trilhas mostradas (só especialista):', await page.locator('.tcard').count());
  await page.click('.tcard:has-text("Infiltrador")'); await page.waitForSelector('.modal'); log('pop-up trilha:', (await page.textContent('.modal .mh h3')).trim(), '| habilidades bloqueadas em NEX 5:', await page.locator('.modal .tprog:not(.ok)').count());
  await shot('trail_modal');
  await page.click('.modal button[data-act="wiz-trail"]');
  await page.click('button[data-act="wiz-step"][data-k="atributos"]');
  const cl = async (a, d, n) => { for (let i = 0; i < n; i++) await page.click(`button[data-act="wiz-attr"][data-a="${a}"][data-d="${d}"]`); };
  await cl('AGI', '1', 1); await cl('INT', '1', 2); await cl('PRE', '1', 1);
  await page.click('button[data-act="wiz-step"][data-k="pericias"]');
  log('origem travada (sem opção 0):', await page.locator('select[data-wbind="skills.investigacao.grade"] option[value="0"]').count() === 0);
  await page.click('td.nm[data-s="furtividade"]'); await page.waitForSelector('.modal .skinfo'); log('pop-up perícia no assistente:', (await page.textContent('.modal .mh h3')).trim(), '| usos:', await page.locator('.modal .use').count()); await shot('skill_modal'); await page.click('.modal .ft button[data-act="modal-close"]');
  await page.click('button[data-act="wiz-step"][data-k="revisao"]'); await shot('review'); log('revisão: etapas', await page.locator('.rv').count());
  await page.click('button[data-act="wiz-finish"] >> nth=0');
  await page.waitForSelector('.sheet');
  log('NEX na ficha:', (await page.textContent('.sboxes .sbv')).trim(), '| PV/SAN/PE', await page.textContent('.bar.vida .v'), await page.textContent('.bar.san .v'), await page.textContent('.bar.esf .v'));
  await shot('sheet');
  await page.click('.bar.vida button[data-v="-5"]'); log('após −5', await page.textContent('.bar.vida .v'));
  await page.click('.bar.vida button[data-v="5"]'); log('após +5', await page.textContent('.bar.vida .v'));
  log('Teórico: RD mental (Eu Já Sabia) aparece? (texto livre)');
  await page.click('.c2 button[data-act="roll-skill"][data-s="investigacao"]'); await page.waitForSelector('#rpGo'); log('janela de rolagem: atributo padrão', await page.textContent('.attrpick button.on b'), '|', await page.textContent('#rpDice'));
  await page.click('.attrpick button[data-at="PRE"]'); log('trocando para PRE:', await page.textContent('#rpDice')); await page.click('#rpGo');
  log('histórico registra atributo:', await page.locator('#tray .rc.big .tag:has-text("Atributo: PRE (trocado)")').count(), '| dados:', await page.locator('#tray .rc.big .die').count(), '| ficha não mudou:', await page.evaluate(() => (App.currentChar().skills.investigacao || {}).attr || 'padrão'));
  await page.click('button[data-act="tray-close"]');
  await page.click('.c2 button[data-act="roll-skill"][data-s="investigacao"]'); await page.waitForSelector('#rpGo'); await page.click('#rpGo');
  await page.waitForSelector('#tray .rc'); log('rolagem:', (await page.textContent('#tray .rc')).replace(/\s+/g, ' ').trim().slice(0, 90));
  await page.click('button[data-act="tray-close"]');
  await page.click('.penta .node[data-a="INT"]'); await page.waitForTimeout(200); await page.click('button[data-act="tray-close"]');
  await page.selectOption('.c2 select[data-bind="skills.luta.grade"]', '2'); log('luta bonus', (await page.textContent('.c2 tr:has-text("Luta") .bn')).trim());
  // detalhes de perícia
  await page.click('.c2 td.nm:has-text("Percepção")'); await page.waitForSelector('.modal'); log('modal perícia:', (await page.textContent('.modal .mh h3')).trim()); await page.click('.modal button[data-act="modal-close"]');
  // inventário via catálogo
  await page.click('.tabs button[data-t="inventario"]');
  await page.click('button[data-act="add-item"][data-t="armas"] >> nth=0');
  await page.waitForSelector('#catBody');
  await page.click('#catBody .icard:has-text("Pistola") .addplus >> nth=0');
  await page.click('#catBody [data-cat-tab="protecoes"]'); await page.click('#catBody .icard:has-text("Proteção Leve") .addplus');
  await page.click('#catBody [data-cat-tab="geral"]'); await page.fill('#catQ', 'fragmenta'); await page.click('#catBody .icard:has-text("Granada de fragmentação") .addplus');
  await page.click('#catBody [data-cat-tab="municoes"]'); await page.fill('#catQ', ''); await page.click('#catBody .icard:has-text("Balas curtas") .addplus');
  log('catálogo em cartões:', await page.locator('#catBody .icard').count(), '| sem imagens genéricas:', await page.locator('#catBody .icard img').count());
  await page.click('#catBody [data-cat-tab="armas"]'); await page.click('#catBody .icard:has-text("Faca") .ic-body >> nth=0'); log('detalhe antes de adicionar:', (await page.textContent('.modal .mh h3')).trim()); await page.click('.modal [data-q="1"]'); await page.click('#dAdd'); log('faca ×2 adicionada:', await page.evaluate(() => (App.currentChar().inventory.find(i => i.name === 'Faca') || {}).qty));
  await shot('catalog');
  await page.click('.modal button[data-act="modal-close"]');
  await page.click('.acc:has-text("Proteção Leve") button[data-act="equip"]');
  log('Defesa com proteção leve', (await page.textContent('.shield span')).trim(), await page.evaluate(() => JSON.stringify(App.currentChar().inventory.map(i => [i.name, i.qty, !!i.equipped]))));
  // maldição na pistola
  await page.click('.acc:has-text("Pistola") .hd'); log('sem modificações: bloco de efeitos oculto?', await page.locator('.acc:has-text("Pistola") .fxbox').count() === 0);
  await page.click('.acc:has-text("Pistola") .bd button[data-act="ed-item"]'); await page.check('[data-x-curse][value="lancinante"]'); await page.click('#edSave');
  log('bloco de efeitos aparece com maldição:', await page.locator('.acc:has-text("Pistola") .fxbox').count());
  log('meta pistola', (await page.textContent('.acc:has-text("Pistola") .meta')).replace(/\s+/g, ' '));
  await shot('inv');
  // detalhes do item
  await page.click('.acc:has-text("Pistola") button[data-act="det-item"]'); await page.waitForSelector('.modal .det'); log('detalhe item ok'); await page.click('.modal button[data-act="modal-close"]');
  // combate
  await page.click('.tabs button[data-t="combate"]');
  await page.click('.acc:has-text("Pistola") button.rollicon'); await page.click('#ago'); await page.waitForTimeout(300); await page.click('button[data-act="tray-close"]');
  await page.click('.acc:has-text("Granada") button.rollicon'); await page.waitForTimeout(200); await page.click('button[data-act="tray-close"]');
  await page.fill('#quickExpr', '2d6+1d8+5'); await page.press('#quickExpr', 'Enter'); await page.waitForTimeout(200); log('rápida:', (await page.textContent('#tray .rc')).replace(/\s+/g, ' ').slice(0, 80)); await page.click('button[data-act="tray-close"]');
  // condições
  await page.click('.tabs button[data-t="condicoes"]');
  log('seções de condições:', await page.locator('.csec-fisica').count(), await page.locator('.csec-mental').count(), '| Abalado na mental:', await page.locator('.csec-mental [data-id="abalado"]').count(), '| Cego na física:', await page.locator('.csec-fisica [data-id="cego"]').count());
  await page.click('.csec-fisica .cadd summary'); await page.click('.csec-fisica button[data-act="cond-add"][data-id="desprevenido"]');
  log('Defesa desprevenido', (await page.textContent('.shield span')).trim(), '| ativas:', await page.locator('.crow.on').count());
  await page.click('.crow.on button[data-act="cond-toggle"]'); log('Defesa após encerrar', (await page.textContent('.shield span')).trim());
  await shot('conds');
  // rituais
  await page.click('.tabs button[data-t="rituais"]');
  log('limite especialista sem poderes:', (await page.textContent('.ritlimit')).replace(/\s+/g, ' ').slice(0, 60));
  await page.click('button[data-act="add-ritual"]'); await page.fill('#rq', 'Eletrocussão'); await page.click('#rlist .acc:has-text("Eletrocussão") .addplus');
  log('lista simples (sem grupos):', await page.locator('.rlist .acc.rit').count(), '| grupos:', await page.locator('.relem').count());
  await page.click('.acc:has-text("Eletrocussão") .hd'); await page.waitForSelector('.modal .det'); log('ritual modal:', (await page.textContent('.modal .facts')).replace(/\s+/g, ' ').slice(0, 120));
  await shot('ritual');
  await page.click('.modal button[data-act="cast"]'); await page.click('#cgo'); await page.waitForTimeout(300); log('PE após conjurar', await page.textContent('.bar.esf .v')); await page.click('button[data-act="tray-close"]');
  await page.click('button[data-act="add-ritual"]'); await page.click('[data-elf="var"]'); await page.waitForTimeout(100); log('catálogo Variáveis:', await page.locator('#rlist .acc:not([hidden])').count(), '| sem imagem:', await page.locator('#rlist .acc:not([hidden]) img').count());
  await page.click('#rlist .acc:not([hidden]) .addplus >> nth=0'); await page.waitForTimeout(200); if (await page.locator('.modal').count()) await page.click('.modal .mh button[data-act="modal-close"]');
  await page.selectOption('#ritEl', 'var'); log('filtro Variáveis:', await page.locator('.rlist .acc.rit').count(), '| sem imagem:', await page.locator('.rlist .acc.rit img').count());
  await page.click('.rlist .acc.rit .hd'); log('detalhes do variável abrem:', await page.locator('.modal .facts').count(), '| sem imagem:', await page.locator('.modal .det .img').count()); await page.click('.modal .mh button[data-act="modal-close"]');
  await page.selectOption('#ritEl', ''); await page.fill('#f_rituais', 'eletro'); await page.waitForTimeout(400); log('pesquisa por nome:', await page.locator('.rlist .acc.rit').count()); await page.fill('#f_rituais', ''); await page.waitForTimeout(300);
  await shot('rituals_tree');
  // habilidades
  await page.click('.tabs button[data-t="habilidades"]'); await page.click('button[data-act="hab-add"]'); await page.click('.modal button[data-act="add-power"][data-g="paranormal"]'); await page.fill('#pq', 'Sangue de Ferro'); await page.click('#plist .acc:has-text("Sangue de Ferro") .addplus');
  log('PV com Sangue de Ferro', (await page.textContent('.bar.vida .v')).replace(/\s+/g, ''));
  await page.click('button[data-act="hab-add"]'); await page.click('.modal button[data-act="add-power"][data-g="paranormal"]'); await page.fill('#pq', 'Aprender Ritual'); await page.click('#plist .acc:has-text("Aprender Ritual") .addplus');
  log('poder variável no grupo Variáveis:', await page.locator('.hgroup h4:has-text("Variáveis")').count(), '| categorias vazias ocultas (gerais):', await page.locator('.hgroup h4:has-text("Poderes gerais")').count() === 0);
  await page.click('.tabs button[data-t="rituais"]'); log('limite com Aprender Ritual (INT 3):', (await page.textContent('.ritlimit')).replace(/\s+/g, ' ').slice(0, 60));
  await page.click('.tabs button[data-t="habilidades"]');
  await page.click('.tabs button[data-t="descricao"]'); await page.fill('#h_appearance', 'Sardas e cabelo loiro.'); await page.waitForTimeout(900);

  log('resistências como texto (sem pop-ups):', await page.locator('.rchip[data-k="vontade"]').count() === 0, await page.locator('textarea#resistText').count());
  await page.fill('textarea#resistText', 'Mental 3 (Eu Já Sabia); corte 5'); await page.click('.c1 .sbc >> nth=0'); await page.waitForTimeout(300); log('resistências salvas:', await page.evaluate(() => App.currentChar().resistText));
  // pontos temporários
  await page.click('.bar.vida .tmpbtn'); await page.fill('#ask_n', '5'); await page.click('#askok'); log('PV com temporários:', (await page.textContent('.bar.vida .v')).replace(/\s+/g, ''), '|', (await page.textContent('.bar.vida .tmpchip')).trim());
  await page.click('.bar.vida .tmpbtn'); await page.fill('#ask_n', '3'); await page.click('#askok'); log('maior valor (não acumula):', await page.evaluate(() => App.currentChar().temp.pv));
  await page.click('.bar.vida button[data-v="-5"]'); log('dano consome temporários primeiro:', (await page.textContent('.bar.vida .v')).replace(/\s+/g, ''), '| temp', await page.evaluate(() => App.currentChar().temp.pv));
  await page.click('.bar.esf .tmpbtn'); await page.fill('#ask_n', '2'); await page.click('#askok'); await page.click('.bar.esf .tmpline button[data-act="res-temp-clear"]'); log('PE temp removidos:', await page.evaluate(() => App.currentChar().temp.pe));
  log('caixas NEX/PE/desloc alinhadas:', await page.evaluate(() => { const b = [...document.querySelectorAll('.sboxes .sbv')].map(e => e.getBoundingClientRect()); return b.every(r => Math.abs(r.top - b[0].top) < 1 && Math.abs(r.height - b[0].height) < 1); }));
  log('cores dos graus:', await page.evaluate(() => { const g = (c) => { const r = document.querySelector('.c2 .sk tr.' + c + ' .nm'); return r ? getComputedStyle(r).color : '-'; }; return ['g1', 'g2'].map(g).join(' | '); }));
  await page.click('.rchip.pf >> nth=0'); await page.waitForSelector('.modal'); log('pop-up proficiência:', (await page.textContent('.modal .mh h3')).trim()); await shot('prof'); await page.click('.modal .mh button[data-act="modal-close"]');
  await page.click('.tabs button[data-t="inventario"]'); await page.selectOption('#patSel', 'Operador'); await page.waitForTimeout(200); log('patente manual:', await page.evaluate(() => App.compute(App.currentChar()).patente.name), '| aviso:', await page.locator('text=exige 20 PP').count());
  await page.click('.tabs button[data-t="combate"]');
  // ===== rolagem: uma solicitação = uma rolagem, com a quantidade certa de dados =====
  await page.click('.penta .node[data-a="AGI"]'); await page.waitForTimeout(150);
  log('AGI=2 → dados no último resultado:', await page.locator('#tray .rc.big .die').count(), '| cartões "último":', await page.locator('#tray .rc.big').count(), '| local:', await page.evaluate(() => App.rollsLocal.length), '| cartões na bandeja:', await page.locator('#tray .rc').count());
  await page.click('button[data-act="tray-close"]');
  await page.dblclick('.penta .node[data-a="PRE"]'); await page.waitForTimeout(150);
  log('duplo clique gera 1 rolagem? antes/depois', await page.evaluate(() => App.rollsLocal.length));
  await page.click('button[data-act="tray-close"]');
  await shot('roll');
  // ===== edição =====
  await page.click('.tabs button[data-t="rituais"]');
  await page.click('.acc:has-text("Eletrocussão") button[data-act="ed-ritual"]'); await page.waitForSelector('#ed_name');
  await page.fill('#ed_name', 'Eletrocussão Mestra'); await page.fill('#ed_dmgDice', '4d6'); await page.click('#edSave');
  log('ritual editado:', (await page.textContent('.acc:has-text("Mestra") .tt')).trim(), '| selo:', (await page.textContent('.acc:has-text("Mestra") .badge')).trim(), '| biblioteca intacta:', await page.evaluate(() => App.D.rituals.find(r => r.id === App.currentChar().rituals[0].ref).name));
  await shot('edit_ritual');
  await page.click('.acc:has-text("Mestra") button[data-act="ed-ritual"]'); await page.click('#edRestore'); await page.click('#cfy');
  log('após restaurar:', (await page.textContent('#main .acc .tt')).trim());
  await page.click('button[data-act="new-ritual"]'); await page.fill('#ed_name', 'Selo da Casa'); await page.selectOption('#ed_el', 'morte'); await page.click('#edSave');
  log('ritual personalizado:', await page.locator('.acc:has-text("Selo da Casa") .badge').textContent(), '| símbolo:', await page.getAttribute('.acc:has-text("Selo da Casa") img.thumb', 'src'));
  await page.click('.acc:has-text("Selo da Casa") button[data-act="ed-ritual"]'); await page.click('#edDel'); await page.click('#cfy'); log('excluído:', await page.locator('.acc:has-text("Selo da Casa")').count() === 0);
  // poder
  await page.click('.tabs button[data-t="habilidades"]');
  await page.click('.hrow:has-text("Sangue de Ferro") button[data-act="ed-power"]'); await page.fill('#ed_desc', 'Minha descrição da mesa.'); await page.click('#edSave');
  log('poder editado:', /Minha descrição/.test(await page.textContent('.hrow:has-text("Sangue de Ferro")')), '| PV mantém efeito:', await page.textContent('.bar.vida .v'));
  // cancelar não salva
  await page.click('.hrow:has-text("Sangue de Ferro") button[data-act="ed-power"]'); await page.fill('#ed_name', 'NÃO SALVAR'); await page.click('.modal button[data-act="modal-close"] >> nth=-1');
  log('cancelar preserva:', await page.locator('text=NÃO SALVAR').count() === 0);
  await page.click('button[data-act="ed-ability"] >> nth=0'); await page.fill('#ed_name', 'Eclético (versão da mesa)'); await page.click('#edSave');
  log('habilidade de classe editada:', await page.locator('text=Eclético (versão da mesa)').count());
  // item / arma / modificação
  await page.click('.tabs button[data-t="inventario"]');
  await page.click('.acc:has-text("Pistola") button[data-act="ed-item"] >> nth=0'); await page.fill('#ed_name', 'Pistola do Agente'); await page.fill('#ed_weapon_dmg', '1d12'); await page.click('#edSave');
  log('arma editada:', (await page.textContent('.acc:has-text("Pistola do Agente") .meta')).replace(/\s+/g, ' ').slice(0, 50));
  await page.click('.acc:has-text("Granada") button[data-act="ed-item"]'); await page.waitForSelector('#ed_explosive_dmg'); await page.waitForTimeout(150); await page.fill('#ed_explosive_dmg', '9d6'); await page.click('#edSave'); log('granada editada:', await page.evaluate(() => JSON.stringify(App.currentChar().inventory.filter(i => i.explosive).map(i => i.name + ':' + i.explosive.dmg))), await page.textContent('.modal .mh h3').catch(() => 'sem modal'));
  await page.click('.acc:has-text("Balas") button[data-act="ed-item"]'); await page.fill('#ed_props', 'traçantes'); await page.click('#edSave'); log('munição editada ok');
  if (!(await page.locator('.acc.open:has-text("Pistola do Agente")').count())) await page.click('.acc:has-text("Pistola do Agente") .hd');
  await page.click('.acc:has-text("Pistola do Agente") .bd button[data-act="ed-item"]'); const modId = await page.getAttribute('[data-x-mod] >> nth=0', 'value'); await page.check(`[data-x-mod][value="${modId}"]`); await page.click('#edSave');
  await page.click(`.acc:has-text("Pistola do Agente") button[data-act="ed-mod"][data-id="${modId}"]`); await page.fill('#ed_name', 'Modificação da mesa'); await page.click('#edSave');
  log('modificação editada no item:', await page.locator('text=Modificação da mesa').count() > 0, '| biblioteca intacta:', await page.evaluate((id) => App.D.weaponMods.find(m => m.id === id).name, modId));
  await page.click('.acc:has-text("Pistola do Agente") button[data-act="ed-curse"][data-id="lancinante"]'); await page.fill('#ed_desc', 'Texto da maldição editado'); await page.click('#edSave'); log('maldição editada:', await page.locator('text=Texto da maldição editado').count() > 0);
  await page.click('.acc:has-text("Pistola do Agente") button[data-act="ed-item"] >> nth=0'); await page.click('#edRestore'); await page.click('#cfy');
  log('arma restaurada:', await page.locator('.acc:has-text("Pistola do Agente")').count() === 0, '| mantém maldição:', await page.evaluate(() => App.currentChar().inventory.find(i => i.name === 'Pistola').curses.join(',')));
  await shot('edit_inv');
  // ícones de elemento
  log('ícone chip energia:', await page.evaluate(() => { const c = document.createElement('span'); c.className = 'chip el-energia'; document.body.appendChild(c); const v = getComputedStyle(c, '::before').backgroundImage; c.remove(); return v.split('/').pop(); }));
  // pentagrama com valores diferentes e tamanhos de tela
  await page.click('button[data-act="attr-edit"]');
  for (let i = 0; i < 3; i++) await page.click('.attrctl button[data-a="VIG"][data-d="1"]');
  log('VIG no pentagrama:', (await page.textContent('.pimg .pv[data-a="VIG"] .nv')).trim(), '| imagem original:', await page.getAttribute('.pimg img', 'src'));
  const fit = async (w) => { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250); return page.evaluate(() => { const svg = document.querySelector('.pimg').getBoundingClientRect(); const P = { AGI: [.497, .159], FOR: [.198, .362], INT: [.802, .362], PRE: [.284, .716], VIG: [.711, .716] }; const ok = [...document.querySelectorAll('.pimg .pv')].every(n => { const b = n.querySelector('.nv').getBoundingClientRect(); const [px, py] = P[n.dataset.a]; const cx = (b.left + b.right) / 2 - svg.left, cy = (b.top + b.bottom) / 2 - svg.top; return Math.abs(cx / svg.width - px) < .02 && Math.abs(cy / svg.height - py) < .03; }) && document.querySelector('.pimg img').naturalWidth === 1200; const ctl = document.querySelector('.attrctl').getBoundingClientRect(); const cards = [...document.querySelectorAll('.attrctl .ac')].every(c => { const b = c.getBoundingClientRect(); const bt = [...c.querySelectorAll('button')].every(x => { const r = x.getBoundingClientRect(); return r.left >= b.left - 0.5 && r.right <= b.right + 0.5; }); return b.right <= ctl.right + 1 && bt; }); return { nodes: ok, controls: cards, overflow: document.documentElement.scrollWidth > innerWidth + 1, w: Math.round(svg.width), culprits: document.documentElement.scrollWidth > innerWidth + 1 ? [...document.querySelectorAll('main *')].filter(e => { if (e.getBoundingClientRect().right <= innerWidth + 1) return false; for (let a = e.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'hidden' || o === 'scroll') return false; } return true; }).slice(0, 5).map(e => e.tagName + '.' + e.className + ':' + (e.textContent || '').trim().slice(0, 30)) : [] }; }); };
  for (const w of [1440, 1100, 768, 390, 320]) log('atributos', w + 'px:', JSON.stringify(await fit(w)));
  await page.setViewportSize({ width: 390, height: 844 }); await shot('attrs_mobile'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('button[data-act="attr-edit"]');
  // Mundano
  await page.click('.nav button:has-text("Agentes")'); await page.click('text=Criar personagem');
  await page.fill('#w_ident_name', 'Zé Comum'); await page.click('button[data-act="wiz-step"][data-k="classe"]'); log('cor Mundano/Sobrevivente/Combatente:', await page.evaluate(() => ['k-mundano', 'k-sobrevivente', 'k-combatente'].map(k => getComputedStyle(document.querySelector('.clscard.' + k + ' h3')).borderBottomColor).join(' | ')), '| seção pessoas comuns:', await page.locator('.clsgroup.commons .clscard').count());
  await shot('classes');
  await page.click('.clscard:has(h3:has-text("Mundano")) button.esc'); log('como funciona:', (await page.textContent('.clshow h3')).trim(), '| etapa Trilha some p/ Mundano:', await page.locator('.wsteps button[data-k="trilha"]').count() === 0, '| NEX', await page.evaluate(() => App.wiz.ch.nex));
  await page.click('button[data-act="wiz-finish"] >> nth=0'); await page.waitForSelector('.sheet');
  log('Mundano PV/SAN/PE', await page.textContent('.bar.vida .v'), await page.textContent('.bar.san .v'), await page.textContent('.bar.esf .v'), '| NEX box', (await page.textContent('.sboxes .sbv')).trim());
  // rolagem livre
  await page.click('.nav button:has-text("Rolagem Livre")');
  await page.click('button[data-act="fr-add"][data-s="6"]'); await page.click('button[data-act="fr-add"][data-s="6"]'); await page.click('button[data-act="fr-add"][data-s="8"]');
  await page.fill('#frMod', '5'); await page.click('button[data-act="fr-roll"]'); await page.waitForTimeout(500);
  log('livre:', (await page.textContent('.exprbox')).replace(/\s+/g, ' ').trim(), '| histórico', await page.locator('.fr .log .rc').count());
  await shot('free');
  for (const ex of ['1d20', '2d20', '1d20+1d8']) { await page.fill('#frExpr', ex); await page.click('button[data-act="fr-roll"]'); await page.waitForTimeout(300); log('livre', ex, '→ dados:', await page.evaluate(() => [...document.querySelectorAll('.fr .rc.big .die i')].map(i => i.textContent).join(',')), '| último:', await page.locator('.fr .rc.big').count()); }
  // material de apoio
  await page.click('.nav button:has-text("Material de Apoio")');
  await page.click('.toc button:has-text("Relações entre elementos")'); log('diagrama elementos:', await page.locator('.page svg').count());
  await shot('apoio');
  await page.fill('#apoioQ', 'Membrana'); await page.waitForTimeout(500); log('busca Membrana:', await page.locator('.page .acc').count());
  // gaveta sobre a ficha
  await page.click('.nav button:has-text("Agentes")'); await page.click('.agent .nm >> nth=0'); await page.waitForSelector('.sheet');
  await page.click('.top button[data-act="apoio-open"]'); log('gaveta aberta:', await page.locator('#drawer').count()); await page.click('#drawer button[data-act="apoio-close"]');
  // mobile
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  await shot('mobile');
  log('overflow horizontal no celular:', await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  await page.click('.tabs button[data-t="pericias"]'); await page.waitForTimeout(200); await shot('mobile_pericias');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload(); await page.waitForSelector('.agent'); log('fichas após recarregar:', await page.locator('.agent').count());
  log('ERROS:', errors.length ? errors : 'nenhum');
  await browser.close();
})().catch(e => { console.error('FALHA', e); process.exit(1); });
