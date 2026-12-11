import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { useWorkspace } from '../../contexts/AppContext.tsx';
import { useConnectivity } from '../../contexts/ConnectivityContext.tsx';
import {
  ORIGINAL_LOGO_SRC,
  SPLASH_SPARKS,
  getSplashTiming,
} from '../../utils/introLogic.ts';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function BrandIntroOverlay({
  open,
  onFinish,
}: {
  open: boolean;
  onFinish: () => void;
}) {
  const { reduceMotionActive } = useWorkspace();
  const { isChecking, hasCheckedOnce } = useConnectivity();
  const systemReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const reducedMotion = Boolean(reduceMotionActive || systemReducedMotion);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const completedRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const [exiting, setExiting] = useState(false);
  const [fadeDurationMs, setFadeDurationMs] = useState(500);
  const [logoLoaded, setLogoLoaded] = useState(false);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const beginFadeOut = useCallback(
    (durationMs: number) => {
      if (completedRef.current) return;
      completedRef.current = true;
      clearTimers();
      setFadeDurationMs(durationMs);
      setExiting(true);
      exitTimerRef.current = window.setTimeout(() => {
        onFinish();
      }, durationMs);
    },
    [clearTimers, onFinish]
  );

  useEffect(() => {
    if (!open) {
      clearTimers();
      completedRef.current = false;
      setExiting(false);
      return;
    }

    completedRef.current = false;
    setExiting(false);
    setLogoLoaded(Boolean(imgRef.current?.complete));

    const timing = getSplashTiming(reducedMotion);
    setFadeDurationMs(timing.fadeOutMs);

    holdTimerRef.current = window.setTimeout(() => {
      beginFadeOut(timing.fadeOutMs);
    }, timing.holdBeforeFadeMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        beginFadeOut(reducedMotion ? 200 : 250);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimers();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, reducedMotion, beginFadeOut, clearTimers]);

  if (!open) return null;

  const isActuallyStarting = !hasCheckedOnce && isChecking;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="NEXTGEN AI launch screen. Tap to skip."
      data-testid="brand-intro-overlay"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onClick={() => beginFadeOut(reducedMotion ? 200 : 250)}
      className={`fixed inset-0 z-[100] h-[100dvh] w-full flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: 'var(--ng-bg)',
        backgroundImage: 'var(--ng-glow)',
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        transitionProperty: 'opacity',
        transitionDuration: `${fadeDurationMs}ms`,
        transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
        touchAction: 'manipulation',
      }}
    >
      {/* Step 1 (0.0s - 0.5s): Soft blue-violet bloom from center over app background */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(86vw,460px)] h-[min(86vw,460px)] rounded-full blur-2xl ${
          reducedMotion ? 'opacity-70' : 'ng-splash-glow'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(59, 130, 246, 0.24) 0%, rgba(124, 58, 237, 0.18) 38%, rgba(34, 211, 238, 0.06) 62%, transparent 74%)',
        }}
      />

      {/* Centered Emblem, Sparks, Halo & Wordmark */}
      <div className="relative flex flex-col items-center justify-center px-6 text-center pointer-events-none">
        <div className="relative flex items-center justify-center">
          {/* Step 2 (0.3s - 1.0s): 8 tiny outward sparks */}
          {!reducedMotion &&
            SPLASH_SPARKS.map((spark) => (
              <span
                key={spark.id}
                aria-hidden="true"
                data-testid="splash-spark"
                className="ng-splash-spark absolute rounded-full pointer-events-none"
                style={
                  {
                    width: `${spark.size}px`,
                    height: `${spark.size}px`,
                    backgroundColor: spark.color,
                    animationDelay: `${spark.delayMs}ms`,
                    animationDuration: `${spark.durationMs}ms`,
                    '--sx': `${spark.dx}px`,
                    '--sy': `${spark.dy}px`,
                  } as CSSProperties
                }
              />
            ))}

          {/* Step 3a (0.6s - 1.2s): Separate cyan-to-violet halo layer behind the logo container */}
          <div
            aria-hidden="true"
            data-testid="splash-logo-halo"
            className={`pointer-events-none absolute -inset-5 rounded-full blur-xl ${
              reducedMotion ? 'opacity-90' : 'ng-splash-halo'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(34, 211, 238, 0.36) 0%, rgba(59, 130, 246, 0.26) 36%, rgba(124, 58, 237, 0.26) 56%, transparent 74%)',
            }}
          />

          {/* Step 3b (0.6s - 1.2s): Dark rounded-square logo container scaling 0.85 -> 1 with untouched original PNG */}
          <div
            data-testid="splash-logo-container"
            className={`relative z-10 w-[clamp(96px,27vw,120px)] h-[clamp(96px,27vw,120px)] rounded-2xl border border-white/10 bg-[#060914] p-0.5 flex items-center justify-center shadow-lg ${
              reducedMotion ? 'opacity-100' : 'ng-splash-logo'
            }`}
          >
            <img
              ref={imgRef}
              src={ORIGINAL_LOGO_SRC}
              alt="NEXTGEN AI logo"
              onLoad={() => setLogoLoaded(true)}
              onError={() => setLogoLoaded(true)}
              className="w-full h-full object-contain block select-none pointer-events-none"
            />
          </div>
        </div>

        {/* Step 4 (1.2s - 2.0s): Fixed-width wordmark fades in with subtle settle (transform + opacity only) */}
        <h1
          data-testid="splash-wordmark"
          className={`mt-6 font-display font-bold text-xl sm:text-2xl tracking-[0.22em] whitespace-nowrap text-[var(--ng-text)] ${
            reducedMotion ? 'opacity-100' : 'ng-splash-wordmark'
          }`}
        >
          NEXTGEN <span className="text-[var(--ng-cyan)]">AI</span>
        </h1>
      </div>

      {/* Bottom safe-area status (only while genuinely starting) + skip affordance */}
      <div
        className="absolute inset-x-0 flex flex-col items-center gap-1"
        style={{
          bottom: 'max(1.25rem, env(safe-area-inset-bottom, 1.25rem))',
        }}
      >
        {(isActuallyStarting || !logoLoaded) && (
          <p
            data-testid="splash-loading-indicator"
            role="status"
            aria-live="polite"
            className="text-[11px] font-medium text-[var(--ng-text-soft)]"
          >
            Starting…
          </p>
        )}
        <button
          type="button"
          data-testid="splash-skip-button"
          onClick={(e) => {
            e.stopPropagation();
            beginFadeOut(reducedMotion ? 200 : 250);
          }}
          className="min-h-[44px] px-4 inline-flex items-center justify-center rounded-xl text-xs font-medium text-[var(--ng-text-soft)] hover:text-[var(--ng-text)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ng-ring)]"
        >
          Tap to skip
        </button>
      </div>
    </div>
  );
}
