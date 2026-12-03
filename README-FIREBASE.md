# C.R.I.S. PRO no Firebase + GitHub Pages

## 1. Firebase Console (projeto crispro-c5107)
1. Ative o Google em **Authentication → Método de login → Google**.
2. Em **Authentication → Configurações → Domínios autorizados**, adicione `SEU-USUARIO.github.io`. O `localhost` já vem incluído.
3. Crie o banco em **Firestore Database → Criar banco de dados**. Escolha o modo de produção e uma região próxima, como `southamerica-east1`.
4. Abra **Firestore Database → Regras**, cole todo o arquivo `firestore.rules` e clique em **Publicar**. Sempre que o arquivo mudar (como nesta versão: fichas privadas e resultados ocultos), cole e publique de novo.
5. Para ter um administrador, que pode editar o conteúdo global, crie em **Firestore → Dados** a coleção `admins` com um documento cujo ID é o seu UID. O UID aparece em **Authentication → Usuários**.

A `apiKey` no HTML é pública por natureza no Firebase. Quem protege os dados são as regras.

## 2. GitHub Pages
Escolha uma das duas formas:
- **Arquivo único:** suba só o `index.html` da pasta `dist/` para a raiz do repositório.
- **Projeto em pastas:** suba `index.html`, `js/`, `css/` e `img/`.

Depois ative em **Settings → Pages → Deploy from a branch**.

Para regenerar o arquivo único depois de editar o projeto, rode `python3 tools/build_single.py`.

## 3. Estrutura no Firestore
- `usuarios/{uid}`: nome e foto do usuário.
  - `privado/…`: área privada do mestre (notas, missões, NPCs, criaturas, combates, rolagens ocultas).
  - `campanhas/{código}`: as campanhas em que o usuário entrou.
- `fichas/{fichaId}`: as fichas, com `ownerId`, `ownerName` e `campanhaId`. "Minhas Fichas" é a consulta `fichas` com `ownerId == uid`.
- `campanhas/{MESA-1234}`: a campanha, com `gmId` e `gmName`.
  - `membros`: quem está na mesa.
  - `rolagens`: o feed ao vivo, com personagem, teste, fórmula, dados, resultado e horário.
  - `eventos`: chat e atividade.
  - `documentos`: documentos de missão compartilhados.
  - `pedidos`: pedidos do mestre (dano, cura).
- `codigos/{MESA-1234}`, `indice/…`, `conteudo/…`, `presenca/…`

## 4. Limites
- **Arquivos:** sem o Firebase Storage, que exige o plano Blaze, as imagens são reduzidas e os documentos ficam dentro do próprio documento do Firestore.
  - O limite é de 700 KB por documento de missão e de 300 KB por documento da ficha.
  - As mesmas regras de permissão valem para eles.
- **Login no celular:** se o navegador bloquear o pop-up, o app usa o redirecionamento. Em Safari e Chrome com bloqueio de armazenamento de terceiros, o redirecionamento pode falhar no GitHub Pages, porque o `authDomain` é `firebaseapp.com`. Nesse caso, permita pop-ups ou hospede no Firebase Hosting.
