-- Mode guidé « Dis-le en [langue] » : invites françaises/anglaises par langue (importées par responsable/admin)

CREATE TABLE IF NOT EXISTS public.language_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language_id uuid NOT NULL REFERENCES public.languages(id) ON DELETE CASCADE,
  text_fr text NOT NULL CHECK (btrim(text_fr) <> '' AND NOT public.contains_example_marker(text_fr)),
  text_en text CHECK (text_en IS NULL OR (btrim(text_en) <> '' AND NOT public.contains_example_marker(text_en))),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_language_prompts_language_order
  ON public.language_prompts (language_id, position, created_at);

CREATE OR REPLACE FUNCTION public.normalize_language_prompt()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.text_fr := normalize(btrim(NEW.text_fr), NFC);
  IF NEW.text_en IS NOT NULL THEN
    NEW.text_en := NULLIF(normalize(btrim(NEW.text_en), NFC), '');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_language_prompt ON public.language_prompts;
CREATE TRIGGER trg_normalize_language_prompt
  BEFORE INSERT OR UPDATE ON public.language_prompts
  FOR EACH ROW EXECUTE FUNCTION public.normalize_language_prompt();

-- Activation RLS + droits explicites (exigés depuis le 30 octobre 2026)
ALTER TABLE public.language_prompts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.language_prompts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.language_prompts TO authenticated;
GRANT ALL ON TABLE public.language_prompts TO service_role;

-- Lecture pour tout utilisateur connecté
CREATE POLICY "language_prompts_auth_read" ON public.language_prompts
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Écriture réservée aux responsables (steward) de la langue et aux admins globaux
CREATE POLICY "language_prompts_steward_write" ON public.language_prompts
  FOR ALL TO authenticated
  USING (public.has_language_role(language_id, ARRAY['steward']))
  WITH CHECK (public.has_language_role(language_id, ARRAY['steward']));
