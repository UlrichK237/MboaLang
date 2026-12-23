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
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'test-contrib-3@mboalang.invalid',
    '{"name":"Test Contributeur 3"}'::jsonb,
    now(),
    now()
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'test-contrib-4@mboalang.invalid',
    '{"name":"Test Contributeur 4"}'::jsonb,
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

-- 8. Un responsable (steward) crée une catégorie mais ne peut pas créer une nouvelle langue active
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
    INSERT INTO public.languages (code, name, native_name, country, region, status)
    VALUES ('autre-langue-steward', 'Autre Langue', 'Autre Langue', 'Cameroun', 'Ouest', 'active');
  EXCEPTION
    WHEN others THEN
      IF SQLSTATE = '42501' OR SQLERRM LIKE '%seul un administrateur peut la publier%' THEN
        v_lang_insert_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_lang_insert_denied THEN
    RAISE EXCEPTION 'ECHEC test 8 : un responsable non admin ne doit pas pouvoir créer une langue active.';
  END IF;
  RAISE NOTICE 'OK [8/13] : un responsable crée une catégorie mais ne peut pas créer une langue active.';
END $$;

-- 9. Un contributeur propose une langue en draft et en devient automatiquement responsable (steward)
DO $$
DECLARE
  v_prop_lang_id uuid;
  v_created_by uuid;
  v_member_role text;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.languages (code, name, native_name, country, region, description, status)
  VALUES ('prop-lang-1', 'Langue Proposée 1', 'Langue Proposée 1', 'Cameroun', 'Centre', 'Proposition P0', 'draft')
  RETURNING id, created_by INTO v_prop_lang_id, v_created_by;

  RESET role;

  IF v_prop_lang_id IS NULL OR v_created_by IS DISTINCT FROM '33333333-3333-4333-8333-333333333333' THEN
    RAISE EXCEPTION 'ECHEC test 9 : le contributeur doit pouvoir créer une langue en draft avec son created_by.';
  END IF;

  SELECT role INTO v_member_role
  FROM public.language_members
  WHERE language_id = v_prop_lang_id
    AND user_id = '33333333-3333-4333-8333-333333333333';

  IF v_member_role IS DISTINCT FROM 'steward' THEN
    RAISE EXCEPTION 'ECHEC test 9 : le contributeur doit devenir steward de sa langue (trouvé %).', v_member_role;
  END IF;
  RAISE NOTICE 'OK [9/13] : un contributeur crée une langue en draft et devient responsable.';
END $$;

-- 10. Ce contributeur ne peut pas la créer en active ni la publier (UPDATE -> active)
DO $$
DECLARE
  v_prop_lang_id uuid;
  v_active_insert_denied boolean := false;
  v_publish_denied boolean := false;
BEGIN
  SELECT id INTO v_prop_lang_id FROM public.languages WHERE code = 'prop-lang-1';

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.languages (code, name, native_name, country, region, status)
    VALUES ('prop-lang-active', 'Langue Active Interdite', 'Langue Active Interdite', 'Cameroun', 'Nord', 'active');
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%seul un administrateur peut la publier%' OR SQLSTATE = '42501' THEN
        v_active_insert_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  BEGIN
    UPDATE public.languages
    SET status = 'active'
    WHERE id = v_prop_lang_id;
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%Seul un administrateur peut publier une langue%' OR SQLSTATE = '42501' THEN
        v_publish_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_active_insert_denied OR NOT v_publish_denied THEN
    RAISE EXCEPTION 'ECHEC test 10 : création en active (%) et publication (%) doivent être refusées au contributeur.',
      v_active_insert_denied, v_publish_denied;
  END IF;
  RAISE NOTICE 'OK [10/13] : un contributeur ne peut ni créer en active ni publier sa langue.';
END $$;

-- 11. La 4e langue en attente (draft) du même contributeur est refusée
DO $$
DECLARE
  v_fourth_denied boolean := false;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.languages (code, name, native_name, country, region, status)
  VALUES ('prop-lang-2', 'Langue Proposée 2', 'Langue Proposée 2', 'Cameroun', 'Est', 'draft');

  INSERT INTO public.languages (code, name, native_name, country, region, status)
  VALUES ('prop-lang-3', 'Langue Proposée 3', 'Langue Proposée 3', 'Cameroun', 'Sud', 'draft');

  BEGIN
    INSERT INTO public.languages (code, name, native_name, country, region, status)
    VALUES ('prop-lang-4', 'Langue Proposée 4', 'Langue Proposée 4', 'Cameroun', 'Ouest', 'draft');
  EXCEPTION
    WHEN others THEN
      IF SQLERRM LIKE '%3 langues en attente de validation%' THEN
        v_fourth_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_fourth_denied THEN
    RAISE EXCEPTION 'ECHEC test 11 : la 4e langue en attente du même contributeur aurait dû être refusée !';
  END IF;
  RAISE NOTICE 'OK [11/13] : la 4e langue en attente de validation est refusée.';
END $$;

-- 12. Un autre contributeur et un visiteur (anon) ne voient pas la langue en draft
DO $$
DECLARE
  v_other_contrib_count integer;
  v_anon_count integer;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT count(*) INTO v_other_contrib_count
  FROM public.languages
  WHERE code = 'prop-lang-1';

  RESET role;

  PERFORM set_config('role', 'anon', true);

  SELECT count(*) INTO v_anon_count
  FROM public.languages
  WHERE code = 'prop-lang-1';

  RESET role;

  IF v_other_contrib_count <> 0 OR v_anon_count <> 0 THEN
    RAISE EXCEPTION 'ECHEC test 12 : une langue en draft doit être invisible aux tiers (autre=%, anon=%).',
      v_other_contrib_count, v_anon_count;
  END IF;
  RAISE NOTICE 'OK [12/13] : une langue en draft est invisible pour les autres contributeurs et visiteurs.';
END $$;

-- 13. Un admin publie la langue et le public (anon + tiers) la voit
DO $$
DECLARE
  v_anon_count integer;
  v_other_contrib_count integer;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  UPDATE public.languages
  SET status = 'active'
  WHERE code = 'prop-lang-1';

  RESET role;

  PERFORM set_config('role', 'anon', true);
  SELECT count(*) INTO v_anon_count FROM public.languages WHERE code = 'prop-lang-1';
  RESET role;

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT count(*) INTO v_other_contrib_count FROM public.languages WHERE code = 'prop-lang-1';
  RESET role;

  IF v_anon_count <> 1 OR v_other_contrib_count <> 1 THEN
    RAISE EXCEPTION 'ECHEC test 13 : après publication admin, le public (anon=%, tiers=%) doit voir la langue.',
      v_anon_count, v_other_contrib_count;
  END IF;
  RAISE NOTICE 'OK [13/15] : un admin publie la langue et le public la voit.';
END $$;

-- 14. Politiques reviews : contributeur refusé, usurpation de reviewer_id refusée, responsable et admin autorisés
DO $$
DECLARE
  v_entry_id uuid;
  v_lang_id uuid;
  v_contrib_insert_denied boolean := false;
  v_spoof_denied boolean := false;
  v_contrib_read_count integer;
  v_steward_review_id uuid;
  v_admin_review_id uuid;
BEGIN
  SELECT id INTO v_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  -- Crée une entrée cible en tant qu'admin
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.entries (language_id, headword, headword_folded, entry_type, source, status, created_by)
  VALUES (v_lang_id, 'mot-review-test', 'mot-review-test', 'word', 'communauté', 'pending', '44444444-4444-4444-8444-444444444444')
  RETURNING id INTO v_entry_id;

  RESET role;

  -- Un simple contributeur (4444...) est refusé en INSERT et ne voit rien en SELECT
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.reviews (target_type, target_id, reviewer_id, decision, comment)
    VALUES ('entry', v_entry_id, '44444444-4444-4444-8444-444444444444', 'approved', 'Test interdit');
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_contrib_insert_denied := true;
    WHEN others THEN
      IF SQLSTATE = '42501' THEN
        v_contrib_insert_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  -- Un responsable (1111..., steward sur langue-test-l0) ne peut pas usurper reviewer_id
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.reviews (target_type, target_id, reviewer_id, decision, comment)
    VALUES ('entry', v_entry_id, '22222222-2222-4222-8222-222222222222', 'approved', 'Usurpation');
  EXCEPTION
    WHEN others THEN
      IF SQLSTATE = '42501' THEN
        v_spoof_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  -- Le responsable avec son propre reviewer_id réussit
  INSERT INTO public.reviews (target_type, target_id, reviewer_id, decision, comment)
  VALUES ('entry', v_entry_id, '11111111-1111-4111-8111-111111111111', 'approved', 'OK steward')
  RETURNING id INTO v_steward_review_id;

  RESET role;

  -- L'admin réussit aussi avec son propre reviewer_id
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.reviews (target_type, target_id, reviewer_id, decision, comment)
  VALUES ('entry', v_entry_id, '22222222-2222-4222-8222-222222222222', 'rejected', 'Test admin')
  RETURNING id INTO v_admin_review_id;

  RESET role;

  -- Vérifier que le contributeur 4444 ne lit aucune review
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT count(*) INTO v_contrib_read_count FROM public.reviews;
  RESET role;

  IF NOT v_contrib_insert_denied OR NOT v_spoof_denied OR v_contrib_read_count <> 0 OR v_steward_review_id IS NULL OR v_admin_review_id IS NULL THEN
    RAISE EXCEPTION 'ECHEC test 14 : reviews RLS (contrib_denied=%, spoof_denied=%, read_count=%, steward=%, admin=%)',
      v_contrib_insert_denied, v_spoof_denied, v_contrib_read_count, v_steward_review_id, v_admin_review_id;
  END IF;
  RAISE NOTICE 'OK [14/15] : reviews refuse contributeur et usurpation de reviewer_id, autorise responsable et admin.';
END $$;

-- 15. Entrées d'une langue en brouillon : un responsable non admin ne peut pas insérer directement en validated
DO $$
DECLARE
  v_draft_lang_id uuid;
  v_active_lang_id uuid;
  v_steward_validated_on_draft_denied boolean := false;
  v_steward_pending_entry_id uuid;
  v_admin_validated_entry_id uuid;
  v_steward_active_validated_id uuid;
BEGIN
  SELECT id INTO v_draft_lang_id FROM public.languages WHERE code = 'prop-lang-2';
  SELECT id INTO v_active_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  -- 3333... est steward sur prop-lang-2 (status = 'draft')
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.entries (language_id, headword, headword_folded, entry_type, source, status, created_by)
    VALUES (v_draft_lang_id, 'mot-draft-valide', 'mot-draft-valide', 'word', 'cahier', 'validated', '33333333-3333-4333-8333-333333333333');
  EXCEPTION
    WHEN others THEN
      IF SQLSTATE = '42501' THEN
        v_steward_validated_on_draft_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  -- En revanche il peut insérer en pending sur sa langue en brouillon
  INSERT INTO public.entries (language_id, headword, headword_folded, entry_type, source, status, created_by)
  VALUES (v_draft_lang_id, 'mot-draft-pending', 'mot-draft-pending', 'word', 'cahier', 'pending', '33333333-3333-4333-8333-333333333333')
  RETURNING id INTO v_steward_pending_entry_id;

  RESET role;

  -- Un responsable sur langue ACTIVE peut insérer en validated
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.entries (language_id, headword, headword_folded, entry_type, source, status, created_by)
  VALUES (v_active_lang_id, 'mot-active-valide', 'mot-active-valide', 'word', 'cahier', 'validated', '11111111-1111-4111-8111-111111111111')
  RETURNING id INTO v_steward_active_validated_id;

  RESET role;

  -- Un admin global peut insérer en validated même sur une langue en brouillon
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.entries (language_id, headword, headword_folded, entry_type, source, status, created_by)
  VALUES (v_draft_lang_id, 'mot-admin-draft', 'mot-admin-draft', 'word', 'cahier', 'validated', '22222222-2222-4222-8222-222222222222')
  RETURNING id INTO v_admin_validated_entry_id;

  RESET role;

  IF NOT v_steward_validated_on_draft_denied OR v_steward_pending_entry_id IS NULL OR v_steward_active_validated_id IS NULL OR v_admin_validated_entry_id IS NULL THEN
    RAISE EXCEPTION 'ECHEC test 15 : entries sur langue brouillon (denied=%, pending=%, active_steward=%, admin=%)',
      v_steward_validated_on_draft_denied, v_steward_pending_entry_id, v_steward_active_validated_id, v_admin_validated_entry_id;
  END IF;
  RAISE NOTICE 'OK [15/15] : entries_insert_contributor bloque validated sur langue brouillon pour non-admin.';
END $$;

-- 16. Entrées vocales sans écriture : création par un contributeur, refus sans drapeau, refus de publication, invisibilité visiteur
DO $$
DECLARE
  v_active_lang_id uuid;
  v_voice_entry_id uuid;
  v_no_flag_denied boolean := false;
  v_publish_insert_denied boolean := false;
  v_publish_update_denied boolean := false;
  v_anon_voice_count integer;
BEGIN
  SELECT id INTO v_active_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  -- Un contributeur (4444...) crée une entrée vocale en pending (headword NULL + needs_transcription = true)
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.entries (language_id, headword, headword_folded, needs_transcription, entry_type, source, status, created_by)
  VALUES (v_active_lang_id, NULL, '', true, 'word', 'communauté', 'pending', '44444444-4444-4444-8444-444444444444')
  RETURNING id INTO v_voice_entry_id;

  -- Refus d'une entrée sans écriture ni drapeau (headword NULL + needs_transcription = false)
  BEGIN
    INSERT INTO public.entries (language_id, headword, headword_folded, needs_transcription, entry_type, source, status, created_by)
    VALUES (v_active_lang_id, NULL, '', false, 'word', 'communauté', 'pending', '44444444-4444-4444-8444-444444444444');
  EXCEPTION
    WHEN check_violation THEN
      v_no_flag_denied := true;
  END;

  RESET role;

  -- Même un admin ne peut pas publier (status = 'validated') une entrée sans mot écrit
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.entries (language_id, headword, headword_folded, needs_transcription, entry_type, source, status, created_by)
    VALUES (v_active_lang_id, NULL, '', true, 'word', 'communauté', 'validated', '22222222-2222-4222-8222-222222222222');
  EXCEPTION
    WHEN check_violation THEN
      v_publish_insert_denied := true;
  END;

  BEGIN
    UPDATE public.entries
    SET status = 'validated'
    WHERE id = v_voice_entry_id;
  EXCEPTION
    WHEN check_violation THEN
      v_publish_update_denied := true;
  END;

  RESET role;

  -- Un visiteur (anon) ne voit jamais l'entrée vocale à transcrire
  PERFORM set_config('role', 'anon', true);
  SELECT count(*) INTO v_anon_voice_count
  FROM public.entries
  WHERE id = v_voice_entry_id;
  RESET role;

  IF v_voice_entry_id IS NULL
     OR NOT v_no_flag_denied
     OR NOT v_publish_insert_denied
     OR NOT v_publish_update_denied
     OR v_anon_voice_count <> 0 THEN
    RAISE EXCEPTION 'ECHEC test 16 : entrée vocale (id=%, no_flag=%, pub_ins=%, pub_upd=%, anon=%)',
      v_voice_entry_id, v_no_flag_denied, v_publish_insert_denied, v_publish_update_denied, v_anon_voice_count;
  END IF;
  RAISE NOTICE 'OK [16/17] : entrée vocale créée en pending, refus sans drapeau/publication, invisible aux visiteurs.';
END $$;

-- 17. language_prompts : anon refusé (droits explicites), lecture pour utilisateur connecté, écriture réservée aux responsables et admins
DO $$
DECLARE
  v_lang_id uuid;
  v_prompt_id uuid;
  v_anon_denied boolean := false;
  v_contrib_insert_denied boolean := false;
  v_contrib_read_count integer := 0;
  v_steward_prompt_id uuid;
  v_admin_prompt_id uuid;
BEGIN
  SELECT id INTO v_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  IF has_table_privilege('anon', 'public.language_prompts', 'SELECT') THEN
    RAISE EXCEPTION 'ECHEC test 17 : anon ne doit avoir aucun privilège sur language_prompts';
  END IF;

  -- Anon reçoit permission denied
  PERFORM set_config('role', 'anon', true);
  BEGIN
    PERFORM count(*) FROM public.language_prompts;
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_anon_denied := true;
  END;
  RESET role;

  -- Le responsable (1111..., steward sur langue-test-l0) peut insérer et modifier une invite
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.language_prompts (language_id, text_fr, text_en, position)
  VALUES (v_lang_id, 'Bonjour le matin', 'Good morning', 1)
  RETURNING id INTO v_steward_prompt_id;

  RESET role;

  -- Un admin global (2222...) peut aussi insérer une invite
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.language_prompts (language_id, text_fr, position)
  VALUES (v_lang_id, 'De l''eau fraîche', 2)
  RETURNING id INTO v_admin_prompt_id;

  RESET role;

  -- Un simple contributeur (4444...) peut lire les invites mais ne peut pas écrire
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT count(*) INTO v_contrib_read_count
  FROM public.language_prompts
  WHERE language_id = v_lang_id
    AND id IN (v_steward_prompt_id, v_admin_prompt_id);

  BEGIN
    INSERT INTO public.language_prompts (language_id, text_fr, position)
    VALUES (v_lang_id, 'Invite interdite', 3)
    RETURNING id INTO v_prompt_id;
  EXCEPTION
    WHEN others THEN
      IF SQLSTATE = '42501' THEN
        v_contrib_insert_denied := true;
      ELSE
        RESET role;
        RAISE;
      END IF;
  END;

  RESET role;

  IF NOT v_anon_denied
     OR NOT v_contrib_insert_denied
     OR v_contrib_read_count <> 2
     OR v_steward_prompt_id IS NULL
     OR v_admin_prompt_id IS NULL THEN
    RAISE EXCEPTION 'ECHEC test 17 : language_prompts RLS (anon=%, contrib_ins=%, read=%, steward=%, admin=%)',
      v_anon_denied, v_contrib_insert_denied, v_contrib_read_count, v_steward_prompt_id, v_admin_prompt_id;
  END IF;

  RAISE NOTICE 'OK [17/19] : language_prompts bloque anon, autorise la lecture connectée et limite l''écriture aux responsables et admins.';
END $$;

-- 18. prompt_id et prompt_answer_counts : anon refusé, comptage agrégé sans donnée personnelle, entrées rejetées exclues
DO $$
DECLARE
  v_lang_id uuid;
  v_prompt_a uuid;
  v_prompt_b uuid;
  v_entry_pending uuid;
  v_entry_rejected uuid;
  v_anon_denied boolean := false;
  v_count_a bigint := 0;
  v_count_b bigint := 0;
  v_col_names text[];
BEGIN
  SELECT id INTO v_lang_id FROM public.languages WHERE code = 'langue-test-l0';

  -- Vérifier strictement les colonnes de retour (aucune donnée personnelle)
  SELECT array_agg(attname::text ORDER BY attnum)
  INTO v_col_names
  FROM (
    SELECT unnest(proargnames) AS attname, generate_subscripts(proargnames, 1) AS attnum
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'prompt_answer_counts'
  ) cols;

  IF v_col_names IS DISTINCT FROM ARRAY['p_language_id', 'prompt_id', 'answers'] THEN
    RAISE EXCEPTION 'ECHEC test 18 : signature/colonnes inattendues pour prompt_answer_counts (%)', v_col_names;
  END IF;

  IF has_function_privilege('anon', 'public.prompt_answer_counts(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 18 : anon ne doit pas pouvoir exécuter prompt_answer_counts';
  END IF;

  -- Créer deux invites en tant qu'admin (2222...)
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.language_prompts (language_id, text_fr, position)
  VALUES (v_lang_id, 'Invite comptage A', 10)
  RETURNING id INTO v_prompt_a;

  INSERT INTO public.language_prompts (language_id, text_fr, position)
  VALUES (v_lang_id, 'Invite comptage B', 11)
  RETURNING id INTO v_prompt_b;

  RESET role;

  -- Un contributeur (4444...) crée 1 entrée pending sur A et 1 entrée rejected sur B
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.entries (language_id, headword, needs_transcription, entry_type, source, status, created_by, prompt_id)
  VALUES (v_lang_id, NULL, true, 'word', 'communauté', 'pending', '44444444-4444-4444-8444-444444444444', v_prompt_a)
  RETURNING id INTO v_entry_pending;

  INSERT INTO public.entries (language_id, headword, needs_transcription, entry_type, source, status, created_by, prompt_id)
  VALUES (v_lang_id, NULL, true, 'word', 'communauté', 'pending', '44444444-4444-4444-8444-444444444444', v_prompt_b)
  RETURNING id INTO v_entry_rejected;

  RESET role;

  -- L'entrée sur B passe en rejected (simulation modération / service)
  UPDATE public.entries SET status = 'rejected' WHERE id = v_entry_rejected;

  -- Anon ne peut pas exécuter la fonction
  PERFORM set_config('role', 'anon', true);
  BEGIN
    PERFORM * FROM public.prompt_answer_counts(v_lang_id);
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_anon_denied := true;
  END;
  RESET role;

  -- Un autre utilisateur connecté (3333...) voit les compteurs agrégés sans PII
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT COALESCE(answers, 0) INTO v_count_a
  FROM public.prompt_answer_counts(v_lang_id)
  WHERE prompt_id = v_prompt_a;

  SELECT COALESCE(answers, 0) INTO v_count_b
  FROM public.prompt_answer_counts(v_lang_id)
  WHERE prompt_id = v_prompt_b;

  RESET role;

  IF NOT v_anon_denied
     OR v_entry_pending IS NULL
     OR v_entry_rejected IS NULL
     OR COALESCE(v_count_a, 0) <> 1
     OR COALESCE(v_count_b, 0) <> 0 THEN
    RAISE EXCEPTION 'ECHEC test 18 : prompt_answer_counts (anon=%, count_a=%, count_b=%)',
      v_anon_denied, v_count_a, v_count_b;
  END IF;

  -- Vérifier ON DELETE SET NULL sur la FK entries.prompt_id
  DELETE FROM public.language_prompts WHERE id = v_prompt_a;
  IF (SELECT prompt_id FROM public.entries WHERE id = v_entry_pending) IS NOT NULL THEN
    RAISE EXCEPTION 'ECHEC test 18 : entries.prompt_id doit passer à NULL à la suppression de l''invite';
  END IF;

  RAISE NOTICE 'OK [18/19] : entries.prompt_id et prompt_answer_counts protègent anon, excluent rejected et ne divulguent aucune donnée personnelle.';
END $$;

-- 19. Thèmes et invites par défaut : 17 thèmes et 392 invites créés automatiquement, default_prompts et seed_language_defaults interdits aux utilisateurs connectés
DO $$
DECLARE
  v_new_lang_id uuid;
  v_themes_count integer := 0;
  v_prompts_count integer := 0;
  v_read_default_prompts_denied boolean := false;
  v_call_seed_fn_denied boolean := false;
BEGIN
  IF has_table_privilege('authenticated', 'public.default_prompts', 'SELECT') THEN
    RAISE EXCEPTION 'ECHEC test 19 : authenticated ne doit pas pouvoir lire public.default_prompts';
  END IF;

  IF has_function_privilege('authenticated', 'public.seed_language_defaults(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ECHEC test 19 : authenticated ne doit pas pouvoir exécuter public.seed_language_defaults(uuid)';
  END IF;

  -- Créer une nouvelle langue en tant qu'admin (2222...) : le trigger doit créer 17 thèmes et 392 invites
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.languages (code, name, native_name, country, region, description, status)
  VALUES ('langue-test-defaults', 'Langue Test Défauts', 'Langue Test Défauts', 'Cameroun', 'Centre', 'Test thèmes et invites par défaut', 'active')
  RETURNING id INTO v_new_lang_id;

  RESET role;

  SELECT count(*) INTO v_themes_count
  FROM public.categories
  WHERE language_id = v_new_lang_id;

  SELECT count(*) INTO v_prompts_count
  FROM public.language_prompts
  WHERE language_id = v_new_lang_id;

  -- Un utilisateur connecté (4444...) ne peut ni lire default_prompts ni appeler seed_language_defaults
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}'::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    PERFORM count(*) FROM public.default_prompts;
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_read_default_prompts_denied := true;
  END;

  BEGIN
    PERFORM public.seed_language_defaults(v_new_lang_id);
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_call_seed_fn_denied := true;
  END;

  RESET role;

  IF v_new_lang_id IS NULL
     OR v_themes_count <> 17
     OR v_prompts_count <> 392
     OR NOT v_read_default_prompts_denied
     OR NOT v_call_seed_fn_denied THEN
    RAISE EXCEPTION 'ECHEC test 19 : défauts langue (id=%, themes=%, prompts=%, read_denied=%, seed_denied=%)',
      v_new_lang_id, v_themes_count, v_prompts_count, v_read_default_prompts_denied, v_call_seed_fn_denied;
  END IF;

  RAISE NOTICE 'OK [19/19] : une nouvelle langue reçoit 17 thèmes et 392 invites ; default_prompts et seed_language_defaults sont refusés aux utilisateurs connectés.';
END $$;

ROLLBACK;
