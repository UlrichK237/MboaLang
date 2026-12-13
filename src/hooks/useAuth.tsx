import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  isSupabaseConfigured,
  syncLocalPreviewActor,
} from '@/src/lib/lexicon';
import type {UserRoleContext} from '@/src/lib/lexicon/permissions';
import type {GlobalRole, LanguageMemberRole} from '@/src/lib/lexicon/types';
import {getBrowserSupabaseClient} from '@/src/lib/supabase/client';

export class AuthActionError extends Error {
  public readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'AuthActionError';
    this.code = code;
  }
}

export function mapSupabaseAuthError(
  rawMessage: string,
  locale: 'fr' | 'en' = 'fr',
): {message: string; code?: string} {
  const normalized = rawMessage.toLowerCase();
  if (normalized.includes('email not confirmed')) {
    return {
      code: 'email_not_confirmed',
      message:
        locale === 'fr'
          ? 'Adresse e-mail non confirmée. Vérifiez votre boîte mail ou renvoyez l’e-mail de confirmation.'
          : 'Email address not confirmed yet. Check your inbox or resend the confirmation email.',
    };
  }
  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid credentials')
  ) {
    return {
      code: 'invalid_credentials',
      message:
        locale === 'fr'
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : 'Incorrect email or password.',
    };
  }
  if (normalized.includes('user already registered')) {
    return {
      code: 'user_already_registered',
      message:
        locale === 'fr'
          ? 'Un compte existe déjà avec cette adresse e-mail.'
          : 'An account already exists with this email address.',
    };
  }
  if (normalized.includes('password should be at least')) {
    return {
      code: 'weak_password',
      message:
        locale === 'fr'
          ? 'Le mot de passe doit contenir au moins 8 caractères.'
          : 'Password must be at least 8 characters.',
    };
  }
  if (
    normalized.includes('auth session missing') ||
    normalized.includes('expired') ||
    normalized.includes('otp_expired')
  ) {
    return {
      code: 'session_missing',
      message:
        locale === 'fr'
          ? 'Lien expiré ou session invalide. Demandez un nouveau lien de réinitialisation.'
          : 'Expired link or invalid session. Request a new password reset link.',
    };
  }
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return {
      code: 'rate_limited',
      message:
        locale === 'fr'
          ? 'Trop de tentatives. Patientez un moment avant de réessayer.'
          : 'Too many attempts. Please wait a moment before trying again.',
    };
  }
  return {message: rawMessage};
}

export interface AuthState {
  mode: 'supabase' | 'local-preview';
  loading: boolean;
  userId: string | null;
  email: string | null;
  displayName: string;
  globalRole: GlobalRole;
  memberships: Array<{language_id: string; role: LanguageMemberRole}>;
  roleContext: UserRoleContext;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{needsConfirmation: boolean}>;
  resendConfirmationEmail: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  setPreviewRole: (role: GlobalRole) => void;
  refreshMemberships: (addedStewardLanguageId?: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({children}: {children: React.ReactNode}) {
  const supabaseReady = isSupabaseConfigured();
  const [loading, setLoading] = useState<boolean>(supabaseReady);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>('Visiteur');
  const [globalRole, setGlobalRole] = useState<GlobalRole>('visitor');
  const [memberships, setMemberships] = useState<
    Array<{language_id: string; role: LanguageMemberRole}>
  >([]);

  const loadSupabaseProfile = useCallback(
    async (uid: string, userEmail: string | null) => {
      const client = getBrowserSupabaseClient();
      if (!client) return;

      const {data: profile} = await client
        .from('profiles')
        .select('display_name, global_role')
        .eq('id', uid)
        .maybeSingle();

      const {data: memberRows} = await client
        .from('language_members')
        .select('language_id, role')
        .eq('user_id', uid);

      setUserId(uid);
      setEmail(userEmail);
      setDisplayName(
        profile?.display_name?.trim() || userEmail || 'Contributeur',
      );
      setGlobalRole(
        (profile?.global_role as GlobalRole | undefined) ?? 'contributor',
      );
      setMemberships(
        (memberRows as Array<{language_id: string; role: LanguageMemberRole}>) ??
          [],
      );
    },
    [],
  );

  useEffect(() => {
    if (!supabaseReady) {
      setLoading(false);
      return;
    }

    const client = getBrowserSupabaseClient();
    if (!client) {
      setLoading(false);
      return;
    }

    let active = true;
    client.auth.getSession().then(({data}) => {
      if (!active) return;
      const sessionUser = data.session?.user;
      if (sessionUser) {
        void loadSupabaseProfile(sessionUser.id, sessionUser.email ?? null).finally(
          () => {
            if (active) setLoading(false);
          },
        );
      } else {
        setLoading(false);
      }
    });

    const {data: subscription} = client.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          void loadSupabaseProfile(session.user.id, session.user.email ?? null);
        } else {
          setUserId(null);
          setEmail(null);
          setDisplayName('Visiteur');
          setGlobalRole('visitor');
          setMemberships([]);
        }
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabaseReady, loadSupabaseProfile]);

  const signInWithEmail = useCallback(async (addr: string, password: string) => {
    const client = getBrowserSupabaseClient();
    if (!client) {
      throw new AuthActionError(
        'Connexion par e-mail indisponible tant que Supabase n’est pas configuré.',
      );
    }
    const {error} = await client.auth.signInWithPassword({
      email: addr,
      password,
    });
    if (error) {
      const mapped = mapSupabaseAuthError(error.message);
      throw new AuthActionError(mapped.message, mapped.code);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (addr: string, password: string, name: string) => {
      const client = getBrowserSupabaseClient();
      if (!client) {
        throw new AuthActionError(
          'Inscription par e-mail indisponible tant que Supabase n’est pas configuré.',
        );
      }
      const {data, error} = await client.auth.signUp({
        email: addr,
        password,
        options: {
          data: {full_name: name},
          emailRedirectTo: `${window.location.origin}/connexion`,
        },
      });
      if (error) {
        const mapped = mapSupabaseAuthError(error.message);
        throw new AuthActionError(mapped.message, mapped.code);
      }
      return {needsConfirmation: !data.session};
    },
    [],
  );

  const resendConfirmationEmail = useCallback(async (addr: string) => {
    const client = getBrowserSupabaseClient();
    if (!client) {
      throw new AuthActionError(
        'Renvoi indisponible tant que Supabase n’est pas configuré.',
      );
    }
    const {error} = await client.auth.resend({
      type: 'signup',
      email: addr,
      options: {
        emailRedirectTo: `${window.location.origin}/connexion`,
      },
    });
    if (error) {
      const mapped = mapSupabaseAuthError(error.message);
      throw new AuthActionError(mapped.message, mapped.code);
    }
  }, []);

  const requestPasswordReset = useCallback(async (addr: string) => {
    const client = getBrowserSupabaseClient();
    if (!client) {
      throw new AuthActionError(
        'Réinitialisation indisponible tant que Supabase n’est pas configuré.',
      );
    }
    const {error} = await client.auth.resetPasswordForEmail(addr, {
      redirectTo: `${window.location.origin}/connexion/nouveau-mot-de-passe`,
    });
    if (error) {
      const mapped = mapSupabaseAuthError(error.message);
      throw new AuthActionError(mapped.message, mapped.code);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const client = getBrowserSupabaseClient();
    if (!client) {
      throw new AuthActionError(
        'Mise à jour indisponible tant que Supabase n’est pas configuré.',
      );
    }
    const {error} = await client.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      const mapped = mapSupabaseAuthError(error.message);
      throw new AuthActionError(mapped.message, mapped.code);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const client = getBrowserSupabaseClient();
    if (!client) {
      throw new AuthActionError(
        'Connexion Google indisponible tant que Supabase n’est pas configuré.',
      );
    }
    const {error} = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/connexion`,
      },
    });
    if (error) {
      const mapped = mapSupabaseAuthError(error.message);
      throw new AuthActionError(mapped.message, mapped.code);
    }
  }, []);

  const signOut = useCallback(async () => {
    const client = getBrowserSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setUserId(null);
    setEmail(null);
    setDisplayName('Visiteur');
    setGlobalRole('visitor');
    setMemberships([]);
  }, []);

  const getAccessToken = useCallback(async () => {
    const client = getBrowserSupabaseClient();
    if (!client) return null;
    const {data} = await client.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const setPreviewRole = useCallback(
    (role: GlobalRole) => {
      if (supabaseReady || import.meta.env.PROD) return;
      if (role === 'visitor') {
        setUserId(null);
        setDisplayName('Visiteur [EXEMPLE]');
        setGlobalRole('visitor');
        setMemberships([]);
        syncLocalPreviewActor({
          userId: null,
          globalRole: 'visitor',
          displayName: 'Visiteur [EXEMPLE]',
        });
        return;
      }
      const nextUserId =
        role === 'contributor'
          ? 'local-preview-contributor'
          : role === 'moderator'
            ? 'local-preview-moderator'
            : 'local-preview-user';
      const nextDisplayName =
        role === 'contributor'
          ? 'Contributeur [EXEMPLE]'
          : role === 'moderator'
            ? 'Modérateur [EXEMPLE]'
            : 'Responsable [EXEMPLE]';

      setUserId(nextUserId);
      setEmail(null);
      setDisplayName(nextDisplayName);
      setGlobalRole(role);
      setMemberships(
        role === 'admin'
          ? [{language_id: 'lang-exemple-1', role: 'steward'}]
          : role === 'moderator'
            ? [{language_id: 'lang-exemple-1', role: 'moderator'}]
            : [{language_id: 'lang-exemple-1', role: 'contributor'}],
      );
      syncLocalPreviewActor({
        userId: nextUserId,
        globalRole: role,
        displayName: nextDisplayName,
      });
    },
    [supabaseReady],
  );

  const refreshMemberships = useCallback(
    async (addedStewardLanguageId?: string) => {
      if (!supabaseReady) {
        if (addedStewardLanguageId) {
          setMemberships((prev) => {
            const filtered = prev.filter(
              (m) => m.language_id !== addedStewardLanguageId,
            );
            return [
              ...filtered,
              {language_id: addedStewardLanguageId, role: 'steward'},
            ];
          });
        }
        return;
      }
      if (!userId) return;
      const client = getBrowserSupabaseClient();
      if (!client) return;
      const {data: memberRows} = await client
        .from('language_members')
        .select('language_id, role')
        .eq('user_id', userId);
      setMemberships(
        (memberRows as Array<{language_id: string; role: LanguageMemberRole}>) ??
          [],
      );
    },
    [supabaseReady, userId],
  );

  useEffect(() => {
    if (!supabaseReady) {
      syncLocalPreviewActor({userId, globalRole, displayName});
    }
  }, [supabaseReady, userId, globalRole, displayName]);

  const value = useMemo<AuthState>(
    () => ({
      mode: supabaseReady ? 'supabase' : 'local-preview',
      loading,
      userId,
      email,
      displayName,
      globalRole,
      memberships,
      roleContext: {userId, globalRole, memberships},
      signInWithEmail,
      signUpWithEmail,
      resendConfirmationEmail,
      requestPasswordReset,
      updatePassword,
      signInWithGoogle,
      signOut,
      getAccessToken,
      setPreviewRole,
      refreshMemberships,
    }),
    [
      supabaseReady,
      loading,
      userId,
      email,
      displayName,
      globalRole,
      memberships,
      signInWithEmail,
      signUpWithEmail,
      resendConfirmationEmail,
      requestPasswordReset,
      updatePassword,
      signInWithGoogle,
      signOut,
      getAccessToken,
      setPreviewRole,
      refreshMemberships,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
