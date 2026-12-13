DROP POLICY IF EXISTS "reviews_staff_all" ON public.reviews;
CREATE POLICY "reviews_staff_read" ON public.reviews
  FOR SELECT USING (
    public.is_global_admin()
    OR public.is_global_moderator()
    OR EXISTS (SELECT 1 FROM public.language_members lm
               WHERE lm.user_id = auth.uid() AND lm.role IN ('moderator', 'steward'))
  );
CREATE POLICY "reviews_staff_insert" ON public.reviews
  FOR INSERT WITH CHECK (
    reviewer_id = auth.uid()
    AND (
      public.is_global_admin()
      OR public.is_global_moderator()
      OR EXISTS (SELECT 1 FROM public.language_members lm
                 WHERE lm.user_id = auth.uid() AND lm.role IN ('moderator', 'steward'))
    )
  );
