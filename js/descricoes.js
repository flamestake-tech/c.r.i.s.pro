/* Textos explicativos da plataforma (perícias, resistências, proficiências, origens e trilhas).
   Escritos com palavras próprias a partir do Livro de Regras (LR) e de Sobrevivendo ao Horror (SaH):
   os valores mecânicos (DTs, penalidades, ações) seguem os livros; a prosa não reproduz o texto original. */
(function (g) {
  'use strict';
  const S = {};
  const sk = (id, desc, uses, notes) => { S[id] = { desc, uses: uses || [], notes: notes || '' }; };
  sk('acrobacia', 'Equilíbrio, agilidade corporal e proezas físicas como rolar, saltar obstáculos e cair sem se machucar.', [
    ['Amortecer queda', 'Veterano, DT 15, reação', 'Ao cair, reduz o dano em 1d6, mais 1d6 a cada 5 pontos acima da DT. Zerando o dano, cai de pé.'],
    ['Equilíbrio', 'DT 10 / 15 / 20', 'Para atravessar piso escorregadio (10), superfície estreita (15) ou muito estreita (20). Um teste por ação de movimento: passando, avança metade do deslocamento; falhando, não avança; falhando por 5+, cai. Pode aceitar –O para avançar o deslocamento todo. Enquanto se equilibra fica desprevenido e, se sofrer dano, testa de novo.'],
    ['Escapar', 'ação completa', 'Livrar-se de amarras. DT = teste de Agilidade de quem amarrou +10 (cordas) ou 30 (algemas).'],
    ['Levantar-se rapidamente', 'Treinado, DT 20', 'Estando caído e com a ação de movimento disponível, levanta como ação livre. Falhando, gasta a ação de movimento e continua caído.'],
    ['Passar por espaço apertado', 'Treinado, DT 25, ação completa', 'Espremer-se por onde só a cabeça passaria; avança metade do deslocamento.'],
    ['Passar por inimigo', 'teste oposto', 'Atravessar o espaço de um inimigo durante o movimento, contra o melhor entre Acrobacia, Iniciativa ou Luta dele. Falhando, o movimento termina. O espaço conta como terreno difícil.'],
  ], 'Sofre penalidade de carga.');
  sk('adestramento', 'Lidar com animais: acalmar, conduzir montarias e dar comandos treinados.', [
    ['Acalmar animal', 'DT 25, ação completa', 'Tranquiliza um animal nervoso ou agressivo.'],
    ['Cavalgar', 'DT 15 / 20', 'Montar é ação de movimento (ou livre com DT 20; falhar por 5+ derruba). Terreno ruim ou obstáculos pequenos DT 15, muito ruim ou obstáculos grandes DT 20; falhar derruba e causa 1d6 de dano. Galopar: ação completa, avança o deslocamento + o resultado do teste em quadrados, em linha reta.'],
    ['Manejar animal', 'DT 15, ação de movimento', 'Faz o animal executar uma tarefa que conhece; também serve como Pilotagem para veículos de tração animal.'],
  ], 'Somente treinada.');
  sk('artes', 'Expressão artística: música, dança, escrita, pintura, atuação e afins.', [
    ['Impressionar', 'oposto à Vontade', 'Passando, +2 em testes de perícias de Presença contra quem foi impressionado na cena; falhando, –2 nesses testes e não pode tentar de novo na cena. Para uma plateia o mestre faz um único teste com o melhor bônus. Leva de minutos a horas.'],
  ], 'Somente treinada.');
  sk('atletismo', 'Força física aplicada: correr, escalar, nadar e saltar.', [
    ['Corrida', 'ação completa', 'Avança o deslocamento + o resultado do teste em quadrados de 1,5 m, em linha reta e fora de terreno difícil. Pode correr por rodadas igual ao Vigor; depois, Fortitude a cada rodada (DT 5 +5 por teste anterior) ou fica fatigado.'],
    ['Escalar', 'DT 10 / 15 / 20 / 25, ação de movimento', 'Apoios para mãos e pés 10, portão ou árvore 15, muro com reentrâncias 20, parede lisa 25. Passando, avança metade do deslocamento; falhando por 5+, cai. –O para avançar tudo. Fica desprevenido e testa de novo ao sofrer dano. Para segurar alguém que cai ao lado: DT da superfície +5.'],
    ['Natação', 'DT 10 / 15 / 20+', 'Água calma, agitada ou tempestuosa. Um teste por rodada (ação de movimento): passando avança metade do deslocamento, falhando boia, falhando por 5+ afunda. Submerso, prende a respiração por rodadas igual ao Vigor; depois Fortitude (DT 5 +5 por teste) ou se afoga. Sofre penalidade de carga.'],
    ['Saltar', 'DT 5 por 1,5 m (longo) ou 15 por 1,5 m (altura)', 'Precisa de 6 m de corrida para impulso; sem ela, DT +5. Faz parte do movimento.'],
  ]);
  sk('atualidades', 'Conhecimentos gerais: política, esportes, entretenimento, notícias.', [
    ['Informação', 'DT 15 / 20 / 25', 'Informação comum 15, específica 20, quase desconhecida 25.'],
  ]);
  sk('ciencias', 'Formação científica: matemática, física, química, biologia e outras áreas.', [
    ['Informação científica', 'DT 20 / 30', 'Questões simples não exigem teste; complexas DT 20; campos experimentais DT 30.'],
  ], 'Somente treinada. Você pode escolher uma área de especialidade para interpretar o personagem, sem efeito mecânico.');
  sk('crime', 'Atividades ilícitas: abrir fechaduras, furtar, esconder objetos e sabotar.', [
    ['Arrombar', 'DT 20 / 25 / 30, ação completa, kit', 'Fechadura comum 20, reforçada 25, avançada 30.'],
    ['Furto', 'DT 20, ação padrão', 'Pega ou planta um objeto. A vítima testa Percepção contra o resultado; passando, percebe a tentativa.'],
    ['Ocultar', 'ação padrão, oposto à Percepção', 'Esconde um objeto no corpo. Quem revistar recebe +10.'],
    ['Sabotar', 'Veterano, DT 20 / 30, kit', 'Desabilita um dispositivo (simples 20, complexo 30) em 1d4+1 ações completas, ou numa ação completa com –O. Falhando por 5+, algo dá errado.'],
  ], 'Somente treinada. Sofre penalidade de carga. Sem kit, –5 em arrombar e sabotar.');
  sk('diplomacia', 'Convencer pessoas com argumentos, lábia e gentileza.', [
    ['Acalmar', 'Treinado, DT 20, ação padrão', 'Um aliado adjacente que esteja enlouquecendo fica com Sanidade 1. DT +5 a cada vez que ele já foi acalmado na cena.'],
    ['Mudar atitude', 'oposto à Vontade, 1 minuto', 'Muda a atitude do NPC em uma categoria (duas se passar por 10+); falhando por 5+, muda uma categoria no sentido contrário. –OO para fazer como ação completa. Uma vez por dia por pessoa.'],
    ['Persuasão', 'DT 20', 'Convence alguém a fazer algo. Pedido custoso –5; perigoso –10 ou falha automática. O mestre pode exigir teste oposto à Vontade.'],
  ], 'Atitudes: prestativo (+5 em persuasão), amistoso, indiferente, inamistoso (–5) e hostil (falha automática).');
  sk('enganacao', 'Blefes, disfarces, mentiras e trapaças.', [
    ['Disfarce', 'Treinado, oposto à Percepção, kit', 'Muda a aparência (sua ou de outra pessoa) em pelo menos 10 minutos. Quem conhece a pessoa imitada recebe +10. Sem kit, –5.'],
    ['Falsificação', 'Veterano, oposto à Percepção', 'Falsifica um documento; documentos complexos ou com assinatura/carimbo específico impõem –OO.'],
    ['Fintar', 'Treinado, ação padrão, oposto a Reflexos', 'Um ser em alcance curto fica desprevenido contra seu próximo ataque até o fim do seu próximo turno.'],
    ['Insinuação', 'DT 20', 'Passa uma mensagem que só o receptor entende; falhando por 5+, ele entende outra coisa. Terceiros podem testar Intuição contra seu resultado.'],
    ['Intriga', 'DT 20 / 30, um dia ou mais', 'Espalha um boato (30 se muito improvável). Quem investigar a origem usa Investigação contra seu resultado.'],
    ['Mentir', 'oposto à Intuição', 'Mentiras muito implausíveis sofrem –OO.'],
  ], 'Usa kit em disfarce.');
  sk('fortitude', 'Vitalidade e resistência física. É um teste de resistência.', [
    ['Resistir', 'DT do efeito', 'Contra venenos, doenças e outros efeitos que exigem vigor.'],
    ['Fôlego', 'DT 5 +5 por teste anterior', 'Para continuar correndo ou sem respirar (veja Atletismo).'],
  ], 'Treinado em Fortitude, você pode usar o Bloqueio (reação contra ataque corpo a corpo: RD igual ao seu bônus em Fortitude).');
  sk('furtividade', 'Ser discreto: esconder-se e seguir alguém sem ser notado.', [
    ['Esconder-se', 'ação livre no fim do turno, oposto à Percepção', 'Quem falhar não o percebe (camuflagem total). Só em lugar onde seja possível se esconder. Movendo-se no turno, –O (ou ande só metade do deslocamento); depois de atacar ou fazer algo chamativo, –OOO.'],
    ['Seguir', 'oposto à Percepção', '–5 em lugares sem esconderijos ou movimento; a vítima recebe +5 se estiver tomando cuidado. Passando, segue até o destino; falhando, é notado no meio do caminho.'],
  ], 'Sofre penalidade de carga.');
  sk('iniciativa', 'Velocidade de reação no início de uma cena de ação.', [
    ['Ordem de turnos', 'sem DT', 'Todos os envolvidos testam Iniciativa no começo da cena de ação e agem do maior para o menor resultado.'],
  ]);
  sk('intimidacao', 'Assustar ou coagir. Todos os usos são efeitos de medo.', [
    ['Assustar', 'Treinado, ação padrão, oposto à Vontade', 'Uma pessoa em alcance curto fica abalada pela cena (não cumulativo); passando por 10+, fica apavorada por 1 rodada e depois abalada.'],
    ['Coagir', 'oposto à Vontade, 1 minuto ou mais', 'Uma pessoa adjacente cumpre uma ordem simples. Ordens perigosas ou contra a natureza dela dão +5 (ou sucesso automático) para ela. Deixa a pessoa hostil a você.'],
  ]);
  sk('intuicao', 'Empatia e "sexto sentido".', [
    ['Perceber mentira', 'oposto à Enganação', 'Descobre se alguém está mentindo.'],
    ['Pressentimento', 'Treinado, DT 20', 'Avalia a índole de uma pessoa ou nota algo estranho numa situação. Indica apenas que há algo anormal; a causa se descobre com Investigação.'],
  ]);
  sk('investigacao', 'Descobrir pistas e informações.', [
    ['Interrogar', 'DT 20 / 30, de uma hora a um dia', 'Informações gerais sem teste; restritas DT 20; confidenciais ou perigosas DT 30.'],
    ['Procurar', 'DT 15 / 20 / 30', 'Item discreto 15, escondido 20, muito bem escondido 30. Leva de uma ação completa a um dia. Também serve para pesquisar informações públicas na internet.'],
  ]);
  sk('luta', 'Ataques corpo a corpo.', [
    ['Ataque corpo a corpo', 'contra a Defesa do alvo', 'Acertando, causa o dano da arma + sua Força (armas corpo a corpo e de arremesso). Regras completas no capítulo de combate.'],
  ], 'Treinado em Luta, você pode contra-atacar: se um ataque corpo a corpo contra você errar, pode atacar de volta (reação).');
  sk('medicina', 'Tratar ferimentos, doenças e venenos.', [
    ['Primeiros socorros', 'DT 20, ação padrão', 'Um personagem adjacente morrendo e inconsciente perde essas condições e fica com 1 PV. DT +5 a cada estabilização na cena.'],
    ['Cuidados prolongados', 'Veterano, DT 20, interlúdio', 'Trata até uma pessoa por ponto de Intelecto: elas recuperam o dobro de PV pela ação dormir.'],
    ['Necropsia', 'Treinado, DT 20 (+10 causas raras), 10 minutos', 'Determina causa e momento aproximado da morte.'],
    ['Tratamento', 'Treinado, DT do efeito, ação completa', 'O paciente recebe +5 no próximo teste de Fortitude contra a doença ou veneno.'],
  ], 'Exige kit (sem ele, –5). Em si mesmo, –O.');
  sk('ocultismo', 'Estudo do paranormal: criaturas, itens amaldiçoados, rituais e fenômenos.', [
    ['Identificar criatura', 'DT da Presença Perturbadora, ação completa', 'Descobre uma característica (poder ou vulnerabilidade) e mais uma a cada 5 pontos acima da DT. Falhando por 5+, tira uma conclusão errada.'],
    ['Identificar item amaldiçoado', 'DT 20, ação de interlúdio', 'Descobre os poderes ou o ritual do item; –OO para fazer numa ação completa.'],
    ['Identificar ritual', 'DT 10 +5 por círculo, reação', 'Reconhece o ritual que alguém está conjurando.'],
    ['Informação', 'DT 20 / 30', 'Questões simples sem teste; complexas 20; mistérios 30.'],
  ], 'Somente treinada. Também é a perícia do Custo do Paranormal ao conjurar (DT 20 + custo em PE). Ser treinado não significa saber conjurar.');
  sk('percepcao', 'Notar coisas com os sentidos.', [
    ['Observar', 'DT 15 a 30', 'Ver coisas difíceis (15) até quase invisíveis (30). Contra quem se esconde, a DT é o teste de Furtividade/Crime dele. Ler lábios DT 20.'],
    ['Ouvir', 'DT 0 / 15 / +5', 'Conversa próxima 0, sussurros 15, através de porta +5. Dormindo, –OO (sucesso acorda). Perceber seres invisíveis: DT 20 ou Furtividade dele +10, o maior.'],
  ]);
  sk('pilotagem', 'Conduzir veículos terrestres e aquáticos.', [
    ['Pilotar', 'ação de movimento; DT 15 / 25', 'Situações comuns sem teste; ruins DT 15 por turno; terríveis DT 25 por turno. Veterano pilota também veículos aéreos.'],
  ], 'Somente treinada.');
  sk('pontaria', 'Ataques à distância.', [
    ['Ataque à distância', 'contra a Defesa do alvo', 'Acertando, causa o dano da arma (armas de disparo e de fogo não somam Força).'],
  ]);
  sk('profissao', 'Uma profissão específica (advogado, engenheiro, jornalista…), combinada com o mestre.', [
    ['Testes da profissão', 'definidos com o mestre', 'Use para tarefas ligadas ao ofício.'],
    ['Rendimentos', 'sem teste', 'Começa cada missão com um item extra: categoria I (treinado), II (veterano) ou III (expert).'],
  ], 'Somente treinada.');
  sk('reflexos', 'Reação rápida. É um teste de resistência.', [
    ['Resistir', 'DT do efeito', 'Contra armadilhas, explosões e efeitos que exigem reação rápida.'],
    ['Evitar fintas', 'oposto à Enganação', 'Resiste a fintas.'],
  ], 'Treinado em Reflexos, você pode usar a Esquiva (reação: soma seu bônus em Reflexos na Defesa contra um ataque).');
  sk('religiao', 'Teologia e religiões do mundo.', [
    ['Acalmar', 'DT 20', 'Funciona como o uso acalmar de Diplomacia.'],
    ['Informação', 'DT 10 / 20 / 30', 'Mitos, profecias, relíquias: simples 10, complexas 20, mistérios 30.'],
    ['Rito', 'Veterano, DT 20', 'Conduz uma cerimônia religiosa.'],
  ], 'Somente treinada.');
  sk('sobrevivencia', 'Guiar-se em regiões selvagens e evitar perigos da natureza.', [
    ['Acampamento', 'Treinado, DT 15 / 20 / 25', 'Campo aberto 15, mata fechada 20, regiões extremas 25 (–5 cumulativo por aridez ou clima ruim). Passando, o grupo pode alimentar-se e dormir ao relento.'],
    ['Identificar animal', 'Treinado, DT 20, ação completa', 'Identifica um animal exótico.'],
    ['Orientar-se', 'um teste por dia', 'Passando, avança normalmente; falhando, metade; falhando por 5+, se perde. O grupo escolhe um guia; treinados podem ajudar.'],
    ['Rastrear', 'Treinado, DT 15 / 20 / 25', 'Grupo grande ou solo macio 15, solo comum 20, solo duro 25; –O com visibilidade ou clima ruim. Um teste por dia, deslocamento à metade, DT +1 por dia desde os rastros.'],
  ]);
  sk('tatica', 'Educação militar.', [
    ['Analisar terreno', 'DT 20, ação de movimento', 'Descobre uma vantagem no campo de batalha, como cobertura, camuflagem ou terreno elevado.'],
    ['Plano de ação', 'Veterano, DT 20, ação padrão', 'Um aliado em alcance médio recebe +5 na Iniciativa; se ficar acima de você e ainda não tiver agido, age logo após seu turno.'],
  ], 'Somente treinada.');
  sk('tecnologia', 'Eletrônica e informática avançadas (uso cotidiano não exige teste).', [
    ['Falsificação', 'Veterano', 'Como em Enganação, para documentos eletrônicos.'],
    ['Hackear', 'DT 15 / 20 / 25, 1d4+1 ações completas', 'Computador pessoal 15, rede profissional 20, grandes servidores 25. –O para fazer numa ação completa. Falhando, só tenta de novo com informação nova; falhando por 5+, pode ser rastreado.'],
    ['Localizar arquivo', 'DT 15 / 20 / 25', 'Computador pessoal (ação completa), rede pequena (1d4+1 ações), rede corporativa (1d6+2 ações).'],
    ['Operar dispositivo', 'DT 15 / 20 / 25, 1d4+1 ações completas, kit', 'Câmeras, fechaduras eletrônicas, alarmes. –O para fazer numa ação completa; sem kit, –5.'],
  ], 'Somente treinada.');
  sk('vontade', 'Determinação. É um teste de resistência.', [
    ['Resistir', 'DT do efeito', 'Contra intimidação, efeitos mentais e rituais que afetam a mente.'],
    ['Conjurar sob pressão', 'veja Rituais', 'Usada para conjurar em condições adversas.'],
  ]);
  const TEST = 'Role uma quantidade de d20 igual ao atributo da perícia e fique com o maior resultado; some o bônus do grau de treinamento (treinado +5, veterano +10, expert +15) e outros modificadores. Com atributo 0, role 2d20 e fique com o menor. Iguale ou supere a DT para passar; em testes opostos, vence o maior resultado.';

  // Resistências e proficiências
  const RES = {
    fortitude: { name: 'Fortitude', text: 'Teste de resistência contra efeitos que exigem vigor, como venenos e doenças, e para manter o fôlego. Rolado com Vigor.', how: 'Quando um efeito pede "Fortitude DT X", role o teste: passando, você evita ou reduz o efeito, conforme a descrição dele.' },
    reflexos: { name: 'Reflexos', text: 'Teste de resistência contra efeitos que exigem reação rápida, como armadilhas e explosões. Rolado com Agilidade.', how: 'Explosivos e muitos rituais pedem "Reflexos DT X": passando, normalmente reduz o dano à metade ou evita o efeito.' },
    vontade: { name: 'Vontade', text: 'Teste de resistência contra efeitos mentais, intimidação e rituais que afetam a mente. Rolado com Presença.', how: 'Quando um efeito pede "Vontade DT X", passe para resistir. Também é usada ao conjurar em condições adversas.' },
    rd: { name: 'Resistência a dano (RD)', text: 'Reduz o dano sofrido de um tipo. Ex.: resistência a corte 5 reduz em 5 todo dano de corte.', how: 'Aplique a redução a cada vez que sofrer dano do tipo indicado. "Dano" sem tipo vale contra todos; "mental" reduz perda de Sanidade causada por dano mental.' },
  };
  const PROF = {
    simples: { name: 'Armas simples', text: 'Armas de manejo fácil, como facas, bastões e revólveres. Todos os personagens são proficientes.' },
    taticas: { name: 'Armas táticas', text: 'Armas de manejo complexo, como espadas e fuzis. Combatentes começam proficientes; outras classes podem obter por poderes.' },
    pesadas: { name: 'Armas pesadas', text: 'Armas destruidoras, como metralhadoras e lança-chamas. Nenhuma classe começa proficiente.' },
    leves: { name: 'Proteções leves', text: 'Proteções que não atrapalham muito os movimentos, como a proteção leve (jaqueta reforçada, colete).' },
    pesada: { name: 'Proteções pesadas', text: 'Proteções robustas, como a proteção pesada e escudos.' },
  };
  const PROF_PEN = { arma: 'Sem proficiência, você sofre –OO nos testes de ataque com a arma.', protecao: 'Usando proteção sem proficiência, você sofre –OO em testes baseados em Força e Agilidade.' };

  // Origens (descrição breve, texto próprio)
  const ORI = {
    academico: 'Pesquisador ou professor que vive entre livros e laboratórios.', agente_saude: 'Profissional de saúde acostumado a cuidar de feridos sob pressão.', amnesico: 'Alguém que perdeu a memória e não sabe quem era antes do primeiro contato com o paranormal.',
    artista: 'Músico, ator, escritor ou pintor que usa a arte para se expressar e convencer.', atleta: 'Esportista com o corpo treinado para desempenho físico.', chef: 'Cozinheiro profissional cujas refeições fortalecem o grupo.',
    criminoso: 'Alguém que viveu à margem da lei e conhece seus atalhos.', cultista_arrependido: 'Ex-membro de um culto paranormal que abandonou a seita e carrega esse passado.', desgarrado: 'Pessoa que viveu sem rumo ou em situação de rua e aprendeu a resistir.',
    engenheiro: 'Profissional técnico que projeta, constrói e conserta.', executivo: 'Gestor do mundo corporativo, acostumado a decisões rápidas.', investigador: 'Detetive ou perito habituado a reunir pistas.',
    lutador: 'Praticante de luta, de academia ou de rua.', magnata: 'Pessoa muito rica, com recursos para bancar a missão.', mercenario: 'Soldado de aluguel que já viu combate real.',
    militar: 'Ex-integrante das forças armadas, disciplinado e treinado em armas.', operario: 'Trabalhador braçal resistente e prático.', policial: 'Agente da lei treinado para patrulhar e confrontar.',
    religioso: 'Sacerdote, pastor ou devoto que encontra força na fé.', servidor_publico: 'Funcionário público que conhece a burocracia por dentro.', teorico_conspiracao: 'Alguém que sempre desconfiou de tudo e, no fim, estava certo.',
    ti: 'Profissional de tecnologia da informação, à vontade com sistemas e redes.', trabalhador_rural: 'Gente do campo, ligada à terra e aos animais.', trambiqueiro: 'Golpista de lábia afiada que vive de enganar.',
    universitario: 'Estudante curioso, ainda descobrindo seu lugar no mundo.', vitima: 'Sobrevivente de um encontro com o paranormal que entrou para a Ordem por causa dele.',
    amigo_animais: 'Pessoa com um vínculo especial com animais e um companheiro fiel.', astronauta: 'Treinado para ambientes extremos e situações sob pressão.', chef_outro_lado: 'Cozinheiro que prepara pratos com ingredientes paranormais.',
    colegial: 'Estudante do ensino médio envolvido cedo demais com o Outro Lado.', cosplayer: 'Fã que monta fantasias e se transforma em personagens.', diplomata: 'Negociador profissional que sabe acalmar ânimos.',
    explorador: 'Aventureiro acostumado a desbravar lugares remotos.', experimento: 'Alguém modificado por experiências que mexeram com seu corpo.', fanatico_criaturas: 'Obcecado por criaturas paranormais e tudo que se sabe sobre elas.',
    fotografo: 'Quem registra o mundo pelas lentes e nota detalhes que outros perdem.', inventor_paranormal: 'Criador de engenhocas que funcionam com o paranormal.', jovem_mistico: 'Jovem com uma ligação intuitiva com o místico.',
    legista_noite: 'Médico-legista acostumado a examinar corpos de madrugada.', mateiro: 'Conhecedor das matas, trilhas e da vida selvagem.', mergulhador: 'Profissional do fundo das águas, de fôlego treinado.',
    motorista: 'Condutor experiente que tira o grupo de enrascadas ao volante.', nerd_entusiasta: 'Fã de cultura pop e tecnologia, cheio de conhecimento curioso.', profetizado: 'Alguém marcado por uma profecia sobre seu destino.',
    psicologo: 'Profissional da mente que ajuda outros a manter a sanidade.', reporter_investigativo: 'Jornalista que persegue a verdade custe o que custar.',
  };
  // Trilhas (descrição breve, texto próprio)
  const TRI = {
    aniquilador: 'Especialista em uma arma favorita, que domina até transformá-la numa extensão do corpo.', comandante: 'Líder tático que coordena e fortalece os aliados em campo.', guerreiro: 'Mestre do combate corpo a corpo com técnicas de luta refinadas.',
    operacoes_especiais: 'Agente de ação rápida, que age mais vezes e com mais precisão.', tropa_choque: 'Linha de frente resistente, feita para aguentar golpes e proteger o grupo.',
    atirador_elite: 'Atirador preciso, letal a longa distância.', infiltrador: 'Especialista em furtividade e ataques furtivos.', medico_campo: 'Socorrista que mantém o grupo de pé no meio do caos.',
    negociador: 'Mestre da palavra, capaz de resolver situações sem violência.', tecnico: 'Inventor e reparador que melhora equipamentos e improvisa soluções.',
    conduite: 'Ocultista que amplia o alcance e o efeito dos seus rituais.', flagelador: 'Ocultista que paga com o próprio corpo para conjurar além do limite.', graduado: 'Estudioso que conhece mais rituais e os conjura com mais força.',
    intuitivo: 'Ocultista de mente fortalecida, resistente aos efeitos do Outro Lado.', lamina_paranormal: 'Ocultista que combina rituais e combate corpo a corpo.',
    agente_secreto: 'Combatente de missões disfarçadas, com recursos e contatos.', cacador: 'Rastreador de criaturas, que estuda e explora as fraquezas da presa.', monstruoso: 'Combatente que deixa o paranormal transformar o próprio corpo.',
    bibliotecario: 'Especialista em pesquisa que transforma conhecimento em vantagem.', perseverante: 'Especialista que resiste a tudo e se recusa a cair.', muambeiro: 'Especialista em conseguir, montar e modificar equipamentos.',
    exorcista: 'Ocultista que enfrenta possessões e protege os outros do Outro Lado.', possuido: 'Ocultista que convive com uma entidade dentro de si.', parapsicologo: 'Ocultista que estuda a mente para proteger a Sanidade do grupo.',
    durao: 'Sobrevivente resistente, que aguenta mais do que deveria.', esperto: 'Sobrevivente engenhoso, que se vira com o que tem.', esoterico: 'Sobrevivente com uma conexão inicial com o paranormal.',
  };
  g.OP_INFO = { skills: S, TEST, RES, PROF, PROF_PEN, ORI, TRI };
})(typeof globalThis !== 'undefined' ? globalThis : this);
