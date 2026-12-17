// Leitor de recursos compilados do Source 2 (arquivos *_c) com KeyValues3 binário, versão 5, sem
// compressão ou com LZ4. Só decodifica bytes já lidos; não abre nem grava arquivo. Sem dependências.
//
// Usado para a árvore da Troca Estranha (scripts/events/dark_carnival/blessings.vdata_c).
// Falha com mensagem clara se um patch trocar o formato, em vez de devolver dados pela metade.

/** Descompacta um bloco LZ4 (sem moldura) de tamanho conhecido. */
function lz4(src, size) {
  const out = Buffer.alloc(size);
  let i = 0;
  let o = 0;
  while (i < src.length) {
    const t = src[i++];
    let l = t >> 4;
    if (l === 15) {
      let x;
      do { x = src[i++]; l += x; } while (x === 255);
    }
    src.copy(out, o, i, i + l);
    i += l;
    o += l;
    if (i >= src.length) break;
    const off = src[i] | (src[i + 1] << 8);
    i += 2;
    let m = t & 15;
    if (m === 15) {
      let x;
      do { x = src[i++]; m += x; } while (x === 255);
    }
    m += 4;
    for (let k = 0; k < m; k++, o++) out[o] = out[o - off];
  }
  if (o !== size) throw new Error(`LZ4: ${o} bytes, esperava ${size}`);
  return out;
}

function resourceBlock(buf, block) {
  const blockTable = 8 + buf.readUInt32LE(8);
  const blockCount = buf.readUInt32LE(12);
  for (let i = 0; i < blockCount; i++) {
    const o = blockTable + i * 12;
    if (buf.toString('latin1', o, o + 4) === block) {
      const start = o + 4 + buf.readUInt32LE(o + 4);
      return buf.subarray(start, start + buf.readUInt32LE(o + 8));
    }
  }
  throw new Error(`recurso sem bloco ${block}`);
}

/** Devolve o objeto do bloco DATA de um recurso compilado do Source 2. */
export function decodeResourceKV3(buf) {
  return decodeKV3v5(resourceBlock(buf, 'DATA'));
}

/**
 * Só os textos de um bloco KV3 (sem montar o objeto). Serve para o bloco RED2 das texturas, onde o
 * compilador registra como a imagem foi gravada (por exemplo, em YCoCg).
 */
export function resourceStrings(buf, block) {
  return decodeKV3v5(resourceBlock(buf, block), { stringsOnly: true });
}

function decodeKV3v5(D, { stringsOnly = false } = {}) {
  const magic = D.readUInt32LE(0);
  if (magic !== 0x4b563305) throw new Error(`KV3 0x${magic.toString(16)}: só a versão 5 binária é conhecida`);
  let o = 20; // magic + GUID do formato
  const u32 = () => { const x = D.readUInt32LE(o); o += 4; return x; };
  const u16 = () => { const x = D.readUInt16LE(o); o += 2; return x; };
  const h = {
    compression: u32(), dictionaryId: u16(), frameSize: u16(),
    bytes0: u32(), ints0: u32(), doubles0: u32(), typesSize: u32(), objects: u16(), arrays: u16(),
    uncompressedTotal: u32(), compressedTotal: u32(), blobCount: u32(), blobBytes: u32(), shorts0: u32(), blockSizesBytes: u32(),
    buf0Size: u32(), buf0Comp: u32(), buf1Size: u32(), buf1Comp: u32(),
    bytes1: u32(), shorts1: u32(), ints1: u32(), doubles1: u32(), unknown1: u32(), objects1: u32(), unknown2: u32(), unknown3: u32(),
  };
  if (h.blobCount || h.blobBytes) throw new Error('KV3 com blobs binários não é suportado');
  const unpack = (comp, size) => {
    if (h.compression === 0) return comp.subarray(0, size);
    if (h.compression !== 1) throw new Error(`KV3 com compressão ${h.compression} não é suportado (só nenhuma e LZ4)`);
    if (size > h.frameSize) throw new Error('KV3 maior que um quadro LZ4 não é suportado');
    return lz4(comp, size);
  };
  const b0 = unpack(D.subarray(o, o + h.buf0Comp), h.buf0Size);
  const b1 = unpack(D.subarray(o + h.buf0Comp, o + h.buf0Comp + h.buf1Comp), h.buf1Size);
  const al = (x, n) => Math.ceil(x / n) * n;
  // buffer 0: textos | shorts | ints (o primeiro é a quantidade de textos) | doubles
  const sh0 = al(h.bytes0, 2);
  const i0 = al(sh0 + h.shorts0 * 2, 4);
  const d0 = al(i0 + h.ints0 * 4, 8);
  const strCount = b0.readInt32LE(i0);
  const strings = b0.subarray(0, h.bytes0).toString('utf8').split('\0').slice(0, strCount);
  if (stringsOnly) return strings;
  // buffer 1: membros por objeto | bytes | shorts | ints | doubles | tipos | 0xFFEEDD00
  const by1 = h.objects1 * 4;
  const sh1 = al(by1 + h.bytes1, 2);
  const i1 = al(sh1 + h.shorts1 * 2, 4);
  const d1 = al(i1 + h.ints1 * 4, 8);
  const t1 = d1 + h.doubles1 * 8;
  const tEnd = h.buf1Size - 4;
  if (b1.readUInt32LE(tEnd) !== 0xffeedd00) throw new Error('KV3 sem a marca de fim');
  let oc = 0, bi = 0, si = 0, ii = 0, di = 0, ti = t1, ai = 1, as = 0, ad = 0;
  const S = (k) => (k < 0 ? '' : strings[k]);
  const type = () => { let x = b1[ti++]; if (x & 0x80) { ti++; x &= 0x7f; } return x; };
  const I = () => b1.readInt32LE(i1 + 4 * ii++);
  const B = () => b1[by1 + bi++];
  const f32 = (x) => { const t = Buffer.alloc(4); t.writeInt32LE(x); return t.readFloatLE(0); };
  const aux = (st) => {
    switch (st) {
      case 5: return b0.readDoubleLE(d0 + 8 * ad++);
      case 11: return b0.readInt32LE(i0 + 4 * ai++);
      case 12: return b0.readUInt32LE(i0 + 4 * ai++);
      case 19: return f32(b0.readInt32LE(i0 + 4 * ai++));
      case 20: return b0.readInt16LE(sh0 + 2 * as++);
      case 21: return b0.readUInt16LE(sh0 + 2 * as++);
      default: throw new Error(`KV3: lista auxiliar do tipo ${st} não é suportada`);
    }
  };
  function value(t) {
    switch (t) {
      case 1: return null;
      case 2: return B() !== 0;
      case 3: return Number(b1.readBigInt64LE(d1 + 8 * di++));
      case 4: return Number(b1.readBigUInt64LE(d1 + 8 * di++));
      case 5: return b1.readDoubleLE(d1 + 8 * di++);
      case 6: return S(I());
      case 8: { const n = I(), a = []; for (let k = 0; k < n; k++) a.push(value(type())); return a; }
      case 9: {
        const n = b1.readUInt32LE(4 * oc++), obj = {};
        for (let k = 0; k < n; k++) { const key = S(I()); obj[key] = value(type()); }
        return obj;
      }
      case 10: { const n = I(), st = type(), a = []; for (let k = 0; k < n; k++) a.push(value(st)); return a; }
      case 11: return I();
      case 12: return b1.readUInt32LE(i1 + 4 * ii++);
      case 13: return true;
      case 14: return false;
      case 15: return 0;
      case 16: return 1;
      case 17: return 0;
      case 18: return 1;
      case 19: return f32(I());
      case 20: return b1.readInt16LE(sh1 + 2 * si++);
      case 21: return b1.readUInt16LE(sh1 + 2 * si++);
      case 24: { const n = B(), st = type(), a = []; for (let k = 0; k < n; k++) a.push(value(st)); return a; }
      case 25: { const n = B(), st = type(), a = []; for (let k = 0; k < n; k++) a.push(aux(st)); return a; }
      default: throw new Error(`KV3: tipo ${t} não é suportado`);
    }
  }
  const root = value(type());
  const used = {
    objects: oc === h.objects1, bytes: bi === h.bytes1, shorts: si === h.shorts1, ints: ii === h.ints1, doubles: di === h.doubles1,
    types: ti === tEnd, auxInts: ai === h.ints0, auxShorts: as === h.shorts0, auxDoubles: ad === h.doubles0,
  };
  if (Object.values(used).some((x) => !x)) throw new Error(`KV3 lido pela metade: ${JSON.stringify(used)}`);
  return root;
}
