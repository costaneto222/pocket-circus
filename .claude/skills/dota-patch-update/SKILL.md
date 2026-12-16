---
name: dota-patch-update
description: Atualiza o Circo de Bolso depois de um patch do Dota 2 ou do modo Circo da Loucura (Midway of Madness) — lê os arquivos do modo instalados (só leitura) com "npm run mode -- check", regrava a tabela de nomes do jogo, aponta receitas, custos, habilidades, lembranças e chefes que mudaram, confere o que o jogo mandou nas partidas guardadas (itens e habilidades desconhecidos, acerto do palpite de ato) e fecha com os testes. Use quando o Costa disser "saiu patch", "atualizou o Dota", "o modo mudou", "item novo não aparece", "o painel não reconhece meu herói", "o palpite de ato errou muito", ou pedir para atualizar dados, nomes ou propriedades novas do modo.
---

# Atualizar o Circo de Bolso depois de um patch

Tudo que o Costa lê é pt-BR simples, sem nome de arquivo nem jargão nas perguntas. Decisão de conteúdo
(item novo numa build, dica nova, herói novo com dicas) é dele: pergunte numa rodada só, em múltipla escolha,
com a recomendação primeiro.

## Regras que não mudam
- A pasta do jogo é **só lida**. Nada grava nela. `npm run gsi -- install` escreve lá: só com a confirmação do
  Costa e dizendo o caminho exato.
- Nada em `src/` conhece a pasta do jogo. Leitura dos arquivos do modo fica em `scripts/`.
- `tests/unit/safety.test.ts` não afrouxa sem o Costa aprovar.
- A pasta `sonda` e os trajetos são do Costa: leia, não apague.

## 1. O que o patch mudou nos arquivos do modo
```
npm run mode -- check
```
O check sai com código 1 quando a tabela de nomes está desatualizada. Leia cada seção:

| Seção | O que fazer |
|---|---|
| Arquivos do jogo que mudaram | Se for "nada", o patch não mexeu no modo: pule para o passo 3. |
| Tabela de nomes | `npm run mode -- write` regrava `data/game-names.json` (itens, heróis, habilidades, nomes oficiais em português) e `data/mode-source.json` (SHA-1 de cada arquivo lido). |
| Itens do painel sem nome interno | O item saiu ou mudou de nome no modo. Atualize `data/recipes.json` e as builds em `data/heroes.json` (pergunte ao Costa o substituto). |
| Receitas e custos | Só aviso. Corrija `data/recipes.json` quando o custo total ou as peças mudarem. Preço "declarado" diferente da soma: a loja do jogo decide; confira com o Costa numa partida. |
| Nome em português | O app já mostra o nome do jogo. Nada a fazer. |
| Habilidades e ordem | Ajuste `data/skills.json` (ordem tirada das dicas de `heroes.json`, campo `skills`). Habilidade que mudou de nome interno quebra a sugestão "Próximo ponto de habilidade". |
| Lembranças das dicas | Lembrança que não existe mais, ou duas dicas que são a mesma lembrança: corrija `data/heroes.json`. |
| Chefes | Chefe novo ou renomeado: `data/bosses.json`. |
| Partidas guardadas | Item ou habilidade que o jogo mandou e a tabela não conhece. Depois do `write`, o que continuar desconhecido é coisa nova do modo: investigue com `npm run mode -- dump`. |
| Itens próprios do modo | Candidatos para as builds. Só entram com o "sim" do Costa. |

Para investigar a fundo: `npm run mode -- dump > "<scratchpad>/modo.json"` (itens com receitas, custos,
alternativas e origem; heróis e habilidades com nível máximo; lembranças; aprimoramentos; chefes; estrutura da
run; lista de arquivos lidos). Não grave esse arquivo no repo.

O leitor (`scripts/mode/extract.mjs`) abre `game/dota_addons/dark_carnival` e o pacote do jogo base
`game/dota/pak01_dir.vpk`, só para leitura. Se o Dota estiver em outra pasta: `--dota "<pasta do Dota 2>"`.
Se o check acusar "Aviso do leitor" novo, o formato de algum arquivo mudou: confira antes de confiar no resto.

## 2. O que o jogo envia agora (quando o patch mexe no modo)
1. Peça ao Costa uma partida com "Gravar o que o jogo envia" ligado (menu da engrenagem). Antes, confirme com
   `npm run gsi -- status` que a integração está instalada.
2. Depois: `npm run gsi -- status` e leia a sessão nova em `%APPDATA%\Circo de Bolso\sonda`. Compare o
   `campos.json` com o da sessão anterior: campo novo, campo que sumiu, nome interno novo em `items`,
   `abilities` ou `hero`. Os campos que o app usa estão em `src/shared/game.ts` (`readGame`).
3. Se o pacote mudou de forma, atualize `readGame` e regrave a partida de teste (`tests/fixtures/circo-run.json`,
   só os campos usados, sem chat, nomes nem identificadores).

## 3. O palpite de ato
```
npm run mode -- acts
```
Mostra, por partida guardada, quanto o palpite bateu com o ato que o painel mostrava e quantas vezes o Costa
escolheu outro à mão. Muito "sem palpite" ou muita correção depois de um patch = as arenas mudaram de lugar.
Aí: `npm run mode -- acts --write` junta os pontos das partidas guardadas em `data/acts.json` (o ato de cada
ponto é o que o painel mostrava, então só vale para partida em que o Costa corrigiu os erros). Partida com o
mapa novo e sem correções: refaça os pontos pelo relógio, como na nota do `acts.json`.

## 4. Fechar
1. `npm test` e `npm run test:migration`. Depois de mexer em `recipes.json` ou nas dicas por causa do patch, a
   comparação com o painel original (`circo-de-bolso.html`) deixa de valer para o que mudou: atualize o painel
   original junto, ou registre a diferença no teste com o motivo.
2. `npm run test:e2e` (feche o app instalado antes). Mudou tela? Abra o app, tire captura e **olhe**.
3. Atualize `data/meta.json` (data dos dados) e suba a versão em `package.json`.
4. Commit em inglês, Conventional Commits, escopo = módulo (`fix(data): ...`, `feat(data): ...`).
5. Conte ao Costa, em português simples: o que mudou no modo, o que o painel passou a saber, o que ficou para
   ele decidir, e um checklist curto do que testar na próxima partida.
