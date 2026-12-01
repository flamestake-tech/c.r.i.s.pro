/* Material de Apoio — resumo próprio para consulta rápida. Não substitui os livros.
   LR = Ordem Paranormal RPG, Livro de Regras v1.2 · SaH = Sobrevivendo ao Horror. Páginas impressas. */
(function (g) {
  const C = [
    { id: 'basicas', n: 1, title: 'Regras Básicas', topics: [
      { id: 'atributos', title: 'Atributos', src: 'LR p.14–15', body: [
        ['p', 'Cinco atributos medem as capacidades básicas: <b>Agilidade (AGI)</b>, <b>Força (FOR)</b>, <b>Intelecto (INT)</b>, <b>Presença (PRE)</b> e <b>Vigor (VIG)</b>. 1 é a média humana; 2–3 acima da média; 4–5 extraordinário; 0 abaixo da média.'],
        ['ul', ['AGI: base de Acrobacia, Crime, Furtividade, Iniciativa, Pilotagem, Pontaria e Reflexos; entra na Defesa.', 'FOR: base de Atletismo e Luta; somada ao dano corpo a corpo e de arremesso; define a carga (5 espaços por ponto).', 'INT: base de Atualidades, Ciências, Investigação, Medicina, Ocultismo, Profissão, Sobrevivência, Tática e Tecnologia; dá perícias treinadas extras e limita rituais aprendidos.', 'PRE: base de Adestramento, Artes, Diplomacia, Enganação, Intimidação, Intuição, Percepção, Religião e Vontade; dá PE por NEX.', 'VIG: base de Fortitude; dá PV por NEX (aumentos são retroativos).']],
        ['p', '<b>Criação:</b> todos começam em 1; distribua 4 pontos (pode baixar um atributo a 0 para ganhar +1). Máximo inicial 3. Aumentos de atributo em NEX 20%, 50%, 80% e 95% (máximo 5).'],
        ['opt', 'NEX 0% (Mundano, LR p.171) e Sobrevivente (SaH p.30) recebem apenas 3 pontos.'] ] },
      { id: 'testes', title: 'Testes e rolagens', src: 'LR p.14, 39–40, cap. 4', body: [
        ['p', 'Role <b>1d20 por ponto do atributo</b> e use o <b>maior</b> resultado. Com atributo 0, role 2d20 e use o <b>menor</b>. Some o bônus da perícia e compare com a <b>DT</b>: igual ou maior é sucesso.'],
        ['p', '<b>+O / –O</b>: dados extras ou a menos no teste (o “O” representa um d20).'],
        ['table', [['Dificuldade', 'DT'], ['Fácil', '5'], ['Média', '10'], ['Difícil', '15'], ['Muito difícil', '20'], ['Formidável', '25']]],
        ['p', '<b>Escolher 20</b>: sem consequência para falha e com tempo de sobra, considere o resultado 20 (leva vinte vezes mais tempo; não é sucesso automático).'] ] },
      { id: 'pericias', title: 'Perícias', src: 'LR p.39–41', body: [
        ['table', [['Grau', 'Bônus'], ['Destreinado', '+0'], ['Treinado', '+5'], ['Veterano', '+10'], ['Expert', '+15']]],
        ['ul', ['<b>Somente treinada</b>: sem treino, você não pode usar a perícia.', '<b>Carga</b>: aplica a penalidade de carga (sobrecarregado –5; proteção pesada –5).', '<b>Kit</b>: sem o kit de perícia exigido, –5 no teste.', 'O mestre pode trocar o atributo de um teste quando fizer sentido.']] ] },
      { id: 'opostos', title: 'Testes opostos', src: 'LR cap. 4', body: [
        ['p', 'Quando personagens competem, cada um faz seu teste; o maior resultado vence. <b>Empate: rolem de novo.</b> Um teste pode ser comum e oposto ao mesmo tempo (todos contra uma DT; entre os que passam, vence o maior).'] ] },
      { id: 'resistencia', title: 'Testes de resistência', src: 'LR p.78 e cap. 4', body: [
        ['p', 'Fortitude, Reflexos e Vontade são os testes de resistência: evitam ou reduzem efeitos nocivos. A DT vem do efeito.'],
        ['ul', ['<b>Fortitude</b> (VIG): doenças, venenos, fôlego.', '<b>Reflexos</b> (AGI): armadilhas, explosões, fintas.', '<b>Vontade</b> (PRE): intimidação, efeitos mentais, conjurar sob pressão.']],
        ['p', '<b>DT das suas habilidades</b> = 10 + seu limite de PE + o atributo indicado (ex.: “DT Agi”).'],
        ['p', 'Resultados comuns: <i>anula</i>, <i>parcial</i> (efeito menor), <i>reduz à metade</i> (aplicado antes da resistência a dano), <i>desacredita</i>.'] ] },
      { id: 'combate', title: 'Combate', src: 'LR p.84–88', body: [
        ['p', 'Role <b>Iniciativa</b>; cada rodada todos agem na ordem. Surpreendidos não agem na primeira rodada.'],
        ['p', 'No seu turno: <b>uma ação padrão e uma de movimento</b>, <b>ou duas de movimento</b>, <b>ou uma completa</b>. Ações livres e reações não têm limite fixo.'],
        ['ul', ['<b>Agredir</b>: ataque corpo a corpo (Luta) em alvo adjacente ou à distância (Pontaria) no alcance — até o dobro com –5. Atirar em quem está em corpo a corpo: –O.', '<b>Manobras</b> (corpo a corpo, teste oposto de Luta): agarrar, derrubar, desarmar, empurrar, quebrar, atropelar.', '<b>Investida</b> (completa): até o dobro do deslocamento em linha reta e ataque com +O; –5 na Defesa até o próximo turno.', '<b>Mirar</b> (movimento, treinado em Pontaria): anula o –O contra alvo em corpo a corpo.', '<b>Golpe de misericórdia</b> (completa): crítico automático em indefeso; chance de morte instantânea.', '<b>Atrasar</b>: age mais tarde na ordem até 0 menos seu bônus de Iniciativa.']] ] },
      { id: 'defesa', title: 'Defesa, esquiva e bloqueio', src: 'LR p.36, 88', body: [
        ['p', '<b>Defesa = 10 + AGI</b> + modificadores (proteções, habilidades, condições). É a DT para acertar você.'],
        ['p', 'Ações especiais de defesa — <b>uma por rodada</b>, declaradas antes do inimigo rolar:'],
        ['ul', ['<b>Bloqueio</b> (treinado em Fortitude): contra ataque corpo a corpo, recebe RD igual ao seu bônus de Fortitude.', '<b>Esquiva</b> (treinado em Reflexos): soma seu bônus de Reflexos à Defesa contra o ataque.', '<b>Contra-ataque</b> (treinado em Luta): se um ataque corpo a corpo errar você, ataque o atacante.']] ] },
      { id: 'dano', title: 'Dano, críticos e proteção', src: 'LR p.54–62, 88, 312', body: [
        ['p', '<b>Crítico</b>: o d20 escolhido igual ou acima da margem de ameaça da arma (20, 19 ou 18). Multiplique <b>só os dados</b> de dano pelo multiplicador (x2, x3, x4); bônus e dados extras (ex.: Ataque Furtivo) não multiplicam.'],
        ['p', '<b>Resistência a dano (RD)</b>: reduz o dano sofrido. Ordem: teste de resistência (metade) primeiro, depois RD. Divisões arredondam para baixo.'],
        ['p', '<b>Dano massivo</b>: sofrer de uma vez metade ou mais dos PV totais sem cair a 0 exige Fortitude (DT 15 +2 a cada 10 de dano); falha = 0 PV.'],
        ['p', '<b>Dano não letal</b>: soma para inconsciência, não para morrendo; com arma letal, –5 no ataque.'],
        ['table', [['Proteção', 'Defesa', 'Notas'], ['Leve', '+5', 'cat. I, 2 espaços'], ['Pesada', '+10', 'RD 2 (balístico, corte, impacto, perfuração); –5 em perícias de carga; cat. II, 5 espaços'], ['Escudo', '+2', 'acumula com proteção; conta como pesada para proficiência']]],
        ['p', 'Sem proficiência: arma –OO no ataque; proteção –OO em testes de FOR e AGI.'] ] },
      { id: 'recursos', title: 'Pontos de Vida, Esforço e Sanidade', src: 'LR p.23, 36', body: [
        ['ul', ['<b>PV</b>: dano físico; definidos por classe e Vigor.', '<b>PE</b>: energia para habilidades e rituais; com 0 você não ativa habilidades com custo.', '<b>SAN</b>: resiliência mental; dano mental reduz a Sanidade.', '<b>Limite de PE</b> por turno = NEX/5 (1 a 20). Sempre pode usar ao menos uma habilidade em seu custo mínimo.', '<b>Temporários</b> somam-se aos atuais mesmo acima do máximo, são gastos primeiro e somem no fim da cena.', 'Recuperação nunca passa do máximo (dormir, relaxar, habilidades, itens).']],
        ['opt', 'Jogando sem Sanidade (SaH p.104): PE e SAN viram Pontos de Determinação (PD).'] ] },
      { id: 'morte', title: 'Morte, insanidade e condições', src: 'LR p.88, 310', body: [
        ['ul', ['<b>Machucado</b>: metade ou menos dos PV totais (pré-requisito de certos efeitos).', '<b>Morrendo</b>: a 0 PV fica inconsciente e morrendo. Iniciar <b>três turnos morrendo</b> na mesma cena = morte. Encerra com Medicina DT 20 ou efeitos específicos; curar 1 PV encerra a inconsciência.', '<b>Perturbado</b>: menos da metade da SAN; na primeira vez na cena, um efeito de insanidade (interpretação).', '<b>Enlouquecendo</b>: SAN 0; três turnos assim na mesma cena = insano (vira NPC). Encerra com Diplomacia DT 20 ou cura de 1+ SAN.', '<b>Perdas permanentes</b>: conjurar rituais pode custar SAN permanente; ao Transcender você não ganha a SAN daquele NEX.']],
        ['p', 'Condições terminam no fim da cena, salvo indicação. Condições com o mesmo efeito não se acumulam: vale a mais severa. Veja a aba <b>Condições</b> da ficha para a lista completa.'] ] },
    ] },
    { id: 'interludio', n: 2, title: 'Interlúdios', topics: [
      { id: 'oque', title: 'O que são', src: 'LR p.92', body: [
        ['p', 'Cenas de pausa entre investigação e ação: descansar, acalmar os ânimos, revisar pistas e planejar. O mestre define início e fim; não há duração fixa em horas.'],
        ['ul', ['Cada personagem faz <b>até DUAS ações</b> de interlúdio.', 'Ao relento e sem acampamento não há interlúdio.', 'Forçar muitos interlúdios pode aumentar a urgência das próximas investigações.']] ] },
      { id: 'acoes', title: 'Ações de interlúdio', src: 'LR p.92–93', body: [
        ['table', [['Ação', 'Efeito', 'Limite'],
          ['Alimentar-se', 'Escolha um prato: <b>favorito</b> (+2 SAN se relaxar), <b>nutritivo</b> (melhora a recuperação de PV ao dormir em um passo), <b>energético</b> (idem para PE), <b>rápido</b> (+5 em revisar caso).', '1 refeição por interlúdio'],
          ['Dormir', 'Recupera PV e PE iguais ao seu limite de PE, conforme a condição: precária (metade), normal, confortável (dobro), luxuosa (triplo).', '1 vez'],
          ['Exercitar-se', '+1d6 em um teste de AGI, FOR ou VIG até o fim da missão.', 'acumula até seu Vigor; 1 bônus por teste'],
          ['Ler', '+1d6 em um teste de INT ou PRE até o fim da missão.', 'acumula até seu Intelecto; 1 bônus por teste'],
          ['Manutenção', 'Conserta um item quebrado (PV dele ao máximo).', '—'],
          ['Relaxar', 'Como dormir, mas recupera SAN. +1 SAN para todos por participante extra.', '1 vez'],
          ['Revisar caso', 'Revisa uma cena de investigação com uma perícia; se passar, recebe uma pista complementar.', 'repetível']]],
        ['p', 'A condição de descanso depende do limite de crédito e do lugar.'],
        ['opt', 'SaH (p.94) traz regras extras de Fabricação em Campo e Vida Além da Ordem. Em “Jogando sem Sanidade”, dormir recupera só PV e relaxar recupera PD.'] ] },
    ] },
    { id: 'elementos', n: 3, title: 'Elementos do Outro Lado', topics: [
      { id: 'entidades', title: 'As cinco entidades', src: 'LR p.98, 117–118', body: [
        ['ul', ['<b>Sangue</b> — a entidade do sentimento: fortalece o corpo, aguça sentidos, manipula emoções.', '<b>Morte</b> — a entidade da espiral do tempo: afeta a energia vital e distorce o tempo.', '<b>Conhecimento</b> — a entidade da consciência: afeta a mente, revela e esconde.', '<b>Energia</b> — a entidade do caos: luz, eletricidade, fogo, frio e probabilidades.', '<b>Medo</b> — o elemento mais misterioso: afeta a relação do Outro Lado com a Realidade.']] ] },
      { id: 'relacoes', title: 'Relações entre elementos', src: 'LR p.118', diagram: true, body: [
        ['p', 'Cada elemento é <b>efetivo contra</b> outro (o “opressor”):'],
        ['ul', ['Sangue é efetivo contra Conhecimento.', 'Conhecimento é efetivo contra Energia.', 'Energia é efetivo contra Morte.', 'Morte é efetivo contra Sangue.', 'Medo é neutro: não é efetivo contra nenhum e nenhum é efetivo contra ele.']],
        ['p', '<b>Ritual contra criatura</b>: se o ritual é do elemento opressor ao da criatura, ela sofre <b>–OO</b> no teste de resistência; se é do mesmo elemento, ela recebe <b>+OO</b>.'],
        ['p', '<b>Afinidade</b> (LR p.114): +OO contra efeitos do seu elemento e –OO contra efeitos do elemento opressor a ele. Não existe afinidade com Medo.'] ] },
      { id: 'rituais', title: 'Rituais e elementos', src: 'LR p.119–121', body: [
        ['ul', ['Custo por círculo: 1º 1 PE · 2º 3 PE · 3º 6 PE · 4º 10 PE.', 'Exigem gestos e componentes ritualísticos do elemento (exceto Medo). Proteção leve = condição ruim; pesada = terrível.', '<b>Custo do Paranormal</b>: ao conjurar (exceto Medo), Ocultismo DT 20 + custo; falha: perde SAN igual ao custo; falha por 5+: –1 SAN permanente.', '<b>Medo</b>: só Marcados conjuram (todos os PJs são). Perde SAN igual ao custo e 1 SAN permanente (discente 2, verdadeiro 3).']] ] },
    ] },
    { id: 'membrana', n: 4, title: 'A Membrana', topics: [
      { id: 'oque', title: 'O que é', src: 'LR p.95–96', body: [
        ['p', 'A Membrana separa a Realidade do Outro Lado. Não é física: é como uma névoa densa em labirinto entre as duas dimensões. Intacta, as entidades raramente atravessam.'],
        ['p', '<b>O Medo a enfraquece</b>: massacres, rituais macabros e até ficção — lendas urbanas, filmes de terror, conspirações. Existe uma camada universal (o mundo todo) e planos locais, que podem estar danificados mesmo com a camada universal boa.'],
        ['p', 'Sinais de Membrana danificada: neblina atípica, anomalias sensoriais, temperaturas inconsistentes, tempo distorcido, alucinações compartilhadas. Enfraquecida é um atalho entre dimensões, não uma abertura; uma “fenda” sem Membrana seria o fim do mundo.'],
        ['p', '<b>Origem do paranormal</b>: toda área enfraquecida tem uma origem (objeto, símbolo, história ou memória) que mantém a ponte. A Membrana só se recupera depois que todas as origens da área são destruídas — por isso as missões investigam a origem, não só a criatura.'] ] },
      { id: 'estados', title: 'Estados da Membrana', src: 'LR p.96–97', body: [
        ['table', [['Estado', 'Efeito'],
          ['Intacta', 'Nenhuma manifestação: sem rituais, criaturas ou poderes paranormais. Se o paranormal invade, vira estável.'],
          ['Estável', 'Nenhuma criatura se manifesta (mas pode invadir vinda de fora). Só rituais de 1º círculo, sem discente/verdadeiro; rituais de Medo não funcionam. Recuperar de danificada leva muitos anos.'],
          ['Danificada', 'O estado comum das missões: todas as regras normais; criaturas até 300 VD se manifestam.'],
          ['Arruinada', 'Rituais saem na versão Verdadeira sem custo extra; qualquer criatura se manifesta, com +10 em ataques, +2 dados de dano e RD 10; todos sofrem 1d6 de dano mental no início de cada cena.'],
          ['Rompida', 'Hipotética, nunca registrada: sem regras.']]] ] },
    ] },
    { id: 'opcionais', n: 5, title: 'Regras opcionais', topics: [
      { id: 'lista', title: 'Quais existem', src: 'LR p.171–174; SaH p.98–119', body: [
        ['p', 'Regras opcionais só valem se o grupo combinar. Na plataforma, ative-as nas Configurações da ficha.'],
        ['ul', ['Personagens de NEX 0% — classe Mundano (LR p.171).', 'Contagem de munição (LR p.174).', 'NEX & Experiência (SaH p.98).', 'Jogando sem Sanidade (SaH p.104).', 'Ferimentos Debilitantes (SaH p.105).', 'Jogando sem Mapa (SaH p.106).', 'Evolução por Patentes (SaH p.108).', 'Os Limites da Compreensão Humana (SaH p.113).', 'Conjuração Complexa, Rituais Desconhecidos e Desastres Paranormais (SaH p.114–117).', 'Combate Narrativo (SaH p.119).']] ] },
    ] },
  ];
  g.OP_COMPENDIO = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
