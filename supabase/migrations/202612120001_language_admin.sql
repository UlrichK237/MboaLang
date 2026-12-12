CREATE OR REPLACE FUNCTION public.add_language_member_by_email(p_language_id uuid, p_email text, p_role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE v_user uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_language_role(p_language_id, ARRAY['steward']) THEN
    RAISE EXCEPTION 'Droits insuffisants';
  END IF;
  IF p_role NOT IN ('contributor', 'moderator', 'steward') THEN
    RAISE EXCEPTION 'Rôle invalide';
  END IF;
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_email));
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Aucun compte pour cet e-mail : la personne doit d''abord s''inscrire';
  END IF;
  INSERT INTO public.language_members (user_id, language_id, role)
  VALUES (v_user, p_language_id, p_role)
  ON CONFLICT (user_id, language_id) DO UPDATE SET role = EXCLUDED.role;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_language_members(p_language_id uuid)
RETURNS TABLE (user_id uuid, display_name text, email_masked text, role text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_language_role(p_language_id, ARRAY['steward']) THEN
    RAISE EXCEPTION 'Droits insuffisants';
  END IF;
  RETURN QUERY
    SELECT m.user_id, p.display_name,
           left(u.email, 1) || '***@' || split_part(u.email, '@', 2), m.role
    FROM public.language_members m
    JOIN public.profiles p ON p.id = m.user_id
    JOIN auth.users u ON u.id = m.user_id
    WHERE m.language_id = p_language_id
    ORDER BY m.role, p.display_name;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.add_language_member_by_email(uuid, text, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.add_language_member_by_email(uuid, text, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.list_language_members(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.list_language_members(uuid) TO authenticated;

ALTER TABLE public.languages
  ADD CONSTRAINT languages_code_format CHECK (code ~ '^[a-z0-9][a-z0-9-]{1,30}$');
