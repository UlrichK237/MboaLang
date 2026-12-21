import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  FolderOpen,
  ListChecks,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {CategoryManager} from '@/src/components/admin/CategoryManager';
import {LanguageMembersManager} from '@/src/components/admin/LanguageMembersManager';
import {LanguageWizard} from '@/src/components/admin/LanguageWizard';
import {PromptManager} from '@/src/components/admin/PromptManager';
import {ReadingLayout, SplitLayout} from '@/src/components/layout';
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
import {cn} from '@/src/lib/utils';

type AdminTabId = 'valider' | 'langues' | 'utilisateurs' | 'imports';
type DetailSubSection = 'edit' | 'categories' | 'prompts' | 'members';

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
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();
  const [searchParams, setSearchParams] = useSearchParams();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [creatingLanguage, setCreatingLanguage] = useState(false);
  const [detailLanguageId, setDetailLanguageId] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<
    Record<DetailSubSection, boolean>
  >({
    edit: false,
    categories: false,
    prompts: false,
    members: false,
  });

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

  const tabRefs = useRef<Partial<Record<AdminTabId, HTMLButtonElement | null>>>(
    {},
  );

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

  const availableTabs = useMemo(() => {
    const items: Array<{id: AdminTabId; label: string; badge?: number}> = [];
    if (canPublish) {
      items.push({
        id: 'valider',
        label: isFr ? 'À valider' : 'To review',
        badge: pendingLanguages.length,
      });
    }
    items.push({
      id: 'langues',
      label: isFr ? 'Langues' : 'Languages',
    });
    if (globalRole === 'admin') {
      items.push({
        id: 'utilisateurs',
        label: isFr ? 'Utilisateurs' : 'Users',
      });
    }
    items.push({
      id: 'imports',
      label: isFr ? 'Imports' : 'Imports',
    });
    return items;
  }, [canPublish, globalRole, isFr, pendingLanguages.length]);

  const defaultTab: AdminTabId = canPublish ? 'valider' : 'langues';
  const requestedTab = searchParams.get('onglet') as AdminTabId | null;
  const activeTab: AdminTabId =
    requestedTab && availableTabs.some((tab) => tab.id === requestedTab)
      ? requestedTab
      : defaultTab;

  const selectTab = (tabId: AdminTabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('onglet', tabId);
    setSearchParams(next, {replace: true});
    if (tabId !== 'langues') {
      setCreatingLanguage(false);
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIndex =
      (currentIndex + delta + availableTabs.length) % availableTabs.length;
    const nextTab = availableTabs[nextIndex];
    if (nextTab) {
      selectTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  };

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

  const detailLanguage = useMemo(
    () => languages.find((l) => l.id === detailLanguageId) ?? null,
    [languages, detailLanguageId],
  );

  const openLanguageDetail = (
    lang: Language,
    initialSection?: DetailSubSection,
  ) => {
    setCreatingLanguage(false);
    setDetailLanguageId(lang.id);
    setOpenSections({
      edit: initialSection === 'edit',
      categories: initialSection === 'categories',
      prompts: initialSection === 'prompts',
      members: initialSection === 'members',
    });
  };

  const toggleSubSection = (section: DetailSubSection) => {
    setOpenSections((prev) => ({...prev, [section]: !prev[section]}));
  };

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
    setOpenSections((prev) => ({...prev, edit: false}));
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
    <div className="w-full space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            {isFr ? 'Administration & langues' : 'Administration & languages'}
          </h1>
        </div>

        <Link to="/moderation">
          <Button size="sm" className="min-h-[44px]">
            <span>{isFr ? 'Ouvrir la modération' : 'Open moderation'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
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

      {!isStaff && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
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

      {/* Ligne compacte de 3 chiffres clés + portée langue */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto">
          <label
            htmlFor="admin-lang"
            className="text-xs font-medium text-muted-foreground"
          >
            {isFr ? 'Portée :' : 'Scope:'}
          </label>
          <select
            id="admin-lang"
            value={selectedLanguageId}
            onChange={(e) => setSelectedLanguageId(e.target.value)}
            className="min-h-[40px] w-full max-w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground sm:w-auto"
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

        <div
          aria-label={isFr ? 'Chiffres clés du lexique' : 'Lexicon summary'}
          data-testid="admin-key-metrics"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm tabular-nums"
        >
          {loading || !stats ? (
            <span className="text-xs text-muted-foreground">…</span>
          ) : (
            <>
              <span>
                <span className="text-muted-foreground">
                  {isFr ? 'Entrées validées' : 'Validated'}{' '}
                </span>
                <strong className="font-semibold text-primary">
                  {stats.validatedEntries}
                </strong>
              </span>
              <span>
                <span className="text-muted-foreground">
                  {isFr ? 'En attente' : 'Pending'}{' '}
                </span>
                <strong className="font-semibold text-amber-800 dark:text-amber-300">
                  {stats.pendingEntries}
                </strong>
              </span>
              <span>
                <span className="text-muted-foreground">
                  {isFr ? 'Voix' : 'Voices'}{' '}
                </span>
                <strong className="font-semibold text-foreground">
                  {stats.validatedAudioCount}
                </strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Navigation par onglets synchronisée avec ?onglet= */}
      <div className="space-y-6">
        <div
          role="tablist"
          aria-label={isFr ? 'Sections d’administration' : 'Admin sections'}
          className="flex flex-wrap gap-1 border-b border-border"
        >
          {availableTabs.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`admin-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`admin-tabpanel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && (
                  <span
                    data-testid={
                      tab.id === 'valider'
                        ? 'pending-languages-count'
                        : undefined
                    }
                    className={cn(
                      'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                      tab.badge > 0
                        ? 'bg-tint-gold text-gold-ink dark:text-gold'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Onglet 1 : À valider (admin uniquement, par défaut) */}
        {activeTab === 'valider' && canPublish && (
          <div
            id="admin-tabpanel-valider"
            role="tabpanel"
            aria-labelledby="admin-tab-valider"
          >
            <ReadingLayout>
              <Card
                data-testid="admin-pending-languages"
                className="border-gold/40 bg-card"
              >
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Clock
                    className="h-4 w-4 text-gold-ink dark:text-gold"
                    aria-hidden="true"
                  />
                  <CardTitle className="font-display text-xl">
                    Langues à valider
                  </CardTitle>
                </div>
                <CardDescription>
                  Propositions envoyées par les membres en attente de
                  publication.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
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
                  <div className="divide-y divide-border">
                    {pendingLanguages.map((lang) => (
                      <div
                        key={lang.id}
                        data-testid={`pending-language-row-${lang.id}`}
                        className="py-4 text-sm first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-base font-semibold text-foreground">
                                {lang.name}
                              </span>
                              {lang.native_name &&
                                lang.native_name !== lang.name && (
                                  <span className="font-target text-muted-foreground">
                                    ({lang.native_name})
                                  </span>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {lang.region} · {lang.country} · Licence :{' '}
                              {lang.license}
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
                              onClick={() =>
                                void handleReviewProposal(lang, 'active')
                              }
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
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            </ReadingLayout>
          </div>
        )}

        {/* Onglet 2 : Langues (SplitLayout : liste à gauche + détail ou assistant à droite dès xl) */}
        {activeTab === 'langues' && (
          <div
            id="admin-tabpanel-langues"
            role="tabpanel"
            aria-labelledby="admin-tab-langues"
            className="space-y-6"
          >
            <SplitLayout
              listWidth="26rem"
              listClassName={
                detailLanguage || creatingLanguage
                  ? 'hidden xl:block'
                  : undefined
              }
              detailClassName={
                !detailLanguage && !creatingLanguage
                  ? 'hidden xl:block'
                  : undefined
              }
              list={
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
                            ? 'Sélectionnez une langue pour gérer ses lettres, catégories ou responsables.'
                            : 'Select a language to manage its special letters, categories, or team.'}
                        </CardDescription>
                      </div>

                      {canPropose && (
                        <Button
                          type="button"
                          className="min-h-[44px]"
                          onClick={() => {
                            setDetailLanguageId(null);
                            setCreatingLanguage(true);
                          }}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {canPublish
                              ? 'Ajouter une langue'
                              : 'Proposer une langue'}
                          </span>
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {languages.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Aucune langue configurée pour le moment.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {languages.map((lang) => {
                          const isSelected =
                            detailLanguage?.id === lang.id && !creatingLanguage;
                          return (
                            <li key={lang.id}>
                              <button
                                type="button"
                                data-testid={`admin-language-row-${lang.id}`}
                                aria-current={isSelected ? 'true' : undefined}
                                onClick={() => openLanguageDetail(lang)}
                                className={cn(
                                  'flex min-h-[56px] w-full items-center justify-between gap-4 rounded-lg px-2 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                  isSelected
                                    ? 'bg-primary/10 ring-1 ring-primary/30'
                                    : 'hover:bg-muted/40',
                                )}
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="text-base font-semibold text-foreground">
                                      {lang.name}
                                    </span>
                                    {lang.native_name &&
                                      lang.native_name !== lang.name && (
                                        <span className="font-target text-sm text-muted-foreground">
                                          ({lang.native_name})
                                        </span>
                                      )}
                                  </div>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {lang.country} · {lang.region} ·{' '}
                                    {STATUS_LABELS[lang.status] ?? lang.status}{' '}
                                    · {lang.license}
                                  </p>
                                </div>
                                <ArrowRight
                                  className="h-4 w-4 shrink-0 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              }
              detail={
                creatingLanguage ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setCreatingLanguage(false)}
                      className="xl:hidden inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isFr ? 'Toutes les langues' : 'Back to all languages'}
                      </span>
                    </button>
                    <h2 className="font-display text-2xl font-semibold text-foreground">
                      {canPublish
                        ? 'Ajouter une langue'
                        : 'Proposer une langue'}
                    </h2>
                    <LanguageWizard
                      repo={repo}
                      existingLanguages={languages}
                      canPublish={canPublish}
                      onSaved={handleLanguageSaved}
                      onCancel={() => setCreatingLanguage(false)}
                      onOpenCategories={(lang) =>
                        openLanguageDetail(lang, 'categories')
                      }
                      onOpenMembers={(lang) =>
                        openLanguageDetail(lang, 'members')
                      }
                    />
                  </div>
                ) : detailLanguage ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setDetailLanguageId(null)}
                      className="xl:hidden inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isFr ? 'Toutes les langues' : 'Back to all languages'}
                      </span>
                    </button>

                    <Card
                      data-testid={`admin-language-detail-${detailLanguage.id}`}
                    >
                      <CardHeader>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <CardTitle className="font-display text-2xl">
                              {detailLanguage.name}
                              {detailLanguage.native_name &&
                                detailLanguage.native_name !==
                                  detailLanguage.name && (
                                  <span className="font-target ml-2 font-normal text-muted-foreground">
                                    ({detailLanguage.native_name})
                                  </span>
                                )}
                            </CardTitle>
                            <CardDescription className="mt-1">
                              {detailLanguage.country} · {detailLanguage.region}{' '}
                              ·{' '}
                              {STATUS_LABELS[detailLanguage.status] ??
                                detailLanguage.status}{' '}
                              · {detailLanguage.license}
                            </CardDescription>
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4">
                        {detailLanguage.special_chars.length > 0 && (
                          <p className="font-target text-base text-foreground">
                            {detailLanguage.special_chars
                              .map((ch) => formatSpecialCharLabel(ch))
                              .join('  ')}
                          </p>
                        )}

                        <p className="text-xs text-muted-foreground">
                          Recherche simplifiée :{' '}
                          {Object.keys(detailLanguage.search_folding ?? {})
                            .length > 0
                            ? Object.entries(
                                detailLanguage.search_folding ?? {},
                              )
                                .map(([from, to]) => `${from} → ${to}`)
                                .join(', ')
                            : isFr
                              ? 'aucune règle configurée'
                              : 'no rules configured'}
                        </p>

                        {(() => {
                          const canEditLanguage =
                            Boolean(userId) &&
                            isLanguageStaff(roleContext, detailLanguage.id, [
                              'steward',
                            ]);
                          const canManageCategories =
                            Boolean(userId) &&
                            isLanguageStaff(roleContext, detailLanguage.id, [
                              'moderator',
                              'steward',
                            ]);

                          return (
                            <div className="divide-y divide-border border-t border-border pt-2">
                              {canEditLanguage && (
                                <div className="py-2">
                                  <button
                                    type="button"
                                    aria-expanded={openSections.edit}
                                    aria-controls="lang-section-edit"
                                    onClick={() => toggleSubSection('edit')}
                                    className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-medium text-foreground hover:text-primary cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <Pencil
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                      <span>Modifier</span>
                                    </span>
                                    <ChevronDown
                                      className={cn(
                                        'h-4 w-4 text-muted-foreground transition-transform',
                                        openSections.edit && 'rotate-180',
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  {openSections.edit && (
                                    <div
                                      id="lang-section-edit"
                                      className="pt-4"
                                    >
                                      <LanguageWizard
                                        key={detailLanguage.id}
                                        repo={repo}
                                        existingLanguages={languages}
                                        language={detailLanguage}
                                        canPublish={canPublish}
                                        onSaved={handleLanguageSaved}
                                        onCancel={() =>
                                          toggleSubSection('edit')
                                        }
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              {canManageCategories && (
                                <div className="py-2">
                                  <button
                                    type="button"
                                    aria-expanded={openSections.categories}
                                    aria-controls="lang-section-categories"
                                    onClick={() =>
                                      toggleSubSection('categories')
                                    }
                                    className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-medium text-foreground hover:text-primary cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <FolderOpen
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                      <span>Catégories</span>
                                    </span>
                                    <ChevronDown
                                      className={cn(
                                        'h-4 w-4 text-muted-foreground transition-transform',
                                        openSections.categories && 'rotate-180',
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  {openSections.categories && (
                                    <div
                                      id="lang-section-categories"
                                      className="pt-4"
                                    >
                                      <CategoryManager
                                        key={detailLanguage.id}
                                        repo={repo}
                                        language={detailLanguage}
                                        onClose={() =>
                                          toggleSubSection('categories')
                                        }
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              {canEditLanguage && (
                                <div className="py-2">
                                  <button
                                    type="button"
                                    aria-expanded={openSections.prompts}
                                    aria-controls="lang-section-prompts"
                                    onClick={() => toggleSubSection('prompts')}
                                    className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-medium text-foreground hover:text-primary cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <ListChecks
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                      <span>Invites vocales (Dis-le)</span>
                                    </span>
                                    <ChevronDown
                                      className={cn(
                                        'h-4 w-4 text-muted-foreground transition-transform',
                                        openSections.prompts && 'rotate-180',
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  {openSections.prompts && (
                                    <div
                                      id="lang-section-prompts"
                                      className="pt-4"
                                    >
                                      <PromptManager
                                        key={detailLanguage.id}
                                        repo={repo}
                                        language={detailLanguage}
                                        onClose={() =>
                                          toggleSubSection('prompts')
                                        }
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              {canEditLanguage && (
                                <div className="py-2">
                                  <button
                                    type="button"
                                    aria-expanded={openSections.members}
                                    aria-controls="lang-section-members"
                                    onClick={() => toggleSubSection('members')}
                                    className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-medium text-foreground hover:text-primary cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <Users
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                      <span>Responsables</span>
                                    </span>
                                    <ChevronDown
                                      className={cn(
                                        'h-4 w-4 text-muted-foreground transition-transform',
                                        openSections.members && 'rotate-180',
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  {openSections.members && (
                                    <div
                                      id="lang-section-members"
                                      className="pt-4"
                                    >
                                      <LanguageMembersManager
                                        key={detailLanguage.id}
                                        repo={repo}
                                        language={detailLanguage}
                                        onClose={() =>
                                          toggleSubSection('members')
                                        }
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <Card className="border-dashed">
                    <CardHeader>
                      <CardTitle className="font-display text-xl">
                        {isFr
                          ? 'Fiche détaillée de la langue'
                          : 'Language details'}
                      </CardTitle>
                      <CardDescription>
                        {isFr
                          ? 'Sélectionnez une langue dans la liste à gauche pour consulter ses lettres spéciales, ses catégories et son équipe.'
                          : 'Select a language from the list on the left to manage its special characters, categories, and team.'}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                )
              }
            />

            {canPublish && (
              <div className="pt-2 text-right">
                <Link
                  to="/typo-test"
                  className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  {t.actions.openTypoTest}
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Onglet 3 : Utilisateurs (admin uniquement) */}
        {activeTab === 'utilisateurs' && globalRole === 'admin' && (
          <div
            id="admin-tabpanel-utilisateurs"
            role="tabpanel"
            aria-labelledby="admin-tab-utilisateurs"
          >
            <ReadingLayout>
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
                  <div className="min-w-0">
                    <Label htmlFor="admin-target-uid">
                      {isFr
                        ? 'Identifiant utilisateur cible'
                        : 'Target user ID'}
                    </Label>
                    <Input
                      id="admin-target-uid"
                      value={targetUserId}
                      onChange={(e) => setTargetUserId(e.target.value)}
                      placeholder="00000000-0000-0000-0000-000000000000"
                      className="mt-1.5"
                    />
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor="admin-target-role">
                      {isFr ? 'Nouveau rôle' : 'New role'}
                    </Label>
                    <select
                      id="admin-target-role"
                      value={targetRole}
                      onChange={(e) =>
                        setTargetRole(e.target.value as GlobalRole)
                      }
                      className="mt-1.5 min-h-[44px] w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                    >
                      <option value="contributor">Contributeur</option>
                      <option value="moderator">Modérateur</option>
                      <option value="admin">Administrateur</option>
                      <option value="visitor">Visiteur</option>
                    </select>
                  </div>
                  <div className="flex min-w-0 items-end">
                    <Button type="submit" className="min-h-[44px] w-full sm:w-auto">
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
            </ReadingLayout>
          </div>
        )}

        {/* Onglet 4 : Imports */}
        {activeTab === 'imports' && (
          <div
            id="admin-tabpanel-imports"
            role="tabpanel"
            aria-labelledby="admin-tab-imports"
          >
            <ReadingLayout>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="font-display text-xl">
                        {isFr
                          ? 'Derniers imports en masse'
                          : 'Recent bulk imports'}
                      </CardTitle>
                      <CardDescription>
                        {isFr
                          ? 'Historique des lots CSV ou Excel importés dans le lexique.'
                          : 'History of CSV or Excel batches imported into the lexicon.'}
                      </CardDescription>
                    </div>
                    <Link to="/import">
                      <Button variant="outline" size="sm" className="min-h-[44px]">
                        <FileSpreadsheet
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                        <span>
                          {isFr ? 'Nouvel import CSV/XLSX' : 'New CSV/XLSX import'}
                        </span>
                      </Button>
                    </Link>
                  </div>
                </CardHeader>
                <CardContent>
                  {!stats || stats.recentBatches.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {isFr
                        ? 'Aucun import en masse enregistré pour cette portée.'
                        : 'No bulk import batches recorded for this scope.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {stats.recentBatches.map((batch) => (
                        <div
                          key={batch.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0"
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
                    </div>
                  )}
                </CardContent>
              </Card>
            </ReadingLayout>
          </div>
        )}
      </div>
    </div>
  );
}
