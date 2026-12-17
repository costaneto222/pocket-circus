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
atualize o Pocket Circus"). Primeiro passo: `npm run mode -- check`, que lê os arquivos do modo instalados com
o Dota (só leitura) e diz o que mudou; `npm run mode -- write` regrava `data/game-names.json` (nomes internos do
jogo e nomes oficiais em português) e acrescenta a `data/recipes.json` os itens que as builds usam e ainda não
estavam lá. Herói novo ou builds velhas: a skill tem o passo das builds (`npm run heroes`), com pesquisa em
paralelo nas duas fontes.

Os dados ficam em `data/*.json` (`heroes.json`, `recipes.json`, `bosses.json`, `teams.json`, `perks.json`,
`skills.json`; as regras das dicas ficam em `tips.json`). O painel `circo-de-bolso.html` ficou só como
referência histórica: `npm run extract` não passa por cima dos heróis revisados, nem com `--force`.

Depois: `npm test` (acusa receita com custo errado, item sem tradução, dica citando item que não existe),
atualize a data em `data/meta.json` e rode `npm run dist`.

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
monta o instalador numa máquina do GitHub, gera `SHA256SUMS.txt`, a atestação de origem e publica o release.
Conferir um download: `gh attestation verify Pocket-Circus-Setup-<x.y.z>.exe --repo costaneto222/pocket-circus`.

## Página do projeto e doações

A página (GitHub Pages) sai de `site/src`: `page.html` é o modelo, `i18n/<língua>.json` os textos (en, pt-BR, es,
ru, todas com as mesmas chaves) e `donate.json` a fonte única dos meios de doação.

```
npm run site -- qr       # regrava os QR de doação depois de mudar donate.json
npm run build && npm run site -- social   # refaz os cartões de prévia do link (site/src/assets/social)
npm run site             # confere traduções, somas de verificação, QR e cartões, e monta em site/dist
```

A montagem recusa chave de tradução faltando, endereço com soma de verificação errada (Bitcoin bech32,
Ethereum/BSC EIP-55, Pix CRC e chave aleatória), QR que não bate com o endereço e cartão de prévia faltando. Cada
push que mexe em `site/` publica pelo `.github/workflows/pages.yml`. Para ligar GitHub Sponsors ou Ko-fi, preencha
o nome de usuário em `donate.json` e em `.github/FUNDING.yml`.

### Prévia do link

Cada língua tem a sua página (`/`, `/pt-br/`, `/es/`, `/ru/`) com título, descrição, `og:locale` e um cartão
1200x630 próprios: é o que Reddit, Discord, Telegram, WhatsApp e VK mostram quando alguém cola o endereço. O
cartão (`scripts/social-cards.mjs`) é o app de verdade na língua, recebendo um trecho da partida gravada, com o
título e a linha de segurança da página. Refaça os cartões quando a tela do app ou esses textos mudarem. O Reddit
lê a prévia uma vez só, na hora em que o post é criado: publique o site antes de postar.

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
