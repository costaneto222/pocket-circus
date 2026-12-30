// A ficha assinada de uma versão (update.json). O app só instala uma versão nova se a ficha dela tiver sido
// assinada com a chave do projeto e o instalador bater com ela (src/main/updater.ts). Contas puras, com teste.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

/** O texto que a assinatura cobre: o mesmo de manifestText() em src/shared/update.ts (o teste confere). */
export function manifestText({ version, file, size, sha256 }) {
  return `pocket-circus-update\nv1\n${version}\n${file}\n${size}\n${sha256}\n`;
}

/** Monta e assina a ficha de um instalador. `privateKeyPem`: chave ed25519 em PEM (PKCS#8). */
export function buildManifest({ version, file, bytes, privateKeyPem }) {
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('a chave de assinatura tem de ser ed25519');
  const body = { version, file, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  const signature = sign(null, Buffer.from(manifestText(body), 'utf8'), key).toString('base64');
  return { v: 1, ...body, signature };
}

/** A ficha foi assinada por uma das chaves públicas (SPKI em base64)? */
export function manifestSignedBy(manifest, publicKeys) {
  const text = Buffer.from(manifestText(manifest), 'utf8');
  const signature = Buffer.from(String(manifest.signature), 'base64');
  return publicKeys.some((key) => {
    try {
      return verify(null, text, createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), signature);
    } catch {
      return false;
    }
  });
}

/** O instalador é o da ficha (tamanho e soma)? */
export function manifestMatches(manifest, bytes) {
  return manifest.size === bytes.length && manifest.sha256 === createHash('sha256').update(bytes).digest('hex');
}

/** As chaves públicas que o app aceita, lidas do código (src/shared/update-key.ts). */
export function publicKeysIn(source) {
  const list = source.match(/UPDATE_KEYS[^=]*=\s*\[([^\]]*)\]/)?.[1] ?? '';
  return [...list.matchAll(/['"]([A-Za-z0-9+/=]+)['"]/g)].map((m) => m[1]);
}
