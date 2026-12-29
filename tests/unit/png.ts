/** Leitor de PNG só para os testes (o app não lê PNG por conta própria: usa a imagem pronta do Electron). */
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import type { Bitmap } from '../../src/shared/shop-vision';

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** PNG de 8 bits por cor, RGB ou RGBA, sem entrelaçamento (o que o projeto grava). Devolve 4 bytes por ponto. */
export function decodePng(buf: Buffer): Bitmap {
  if (buf.toString('latin1', 1, 4) !== 'PNG') throw new Error('não é PNG');
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Buffer[] = [];
  for (let at = 8; at < buf.length; ) {
    const size = buf.readUInt32BE(at);
    const type = buf.toString('latin1', at + 4, at + 8);
    const body = buf.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const color = body[9];
      if (body[8] !== 8 || (color !== 2 && color !== 6) || body[12] !== 0) throw new Error('formato de PNG que o teste não lê');
      channels = color === 2 ? 3 : 4;
    } else if (type === 'IDAT') parts.push(body);
    at += 12 + size;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const data = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const row = new Uint8Array(stride);
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= channels ? row[x - channels]! : 0;
      const b = prev[x]!;
      const c = x >= channels ? prev[x - channels]! : 0;
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      row[x] = (v + pred) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      data[o] = row[x * channels]!;
      data[o + 1] = row[x * channels + 1]!;
      data[o + 2] = row[x * channels + 2]!;
      data[o + 3] = channels === 4 ? row[x * channels + 3]! : 255;
    }
    prev = row;
  }
  return { width, height, data };
}

export function readPng(file: string): Bitmap {
  return decodePng(readFileSync(file));
}
