import {describe, expect, it} from 'vitest';
import {
  generateLanguageCode,
  normalizeSpecialCharsList,
  slugifyCategoryName,
  validateLanguageCode,
  validateSearchFoldingPairs,
  validateSingleCharacterOrMark,
} from '@/src/lib/lexicon/validation';

describe('Validation administration des langues et catégories', () => {
  it('génère et valide les codes de langue selon le motif SQL', () => {
    expect(generateLanguageCode('Éwondo')).toBe('ewondo');
    expect(generateLanguageCode('Ghomálá’')).toBe('ghomala');
    expect(generateLanguageCode('Bassa (Littoral)')).toBe('bassa-littoral');

    const existing = [{id: '1', code: 'bassa'}];
    expect(validateLanguageCode('ewondo', existing)).toBeNull();
    expect(validateLanguageCode('bassa', existing)).toMatch(/déjà utilisé/);
    expect(validateLanguageCode('bassa', existing, '1')).toBeNull();
    expect(validateLanguageCode('A', existing)).toMatch(/2 et 31/);
    expect(validateLanguageCode('bàssa', existing)).toMatch(/2 et 31/);
  });

  it('valide un seul graphème ou diacritique combinant en NFC et rejette les chaînes multiples', () => {
    const simple = validateSingleCharacterOrMark('ɛ');
    expect(simple).toEqual({ok: true, value: 'ɛ'});

    // e + U+0301 en NFD -> normalisé en NFC (é)
    const composed = validateSingleCharacterOrMark('e\u0301');
    expect(composed).toEqual({ok: true, value: 'é'});

    // voyelle ouverte + ton combinant (1 graphème)
    const openTone = validateSingleCharacterOrMark('ɛ\u0301');
    expect(openTone).toEqual({ok: true, value: 'ɛ\u0301'.normalize('NFC')});

    // diacritique combinant seul
    const combiningMark = validateSingleCharacterOrMark('\u0301');
    expect(combiningMark).toEqual({ok: true, value: '\u0301'});

    // chaînes multiples rejetées
    expect(validateSingleCharacterOrMark('ab').ok).toBe(false);
    expect(validateSingleCharacterOrMark('bonjour').ok).toBe(false);
    expect(validateSingleCharacterOrMark('').ok).toBe(false);
    expect(validateSingleCharacterOrMark('ɛ ɔ').ok).toBe(false);
  });

  it('normalise en NFC et déduplique la liste de caractères spéciaux', () => {
    expect(
      normalizeSpecialCharsList(['e\u0301', 'é', ' ɛ ', 'ɛ', '', '\u0301']),
    ).toEqual(['é', 'ɛ', '\u0301']);
  });

  it('valide les paires de recherche simplifiée et rejette doublons ou champs incomplets', () => {
    expect(
      validateSearchFoldingPairs([
        {from: 'ɛ', to: 'e'},
        {from: 'ɔ', to: 'o'},
      ]),
    ).toEqual({ok: true, table: {ɛ: 'e', ɔ: 'o'}});

    expect(
      validateSearchFoldingPairs([{from: 'ɛ', to: ''}]).ok,
    ).toBe(false);

    expect(
      validateSearchFoldingPairs([
        {from: 'ɛ', to: 'e'},
        {from: 'ɛ', to: 'a'},
      ]).ok,
    ).toBe(false);
  });

  it('génère des identifiants propres pour les catégories', () => {
    expect(slugifyCategoryName('Corps humain')).toBe('corps-humain');
    expect(slugifyCategoryName('Élévage & Pêche')).toBe('elevage-peche');
  });
});
