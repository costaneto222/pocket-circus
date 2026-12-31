/**
 * Textos da tela do app em português do Brasil: a fonte única das traduções (en.ts, es.ts e ru.ts
 * têm as mesmas chaves). Aqui ficam só os textos do app; dicas, notas dos heróis e nomes de itens,
 * habilidades, lembranças e chefes vêm dos dados.
 *
 * - Trechos entre **asteriscos** aparecem em negrito.
 * - Funções recebem números já formatados quando o parâmetro é texto (ouro, Engrenagens) e o número
 *   puro quando a frase depende dele (plural).
 * - Chaves usadas no index.html (atributos data-t*) estão marcadas com "(página)".
 */

/** Junta nomes: "a", "a e b", "a, b e c". */
const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const ptBR = {
  /** Comuns a várias partes da tela. */
  common: {
    list,
    /** Posição na ordem: 1º, 2º. */
    ordinal: (n: number) => `${n}º`,
    /** Etiqueta de dado que veio do jogo (ouro, mochila, herói). (página) */
    fromGame: 'do jogo',
    /** Quanto ouro falta. */
    missing: (gold: string) => `falta ${gold}`,
  },

  /** Barra do topo. (página) */
  bar: {
    options: 'Opções',
    modeAria: 'Alternar entre modo compacto e completo',
    toCompact: 'Voltar ao modo compacto (Ctrl+Shift+M)',
    toFull: 'Abrir o modo completo (Ctrl+Shift+M)',
    hideAria: 'Esconder o painel',
    hideTitle: 'Esconder (Ctrl+Shift+O)',
  },

  /** Menu da engrenagem. (página) */
  menu: {
    opacity: 'Opacidade do fundo',
    clickThrough: 'Clique atravessa',
    clickThroughHint: 'Clicar no jogo através do painel. Para voltar: Ctrl+Shift+C',
    keepFocus: 'Não tirar o foco do jogo',
    keepFocusHint: 'O painel só pega o teclado quando você digita num campo',
    live: 'Preencher sozinho',
    record: 'Gravar o que o jogo envia',
    language: 'Idioma',
    /** Seguir a língua do Windows. */
    languageAuto: 'Automático',
    help: 'Ajuda e atalhos',
    /** Abre a página de doações do projeto no navegador. */
    donate: 'Apoiar o projeto ❤',
    donateHint: 'Abre a página de doações no navegador',
    quit: 'Sair do app',
  },

  /** Faixa do "clique atravessa" ligado. (página) */
  through: 'Clique atravessa ligado. **Ctrl+Shift+C** volta a clicar no painel.',

  /** Ajuda da primeira abertura. */
  help: {
    title: 'Antes de jogar',
    borderless:
      'Para o painel aparecer por cima do jogo, deixe o Dota em **Janela sem borda**: Configurações, aba Vídeo, marque "Usar configurações avançadas" e escolha em "Modo de exibição". Em "Tela cheia exclusiva" nenhuma janela aparece por cima.',
    safe: 'Este app é só uma janela por cima: não mexe no Dota nem lê a memória dele. O ícone na bandeja do Windows também mostra, esconde e fecha o painel.',
    ok: 'Entendi',
    keyBusy: (label: string) => `${label}. Atalho em uso por outro programa: use o ícone da bandeja.`,
  },

  /** Avisos do arquivo de dados. */
  notice: {
    backup: 'O arquivo de dados estava corrompido. Recuperei a última cópia boa.',
    reset:
      'O arquivo de dados estava corrompido e não deu para recuperar: o painel voltou ao zero. O arquivo antigo ficou guardado como state.json.corrupt.',
  },

  /** Herói e ato. */
  pick: {
    aria: 'Herói e ato',
    stagesAria: 'Momento da run',
    heroesAria: 'Escolha o herói',
    change: 'Trocar',
    close: 'Fechar',
    heroTitle: (name: string) => `${name}. Toque para trocar de herói.`,
    heroFromGameTitle: (name: string) => `${name}. O herói vem do jogo.`,
    /** Grupo dos heróis grátis na grade. */
    free: 'Grátis',
    /** Grupo dos heróis que precisam ser liberados; `how` vem dos dados. */
    unlock: (how: string) => `Para liberar: ${how}`,
    /** Embaixo dos atos, quando o ato veio da fase que "Olhar a loja" leu no alto da tela. */
    stageSeen: 'Ato pela foto da loja. Errou? Toque no certo.',
  },

  /** Escolha da build, embaixo do herói. */
  build: {
    aria: 'Build',
    solo: 'Forte sozinho',
    team: 'Para o time',
    soloTitle: 'Itens e lembranças que deixam o seu herói o mais forte possível, sem contar com o time.',
    teamTitle: 'A build dos números de vitória: conta com um time que aproveita auras e ajudas.',
    /** Herói sem build "Forte sozinho" nos dados (herói novo): fica a do time. */
    soloMissing: 'Este herói ainda não tem build própria para jogar sozinho: esta é a do time.',
  },

  /** Botões de ato (o 4 é o chefe final). */
  stages: { 1: 'Ato 1', 2: 'Ato 2', 3: 'Ato 3', 4: 'Cogliacci' },

  /** Abas do modo completo. */
  tabs: {
    aria: 'Seções',
    run: 'Run atual',
    team: 'Composição',
    perks: 'Troca Estranha',
    bosses: 'Chefes',
  },

  /** Cabeçalho da run. */
  run: {
    title: (hero: string) => `Sua run de ${hero}`,
    reset: 'Nova run',
    /** `names` já vem junto por common.list. */
    partners: (names: string) => `Ganha mais com ${names}.`,
    /** Um parceiro com a taxa de vitória da dupla (`rate` já formatado, sem o %). */
    partner: (name: string, rate: string) => `${name} (${rate}%)`,
    /**
     * Os números do herói no levantamento (todos já formatados; `up` diz se a força é positiva).
     * A força é quanto o herói muda a chance de vitória do time, em pontos.
     */
    survey: (p: { runs: string; from: string; to: string; rate: string; points: string; up: boolean; rank: number; total: number }) =>
      `Em ${p.runs} partidas públicas de ${p.from} a ${p.to}, todos os níveis juntos: ${p.rate}% de vitória. O herói ${p.up ? 'soma' : 'tira'} ${p.points} pontos ${p.up ? 'à' : 'da'} chance do time (${p.rank}º de ${p.total}).`,
    /** O botão que abre o Guia em Partida do site no navegador (a janela flutuante é a do site). */
    siteBuild: 'Build no midwaymadness.org ↗',
    siteBuildTitle: 'Abre o Guia em Partida do site no navegador. Lá, escolha o herói e use a "Janela flutuante".',
  },

  /** O que fazer agora. */
  tips: {
    title: 'O que fazer agora',
    nextSkill: (name: string, ult: boolean, level: number, max: number) =>
      `Próximo ponto de habilidade: **${name}** (${ult ? 'ult, ' : ''}${level}/${max}).`,
    gotIt: 'Peguei',
    /**
     * Resumo do modo compacto sem o jogo enviando dados: a ordem de habilidades da build numa linha. `order`
     * já vem com os nomes em negrito, separados por "›"; `ult` diz se o herói tem ult para subir.
     */
    skillOrder: (order: string, ult: boolean) => `Suba nesta ordem: ${order}.${ult ? ' Ult sempre que puder.' : ''}`,
    /** Botão que abre e fecha as dicas no modo compacto (fechado, fica só a linha da habilidade). */
    showAll: (n: number) => `Ver ${n} ${plural(n, 'dica', 'dicas')}`,
    showLess: 'Esconder as dicas',
    /** Abertura da dica de dano: o papel que falta no time marcado, ou o papel do próprio herói. */
    gap: { boss: 'O time não tem matador de chefe.', aoe: 'Falta dano em área no time.' },
    focus: { boss: 'Dano em chefe:', aoe: 'Dano em área:' },
  },

  /** Lista "Itens da build": ouro, "dá para comprar agora" e cada item. */
  queue: {
    gold: 'Ouro agora',
    goldFromGame: 'O ouro vem do jogo.',
    /** Marca do primeiro item da fila. */
    current: 'Da vez',
    /** Marca do item que o jogador fixou no topo da fila. */
    pinned: 'Fixado',
    pin: (item: string) => `Fixar ${item} no topo da lista`,
    unpin: (item: string) => `Desfixar ${item}`,
    /** `place`: posição entre os fixados (1 = o primeiro da fila). */
    pinDone: (item: string, place: number) =>
      place === 1 ? `${item} agora está no topo da lista.` : `${item} agora está em ${place}º na lista.`,
    pinOwned: (item: string) => `${item} já está na mochila.`,
    pinLimit: (n: number) => `Dá para fixar até ${n} itens. Desfixe um antes.`,
    canClose: 'Dá para fechar agora.',
    goldShort: (gold: string) => `Com seu ouro faltam ${gold}.`,
    pieceTitle: 'Toque quando comprar ou achar esta peça',
    allPieces: (item: string) => `**${item}** está com todas as peças.`,
    allPiecesShop: (item: string) => `**${item}** está com todas as peças: monte na loja.`,
    built: 'Montei',
    ready: (n: number, total: number) => `Prontos ${n}/${total}:`,
    allDone: 'Todos os itens da lista estão prontos.',
    empty: 'Nada falta: todos os itens da build estão prontos.',
    /** `list` já vem com os nomes em negrito, juntos por common.list. */
    closes: (item: string, list: string, spend: string) => `Dá para fechar **${item}** agora: ${list} (${spend}).`,
    /** O ouro ainda não fecha o item da vez: guardar em vez de comprar peça por peça (descontos da loja). */
    save: (item: string, short: string) =>
      `Guarde o ouro para fechar **${item}** de uma vez: faltam ${short}. A loja às vezes vende o item inteiro com desconto.`,
  },

  /** "Olhar a loja": uma foto da tela a pedido, para dizer o que comprar na loja do mercador. */
  eye: {
    /** Nome da opção no menu e do botão no alto de "O que fazer agora". (página) */
    option: 'Olhar a loja',
    /** Linha da opção no menu: curta, para o menu caber no modo compacto. `key`: o atalho. */
    on: (key: string) => `Ligado. Na loja, aperte ${key}.`,
    onNoKey: 'Ligado. Atalho ocupado: use o botão do painel.',
    off: 'Foto da tela a pedido, para ler a loja.',
    /** A explicação inteira: aparece ao passar o mouse na opção. */
    about:
      'Ligado, o app tira uma foto da tela quando você aperta o atalho ou o botão, lê a loja do mercador e a próxima fase, escrita no alto da tela, e joga a foto fora: ela não é guardada e não sai do PC. Desligado, o app nunca olha a tela.',
    /** Cartão que aparece na primeira abertura (a opção vem ligada) e ao ligar a opção. */
    intro: (key: string) =>
      `**Olhar a loja** está ligado. Com a loja do mercador aberta, aperte **${key}** ou o botão acima. O app tira uma foto da tela, diz o que comprar, acerta o ato do painel e joga a foto fora: ela não é guardada e não sai do PC. Não quer? Desligue na engrenagem.`,
    introNoKey: (key: string) =>
      `**Olhar a loja** está ligado, mas outro programa usa o atalho ${key}: com a loja do mercador aberta, use o botão acima. O app tira uma foto da tela, diz o que comprar, acerta o ato do painel e joga a foto fora: ela não é guardada e não sai do PC. Não quer? Desligue na engrenagem.`,
    lookTitle: (key: string) => `Tira uma foto da tela, diz o que comprar na loja do mercador e acerta o ato (${key})`,
    /** Título do cartão. */
    title: 'Loja',
    close: 'Fechar',
    looking: 'Olhando a loja…',
    none: 'Não achei a loja do mercador na tela. Abra a loja e aperte de novo. Se o painel cobre os itens da loja, arraste-o para o lado ou use o modo compacto.',
    unsupported: 'Ainda não sei ler uma tela deste tamanho.',
    error: 'O Windows não entregou a foto da tela. Tente de novo.',
    /** O veredito. `price` vem de inShop (lido na loja) ou de approx (tabela); `short`, do número ou de approx. */
    buy: (item: string, price: string) => `Compre **${item}** agora (${price}).`,
    buyPart: (item: string, goal: string, price: string) => `Compre **${item}** agora: é peça de ${goal} (${price}).`,
    /** O que é da build e está com desconto passa à frente da fila. `saved`: quanto fica abaixo do preço normal. */
    sale: (item: string, off: number, price: string, saved: string) =>
      `**${item}** está com ${off}% de desconto: compre agora (${price}, ${saved} abaixo do preço normal).`,
    salePart: (item: string, goal: string, off: number, price: string, saved: string) =>
      `**${item}**, peça de ${goal}, está com ${off}% de desconto: compre agora (${price}, ${saved} abaixo do preço normal).`,
    /** Depois de comprar o que está com desconto, o ouro ainda paga o que a fila pedia. */
    also: (item: string, price: string) => `O ouro que sobra ainda paga **${item}** (${price}).`,
    save: (item: string, short: string) => `Guarde o ouro para **${item}**: faltam ${short}.`,
    savePart: (item: string, goal: string, short: string) => `Guarde o ouro para **${item}**, peça de ${goal}: faltam ${short}.`,
    /** O preço lido na loja e o preço de tabela (quando a leitura falhou). */
    inShop: (gold: string) => `${gold} na loja`,
    approx: (gold: string) => `cerca de ${gold}`,
    /** O que o preço da loja já traz. `list` vem de common.list, com withExtra e withCut. */
    includes: (list: string) => `O preço da loja já inclui ${list}.`,
    withExtra: (gold: string) => `${gold} de aprimoramento embutido`,
    withCut: (gold: string) => `${gold} de desconto`,
    skip: 'Nada da sua build nesta loja. **Pule.**',
    tight: 'O ouro passa por pouco: confira o preço na loja antes de comprar.',
    covered: 'O painel está por cima de parte da loja: posso não ter visto todos os itens.',
    /** Peças do item da vez vendidas nas colunas de outros itens. `list` vem de common.list. */
    pieces: (goal: string, list: string) => `Peças de **${goal}** à venda nesta loja: ${list}.`,
    /** Marcas de cada item oferecido. `place`: lugar na fila (2 = o segundo). */
    current: 'da vez',
    place: (place: number) => `${place}º da fila`,
    partOf: (goal: string) => `peça de ${goal}`,
    have: 'já tem',
    outside: 'fora da build',
    deal: 'oferta',
    /** Etiqueta do desconto na lista. */
    offTag: (off: number) => `−${off}%`,
    /** Ao passar o mouse num preço com "~". */
    listPrice: 'preço de tabela',
    prices: '~ é o preço de tabela: não consegui ler o da loja. Desconto e aprimoramento mudam o valor.',
    /**
     * Os aprimoramentos à venda: o embutido em cada peça e o avulso da vitrine. O nome da habilidade e o da
     * raridade vêm do jogo; `augWanted` marca o que a dica de aprimoramentos da build cita. No modo compacto só
     * aparecem os marcados, e `augMore` conta os outros. `curse`: quantas peças à venda vêm com maldição.
     */
    augTitle: 'Aprimoramentos à venda',
    augUnknown: 'Habilidade não reconhecida',
    augUnknownWhy: 'Só reconheço aprimoramento de uma habilidade do seu herói. Este é de lembrança ou de duas habilidades, ou algo cobre o desenho.',
    curse: (n: number) => (n === 1 ? 'maldição' : `${n} maldições`),
    curseWhy: 'A faixa vermelha na loja: a peça vem com uma perda junto.',
    augWanted: 'a dica pede',
    augNone: (n: number) => (n === 1 ? 'Não é de habilidade que a dica do herói pede.' : `Nenhum dos ${n} é de habilidade que a dica do herói pede.`),
    augMore: (n: number) => (n === 1 ? 'Mais 1 fora da dica do herói (aparece no modo completo).' : `Mais ${n} fora da dica do herói (aparecem no modo completo).`),
    augLoose: 'avulso',
    augLooseWhy: 'Vendido sozinho, no alto da loja: você escolhe em qual item encaixar.',
    /** Peças que trazem só a maldição (a caixa vermelha). `list` vem de common.list. */
    augCursed: (list: string) => `Só maldição, sem aprimoramento: ${list}.`,
  },

  /** Peças da loja. */
  shop: {
    recipeOf: (item: string) => `receita de ${item}`,
  },

  /** Busca de item ou lembrança. */
  search: {
    placeholder: 'Buscar item ou lembrança',
    pin: 'fixar',
    pinned: 'fixado · tirar',
    aria: 'Buscar item ou lembrança para adicionar ou fixar. Enter usa o primeiro resultado.',
    item: 'Item',
    /** Item com o nome em inglês ao lado. */
    itemEn: (en: string) => `Item · ${en}`,
    /** `tag` vem dos dados. */
    souvenir: (tag: string) => `Lembrança · ${tag}`,
    add: 'adicionar',
    haveMore: (qty: number) => `tenho ${qty} · mais um`,
    mark: 'marcar',
    unmark: 'marcada · tirar',
    nothing: 'Nada encontrado com esse nome.',
  },

  /** Mochila. */
  bag: {
    title: 'Mochila',
    remove: (item: string) => `Tirar ${item} da mochila`,
    empty: 'Vazia. Busque pelo nome ou toque nas peças dos itens.',
    emptyFromGame: 'Nenhum item da build com o herói agora.',
  },

  /** Lembranças. */
  souvenirs: {
    title: 'Lembranças',
    namesNote:
      'Os nomes de itens, habilidades e chefes estão como no Dota em português. Algumas lembranças só têm nome em inglês nos arquivos do jogo, então ficaram em inglês.',
    customPlaceholder: 'Achou outra? Digite o nome',
    customAria: 'Lembrança encontrada',
    add: 'Anotar',
    mark: (name: string) => `Marcar ${name}`,
    remove: (name: string) => `Remover ${name}`,
    byYou: 'Anotado por você',
    extraTag: 'Extra',
    /** Lembrança marcada que só existe na outra build. */
    otherBuild: 'Marcada na outra build',
    marked: (n: number) => `${n} ${plural(n, 'marcada', 'marcadas')}`,
    limit: 'Limite de lembranças anotadas atingido.',
  },

  /** Itens da build (árvore de componentes). */
  items: {
    title: 'Itens da build',
    help: 'O item da vez já vem aberto, com a árvore de peças; toque em outro para abrir. As peças que o seu ouro paga ficam em dourado. Sem o jogo ligado, toque em cada peça que você já tem: o painel desconta do que falta. O alfinete fixa o item no topo da lista.',
    total: (gold: string) => `Total ${gold}.`,
    have: 'tenho',
    recipe: (gold: string) => `+ receita ${gold}`,
  },

  /** Skills e aprimoramentos. */
  info: {
    title: 'Skills e aprimoramentos',
    skills: 'Skills',
    exchange: 'Troca Estranha',
    augments: 'Aprimoramentos por fase',
  },

  /** Aba Composição. */
  team: {
    title: 'Monte o time de quatro',
    poolAria: 'Heróis disponíveis',
    full: 'Time completo. Para trocar, toque num herói do time para tirar.',
    presets: 'Times que mais venceram',
    /** Embaixo de cada time da lista (números já formatados). */
    presetNote: (rate: string, runs: string) => `${rate}% de vitória em ${runs} partidas`,
    /** De onde vêm os números de vitória (`level` = o nível Rei Boneco como o jogo escreve). */
    survey: (p: { runs: string; from: string; to: string; source: string; level: string }) =>
      `Números de vitória: ${p.runs} partidas públicas de ${p.from} a ${p.to}, pelo ${p.source}, com todos os níveis de dificuldade juntos (o jogo não diz o nível de cada partida). No ${p.level} a ordem pode mudar.`,
    slot: (n: number) => `Vaga ${n}`,
    remove: (name: string) => `Tirar ${name} do time`,
    use: 'Usar',
    /** Embaixo de cada papel que falta: os heróis que cobrem, do mais forte para o mais fraco. */
    covers: 'Quem cobre:',
    add: (name: string) => `Pôr ${name} no time`,
    clear: (hero: string) => `Limpar o time (fica ${hero})`,
    addMe: (hero: string) => `Pôr ${hero} no time`,
    meMissing: (hero: string) => `${hero} não está no time: as dicas de dano não sabem o que falta.`,
    meIn: 'As dicas de dano em O que fazer agora seguem o que falta neste time.',
  },

  /**
   * Lista do Bebê Roshan: os heróis com que o jogador já venceu no Rei Boneco ou acima, marcados à mão
   * (o jogo não conta isso para o app). `level` = o nível como o jogo escreve.
   */
  roshan: {
    count: (done: number, total: number) => `Bebê Roshan: ${done} de ${total}`,
    help: (level: string) =>
      `O desafio do Bebê Roshan pede vencer o Cogliacci no ${level} ou acima com todos os heróis. O jogo não conta isso para o app: marque você.`,
    mark: 'Marcar',
    marking: (level: string) => `Toque em cada herói com que você já venceu no ${level} ou acima. Toque de novo para desmarcar.`,
    left: 'Só os que faltam',
    /** O mesmo filtro no modo compacto, onde a barra é estreita. */
    leftShort: 'Faltam',
    leftTitle: 'Esconde os heróis já marcados.',
    /** No fim do nome de um herói marcado (dica ao passar o mouse). */
    done: 'Bebê Roshan feito',
    none: 'Não falta nenhum: todos os heróis estão marcados.',
    me: (hero: string) => `Bebê Roshan: marcar ${hero}`,
    meDone: (hero: string) => `✓ ${hero} feito no Bebê Roshan`,
    meTitle: (hero: string, level: string) => `Marque quando vencer o Cogliacci com ${hero} no ${level} ou acima. Toque de novo para desmarcar.`,
  },

  /** Marcas curtas dos papéis (grade de heróis). */
  roles: { tank: 'Tanque', aoe: 'Área', boss: 'Chefe', heal: 'Cura' },

  /** Aba Troca Estranha. */
  perks: {
    title: 'Troca Estranha: como deixar a árvore',
    pointsQuestion: 'Quantos pontos você tem?',
    rangeAria: 'Pontos na Troca Estranha',
    cogsFor: 'Engrenagens para ter esses pontos',
    treeAria: 'Sugestão de árvore',
    goals: 'Metas para qualquer herói',
    /** `rows` já vem como "1º Linha, 2º Linha" (ou vazio). */
    suggestion: (hero: string, rows: string) => `Sugestão para **${hero}**${rows ? `: ${rows}` : ''}.`,
    points: (n: number) => `${n} ${plural(n, 'ponto', 'pontos')}`,
    /** Pontos gastos numa linha, curto. */
    spent: (n: number) => `${n} pt`,
    nextGoal: 'Próxima meta: ',
    goalAt: (points: number, more: number, cogs: string) => `Com ${points} pontos: faltam ${more} (${cogs} Engrenagens).`,
    maxed: '**Você chegou ao limite de pontos.** Agora é só redistribuir quando trocar de herói.',
    onlySmall: 'Daqui até o limite de pontos, a sugestão só completa nós pequenos.',
    left: (n: number) => `Sobra ${n} ${plural(n, 'ponto', 'pontos')}: o próximo nó da sugestão custa mais.`,
    cogs: (cogs: string) => `${cogs} Engrenagens`,
    sources: (text: string) => `Fontes: ${text}`,
  },

  /** Aba Chefes. */
  bosses: {
    title: 'Cola dos chefes',
    guide: 'Dicas da run',
    guideSource: 'Do vídeo de 9 dicas do yuhdoto e dos guias do midwaymadness.org, conferido nos arquivos do jogo.',
  },

  /** Rodapé. */
  foot: {
    sources: 'Fontes: ',
    open: (url: string) => `Abrir ${url} no navegador`,
    tail: (others: string, date: string, version: string) =>
      `${others}. Dados de ${date}; confira depois de cada patch. Versão ${version}.`,
  },

  /**
   * Versão nova. `text`, `open` e `later`: o aviso pela idade, no rodapé do modo completo (vale quando o app não
   * tem resposta do GitHub: opção desligada ou PC sem internet). O resto: a conferência automática.
   */
  update: {
    text: (version: string, date: string) =>
      `Esta versão (${version}) é de ${date}. Sai versão nova quando o modo ou as builds mudam: veja se já tem uma.`,
    open: 'Ver versões',
    later: 'Depois',
    /** Cartão "Versão nova", no alto de "O que fazer agora": explica a conferência automática (uma vez) e oferece atualizar. (página) */
    title: 'Versão nova',
    close: 'Fechar',
    intro:
      '**Novidade:** ao abrir e uma vez por dia, o app pergunta ao GitHub do projeto se saiu versão nova. Só essa pergunta sai do seu PC: nada sobre você, o jogo ou a partida. Cada pedido fica anotado num registro que você pode abrir. Não quer? Clique com o botão direito no ícone do app, ao lado do relógio do Windows, e desmarque **Procurar versão nova sozinho**.',
    available: (latest: string, current: string) =>
      `Saiu a versão **${latest}** (a sua é a ${current}). O app baixa do GitHub do projeto, confere a assinatura e instala: ele fecha e volta sozinho em menos de um minuto.`,
    now: 'Atualizar agora',
    downloading: (latest: string, percent: number) => `Baixando a versão ${latest}: ${percent}%`,
    installing: (latest: string) => `Versão ${latest} conferida. Instalando: o painel fecha e volta sozinho.`,
    failed: (latest: string) => `Não deu para instalar a versão ${latest} por aqui. Tente de novo ou baixe pela página de versões.`,
    retry: 'Tentar de novo',
    /** O alto do registro de conexões (update-log.txt, na pasta de dados). */
    logHead:
      'Pocket Circus: tudo o que o app pediu à internet. Ele só fala com o GitHub do projeto (github.com/costaneto222/pocket-circus e githubusercontent.com, de onde o GitHub entrega os arquivos), só para ver se saiu versão nova e, quando você pede, baixar o instalador. Não envia nada sobre você, o jogo ou a partida. Cada linha: dia, hora, pedido e resposta.',
  },

  /** O que o Dota envia: linhas do menu e faixa do topo. */
  live: {
    missing: 'A ligação com o Dota não está instalada neste PC.',
    busy: 'Outro programa está usando a mesma porta. Tento de novo sozinho.',
    error: 'Não consegui ligar a escuta do Dota.',
    refused: (n: string) => `Chegou pedido com a chave errada (${n}). Nada foi usado.`,
    off: 'Desligado: herói, ouro e itens só à mão.',
    receiving: 'Ligado. Recebendo do Dota agora.',
    on: 'Ligado. Herói, ouro e itens vêm do Dota quando você joga.',
    recordOff: 'Para quando sair patch novo: guarda neste PC tudo o que o Dota envia.',
    packets: (n: number, shown: string) => `${shown} ${plural(n, 'pacote', 'pacotes')}`,
    saved: (n: number, shown: string) => `${shown} ${plural(n, 'retrato guardado', 'retratos guardados')}`,
    full: ' Limite de espaço atingido: não guardo mais retratos.',
    /** `packets` e `saved` vêm de packets() e saved(); `full` é a frase acima ou vazio. */
    recording: (packets: string, saved: string, full: string) => `Gravando: ${packets}, ${saved}.${full}`,
    recordOn: (saved: string, full: string) => `Ligada. ${saved}.${full}`,
    /** Final da faixa quando a gravação está ligada. */
    recordingTag: ' · gravando',
    onlyRecording: (n: string) => `Gravando o que o Dota envia: ${n} pacotes.`,
    menu: 'Dota aberto. Esperando uma partida do Circo.',
    notCirco: 'O Dota está enviando, mas a partida não é do Circo da Loucura.',
    unknownHero: (name: string) => `Você está de ${name}: o painel não tem dicas para esse herói.`,
    waitingPick: 'Partida do Circo: esperando a escolha de herói.',
    fromGame: (hero: string) => `Do jogo: ${hero}, ouro e itens.`,
    stopped: 'O Dota parou de enviar. Ouro e itens voltam a ser editáveis.',
    recordWaiting: 'Gravação ligada. Esperando o Dota.',
  },

  /** Avisos que somem sozinhos. */
  toast: {
    undo: 'Desfazer',
    runReset: (hero: string) => `Run de ${hero} zerada.`,
    newMatch: (hero: string) => `Partida nova: lembranças e ato de ${hero} zerados.`,
    heroFromGame: 'O herói vem do jogo. Para escolher à mão, desligue "Preencher sozinho" no menu.',
  },

  /** Erro ao abrir a tela. */
  bootError: (err: string) => `Não consegui iniciar o painel: ${err}`,

  /**
   * A versão instalada: embaixo do nome, no alto do painel; na ajuda; no menu do ícone da bandeja e ao parar o
   * mouse nele. "É a mais nova" só aparece com a resposta do GitHub a esta abertura do app. `test`: montagem que
   * não é a oficial do GitHub. `test`, `isLatest` e `hasNewer` são curtos em toda língua: "0.17.10 teste · saiu a
   * 0.18.10" tem de caber nos 164 px que sobram na barra do modo compacto (em 12 px, uns 30 caracteres).
   */
  ver: {
    short: (version: string) => `Versão ${version}`,
    shortTest: (version: string) => `Versão ${version} de teste`,
    test: 'teste',
    isLatest: 'é a mais nova',
    hasNewer: (latest: string) => `saiu a ${latest}`,
    latest: (version: string, date: string) =>
      `Você está na versão **${version}**, a mais nova no GitHub do projeto (conferido em ${date}).`,
    behind: (version: string, latest: string) => `Você está na versão **${version}**. Já saiu a **${latest}**.`,
    off: (version: string) =>
      `Você está na versão **${version}**. Com **Procurar versão nova sozinho** desmarcado (clique com o botão direito no ícone do app, ao lado do relógio do Windows), o app não sabe se ela é a mais nova.`,
    unknown: (version: string) =>
      `Você está na versão **${version}**. O GitHub do projeto ainda não respondeu: o app não sabe se ela é a mais nova.`,
    official: (version: string, date: string) =>
      `Montagem oficial do GitHub, de ${date}: é a mesma v${version} da página de versões.`,
    local: (version: string, date: string) =>
      `Montagem de teste, de ${date}: não é a que o GitHub publicou e pode ser diferente da v${version} da página de versões.`,
    open: 'Ver no GitHub',
  },

  /** Menu do ícone na bandeja do Windows. */
  tray: {
    show: 'Mostrar',
    hide: 'Esconder',
    compact: 'Modo compacto',
    clickThrough: 'Clique atravessa',
    keepFocus: 'Não tirar o foco do jogo',
    recenter: 'Trazer a janela de volta para a tela',
    help: 'Ajuda e atalhos',
    updates: 'Procurar versão nova',
    /** Versão nova: o topo do menu quando há uma, o interruptor da conferência automática e o registro. */
    autoUpdates: 'Procurar versão nova sozinho',
    updateLog: 'Abrir o registro de conexões',
    available: (version: string) => `Versão ${version} disponível`,
    updateNow: 'Atualizar agora',
    downloading: (version: string, percent: number) => `Baixando a versão ${version}: ${percent}%`,
    installing: (version: string) => `Instalando a versão ${version}…`,
    quit: 'Sair',
  },

  /** Atalhos globais (aparecem na ajuda). */
  shortcuts: {
    toggle: 'Mostrar ou esconder',
    clickThrough: 'Clique atravessa (clicar no jogo através do painel)',
    mode: 'Modo compacto ou completo',
    shop: 'Olhar a loja (uma foto da tela para ler a loja do mercador)',
  },
};

/** Formato dos textos da tela: toda tradução tem exatamente estas chaves. */
export type UiText = typeof ptBR;
