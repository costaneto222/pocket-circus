# Circo de Bolso

Um painel que fica **por cima do Dota 2** enquanto você joga o Circo da Loucura (Midway of Madness) e mostra o
que fazer agora: dicas por herói e por ato, a fila de itens da build, o que dá para comprar com o seu ouro, a
próxima habilidade, a composição do time, onde gastar as Engrenagens e a cola dos chefes. Vale para os 31
heróis do modo. Com a integração
oficial do Dota instalada, herói, ouro, itens e ato se preenchem sozinhos.

É só uma janela: ele **não mexe no jogo nem lê a memória dele**.

## Instalar

1. Feche o Circo de Bolso, se estiver aberto (ícone da tenda na bandeja, **Sair**).
2. Abra `release\Circo-de-Bolso-Instalador-0.3.0.exe` (dois cliques).
3. Pronto. Ele instala só para o seu usuário, não pede senha de administrador, cria o atalho **Circo de Bolso**
   na Área de Trabalho e no Menu Iniciar e já abre o painel.

Se você levar o instalador para outro computador, o Windows pode mostrar "O Windows protegeu o computador",
porque o instalador não tem assinatura digital paga. Clique em **Mais informações** e em **Executar assim mesmo**.

## Antes de jogar: Dota em "Janela sem borda"

No Dota: **Configurações**, aba **Vídeo**, marque **Usar configurações avançadas** e, em **Modo de exibição**,
escolha **Janela sem borda**.

Em **Tela cheia exclusiva** o jogo toma a tela inteira e nenhuma janela aparece por cima, nem a deste painel.
(Os nomes acima são os da tradução oficial do jogo. Se o menu mudar de lugar, procure por "Modo de exibição".)

## Atalhos (funcionam com o jogo em foco)

| Atalho | O que faz |
| --- | --- |
| `Ctrl+Shift+O` | Mostra ou esconde o painel |
| `Ctrl+Shift+M` | Alterna entre o modo compacto e o completo |
| `Ctrl+Shift+C` | Liga ou desliga o **clique atravessa** (clicar no jogo através do painel) |

O ícone da tenda na bandeja do Windows (perto do relógio; às vezes dentro da setinha `^`) também mostra,
esconde, troca o modo e fecha o app.

## Como usar

**Modo compacto** (coluna estreita, para deixar aberto durante a partida):

- **Herói**: o botão de cima mostra o herói atual. **Trocar** abre a grade com os 31, separados em grátis e
  "para liberar" (100 Engrenagens), cada grupo em ordem alfabética. Tocar num herói escolhe e fecha; Esc também
  fecha. Com "Preencher sozinho" funcionando, o herói vem do jogo: o botão mostra "do jogo" e não abre a grade.
- **Ato** (Ato 1, 2, 3 ou Cogliacci): com "Preencher sozinho" funcionando, vem do jogo (veja abaixo).
- **O que fazer agora**: as dicas mudam conforme o ato, as lembranças marcadas e os itens na mochila. Em
  vermelho, o que é urgente. "Peguei" marca a lembrança citada. "Ver mais dicas" abre o resto. Com os dados
  do jogo, a primeira dica é o **próximo ponto de habilidade** (por exemplo "Momento de Coragem (2/4)").
- **Fila da build**: os itens da build na ordem, começando pelo **da vez**, com barra de progresso, quanto
  ouro falta e a lista de compras. "Prontos" mostra o que você já fechou. Logo acima, uma linha diz o que
  **dá para comprar agora** com o seu ouro, e o que vem depois.
- **Ouro agora**: digite seu ouro e o painel destaca as peças que cabem e avisa quando dá para fechar um item.
- **Buscar item ou lembrança**: aceita o nome em português ou em inglês, sem precisar de acento. `Enter`
  adiciona o primeiro resultado e o cursor continua na busca para você adicionar o próximo.
- **Nova run** zera só o herói atual. Você tem 10 segundos para **Desfazer**.

**Modo completo** (janela grande, para estudar entre partidas): Run atual (lembranças, árvore de componentes
clicável, mochila), Composição, Troca Estranha e Chefes.

Arraste a janela pela barra vermelha do topo e redimensione pelas bordas. A engrenagem abre as opções:
opacidade do fundo (de 30% a 100%; o texto continua legível), clique atravessa, foco, preencher sozinho,
gravação do que o jogo envia e ajuda.

Posição, tamanho, opacidade, modo, e a run de cada herói ficam guardados de uma sessão para a outra.

## O painel e o foco do jogo

- **Clicar no painel não tira o foco do Dota.** Suas teclas continuam indo para o jogo.
- Ao clicar num campo de texto (ouro, busca), o painel pega o teclado só para você digitar. `Enter` no ouro,
  `Esc` em qualquer campo, ou um clique no jogo devolvem o teclado ao Dota.
- Com o **clique atravessa** ligado aparece uma faixa no topo do painel e os cliques passam direto para o
  jogo. O app sempre abre com ele desligado.
- Se preferir o comportamento comum de janela, desligue "Não tirar o foco do jogo" nas opções.

## Preencher sozinho (herói, ouro e itens vindos do jogo)

O Dota tem um recurso oficial, o Game State Integration: o próprio jogo envia o estado da partida para um
programa no seu PC. Com ele, o painel se preenche sozinho.

- Fica em **opções (engrenagem), "Preencher sozinho"**. Vem **ligado**, mas só funciona no PC onde a
  integração está instalada (abaixo). Sem ela, o painel fica igual ao de antes e não avisa nada.
- Na partida, a faixa fina do topo diz **"Do jogo: Legion, ouro e itens."** A partir daí:
  - o **herói** do painel é o do jogo, qualquer um dos 31 (o botão do herói mostra "do jogo");
  - **ouro** e **mochila** vêm do jogo e não dá para editar (aparece a etiqueta "do jogo");
  - o **ato** muda sozinho pelo lugar do mapa onde o herói está. É um **palpite**, e o painel avisa. Errou?
    Toque no ato certo: o painel respeita a sua escolha até o herói ir para outro lugar;
  - **partida nova** zera as lembranças e o ato do herói, com 10 segundos para **Desfazer**.
- **Lembranças** continuam à mão: o jogo não envia quais você pegou. Troca Estranha e Engrenagens também.
- Se o Dota parar de enviar (fechou o jogo, caiu), o painel guarda os últimos valores e ouro e itens voltam a
  ser editáveis. Com um herói que o painel não conhece, a faixa avisa e o painel fica como está.
- Desligar "Preencher sozinho" devolve tudo para o jeito manual.

### A integração com o Dota

Para o Dota enviar, ele precisa de um arquivo de configuração na pasta dele (é assim que o recurso da Valve
funciona) e da opção de inicialização `-gamestateintegration`. O arquivo é este, e é o **único** que este projeto
coloca numa pasta do jogo:
`<pasta da Steam>\steamapps\common\dota 2 beta\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg`

O Dota só lê esse arquivo ao abrir: depois de instalar, **feche e abra o jogo**. Para desfazer: apague aquele
arquivo (ou rode `npm run gsi -- remove` na pasta do projeto).

### Gravar o que o jogo envia

Outra opção, **desligada** por padrão: guarda neste PC tudo o que o Dota envia, para conferir o que mudou depois
de um patch. Fica em `%APPDATA%\Circo de Bolso\sonda`, no máximo 80 MB. Seu nome, seus identificadores da Steam,
o texto do chat e a chave da integração nunca vão para o disco.

## É seguro? Dá ban?

O que o app faz e não faz:

- **Não** lê a memória do Dota, **não** injeta nada, **não** abre nem inspeciona o processo do jogo, **não**
  captura a tela e **não** toca em nenhum arquivo do jogo.
- **Não usa internet.** O app não se conecta a nada e todo pedido de rede da tela é bloqueado. A única saída é
  você clicar no nome de uma fonte no rodapé, que abre o site no seu navegador.
- Com a integração instalada e "Preencher sozinho" ou "Gravar o que o jogo envia" ligado, o app **escuta** em
  `127.0.0.1`, um endereço que só existe dentro do seu PC: outro computador da rede não alcança. Ele só aceita o
  que vem com a chave que está no arquivo de configuração do Dota e recusa pedidos de páginas da internet. Sem
  a integração, ou com as duas opções desligadas, não escuta nada. O app nunca cria a integração sozinho.
- Não pede administrador, não inicia com o Windows e não instala nada além dele mesmo.
- Um teste automático (`tests/unit/safety.test.ts`) impede que qualquer uma dessas coisas entre no código.

Para o jogo, ele é uma janela comum por cima, como um bloco de notas ou o Discord. Em 2023 a Valve baniu contas
que usavam programas que **liam dados do cliente do Dota**; este app não faz isso. A Valve não publica uma lista
de programas permitidos, então ninguém pode prometer risco zero, mas não há nada aqui que o anticheat procure.

O Game State Integration é um recurso oficial da Valve, o mesmo que ferramentas de transmissão usam: o app não
lê o jogo, é o jogo que envia. Detalhes em `docs/kickoff-fase-3.md`.

## Onde ficam seus dados

`%APPDATA%\Circo de Bolso` (cole isso na barra de endereço do Explorador de Arquivos):

- `state.json`: herói, ato, ouro, mochila, lembranças e time. Uma run por herói.
- `window.json`: posição, tamanho, opacidade, modo e se "Preencher sozinho" e a gravação estão ligados.
- `gsi.json`: a porta e a chave da integração com o Dota. O app só lê este arquivo.
- `trajetos\`: um arquivo por partida (as 10 últimas) com o caminho do herói no mapa, o palpite de ato e o ato
  que o painel mostrava. Serve para melhorar o palpite. Sem nome nem identificadores.
- `sonda\`: o que foi gravado do jogo, uma pasta por sessão (`resumo.json`, `campos.json` e os retratos).
- `*.bak`: a gravação anterior. Se um arquivo corromper (queda de energia), o app recupera daqui e avisa.
- `error.log`: só aparece se der algum erro.

Desinstalar o app **não apaga** essa pasta.

## Se algo der errado

| Sintoma | O que fazer |
| --- | --- |
| O painel não aparece por cima do jogo | O Dota está em Tela cheia exclusiva. Troque para **Janela sem borda**. |
| Um atalho não funciona | Outro programa já usa a mesma combinação. Abra "Ajuda e atalhos" nas opções: o atalho com problema aparece marcado. Rodar o Dota como administrador também pode impedir os atalhos: abra o jogo normalmente. |
| Cliquei no painel e nada acontece | O clique atravessa está ligado (faixa no topo). Aperte `Ctrl+Shift+C`. |
| Minhas teclas não chegam no jogo | O cursor ficou num campo do painel. Aperte `Esc` ou clique no jogo. |
| A janela sumiu ou ficou fora da tela | Ícone da bandeja, **Trazer a janela de volta para a tela**. |
| Na partida, a faixa não diz "Do jogo" e o ouro não muda sozinho | Feche e abra o Dota (ele só lê a configuração ao abrir). Se continuar: na Steam, botão direito no Dota 2, **Propriedades**, **Opções de inicialização**, e confira se tem `-gamestateintegration`. |
| A faixa diz que a ligação com o Dota não está instalada | Falta o arquivo de configuração neste PC. Veja "A integração com o Dota". |
| O ato mudou errado | Toque no ato certo. O painel respeita até o herói ir para outro lugar do mapa. |
| Não consigo editar ouro nem mochila | Estão vindo do jogo (etiqueta "do jogo"). Para editar à mão, desligue "Preencher sozinho". |
| Um item que comprei não aparece na mochila | A mochila do painel só mostra itens das builds. Se for um deles, o modo pode ter mudado o nome: veja "Atualizar os dados depois de um patch". |
| Não acho o ícone da bandeja | Clique na setinha `^` ao lado do relógio. Arraste a tenda para a barra para ela ficar sempre à vista. |

## Desinstalar

Configurações do Windows, **Aplicativos**, **Circo de Bolso**, **Desinstalar**. Suas runs continuam salvas.

O desinstalador não mexe na pasta do Dota. Se a integração foi instalada, apague também o arquivo
`gamestate_integration_circo.cfg` (caminho na seção "Gravar o que o jogo envia").

## Limites conhecidos

- Os 31 heróis do modo, com os dados de 16 de dezembro de 2026: números do dotacounterpick (milhões de
  partidas) e guias do midwaymadness.org. Quando os dois discordam, valem os números. Para alguns heróis o guia
  é curto, e a ordem de habilidades ou de compra foi deduzida dos números: a nota de cada herói ("Skills e
  aprimoramentos") diz de onde veio. As fontes estão no rodapé do modo completo. **Confira depois de cada
  patch do modo.**
- Lembranças são marcadas à mão: o jogo não envia quais você pegou. Sem a integração, ato, ouro e mochila
  também.
- O ato vem de um palpite pelo lugar do mapa, feito com uma partida gravada. Ele melhora com mais partidas.
- Testado em Windows 10, tela 1920x1080 com escala de 100%.

---

## Para mexer no código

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
npm run gsi -- status               # confere a integração com o Dota (install e remove: só com o Costa)
npm run mode -- check               # compara a tabela de nomes e as receitas com os arquivos do modo
npm run mode -- acts                # quanto o palpite de ato acertou nas partidas guardadas
npm run heroes -- ref <pasta>       # material de referência para refazer as builds (roteiro na skill)
npm run heroes -- merge <pasta>     # junta a pesquisa das builds em data/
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
  ato à mão); sem a integração nada escuta; desligar "Preencher sozinho"; gravar em arquivo; porta ocupada.
- **Reais** (`tests/real`): foco, atalhos, clique atravessa, arrastar e o app instalado, com mouse e teclado
  de verdade por cima de uma janela que faz papel de jogo. Existem porque a ferramenta de teste comum
  (Playwright) esconde defeitos de foco.

## Atualizar os dados depois de um patch

Roteiro completo: `.claude/skills/dota-patch-update/SKILL.md` (no Claude Code, peça "saiu patch do Dota,
atualize o Circo de Bolso"). Primeiro passo: `npm run mode -- check`, que lê os arquivos do modo instalados com
o Dota (só leitura) e diz o que mudou; `npm run mode -- write` regrava `data/game-names.json` (nomes internos do
jogo e nomes oficiais em português) e acrescenta a `data/recipes.json` os itens que as builds usam e ainda não
estavam lá. Herói novo ou builds velhas: a skill tem o passo das builds (`npm run heroes`), com pesquisa em
paralelo nas duas fontes.

Os dados ficam em `data/*.json` (`heroes.json`, `recipes.json`, `bosses.json`, `teams.json`, `perks.json`,
`skills.json`; as regras das dicas ficam em `tips.json`). O painel `circo-de-bolso.html` ficou só como
referência histórica: `npm run extract` não passa por cima dos heróis revisados, nem com `--force`.

Depois: `npm test` (acusa receita com custo errado, item sem tradução, dica citando item que não existe),
atualize a data em `data/meta.json` e rode `npm run dist`.
