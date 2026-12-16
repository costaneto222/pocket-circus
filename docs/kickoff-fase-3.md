# Fase 3: preencher herói, ouro e itens sozinho (GSI)

**Estado em 16/12/2026 (versão 0.3.0):** preenchimento automático **pronto**. Falta o Costa jogar uma partida com
ele e o painel conferir o palpite de ato (`npm run mode -- acts`).

## O que a partida de 16/12/2026 mostrou (sonda, Legion Commander, ~48 min)
O GSI funciona no Circo da Loucura (addon `dark_carnival`, mapa `camp`).

**Vem do jogo:**
- herói (`hero.name`, nome interno da Valve), desde a escolha de herói;
- ouro (`player.gold`), igual aos custos das receitas;
- itens nos espaços 0 a 8 e no esconderijo, com nome interno (o espaço neutro guarda o ativador de lembranças);
- habilidades com nível (inclusive acima do máximo: lembranças e aprimoramentos somam níveis);
- posição no mapa (`xpos`, `ypos`) e relógio da partida;
- id da partida e fases (escolha, jogo, fim).

**Não vem:** ato, arena ou chefe; lembranças que você pegou; Troca Estranha; Engrenagens; heróis dos aliados.
Entre o chefe 1 e o ato 2 há um minijogo de monociclo em que o herói troca de habilidades.

**Privacidade:** os eventos trazem o texto do chat. O receptor apaga o texto antes de qualquer uso, e nome,
identificadores da Steam e a chave nunca são guardados.

## O que o Costa decidiu (16/12/2026)
1. Preencher herói, ouro e itens sozinho, **ligado por padrão** no PC onde a integração está instalada.
2. O jogo manda: ouro e itens ficam "do jogo" e não dá para editar. Se os dados pararem, o último valor fica e
   volta a ser editável.
3. Trocar de herói no jogo troca o herói do painel. Herói que o painel não conhece: a faixa avisa e o painel fica.
4. Partida nova zera lembranças e ato do herói, com 10 segundos para desfazer.
5. Ato por palpite do lugar do mapa, marcado como "palpite", corrigido com um toque. Conferir o acerto na próxima
   partida.
6. Pode ler (só leitura) os arquivos do modo na pasta do Dota, para a tabela de nomes. E preparar um roteiro para
   quando sair patch: skill `.claude/skills/dota-patch-update`.
7. Na tela: "Dá para comprar agora", "Próxima habilidade" e a fila de itens da build.

Decisão de tela tomada sem perguntar (fácil de voltar): "Mais perto de concluir" virou **"Fila da build"**: o item
da vez, os seguintes e os prontos, na ordem da build.

## O que existe
- `src/shared/game.ts`: lê o pacote (herói, ouro, itens, habilidades, posição), palpite de ato (`ActTracker`:
  ponto conhecido mais perto, firme por 10 s de jogo, só avança, a correção à mão vale até o herói sair do lugar)
  e próxima habilidade (ordem de `data/skills.json`, regra de níveis do Dota).
- `src/shared/engine.ts`: `buildQueue` (fila da build) e `buyNow` (o que dá para comprar com o ouro, peça por
  peça; receita só depois das peças dela).
- `src/main/gsi.ts`: receptor. Entrega o pacote limpo ao painel; grava na `sonda` só com "Gravar" ligado.
- `src/main/routes.ts`: um trajeto por partida em `%APPDATA%\Circo de Bolso\trajetos` (as 10 últimas).
- `src/main/settings.ts`: versão 2 das opções. Quem vinha da 0.2.0 com a gravação ligada passa a ter a gravação
  desligada e "Preencher sozinho" ligado.
- `scripts/mode-data.mjs` (`npm run mode -- check | write | dump | acts`) e `scripts/mode/extract.mjs`: leem a
  pasta `dark_carnival` e o pacote do jogo base (`pak01_dir.vpk`), só leitura.
- `data/game-names.json` (gerado), `data/mode-source.json` (SHA-1 dos arquivos lidos), `data/skills.json` e
  `data/acts.json`.
- `recipes.json` segue o jogo: no Circo o Broquel e o Anel de Basílio são itens únicos, sem receita.

## O que os arquivos do modo mostraram e ficou para o Costa
- Preço declarado diferente da soma das peças: Espada Paladina (4950 × 4850), Varinha de Salmoura (5500 × 5400),
  Visor Keen (600 × 515) e Telescópio (5675 × 5415). O painel usa a soma; conferir na loja numa partida.
- O jogo aceita receitas alternativas que o painel não conhece: Coturnos do Poder também com Túnica dos Magos ou
  Braçadeira Élfica; Avambraço também com 2 Talismãs Nulos ou 2 Tiaras Assombradas.
- Na Legion, "Snowball from Cobalt" e "Marcar Posição" são a mesma lembrança no jogo. Na lista "pular" da
  Legion, "Conexão" é a lembrança núcleo do Largo (Fundamental Threads).
- "Dois Lifestealers" no jogo se chamam Dentinhos V1 e Dentinhos V2.
- "Timeless Relic" fica em inglês no modo (o painel original escrevia "Relíquia Atemporal"); o app segue o jogo.
- 51 itens próprios do modo que nenhuma build usa (lista em `npm run mode -- check`).

## Risco de ban
Em fevereiro de 2023 a Valve declarou que programas que **leem dados do cliente do Dota** podem levar ban. O GSI
é o canal oficial, usado por ferramentas de transmissão, e não lê o cliente: é o cliente que envia. Na pasta do
jogo do Costa já havia arquivos iguais de outros programas. Ler os arquivos de texto do modo é feito por um
comando, fora do app, só para leitura. Não existe garantia escrita da Valve para cada uso. Avaliação: risco
baixo, não zero.

## Decisões da fase 2 que valem revisar com o Costa depois de ele jogar
- Clicar no painel não tira o foco do jogo; o painel só pega o teclado ao digitar num campo.
- Opacidade muda só o fundo; o texto fica sempre legível.
- No modo compacto aparecem até 4 dicas, com "Ver mais"; a busca fica no topo.
- Clique atravessa sempre começa desligado ao abrir o app.

## Prompt para começar a próxima sessão
```
Projeto: projects/circo-overlay (Circo de Bolso). Leia CLAUDE.md e docs/kickoff-fase-3.md.
Instalei a 0.3.0 e joguei uma partida do Circo da Loucura com "Preencher sozinho" ligado.
[Conte aqui: o herói, se o ato errou e você corrigiu, se ouro e itens bateram, e o que achou da fila da build,
do "dá para comprar agora" e da próxima habilidade.]
Rode "npm run mode -- acts" e me diga quanto o palpite de ato acertou; se precisar, melhore o mapa de atos com
a partida nova. Rode "npm run mode -- check" e veja se o jogo mandou item ou habilidade que a tabela não conhece.
Depois me pergunte, de uma vez, o que precisar decidir (inclusive os pontos da seção "ficou para o Costa").
```
