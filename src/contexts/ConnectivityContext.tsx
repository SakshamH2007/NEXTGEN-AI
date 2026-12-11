import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { getVolatileSessionToken } from '../services/apiClient.ts';
import {
  classifyConnectivityError,
  getNextAutoRetryDelayMs,
  probeBackendHealth,
  probeServerStatus,
  type HealthProbeResult,
  type ServerStatusSnapshot,
} from '../utils/networkLogic.ts';

export type ConnectivityStatus = 'checking' | 'online' | 'offline' | 'backend-unreachable';

interface ConnectivityContextValue {
  browserOnline: boolean;
  backendReachable: boolean;
  status: ConnectivityStatus;
  httpStatus: number | null;
  serverStatus: ServerStatusSnapshot | null;
  serverKeyMissing: boolean;
  freeModels: string[];
  isNetworkOffline: boolean;
  isServerUnreachable: boolean;
  isOffline: boolean;
  isChecking: boolean;
  hasCheckedOnce: boolean;
  justRestored: boolean;
  lastErrorReason: string | null;
  lastCheckedAt: string | null;
  retryConnection: () => Promise<boolean>;
  refreshServerStatus: () => Promise<void>;
  reportRequestFailure: (err: unknown) => void;
  dismissRestoredNotice: () => void;
}

const ConnectivityContext = createContext<ConnectivityContextValue | null>(null);

export function ConnectivityProvider({ children }: { children: React.ReactNode }) {
  const initialOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  const [browserOnline, setBrowserOnline] = useState<boolean>(initialOnline);
  const [backendReachable, setBackendReachable] = useState<boolean>(false);
  const [status, setStatus] = useState<ConnectivityStatus>(initialOnline ? 'checking' : 'offline');
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatusSnapshot | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(initialOnline);
  const [hasCheckedOnce, setHasCheckedOnce] = useState<boolean>(!initialOnline);
  const [justRestored, setJustRestored] = useState<boolean>(false);
  const [lastErrorReason, setLastErrorReason] = useState<string | null>(
    initialOnline ? null : 'Connect to the internet.'
  );
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const wasOfflineRef = useRef<boolean>(!initialOnline);
  const restoredTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const autoRetryAttemptRef = useRef<number>(0);
  const probingRef = useRef<boolean>(false);
  const backendReachableRef = useRef<boolean>(false);

  const clearScheduledAutoRetry = useCallback(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const refreshServerStatus = useCallback(async () => {
    const token = getVolatileSessionToken();
    const snapshot = await probeServerStatus(
      fetch,
      4500,
      token ? { 'x-nextgen-session': token } : undefined
    );
    if (snapshot) {
      setServerStatus(snapshot);
    }
  }, []);

  const runHealthCheck = useCallback(
    async (isManualOrReset: boolean): Promise<boolean> => {
      if (probingRef.current) return backendReachableRef.current;
      probingRef.current = true;
      setIsChecking(true);

      if (isManualOrReset) {
        autoRetryAttemptRef.current = 0;
        clearScheduledAutoRetry();
      }

      try {
        const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
        const result: HealthProbeResult = await probeBackendHealth(fetch, 4500, navOnline);
        setBrowserOnline(navOnline);
        setHasCheckedOnce(true);
        setLastCheckedAt(new Date().toISOString());

        if (result.reachable) {
          backendReachableRef.current = true;
          autoRetryAttemptRef.current = 0;
          clearScheduledAutoRetry();
          setBackendReachable(true);
          setStatus('online');
          setHttpStatus(null);
          setLastErrorReason(null);

          await refreshServerStatus();

          if (wasOfflineRef.current) {
            wasOfflineRef.current = false;
            setJustRestored(true);
            if (restoredTimerRef.current) {
              clearTimeout(restoredTimerRef.current);
            }
            restoredTimerRef.current = window.setTimeout(() => {
              setJustRestored(false);
            }, 4500);
            window.dispatchEvent(new CustomEvent('nextgen-connection-restored'));
          }
          return true;
        }

        wasOfflineRef.current = true;
        backendReachableRef.current = false;
        setJustRestored(false);
        setBackendReachable(false);
        setServerStatus(null);
        setHttpStatus(result.httpStatus ?? null);
        setLastErrorReason(result.reason ?? 'Cannot reach the server.');
        const nextStatus: ConnectivityStatus =
          !navOnline || result.statusKind === 'offline' ? 'offline' : 'backend-unreachable';
        setStatus(nextStatus);

        if (nextStatus === 'backend-unreachable') {
          const delay = getNextAutoRetryDelayMs(autoRetryAttemptRef.current);
          if (delay !== null) {
            autoRetryAttemptRef.current += 1;
            clearScheduledAutoRetry();
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
              void runHealthCheck(false);
            }, delay);
          }
        }

        return false;
      } finally {
        probingRef.current = false;
        setIsChecking(false);
      }
    },
    [clearScheduledAutoRetry, refreshServerStatus]
  );

  const retryConnection = useCallback(async (): Promise<boolean> => {
    return runHealthCheck(true);
  }, [runHealthCheck]);

  const reportRequestFailure = useCallback(
    (err: unknown) => {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const classified = classifyConnectivityError(err, navOnline);
      if (!classified.isConnectivityIssue) return;

      wasOfflineRef.current = true;
      backendReachableRef.current = false;
      setHasCheckedOnce(true);
      setJustRestored(false);
      setBrowserOnline(navOnline);
      setBackendReachable(false);
      setHttpStatus(null);
      setLastErrorReason(classified.message);
      setStatus(!navOnline || classified.kind === 'offline' ? 'offline' : 'backend-unreachable');
      clearScheduledAutoRetry();
    },
    [clearScheduledAutoRetry]
  );

  const dismissRestoredNotice = useCallback(() => {
    setJustRestored(false);
    if (restoredTimerRef.current) {
      clearTimeout(restoredTimerRef.current);
      restoredTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    void runHealthCheck(true);

    const handleOnline = () => {
      setBrowserOnline(true);
      void runHealthCheck(true);
    };

    const handleOffline = () => {
      clearScheduledAutoRetry();
      wasOfflineRef.current = true;
      backendReachableRef.current = false;
      setHasCheckedOnce(true);
      setJustRestored(false);
      setBrowserOnline(false);
      setBackendReachable(false);
      setServerStatus(null);
      setHttpStatus(null);
      setStatus('offline');
      setLastErrorReason('Connect to the internet.');
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !backendReachableRef.current) {
        void runHealthCheck(true);
      }
    };

    const handleStatusRefresh = () => {
      if (backendReachableRef.current) {
        void refreshServerStatus();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('nextgen-status-refresh', handleStatusRefresh);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('nextgen-status-refresh', handleStatusRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearScheduledAutoRetry();
      if (restoredTimerRef.current) {
        clearTimeout(restoredTimerRef.current);
      }
    };
  }, [clearScheduledAutoRetry, refreshServerStatus, runHealthCheck]);

  const isNetworkOffline = !browserOnline || status === 'offline';
  const isServerUnreachable =
    browserOnline && hasCheckedOnce && (!backendReachable || status === 'backend-unreachable');
  const isOffline = isNetworkOffline || isServerUnreachable;
  const serverKeyMissing =
    backendReachable && serverStatus !== null && serverStatus.modelKeySet === false;
  const freeModels = serverStatus?.freeModels ?? [];

  return (
    <ConnectivityContext.Provider
      value={{
        browserOnline,
        backendReachable,
        status,
        httpStatus,
        serverStatus,
        serverKeyMissing,
        freeModels,
        isNetworkOffline,
        isServerUnreachable,
        isOffline,
        isChecking,
        hasCheckedOnce,
        justRestored,
        lastErrorReason,
        lastCheckedAt,
        retryConnection,
        refreshServerStatus,
        reportRequestFailure,
        dismissRestoredNotice,
      }}
    >
      {children}
    </ConnectivityContext.Provider>
  );
}

export function useConnectivity(): ConnectivityContextValue {
  const ctx = useContext(ConnectivityContext);
  if (!ctx) {
    throw new Error('useConnectivity must be used inside ConnectivityProvider.');
  }
  return ctx;
}
