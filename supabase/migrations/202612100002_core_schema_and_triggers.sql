-- M1 · Migration 2 : Schéma lexical complet, triggers NFC, triggers folding, recalcul et rate-limit partagé

-- 1. Langues (aucune valeur codée en dur)
CREATE TABLE IF NOT EXISTS public.languages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL CHECK (NOT public.contains_example_marker(name)),
  native_name text NOT NULL CHECK (NOT public.contains_example_marker(native_name)),
  country text NOT NULL,
  region text NOT NULL,
  description text NOT NULL DEFAULT '',
  special_chars jsonb NOT NULL DEFAULT '[]'::jsonb,
  search_folding jsonb NOT NULL DEFAULT '{}'::jsonb,
  license text NOT NULL DEFAULT 'CC BY-SA 4.0',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Profils utilisateurs liés à auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  global_role text NOT NULL DEFAULT 'contributor' CHECK (global_role IN ('visitor', 'contributor', 'moderator', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Création automatique du profil lors de l'inscription Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, global_role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', split_part(COALESCE(NEW.email, ''), '@', 1), 'Contributeur'),
    'contributor'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Empêche tout utilisateur de modifier son propre global_role (anti-auto-élévation)
CREATE OR REPLACE FUNCTION public.prevent_self_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
BEGIN
  IF NEW.global_role IS DISTINCT FROM OLD.global_role THEN
    -- Autorisé uniquement via service_role (migrations/scripts) ou par un admin modifiant un TIERS
    IF auth.role() = 'service_role' THEN
      RETURN NEW;
    END IF;

    IF auth.uid() IS NULL OR OLD.id = auth.uid() THEN
      RAISE EXCEPTION 'Modification de son propre global_role strictement interdite';
    END IF;

    SELECT global_role INTO v_caller_role
    FROM public.profiles
    WHERE id = auth.uid();

    IF v_caller_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Seul un administrateur peut modifier le global_role d''un tiers';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_role_change ON public.profiles;
CREATE TRIGGER trg_prevent_self_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_role_change();

-- 3. Membres par langue
CREATE TABLE IF NOT EXISTS public.language_members (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  language_id uuid NOT NULL REFERENCES public.languages(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('contributor', 'moderator', 'steward')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, language_id)
);

-- 4. Catégories
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language_id uuid NOT NULL REFERENCES public.languages(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name_fr text NOT NULL CHECK (NOT public.contains_example_marker(name_fr)),
  name_en text NOT NULL CHECK (NOT public.contains_example_marker(name_en)),
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  UNIQUE (language_id, slug)
);

-- 5. Entrées lexicales (part_of_speech retiré ici, conservé uniquement dans senses)
CREATE TABLE IF NOT EXISTS public.entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language_id uuid NOT NULL REFERENCES public.languages(id) ON DELETE CASCADE,
  headword text NOT NULL CHECK (btrim(headword) <> '' AND NOT public.contains_example_marker(headword)),
  headword_folded text NOT NULL DEFAULT '',
  ipa text,
  tone_notes text,
  entry_type text NOT NULL CHECK (entry_type IN ('word', 'phrase', 'expression', 'proverb')),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  variant text,
  forms jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  source text NOT NULL CHECK (source IN ('cahier', 'communauté', 'import')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'validated', 'rejected')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  validated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  search_vector tsvector NOT NULL DEFAULT ''::tsvector,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Sens ordonnés (porte part_of_speech uniquement ici)
CREATE TABLE IF NOT EXISTS public.senses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 1 CHECK (position >= 1),
  part_of_speech text,
  usage_notes text,
  UNIQUE (entry_id, position)
);

-- 7. Traductions (rattachées uniquement à sense_id, sans entry_id redondant)
CREATE TABLE IF NOT EXISTS public.translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sense_id uuid NOT NULL REFERENCES public.senses(id) ON DELETE CASCADE,
  lang_code text NOT NULL CHECK (lang_code IN ('fr', 'en')),
  text text NOT NULL CHECK (btrim(text) <> '' AND NOT public.contains_example_marker(text)),
  text_folded text NOT NULL DEFAULT '',
  is_primary boolean NOT NULL DEFAULT false
);

-- 8. Exemples (rattachés à sense_id)
CREATE TABLE IF NOT EXISTS public.examples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sense_id uuid NOT NULL REFERENCES public.senses(id) ON DELETE CASCADE,
  text_source text NOT NULL CHECK (btrim(text_source) <> '' AND NOT public.contains_example_marker(text_source)),
  text_fr text NOT NULL CHECK (btrim(text_fr) <> '' AND NOT public.contains_example_marker(text_fr)),
  text_en text CHECK (text_en IS NULL OR NOT public.contains_example_marker(text_en))
);

-- 9. Enregistrements audio (plafond strict 1 Mo = 1048576 octets, consentement locuteur obligatoire)
CREATE TABLE IF NOT EXISTS public.audio_recordings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  bucket_name text NOT NULL DEFAULT 'audio-pending' CHECK (bucket_name IN ('audio-pending', 'audio-validated')),
  storage_path text NOT NULL,
  speaker_name text,
  duration_ms integer NOT NULL CHECK (duration_ms > 0 AND duration_ms <= 30000),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 1048576),
  mime_type text NOT NULL,
  consent_given boolean NOT NULL CHECK (consent_given = true),
  consent_at timestamptz NOT NULL,
  consent_version text NOT NULL,
  speaker_consent_confirmed boolean NOT NULL CHECK (speaker_consent_confirmed = true),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'validated', 'rejected')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Historique des révisions de modération
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('entry', 'audio')),
  target_id uuid NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Journaux d'import en masse
CREATE TABLE IF NOT EXISTS public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language_id uuid NOT NULL REFERENCES public.languages(id) ON DELETE CASCADE,
  filename text NOT NULL,
  total_rows integer NOT NULL DEFAULT 0,
  imported integer NOT NULL DEFAULT 0,
  rejected integer NOT NULL DEFAULT 0,
  target_status text NOT NULL CHECK (target_status IN ('pending', 'validated')),
  report jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Stockage partagé pour limitation de débit (compatible Vercel serverless & Node)
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  count integer NOT NULL DEFAULT 1
);

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_max_requests integer
)
RETURNS TABLE(allowed boolean, remaining integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.rate_limits (key, window_start, count)
  VALUES (p_key, v_now, 1)
  ON CONFLICT (key) DO UPDATE
  SET
    count = CASE
      WHEN public.rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now THEN 1
      ELSE public.rate_limits.count + 1
    END,
    window_start = CASE
      WHEN public.rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now THEN v_now
      ELSE public.rate_limits.window_start
    END
  RETURNING * INTO v_row;

  RETURN QUERY SELECT
    v_row.count <= p_max_requests,
    GREATEST(0, p_max_requests - v_row.count),
    v_row.window_start + make_interval(secs => p_window_seconds);
END;
$$;

-- Triggers de normalisation NFC + maintenance de headword_folded / text_folded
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
  BEFORE INSERT OR UPDATE OF headword, language_id, variant, ipa, notes
  ON public.entries
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_fold_entry();

CREATE OR REPLACE FUNCTION public.normalize_and_fold_translation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_folding jsonb;
BEGIN
  NEW.text := normalize(btrim(NEW.text), NFC);

  SELECT l.search_folding INTO v_folding
  FROM public.senses s
  JOIN public.entries e ON e.id = s.entry_id
  JOIN public.languages l ON l.id = e.language_id
  WHERE s.id = NEW.sense_id;

  NEW.text_folded := public.fold_text_with_table(NEW.text, COALESCE(v_folding, '{}'::jsonb));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_translations_nfc_and_fold ON public.translations;
CREATE TRIGGER trg_translations_nfc_and_fold
  BEFORE INSERT OR UPDATE OF text, sense_id
  ON public.translations
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_fold_translation();

CREATE OR REPLACE FUNCTION public.normalize_example_nfc()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.text_source := normalize(btrim(NEW.text_source), NFC);
  NEW.text_fr := normalize(btrim(NEW.text_fr), NFC);
  IF NEW.text_en IS NOT NULL THEN
    NEW.text_en := normalize(btrim(NEW.text_en), NFC);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_examples_nfc ON public.examples;
CREATE TRIGGER trg_examples_nfc
  BEFORE INSERT OR UPDATE
  ON public.examples
  FOR EACH ROW EXECUTE FUNCTION public.normalize_example_nfc();

-- Fonction de recalcul complet quand languages.search_folding change
CREATE OR REPLACE FUNCTION public.recompute_language_folding(p_language_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_folding jsonb;
BEGIN
  SELECT COALESCE(search_folding, '{}'::jsonb) INTO v_folding
  FROM public.languages
  WHERE id = p_language_id;

  UPDATE public.entries e
  SET
    headword_folded = public.fold_text_with_table(e.headword, v_folding),
    search_vector =
      setweight(to_tsvector('simple', e.headword), 'A') ||
      setweight(to_tsvector('simple', public.fold_text_with_table(e.headword, v_folding)), 'B') ||
      setweight(to_tsvector('simple', COALESCE(e.notes, '')), 'C')
  WHERE e.language_id = p_language_id;

  UPDATE public.translations t
  SET text_folded = public.fold_text_with_table(t.text, v_folding)
  FROM public.senses s
  JOIN public.entries e ON e.id = s.entry_id
  WHERE t.sense_id = s.id
    AND e.language_id = p_language_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_language_folding_changed()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.search_folding IS DISTINCT FROM OLD.search_folding THEN
    PERFORM public.recompute_language_folding(NEW.id);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_language_folding_changed ON public.languages;
CREATE TRIGGER trg_language_folding_changed
  AFTER UPDATE OF search_folding ON public.languages
  FOR EACH ROW EXECUTE FUNCTION public.on_language_folding_changed();

-- Index de recherche et jointures
CREATE INDEX IF NOT EXISTS idx_entries_lang_status ON public.entries (language_id, status);
CREATE INDEX IF NOT EXISTS idx_entries_search_vector ON public.entries USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_entries_headword_trgm ON public.entries USING GIN (headword_folded gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_senses_entry_id ON public.senses (entry_id, position);
CREATE INDEX IF NOT EXISTS idx_translations_sense_id ON public.translations (sense_id);
CREATE INDEX IF NOT EXISTS idx_translations_text_trgm ON public.translations USING GIN (text_folded gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_examples_sense_id ON public.examples (sense_id);
CREATE INDEX IF NOT EXISTS idx_audio_entry_status ON public.audio_recordings (entry_id, status);
