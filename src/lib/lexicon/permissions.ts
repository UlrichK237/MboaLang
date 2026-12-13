import type {
  Entry,
  EntryStatus,
  GlobalRole,
  LanguageMemberRole,
} from './types';

export interface UserRoleContext {
  userId: string | null;
  globalRole: GlobalRole;
  memberships: Array<{language_id: string; role: LanguageMemberRole}>;
}

export function getLanguageRole(
  ctx: UserRoleContext,
  languageId: string,
): LanguageMemberRole | null {
  return (
    ctx.memberships.find((m) => m.language_id === languageId)?.role ?? null
  );
}

export function isLanguageStaff(
  ctx: UserRoleContext,
  languageId: string,
  allowedRoles: LanguageMemberRole[] = ['moderator', 'steward'],
): boolean {
  if (ctx.globalRole === 'admin') return true;
  if (
    ctx.globalRole === 'moderator' &&
    allowedRoles.includes('moderator')
  ) {
    return true;
  }
  const langRole = getLanguageRole(ctx, languageId);
  return langRole !== null && allowedRoles.includes(langRole);
}

export function canReadEntry(
  ctx: UserRoleContext,
  entry: Pick<Entry, 'language_id' | 'status' | 'created_by'>,
): boolean {
  if (entry.status === 'validated') return true;
  if (!ctx.userId) return false;
  if (entry.created_by === ctx.userId) return true;
  return isLanguageStaff(ctx, entry.language_id, ['moderator', 'steward']);
}

export function canCreateEntryWithStatus(
  ctx: UserRoleContext,
  languageId: string,
  targetStatus: EntryStatus,
): boolean {
  if (!ctx.userId || ctx.globalRole === 'visitor') return false;
  if (targetStatus === 'draft' || targetStatus === 'pending') return true;
  return isLanguageStaff(ctx, languageId, ['moderator', 'steward']);
}

export function canEditEntry(
  ctx: UserRoleContext,
  entry: Pick<Entry, 'language_id' | 'status' | 'created_by'>,
): boolean {
  if (!ctx.userId || ctx.globalRole === 'visitor') return false;
  if (isLanguageStaff(ctx, entry.language_id, ['moderator', 'steward'])) {
    return true;
  }
  return (
    entry.created_by === ctx.userId &&
    (entry.status === 'draft' || entry.status === 'pending')
  );
}

export function canChangeGlobalRole(
  actor: Pick<UserRoleContext, 'userId' | 'globalRole'>,
  targetUserId: string,
): boolean {
  if (!actor.userId || actor.globalRole !== 'admin') return false;
  // Un administrateur ne peut pas modifier son propre global_role (anti-auto-élévation)
  return actor.userId !== targetUserId;
}

export function canProposeLanguage(
  ctx: Pick<UserRoleContext, 'userId' | 'globalRole'>,
): boolean {
  return Boolean(ctx.userId && ctx.globalRole !== 'visitor');
}

export function canPublishLanguage(
  ctx: Pick<UserRoleContext, 'userId' | 'globalRole'>,
): boolean {
  return Boolean(ctx.userId && ctx.globalRole === 'admin');
}

