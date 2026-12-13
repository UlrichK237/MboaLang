import {getBrowserSupabaseClient} from '@/src/lib/supabase/client';
import {isSupabaseConfigured} from './config';
import {
  LocalPreviewRepository,
  type PreviewActor,
} from './local-preview-repository';
import type {LexiconRepository} from './repository';
import {SupabaseLexiconRepository} from './supabase-repository';

export {isSupabaseConfigured};

let localRepo: LocalPreviewRepository | null = null;
let supabaseRepo: SupabaseLexiconRepository | null = null;
let pendingActor: PreviewActor | null = null;

export function syncLocalPreviewActor(actor: PreviewActor): void {
  pendingActor = actor;
  if (localRepo) {
    localRepo.setPreviewActor(actor);
  }
}

export function resetLocalPreviewRepositoryForTest(): void {
  localRepo = null;
  pendingActor = null;
}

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
    if (pendingActor) {
      localRepo.setPreviewActor(pendingActor);
    }
  }
  return localRepo;
}

