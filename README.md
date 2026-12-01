[README.md](https://github.com/user-attachments/files/35687441/README.md)
# Ordem Paranormal — Fichas e Mesa Online

Plataforma web para jogar **Ordem Paranormal RPG** em grupo: fichas com cálculo automático (Livro de Regras v1.2 + Sobrevivendo ao Horror), rolador de dados, campanhas em tempo real, combate compartilhado, chat, conteúdo homebrew e administração.

## Onde roda

A plataforma está publicada como uma página (artifact) no claude.ai, com:

- **Banco de dados na nuvem**, persistente e em tempo real (capacidade `db` do artifact).
- **Contas**: as contas Claude das pessoas com quem a página é compartilhada (capacidade `user`). Não há cadastro separado.
- **Presença online** na mesa (capacidade `room`).
- **Downloads** de JSON, PDF e versão para impressão (capacidade `downloads`).

### Dar acesso aos jogadores
No claude.ai, abra a página → **Compartilhar**:
- **Colaborador**: joga (cria fichas, entra e mestra campanhas). É o nível necessário para salvar dados.
- **Editor**: administrador (publica conteúdo global, gerencia campanhas).
- **Leitor**: só visualiza; não consegue salvar.

Jogadores entram numa campanha em **Campanhas → Entrar com código**, usando o código que o mestre vê na mesa.

## Estrutura

```
index.html          página e ordem de carregamento
css/app.css         identidade visual (dossiê da Ordo Realitas)
js/data.js          conteúdo de regras (gerado a partir dos livros)
js/rules.js         MOTOR DE REGRAS — puro, sem interface (testável em Node)
js/dice.js          rolador (crypto.getRandomValues, sem viés)
js/store.js         persistência: nuvem (db) com fallback local
js/app-core.js      navegação, tela inicial, criação por etapas, bandeja de dados
js/sheet.js         ficha (8 abas), ataques, rituais, inventário, impressão/PDF
js/campaign.js      campanhas, mesa do jogador, Sou o Mestre / Escudo do Mestre, pedidos, homebrew, admin
js/support.js       Material de Apoio (compêndio + gaveta)
js/compendio.js     textos do Material de Apoio (resumos próprios com fonte)
js/freeroll.js      Rolagem Livre
js/icons.js         ícones, símbolos dos elementos, biblioteca de imagens e envio de imagens (assets)
js/descricoes.js    textos explicativos próprios: perícias, resistências, proficiências, origens e trilhas
js/edit.js          edição de habilidades, poderes, rituais, itens, modificações e maldições
img/                logo C.R.I.S. PRO, emblema e símbolos dos cinco elementos (arquivos enviados, sem alteração de desenho)
tests/rules.test.js testes dos cálculos (node tests/rules.test.js)
```

## Caminhos do banco e permissões

| Caminho | Conteúdo | Quem grava |
|---|---|---|
| `pcs/{uid}/sheets/{cid}` | fichas | só o dono (regra `{self}`) |
| `pcs/{uid}/ev/{id}` | rolagens, chat e atividade publicados pelo usuário | só o autor |
| `pcs/{uid}/hb/{id}` | homebrew pessoal | só o dono |
| `pcs/{uid}/joins/{campId}` | campanhas em que entrou | só o dono |
| `gm/{uid}/camps/{campId}` | campanha: combate, NPCs, histórico | só o mestre |
| `data/users/{uid}/…` | rolagens ocultas, notas privadas do mestre, histórico da Rolagem Livre | privado (nem o dono da página lê) |
| `rost/{campId}/m/{uid}` | participação (personagem, iniciativa) | colaboradores |
| `req/{campId}/r/{id}` | pedidos do mestre para alterar fichas | colaboradores; aplicados pela ficha do jogador |
| `codes/{code}`, `idx/{campId}` | convites e índice | colaboradores |
| `content/{id}` | conteúdo global | só Editores/dono |

Regras declaradas na página:
```json
{"db":{"rules":[
 {"path":"pcs","read":"view","write":"owner"},{"path":"pcs/{self}","read":"view","write":"interact"},
 {"path":"gm","read":"view","write":"owner"},{"path":"gm/{self}","read":"view","write":"interact"},
 {"path":"content","read":"view","write":"admin"}]},
 "user":{"scopes":["profile"]},"room":{},"downloads":true,"assets":{"upload":"interact"}}
```

O mestre **não grava** na ficha do jogador: ele envia um pedido; a ficha do jogador aplica automaticamente se o jogador permitir (Configurações → "Permitir que o mestre altere…"), senão pede confirmação.

## Limitações conhecidas (honestas)

- **Rolagens geradas no navegador**, não num servidor: a página não tem backend próprio. Elas usam gerador criptográfico, ficam gravadas com horário num caminho que só o autor escreve e aparecem em tempo real para o mestre, mas alguém com ferramentas de desenvolvedor poderia forjar um resultado.
- Pedidos do mestre só são aplicados quando o jogador está com a plataforma aberta.
- `rost`, `req` e `codes` aceitam escrita de qualquer colaborador (a regra de acesso é por caminho, não por campanha); o app filtra pedidos que não vêm do mestre.
- Descrições de poderes e rituais são **resumos**; o texto integral está nos livros. Valores mecânicos (PV, PE, SAN, custos, DT, dano, alcance etc.) foram conferidos nos PDFs.
- Itens amaldiçoados do livro-base: catálogo de maldições (nomes, elemento, efeito de categoria); itens especiais devem ser cadastrados como homebrew.
- Regras opcionais com efeito automático: Jogando sem Sanidade (PD), Contagem de munição, Ferimentos debilitantes (registro). As demais ficam como interruptores e campos manuais.
- Teto do banco: 25 mil documentos por página. O app apaga eventos antigos (mantém ~150 por usuário/campanha).

## Migração futura para Next.js + Supabase

O motor (`rules.js`, `dice.js`, `data.js`) é independente da interface e do armazenamento. Para migrar: reimplementar `store.js` com o cliente Supabase (mesmas funções), criar tabelas espelhando os caminhos acima com RLS equivalente às regras, e mover a geração de rolagens para uma Edge Function (resolve a limitação de rolagens no cliente).

## Testes

```
node tests/rules.test.js    # 34 testes do motor de regras
```
Testes de ponta a ponta (Playwright) cobriram: criação pelo assistente, cálculos de PV/PE/SAN/Defesa/carga, dano e cura, rolagens, perícias, inventário, ataque, conjuração com custo, poderes, subida de NEX, persistência após recarregar, layout de celular e o fluxo multiplayer (mestre e jogador em abas separadas: convite, iniciativa, rolagens compartilhadas, NPC oculto, rolagem oculta, pedido de dano aplicado na ficha, chat, bloqueio de escrita no caminho do mestre).

## Imagens
Retratos, imagens de itens, símbolos de rituais e imagens de habilidades são enviados ao armazenamento online da página (capacidade `assets`, liberada para Colaboradores) e a ficha guarda só a referência `/_blob/<id>`. Também há uma biblioteca de símbolos próprios (sigilos dos elementos e ícones de itens). Sem armazenamento disponível, a imagem é guardada reduzida dentro da ficha.

## Edição de elementos (oficial × personalizado)
- Rituais, poderes e habilidades de classe/trilha do livro: a edição fica guardada **só na ficha** (`ov` / `abilOv`). A biblioteca oficial nunca é alterada; "Restaurar original" apaga a sobreposição. Efeitos automáticos oficiais continuam valendo.
- Itens do catálogo viram cópias na ficha; editar marca o item como "Editado nesta ficha" e "Restaurar original" recarrega os dados do catálogo mantendo quantidade, modificações e maldições.
- Modificações e maldições oficiais: o texto pode ser editado por item; efeitos numéricos próprios são criados como **modificação/maldição personalizada** (Conteúdo), que pode ser editada e excluída.
- Toda janela de edição tem Salvar, Cancelar, Excluir (remove da ficha) e, quando cabe, Restaurar original.

## Rolagens
Cada solicitação gera um único evento (`rid`), publicado uma vez; a bandeja é desenhada a partir do histórico local (o resultado novo não é inserido de novo) e cliques repetidos no mesmo botão em menos de 350 ms são ignorados. O registro da mesa descarta eventos com o mesmo `rid`.

## Criação de personagem
Etapas: Identificação → Campanha → Origem → Classe → Trilha → Atributos → Perícias → Revisão. A etapa Trilha some para o Mundano.
- NEX inicial automático: 5% para Combatente, Especialista e Ocultista; 0% para Mundano e Sobrevivente (1º estágio).
- Origem e trilha são confirmadas numa janela de detalhes ("Escolher esta origem/trilha").
- Perícias da origem e as fixas da classe são treinadas automaticamente (`skills[id].auto`), sem contar em dobro; trocar a origem/classe desfaz só o que foi automático.
- Patente: automática pelos PP ou escolhida no Inventário (`patenteOverride`), com aviso quando faltam PP.

## Recursos desta versão
- Rolagem de perícia em janela: escolha outro atributo só para aquela rolagem (registrado no histórico como "Atributo: X (trocado)").
- Rituais organizados por Elemento → Círculo (recolhíveis, com os símbolos), mais a categoria **Variáveis** (rituais de vários elementos e poderes de elemento escolhido), sem imagem obrigatória.
- Limite de rituais calculado (`R.ritualBudget`): ocultista 3 + 1 por NEX (ou +2 por patente), Aprender Ritual até Intelecto, Graduado (Saber Ampliado e Grimório), trilhas que ensinam rituais, ajuste manual.
- Pontos temporários de PV/PE/SAN (botão +): gastos primeiro, não mudam o máximo; ao receber de novo, escolha entre ficar com o maior ou somar.
- Pentagrama: imagem original (`img/pentagrama.png`) com os números sobrepostos e brilho verde.
- Link do mapa na campanha (`mapUrl`), definido pelo mestre e aberto pelos jogadores na ficha e na mesa.
- Cores dos graus: treinado verde, veterano rosa, expert azul.

## Android
O projeto do aplicativo está na pasta `android/` (veja `android/README-ANDROID.md`). Ele abre esta mesma plataforma publicada, com os mesmos dados e contas.
