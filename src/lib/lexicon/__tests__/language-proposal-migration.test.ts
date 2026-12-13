import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import type {Language} from '@/src/lib/lexicon/types';

describe('Jalon P0 · Migration SQL propositions de langues', () => {
  it('définit la migration 202612130001_language_proposals.sql avec RLS, triggers et limite de 3 brouillons', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/202612130001_language_proposals.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS created_by uuid');
    expect(sql).toContain('CREATE POLICY "languages_public_read_active"');
    expect(sql).toContain('CREATE POLICY "languages_contributor_propose"');
    expect(sql).toContain("WITH CHECK (created_by = auth.uid() AND status = 'draft')");
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.languages_before_insert()');
    expect(sql).toContain('>= 3 THEN');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.languages_after_insert()');
    expect(sql).toContain("VALUES (NEW.created_by, NEW.id, 'steward')");
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.languages_before_update()');
    expect(sql).toContain("RAISE EXCEPTION 'Seul un administrateur peut publier une langue'");
  });

  it('couvre les tests RLS de proposition dans scripts/test-rls.sql et expose created_by sur Language', () => {
    const rlsPath = path.resolve(process.cwd(), 'scripts/test-rls.sql');
    const rlsSql = fs.readFileSync(rlsPath, 'utf8');

    expect(rlsSql).toContain('test-contrib-3@mboalang.invalid');
    expect(rlsSql).toContain('prop-lang-1');
    expect(rlsSql).toContain('prop-lang-4');
    expect(rlsSql).toContain('Seul un administrateur peut publier une langue');

    const lang: Language = {
      id: 'l-1',
      code: 'test',
      name: 'Test',
      native_name: 'Test',
      country: 'CM',
      region: 'Centre',
      description: '',
      special_chars: [],
      search_folding: {},
      license: 'CC BY-SA 4.0',
      status: 'draft',
      created_by: '33333333-3333-4333-8333-333333333333',
    };
    expect(lang.created_by).toBe('33333333-3333-4333-8333-333333333333');
  });
});
