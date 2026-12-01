# C.R.I.S. PRO — hospedagem própria (Supabase + Google)

O app é estático (HTML/CSS/JS). Na hospedagem própria ele usa **um único banco**, o seu projeto Supabase:

| Recurso | Onde fica |
|---|---|
| Fichas, campanhas, missões, NPCs, criaturas, combates, rolagens | tabela `public.docs` (PostgreSQL) |
| Login | Supabase Auth com **Google** |
| Imagens e documentos | Storage, bucket **privado** `files` |
| Tempo real (fichas, iniciativa, rolagens) | Supabase Realtime |
| Permissões | **RLS no banco** (`server/supabase/schema.sql`): a interface só esconde botões, quem decide é o PostgreSQL |

## 1. Criar o projeto

1. Crie um projeto em supabase.com.
2. Abra **SQL Editor**, cole todo o conteúdo de `server/supabase/schema.sql` e execute.
3. **Authentication → Providers → Google**: ative e informe o Client ID e o Client Secret criados no Google Cloud Console
   (tipo "Aplicativo da Web"; URI de redirecionamento autorizado: `https://SEU-PROJETO.supabase.co/auth/v1/callback`).
4. **Authentication → URL Configuration**: em *Site URL* e *Redirect URLs*, coloque o endereço onde o site vai ficar (ex.: `https://cris.seudominio.com/`).
5. **Project Settings → API**: copie a *Project URL* e a chave *anon public*.

## 2. Configurar o app

Edite `js/config.js`:

```js
window.OP_CONFIG = {
  supabaseUrl: 'https://SEU-PROJETO.supabase.co',
  supabaseAnonKey: 'eyJ...',
};
```

A chave `anon` é pública por definição. A proteção vem das políticas RLS.

Por padrão a biblioteca `@supabase/supabase-js` é carregada de `esm.sh`. Para não depender de CDN, baixe o build ESM e aponte `supabaseJs: 'vendor/supabase.js'`.

## 3. Publicar

Envie a pasta inteira (com `index.html`, `sw.js`, `js/`, `css/`, `img/`) para qualquer hospedagem estática com HTTPS (Netlify, Vercel, Cloudflare Pages, nginx, Apache…).
`sw.js` precisa estar na **mesma pasta** do `index.html`. Ele entrega os arquivos privados com o token do usuário.

Administrador (pode editar o conteúdo global):

```sql
insert into public.admins (uid) select id from auth.users where email = 'seu-email@gmail.com';
```

## 4. O que cada um pode ver (verificado no banco)

- **Área privada do mestre** (`data/users/{mestre}/…`): notas, missões, blocos de notas, NPCs, criaturas, combates completos, documentos não compartilhados e rolagens ocultas. **Só o mestre lê.**
- **Campanha** (`gm/{mestre}/camps/{id}`): nome, capa, código e a *projeção* do combate ativo. Participantes oculto não entram nela, e PV de NPC/criatura só entram quando o mestre libera. Lida pelo mestre e pelos membros (banidos não leem).
- **Documentos de missão compartilhados**: o mestre publica os metadados em `gm/{mestre}/camps/{id}/docs/` e libera o arquivo em `file_acl`. Ao revogar, os dois são removidos.
- **Fichas e rolagens dos jogadores**: lidas por quem divide campanha com o dono. Só o dono escreve. O mestre altera PV/PE/SAN por *pedido* (`req/`), que a ficha do jogador aplica.
- **Arquivos**: nenhum tem URL pública.
  - `p/`: imagens de ficha, capa, NPC. Leem as pessoas que dividem campanha com o dono.
  - `x/`: documentos de missão e documentos privados. Leem só o dono ou a campanha liberada.

## 5. Observações honestas

- Este adaptador **não pôde ser executado aqui** (sem acesso ao Supabase nem à internet neste ambiente). O código segue a API documentada do supabase-js v2. Teste primeiro em um projeto vazio:
  1. Login com duas contas Google.
  2. Criar a campanha e entrar pelo código.
  3. Compartilhar um documento e revogar o compartilhamento.
  4. Combate com painel de iniciativa.
- Exclusões em tempo real: o Supabase envia a todos os assinantes apenas a **chave** (o caminho) das linhas excluídas, sem o conteúdo.
- Formatos de arquivo: no Supabase qualquer formato é aceito, até 50 MB por arquivo (ajustável no bucket). O app limita a 20 MB.
