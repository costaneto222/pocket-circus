# Circo de Bolso

Um painel que fica **por cima do Dota 2** enquanto você joga o Circo da Loucura (Midway of Madness) e mostra o
que fazer agora: dicas por herói e por ato, os itens mais perto de fechar, a lista de compras, a composição do
time, onde gastar as Engrenagens e a cola dos chefes.

É só uma janela. Ele **não lê nem altera nada do jogo**.

## Instalar

1. Abra `release\Circo-de-Bolso-Instalador-0.1.0.exe` (dois cliques).
2. Pronto. Ele instala só para o seu usuário, não pede senha de administrador, cria o atalho **Circo de Bolso**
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

- Escolha o **herói** e o **ato** (Ato 1, 2, 3 ou Cogliacci).
- **O que fazer agora**: as dicas mudam conforme o ato, as lembranças marcadas e os itens na mochila. Em
  vermelho, o que é urgente. "Peguei" marca a lembrança citada. "Ver mais dicas" abre o resto.
- **Mais perto de concluir**: até 3 itens da sua build, com barra de progresso, quanto ouro falta e a lista de
  compras. Toque numa peça quando comprar.
- **Ouro agora**: digite seu ouro e o painel destaca as peças que cabem e avisa quando dá para fechar um item.
- **Buscar item ou lembrança**: aceita o nome em português ou em inglês, sem precisar de acento. `Enter`
  adiciona o primeiro resultado e o cursor continua na busca para você adicionar o próximo.
- **Nova run** zera só o herói atual. Você tem 10 segundos para **Desfazer**.

**Modo completo** (janela grande, para estudar entre partidas): Run atual (lembranças, árvore de componentes
clicável, mochila), Composição, Troca Estranha e Chefes.

Arraste a janela pela barra vermelha do topo e redimensione pelas bordas. A engrenagem abre as opções:
opacidade do fundo (de 30% a 100%; o texto continua legível), clique atravessa, foco e ajuda.

Posição, tamanho, opacidade, modo, e a run de cada herói ficam guardados de uma sessão para a outra.

## O painel e o foco do jogo

- **Clicar no painel não tira o foco do Dota.** Suas teclas continuam indo para o jogo.
- Ao clicar num campo de texto (ouro, busca), o painel pega o teclado só para você digitar. `Enter` no ouro,
  `Esc` em qualquer campo, ou um clique no jogo devolvem o teclado ao Dota.
- Com o **clique atravessa** ligado aparece uma faixa no topo do painel e os cliques passam direto para o
  jogo. O app sempre abre com ele desligado.
- Se preferir o comportamento comum de janela, desligue "Não tirar o foco do jogo" nas opções.

## É seguro? Dá ban?

O que o app faz e não faz:

- **Não** lê a memória do Dota, **não** injeta nada, **não** abre nem inspeciona o processo do jogo, **não**
  captura a tela e **não** toca em nenhum arquivo do jogo.
- **Não usa internet.** Todo pedido de rede é bloqueado dentro do app. A única exceção é você clicar no nome de
  uma fonte no rodapé, que abre o site no seu navegador.
- Não pede administrador, não inicia com o Windows e não instala nada além dele mesmo.
- Um teste automático (`tests/unit/safety.test.ts`) impede que qualquer uma dessas coisas entre no código.

Para o jogo, ele é uma janela comum por cima, como um bloco de notas ou o Discord. Em 2023 a Valve baniu contas
que usavam programas que **liam dados do cliente do Dota**; este app não faz isso. A Valve não publica uma lista
de programas permitidos, então ninguém pode prometer risco zero, mas não há nada aqui que o anticheat procure.

A leitura automática de ouro e itens (fase 3) **não está neste app**. Ela usaria o Game State Integration,
recurso oficial da Valve, e só será feita com a sua aprovação. Detalhes em `docs/kickoff-fase-3.md`.

## Onde ficam seus dados

`%APPDATA%\Circo de Bolso` (cole isso na barra de endereço do Explorador de Arquivos):

- `state.json`: herói, ato, ouro, mochila, lembranças e time. Uma run por herói.
- `window.json`: posição, tamanho, opacidade e modo.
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
| Não acho o ícone da bandeja | Clique na setinha `^` ao lado do relógio. Arraste a tenda para a barra para ela ficar sempre à vista. |

## Desinstalar

Configurações do Windows, **Aplicativos**, **Circo de Bolso**, **Desinstalar**. Suas runs continuam salvas.

## Limites conhecidos

- Quatro heróis: Legion Commander, Largo, Gyrocopter e Mirana, com os dados de dezembro de 2026. As fontes
  estão no rodapé do modo completo. **Confira depois de cada patch do modo.**
- Lembranças e ato são marcados à mão. Ouro e mochila também, até a fase 3.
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
```

O que cada teste garante:

- **Unitários**: custo de cada receita = soma dos componentes + ouro da receita; regras das dicas; gravação à
  prova de queda; enquadramento da janela na tela; a trava de segurança.
- **Migração**: os JSON e as dicas dão exatamente o mesmo resultado do painel original
  (`circo-de-bolso.html`) em milhares de estados sorteados.
- **Ponta a ponta**: busca, ouro, abas, Nova run e Desfazer, gravação, arquivo corrompido, bloqueio de rede.
- **Reais** (`tests/real`): foco, atalhos, clique atravessa, arrastar e o app instalado, com mouse e teclado
  de verdade por cima de uma janela que faz papel de jogo. Existem porque a ferramenta de teste comum
  (Playwright) esconde defeitos de foco.

## Atualizar os dados depois de um patch

Os dados ficam em `data/*.json`. Dois caminhos:

- Editar os JSON direto (`heroes.json`, `recipes.json`, `pt-br.json`, `bosses.json`, `teams.json`,
  `perks.json`; as regras das dicas ficam em `tips.json`).
- Ou atualizar o painel `circo-de-bolso.html` e rodar `npm run extract -- --force`.

Depois: `npm test` (acusa receita com custo errado, item sem tradução, dica citando item que não existe),
atualize a data em `data/meta.json` e rode `npm run dist`.
