import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  HardDrive,
  PenSquare,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {PWAInstallButton} from '@/src/components/PWAInstallButton';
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
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import type {
  AdminDashboardStats,
  GlobalRole,
  Language,
} from '@/src/lib/lexicon/types';

export function AdminPage() {
  const {t, locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, globalRole, roleContext, getAccessToken} = useAuth();
  const {status: persistStatus, requestPersistence} = useStoragePersistence();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [targetUserId, setTargetUserId] = useState('');
  const [targetRole, setTargetRole] = useState<GlobalRole>('moderator');
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const isStaff = Boolean(
    userId &&
      (globalRole === 'admin' ||
        globalRole === 'moderator' ||
        (selectedLanguageId &&
          isLanguageStaff(roleContext, selectedLanguageId, [
            'moderator',
            'steward',
          ]))),
  );

  useEffect(() => {
    let active = true;
    repo.listLanguages().then((langs) => {
      if (!active) return;
      setLanguages(langs);
    });
    return () => {
      active = false;
    };
  }, [repo]);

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
        'Sécurité : un administrateur ne peut jamais modifier son propre global_role.',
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
            ? 'Tableau de bord · Pilotage lexical'
            : 'Dashboard · Lexical overview'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Administration & métriques' : 'Administration & metrics'}
        </h1>
      </div>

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
                  ? 'Connectez-vous avec un compte modérateur, steward ou administrateur pour consulter les outils de gestion.'
                  : 'Sign in with a moderator, steward, or admin account to manage the dictionary.'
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
            {isFr ? 'Périmètre linguistique' : 'Language scope'}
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

      {/* Langues configurées & table de repli */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="font-display text-xl">
              {isFr
                ? 'Configuration multi-langues et repli de recherche'
                : 'Multi-language & search folding config'}
            </CardTitle>
          </div>
          <CardDescription>
            {isFr
              ? 'Chaque langue définit ses caractères spéciaux et sa table search_folding (aucune règle inventée).'
              : 'Each language stores its own special characters and explicit search_folding table.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {languages.map((lang) => (
            <div
              key={lang.id}
              className="rounded-lg border border-border bg-background p-4 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-foreground">
                  {lang.name}{' '}
                  <span className="font-target text-muted-foreground">
                    ({lang.native_name})
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {lang.code} · {lang.status} · {lang.license}
                </span>
              </div>
              <p className="font-target mt-2 text-base text-foreground">
                {lang.special_chars.join('  ')}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                search_folding :{' '}
                {Object.keys(lang.search_folding).length > 0
                  ? JSON.stringify(lang.search_folding)
                  : isFr
                    ? 'table vide {} (à renseigner explicitement selon votre orthographe)'
                    : 'empty {} (provide explicit rules when ready)'}
              </p>
            </div>
          ))}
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
                ? 'Le trigger SQL prevent_self_role_change et l’API bloquent toute modification de votre propre rôle.'
                : 'Both the SQL trigger and Express API block self-elevation of your own global role.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleRoleUpdate(e)}
              className="grid gap-4 sm:grid-cols-[1fr_180px_auto]"
            >
              <div>
                <Label htmlFor="admin-target-uid">
                  {isFr ? 'UUID utilisateur cible' : 'Target user UUID'}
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
                  <option value="contributor">contributor</option>
                  <option value="moderator">moderator</option>
                  <option value="admin">admin</option>
                  <option value="visitor">visitor</option>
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
        </section>
      )}
    </div>
  );
}
