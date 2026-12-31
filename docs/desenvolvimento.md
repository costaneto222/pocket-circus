# Desenvolvimento

Notas para quem vai mexer no código. O uso do dia a dia está no [README](../README.pt-BR.md); as regras do
projeto (o que o app pode e não pode fazer) estão no `CLAUDE.md` da raiz e são travadas por
`tests/unit/safety.test.ts`.

## Comandos

Electron 45 + TypeScript, sem nenhuma dependência de execução. Precisa de Node 24.

```
npm ci
npx --no-install install-electron   # o npm 11 não roda scripts de instalação sozinho
npm start                           # monta e abre o app
npm test                            # tipos + testes unitários (inclui o de segurança)
npm run test:migration              # compara dados e dicas com o painel original
npm run test:e2e                    # abre o app de verdade e usa a tela
npm run test:real -- all            # mouse e teclado reais; não mexa no PC enquanto roda
npm run dist                        # gera o instalador em release/
npm run gsi -- status               # confere a integração com o Dota (install e remove escrevem na pasta do jogo)
npm run mode -- check               # compara a tabela de nomes e as receitas com os arquivos do modo
npm run mode -- acts                # compara o palpite de ato pelo mapa com o ato lido na foto, nas partidas guardadas
npm run mode -- shop                # regrava só data/shop.json e os ícones dele (itens da loja fora das builds)
npm run mode -- abilities           # regrava só data/augments.json e os desenhos das habilidades (assets/abilities)
npm run heroes -- ref <pasta>       # material de referência para refazer as builds (roteiro na skill)
npm run heroes -- merge <pasta>     # junta a pesquisa das builds em data/
npm run stats                       # guarda os números do GitHub fora do repositório e mostra um resumo
```

O que cada teste garante:

- **Unitários**: custo de cada receita = soma dos componentes + ouro da receita; regras das dicas; gravação à
  prova de queda; enquadramento da janela na tela; a trava de segurança; o receptor (chave errada, pedido de
  navegador, pacote grande, só `127.0.0.1`, dados pessoais e chat fora do disco); a leitura do que o jogo envia,
  o palpite de ato e a próxima habilidade, com uma partida real gravada (`tests/fixtures/circo-run.json`).
- **Migração**: o motor do app dá exatamente o mesmo resultado do painel original (`circo-de-bolso.html`) em
  milhares de estados sorteados. Como os heróis foram revisados depois, a prova usa a cópia congelada dos dados
  do painel (`tests/fixtures/legacy-data/`).
- **Ponta a ponta**: escolha de herói pela grade, busca, ouro, abas, Nova run e Desfazer, gravação, arquivo
  corrompido, bloqueio de rede; a partida reenviada como se fosse de outro herói (Axe);
  a partida real reenviada como o Dota envia (herói, ouro, itens, ato, partida nova com Desfazer, correção do
  ato à mão); sem a integração nada escuta; desligar "Preencher sozinho"; gravar em arquivo; porta ocupada;
  o aviso de versão nova (o teste finge o dia com `CIRCO_TEST_TODAY=AAAA-MM-DD`, que só vale com `CIRCO_TEST=1`;
  `CIRCO_BUILT_ON=AAAA-MM-DD` no `npm run build` fixa o dia da montagem).
- **Reais** (`tests/real`): foco, atalhos, clique atravessa, arrastar e o app instalado, com mouse e teclado
  de verdade por cima de uma janela que faz papel de jogo. Existem porque a ferramenta de teste comum
  (Playwright) esconde defeitos de foco.

## Atualizar os dados depois de um patch

Roteiro completo: `.claude/skills/dota-patch-update/SKILL.md` (no Claude Code, peça "saiu patch do Dota,
atualize o Pocket Circus"). Primeiro passo: `npm run mode -- check`, que lê os arquivos do modo instalados com
o Dota (só leitura) e diz o que mudou; `npm run mode -- write` regrava `data/game-names.json` (nomes internos do
jogo e nomes oficiais em português) e `data/item-info.json` (o que cada item faz) e acrescenta a `data/recipes.json` os itens que as builds usam e ainda não
estavam lá; `npm run mode -- abilities` regrava `data/augments.json` e os desenhos das habilidades (herói novo ou
habilidade com desenho novo: sem isso "Olhar a loja" não diz de qual habilidade é o aprimoramento). Herói novo ou builds velhas: a skill tem o passo das builds (`npm run heroes`), com pesquisa em
paralelo nas duas fontes.

Os dados ficam em `data/*.json` (`heroes.json`, `recipes.json`, `bosses.json`, `teams.json`, `perks.json`,
`skills.json`; as regras das dicas ficam em `tips.json`). O painel `circo-de-bolso.html` ficou só como
referência histórica: `npm run extract` não passa por cima dos heróis revisados, nem com `--force`.

Depois: `npm test` (acusa receita com custo errado, item sem tradução, dica citando item que não existe),
atualize a data em `data/meta.json` e rode `npm run dist`.

## Olhar a loja (foto da tela)

Opção da engrenagem, **ligada por padrão** (decisão do Costa em 29/12/2026; quem desligar continua desligado).
Na primeira abertura o cartão "Loja" explica o que ela faz e como desligar, uma vez só (`shopSeen` em
`window.json`). Com ela ligada, `Ctrl+Shift+L` (o atalho só existe enquanto a opção
está ligada) ou o botão no alto de "O que fazer agora" tira **uma** foto da tela em que o painel está, reconhece o
que a loja do mercador oferece (os 3 ou 4 itens e a oferta por tempo limitado) e mostra o cartão "Loja". Se o
painel estava escondido, ele aparece com a resposta. O cartão fecha no X, na troca de herói, numa run nova ou
sozinho depois de 2 minutos. O app nunca fica olhando a tela: é uma foto por aperto.

É a única exceção à regra "não olha a tela", e o teste de segurança trava: um único arquivo pode tirar a foto, só
na tecla ou no botão, só com a opção ligada, e a foto nunca vai para o disco nem para a página (só saem nomes de
itens, os preços escritos ao lado deles, quais levam o selo de desconto e, desde a 0.18.0, o número da próxima
fase e os aprimoramentos à venda: habilidade, raridade, maldição e preço do avulso).

- `src/main/shop-eye.ts`: o único arquivo que tira a foto. Usa a captura de tela comum do Windows (a mesma do
  Discord e do OBS): pede a imagem da tela inteira, não procura nem abre a janela do jogo e não encosta no processo
  do Dota. A imagem morre ali.
- `src/shared/shop-vision.ts`: o reconhecimento, conta pura (recebe os pontos da imagem e os desenhos dos itens e
  das habilidades e devolve só nomes, preços, o selo de desconto, os aprimoramentos e o número da próxima fase). A busca tem dois passos: um resumo grosso de cada ponto da região, que descarta quase tudo
  depressa, e a comparação ponto a ponto só nos candidatos. Na loja, o ícone aparece em dois tamanhos em relação ao
  arquivo de 88x64, numa tela de 1080 de altura: 0,875 (item oferecido, no alto da coluna) e 0,70 (peças e oferta
  por tempo limitado). A interface do Dota cresce com a altura da tela e fica centrada; por isso as medidas valem
  para outras telas de formato parecido (16:9), de 700 a 2200 pontos de altura.
- `src/shared/shop-advice.ts`: o veredito ("Compre X agora", "X está com 20% de desconto: compre agora", "Guarde
  o ouro para X", "Nada da sua build nesta loja") e a marca e o preço de cada item oferecido, a partir da fila da
  build, dos itens fixados, do ouro e dos números lidos na loja.
- `data/shop.json`: o ícone, o preço de tabela e o nome oficial dos 62 itens que a loja pode oferecer e nenhuma
  build usa. Sai de `npm run mode -- shop` (grava só isto e os ícones) ou de `npm run mode -- write`. Não edite à
  mão.

Medido em duas capturas reais (1920x1080 e 1600x900): todos os itens achados e nenhum item falso; uma tela de luta
não devolve nada. A busca leva de 0,3 a 0,5 s no PC de desenvolvimento; com a foto, cerca de 1 s do aperto ao
cartão (a primeira olhada depois de abrir o app leva o dobro). Conferido também com o app de verdade por cima de
uma janela de tela cheia mostrando a captura: tecla e botão, painel escondido e foco do "jogo" mantido. Na comparação ponto a ponto, o ícone certo fica de
0,91 para cima em capturas JPEG (0,84 com um balão do jogo cobrindo um pedaço), o engano mais alto ficou em 0,79 e
o corte é 0,82. Um engano passa do corte: o mesmo desenho visto no outro tamanho (a primeira peça de uma coluna,
que fica na ponta de baixo da faixa dos ícones grandes, chegava a 0,87 como "item oferecido" e virava uma coluna
que a loja não tem; aconteceu em 2 das 30 lojas da partida gravada). Desde a 0.17.0, dois ícones no mesmo lugar
não valem: fica o de nota mais alta (`oneSizePerPlace`).

Sem nenhum item oferecido reconhecido (o ícone grande do alto de uma coluna), a foto não conta como loja. Se o
painel está por cima do lugar dos itens (`coversShop`), a parte coberta fica fora da busca e o cartão avisa que
pode faltar item; o modo completo cobre a loja inteira. Ao ligar a opção, o cartão explica como usar e como
desligar.

Limites conhecidos: o Dota precisa estar em "Janela sem borda"; loja com um item oferecido a mais (nó da Troca
Estranha) ainda não foi testada; as vidas não entram no veredito; os aprimoramentos aparecem numa lista à parte e
não mudam o veredito (limites deles na seção da 0.18.0, abaixo). O minijogo das caixas (Embaralhamento Misterioso)
fica de fora por decisão do projeto.

### Preços e descontos da loja (0.17.0)

Pedido do Costa em 30/12/2026: o cartão usava o preço de tabela e "a conta não fechava" quando a peça vinha com
aprimoramento embutido; e os descontos, que ele considera o mais importante, não eram vistos. Ele aprovou que da
foto saiam também **os números escritos ao lado dos itens** (a promessa pública foi reescrita nas 4 línguas).

Como a loja faz o preço (medido em 30 lojas da partida gravada de 17/12/2026 e conferido nos arquivos do modo):

- **preço = (tabela + aprimoramento embutido) x (100% + maldição da loja - desconto)**;
- o aprimoramento embutido soma um valor fixo por raridade: 250, 500, 800 ou 1.200 (comum, incomum, raro e
  lendário); vendido à parte, custa o dobro;
- o desconto é por peça (20%, e até 25% com a Troca Estranha), e a oferta por tempo limitado tem sempre 20%;
- a maldição que encarece a loja ("SHOP ITEM COST: +N%" na tela em inglês) soma N pontos ao multiplicador da
  loja inteira (vistos 2 e 5: uma peça de 1.000 com 20% de desconto custa 820 e 850);
- o "TOTAL" embaixo do item é a soma das peças **ainda à venda** mais a receita: já desconta a peça que o jogador
  tem ("OWNED", sem preço). Item sem peças não tem "TOTAL": o preço está no cartão dele.

O que `shop-vision.ts` lê, além dos ícones:

- **Os números** (`readNumber`, `readPrices`): o "TOTAL" de cada item, o preço de cada peça e o da oferta por
  tempo limitado. A tinta é o brilho do vermelho (o dourado e o vermelho dos preços têm muito mais vermelho que
  azul; o preço antigo riscado é cinza e a seta do desconto é verde, e ficam de fora sozinhos). A leitura acha o
  desenho das moedas e anda para a esquerda, uma mancha de tinta por algarismo; cada mancha vira uma forma de
  9x12 pontos e é comparada com 5 exemplares de cada algarismo (`DIGIT_SHAPES`), medidos em capturas reais. A
  vírgula do milhar é pulada, e a seta vermelha de "o preço subiu" tem forma própria. **Melhor não ler que ler
  errado**: sem moedas, com um algarismo duvidoso ou com algo por cima, o número fica em branco (0), e o cartão
  cai no preço de tabela com um "~".
- **O selo de desconto** (`hasSaleBadge`): a etiqueta verde ("-20% OFF") no canto de cima, à direita, do cartão
  da peça. O app olha só a cor, numa caixa pequena presa ao lugar do ícone; não lê o texto.
- A foto do Electron vem com azul e vermelho trocados: a leitura descobre a ordem pela quantidade de tinta nos
  lugares dos preços, e o selo usa só o verde.

Medido nos 30 quadros da gravação (vídeo comprimido, 1920x1080): 243 números lidos, nenhum errado, e a conta de
todas as 39 colunas completas fechou (soma das peças + receita = "TOTAL"); o selo apareceu em todas as peças e
ofertas com desconto e em nenhuma outra. Em outros tamanhos (o quadro redimensionado para 720 a 2160 de altura)
o número sai certo ou em branco. Cada olhada leva cerca de 0,4 s. **O que falta conferir**: uma captura nítida
do app de verdade com o jogo aberto (as medidas vieram de vídeo e JPEG; a foto do app é mais nítida).

O que `shop-advice.ts` faz com isso:

- O preço de cada item oferecido é o "TOTAL" lido; o de uma peça ou da oferta, o número do cartão. Um número que
  nenhuma loja cobraria por aquilo (fora de 60% a 115% da tabela com o maior aprimoramento) vale como não lido.
  Sem leitura, vale a tabela (`read: false`, "~" na tela, e o aviso "o ouro passa por pouco" continua).
- `shopShift` acha a maldição da loja: o número de pontos que explica mais preços lidos.
- Com o preço, a tabela e o selo, a conta diz quanto é aprimoramento (`extra`) e quanto o desconto tira (`cut`,
  `saving`). O cartão mostra "O preço da loja já inclui X de aprimoramento embutido e Y de desconto".
- **Desconto passa à frente da fila** (decisão do Costa): item ou peça da build com desconto, **mais barato que
  o preço de tabela**, vira a compra quando o ouro paga, mesmo fora da vez; entre vários, o que mais poupa. Peça
  com aprimoramento embutido e desconto pode sair mais cara que a simples (um Orb of Blight de 300 por 440): aí o desconto
  só aparece no total, não fura a fila. Se o ouro paga o item inteiro cuja coluna tem a peça com desconto, vale o
  item. Se sobra ouro para o que a fila pedia, o cartão diz.

Recalibrar (o jogo mudou a letra ou o desenho da loja): as formas saem de capturas com os preços conhecidos. As
ferramentas de medição ficam fora do repositório, em `.cache/shop-tools/` no PC do Costa (os quadros da gravação
podem mostrar nomes de jogadores); o `LEIA.md` de lá diz como rodar. Os testes de `tests/unit/shop-vision.test.ts`
usam dois recortes da gravação (`tests/fixtures/shop-1920x1080-*.png`, sem nomes) e a captura do guia.

### Duas ofertas, a próxima fase e os aprimoramentos (0.18.0)

Pedido do Costa em 31/12/2026, a partir de uma captura dele (1920x1080, jogo em português, Void Spirit): ver o que
dava para melhorar na leitura. Saíram três correções e a leitura dos aprimoramentos, que já estava decidida para
esta versão. Ele aprovou que da foto saiam também **o número da próxima fase** e, dos aprimoramentos, **a
habilidade, a raridade, a maldição e o preço do avulso** (a promessa pública foi reescrita nas 4 línguas).

**Duas ofertas por tempo limitado.** Com duas ofertas, os cartões são menores: o ícone tem 48 pontos de largura
(0,545 do arquivo), e não 62. A busca ganhou essa camada, só na faixa da direita, com corte próprio (`DEAL_MIN`),
e o preço fica embaixo do cartão (`dealUnder`). O cartão de oferta escurecido (o ouro não paga) é visto pelo selo
de desconto. Recortes: `tests/fixtures/shop-1920x1080-two-deals.png` e `shop-1920x1080-dim-deal.png`.

**Preço no cartão dourado.** Em 4 dos 30 quadros da gravação o preço da oferta no cartão dourado (o ouro paga) não
é lido. É defeito do vídeo comprimido (o "3" dourado fino vira algo parecido com "1", e a leitura prefere ficar em
branco): na captura nítida do Costa o mesmo cartão é lido certo (1.120). Nada foi mudado na tinta.

**A próxima fase** (`readStage`, `stageShapes`). No intervalo entre as fases, quando a loja abre, o jogo escreve no
meio do alto da tela "A SEGUIR: FASE 1-3" ("UP NEXT: STAGE 1-3"; no chefe, "FASE 1: FINAL"; depois, "ATRAÇÃO
SECUNDÁRIA 1" e "GRANDE FINAL"). A leitura não conhece letra nenhuma, só o desenho da linha: algarismo, traço,
algarismo é a fase; um algarismo seguido de dois-pontos é o final daquele ato. O número que sai é ato x 10 + passo
(13 = "Fase 1-3"; 14 = o chefe do ato 1; 20 e 30 = a atração depois do chefe; 40 = o Grande final), e `actOfStage`
(`game.ts`) tira o ato. Medido nos 31 quadros: 30 certos e 1 em branco (um efeito do jogo por cima do texto),
nenhum errado. Em outras alturas de tela a linha é relida no tamanho de 1080: certa em 1080 e 2160, quase sempre
certa em 1200 e 1440, quase sempre em branco de 720 a 900, nunca errada. Sem amostra: "Atração secundária N" (lida
pela lógica) e "Bis" (fica sem leitura, de propósito). Recorte: `tests/fixtures/stage-lines-1920x1080.png`.

**O ato vem da foto, não do mapa.** O palpite pelo lugar do herói no mapa (`guessAct`, `data/acts.json`) errou em
9 das 10 partidas guardadas (em 7 pulou para o ato 3 em menos de 3 minutos): saiu do painel. Agora o ato muda
quando "Olhar a loja" lê a fase (`applyShop` em `app.ts`; `stageSeen` na run e a nota "Ato pela foto da loja"), ou
quando o jogador toca num ato. `guessAct` ficou só para o registro dos trajetos (`routes.ts`), que agora guarda se
o ato veio da foto (`acts: 'photo'`): `npm run mode -- acts` compara o palpite com esses atos, e `--write` só
aprende com trajetos novos.

**Os aprimoramentos** (`readAugment`, `readShelf`). A peça com aprimoramento embutido leva, embaixo do cartão, uma
caixa da cor da raridade (verde comum, azul incomum, roxo raro), com uma engrenagem que mostra o desenho da
habilidade e, se vier com maldição, uma faixa vermelha embaixo. A caixa toda vermelha ("Ancestral" / "Eldritch") é
só maldição. A vitrine do alto, à direita, é a mesma caixa com o preço embaixo (o dobro do embutido: 500, 1.000,
1.600). A leitura **não lê texto**:

- a raridade é a cor da caixa, conferida **ponto a ponto** (pelo menos 40% dos pontos de uma linha e 60% das
  linhas). Pela média da linha, a mistura do ícone verde de uma peça com o cartão marrom dava "comum" numa tela de
  768;
- a maldição é a faixa vermelha que continua a caixa para baixo;
- a habilidade é o miolo redondo da engrenagem comparado com os desenhos das habilidades do herói do painel
  (`assets/abilities`, 64x64, em quatro tamanhos; o canto de cima à esquerda fica de fora, porque o olho da
  maldição cobre). Só vale com nota de 0,7 para cima, 0,1 acima da segunda do herói **e acima da mais parecida
  entre as habilidades dos outros 30 heróis** (`AbilityArt.all`). Sem essa última conferência, o painel com o herói
  errado dava nome errado: o Fervor do Troll dá 0,96 e a Coroa de Fogo da Dawnbreaker, 0,91 na mesma engrenagem.

Medido nos 31 quadros (Troll Warlord e Void Spirit): 81 caixas, raridade e maldição certas em todas as conferidas a
olho, 65 com a habilidade dita e nenhuma errada; com cada um dos outros 30 heróis no painel, nenhuma habilidade
dita (sem a conferência contra os outros heróis seriam 68 erradas). Em outras alturas (720 a 2160) e com azul e
vermelho trocados, os quatro recortes dão a mesma resposta. A conferência custa cerca de 0,1 s por foto.

Limites: aprimoramento de **lembrança** ou de **duas habilidades** (os Machados Giratórios do Troll) não tem
desenho de uma habilidade só, e aparece como "Habilidade não reconhecida"; a raridade **lendária** nunca apareceu
nas capturas, e a cor dela não é reconhecida; o balão do jogo por cima da faixa vermelha esconde a maldição (a
leitura diz "sem maldição"); o preço da vitrine em vermelho escuro (o ouro não paga) às vezes fica em branco; o
quanto o aprimoramento soma (os números da caixa) não é lido.

O que o cartão faz com isso (`shop-advice.ts`, `renderEye`): a lista "Aprimoramentos à venda" (habilidade com o
desenho e o nome do jogo, raridade, "maldição", a peça ou "avulso", preço) e a marca **"a dica pede"** quando a
dica de aprimoramentos da build (`heroes.json` `augments`, ou a de `solo`) cita a habilidade pelo nome
(`wantedAugments`: procura os nomes em português no texto original, seja qual for a língua da tela). A peça sem
preço (a que o jogador já tem; o jogo mostra a caixa apagada) fica de fora. Peça que traz só maldição vai numa
linha à parte, e cada item oferecido diz quantas peças à venda dele vêm com maldição. **O veredito não muda**: se
o aprimoramento vale o ouro, quem decide é o jogador. No modo compacto só aparecem os que a dica pede, com a conta
dos outros.

Dados: `npm run mode -- abilities` lê dos arquivos do modo as habilidades de cada herói que recebem aprimoramento
(183 nos 31 heróis), converte o desenho de cada uma e grava `data/augments.json` (nomes das habilidades e das
raridades nas 5 línguas do jogo). Arte e textos da Valve, fora da licença MIT (`assets/abilities/NOTICE.md`).

Conferido na tela com a janela escondida (`.cache/eye-aug.mjs`, fora do repositório): o cartão com as duas lojas da
gravação, nos dois modos, com opacidade baixa e nas 4 línguas, e o ato posto pela fase. Na publicação, os trechos novos do
teste de ponta a ponta ainda não tinham rodado (a suíte abre janelas), nem `tests/real`: rodaram no mesmo dia,
depois (abaixo).

Depois de publicar (31/12/2026): `SHA256SUMS.txt` e a assinatura da ficha conferidos no instalador baixado
(`node scripts/update-manifest.mjs verify`), e o pacote publicado aberto com a janela escondida (o `app.asar` de
dentro do instalador, sem instalar nada): a barra mostra "0.18.0" sem a marca de teste, o cartão carrega os
desenhos das habilidades, e uma olhada de verdade (a foto na memória, a leitura com os 183 desenhos, a resposta)
sai em cerca de 1,1 s na primeira vez e 0,4 s nas seguintes, sem imagem na pasta de dados e sem erro. A página do
projeto no ar traz o texto novo nas 4 línguas. **Falta**: uma olhada com a loja do jogo aberta de verdade nesta
versão (os números acima vêm dos 31 quadros guardados).

No mesmo dia, com o PC livre (o app instalado fechado, com o aval do Costa): `npm run test:e2e` inteiro passou
(46 testes, com os trechos escritos sem rodar da 0.16.0 à 0.18.0: versão nova, preços e descontos, versão na
tela, aprimoramentos e o ato pela foto) e `tests/real` passou com o pacote publicado
(`node tests/real/run.cjs all <o Pocket Circus.exe tirado do instalador>`): 70 conferências de foco, janela e
caixa-preta, e esconder, mostrar e clicar 20 vezes sem nenhum atraso nem menu sem abrir.

## Modo compacto: topo fixo e resumo

No modo compacto, herói, atos e busca ficam fora da rolagem, num bloco no alto (`#top`). É a mesma página dos dois
modos: `placeTop` (`src/renderer/app.ts`) leva as três partes para o topo e deixa uma marca no lugar de cada uma;
no modo completo elas voltam para a marca, e a tela é a de sempre. Os resultados da busca abrem dentro do topo
(com muitos, rolam ali), então o painel não sai de onde está.

"O que fazer agora" abre resumido no compacto: a linha da habilidade (`#skill-next`: a próxima a subir pelo que o
jogo envia ou, sem ele, a ordem da build, `skillOrderText`), o botão "Olhar a loja" e o botão que abre as dicas.
No completo a lista vem inteira e a habilidade é a primeira dica, como antes.

## O que cada item faz (balão ao passar o mouse)

Qualquer elemento com `data-tip="<nome do item em inglês>"` ganha o balão (`src/renderer/tooltip.ts`): aparece
depois de 250 ms com o mouse parado, fica dentro da janela, não recebe clique e some ao sair, clicar, rolar ou
teclar (e só volta quando o mouse anda de verdade). `data-tip-foot` acrescenta uma linha do painel no fim (o
porquê do item na build; à mão, o que o toque na peça faz). O conteúdo é montado por `itemTip` em `app.ts`.

O texto vem de `data/item-info.json`: as linhas de atributo e a descrição (ativas e passivas) de cada item, como o
jogo escreve em inglês, português, espanhol (dois) e russo, com os números do modo já no lugar. Sai de
`npm run mode -- info` (grava só isto) ou de `npm run mode -- write`; não edite à mão. Língua que o jogo não tem
para um item fica de fora e o app mostra em inglês (`itemInfo` em `src/shared/data-i18n.ts`). É texto da Valve,
como os nomes e os ícones. `tests/unit/item-info.test.ts` trava o formato e que não sobra marcação nem número
sem preencher.

## Instalador e versões públicas

`npm run dist` gera `release/Pocket-Circus-Setup-<versão>.exe` (um clique, só para o usuário atual, sem
administrador). O instalador (`build/installer.nsh`) acha o Dota pelo Steam e pergunta se instala a integração,
mostrando o caminho exato; numa atualização ele mantém o que já existe sem perguntar, e o desinstalador remove o
`.cfg` e o `gsi.json`. Para testar sem tocar no Steam nem nos dados de verdade: `CIRCO_TEST_STEAM` (pasta de um
Steam de mentira), `CIRCO_TEST_INTEGRATION=yes|no` (responde a pergunta) e `CIRCO_USER_DATA`.

Versão pública:

1. Suba a versão: `npm version <x.y.z> --no-git-tag-version`.
2. Escreva as notas em `docs/release-notes/<x.y.z>.md` (em inglês, com um resumo em português).
3. Commit, push e `git tag v<x.y.z> && git push origin v<x.y.z>`.

O `.github/workflows/release.yml` confere que a tag bate com o `package.json`, roda a migração, os testes e
monta o instalador numa máquina do GitHub, gera `SHA256SUMS.txt`, a ficha assinada `update.json`, a atestação de
origem e publica o release.
Conferir um download: `gh attestation verify Pocket-Circus-Setup-<x.y.z>.exe --repo costaneto222/pocket-circus`
e `node scripts/update-manifest.mjs verify Pocket-Circus-Setup-<x.y.z>.exe update.json`.

## Versão nova pelo app (0.16.0)

Pedido do Costa em 29/12/2026: avisar no ícone da bandeja que saiu versão nova e atualizar pelo app. Ele aprovou
duas exceções à regra de segurança (ligar para fora e rodar um programa), desde que fique claro para o usuário e
dê para auditar. Tudo mora em **um arquivo**, `src/main/updater.ts` (sem Electron, como o `gsi.ts`).

Como funciona:

- **Conferir** (sozinho, com "Procurar versão nova sozinho" ligado; vem ligado): um `HEAD` em
  `https://github.com/costaneto222/pocket-circus/releases/latest`. O GitHub responde com um redirecionamento para
  `.../releases/tag/v<versão>`, e o app lê só esse número: não baixa página nem usa a API. 12 s depois de abrir
  (`UPDATE_OPEN_MS`), 2 minutos na primeira abertura (`UPDATE_INTRO_MS`, para dar tempo de ler o cartão e
  desligar) e de 24 em 24 horas (`UPDATE_AGAIN_MS`), em `src/main/main.ts`. Esses tempos estão escritos nos
  READMEs, no `SECURITY.md` e nas notas da versão: mudou aqui, mude lá.
- **Atualizar agora** (só a pedido): baixa `update.json` e o instalador de
  `.../releases/download/v<versão>/`, seguindo o redirecionamento do GitHub para `*.githubusercontent.com`. Cada
  endereço passa por `reachable()` (https, sem porta nem senha, só o repositório do projeto ou
  `*.githubusercontent.com`). Confere a assinatura da ficha, a versão (igual à anunciada e mais nova que a
  instalada), o nome, o tamanho e o SHA-256, grava em `<dados>/update/`, confere o arquivo de novo no disco e roda
  `Pocket-Circus-Setup-<versão>.exe --updated /S --force-run`. O app fecha 300 ms depois; o instalador troca os
  arquivos e reabre o app. Na abertura seguinte, `tidy()` apaga o instalador que sobrou.
- **A ficha** (`update.json`): `{ v, version, file, size, sha256, signature }`. A assinatura (ed25519) cobre o
  texto `pocket-circus-update\nv1\n<versão>\n<arquivo>\n<tamanho>\n<sha256>\n`. A versão entra na assinatura
  para um instalador antigo, mesmo assinado, não passar por versão nova.
- **O registro** (`<dados>/update-log.txt`): uma linha antes de cada pedido e outra com a resposta. Se a linha
  não pode ser gravada, `note()` dá erro e o pedido não sai. Passou de 256 KB, recomeça (o anterior fica com
  `.old`). O endereço é anotado sem o que vem depois de `?` (senha temporária do GitHub).
- **Aviso**: `updateLatest` em `main.ts` guarda a versão mais nova quando é maior que a instalada. Com ela, o
  ícone da bandeja troca para `assets/tray-update.png` (o ponto dourado sai de `npm run icons`), o menu ganha o
  topo "Versão X disponível" + "Atualizar agora", e a página recebe `UpdateStatus` pelo canal `update`.

A chave da assinatura:

- O par foi criado em 29/12/2026. A **privada** foi direto para o segredo `UPDATE_SIGNING_KEY` do repositório
  (nunca passou por arquivo nem pela tela) e não existe em mais nenhum lugar. A **pública** está em
  `src/shared/update-key.ts` (uma lista).
- A montagem da versão assina com `node scripts/update-manifest.mjs sign` e **falha** se a assinatura não bater
  com a chave pública do código.
- **Trocar de chave** (segredo perdido ou vazado): crie um par novo, acrescente a pública nova à lista **sem tirar
  a antiga**, publique uma versão ainda assinada com a antiga; só depois troque o segredo. Se a chave antiga se
  perdeu, não há como: publique com a chave nova e avise que quem está nas versões anteriores instala à mão uma
  vez. Se vazou, tire a pública antiga da lista na mesma versão.

Testar sem internet e sem tela:

- `tests/unit/updater.test.ts` troca a rede e o "rodar" por peças de mentira e cobre o que é recusado (outra
  chave, ficha de outra versão, instalador mexido, redirecionamento para fora, arquivo trocado no disco).
- Nos testes de ponta a ponta (`CIRCO_TEST=1`) o atualizador não existe. `__circoTest.update('9.9.9')` finge a
  resposta do GitHub; `__circoTest.update('9.9.9', 'downloading', 40)` finge o andamento; `CIRCO_TEST_UPDATE=1`
  mostra o cartão da primeira abertura.
- **Arranque com a janela escondida** (foi como a 0.16.0 saiu, com o Costa usando o PC): `electron -r <arquivo> .`
  com um arquivo que troca `BrowserWindow.prototype.show`, `showInactive`, `focus` e `moveTop` por funções
  vazias. A janela existe, a página monta e o Playwright consegue até tirar captura, mas nada aparece na tela.
  Serve para pegar erro de inicialização e conferir desenho; **não** substitui `tests/real` (foco e clique).

O que a 0.16.0 **não** teve antes de sair: `npm run test:e2e`, `tests/real` e o instalador rodando de verdade a
partir do "Atualizar agora" (a primeira atualização real será a da 0.16.0 para a seguinte).

Conferido **depois** de publicar, em 29/12/2026, com a janela escondida: o app montado, apresentando-se como
0.15.0 (um `package.json` de teste com essa versão e um `main` que carrega `dist/main.js`), achou a 0.16.0 no
GitHub, mostrou o cartão, e o clique em "Atualizar agora" baixou `update.json` e o instalador de verdade
(107.653.750 bytes), conferiu assinatura, tamanho e SHA-256 e chegou a `spawn` com
`--updated /S --force-run`. O `spawn` estava trocado por um gravador (mesmo arquivo `-r` que esconde a janela
troca `child_process.spawn`), então o instalador **não** rodou nesse teste.

No mesmo dia, a pedido do Costa, o instalador publicado (soma e assinatura conferidas com
`scripts/update-manifest.mjs verify`) rodou no PC dele com o mesmo comando, `--updated /S --force-run`, por cima
da 0.15.0: 18 s, código 0, o app reabriu sozinho na 0.16.0, a integração e o `state.json` ficaram intocados, o
cartão da primeira abertura apareceu e o primeiro pedido saiu 2 minutos depois, anotado no registro. As duas
metades estão conferidas; **o que falta é a emenda**: o app instalado chamar o instalador e fechar (o app estava
fechado quando o comando rodou). Isso só dá para ver da 0.16.0 para a seguinte.

Em 30/12/2026, a pedido do Costa e com o Dota aberto, o instalador publicado da 0.17.0 (soma e assinatura
conferidas) rodou com o mesmo comando por cima da 0.16.0 **aberta**: 25 s, código 0, o instalador fechou o app
que estava rodando e o reabriu na 0.17.0, com a integração e as runs intactas. A emenda pelo botão (o app chamar
o instalador e fechar sozinho) continua por ver.

### A versão instalada na tela (0.17.1)

Pedido do Costa em 30/12/2026: um lugar no app que diga qual versão está instalada, se é a mais nova, e que esse
número bata com o do GitHub.

- **Onde aparece**: embaixo do nome, na barra do alto do painel, nos dois modos (`#ver`, `renderVer` em
  `app.ts`: "0.17.1 · é a mais nova"; dourado com "saiu a X"); em **Ajuda e atalhos** (`#ver-box`: a frase
  inteira, de onde veio a montagem e "Ver no GitHub", que abre a página de versões); no menu do ícone da bandeja
  (linha sem clique, antes de "Procurar versão nova") e ao parar o mouse no ícone. O menu da engrenagem não
  ganhou linha: ele já ocupa a altura toda do modo compacto.
- **"É a mais nova"** (`versionStanding` em `src/shared/update.ts`): só com a resposta do GitHub **a esta
  abertura do app** (`updateAnsweredOn`, só na memória de `main.ts`) e de menos de 4 dias. O dia gravado em
  `window.json` (`updateCheckedOn`) não serve para isso: foi a resposta dada a outra abertura, talvez a outra
  versão. Sem resposta (procura desligada, PC sem internet, os primeiros segundos depois de abrir), o app mostra
  só o número. **Nenhum pedido novo à internet**: a tela usa a resposta dos pedidos que o app já faz.
- **Bater com o GitHub**: a montagem só se declara oficial quando é feita pelo GitHub a partir da etiqueta da
  própria versão (`officialBuild` em `scripts/lib/build-origin.mjs`, gravado por `scripts/build.mjs` como
  `__OFFICIAL__`; o fluxo de release já recusa etiqueta diferente do `package.json`). Qualquer outra montagem
  (`npm start`, `npm run dist` neste PC, os testes) aparece como "de teste" em todos esses lugares, para dois
  instaladores com o mesmo número nunca mais se confundirem. É um rótulo honesto, não uma prova: a prova de
  origem continua sendo a assinatura de `update.json` e a atestação do GitHub.
- **Cabe no modo compacto** (medido em 30/12/2026, com a janela escondida): sobram 164 px para a linha, ao lado
  dos três botões. Com números longos ("0.17.10" e "0.18.10"), a montagem oficial ocupa de 120 a 139 px nas 4
  línguas; a de teste, de 126 a 164 px (a pior é a do espanhol, "0.17.10 test · es la más nueva", no limite). Por
  isso a marca de teste da linha é curta ("teste", "test", "test", "тест"): em inglês "test build" e em espanhol
  "prueba" cortavam o fim da frase. No menu da bandeja e na ajuda a marca fica por extenso.
- **Conferido na tela, com a janela escondida** (`.cache/eye-ver.mjs`, fora do repositório): os três estados (sem
  resposta, saiu versão, é a mais nova), nos dois modos, com opacidade baixa e nas 4 línguas, mais a ajuda, a linha
  do menu da bandeja e a dica do ícone. O trecho novo do teste de ponta a ponta confere as mesmas coisas em pt-BR;
  rodou e passou em 31/12/2026, com a suíte inteira.

## Página do projeto e doações

A página (GitHub Pages) sai de `site/src`: `page.html` é o modelo da página inicial, `guide.html` o do guia passo a
passo, `i18n/<língua>.json` os textos das duas (en, pt-BR, es, ru, todas com as mesmas chaves; as do guia começam
com `guide.`) e `donate.json` a fonte única dos meios de doação.

```
npm run site -- qr       # regrava os QR de doação depois de mudar donate.json
npm run build && npm run site -- social   # refaz os cartões de prévia do link (site/src/assets/social)
npm run build && npm run site -- guide    # refaz as capturas do app no guia (site/src/assets/guide/<língua>)
npm run site             # confere traduções, somas de verificação, QR, cartões e imagens, e monta em site/dist
```

A montagem recusa chave de tradução faltando, sobrando ou sem uso nas duas páginas, endereço com soma de
verificação errada (Bitcoin bech32, Ethereum/BSC EIP-55, Pix CRC e chave aleatória), QR que não bate com o
endereço, cartão de prévia faltando e imagem do guia faltando (ela lista quais). Cada
push que mexe em `site/` publica pelo `.github/workflows/pages.yml`. Para ligar GitHub Sponsors ou Ko-fi, preencha
o nome de usuário em `donate.json` e em `.github/FUNDING.yml`.

### Prévia do link

Cada língua tem a sua página (`/`, `/pt-br/`, `/es/`, `/ru/`) com título, descrição, `og:locale` e um cartão
1200x630 próprios: é o que Reddit, Discord, Telegram, WhatsApp e VK mostram quando alguém cola o endereço. O
cartão (`scripts/social-cards.mjs`) é o app de verdade na língua, recebendo um trecho da partida gravada, com o
título e a linha de segurança da página. Refaça os cartões quando a tela do app ou esses textos mudarem. O Reddit
lê a prévia uma vez só, na hora em que o post é criado: publique o site antes de postar.

### Guia passo a passo

`/guide/` em cada língua (`/guide/`, `/pt-br/guide/`, `/es/guide/`, `/ru/guide/`): o que é, como fica no jogo,
instalação em seis passos (com desenhos simples, só HTML e CSS, das telas do Windows, da Steam e do Dota), o
painel parte por parte, atalhos, segurança e problemas comuns. Os nomes de botões e seções citados são os de
`src/shared/ui-text/` em cada língua: mudou um texto da tela, confira o guia.

- No modelo, `{{img:arquivo|chave do alt}}` usa uma imagem comum a todas as línguas (`site/src/assets/guide/`) e
  `{{shot:arquivo|chave do alt}}` a da pasta da língua (`site/src/assets/guide/<en|pt-br|es|ru>/`). Um terceiro
  campo aceita `eager` (carrega na hora; as outras só perto de aparecer) e `zoom` (tocar abre a imagem inteira).
  Largura e altura do `<img>` saem do próprio arquivo, então trocar o tamanho das capturas não pede mudança no
  modelo.
- Imagens do jogo (`game-shop.jpg`, `game-pick.jpg`, `game-match.jpg`, `game-upgrades.jpg`, 1600x900): de uma
  partida de verdade, em inglês, com os nomes dos outros jogadores borrados. São feitas à mão.
- Capturas do app (`scripts/guide-shots.mjs`): o app de verdade em cada língua, recebendo o mesmo trecho da
  partida gravada dos cartões de prévia. Compacto em 1,5x (`panel-top`, `panel-queue`, `panel-pin`,
  `panel-search`) e completo em 1x (`full-perks`). Abre janelas por alguns minutos: rode quando ninguém estiver
  jogando. Refaça quando a tela do app mudar.
- O nome do instalador no guia usa a versão do `package.json` (por isso o `pages.yml` também publica quando ele
  muda).
- Vídeo de 2 minutos (`{{@video}}`, logo abaixo da apresentação, `#video`; a página inicial tem um botão para
  ele): `site/src/assets/guide/video/` guarda só o resultado, `pocket-circus.mp4` (narração em inglês, sem
  legenda gravada na imagem, H.264 1080p para a web com `+faststart`), `poster.jpg` (a capa) e uma legenda
  `<en|pt-br|es|ru>.vtt` por língua. A página abre com a legenda da sua língua ligada e o menu do vídeo troca ou
  desliga. O vídeo é montado fora do repositório (gravação da partida, voz e cartões); trocou o vídeo, troque as
  quatro legendas juntas. Por causa dele, o CSP do guia tem `media-src 'self'`. A montagem recusa arquivo
  faltando e legenda que não começa com `WEBVTT`. A fala do vídeo é de antes do "Olhar a loja" e ainda diz "never
  captures your screen" (legenda 24, 01:30,717): as quatro legendas já dizem que o app só olha a tela se você
  mandar. Ao refazer o vídeo, acerte a fala.

## Números do GitHub (`npm run stats`)

Roda só quando alguém chama, sem agendador. Lê pelo comando `gh` (já logado na conta dona do repositório) os
números que o GitHub já dá somados: estrelas, forks, quem acompanha, downloads de cada versão e, dos últimos 14
dias, visitas, clones, de onde vieram as visitas e as páginas mais vistas. Sem o `gh`, lê só o que é público
(repositório e versões) e avisa que pulou visitas e clones. Nada identifica quem baixou ou visitou, e a chave do
`gh` nunca é lida nem guardada. A página do projeto no GitHub Pages não tem contador: o GitHub não informa essas
visitas e o projeto não rastreia ninguém.

Tudo fica **fora do repositório**, em `Documentos\Pocket Circus stats` (a pasta Documentos de verdade do
Windows, mesmo quando ela está no OneDrive). `POCKET_STATS_DIR` troca a pasta inteira; uma pasta dentro do
repositório é recusada.

- `raw\AAAA-MM-DD.json`: a leitura do dia, como o GitHub respondeu. Rodar de novo no mesmo dia regrava a do dia.
- `days.csv`: uma linha por dia, refeito a partir de todas as leituras (separador `;`, abre direto no Excel).
  Downloads do instalador (só o `.exe`, todas as versões), novos desde a leitura anterior, estrelas, forks,
  quem acompanha, visitas, visitantes únicos, clones e clones únicos. Os dias de visitas e clones são do GitHub
  (em UTC) e vêm da leitura mais nova que traz cada dia; os outros números só existem nos dias com leitura.
- `referrers.csv`: de onde vieram as visitas, os 14 dias de cada leitura.

O resumo mostra os downloads no total e por versão, os novos desde a leitura anterior e os dos últimos 7 e 30
dias (com "desde DD/MM" quando o histórico é mais curto ou falta a leitura daquele dia). Como o GitHub só guarda
14 dias de visitas, rodar ao menos uma vez a cada duas semanas não deixa buraco. As contas ficam em
`scripts/lib/stats.mjs` (sem ler nem gravar nada) e são testadas em `tests/unit/stats.test.ts`.

## Desempenho (medido em 17/12/2026, versão 0.7.0)

PC de referência: Ryzen 5 4500 (12 núcleos lógicos), Windows 10. "1 núcleo" = 100% de um núcleo lógico.

| Situação | Processador | Memória própria (4 processos) |
|---|---|---|
| Parado, sem partida | 0% | ~105 MB |
| Partida real de 43 min, preenchendo sozinho | média 3,9% de 1 núcleo (~0,3% do processador todo); 95% do tempo abaixo de 11% | 117 a 124 MB, estável |
| Simulação no ritmo do Dota (2 pacotes/s) | 2,8% de 1 núcleo | ~120 MB |
| Estresse: 10x o ritmo do Dota por 2 min | 6,4% de 1 núcleo | ~125 MB, volta a ~121 MB |

A janela aparece ~0,5 s depois de abrir. O app responde a cada pacote do jogo em ~1 ms (99% abaixo de 4 ms). Na
partida real, a memória não cresceu do minuto 5 ao 45, sem sinal de vazamento. Os picos curtos (até 35% de 1
núcleo por 10 s) vieram de cliques no modo completo, não do jogo.
