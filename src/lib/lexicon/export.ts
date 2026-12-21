import type {Category, Entry, Language} from '@/src/lib/lexicon/types';

function escapeCsvCell(value: string): string {
  const normalized = value.normalize('NFC');
  if (/[",\n\r]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function exportEntriesToJSON(
  entries: Entry[],
  language?: Language,
): string {
  const payload = {
    exported_at: new Date().toISOString(),
    license: language?.license ?? 'CC BY-SA 4.0',
    language: language
      ? {
          id: language.id,
          code: language.code,
          name: language.name,
          native_name: language.native_name,
        }
      : null,
    total_entries: entries.length,
    entries,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportEntriesToCSV(
  entries: Entry[],
  categories: Category[] = [],
): string {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name_fr]));
  const headers = [
    'id',
    'headword',
    'ipa',
    'tone_notes',
    'entry_type',
    'category',
    'variant',
    'forms',
    'sense_position',
    'part_of_speech',
    'translations_fr',
    'translations_en',
    'example_source',
    'example_fr',
    'example_en',
    'notes',
    'source',
    'status',
    'created_at',
  ];

  const rows: string[] = [headers.join(',')];

  for (const entry of entries) {
    const categoryName = entry.category_id
      ? categoryMap.get(entry.category_id) ?? ''
      : '';
    const formsText = entry.forms
      .map((f) => `${f.label}: ${f.form}`)
      .join(' | ');

    const senses =
      entry.senses.length > 0
        ? entry.senses
        : [
            {
              id: '',
              entry_id: entry.id,
              position: 1,
              part_of_speech: null,
              usage_notes: null,
              translations: [],
              examples: [],
            },
          ];

    for (const sense of senses) {
      const trFr = sense.translations
        .filter((t) => t.lang_code === 'fr')
        .map((t) => t.text)
        .join(' ; ');
      const trEn = sense.translations
        .filter((t) => t.lang_code === 'en')
        .map((t) => t.text)
        .join(' ; ');
      const firstEx = sense.examples[0];

      const cells = [
        entry.id,
        entry.headword ?? '',
        entry.ipa ?? '',
        entry.tone_notes ?? '',
        entry.entry_type,
        categoryName,
        entry.variant ?? '',
        formsText,
        String(sense.position),
        sense.part_of_speech ?? '',
        trFr,
        trEn,
        firstEx?.text_source ?? '',
        firstEx?.text_fr ?? '',
        firstEx?.text_en ?? '',
        entry.notes ?? '',
        entry.source,
        entry.status,
        entry.created_at,
      ];

      rows.push(cells.map(escapeCsvCell).join(','));
    }
  }

  // BOM UTF-8 pour compatibilité Excel / LibreOffice avec ɛ ɔ ŋ ɓ ɗ ə ʉ
  return `\uFEFF${rows.join('\r\n')}`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
