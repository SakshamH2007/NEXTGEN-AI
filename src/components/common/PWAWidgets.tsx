import React from 'react';
import { CheckCircle2, Download, Gamepad2, RefreshCw, WifiOff, X } from 'lucide-react';
import { useWorkspace } from '../../contexts/AppContext.tsx';
import { useConnectivity } from '../../contexts/ConnectivityContext.tsx';
import { usePWA } from '../../hooks/usePWA.ts';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, isInstalled, promptInstall } = usePWA();
  if (!canInstall || isInstalled) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      aria-label="Install NEXTGEN AI app"
      title="Install NEXTGEN AI app"
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)] hover:bg-[var(--ng-accent)] hover:text-[var(--ng-accent-fg)] text-[var(--ng-text)] font-medium transition-colors cursor-pointer ${
        compact ? 'w-11 h-11 p-0' : 'w-full min-h-[44px] px-3 py-2 text-xs'
      }`}
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      {!compact && <span>Install NEXTGEN App</span>}
    </button>
  );
}

export function OfflineIndicator() {
  const {
    isOffline,
    isNetworkOffline,
    isServerUnreachable,
    httpStatus,
    serverKeyMissing,
    isChecking,
    justRestored,
    lastErrorReason,
    retryConnection,
    dismissRestoredNotice,
  } = useConnectivity();
  const { setSection, enterWorkspace } = useWorkspace();

  if (justRestored && !isOffline && !serverKeyMissing) {
    return (
      <div
        role="status"
        data-testid="connection-restored-banner"
        className="flex items-center justify-center gap-3 px-4 py-1.5 bg-[var(--ng-success-soft)] border-b border-[var(--ng-success)]/40 text-xs font-medium text-[var(--ng-text)] backdrop-blur-md shrink-0"
      >
        <CheckCircle2 className="w-4 h-4 text-[var(--ng-success)] shrink-0" />
        <span>Connection restored — AI chat &amp; online services are ready.</span>
        <button
          type="button"
          onClick={dismissRestoredNotice}
          aria-label="Dismiss connection restored notice"
          className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--ng-surface-2)] text-[var(--ng-text-muted)] hover:text-[var(--ng-text)] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (!isOffline) return null;

  const isBackendOnlyIssue = isServerUnreachable && !isNetworkOffline;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator-banner"
      className={`flex flex-wrap items-center justify-between gap-2.5 px-3 sm:px-4 py-2 border-b text-xs text-[var(--ng-text)] backdrop-blur-md shrink-0 ${
        isBackendOnlyIssue
          ? 'bg-[var(--ng-warning-soft)] border-[var(--ng-warning)]/45'
          : 'bg-[var(--ng-danger-soft)] border-[var(--ng-danger)]/40'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <span
          className={`inline-flex items-center gap-1.5 font-semibold text-xs shrink-0 whitespace-nowrap ${
            isBackendOnlyIssue ? 'text-[var(--ng-warning)]' : 'text-[var(--ng-danger)]'
          }`}
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{isBackendOnlyIssue ? 'Server Issue' : 'Offline'}</span>
        </span>
        <span className="text-[var(--ng-text-soft)] hidden sm:inline" aria-hidden="true">
          &middot;
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-[var(--ng-text)]">
            {isBackendOnlyIssue ? 'Cannot reach the server' : 'Connect to the internet'}
          </p>
          <p className="text-[11px] text-[var(--ng-text-muted)]">
            {isBackendOnlyIssue
              ? httpStatus != null
                ? `HTTP ${httpStatus} — Click Retry Connection to check again.`
                : lastErrorReason || 'Click Retry Connection to check again.'
              : 'Connect to the internet to enable AI chat and online features.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <button
          type="button"
          onClick={() => void retryConnection()}
          disabled={isChecking}
          data-testid="banner-retry-connection-btn"
          className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-[var(--ng-text)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          <span>{isChecking ? 'Checking...' : 'Retry Connection'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            enterWorkspace('tic-tac-toe');
            setSection('tic-tac-toe');
          }}
          className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Offline Tic-Tac-Toe</span>
        </button>
      </div>
    </div>
  );
}
