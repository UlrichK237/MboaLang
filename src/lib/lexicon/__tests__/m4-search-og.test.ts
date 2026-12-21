import {describe, expect, it} from 'vitest';
import {
  buildEntryOpenGraphMeta,
  escapeHtmlAttr,
  injectOpenGraphIntoHtml,
} from '@/server/opengraph';
import {rankAndFilterEntries} from '@/src/lib/lexicon/search';
import type {Entry, Language} from '@/src/lib/lexicon/types';

function makeEntry(
  id: string,
  headword: string,
  frText: string,
  status: Entry['status'] = 'validated',
): Entry {
  return {
    id,
    language_id: 'lang-exemple-1',
    headword: headword.normalize('NFC'),
    needsTranscription: false,
    ipa: null,
    tone_notes: null,
    entry_type: 'word',
    category_id: null,
    variant: null,
    forms: [],
    notes: null,
    source: 'cahier',
    status,
    created_by: 'local-preview-user',
    validated_by: status === 'validated' ? 'local-preview-user' : null,
    senses: [
      {
        id: `sense-${id}`,
        entry_id: id,
        position: 1,
        part_of_speech: '[EXEMPLE] nom',
        usage_notes: null,
        translations: [
          {
            id: `tr-${id}`,
            sense_id: `sense-${id}`,
            lang_code: 'fr',
            text: frText,
            is_primary: true,
          },
        ],
        examples: [],
      },
    ],
    audio_recordings: [],
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
  };
}

describe('M4 · Search exact-first & Open Graph', () => {
  it('ranks exact NFC match before prefix, folded match, and partial substring', () => {
    const folding = {'ɛ': 'e', 'ɔ': 'o', 'ŋ': 'n'};
    const entries: Entry[] = [
      makeEntry('e-sub', '[EXEMPLE] dérivé-ɛlɔ', 'sens de [EXEMPLE] elo'),
      makeEntry('e-fold', '[EXEMPLE] ɛlɔ', '[EXEMPLE] repli tolérant'),
      makeEntry('e-pref', '[EXEMPLE] elo-long', '[EXEMPLE] préfixe exact'),
      makeEntry('e-exact', '[EXEMPLE] elo', '[EXEMPLE] exact'),
    ];

    const ranked = rankAndFilterEntries(entries, '[EXEMPLE] elo', folding);
    expect(ranked.map((e) => e.id)).toEqual([
      'e-exact',
      'e-pref',
      'e-fold',
      'e-sub',
    ]);
  });

  it('supports bidirectional search on French/English translations', () => {
    const entries: Entry[] = [
      makeEntry('e-1', '[EXEMPLE] lemme-alpha', '[EXEMPLE] rivière calme'),
      makeEntry('e-2', '[EXEMPLE] lemme-beta', '[EXEMPLE] montagne haute'),
    ];

    const results = rankAndFilterEntries(entries, '[EXEMPLE] rivière calme');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('e-1');
  });

  it('builds Open Graph metadata for validated entries and falls back for non-validated entries', () => {
    const lang: Language = {
      id: 'lang-exemple-1',
      code: 'ex-1',
      name: '[EXEMPLE] Langue 1',
      native_name: '[EXEMPLE] Parler 1',
      country: '[EXEMPLE] Pays',
      region: '[EXEMPLE] Région',
      description: '[EXEMPLE] Description',
      special_chars: ['ɛ', 'ɔ'],
      search_folding: {},
      license: 'CC BY-SA 4.0',
      status: 'active',
    };

    const validatedEntry = makeEntry(
      'e-val',
      '[EXEMPLE] lemme-public',
      '[EXEMPLE] sens public',
      'validated',
    );
    const pendingEntry = makeEntry(
      'e-pend',
      '[EXEMPLE] lemme-attente',
      '[EXEMPLE] sens attente',
      'pending',
    );

    const ogValidated = buildEntryOpenGraphMeta(
      validatedEntry,
      lang,
      'https://mboalang.example/entry/e-val',
    );
    expect(ogValidated.title).toContain('[EXEMPLE] lemme-public');
    expect(ogValidated.description).toContain('[EXEMPLE] sens public');

    const ogPending = buildEntryOpenGraphMeta(
      pendingEntry,
      lang,
      'https://mboalang.example/entry/e-pend',
    );
    expect(ogPending.title).toBe('MboaLang — Dictionnaire collaboratif multi-langues');
    expect(ogPending.title).not.toContain('lemme-attente');
  });

  it('strictly escapes HTML attributes when injecting Open Graph tags', () => {
    const templateHtml = `<!doctype html>
<html>
  <head>
    <title>Default</title>
    <meta name="description" content="Default" />
    <meta property="og:title" content="Default" />
    <meta property="og:description" content="Default" />
  </head>
  <body></body>
</html>`;

    const injected = injectOpenGraphIntoHtml(templateHtml, {
      title: 'Test "XSS" <script>alert(1)</script>',
      description: 'Desc & "quote" > <tag>',
      url: 'https://mboalang.example/entry/1?a=1&b="2"',
      imageUrl: 'https://mboalang.example/og-image.png?v="1"',
    });

    expect(escapeHtmlAttr('<script>"&')).toBe('&lt;script&gt;&quot;&amp;');
    expect(injected).not.toContain('<script>alert(1)</script>');
    expect(injected).toContain(
      '<title>Test &quot;XSS&quot; &lt;script&gt;alert(1)&lt;/script&gt;</title>',
    );
    expect(injected).toContain(
      '<meta property="og:description" content="Desc &amp; &quot;quote&quot; &gt; &lt;tag&gt;" />',
    );
    expect(injected).toContain(
      '<meta property="og:url" content="https://mboalang.example/entry/1?a=1&amp;b=&quot;2&quot;" />',
    );
    expect(injected).toContain(
      '<meta property="og:image" content="https://mboalang.example/og-image.png?v=&quot;1&quot;" />',
    );
    expect(injected).toContain(
      '<meta name="twitter:image" content="https://mboalang.example/og-image.png?v=&quot;1&quot;" />',
    );
  });
});
