/**
 * Reconhece a loja do mercador numa foto da tela, comparando com os desenhos dos itens (os mesmos ícones que o
 * app mostra ao lado dos nomes), e lê os números escritos ao lado deles (o "TOTAL" de cada item e o preço de cada
 * peça e da oferta), o selo de desconto e o número da próxima fase, escrito no alto da tela. Conta pura: recebe os
 * pontos da imagem e devolve só nomes de itens, esses números e um sim ou não de desconto por peça. Não conhece
 * tela, janela, arquivo nem Electron; quem tira a foto é src/main/shop-eye.ts, e a imagem morre lá.
 *
 * Como a loja é desenhada (medido em capturas reais de 1920x1080 e 1600x900; a interface do Dota cresce com a
 * altura da tela e fica centrada):
 * - cada item oferecido tem o ícone grande no alto da coluna (0,875 do ícone de 88x64) e, embaixo, as peças em
 *   ícones menores (0,70), todas alinhadas à esquerda da coluna;
 * - a oferta por tempo limitado é um ícone do tamanho das peças, numa coluna à direita, sem item em cima; quando
 *   a loja traz mais de uma, cada oferta vem num cartão menor, com o ícone menor ainda (0,545);
 * - os preços são números dourados (ou vermelhos, quando o ouro não paga) seguidos do desenho das moedas: o
 *   "TOTAL" embaixo do ícone grande, o preço da peça à direita do ícone pequeno e o da oferta embaixo do cartão;
 * - a peça com desconto leva um selo verde ("-20% OFF") no canto de cima, à direita, do cartão dela;
 * - no intervalo entre as fases, o jogo escreve no meio do alto da tela qual é a próxima ("A SEGUIR: FASE 1-3").
 *
 * A busca tem dois passos: um resumo grosso de cada ponto da região (média de cor de uma grade 6x4), que
 * descarta quase tudo depressa, e a comparação ponto a ponto só nos candidatos. A parte de dentro do ícone é a
 * que conta: a loja desenha cantos, molduras e marcas por cima da borda.
 */

/** Imagem em memória: quatro bytes por ponto. Só os três primeiros (as cores) são usados. */
export interface Bitmap {
  width: number;
  height: number;
  /** A ordem das cores não importa, desde que a foto e os ícones usem a mesma. */
  data: Uint8Array;
}

/** O desenho de um item, no tamanho do arquivo (88x64 ou perto disso). */
export interface IconBitmap extends Bitmap {
  /** Nome do item em inglês, como em recipes.json e shop.json. */
  name: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type IconKind = 'offer' | 'piece' | 'deal';

/** Um ícone achado na foto. */
export interface SeenIcon {
  name: string;
  /**
   * `offer`: ícone grande do alto de uma coluna; `piece`: ícone pequeno (peça ou oferta avulsa); `deal`: ícone
   * menor ainda, do cartão pequeno da oferta por tempo limitado (quando a loja traz mais de uma).
   */
  kind: IconKind;
  /** Semelhança com o desenho, de 0 a 1. */
  score: number;
  /** Canto de cima à esquerda do ícone na foto. */
  x: number;
  y: number;
  /**
   * O número escrito ao lado: o "TOTAL" embaixo do ícone grande, ou o preço à direita do ícone pequeno. Sem o
   * campo, o número não foi lido (não há número ali, ou algo cobre).
   */
  price?: number;
  /** Só no ícone pequeno e no da oferta: o número escrito embaixo do cartão (o preço da oferta por tempo limitado). */
  under?: number;
  /** Só no ícone pequeno e no da oferta: o cartão leva o selo verde de desconto no canto de cima. */
  sale?: boolean;
  /** Só no ícone pequeno: a raridade do aprimoramento embutido na peça (ver `AUGMENT_RARITY`). Sem o campo, a peça não tem. */
  rarity?: number;
  /** Com `rarity`: a habilidade do aprimoramento (o `name` de um dos desenhos de `AbilityArt.hero`). Sem o campo, não foi reconhecida. */
  augment?: string;
  /** Com `rarity`: o aprimoramento vem com maldição. */
  curse?: boolean;
}

/**
 * A raridade de um aprimoramento, pela cor da caixa dele: comum (verde), incomum (azul), raro (roxo) e `cursed`,
 * a caixa vermelha que só traz uma maldição (o jogo chama de "Ancestral", "Eldritch" em inglês). O lendário ainda
 * não apareceu em nenhuma captura medida: a caixa dele não é reconhecida.
 */
export const AUGMENT_RARITY = { none: 0, common: 1, uncommon: 2, rare: 3, cursed: 9 } as const;

/** Um item oferecido: o ícone grande do alto de uma coluna e as peças vistas embaixo dele. */
export interface ShopOffer {
  name: string;
  pieces: string[];
  /**
   * O "TOTAL" que a loja escreve embaixo do item: o ouro que ainda falta pagar por ele, já com aprimoramento,
   * desconto e peça comprada. Sem o campo, não foi lido (item sem peças não tem "TOTAL").
   */
  total?: number;
  /** O preço escrito em cada peça de `pieces`, na mesma ordem (0 = não lido, ou a peça já é do jogador). */
  costs?: number[];
  /** Quais peças de `pieces` levam o selo de desconto, na mesma ordem. Só vem se alguma leva. */
  sales?: boolean[];
  /**
   * A raridade do aprimoramento embutido em cada peça de `pieces`, na mesma ordem (ver `AUGMENT_RARITY`; 0 = a
   * peça não tem). Só vem se alguma peça tem.
   */
  rarities?: number[];
  /**
   * Com `rarities`: a habilidade do aprimoramento de cada peça (nome interno, como em data/augments.json), na
   * mesma ordem. Texto vazio = sem aprimoramento, ou a habilidade não foi reconhecida.
   */
  augments?: string[];
  /** Com `rarities`: quais aprimoramentos vêm com maldição, na mesma ordem. */
  curses?: boolean[];
}

/**
 * O que a loja mostra: nomes de itens (em inglês), os números escritos ao lado deles e quais levam o selo de
 * desconto. É isto que sai do processo principal para a tela.
 */
export interface ShopSight {
  /** Itens oferecidos, da esquerda para a direita, com as peças vistas embaixo de cada um. */
  offers: ShopOffer[];
  /** Itens avulsos: a oferta por tempo limitado. */
  deals: string[];
  /** Peças vistas numa coluna cujo item de cima o app não reconheceu. */
  loose: string[];
  /** O preço de cada item de `deals`, na mesma ordem (0 = não lido). Só vem se algum foi lido. */
  dealCosts?: number[];
  /** O preço de cada peça de `loose`, na mesma ordem (0 = não lido). Só vem se algum foi lido. */
  looseCosts?: number[];
  /**
   * A próxima fase, como o jogo escreve no alto da tela no intervalo: ato x 10 + fase (13 = "Fase 1-3"; 14 = o
   * final do ato 1, com o chefe; 20 = a Atração Secundária antes do ato 2; 40 = o Grande final). Só vem se foi lida.
   */
  stage?: number;
  /**
   * A vitrine de aprimoramentos (o aprimoramento avulso, no alto da loja, à direita): a raridade de cada um (ver
   * `AUGMENT_RARITY`). Só vem se algum foi visto.
   */
  shelfRarities?: number[];
  /** Com `shelfRarities`: a habilidade de cada aprimoramento da vitrine (texto vazio = não reconhecida). */
  shelfAugments?: string[];
  /** Com `shelfRarities`: quais vêm com maldição. */
  shelfCurses?: boolean[];
  /** Com `shelfRarities`: o preço escrito embaixo de cada um (0 = não lido). */
  shelfCosts?: number[];
}

/** Os desenhos das habilidades que recebem aprimoramento (`name` = nome interno da habilidade). */
export interface AbilityArt {
  /** As do herói do jogador: a leitura só responde com uma destas. */
  hero: readonly IconBitmap[];
  /**
   * As de todos os heróis do modo (as do herói podem vir junto: são ignoradas pelo nome). Servem para a leitura
   * não chamar de habilidade do herói um desenho que é de outro: se o herói do painel não é o da partida, o
   * desenho da engrenagem se parece mais com a habilidade verdadeira, e a leitura fica em branco.
   */
  all?: readonly IconBitmap[];
}

export interface SeeOptions {
  /** Parte da foto a ignorar (a janela do próprio app, que mostra os mesmos ícones). */
  ignore?: Rect;
  /**
   * Os desenhos das habilidades. Com eles, a leitura diz de qual habilidade do herói é cada aprimoramento; sem,
   * só a raridade e a maldição.
   */
  abilities?: AbilityArt;
  /** Chamado de tempos em tempos numa busca longa, para quem chama não travar. */
  breathe?: () => Promise<void>;
}

/** Altura de tela em que as medidas abaixo foram tiradas. */
const REF_HEIGHT = 1080;
/** Menor e maior tela aceita (fora disso os ícones ficam pequenos ou grandes demais para as medidas valerem). */
export const SCREEN_HEIGHT = { min: 700, max: 2200 };
const ICON = { width: 88, height: 64 };
/** Tamanho do ícone na loja, em relação ao arquivo. */
const SIZE = { offer: 0.875, piece: 0.7, deal: 0.545 };
/** Borda do ícone que fica de fora da comparação, de cada lado. */
const INSET = 0.12;
const GRID = { x: 6, y: 4 };
/** Tamanho dos dois resumos de um desenho: 2x2 e 6x4 células, três cores cada. */
const TINY = 12;
const COARSE = GRID.x * GRID.y * 3;
/** Onde a loja fica, em pontos de uma tela de 1080 de altura; `halfWidth` conta a partir do meio da tela. */
const REGION = { halfWidth: 650, bottom: 890 };
/** Faixa onde ficam os ícones grandes (o alto das colunas). */
const OFFER_BAND = { top: 125, bottom: 335 };
/**
 * Onde ficam os ícones dos itens (as colunas e a oferta avulsa); `left` e `right` contam a partir do meio da
 * tela. Medido: ícones de 383 a 1359 na horizontal (tela de 1920), de 184 para baixo.
 */
const ITEMS = { left: -580, right: 400, top: 180, bottom: 720 };
/** As peças e as ofertas avulsas começam abaixo dos ícones grandes (medido: de 294 para baixo). */
const PIECES_TOP = 255;
/**
 * A faixa da oferta por tempo limitado, à direita das colunas; `left` e `right` contam a partir do meio da tela.
 * Medido: o ícone começa em 1297 numa tela de 1920, nos dois tamanhos de cartão, de 330 a 462 na vertical.
 */
const DEALS = { left: 320, right: 410, top: PIECES_TOP, bottom: 760 };
/** Do canto do ícone grande ao canto das peças da mesma coluna, para a esquerda. */
const PIECE_SHIFT = 84;
const PIECE_SHIFT_SLACK = 16;
/**
 * Semelhança mínima: no resumo de 2x2 (`tiny`), no de 6x4 no próprio ponto (`gate`) e no melhor vizinho
 * (`coarse`), e na comparação ponto a ponto (`fine`). Nas capturas medidas, o ícone certo fica de 0,91 para cima
 * na comparação ponto a ponto (0,84 com um balão do jogo cobrindo um pedaço) e o engano mais alto em 0,79 (numa
 * cena de luta, 0,77). O mesmo desenho no outro tamanho passa disso (até 0,87): quem tira esse engano é
 * `oneSizePerPlace`, não o corte. Os resumos são frouxos de propósito, para nenhum ícone certo ficar pelo caminho.
 */
const MIN = { tiny: 0.6, gate: 0.5, coarse: 0.75, fine: 0.82 };
/**
 * Na faixa da oferta por tempo limitado, o corte é mais baixo para o ícone que tem o selo de desconto em cima: a
 * loja escurece o desenho da oferta que o ouro do jogador não paga (medido: o mesmo item com 0,93 no cartão
 * dourado e 0,90 no escuro; uma Assault Cuirass escura ficou em 0,80 e sumia). O selo só existe em cima de um
 * cartão de oferta, e um item que a tabela não conhece (uma lembrança em oferta) ficou em 0,64 no máximo.
 */
const DEAL_MIN = { tiny: 0.45, gate: 0.4, coarse: 0.6, fine: 0.76 };
/** Região sem desenho (fundo liso da loja): desvio de cor abaixo disto nem é comparado. */
const FLAT = { tiny: 3, coarse: 7 };
/** Quantos desenhos diferentes são conferidos ponto a ponto em cada lugar candidato. */
const TOP_PER_PLACE = 3;

interface Scaled {
  name: string;
  /** Parte de dentro do ícone, já sem a média de cada cor (3 valores por ponto). */
  fine: Float32Array;
  fineNorm: number;
  coarse: Float32Array;
  tiny: Float32Array;
}

interface Layer {
  kind: IconKind;
  /** Tamanho do ícone inteiro e da parte de dentro, em pontos da foto. */
  width: number;
  height: number;
  inner: { x: number; y: number; width: number; height: number };
  /** Limites das células da grade, a partir do canto da parte de dentro. */
  cellX: number[];
  cellY: number[];
  icons: Scaled[];
  /** Os resumos de todos os desenhos, um atrás do outro (a busca passa por eles milhões de vezes). */
  tiny: Float32Array;
  coarse: Float32Array;
}

/** Muda o tamanho de uma imagem pela média da área de cada ponto (ao aumentar, mistura os vizinhos). Devolve 3 valores por ponto. */
export function resample(src: Bitmap, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height * 3);
  const sx = src.width / width;
  const sy = src.height / height;
  const at = (x: number, y: number, c: number): number => src.data[(y * src.width + x) * 4 + c]!;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      if (sx <= 1 || sy <= 1) {
        // Aumentando: mistura dos quatro vizinhos.
        const fx = Math.min(src.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
        const fy = Math.min(src.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(src.width - 1, x0 + 1);
        const y1 = Math.min(src.height - 1, y0 + 1);
        const ax = fx - x0;
        const ay = fy - y0;
        for (let c = 0; c < 3; c++) {
          const top = at(x0, y0, c) * (1 - ax) + at(x1, y0, c) * ax;
          const bottom = at(x0, y1, c) * (1 - ax) + at(x1, y1, c) * ax;
          out[o + c] = top * (1 - ay) + bottom * ay;
        }
        continue;
      }
      // Diminuindo: média de tudo o que o ponto novo cobre, com o peso da parte coberta.
      const left = x * sx;
      const right = left + sx;
      const top = y * sy;
      const bottom = top + sy;
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let yy = Math.floor(top); yy < Math.min(src.height, Math.ceil(bottom)); yy++) {
        const wy = Math.min(bottom, yy + 1) - Math.max(top, yy);
        for (let xx = Math.floor(left); xx < Math.min(src.width, Math.ceil(right)); xx++) {
          const w = wy * (Math.min(right, xx + 1) - Math.max(left, xx));
          const i = (yy * src.width + xx) * 4;
          r += src.data[i]! * w;
          g += src.data[i + 1]! * w;
          b += src.data[i + 2]! * w;
          weight += w;
        }
      }
      out[o] = r / weight;
      out[o + 1] = g / weight;
      out[o + 2] = b / weight;
    }
  }
  return out;
}

/** Limites de `parts` fatias iguais de `size` pontos, arredondados. */
function cuts(size: number, parts: number): number[] {
  return Array.from({ length: parts + 1 }, (_, i) => Math.round((i * size) / parts));
}

/**
 * Tira de cada cor a média dela e deixa o conjunto com tamanho 1. Devolve o tamanho que tinha (o quanto a
 * imagem varia): perto de zero, é uma região lisa.
 */
function normalize(v: Float32Array): number {
  const n = v.length / 3;
  let norm = 0;
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = c; i < v.length; i += 3) mean += v[i]!;
    mean /= n;
    for (let i = c; i < v.length; i += 3) {
      const d = v[i]! - mean;
      v[i] = d;
      norm += d * d;
    }
  }
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < v.length; i++) v[i] = v[i]! / norm;
  return norm;
}

/** Junta a grade 6x4 em 2x2 (cada célula nova é a média de 3x2 das antigas). */
function shrinkGrid(coarse: Float32Array, out: Float32Array): void {
  const hx = GRID.x / 2;
  const hy = GRID.y / 2;
  for (let c = 0; c < 3; c++) {
    for (let qy = 0; qy < 2; qy++) {
      for (let qx = 0; qx < 2; qx++) {
        let sum = 0;
        for (let y = qy * hy; y < (qy + 1) * hy; y++) for (let x = qx * hx; x < (qx + 1) * hx; x++) sum += coarse[(y * GRID.x + x) * 3 + c]!;
        out[(qy * 2 + qx) * 3 + c] = sum / (hx * hy);
      }
    }
  }
}

/** Os desenhos no tamanho em que a loja os mostra numa tela de escala `scale` (altura / 1080). */
function buildLayer(kind: IconKind, icons: readonly IconBitmap[], scale: number): Layer {
  const width = Math.round(ICON.width * SIZE[kind] * scale);
  const height = Math.round(ICON.height * SIZE[kind] * scale);
  const ix = Math.round(width * INSET);
  const iy = Math.round(height * INSET);
  const inner = { x: ix, y: iy, width: width - 2 * ix, height: height - 2 * iy };
  const cellX = cuts(inner.width, GRID.x);
  const cellY = cuts(inner.height, GRID.y);
  const scaled: Scaled[] = [];
  for (const icon of icons) {
    const full = resample(icon, width, height);
    const fine = new Float32Array(inner.width * inner.height * 3);
    for (let y = 0; y < inner.height; y++) {
      const from = ((y + iy) * width + ix) * 3;
      fine.set(full.subarray(from, from + inner.width * 3), y * inner.width * 3);
    }
    const coarse = new Float32Array(COARSE);
    for (let gy = 0; gy < GRID.y; gy++) {
      for (let gx = 0; gx < GRID.x; gx++) {
        const sum = [0, 0, 0];
        let count = 0;
        for (let y = cellY[gy]!; y < cellY[gy + 1]!; y++) {
          for (let x = cellX[gx]!; x < cellX[gx + 1]!; x++) {
            const i = (y * inner.width + x) * 3;
            sum[0]! += fine[i]!;
            sum[1]! += fine[i + 1]!;
            sum[2]! += fine[i + 2]!;
            count++;
          }
        }
        const o = (gy * GRID.x + gx) * 3;
        for (let c = 0; c < 3; c++) coarse[o + c] = sum[c]! / Math.max(1, count);
      }
    }
    const tiny = new Float32Array(TINY);
    shrinkGrid(coarse, tiny);
    normalize(tiny);
    normalize(coarse);
    // A comparação ponto a ponto usa a mesma conta: cada cor sem a média dela.
    const n = inner.width * inner.height;
    let fineNorm = 0;
    for (let c = 0; c < 3; c++) {
      let mean = 0;
      for (let i = c; i < fine.length; i += 3) mean += fine[i]!;
      mean /= n;
      for (let i = c; i < fine.length; i += 3) {
        const d = fine[i]! - mean;
        fine[i] = d;
        fineNorm += d * d;
      }
    }
    fineNorm = Math.sqrt(fineNorm);
    // Desenho liso (todo de uma cor) não serve para comparar.
    if (fineNorm > 0) scaled.push({ name: icon.name, fine, fineNorm, coarse, tiny });
  }
  const tinyAll = new Float32Array(scaled.length * TINY);
  const coarseAll = new Float32Array(scaled.length * COARSE);
  scaled.forEach((icon, i) => {
    tinyAll.set(icon.tiny, i * TINY);
    coarseAll.set(icon.coarse, i * COARSE);
  });
  return { kind, width, height, inner, cellX, cellY, icons: scaled, tiny: tinyAll, coarse: coarseAll };
}

/** Soma acumulada de cada cor numa parte da foto: dá a soma de qualquer retângulo em quatro leituras. */
function integral(frame: Bitmap, area: Rect): Float64Array[] {
  const w = area.width + 1;
  const sums = [0, 1, 2].map(() => new Float64Array(w * (area.height + 1)));
  for (let y = 0; y < area.height; y++) {
    const row = [0, 0, 0];
    const from = ((y + area.y) * frame.width + area.x) * 4;
    for (let x = 0; x < area.width; x++) {
      for (let c = 0; c < 3; c++) {
        row[c]! += frame.data[from + x * 4 + c]!;
        sums[c]![(y + 1) * w + x + 1] = sums[c]![y * w + x + 1]! + row[c]!;
      }
    }
  }
  return sums;
}

/**
 * Semelhança ponto a ponto entre o desenho e a foto, com o canto da parte de dentro em (x, y). Com `skip` 2, olha
 * um ponto sim, um não (quatro vezes mais rápido): serve para achar o melhor lugar, e a nota final sai com 1.
 */
function fineScore(frame: Bitmap, layer: Layer, icon: Scaled, x: number, y: number, skip: 1 | 2): number {
  const { width, height } = layer.inner;
  if (x < 0 || y < 0 || x + width > frame.width || y + height > frame.height) return 0;
  const fine = icon.fine;
  let dot = 0;
  let sumA = 0;
  let sumB = 0;
  let sumC = 0;
  let squares = 0;
  let tt = 0;
  let ta = 0;
  let tb = 0;
  let tc = 0;
  let n = 0;
  for (let yy = 0; yy < height; yy += skip) {
    let f = ((y + yy) * frame.width + x) * 4;
    let t = yy * width * 3;
    for (let xx = 0; xx < width; xx += skip, f += 4 * skip, t += 3 * skip) {
      const a = frame.data[f]!;
      const b = frame.data[f + 1]!;
      const c = frame.data[f + 2]!;
      const ia = fine[t]!;
      const ib = fine[t + 1]!;
      const ic = fine[t + 2]!;
      dot += ia * a + ib * b + ic * c;
      sumA += a;
      sumB += b;
      sumC += c;
      squares += a * a + b * b + c * c;
      if (skip === 2) {
        // Com um ponto sim, um não, a média do desenho deixa de ser zero: as somas dele entram na conta.
        tt += ia * ia + ib * ib + ic * ic;
        ta += ia;
        tb += ib;
        tc += ic;
      }
      n++;
    }
  }
  const spread = squares - (sumA * sumA + sumB * sumB + sumC * sumC) / n;
  if (spread <= 0) return 0;
  if (skip === 1) return dot / (icon.fineNorm * Math.sqrt(spread));
  const own = tt - (ta * ta + tb * tb + tc * tc) / n;
  return own > 0 ? (dot - (ta * sumA + tb * sumB + tc * sumC) / n) / Math.sqrt(own * spread) : 0;
}

interface Candidate {
  x: number;
  y: number;
  icon: number;
  score: number;
}

/** Procura os desenhos de uma camada (ícones grandes ou pequenos) numa parte da foto. */
async function scan(frame: Bitmap, layer: Layer, area: Rect, scale: number, options: SeeOptions, min: typeof MIN = MIN): Promise<SeenIcon[]> {
  const { inner, cellX, cellY, icons } = layer;
  if (area.width < inner.width || area.height < inner.height || icons.length === 0) return [];
  const sums = integral(frame, area);
  const w = area.width + 1;
  // Passo fino (o do resumo de 6x4) e passo largo (o do resumo de 2x2, que aguenta mais desalinhamento).
  const step = Math.max(2, Math.round(2.5 * scale));
  const stride = step * 2;
  const midX = cellX[GRID.x / 2]!;
  const midY = cellY[GRID.y / 2]!;
  const halves = [
    [0, midX],
    [midX, inner.width],
  ] as const;
  const rowsOf = [
    [0, midY],
    [midY, inner.height],
  ] as const;
  const tiny = new Float32Array(TINY);
  const coarse = new Float32Array(COARSE);
  const likely: number[] = [];
  const ignore = options.ignore;
  const found: Candidate[] = [];
  const maxX = area.width - inner.width;
  const maxY = area.height - inner.height;
  const count = icons.length;
  const allTiny = layer.tiny;
  const allCoarse = layer.coarse;
  /** Resumo de 6x4 da foto com o canto em (x, y). Devolve falso se a região é lisa. */
  const grid = (x: number, y: number): boolean => {
    for (let gy = 0; gy < GRID.y; gy++) {
      const top = (y + cellY[gy]!) * w;
      const bottom = (y + cellY[gy + 1]!) * w;
      for (let gx = 0; gx < GRID.x; gx++) {
        const left = x + cellX[gx]!;
        const right = x + cellX[gx + 1]!;
        const size = (cellX[gx + 1]! - cellX[gx]!) * (cellY[gy + 1]! - cellY[gy]!);
        const o = (gy * GRID.x + gx) * 3;
        for (let c = 0; c < 3; c++) {
          const s = sums[c]!;
          coarse[o + c] = (s[bottom + right]! - s[bottom + left]! - s[top + right]! + s[top + left]!) / size;
        }
      }
    }
    return normalize(coarse) >= FLAT.coarse * Math.sqrt(COARSE);
  };
  /** Semelhança do resumo de 6x4 calculado por grid() com o do desenho `i`. */
  const match = (i: number): number => {
    let score = 0;
    for (let k = 0, from = i * COARSE; k < COARSE; k++) score += allCoarse[from + k]! * coarse[k]!;
    return score;
  };
  let rows = 0;
  for (let y = 0; y <= maxY; y += stride) {
    if (options.breathe && ++rows % 16 === 0) await options.breathe();
    for (let x = 0; x <= maxX; x += stride) {
      if (ignore) {
        const cx = area.x + x + inner.width / 2;
        const cy = area.y + y + inner.height / 2;
        if (cx >= ignore.x && cx < ignore.x + ignore.width && cy >= ignore.y && cy < ignore.y + ignore.height) continue;
      }
      for (let qy = 0; qy < 2; qy++) {
        const top = (y + rowsOf[qy]![0]) * w;
        const bottom = (y + rowsOf[qy]![1]) * w;
        for (let qx = 0; qx < 2; qx++) {
          const left = x + halves[qx]![0];
          const right = x + halves[qx]![1];
          const size = (halves[qx]![1] - halves[qx]![0]) * (rowsOf[qy]![1] - rowsOf[qy]![0]);
          const o = (qy * 2 + qx) * 3;
          for (let c = 0; c < 3; c++) {
            const s = sums[c]!;
            tiny[o + c] = (s[bottom + right]! - s[bottom + left]! - s[top + right]! + s[top + left]!) / size;
          }
        }
      }
      // Fundo liso: nada a comparar.
      if (normalize(tiny) < FLAT.tiny * Math.sqrt(TINY)) continue;
      likely.length = 0;
      const t0 = tiny[0]!, t1 = tiny[1]!, t2 = tiny[2]!, t3 = tiny[3]!, t4 = tiny[4]!, t5 = tiny[5]!;
      const t6 = tiny[6]!, t7 = tiny[7]!, t8 = tiny[8]!, t9 = tiny[9]!, t10 = tiny[10]!, t11 = tiny[11]!;
      for (let i = 0, k = 0; i < count; i++, k += TINY) {
        const quick =
          allTiny[k]! * t0 + allTiny[k + 1]! * t1 + allTiny[k + 2]! * t2 + allTiny[k + 3]! * t3 + allTiny[k + 4]! * t4 + allTiny[k + 5]! * t5 +
          allTiny[k + 6]! * t6 + allTiny[k + 7]! * t7 + allTiny[k + 8]! * t8 + allTiny[k + 9]! * t9 + allTiny[k + 10]! * t10 + allTiny[k + 11]! * t11;
        if (quick >= min.tiny) likely.push(i);
      }
      if (likely.length === 0) continue;
      // Algum desenho pode estar por aqui: confere o resumo de 6x4 neste ponto e, para os desenhos que passam,
      // nos vizinhos do passo fino (o ponto certo pode estar meio passo para o lado).
      if (!grid(x, y)) continue;
      let kept = 0;
      for (const i of likely) {
        const score = match(i);
        if (score < min.gate) continue;
        likely[kept++] = i;
        if (score >= min.coarse) found.push({ x: area.x + x, y: area.y + y, icon: i, score });
      }
      likely.length = kept;
      if (kept === 0) continue;
      for (let dy = -step; dy <= step; dy += step) {
        const yy = y + dy;
        if (yy < 0 || yy > maxY) continue;
        for (let dx = -step; dx <= step; dx += step) {
          const xx = x + dx;
          if ((dx === 0 && dy === 0) || xx < 0 || xx > maxX || !grid(xx, yy)) continue;
          for (const i of likely) {
            const score = match(i);
            if (score >= min.coarse) found.push({ x: area.x + xx, y: area.y + yy, icon: i, score });
          }
        }
      }
    }
  }

  // Junta os candidatos por lugar (o melhor de cada vizinhança manda) e confere ponto a ponto os desenhos mais
  // parecidos de cada lugar, mexendo alguns pontos para os lados.
  found.sort((p, q) => q.score - p.score);
  const places: { x: number; y: number; icons: number[] }[] = [];
  for (const cand of found) {
    const place = places.find((p) => Math.abs(p.x - cand.x) < inner.width / 2 && Math.abs(p.y - cand.y) < inner.height / 2);
    if (!place) places.push({ x: cand.x, y: cand.y, icons: [cand.icon] });
    else if (place.icons.length < TOP_PER_PLACE && !place.icons.includes(cand.icon)) place.icons.push(cand.icon);
  }
  const seen: SeenIcon[] = [];
  let checked = 0;
  for (const place of places) {
    let best: SeenIcon | undefined;
    for (const index of place.icons) {
      if (options.breathe && ++checked % 8 === 0) await options.breathe();
      const icon = icons[index]!;
      // Primeiro de dois em dois pontos em volta do lugar; depois, os vizinhos do melhor.
      let top = { score: 0, x: place.x, y: place.y };
      const tryAt = (x: number, y: number): void => {
        const score = fineScore(frame, layer, icon, x, y, 2);
        if (score > top.score) top = { score, x, y };
      };
      const reach = step + (step % 2);
      for (let dy = -reach; dy <= reach; dy += 2) for (let dx = -reach; dx <= reach; dx += 2) tryAt(place.x + dx, place.y + dy);
      const { x: cx, y: cy } = top;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx !== 0 || dy !== 0) tryAt(cx + dx, cy + dy);
      // Só o melhor lugar leva a nota de verdade, com todos os pontos.
      if (top.score < min.fine - 0.08) continue;
      const score = fineScore(frame, layer, icon, top.x, top.y, 1);
      if (score >= min.fine && (!best || score > best.score)) {
        best = { name: icon.name, kind: layer.kind, score, x: top.x - inner.x, y: top.y - inner.y };
      }
    }
    if (best) {
      const hit = best;
      const clash = seen.findIndex((s) => Math.abs(s.x - hit.x) < layer.width / 2 && Math.abs(s.y - hit.y) < layer.height / 2);
      if (clash < 0) seen.push(hit);
      else if (seen[clash]!.score < hit.score) seen[clash] = hit;
    }
  }
  return seen;
}

/** A parte da foto entre `top` e `bottom` (em pontos de 1080), na largura da loja, sem sair da foto. */
function shopArea(frame: Bitmap, scale: number, top: number, bottom: number): Rect {
  const middle = frame.width / 2;
  const x = Math.max(0, Math.round(middle - REGION.halfWidth * scale));
  const right = Math.min(frame.width, Math.round(middle + REGION.halfWidth * scale));
  const y = Math.max(0, Math.round(top * scale));
  const end = Math.min(frame.height, Math.round(bottom * scale));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, end - y) };
}

/** A escala da interface do jogo nesta foto (altura / 1080), ou 0 se a tela está fora do que o app mede. */
export function shopScale(frame: Pick<Bitmap, 'width' | 'height'>): number {
  if (frame.height < SCREEN_HEIGHT.min || frame.height > SCREEN_HEIGHT.max || frame.width < frame.height) return 0;
  return frame.height / REF_HEIGHT;
}

/** Os desenhos já no tamanho da última foto: a tela do jogador não muda de tamanho entre uma foto e outra. */
let ready: { icons: readonly IconBitmap[]; scale: number; offer: Layer; piece: Layer; deal: Layer } | undefined;

/** A faixa da oferta por tempo limitado nesta foto. */
function dealArea(frame: Bitmap, scale: number): Rect {
  const middle = frame.width / 2;
  return inside(frame, {
    x: middle + DEALS.left * scale,
    y: DEALS.top * scale,
    width: (DEALS.right - DEALS.left) * scale,
    height: (DEALS.bottom - DEALS.top) * scale,
  });
}

/** Todos os ícones de item achados na região da loja. */
export async function findIcons(frame: Bitmap, icons: readonly IconBitmap[], options: SeeOptions = {}): Promise<SeenIcon[]> {
  const scale = shopScale(frame);
  if (!scale) return [];
  if (ready?.icons !== icons || ready.scale !== scale) {
    ready = { icons, scale, offer: buildLayer('offer', icons, scale), piece: buildLayer('piece', icons, scale), deal: buildLayer('deal', icons, scale) };
  }
  const offers = await scan(frame, ready.offer, shopArea(frame, scale, OFFER_BAND.top, OFFER_BAND.bottom), scale, options);
  const pieces = await scan(frame, ready.piece, shopArea(frame, scale, PIECES_TOP, REGION.bottom), scale, options);
  // A oferta por tempo limitado, nos dois tamanhos de cartão: abaixo do corte de sempre, só com o selo em cima.
  const strip = dealArea(frame, scale);
  const deals: SeenIcon[] = [];
  for (const layer of [ready.piece, ready.deal]) {
    for (const icon of await scan(frame, layer, strip, scale, options, DEAL_MIN)) {
      const known = pieces.some((p) => p.kind === icon.kind && Math.abs(p.x - icon.x) < layer.width / 2 && Math.abs(p.y - icon.y) < layer.height / 2);
      if (!known && (icon.score >= MIN.fine || hasSaleBadge(frame, icon, scale))) deals.push(icon);
    }
  }
  return oneSizePerPlace([...offers, ...pieces, ...deals], scale);
}

/**
 * A loja nunca desenha um ícone em cima de outro, mas o mesmo desenho pode passar nos dois tamanhos no mesmo
 * lugar: a primeira peça de uma coluna cai na ponta de baixo da faixa dos ícones grandes, e um desenho simples
 * (uma lâmina sobre fundo liso) ainda se parece consigo mesmo um pouco maior. Medido: a peça com nota 0,98 e o
 * "ícone grande" falso em cima dela com 0,84, o que virava uma coluna que a loja não tem. No mesmo lugar (o
 * centro de um dentro do outro), fica só o de nota mais alta.
 */
function oneSizePerPlace(seen: readonly SeenIcon[], scale: number): SeenIcon[] {
  const holds = (a: SeenIcon, b: SeenIcon): boolean => {
    const x = b.x + (ICON.width * SIZE[b.kind] * scale) / 2;
    const y = b.y + (ICON.height * SIZE[b.kind] * scale) / 2;
    return x >= a.x && x <= a.x + ICON.width * SIZE[a.kind] * scale && y >= a.y && y <= a.y + ICON.height * SIZE[a.kind] * scale;
  };
  return seen.filter((s) => !seen.some((o) => o.kind !== s.kind && o.score > s.score && (holds(s, o) || holds(o, s))));
}

/*
 * Os números da loja.
 *
 * A loja escreve cada preço em dourado (ou em vermelho, quando o ouro do jogador não paga) e põe o desenho das
 * moedas logo depois. O preço antigo riscado é cinza e a seta do desconto é verde: nenhum dos dois tem a cor de
 * preço, e por isso ficam de fora sozinhos. A leitura acha as moedas, anda para a esquerda algarismo por
 * algarismo (a vírgula do milhar é pulada) e para no primeiro vão largo ou na primeira forma que não é
 * algarismo (a seta vermelha de "ficou mais caro"). Sem moedas, ou com um algarismo duvidoso, não há número:
 * melhor não ler que ler errado.
 */

/**
 * Onde a loja escreve cada número, em pontos de uma tela de 1080 de altura, a partir do canto do ícone ao lado:
 * o "TOTAL" embaixo do ícone grande, o preço da peça à direita do ícone pequeno e o preço da oferta por tempo
 * limitado embaixo do cartão dela. Medido: algarismos de 11 a 13 pontos de altura.
 */
const NUMBERS = {
  total: { x: -100, y: 65, width: 270, height: 26 },
  piece: { x: 64, y: 18, width: 192, height: 26 },
  under: { x: 14, y: 55, width: 242, height: 28 },
  // O cartão pequeno da oferta: o preço fica mais perto do ícone, e a borda dourada do cartão passa logo abaixo.
  dealUnder: { x: 14, y: 45, width: 242, height: 26 },
} as const;
/**
 * Cor de preço: bem mais vermelho que azul (o dourado e o vermelho dos preços têm isso; o texto branco, o cinza
 * do preço riscado, o verde da seta e o fundo da loja não). A força da tinta, de 0 a 1, é o brilho do vermelho
 * acima de `dark`: o contorno escuro entre dois algarismos fica sem tinta mesmo quando a cor vaza para ele (em
 * vídeo e JPEG a cor tem metade da nitidez do brilho).
 */
const INK = { floor: 40, dark: 125, span: 90, solid: 0.5 };
/** O quadro em que cada algarismo é comparado (a forma mantém a proporção e fica no meio) e o das moedas. */
const GLYPH = { width: 9, height: 12 };
const COIN = { width: 16, height: 10 };
/** Menor altura de um algarismo e das moedas, em pontos de uma tela de 1080. */
const SMALLEST = { digit: 7, coin: 8 };
/** Semelhança mínima de uma forma com o algarismo (e folga sobre o segundo mais parecido), com as moedas e com a seta. */
const SHAPE_MIN = { digit: 0.72, lead: 0.08, coin: 0.6, arrow: 0.6 };

/**
 * As formas dos algarismos de 0 a 9, das moedas e da seta como a loja os desenha, medidas em capturas reais (no
 * quadro de GLYPH e de COIN; um caractere por ponto, de '0' vazio a '9' cheio). Cada algarismo tem alguns
 * exemplares: a loja usa dois tamanhos de letra e o desenho muda um pouco com o lugar em que cai na tela.
 */
const DIGIT_SHAPES: readonly (readonly string[])[] = [
  ['147999741258888863478655775677423687786312588776201478675201477464101366354211454244323443134555531024666520', '023554210146666641367546862565224872774114872873003872873003872774113872575214872467545762268877641158998510', '136996210368998520488668841687336962885115872984113883773103772563103662464114651365335631256666420136886310', '124654210457776520787556642885224664974112566973101477973101477973102576974113664665345642246777620026998520', '013576410136898741368888874588646886788423688897312589886211489675201477465211465355323554135545542025676521'],
  ['001247720014679720014789720012368720000148720000037720000037720000037620000026620000026620000026620000026620', '012355200025786200026897200013587200001377200000277200000277200000277200000277200000277200000277200000277200', '147898620147998620146898620124688520002578520001478510001367410001256410000256310000245310000245310000245310', '000245310012577510014899620014799620012478620000268520000157510000147410000146410000145310000135310000135310', '147999720146889720123568720001257720000147720000147620000147620000147620000147620000147620000147620000147620'],
  ['136887410258898741156678962122247972000136972000136862000147741001256520002455210024664210146876541258888862', '456654200666677510653468620221258731000148731000147730001257620013455410025763210347864321778987752999999972', '269984100268887410145688620011268720000158720000257510001366310002464100024542000136642100257766410268888620', '256664210246777631123578852011246862000125762001246641001477520013686310135774200257875321269987752279999972', '279999841257789862134467972011136872000136872000136852000246631001355410012454210124664210146775531257887752'],
  ['146765310258888631146789851123468962001368851013589741013688630012467631001135641001135641123456631146777520', '124665421135556752122235872000114872000135862001367862001478862001257862001125872123346872257778862279999851', '146664200135677520112468630001257630012467520124676310124676410012466631011236752123346741257777520279986200', '158974100257887310123478510011368510012476310014775200013675200001356410000146510012246410145665310268874100', '269999731146789741123468851001258851002468741014688620013578620001246631000125641011235531123456520135677520'],
  ['000136410001267510012588510014798510135788510455678510676578521776688641555678631222367520000256410000146410', '000136751000147851001368851002478851014578852136778863257888986467889998345578987112257874000136752000136751', '000136741000257741001479841013689841025789741246778741367668741466667751345567751222346641001135520000024420', '000027720001248720002589720013789720135568720355348720564358732565568754233457743011136621000026520000026520', '000012420000025630000258730001379730002578730013456630123335630134345531123335531011124420000013420000013420'],
  ['136777631258988741279876531279743210279743100279875310156777631123457741001135751011135641133456531256776420', '156665310267654310267532100267410000267532100256665410134577631011357851001146852123356641367776420479986200', '013799851025787641036753210147631100148854210137877531024557751001125862000014862122336762156777741269998520', '269997410268776310267432100266311000277542100268765200135566410011257520000146520012356410145665310267763100', '278520000267410000266310000266310000256543210134566420012367631000136751011135641134456531268876310279985200'],
  ['001368620012576310025774100147863100158975420279988751278656762266323562265212452256323552145655641124777531', '001366310014664100136752000368631000589754210689887520787557741874224752863113652775335641467777520147997410', '001356410013676410025764200257752100578864210899876520997667741975335752863113652763113552554334541245666420', '000146520002467520014775310137874100368975310579987631688777752676434652564212452454212452345444541135666531', '013688520014786310136874100258974210479986521689988752687656762665323552554211352454322442245555541135776531'],
  ['468888863578889974356679963122358841000258630000267510001366310002464200013552100014541000025531000135520000', '257777752146667972123236983000014872000025862001246631001477410002687300002686200014785100137863000269851000', '777777741666678731332369730000158720000257510012466310014774100026863000026862000147741000478620000898410000', '279999720257789620133468510011256310001365200002464100003552000013541000014531000025420000145310000255200000', '889999972788899962444578841112357620001367410001576200002675100013663100125641000146520000256410000256310000'],
  ['023554210146656641257546862256435762267546741268777630268778741466446862664224872565335862368777741269998520', '158999850268878861378646861378545861268767861158888840146667740145323541244101441244212441145544540035666530', '224554210566666520886557741885347731776567630467788620467778630776446641874223652875334652567777631257999620', '136985200268888510388569720387348730278668620269998410267777510255336520254115520265335520257777510147997310', '014676410147888741269878962279657972279767972279888962268888851257556752255323552255212552156434541146666531'],
  ['147996310367788620675347741873125862973125862776457851456678731123467520001356310001354100013542000135520000', '369999852678778874887545786986324788886435788678767887357788874123467742001246521001245310002344200013442100', '024676420357888742688778874897545887996324798887556887468778985235678863012357631001245420001344210013553100', '235665310665567631985346752974124762984224662886556762567788851235678741012357620012455410025653100136751000', '257998620567777630875335651974113662984225762875457862555678851123578630001367520002566310014554100124431000'],
];
const COIN_SHAPE = '1233332135788753457777545789987678999987899999877899999988888775357899999875544312479999985322110026888887410000001456666421000000123444332000000001234432100000';
/** A seta vermelha de "o preço subiu", que fica entre o preço riscado e o novo. */
const ARROW_SHAPE = '013563100013564100014675200025786310036887410147898620357998731468999741678999852789999874889998876888888887';

/** Uma mancha de tinta (pontos de tinta firme encostados uns nos outros) e o retângulo que ela ocupa na área lida. */
interface InkRun {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** O número da mancha no mapa de manchas da área. */
  id: number;
}

/** A força da cor de preço em cada ponto da área. `red` diz em qual dos três primeiros bytes vem o vermelho. */
function priceInk(frame: Bitmap, area: Rect, red: 0 | 2): Float32Array {
  const out = new Float32Array(area.width * area.height);
  const blue = 2 - red;
  for (let y = 0; y < area.height; y++) {
    let i = ((area.y + y) * frame.width + area.x) * 4;
    for (let x = 0; x < area.width; x++, i += 4) {
      const r = frame.data[i + red]!;
      if (r > INK.dark && r - frame.data[i + blue]! > INK.floor) out[y * area.width + x] = Math.min(1, (r - INK.dark) / INK.span);
    }
  }
  return out;
}

/**
 * As manchas de tinta da área, da esquerda para a direita. Cada algarismo é uma mancha: a vírgula do milhar entra
 * por baixo do algarismo vizinho sem encostar nele, e por isso separar por colunas vazias não basta. Pedaços de
 * uma mesma forma (um em cima do outro) viram uma mancha só. `map` diz a mancha de cada ponto (0 = nenhuma).
 */
function inkBlobs(ink: Float32Array, width: number, height: number): { runs: InkRun[]; map: Int32Array } {
  const map = new Int32Array(width * height);
  const found: (InkRun & { size: number })[] = [];
  const stack: number[] = [];
  for (let start = 0; start < ink.length; start++) {
    if (map[start] !== 0 || ink[start]! < INK.solid) continue;
    const id = found.length + 1;
    const blob = { left: width, right: -1, top: height, bottom: -1, id, size: 0 };
    map[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      blob.size++;
      if (x < blob.left) blob.left = x;
      if (x > blob.right) blob.right = x;
      if (y < blob.top) blob.top = y;
      if (y > blob.bottom) blob.bottom = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const to = yy * width + xx;
          if (map[to] !== 0 || ink[to]! < INK.solid) continue;
          map[to] = id;
          stack.push(to);
        }
      }
    }
    found.push(blob);
  }
  // Um pedaço em cima do outro (as colunas do mais estreito cabem quase todas nas do outro) é a mesma forma.
  const owner = found.map((_, i) => i);
  const root = (i: number): number => (owner[i] === i ? i : (owner[i] = root(owner[i]!)));
  for (let i = 0; i < found.length; i++) {
    for (let j = i + 1; j < found.length; j++) {
      const p = found[root(i)]!;
      const q = found[root(j)]!;
      if (p === q) continue;
      const shared = Math.min(p.right, q.right) - Math.max(p.left, q.left) + 1;
      if (shared < 0.6 * Math.min(p.right - p.left + 1, q.right - q.left + 1)) continue;
      p.left = Math.min(p.left, q.left);
      p.right = Math.max(p.right, q.right);
      p.top = Math.min(p.top, q.top);
      p.bottom = Math.max(p.bottom, q.bottom);
      p.size += q.size;
      owner[root(j)] = root(i);
    }
  }
  for (let i = 0; i < map.length; i++) if (map[i] !== 0) map[i] = found[root(map[i]! - 1)]!.id;
  // A beirada mais fraca de cada forma (os pontos de tinta rala encostados nela) entra na mancha.
  const edge: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      if (map[at] !== 0 || ink[at]! <= 0) continue;
      let id = 0;
      for (let dy = -1; dy <= 1 && !id; dy++) {
        for (let dx = -1; dx <= 1 && !id; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < width && yy < height && ink[yy * width + xx]! >= INK.solid) id = map[yy * width + xx]!;
        }
      }
      if (id) edge.push(at, id);
    }
  }
  for (let i = 0; i < edge.length; i += 2) map[edge[i]!] = edge[i + 1]!;
  const runs = found
    .filter((blob, i) => root(i) === i && blob.size >= 3)
    .map(({ left, right, top, bottom, id }) => ({ left, right, top, bottom, id }))
    .sort((p, q) => p.left - q.left);
  return { runs, map };
}

/**
 * A forma de uma mancha num quadro de tamanho fixo, sem a média e com tamanho 1 (pronta para comparar). Só os
 * pontos da própria mancha contam. Com `keep`, a forma mantém a proporção (a altura enche o quadro) e fica no
 * meio; sem, é esticada.
 */
function inkShape(ink: Float32Array, map: Int32Array, width: number, run: InkRun, box: { width: number; height: number }, keep: boolean): Float32Array {
  const bw = run.right - run.left + 1;
  const bh = run.bottom - run.top + 1;
  const tw = keep ? Math.max(1, Math.min(box.width, Math.round((bw * box.height) / bh))) : box.width;
  const ox = (box.width - tw) >> 1;
  const sx = bw / tw;
  const sy = bh / box.height;
  const out = new Float32Array(box.width * box.height);
  for (let ty = 0; ty < box.height; ty++) {
    const y0 = ty * sy;
    const y1 = y0 + sy;
    for (let tx = 0; tx < tw; tx++) {
      const x0 = tx * sx;
      const x1 = x0 + sx;
      let sum = 0;
      let weight = 0;
      for (let yy = Math.floor(y0); yy < Math.min(bh, Math.ceil(y1)); yy++) {
        const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
        for (let xx = Math.floor(x0); xx < Math.min(bw, Math.ceil(x1)); xx++) {
          const w = wy * (Math.min(x1, xx + 1) - Math.max(x0, xx));
          const at = (run.top + yy) * width + run.left + xx;
          if (map[at] === run.id) sum += ink[at]! * w;
          weight += w;
        }
      }
      out[ty * box.width + ox + tx] = weight > 0 ? sum / weight : 0;
    }
  }
  soften(out, box.width, box.height);
  unit(out);
  return out;
}

/**
 * Borra de leve (cada ponto pega um pouco dos vizinhos): os traços têm dois pontos de largura, e sem isso um
 * ponto de desalinhamento já derruba a semelhança.
 */
function soften(v: Float32Array, width: number, height: number): void {
  const row = new Float32Array(Math.max(width, height));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) row[x] = v[y * width + x]!;
    for (let x = 0; x < width; x++) v[y * width + x] = (row[Math.max(0, x - 1)]! + 2 * row[x]! + row[Math.min(width - 1, x + 1)]!) / 4;
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) row[y] = v[y * width + x]!;
    for (let y = 0; y < height; y++) v[y * width + x] = (row[Math.max(0, y - 1)]! + 2 * row[y]! + row[Math.min(height - 1, y + 1)]!) / 4;
  }
}

/** Tira a média e deixa o conjunto com tamanho 1. */
function unit(v: Float32Array): void {
  let mean = 0;
  for (let i = 0; i < v.length; i++) mean += v[i]!;
  mean /= v.length;
  let norm = 0;
  for (let i = 0; i < v.length; i++) {
    v[i] = v[i]! - mean;
    norm += v[i]! * v[i]!;
  }
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < v.length; i++) v[i] = v[i]! / norm;
}

function alike(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i]! * b[i]!;
  return dot;
}

/** A semelhança de uma forma com um algarismo, com um ponto de folga para cada lado. */
function alikeDigit(shape: Float32Array, digit: Float32Array): number {
  let best = alike(shape, digit);
  for (const shift of [-1, 1]) {
    let dot = 0;
    for (let y = 0; y < GLYPH.height; y++) {
      for (let x = Math.max(0, -shift); x < Math.min(GLYPH.width, GLYPH.width - shift); x++) dot += shape[y * GLYPH.width + x]! * digit[y * GLYPH.width + x + shift]!;
    }
    if (dot > best) best = dot;
  }
  return best;
}

/** Uma forma escrita em texto (um caractere de '0' a '9' por ponto, do mais vazio ao mais cheio), pronta para comparar. */
function shapeOf(text: string): Float32Array {
  const out = new Float32Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) - 48;
  unit(out);
  return out;
}

let shapes: { digits: Float32Array[][]; coin: Float32Array; arrow: Float32Array } | undefined;

/** O algarismo que a forma é, ou -1 se não parece nenhum com folga. */
function digitOf(shape: Float32Array): number {
  shapes ??= { digits: DIGIT_SHAPES.map((list) => list.map(shapeOf)), coin: shapeOf(COIN_SHAPE), arrow: shapeOf(ARROW_SHAPE) };
  let best = -1;
  let top = 0;
  let second = 0;
  for (let d = 0; d < shapes.digits.length; d++) {
    let score = 0;
    for (const example of shapes.digits[d]!) score = Math.max(score, alikeDigit(shape, example));
    if (score > top) {
      second = top;
      top = score;
      best = d;
    } else if (score > second) second = score;
  }
  return top >= SHAPE_MIN.digit && top - second >= SHAPE_MIN.lead ? best : -1;
}

/** A parte de `area` que cabe na foto. */
function inside(frame: Bitmap, area: Rect): Rect {
  const x = Math.max(0, Math.min(frame.width, Math.round(area.x)));
  const y = Math.max(0, Math.min(frame.height, Math.round(area.y)));
  const right = Math.max(x, Math.min(frame.width, Math.round(area.x + area.width)));
  const bottom = Math.max(y, Math.min(frame.height, Math.round(area.y + area.height)));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * As manchas de tinta de uma área, da esquerda para a direita, já no quadro dos algarismos (`shape`) e no das
 * moedas (`wide`). É a matéria-prima da leitura; fica à mostra para os testes e para medir a loja de novo.
 */
export function inkShapes(frame: Bitmap, area: Rect, red: 0 | 2 = 0): (InkRun & { shape: Float32Array; wide: Float32Array })[] {
  const box = inside(frame, area);
  if (box.width < 2 || box.height < 2) return [];
  const ink = priceInk(frame, box, red);
  const { runs, map } = inkBlobs(ink, box.width, box.height);
  return runs.map((run) => ({
    ...run,
    shape: inkShape(ink, map, box.width, run, GLYPH, true),
    wide: inkShape(ink, map, box.width, run, COIN, false),
  }));
}

/**
 * O número escrito em cor de preço dentro de `area`, encostado à esquerda das moedas; 0 se não há número ali ou
 * se a leitura não é segura. `scale` é a da tela (altura / 1080).
 */
export function readNumber(frame: Bitmap, area: Rect, scale: number, red: 0 | 2 = 0): number {
  const runs = inkShapes(frame, area, red);
  shapes ??= { digits: DIGIT_SHAPES.map((list) => list.map(shapeOf)), coin: shapeOf(COIN_SHAPE), arrow: shapeOf(ARROW_SHAPE) };
  for (let c = 1; c < runs.length; c++) {
    // As moedas: um trecho mais largo que alto, com a forma delas.
    const coin = runs[c]!;
    const coinHeight = coin.bottom - coin.top + 1;
    const coinWidth = coin.right - coin.left + 1;
    if (coinHeight < SMALLEST.coin * scale || coinWidth < 1.25 * coinHeight || coinWidth > 2.6 * coinHeight) continue;
    if (alike(coin.wide, shapes.coin) < SHAPE_MIN.coin) continue;
    let digits = '';
    let next: InkRun = coin;
    let first: InkRun | undefined;
    for (let i = c - 1; i >= 0; i--) {
      const run = runs[i]!;
      const height = run.bottom - run.top + 1;
      const gap = next.left - run.right - 1;
      if (!first) {
        // O último algarismo fica perto das moedas e tem quase a altura delas.
        if (gap > coinHeight || height < SMALLEST.digit * scale || height > coinHeight + 1) break;
      } else {
        const tall = first.bottom - first.top + 1;
        // Um vão maior que o do milhar (onde a vírgula pode ter sumido, numa tela pequena): o número acabou.
        if (gap > 1.1 * tall) break;
        // Vírgula ou ponto do milhar: baixinho, no pé dos algarismos.
        if (height <= 0.55 * tall && run.top >= first.top + 0.4 * tall) {
          next = run;
          continue;
        }
        // Algarismos têm todos a mesma altura e o mesmo pé. Encostada no número e de outro tamanho, só pode ser a
        // seta do preço que subiu; se não é ela, algo cobre o número e a leitura não vale.
        const slack = Math.max(1, 0.12 * tall);
        if (Math.abs(height - tall) > slack || Math.abs(run.bottom - first.bottom) > slack) {
          if (alike(run.shape, shapes.arrow) < SHAPE_MIN.arrow) digits = '';
          break;
        }
      }
      const digit = digitOf(run.shape);
      if (digit < 0) {
        // Uma forma do tamanho de um algarismo que não parece nenhum: algo cobre o número.
        digits = '';
        break;
      }
      digits = `${digit}${digits}`;
      first ??= run;
      next = run;
    }
    if (digits.length >= 2 && digits.length <= 5 && digits[0] !== '0') return Number(digits);
  }
  return 0;
}

/**
 * O selo de desconto: uma etiqueta verde no canto de cima, à direita, do cartão da peça (e do cartão da oferta
 * por tempo limitado, onde fica uns pontos mais alto). Medido numa tela de 1080: 58 x 17 pontos, começando 190
 * pontos à direita do canto do ícone. A caixa olha só a ponta esquerda do selo (o texto muda de largura com a
 * língua do jogo) e as duas alturas. Nada mais na loja é verde ali: a faixa de raridade do aprimoramento da peça
 * de cima acaba antes, e o "OWNED" e a seta do preço ficam mais embaixo.
 */
const BADGE = { x: 192, y: -24, width: 30, height: 26, tall: 16, green: 14, bright: 55, share: 0.45, most: 0.75 };

/** O cartão do ícone pequeno leva o selo de desconto? */
function hasSaleBadge(frame: Bitmap, icon: SeenIcon, scale: number): boolean {
  const box = inside(frame, { x: icon.x + BADGE.x * scale, y: icon.y + BADGE.y * scale, width: BADGE.width * scale, height: BADGE.height * scale });
  if (box.width < 2 || box.height < 2) return false;
  let green = 0;
  for (let y = 0; y < box.height; y++) {
    let i = ((box.y + y) * frame.width + box.x) * 4;
    for (let x = 0; x < box.width; x++, i += 4) {
      // O verde é o byte do meio nas duas ordens de cor em que a foto pode vir.
      const g = frame.data[i + 1]!;
      if (g >= BADGE.bright && g - Math.max(frame.data[i]!, frame.data[i + 2]!) >= BADGE.green) green++;
    }
  }
  // O selo enche a caixa na largura e 16 dos 26 pontos de altura; a caixa quase toda verde é outra coisa.
  return green >= BADGE.share * BADGE.width * BADGE.tall * scale * scale && green <= BADGE.most * box.width * box.height;
}

/** A área de um número da loja, a partir do canto do ícone ao lado. */
function numberArea(icon: SeenIcon, where: keyof typeof NUMBERS, scale: number): Rect {
  const at = NUMBERS[where];
  return { x: icon.x + at.x * scale, y: icon.y + at.y * scale, width: at.width * scale, height: at.height * scale };
}

/** Os lugares dos números de um ícone: ao lado dele e embaixo do cartão. */
function priceAreas(icon: SeenIcon, scale: number): { beside?: Rect; below?: Rect } {
  return {
    ...(icon.kind === 'deal' ? {} : { beside: numberArea(icon, icon.kind === 'offer' ? 'total' : 'piece', scale) }),
    ...(icon.kind === 'offer' ? {} : { below: numberArea(icon, icon.kind === 'deal' ? 'dealUnder' : 'under', scale) }),
  };
}

/**
 * Em qual dos três primeiros bytes de cada ponto vem o vermelho: a foto pode vir com o vermelho no primeiro ou no
 * terceiro (o Electron entrega azul, verde, vermelho). Vale a ordem em que os lugares dos preços têm mais tinta.
 */
function redByte(frame: Bitmap, seen: readonly SeenIcon[], scale: number): 0 | 2 {
  const amount = [0, 0];
  for (const icon of seen) {
    const { beside, below } = priceAreas(icon, scale);
    for (const area of [beside, below]) {
      if (!area) continue;
      const box = inside(frame, area);
      for (const red of [0, 2] as const) for (const v of priceInk(frame, box, red)) if (v >= INK.solid) amount[red >> 1]!++;
    }
  }
  return amount[1]! > amount[0]! ? 2 : 0;
}

/**
 * Lê o que há ao lado dos ícones achados: o "TOTAL" embaixo de cada ícone grande e, em cada ícone pequeno, o
 * preço à direita, o preço embaixo, o selo de desconto e a caixa do aprimoramento embutido. Devolve os mesmos
 * ícones, com `price` e `under` onde havia número, `sale` onde havia selo e `rarity`, `augment` e `curse` onde
 * havia aprimoramento. `abilities`: os desenhos das habilidades (ver `SeeOptions.abilities`).
 */
export function readPrices(frame: Bitmap, seen: readonly SeenIcon[], scale: number, abilities?: AbilityArt): SeenIcon[] {
  const red = redByte(frame, seen, scale);
  return seen.map((icon) => {
    // Ao lado do ícone (o "TOTAL" do item, o preço da peça) e embaixo do cartão (o preço da oferta por tempo limitado).
    const { beside, below } = priceAreas(icon, scale);
    const price = beside ? readNumber(frame, beside, scale, red) : 0;
    const under = below ? readNumber(frame, below, scale, red) : 0;
    const sale = icon.kind !== 'offer' && hasSaleBadge(frame, icon, scale);
    const box = icon.kind === 'piece' ? readAugment(frame, icon.x, icon.y, scale, red, abilities) : undefined;
    return {
      ...icon,
      ...(price ? { price } : {}),
      ...(under ? { under } : {}),
      ...(sale ? { sale } : {}),
      ...(box ? { rarity: box.rarity, ...(box.augment ? { augment: box.augment } : {}), ...(box.curse ? { curse: true } : {}) } : {}),
    };
  });
}

/**
 * Monta o que a loja mostra a partir dos ícones achados: ícone grande é item oferecido; ícone pequeno embaixo
 * dele, alinhado à esquerda da coluna, é peça; ícone pequeno sozinho, à direita de todas as colunas, é oferta
 * avulsa, como o ícone do cartão pequeno de oferta; os outros ícones pequenos sem ícone grande em cima são peças
 * soltas (de um item que o app não reconheceu, ou do balão que o jogo abre sobre um item). Os números lidos ao
 * lado dos ícones (`readPrices`) vão junto. `width` é a largura da foto (diz onde fica a faixa da oferta).
 */
export function readShop(seen: readonly SeenIcon[], scale: number, width?: number): ShopSight {
  const heads = seen.filter((s) => s.kind === 'offer').sort((a, b) => a.x - b.x);
  const columns = heads.map(() => [] as SeenIcon[]);
  const orphans: SeenIcon[] = [];
  const slack = PIECE_SHIFT_SLACK * scale;
  for (const piece of seen.filter((s) => s.kind === 'piece').sort((a, b) => a.y - b.y)) {
    const at = heads.findIndex((h) => piece.y > h.y && Math.abs(h.x - PIECE_SHIFT * scale - piece.x) <= slack);
    if (at >= 0) columns[at]!.push(piece);
    else orphans.push(piece);
  }
  const costsOf = (icons: readonly SeenIcon[], pick: (icon: SeenIcon) => number): { costs: number[] } | undefined => {
    const costs = icons.map(pick);
    return costs.some((c) => c > 0) ? { costs } : undefined;
  };
  const offers = heads.map((h, i): ShopOffer => {
    const column = columns[i]!;
    return {
      name: h.name,
      pieces: column.map((p) => p.name),
      ...(h.price ? { total: h.price } : {}),
      ...costsOf(column, (p) => p.price ?? 0),
      ...(column.some((p) => p.sale) ? { sales: column.map((p) => Boolean(p.sale)) } : {}),
      ...(column.some((p) => p.rarity)
        ? { rarities: column.map((p) => p.rarity ?? 0), augments: column.map((p) => p.augment ?? ''), curses: column.map((p) => Boolean(p.curse)) }
        : {}),
    };
  });
  const deals: SeenIcon[] = [];
  const loose: SeenIcon[] = [];
  // A oferta por tempo limitado fica à direita de todas as colunas. Um ícone pequeno sozinho no meio delas é o
  // balão que o jogo abre ao passar o mouse num item, não uma oferta.
  const lastColumn = heads.reduce((x, h) => Math.max(x, h.x), -Infinity);
  // Com a largura da foto, a faixa da oferta é conhecida: ali, um ícone embaixo do outro são duas ofertas, não as
  // peças de uma coluna sem item em cima.
  const strip = width === undefined ? Infinity : width / 2 + DEALS.left * scale - slack;
  for (const piece of orphans) {
    const stacked = piece.x < strip && orphans.some((o) => o !== piece && Math.abs(o.x - piece.x) <= slack);
    (stacked || piece.x <= lastColumn ? loose : deals).push(piece);
  }
  for (const small of seen) if (small.kind === 'deal' && small.x > lastColumn) deals.push(small);
  deals.sort((a, b) => a.y - b.y);
  // O preço da oferta por tempo limitado fica embaixo do cartão; o de uma peça solta, à direita do ícone.
  const dealCosts = costsOf(deals, (p) => p.under ?? p.price ?? 0)?.costs;
  const looseCosts = costsOf(loose, (p) => p.price ?? 0)?.costs;
  return {
    offers,
    deals: deals.map((p) => p.name),
    loose: loose.map((p) => p.name),
    ...(dealCosts ? { dealCosts } : {}),
    ...(looseCosts ? { looseCosts } : {}),
  };
}

/*
 * Os aprimoramentos.
 *
 * A peça com aprimoramento embutido leva, embaixo do cartão dela, uma caixa da cor da raridade (verde, azul ou
 * roxa): o nome da habilidade, o que muda, uma engrenagem com o desenho da habilidade e, no pé, uma faixa com o
 * nome da raridade. Se o aprimoramento vem com maldição, há mais uma faixa vermelha embaixo, e um olho vermelho
 * cobre o canto de cima da engrenagem. A caixa toda vermelha é só uma maldição. A vitrine do alto da loja, à
 * direita, é a mesma caixa, com o preço embaixo. A leitura não lê texto nenhum: vê a cor da caixa, procura a
 * faixa vermelha e compara o miolo da engrenagem com os desenhos das habilidades do herói.
 */

/** A caixa do aprimoramento, em pontos de uma tela de 1080 de altura, a partir do canto do ícone da peça. */
const AUGMENT = {
  // O corpo da caixa: as linhas em que a cor é olhada, à esquerda da engrenagem, a parte dos pontos de uma linha
  // que tem de ter a cor (`row`: o resto são as letras) e a parte das linhas que tem de ter a mesma cor.
  left: 8,
  right: 170,
  top: 58,
  bottom: 112,
  row: 0.4,
  share: 0.6,
  // Até onde a caixa pode descer (o aprimoramento de duas habilidades é mais alto), o vão sem cor que encerra a
  // caixa e a altura mínima da faixa vermelha da maldição.
  reach: 300,
  gap: 14,
  curse: 12,
};
/**
 * A engrenagem: o meio dela (a partir do canto do ícone da peça), o raio do miolo comparado, os tamanhos em que o
 * desenho de 64 pontos da habilidade aparece ali e a folga da busca. Medido: o desenho aparece com 32 a 38 pontos.
 */
const GEAR = { x: 212, y: 79, radius: 11, sizes: [32, 34, 36, 38], slack: 4 };
/**
 * Semelhança mínima do miolo da engrenagem com o desenho da habilidade, a folga sobre a segunda mais parecida do
 * herói (`lead`) e a folga sobre a mais parecida dos outros heróis (`rival`). Medido em 13 caixas: a habilidade
 * certa dá de 0,76 a 0,97, e a segunda do herói no máximo 0,66; o desenho que não é de habilidade do herói (o de
 * uma lembrança) e o de duas habilidades (metade de cada) ficam abaixo de 0,6. Entre heróis há desenhos
 * parecidos (o Fervor do Troll dá 0,96 e a Coroa de Fogo da Dawnbreaker, 0,91 na mesma engrenagem): por isso a
 * folga sobre os outros é pequena, e o que decide é quem se parece mais.
 */
const GEAR_MIN = { score: 0.7, lead: 0.1, rival: 0.02 };
/**
 * A vitrine de aprimoramentos: o lugar em que estaria o canto do ícone de uma peça, se a caixa da vitrine fosse a
 * de uma peça (`x` a partir do meio da tela), e a área do preço, a partir do fim da caixa.
 */
const SHELF = { x: 337, y: 104, price: { x: -6, y: 2, width: 250, height: 30 } };

type Tint = 0 | 1 | 2 | 3 | 9;

/** A cor de raridade de um ponto (os números de `AUGMENT_RARITY`), ou 0: cinza, marrom dos cartões, fundo da loja. */
function tintOf(r: number, g: number, b: number): Tint {
  if (g - r >= 12 && g - b >= 6) return 1;
  if (b - r >= 22 && b - g >= 12) return 2;
  if (r - g >= 14 && b - g >= 14) return 3;
  if (r - g >= 18 && r - b >= 18) return 9;
  return 0;
}

/**
 * A cor de uma linha da caixa: a cor de raridade que boa parte dos pontos da linha tem, um a um (as letras,
 * claras, ficam de fora). Ponto a ponto, e não pela média da linha: uma peça sem caixa tem logo embaixo o cartão
 * da peça seguinte, e a mistura de um ícone verde com o cartão marrom dava "verde" numa tela de 768 de altura.
 */
function rowTint(frame: Bitmap, left: number, right: number, y: number, red: 0 | 2): Tint {
  const x0 = Math.max(0, left);
  const x1 = Math.min(frame.width, right);
  if (y < 0 || y >= frame.height || x1 - x0 < 8) return 0;
  const tally = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  let spots = 0;
  for (let x = x0; x < x1; x += 2, spots++) {
    const i = (y * frame.width + x) * 4;
    tally[tintOf(frame.data[i + red]!, frame.data[i + 1]!, frame.data[i + 2 - red]!)]!++;
  }
  return ([1, 2, 3, 9] as const).find((t) => tally[t]! >= AUGMENT.row * spots) ?? 0;
}

/** O miolo da engrenagem de cada habilidade, em cada tamanho, pronto para comparar. */
interface Gears {
  scale: number;
  radius: number;
  /** Os pontos do miolo que contam (linha x coluna, dentro do quadrado de lado 2 x raio + 1). */
  spots: number[];
  layers: { name: string; data: Float32Array }[];
}

/** Os miolos já preparados, por conjunto de desenhos (o do herói e o de todos os heróis). */
const gears = new WeakMap<readonly IconBitmap[], Gears>();

/** Tira de cada cor a média dela e deixa o conjunto com tamanho 1 (3 valores por ponto). Devolve se o conjunto varia. */
function unitColors(v: Float32Array): boolean {
  const n = v.length / 3;
  let norm = 0;
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = c; i < v.length; i += 3) mean += v[i]!;
    mean /= n;
    for (let i = c; i < v.length; i += 3) {
      v[i] = v[i]! - mean;
      norm += v[i]! * v[i]!;
    }
  }
  norm = Math.sqrt(norm);
  if (norm < 1e-6) return false;
  for (let i = 0; i < v.length; i++) v[i] = v[i]! / norm;
  return true;
}

function gearsOf(abilities: readonly IconBitmap[], scale: number): Gears {
  const ready = gears.get(abilities);
  if (ready && ready.scale === scale) return ready;
  const radius = Math.max(4, Math.round(GEAR.radius * scale));
  const side = 2 * radius + 1;
  // O miolo redondo, sem o canto de cima à esquerda: é ali que o olho da maldição fica por cima do desenho.
  const spots: number[] = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = x - radius;
      const dy = y - radius;
      if (dx * dx + dy * dy <= radius * radius && !(dx < 0.18 * radius && dy < 0.18 * radius)) spots.push(y * side + x);
    }
  }
  const layers: Gears['layers'] = [];
  for (const ability of abilities) {
    for (const base of GEAR.sizes) {
      const size = Math.round(base * scale);
      if (size < side) continue;
      const rgb = resample(ability, size, size);
      const corner = (size >> 1) - radius;
      const data = new Float32Array(spots.length * 3);
      spots.forEach((spot, k) => {
        const at = ((corner + Math.floor(spot / side)) * size + corner + (spot % side)) * 3;
        for (let c = 0; c < 3; c++) data[k * 3 + c] = rgb[at + c]!;
      });
      if (unitColors(data)) layers.push({ name: ability.name, data });
    }
  }
  const made: Gears = { scale, radius, spots, layers };
  gears.set(abilities, made);
  return made;
}

/**
 * A semelhança do miolo da engrenagem com o meio perto de (cx, cy) com o desenho de cada habilidade, da mais
 * parecida para a menos. Exportada para as medições: quem decide é `gearAbility`.
 */
export function gearScores(frame: Bitmap, cx: number, cy: number, scale: number, abilities: readonly IconBitmap[]): [string, number][] {
  if (abilities.length === 0) return [];
  const { radius, spots, layers } = gearsOf(abilities, scale);
  const side = 2 * radius + 1;
  const slack = Math.ceil(GEAR.slack * scale);
  const best = new Map<string, number>();
  const patch = new Float32Array(spots.length * 3);
  for (let dy = -slack; dy <= slack; dy++) {
    for (let dx = -slack; dx <= slack; dx++) {
      const left = cx + dx - radius;
      const top = cy + dy - radius;
      if (left < 0 || top < 0 || left + side > frame.width || top + side > frame.height) continue;
      spots.forEach((spot, k) => {
        const at = ((top + Math.floor(spot / side)) * frame.width + left + (spot % side)) * 4;
        for (let c = 0; c < 3; c++) patch[k * 3 + c] = frame.data[at + c]!;
      });
      if (!unitColors(patch)) continue;
      for (const layer of layers) {
        let dot = 0;
        for (let i = 0; i < patch.length; i++) dot += patch[i]! * layer.data[i]!;
        if (dot > (best.get(layer.name) ?? -1)) best.set(layer.name, dot);
      }
    }
  }
  return [...best].sort((p, q) => q[1] - p[1]);
}

/**
 * A habilidade do herói cujo desenho está no miolo da engrenagem com o meio perto de (cx, cy), ou texto vazio:
 * tem de ser bem parecida, bem mais que a segunda do herói e mais que a de qualquer outro herói.
 */
function gearAbility(frame: Bitmap, cx: number, cy: number, scale: number, art: AbilityArt | undefined): string {
  if (!art) return '';
  const ranked = gearScores(frame, cx, cy, scale, art.hero);
  const top = ranked[0];
  if (!top || top[1] < GEAR_MIN.score || top[1] - (ranked[1]?.[1] ?? 0) < GEAR_MIN.lead) return '';
  if (art.all) {
    const own = new Set(art.hero.map((a) => a.name));
    const rival = gearScores(frame, cx, cy, scale, art.all).find(([name]) => !own.has(name));
    if (rival && top[1] - rival[1] < GEAR_MIN.rival) return '';
  }
  return top[0];
}

/**
 * A caixa de aprimoramento embaixo do cartão de uma peça cujo ícone tem o canto em (x, y): a raridade (ver
 * `AUGMENT_RARITY`), a habilidade (texto vazio = não reconhecida), se vem com maldição e a última linha da caixa.
 * Sem caixa, `undefined`. `red` diz em qual byte vem o vermelho (o azul do incomum e o vermelho da maldição
 * dependem disso).
 */
export function readAugment(
  frame: Bitmap,
  x: number,
  y: number,
  scale: number,
  red: 0 | 2,
  abilities?: AbilityArt,
): { rarity: number; augment: string; curse: boolean; end: number } | undefined {
  const left = Math.round(x + AUGMENT.left * scale);
  const right = Math.round(x + AUGMENT.right * scale);
  const step = Math.max(1, Math.round(2 * scale));
  const top = Math.round(y + AUGMENT.top * scale);
  const bottom = Math.round(y + AUGMENT.bottom * scale);
  const tally = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  let rows = 0;
  for (let yy = top; yy < bottom; yy += step, rows++) tally[rowTint(frame, left, right, yy, red)]!++;
  const hue = ([1, 2, 3, 9] as const).find((t) => tally[t]! >= AUGMENT.share * rows);
  if (!hue) return undefined;
  // Para baixo do corpo: a faixa da raridade (da mesma cor) e, depois dela, a faixa vermelha da maldição.
  let end = bottom;
  let cursed = 0;
  let curse = hue === 9;
  for (let yy = bottom; yy < y + AUGMENT.reach * scale && yy < frame.height; yy += step) {
    const tint = rowTint(frame, left, right, yy, red);
    if (tint === hue && cursed === 0) {
      end = yy;
    } else if (tint === 9 && hue !== 9) {
      cursed += step;
      end = yy;
      if (cursed >= AUGMENT.curse * scale) curse = true;
    } else if (yy - end > AUGMENT.gap * scale) {
      break;
    }
  }
  const augment = hue === 9 ? '' : gearAbility(frame, Math.round(x + GEAR.x * scale), Math.round(y + GEAR.y * scale), scale, abilities);
  return { rarity: hue, augment, curse, end };
}

/**
 * A vitrine de aprimoramentos do alto da loja, à direita: a mesma caixa das peças, com o preço embaixo. Devolve
 * os campos `shelf...` de `ShopSight`, ou nada se não há vitrine na foto (ou a janela do app está por cima dela).
 */
export function readShelf(
  frame: Bitmap,
  scale: number,
  red: 0 | 2,
  abilities?: AbilityArt,
  ignore?: Rect,
): Pick<ShopSight, 'shelfRarities' | 'shelfAugments' | 'shelfCurses' | 'shelfCosts'> {
  const x = Math.round(frame.width / 2 + SHELF.x * scale);
  const y = Math.round(SHELF.y * scale);
  const reach = { x, y, width: 260 * scale, height: AUGMENT.reach * scale };
  if (ignore && ignore.x < reach.x + reach.width && ignore.x + ignore.width > reach.x && ignore.y < reach.y + reach.height && ignore.y + ignore.height > reach.y) return {};
  const box = readAugment(frame, x, y, scale, red, abilities);
  // A caixa só de maldição não é vendida avulsa: vermelho ali é outra coisa.
  if (!box || box.rarity === AUGMENT_RARITY.cursed) return {};
  const cost = readNumber(frame, { x: x + SHELF.price.x * scale, y: box.end + SHELF.price.y * scale, width: SHELF.price.width * scale, height: SHELF.price.height * scale }, scale, red);
  return { shelfRarities: [box.rarity], shelfAugments: [box.augment], shelfCurses: [box.curse], shelfCosts: [cost] };
}

/*
 * A próxima fase.
 *
 * No intervalo entre as fases (os "Bastidores", quando a loja abre), o jogo escreve no meio do alto da tela qual é
 * a próxima: "A SEGUIR: FASE 1-3", "UP NEXT: STAGE 2: FINALE", "A SEGUIR: GRANDE FINAL". O texto muda com a língua
 * do jogo, e por isso a leitura não conhece letra nenhuma: olha só o desenho da linha. Termina em algarismo, traço,
 * algarismo: é a fase (ato e número). Tem um algarismo seguido de dois-pontos: é o final daquele ato (o chefe).
 * Termina num algarismo sozinho, depois de um espaço: é a Atração Secundária que vem depois daquele ato. Um só
 * dois-pontos e duas palavras depois dele, sem traço: é o Grande final. Qualquer outra coisa fica sem leitura:
 * melhor não ler que ler errado.
 */

/**
 * Onde o jogo escreve a próxima fase, em pontos de uma tela de 1080 de altura (`halfWidth` conta a partir do meio
 * da tela). A faixa começa logo abaixo da linha dourada da moldura do relógio (que passa em 69 e, dentro da
 * faixa, grudaria em todas as letras). Medido: letras de 73 a 80, com 8 pontos de altura.
 */
const STAGE = { halfWidth: 220, top: 71, bottom: 87 };
/**
 * A tinta do texto da fase: letra bege clara sobre uma faixa escura. A força é o brilho da cor mais forte do
 * ponto acima de `dark` (medido: o traço da letra de 130 a 217, o fundo até 40); não depende da ordem das cores.
 */
const STAGE_INK = { dark: 60, span: 70 };
/** Semelhança mínima de uma mancha com o algarismo, e a folga sobre o segundo mais parecido. */
const STAGE_MIN = { digit: 0.75, lead: 0.1 };
/** As formas dos algarismos 1, 2 e 3 na letra da fase, no quadro de GLYPH (como DIGIT_SHAPES). */
const STAGE_DIGITS: readonly (readonly string[])[] = [
  ['002489720014689720025899720015789720013589720001489720001479720001379720001368720001368720001368720000258620', '001489720014689720026899720025799720013689720001489720001479720001479720001479720001379720001378720001368720', '002489720014689720025899720014789720013589720001489720001479720001479720001479720001479720001379720001379720'],
  ['248998520468998741456788862222358972000037972000037972000147862001367741013676410136874210358975531568998862', '258997310568998521567788741222368851000158851000158851000258741001477521013676210247864211468875443679988765', '258998520468998741566788862222358972000037972000037972000147862001367741013676410136874210468976531678998862'],
  ['279985200279987410257788620123589720023589720136899720146899720134578720011368720122378620145688520268887410', '279985200279987410257788620123589720013588620025788520135788520023567620001257620011368620135577410268886310', '279985200279987410257788620123589720013588620135898620136888620124578620011368620122368620145688520268887410'],
];

/** Uma mancha da linha da fase: letra, algarismo, traço ou dois-pontos. */
export interface StageRun extends InkRun {
  shape: Float32Array;
  /** Sem tinta no meio da altura: dois pontos, um em cima do outro. */
  hollow: boolean;
}

/** A força da tinta clara de um ponto, pela cor mais forte dele. */
function lightOf(v: number): number {
  return v > STAGE_INK.dark ? Math.min(1, (v - STAGE_INK.dark) / STAGE_INK.span) : 0;
}

/** A faixa onde o jogo escreve a próxima fase nesta foto. */
function stageArea(frame: Bitmap, scale: number): Rect {
  return inside(frame, {
    x: frame.width / 2 - STAGE.halfWidth * scale,
    y: STAGE.top * scale,
    width: 2 * STAGE.halfWidth * scale,
    height: (STAGE.bottom - STAGE.top) * scale,
  });
}

/**
 * A tinta clara da faixa da fase. Com `reference`, a faixa é antes levada ao tamanho que tem numa tela de 1080 de
 * altura (o tamanho em que as formas dos algarismos foram medidas). `center` é o meio da tela dentro da faixa.
 */
function stageInk(frame: Bitmap, reference: boolean): { ink: Float32Array; width: number; height: number; center: number } | undefined {
  const scale = shopScale(frame);
  if (!scale) return undefined;
  const box = stageArea(frame, scale);
  if (box.width < 2 || box.height < 2) return undefined;
  if (!reference || scale === 1) {
    const ink = new Float32Array(box.width * box.height);
    for (let y = 0; y < box.height; y++) {
      let i = ((box.y + y) * frame.width + box.x) * 4;
      for (let x = 0; x < box.width; x++, i += 4) ink[y * box.width + x] = lightOf(Math.max(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!));
    }
    return { ink, width: box.width, height: box.height, center: frame.width / 2 - box.x };
  }
  const data = new Uint8Array(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    const from = ((box.y + y) * frame.width + box.x) * 4;
    data.set(frame.data.subarray(from, from + box.width * 4), y * box.width * 4);
  }
  const width = Math.max(2, Math.round(box.width / scale));
  const height = Math.max(2, Math.round(box.height / scale));
  const rgb = resample({ width: box.width, height: box.height, data }, width, height);
  const ink = new Float32Array(width * height);
  for (let i = 0; i < ink.length; i++) ink[i] = lightOf(Math.max(rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!));
  return { ink, width, height, center: (frame.width / 2 - box.x) / scale };
}

/**
 * As manchas de tinta da linha da próxima fase, da esquerda para a direita (posições dentro da faixa), e o meio
 * da tela dentro da faixa. É a matéria-prima da leitura; fica à mostra para os testes e para medir de novo.
 * `reference`: ver `stageInk`.
 */
export function stageShapes(frame: Bitmap, reference = false): { runs: StageRun[]; center: number } {
  const band = stageInk(frame, reference);
  if (!band) return { runs: [], center: 0 };
  const { ink, width, height } = band;
  const { runs, map } = inkBlobs(ink, width, height);
  return {
    center: band.center,
    runs: runs.map((run) => {
      // Dois-pontos: as linhas do meio da mancha não têm tinta dela.
      const third = Math.max(1, Math.round((run.bottom - run.top + 1) / 3));
      let middle = 0;
      for (let y = run.top + third; y <= run.bottom - third; y++) {
        for (let x = run.left; x <= run.right; x++) if (map[y * width + x] === run.id && ink[y * width + x]! >= INK.solid) middle++;
      }
      return { ...run, shape: inkShape(ink, map, width, run, GLYPH, true), hollow: run.bottom - run.top + 1 >= 3 * third && middle === 0 };
    }),
  };
}

let stageDigits: Float32Array[][] | undefined;

/** O algarismo (1, 2 ou 3) que a forma é na letra da fase, ou 0. */
export function stageDigit(shape: Float32Array): number {
  stageDigits ??= STAGE_DIGITS.map((list) => list.map(shapeOf));
  let best = 0;
  let top = 0;
  let second = 0;
  for (let d = 0; d < stageDigits.length; d++) {
    let score = 0;
    for (const example of stageDigits[d]!) score = Math.max(score, alikeDigit(shape, example));
    if (score > top) {
      second = top;
      top = score;
      best = d + 1;
    } else if (score > second) second = score;
  }
  return top >= STAGE_MIN.digit && top - second >= STAGE_MIN.lead ? best : 0;
}

type StageMark = 'letter' | 'dash' | 'colon' | 'speck' | 1 | 2 | 3;

/** O valor do meio de uma lista. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] ?? 0;
}

/**
 * A linha de texto que passa pelo meio da faixa: as manchas do texto da fase, sem o que o cenário do jogo acende
 * em volta. `center` é o meio da tela dentro da faixa. Devolve também a primeira e a última linha das letras.
 */
export function stageLine(all: readonly StageRun[], center: number): { runs: StageRun[]; top: number; bottom: number } | undefined {
  // A altura das letras: a mais comum entre as manchas (as letras são todas maiúsculas, da mesma altura).
  const tally = new Map<number, number>();
  for (const run of all) {
    const height = run.bottom - run.top + 1;
    if (height >= 5) tally.set(height, (tally.get(height) ?? 0) + 1);
  }
  const cap = [...tally].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
  if (!cap) return undefined;
  const letters = all.filter((r) => r.bottom - r.top + 1 === cap);
  if (letters.length < 4) return undefined;
  const top = median(letters.map((r) => r.top));
  const bottom = median(letters.map((r) => r.bottom));
  // Fica o que cabe na linha: uma mancha larga demais, ou toda fora das linhas das letras, é do cenário e corta o texto.
  const fits = (r: StageRun): boolean => r.right - r.left + 1 <= 1.6 * cap && r.bottom - r.top + 1 <= 2 * cap && r.top <= bottom && r.bottom >= top - 0.4 * cap;
  let group: StageRun[] = [];
  let best: StageRun[] = [];
  const close = (): void => {
    if (group.length > 0 && group[0]!.left <= center && group[group.length - 1]!.right >= center) best = group;
    group = [];
  };
  for (const run of all) {
    if (!fits(run)) {
      close();
      continue;
    }
    if (group.length > 0 && run.left - group[group.length - 1]!.right - 1 > 2.5 * cap) close();
    group.push(run);
  }
  close();
  return best.length > 0 ? { runs: best, top, bottom } : undefined;
}

/**
 * A fase que as manchas da linha descrevem (ver `ShopSight.stage`), ou 0. `center` é o meio da tela dentro da
 * faixa: o jogo centra o texto, e uma linha fora do meio é outra coisa.
 */
export function stageOf(all: readonly StageRun[], center: number): number {
  const line = stageLine(all, center);
  if (!line) return 0;
  const { runs, top, bottom } = line;
  if (runs.length < 5 || runs.length > 60) return 0;
  const heights = runs.map((r) => r.bottom - r.top + 1);
  const cap = bottom - top + 1;
  if (Math.abs((runs[0]!.left + runs[runs.length - 1]!.right) / 2 - center) > 1.5 * cap) return 0;
  const marks = runs.map((run, i): StageMark => {
    const height = heights[i]!;
    const width = run.right - run.left + 1;
    if (height <= 0.45 * cap) {
      // Traço: baixo, no meio da altura das letras. O resto (vírgula, ponto, acento solto) não conta.
      const flat = width >= 0.25 * cap && width <= 1.6 * cap && width >= height;
      return flat && run.top >= top + 0.2 * cap && run.bottom <= bottom - 0.2 * cap ? 'dash' : 'speck';
    }
    if (run.hollow && width <= 0.45 * cap && run.bottom >= bottom - 0.2 * cap) return 'colon';
    if (Math.abs(run.top - top) > 0.2 * cap || Math.abs(run.bottom - bottom) > 0.2 * cap) return 'letter';
    const digit = stageDigit(run.shape);
    return digit ? (digit as 1 | 2 | 3) : 'letter';
  });
  const body = runs.map((run, i) => ({ run, mark: marks[i]! })).filter((r) => r.mark !== 'speck');
  const n = body.length;
  if (n < 5) return 0;
  const isDigit = (m: StageMark | undefined): m is 1 | 2 | 3 => typeof m === 'number';
  const gap = (i: number): number => body[i]!.run.left - body[i - 1]!.run.right - 1;
  // "FASE 1-3": algarismo, traço, algarismo no fim da linha.
  const last = body[n - 1]!.mark;
  const mid = body[n - 2]!.mark;
  const first = body[n - 3]!.mark;
  if (isDigit(last) && mid === 'dash' && isDigit(first)) return first * 10 + last;
  const colons = body.flatMap((r, i) => (r.mark === 'colon' ? [i] : []));
  if (body.some((r) => r.mark === 'dash')) return 0;
  // "FASE 1: FINAL": o segundo dois-pontos da linha vem logo depois de um algarismo, e o texto continua.
  if (colons.length === 2) {
    const at = colons[1]!;
    const before = body[at - 1]?.mark;
    return isDigit(before) && before <= 2 && n - at - 1 >= 3 ? before * 10 + 4 : 0;
  }
  if (colons.length !== 1) return 0;
  // O espaço entre palavras: bem mais largo que o vão entre duas letras vizinhas.
  const gaps = body.slice(1).map((_, i) => gap(i + 1));
  const space = Math.max(0.55 * cap, 1.7 * median(gaps));
  const words: number[] = [];
  let count = 0;
  for (let i = colons[0]! + 1; i < n; i++) {
    if (count > 0 && gap(i) >= space) {
      words.push(count);
      count = 0;
    }
    count++;
  }
  if (count > 0) words.push(count);
  // "ATRAÇÃO SECUNDÁRIA 1": termina num algarismo sozinho, depois de um espaço.
  if (isDigit(last) && words.length >= 2 && words[words.length - 1] === 1) return last <= 2 ? (last + 1) * 10 : 0;
  // "GRANDE FINAL": duas palavras depois do dois-pontos.
  return words.length === 2 && words.every((w) => w >= 3) ? 40 : 0;
}

/**
 * A próxima fase escrita no alto da foto (ver `ShopSight.stage`), ou 0 se não há leitura segura. Com `ignore`
 * (a janela do próprio app) por cima da linha, não lê. Fora de uma tela de 1080 de altura, se a leitura no tamanho
 * da foto não fecha, tenta com a faixa levada ao tamanho de 1080.
 */
export function readStage(frame: Bitmap, ignore?: Rect): number {
  const scale = shopScale(frame);
  if (!scale) return 0;
  const box = stageArea(frame, scale);
  if (ignore && ignore.x < box.x + box.width && ignore.x + ignore.width > box.x && ignore.y < box.y + box.height && ignore.y + ignore.height > box.y) return 0;
  const seen = stageShapes(frame);
  const stage = stageOf(seen.runs, seen.center);
  if (stage || scale === 1) return stage;
  const again = stageShapes(frame, true);
  return stageOf(again.runs, again.center);
}

/**
 * A parte `rect` da foto pega o lugar onde a loja desenha os itens? Com o painel por cima da loja, os itens
 * debaixo dele ficam de fora da busca, e quem usa o resultado precisa saber que pode faltar item.
 */
export function coversShop(frame: Pick<Bitmap, 'width' | 'height'>, rect: Rect): boolean {
  const scale = shopScale(frame);
  if (!scale) return false;
  const middle = frame.width / 2;
  const left = middle + ITEMS.left * scale;
  const right = middle + ITEMS.right * scale;
  const top = ITEMS.top * scale;
  const bottom = ITEMS.bottom * scale;
  return rect.x < right && rect.x + rect.width > left && rect.y < bottom && rect.y + rect.height > top;
}

/**
 * A loja na foto, ou `undefined` se a foto não mostra a loja: sem nenhum item oferecido reconhecido (o ícone
 * grande do alto de uma coluna), não é a loja, ou ela está encoberta.
 */
export async function seeShop(frame: Bitmap, icons: readonly IconBitmap[], options: SeeOptions = {}): Promise<ShopSight | undefined> {
  const scale = shopScale(frame);
  if (!scale) return undefined;
  const found = await findIcons(frame, icons, options);
  const sight = readShop(readPrices(frame, found, scale, options.abilities), scale, frame.width);
  if (sight.offers.length === 0) return undefined;
  const shelf = readShelf(frame, scale, redByte(frame, found, scale), options.abilities, options.ignore);
  const stage = readStage(frame, options.ignore);
  return { ...sight, ...shelf, ...(stage ? { stage } : {}) };
}
