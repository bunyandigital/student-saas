import { createHash, randomUUID } from 'crypto';

/** Deterministic UUID (v5-like, no dependency) so retries reuse the same row. */
export function deterministicUuid(seed: string): string {
  const hash = createHash('sha1').update(seed).digest('hex');
  const variant = ((Number.parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-5' + hash.slice(13, 16) + '-' + variant + hash.slice(18, 20) + '-' + hash.slice(20, 32);
}

export function newUuid(): string {
  return randomUUID();
}
