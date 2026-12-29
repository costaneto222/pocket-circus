/**
 * Reconhece a loja do mercador numa foto da tela, comparando com os desenhos dos itens (os mesmos ícones que o
 * app mostra ao lado dos nomes). Conta pura: recebe os pontos da imagem e devolve só nomes de itens. Não conhece
 * tela, janela, arquivo nem Electron; quem tira a foto é src/main/shop-eye.ts, e a imagem morre lá.
 *
 * Como a loja é desenhada (medido em capturas reais de 1920x1080 e 1600x900; a interface do Dota cresce com a
 * altura da tela e fica centrada):
 * - cada item oferecido tem o ícone grande no alto da coluna (0,875 do ícone de 88x64) e, embaixo, as peças em
 *   ícones menores (0,70), todas alinhadas à esquerda da coluna;
 * - a oferta por tempo limitado é um ícone do tamanho das peças, numa coluna à direita, sem item em cima.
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

/** Um ícone achado na foto. */
export interface SeenIcon {
  name: string;
  /** `offer`: ícone grande do alto de uma coluna; `piece`: ícone pequeno (peça ou oferta avulsa). */
  kind: 'offer' | 'piece';
  /** Semelhança com o desenho, de 0 a 1. */
  score: number;
  /** Canto de cima à esquerda do ícone na foto. */
  x: number;
  y: number;
}

/** O que a loja mostra, só com nomes (em inglês). É isto que sai do processo principal para a tela. */
export interface ShopSight {
  /** Itens oferecidos, da esquerda para a direita, com as peças vistas embaixo de cada um. */
  offers: { name: string; pieces: string[] }[];
  /** Itens avulsos: a oferta por tempo limitado. */
  deals: string[];
  /** Peças vistas numa coluna cujo item de cima o app não reconheceu. */
  loose: string[];
}

export interface SeeOptions {
  /** Parte da foto a ignorar (a janela do próprio app, que mostra os mesmos ícones). */
  ignore?: Rect;
  /** Chamado de tempos em tempos numa busca longa, para quem chama não travar. */
  breathe?: () => Promise<void>;
}

/** Altura de tela em que as medidas abaixo foram tiradas. */
const REF_HEIGHT = 1080;
/** Menor e maior tela aceita (fora disso os ícones ficam pequenos ou grandes demais para as medidas valerem). */
export const SCREEN_HEIGHT = { min: 700, max: 2200 };
const ICON = { width: 88, height: 64 };
/** Tamanho do ícone na loja, em relação ao arquivo. */
const SIZE = { offer: 0.875, piece: 0.7 };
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
/** Do canto do ícone grande ao canto das peças da mesma coluna, para a esquerda. */
const PIECE_SHIFT = 84;
const PIECE_SHIFT_SLACK = 16;
/**
 * Semelhança mínima: no resumo de 2x2 (`tiny`), no de 6x4 no próprio ponto (`gate`) e no melhor vizinho
 * (`coarse`), e na comparação ponto a ponto (`fine`). Nas capturas medidas, o ícone certo fica de 0,91 para cima
 * na comparação ponto a ponto (0,84 com um balão do jogo cobrindo um pedaço) e o engano mais alto em 0,79 (o
 * mesmo desenho no outro tamanho; numa cena de luta, 0,77). Os resumos são frouxos de propósito, para nenhum
 * ícone certo ficar pelo caminho.
 */
const MIN = { tiny: 0.6, gate: 0.5, coarse: 0.75, fine: 0.82 };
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
  kind: 'offer' | 'piece';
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
function buildLayer(kind: 'offer' | 'piece', icons: readonly IconBitmap[], scale: number): Layer {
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
async function scan(frame: Bitmap, layer: Layer, area: Rect, scale: number, options: SeeOptions): Promise<SeenIcon[]> {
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
        if (quick >= MIN.tiny) likely.push(i);
      }
      if (likely.length === 0) continue;
      // Algum desenho pode estar por aqui: confere o resumo de 6x4 neste ponto e, para os desenhos que passam,
      // nos vizinhos do passo fino (o ponto certo pode estar meio passo para o lado).
      if (!grid(x, y)) continue;
      let kept = 0;
      for (const i of likely) {
        const score = match(i);
        if (score < MIN.gate) continue;
        likely[kept++] = i;
        if (score >= MIN.coarse) found.push({ x: area.x + x, y: area.y + y, icon: i, score });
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
            if (score >= MIN.coarse) found.push({ x: area.x + xx, y: area.y + yy, icon: i, score });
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
      if (top.score < MIN.fine - 0.08) continue;
      const score = fineScore(frame, layer, icon, top.x, top.y, 1);
      if (score >= MIN.fine && (!best || score > best.score)) {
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
let ready: { icons: readonly IconBitmap[]; scale: number; offer: Layer; piece: Layer } | undefined;

/** Todos os ícones de item achados na região da loja. */
export async function findIcons(frame: Bitmap, icons: readonly IconBitmap[], options: SeeOptions = {}): Promise<SeenIcon[]> {
  const scale = shopScale(frame);
  if (!scale) return [];
  if (ready?.icons !== icons || ready.scale !== scale) {
    ready = { icons, scale, offer: buildLayer('offer', icons, scale), piece: buildLayer('piece', icons, scale) };
  }
  const offers = await scan(frame, ready.offer, shopArea(frame, scale, OFFER_BAND.top, OFFER_BAND.bottom), scale, options);
  const pieces = await scan(frame, ready.piece, shopArea(frame, scale, PIECES_TOP, REGION.bottom), scale, options);
  return [...offers, ...pieces];
}

/**
 * Monta o que a loja mostra a partir dos ícones achados: ícone grande é item oferecido; ícone pequeno embaixo
 * dele, alinhado à esquerda da coluna, é peça; ícone pequeno sozinho é oferta avulsa; dois ou mais pequenos
 * empilhados sem ícone grande em cima são peças de um item que o app não reconheceu.
 */
export function readShop(seen: readonly SeenIcon[], scale: number): ShopSight {
  const heads = seen.filter((s) => s.kind === 'offer').sort((a, b) => a.x - b.x);
  const offers = heads.map((h) => ({ name: h.name, pieces: [] as string[] }));
  const orphans: SeenIcon[] = [];
  const slack = PIECE_SHIFT_SLACK * scale;
  for (const piece of seen.filter((s) => s.kind === 'piece').sort((a, b) => a.y - b.y)) {
    const at = heads.findIndex((h) => piece.y > h.y && Math.abs(h.x - PIECE_SHIFT * scale - piece.x) <= slack);
    if (at >= 0) offers[at]!.pieces.push(piece.name);
    else orphans.push(piece);
  }
  const deals: string[] = [];
  const loose: string[] = [];
  for (const piece of orphans) {
    const stacked = orphans.some((o) => o !== piece && Math.abs(o.x - piece.x) <= slack);
    (stacked ? loose : deals).push(piece.name);
  }
  return { offers, deals, loose };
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
  const sight = readShop(await findIcons(frame, icons, options), scale);
  return sight.offers.length > 0 ? sight : undefined;
}
