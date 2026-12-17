# Fase 4: os 31 heróis do modo

Pedido do Costa (16/12/2026): "expandir para contemplar o ideal para cada herói disponível, porque
eventualmente eu vou precisar jogar com todos". Versão 0.4.0.

## O que o Costa decidiu (16/12/2026)
1. **Completo para todos**, igual aos 4 de antes: lembranças classificadas (Núcleo, Bom, Talvez, Evite), fila da
   build, ordem de habilidades (alimenta "Próxima habilidade"), Troca Estranha, aprimoramentos por fase e
   dicas próprias em "O que fazer agora".
2. **Revisar os 4 de antes** (Legion, Largo, Gyrocopter, Mirana) com os números de depois da atualização de
   10/12.
3. **Escolha de herói**: botão com o herói atual e "Trocar", que abre uma grade agrupada em "Grátis" e "Para
   liberar", em ordem alfabética, nos dois modos. Com o herói vindo do jogo, o botão mostra "do jogo" e não abre.
4. **Composição ampliada**: os 31 com papel, as composições que mais ganham hoje e, em cada herói, com quem ele
   "ganha mais" (3 parceiros).

## De onde vêm os dados
- **dotacounterpick.com** (números de quase 18 milhões de runs, atualizados a cada 6 horas): força de cada herói,
  lembranças para começar e para depois, itens que mais ganham nas runs longas, ordem das 3 primeiras
  habilidades, parceiros e composições. **Quando as fontes discordam, vale este.**
- **midwaymadness.org** (um guia por herói, escrito à mão): lembranças exclusivas, ordem da Troca Estranha,
  aprimoramentos por fase, ordem de compra e dicas de jogo. Algumas páginas desse site têm texto escrito para
  robôs; a pesquisa ignorou, e nenhum texto estranho entrou nos dados (conferido).
- **Arquivos do modo** (só leitura): nomes oficiais em português, habilidades com nome interno, custos e peças.
- Pesquisa feita por 8 ajudantes em paralelo, com as instruções guardadas em
  `.claude/skills/dota-patch-update/hero-research.md`. Para refazer: passo 4 da skill.
- A nota de cada herói segue um formato só: veredito, força no dotacounterpick, posição entre os 31 e como
  liberar. A força é o número comparável (a vitória de cada herói é medida contra médias diferentes: 42,5% para
  quem existe desde o lançamento, 33,5% para quem só tem runs desde 10/12).

## O que existe
- 31 heróis em `data/heroes.json`, `tips.json`, `skills.json` e `teams.json`. Legion continua o herói padrão; o
  time padrão é o melhor time só de grátis (Legion, Timbersaw, Dark Seer, Hoodwink).
- Os itens novos das builds entraram em `recipes.json` pelo `npm run mode -- write`, com peças e custo do modo.
- Invoker não tem ult de pontos (sobem só Quas, Wex e Exort): "Próxima habilidade" trata isso.
- Kez: as habilidades vêm em pares Katana e Sai, que sobem juntas. Na forma Sai o jogo manda o nome do Sai; o
  campo `same` em `skills.json` liga cada Sai à sua Katana.
- Item sem tradução nos arquivos do modo (Vermillion Robe) fica em inglês no painel, como no jogo.
- `npm run mode -- check` avisa quando um patch traz herói jogável sem dados no painel.
- `npm run extract` (painel original) não passa mais por cima dos heróis revisados, nem com `--force`.

## O que ficou para o Costa conferir (nada disso trava o uso)
- **Bex & Bogg**: o dotacounterpick diz 100 Engrenagens; o guia diz grátis. O painel segue o dotacounterpick.
  Conferir no jogo.
- **Ordem de habilidades deduzida** (nenhuma fonte dá a ordem completa; veio dos aprimoramentos que o guia
  prioriza e das lembranças núcleo):
  - sem nenhuma ordem nas fontes: Mars, Ursa, Arc Warden, Bex & Bogg, Crystal Maiden, Dawnbreaker, Dazzle,
    Invoker (Exort, Wex, Quas), Keeper of the Light, Oracle, Spirit Breaker e Windranger;
  - só parte da ordem nas fontes: Techies (Bomba Pegajosa em segundo é dedução) e Troll (Machados Giratórios
    corpo a corpo, que a fonte não cita, ficou por último).
- **Techies**: o dotacounterpick avisa para detonar o M.A.D. antes de sair da fase (jogadores relatam perdê-lo pelo
  resto da run). Não virou dica porque o M.A.D. não tem nome em português nos arquivos. Decidir se entra.
- **Ordem de compra deduzida** dos números do dotacounterpick (o guia não tinha ordem): Arc Warden, Dazzle,
  Invoker, Keeper of the Light, Kez, Oracle, Snapfire, Spirit Breaker, Techies, Troll, Ursa, Venomancer, Void
  Spirit, Windranger, Mars, Mirana e Muerta. Alguns itens têm menos de 100 runs.
- **Listas de "pular"**: nenhuma fonte marca lembrança ruim por herói; as listas são escolha da pesquisa
  (lembranças de ouro e de loja que nenhuma fonte recomenda).
- **Snapfire**: o guia põe Habilidades primeiro na Troca Estranha, mas os números apontam build de ataque.
- **Spirit Breaker**: o último dos 31 (−8,6), mas o dotacounterpick diz que ficou bem mais forte num ajuste
  recente; o número pode ainda não refletir isso.
- **Legion**: "Snowball from Cobalt" e "Marcar Posição" viraram uma lembrança só (Bola de Neve de Cobalto). A
  marca de "Marcar Posição" de uma run em andamento se perde. A lembrança Contraespiral se chama "Machado" nos
  arquivos do jogo, e o painel segue o jogo.
- **Composições**: a velha "Largo + Lina 64,2%" saiu. Hoje Lina está entre os piores parceiros do Largo.
- **Preço declarado × soma das peças**: além dos 4 da fase 3, Faca do Príncipe (declara 4700, peças somam 4975) e
  Pantufas do Abismo (5800 × 5700). O painel usa a soma; conferir na loja.
- Muerta (Ofrenda) e Techies (tomos) têm itens próprios do modo que nenhuma fonte comenta: sem dica.

## Prompt para começar a próxima sessão
```
Projeto: projects/circo-overlay (Circo de Bolso). Leia CLAUDE.md e docs/kickoff-fase-4.md.
Instalei a 0.4.0 e joguei com [herói(s)].
[Conte: se a build e as dicas fizeram sentido para o herói, se a "Próxima habilidade" bateu com o que você
quis subir, se a grade "Trocar herói" ficou boa, e o que achou errado na nota ou na fila de algum herói.]
Rode "npm run mode -- check" e "npm run mode -- acts". Corrija o que eu apontar e me pergunte, de uma vez, o
que precisar decidir (inclusive os pontos da seção "ficou para o Costa conferir").
```
