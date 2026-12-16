# Fase 3: preencher herói, ouro e itens sozinho (GSI)

**Estado em 16/12/2026 (versão 0.2.0):** a **sonda** está pronta e instalada no PC do Costa. O preenchimento
automático **não foi construído nem aprovado**. Próximo passo: ler o que a sonda gravou numa partida do Circo
da Loucura, mostrar ao Costa e só então construir.

## O que o Costa aprovou (16/12/2026)
- Criar o arquivo de configuração do GSI na pasta do Dota (caminho abaixo).
- O app escutar em `127.0.0.1` para a sonda.
- **Não** aprovou ainda: o preenchimento automático. Ele quer ver o resultado da sonda antes.

## O que é
O Game State Integration (GSI) é um recurso oficial da Valve: o próprio Dota envia o estado da partida, em JSON,
para um endereço HTTP que o jogador configura. O app não lê nada do jogo; é o jogo que manda.

## O que existe hoje
- `src/main/gsi.ts`: receptor. Só `127.0.0.1`, só POST, confere a chave, recusa pedido de navegador e pacote
  acima de 1 MB. Liga só com a opção "Gravar o que o jogo envia" (menu da engrenagem; desligada por padrão).
- Grava em `%APPDATA%\Circo de Bolso\sonda\<data e hora>\`:
  - `campos.json`: todo campo visto, com um exemplo de valor (o mapa do que o jogo envia);
  - `resumo.json`: quantos pacotes chegaram, quantos foram recusados e por quê;
  - `retrato-NNNN.json`: o pacote inteiro, a cada mudança de fase, herói, nível ou itens, e a cada 30 segundos
    de partida. Sem nome, sem identificadores da Steam e sem a chave.
- `scripts/gsi-config.mjs` (`npm run gsi -- status | install | remove`): cria os dois arquivos da integração.
- No PC do Costa, criados em 16/12/2026:
  - `C:\Program Files (x86)\Steam\steamapps\common\dota 2 beta\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg`
  - `%APPDATA%\Circo de Bolso\gsi.json` (porta 38417 e a chave) e a opção já ligada em `window.json`.
- O perfil da Steam usado por último já tem a opção de inicialização `-gamestateintegration`.

## O que ainda não se sabe (a sonda responde)
- **O GSI funciona no Circo da Loucura?** Uma fonte da comunidade, não verificada, diz que sim (addon
  `dark_carnival`, mapa `camp`). A documentação da Valve não fala de modos de evento.
- Se funciona: o `hero.name` vem certo para os quatro heróis? Os itens do modo aparecem em `items.slot*` com que
  nomes internos? O ouro do modo é o `player.gold`? Algum campo indica o ato ou a sala? Lembranças aparecem em
  algum lugar (itens neutros, habilidades, modificadores)?
- **Se a pasta `sonda` estiver vazia** depois de uma partida com a faixa em "Esperando o Dota": o jogo não
  enviou nada. Conferir, nesta ordem: o Dota foi reiniciado depois de 16/12; a opção de inicialização; e só
  então concluir que o modo de evento não envia. Nesse caso a fase 3 para aqui e o Costa é avisado.

## Depois da sonda (só com o "sim" do Costa)
1. Tabela `data/gsi-items.json` (nome interno para o nome usado em `data/recipes.json`) e de heróis, com teste
   cobrindo todos os itens das builds.
2. O receptor passa a entregar um estado limpo ao painel (herói, ouro, mochila), com a mesma limpeza de
   `src/shared/state.ts`. Reaproveitar os retratos da sonda como dados de teste.
3. Na tela: chave "Preencher sozinho" (desligada por padrão), indicador de dados chegando, e o preenchimento
   manual continua valendo. Se os dados pararem, o painel não apaga nada.
4. Decisões de experiência a perguntar antes: o que acontece quando o jogo e o que foi marcado à mão
   discordam; se trocar de herói no jogo troca o herói do painel sozinho; o que continua manual.
5. Manter a trava: `tests/unit/safety.test.ts` já descreve a exceção (um arquivo, só escutar, só `127.0.0.1`).

## Risco de ban
Em fevereiro de 2023 a Valve declarou que programas que **leem dados do cliente do Dota** podem levar ban. O GSI
é o canal oficial, usado por ferramentas de transmissão, e não lê o cliente: é o cliente que envia. Na pasta do
jogo do Costa já havia arquivos iguais de outros programas. Não existe garantia escrita da Valve para cada uso.
Avaliação: risco baixo, não zero.

## Decisões da fase 2 que valem revisar com o Costa depois de ele jogar
- Clicar no painel não tira o foco do jogo; o painel só pega o teclado ao digitar num campo.
- Opacidade muda só o fundo; o texto fica sempre legível.
- No modo compacto aparecem até 4 dicas, com "Ver mais"; a busca fica no topo.
- Ouro e ato são guardados por herói. "Nova run" zera só o herói atual, com 10 segundos para desfazer.
- Clique atravessa sempre começa desligado ao abrir o app.

## Prompt para começar a próxima sessão
```
Projeto: projects/circo-overlay (Circo de Bolso). Leia CLAUDE.md e docs/kickoff-fase-3.md.
Joguei uma partida do Circo da Loucura com o painel aberto e a gravação ligada.
[Conte aqui o que a faixa do topo mostrou e o que achou do painel no jogo.]
Leia o que a sonda gravou em %APPDATA%\Circo de Bolso\sonda (rode "npm run gsi -- status") e me mostre, em
português simples, o que o Dota envia nesse modo: herói, itens, ouro, e o que não vem. Depois me diga o que dá
para preencher sozinho e me pergunte, de uma vez, o que precisar decidir. Não construa antes de eu responder.
```
