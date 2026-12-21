// Fichier généré par scripts/build-vercel-api.mjs : ne pas modifier à la main.
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/lib/lexicon/unicode.ts
function normalizeNFC(value) {
  return value.normalize("NFC").trim();
}
function foldForSearch(value, foldingTable = {}) {
  const nfc = normalizeNFC(value);
  let replaced = "";
  for (const char of nfc) {
    replaced += foldingTable[char] ?? char;
  }
  return replaced.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function containsExampleMarker(value) {
  if (!value) return false;
  return value.toUpperCase().includes(EXAMPLE_MARKER);
}
function assertNoExampleDataInProduction(payload, target) {
  if (target !== "supabase") return;
  const inspect = (node) => {
    if (typeof node === "string") {
      return containsExampleMarker(node);
    }
    if (Array.isArray(node)) {
      return node.some(inspect);
    }
    if (node && typeof node === "object") {
      return Object.values(node).some(inspect);
    }
    return false;
  };
  if (inspect(payload)) {
    throw new Error(
      "Op\xE9ration bloqu\xE9e : les donn\xE9es factices [EXEMPLE] ne peuvent jamais \xEAtre \xE9crites dans la base Supabase r\xE9elle."
    );
  }
}
var EXAMPLE_MARKER;
var init_unicode = __esm({
  "src/lib/lexicon/unicode.ts"() {
    EXAMPLE_MARKER = "[EXEMPLE]";
  }
});

// src/lib/lexicon/search.ts
var search_exports = {};
__export(search_exports, {
  rankAndFilterEntries: () => rankAndFilterEntries
});
function trigramSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const makeGrams = (str) => {
    const padded = `  ${str} `;
    const grams = /* @__PURE__ */ new Set();
    for (let i = 0; i <= padded.length - 3; i++) {
      grams.add(padded.slice(i, i + 3));
    }
    return grams;
  };
  const gA = makeGrams(a);
  const gB = makeGrams(b);
  let intersection = 0;
  for (const g of gA) {
    if (gB.has(g)) intersection += 1;
  }
  const union = gA.size + gB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
function rankAndFilterEntries(entries, rawQuery, searchFolding = {}) {
  const qRaw = normalizeNFC(rawQuery);
  if (!qRaw) {
    return [...entries].sort(
      (a, b) => (a.headword ?? "").localeCompare(b.headword ?? "")
    );
  }
  const qLower = qRaw.toLowerCase();
  const qFolded = foldForSearch(qRaw, searchFolding);
  const scored = [];
  for (const entry of entries) {
    const hwNfc = entry.headword ? normalizeNFC(entry.headword) : "";
    const hwLower = hwNfc.toLowerCase();
    const hwFolded = entry.headword_folded || (hwNfc ? foldForSearch(hwNfc, searchFolding) : "");
    const translations = entry.senses.flatMap((s) => s.translations);
    const trNfcs = translations.map((tr) => normalizeNFC(tr.text));
    const trLowers = trNfcs.map((t) => t.toLowerCase());
    const trFoldeds = translations.map(
      (tr) => tr.text_folded || foldForSearch(tr.text, searchFolding)
    );
    const exactNfc = hwNfc !== "" && hwNfc === qRaw || trNfcs.includes(qRaw);
    const exactCaseFolded = hwLower !== "" && hwLower === qLower || trLowers.includes(qLower);
    let rank = null;
    if (exactNfc || exactCaseFolded) {
      rank = 1;
    } else if (hwLower !== "" && hwLower.startsWith(qLower) || trLowers.some((t) => t.startsWith(qLower))) {
      rank = 2;
    } else if (hwFolded !== "" && hwFolded === qFolded || trFoldeds.includes(qFolded)) {
      rank = 3;
    } else if (hwFolded !== "" && qFolded !== "" && hwFolded.includes(qFolded) || trFoldeds.some((t) => t.includes(qFolded))) {
      rank = 4;
    }
    const stripExampleTag = (val) => val.replace(/\[exemple\]\s*/gi, "").trim();
    const qFuzzy = stripExampleTag(qFolded);
    const sim = qFuzzy ? Math.max(
      hwFolded ? trigramSimilarity(stripExampleTag(hwFolded), qFuzzy) : 0,
      ...trFoldeds.map(
        (t) => trigramSimilarity(stripExampleTag(t), qFuzzy)
      ),
      0
    ) : 0;
    if (rank === null && sim >= 0.35) {
      rank = 4;
    }
    if (rank !== null) {
      scored.push({ entry, rank, similarity: sim });
    }
  }
  return scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (Math.abs(a.similarity - b.similarity) > 1e-3) {
      return b.similarity - a.similarity;
    }
    return (a.entry.headword ?? "").localeCompare(b.entry.headword ?? "");
  }).map((s) => s.entry);
}
var init_search = __esm({
  "src/lib/lexicon/search.ts"() {
    init_unicode();
  }
});

// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import helmet from "helmet";
import http from "node:http";
import path from "path";
import { fileURLToPath } from "url";

// src/lib/lexicon/validation.ts
init_unicode();
import { z } from "zod";
var MAX_AUDIO_SIZE_BYTES = 1048576;
var MAX_AUDIO_DURATION_MS = 3e4;
var ALLOWED_AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/webm;codecs=opus",
  "audio/ogg",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/mpeg"
];
var nfcString = z.string().transform((v) => normalizeNFC(v));
var entryFormVariantSchema = z.object({
  label: nfcString.pipe(z.string().min(1).max(80)),
  form: nfcString.pipe(z.string().min(1).max(200)),
  notes: nfcString.pipe(z.string().max(300)).optional()
});
var translationInputSchema = z.object({
  lang_code: z.enum(["fr", "en"]),
  text: nfcString.pipe(z.string().min(1, "La traduction est requise").max(400)),
  is_primary: z.boolean().default(false)
});
var exampleInputSchema = z.object({
  text_source: nfcString.pipe(z.string().min(1).max(500)),
  text_fr: nfcString.pipe(z.string().min(1).max(500)),
  text_en: nfcString.pipe(z.string().max(500)).nullable().optional()
});
var senseInputSchema = z.object({
  position: z.number().int().min(1).max(50),
  part_of_speech: nfcString.pipe(z.string().max(60)).nullable().optional(),
  usage_notes: nfcString.pipe(z.string().max(400)).nullable().optional(),
  translations: z.array(translationInputSchema).min(1, "Au moins une traduction est requise par sens"),
  examples: z.array(exampleInputSchema).optional().default([])
});
var optionalNfcHeadword = z.union([z.string(), z.null(), z.undefined()]).transform((val) => {
  if (typeof val !== "string") return null;
  const normalized = normalizeNFC(val);
  return normalized.length > 0 ? normalized : null;
}).refine(
  (val) => val === null || val.length <= 200,
  "Le mot ne peut pas d\xE9passer 200 caract\xE8res"
);
var createEntrySchema = z.object({
  language_id: z.string().min(1),
  headword: optionalNfcHeadword,
  needsTranscription: z.boolean().optional().default(false),
  ipa: nfcString.pipe(z.string().max(200)).nullable().optional(),
  tone_notes: nfcString.pipe(z.string().max(300)).nullable().optional(),
  entry_type: z.enum(["word", "phrase", "expression", "proverb"]),
  category_id: z.string().nullable().optional(),
  variant: nfcString.pipe(z.string().max(120)).nullable().optional(),
  forms: z.array(entryFormVariantSchema).optional().default([]),
  notes: nfcString.pipe(z.string().max(1e3)).nullable().optional(),
  source: z.enum(["cahier", "communaut\xE9", "import"]),
  status: z.enum(["draft", "pending", "validated", "rejected"]).optional(),
  senses: z.array(senseInputSchema).min(1, "Au moins un sens est requis")
}).superRefine((data, ctx) => {
  if (data.needsTranscription) {
    if (data.headword !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["headword"],
        message: "Une entr\xE9e d\xE9j\xE0 \xE9crite ne doit pas \xEAtre marqu\xE9e \xE0 transcrire."
      });
    }
    if (data.status === "validated") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["status"],
        message: "Impossible de publier une entr\xE9e sans mot \xE9crit."
      });
    }
  } else if (data.headword === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["headword"],
      message: "Le mot est requis"
    });
  }
});
var audioUploadMetadataSchema = z.object({
  entry_id: z.string().min(1),
  speaker_name: nfcString.pipe(z.string().max(120)).nullable().optional(),
  duration_ms: z.number().int().min(1, "Dur\xE9e audio invalide").max(MAX_AUDIO_DURATION_MS, "Dur\xE9e maximale de 30 secondes d\xE9pass\xE9e"),
  file_size_bytes: z.number().int().min(1, "Fichier audio vide").max(MAX_AUDIO_SIZE_BYTES, "Fichier audio sup\xE9rieur \xE0 1 Mo"),
  mime_type: z.string().refine(
    (val) => ALLOWED_AUDIO_MIME_TYPES.some(
      (allowed) => val.toLowerCase() === allowed
    ),
    "Format audio non pris en charge"
  ),
  consent_given: z.literal(true, {
    message: "Le consentement explicite est obligatoire"
  }),
  speaker_consent_confirmed: z.literal(true, {
    message: "La confirmation du consentement du locuteur est obligatoire"
  }),
  consent_at: z.string().datetime().optional(),
  consent_version: z.string().min(1).max(32).optional()
});
var LANGUAGE_CODE_REGEX = /^[a-z0-9][a-z0-9-]{1,30}$/;
function slugifyAscii(raw) {
  return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-");
}
function slugifyCategoryName(nameFr) {
  const cleaned = slugifyAscii(nameFr).slice(0, 60).replace(/-+$/g, "");
  return cleaned || "theme";
}
function normalizeSpecialCharsList(chars) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const ch of chars) {
    const normalized = ch.trim().normalize("NFC");
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}
var createLanguageSchema = z.object({
  code: z.string().trim().regex(
    LANGUAGE_CODE_REGEX,
    "Code invalide (2 \xE0 31 caract\xE8res : minuscules sans accent, chiffres, tirets)."
  ),
  name: nfcString.pipe(
    z.string().min(1, "Le nom en fran\xE7ais est obligatoire.").max(120)
  ),
  native_name: nfcString.pipe(z.string().max(120)).optional().default(""),
  country: nfcString.pipe(
    z.string().min(1, "Le pays est obligatoire.").max(120)
  ),
  region: nfcString.pipe(
    z.string().min(1, "La r\xE9gion ou zone est obligatoire.").max(160)
  ),
  description: nfcString.pipe(z.string().max(500)).optional().default(""),
  special_chars: z.array(z.string()).optional().default([]).transform((arr) => normalizeSpecialCharsList(arr)),
  search_folding: z.record(z.string(), z.string()).optional().default({}),
  license: z.string().trim().min(1).max(80).optional().default("CC BY-SA 4.0"),
  status: z.enum(["draft", "active"]).optional().default("draft")
});
var updateLanguageSchema = z.object({
  code: z.string().trim().regex(
    LANGUAGE_CODE_REGEX,
    "Code invalide (2 \xE0 31 caract\xE8res : minuscules sans accent, chiffres, tirets)."
  ).optional(),
  name: nfcString.pipe(
    z.string().min(1, "Le nom en fran\xE7ais est obligatoire.").max(120)
  ).optional(),
  native_name: nfcString.pipe(z.string().max(120)).optional(),
  country: nfcString.pipe(
    z.string().min(1, "Le pays est obligatoire.").max(120)
  ).optional(),
  region: nfcString.pipe(
    z.string().min(1, "La r\xE9gion ou zone est obligatoire.").max(160)
  ).optional(),
  description: nfcString.pipe(z.string().max(500)).optional(),
  special_chars: z.array(z.string()).transform((arr) => normalizeSpecialCharsList(arr)).optional(),
  search_folding: z.record(z.string(), z.string()).optional(),
  license: z.string().trim().min(1).max(80).optional(),
  status: z.enum(["draft", "active", "archived"]).optional()
});
var createCategorySchema = z.object({
  language_id: z.string().min(1),
  slug: z.string().trim().max(80).optional(),
  name_fr: nfcString.pipe(
    z.string().min(1, "Le nom en fran\xE7ais est obligatoire.").max(120)
  ),
  name_en: nfcString.pipe(z.string().max(120)).optional(),
  parent_id: z.string().nullable().optional().default(null)
});
var updateCategorySchema = z.object({
  slug: z.string().trim().max(80).optional(),
  name_fr: nfcString.pipe(
    z.string().min(1, "Le nom en fran\xE7ais est obligatoire.").max(120)
  ).optional(),
  name_en: nfcString.pipe(z.string().max(120)).optional(),
  parent_id: z.string().nullable().optional()
});

// server/audio.ts
init_unicode();
var CONSENT_VERSION = "v1.0-speaker-consent";
function hasValidAudioMagicBytes(buffer, declaredMime) {
  if (buffer.length < 4) return false;
  const baseMime = declaredMime.split(";")[0].trim().toLowerCase();
  if (baseMime === "audio/webm") {
    return buffer[0] === 26 && buffer[1] === 69 && buffer[2] === 223 && buffer[3] === 163;
  }
  if (baseMime === "audio/ogg") {
    return buffer[0] === 79 && buffer[1] === 103 && buffer[2] === 103 && buffer[3] === 83;
  }
  if (baseMime === "audio/mp4") {
    if (buffer.length < 8) return false;
    return buffer[4] === 102 && buffer[5] === 116 && buffer[6] === 121 && buffer[7] === 112;
  }
  if (baseMime === "audio/mpeg") {
    const isId3 = buffer[0] === 73 && buffer[1] === 68 && buffer[2] === 51;
    const isFrameSync = buffer[0] === 255 && (buffer[1] & 224) === 224;
    return isId3 || isFrameSync;
  }
  return false;
}
function validateAudioUploadPayload(rawMeta, audioBuffer) {
  if (audioBuffer.byteLength === 0) {
    throw new Error("Le fichier audio est vide.");
  }
  if (audioBuffer.byteLength > MAX_AUDIO_SIZE_BYTES) {
    throw new Error(
      `Fichier audio trop volumineux (${audioBuffer.byteLength} octets). Plafond strict : 1 Mo (${MAX_AUDIO_SIZE_BYTES} octets).`
    );
  }
  const parsed = audioUploadMetadataSchema.parse(rawMeta);
  assertNoExampleDataInProduction(parsed, "supabase");
  if (parsed.file_size_bytes !== audioBuffer.byteLength) {
    throw new Error("La taille d\xE9clar\xE9e ne correspond pas au fichier re\xE7u.");
  }
  if (parsed.duration_ms > MAX_AUDIO_DURATION_MS) {
    throw new Error("Dur\xE9e audio sup\xE9rieure au plafond de 30 secondes.");
  }
  if (!hasValidAudioMagicBytes(audioBuffer, parsed.mime_type)) {
    throw new Error(
      "Signature binaire du fichier incompatible avec le type MIME audio d\xE9clar\xE9."
    );
  }
  return parsed;
}
function extensionForMime(mimeType) {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  if (base === "audio/webm") return "webm";
  if (base === "audio/ogg") return "ogg";
  if (base === "audio/mp4") return "m4a";
  if (base === "audio/mpeg") return "mp3";
  return "bin";
}

// src/lib/import/bulk.ts
import { z as z2 } from "zod";

// src/lib/lexicon/duplicates.ts
init_unicode();
function findDuplicateCandidates(headword, entries, searchFolding = {}) {
  const normalized = normalizeNFC(headword);
  if (!normalized) return [];
  const folded = foldForSearch(normalized, searchFolding);
  const results = [];
  for (const entry of entries) {
    if (!entry.headword) continue;
    if (normalizeNFC(entry.headword) === normalized) {
      results.push({ entry, matchType: "exact" });
      continue;
    }
    const entryFolded = entry.headword_folded || foldForSearch(entry.headword, searchFolding);
    if (folded.length > 0 && entryFolded === folded) {
      results.push({ entry, matchType: "folded" });
    }
  }
  return results;
}

// src/lib/import/bulk.ts
init_unicode();
function parseFormsCell(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new Error("forms_json doit \xEAtre un tableau JSON");
    }
    return parsed.map((item) => {
      if (!item || typeof item !== "object" || typeof item.label !== "string" || typeof item.form !== "string") {
        throw new Error('Chaque forme JSON doit contenir "label" et "form"');
      }
      const typed = item;
      return {
        label: normalizeNFC(typed.label.trim()),
        form: normalizeNFC(typed.form.trim()),
        notes: typed.notes ? normalizeNFC(typed.notes.trim()) : void 0
      };
    });
  }
  return trimmed.split(";").map((part) => part.trim()).filter(Boolean).map((pair) => {
    const colonIdx = pair.indexOf(":");
    if (colonIdx <= 0) {
      throw new Error(`Forme invalide "${pair}" (attendu JSON ou label:forme)`);
    }
    const label = normalizeNFC(pair.slice(0, colonIdx).trim());
    const form = normalizeNFC(pair.slice(colonIdx + 1).trim());
    if (!label || !form) {
      throw new Error(`Forme incompl\xE8te "${pair}"`);
    }
    return { label, form };
  });
}
function normalizeEntryType(raw) {
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === "mot" || clean === "word") return "word";
  if (clean === "phrase") return "phrase";
  if (clean === "expression") return "expression";
  if (clean === "proverb" || clean === "proverbe") return "proverb";
  return null;
}
function validateAndPrepareImportRows(opts) {
  const categoriesBySlug = new Map(
    (opts.categories ?? []).map((c) => [c.slug.toLowerCase(), c])
  );
  const folding = opts.searchFolding ?? {};
  const seenFoldedInBatch = /* @__PURE__ */ new Set();
  const results = [];
  const getCell = (row, key) => {
    const col = opts.mapping[key];
    if (!col) return "";
    return normalizeNFC((row[col] ?? "").trim());
  };
  opts.rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const headword = getCell(rawRow, "headword");
    if (!headword) {
      results.push({
        rowNumber,
        headword: "\u2014",
        status: "rejected",
        isDuplicate: false,
        reason: "Le lemme (headword) est manquant."
      });
      return;
    }
    const entryType = normalizeEntryType(getCell(rawRow, "entry_type"));
    if (!entryType) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: false,
        reason: `Type d'entr\xE9e invalide "${getCell(rawRow, "entry_type")}" (attendu : word, phrase, expression, proverb).`
      });
      return;
    }
    const trFr = getCell(rawRow, "translation_fr");
    const trEn = getCell(rawRow, "translation_en");
    const translations = [];
    if (trFr) {
      translations.push({ lang_code: "fr", text: trFr, is_primary: true });
    }
    if (trEn) {
      translations.push({
        lang_code: "en",
        text: trEn,
        is_primary: !trFr
      });
    }
    if (translations.length === 0) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: false,
        reason: "Au moins une traduction (FR ou EN) est requise."
      });
      return;
    }
    const exSource = getCell(rawRow, "example_source");
    const exFr = getCell(rawRow, "example_fr");
    const exEn = getCell(rawRow, "example_en");
    if (exSource && !exFr || !exSource && exFr) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: false,
        reason: "Un exemple n\xE9cessite \xE0 la fois le texte cible et sa traduction fran\xE7aise."
      });
      return;
    }
    let forms = [];
    const formsRaw = getCell(rawRow, "forms_json");
    if (formsRaw) {
      try {
        forms = parseFormsCell(formsRaw);
      } catch (err) {
        results.push({
          rowNumber,
          headword,
          status: "rejected",
          isDuplicate: false,
          reason: err instanceof Error ? err.message : "Format des formes li\xE9es invalide."
        });
        return;
      }
    }
    const catSlug = getCell(rawRow, "category_slug").toLowerCase();
    let categoryId = null;
    if (catSlug) {
      const cat = categoriesBySlug.get(catSlug);
      if (!cat) {
        results.push({
          rowNumber,
          headword,
          status: "rejected",
          isDuplicate: false,
          reason: `Cat\xE9gorie inconnue "${catSlug}" pour cette langue.`
        });
        return;
      }
      categoryId = cat.id;
    }
    const candidate = {
      language_id: opts.languageId,
      headword,
      ipa: getCell(rawRow, "ipa") || null,
      tone_notes: getCell(rawRow, "tone_notes") || null,
      entry_type: entryType,
      category_id: categoryId,
      variant: getCell(rawRow, "variant") || null,
      forms,
      notes: getCell(rawRow, "notes") || null,
      source: "import",
      status: opts.targetStatus,
      senses: [
        {
          position: 1,
          part_of_speech: getCell(rawRow, "part_of_speech") || null,
          usage_notes: getCell(rawRow, "usage_notes") || null,
          translations,
          examples: exSource && exFr ? [
            {
              text_source: exSource,
              text_fr: exFr,
              text_en: exEn || null
            }
          ] : []
        }
      ]
    };
    const hasExampleMarker = (node) => {
      if (typeof node === "string") return containsExampleMarker(node);
      if (Array.isArray(node)) return node.some(hasExampleMarker);
      if (node && typeof node === "object") {
        return Object.values(node).some(hasExampleMarker);
      }
      return false;
    };
    if (opts.rejectExampleMarkers && hasExampleMarker(candidate)) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: false,
        reason: "Entr\xE9e factice [EXEMPLE] refus\xE9e : seules les donn\xE9es linguistiques r\xE9elles sont autoris\xE9es en base Supabase."
      });
      return;
    }
    const parsed = createEntrySchema.safeParse(candidate);
    if (!parsed.success) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: false,
        reason: parsed.error.issues[0]?.message ?? "Ligne invalide."
      });
      return;
    }
    const foldedKey = foldForSearch(headword, folding);
    const existingDupes = findDuplicateCandidates(
      headword,
      opts.existingEntries ?? [],
      folding
    );
    const isDuplicate = existingDupes.length > 0 || seenFoldedInBatch.has(foldedKey);
    seenFoldedInBatch.add(foldedKey);
    if (isDuplicate && opts.skipDuplicates) {
      results.push({
        rowNumber,
        headword,
        status: "rejected",
        isDuplicate: true,
        reason: "Doublon d\xE9tect\xE9 (ignor\xE9 selon l\u2019option choisie)."
      });
      return;
    }
    results.push({
      rowNumber,
      headword,
      status: "valid",
      isDuplicate,
      entryInput: parsed.data
    });
  });
  const validCount = results.filter((r) => r.status === "valid").length;
  const rejectedCount = results.length - validCount;
  const duplicateCount = results.filter((r) => r.isDuplicate).length;
  return {
    totalRows: results.length,
    validCount,
    rejectedCount,
    duplicateCount,
    rows: results
  };
}
var bulkImportRequestSchema = z2.object({
  language_id: z2.string().min(1),
  filename: z2.string().min(1).max(200),
  target_status: z2.enum(["pending", "validated"]),
  dry_run: z2.boolean().default(true),
  skip_duplicates: z2.boolean().default(false),
  mapping: z2.record(z2.string(), z2.string().optional()),
  rows: z2.array(z2.record(z2.string(), z2.string())).min(1).max(1e3)
});

// src/lib/lexicon/permissions.ts
function getLanguageRole(ctx, languageId) {
  return ctx.memberships.find((m) => m.language_id === languageId)?.role ?? null;
}
function isLanguageStaff(ctx, languageId, allowedRoles = ["moderator", "steward"]) {
  if (ctx.globalRole === "admin") return true;
  if (ctx.globalRole === "moderator" && allowedRoles.includes("moderator")) {
    return true;
  }
  const langRole = getLanguageRole(ctx, languageId);
  return langRole !== null && allowedRoles.includes(langRole);
}
function canChangeGlobalRole(actor, targetUserId) {
  if (!actor.userId || actor.globalRole !== "admin") return false;
  return actor.userId !== targetUserId;
}

// server/import.ts
init_unicode();
function canPerformBulkImport(roleCtx, languageId) {
  return isLanguageStaff(roleCtx, languageId, ["steward"]);
}
async function executeBulkImport(params) {
  const parsedReq = bulkImportRequestSchema.safeParse(params.body);
  if (!parsedReq.success) {
    return {
      statusCode: 400,
      payload: {
        error: parsedReq.error.issues[0]?.message ?? "Requ\xEAte d\u2019import en masse invalide."
      }
    };
  }
  const reqData = parsedReq.data;
  if (!canPerformBulkImport(params.roleCtx, reqData.language_id)) {
    return {
      statusCode: 403,
      payload: {
        error: "Acc\xE8s refus\xE9 : seuls un administrateur ou un responsable (steward) de la langue peuvent importer en masse."
      }
    };
  }
  const { data: langRow, error: langErr } = await params.userClient.from("languages").select("id, search_folding").eq("id", reqData.language_id).maybeSingle();
  if (langErr || !langRow) {
    return {
      statusCode: 404,
      payload: { error: "Langue introuvable." }
    };
  }
  const [{ data: catRows }, { data: existingRows }] = await Promise.all([
    params.userClient.from("categories").select("id, language_id, slug, name_fr, name_en, parent_id").eq("language_id", reqData.language_id),
    params.userClient.from("entries").select("id, language_id, headword, headword_folded, status").eq("language_id", reqData.language_id).limit(2e3)
  ]);
  const simulation = validateAndPrepareImportRows({
    rawRows: reqData.rows,
    mapping: reqData.mapping,
    languageId: reqData.language_id,
    searchFolding: langRow.search_folding ?? {},
    categories: catRows ?? [],
    existingEntries: (existingRows ?? []).map((e) => ({
      ...e,
      headword: typeof e.headword === "string" ? e.headword : null,
      needsTranscription: Boolean(e.needs_transcription),
      senses: [],
      audio_recordings: [],
      forms: []
    })),
    targetStatus: reqData.target_status,
    rejectExampleMarkers: true,
    skipDuplicates: reqData.skip_duplicates
  });
  if (reqData.dry_run) {
    return {
      statusCode: 200,
      payload: {
        dry_run: true,
        imported: 0,
        rejected: simulation.rejectedCount,
        totalRows: simulation.totalRows,
        validCount: simulation.validCount,
        duplicateCount: simulation.duplicateCount,
        rows: simulation.rows.map((r) => ({
          rowNumber: r.rowNumber,
          headword: r.headword,
          status: r.status,
          isDuplicate: r.isDuplicate,
          reason: r.reason
        }))
      }
    };
  }
  const service = params.serviceClientFactory();
  const finalReport = [];
  let importedCount = 0;
  for (const row of simulation.rows) {
    if (row.status !== "valid" || !row.entryInput) {
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: "rejected",
        isDuplicate: row.isDuplicate,
        reason: row.reason
      });
      continue;
    }
    try {
      assertNoExampleDataInProduction(row.entryInput, "supabase");
      const { data: insertedEntry, error: entryErr } = await service.from("entries").insert({
        language_id: row.entryInput.language_id,
        headword: row.entryInput.headword,
        ipa: row.entryInput.ipa ?? null,
        tone_notes: row.entryInput.tone_notes ?? null,
        entry_type: row.entryInput.entry_type,
        category_id: row.entryInput.category_id ?? null,
        variant: row.entryInput.variant ?? null,
        forms: row.entryInput.forms ?? [],
        notes: row.entryInput.notes ?? null,
        source: "import",
        status: reqData.target_status,
        created_by: params.actorId,
        validated_by: reqData.target_status === "validated" ? params.actorId : null
      }).select("id").single();
      if (entryErr || !insertedEntry) {
        throw new Error(entryErr?.message ?? "Insertion de l\u2019entr\xE9e impossible.");
      }
      for (const sense of row.entryInput.senses) {
        const { data: insertedSense, error: senseErr } = await service.from("senses").insert({
          entry_id: insertedEntry.id,
          position: sense.position,
          part_of_speech: sense.part_of_speech ?? null,
          usage_notes: sense.usage_notes ?? null
        }).select("id").single();
        if (senseErr || !insertedSense) {
          throw new Error(senseErr?.message ?? "Insertion du sens impossible.");
        }
        if (sense.translations.length > 0) {
          const { error: trErr } = await service.from("translations").insert(
            sense.translations.map((tr) => ({
              sense_id: insertedSense.id,
              lang_code: tr.lang_code,
              text: tr.text,
              is_primary: tr.is_primary
            }))
          );
          if (trErr) {
            throw new Error(trErr.message);
          }
        }
        if (sense.examples && sense.examples.length > 0) {
          const { error: exErr } = await service.from("examples").insert(
            sense.examples.map((ex) => ({
              sense_id: insertedSense.id,
              text_source: ex.text_source,
              text_fr: ex.text_fr,
              text_en: ex.text_en ?? null
            }))
          );
          if (exErr) {
            throw new Error(exErr.message);
          }
        }
      }
      importedCount += 1;
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: "valid",
        isDuplicate: row.isDuplicate
      });
    } catch (err) {
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: "rejected",
        isDuplicate: row.isDuplicate,
        reason: err instanceof Error ? err.message : "Erreur lors de l\u2019insertion en base."
      });
    }
  }
  const rejectedCount = finalReport.filter((r) => r.status === "rejected").length;
  const { data: batchRow } = await service.from("import_batches").insert({
    language_id: reqData.language_id,
    filename: reqData.filename,
    total_rows: simulation.totalRows,
    imported: importedCount,
    rejected: rejectedCount,
    target_status: reqData.target_status,
    report: finalReport,
    created_by: params.actorId
  }).select("id").maybeSingle();
  return {
    statusCode: 201,
    payload: {
      dry_run: false,
      batchId: batchRow?.id ?? null,
      imported: importedCount,
      rejected: rejectedCount,
      totalRows: simulation.totalRows,
      duplicateCount: simulation.duplicateCount,
      rows: finalReport
    }
  };
}

// server/moderation.ts
import { z as z3 } from "zod";
init_unicode();
var moderationDecisionSchema = z3.object({
  decision: z3.enum(["approved", "rejected"]),
  comment: z3.string().trim().max(500).optional()
});
var moderateEntryRequestSchema = moderationDecisionSchema.extend({
  entry_id: z3.string().min(1)
});
var moderateAudioRequestSchema = moderationDecisionSchema.extend({
  audio_id: z3.string().min(1)
});
var transcribeEntryRequestSchema = z3.object({
  entry_id: z3.string().min(1),
  headword: z3.string().trim().min(1, "L\u2019\xE9criture du mot est requise.").max(200),
  tone_notes: z3.string().trim().max(200).nullable().optional(),
  ipa: z3.string().trim().max(200).nullable().optional(),
  comment: z3.string().trim().max(500).optional()
});
var updateGlobalRoleRequestSchema = z3.object({
  target_user_id: z3.string().min(1),
  global_role: z3.enum(["visitor", "contributor", "moderator", "admin"])
});
async function executeEntryModeration(params) {
  const parsed = moderateEntryRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error: parsed.error.issues[0]?.message ?? "Requ\xEAte de mod\xE9ration d\u2019entr\xE9e invalide."
      }
    };
  }
  const { entry_id, decision, comment } = parsed.data;
  if (decision === "rejected" && (!comment || comment.trim().length < 3)) {
    return {
      statusCode: 400,
      payload: {
        error: "Un commentaire explicatif (3 caract\xE8res minimum) est requis pour un rejet."
      }
    };
  }
  const { data: entryRow, error: entryErr } = await params.userClient.from("entries").select("id, language_id, status, headword, needs_transcription").eq("id", entry_id).maybeSingle();
  if (entryErr || !entryRow) {
    return { statusCode: 404, payload: { error: "Entr\xE9e introuvable." } };
  }
  if (!isLanguageStaff(params.roleCtx, entryRow.language_id, [
    "moderator",
    "steward"
  ])) {
    return {
      statusCode: 403,
      payload: {
        error: "Acc\xE8s refus\xE9 : r\xF4le mod\xE9rateur ou responsable requis pour cette langue."
      }
    };
  }
  if (decision === "approved" && (entryRow.needs_transcription || !entryRow.headword)) {
    return {
      statusCode: 400,
      payload: {
        error: "Impossible de publier une entr\xE9e sans mot \xE9crit."
      }
    };
  }
  const nextStatus = decision === "approved" ? "validated" : "rejected";
  const { data: updatedEntry, error: updateErr } = await params.userClient.from("entries").update({
    status: nextStatus,
    validated_by: decision === "approved" ? params.actorId : null,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", entry_id).select("*").single();
  if (updateErr || !updatedEntry) {
    return {
      statusCode: 500,
      payload: { error: "Impossible de mettre \xE0 jour le statut de l\u2019entr\xE9e." }
    };
  }
  const { data: reviewRow, error: reviewErr } = await params.userClient.from("reviews").insert({
    target_type: "entry",
    target_id: entry_id,
    reviewer_id: params.actorId,
    decision,
    comment: comment?.trim() || null
  }).select("*").single();
  if (reviewErr) {
    return {
      statusCode: 500,
      payload: { error: "Entr\xE9e mise \xE0 jour, mais \xE9chec du journal de r\xE9vision." }
    };
  }
  return {
    statusCode: 200,
    payload: {
      entry: updatedEntry,
      review: reviewRow
    }
  };
}
async function executeAudioModeration(params) {
  const parsed = moderateAudioRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error: parsed.error.issues[0]?.message ?? "Requ\xEAte de mod\xE9ration audio invalide."
      }
    };
  }
  const { audio_id, decision, comment } = parsed.data;
  if (decision === "rejected" && (!comment || comment.trim().length < 3)) {
    return {
      statusCode: 400,
      payload: {
        error: "Un motif de rejet (3 caract\xE8res minimum) est requis pour un audio."
      }
    };
  }
  const { data: audioRow, error: audioErr } = await params.userClient.from("audio_recordings").select("id, entry_id, bucket_name, storage_path, mime_type, status").eq("id", audio_id).maybeSingle();
  if (audioErr || !audioRow) {
    return {
      statusCode: 404,
      payload: { error: "Enregistrement audio introuvable." }
    };
  }
  const { data: parentEntry, error: entryErr } = await params.userClient.from("entries").select("id, language_id").eq("id", audioRow.entry_id).maybeSingle();
  if (entryErr || !parentEntry) {
    return {
      statusCode: 404,
      payload: { error: "Entr\xE9e parente introuvable." }
    };
  }
  if (!isLanguageStaff(params.roleCtx, parentEntry.language_id, [
    "moderator",
    "steward"
  ])) {
    return {
      statusCode: 403,
      payload: {
        error: "Acc\xE8s refus\xE9 : r\xF4le mod\xE9rateur ou responsable requis pour mod\xE9rer cet audio."
      }
    };
  }
  let nextBucket = audioRow.bucket_name;
  const nextStatus = decision === "approved" ? "validated" : "rejected";
  if (decision === "approved" && audioRow.bucket_name === "audio-pending") {
    const service = params.serviceClientFactory();
    const { data: downloadedBlob, error: dlErr } = await service.storage.from("audio-pending").download(audioRow.storage_path);
    if (dlErr || !downloadedBlob) {
      return {
        statusCode: 500,
        payload: {
          error: "Impossible de lire le fichier audio en attente pour promotion."
        }
      };
    }
    const arrayBuffer = await downloadedBlob.arrayBuffer();
    const { error: upErr } = await service.storage.from("audio-validated").upload(audioRow.storage_path, Buffer.from(arrayBuffer), {
      contentType: audioRow.mime_type.split(";")[0].trim(),
      upsert: true
    });
    if (upErr) {
      return {
        statusCode: 500,
        payload: {
          error: "\xC9chec de copie vers le bucket public audio-validated."
        }
      };
    }
    await service.storage.from("audio-pending").remove([audioRow.storage_path]);
    nextBucket = "audio-validated";
  }
  const { data: updatedAudio, error: updateErr } = await params.userClient.from("audio_recordings").update({
    status: nextStatus,
    bucket_name: nextBucket
  }).eq("id", audio_id).select("*").single();
  if (updateErr || !updatedAudio) {
    return {
      statusCode: 500,
      payload: { error: "Impossible de mettre \xE0 jour la fiche audio." }
    };
  }
  const { data: reviewRow, error: reviewErr } = await params.userClient.from("reviews").insert({
    target_type: "audio",
    target_id: audio_id,
    reviewer_id: params.actorId,
    decision,
    comment: comment?.trim() || null
  }).select("*").single();
  if (reviewErr) {
    return {
      statusCode: 500,
      payload: { error: "Audio mis \xE0 jour, mais \xE9chec du journal de r\xE9vision." }
    };
  }
  return {
    statusCode: 200,
    payload: {
      recording: updatedAudio,
      review: reviewRow
    }
  };
}
async function executeEntryTranscription(params) {
  const parsed = transcribeEntryRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error: parsed.error.issues[0]?.message ?? "Requ\xEAte de transcription invalide."
      }
    };
  }
  const { entry_id, headword, tone_notes, ipa, comment } = parsed.data;
  const normalizedHeadword = normalizeNFC(headword);
  if (!normalizedHeadword) {
    return {
      statusCode: 400,
      payload: { error: "L\u2019\xE9criture du mot est requise." }
    };
  }
  if (containsExampleMarker(normalizedHeadword) || containsExampleMarker(tone_notes) || containsExampleMarker(ipa)) {
    return {
      statusCode: 400,
      payload: {
        error: "Op\xE9ration bloqu\xE9e : les donn\xE9es factices [EXEMPLE] ne sont pas autoris\xE9es en production."
      }
    };
  }
  const { data: entryRow, error: entryErr } = await params.userClient.from("entries").select("id, language_id, status, needs_transcription").eq("id", entry_id).maybeSingle();
  if (entryErr || !entryRow) {
    return { statusCode: 404, payload: { error: "Entr\xE9e introuvable." } };
  }
  if (!isLanguageStaff(params.roleCtx, entryRow.language_id, [
    "moderator",
    "steward"
  ])) {
    return {
      statusCode: 403,
      payload: {
        error: "Acc\xE8s refus\xE9 : r\xF4le mod\xE9rateur ou responsable requis pour transcrire cette langue."
      }
    };
  }
  if (entryRow.status === "validated" && !entryRow.needs_transcription) {
    return {
      statusCode: 400,
      payload: { error: "Cette entr\xE9e est d\xE9j\xE0 valid\xE9e." }
    };
  }
  const { data: audioRows, error: audioFetchErr } = await params.userClient.from("audio_recordings").select("id, status").eq("entry_id", entry_id);
  if (audioFetchErr || !audioRows || audioRows.length === 0) {
    return {
      statusCode: 400,
      payload: {
        error: "Au moins un enregistrement audio est requis pour transcrire cette entr\xE9e."
      }
    };
  }
  const reviewComment = comment?.trim() || "Transcription et validation";
  for (const audio of audioRows) {
    if (audio.status === "pending") {
      const audioRes = await executeAudioModeration({
        userClient: params.userClient,
        serviceClientFactory: params.serviceClientFactory,
        actorId: params.actorId,
        roleCtx: params.roleCtx,
        body: {
          audio_id: audio.id,
          decision: "approved",
          comment: reviewComment
        }
      });
      if (audioRes.statusCode !== 200) {
        return audioRes;
      }
    }
  }
  const nextIpa = ipa && ipa.trim() ? normalizeNFC(ipa) : null;
  const nextToneNotes = tone_notes && tone_notes.trim() ? normalizeNFC(tone_notes) : null;
  const { data: updatedEntry, error: updateErr } = await params.userClient.from("entries").update({
    headword: normalizedHeadword,
    needs_transcription: false,
    status: "validated",
    validated_by: params.actorId,
    ipa: nextIpa,
    tone_notes: nextToneNotes,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", entry_id).select("*").single();
  if (updateErr || !updatedEntry) {
    return {
      statusCode: 500,
      payload: { error: "Impossible de mettre \xE0 jour l\u2019entr\xE9e transcrite." }
    };
  }
  const { data: reviewRow, error: reviewErr } = await params.userClient.from("reviews").insert({
    target_type: "entry",
    target_id: entry_id,
    reviewer_id: params.actorId,
    decision: "approved",
    comment: reviewComment
  }).select("*").single();
  if (reviewErr) {
    return {
      statusCode: 500,
      payload: {
        error: "Entr\xE9e transcrite, mais \xE9chec du journal de r\xE9vision."
      }
    };
  }
  return {
    statusCode: 200,
    payload: {
      entry: updatedEntry,
      review: reviewRow
    }
  };
}
async function executeGlobalRoleUpdate(params) {
  const parsed = updateGlobalRoleRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: { error: "Param\xE8tres de r\xF4le invalides." }
    };
  }
  if (!canChangeGlobalRole(
    { userId: params.actorId, globalRole: params.actorRole },
    parsed.data.target_user_id
  )) {
    return {
      statusCode: 403,
      payload: {
        error: "Op\xE9ration interdite : seul un administrateur peut modifier le r\xF4le d\u2019un tiers (jamais son propre r\xF4le)."
      }
    };
  }
  const { data: updated, error } = await params.userClient.from("profiles").update({ global_role: parsed.data.global_role }).eq("id", parsed.data.target_user_id).select("id, display_name, global_role").single();
  if (error || !updated) {
    return {
      statusCode: 500,
      payload: { error: error?.message ?? "Impossible de modifier le r\xF4le." }
    };
  }
  return { statusCode: 200, payload: { profile: updated } };
}

// server/opengraph.ts
function escapeHtmlAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function buildEntryOpenGraphMeta(entry, language, canonicalUrl, imageUrl = "/og-image.png") {
  if (!entry || entry.status !== "validated" || entry.needsTranscription || !entry.headword) {
    return {
      title: "MboaLang \u2014 Dictionnaire collaboratif multi-langues",
      description: "Plateforme lexicale collaborative pour documenter, pr\xE9server et partager les langues locales avec audio.",
      url: canonicalUrl,
      imageUrl
    };
  }
  const primaryTranslation = entry.senses[0]?.translations.find((t) => t.is_primary)?.text ?? entry.senses[0]?.translations[0]?.text ?? "";
  const langLabel = language ? `${language.name} (${language.native_name})` : "Dictionnaire";
  const partOfSpeech = entry.senses[0]?.part_of_speech ? ` (${entry.senses[0].part_of_speech})` : "";
  const title = `${entry.headword}${primaryTranslation ? ` \u2014 ${primaryTranslation}` : ""} | MboaLang`;
  const description = [
    `${langLabel}${partOfSpeech}`,
    primaryTranslation ? `Traduction : ${primaryTranslation}` : null,
    entry.ipa ? `API : ${entry.ipa}` : null
  ].filter(Boolean).join(" \xB7 ");
  return { title, description, url: canonicalUrl, imageUrl };
}
function injectOpenGraphIntoHtml(html, meta) {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(meta.url);
  const safeImage = escapeHtmlAttr(meta.imageUrl || "/og-image.png");
  let next = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${safeTitle}</title>`
  );
  next = next.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  next = next.replace(
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  next = next.replace(
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  if (/<meta\s+property="og:url"[\s\S]*?\/>/i.test(next)) {
    next = next.replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    );
  } else {
    next = next.replace(
      /<\/head>/i,
      `    <meta property="og:url" content="${safeUrl}" />
  </head>`
    );
  }
  if (/<meta\s+property="og:image"[\s\S]*?\/>/i.test(next)) {
    next = next.replace(
      /<meta\s+property="og:image"[\s\S]*?\/>/i,
      `<meta property="og:image" content="${safeImage}" />`
    );
  } else {
    next = next.replace(
      /<\/head>/i,
      `    <meta property="og:image" content="${safeImage}" />
  </head>`
    );
  }
  if (/<meta\s+name="twitter:image"[\s\S]*?\/>/i.test(next)) {
    next = next.replace(
      /<meta\s+name="twitter:image"[\s\S]*?\/>/i,
      `<meta name="twitter:image" content="${safeImage}" />`
    );
  } else {
    next = next.replace(
      /<\/head>/i,
      `    <meta name="twitter:image" content="${safeImage}" />
  </head>`
    );
  }
  return next;
}

// server/supabase.ts
import { createClient } from "@supabase/supabase-js";
var PRIVILEGED_OPERATIONS = [
  "bulk-import",
  "signed-pending-audio-url",
  "promote-audio-bucket",
  "rate-limit",
  "audio-upload"
];
function isServerSupabaseConfigured() {
  return Boolean(
    process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim()
  );
}
function extractBearerToken(headerValue) {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}
function createUserSupabaseClient(jwt) {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error("Supabase URL ou cl\xE9 anonyme manquante c\xF4t\xE9 serveur.");
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    }
  });
}
function createAnonSupabaseClient() {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error("Supabase URL ou cl\xE9 anonyme manquante c\xF4t\xE9 serveur.");
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}
function createPrivilegedServiceClient(operation) {
  if (!PRIVILEGED_OPERATIONS.includes(operation)) {
    throw new Error(`Op\xE9ration privil\xE9gi\xE9e non autoris\xE9e : ${String(operation)}`);
  }
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error(
      `Configuration serveur incompl\xE8te pour l'op\xE9ration ${operation}.`
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}
async function requireAuth(req, res, next) {
  if (!isServerSupabaseConfigured()) {
    res.status(503).json({
      error: "Supabase non configur\xE9 : route prot\xE9g\xE9e indisponible en aper\xE7u local."
    });
    return;
  }
  const jwt = extractBearerToken(req.header("Authorization"));
  if (!jwt) {
    res.status(401).json({ error: "Jeton d\u2019authentification manquant." });
    return;
  }
  try {
    const userClient = createUserSupabaseClient(jwt);
    const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
    if (userError || !userData.user) {
      res.status(401).json({ error: "Session invalide ou expir\xE9e." });
      return;
    }
    const { data: profile } = await userClient.from("profiles").select("display_name, global_role").eq("id", userData.user.id).maybeSingle();
    const { data: memberships } = await userClient.from("language_members").select("language_id, role").eq("user_id", userData.user.id);
    req.supabase = userClient;
    req.auth = {
      user: userData.user,
      jwt,
      globalRole: profile?.global_role ?? "contributor",
      displayName: profile?.display_name ?? userData.user.email ?? "",
      memberships: memberships ?? []
    };
    next();
  } catch {
    res.status(401).json({ error: "V\xE9rification du jeton impossible." });
  }
}

// server/rate-limit.ts
var localFallbackStore = /* @__PURE__ */ new Map();
function buildRateLimitKey(prefix, req) {
  const actor = req.auth?.user.id ?? req.ip ?? "anonymous";
  return `${prefix}:${actor}`;
}
async function consumeUpstashRateLimit(key, windowSeconds, maxRequests) {
  const url = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const bucket = Math.floor(Date.now() / 1e3 / windowSeconds);
  const redisKey = `rl:${key}:${bucket}`;
  const response = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, windowSeconds, "NX"]
    ])
  });
  if (!response.ok) {
    throw new Error("\xC9chec du stockage Upstash pour la limitation de d\xE9bit.");
  }
  const data = await response.json();
  const count = Number(data[0]?.result ?? 1);
  const resetAt = new Date((bucket + 1) * windowSeconds * 1e3).toISOString();
  return {
    allowed: count <= maxRequests,
    remaining: Math.max(0, maxRequests - count),
    resetAt,
    backend: "upstash"
  };
}
async function consumePostgresRateLimit(key, windowSeconds, maxRequests) {
  const client = createPrivilegedServiceClient("rate-limit");
  const { data, error } = await client.rpc("consume_rate_limit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max_requests: maxRequests
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error("\xC9chec de la limitation de d\xE9bit Postgres.");
  }
  const row = data[0];
  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    resetAt: row.reset_at,
    backend: "postgres"
  };
}
async function consumeSharedRateLimit(key, windowSeconds, maxRequests) {
  if (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()) {
    return consumeUpstashRateLimit(key, windowSeconds, maxRequests);
  }
  if (isServerSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return consumePostgresRateLimit(key, windowSeconds, maxRequests);
  }
  const now = Date.now();
  const windowMs = windowSeconds * 1e3;
  const existing = localFallbackStore.get(key);
  if (!existing || existing.windowStart + windowMs <= now) {
    localFallbackStore.set(key, { windowStart: now, count: 1 });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetAt: new Date(now + windowMs).toISOString(),
      backend: "local-preview"
    };
  }
  existing.count += 1;
  return {
    allowed: existing.count <= maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: new Date(existing.windowStart + windowMs).toISOString(),
    backend: "local-preview"
  };
}
function createRateLimitMiddleware(options) {
  return async (req, res, next) => {
    try {
      const key = buildRateLimitKey(options.prefix, req);
      const result = await consumeSharedRateLimit(
        key,
        options.windowSeconds,
        options.maxRequests
      );
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));
      res.setHeader("X-RateLimit-Reset", result.resetAt);
      if (!result.allowed) {
        res.status(429).json({
          error: "Trop de requ\xEAtes. Veuillez patienter avant de r\xE9essayer.",
          resetAt: result.resetAt
        });
        return;
      }
      next();
    } catch {
      res.status(503).json({
        error: "Service de limitation de d\xE9bit temporairement indisponible."
      });
    }
  };
}

// src/lib/lexicon/local-preview-repository.ts
init_unicode();
var EXAMPLE_LANGUAGES = [
  {
    id: "lang-exemple-1",
    code: "ex-1",
    name: "[EXEMPLE] Langue de d\xE9monstration",
    native_name: "[EXEMPLE] Parler local",
    country: "[EXEMPLE] Pays",
    region: "[EXEMPLE] R\xE9gion",
    description: "[EXEMPLE] Fiche factice utilis\xE9e uniquement en mode d\xE9monstration locale. Aucune donn\xE9e linguistique r\xE9elle n\u2019est stock\xE9e ici.",
    special_chars: ["\u025B", "\u0254", "\u014B", "\u0253", "\u0257", "\u0259", "\u0289", "\u0301", "\u0300", "\u0302", "\u030C", "\u0304"],
    search_folding: {},
    license: "CC BY-SA 4.0",
    status: "active"
  }
];
var EXAMPLE_CATEGORIES = [
  {
    id: "cat-exemple-1",
    language_id: "lang-exemple-1",
    slug: "exemple-categorie-1",
    name_fr: "[EXEMPLE] Cat\xE9gorie 1",
    name_en: "[EXEMPLE] Category 1",
    parent_id: null
  }
];
var INITIAL_EXAMPLE_ENTRIES = [
  {
    id: "entry-exemple-1",
    language_id: "lang-exemple-1",
    headword: normalizeNFC("[EXEMPLE] mot-1"),
    headword_folded: foldForSearch("[EXEMPLE] mot-1"),
    needsTranscription: false,
    ipa: null,
    tone_notes: "[EXEMPLE] note tonale fictive",
    entry_type: "word",
    category_id: "cat-exemple-1",
    variant: "[EXEMPLE] variante locale",
    forms: [{ label: "[EXEMPLE] pluriel", form: "[EXEMPLE] mots-1" }],
    notes: "[EXEMPLE] Entr\xE9e de d\xE9monstration pour valider le mod\xE8le multi-sens.",
    source: "cahier",
    status: "validated",
    created_by: "local-preview-user",
    validated_by: "local-preview-user",
    senses: [
      {
        id: "sense-exemple-1",
        entry_id: "entry-exemple-1",
        position: 1,
        part_of_speech: "[EXEMPLE] nom",
        usage_notes: null,
        translations: [
          {
            id: "tr-exemple-1",
            sense_id: "sense-exemple-1",
            lang_code: "fr",
            text: "[EXEMPLE] traduction fran\xE7aise 1",
            is_primary: true
          },
          {
            id: "tr-exemple-2",
            sense_id: "sense-exemple-1",
            lang_code: "en",
            text: "[EXEMPLE] english translation 1",
            is_primary: false
          }
        ],
        examples: [
          {
            id: "ex-exemple-1",
            sense_id: "sense-exemple-1",
            text_source: "[EXEMPLE] phrase exemple 1",
            text_fr: "[EXEMPLE] traduction phrase 1",
            text_en: null
          }
        ]
      }
    ],
    audio_recordings: [],
    created_at: "2026-12-10T00:00:00.000Z",
    updated_at: "2026-12-10T00:00:00.000Z"
  },
  {
    id: "entry-exemple-pending-1",
    language_id: "lang-exemple-1",
    headword: normalizeNFC("[EXEMPLE] proposition-1"),
    headword_folded: foldForSearch("[EXEMPLE] proposition-1"),
    needsTranscription: false,
    ipa: null,
    tone_notes: "[EXEMPLE] \xE0 relire par un mod\xE9rateur",
    entry_type: "word",
    category_id: "cat-exemple-1",
    variant: null,
    forms: [],
    notes: "[EXEMPLE] Contribution communautaire en attente de validation.",
    source: "communaut\xE9",
    status: "pending",
    created_by: "local-preview-contributor",
    validated_by: null,
    senses: [
      {
        id: "sense-exemple-pending-1",
        entry_id: "entry-exemple-pending-1",
        position: 1,
        part_of_speech: "[EXEMPLE] verbe",
        usage_notes: null,
        translations: [
          {
            id: "tr-exemple-pending-1",
            sense_id: "sense-exemple-pending-1",
            lang_code: "fr",
            text: "[EXEMPLE] action propos\xE9e 1",
            is_primary: true
          }
        ],
        examples: []
      }
    ],
    audio_recordings: [],
    created_at: "2026-12-10T01:00:00.000Z",
    updated_at: "2026-12-10T01:00:00.000Z"
  }
];
var PREVIEW_ACCOUNTS = [
  {
    user_id: "local-preview-user",
    display_name: "Responsable [EXEMPLE]",
    email: "admin@exemple.local"
  },
  {
    user_id: "local-preview-moderator",
    display_name: "Mod\xE9rateur [EXEMPLE]",
    email: "moderateur@exemple.local"
  },
  {
    user_id: "local-preview-contributor",
    display_name: "Contributeur [EXEMPLE]",
    email: "contributeur@exemple.local"
  }
];
function maskEmail(email) {
  const [localPart, domainPart] = email.split("@");
  if (!localPart || !domainPart) return "***";
  return `${localPart.slice(0, 1)}***@${domainPart}`;
}
var LocalPreviewRepository = class {
  constructor(seedEntries = INITIAL_EXAMPLE_ENTRIES) {
    this.mode = "local-preview";
    this.reviews = [];
    this.actor = {
      userId: "local-preview-user",
      globalRole: "admin",
      displayName: "Responsable [EXEMPLE]"
    };
    this.languages = [...EXAMPLE_LANGUAGES];
    this.categories = [...EXAMPLE_CATEGORIES];
    this.entries = seedEntries.map((entry) => structuredClone(entry));
    this.membersByLanguage = /* @__PURE__ */ new Map([
      [
        "lang-exemple-1",
        [
          {
            user_id: "local-preview-user",
            display_name: "Responsable [EXEMPLE]",
            email_masked: maskEmail("admin@exemple.local"),
            role: "steward"
          }
        ]
      ]
    ]);
  }
  setPreviewActor(actor) {
    this.actor = { ...actor };
  }
  getPreviewActor() {
    return { ...this.actor };
  }
  async listLanguages() {
    return structuredClone(
      this.languages.filter((lang) => lang.status === "active")
    );
  }
  async listManageableLanguages() {
    return structuredClone(
      [...this.languages].sort((a, b) => a.name.localeCompare(b.name))
    );
  }
  async createLanguage(input) {
    if (!this.actor.userId || this.actor.globalRole === "visitor") {
      throw new Error("Authentification requise pour proposer une langue.");
    }
    const parsed = createLanguageSchema.parse(input);
    const targetStatus = parsed.status ?? "draft";
    if (this.actor.globalRole !== "admin") {
      if (targetStatus !== "draft") {
        throw new Error(
          "Une nouvelle langue est d'abord envoy\xE9e en validation : seul un administrateur peut la publier"
        );
      }
      const userDraftCount = this.languages.filter(
        (l) => l.created_by === this.actor.userId && l.status === "draft"
      ).length;
      if (userDraftCount >= 3) {
        throw new Error("Tu as d\xE9j\xE0 3 langues en attente de validation");
      }
    }
    const duplicate = this.languages.some(
      (l) => l.code.toLowerCase() === parsed.code.toLowerCase()
    );
    if (duplicate) {
      throw new Error("Ce code est d\xE9j\xE0 utilis\xE9 par une autre langue.");
    }
    const account = PREVIEW_ACCOUNTS.find(
      (a) => a.user_id === this.actor.userId
    );
    const creatorName = account?.display_name ?? this.actor.displayName;
    const creatorEmailMasked = account ? maskEmail(account.email) : "u***@exemple.local";
    const lang = {
      id: `lang-${crypto.randomUUID()}`,
      code: parsed.code,
      name: parsed.name,
      native_name: normalizeNFC(parsed.native_name || "") || parsed.name,
      country: parsed.country,
      region: parsed.region,
      description: parsed.description ?? "",
      special_chars: parsed.special_chars ?? [],
      search_folding: parsed.search_folding ?? {},
      license: parsed.license ?? "CC BY-SA 4.0",
      status: targetStatus,
      created_by: this.actor.userId,
      created_by_name: creatorName
    };
    this.languages.push(lang);
    this.membersByLanguage.set(lang.id, [
      {
        user_id: this.actor.userId,
        display_name: creatorName,
        email_masked: creatorEmailMasked,
        role: "steward"
      }
    ]);
    return structuredClone(lang);
  }
  async updateLanguage(id, input) {
    const parsed = updateLanguageSchema.parse(input);
    const idx = this.languages.findIndex((l) => l.id === id);
    if (idx < 0) {
      throw new Error("Langue introuvable.");
    }
    const current = this.languages[idx];
    if (this.actor.globalRole !== "admin") {
      if (!this.actor.userId || this.actor.globalRole === "visitor") {
        throw new Error("Droits insuffisants pour modifier cette langue.");
      }
      if (parsed.status === "active" && current.status !== "active") {
        throw new Error("Seul un administrateur peut publier une langue");
      }
    }
    if (parsed.code !== void 0 && this.languages.some(
      (l) => l.id !== id && l.code.toLowerCase() === parsed.code.toLowerCase()
    )) {
      throw new Error("Ce code est d\xE9j\xE0 utilis\xE9 par une autre langue.");
    }
    const nextFolding = parsed.search_folding ?? current.search_folding;
    const updated = {
      ...current,
      code: parsed.code ?? current.code,
      name: parsed.name ?? current.name,
      native_name: parsed.native_name !== void 0 ? normalizeNFC(parsed.native_name) || parsed.name || current.name : current.native_name,
      country: parsed.country ?? current.country,
      region: parsed.region ?? current.region,
      description: parsed.description ?? current.description,
      special_chars: parsed.special_chars ?? current.special_chars,
      search_folding: nextFolding,
      license: parsed.license ?? current.license,
      status: parsed.status ?? current.status
    };
    this.languages[idx] = updated;
    if (parsed.search_folding !== void 0) {
      for (const entry of this.entries) {
        if (entry.language_id !== id) continue;
        entry.headword_folded = entry.headword ? foldForSearch(entry.headword, nextFolding) : "";
        for (const sense of entry.senses) {
          for (const tr of sense.translations) {
            tr.text_folded = foldForSearch(tr.text, nextFolding);
          }
        }
      }
    }
    return structuredClone(updated);
  }
  async listCategories(languageId) {
    return structuredClone(
      this.categories.filter((cat) => cat.language_id === languageId).sort((a, b) => a.name_fr.localeCompare(b.name_fr))
    );
  }
  async createCategory(input) {
    const parsed = createCategorySchema.parse(input);
    const nameFr = normalizeNFC(parsed.name_fr);
    const nameEn = normalizeNFC(parsed.name_en ?? "") || nameFr;
    const slug = parsed.slug ? slugifyCategoryName(parsed.slug) : slugifyCategoryName(nameFr);
    const duplicate = this.categories.some(
      (c) => c.language_id === parsed.language_id && c.slug === slug
    );
    if (duplicate) {
      throw new Error("Cette cat\xE9gorie existe d\xE9j\xE0 pour cette langue.");
    }
    const created = {
      id: `cat-${crypto.randomUUID()}`,
      language_id: parsed.language_id,
      slug,
      name_fr: nameFr,
      name_en: nameEn,
      parent_id: parsed.parent_id ?? null
    };
    this.categories.push(created);
    return structuredClone(created);
  }
  async updateCategory(id, input) {
    const parsed = updateCategorySchema.parse(input);
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx < 0) {
      throw new Error("Cat\xE9gorie introuvable.");
    }
    const current = this.categories[idx];
    const nextFr = parsed.name_fr !== void 0 ? normalizeNFC(parsed.name_fr) : current.name_fr;
    const nextEn = parsed.name_en !== void 0 ? normalizeNFC(parsed.name_en) || nextFr : current.name_en;
    const nextSlug = parsed.slug !== void 0 ? slugifyCategoryName(parsed.slug) : current.slug;
    const updated = {
      ...current,
      name_fr: nextFr,
      name_en: nextEn,
      slug: nextSlug,
      parent_id: parsed.parent_id !== void 0 ? parsed.parent_id : current.parent_id
    };
    this.categories[idx] = updated;
    return structuredClone(updated);
  }
  async countCategoryEntries(categoryId) {
    return this.entries.filter((e) => e.category_id === categoryId).length;
  }
  async deleteCategory(id) {
    this.categories = this.categories.filter((c) => c.id !== id);
    for (const entry of this.entries) {
      if (entry.category_id === id) {
        entry.category_id = null;
      }
    }
  }
  async listLanguageMembers(languageId) {
    return structuredClone(this.membersByLanguage.get(languageId) ?? []);
  }
  async addLanguageMemberByEmail(languageId, email, role) {
    const normalized = email.trim().toLowerCase();
    const account = PREVIEW_ACCOUNTS.find(
      (a) => a.email.toLowerCase() === normalized
    );
    if (!account) {
      throw new Error(
        "Aucun compte pour cet e-mail : la personne doit d'abord s'inscrire"
      );
    }
    const list = this.membersByLanguage.get(languageId) ?? [];
    const existingIdx = list.findIndex((m) => m.user_id === account.user_id);
    const nextMember = {
      user_id: account.user_id,
      display_name: account.display_name,
      email_masked: maskEmail(account.email),
      role
    };
    if (existingIdx >= 0) {
      list[existingIdx] = nextMember;
    } else {
      list.push(nextMember);
    }
    this.membersByLanguage.set(languageId, list);
  }
  async updateLanguageMemberRole(languageId, userId, role) {
    const list = this.membersByLanguage.get(languageId) ?? [];
    const idx = list.findIndex((m) => m.user_id === userId);
    if (idx < 0) {
      throw new Error("Membre introuvable.");
    }
    if (list[idx].role === "steward" && role !== "steward") {
      const stewardCount = list.filter((m) => m.role === "steward").length;
      if (stewardCount <= 1) {
        throw new Error(
          "Impossible de retirer le dernier responsable de la langue."
        );
      }
    }
    list[idx] = { ...list[idx], role };
    this.membersByLanguage.set(languageId, list);
  }
  async removeLanguageMember(languageId, userId) {
    const list = this.membersByLanguage.get(languageId) ?? [];
    const target = list.find((m) => m.user_id === userId);
    if (target?.role === "steward") {
      const stewardCount = list.filter((m) => m.role === "steward").length;
      if (stewardCount <= 1) {
        throw new Error(
          "Impossible de retirer le dernier responsable de la langue."
        );
      }
    }
    this.membersByLanguage.set(
      languageId,
      list.filter((m) => m.user_id !== userId)
    );
  }
  async searchEntries(options) {
    const lang = this.languages.find((l) => l.id === options.languageId);
    const folding = lang?.search_folding ?? {};
    const filtered = this.entries.filter((entry) => {
      if (entry.language_id !== options.languageId) return false;
      if (!options.includeNonValidated && (entry.status !== "validated" || entry.needsTranscription || entry.headword === null)) {
        return false;
      }
      if (options.categoryId && entry.category_id !== options.categoryId) {
        return false;
      }
      if (options.letter) {
        if (!entry.headword) return false;
        const first = foldForSearch(entry.headword.slice(0, 1), folding);
        if (first !== foldForSearch(options.letter, folding)) return false;
      }
      return true;
    });
    const { rankAndFilterEntries: rankAndFilterEntries2 } = await Promise.resolve().then(() => (init_search(), search_exports));
    return structuredClone(
      options.query ? rankAndFilterEntries2(filtered, options.query, folding) : filtered.sort(
        (a, b) => (a.headword ?? "").localeCompare(b.headword ?? "")
      )
    );
  }
  async getEntryById(id) {
    const found = this.entries.find((e) => e.id === id) ?? null;
    return found ? structuredClone(found) : null;
  }
  async createEntry(input) {
    const parsed = createEntrySchema.parse(input);
    const lang = this.languages.find((l) => l.id === parsed.language_id);
    if (parsed.status === "validated" && (parsed.needsTranscription || parsed.headword === null)) {
      throw new Error("Impossible de publier une entr\xE9e sans mot \xE9crit.");
    }
    if (parsed.status === "validated" && this.actor.globalRole !== "admin" && lang?.status !== "active") {
      throw new Error(
        "Une langue en attente de validation ne peut pas recevoir d'entr\xE9es publi\xE9es directement par un non-administrateur."
      );
    }
    const folding = lang?.search_folding ?? {};
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const entryId = `entry-${crypto.randomUUID()}`;
    const entry = {
      id: entryId,
      language_id: parsed.language_id,
      headword: parsed.headword,
      headword_folded: parsed.headword ? foldForSearch(parsed.headword, folding) : "",
      needsTranscription: parsed.needsTranscription,
      ipa: parsed.ipa ?? null,
      tone_notes: parsed.tone_notes ?? null,
      entry_type: parsed.entry_type,
      category_id: parsed.category_id ?? null,
      variant: parsed.variant ?? null,
      forms: parsed.forms ?? [],
      notes: parsed.notes ?? null,
      source: parsed.source,
      status: parsed.status ?? "pending",
      created_by: "local-preview-user",
      validated_by: parsed.status === "validated" ? "local-preview-user" : null,
      senses: parsed.senses.map((sense, idx) => {
        const senseId = `sense-${entryId}-${idx + 1}`;
        return {
          id: senseId,
          entry_id: entryId,
          position: sense.position,
          part_of_speech: sense.part_of_speech ?? null,
          usage_notes: sense.usage_notes ?? null,
          translations: sense.translations.map((tr, tIdx) => ({
            id: `tr-${senseId}-${tIdx + 1}`,
            sense_id: senseId,
            lang_code: tr.lang_code,
            text: tr.text,
            text_folded: foldForSearch(tr.text, folding),
            is_primary: tr.is_primary
          })),
          examples: (sense.examples ?? []).map((ex, eIdx) => ({
            id: `ex-${senseId}-${eIdx + 1}`,
            sense_id: senseId,
            text_source: ex.text_source,
            text_fr: ex.text_fr,
            text_en: ex.text_en ?? null
          }))
        };
      }),
      audio_recordings: [],
      created_at: now,
      updated_at: now
    };
    this.entries.unshift(entry);
    return structuredClone(entry);
  }
  async deleteEntry(id) {
    this.entries = this.entries.filter((e) => e.id !== id);
  }
  async attachAudio(input) {
    const validated = audioUploadMetadataSchema.parse({
      entry_id: input.entry_id,
      speaker_name: input.speaker_name ?? null,
      duration_ms: input.duration_ms,
      file_size_bytes: input.blob.size,
      mime_type: input.mime_type,
      consent_given: input.consent_given,
      speaker_consent_confirmed: input.speaker_consent_confirmed,
      consent_at: input.consent_at,
      consent_version: input.consent_version
    });
    const target = this.entries.find((e) => e.id === validated.entry_id);
    if (!target) {
      throw new Error("Entr\xE9e introuvable pour y attacher cet audio.");
    }
    const publishDirectly = Boolean(input.publish_directly);
    const recording = {
      id: `audio-${crypto.randomUUID()}`,
      entry_id: validated.entry_id,
      bucket_name: publishDirectly ? "audio-validated" : "audio-pending",
      storage_path: `local-preview/${validated.entry_id}/${Date.now()}.webm`,
      speaker_name: validated.speaker_name ?? null,
      duration_ms: validated.duration_ms,
      file_size_bytes: validated.file_size_bytes,
      mime_type: validated.mime_type,
      consent_given: true,
      consent_at: validated.consent_at ?? (/* @__PURE__ */ new Date()).toISOString(),
      consent_version: validated.consent_version ?? "v1.0-speaker-consent",
      speaker_consent_confirmed: true,
      status: publishDirectly ? "validated" : "pending",
      created_by: "local-preview-user",
      created_at: (/* @__PURE__ */ new Date()).toISOString(),
      preview_url: typeof URL !== "undefined" && typeof URL.createObjectURL === "function" ? URL.createObjectURL(input.blob) : void 0
    };
    target.audio_recordings.push(recording);
    return structuredClone(recording);
  }
  async moderateEntry(input) {
    if (input.decision === "rejected" && (!input.comment || input.comment.trim().length < 3)) {
      throw new Error(
        "Un commentaire explicatif (3 caract\xE8res minimum) est requis pour un rejet."
      );
    }
    const target = this.entries.find((e) => e.id === input.entryId);
    if (!target) {
      throw new Error("Entr\xE9e introuvable.");
    }
    if (input.decision === "approved" && (target.needsTranscription || target.headword === null)) {
      throw new Error("Impossible de publier une entr\xE9e sans mot \xE9crit.");
    }
    target.status = input.decision === "approved" ? "validated" : "rejected";
    target.validated_by = input.decision === "approved" ? "local-preview-moderator" : null;
    target.updated_at = (/* @__PURE__ */ new Date()).toISOString();
    this.reviews.unshift({
      id: `rev-${crypto.randomUUID()}`,
      target_type: "entry",
      target_id: target.id,
      reviewer_id: "local-preview-moderator",
      decision: input.decision,
      comment: input.comment?.trim() || null,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return structuredClone(target);
  }
  async moderateAudio(input) {
    if (input.decision === "rejected" && (!input.comment || input.comment.trim().length < 3)) {
      throw new Error(
        "Un motif de rejet (3 caract\xE8res minimum) est requis pour un audio."
      );
    }
    for (const entry of this.entries) {
      const rec = entry.audio_recordings.find((a) => a.id === input.audioId);
      if (rec) {
        rec.status = input.decision === "approved" ? "validated" : "rejected";
        if (input.decision === "approved") {
          rec.bucket_name = "audio-validated";
        }
        this.reviews.unshift({
          id: `rev-${crypto.randomUUID()}`,
          target_type: "audio",
          target_id: rec.id,
          reviewer_id: "local-preview-moderator",
          decision: input.decision,
          comment: input.comment?.trim() || null,
          created_at: (/* @__PURE__ */ new Date()).toISOString()
        });
        return structuredClone(rec);
      }
    }
    throw new Error("Enregistrement audio introuvable.");
  }
  async transcribeEntry(input) {
    const normalizedHeadword = normalizeNFC(input.headword ?? "");
    if (!normalizedHeadword) {
      throw new Error("L\u2019\xE9criture du mot est requise.");
    }
    const target = this.entries.find((e) => e.id === input.entryId);
    if (!target) {
      throw new Error("Entr\xE9e introuvable.");
    }
    if (target.audio_recordings.length === 0) {
      throw new Error(
        "Au moins un enregistrement audio est requis pour transcrire cette entr\xE9e."
      );
    }
    const reviewComment = input.comment?.trim() || "Transcription et validation";
    for (const rec of target.audio_recordings) {
      if (rec.status === "pending") {
        await this.moderateAudio({
          audioId: rec.id,
          decision: "approved",
          comment: reviewComment
        });
      }
    }
    const lang = this.languages.find((l) => l.id === target.language_id);
    const folding = lang?.search_folding ?? {};
    target.headword = normalizedHeadword;
    target.headword_folded = foldForSearch(normalizedHeadword, folding);
    target.needsTranscription = false;
    target.status = "validated";
    target.validated_by = "local-preview-moderator";
    if (input.toneNotes !== void 0) {
      target.tone_notes = input.toneNotes?.trim() ? normalizeNFC(input.toneNotes) : null;
    }
    if (input.ipa !== void 0) {
      target.ipa = input.ipa?.trim() ? normalizeNFC(input.ipa) : null;
    }
    target.updated_at = (/* @__PURE__ */ new Date()).toISOString();
    this.reviews.unshift({
      id: `rev-${crypto.randomUUID()}`,
      target_type: "entry",
      target_id: target.id,
      reviewer_id: "local-preview-moderator",
      decision: "approved",
      comment: reviewComment,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return structuredClone(target);
  }
  async getAdminStats(languageId) {
    const scoped = languageId ? this.entries.filter((e) => e.language_id === languageId) : this.entries;
    const validatedEntries = scoped.filter(
      (e) => e.status === "validated"
    ).length;
    const pendingEntries = scoped.filter((e) => e.status === "pending").length;
    const rejectedEntries = scoped.filter(
      (e) => e.status === "rejected"
    ).length;
    const entriesWithAudio = scoped.filter(
      (e) => e.audio_recordings.some((a) => a.status === "validated")
    ).length;
    let pendingAudioCount = 0;
    let validatedAudioCount = 0;
    for (const entry of scoped) {
      for (const rec of entry.audio_recordings) {
        if (rec.status === "pending") pendingAudioCount += 1;
        if (rec.status === "validated") validatedAudioCount += 1;
      }
    }
    return {
      totalEntries: scoped.length,
      validatedEntries,
      pendingEntries,
      rejectedEntries,
      entriesWithAudio,
      pendingAudioCount,
      validatedAudioCount,
      recentBatches: [],
      recentReviews: structuredClone(this.reviews.slice(0, 20))
    };
  }
};

// src/lib/lexicon/supabase-repository.ts
init_unicode();
var ENTRY_SELECT = `
  id, language_id, headword, headword_folded, needs_transcription, ipa, tone_notes,
  entry_type, category_id, variant, forms, notes, source, status,
  created_by, validated_by, created_at, updated_at,
  senses (
    id, entry_id, position, part_of_speech, usage_notes,
    translations (id, sense_id, lang_code, text, text_folded, is_primary),
    examples (id, sense_id, text_source, text_fr, text_en)
  ),
  audio_recordings (
    id, entry_id, bucket_name, storage_path, speaker_name,
    duration_ms, file_size_bytes, mime_type, consent_given,
    consent_at, consent_version, speaker_consent_confirmed,
    status, created_by, created_at
  )
`;
function normalizeEntryRow(raw) {
  const { needs_transcription, senses, forms, audio_recordings, ...rest } = raw;
  const typedSenses = Array.isArray(senses) ? senses : [];
  return {
    ...rest,
    headword: typeof rest.headword === "string" ? rest.headword : null,
    needsTranscription: Boolean(needs_transcription),
    forms: Array.isArray(forms) ? forms : [],
    senses: [...typedSenses].sort((a, b) => a.position - b.position),
    audio_recordings: Array.isArray(audio_recordings) ? audio_recordings : []
  };
}
var LANGUAGE_SELECT = "id, code, name, native_name, country, region, description, special_chars, search_folding, license, status, created_by";
var SupabaseLexiconRepository = class {
  constructor(client) {
    this.client = client;
    this.mode = "supabase";
  }
  async listLanguages() {
    const { data, error } = await this.client.from("languages").select(LANGUAGE_SELECT).eq("status", "active").order("name", { ascending: true });
    if (error) {
      throw new Error("Impossible de r\xE9cup\xE9rer la liste des langues.");
    }
    return data ?? [];
  }
  async listManageableLanguages() {
    const { data, error } = await this.client.from("languages").select(LANGUAGE_SELECT).order("name", { ascending: true });
    if (error) {
      throw new Error("Impossible de r\xE9cup\xE9rer la liste des langues.");
    }
    const languages = data ?? [];
    const creatorIds = Array.from(
      new Set(
        languages.map((l) => l.created_by).filter((id) => Boolean(id))
      )
    );
    if (creatorIds.length > 0) {
      try {
        const { data: profileRows } = await this.client.from("profiles").select("id, display_name").in("id", creatorIds);
        if (Array.isArray(profileRows) && profileRows.length > 0) {
          const nameById = new Map(
            profileRows.map(
              (p) => [p.id, p.display_name]
            )
          );
          return languages.map((lang) => ({
            ...lang,
            created_by_name: lang.created_by ? nameById.get(lang.created_by) ?? null : null
          }));
        }
      } catch {
      }
    }
    return languages;
  }
  async createLanguage(input) {
    const parsed = createLanguageSchema.parse(input);
    assertNoExampleDataInProduction(parsed, "supabase");
    const nativeName = normalizeNFC(parsed.native_name || "") || parsed.name;
    const { data, error } = await this.client.from("languages").insert({
      code: parsed.code,
      name: parsed.name,
      native_name: nativeName,
      country: parsed.country,
      region: parsed.region,
      description: parsed.description ?? "",
      special_chars: parsed.special_chars ?? [],
      search_folding: parsed.search_folding ?? {},
      license: parsed.license ?? "CC BY-SA 4.0",
      status: parsed.status ?? "draft"
    }).select(LANGUAGE_SELECT).single();
    if (error || !data) {
      if (error?.code === "23505") {
        throw new Error("Ce code est d\xE9j\xE0 utilis\xE9 par une autre langue.");
      }
      if (error?.code === "42501") {
        throw new Error("Droits insuffisants pour cr\xE9er une langue.");
      }
      throw new Error(error?.message || "Impossible de cr\xE9er la langue.");
    }
    return data;
  }
  async updateLanguage(id, input) {
    const parsed = updateLanguageSchema.parse(input);
    assertNoExampleDataInProduction(parsed, "supabase");
    const patch = {};
    if (parsed.code !== void 0) patch.code = parsed.code;
    if (parsed.name !== void 0) patch.name = parsed.name;
    if (parsed.native_name !== void 0) {
      patch.native_name = normalizeNFC(parsed.native_name) || parsed.name || "";
    }
    if (parsed.country !== void 0) patch.country = parsed.country;
    if (parsed.region !== void 0) patch.region = parsed.region;
    if (parsed.description !== void 0) patch.description = parsed.description;
    if (parsed.special_chars !== void 0) {
      patch.special_chars = parsed.special_chars;
    }
    if (parsed.search_folding !== void 0) {
      patch.search_folding = parsed.search_folding;
    }
    if (parsed.license !== void 0) patch.license = parsed.license;
    if (parsed.status !== void 0) patch.status = parsed.status;
    const { data, error } = await this.client.from("languages").update(patch).eq("id", id).select(LANGUAGE_SELECT).single();
    if (error || !data) {
      if (error?.code === "23505") {
        throw new Error("Ce code est d\xE9j\xE0 utilis\xE9 par une autre langue.");
      }
      if (error?.code === "42501") {
        throw new Error("Droits insuffisants pour modifier cette langue.");
      }
      throw new Error(error?.message || "Impossible de modifier la langue.");
    }
    return data;
  }
  async listCategories(languageId) {
    const { data, error } = await this.client.from("categories").select("id, language_id, slug, name_fr, name_en, parent_id").eq("language_id", languageId).order("name_fr", { ascending: true });
    if (error) {
      throw new Error("Impossible de r\xE9cup\xE9rer les cat\xE9gories.");
    }
    return data ?? [];
  }
  async createCategory(input) {
    const parsed = createCategorySchema.parse(input);
    const nameFr = normalizeNFC(parsed.name_fr);
    const nameEn = normalizeNFC(parsed.name_en ?? "") || nameFr;
    const slug = parsed.slug ? slugifyCategoryName(parsed.slug) : slugifyCategoryName(nameFr);
    assertNoExampleDataInProduction(
      { name_fr: nameFr, name_en: nameEn, slug },
      "supabase"
    );
    const { data, error } = await this.client.from("categories").insert({
      language_id: parsed.language_id,
      slug,
      name_fr: nameFr,
      name_en: nameEn,
      parent_id: parsed.parent_id ?? null
    }).select("id, language_id, slug, name_fr, name_en, parent_id").single();
    if (error || !data) {
      if (error?.code === "23505") {
        throw new Error("Cette cat\xE9gorie existe d\xE9j\xE0 pour cette langue.");
      }
      if (error?.code === "42501") {
        throw new Error("Droits insuffisants pour cr\xE9er une cat\xE9gorie.");
      }
      throw new Error(error?.message || "Impossible de cr\xE9er la cat\xE9gorie.");
    }
    return data;
  }
  async updateCategory(id, input) {
    const parsed = updateCategorySchema.parse(input);
    assertNoExampleDataInProduction(parsed, "supabase");
    const patch = {};
    if (parsed.name_fr !== void 0) {
      patch.name_fr = normalizeNFC(parsed.name_fr);
    }
    if (parsed.name_en !== void 0) {
      const trimmedEn = normalizeNFC(parsed.name_en);
      patch.name_en = trimmedEn || (typeof patch.name_fr === "string" ? patch.name_fr : "");
    }
    if (parsed.slug !== void 0) {
      patch.slug = slugifyCategoryName(parsed.slug);
    }
    if (parsed.parent_id !== void 0) {
      patch.parent_id = parsed.parent_id;
    }
    const { data, error } = await this.client.from("categories").update(patch).eq("id", id).select("id, language_id, slug, name_fr, name_en, parent_id").single();
    if (error || !data) {
      if (error?.code === "23505") {
        throw new Error("Une cat\xE9gorie avec ce nom existe d\xE9j\xE0.");
      }
      throw new Error(error?.message || "Impossible de renommer la cat\xE9gorie.");
    }
    return data;
  }
  async countCategoryEntries(categoryId) {
    const { count, error } = await this.client.from("entries").select("id", { count: "exact", head: true }).eq("category_id", categoryId);
    if (error) {
      throw new Error("Impossible de compter les mots li\xE9s \xE0 cette cat\xE9gorie.");
    }
    return count ?? 0;
  }
  async deleteCategory(id) {
    const { error } = await this.client.from("categories").delete().eq("id", id);
    if (error) {
      if (error.code === "42501") {
        throw new Error("Droits insuffisants pour supprimer cette cat\xE9gorie.");
      }
      throw new Error(error.message || "Impossible de supprimer la cat\xE9gorie.");
    }
  }
  async listLanguageMembers(languageId) {
    const { data, error } = await this.client.rpc("list_language_members", {
      p_language_id: languageId
    });
    if (error) {
      throw new Error(
        error.message || "Impossible de charger les responsables de la langue."
      );
    }
    return data ?? [];
  }
  async addLanguageMemberByEmail(languageId, email, role) {
    const { error } = await this.client.rpc("add_language_member_by_email", {
      p_language_id: languageId,
      p_email: email.trim(),
      p_role: role
    });
    if (error) {
      throw new Error(error.message || "Impossible d\u2019ajouter ce membre.");
    }
  }
  async updateLanguageMemberRole(languageId, userId, role) {
    if (role !== "steward") {
      const members = await this.listLanguageMembers(languageId);
      const target = members.find((m) => m.user_id === userId);
      const stewardCount = members.filter((m) => m.role === "steward").length;
      if (target?.role === "steward" && stewardCount <= 1) {
        throw new Error(
          "Impossible de retirer le dernier responsable de la langue."
        );
      }
    }
    const { error } = await this.client.from("language_members").update({ role }).eq("language_id", languageId).eq("user_id", userId);
    if (error) {
      throw new Error(error.message || "Impossible de modifier le r\xF4le.");
    }
  }
  async removeLanguageMember(languageId, userId) {
    const members = await this.listLanguageMembers(languageId);
    const target = members.find((m) => m.user_id === userId);
    const stewardCount = members.filter((m) => m.role === "steward").length;
    if (target?.role === "steward" && stewardCount <= 1) {
      throw new Error(
        "Impossible de retirer le dernier responsable de la langue."
      );
    }
    const { error } = await this.client.from("language_members").delete().eq("language_id", languageId).eq("user_id", userId);
    if (error) {
      throw new Error(error.message || "Impossible de retirer ce membre.");
    }
  }
  async searchEntries(options) {
    if (!options.includeNonValidated && (options.query || options.letter)) {
      const { data: rpcRows, error: rpcErr } = await this.client.rpc(
        "search_dictionary",
        {
          p_language_id: options.languageId,
          p_query: options.query ? normalizeNFC(options.query) : null,
          p_category_id: options.categoryId ?? null,
          p_letter: options.letter ? normalizeNFC(options.letter) : null,
          p_limit: 80
        }
      );
      if (!rpcErr && Array.isArray(rpcRows)) {
        const orderedIds = rpcRows.map(
          (r) => r.entry_id
        );
        if (orderedIds.length === 0) return [];
        const { data: fullRows, error: fullErr } = await this.client.from("entries").select(ENTRY_SELECT).in("id", orderedIds);
        if (!fullErr && Array.isArray(fullRows)) {
          const normalizedRows = fullRows.map(normalizeEntryRow).filter(
            (e) => options.includeNonValidated || !e.needsTranscription && e.headword !== null
          );
          const map = new Map(normalizedRows.map((e) => [e.id, e]));
          return orderedIds.map((id) => map.get(id)).filter((e) => Boolean(e));
        }
      }
    }
    let query = this.client.from("entries").select(ENTRY_SELECT).eq("language_id", options.languageId);
    if (!options.includeNonValidated) {
      query = query.eq("status", "validated").eq("needs_transcription", false).not("headword", "is", null);
    }
    if (options.categoryId) {
      query = query.eq("category_id", options.categoryId);
    }
    const { data, error } = await query.order("headword", { ascending: true, nullsFirst: false }).limit(options.includeNonValidated ? 500 : 100);
    if (error) {
      throw new Error("Erreur lors de la recherche dans le dictionnaire.");
    }
    const entries = (data ?? []).map(
      normalizeEntryRow
    );
    const qRaw = options.query ? normalizeNFC(options.query) : "";
    if (!qRaw && !options.letter) {
      return entries;
    }
    const { data: langRow } = await this.client.from("languages").select("search_folding").eq("id", options.languageId).maybeSingle();
    const folding = langRow?.search_folding ?? {};
    const byLetter = options.letter ? entries.filter(
      (entry) => Boolean(entry.headword) && foldForSearch(entry.headword.slice(0, 1), folding) === foldForSearch(options.letter, folding)
    ) : entries;
    if (!qRaw) return byLetter;
    const { rankAndFilterEntries: rankAndFilterEntries2 } = await Promise.resolve().then(() => (init_search(), search_exports));
    return rankAndFilterEntries2(byLetter, qRaw, folding);
  }
  async getEntryById(id) {
    const { data, error } = await this.client.from("entries").select(ENTRY_SELECT).eq("id", id).maybeSingle();
    if (error) {
      throw new Error("Impossible de charger l\u2019entr\xE9e.");
    }
    return data ? normalizeEntryRow(data) : null;
  }
  async createEntry(input) {
    const parsed = createEntrySchema.parse(input);
    assertNoExampleDataInProduction(parsed, "supabase");
    const {
      data: { user },
      error: authErr
    } = await this.client.auth.getUser();
    if (authErr || !user) {
      throw new Error("Authentification requise pour cr\xE9er une entr\xE9e.");
    }
    const { data: insertedEntry, error: entryError } = await this.client.from("entries").insert({
      language_id: parsed.language_id,
      headword: parsed.headword,
      needs_transcription: parsed.needsTranscription,
      ipa: parsed.ipa ?? null,
      tone_notes: parsed.tone_notes ?? null,
      entry_type: parsed.entry_type,
      category_id: parsed.category_id ?? null,
      variant: parsed.variant ?? null,
      forms: parsed.forms ?? [],
      notes: parsed.notes ?? null,
      source: parsed.source,
      status: parsed.status ?? "pending",
      created_by: user.id
    }).select("id").single();
    if (entryError || !insertedEntry) {
      throw new Error("\xC9chec de cr\xE9ation de l\u2019entr\xE9e lexicale.");
    }
    for (const sense of parsed.senses) {
      const { data: insertedSense, error: senseErr } = await this.client.from("senses").insert({
        entry_id: insertedEntry.id,
        position: sense.position,
        part_of_speech: sense.part_of_speech ?? null,
        usage_notes: sense.usage_notes ?? null
      }).select("id").single();
      if (senseErr || !insertedSense) {
        throw new Error("\xC9chec de cr\xE9ation d\u2019un sens.");
      }
      if (sense.translations.length > 0) {
        const { error: trErr } = await this.client.from("translations").insert(
          sense.translations.map((tr) => ({
            sense_id: insertedSense.id,
            lang_code: tr.lang_code,
            text: tr.text,
            is_primary: tr.is_primary
          }))
        );
        if (trErr) {
          throw new Error("\xC9chec d\u2019enregistrement des traductions.");
        }
      }
      if (sense.examples && sense.examples.length > 0) {
        const { error: exErr } = await this.client.from("examples").insert(
          sense.examples.map((ex) => ({
            sense_id: insertedSense.id,
            text_source: ex.text_source,
            text_fr: ex.text_fr,
            text_en: ex.text_en ?? null
          }))
        );
        if (exErr) {
          throw new Error("\xC9chec d\u2019enregistrement des exemples.");
        }
      }
    }
    const created = await this.getEntryById(insertedEntry.id);
    if (!created) {
      throw new Error("Entr\xE9e cr\xE9\xE9e introuvable apr\xE8s insertion.");
    }
    return created;
  }
  async deleteEntry(id) {
    const { error } = await this.client.from("entries").delete().eq("id", id);
    if (error) {
      throw new Error("Impossible de supprimer l\u2019entr\xE9e.");
    }
  }
  async attachAudio(input) {
    assertNoExampleDataInProduction(
      { speaker_name: input.speaker_name ?? null },
      "supabase"
    );
    const {
      data: { session }
    } = await this.client.auth.getSession();
    const token = input.access_token ?? session?.access_token;
    if (!token) {
      throw new Error("Authentification requise pour t\xE9l\xE9verser un audio.");
    }
    const meta = {
      entry_id: input.entry_id,
      speaker_name: input.speaker_name ?? null,
      duration_ms: input.duration_ms,
      file_size_bytes: input.blob.size,
      mime_type: input.mime_type,
      consent_given: input.consent_given,
      speaker_consent_confirmed: input.speaker_consent_confirmed,
      consent_at: input.consent_at,
      consent_version: input.consent_version,
      publish_directly: Boolean(input.publish_directly)
    };
    const res = await fetch("/api/audio/upload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": input.mime_type.split(";")[0].trim(),
        "X-Audio-Meta": encodeURIComponent(JSON.stringify(meta))
      },
      body: input.blob
    });
    const data = await res.json();
    if (!res.ok || !data.recording) {
      throw new Error(data.error ?? "\xC9chec de l\u2019envoi audio.");
    }
    return data.recording;
  }
  async moderateEntry(input) {
    const {
      data: { session }
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error("Authentification requise pour mod\xE9rer.");
    }
    const res = await fetch("/api/moderation/entry", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        entry_id: input.entryId,
        decision: input.decision,
        comment: input.comment
      })
    });
    const body = await res.json();
    if (!res.ok || !body.entry) {
      throw new Error(body.error ?? "\xC9chec de mod\xE9ration de l\u2019entr\xE9e.");
    }
    const full = await this.getEntryById(input.entryId);
    return full ?? normalizeEntryRow(body.entry);
  }
  async moderateAudio(input) {
    const {
      data: { session }
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error("Authentification requise pour mod\xE9rer un audio.");
    }
    const res = await fetch("/api/moderation/audio", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        audio_id: input.audioId,
        decision: input.decision,
        comment: input.comment
      })
    });
    const body = await res.json();
    if (!res.ok || !body.recording) {
      throw new Error(body.error ?? "\xC9chec de mod\xE9ration audio.");
    }
    return body.recording;
  }
  async transcribeEntry(input) {
    const {
      data: { session }
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error("Authentification requise pour transcrire et valider.");
    }
    const res = await fetch("/api/moderation/transcribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        entry_id: input.entryId,
        headword: input.headword,
        tone_notes: input.toneNotes ?? null,
        ipa: input.ipa ?? null,
        comment: input.comment
      })
    });
    const body = await res.json();
    if (!res.ok || !body.entry) {
      throw new Error(
        body.error ?? "\xC9chec de transcription et validation de l\u2019entr\xE9e."
      );
    }
    const full = await this.getEntryById(input.entryId);
    return full ?? normalizeEntryRow(body.entry);
  }
  async getAdminStats(languageId) {
    let entriesQuery = this.client.from("entries").select("id, status, audio_recordings(id, status)");
    if (languageId) {
      entriesQuery = entriesQuery.eq("language_id", languageId);
    }
    let batchesQuery = this.client.from("import_batches").select(
      "id, language_id, filename, total_rows, imported, rejected, target_status, created_by, created_at"
    ).order("created_at", { ascending: false }).limit(10);
    if (languageId) {
      batchesQuery = batchesQuery.eq("language_id", languageId);
    }
    const reviewsQuery = this.client.from("reviews").select("id, target_type, target_id, reviewer_id, decision, comment, created_at").order("created_at", { ascending: false }).limit(20);
    const [{ data: entryRows }, { data: batchRows }, { data: reviewRows }] = await Promise.all([entriesQuery, batchesQuery, reviewsQuery]);
    const rows = entryRows ?? [];
    let validatedEntries = 0;
    let pendingEntries = 0;
    let rejectedEntries = 0;
    let entriesWithAudio = 0;
    let pendingAudioCount = 0;
    let validatedAudioCount = 0;
    for (const row of rows) {
      if (row.status === "validated") validatedEntries += 1;
      if (row.status === "pending") pendingEntries += 1;
      if (row.status === "rejected") rejectedEntries += 1;
      const recs = row.audio_recordings ?? [];
      if (recs.some((r) => r.status === "validated")) {
        entriesWithAudio += 1;
      }
      for (const r of recs) {
        if (r.status === "pending") pendingAudioCount += 1;
        if (r.status === "validated") validatedAudioCount += 1;
      }
    }
    return {
      totalEntries: rows.length,
      validatedEntries,
      pendingEntries,
      rejectedEntries,
      entriesWithAudio,
      pendingAudioCount,
      validatedAudioCount,
      recentBatches: batchRows ?? [],
      recentReviews: reviewRows ?? []
    };
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
async function resolveEntryAndLanguage(entryId) {
  if (!isServerSupabaseConfigured()) {
    const preview = new LocalPreviewRepository();
    const entry2 = await preview.getEntryById(entryId);
    const langs2 = await preview.listLanguages();
    const language2 = entry2 ? langs2.find((l) => l.id === entry2.language_id) ?? null : null;
    return { entry: entry2, language: language2 };
  }
  const anon = createAnonSupabaseClient();
  const repo = new SupabaseLexiconRepository(anon);
  const entry = await repo.getEntryById(entryId);
  if (!entry || entry.status !== "validated" || entry.needsTranscription || !entry.headword) {
    return { entry: null, language: null };
  }
  const langs = await repo.listLanguages();
  const language = langs.find((l) => l.id === entry.language_id) ?? null;
  return { entry, language };
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
async function resolveActiveLanguagesForSitemap() {
  if (!isServerSupabaseConfigured()) {
    const preview = new LocalPreviewRepository();
    const languages = await preview.listLanguages();
    return languages.filter((lang) => lang.status === "active").map((lang) => ({ id: lang.id }));
  }
  const client = createAnonSupabaseClient();
  const { data, error } = await client.from("languages").select("id").eq("status", "active").order("name", { ascending: true });
  if (error || !data) {
    return [];
  }
  return data.map((row) => ({ id: String(row.id) }));
}
function buildSitemapXml(baseUrl, activeLanguages) {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const urls = [
    `${normalizedBase}/`,
    `${normalizedBase}/dictionnaire`,
    `${normalizedBase}/contribuer`,
    `${normalizedBase}/a-propos`,
    `${normalizedBase}/legal`,
    ...activeLanguages.map(
      (lang) => `${normalizedBase}/dictionnaire?lang=${encodeURIComponent(lang.id)}`
    )
  ];
  const entriesXml = urls.map((loc) => `  <url>
    <loc>${escapeXml(loc)}</loc>
  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entriesXml}
</urlset>
`;
}
async function processAudioUpload(params) {
  const { userClient, actorId, roleCtx, rawMeta, audioBuffer } = params;
  const serviceClientFactory = params.serviceClientFactory ?? (() => createPrivilegedServiceClient("audio-upload"));
  if (!rawMeta || typeof rawMeta !== "object" || rawMeta.speaker_consent_confirmed !== true) {
    return {
      statusCode: 400,
      payload: {
        error: "La confirmation explicite du consentement du locuteur est obligatoire."
      }
    };
  }
  let validated;
  try {
    validated = validateAudioUploadPayload(rawMeta, audioBuffer);
  } catch (err) {
    return {
      statusCode: 400,
      payload: {
        error: err instanceof Error ? err.message : "Donn\xE9es audio non conformes."
      }
    };
  }
  const { data: entryRow, error: entryErr } = await userClient.from("entries").select("id, language_id, needs_transcription").eq("id", validated.entry_id).maybeSingle();
  if (entryErr || !entryRow) {
    return {
      statusCode: 404,
      payload: { error: "Entr\xE9e lexicale introuvable ou inaccessible." }
    };
  }
  const publishDirectly = Boolean(rawMeta.publish_directly) && !entryRow.needs_transcription && isLanguageStaff(roleCtx, entryRow.language_id, ["moderator", "steward"]);
  const bucket = publishDirectly ? "audio-validated" : "audio-pending";
  const status = publishDirectly ? "validated" : "pending";
  const ext = extensionForMime(validated.mime_type);
  const storagePath = `${entryRow.language_id}/${validated.entry_id}/${crypto.randomUUID()}.${ext}`;
  const serviceStorage = serviceClientFactory();
  const { error: uploadErr } = await serviceStorage.storage.from(bucket).upload(storagePath, audioBuffer, {
    contentType: validated.mime_type.split(";")[0].trim(),
    upsert: false
  });
  if (uploadErr) {
    return {
      statusCode: 500,
      payload: { error: "\xC9chec du t\xE9l\xE9versement audio." }
    };
  }
  const serverConsentAt = (/* @__PURE__ */ new Date()).toISOString();
  const serverConsentVersion = CONSENT_VERSION;
  try {
    const { data: recording, error: insertErr } = await userClient.from("audio_recordings").insert({
      entry_id: validated.entry_id,
      bucket_name: bucket,
      storage_path: storagePath,
      speaker_name: validated.speaker_name ?? null,
      duration_ms: validated.duration_ms,
      file_size_bytes: validated.file_size_bytes,
      mime_type: validated.mime_type,
      consent_given: true,
      consent_at: serverConsentAt,
      consent_version: serverConsentVersion,
      speaker_consent_confirmed: true,
      status,
      created_by: actorId
    }).select("*").single();
    if (insertErr || !recording) {
      await serviceStorage.storage.from(bucket).remove([storagePath]).catch(() => void 0);
      return {
        statusCode: 500,
        payload: { error: "Impossible d\u2019enregistrer les m\xE9tadonn\xE9es audio." }
      };
    }
    return {
      statusCode: 201,
      payload: { recording }
    };
  } catch (err) {
    await serviceStorage.storage.from(bucket).remove([storagePath]).catch(() => void 0);
    throw err;
  }
}
function resolveSupabaseOrigin(rawUrl) {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
function buildCspDirectives(supabaseUrlRaw) {
  const supabaseOrigin = resolveSupabaseOrigin(
    supabaseUrlRaw ?? process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL
  );
  const supabaseWsOrigin = supabaseOrigin ? supabaseOrigin.replace(/^http/, "ws") : null;
  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", "data:"],
    imgSrc: [
      "'self'",
      "data:",
      "blob:",
      ...supabaseOrigin ? [supabaseOrigin] : []
    ],
    mediaSrc: [
      "'self'",
      "blob:",
      "data:",
      ...supabaseOrigin ? [supabaseOrigin] : []
    ],
    connectSrc: [
      "'self'",
      ...supabaseOrigin && supabaseWsOrigin ? [supabaseOrigin, supabaseWsOrigin] : []
    ],
    workerSrc: ["'self'", "blob:"],
    manifestSrc: ["'self'"],
    formAction: ["'self'"]
  };
}
var globalErrorHandler = (err, req, res, next) => {
  console.error("[MboaLang Server Error]", {
    method: req.method,
    path: req.path,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : void 0
  });
  if (res.headersSent) {
    next(err);
    return;
  }
  if (req.path.startsWith("/api/")) {
    res.status(500).json({ error: "Une erreur interne est survenue." });
    return;
  }
  res.status(500).send("Une erreur interne est survenue.");
};
function createApp(options = {}) {
  const app2 = express();
  const isProd = options.isProd ?? process.env.NODE_ENV === "production";
  app2.set("trust proxy", 1);
  app2.use(
    helmet({
      contentSecurityPolicy: isProd ? { directives: buildCspDirectives(options.supabaseUrl) } : false,
      crossOriginEmbedderPolicy: false
    })
  );
  const apiReadLimiter = createRateLimitMiddleware({
    prefix: "api-read",
    windowSeconds: 60,
    maxRequests: 120
  });
  const audioUploadLimiter = createRateLimitMiddleware({
    prefix: "audio-upload",
    windowSeconds: 60,
    maxRequests: 20
  });
  const bulkImportLimiter = createRateLimitMiddleware({
    prefix: "bulk-import",
    windowSeconds: 600,
    maxRequests: 15
  });
  app2.post(
    "/api/audio/upload",
    requireAuth,
    audioUploadLimiter,
    express.raw({ type: () => true, limit: "1100kb" }),
    async (req, res) => {
      if (!req.auth || !req.supabase) {
        res.status(401).json({ error: "Authentification requise." });
        return;
      }
      const rawHeader = req.header("X-Audio-Meta");
      if (!rawHeader) {
        res.status(400).json({ error: "M\xE9tadonn\xE9es audio manquantes." });
        return;
      }
      let decodedMeta;
      try {
        decodedMeta = JSON.parse(decodeURIComponent(rawHeader));
      } catch {
        res.status(400).json({ error: "Format de m\xE9tadonn\xE9es audio invalide." });
        return;
      }
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      try {
        const result = await processAudioUpload({
          userClient: req.supabase,
          actorId: req.auth.user.id,
          roleCtx: {
            userId: req.auth.user.id,
            globalRole: req.auth.globalRole,
            memberships: req.auth.memberships
          },
          rawMeta: decodedMeta,
          audioBuffer: bodyBuffer
        });
        res.status(result.statusCode).json(result.payload);
      } catch {
        res.status(500).json({ error: "Erreur serveur lors de l\u2019envoi audio." });
      }
    }
  );
  app2.get("/api/audio/:id/url", requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const { data: rec, error } = await req.supabase.from("audio_recordings").select("id, bucket_name, storage_path, status").eq("id", req.params.id).maybeSingle();
      if (error || !rec) {
        res.status(404).json({ error: "Enregistrement audio introuvable." });
        return;
      }
      if (rec.bucket_name === "audio-validated") {
        const { data: pub } = req.supabase.storage.from("audio-validated").getPublicUrl(rec.storage_path);
        res.json({ url: pub.publicUrl, bucket: "audio-validated" });
        return;
      }
      const service = createPrivilegedServiceClient("signed-pending-audio-url");
      const { data: signed, error: signErr } = await service.storage.from("audio-pending").createSignedUrl(rec.storage_path, 60);
      if (signErr || !signed) {
        res.status(500).json({ error: "Impossible de signer l\u2019URL audio." });
        return;
      }
      res.json({ url: signed.signedUrl, bucket: "audio-pending" });
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la lecture audio." });
    }
  });
  app2.use(express.json({ limit: "1mb" }));
  app2.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      app: "MboaLang",
      mode: isServerSupabaseConfigured() ? "supabase" : "local-preview",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.get("/api/me", requireAuth, (req, res) => {
    if (!req.auth) {
      res.status(401).json({ error: "Non authentifi\xE9." });
      return;
    }
    res.json({
      id: req.auth.user.id,
      email: req.auth.user.email ?? null,
      displayName: req.auth.displayName,
      globalRole: req.auth.globalRole,
      memberships: req.auth.memberships
    });
  });
  app2.post(
    "/api/import",
    requireAuth,
    bulkImportLimiter,
    async (req, res) => {
      if (!req.auth || !req.supabase) {
        res.status(401).json({ error: "Authentification requise." });
        return;
      }
      try {
        const result = await executeBulkImport({
          userClient: req.supabase,
          serviceClientFactory: () => createPrivilegedServiceClient("bulk-import"),
          actorId: req.auth.user.id,
          roleCtx: {
            userId: req.auth.user.id,
            globalRole: req.auth.globalRole,
            memberships: req.auth.memberships
          },
          body: req.body
        });
        res.status(result.statusCode).json(result.payload);
      } catch {
        res.status(500).json({
          error: "Erreur serveur lors de l\u2019import en masse."
        });
      }
    }
  );
  app2.post("/api/moderation/entry", requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const result = await executeEntryModeration({
        userClient: req.supabase,
        actorId: req.auth.user.id,
        roleCtx: {
          userId: req.auth.user.id,
          globalRole: req.auth.globalRole,
          memberships: req.auth.memberships
        },
        body: req.body
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la mod\xE9ration." });
    }
  });
  app2.post("/api/moderation/audio", requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const result = await executeAudioModeration({
        userClient: req.supabase,
        serviceClientFactory: () => createPrivilegedServiceClient("promote-audio-bucket"),
        actorId: req.auth.user.id,
        roleCtx: {
          userId: req.auth.user.id,
          globalRole: req.auth.globalRole,
          memberships: req.auth.memberships
        },
        body: req.body
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la mod\xE9ration audio." });
    }
  });
  app2.post("/api/moderation/transcribe", requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const result = await executeEntryTranscription({
        userClient: req.supabase,
        serviceClientFactory: () => createPrivilegedServiceClient("promote-audio-bucket"),
        actorId: req.auth.user.id,
        roleCtx: {
          userId: req.auth.user.id,
          globalRole: req.auth.globalRole,
          memberships: req.auth.memberships
        },
        body: req.body
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la transcription." });
    }
  });
  app2.post("/api/admin/roles", requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const result = await executeGlobalRoleUpdate({
        userClient: req.supabase,
        actorId: req.auth.user.id,
        actorRole: req.auth.globalRole,
        body: req.body
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la mise \xE0 jour du r\xF4le." });
    }
  });
  app2.get("/api/languages", apiReadLimiter, async (_req, res) => {
    if (!isServerSupabaseConfigured()) {
      const preview = new LocalPreviewRepository();
      const languages = await preview.listLanguages();
      res.json({ mode: "local-preview", languages });
      return;
    }
    try {
      const client = createAnonSupabaseClient();
      const { data, error } = await client.from("languages").select(
        "id, code, name, native_name, country, region, description, special_chars, search_folding, license, status"
      ).eq("status", "active").order("name", { ascending: true });
      if (error) {
        res.status(500).json({ error: "Impossible de charger les langues." });
        return;
      }
      res.json({ mode: "supabase", languages: data ?? [] });
    } catch {
      res.status(500).json({ error: "Erreur serveur lors de la lecture." });
    }
  });
  app2.get("/sitemap.xml", apiReadLimiter, async (req, res, next) => {
    try {
      const configuredBase = (process.env.APP_URL ?? "").trim();
      const host = req.get("host");
      const baseUrl = configuredBase || (host ? `${req.protocol}://${host}` : "http://localhost:3000");
      const activeLanguages = await resolveActiveLanguagesForSitemap();
      res.status(200).set("Content-Type", "application/xml; charset=utf-8").send(buildSitemapXml(baseUrl, activeLanguages));
    } catch (err) {
      next(err);
    }
  });
  if (options.attachErrorHandler !== false) {
    app2.use(globalErrorHandler);
  }
  return app2;
}
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const app2 = createApp({ isProd, attachErrorHandler: false });
  const httpServer = http.createServer(app2);
  const port = Number(process.env.PORT || 3e3);
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const enableHmr = process.env.ENABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : { server: httpServer },
        watch: enableHmr ? {} : null
      },
      appType: "spa"
    });
    app2.get("/entry/:id", async (req, res, next) => {
      try {
        const rawHtml = fs.readFileSync(
          path.resolve(__dirname, "index.html"),
          "utf-8"
        );
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          rawHtml
        );
        const { entry, language } = await resolveEntryAndLanguage(req.params.id);
        const origin = `${req.protocol}://${req.get("host")}`;
        const canonical = `${origin}${req.originalUrl}`;
        const meta = buildEntryOpenGraphMeta(
          entry,
          language,
          canonical,
          `${origin}/og-image.png`
        );
        res.status(200).set("Content-Type", "text/html").send(injectOpenGraphIntoHtml(transformed, meta));
      } catch (err) {
        next(err);
      }
    });
    if (!enableHmr) {
      app2.get("/@vite/client", (req, res, next) => {
        delete req.headers["if-none-match"];
        delete req.headers["if-modified-since"];
        const originalEnd = res.end.bind(res);
        const chunks = [];
        res.write = ((chunk) => {
          chunks.push(
            typeof chunk === "string" ? Buffer.from(chunk) : chunk
          );
          return true;
        });
        res.end = ((chunk) => {
          if (chunk) {
            chunks.push(
              typeof chunk === "string" ? Buffer.from(chunk) : chunk
            );
          }
          if (res.statusCode === 304 || chunks.length === 0) {
            return originalEnd();
          }
          let body = Buffer.concat(chunks).toString("utf-8");
          body = body.replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR disabled */"
          ).replace(
            /send\(payload\)\s*\{\s*this\.transport\.send\(payload\)\.catch\(\(err\)\s*=>\s*\{\s*this\.logger\.error\(err\);\s*\}\);\s*\}/,
            "send(_payload) { /* HMR disabled */ }"
          );
          res.removeHeader("ETag");
          res.removeHeader("Content-Length");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Content-Length", Buffer.byteLength(body));
          return originalEnd(body);
        });
        next();
      });
    }
    app2.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app2.use(express.static(distDir, { index: false }));
    app2.get("/entry/:id", async (req, res, next) => {
      try {
        const indexHtmlPath = path.join(distDir, "index.html");
        if (!fs.existsSync(indexHtmlPath)) {
          res.status(404).send("Build output not found.");
          return;
        }
        const rawHtml = fs.readFileSync(indexHtmlPath, "utf-8");
        const { entry, language } = await resolveEntryAndLanguage(req.params.id);
        const origin = `${req.protocol}://${req.get("host")}`;
        const canonical = `${origin}${req.originalUrl}`;
        const meta = buildEntryOpenGraphMeta(
          entry,
          language,
          canonical,
          `${origin}/og-image.png`
        );
        res.status(200).set("Content-Type", "text/html").send(injectOpenGraphIntoHtml(rawHtml, meta));
      } catch (err) {
        next(err);
      }
    });
    app2.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }
  app2.use(globalErrorHandler);
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`MboaLang Express server listening on http://0.0.0.0:${port}`);
  });
}
var isEntryPoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntryPoint) {
  startServer().catch((err) => {
    console.error("Failed to start MboaLang server:", err);
    process.exit(1);
  });
}

// server/vercel-entry.ts
var app = createApp({ isProd: true, attachErrorHandler: false });
app.get("/entry/:id", async (req, res, next) => {
  try {
    const proto = String(req.headers["x-forwarded-proto"] ?? "https").split(",")[0];
    const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "");
    const origin = `${proto}://${host}`;
    const shell = await fetch(`${origin}/index.html`);
    if (!shell.ok) {
      res.status(502).send("Page indisponible.");
      return;
    }
    const rawHtml = await shell.text();
    const { entry, language } = await resolveEntryAndLanguage(req.params.id).catch(
      () => ({ entry: null, language: null })
    );
    const meta = buildEntryOpenGraphMeta(
      entry,
      language,
      `${origin}/entry/${encodeURIComponent(req.params.id)}`,
      `${origin}/og-image.png`
    );
    res.status(200).set("Content-Type", "text/html; charset=utf-8").set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600").send(injectOpenGraphIntoHtml(rawHtml, meta));
  } catch (err) {
    next(err);
  }
});
app.use(globalErrorHandler);
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};
