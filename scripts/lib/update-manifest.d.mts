export interface SignedManifest {
  v: 1;
  version: string;
  file: string;
  size: number;
  sha256: string;
  signature: string;
}
export function manifestText(m: { version: string; file: string; size: number; sha256: string }): string;
export function buildManifest(input: { version: string; file: string; bytes: Uint8Array; privateKeyPem: string }): SignedManifest;
export function manifestSignedBy(manifest: SignedManifest, publicKeys: readonly string[]): boolean;
export function manifestMatches(manifest: SignedManifest, bytes: Uint8Array): boolean;
export function publicKeysIn(source: string): string[];
