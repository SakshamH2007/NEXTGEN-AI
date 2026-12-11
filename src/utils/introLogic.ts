export const ORIGINAL_LOGO_SRC = '/assets/aistudio/NEXTGEN-original-logo_2__3103891d.png';

export const SPLASH_SESSION_STORAGE_KEY = 'nextgen_splash_seen_session_v1';

export const SPLASH_TOTAL_DURATION_MS = 2500;
export const SPLASH_FADE_START_MS = 2000;
export const SPLASH_FADE_DURATION_MS = 500;
export const SPLASH_REDUCED_HOLD_MS = 800;
export const SPLASH_REDUCED_FADE_MS = 250;

export interface SplashSparkSpec {
  id: string;
  dx: number;
  dy: number;
  size: number;
  delayMs: number;
  durationMs: number;
  color: string;
}

/**
 * 8 outward sparks drifting from center between 0.3s and 1.0s.
 */
export const SPLASH_SPARKS: SplashSparkSpec[] = [
  { id: 'spark-ne', dx: 74, dy: -66, size: 4, delayMs: 300, durationMs: 680, color: '#22d3ee' },
  { id: 'spark-e', dx: 102, dy: -14, size: 3, delayMs: 320, durationMs: 660, color: '#60a5fa' },
  { id: 'spark-se', dx: 82, dy: 64, size: 4, delayMs: 310, durationMs: 690, color: '#a855f7' },
  { id: 'spark-s', dx: 14, dy: 96, size: 3, delayMs: 340, durationMs: 650, color: '#38bdf8' },
  { id: 'spark-sw', dx: -76, dy: 68, size: 4, delayMs: 305, durationMs: 685, color: '#22d3ee' },
  { id: 'spark-w', dx: -100, dy: 10, size: 3, delayMs: 330, durationMs: 660, color: '#818cf8' },
  { id: 'spark-nw', dx: -78, dy: -64, size: 4, delayMs: 315, durationMs: 675, color: '#c084fc' },
  { id: 'spark-n', dx: -12, dy: -94, size: 3, delayMs: 350, durationMs: 650, color: '#38bdf8' },
];

export interface SplashTiming {
  holdBeforeFadeMs: number;
  fadeOutMs: number;
  totalMs: number;
}

export function getSplashTiming(reducedMotion: boolean): SplashTiming {
  if (reducedMotion) {
    return {
      holdBeforeFadeMs: SPLASH_REDUCED_HOLD_MS,
      fadeOutMs: SPLASH_REDUCED_FADE_MS,
      totalMs: SPLASH_REDUCED_HOLD_MS + SPLASH_REDUCED_FADE_MS,
    };
  }
  return {
    holdBeforeFadeMs: SPLASH_FADE_START_MS,
    fadeOutMs: SPLASH_FADE_DURATION_MS,
    totalMs: SPLASH_TOTAL_DURATION_MS,
  };
}

export function hasSeenBrandIntroInSession(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;
  if (!target) return false;
  try {
    return target.getItem(SPLASH_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markBrandIntroSeenInSession(
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;
  if (!target) return;
  try {
    target.setItem(SPLASH_SESSION_STORAGE_KEY, '1');
  } catch {
    // Ignore private-mode storage restrictions
  }
}

export interface IntroGateInput {
  autostartParam?: string | null;
  seenInSession?: boolean;
  forceReplay?: boolean;
}

/**
 * Plays the code-built splash once per browser session on launch,
 * while skipping automatically for ?autostart=1 automation or repeat visits
 * within the same session (unless explicitly replayed).
 */
export function shouldPlayBrandIntro(input: IntroGateInput): boolean {
  if (input.forceReplay) return true;
  if (input.autostartParam === '1') return false;
  if (input.seenInSession) return false;
  return true;
}
