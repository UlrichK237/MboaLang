import {describe, expect, it} from 'vitest';
import {
  assertNoExampleDataInProduction,
  containsExampleMarker,
  foldForSearch,
  inspectCodepoints,
  normalizeNFC,
} from '@/src/lib/lexicon/unicode';
import {
  MAX_AUDIO_SIZE_BYTES,
  audioUploadMetadataSchema,
  createEntrySchema,
} from '@/src/lib/lexicon/validation';

describe('Unicode NFC & garde-fou [EXEMPLE]', () => {
  it('normalise les séquences NFD en NFC', () => {
    const nfd = 'e\u0301 \u025b\u0301';
    const result = normalizeNFC(nfd);
    expect(result).toBe('\u00e9 \u025b\u0301'.normalize('NFC'));
    expect(result.normalize('NFC')).toBe(result);
  });

  it('applique search_folding fourni sans inventer de correspondance', () => {
    expect(foldForSearch('ɛ́ ɔ̀', {})).toBe('ɛ ɔ');
    expect(foldForSearch('ɛ́ ɔ̀', {ɛ: 'e', ɔ: 'o'})).toBe('e o');
  });

  it('inspecte les points de code en NFC et NFD', () => {
    const out = inspectCodepoints('\u00e9', 'NFD');
    expect(out).toContain('U+0065');
    expect(out).toContain('U+0301');
  });

  it('bloque toute écriture contenant [EXEMPLE] vers Supabase réel', () => {
    expect(containsExampleMarker('[EXEMPLE] mot-1')).toBe(true);
    expect(() =>
      assertNoExampleDataInProduction(
        {headword: '[EXEMPLE] mot-1'},
        'local-preview',
      ),
    ).not.toThrow();

    expect(() =>
      assertNoExampleDataInProduction({headword: '[EXEMPLE] mot-1'}, 'supabase'),
    ).toThrow(/\[EXEMPLE\]/);
  });
});

describe('Validation Zod MboaLang', () => {
  it('rejette un fichier audio dépassant 1 Mo (1 048 576 octets)', () => {
    const oversized = audioUploadMetadataSchema.safeParse({
      entry_id: 'entry-1',
      duration_ms: 4200,
      file_size_bytes: MAX_AUDIO_SIZE_BYTES + 1,
      mime_type: 'audio/webm;codecs=opus',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1',
    });
    expect(oversized.success).toBe(false);

    const valid = audioUploadMetadataSchema.safeParse({
      entry_id: 'entry-1',
      duration_ms: 4200,
      file_size_bytes: MAX_AUDIO_SIZE_BYTES,
      mime_type: 'audio/webm;codecs=opus',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1',
    });
    expect(valid.success).toBe(true);
  });

  it('exige le consentement du locuteur sur l’audio', () => {
    const missingConsent = audioUploadMetadataSchema.safeParse({
      entry_id: 'entry-1',
      duration_ms: 2000,
      file_size_bytes: 32000,
      mime_type: 'audio/mp4',
      consent_given: true,
      speaker_consent_confirmed: false,
      consent_at: new Date().toISOString(),
      consent_version: 'v1',
    });
    expect(missingConsent.success).toBe(false);
  });

  it('normalise en NFC les champs de création avec senses et forms', () => {
    const parsed = createEntrySchema.parse({
      language_id: 'lang-exemple-1',
      headword: 'e\u0301 [EXEMPLE]',
      entry_type: 'word',
      source: 'cahier',
      forms: [{label: 'pluriel', form: 'e\u0301s'}],
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {lang_code: 'fr', text: 'e\u0301cole', is_primary: true},
          ],
          examples: [{text_source: 'e\u0301', text_fr: 'e\u0301'}],
        },
      ],
    });
    expect(parsed.headword).toBe('\u00e9 [EXEMPLE]');
    expect(parsed.senses[0].translations[0].text).toBe('\u00e9cole');
    expect(parsed.forms[0].form).toBe('\u00e9s');
  });
});
