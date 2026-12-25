-- "Dis-le" : une invite est considérée comme déjà traitée si une entrée existe pour elle, quel que soit le canal
-- (Dis-le, Contribuer, Saisie rapide, import en masse) : lien direct (prompt_id) OU traduction française identique.
-- Les entrées rejetées ne comptent pas. Aucune donnée personnelle n'est renvoyée, seulement un nombre par invite.

-- Normalisation d'un libellé français : minuscules, sans accents, sans parenthèses ni ponctuation, sans article initial.
-- Doit rester identique à normalizePromptLabel (src/lib/lexicon/prompt-matching.ts).
CREATE OR REPLACE FUNCTION public.normalize_prompt_label(p_text text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public, extensions, pg_temp
AS $$
  SELECT btrim(
    regexp_replace(
      btrim(
        regexp_replace(
          regexp_replace(lower(unaccent(coalesce(p_text, ''))), '\([^)]*\)', ' ', 'g'),
          '[^a-z0-9]+', ' ', 'g'
        )
      ),
      '^(de la|de l|du|des|de|d|le|la|les|l|un|une|mon|ma|mes|ton|ta|tes|son|sa|ses) ', ''
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.prompt_answer_counts(p_language_id uuid)
RETURNS TABLE (prompt_id uuid, answers bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL AND current_setting('role', true) <> 'service_role' THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH labels AS (
    SELECT p.id AS pid, public.normalize_prompt_label(p.text_fr) AS label
    FROM public.language_prompts p
    WHERE p.language_id = p_language_id
  ),
  by_link AS (
    SELECT e.prompt_id AS pid, e.id AS eid
    FROM public.entries e
    WHERE e.language_id = p_language_id
      AND e.prompt_id IS NOT NULL
      AND e.status <> 'rejected'
  ),
  by_text AS (
    SELECT l.pid, e.id AS eid
    FROM public.entries e
    JOIN public.senses s ON s.entry_id = e.id
    JOIN public.translations t ON t.sense_id = s.id AND t.lang_code = 'fr'
    JOIN labels l ON l.label <> '' AND l.label = public.normalize_prompt_label(t.text)
    WHERE e.language_id = p_language_id
      AND e.status <> 'rejected'
  ),
  linked AS (
    SELECT x.pid, x.eid FROM by_link x
    UNION
    SELECT y.pid, y.eid FROM by_text y
  )
  SELECT k.pid, COUNT(DISTINCT k.eid)::bigint
  FROM linked k
  GROUP BY k.pid;
END;
$$;

REVOKE ALL ON FUNCTION public.normalize_prompt_label(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.normalize_prompt_label(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.prompt_answer_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prompt_answer_counts(uuid) TO authenticated, service_role;
