import {createClient, type SupabaseClient, type User} from '@supabase/supabase-js';
import type {NextFunction, Request, Response} from 'express';
import type {GlobalRole, LanguageMemberRole} from '../src/lib/lexicon/types';

export const PRIVILEGED_OPERATIONS = [
  'bulk-import',
  'signed-pending-audio-url',
  'promote-audio-bucket',
  'rate-limit',
  'audio-upload',
] as const;

export type PrivilegedOperation = (typeof PRIVILEGED_OPERATIONS)[number];

export interface AuthContext {
  user: User;
  jwt: string;
  globalRole: GlobalRole;
  displayName: string;
  memberships: Array<{language_id: string; role: LanguageMemberRole}>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      supabase?: SupabaseClient;
    }
  }
}

export function isServerSupabaseConfigured(): boolean {
  return Boolean(
    process.env.VITE_SUPABASE_URL?.trim() &&
      process.env.VITE_SUPABASE_ANON_KEY?.trim(),
  );
}

export function extractBearerToken(headerValue?: string): string | null {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

/**
 * Crée un client Supabase PAR REQUÊTE lié au JWT de l'utilisateur
 * afin que toutes les politiques Row Level Security (RLS) Postgres s'appliquent.
 */
export function createUserSupabaseClient(jwt: string): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error('Supabase URL ou clé anonyme manquante côté serveur.');
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    },
  });
}

export function createAnonSupabaseClient(): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error('Supabase URL ou clé anonyme manquante côté serveur.');
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * La service_role key est confinée strictement à une liste blanche explicite d'opérations.
 */
export function createPrivilegedServiceClient(
  operation: PrivilegedOperation,
): SupabaseClient {
  if (!PRIVILEGED_OPERATIONS.includes(operation)) {
    throw new Error(`Opération privilégiée non autorisée : ${String(operation)}`);
  }
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error(
      `Configuration serveur incomplète pour l'opération ${operation}.`,
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Middleware vérifiant le JWT Supabase via auth.getUser() puis instanciant
 * le client Supabase par requête soumis à la RLS.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isServerSupabaseConfigured()) {
    res.status(503).json({
      error: 'Supabase non configuré : route protégée indisponible en aperçu local.',
    });
    return;
  }

  const jwt = extractBearerToken(req.header('Authorization'));
  if (!jwt) {
    res.status(401).json({error: 'Jeton d’authentification manquant.'});
    return;
  }

  try {
    const userClient = createUserSupabaseClient(jwt);
    const {data: userData, error: userError} = await userClient.auth.getUser(jwt);
    if (userError || !userData.user) {
      res.status(401).json({error: 'Session invalide ou expirée.'});
      return;
    }

    const {data: profile} = await userClient
      .from('profiles')
      .select('display_name, global_role')
      .eq('id', userData.user.id)
      .maybeSingle();

    const {data: memberships} = await userClient
      .from('language_members')
      .select('language_id, role')
      .eq('user_id', userData.user.id);

    req.supabase = userClient;
    req.auth = {
      user: userData.user,
      jwt,
      globalRole: (profile?.global_role as GlobalRole | undefined) ?? 'contributor',
      displayName: profile?.display_name ?? userData.user.email ?? '',
      memberships:
        (memberships as Array<{
          language_id: string;
          role: LanguageMemberRole;
        }>) ?? [],
    };
    next();
  } catch {
    res.status(401).json({error: 'Vérification du jeton impossible.'});
  }
}
