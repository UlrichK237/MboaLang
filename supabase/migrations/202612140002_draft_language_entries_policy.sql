DROP POLICY IF EXISTS "entries_insert_contributor" ON public.entries;
CREATE POLICY "entries_insert_contributor" ON public.entries
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND created_by = auth.uid()
    AND (
      status IN ('draft', 'pending')
      OR (
        public.has_language_role(language_id, ARRAY['moderator', 'steward'])
        AND (
          public.is_global_admin()
          OR EXISTS (
            SELECT 1 FROM public.languages l
            WHERE l.id = language_id AND l.status = 'active'
          )
        )
      )
    )
  );
