// Confere os endereços de doação antes de a página ir ao ar: um erro de digitação manda o dinheiro
// para o lugar errado e não tem volta.
//   - Bitcoin: soma de verificação bech32/bech32m (endereços bc1...).
//   - Ethereum / BNB Smart Chain: soma de verificação EIP-55 (maiúsculas e minúsculas do endereço 0x...).
//   - Pix: CRC16 do código "copia e cola" (BR Code) e a chave dentro dele.

// --- Bitcoin (BIP-173 / BIP-350)
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function bech32Polymod(values) {
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= G[i];
  }
  return chk;
}

/** @returns {string | undefined} o problema, ou undefined se o endereço é válido. */
export function checkBitcoin(address) {
  if (typeof address !== 'string' || address !== address.trim()) return 'tem espaço ou não é texto';
  const a = address.toLowerCase();
  if (address !== a && address !== address.toUpperCase()) return 'mistura maiúsculas e minúsculas';
  if (!a.startsWith('bc1')) return 'não começa com bc1 (só endereços bech32 são aceitos aqui)';
  const data = [...a.slice(3)].map((c) => BECH32.indexOf(c));
  if (data.includes(-1)) return 'tem caractere que não existe em endereço bc1';
  const hrp = 'bc';
  const values = [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31), ...data];
  const pm = bech32Polymod(values);
  const version = data[0];
  if (version === 0 && pm !== 1) return 'soma de verificação errada (bech32)';
  if (version > 0 && pm !== 0x2bc830a3) return 'soma de verificação errada (bech32m)';
  if (a.length < 14 || a.length > 74) return 'tamanho impossível';
  return undefined;
}

// --- Ethereum (Keccak-256, variante do Ethereum com preenchimento 0x01)
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n, 0x000000000000808bn,
  0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an, 0x0000000000000088n,
  0x0000000080008009n, 0x000000008000000an, 0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const MASK = (1n << 64n) - 1n;
const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK);

function keccakF(s) {
  for (let r = 0; r < 24; r++) {
    const C = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
    for (let x = 0; x < 5; x++) {
      const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) s[x + y] ^= D;
    }
    const B = new Array(25);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        s[x + 5 * y] = B[x + 5 * y] ^ (~B[((x + 1) % 5) + 5 * y] & MASK & B[((x + 2) % 5) + 5 * y]);
      }
    }
    s[0] ^= RC[r];
  }
}

export function keccak256Hex(text) {
  const rate = 136;
  const msg = [...new TextEncoder().encode(text), 0x01];
  while (msg.length % rate) msg.push(0);
  msg[msg.length - 1] |= 0x80;
  const s = new Array(25).fill(0n);
  for (let o = 0; o < msg.length; o += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let w = 0n;
      for (let b = 7; b >= 0; b--) w = (w << 8n) | BigInt(msg[o + i * 8 + b]);
      s[i] ^= w;
    }
    keccakF(s);
  }
  let out = '';
  for (let i = 0; i < 4; i++) {
    for (let b = 0; b < 8; b++) out += Number((s[i] >> BigInt(8 * b)) & 0xffn).toString(16).padStart(2, '0');
  }
  return out;
}

export function toChecksumAddress(address) {
  const lower = address.slice(2).toLowerCase();
  const hash = keccak256Hex(lower);
  return '0x' + [...lower].map((c, i) => (parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
}

export function checkEvm(address) {
  if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) return 'não tem o formato 0x + 40 caracteres';
  if (address === address.toLowerCase() || address.slice(2) === address.slice(2).toUpperCase()) {
    return 'sem soma de verificação: use o endereço como a carteira mostra (com maiúsculas e minúsculas)';
  }
  if (toChecksumAddress(address) !== address) return 'soma de verificação EIP-55 errada (erro de digitação?)';
  return undefined;
}

// --- Pix (BR Code, padrão EMV do Banco Central)
export function parseEmv(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const tag = text.slice(i, i + 2);
    const len = Number(text.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len)) throw new Error('BR Code malformado');
    out.push([tag, text.slice(i + 4, i + 4 + len)]);
    i += 4 + len;
  }
  if (i !== text.length) throw new Error('BR Code malformado');
  return out;
}

export function crc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Lê o código "copia e cola" e diz o que há nele. Recusa chave que exponha CPF, telefone ou e-mail. */
export function checkPix(payload) {
  if (typeof payload !== 'string' || payload !== payload.trim()) return { problem: 'tem espaço ou não é texto' };
  let fields;
  try {
    fields = parseEmv(payload);
  } catch (e) {
    return { problem: e.message };
  }
  const get = (tag) => fields.find(([t]) => t === tag)?.[1];
  if (get('00') !== '01') return { problem: 'não é um BR Code' };
  if (!payload.endsWith(crc16(payload.slice(0, -4)))) return { problem: 'CRC errado (o código foi alterado ou copiado pela metade)' };
  const account = get('26');
  if (!account) return { problem: 'sem os dados da conta (campo 26)' };
  const inner = parseEmv(account);
  if (inner.find(([t]) => t === '00')?.[1]?.toUpperCase() !== 'BR.GOV.BCB.PIX') return { problem: 'não é Pix' };
  if (inner.some(([t]) => t === '25')) return { problem: 'é um QR dinâmico (expira): use um QR estático' };
  const key = inner.find(([t]) => t === '01')?.[1];
  if (!key) return { problem: 'sem chave Pix' };
  const isRandomKey = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
  if (!isRandomKey) return { problem: 'a chave não é aleatória: publicar exporia CPF, telefone ou e-mail' };
  if (get('54')) return { problem: 'o código tem valor fixo: deixe quem doa escolher o valor' };
  return { problem: undefined, city: get('60') };
}

/** Confere todos os meios de doação de site/src/donate.json. Devolve a lista de problemas. */
export function checkDonate(donate) {
  const problems = [];
  if (donate.btc) {
    const p = checkBitcoin(donate.btc.address);
    if (p) problems.push(`Bitcoin: ${p}`);
  }
  if (donate.evm) {
    const p = checkEvm(donate.evm.address);
    if (p) problems.push(`Ethereum/BSC: ${p}`);
  }
  if (donate.pix) {
    const { problem } = checkPix(donate.pix.payload);
    if (problem) problems.push(`Pix: ${problem}`);
  }
  for (const [name, re] of [
    ['githubSponsors', /^[A-Za-z0-9-]{1,39}$/],
    ['kofi', /^[A-Za-z0-9_]{1,40}$/],
  ]) {
    const v = donate[name];
    if (v !== undefined && v !== '' && !re.test(v)) problems.push(`${name}: nome de usuário inválido`);
  }
  return problems;
}
