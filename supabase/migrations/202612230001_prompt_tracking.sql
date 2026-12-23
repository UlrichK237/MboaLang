-- Lien entre invites guidées ("Dis-le") et entrées + comptage agrégé sans donnée personnelle.
-- Ne modifie aucune règle RLS ni aucun droit existant sur public.entries.

ALTER TABLE public.entries
  ADD COLUMN IF NOT EXISTS prompt_id uuid NULL
  REFERENCES public.language_prompts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_entries_prompt_id
  ON public.entries (prompt_id)
  WHERE prompt_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.prompt_answer_counts(p_language_id uuid)
RETURNS TABLE (
  prompt_id uuid,
  answers bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL AND current_setting('role', true) <> 'service_role' THEN
    RAISE EXCEPTION 'Authentification requise.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    e.prompt_id,
    COUNT(*)::bigint AS answers
  FROM public.entries e
  WHERE e.language_id = p_language_id
    AND e.prompt_id IS NOT NULL
    AND e.status <> 'rejected'
  GROUP BY e.prompt_id;
END;
$$;

REVOKE ALL ON FUNCTION public.prompt_answer_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prompt_answer_counts(uuid) TO authenticated, service_role;
