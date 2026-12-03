# Auditoria de conteúdo — C.R.I.S. PRO

Gerado em 01/12/2026. Fonte central: `js/revisao.js` (aplicada sobre `js/data.js` ao carregar).

## Como a revisão funciona

- Cada conteúdo oficial recebe um bloco revisado com descrição, como usar, efeito, duração, limitações, usos e fonte (livro e página impressa).
- Os textos foram escritos com palavras próprias a partir do livro, com os valores, dados, ações, custos, DTs e durações preservados.
- O texto revisado aparece em todos os lugares que usam o conteúdo, inclusive itens que já estavam no inventário das fichas, porque a janela de detalhes busca o texto na fonte central e não na cópia salva.
- Nenhum dado de usuário é alterado: fichas, campanhas, conteúdo personalizado e edições feitas nas fichas continuam como estavam. Por isso não foi preciso backup do banco; o arquivo `js/data.js` original permanece intacto.

## Situação por categoria

| Categoria | Quantidade | Situação | Observação |
|---|---|---|---|
| Itens paranormais (LR + SaH) | 16 | revisado | 1 item novo (Medidor de estabilidade da Membrana) |
| Itens amaldiçoados especiais (LR + SaH) | 47 | revisado | 28 itens do LR que faltavam foram cadastrados |
| Maldições de armas, proteções e acessórios (LR) | 35 | revisado |  |
| Rituais | 98 | pendente (lote 2) |  |
| Poderes (classe, gerais, paranormais) | 140 | pendente (lote 3) |  |
| Habilidades de classe | 16 | pendente (lote 3) |  |
| Trilhas e habilidades de trilha | 27 trilhas | pendente (lote 4) |  |
| Origens e poderes de origem | 46 | pendente (lote 4) |  |
| Armas | 48 | pendente (lote 5) |  |
| Proteções | 3 | pendente (lote 5) |  |
| Modificações de armas, proteções e acessórios | 20 | pendente (lote 5) |  |
| Equipamentos gerais, utensílios, vestimentas e munições | 69 | pendente (lote 5) |  |
| Perícias | 28 | pendente (lote 6) |  |
| Condições | 38 | pendente (lote 6) |  |
| Criaturas (bestiário) | 67 | números de ficha extraídos; descrições não reproduzidas | páginas convertidas para a numeração impressa |

## Pontos sinalizados para conferência

- `p:medidor_membrana`: O LR não informa categoria nem espaços deste item (ele não aparece na Tabela 3.10). A plataforma usa categoria II e 1 espaço só para o cálculo de limite; ajuste com o mestre.
- `c:tablet_saber`: A tabela do SaH chama o item de "Tablet do saber custoso" e o texto, de "Tábula do Saber Custoso".
- `c:fuzil_alheio`: Estatísticas de dano, crítico e alcance: use as do fuzil de precisão do LR.

## Lacunas encontradas (ainda não cadastradas)

- Modificações paranormais do SaH (ex.: Lente de Revelação, para câmeras de aura): ainda não existem na plataforma.
- Aliados e NPCs oficiais: ainda não foram levantados.
