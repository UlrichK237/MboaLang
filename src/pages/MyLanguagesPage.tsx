import {
  ArrowRight,
  FolderOpen,
  Pencil,
  Plus,
  Users,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Link, Navigate} from 'react-router-dom';
import {GridLayout} from '@/src/components/layout';
import {CategoryManager} from '@/src/components/admin/CategoryManager';
import {LanguageMembersManager} from '@/src/components/admin/LanguageMembersManager';
import {LanguageWizard} from '@/src/components/admin/LanguageWizard';
import {formatSpecialCharLabel} from '@/src/components/SpecialCharBar';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {getLexiconRepository} from '@/src/lib/lexicon';
import {
  canProposeLanguage,
  canPublishLanguage,
  isLanguageStaff,
} from '@/src/lib/lexicon/permissions';
import type {Language, LanguageStatus} from '@/src/lib/lexicon/types';

type ActiveMyLanguagePanel =
  | {type: 'none'}
  | {type: 'edit'; language: Language}
  | {type: 'categories'; language: Language}
  | {type: 'members'; language: Language};

const PROPOSAL_STATUS_BADGES: Record<
  LanguageStatus,
  {label: string; className: string}
> = {
  draft: {
    label: 'En attente de validation',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  active: {
    label: 'Publiée',
    className: 'bg-tint-green text-primary',
  },
  archived: {
    label: 'Refusée',
    className: 'bg-muted text-muted-foreground',
  },
};

export function MyLanguagesPage() {
  const {loading: authLoading, userId, memberships, roleContext} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);

  const [allLanguages, setAllLanguages] = useState<Language[]>([]);
  const [loadingLanguages, setLoadingLanguages] = useState(true);
  const [activePanel, setActivePanel] = useState<ActiveMyLanguagePanel>({
    type: 'none',
  });

  const refreshLanguages = useCallback(async () => {
    setLoadingLanguages(true);
    try {
      const langs = await repo.listManageableLanguages();
      setAllLanguages(langs);
    } catch {
      setAllLanguages([]);
    } finally {
      setLoadingLanguages(false);
    }
  }, [repo]);

  useEffect(() => {
    if (!canProposeLanguage(roleContext)) return;
    void refreshLanguages();
  }, [roleContext, refreshLanguages]);

  if (!authLoading && !canProposeLanguage(roleContext)) {
    return <Navigate to="/connexion?redirect=%2Fmes-langues" replace />;
  }

  if (authLoading) {
    return (
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-48 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  const myLanguages = allLanguages.filter((lang) => {
    if (lang.created_by && lang.created_by === userId) return true;
    return memberships.some(
      (m) =>
        m.language_id === lang.id &&
        (m.role === 'steward' || m.role === 'moderator'),
    );
  });

  const canPublish = canPublishLanguage(roleContext);

  return (
    <div className="w-full space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Mes langues
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Suis l&apos;état de tes propositions de langues, organise leurs
            catégories et invite d&apos;autres responsables.
          </p>
        </div>

        <Link to="/langues/proposer">
          <Button className="min-h-[44px]">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Proposer une langue</span>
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

      {activePanel.type === 'edit' && (
        <LanguageWizard
          key={activePanel.language.id}
          repo={repo}
          existingLanguages={allLanguages}
          language={activePanel.language}
          canPublish={canPublish}
          onSaved={(saved) => {
            setAllLanguages((prev) =>
              prev
                .map((l) => (l.id === saved.id ? saved : l))
                .sort((a, b) => a.name.localeCompare(b.name)),
            );
            setActivePanel({type: 'none'});
          }}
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

      {loadingLanguages ? (
        <div className="h-40 animate-pulse rounded-xl border border-border bg-card" />
      ) : myLanguages.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              Aucune langue proposée pour le moment
            </CardTitle>
            <CardDescription>
              Tu n&apos;as encore proposé aucune langue ou tu n&apos;es pas
              encore responsable d&apos;une langue.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/langues/proposer">
              <Button className="min-h-[44px]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Proposer une langue</span>
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <GridLayout>
          {myLanguages.map((lang) => {
            const badge = PROPOSAL_STATUS_BADGES[lang.status];
            const isCreatorOrSteward =
              lang.created_by === userId ||
              isLanguageStaff(roleContext, lang.id, ['steward']);
            const canManageCategories =
              isCreatorOrSteward ||
              isLanguageStaff(roleContext, lang.id, ['moderator', 'steward']);

            const primaryAction: 'edit' | 'categories' | null =
              lang.status === 'active'
                ? canManageCategories
                  ? 'categories'
                  : isCreatorOrSteward
                    ? 'edit'
                    : null
                : isCreatorOrSteward
                  ? 'edit'
                  : canManageCategories
                    ? 'categories'
                    : null;

            return (
              <Card key={lang.id} data-testid={`my-language-card-${lang.id}`}>
                <CardContent className="space-y-4 p-5 pt-6 sm:p-6 sm:pt-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-semibold text-foreground">
                          {lang.name}
                        </h2>
                        {lang.native_name && lang.native_name !== lang.name && (
                          <span className="font-target text-sm text-muted-foreground">
                            ({lang.native_name})
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {lang.country} · {lang.region} · {lang.license}
                      </p>
                      {lang.description && (
                        <p className="pt-1 text-sm text-muted-foreground">
                          {lang.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isCreatorOrSteward && (
                        <Button
                          type="button"
                          variant={
                            primaryAction === 'edit' ? 'default' : 'outline'
                          }
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() =>
                            setActivePanel({type: 'edit', language: lang})
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Modifier</span>
                        </Button>
                      )}
                      {canManageCategories && (
                        <Button
                          type="button"
                          variant={
                            primaryAction === 'categories'
                              ? 'default'
                              : 'outline'
                          }
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() =>
                            setActivePanel({type: 'categories', language: lang})
                          }
                        >
                          <FolderOpen
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Catégories</span>
                        </Button>
                      )}
                      {isCreatorOrSteward && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() =>
                            setActivePanel({type: 'members', language: lang})
                          }
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Responsables</span>
                        </Button>
                      )}
                      {lang.status === 'active' && (
                        <Link
                          to={`/dictionnaire?lang=${encodeURIComponent(lang.id)}`}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-[44px]"
                          >
                            <span>Ouvrir le dictionnaire</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>

                  {lang.special_chars.length > 0 && (
                    <p className="font-target text-sm text-foreground">
                      Alphabet :{' '}
                      {lang.special_chars
                        .map((ch) => formatSpecialCharLabel(ch))
                        .join('  ')}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </GridLayout>
      )}
    </div>
  );
}
