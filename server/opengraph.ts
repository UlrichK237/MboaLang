import type {Entry, Language} from '../src/lib/lexicon/types';

export interface OpenGraphMeta {
  title: string;
  description: string;
  url: string;
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildEntryOpenGraphMeta(
  entry: Entry | null,
  language: Language | null,
  canonicalUrl: string,
): OpenGraphMeta {
  if (!entry || entry.status !== 'validated') {
    return {
      title: 'MboaLang — Dictionnaire collaboratif multi-langues',
      description:
        'Plateforme lexicale collaborative pour documenter, préserver et partager les langues locales avec audio.',
      url: canonicalUrl,
    };
  }

  const primaryTranslation =
    entry.senses[0]?.translations.find((t) => t.is_primary)?.text ??
    entry.senses[0]?.translations[0]?.text ??
    '';
  const langLabel = language ? `${language.name} (${language.native_name})` : 'Dictionnaire';
  const partOfSpeech = entry.senses[0]?.part_of_speech
    ? ` (${entry.senses[0].part_of_speech})`
    : '';

  const title = `${entry.headword}${primaryTranslation ? ` — ${primaryTranslation}` : ''} | MboaLang`;
  const description = [
    `${langLabel}${partOfSpeech}`,
    primaryTranslation ? `Traduction : ${primaryTranslation}` : null,
    entry.ipa ? `API : ${entry.ipa}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return {title, description, url: canonicalUrl};
}

export function injectOpenGraphIntoHtml(
  html: string,
  meta: OpenGraphMeta,
): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(meta.url);

  let next = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${safeTitle}</title>`,
  );

  next = next.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${safeDesc}" />`,
  );
  next = next.replace(
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`,
  );
  next = next.replace(
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`,
  );

  if (!/property="og:url"/i.test(next)) {
    next = next.replace(
      /<\/head>/i,
      `    <meta property="og:url" content="${safeUrl}" />\n  </head>`,
    );
  }

  return next;
}
