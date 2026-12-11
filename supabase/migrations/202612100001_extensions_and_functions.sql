-- M1 · Migration 1 : Extensions Postgres et fonctions utilitaires Unicode / recherche
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Bloque toute donnée factice [EXEMPLE] dans la base Supabase réelle
CREATE OR REPLACE FUNCTION public.contains_example_marker(p_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_text, '') ~* '\[EXEMPLE\]';
$$;

-- Normalisation et repli pour la recherche tolérante via languages.search_folding
-- Applique la table de correspondance configurée (vide par défaut), puis NFD + suppression des diacritiques + unaccent + minuscules.
CREATE OR REPLACE FUNCTION public.fold_text_with_table(p_text text, p_folding jsonb DEFAULT '{}'::jsonb)
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_nfc text;
  v_out text := '';
  v_ch text;
  v_len int;
  v_i int;
BEGIN
  IF p_text IS NULL THEN
    RETURN '';
  END IF;

  v_nfc := normalize(btrim(p_text), NFC);

  IF p_folding IS NOT NULL AND jsonb_typeof(p_folding) = 'object' AND p_folding <> '{}'::jsonb THEN
    v_len := char_length(v_nfc);
    FOR v_i IN 1..v_len LOOP
      v_ch := substr(v_nfc, v_i, 1);
      v_out := v_out || COALESCE(p_folding ->> v_ch, v_ch);
    END LOOP;
  ELSE
    v_out := v_nfc;
  END IF;

  -- Décomposition NFD puis suppression des diacritiques combinants (U+0300..U+036F) + unaccent
  v_out := regexp_replace(normalize(v_out, NFD), '[\u0300-\u036f]', '', 'g');
  v_out := lower(btrim(public.unaccent(v_out)));
  RETURN v_out;
END;
$$;
