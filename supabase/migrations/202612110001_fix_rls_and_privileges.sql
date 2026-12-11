CREATE OR REPLACE FUNCTION public.is_global_moderator()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND global_role = 'moderator');
$$;
DROP POLICY IF EXISTS "profiles_read_own_or_staff" ON public.profiles;
CREATE POLICY "profiles_read_own_or_staff" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_global_admin() OR public.is_global_moderator());

CREATE OR REPLACE FUNCTION public.prevent_self_role_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_caller_role text;
BEGIN
  IF NEW.global_role IS DISTINCT FROM OLD.global_role THEN
    IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
    IF auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin') THEN RETURN NEW; END IF;
    IF auth.uid() IS NULL OR OLD.id = auth.uid() THEN
      RAISE EXCEPTION 'Modification de son propre global_role strictement interdite';
    END IF;
    SELECT global_role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF v_caller_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Seul un administrateur peut modifier le global_role d''un tiers';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.recompute_language_folding(uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.recompute_language_folding(uuid) TO service_role;
ALTER FUNCTION public.on_language_folding_changed() SECURITY DEFINER SET search_path = public;
DROP POLICY IF EXISTS "storage_audio_pending_auth_insert" ON storage.objects;
