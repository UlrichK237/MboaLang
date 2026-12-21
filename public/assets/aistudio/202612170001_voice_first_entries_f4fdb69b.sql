-- Mots enregistrés à la voix : l'écriture peut venir plus tard (transcription par l'équipe)

ALTER TABLE public.entries
  ADD COLUMN IF NOT EXISTS needs_transcription boolean NOT NULL DEFAULT false;

-- Le mot écrit peut être vide tant que la transcription n'est pas faite
ALTER TABLE public.entries ALTER COLUMN headword DROP NOT NULL;
ALTER TABLE public.entries DROP CONSTRAINT IF EXISTS entries_headword_check;
ALTER TABLE public.entries DROP CONSTRAINT IF EXISTS entries_headword_valid;
ALTER TABLE public.entries ADD CONSTRAINT entries_headword_valid CHECK (
  headword IS NULL OR (btrim(headword) <> '' AND NOT public.contains_example_marker(headword))
);
-- Soit un mot écrit, soit une entrée vocale à transcrire (jamais publiée sans écriture)
ALTER TABLE public.entries DROP CONSTRAINT IF EXISTS entries_headword_or_voice;
ALTER TABLE public.entries ADD CONSTRAINT entries_headword_or_voice CHECK (
  (headword IS NOT NULL AND NOT needs_transcription)
  OR (headword IS NULL AND needs_transcription AND status IN ('draft', 'pending', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_entries_needs_transcription
  ON public.entries (language_id) WHERE needs_transcription;

CREATE OR REPLACE FUNCTION public.normalize_and_fold_entry()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_folding jsonb;
BEGIN
  IF NEW.headword IS NOT NULL THEN NEW.headword := normalize(btrim(NEW.headword), NFC); END IF;
  IF NEW.variant IS NOT NULL THEN NEW.variant := normalize(btrim(NEW.variant), NFC); END IF;
  IF NEW.ipa IS NOT NULL THEN NEW.ipa := normalize(btrim(NEW.ipa), NFC); END IF;
  IF NEW.tone_notes IS NOT NULL THEN NEW.tone_notes := normalize(btrim(NEW.tone_notes), NFC); END IF;
  IF NEW.notes IS NOT NULL THEN NEW.notes := normalize(btrim(NEW.notes), NFC); END IF;

  SELECT search_folding INTO v_folding FROM public.languages WHERE id = NEW.language_id;

  NEW.headword_folded := COALESCE(public.fold_text_with_table(NEW.headword, COALESCE(v_folding, '{}'::jsonb)), '');
  NEW.search_vector :=
    setweight(to_tsvector('simple', COALESCE(NEW.headword, '')), 'A') ||
    setweight(to_tsvector('simple', NEW.headword_folded), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.notes, '')), 'C');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.recompute_language_folding(p_language_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_folding jsonb;
BEGIN
  SELECT COALESCE(search_folding, '{}'::jsonb) INTO v_folding FROM public.languages WHERE id = p_language_id;

  UPDATE public.entries e
  SET
    headword_folded = COALESCE(public.fold_text_with_table(e.headword, v_folding), ''),
    search_vector =
      setweight(to_tsvector('simple', COALESCE(e.headword, '')), 'A') ||
      setweight(to_tsvector('simple', COALESCE(public.fold_text_with_table(e.headword, v_folding), '')), 'B') ||
      setweight(to_tsvector('simple', COALESCE(e.notes, '')), 'C')
  WHERE e.language_id = p_language_id;

  UPDATE public.translations t
  SET text_folded = public.fold_text_with_table(t.text, v_folding)
  FROM public.senses s
  JOIN public.entries e ON e.id = s.entry_id
  WHERE t.sense_id = s.id AND e.language_id = p_language_id;
END;
$$;
