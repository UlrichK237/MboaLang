import {describe, expect, it} from 'vitest';
import {
  canChangeGlobalRole,
  canCreateEntryWithStatus,
  canEditEntry,
  canReadEntry,
  type UserRoleContext,
} from '@/src/lib/lexicon/permissions';

const visitor: UserRoleContext = {
  userId: null,
  globalRole: 'visitor',
  memberships: [],
};

const contributor: UserRoleContext = {
  userId: 'user-contrib',
  globalRole: 'contributor',
  memberships: [{language_id: 'lang-1', role: 'contributor'}],
};

const moderator: UserRoleContext = {
  userId: 'user-mod',
  globalRole: 'contributor',
  memberships: [{language_id: 'lang-1', role: 'moderator'}],
};

const admin: UserRoleContext = {
  userId: 'user-admin',
  globalRole: 'admin',
  memberships: [],
};

describe('Matrice des permissions Rôle x Action x Statut', () => {
  it('visiteur lit uniquement les entrées validated', () => {
    expect(
      canReadEntry(visitor, {
        language_id: 'lang-1',
        status: 'validated',
        created_by: 'other',
      }),
    ).toBe(true);
    expect(
      canReadEntry(visitor, {
        language_id: 'lang-1',
        status: 'pending',
        created_by: 'other',
      }),
    ).toBe(false);
  });

  it('contributeur crée en pending/draft mais pas directement en validated', () => {
    expect(canCreateEntryWithStatus(contributor, 'lang-1', 'pending')).toBe(
      true,
    );
    expect(canCreateEntryWithStatus(contributor, 'lang-1', 'validated')).toBe(
      false,
    );
  });

  it('contributeur modifie uniquement ses propres entrées tant que draft ou pending', () => {
    expect(
      canEditEntry(contributor, {
        language_id: 'lang-1',
        status: 'pending',
        created_by: 'user-contrib',
      }),
    ).toBe(true);
    expect(
      canEditEntry(contributor, {
        language_id: 'lang-1',
        status: 'validated',
        created_by: 'user-contrib',
      }),
    ).toBe(false);
    expect(
      canEditEntry(contributor, {
        language_id: 'lang-1',
        status: 'pending',
        created_by: 'someone-else',
      }),
    ).toBe(false);
  });

  it('modérateur valide et édite sur sa langue uniquement', () => {
    expect(canCreateEntryWithStatus(moderator, 'lang-1', 'validated')).toBe(
      true,
    );
    expect(canCreateEntryWithStatus(moderator, 'lang-2', 'validated')).toBe(
      false,
    );
  });

  it('empêche tout utilisateur, même admin, de modifier son propre global_role', () => {
    expect(canChangeGlobalRole(admin, 'user-admin')).toBe(false);
    expect(canChangeGlobalRole(admin, 'user-contrib')).toBe(true);
    expect(canChangeGlobalRole(contributor, 'user-contrib')).toBe(false);
    expect(canChangeGlobalRole(contributor, 'user-admin')).toBe(false);
  });
});
