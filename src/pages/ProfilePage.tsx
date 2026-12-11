import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  PageContainer,
  PageHeader,
  SectionCard,
} from '../components/common/WorkspaceUI.tsx';
import { useWorkspace } from '../contexts/AppContext.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  GUEST_COUNTER_BYPASS_NOTE,
  formatGuestRemainingLabel,
  getRemainingGuestMessages,
  subscribeGuestUsage,
} from '../utils/guestMode.ts';
import { getProfileIdentitySummary } from '../utils/profileIdentity.ts';

const SIGNED_IN_UNLOCKS = [
  'Saved conversation history synced across sessions',
  'Best Response side-by-side model comparison',
  'Document analysis, Image understanding, Study Decks, Canvas, and Studio',
  'Personal Memory and custom starter workflows',
];

export function ProfilePage() {
  const {
    user,
    gateUser,
    isDemoUser,
    isGuest,
    openSignInModal,
    signOutGate,
  } = useAuth();
  const {
    openSettingsTab,
    guestMigrationCount,
    migrateGuestChatsToAccount,
    removeGuestChats,
  } = useWorkspace();

  const [guestRemaining, setGuestRemaining] = useState<number>(() =>
    getRemainingGuestMessages()
  );

  useEffect(() => {
    setGuestRemaining(getRemainingGuestMessages());
    return subscribeGuestUsage(() => {
      setGuestRemaining(getRemainingGuestMessages());
    });
  }, []);

  const identity = getProfileIdentitySummary({
    isSignedIn: !isGuest && Boolean(user),
    displayName: user?.displayName,
    email: user?.email,
    photoURL: user?.photoURL ?? null,
  });
  const guestRemainingLabel = formatGuestRemainingLabel(guestRemaining);

  return (
    <PageContainer maxWidth="max-w-4xl">
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description={
          !identity.isSignedIn
            ? "You're using guest mode on this device."
            : 'Manage your session status, unlocked workspace tools, and device privacy.'
        }
        icon={<User className="w-5 h-5" />}
      />

      <SectionCard className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {identity.photoURL ? (
              <img
                src={identity.photoURL}
                alt={identity.headingLabel}
                className="w-16 h-16 rounded-2xl object-cover border border-[var(--ng-border-strong)] shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : identity.initials ? (
              <div
                data-testid="profile-avatar-initials"
                aria-label={`${identity.headingLabel} initials`}
                className="w-16 h-16 rounded-2xl bg-[var(--ng-accent-soft)] border border-[var(--ng-border-strong)] flex items-center justify-center font-display font-bold text-xl text-[var(--ng-cyan)] shrink-0"
              >
                {identity.initials}
              </div>
            ) : (
              <div
                data-testid="profile-avatar-guest"
                aria-label={!identity.isSignedIn ? 'Guest avatar' : 'Signed-in account avatar'}
                className="w-16 h-16 rounded-2xl bg-[var(--ng-surface-2)] border border-[var(--ng-border)] flex items-center justify-center text-[var(--ng-cyan)] shrink-0"
              >
                <User className="w-7 h-7" />
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <h2
                data-testid="profile-identity-heading"
                className="font-display font-bold text-lg sm:text-xl text-[var(--ng-text)] truncate"
              >
                {identity.headingLabel}
              </h2>
              {!identity.isSignedIn ? (
                <div className="space-y-1">
                  <p
                    data-testid="profile-guest-status"
                    className="text-sm font-medium text-[var(--ng-text-muted)]"
                  >
                    You&apos;re using guest mode
                  </p>
                  <p
                    data-testid="profile-guest-remaining"
                    className="text-xs font-semibold text-[var(--ng-cyan)]"
                  >
                    {guestRemainingLabel}
                  </p>
                  <p className="text-[11px] text-[var(--ng-text-soft)] max-w-md">
                    {GUEST_COUNTER_BYPASS_NOTE}
                  </p>
                </div>
              ) : (
                identity.email && (
                  <p
                    data-testid="profile-identity-email"
                    className="text-xs sm:text-sm text-[var(--ng-text-muted)] truncate"
                  >
                    {identity.email}
                  </p>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!identity.isSignedIn ? (
              <button
                type="button"
                data-testid="profile-sign-in-btn"
                onClick={openSignInModal}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ng-press whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign in</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="profile-sign-out-btn"
                onClick={() => void signOutGate()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-sm font-semibold text-[var(--ng-text)] inline-flex items-center justify-center gap-2 cursor-pointer ng-press whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>

        {isDemoUser && gateUser && (
          <div
            data-testid="profile-demo-warning"
            className="rounded-xl border border-[var(--ng-warning)]/45 bg-[var(--ng-warning-soft)] p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5 text-xs text-[var(--ng-text)]">
              <p className="font-semibold">
                Demo sign-in on this device ({gateUser.email}). Not a secure account.
              </p>
              <p className="text-[var(--ng-text-muted)]">
                Demo email sign-in stays local to this browser and does not unlock protected tools,
                cloud sync, or AI model calls. Use Google sign-in above for verified access.
              </p>
            </div>
            <button
              type="button"
              data-testid="profile-clear-demo-btn"
              onClick={() => void signOutGate()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
            >
              Sign out demo
            </button>
          </div>
        )}

        {/* Unlocks / Guest migration info */}
        {!identity.isSignedIn ? (
          <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--ng-text)]">
              <Sparkles className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
              <span>Sign in to unlock everything in NEXTGEN AI</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-[var(--ng-text-muted)]">
              {SIGNED_IN_UNLOCKS.map((unlock) => (
                <li key={unlock} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--ng-cyan)] shrink-0 mt-0.5" />
                  <span>{unlock}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--ng-text)]">
                <Sparkles className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
                <span>Unlocked in your workspace</span>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-[var(--ng-text-muted)]">
                {SIGNED_IN_UNLOCKS.map((unlock) => (
                  <li key={unlock} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--ng-success)] shrink-0 mt-0.5" />
                    <span>{unlock}</span>
                  </li>
                ))}
              </ul>
            </div>

            {user && guestMigrationCount > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)] p-3.5 flex-wrap">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--ng-text)]">
                  <CloudUpload className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
                  <span>
                    Migrate {guestMigrationCount} local guest conversation
                    {guestMigrationCount === 1 ? '' : 's'} to your cloud account.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void migrateGuestChatsToAccount()}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Migrate Now
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeGuestChats()}
                    aria-label="Remove local guest conversations"
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] hover:bg-[var(--ng-surface-2)] text-xs text-[var(--ng-text-muted)] hover:text-[var(--ng-danger)] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--ng-border)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ng-text-muted)]">
            Review what is stored on this device and manage theme or display settings.
          </p>
          <button
            type="button"
            data-testid="profile-privacy-link"
            onClick={() => openSettingsTab('about')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-cyan)] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Privacy</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </SectionCard>
    </PageContainer>
  );
}
