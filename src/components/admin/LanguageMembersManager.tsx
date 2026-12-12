import {Shield, Trash2, UserPlus, Users} from 'lucide-react';
import React, {useCallback, useEffect, useState} from 'react';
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
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import type {
  Language,
  LanguageMember,
  LanguageMemberRole,
} from '@/src/lib/lexicon/types';

interface LanguageMembersManagerProps {
  repo: LexiconRepository;
  language: Language;
  onClose?: () => void;
}

const ROLE_LABELS: Record<LanguageMemberRole, string> = {
  contributor: 'Contributeur',
  moderator: 'Modérateur',
  steward: 'Responsable',
};

export function LanguageMembersManager({
  repo,
  language,
  onClose,
}: LanguageMembersManagerProps) {
  const [members, setMembers] = useState<LanguageMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<LanguageMemberRole>('moderator');
  const [submitting, setSubmitting] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await repo.listLanguageMembers(language.id);
      setMembers(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les responsables.',
      );
    } finally {
      setLoading(false);
    }
  }, [repo, language.id]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const stewardCount = members.filter((m) => m.role === 'steward').length;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Veuillez saisir une adresse e-mail.');
      return;
    }

    setSubmitting(true);
    try {
      await repo.addLanguageMemberByEmail(language.id, trimmedEmail, role);
      setEmail('');
      setFeedback(`Membre ajouté avec le rôle « ${ROLE_LABELS[role]} ».`);
      await loadMembers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ajouter cette personne.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (
    member: LanguageMember,
    nextRole: LanguageMemberRole,
  ) => {
    if (member.role === nextRole) return;
    setError(null);
    setFeedback(null);

    if (member.role === 'steward' && nextRole !== 'steward' && stewardCount <= 1) {
      setError(
        'Impossible de retirer le dernier responsable de cette langue.',
      );
      return;
    }

    try {
      await repo.updateLanguageMemberRole(language.id, member.user_id, nextRole);
      setMembers((prev) =>
        prev.map((m) =>
          m.user_id === member.user_id ? {...m, role: nextRole} : m,
        ),
      );
      setFeedback(
        `Rôle de ${member.display_name} mis à jour (${ROLE_LABELS[nextRole]}).`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de changer ce rôle.',
      );
    }
  };

  const handleRemove = async (member: LanguageMember) => {
    setError(null);
    setFeedback(null);

    if (member.role === 'steward' && stewardCount <= 1) {
      setError(
        'Impossible de retirer le dernier responsable de cette langue.',
      );
      return;
    }

    try {
      await repo.removeLanguageMember(language.id, member.user_id);
      setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id));
      setFeedback(`${member.display_name} retiré de la langue.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de retirer ce membre.',
      );
    }
  };

  return (
    <Card data-testid="language-members-manager">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="font-display text-xl">
                Équipe et responsables de « {language.name} »
              </CardTitle>
              <CardDescription>
                Ajoutez des personnes déjà inscrites par leur adresse e-mail pour modérer ou gérer cette langue.
              </CardDescription>
            </div>
          </div>
          {onClose && (
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Fermer
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={(e) => void handleAddMember(e)}
          className="grid gap-3 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-[1fr_180px_auto]"
        >
          <div>
            <Label htmlFor="member-email">Adresse e-mail de la personne *</Label>
            <Input
              id="member-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@exemple.org"
              className="mt-1.5 min-h-[44px]"
              required
            />
          </div>
          <div>
            <Label htmlFor="member-role">Rôle pour cette langue</Label>
            <select
              id="member-role"
              value={role}
              onChange={(e) => setRole(e.target.value as LanguageMemberRole)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="contributor">Contributeur</option>
              <option value="moderator">Modérateur</option>
              <option value="steward">Responsable</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full sm:w-auto"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Ajout…' : 'Ajouter'}</span>
            </Button>
          </div>
        </form>

        {repo.mode === 'local-preview' && (
          <p className="text-xs text-muted-foreground">
            En aperçu local, les comptes disponibles sont :{' '}
            <code>admin@exemple.local</code>,{' '}
            <code>moderateur@exemple.local</code> et{' '}
            <code>contributeur@exemple.local</code>.
          </p>
        )}

        {error && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {error}
          </p>
        )}
        {feedback && (
          <p className="text-sm font-medium text-primary" role="status">
            {feedback}
          </p>
        )}

        {loading ? (
          <div className="h-20 animate-pulse rounded-lg border border-border bg-muted/30" />
        ) : members.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun responsable ou membre rattaché pour le moment.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {members.map((member) => {
              const isLastSteward =
                member.role === 'steward' && stewardCount <= 1;
              return (
                <li
                  key={member.user_id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                >
                  <div>
                    <p className="flex items-center gap-2 font-medium text-foreground">
                      <span>{member.display_name}</span>
                      {isLastSteward && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                          <Shield className="h-3 w-3" aria-hidden="true" />
                          Dernier responsable
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {member.email_masked}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Rôle de ${member.display_name}`}
                      value={member.role}
                      disabled={isLastSteward}
                      onChange={(e) =>
                        void handleRoleChange(
                          member,
                          e.target.value as LanguageMemberRole,
                        )
                      }
                      className="min-h-[40px] rounded-lg border border-border bg-background px-2.5 text-sm text-foreground disabled:opacity-60"
                    >
                      <option value="contributor">Contributeur</option>
                      <option value="moderator">Modérateur</option>
                      <option value="steward">Responsable</option>
                    </select>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isLastSteward}
                      aria-label={`Retirer ${member.display_name}`}
                      title={
                        isLastSteward
                          ? 'Impossible de retirer le dernier responsable'
                          : 'Retirer de cette langue'
                      }
                      onClick={() => void handleRemove(member)}
                    >
                      <Trash2
                        className="h-4 w-4 text-destructive"
                        aria-hidden="true"
                      />
                      <span>Retirer</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
