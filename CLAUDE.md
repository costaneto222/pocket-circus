# circo-overlay — Pocket Circus (antigo Circo de Bolso)

App de Windows (Electron + TypeScript) que fica **por cima** do Dota 2 no modo Circo da Loucura (Midway of
Madness) e diz o que fazer: dicas por herói e ato, itens mais perto de fechar, lista de compras, composição,
Troca Estranha e chefes. Não é jogo e não usa o kit de jogos.

**Público e de código aberto (MIT)** com o nome **Pocket Circus**: repositório `costaneto222/pocket-circus` e página
em `https://costaneto222.github.io/pocket-circus/`. Uso e instalação: `README.md` (inglês), `README.pt-BR.md`,
`README.es.md`, `README.ru.md`. Notas de desenvolvimento: `docs/desenvolvimento.md`.

## Regra número 1: nada de ban
O app é **só uma janela por cima**. Ele não lê memória, não injeta código, não abre nem inspeciona o processo
do Dota e não toca em arquivo do jogo. Não usa módulo nativo. Não se conecta a nada, não roda outro programa e não
olha a tela, fora as três exceções aprovadas pelo Costa, cada uma presa a um arquivo só (abaixo).

- `tests/unit/safety.test.ts` trava isso (lista fechada de imports e de APIs do Electron). **Não afrouxe esse
  teste sem o Costa aprovar.**
- Zero dependência de execução (`dependencies` fica vazio). Tudo é `devDependencies` com versão exata.
- **Exceção de escuta** (aprovada pelo Costa em 16/12/2026): `src/main/gsi.ts` **escuta** em `127.0.0.1` o
  que o próprio Dota envia pelo Game State Integration (recurso oficial da Valve). Só escuta no PC onde a
  integração está instalada (o app lê `gsi.json`, nunca cria; quem cria é o instalador, se o jogador aceitar) e com "Preencher sozinho" (ligado por padrão) ou
  "Gravar o que o jogo envia" (desligado por padrão) ligado. Esse arquivo nunca liga para fora. O texto do chat
  nunca é guardado. O teste de segurança descreve e trava essa exceção.
- **Exceção de tela** (aprovada pelo Costa em 29/12/2026): `src/main/shop-eye.ts` tira **uma foto da tela**
  quando o jogador aperta `Ctrl+Shift+L` ou o botão "Olhar a loja", e só com a opção "Olhar a loja" ligada
  (**ligada por padrão**, decisão do Costa em 29/12/2026, depois de aprovar a exceção; quem desligar continua
  desligado, o atalho só existe com ela ligada e, na primeira abertura, o cartão "Loja" explica a opção e como
  desligar). É a captura de tela do Windows (a tela inteira, nunca
  a janela do jogo), lida na memória e jogada fora: não vira arquivo, não vai para a página (pela ponte passam só
  nomes de itens e, desde a 0.17.0, com o Costa aprovando em 30/12/2026, os preços escritos ao lado deles e quais
  levam o selo de desconto; desde a 0.18.0, com o Costa aprovando em 31/12/2026, também o número da próxima fase
  e os aprimoramentos à venda: de qual habilidade do herói, a raridade, se tem maldição e o preço do avulso) e
  não sai do PC. Nenhum texto é lido da foto. Nunca olha sozinho nem em sequência. O minijogo das caixas fica de fora
  (decisão do Costa). O teste de segurança descreve e trava essa exceção.
- **Exceção de versão nova** (aprovada pelo Costa em 29/12/2026, versão 0.16.0): `src/main/updater.ts` é o **único
  arquivo que liga para fora e o único que roda um programa**. Com "Procurar versão nova sozinho" ligado (**ligado
  por padrão**, decisão do Costa; desliga no menu do ícone da bandeja, e quem desligar continua desligado), o app
  faz um pedido à página `releases/latest` do repositório, 12 s depois de abrir e uma vez por dia, e lê só o
  número da versão. Na primeira abertura espera 2 minutos, e o cartão "Versão nova" explica antes do primeiro
  pedido. Só fala com `github.com/costaneto222/pocket-circus` e com `*.githubusercontent.com` (de onde o GitHub
  entrega os arquivos), por https, com pedidos sem corpo que levam só o nome fixo "Pocket-Circus". **Baixar e
  instalar só acontece quando o jogador aperta "Atualizar agora"** (cartão do painel ou menu da bandeja): baixa
  `update.json` (ficha assinada) e o instalador, confere a assinatura ed25519 (chave pública em
  `src/shared/update-key.ts`), a versão (tem de ser mais nova: instalador antigo assinado não passa), o nome, o
  tamanho e o SHA-256, e roda só esse instalador (`--updated /S --force-run`: em silêncio, mantém a integração,
  reabre o app). Cada pedido é anotado **antes de sair** em `update-log.txt`, na pasta de dados (sem conseguir
  anotar, o pedido não sai); "Abrir o registro de conexões" na bandeja abre o arquivo. A página continua sem rede.
  O teste de segurança descreve e trava tudo isso. **A chave privada da assinatura só existe como segredo do
  repositório no GitHub (`UPDATE_SIGNING_KEY`): nunca a copie, imprima ou guarde em arquivo.** Trocar de chave:
  `docs/desenvolvimento.md`. Quem está na 0.15.0 ou anterior instala a 0.16.0 à mão, uma última vez.
- Estado (0.13.0): **preenchimento automático pronto** (herói, ouro, itens, partida nova,
  próxima habilidade, fila da build e "dá para comprar agora"), **os 31 heróis do modo** com build, dicas e
  parceiros (pesquisa de 16/12/2026), o app **em 4 línguas** (pt-BR, en, es, ru; segue o Windows ou o menu
  "Idioma"), **o ícone do jogo ao lado de cada item e lembrança**, **itens fixados no topo da fila** (também
  de fora da build, pela busca; saem sozinhos quando ficam prontos) e **duas builds por herói**: "Forte
  sozinho" (dano e sobrevivência do próprio herói, sem contar com o time; o app abre nela, decisão do Costa em
  17/12/2026) e "Para o time" (a dos números de vitória). Decisões em `docs/kickoff-fase-3.md` e `docs/kickoff-fase-4.md`.
  Venomancer: as duas builds seguem os números do dotacounterpick em tudo (decisão do Costa em 17/12/2026).
- 0.12.0 (pedidos do Costa em 20/12/2026): **uma lista só de itens** ("Itens da build", nos dois modos: o item da
  vez abre com a árvore de peças, os prontos viram uma linha no fim) e
  **dicas de dano em chefe e em área** para os 31 heróis: a dica muda com o que falta no time marcado na
  Composição, que também mostra quem cobre cada papel que falta (do mais forte para o mais fraco) e marca os
  papéis na grade de heróis. A loja do mercador ficou para depois: o jogo não envia o que ela oferece.
- 0.13.0 (pedido do Costa em 21/12/2026): **as dicas do vídeo de 9 dicas do yuhdoto**, conferidas nos arquivos do
  jogo: "Dicas da run" na aba Chefes (`bosses.json` `guide`, 5 cartões), o plano do Cogliacci no cartão final e,
  em "O que fazer agora", só a dica do ato, do papel (`when.role`) e da mochila (`tips.json` `general`). O
  dourado das peças só aparece quando o ouro paga **o item inteiro**; antes, "Guarde o ouro… faltam X". A
  Composição avisa quando o time de 4 não tem matador de chefe (`teams.json` `noBoss`, `soloPick`).
  **midwaymadness.org**: os termos do site proíbem extrair dados dele para outra ferramenta, e o site respondeu por
  escrito (dez/2026): citar os guias por herói com o crédito e o link que já estão no README e na página **pode**
  (esse crédito não sai); arquivo de dados ou o site embutido em outro app, **não**. O app só abre no navegador o
  Guia em Partida do site: o botão "Build" em "Itens da build", nos dois modos (0.14.0, pedido do Costa em
  28/12/2026; a janela flutuante é a do próprio site). Endereço fixo por língua, sem herói: o site ainda não lê
  herói nem lembrança do endereço (`heroGameName` e `icons.json` `relics` ficam conferidos para quando ler). Nada do
  site entra nos dados.
- 0.15.0 (pedidos do Costa em 28/12/2026): **números de vitória do nosso próprio levantamento** e a **lista do
  Bebê Roshan**. `npm run survey` (fora do app, à mão) soma por time as partidas públicas do modo pelo OpenDota e
  grava `data/survey.json`: força de cada herói, parceiros e os times que mais venceram, com datas e total de
  partidas. O app só lê esse arquivo embutido (não vai à internet). **Todos os níveis entram juntos**: o jogo e o
  OpenDota não dizem o nível da partida, e a tela avisa. Os vereditos escritos (`heroes.json` `rating`, do
  dotacounterpick) e a regra do time (`teams.json` `rule`) **não mudam por causa do levantamento sem o Costa
  decidir caso a caso**. Lista do Bebê Roshan: `state.roshan` (heróis vencidos no Rei Boneco ou acima, marcados à
  mão; o jogo não envia o nível), com contador, modo "Marcar" e filtro "Só os que faltam" na grade de heróis e na
  Composição, e um botão do herói atual ao lado de "Nova run". O levantamento **não vai para a página do projeto**
  por enquanto (decisão do Costa).
- Ainda na 0.15.0 (pedido do Costa em 29/12/2026): **Olhar a loja**. O jogo não envia o que a loja do mercador
  oferece; com a opção ligada, a foto da tela é comparada com os ícones de `assets/items` (`shop-vision.ts`) e o
  cartão "Loja", no alto de "O que fazer agora", diz comprar, guardar o ouro ou pular (`shop-advice.ts`: a ordem
  da fila, item inteiro antes de peça, e só manda comprar o que o ouro paga inteiro). Lê os
  itens oferecidos, as peças e a oferta por tempo limitado. Ficaram para depois: aprimoramentos, vidas, a loja de
  4 itens (não testada) e "a lembrança X muda o item". Com o painel por cima da
  loja, o cartão avisa (o modo completo cobre a loja: use o compacto). A promessa pública foi reescrita nas 4
  línguas (README, página, legendas); **a fala do vídeo ainda diz "never captures your screen" e, desde a
  0.16.0, a fala e as legendas (`.vtt`, linha 97) ainda dizem "never goes online"** até o Costa
  regravar. O menu da engrenagem tem de caber no modo compacto em pt-BR (o teste de ponta a ponta confere): por
  isso a linha da opção é curta, e "Ajuda e atalhos" e "Sair do app" ficam lado a lado.
- Ainda na 0.15.0 (pedidos do Costa em 29/12/2026): **modo compacto mais enxuto**, **o que cada item faz** e
  **"Olhar a loja" ligado por padrão**. No compacto, herói, atos e busca ficam presos no topo (`#top`, fora da
  rolagem: `placeTop` em `app.ts` leva as três partes para lá e devolve no completo, que não mudou de desenho; os
  resultados da busca abrem ali) e "O que fazer agora" abre só com a habilidade a subir (pelo jogo ou, sem ele, a
  ordem da build numa linha, `skillOrderText`) e o botão "Olhar a loja"; "Ver N dicas" abre o resto. Parar o mouse
  num item (lista, peças, busca, mochila, cartão "Loja") abre um balão com preço, atributos e ativas e passivas
  **como o jogo escreve** em cada língua (item sem texto na língua aparece em inglês; nos itens da build, o porquê
  no fim). "Olhar a loja" vem ligado (`settings.ts`: `shopEye: true`; `shopSeen` faz o cartão de explicação
  aparecer uma vez só), e os textos públicos dizem "vem ligado, só olha quando você aperta, dá para desligar".
  **Ficou para uma entrega separada** (o Costa escolheu): ordem de habilidades **por lembrança inicial**, que
  pede pesquisa nova dos 31 heróis; hoje a ordem é a da build escolhida, e com o jogo ligado o nível real de cada
  habilidade já entra na conta.
- 0.16.0 (pedido do Costa em 29/12/2026): **aviso de versão nova no ícone da bandeja e "Atualizar agora"**. Com
  versão nova, o ícone ganha um ponto dourado (`assets/tray-update.png`), o alto do menu da bandeja mostra "Versão X
  disponível" e "Atualizar agora", e o cartão "Versão nova" (`#upd`, `renderUpd` em `app.ts`, nos dois modos, no
  alto de "O que fazer agora") oferece atualizar e mostra o andamento; o "×" é o "Depois" (4 dias; o ponto fica).
  O interruptor "Procurar versão nova sozinho" e "Abrir o registro de conexões" ficam **no menu da bandeja** (na
  engrenagem não cabe mais uma linha no modo compacto). **Publicada só com os testes que não abrem janela**
  (decisão do Costa): unitários, migração, página, e o app montado arrancado com a janela escondida
  (`docs/desenvolvimento.md`). O `npm run test:e2e` (com o bloco novo, escrito sem rodar) e o `tests/real`
  rodaram e passaram em 31/12/2026; **ficaram por refazer as capturas do guia**.
- 0.17.0 (pedido do Costa em 30/12/2026): **"Olhar a loja" com os preços de verdade e os descontos**. O leitor
  (`shop-vision.ts`) passou a ler os números da loja (o "TOTAL" de cada item, o preço de cada peça e o da oferta) e
  o selo verde de desconto; `shop-advice.ts` usa esses preços, diz quanto é aprimoramento embutido e quanto é
  desconto, e **o que é da build e está com desconto de verdade (abaixo da tabela) passa à frente da fila quando o
  ouro paga** (decisão do Costa). A conta da loja: preço = (tabela + aprimoramento) x (100% + maldição - desconto).
  Sem leitura, vale a tabela, com "~". Publicada de novo **só com os testes que não abrem janela** mais o cartão
  conferido com a janela escondida; o bloco novo de ponta a ponta foi escrito sem rodar a suíte (rodou e passou
  em 31/12/2026). **Próxima versão
  (0.18.0, já decidida pelo Costa)**: reconhecer o aprimoramento (de qual habilidade é, raridade, maldição) no
  cartão da peça e na vitrine, e dizer se vale para o herói. Medidas e limites: `docs/desenvolvimento.md`.
- 0.18.0 (pedido do Costa em 31/12/2026, a partir de uma captura dele): **o ato vem da foto da loja, duas
  ofertas e os aprimoramentos**. "Olhar a loja" lê a próxima fase que o jogo escreve no alto da tela ("A SEGUIR:
  FASE 1-3") e põe o ato (`readStage` em `shop-vision.ts`, `actOfStage` em `game.ts`, `applyShop` em `app.ts`,
  `stageSeen` na run). **O palpite de ato pelo mapa saiu do painel** (errou em 9 de 10 partidas guardadas);
  `guessAct` e `data/acts.json` ficaram só para o registro dos trajetos. O leitor vê as **duas ofertas por tempo
  limitado** (cartões menores) e os **aprimoramentos**: a raridade pela cor da caixa, a maldição pela faixa
  vermelha e a habilidade pelo desenho da engrenagem, comparado com `assets/abilities` (as do herói do painel; só
  responde quando se parece mais com ela do que com a de qualquer outro herói). O cartão "Loja" lista os
  "Aprimoramentos à venda" e marca **"a dica pede"** quando a dica de aprimoramentos da build cita a habilidade
  (`wantedAugments` em `shop-advice.ts`); **o veredito não muda por causa de aprimoramento** (quem decide se vale
  o ouro é o jogador; mudar isso é decisão do Costa). No compacto só aparecem os que a dica pede. Ficaram de
  fora: aprimoramento de lembrança e de duas habilidades ("Habilidade não reconhecida"), a raridade lendária
  (nunca vista), a fase em telas com menos de 1080 de altura (quase sempre em branco) e **lembrança em oferta
  por tempo limitado** (o Costa deixou para depois). Publicada **só com os testes que não abrem janela** mais o
  cartão conferido com a janela escondida; os trechos novos de ponta a ponta foram escritos sem rodar a suíte.
  **No mesmo dia, com o PC livre, passaram a suíte de ponta a ponta inteira (46 testes) e o `tests/real -- all`
  com o pacote publicado.** Falta uma olhada com a loja do jogo aberta de verdade. Medidas e limites:
  `docs/desenvolvimento.md`.
- 0.17.1 (pedido do Costa em 30/12/2026): **a versão instalada na tela**. Embaixo do nome, na barra do alto
  (`#ver`, `renderVer` em `app.ts`), em "Ajuda e atalhos" (`#ver-box`), no menu do ícone da bandeja e ao parar o
  mouse nele: "0.17.1 · é a mais nova" ou "saiu a X". "É a mais nova" só com a resposta do GitHub **a esta abertura
  do app** (`versionStanding` em `src/shared/update.ts`; sem pedido novo à internet); sem resposta, só o número.
  Montagem que não é a do GitHub a partir da etiqueta da versão se declara **"de teste"** (`officialBuild` em
  `scripts/lib/build-origin.mjs`, `__OFFICIAL__`): dois instaladores com o mesmo número não se confundem mais.
  O menu da engrenagem não ganhou linha (não cabe no modo compacto). A linha tem de caber nos 164 px ao lado dos
  botões da barra: a marca de teste é curta em toda língua. Publicada **só com os testes que não abrem janela** mais
  a linha conferida com a janela escondida (4 línguas, e de novo no pacote publicado, que se declara oficial); o
  bloco novo de ponta a ponta foi escrito sem rodar a suíte (rodou e passou em 31/12/2026).
- Aviso de versão nova **pela idade, sem internet** (`src/shared/update.ts`): o app guarda o dia da montagem
  (`scripts/build.mjs`, `CIRCO_BUILT_ON`); a partir de 4 dias, o modo completo mostra uma barra na base com "Ver
  versões" e "Depois" (volta 4 dias depois; o Costa pediu de 3 a 5). Desde a 0.16.0 ela só aparece quando o GitHub
  não respondeu nos últimos 4 dias (opção desligada ou PC sem internet). "Procurar versão nova" (abre a página
  no navegador) fica na bandeja. Testes fingem o dia com `CIRCO_TEST_TODAY` (só com `CIRCO_TEST=1`); nos testes
  o atualizador não existe (eles não falam com a internet): `__circoTest.update(versão, passo, %)` finge a
  resposta do GitHub e `CIRCO_TEST_UPDATE=1` mostra o cartão da primeira abertura.
- Links que o app abre no navegador: as fontes dos dados (`meta.json`), a página de doações (`DONATE_URL` em
  `src/main/main.ts`, 4 endereços fixos), a página de versões (`RELEASES_URL`, mesmo arquivo) e o Guia em
  Partida do midwaymadness.org (`ADVISOR_URL`, um endereço fixo por língua, sem nada variável). O teste de segurança
  trava os quatro. O único arquivo que o app manda o Windows abrir é o registro de conexões (`update-log.txt`).
- O instalador (`build/installer.nsh`) acha o Dota pelo Steam e **pergunta** se instala a integração (mostra o
  caminho exato). Atualização mantém a integração sem perguntar; desinstalar remove o `.cfg` e o `gsi.json`.
  Teste sem tocar no Steam de verdade: `CIRCO_TEST_STEAM`, `CIRCO_TEST_INTEGRATION=yes|no` e `CIRCO_USER_DATA`.
- `npm run gsi -- install` escreve um arquivo numa pasta do jogo: só rode com a confirmação do Costa e dizendo
  o caminho exato. Nenhum código dentro de `src/` conhece pasta do jogo.

## Mapa
- `circo-de-bolso.html`: o painel web original (4 heróis). Só referência; o app não usa.
- `data/*.json`: heróis, receitas, nomes em português, chefes, times, Troca Estranha, `tips.json` (regras das
  dicas), `skills.json` (ordem de habilidades; `same` = pares do Kez) e `meta.json` (fontes e data). Heróis,
  dicas, habilidades e times vêm da pesquisa juntada por `npm run heroes -- merge`; dá para corrigir à mão.
  `augments.json` (habilidades que recebem aprimoramento e raridades; gerado, ver "Olhar a loja" abaixo).
  `game-names.json`, `game-names-i18n.json` (nomes oficiais nas 5 línguas do app: itens, habilidades, heróis,
  lembranças, chefes, termos do modo e as habilidades de fora do modo que as dicas citam), `tree.json` (a árvore
  da Troca Estranha: 8 linhas de 8 nós, custos e textos nas 5 línguas do jogo), `icons.json` (qual ícone de
  `assets/items/` vai com cada item e lembrança) e `mode-source.json` são gerados
  por `npm run mode -- write`, que também acrescenta a
  `recipes.json` os itens que as builds usam (custo = peças + receita). `acts.json`: pontos do palpite de ato
  pelo mapa (o painel não usa desde a 0.18.0; só o registro dos trajetos).
- Duas builds: a do time fica no herói (`heroes.json`); a "Forte sozinho" em `solo` do herói, **só com o que
  muda** (parte ausente = a do time) e o porquê (`why`), mais `tips.json` `solo` e `skills.json` `solo` do herói.
  `heroBuild` (`src/shared/data.ts`) junta as duas; tudo no motor recebe a build (`state.build`). A mesma
  lembrança tem o mesmo id nas duas (a linha "pule estas" diferente vira `skip-solo`). Pesquisa e junção:
  `npm run heroes -- solo <pasta>` (passo 4b da skill `dota-patch-update`, `solo-research.md`).
- Dicas de dano: `tips.json` `damage` (`boss` e `aoe` por herói) e, em `teams.json`, os papéis. A força que ordena
  "Quem cobre" vem de `data/survey.json`. `damageAdvice`, `damageGaps` e `teamCovers` em `engine.ts`. Pesquisa e junção:
  `npm run heroes -- damage <pasta>` (passo 4d da skill, `damage-research.md`).
  `recipes.json` segue o jogo onde o modo difere do painel original (Broquel e Anel de Basílio sem receita).
- Planejador da Troca Estranha (aba do modo completo): `treePlan` em `engine.ts` segue a ordem de compra de
  `perks.json` (`plan`: ❤ Adicional, Poder, Sobrevivência e Loja, depois as 3 linhas do herói em `heroes.json`
  `exchange`). Mostra só a sugestão (o jogo não envia a árvore do jogador). Os pontos ficam em `state.json`.
- `src/shared/`: regras puras (`engine.ts`: receitas, fila e itens fixados, "dá para comprar agora"; `game.ts`: leitura do
  pacote do jogo, palpite de ato, próxima habilidade), estado e limites (`state.ts`), dados, tipos e canais.
- Olhar a loja: `src/shared/shop-vision.ts` (acha os ícones dos itens numa imagem e lê os preços, o selo de
  desconto, os aprimoramentos e a próxima fase: conta pura, com as medidas da loja numa tela de 1080 de altura, os
  cortes de semelhança e as formas dos algarismos), `src/shared/shop-advice.ts` (o veredito, com o preço real e o
  desconto, e a lista dos aprimoramentos à venda), `data/shop.json` (os itens que só a loja vende, com ícone,
  preço de tabela e nome; gerado), `data/augments.json` + `assets/abilities/*.png` (as habilidades de cada herói
  que recebem aprimoramento, com o desenho e os nomes nas 5 línguas, e os nomes das raridades; gerados por
  `npm run mode -- abilities`, `scripts/mode/abilities.mjs`; arte da Valve, fora da licença MIT) e
  `src/main/shop-eye.ts` (a foto). Testes: `tests/fixtures/shop-1600x900.png` (recorte da captura do guia, sem
  nomes de jogadores), `tests/fixtures/shop-1920x1080-*.png` (recortes da partida gravada e da captura do Costa:
  aprimoramento, desconto, maldição, duas ofertas, oferta escurecida), `tests/fixtures/stage-lines-1920x1080.png`
  (as linhas da próxima fase) e `tests/unit/png.ts` (leitor de PNG só dos testes). Medidas e limites:
  `docs/desenvolvimento.md`.
- O que cada item faz: `data/item-info.json` (gerado; atributos e descrição de cada item nas 5 línguas do jogo,
  texto da Valve, com os números do modo já no lugar), `itemInfo` em `src/shared/data-i18n.ts` e o balão em
  `src/renderer/tooltip.ts` (qualquer elemento com `data-tip` = nome do item; `data-tip-foot` acrescenta uma
  linha do painel no fim). O extrator fica em `scripts/mode/item-info.mjs`.
- Línguas: `src/shared/i18n.ts` (escolha da língua), `src/shared/ui-text/` (textos da tela; `pt-BR.ts` é a fonte,
  en/es/ru com as mesmas chaves), `data/i18n/<língua>.json` (textos dos dados, com o hash do português de cada
  um), `src/shared/text-keys.ts` (quais campos dos dados são texto) e `src/shared/data-i18n.ts` (troca os textos
  e os nomes do jogo na hora). Nomes do jogo nos textos traduzidos são marcas `[[tipo:chave|English]]`.
  `npm run i18n -- check | export | import` (passo a passo na skill `dota-patch-update`, `translate.md`).
- `src/main/`: janela, atalhos, bandeja, foco, gravação à prova de queda (`json-store.ts`), enquadramento na
  tela (`settings.ts`), o receptor (`gsi.ts`, sem Electron: lê `gsi.json`, entrega o pacote limpo e, se a
  gravação estiver ligada, grava em `sonda/`), os trajetos por partida (`routes.ts`, em `trajetos/`), a foto
  da tela a pedido (`shop-eye.ts`, o único arquivo que usa o capturador) e a versão nova pelo app (`updater.ts`,
  sem Electron: o único arquivo com rede para fora e o único que roda programa; as contas de versão e a leitura
  da ficha ficam em `src/shared/update.ts`, a chave pública em `src/shared/update-key.ts`).
- `scripts/update-manifest.mjs` + `scripts/lib/update-manifest.mjs`: assinam (`sign`, só na montagem pelo GitHub,
  com o segredo `UPDATE_SIGNING_KEY`) e conferem (`verify`, qualquer pessoa) a ficha `update.json` de uma versão.
- `scripts/gsi-config.mjs`: instala, confere ou remove a integração com o Dota (fora do app, por comando).
- `scripts/mode-data.mjs` + `scripts/mode/extract.mjs`: leem os arquivos do modo instalados com o Dota, só
  leitura (`npm run mode -- check | write | dump | acts`). A árvore sai de um arquivo binário do jogo
  (`scripts/mode/kv3.mjs` + `tree.mjs`). Os ícones saem das texturas do jogo (`scripts/mode/vtex.mjs` +
  `icons.mjs`) para `assets/items/*.png`: arte da Valve, fora da licença MIT (`assets/items/NOTICE.md`); o app
  só mostra os PNGs embutidos. Patch novo: skill `dota-patch-update`.
- `scripts/survey.mjs` + `scripts/lib/survey.mjs` (contas puras, com teste): `npm run survey [-- --days N] [-- --dry]`
  baixa do OpenDota as partidas públicas do modo **já somadas por time** (nada de jogador nem de partida), tira
  time incompleto e time de robô (repetido 200+ vezes no dia com menos de 5% de vitória), calcula a força por
  regressão (quanto o herói muda a chance do time ao lado de três heróis médios) e grava `data/survey.json`.
  Guarda os dias baixados em `.cache/survey/`. No fim imprime a conferência dos conselhos da Composição com os
  números. `teams.json` não guarda mais parceiros, força nem composições: uma junção da pesquisa não apaga o
  levantamento.
- `scripts/hero-data.mjs`: `npm run heroes -- ref | merge | solo | damage <pasta>`, o material e a junção da pesquisa
  das builds (roteiro e instruções dos ajudantes na skill `dota-patch-update`, `hero-research.md`,
  `solo-research.md` e `damage-research.md`).
- `tests/fixtures/legacy-data/`: heróis, dicas e times como saíram do painel original, só para o teste de
  migração provar que o motor faz as mesmas contas.
- `tests/fixtures/circo-run.json`: a partida real de 16/12/2026, reduzida (sem chat, nomes nem IDs).
- `src/preload/`: a ponte. A página só enxerga as funções de `window.circo`.
- `src/renderer/`: uma página só para os dois modos (compacto e completo), montada sem `innerHTML`.
- `electron-builder.yml`: instalador (um clique, por usuário, sem administrador, executável travado).
- `site/`: a página do projeto em en, pt-BR, es e ru (`src/page.html` + `src/i18n/*.json`, mesmas chaves), o
  guia passo a passo com imagens e o vídeo de 2 minutos (`src/guide.html`, em `<língua>/guide/`, textos com o
  prefixo `guide.`; vídeo e legendas em `src/assets/guide/video/`, feitos fora do repositório) e as
  doações (`src/donate.json`, fonte única; QR em `src/qr/`). `npm run site` confere traduções, somas de
  verificação dos endereços e QR e imagens do guia e monta em `site/dist`; `npm run site -- qr` refaz os QR;
  `npm run site -- social` refaz os cartões de prévia do link por língua (`src/assets/social/`) e `npm run site --
  guide` as capturas do app no guia (`src/assets/guide/<língua>/`), as duas com o app de verdade (antes `npm run
  build`). As imagens do jogo no guia (`src/assets/guide/game-*.jpg`, nomes de jogadores borrados) são à mão.
  Cada push em `site/` publica pelo `.github/workflows/pages.yml`. `.github/FUNDING.yml`: botão Sponsor do GitHub.
  Desempenho medido: `docs/desenvolvimento.md`.

## Comandos
- `npm start`: monta e abre o app.
- `npm test`: tipos + testes unitários (inclui o de segurança e "custo da receita = componentes + receita").
- `npm run test:migration`: compara dados e dicas com o painel original (milhares de estados aleatórios).
- `npm run test:e2e`: abre o app de verdade e usa a tela. Feche o app instalado antes (os atalhos são globais).
- `npm run test:real -- all`: mouse e teclado reais por cima de uma janela que faz papel de jogo (`focus`,
  `window`, `blackbox`, `hideshow`). Toma o mouse por alguns minutos e assume tela 1920x1080.
- `npm run dist`: gera `release/Pocket-Circus-Setup-<versão>.exe`. Versão pública: suba a versão no
  `package.json`, escreva `docs/release-notes/<versão>.md` e empurre a tag `v<versão>`; o
  `.github/workflows/release.yml` monta, gera `SHA256SUMS.txt`, a ficha assinada `update.json` (sem ela o
  "Atualizar agora" dos usuários recusa a versão), a atestação de origem e publica o release.
- `npm run gsi -- status`: mostra se a integração com o Dota está instalada e quantas sessões foram gravadas.
- `npm run survey`: refaz `data/survey.json` com os últimos 7 dias inteiros de partidas públicas (OpenDota, sem
  chave; leva uns 2 minutos). Só roda à mão; depois, `npm test` e olhar a aba Composição.
- `npm run stats`: guarda por dia os números do GitHub (downloads, estrelas, visitas) **fora do repositório**, em
  `Documentos\Pocket Circus stats`, e mostra um resumo. Só roda à mão; nada identifica quem baixou ou visitou.
- `npm run mode -- check`: compara nomes, receitas, habilidades, lembranças e chefes com os arquivos do modo e
  lista o que o jogo mandou e a tabela não conhece. `npm run mode -- acts`: compara o palpite de ato pelo mapa
  com o ato lido na foto, nas partidas guardadas (só estudo: o painel não usa mais o palpite; não rode com
  `--write` sobre partidas antigas). `npm run mode -- shop`: regrava só `data/shop.json` e os ícones dos itens que
  só a loja vende, sem mexer no resto da tabela. `npm run mode -- info`: regrava só `data/item-info.json` (o que
  cada item faz). `npm run mode -- abilities`: regrava só `data/augments.json` e `assets/abilities`.
- Depois de um `npm ci`, o npm 11 não roda scripts de instalação: baixe o Electron com
  `npx --no-install install-electron`.

## Como trabalhar aqui
- Tudo que o usuário lê é pt-BR simples, com tradução em en, es e ru. Nomes de itens, habilidades e chefes
  como o jogo escreve em cada língua. Texto novo de tela entra nas 4 línguas de `src/shared/ui-text/`; texto
  novo ou mudado nos dados pede `npm run i18n -- export` e tradução (o teste falha se ficar velho).
- Mudou a tela? Abra o app, tire a captura e **olhe**, nos dois modos e com opacidade baixa.
- Mudou foco, clique atravessa, atalho, arrastar, redimensionar ou opção da janela? Rode `tests/real`. **Com o
  Playwright ligado ao app, defeito de foco e de janela não aparece** (provavelmente pela emulação de foco que
  ele liga): o app passou em todos os testes de ponta a ponta e, rodando solto, ignorava 1 em cada 4 cliques
  depois de esconder e mostrar (janela "encoberta" do Chromium, ver o comentário em `src/main/main.ts`). Antes
  de entregar, rode `blackbox` e `hideshow` no app empacotado.
- Patch novo do modo: siga a skill `.claude/skills/dota-patch-update` (começa por `npm run mode -- check`).
  Receita que o modo mudou em relação ao painel original entra na lista `CHANGED_BY_MODE` do teste de migração.
- Dados do usuário ficam em `%APPDATA%\Pocket Circus` (`state.json`, `window.json`, `gsi.json`, `trajetos/`,
  `sonda/`); quem já usava continua em `%APPDATA%\Circo de Bolso` (nada é movido: `src/main/data-dir.ts`).
  O `appId` antigo fica, para o instalador novo atualizar o antigo. Testes usam `CIRCO_USER_DATA` para nunca
  tocar nessas pastas.
- Doações: só os endereços de `site/src/donate.json`, e só o Costa manda trocar. A chave Pix tem de ser aleatória
  (a montagem recusa CPF, telefone ou e-mail). Prioridade dele: os meios de doar sempre no ar e funcionando.
- O repositório é **público**: nunca suba segredo, caminho pessoal, nome ou ID de jogador. Commits usam o e-mail
  anônimo do GitHub (configurado no repo local).
- Commits em inglês (Conventional Commits, escopo = módulo). Push no `origin` ao concluir a entrega (autorizado
  pelo Costa em 17/12/2026).
