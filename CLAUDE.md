# circo-overlay — Circo de Bolso

App de Windows (Electron + TypeScript) que fica **por cima** do Dota 2 no modo Circo da Loucura (Midway of
Madness) e diz o que fazer: dicas por herói e ato, itens mais perto de fechar, lista de compras, composição,
Troca Estranha e chefes. Não é jogo e não usa o kit de jogos. Uso do dia a dia e instalação: `README.md`.

## Regra número 1: nada de ban
O app é **só uma janela por cima**. Ele não lê memória, não injeta código, não abre nem inspeciona o processo
do Dota, não captura a tela e não toca em arquivo do jogo. Não se conecta a nada, não usa módulo nativo nem roda
outro programa.

- `tests/unit/safety.test.ts` trava isso (lista fechada de imports e de APIs do Electron). **Não afrouxe esse
  teste sem o Costa aprovar.**
- Zero dependência de execução (`dependencies` fica vazio). Tudo é `devDependencies` com versão exata.
- **Única exceção de rede** (aprovada pelo Costa em 16/12/2026): `src/main/gsi.ts` **escuta** em `127.0.0.1` o
  que o próprio Dota envia pelo Game State Integration (recurso oficial da Valve), e só com a opção "Gravar o
  que o jogo envia" ligada (desligada por padrão). Nunca liga para fora. O teste de segurança descreve e trava
  essa exceção.
- Fase 3, estado: a **sonda** (gravar o que chega) está pronta. O **preenchimento automático não foi aprovado**:
  antes, ler a pasta `sonda` e mostrar ao Costa o que o jogo envia no Circo. Ver `docs/kickoff-fase-3.md`.
- `npm run gsi -- install` escreve um arquivo numa pasta do jogo: só rode com a confirmação do Costa e dizendo
  o caminho exato. Nenhum código dentro de `src/` conhece pasta do jogo.

## Mapa
- `circo-de-bolso.html`: o painel web original. Fonte dos dados; não é usado pelo app.
- `data/*.json`: heróis, receitas, nomes em português, chefes, times, Troca Estranha, `tips.json` (regras das
  dicas) e `meta.json` (fontes e data). Gerados por `npm run extract`, menos `tips.json`, que é escrito à mão.
- `src/shared/`: regras puras (`engine.ts`), estado e limites (`state.ts`), dados, tipos e canais.
- `src/main/`: janela, atalhos, bandeja, foco, gravação à prova de queda (`json-store.ts`), enquadramento na
  tela (`settings.ts`) e o receptor da sonda (`gsi.ts`, sem Electron: lê `gsi.json`, grava em `sonda/`).
- `scripts/gsi-config.mjs`: instala, confere ou remove a integração com o Dota (fora do app, por comando).
- `src/preload/`: a ponte. A página só enxerga as funções de `window.circo`.
- `src/renderer/`: uma página só para os dois modos (compacto e completo), montada sem `innerHTML`.
- `electron-builder.yml`: instalador (um clique, por usuário, sem administrador, executável travado).

## Comandos
- `npm start`: monta e abre o app.
- `npm test`: tipos + testes unitários (inclui o de segurança e "custo da receita = componentes + receita").
- `npm run test:migration`: compara dados e dicas com o painel original (milhares de estados aleatórios).
- `npm run test:e2e`: abre o app de verdade e usa a tela. Feche o app instalado antes (os atalhos são globais).
- `npm run test:real -- all`: mouse e teclado reais por cima de uma janela que faz papel de jogo (`focus`,
  `window`, `blackbox`, `hideshow`). Toma o mouse por alguns minutos e assume tela 1920x1080.
- `npm run dist`: gera `release/Circo-de-Bolso-Instalador-<versão>.exe`.
- `npm run gsi -- status`: mostra se a integração com o Dota está instalada e quantas sessões foram gravadas.
- Depois de um `npm ci`, o npm 11 não roda scripts de instalação: baixe o Electron com
  `npx --no-install install-electron`.

## Como trabalhar aqui
- Tudo que o usuário lê é pt-BR simples. Nomes de itens, habilidades e chefes como no Dota em português.
- Mudou a tela? Abra o app, tire a captura e **olhe**, nos dois modos e com opacidade baixa.
- Mudou foco, clique atravessa, atalho, arrastar, redimensionar ou opção da janela? Rode `tests/real`. **Com o
  Playwright ligado ao app, defeito de foco e de janela não aparece** (provavelmente pela emulação de foco que
  ele liga): o app passou em todos os testes de ponta a ponta e, rodando solto, ignorava 1 em cada 4 cliques
  depois de esconder e mostrar (janela "encoberta" do Chromium, ver o comentário em `src/main/main.ts`). Antes
  de entregar, rode `blackbox` e `hideshow` no app empacotado.
- Patch novo do modo: atualize `circo-de-bolso.html` ou os JSON, rode `npm run extract -- --force` se for pelo
  painel, e depois `npm test` e `npm run test:migration`.
- Dados do usuário ficam em `%APPDATA%\Circo de Bolso` (`state.json`, `window.json`, `gsi.json`, `sonda/`). Testes usam
  `CIRCO_USER_DATA` para nunca tocar nessa pasta.
- Commits em inglês (Conventional Commits, escopo = módulo). O repo não tem remoto: não há push.
