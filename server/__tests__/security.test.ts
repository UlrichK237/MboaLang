import {describe, expect, it} from 'vitest';
import {consumeSharedRateLimit} from '@/server/rate-limit';
import {
  createPrivilegedServiceClient,
  extractBearerToken,
  type PrivilegedOperation,
} from '@/server/supabase';

describe('Sécurité serveur Express & Supabase', () => {
  it('extrait proprement les jetons Bearer', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(extractBearerToken('bearer xyz')).toBe('xyz');
    expect(extractBearerToken('Basic 123')).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });

  it('refuse la service_role key pour toute opération hors liste blanche', () => {
    expect(() =>
      createPrivilegedServiceClient('unlisted-op' as PrivilegedOperation),
    ).toThrow(/non autorisée/);
  });

  it('applique la limitation de débit au-delà du plafond configuré', async () => {
    const key = `test-rl-${Date.now()}`;
    const r1 = await consumeSharedRateLimit(key, 60, 2);
    const r2 = await consumeSharedRateLimit(key, 60, 2);
    const r3 = await consumeSharedRateLimit(key, 60, 2);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });
});
