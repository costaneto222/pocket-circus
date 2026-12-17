// Imagens do jogo: lê uma textura compilada do Source 2 (.vtex_c) e grava PNG. Sem dependências.
//
//   decodeVtex(buf)            -> { width, height, rgba }   (rgba: Buffer, 4 bytes por ponto)
//   encodePng(w, h, rgba)      -> Buffer com o PNG
//   halve(w, h, rgba)          -> { width, height, rgba } na metade do tamanho (média de 2x2)
//
// Formatos que os ícones da loja e das lembranças usam: DXT1, DXT5, RGBA8888, BGRA8888 e PNG
// embutido. Outro formato dá erro com o número dele, para o check apontar.
// Este arquivo fica fora de src/: o app nunca conhece a pasta do jogo nem lê textura.

import zlib from 'node:zlib';
import { resourceStrings } from './kv3.mjs';

const FORMATS = { 1: 'DXT1', 2: 'DXT5', 4: 'RGBA8888', 16: 'PNG_RGBA8888', 28: 'BGRA8888' };
const EXTRA_COMPRESSED_MIPS = 4;

/** Blocos do recurso (RED2, DATA...): tipo -> { offset, size }, offsets absolutos. */
function blocks(buf) {
  if (buf.length < 16) throw new Error('textura curta demais');
  const blockOffset = buf.readUInt32LE(8);
  const count = buf.readUInt32LE(12);
  const out = new Map();
  let p = 8 + blockOffset;
  for (let i = 0; i < count; i++, p += 12) {
    const type = buf.toString('ascii', p, p + 4);
    out.set(type, { offset: p + 4 + buf.readUInt32LE(p + 4), size: buf.readUInt32LE(p + 8) });
  }
  return out;
}

function levelSize(format, w, h) {
  if (format === 1) return Math.ceil(w / 4) * Math.ceil(h / 4) * 8;
  if (format === 2) return Math.ceil(w / 4) * Math.ceil(h / 4) * 16;
  return w * h * 4;
}

/** Cor 5-6-5 para [r, g, b] de 8 bits. */
function rgb565(c) {
  const r = (c >> 11) & 31;
  const g = (c >> 5) & 63;
  const b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

function colorBlock(src, at, fourAlways, out) {
  const c0 = src.readUInt16LE(at);
  const c1 = src.readUInt16LE(at + 2);
  const a = rgb565(c0);
  const b = rgb565(c1);
  const pal = [[...a, 255], [...b, 255]];
  if (fourAlways || c0 > c1) {
    pal.push([0, 1, 2].map((k) => Math.round((2 * a[k] + b[k]) / 3)).concat(255));
    pal.push([0, 1, 2].map((k) => Math.round((a[k] + 2 * b[k]) / 3)).concat(255));
  } else {
    pal.push([0, 1, 2].map((k) => Math.round((a[k] + b[k]) / 2)).concat(255));
    pal.push([0, 0, 0, 0]);
  }
  const bits = src.readUInt32LE(at + 4);
  for (let i = 0; i < 16; i++) out[i] = pal[(bits >>> (2 * i)) & 3];
}

function alphaBlock(src, at, out) {
  const a0 = src[at];
  const a1 = src[at + 1];
  const pal = [a0, a1];
  if (a0 > a1) for (let k = 1; k <= 6; k++) pal.push(Math.round(((7 - k) * a0 + k * a1) / 7));
  else {
    for (let k = 1; k <= 4; k++) pal.push(Math.round(((5 - k) * a0 + k * a1) / 5));
    pal.push(0, 255);
  }
  // 16 índices de 3 bits em 6 bytes (little endian)
  let bits = 0n;
  for (let k = 5; k >= 0; k--) bits = (bits << 8n) | BigInt(src[at + 2 + k]);
  for (let i = 0; i < 16; i++) out[i] = pal[Number((bits >> BigInt(3 * i)) & 7n)];
}

function decodeBlocks(src, w, h, dxt5) {
  const rgba = Buffer.alloc(w * h * 4);
  const bw = Math.ceil(w / 4);
  const bh = Math.ceil(h / 4);
  const size = dxt5 ? 16 : 8;
  const colors = new Array(16);
  const alphas = new Array(16).fill(255);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const at = (by * bw + bx) * size;
      if (dxt5) {
        alphaBlock(src, at, alphas);
        colorBlock(src, at + 8, true, colors);
      } else colorBlock(src, at, false, colors);
      for (let i = 0; i < 16; i++) {
        const x = bx * 4 + (i & 3);
        const y = by * 4 + (i >> 2);
        if (x >= w || y >= h) continue;
        const o = (y * w + x) * 4;
        const c = colors[i];
        rgba[o] = c[0];
        rgba[o + 1] = c[1];
        rgba[o + 2] = c[2];
        rgba[o + 3] = dxt5 ? alphas[i] : c[3];
      }
    }
  }
  return rgba;
}

/**
 * DXT5 compilado em YCoCg (a maior parte dos ícones da loja): o compilador registra isso nas
 * dependências especiais do bloco RED2. Os canais guardam Co, Cg, escala e o brilho no alfa.
 */
function compiledAsYCoCg(buf) {
  return resourceStrings(buf, 'RED2').some((s) => /YCoCg Conversion/i.test(s));
}

function fromYCoCg(rgba) {
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let o = 0; o < rgba.length; o += 4) {
    const s = (rgba[o + 2] >> 3) + 1;
    const co = (rgba[o] - 128) / s;
    const cg = (rgba[o + 1] - 128) / s;
    const y = rgba[o + 3];
    rgba[o] = clamp(y + co - cg);
    rgba[o + 1] = clamp(y + cg);
    rgba[o + 2] = clamp(y - co - cg);
    rgba[o + 3] = 255;
  }
  return rgba;
}

/** Lê uma textura .vtex_c e devolve os pontos do maior nível. */
export function decodeVtex(buf) {
  const data = blocks(buf).get('DATA');
  if (!data) throw new Error('textura sem bloco DATA');
  const d = data.offset;
  const width = buf.readUInt16LE(d + 20);
  const height = buf.readUInt16LE(d + 22);
  const depth = buf.readUInt16LE(d + 24);
  const format = buf[d + 26];
  const mips = Math.max(1, buf[d + 27]);
  const extraAt = d + 32 + buf.readUInt32LE(d + 32);
  const extraCount = buf.readUInt32LE(d + 36);
  for (let k = 0; k < extraCount; k++) {
    if (buf.readUInt32LE(extraAt + k * 12) === EXTRA_COMPRESSED_MIPS) throw new Error('textura com níveis comprimidos (não suportado)');
  }
  if (!FORMATS[format]) throw new Error(`formato de textura ${format} não suportado`);
  if (depth > 1) throw new Error('textura 3D não suportada');
  // Os pontos vêm depois dos blocos, do menor nível para o maior.
  const start = data.offset + data.size;
  if (format === 16) {
    const png = buf.subarray(start);
    return decodePng(png);
  }
  let at = start;
  for (let level = mips - 1; level > 0; level--) {
    at += levelSize(format, Math.max(1, width >> level), Math.max(1, height >> level));
  }
  const size = levelSize(format, width, height);
  if (at + size > buf.length) throw new Error('textura cortada');
  const src = buf.subarray(at, at + size);
  if (format === 2 && compiledAsYCoCg(buf)) return { width, height, rgba: fromYCoCg(decodeBlocks(src, width, height, true)) };
  if (format === 1 || format === 2) return { width, height, rgba: decodeBlocks(src, width, height, format === 2) };
  const rgba = Buffer.from(src);
  if (format === 28) for (let o = 0; o < rgba.length; o += 4) [rgba[o], rgba[o + 2]] = [rgba[o + 2], rgba[o]];
  return { width, height, rgba };
}

/** Metade do tamanho, pela média de cada quadrado 2x2 (pesada pelo alfa). */
export function halve(width, height, rgba) {
  const w = Math.max(1, width >> 1);
  const h = Math.max(1, height >> 1);
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const sx = Math.min(width - 1, 2 * x + dx);
        const sy = Math.min(height - 1, 2 * y + dy);
        const o = (sy * width + sx) * 4;
        const al = rgba[o + 3];
        r += rgba[o] * al;
        g += rgba[o + 1] * al;
        b += rgba[o + 2] * al;
        a += al;
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(a / 4);
    }
  }
  return { width: w, height: h, rgba: out };
}

// ---------------------------------------------------------------------------------------------
// PNG
// ---------------------------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** PNG de 8 bits; sem transparência nenhuma, sai em RGB (arquivo menor). Mesmos pontos, mesmo arquivo. */
export function encodePng(width, height, rgba) {
  let opaque = true;
  for (let o = 3; o < rgba.length; o += 4) if (rgba[o] !== 255) { opaque = false; break; }
  const bpp = opaque ? 3 : 4;
  const stride = width * bpp;
  const pix = Buffer.alloc(height * stride);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    pix[j++] = rgba[i];
    pix[j++] = rgba[i + 1];
    pix[j++] = rgba[i + 2];
    if (!opaque) pix[j++] = rgba[i + 3];
  }
  // Filtro por linha: o que der a menor soma (heurística comum dos codificadores de PNG).
  const raw = Buffer.alloc(height * (stride + 1));
  const cand = Array.from({ length: 5 }, () => Buffer.alloc(stride));
  for (let y = 0; y < height; y++) {
    const row = pix.subarray(y * stride, (y + 1) * stride);
    const up = y > 0 ? pix.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    let best = 0;
    let bestSum = Infinity;
    for (let f = 0; f < 5; f++) {
      const out = cand[f];
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? row[x - bpp] : 0;
        const b = up[x];
        const c = x >= bpp ? up[x - bpp] : 0;
        const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
        const v = (row[x] - pred) & 0xff;
        out[x] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) {
        bestSum = sum;
        best = f;
      }
    }
    raw[y * (stride + 1)] = best;
    cand[best].copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = opaque ? 2 : 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** PNG de 8 bits sem entrelaçamento (cinza, RGB, paleta, com ou sem alfa) para RGBA. */
export function decodePng(buf) {
  const sig = buf.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (sig < 0) throw new Error('PNG não encontrado na textura');
  let p = sig + 8;
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let palette = null;
  let trns = null;
  const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString('ascii', p + 4, p + 8);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      depth = body[8];
      type = body[9];
      interlace = body[12];
    } else if (kind === 'PLTE') palette = body;
    else if (kind === 'tRNS') trns = body;
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`PNG de ${depth} bits ou entrelaçado (não suportado)`);
  const bpp = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!bpp) throw new Error(`PNG tipo ${type} não suportado`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const pix = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? pix[y * stride + x - bpp] : 0;
      const b = y > 0 ? pix[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? pix[(y - 1) * stride + x - bpp] : 0;
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
      pix[y * stride + x] = (src[x] + pred) & 0xff;
    }
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * bpp;
    const o = i * 4;
    if (type === 6) pix.copy(rgba, o, s, s + 4);
    else if (type === 2) {
      pix.copy(rgba, o, s, s + 3);
      rgba[o + 3] = 255;
    } else if (type === 3) {
      const k = pix[s];
      palette.copy(rgba, o, k * 3, k * 3 + 3);
      rgba[o + 3] = trns && k < trns.length ? trns[k] : 255;
    } else {
      rgba[o] = rgba[o + 1] = rgba[o + 2] = pix[s];
      rgba[o + 3] = type === 4 ? pix[s + 1] : 255;
    }
  }
  return { width, height, rgba };
}
