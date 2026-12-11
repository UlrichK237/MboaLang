const EXAMPLE_MARKER = '[EXEMPLE]';

/**
 * Normalizes any linguistic text into Unicode NFC.
 */
export function normalizeNFC(value: string): string {
  return value.normalize('NFC').trim();
}

/**
 * Applies a language-specific folding table (if provided) and strips combining marks (NFD)
 * for accent/tone-tolerant search matching.
 * Never invents folding rules: relies solely on `foldingTable` passed in.
 */
export function foldForSearch(
  value: string,
  foldingTable: Record<string, string> = {},
): string {
  const nfc = normalizeNFC(value);
  let replaced = '';
  for (const char of nfc) {
    replaced += foldingTable[char] ?? char;
  }
  return replaced
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Formats each Unicode scalar value as U+XXXX for glyph & normalization inspection.
 */
export function inspectCodepoints(
  value: string,
  form: 'NFC' | 'NFD' = 'NFC',
): string {
  const normalized = value.normalize(form);
  return Array.from(normalized)
    .map((ch) => {
      const hex = ch.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0');
      return `${ch} (U+${hex})`;
    })
    .join(' · ');
}

/**
 * Checks whether a string contains the synthetic placeholder marker `[EXEMPLE]`.
 */
export function containsExampleMarker(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.toUpperCase().includes(EXAMPLE_MARKER);
}

/**
 * Strict guard preventing `[EXEMPLE]` placeholder records from ever being written
 * to the production Supabase database.
 */
export function assertNoExampleDataInProduction(
  payload: unknown,
  target: 'supabase' | 'local-preview',
): void {
  if (target !== 'supabase') return;

  const inspect = (node: unknown): boolean => {
    if (typeof node === 'string') {
      return containsExampleMarker(node);
    }
    if (Array.isArray(node)) {
      return node.some(inspect);
    }
    if (node && typeof node === 'object') {
      return Object.values(node).some(inspect);
    }
    return false;
  };

  if (inspect(payload)) {
    throw new Error(
      'Opération bloquée : les données factices [EXEMPLE] ne peuvent jamais être écrites dans la base Supabase réelle.',
    );
  }
}
