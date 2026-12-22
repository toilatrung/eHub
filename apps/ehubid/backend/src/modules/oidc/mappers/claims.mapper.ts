import type { OidcClaims, OidcUserIdentity } from '../types/oidc.types.js';
import { ORG_FIELDS, pickOrgFields, type OrgProfile } from '../../users/org-fields.js';
import { USER_GROUPS } from '../../users/user.model.js';

export interface UsersIdentityContractInput extends OrgProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  avatar_url?: string;
  groups: string[];
}

const toScopeSet = (scope: string): ReadonlySet<string> =>
  new Set(scope.split(/\s+/u).filter((entry) => entry.length > 0));

const allowedGroupSet = new Set<string>(USER_GROUPS);

const normalizeGroups = (groups: readonly string[]): string[] => [
  ...new Set(groups.filter((group) => allowedGroupSet.has(group))),
];

export const toOidcUserIdentity = (input: UsersIdentityContractInput): OidcUserIdentity => {
  const org = pickOrgFields(input);

  return {
    sub: input.sub,
    email: input.email,
    emailVerified: input.email_verified,
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(input.avatar_url === undefined ? {} : { avatarUrl: input.avatar_url }),
    ...(Object.keys(org).length === 0 ? {} : { org }),
    groups: normalizeGroups(input.groups),
  };
};

export const mapOidcClaimsByScope = (user: OidcUserIdentity, scope: string): OidcClaims => {
  const scopeSet = toScopeSet(scope);
  const claims: OidcClaims = {
    sub: user.sub,
  };

  if (scopeSet.has('email')) {
    claims.email = user.email;
    claims.email_verified = user.emailVerified;
  }

  if (scopeSet.has('profile')) {
    if (user.name !== undefined) {
      claims.name = user.name;
    }

    if (user.avatarUrl !== undefined) {
      claims.picture = user.avatarUrl;
    }

    for (const field of ORG_FIELDS) {
      const value = user.org?.[field];
      if (value !== undefined && value.length > 0) {
        claims[field] = value;
      }
    }
  }

  const groups = normalizeGroups(user.groups);
  if (scopeSet.has('groups') && groups.length > 0) {
    claims.groups = groups;
  }

  return claims;
};
