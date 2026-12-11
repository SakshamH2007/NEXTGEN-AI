import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  MessagesSquare,
  Palette,
  Pause,
  Play,
  Scale,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { useWorkspace } from '../../contexts/AppContext.tsx';
import { THEMES } from '../../config/models.ts';
import { GUEST_DAILY_MESSAGE_LIMIT } from '../../utils/guestMode.ts';
import {
  FEATURE_TOUR_POSTER_SRC,
  FEATURE_TOUR_STEPS,
  FEATURE_TOUR_VIDEO_MAX_MB,
  FEATURE_TOUR_VIDEO_SRC,
  resolveTourInitialState,
  type FeatureTourStep,
} from '../../utils/guideContent.ts';

interface FeatureTourProps {
  compact?: boolean;
  className?: string;
}

function TourStepPreview({
  step,
  reduceMotion,
}: {
  step: FeatureTourStep;
  reduceMotion: boolean;
}) {
  const animFloat = reduceMotion ? '' : 'ng-tour-float';
  const animPulse = reduceMotion ? '' : 'animate-pulse';

  switch (step.id) {
    case 'chat':
      return (
        <div className="space-y-3 w-full max-w-md mx-auto">
          <div className="flex justify-end">
            <div className="rounded-2xl rounded-br-sm border border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)] px-3.5 py-2 text-xs text-[var(--ng-text)] shadow-xs">
              Plan a calm two-day weekend trip near a lake with easy food stops.
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <div
              className={`w-7 h-7 rounded-xl bg-[var(--ng-cyan-soft)] border border-[var(--ng-border-strong)] flex items-center justify-center text-[var(--ng-cyan)] shrink-0 ${animFloat}`}
            >
              <MessagesSquare className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 rounded-2xl rounded-tl-sm border border-[var(--ng-border)] bg-[var(--ng-surface)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ng-cyan)]">
                  Weekend Itinerary
                </span>
                <span className="text-[10px] text-[var(--ng-text-soft)]">Streaming reply</span>
              </div>
              <div className="space-y-1.5 text-xs text-[var(--ng-text-muted)]">
                <p className="text-[var(--ng-text)] font-medium">
                  Day 1: Lakeside morning walk, bakery lunch, and sunset ferry overlook.
                </p>
                <div className="h-2 rounded-full bg-[var(--ng-surface-2)] w-5/6 overflow-hidden">
                  <div
                    className={`h-full w-3/4 rounded-full bg-[var(--ng-cyan)]/60 ${animPulse}`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      );

    case 'best-response':
      return (
        <div className="w-full max-w-lg mx-auto grid grid-cols-2 gap-2.5">
          {[
            {
              name: 'Model A',
              badge: 'Fast & Direct',
              line: 'Friendly 3-sentence note inviting guests to arrive around 6:30 PM.',
              selected: false,
            },
            {
              name: 'Model B',
              badge: 'Selected Winner',
              line: 'Warm thank-you message with clear timing, parking note, and RSVP line.',
              selected: true,
            },
          ].map((card) => (
            <div
              key={card.name}
              className={`rounded-2xl border p-3 space-y-2 transition-colors ${
                card.selected
                  ? `border-[var(--ng-cyan)] bg-[var(--ng-accent-soft)] ${animFloat}`
                  : 'border-[var(--ng-border)] bg-[var(--ng-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[var(--ng-text)] inline-flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
                  <span>{card.name}</span>
                </span>
                <span className="text-[10px] font-semibold text-[var(--ng-cyan)] truncate">
                  {card.badge}
                </span>
              </div>
              <p className="text-[11px] text-[var(--ng-text-muted)] leading-relaxed">
                {card.line}
              </p>
            </div>
          ))}
        </div>
      );

    case 'tools':
      return (
        <div className="w-full max-w-md mx-auto grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[
            { name: 'Writing', sample: 'Draft a short note' },
            { name: 'Summarize', sample: 'Key article points' },
            { name: 'Translator', sample: 'Hindi & Spanish' },
            { name: 'Brainstorm', sample: 'Thoughtful gift ideas' },
            { name: 'Research', sample: 'Compare travel routes' },
            { name: 'Coding', sample: 'Explain step by step' },
          ].map((tool, index) => (
            <div
              key={tool.name}
              className={`rounded-xl border p-2.5 space-y-1 ${
                index === 0
                  ? `border-[var(--ng-cyan)] bg-[var(--ng-cyan-soft)] ${animFloat}`
                  : 'border-[var(--ng-border)] bg-[var(--ng-surface)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ng-text)]">
                <Wand2 className="w-3 h-3 text-[var(--ng-cyan)] shrink-0" />
                <span className="truncate">{tool.name}</span>
              </div>
              <p className="text-[11px] text-[var(--ng-text-soft)] truncate">{tool.sample}</p>
            </div>
          ))}
        </div>
      );

    case 'themes':
      return (
        <div className="w-full max-w-md mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {THEMES.map((themeItem, idx) => (
            <div
              key={themeItem.id}
              className={`rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-surface)] p-2.5 space-y-2 ${
                idx === 1 ? animFloat : ''
              }`}
            >
              <div
                className="h-9 rounded-xl border border-white/15 flex items-end p-1.5 gap-1"
                style={{ background: themeItem.gradient }}
              >
                {themeItem.swatches.map((hex) => (
                  <span
                    key={hex}
                    className="w-2.5 h-2.5 rounded-full border border-white/30"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <p className="text-xs font-semibold text-[var(--ng-text)] truncate text-center">
                {themeItem.name}
              </p>
            </div>
          ))}
        </div>
      );

    case 'guest-mode':
      return (
        <div className="w-full max-w-md mx-auto rounded-2xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--ng-text)]">
              <UserCheck className="w-4 h-4 text-[var(--ng-cyan)]" />
              <span>You&apos;re using guest mode</span>
            </span>
            <span className="text-xs font-semibold text-[var(--ng-cyan)] tabular-nums">
              {GUEST_DAILY_MESSAGE_LIMIT} of {GUEST_DAILY_MESSAGE_LIMIT} free messages left today
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className={`h-2 rounded-full ${
                  slot < 4
                    ? `bg-[var(--ng-cyan)] ${slot === 3 ? animPulse : ''}`
                    : 'bg-[var(--ng-surface-2)] border border-[var(--ng-border)]'
                }`}
              />
            ))}
          </div>
          <p className="text-[11px] text-[var(--ng-text-muted)]">
            Try Chat, Writing, Summarize, Translate, and Brainstorm right away before signing in.
          </p>
        </div>
      );

    case 'sign-in':
      return (
        <div className="w-full max-w-md mx-auto rounded-2xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--ng-text)]">
              <Sparkles className={`w-4 h-4 text-[var(--ng-cyan)] ${animFloat}`} />
              <span>Unlock everything with Sign-in</span>
            </span>
            <Lock className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--ng-text-muted)]">
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-2.5 py-2">
              Saved Chat History
            </div>
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-2.5 py-2">
              Best Response Compare
            </div>
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-2.5 py-2">
              Image &amp; File Upload
            </div>
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-2.5 py-2">
              Canvas &amp; Study Decks
            </div>
          </div>
        </div>
      );
  }
}

export function FeatureTour({ compact = false, className = '' }: FeatureTourProps) {
  const { reduceMotionActive } = useWorkspace();

  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setOsReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const effectiveReducedMotion = reduceMotionActive || osReducedMotion;

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    resolveTourInitialState(effectiveReducedMotion).activeStepIndex
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(() =>
    resolveTourInitialState(effectiveReducedMotion).isPlaying
  );
  // Optional fallback MP4 at public/guide/feature-tour.mp4 must stay under 10 MB.
  const [hasMp4Video, setHasMp4Video] = useState(false);

  // Sync reduced motion cleanly: show the first step as a still visual with no autoplay
  useEffect(() => {
    if (effectiveReducedMotion) {
      const reset = resolveTourInitialState(true);
      setActiveIndex(reset.activeStepIndex);
      setIsPlaying(reset.isPlaying);
    }
  }, [effectiveReducedMotion]);

  // Check if optional fallback video exists and actually returns a video MIME type (not SPA HTML)
  useEffect(() => {
    let canceled = false;
    fetch(FEATURE_TOUR_VIDEO_SRC, { method: 'HEAD' })
      .then((res) => {
        if (canceled) return;
        const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
        const contentLengthHeader = res.headers.get('content-length');
        const contentLengthBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
        const maxBytes = FEATURE_TOUR_VIDEO_MAX_MB * 1024 * 1024;
        if (
          res.ok &&
          contentType.startsWith('video/') &&
          (!Number.isFinite(contentLengthBytes) ||
            contentLengthBytes === 0 ||
            contentLengthBytes <= maxBytes)
        ) {
          setHasMp4Video(true);
        }
      })
      .catch(() => {
        // Ignore when optional MP4 is absent
      });
    return () => {
      canceled = true;
    };
  }, []);

  // Autoplay when enabled and pause automatically on unmount
  useEffect(() => {
    if (hasMp4Video || effectiveReducedMotion || !isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % FEATURE_TOUR_STEPS.length);
    }, 4200);
    return () => {
      window.clearInterval(timer);
    };
  }, [effectiveReducedMotion, hasMp4Video, isPlaying]);

  useEffect(() => {
    return () => {
      setIsPlaying(false);
    };
  }, []);

  const currentStep = useMemo(
    () => FEATURE_TOUR_STEPS[activeIndex] ?? FEATURE_TOUR_STEPS[0],
    [activeIndex]
  );

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + FEATURE_TOUR_STEPS.length) % FEATURE_TOUR_STEPS.length);
  }, []);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % FEATURE_TOUR_STEPS.length);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (effectiveReducedMotion) return;
    setIsPlaying((prev) => !prev);
  }, [effectiveReducedMotion]);

  if (hasMp4Video) {
    return (
      <section
        aria-label="NEXTGEN AI feature tour"
        data-testid="feature-tour"
        className={`rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-surface)] ${
          compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ng-cyan)]">
              Feature Tour
            </p>
            <h2 className="font-display font-bold text-base sm:text-lg text-[var(--ng-text)]">
              See NEXTGEN AI in action
            </h2>
          </div>
        </div>
        {/* Optional fallback MP4 at public/guide/feature-tour.mp4 must stay under 10 MB. */}
        <video
          src={FEATURE_TOUR_VIDEO_SRC}
          poster={FEATURE_TOUR_POSTER_SRC}
          muted
          playsInline
          loop
          controls
          className="w-full rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)]"
        />
      </section>
    );
  }

  return (
    <section
      aria-label="NEXTGEN AI feature tour"
      data-testid="feature-tour"
      data-reduced-motion={effectiveReducedMotion ? 'true' : 'false'}
      data-playing={!effectiveReducedMotion && isPlaying ? 'true' : 'false'}
      className={`rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-surface)] ${
        compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'
      } ${className}`}
    >
      {/* Tour Header & Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ng-cyan)]">
              Interactive Tour
            </span>
            <span
              data-testid="feature-tour-step-indicator"
              className="text-[11px] font-semibold text-[var(--ng-text-soft)] tabular-nums"
            >
              Step {activeIndex + 1} of {FEATURE_TOUR_STEPS.length}
            </span>
          </div>
          <h2 className="font-display font-bold text-base sm:text-lg text-[var(--ng-text)] mt-0.5">
            {currentStep.title}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ng-text-muted)] leading-relaxed">
            {currentStep.caption}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous tour step"
            data-testid="feature-tour-prev"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-[var(--ng-text)] cursor-pointer ng-press"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={effectiveReducedMotion}
            aria-label={isPlaying && !effectiveReducedMotion ? 'Pause feature tour' : 'Play feature tour'}
            aria-pressed={isPlaying && !effectiveReducedMotion}
            data-testid="feature-tour-play-pause"
            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ng-press"
          >
            {isPlaying && !effectiveReducedMotion ? (
              <>
                <Pause className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next tour step"
            data-testid="feature-tour-next"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-[var(--ng-text)] cursor-pointer ng-press"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive CSS/SVG Demonstration Stage */}
      <div
        className={`rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] flex items-center justify-center ${
          compact ? 'p-3.5 min-h-[146px]' : 'p-4 sm:p-5 min-h-[170px]'
        } ${effectiveReducedMotion ? '' : 'ng-tour-fade'}`}
        key={currentStep.id}
      >
        <TourStepPreview step={currentStep} reduceMotion={effectiveReducedMotion} />
      </div>

      {/* Step Indicator Dots & Quick Jump Buttons (44px accessible tap area) */}
      <div
        className="flex items-center justify-between gap-2 flex-wrap"
        role="tablist"
        aria-label="Feature tour steps"
      >
        <div className="flex items-center gap-1 flex-wrap">
          {FEATURE_TOUR_STEPS.map((step, index) => {
            const active = index === activeIndex;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Show ${step.title} step (${index + 1} of ${FEATURE_TOUR_STEPS.length})`}
                data-testid={`feature-tour-dot-${step.id}`}
                onClick={() => setActiveIndex(index)}
                className={`min-h-[44px] px-2.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--ng-accent-soft)] border border-[var(--ng-border-strong)] text-[var(--ng-text)]'
                    : 'border border-transparent text-[var(--ng-text-soft)] hover:text-[var(--ng-text)] hover:bg-[var(--ng-surface-2)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    active ? 'bg-[var(--ng-cyan)]' : 'bg-[var(--ng-border-strong)]/60'
                  }`}
                />
                <span className={compact ? 'hidden sm:inline' : 'inline'}>{step.title}</span>
              </button>
            );
          })}
        </div>

        {effectiveReducedMotion && (
          <span className="text-[11px] text-[var(--ng-text-soft)]">
            Reduced motion on: showing still view
          </span>
        )}
      </div>
    </section>
  );
}
