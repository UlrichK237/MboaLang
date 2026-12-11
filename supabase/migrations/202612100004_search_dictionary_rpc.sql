-- M4 · Migration 4 : Fonction RPC de recherche bidirectionnelle avec classement exact avant tolérant
CREATE OR REPLACE FUNCTION public.search_dictionary(
  p_language_id uuid,
  p_query text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_letter text DEFAULT NULL,
  p_limit integer DEFAULT 60
)
RETURNS TABLE(
  entry_id uuid,
  match_rank integer,
  similarity_score real
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_folding jsonb;
  v_q_nfc text;
  v_q_folded text;
  v_letter_folded text;
BEGIN
  SELECT COALESCE(search_folding, '{}'::jsonb) INTO v_folding
  FROM public.languages
  WHERE id = p_language_id;

  v_q_nfc := NULLIF(normalize(btrim(COALESCE(p_query, '')), NFC), '');
  v_q_folded := CASE
    WHEN v_q_nfc IS NOT NULL THEN public.fold_text_with_table(v_q_nfc, v_folding)
    ELSE NULL
  END;
  v_letter_folded := CASE
    WHEN NULLIF(btrim(COALESCE(p_letter, '')), '') IS NOT NULL
      THEN public.fold_text_with_table(left(normalize(btrim(p_letter), NFC), 1), v_folding)
    ELSE NULL
  END;

  RETURN QUERY
  WITH scored AS (
    SELECT
      e.id AS entry_id,
      CASE
        WHEN v_q_nfc IS NULL THEN 1
        WHEN e.headword = v_q_nfc
          OR EXISTS (
            SELECT 1 FROM public.senses s
            JOIN public.translations t ON t.sense_id = s.id
            WHERE s.entry_id = e.id AND t.text = v_q_nfc
          ) THEN 1
        WHEN e.headword LIKE v_q_nfc || '%'
          OR EXISTS (
            SELECT 1 FROM public.senses s
            JOIN public.translations t ON t.sense_id = s.id
            WHERE s.entry_id = e.id AND t.text LIKE v_q_nfc || '%'
          ) THEN 2
        WHEN e.headword_folded = v_q_folded
          OR EXISTS (
            SELECT 1 FROM public.senses s
            JOIN public.translations t ON t.sense_id = s.id
            WHERE s.entry_id = e.id AND t.text_folded = v_q_folded
          ) THEN 3
        ELSE 4
      END AS match_rank,
      GREATEST(
        COALESCE(similarity(e.headword_folded, COALESCE(v_q_folded, '')), 0),
        COALESCE((
          SELECT MAX(similarity(t.text_folded, COALESCE(v_q_folded, '')))
          FROM public.senses s
          JOIN public.translations t ON t.sense_id = s.id
          WHERE s.entry_id = e.id
        ), 0)
      )::real AS similarity_score,
      e.headword
    FROM public.entries e
    WHERE e.language_id = p_language_id
      AND e.status = 'validated'
      AND (p_category_id IS NULL OR e.category_id = p_category_id)
      AND (
        v_letter_folded IS NULL
        OR left(e.headword_folded, 1) = v_letter_folded
      )
      AND (
        v_q_nfc IS NULL
        OR e.headword ILIKE '%' || v_q_nfc || '%'
        OR e.headword_folded ILIKE '%' || v_q_folded || '%'
        OR similarity(e.headword_folded, v_q_folded) >= 0.18
        OR EXISTS (
          SELECT 1 FROM public.senses s
          JOIN public.translations t ON t.sense_id = s.id
          WHERE s.entry_id = e.id
            AND (
              t.text ILIKE '%' || v_q_nfc || '%'
              OR t.text_folded ILIKE '%' || v_q_folded || '%'
              OR similarity(t.text_folded, v_q_folded) >= 0.18
            )
        )
      )
  )
  SELECT scored.entry_id, scored.match_rank, scored.similarity_score
  FROM scored
  ORDER BY scored.match_rank ASC, scored.similarity_score DESC, scored.headword ASC
  LIMIT GREATEST(1, LEAST(p_limit, 200));
END;
$$;
