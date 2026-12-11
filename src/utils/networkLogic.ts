import type { AppSection } from '../shared/chatTypes.ts';

export type ConnectivityErrorKind =
  | 'offline'
  | 'timeout'
  | 'network'
  | 'backend-html'
  | 'backend'
  | 'provider'
  | 'unknown';

export interface ClassifiedConnectivityError {
  kind: ConnectivityErrorKind;
  isConnectivityIssue: boolean;
  message: string;
}

export interface HealthProbeResult {
  reachable: boolean;
  statusKind: 'online' | 'offline' | 'timeout' | 'network' | 'backend-html' | 'backend-error';
  httpStatus?: number;
  reason?: string;
}

export interface ServerStatusSnapshot {
  ok: boolean;
  geminiKeySet: boolean;
  openrouterKeySet: boolean;
  modelKeySet: boolean;
  freeModels: string[];
}

export const AUTO_RETRY_DELAYS_MS = [2000, 5000, 10000] as const;

export function getNextAutoRetryDelayMs(attemptIndex: number): number | null {
  if (attemptIndex < 0 || attemptIndex >= AUTO_RETRY_DELAYS_MS.length) {
    return null;
  }
  return AUTO_RETRY_DELAYS_MS[attemptIndex];
}

export function classifyConnectivityError(
  err: unknown,
  navigatorOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): ClassifiedConnectivityError {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unknown request error.';
  const lower = raw.toLowerCase();

  if (!navigatorOnline || lower.includes('err_internet_disconnected') || lower.includes('client is offline')) {
    return {
      kind: 'offline',
      isConnectivityIssue: true,
      message: 'Connect to the internet to continue.',
    };
  }

  if (
    (err instanceof Error && err.name === 'AbortError') ||
    lower.includes('timed out') ||
    lower.includes('timeout')
  ) {
    return {
      kind: 'timeout',
      isConnectivityIssue: true,
      message: 'Cannot reach the server (request timed out).',
    };
  }

  if (lower.includes('html page instead of json')) {
    return {
      kind: 'backend-html',
      isConnectivityIssue: true,
      message: raw,
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('fetch failed')
  ) {
    return {
      kind: 'network',
      isConnectivityIssue: true,
      message: 'Cannot reach the server. Check that the server is running and retry.',
    };
  }

  if (
    lower.includes('api key') ||
    lower.includes('not connected') ||
    lower.includes('paid billing') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      kind: 'provider',
      isConnectivityIssue: false,
      message: raw,
    };
  }

  return {
    kind: 'unknown',
    isConnectivityIssue: false,
    message: raw,
  };
}

export async function probeBackendHealth(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4500,
  navigatorOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<HealthProbeResult> {
  if (!navigatorOnline) {
    return {
      reachable: false,
      statusKind: 'offline',
      reason: 'Connect to the internet.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl('/api/health', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    const trimmed = raw.trim();

    if (
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html') ||
      (contentType.includes('text/html') && !contentType.includes('application/json'))
    ) {
      return {
        reachable: false,
        statusKind: 'backend-html',
        httpStatus: res.status,
        reason: `HTTP ${res.status}`,
      };
    }

    if (!res.ok) {
      return {
        reachable: false,
        statusKind: 'backend-error',
        httpStatus: res.status,
        reason: `HTTP ${res.status}`,
      };
    }

    const parsed = JSON.parse(trimmed) as { ok?: boolean };
    if (!parsed || parsed.ok !== true) {
      return {
        reachable: false,
        statusKind: 'backend-error',
        httpStatus: res.status,
        reason: `HTTP ${res.status}`,
      };
    }

    return {
      reachable: true,
      statusKind: 'online',
      httpStatus: res.status,
    };
  } catch (err) {
    const classified = classifyConnectivityError(err, navigatorOnline);
    return {
      reachable: false,
      statusKind:
        classified.kind === 'timeout'
          ? 'timeout'
          : classified.kind === 'offline'
            ? 'offline'
            : 'network',
      reason: classified.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeServerStatus(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4500,
  extraHeaders?: Record<string, string>
): Promise<ServerStatusSnapshot | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl('/api/status', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(extraHeaders ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const raw = (await res.text()).trim();
    if (!raw || raw.startsWith('<')) return null;

    const parsed = JSON.parse(raw) as Partial<ServerStatusSnapshot>;
    if (typeof parsed.modelKeySet !== 'boolean') return null;

    return {
      ok: parsed.ok === true,
      geminiKeySet: Boolean(parsed.geminiKeySet),
      openrouterKeySet: Boolean(parsed.openrouterKeySet),
      modelKeySet: parsed.modelKeySet,
      freeModels: Array.isArray(parsed.freeModels)
        ? parsed.freeModels.filter((m): m is string => typeof m === 'string')
        : [],
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface FeatureOfflineMeta {
  offlineCapable: boolean;
  label: string;
}

export function getOfflineCapabilityInfo(section: AppSection): FeatureOfflineMeta {
  switch (section) {
    case 'tic-tac-toe':
    case 'history':
    case 'documents':
    case 'analytics':
    case 'settings':
    case 'how-to-use':
    case 'welcome':
    case 'arena-3d':
      return {
        offlineCapable: true,
        label: 'Available offline',
      };
    case 'study-decks':
      return {
        offlineCapable: true,
        label: 'Study & edit offline (AI deck generator requires internet)',
      };
    case 'canvas':
      return {
        offlineCapable: true,
        label: 'Local editing offline (AI assist requires internet)',
      };
    case 'studio':
      return {
        offlineCapable: false,
        label: 'AI Creative & Media requires internet (Browser Read Aloud works offline)',
      };
    case 'model-arena':
    case 'chat':
    case 'models':
    case 'tools':
    case 'maps':
    default:
      return {
        offlineCapable: false,
        label: 'Requires internet connection',
      };
  }
}

export type CreativeMode =
  | 'story'
  | 'poem'
  | 'script'
  | 'ideas'
  | 'rewrite'
  | 'tone'
  | 'prompts';

export type CreativeTone =
  | 'Engaging'
  | 'Dramatic'
  | 'Poetic'
  | 'Concise'
  | 'Playful'
  | 'Professional'
  | 'Cinematic';

export function buildCreativeStudioPrompt(options: {
  mode: CreativeMode;
  tone: CreativeTone;
  length: 'Short' | 'Medium' | 'Detailed';
  input: string;
}): { systemPrompt: string; userPrompt: string } {
  const modeDirectives: Record<CreativeMode, string> = {
    story: 'Write an original, vivid short story with strong characters, pacing, and sensory detail.',
    poem: 'Compose an evocative poem with intentional rhythm, imagery, and emotional resonance.',
    script: 'Write a clean scene script with character cues, dialogue, and brief stage/camera directions.',
    ideas: 'Generate 6 to 8 distinct, imaginative, actionable ideas with brief explanations for why each works.',
    rewrite: 'Rewrite and elevate the supplied draft for clarity, flow, and impact while preserving the core intent.',
    tone: `Rewrite the supplied text specifically adjusted into a ${options.tone} voice and register.`,
    prompts: 'Generate 6 richly detailed creative writing or project prompts ready to spark immediate creation.',
  };

  const lengthDirective =
    options.length === 'Short'
      ? 'Keep the response concise and punchy (~120-220 words).'
      : options.length === 'Detailed'
        ? 'Develop the piece richly (~450-750 words) with depth and polish.'
        : 'Aim for balanced depth (~250-400 words).';

  return {
    systemPrompt: `You are NEXTGEN Creative Studio. ${modeDirectives[options.mode]} Tone: ${options.tone}. ${lengthDirective} Output clean, ready-to-edit text without meta commentary.`,
    userPrompt: options.input.trim(),
  };
}

export type ConnectionSummaryTone = 'online' | 'checking' | 'warning' | 'offline';

export interface ConnectionSummary {
  tone: ConnectionSummaryTone;
  compactLabel: string;
  desktopLabel: string;
  headline: string;
  detail: string;
  studioLabel: string;
}

export function deriveConnectionSummary(input: {
  browserOnline: boolean;
  backendReachable: boolean;
  connectivityStatus: 'checking' | 'online' | 'offline' | 'backend-unreachable';
  isChecking: boolean;
  hasCheckedOnce: boolean;
  httpStatus?: number | null;
  serverKeyMissing?: boolean;
  studioOverall?: 'ready' | 'degraded' | 'offline' | null;
  studioHealthLoading?: boolean;
  lastErrorReason?: string | null;
}): ConnectionSummary {
  if (!input.browserOnline || input.connectivityStatus === 'offline') {
    return {
      tone: 'offline',
      compactLabel: 'Offline',
      desktopLabel: 'Offline',
      headline: 'Connect to the internet',
      detail: input.lastErrorReason || 'Your device is offline. Connect to the internet to use AI chat.',
      studioLabel: 'Offline',
    };
  }

  if (!input.hasCheckedOnce || input.connectivityStatus === 'checking') {
    return {
      tone: 'checking',
      compactLabel: 'Checking',
      desktopLabel: 'Checking...',
      headline: 'Checking connection',
      detail: 'Verifying NEXTGEN server availability.',
      studioLabel: 'Checking',
    };
  }

  if (!input.backendReachable || input.connectivityStatus === 'backend-unreachable') {
    return {
      tone: 'warning',
      compactLabel: 'Issue',
      desktopLabel: 'Server issue',
      headline: 'Cannot reach the server',
      detail:
        input.httpStatus != null
          ? `HTTP ${input.httpStatus}`
          : input.lastErrorReason || 'Unable to reach the NEXTGEN server.',
      studioLabel: 'Unavailable',
    };
  }

  if (input.serverKeyMissing || input.studioOverall === 'offline') {
    return {
      tone: 'warning',
      compactLabel: 'No key',
      desktopLabel: 'No model key',
      headline: 'No model key is set on the server',
      detail: 'Server is reachable, but no model API key is configured on the server or in this session.',
      studioLabel: 'Key needed',
    };
  }

  if (input.studioHealthLoading && !input.studioOverall) {
    return {
      tone: 'online',
      compactLabel: 'Online',
      desktopLabel: 'Connected',
      headline: 'Connected',
      detail: 'Server reachable. Checking AI Studio capabilities...',
      studioLabel: 'Checking',
    };
  }

  if (input.studioOverall === 'degraded') {
    return {
      tone: 'online',
      compactLabel: 'Online',
      desktopLabel: 'Connected',
      headline: 'Connected (Partial Studio)',
      detail: 'Core AI chat is online; some optional Studio preview features need extra key access.',
      studioLabel: 'Partial',
    };
  }

  return {
    tone: 'online',
    compactLabel: 'Online',
    desktopLabel: 'Connected',
    headline: 'All systems connected',
    detail: 'Internet, NEXTGEN server, and core AI chat services are ready.',
    studioLabel: 'Ready',
  };
}

