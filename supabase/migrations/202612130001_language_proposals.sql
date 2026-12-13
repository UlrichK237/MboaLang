ALTER TABLE public.languages
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "languages_public_read_active" ON public.languages;
CREATE POLICY "languages_public_read_active" ON public.languages
  FOR SELECT USING (
    status = 'active'
    OR created_by = auth.uid()
    OR public.has_language_role(id, ARRAY['moderator', 'steward'])
  );

DROP POLICY IF EXISTS "languages_contributor_propose" ON public.languages;
CREATE POLICY "languages_contributor_propose" ON public.languages
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND status = 'draft');

CREATE OR REPLACE FUNCTION public.languages_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
    IF NOT public.is_global_admin() THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Une nouvelle langue est d''abord envoyée en validation : seul un administrateur peut la publier';
      END IF;
      IF (SELECT count(*) FROM public.languages WHERE created_by = auth.uid() AND status = 'draft') >= 3 THEN
        RAISE EXCEPTION 'Tu as déjà 3 langues en attente de validation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_languages_before_insert ON public.languages;
CREATE TRIGGER trg_languages_before_insert BEFORE INSERT ON public.languages
  FOR EACH ROW EXECUTE FUNCTION public.languages_before_insert();

CREATE OR REPLACE FUNCTION public.languages_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO public.language_members (user_id, language_id, role)
    VALUES (NEW.created_by, NEW.id, 'steward')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_languages_after_insert ON public.languages;
CREATE TRIGGER trg_languages_after_insert AFTER INSERT ON public.languages
  FOR EACH ROW EXECUTE FUNCTION public.languages_after_insert();

CREATE OR REPLACE FUNCTION public.languages_before_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_privileged boolean;
BEGIN
  v_privileged := public.is_global_admin()
    OR COALESCE(auth.role(), '') = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'));
  IF NEW.status = 'active' AND NEW.status IS DISTINCT FROM OLD.status AND NOT v_privileged THEN
    RAISE EXCEPTION 'Seul un administrateur peut publier une langue';
  END IF;
  IF NEW.created_by IS DISTINCT FROM OLD.created_by AND NOT v_privileged THEN
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_languages_before_update ON public.languages;
CREATE TRIGGER trg_languages_before_update BEFORE UPDATE ON public.languages
  FOR EACH ROW EXECUTE FUNCTION public.languages_before_update();
