import {ArrowLeft} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Link, Navigate, useNavigate} from 'react-router-dom';
import {FormLayout} from '@/src/components/layout';
import {CategoryManager} from '@/src/components/admin/CategoryManager';
import {LanguageMembersManager} from '@/src/components/admin/LanguageMembersManager';
import {LanguageWizard} from '@/src/components/admin/LanguageWizard';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {getLexiconRepository} from '@/src/lib/lexicon';
import {
  canProposeLanguage,
  canPublishLanguage,
} from '@/src/lib/lexicon/permissions';
import type {Language} from '@/src/lib/lexicon/types';

type PostProposalTool =
  | {type: 'none'}
  | {type: 'categories'; language: Language}
  | {type: 'members'; language: Language};

export function ProposeLanguagePage() {
  const navigate = useNavigate();
  const {loading: authLoading, roleContext, refreshMemberships} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);

  const [existingLanguages, setExistingLanguages] = useState<Language[]>([]);
  const [wizardKey, setWizardKey] = useState(0);
  const [tool, setTool] = useState<PostProposalTool>({type: 'none'});

  const loadLanguages = useCallback(async () => {
    try {
      const langs = await repo.listManageableLanguages();
      setExistingLanguages(langs);
    } catch {
      setExistingLanguages([]);
    }
  }, [repo]);

  useEffect(() => {
    if (!canProposeLanguage(roleContext)) return;
    void loadLanguages();
  }, [roleContext, loadLanguages]);

  if (!authLoading && !canProposeLanguage(roleContext)) {
    return <Navigate to="/connexion?redirect=%2Flangues%2Fproposer" replace />;
  }

  if (authLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  const canPublish = canPublishLanguage(roleContext);

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retour à l&apos;accueil</span>
          </Link>
          <Link to="/mes-langues">
            <Button variant="outline" size="sm">
              Mes langues proposées
            </Button>
          </Link>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Proposer une langue sur MboaLang
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Ouvre un espace pour une langue du Cameroun. Ta proposition est
          d&apos;abord relue par un administrateur avant sa publication, et tu en
          deviens automatiquement responsable.
        </p>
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

      <FormLayout
        mainMaxWidth="xl"
        aside={
          <Card className="bg-muted/25">
            <CardContent className="space-y-4 p-6 text-sm">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Comment ça fonctionne
              </h2>
              <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">
                    Informations générales :
                  </strong>{' '}
                  nom français, nom dans la langue et région.
                </li>
                <li>
                  <strong className="font-medium text-foreground">
                    Alphabet et tons :
                  </strong>{' '}
                  sélectionnez les lettres spéciales pour la barre de saisie.
                </li>
                <li>
                  <strong className="font-medium text-foreground">
                    Licence ouverte :
                  </strong>{' '}
                  partage sous licence libre et relecture par un administrateur.
                </li>
              </ol>
              {!canPublish && (
                <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                  Chaque membre peut avoir jusqu&apos;à 3 langues en attente de
                  validation en même temps. Une fois ta langue publiée par un
                  administrateur, elle apparaîtra directement sur la page
                  d&apos;accueil.
                </p>
              )}
            </CardContent>
          </Card>
        }
      >
        <div className="space-y-6">
          <LanguageWizard
            key={wizardKey}
            repo={repo}
            existingLanguages={existingLanguages}
            canPublish={canPublish}
            onSaved={(saved) => {
              setExistingLanguages((prev) => {
                const exists = prev.some((l) => l.id === saved.id);
                const next = exists
                  ? prev.map((l) => (l.id === saved.id ? saved : l))
                  : [...prev, saved];
                return next.sort((a, b) => a.name.localeCompare(b.name));
              });
              void refreshMemberships(saved.id);
            }}
            onCancel={() => {
              if (tool.type !== 'none') {
                setTool({type: 'none'});
              }
              if (wizardKey > 0) {
                setWizardKey((k) => k + 1);
                return;
              }
              navigate('/mes-langues');
            }}
            onOpenCategories={(lang) => setTool({type: 'categories', language: lang})}
            onOpenMembers={(lang) => setTool({type: 'members', language: lang})}
          />

          {tool.type === 'categories' && (
            <CategoryManager
              key={tool.language.id}
              repo={repo}
              language={tool.language}
              onClose={() => setTool({type: 'none'})}
            />
          )}

          {tool.type === 'members' && (
            <LanguageMembersManager
              key={tool.language.id}
              repo={repo}
              language={tool.language}
              onClose={() => setTool({type: 'none'})}
            />
          )}

          {!canPublish && (
            <Card className="bg-muted/30 lg:hidden">
              <CardContent className="p-4 text-xs leading-relaxed text-muted-foreground">
                Chaque membre peut avoir jusqu&apos;à 3 langues en attente de
                validation en même temps. Une fois ta langue publiée par un
                administrateur, elle apparaîtra directement sur la page
                d&apos;accueil.
              </CardContent>
            </Card>
          )}
        </div>
      </FormLayout>
    </div>
  );
}
