export function getRealDisplayName(rawName: string | null | undefined): string | null {
  if (!rawName || typeof rawName !== 'string') return null;
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  // Never expose an email address or email local-part as a display name.
  if (trimmed.includes('@')) return null;
  if (/^member$/i.test(trimmed)) return null;
  if (!/[a-zA-Z\u00C0-\u024F\u0400-\u04FF\u0900-\u097F]/.test(trimmed)) return null;
  return trimmed;
}

export function getInitialsFromDisplayName(rawName: string | null | undefined): string | null {
  const realName = getRealDisplayName(rawName);
  if (!realName) return null;
  const parts = realName.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0].charAt(0);
  const last = parts[parts.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}

export function getWelcomeGreeting(rawName: string | null | undefined): string {
  const realName = getRealDisplayName(rawName);
  if (!realName) return 'Welcome';
  const firstWord = realName.split(/\s+/)[0];
  return firstWord ? `Welcome, ${firstWord}` : 'Welcome';
}

export function getSidebarAccountStatus(params: {
  isSignedIn: boolean;
  displayName?: string | null;
}): string {
  if (!params.isSignedIn) return 'Guest';
  return getRealDisplayName(params.displayName) ?? 'Signed in';
}

export interface ProfileIdentitySummary {
  isSignedIn: boolean;
  displayName: string | null;
  headingLabel: string;
  email: string | null;
  initials: string | null;
  photoURL: string | null;
}

export function getProfileIdentitySummary(params: {
  isSignedIn: boolean;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}): ProfileIdentitySummary {
  if (!params.isSignedIn) {
    return {
      isSignedIn: false,
      displayName: null,
      headingLabel: 'Guest',
      email: null,
      initials: null,
      photoURL: null,
    };
  }
  const realName = getRealDisplayName(params.displayName);
  const safeEmail =
    typeof params.email === 'string' && params.email.includes('@') ? params.email.trim() : null;
  return {
    isSignedIn: true,
    displayName: realName,
    headingLabel: realName ?? 'Signed in',
    email: safeEmail,
    initials: getInitialsFromDisplayName(realName),
    photoURL: typeof params.photoURL === 'string' && params.photoURL.trim() ? params.photoURL : null,
  };
}
