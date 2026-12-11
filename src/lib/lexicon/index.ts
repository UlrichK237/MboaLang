import {getBrowserSupabaseClient} from '@/src/lib/supabase/client';
import {isSupabaseConfigured} from './config';
import {LocalPreviewRepository} from './local-preview-repository';
import type {LexiconRepository} from './repository';
import {SupabaseLexiconRepository} from './supabase-repository';

export {isSupabaseConfigured};

let localRepo: LocalPreviewRepository | null = null;
let supabaseRepo: SupabaseLexiconRepository | null = null;

export function getLexiconRepository(): LexiconRepository {
  if (isSupabaseConfigured()) {
    const client = getBrowserSupabaseClient();
    if (client) {
      if (!supabaseRepo) {
        supabaseRepo = new SupabaseLexiconRepository(client);
      }
      return supabaseRepo;
    }
  }

  if (!localRepo) {
    localRepo = new LocalPreviewRepository();
  }
  return localRepo;
}
