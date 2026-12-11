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
  reason?: string;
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
      message: 'Your device is offline. Connect to the internet to continue.',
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
      message: 'Connection timed out while contacting the NEXTGEN backend.',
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
      message: 'Unable to reach the NEXTGEN backend server. Check your internet connection and retry.',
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
      reason: 'Browser reports no active internet connection.',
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
        reason: 'Backend health check returned HTML instead of JSON.',
      };
    }

    if (!res.ok) {
      return {
        reachable: false,
        statusKind: 'backend-error',
        reason: `Backend health check returned HTTP ${res.status}.`,
      };
    }

    const parsed = JSON.parse(trimmed) as { ok?: boolean };
    if (!parsed || parsed.ok !== true) {
      return {
        reachable: false,
        statusKind: 'backend-error',
        reason: 'Backend health endpoint reported an unhealthy state.',
      };
    }

    return {
      reachable: true,
      statusKind: 'online',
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
  connectivityStatus: 'online' | 'offline' | 'backend-unreachable';
  isChecking: boolean;
  hasCheckedOnce: boolean;
  studioOverall?: 'ready' | 'degraded' | 'offline' | null;
  studioHealthLoading?: boolean;
  lastErrorReason?: string | null;
}): ConnectionSummary {
  if (!input.browserOnline || input.connectivityStatus === 'offline') {
    return {
      tone: 'offline',
      compactLabel: 'Offline',
      desktopLabel: 'Offline',
      headline: 'No internet connection',
      detail: input.lastErrorReason || 'Your device is offline. Reconnect to use AI chat and online tools.',
      studioLabel: 'Offline',
    };
  }

  if (!input.hasCheckedOnce && input.isChecking) {
    return {
      tone: 'checking',
      compactLabel: 'Checking',
      desktopLabel: 'Checking...',
      headline: 'Checking connection',
      detail: 'Verifying server and AI service availability.',
      studioLabel: 'Checking',
    };
  }

  if (!input.backendReachable || input.connectivityStatus === 'backend-unreachable') {
    return {
      tone: 'warning',
      compactLabel: 'Issue',
      desktopLabel: 'Server issue',
      headline: 'Server unreachable',
      detail:
        input.lastErrorReason ||
        'Internet appears active, but the NEXTGEN backend did not respond cleanly.',
      studioLabel: 'Unavailable',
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

  if (input.studioOverall === 'offline') {
    return {
      tone: 'warning',
      compactLabel: 'Online',
      desktopLabel: 'Connected · Setup',
      headline: 'Server connected (API key needed)',
      detail: 'Server is online, but Gemini or OpenRouter needs a configured session key.',
      studioLabel: 'Key needed',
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

