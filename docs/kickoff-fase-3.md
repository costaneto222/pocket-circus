# Fase 3: preencher ouro e itens sozinho (GSI)

**Estado em 16/12/2026:** fases 1 e 2 entregues (versão 0.1.0, instalador em `release/`). A fase 3 **não foi
começada** e só começa com duas confirmações do Costa:

1. Ele aprovou as fases 1 e 2 depois de jogar com o painel.
2. Ele confirmou a instalação do arquivo de configuração do GSI, sabendo o caminho exato (abaixo).

## O que é
O Game State Integration (GSI) é um recurso oficial da Valve: o próprio Dota envia o estado da partida, em JSON,
para um endereço HTTP que o jogador configura. O app não lê nada do jogo; é o jogo que manda. Com isso o painel
preencheria sozinho o **ouro** e a **mochila**.

## Onde vai o arquivo de configuração
```
<pasta da Steam>\steamapps\common\dota 2 beta\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg
```
- A pasta `gamestate_integration` pode não existir: precisa ser criada.
- O Dota lê esse arquivo **ao abrir**. Mudou o arquivo, reinicie o jogo.
- Pelo que a pesquisa achou, ainda é preciso a opção de inicialização `-gamestateintegration` (Steam, botão
  direito no Dota 2, Propriedades, Opções de inicialização). Confirmar na prática.
- É o único arquivo que o app colocaria numa pasta do jogo. É um arquivo novo de texto; nenhum arquivo do
  jogo é alterado. Remover o arquivo desfaz tudo.

## O que a pesquisa achou (só leitura na web, **nada disso foi testado no jogo**)
- **Funciona no Circo da Loucura?** Um repositório da comunidade relata que sim: o modo roda como addon
  `dark_carnival`, mapa `camp`, e chegam os blocos de herói, itens, jogador e habilidades. É **uma fonte só,
  não verificada**. A documentação da Valve não fala de modos de evento. Tratar como "provável, a confirmar".
- **O que não chega:** lembranças, ofertas da loja e progresso das salas. Lembranças e ato continuariam manuais.
- **Campos úteis:** `player.gold`, `items.slot0` a `items.slot8` (mais os de reserva), `hero.name`,
  `map.game_state`. Os itens vêm com nome interno (`item_boots`), então precisa de uma tabela para os nomes
  usados em `data/recipes.json`.
- **Risco de ban:** em fevereiro de 2023 a Valve declarou que apps que **leem dados do cliente do Dota** podem
  levar ban permanente. O GSI é o canal oficial, usado por ferramentas de transmissão, e não lê o cliente: é o
  cliente que envia. Não existe uma garantia escrita da Valve para cada uso. Avaliação: risco baixo, não zero.

## O que muda no projeto
- O app passaria a **escutar** em `127.0.0.1` (um servidor HTTP local). Hoje ele não usa rede nenhuma e o teste
  `tests/unit/safety.test.ts` proíbe isso. A fase 3 precisa abrir uma exceção estreita e explícita nesse teste:
  só `node:http`, só escutar, só em `127.0.0.1`, nunca conectar para fora. **Essa mudança é decisão do Costa.**
- O mesmo teste proíbe hoje qualquer menção a pastas do jogo no código. A fase 3 precisa permitir só o
  caminho do arquivo de configuração acima.

## Plano sugerido
1. **Sonda antes de construir.** Com a confirmação do Costa, criar o arquivo de configuração e rodar um
   receptor mínimo que só grava o que chegar durante uma partida do Circo. Olhar o JSON real. Se não chegar
   nada no modo de evento, a fase 3 para aqui e o Costa é avisado.
2. Tabela `data/gsi-items.json` (nome interno para nome do painel) com teste que cobre todos os itens das builds.
3. Receptor de verdade: só `127.0.0.1`, porta fixa, token do arquivo de configuração conferido, limite de
   tamanho do corpo, e o JSON passa por uma limpeza como a de `src/shared/state.ts`.
4. Na tela: chave "Preencher sozinho" (desligada por padrão), indicador de "recebendo dados do jogo" e o
   preenchimento manual continua funcionando. Se os dados pararem de chegar, o painel não apaga nada.
5. Botões "Instalar integração" e "Remover integração" que mostram o caminho completo antes de gravar.
6. Testes: receptor recusa origem de fora, token errado e corpo grande; ponta a ponta com um JSON gravado na sonda.

## Decisões da fase 2 que valem revisar com o Costa depois de ele jogar
- Clicar no painel não tira o foco do jogo; o painel só pega o teclado ao digitar num campo (liga e desliga no
  menu de opções).
- Opacidade muda só o fundo; o texto fica sempre legível.
- No modo compacto aparecem até 4 dicas, com "Ver mais"; a busca fica no topo.
- Ouro e ato são guardados por herói. "Nova run" zera só o herói atual, com 10 segundos para desfazer.
- Clique atravessa sempre começa desligado ao abrir o app.

## Prompt para começar a próxima sessão
```
Projeto: projects/circo-overlay (Circo de Bolso). Leia CLAUDE.md e docs/kickoff-fase-3.md.
Joguei com o painel e aprovo as fases 1 e 2. [Diga aqui o que quer ajustar, se houver.]
Quero a fase 3 (GSI). Confirmo a criação do arquivo
<pasta da Steam>\steamapps\common\dota 2 beta\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg
Comece pela sonda: descubra o que o Dota envia numa partida do Circo da Loucura e me mostre antes de construir.
```
