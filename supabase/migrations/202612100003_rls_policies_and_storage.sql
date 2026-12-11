-- M1 · Migration 3 : Row Level Security (RLS) selon la matrice des permissions + Buckets audio

-- Fonctions utilitaires SECURITY DEFINER pour les politiques RLS
CREATE OR REPLACE FUNCTION public.is_global_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND global_role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_language_role(p_language_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_global_admin() OR EXISTS (
    SELECT 1 FROM public.language_members
    WHERE user_id = auth.uid()
      AND language_id = p_language_id
      AND role = ANY(p_roles)
  );
$$;

-- Activation RLS sur TOUTES les tables
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.language_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.senses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audio_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- LANGUAGES
CREATE POLICY "languages_public_read_active" ON public.languages
  FOR SELECT USING (status = 'active' OR public.has_language_role(id, ARRAY['moderator', 'steward']));

CREATE POLICY "languages_admin_steward_write" ON public.languages
  FOR ALL USING (public.has_language_role(id, ARRAY['steward']))
  WITH CHECK (public.has_language_role(id, ARRAY['steward']));

-- PROFILES (personne ne peut modifier son propre global_role grâce au trigger dédié)
CREATE POLICY "profiles_read_own_or_staff" ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_global_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.global_role = 'moderator')
  );

CREATE POLICY "profiles_update_own_display_name" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_global_admin())
  WITH CHECK (id = auth.uid() OR public.is_global_admin());

-- LANGUAGE_MEMBERS
CREATE POLICY "language_members_read" ON public.language_members
  FOR SELECT USING (user_id = auth.uid() OR public.has_language_role(language_id, ARRAY['steward']));

CREATE POLICY "language_members_steward_manage" ON public.language_members
  FOR ALL USING (public.has_language_role(language_id, ARRAY['steward']))
  WITH CHECK (public.has_language_role(language_id, ARRAY['steward']));

-- CATEGORIES
CREATE POLICY "categories_public_read" ON public.categories
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.languages l WHERE l.id = language_id AND l.status = 'active')
    OR public.has_language_role(language_id, ARRAY['moderator', 'steward'])
  );

CREATE POLICY "categories_staff_write" ON public.categories
  FOR ALL USING (public.has_language_role(language_id, ARRAY['moderator', 'steward']))
  WITH CHECK (public.has_language_role(language_id, ARRAY['moderator', 'steward']));

-- ENTRIES
CREATE POLICY "entries_select_policy" ON public.entries
  FOR SELECT USING (
    status = 'validated'
    OR created_by = auth.uid()
    OR public.has_language_role(language_id, ARRAY['moderator', 'steward'])
  );

CREATE POLICY "entries_insert_contributor" ON public.entries
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND created_by = auth.uid()
    AND (
      status IN ('draft', 'pending')
      OR public.has_language_role(language_id, ARRAY['moderator', 'steward'])
    )
  );

CREATE POLICY "entries_update_policy" ON public.entries
  FOR UPDATE USING (
    (created_by = auth.uid() AND status IN ('draft', 'pending'))
    OR public.has_language_role(language_id, ARRAY['moderator', 'steward'])
  )
  WITH CHECK (
    (created_by = auth.uid() AND status IN ('draft', 'pending'))
    OR public.has_language_role(language_id, ARRAY['moderator', 'steward'])
  );

CREATE POLICY "entries_delete_policy" ON public.entries
  FOR DELETE USING (
    (created_by = auth.uid() AND status IN ('draft', 'pending'))
    OR public.has_language_role(language_id, ARRAY['steward'])
  );

-- SENSES
CREATE POLICY "senses_select_via_entry" ON public.senses
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.entries e
      WHERE e.id = entry_id
        AND (e.status = 'validated' OR e.created_by = auth.uid() OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

CREATE POLICY "senses_write_via_entry" ON public.senses
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.entries e
      WHERE e.id = entry_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.entries e
      WHERE e.id = entry_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

-- TRANSLATIONS (rattachées à sense_id)
CREATE POLICY "translations_select_via_sense" ON public.translations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND (e.status = 'validated' OR e.created_by = auth.uid() OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

CREATE POLICY "translations_write_via_sense" ON public.translations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

-- EXAMPLES (rattachés à sense_id)
CREATE POLICY "examples_select_via_sense" ON public.examples
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND (e.status = 'validated' OR e.created_by = auth.uid() OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

CREATE POLICY "examples_write_via_sense" ON public.examples
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.senses s
      JOIN public.entries e ON e.id = s.entry_id
      WHERE s.id = sense_id
        AND ((e.created_by = auth.uid() AND e.status IN ('draft', 'pending')) OR public.has_language_role(e.language_id, ARRAY['moderator', 'steward']))
    )
  );

-- AUDIO_RECORDINGS (aucun enregistrement sans consentement locuteur)
CREATE POLICY "audio_select_policy" ON public.audio_recordings
  FOR SELECT USING (
    (status = 'validated' AND bucket_name = 'audio-validated')
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.entries e
      WHERE e.id = entry_id AND public.has_language_role(e.language_id, ARRAY['moderator', 'steward'])
    )
  );

CREATE POLICY "audio_insert_with_consent" ON public.audio_recordings
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND created_by = auth.uid()
    AND consent_given = true
    AND speaker_consent_confirmed = true
    AND file_size_bytes <= 1048576
    AND (
      (status = 'pending' AND bucket_name = 'audio-pending')
      OR EXISTS (
        SELECT 1 FROM public.entries e
        WHERE e.id = entry_id AND public.has_language_role(e.language_id, ARRAY['moderator', 'steward'])
      )
    )
  );

CREATE POLICY "audio_staff_update" ON public.audio_recordings
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.entries e
      WHERE e.id = entry_id AND public.has_language_role(e.language_id, ARRAY['moderator', 'steward'])
    )
  );

-- REVIEWS
CREATE POLICY "reviews_staff_all" ON public.reviews
  FOR ALL USING (
    public.is_global_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.global_role = 'moderator')
    OR EXISTS (SELECT 1 FROM public.language_members lm WHERE lm.user_id = auth.uid() AND lm.role IN ('moderator', 'steward'))
  )
  WITH CHECK (reviewer_id = auth.uid());

-- IMPORT_BATCHES
CREATE POLICY "import_batches_steward_all" ON public.import_batches
  FOR ALL USING (public.has_language_role(language_id, ARRAY['steward']))
  WITH CHECK (public.has_language_role(language_id, ARRAY['steward']) AND created_by = auth.uid());

-- STORAGE BUCKETS (privé pour pending, public pour validated, plafond 1 Mo = 1048576 octets)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('audio-pending', 'audio-pending', false, 1048576, ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']),
  ('audio-validated', 'audio-validated', true, 1048576, ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "storage_audio_validated_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'audio-validated');

CREATE POLICY "storage_audio_pending_auth_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'audio-pending' AND auth.uid() IS NOT NULL
  );

CREATE POLICY "storage_audio_pending_owner_or_staff_read" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'audio-pending'
    AND (
      owner = auth.uid()
      OR public.is_global_admin()
      OR EXISTS (SELECT 1 FROM public.language_members lm WHERE lm.user_id = auth.uid() AND lm.role IN ('moderator', 'steward'))
    )
  );
