---
name: dota-patch-update
description: Atualiza o Pocket Circus (antigo Circo de Bolso) depois de um patch do Dota 2 ou do modo Circo da Loucura (Midway of Madness) — lê os arquivos do modo instalados (só leitura) com "npm run mode -- check", regrava a tabela de nomes do jogo, aponta receitas, custos, habilidades, lembranças e chefes que mudaram, confere o que o jogo mandou nas partidas guardadas (itens e habilidades desconhecidos, acerto do palpite de ato), refaz as builds dos heróis com pesquisa em paralelo (npm run heroes) e fecha com os testes. Use quando o Costa disser "saiu patch", "atualizou o Dota", "o modo mudou", "item novo não aparece", "o painel não reconhece meu herói", "herói novo", "as builds estão velhas", "o meta mudou", "o palpite de ato errou muito", ou pedir para atualizar dados, nomes ou propriedades novas do modo.
---

# Atualizar o Pocket Circus depois de um patch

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
| Tabela de nomes | `npm run mode -- write` regrava `data/game-names.json` (itens, heróis, habilidades, nomes oficiais em português), `data/item-info.json` (o que cada item faz, nas 5 línguas do jogo: é o balão que aparece ao passar o mouse num item) e `data/mode-source.json` (SHA-1 de cada arquivo lido). |
| Itens que as builds e dicas usam e recipes.json ainda não tem | O `write` acrescenta a `data/recipes.json`, com peças e custo tirados do modo (custo = peças + receita). |
| Heróis jogáveis sem dados no painel | O patch trouxe herói novo: faça o passo 4 só para ele. |
| Itens do painel sem nome interno | O item saiu ou mudou de nome no modo. Atualize `data/recipes.json` e as builds em `data/heroes.json` (pergunte ao Costa o substituto). |
| Receitas e custos | Só aviso. Corrija `data/recipes.json` quando o custo total ou as peças mudarem. Preço "declarado" diferente da soma: a loja do jogo decide; confira com o Costa numa partida. |
| Nome em português | O app já mostra o nome do jogo. Nada a fazer. |
| Habilidades e ordem | Ajuste `data/skills.json` (ordem tirada das dicas de `heroes.json`, campo `skills`). Habilidade que mudou de nome interno quebra a sugestão "Próximo ponto de habilidade". Depois rode `npm run mode -- abilities`: regrava `data/augments.json` e os desenhos de `assets/abilities` (as habilidades de cada herói que recebem aprimoramento); sem isso "Olhar a loja" não diz de qual habilidade é o aprimoramento à venda. O teste `icons.test.ts` acusa herói sem habilidades ou desenho faltando. |
| Lembranças das dicas | Lembrança que não existe mais, ou duas dicas que são a mesma lembrança: corrija `data/heroes.json`. |
| Chefes | Chefe novo ou renomeado: `data/bosses.json`. |
| Árvore da Troca Estranha | O `write` regrava `data/tree.json` (custos, valores e textos nas 5 línguas). Linha nova ou renomeada: confira `data/perks.json` (`plan`) e as 3 linhas de cada herói em `heroes.json` (`exchange`, nome da linha em português como no jogo); `tests/unit/tree.test.ts` acusa o que não bate. Se o leitor avisar "KV3", o formato binário mudou: ajuste `scripts/mode/kv3.mjs`. |
| Ícones (data/icons.json e assets/items) | O `write` regrava os ícones dos itens do painel, da receita e das lembranças das dicas (PNG convertido dos arquivos do jogo, só leitura: `scripts/mode/vtex.mjs`). "Ícones que faltam": item ou lembrança sem imagem no jogo, ou textura num formato novo (o leitor diz o número): ajuste `scripts/mode/vtex.mjs`. Depois do `write`, olhe uma folha com os ícones novos (cores lavadas = textura em YCoCg que o leitor não reconheceu). `tests/unit/icons.test.ts` acusa o que faltar. |
| Liberar heróis | Só aviso: o campo `unlock` de `heroes.json` diferente da lista de heróis pagos do jogo. Confira com o Costa e corrija à mão. |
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
2. Depois: `npm run gsi -- status` e leia a sessão nova em `%APPDATA%\Pocket Circus\sonda` (ou
   `%APPDATA%\Circo de Bolso\sonda`, se só essa pasta existir). Compare o
   `campos.json` com o da sessão anterior: campo novo, campo que sumiu, nome interno novo em `items`,
   `abilities` ou `hero`. Os campos que o app usa estão em `src/shared/game.ts` (`readGame`).
3. Se o pacote mudou de forma, atualize `readGame` e regrave a partida de teste (`tests/fixtures/circo-run.json`,
   só os campos usados, sem chat, nomes nem identificadores).

## 3. O ato
Desde a 0.18.0 o painel **não usa mais o palpite pelo mapa** (errou em 9 de 10 partidas guardadas): o ato vem da
fase que "Olhar a loja" lê no alto da tela ("A SEGUIR: FASE 1-3"), ou do toque do jogador. Depois de um patch,
confira se a linha continua no mesmo lugar e com o mesmo desenho: peça ao Costa uma captura da loja em 1920x1080 e
rode os testes de `tests/unit/shop-vision.test.ts` ("lê a próxima fase"); medidas em `docs/desenvolvimento.md`
(seção da 0.18.0).
```
npm run mode -- acts
```
Só serve para estudo: compara o palpite pelo mapa com o ato lido na foto, nas partidas guardadas a partir da
0.18.0 (as antigas saem marcadas "[antigo]": nelas o ato do painel era o próprio palpite). **Não rode com
`--write` sobre partidas antigas**; com partidas novas, `--write` aprende só com as que têm ato lido na foto.

## 4. Builds do time (herói novo, mudança de balanço, "as builds estão velhas")
Os dados de cada herói (lembranças com etiqueta, fila da build, ordem de habilidades, Troca Estranha,
aprimoramentos, dicas, papel e parceiros) vêm de duas fontes, lidas por ajudantes em paralelo:
dotacounterpick (números de milhões de partidas, vale quando as fontes discordam) e midwaymadness.org (guia por
herói). Endereços e regras: `hero-research.md`, nesta pasta.
1. Pergunte ao Costa, na rodada única, quais heróis refazer (todos, os que mudaram no patch, só o novo).
2. `npm run heroes -- ref "<scratchpad>/heroes"`: escreve o material de referência tirado dos arquivos do modo
   (habilidades com nome interno, aprimoramentos, loja, lembranças, ids).
3. Copie `hero-research.md` para a pasta de trabalho trocando `WORK` pelo caminho dela e dispare ajudantes em
   paralelo (cerca de 4 heróis cada), cada um lendo esse arquivo. Um deles também escreve o `_meta.json`
   (composições, time padrão, como cada herói é liberado e a força de cada um): veja o pedido usado na sessão de
   16/12/2026 no fim do `hero-research.md`. Herói revisado mantém o id das lembranças (o progresso salvo usa o id).
4. `npm run heroes -- merge "<scratchpad>/heroes" --dry` confere item fora da loja, lembrança desconhecida e falta
   de dados; sem `--dry` grava `data/heroes.json`, `tips.json`, `skills.json` e `teams.json`.
5. `npm run mode -- write` (acrescenta as receitas que faltam e liga os nomes do jogo aos heróis), depois
   `npm run mode -- check` (deve sair com 0) e os testes do passo 5.
6. Leia o que os ajudantes marcaram em `conflicts` e `unsure`: o que for decisão de conteúdo vai para o Costa.

## 4b. Build "Forte sozinho" (sempre que refizer as builds do time)
Cada herói tem duas builds: a do time (passo 4) e a "Forte sozinho" (`solo` em `heroes.json`, `tips.json` e
`skills.json`), que deixa o herói do jogador o mais forte possível em dano e sobrevivência, sem contar com o
time. O painel abre nela. Ela guarda **só o que muda** em relação à do time, então refazer a do time pede refazer
esta (o `merge` mantém a `solo` antiga, que pode ficar desatualizada).
1. Use a mesma pasta do passo 4 (o `ref` já escreveu `ref/mode-items.json`, o que cada item do modo faz, tirado
   dos arquivos do jogo) com uma pasta `research` vazia.
2. Copie `solo-research.md` e `hero-research.md` para a pasta trocando `WORK` pelo caminho dela e dispare
   ajudantes em paralelo (3 a 4 heróis cada). Herói que já joga para si sai com `"same": true`.
3. `npm run heroes -- solo "<pasta>" --dry` confere item fora da loja, lembrança desconhecida, id trocado (a mesma
   lembrança mantém o id da build do time; a linha "pule estas" com outra lista vira `skip-solo`) e dica que
   cita o que não está na build. Sem `--dry` grava; ele também mostra, por herói, o que mudou.
4. `npm run mode -- write` (receitas e ícones dos itens e lembranças novos), traduções (passo 5) e
   `tests/unit/builds.test.ts`.

## 4c. Conferir as builds com os números do dia (sem patch, "as builds estão velhas")
Quando o modo não mudou (`npm run mode -- check` sem arquivos alterados) e só os números do dotacounterpick
andaram, não refaça a pesquisa: compare e mude só o que os números mudaram.
1. `npm run heroes -- ref "<scratchpad>/team"` e copie `ref` para `<scratchpad>/solo`. Copie `hero-research.md`
   (para `team` e `solo`), `solo-research.md` (para `solo`) e `refresh-research.md` (na raiz) trocando `WORK`.
2. Dispare ajudantes em paralelo (4 heróis cada; um deles também escreve `team/research/_meta.json` com as
   forças dos 31, as composições e o time padrão). Cada um escreve o arquivo do time de todo herói, o da
   "Forte sozinho" só quando ela muda, e `changes/<id>.md` com os números.
3. `npm run heroes -- merge "<scratchpad>/team"`, depois `npm run heroes -- solo "<scratchpad>/solo"` (nessa
   ordem), `npm run mode -- write`, traduções (passo 5) e testes.
4. Leia os `changes/*.md`: decisões de conteúdo vão para o Costa; regra dele (17/12/2026): **vale o número da
   ferramenta, não opinião**. No Venomancer, as duas builds seguem os números em tudo.

## 4d. Dicas de dano em chefe e em área (herói novo, patch de balanço ou "as dicas de dano estão velhas")
Cada herói tem duas dicas de dano em `tips.json` `damage` (`boss`: como o herói bate mais no chefe; `aoe`: como
limpa a onda) e, em `teams.json`, os papéis (`tank`, `aoe`, `boss`, `heal`). O app escolhe a dica pelo que falta no
time marcado na aba Composição e mostra quem cobre cada papel que falta, do mais forte para o mais fraco (a força
vem do levantamento, passo 4e; o `strength` que os ajudantes ainda anotam não é mais gravado).
1. `npm run heroes -- ref "<scratchpad>/dmg"` e uma pasta `research` vazia ao lado. Copie
   `damage-research.md` para a pasta trocando `WORK` e dispare ajudantes em paralelo (5 a 6 heróis cada).
2. `npm run heroes -- damage "<scratchpad>/dmg" --dry` confere nome em negrito que não é item, habilidade nem
   lembrança do herói, texto acima de 200 caracteres e papel desconhecido. Sem `--dry`, grava `tips.json`
   `damage` e os papéis de `teams.json` (diz o que mudou de papel).
3. `npm run mode -- write` (os itens citados em negrito entram em `recipes.json`), traduções (passo 5) e
   `npm test` (`tests/unit/data.test.ts`, "dicas de dano").
4. Leia o `unsure` e o `conflicts` de cada arquivo: papel novo, item fora das builds e número que a ferramenta não
   confirma vão para o Costa.


## 4e. Números de vitória: o nosso levantamento (depois de um patch de balanço, ou a cada poucas semanas)
Força de cada herói, parceiros e os times que mais venceram ficam em `data/survey.json`, medidos nas partidas
públicas do modo (OpenDota, sem chave). `teams.json` não guarda mais esses números, e os `partners` e `presets`
da pesquisa (passo 4) são ignorados na junção.
1. `npm run survey -- --dry` baixa os últimos 7 dias inteiros (uns 2 minutos; os dias ficam em `.cache/survey/`)
   e mostra a força dos 31, os melhores times e a **conferência dos conselhos da Composição** (vitória por
   quantidade de cada papel no time). Sem `--dry`, grava `data/survey.json`.
2. Logo depois de um patch, espere uns dias: a conta mistura partidas de antes e de depois.
3. Todos os níveis entram juntos (o jogo não informa o nível) e nada é ajustado pela medalha do jogador: herói
   grátis, que iniciante joga, aparece mais fraco do que é. Por isso **o levantamento não reescreve vereditos**
   (`heroes.json` `rating`, `teams.json` `rule`): número que contraria um conselho vai para o Costa, caso a caso.
4. `npm test` e olhar a aba Composição e a linha de números embaixo do nome do herói.

## 5. Traduções (en, es, ru)
Os textos dos dados (dicas, notas dos heróis, chefes, composição, Troca Estranha) têm tradução em
`data/i18n/<língua>.json`; os nomes do jogo nas 5 línguas vêm de `data/game-names-i18n.json` (o `write` regrava).
Antes de exportar, rode `npm run mode -- write`: ele procura nos textos as habilidades de fora do modo que as
dicas citam (nome de uma palavra só entra pela lista `MENTION_SINGLE_WORDS` em `scripts/mode-data.mjs`) e os
termos do modo marcados (`MARKED_TERMS` em `scripts/i18n.mjs`: o NPC dos aprimoramentos, as dificuldades, o Bis).
Nome que o português cita sem marca o tradutor chuta: confira o `export` (procure nomes próprios sem `[[`).
A interface tem o próprio dicionário em `src/shared/ui-text/` (texto novo de tela: escreva nas 4 línguas).
1. `npm run i18n -- check` diz o que falta ou ficou velho (o texto em português mudou depois da tradução).
2. `npm run i18n -- export "<scratchpad>/i18n"` escreve `<língua>.todo.json` (só o que falta, com `previous` =
   a tradução antiga da mesma chave), `<língua>.reused.json` (texto idêntico já traduzido noutra chave, entra
   sozinho no import) e os glossários.
3. Copie `translate.md` para a pasta, troque WORK, LANG e PART e dispare um ajudante por língua (ou por pedaço,
   se passar de ~500 textos). Cada um grava `<língua>.done.<pedaço>.json`; junte os pedaços em
   `<língua>.done.json` (um objeto só).
4. `npm run i18n -- import "<scratchpad>/i18n"` confere marcas de nome, valores e negrito e grava (com o
   `reused`), e tira da tabela as chaves que saíram dos dados; o que for recusado volta para o ajudante. Feche com `npm test` (`tests/unit/data-i18n.test.ts` exige tudo em dia).

## 6. Fechar
1. `npm test` e `npm run test:migration`. Depois de mexer em `recipes.json` ou nas dicas por causa do patch, a
   comparação com o painel original (`circo-de-bolso.html`) deixa de valer para o que mudou: atualize o painel
   original junto, ou registre a diferença no teste com o motivo.
2. `npm run test:e2e` (feche o app instalado antes). Mudou tela? Abra o app, tire captura e **olhe**.
3. Atualize `data/meta.json` (data dos dados) e suba a versão em `package.json`.
4. Commit em inglês, Conventional Commits, escopo = módulo (`fix(data): ...`, `feat(data): ...`).
5. Conte ao Costa, em português simples: o que mudou no modo, o que o painel passou a saber, o que ficou para
   ele decidir, e um checklist curto do que testar na próxima partida.
