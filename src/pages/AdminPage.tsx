import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  Pencil,
  PenSquare,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {CategoryManager} from '@/src/components/admin/CategoryManager';
import {LanguageMembersManager} from '@/src/components/admin/LanguageMembersManager';
import {LanguageWizard} from '@/src/components/admin/LanguageWizard';
import {PWAInstallButton} from '@/src/components/PWAInstallButton';
import {formatSpecialCharLabel} from '@/src/components/SpecialCharBar';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {useAuth} from '@/src/hooks/useAuth';
import {useStoragePersistence} from '@/src/hooks/useStoragePersistence';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {
  canProposeLanguage,
  canPublishLanguage,
  isLanguageStaff,
} from '@/src/lib/lexicon/permissions';
import type {
  AdminDashboardStats,
  GlobalRole,
  Language,
  LanguageStatus,
} from '@/src/lib/lexicon/types';

type ActivePanel =
  | {type: 'none'}
  | {type: 'create-language'}
  | {type: 'edit-language'; language: Language}
  | {type: 'categories'; language: Language}
  | {type: 'members'; language: Language};

const STATUS_LABELS: Record<LanguageStatus, string> = {
  draft: 'Brouillon',
  active: 'Publiée',
  archived: 'Archivée',
};

export function AdminPage() {
  const {t, locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, globalRole, roleContext, getAccessToken, refreshMemberships} =
    useAuth();
  const {status: persistStatus, requestPersistence} = useStoragePersistence();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePanel, setActivePanel] = useState<ActivePanel>({type: 'none'});

  const [validationFeedback, setValidationFeedback] = useState<string | null>(
    null,
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [reviewingLangId, setReviewingLangId] = useState<string | null>(null);
  const [pendingEntryCounts, setPendingEntryCounts] = useState<
    Record<string, number>
  >({});

  const [targetUserId, setTargetUserId] = useState('');
  const [targetRole, setTargetRole] = useState<GlobalRole>('moderator');
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const canPropose = canProposeLanguage(roleContext);
  const canPublish = canPublishLanguage(roleContext);
  const pendingLanguages = useMemo(
    () => languages.filter((lang) => lang.status === 'draft'),
    [languages],
  );

  const hasAnyStaffMembership = roleContext.memberships.some(
    (m) => m.role === 'moderator' || m.role === 'steward',
  );

  const isStaff = Boolean(
    userId &&
      (globalRole === 'admin' ||
        globalRole === 'moderator' ||
        hasAnyStaffMembership ||
        (selectedLanguageId &&
          isLanguageStaff(roleContext, selectedLanguageId, [
            'moderator',
            'steward',
          ]))),
  );

  const refreshLanguages = useCallback(async () => {
    const langs = await repo.listManageableLanguages();
    setLanguages(langs);
  }, [repo]);

  useEffect(() => {
    let active = true;
    repo.listManageableLanguages().then((langs) => {
      if (!active) return;
      setLanguages(langs);
    });
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    if (!canPublish || pendingLanguages.length === 0) {
      setPendingEntryCounts({});
      return;
    }
    let active = true;
    void Promise.all(
      pendingLanguages.map(async (lang) => {
        try {
          const langStats = await repo.getAdminStats(lang.id);
          return [lang.id, langStats.totalEntries] as const;
        } catch {
          return [lang.id, 0] as const;
        }
      }),
    ).then((pairs) => {
      if (!active) return;
      setPendingEntryCounts(Object.fromEntries(pairs));
    });
    return () => {
      active = false;
    };
  }, [canPublish, pendingLanguages, repo]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    repo
      .getAdminStats(selectedLanguageId || undefined)
      .then((res) => {
        if (!active) return;
        setStats(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo, selectedLanguageId]);

  const handleLanguageSaved = (saved: Language) => {
    setLanguages((prev) => {
      const exists = prev.some((l) => l.id === saved.id);
      const next = exists
        ? prev.map((l) => (l.id === saved.id ? saved : l))
        : [...prev, saved];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    void refreshLanguages();
    void refreshMemberships(saved.id);
    if (activePanel.type === 'edit-language') {
      setActivePanel({type: 'none'});
    }
  };

  const handleReviewProposal = async (
    lang: Language,
    decision: 'active' | 'archived',
  ) => {
    setValidationFeedback(null);
    setValidationError(null);
    setReviewingLangId(lang.id);
    try {
      const updated = await repo.updateLanguage(lang.id, {status: decision});
      setLanguages((prev) =>
        prev
          .map((item) => (item.id === updated.id ? {...item, ...updated} : item))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setValidationFeedback(
        decision === 'active'
          ? `« ${lang.name} » a été publiée et est maintenant visible sur l'accueil.`
          : `« ${lang.name} » a été refusée.`,
      );
      await refreshLanguages();
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour la proposition.',
      );
    } finally {
      setReviewingLangId(null);
    }
  };

  const handleRoleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleFeedback(null);
    setRoleError(null);

    if (!targetUserId.trim()) {
      setRoleError('Identifiant utilisateur requis.');
      return;
    }

    if (targetUserId.trim() === userId) {
      setRoleError(
        'Sécurité : un administrateur ne peut jamais modifier son propre rôle global.',
      );
      return;
    }

    if (!supabaseReady) {
      setRoleFeedback(
        `Aperçu local : demande validée pour ${targetUserId} -> ${targetRole}.`,
      );
      return;
    }

    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Authentification requise.');
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_user_id: targetUserId.trim(),
          global_role: targetRole,
        }),
      });
      const data = (await res.json()) as {error?: string};
      if (!res.ok) {
        throw new Error(data.error ?? 'Échec de mise à jour du rôle.');
      }
      setRoleFeedback('Rôle mis à jour avec succès.');
      setTargetUserId('');
    } catch (err) {
      setRoleError(
        err instanceof Error ? err.message : 'Erreur lors de la mise à jour.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr
            ? 'Tableau de bord · Gestion du dictionnaire'
            : 'Dashboard · Dictionary management'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Administration & langues' : 'Administration & languages'}
        </h1>
      </div>

      {repo.mode === 'local-preview' && (
        <div
          role="status"
          data-testid="local-preview-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          <span>Aperçu : rien n&apos;est enregistré en base</span>
        </div>
      )}

      {/* Panneau Langues à valider (strictement réservé aux administrateurs) */}
      {canPublish && (
        <Card
          data-testid="admin-pending-languages"
          className="border-gold/40 bg-card"
        >
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock
                  className="h-4 w-4 text-gold-ink dark:text-gold"
                  aria-hidden="true"
                />
                <CardTitle className="font-display text-xl">
                  Langues à valider
                </CardTitle>
                <span
                  data-testid="pending-languages-count"
                  className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-tint-gold px-2 py-0.5 text-xs font-semibold tabular-nums text-gold-ink dark:text-gold"
                >
                  {pendingLanguages.length}
                </span>
              </div>
            </div>
            <CardDescription>
              Propositions envoyées par les membres en attente de publication.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {validationError && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {validationError}
              </p>
            )}
            {validationFeedback && (
              <p className="text-sm font-medium text-primary" role="status">
                {validationFeedback}
              </p>
            )}

            {pendingLanguages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucune langue en attente de validation.
              </p>
            ) : (
              pendingLanguages.map((lang) => (
                <div
                  key={lang.id}
                  data-testid={`pending-language-row-${lang.id}`}
                  className="rounded-xl border border-border bg-background p-4 text-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-semibold text-foreground">
                          {lang.name}
                        </span>
                        {lang.native_name && lang.native_name !== lang.name && (
                          <span className="font-target text-muted-foreground">
                            ({lang.native_name})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {lang.region} · {lang.country} · Licence : {lang.license}
                      </p>
                      <p className="text-xs text-foreground">
                        Proposé par :{' '}
                        <span className="font-medium">
                          {lang.created_by_name || 'Contributeur'}
                        </span>
                      </p>
                      <p className="font-target text-xs text-muted-foreground">
                        Alphabet proposé :{' '}
                        {lang.special_chars.length > 0
                          ? lang.special_chars
                              .map((ch) => formatSpecialCharLabel(ch))
                              .join('  ')
                          : 'aucune lettre spéciale sélectionnée'}
                      </p>
                      <p
                        data-testid={`pending-language-entries-count-${lang.id}`}
                        className="text-xs text-muted-foreground"
                      >
                        Entrées saisies :{' '}
                        <span className="font-medium tabular-nums text-foreground">
                          {pendingEntryCounts[lang.id] ?? 0}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/moderation?lang=${encodeURIComponent(lang.id)}`}
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-[44px]"
                        >
                          <span>Relire les entrées</span>
                        </Button>
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewingLangId === lang.id}
                        className="min-h-[44px]"
                        onClick={() => void handleReviewProposal(lang, 'active')}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Publier</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={reviewingLangId === lang.id}
                        className="min-h-[44px]"
                        onClick={() =>
                          void handleReviewProposal(lang, 'archived')
                        }
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Refuser</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {!isStaff && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>
              {supabaseReady
                ? isFr
                  ? 'Connectez-vous avec un compte modérateur, responsable ou administrateur pour gérer les langues et catégories.'
                  : 'Sign in with a moderator, steward, or admin account to manage languages and categories.'
                : isFr
                  ? 'En aperçu local, activez le rôle « admin » ou « moderator » sur /connexion.'
                  : 'In local preview, enable "admin" or "moderator" on /connexion.'}
            </span>
          </div>
          <Link to="/connexion">
            <Button variant="outline" size="sm">
              {isFr ? 'Connexion' : 'Sign in'}
            </Button>
          </Link>
        </div>
      )}

      {/* Filtre langue + raccourcis */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-xs">
          <label
            htmlFor="admin-lang"
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            {isFr ? 'Langue affichée' : 'Language scope'}
          </label>
          <select
            id="admin-lang"
            value={selectedLanguageId}
            onChange={(e) => setSelectedLanguageId(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="">
              {isFr ? 'Toutes les langues' : 'All languages'}
            </option>
            {languages.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.native_name})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/saisie-rapide">
            <Button variant="outline" size="sm">
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              <span>{isFr ? 'Saisie rapide' : 'Quick entry'}</span>
            </Button>
          </Link>
          <Link to="/import">
            <Button variant="outline" size="sm">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>{isFr ? 'Import CSV/XLSX' : 'Bulk import'}</span>
            </Button>
          </Link>
          <Link to="/moderation">
            <Button size="sm">
              <span>{isFr ? 'Ouvrir la modération' : 'Open moderation'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Métriques principales */}
      {loading || !stats ? (
        <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
      ) : (
        <section
          aria-label="Métriques du lexique"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
        >
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'Total entrées' : 'Total entries'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {stats.totalEntries}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'Validées' : 'Validated'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-primary">
                {stats.validatedEntries}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'En attente' : 'Pending'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {stats.pendingEntries}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'Fiches avec audio' : 'With audio'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {stats.entriesWithAudio}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'Audios en attente' : 'Pending audio'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {stats.pendingAudioCount}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">
                {isFr ? 'Rejetées' : 'Rejected'}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-muted-foreground">
                {stats.rejectedEntries}
              </p>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Panneau actif (assistant langue, catégories, responsables) */}
      {activePanel.type === 'create-language' && (
        <LanguageWizard
          repo={repo}
          existingLanguages={languages}
          canPublish={canPublish}
          onSaved={handleLanguageSaved}
          onCancel={() => setActivePanel({type: 'none'})}
          onOpenCategories={(lang) =>
            setActivePanel({type: 'categories', language: lang})
          }
          onOpenMembers={(lang) =>
            setActivePanel({type: 'members', language: lang})
          }
        />
      )}

      {activePanel.type === 'edit-language' && (
        <LanguageWizard
          key={activePanel.language.id}
          repo={repo}
          existingLanguages={languages}
          language={activePanel.language}
          canPublish={canPublish}
          onSaved={handleLanguageSaved}
          onCancel={() => setActivePanel({type: 'none'})}
        />
      )}

      {activePanel.type === 'categories' && (
        <CategoryManager
          key={activePanel.language.id}
          repo={repo}
          language={activePanel.language}
          onClose={() => setActivePanel({type: 'none'})}
        />
      )}

      {activePanel.type === 'members' && (
        <LanguageMembersManager
          key={activePanel.language.id}
          repo={repo}
          language={activePanel.language}
          onClose={() => setActivePanel({type: 'none'})}
        />
      )}

      {/* Langues configurées : création, modification, catégories, responsables */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle className="font-display text-xl">
                  {isFr
                    ? 'Langues du dictionnaire'
                    : 'Dictionary languages'}
                </CardTitle>
              </div>
              <CardDescription className="mt-1">
                {isFr
                  ? 'Chaque langue définit ses lettres particulières, ses catégories et ses responsables.'
                  : 'Each language defines its own special letters, categories, and team.'}
              </CardDescription>
            </div>

            {canPropose && (
              <Button
                type="button"
                className="min-h-[44px]"
                onClick={() => setActivePanel({type: 'create-language'})}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {canPublish ? 'Ajouter une langue' : 'Proposer une langue'}
                </span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {languages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune langue configurée pour le moment.
            </p>
          ) : (
            languages.map((lang) => {
              const canEditLanguage =
                Boolean(userId) &&
                isLanguageStaff(roleContext, lang.id, ['steward']);
              const canManageCategories =
                Boolean(userId) &&
                isLanguageStaff(roleContext, lang.id, [
                  'moderator',
                  'steward',
                ]);
              const foldingEntries = Object.entries(lang.search_folding ?? {});

              return (
                <div
                  key={lang.id}
                  className="rounded-xl border border-border bg-background p-4 text-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-semibold text-foreground">
                          {lang.name}
                        </span>
                        {lang.native_name && lang.native_name !== lang.name && (
                          <span className="font-target text-muted-foreground">
                            ({lang.native_name})
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {lang.country} · {lang.region} ·{' '}
                        {STATUS_LABELS[lang.status] ?? lang.status} ·{' '}
                        {lang.license}
                      </p>
                    </div>

                    {(canEditLanguage || canManageCategories) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {canEditLanguage && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-[40px]"
                            onClick={() =>
                              setActivePanel({
                                type: 'edit-language',
                                language: lang,
                              })
                            }
                          >
                            <Pencil
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Modifier</span>
                          </Button>
                        )}
                        {canManageCategories && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-[40px]"
                            onClick={() =>
                              setActivePanel({
                                type: 'categories',
                                language: lang,
                              })
                            }
                          >
                            <FolderOpen
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Catégories</span>
                          </Button>
                        )}
                        {canEditLanguage && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-[40px]"
                            onClick={() =>
                              setActivePanel({
                                type: 'members',
                                language: lang,
                              })
                            }
                          >
                            <Users
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Responsables</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {lang.special_chars.length > 0 && (
                    <p className="font-target mt-3 text-base text-foreground">
                      {lang.special_chars
                        .map((ch) => formatSpecialCharLabel(ch))
                        .join('  ')}
                    </p>
                  )}

                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Recherche simplifiée :{' '}
                    {foldingEntries.length > 0
                      ? foldingEntries
                          .map(([from, to]) => `${from} → ${to}`)
                          .join(', ')
                      : isFr
                        ? 'aucune règle configurée'
                        : 'no rules configured'}
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Lots d'import récents */}
      {stats && stats.recentBatches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Derniers imports en masse' : 'Recent bulk imports'}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {stats.recentBatches.map((batch) => (
              <div
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
              >
                <div>
                  <span className="font-medium text-foreground">
                    {batch.filename}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    ({batch.target_status})
                  </span>
                </div>
                <div className="text-xs tabular-nums text-muted-foreground">
                  {batch.imported}/{batch.total_rows} importées ·{' '}
                  {batch.rejected} rejetées
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Gestion des rôles globaux (anti-auto-élévation) */}
      {globalRole === 'admin' && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <CardTitle className="font-display text-xl">
                {isFr
                  ? 'Attribution de rôle global (tiers uniquement)'
                  : 'Assign global role (third-party users only)'}
              </CardTitle>
            </div>
            <CardDescription>
              {isFr
                ? 'Seul un administrateur peut modifier le rôle global d’une autre personne.'
                : 'Only an administrator can change another user’s global role.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleRoleUpdate(e)}
              className="grid gap-4 sm:grid-cols-[1fr_180px_auto]"
            >
              <div>
                <Label htmlFor="admin-target-uid">
                  {isFr ? 'Identifiant utilisateur cible' : 'Target user ID'}
                </Label>
                <Input
                  id="admin-target-uid"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="admin-target-role">
                  {isFr ? 'Nouveau rôle' : 'New role'}
                </Label>
                <select
                  id="admin-target-role"
                  value={targetRole}
                  onChange={(e) =>
                    setTargetRole(e.target.value as GlobalRole)
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="contributor">Contributeur</option>
                  <option value="moderator">Modérateur</option>
                  <option value="admin">Administrateur</option>
                  <option value="visitor">Visiteur</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit">
                  {isFr ? 'Mettre à jour' : 'Update role'}
                </Button>
              </div>
            </form>

            {roleError && (
              <p className="mt-3 text-xs text-destructive" role="alert">
                {roleError}
              </p>
            )}
            {roleFeedback && (
              <p className="mt-3 text-xs text-primary" role="status">
                {roleFeedback}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Outils techniques réservés aux administrateurs et responsables */}
      {isStaff && (
        <section
          aria-label={isFr ? 'Outils techniques' : 'Technical tools'}
          className="grid gap-6 md:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <HardDrive className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.storageTitle}</span>
              </div>
              <CardTitle className="font-display mt-1 text-xl">
                {persistStatus === 'persisted'
                  ? 'Stockage persistant actif'
                  : persistStatus === 'unsupported'
                    ? 'Persistance non prise en charge'
                    : 'Stockage non garanti persistant'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {persistStatus === 'persisted' ? (
                <div className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <p>{t.home.storagePersisted}</p>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <p>
                    {persistStatus === 'unsupported'
                      ? t.home.storageUnsupported
                      : t.home.storageNotPersisted}
                  </p>
                </div>
              )}

              {persistStatus === 'not-persisted' && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void requestPersistence()}
                  >
                    {t.actions.requestPersist}
                  </Button>
                  <PWAInstallButton />
                </div>
              )}
            </CardContent>
          </Card>

          {canPublish && (
            <Card>
              <CardHeader>
                <CardTitle className="font-display text-xl">
                  {t.home.typoCardTitle}
                </CardTitle>
                <CardDescription>{t.home.typoCardDesc}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-border bg-background p-4">
                  <p className="font-target text-2xl leading-relaxed tracking-wide text-foreground">
                    ɛ ɔ ŋ ɓ ɗ ə ʉ · ɛ́ ɔ̀ ŋ̌ ə̂ ʉ̄
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Charis SIL · NFC · clair &amp; sombre
                  </p>
                </div>
                <Link to="/typo-test">
                  <Button variant="secondary" size="sm">
                    <span>{t.actions.openTypoTest}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
