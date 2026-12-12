-- Script de vérification RLS & privilèges MboaLang
-- Exécution (transaction annulée en fin de script, sans trace persistante) :
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f scripts/test-rls.sql

BEGIN;

-- Jeu d'utilisateurs éphémères (supprimés automatiquement au ROLLBACK)
INSERT INTO auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  raw_user_meta_data,
  created_at,
  updated_at
)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'test-contrib-1@mboalang.invalid',
    '{"name":"Test Contributeur 1"}'::jsonb,
    now(),
    now()
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'test-contrib-2@mboalang.invalid',
    '{"name":"Test Contributeur 2"}'::jsonb,
    now(),
    now()
  )
ON CONFLICT (id) DO NOTHING;

-- 1. Création du premier administrateur depuis la session Postgres / SQL Editor (auth.uid() IS NULL)
DO $$
DECLARE
  v_role text;
BEGIN
  UPDATE public.profiles
  SET global_role = 'admin'
  WHERE id = '22222222-2222-4222-8222-222222222222';

  SELECT global_role INTO v_role
  FROM public.profiles
  WHERE id = '22222222-2222-4222-8222-222222222222';

  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'ECHEC test 1 : création du premier admin impossible depuis session_user postgres/supabase_admin';
  END IF;
  RAISE NOTICE 'OK [1/4] : création du premier admin autorisée depuis session Postgres.';
END $$;

-- 2. Lecture de profiles par un utilisateur connecté (voit uniquement son propre profil, pas celui d'un tiers)
DO $$
DECLARE
  v_own_count integer;
  v_other_count integer;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT count(*) INTO v_own_count
  FROM public.profiles
  WHERE id = '11111111-1111-4111-8111-111111111111';

  SELECT count(*) INTO v_other_count
  FROM public.profiles
  WHERE id = '22222222-2222-4222-8222-222222222222';

  IF v_own_count <> 1 THEN
    RAISE EXCEPTION 'ECHEC test 2 : l''utilisateur connecté doit pouvoir lire son propre profil (trouvé %)', v_own_count;
  END IF;
  IF v_other_count <> 0 THEN
    RAISE EXCEPTION 'ECHEC test 2 : un contributeur ne doit pas voir le profil d''un tiers (trouvé %)', v_other_count;
  END IF;

  RESET role;
  RAISE NOTICE 'OK [2/4] : lecture RLS de profiles par un utilisateur connecté conforme.';
END $$;

-- 3. Auto-promotion refusée (un contributeur connecté ne peut pas passer son propre global_role à admin)
DO $$
DECLARE
  v_blocked boolean := false;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    UPDATE public.profiles
    SET global_role = 'admin'
    WHERE id = '11111111-1111-4111-8111-111111111111';
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%Modification de son propre global_role strictement interdite%' THEN
        v_blocked := true;
      ELSE
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_blocked THEN
    RAISE EXCEPTION 'ECHEC test 3 : l''auto-promotion global_role aurait dû être bloquée !';
  END IF;
  RAISE NOTICE 'OK [3/4] : auto-promotion global_role correctement bloquée.';
END $$;

-- 4. Accès anon refusé aux deux fonctions privilégiées (consume_rate_limit & recompute_language_folding)
DO $$
DECLARE
  v_rl_denied boolean := false;
  v_fold_denied boolean := false;
BEGIN
  IF has_function_privilege('anon', 'public.consume_rate_limit(text, integer, integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 4 : anon conserve EXECUTE sur consume_rate_limit';
  END IF;
  IF has_function_privilege('anon', 'public.recompute_language_folding(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 4 : anon conserve EXECUTE sur recompute_language_folding';
  END IF;

  PERFORM set_config('role', 'anon', true);

  BEGIN
    PERFORM * FROM public.consume_rate_limit('rls-test', 60, 5);
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_rl_denied := true;
  END;

  BEGIN
    PERFORM public.recompute_language_folding('00000000-0000-0000-0000-000000000000'::uuid);
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_fold_denied := true;
  END;

  RESET role;

  IF NOT v_rl_denied OR NOT v_fold_denied THEN
    RAISE EXCEPTION 'ECHEC test 4 : l''exécution anon aurait dû échouer (rate_limit=%, folding=%)', v_rl_denied, v_fold_denied;
  END IF;
  RAISE NOTICE 'OK [4/8] : accès anon refusé sur consume_rate_limit et recompute_language_folding.';
END $$;

-- 5. Un admin crée une langue
DO $$
DECLARE
  v_lang_id uuid;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.languages (code, name, native_name, country, region, description, status)
  VALUES ('langue-test-l0', 'Langue Test L0', 'Langue Test L0', 'Cameroun', 'Littoral', 'Test L0', 'active')
  RETURNING id INTO v_lang_id;

  RESET role;

  IF v_lang_id IS NULL THEN
    RAISE EXCEPTION 'ECHEC test 5 : l''administrateur doit pouvoir créer une langue.';
  END IF;
  RAISE NOTICE 'OK [5/8] : un admin crée une langue.';
END $$;

-- 6. Un code invalide est rejeté (contrainte languages_code_format)
DO $$
DECLARE
  v_invalid_rejected boolean := false;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.languages (code, name, native_name, country, region)
    VALUES ('Code Invalide!', 'Langue Invalide', 'Langue Invalide', 'Cameroun', 'Centre');
  EXCEPTION
    WHEN check_violation THEN
      v_invalid_rejected := true;
  END;

  RESET role;

  IF NOT v_invalid_rejected THEN
    RAISE EXCEPTION 'ECHEC test 6 : le code langue invalide aurait dû être rejeté par languages_code_format !';
  END IF;
  RAISE NOTICE 'OK [6/8] : code langue invalide rejeté.';
END $$;

-- 7. Un contributeur et anon sont refusés sur add_language_member_by_email et list_language_members
DO $$
DECLARE
  v_lang_id uuid;
  v_anon_add_denied boolean := false;
  v_anon_list_denied boolean := false;
  v_contrib_add_denied boolean := false;
  v_contrib_list_denied boolean := false;
BEGIN
  SELECT id INTO v_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  IF has_function_privilege('anon', 'public.add_language_member_by_email(uuid, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 7 : anon conserve EXECUTE sur add_language_member_by_email';
  END IF;
  IF has_function_privilege('anon', 'public.list_language_members(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 7 : anon conserve EXECUTE sur list_language_members';
  END IF;

  PERFORM set_config('role', 'anon', true);

  BEGIN
    PERFORM public.add_language_member_by_email(v_lang_id, 'test-contrib-1@mboalang.invalid', 'moderator');
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_anon_add_denied := true;
  END;

  BEGIN
    PERFORM * FROM public.list_language_members(v_lang_id);
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_anon_list_denied := true;
  END;

  RESET role;

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    PERFORM public.add_language_member_by_email(v_lang_id, 'test-contrib-2@mboalang.invalid', 'contributor');
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%Droits insuffisants%' THEN
        v_contrib_add_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  BEGIN
    PERFORM * FROM public.list_language_members(v_lang_id);
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%Droits insuffisants%' THEN
        v_contrib_list_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_anon_add_denied OR NOT v_anon_list_denied OR NOT v_contrib_add_denied OR NOT v_contrib_list_denied THEN
    RAISE EXCEPTION 'ECHEC test 7 : refus attendu (anon_add=%, anon_list=%, contrib_add=%, contrib_list=%)',
      v_anon_add_denied, v_anon_list_denied, v_contrib_add_denied, v_contrib_list_denied;
  END IF;
  RAISE NOTICE 'OK [7/8] : contributeur et anon refusés sur add_language_member_by_email et list_language_members.';
END $$;

-- 8. Un responsable (steward) crée une catégorie mais ne peut pas créer une nouvelle langue
DO $$
DECLARE
  v_lang_id uuid;
  v_cat_id uuid;
  v_lang_insert_denied boolean := false;
BEGIN
  SELECT id INTO v_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  -- L'administrateur nomme test-contrib-1 responsable (steward) de la langue
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  PERFORM public.add_language_member_by_email(v_lang_id, 'test-contrib-1@mboalang.invalid', 'steward');
  RESET role;

  -- Passage dans la session du responsable (global_role = 'contributor', steward sur v_lang_id)
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.categories (language_id, slug, name_fr, name_en)
  VALUES (v_lang_id, 'salutations-test', 'Salutations Test', 'Greetings Test')
  RETURNING id INTO v_cat_id;

  IF v_cat_id IS NULL THEN
    RESET role;
    RAISE EXCEPTION 'ECHEC test 8 : le responsable doit pouvoir créer une catégorie sur sa langue.';
  END IF;

  BEGIN
    INSERT INTO public.languages (code, name, native_name, country, region)
    VALUES ('autre-langue-steward', 'Autre Langue', 'Autre Langue', 'Cameroun', 'Ouest');
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_lang_insert_denied := true;
  END;

  RESET role;

  IF NOT v_lang_insert_denied THEN
    RAISE EXCEPTION 'ECHEC test 8 : un responsable non admin ne doit pas pouvoir créer une nouvelle langue.';
  END IF;
  RAISE NOTICE 'OK [8/8] : un responsable crée une catégorie mais ne peut pas créer une nouvelle langue.';
END $$;

ROLLBACK;
