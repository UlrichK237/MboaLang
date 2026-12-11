-- Audit V1 : Normalisation Unicode NFC par trigger sur tone_notes, notes, usage_notes et speaker_name

CREATE OR REPLACE FUNCTION public.normalize_and_fold_entry()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_folding jsonb;
BEGIN
  NEW.headword := normalize(btrim(NEW.headword), NFC);
  IF NEW.variant IS NOT NULL THEN
    NEW.variant := normalize(btrim(NEW.variant), NFC);
  END IF;
  IF NEW.ipa IS NOT NULL THEN
    NEW.ipa := normalize(btrim(NEW.ipa), NFC);
  END IF;
  IF NEW.tone_notes IS NOT NULL THEN
    NEW.tone_notes := normalize(btrim(NEW.tone_notes), NFC);
  END IF;
  IF NEW.notes IS NOT NULL THEN
    NEW.notes := normalize(btrim(NEW.notes), NFC);
  END IF;

  SELECT search_folding INTO v_folding
  FROM public.languages
  WHERE id = NEW.language_id;

  NEW.headword_folded := public.fold_text_with_table(NEW.headword, COALESCE(v_folding, '{}'::jsonb));
  NEW.search_vector :=
    setweight(to_tsvector('simple', NEW.headword), 'A') ||
    setweight(to_tsvector('simple', NEW.headword_folded), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.notes, '')), 'C');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_entries_nfc_and_fold ON public.entries;
CREATE TRIGGER trg_entries_nfc_and_fold
  BEFORE INSERT OR UPDATE OF headword, language_id, variant, ipa, tone_notes, notes
  ON public.entries
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_fold_entry();

CREATE OR REPLACE FUNCTION public.normalize_sense_nfc()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.usage_notes IS NOT NULL THEN
    NEW.usage_notes := normalize(btrim(NEW.usage_notes), NFC);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_senses_nfc ON public.senses;
CREATE TRIGGER trg_senses_nfc
  BEFORE INSERT OR UPDATE OF usage_notes
  ON public.senses
  FOR EACH ROW EXECUTE FUNCTION public.normalize_sense_nfc();

CREATE OR REPLACE FUNCTION public.normalize_audio_recording_nfc()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.speaker_name IS NOT NULL THEN
    NEW.speaker_name := normalize(btrim(NEW.speaker_name), NFC);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audio_recordings_nfc ON public.audio_recordings;
CREATE TRIGGER trg_audio_recordings_nfc
  BEFORE INSERT OR UPDATE OF speaker_name
  ON public.audio_recordings
  FOR EACH ROW EXECUTE FUNCTION public.normalize_audio_recording_nfc();
