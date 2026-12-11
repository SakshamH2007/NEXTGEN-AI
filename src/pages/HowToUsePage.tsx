import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Brain,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Lock,
  Maximize2,
  MessagesSquare,
  Palette,
  PanelLeft,
  PenLine,
  Scale,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { FeatureTour } from '../components/common/FeatureTour.tsx';
import { PageContainer, PageHeader } from '../components/common/WorkspaceUI.tsx';
import { useApp, type AppSection } from '../contexts/AppContext.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useConnectivity } from '../contexts/ConnectivityContext.tsx';
import {
  GUIDE_SCREENSHOT_NOTE,
  GUIDE_SCREENSHOT_SLOTS,
  getAvailableGuideSlots,
  stepGuideScreenshotIndex,
  type GuideScreenshotSlot,
} from '../utils/guideContent.ts';
import { GUEST_DAILY_MESSAGE_LIMIT } from '../utils/guestMode.ts';

type FeatureAvailabilityTone = 'ready' | 'needs-model' | 'info';

interface GuideFeatureItem {
  id: string;
  number: number;
  title: string;
  description: string;
  examplePrompt: string;
  icon: React.ComponentType<{ className?: string }>;
  targetSection: AppSection;
  actionLabel: string;
  prefillChat?: boolean;
  statusLabel: string;
  statusTone: FeatureAvailabilityTone;
  screenshotSlug?: string;
}

const SLOT_BY_SLUG: Record<string, GuideScreenshotSlot> = Object.fromEntries(
  GUIDE_SCREENSHOT_SLOTS.map((slot) => [slot.slug, slot])
);

function GuideScreenshotCard({
  slot,
  screenshotNumber,
  screenshotTotal,
  reduceMotion,
  buttonRef,
  onOpenZoom,
  onImageError,
}: {
  slot: GuideScreenshotSlot;
  screenshotNumber: number;
  screenshotTotal: number;
  reduceMotion: boolean;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  onOpenZoom: (slug: string) => void;
  onImageError: (slug: string) => void;
}) {
  const [missing, setMissing] = useState(false);

  return (
    <div className="space-y-1.5" data-testid={`screenshot-slot-${slot.slug}`}>
      <div className="w-full max-w-[390px] sm:max-w-full rounded-xl overflow-hidden border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)]">
        {missing ? (
          <div
            data-testid={`screenshot-placeholder-${slot.slug}`}
            className="min-h-[156px] p-4 flex flex-col items-center justify-center text-center gap-1.5 bg-[var(--ng-surface)]/80"
          >
            <ImageIcon className="w-5 h-5 text-[var(--ng-cyan)] opacity-75" />
            <p className="text-xs font-semibold text-[var(--ng-text)]">
              Screenshot coming soon
            </p>
            <p className="text-[11px] font-mono text-[var(--ng-text-soft)] break-all">
              {slot.filePath}
            </p>
          </div>
        ) : (
          <button
            ref={buttonRef}
            type="button"
            onClick={() => onOpenZoom(slot.slug)}
            data-testid={`screenshot-trigger-${slot.slug}`}
            aria-label={`Zoom ${slot.featureName} screenshot (${screenshotNumber} of ${screenshotTotal})`}
            className="group relative block w-full text-left cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ng-cyan)] focus-visible:ring-inset"
          >
            <picture className="block w-full bg-[var(--ng-bg)]">
              <source media="(max-width: 639px)" srcSet={slot.mobilePublicSrc} />
              <img
                src={slot.publicSrc}
                alt={slot.altText}
                referrerPolicy="no-referrer"
                onError={() => {
                  setMissing(true);
                  onImageError(slot.slug);
                }}
                className={`w-full max-w-[390px] sm:max-w-full max-h-[420px] sm:max-h-none h-auto block mx-auto object-contain sm:object-cover ${
                  reduceMotion
                    ? ''
                    : 'transition-transform duration-150 ease-out group-hover:scale-[1.01]'
                }`}
              />
            </picture>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--ng-border-strong)] bg-[var(--ng-bg-elevated)]/90 text-[11px] font-semibold text-[var(--ng-text)] opacity-85 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150"
            >
              <Maximize2 className="w-3 h-3 text-[var(--ng-cyan)]" />
              <span>Zoom</span>
            </span>
          </button>
        )}
      </div>
      {!missing && screenshotNumber > 0 && screenshotTotal > 0 && (
        <p
          data-testid={`screenshot-counter-${slot.slug}`}
          className="text-[11px] font-medium text-[var(--ng-text-soft)] tabular-nums"
        >
          Screenshot {screenshotNumber} of {screenshotTotal}
        </p>
      )}
    </div>
  );
}

export function HowToUsePage() {
  const { setSection, setComposerDraft, openSettingsTab, models, providers, reduceMotionActive } =
    useApp();
  const { user, gateUser, isGuest, firebaseReady, openSignInModal } = useAuth();
  const { isOffline, isNetworkOffline } = useConnectivity();
  const [missingSlugs, setMissingSlugs] = useState<Record<string, boolean>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lightboxDialogRef = useRef<HTMLDivElement | null>(null);
  const lastOpenedSlugRef = useRef<string | null>(null);

  const availableSlots = useMemo(
    () => getAvailableGuideSlots(GUIDE_SCREENSHOT_SLOTS, missingSlugs),
    [missingSlugs]
  );

  const handleImageError = useCallback((slug: string) => {
    setMissingSlugs((prev) => (prev[slug] ? prev : { ...prev, [slug]: true }));
  }, []);

  const openLightboxBySlug = useCallback(
    (slug: string) => {
      const idx = availableSlots.findIndex((s) => s.slug === slug);
      if (idx < 0) return;
      lastOpenedSlugRef.current = slug;
      setLightboxIndex(idx);
    },
    [availableSlots]
  );

  const closeLightbox = useCallback(() => {
    const slug = lastOpenedSlugRef.current;
    setLightboxIndex(null);
    if (slug) {
      window.requestAnimationFrame(() => {
        triggerRefs.current[slug]?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (lightboxIndex === null) return;
    if (availableSlots.length === 0) {
      setLightboxIndex(null);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const dialog = lightboxDialogRef.current;
      if (!dialog) return;
      const closeBtn = dialog.querySelector<HTMLElement>('[data-testid="guide-lightbox-close"]');
      closeBtn?.focus();
    }, 15);

    const total = availableSlots.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setLightboxIndex((prev) =>
          prev === null ? null : stepGuideScreenshotIndex(prev, -1, total)
        );
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setLightboxIndex((prev) =>
          prev === null ? null : stepGuideScreenshotIndex(prev, 1, total)
        );
        return;
      }
      if (e.key === 'Tab' && lightboxDialogRef.current) {
        const focusables = Array.from(
          lightboxDialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIndex, closeLightbox, availableSlots.length]);

  const activeLightboxSlot =
    lightboxIndex !== null ? availableSlots[lightboxIndex] ?? null : null;

  const availableModels = useMemo(
    () => models.filter((m) => m.availability === 'ready'),
    [models]
  );
  const hasConnectedProvider = useMemo(
    () =>
      !isOffline &&
      (providers.some((p) => p.available || p.sessionConnected || p.serverConfigured) ||
        availableModels.length > 0),
    [availableModels.length, isOffline, providers]
  );
  const hasVisionModel = useMemo(
    () => !isOffline && availableModels.some((m) => m.supportsVision),
    [availableModels, isOffline]
  );
  const hasDocumentModel = useMemo(
    () => !isOffline && availableModels.some((m) => m.supportsDocuments),
    [availableModels, isOffline]
  );
  const hasMultiModelArena = useMemo(
    () => !isOffline && availableModels.length >= 2,
    [availableModels.length, isOffline]
  );

  const offlineLabel = isNetworkOffline ? 'Offline' : 'Server unreachable';

  const chatStatus: { label: string; tone: FeatureAvailabilityTone } = isOffline
    ? { label: offlineLabel, tone: 'needs-model' }
    : hasConnectedProvider
      ? { label: 'Ready', tone: 'ready' }
      : { label: 'Needs a connected model', tone: 'needs-model' };

  const features: GuideFeatureItem[] = [
    {
      id: 'chat',
      number: 1,
      title: 'Chat',
      description: 'Ask questions, switch models or personas inline, and stream multi-turn answers.',
      examplePrompt:
        'Plan a relaxed weekend trip with three cozy meal stops and morning walks.',
      icon: MessagesSquare,
      targetSection: 'chat',
      actionLabel: 'Try in Chat',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
      screenshotSlug: 'chat',
    },
    {
      id: 'best-response',
      number: 2,
      title: 'Best Response',
      description:
        'Run the same prompt across multiple connected models side-by-side to pick the strongest reply.',
      examplePrompt:
        'Write a polite message rescheduling tomorrow morning’s meeting to Friday afternoon.',
      icon: Scale,
      targetSection: 'model-arena',
      actionLabel: 'Open Model Arena',
      statusLabel: isOffline
        ? offlineLabel
        : hasMultiModelArena
          ? 'Ready'
          : 'Needs 2 connected models',
      statusTone: hasMultiModelArena ? 'ready' : 'needs-model',
      screenshotSlug: 'best-response',
    },
    {
      id: 'tools',
      number: 3,
      title: 'Tools',
      description:
        'Pick focused assistants for Writing, Summarize, Translator, Brainstorming, Research, and Documents.',
      examplePrompt: 'Open Tools to switch presets, options, and quick-start everyday tasks.',
      icon: Wrench,
      targetSection: 'tools',
      actionLabel: 'Open Tools',
      statusLabel: 'Ready',
      statusTone: 'ready',
      screenshotSlug: 'tools',
    },
    {
      id: 'writing',
      number: 4,
      title: 'Writing',
      description:
        'Draft articles, updates, letters, or rewrite existing text for warm tone and clarity.',
      examplePrompt:
        'Write a warm thank-you message to a neighbor who watered my plants all week.',
      icon: PenLine,
      targetSection: 'chat',
      actionLabel: 'Try Writing Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'coding',
      number: 5,
      title: 'Coding',
      description:
        'Break down complex ideas or technical terms into plain, step-by-step explanations.',
      examplePrompt: 'Explain a concept step by step.',
      icon: Code2,
      targetSection: 'chat',
      actionLabel: 'Try Example Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'summarize',
      number: 6,
      title: 'Summarize',
      description:
        'Condense long notes, meeting transcripts, or articles into crisp takeaways and action items.',
      examplePrompt:
        'Summarize a long article into five clear takeaways and open questions.',
      icon: Sparkles,
      targetSection: 'chat',
      actionLabel: 'Try Summarize Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'translate',
      number: 7,
      title: 'Translate',
      description:
        'Translate text across languages while keeping everyday tone and meaning intact.',
      examplePrompt: 'Translate a sentence into Hindi with clear pronunciation notes.',
      icon: Languages,
      targetSection: 'chat',
      actionLabel: 'Try Translate Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'brainstorm',
      number: 8,
      title: 'Brainstorm',
      description:
        'Generate gift ideas, trip names, meal plans, and creative directions quickly.',
      examplePrompt: 'Brainstorm gift ideas for someone who loves gardening and weekend travel.',
      icon: Lightbulb,
      targetSection: 'chat',
      actionLabel: 'Try Brainstorm Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'research',
      number: 9,
      title: 'Research',
      description:
        'Turn on Web Search or Maps inside the + menu to ground replies in current web sources.',
      examplePrompt:
        'Compare scenic train routes and driving times for a two-day autumn getaway.',
      icon: Compass,
      targetSection: 'chat',
      actionLabel: 'Try Research Prompt',
      prefillChat: true,
      statusLabel: chatStatus.label,
      statusTone: chatStatus.tone,
    },
    {
      id: 'image-understanding',
      number: 10,
      title: 'Image understanding',
      description:
        'Attach screenshots or photos from the + menu to read text, identify details, or explain charts.',
      examplePrompt:
        'Attach an image via + and ask: "Summarize the details or visible text shown here."',
      icon: ImageIcon,
      targetSection: 'chat',
      actionLabel: 'Open Chat Composer',
      prefillChat: true,
      statusLabel: isOffline ? offlineLabel : hasVisionModel ? 'Ready' : 'Needs a vision model',
      statusTone: hasVisionModel ? 'ready' : 'needs-model',
      screenshotSlug: 'image-understanding',
    },
    {
      id: 'document-analysis',
      number: 11,
      title: 'Document analysis',
      description:
        'Upload TXT, Markdown, or document files up to 10 MB to extract sections, dates, and summaries.',
      examplePrompt:
        'Attach a document via + and ask: "Extract the timeline and key highlights from this file."',
      icon: FileText,
      targetSection: 'chat',
      actionLabel: 'Open Chat Composer',
      prefillChat: true,
      statusLabel: isOffline
        ? offlineLabel
        : hasDocumentModel
          ? 'Ready'
          : 'Needs a connected model',
      statusTone: hasDocumentModel ? 'ready' : 'needs-model',
      screenshotSlug: 'document-analysis',
    },
    {
      id: 'history-memory',
      number: 12,
      title: 'History and memory',
      description:
        'Search, pin, rename, export, or continue past chats, and store safe preferences in Memory.',
      examplePrompt:
        'Remember this: I prefer short, plain-language answers with clear bullet points.',
      icon: History,
      targetSection: 'history',
      actionLabel: 'Open Chat History',
      statusLabel: isGuest ? 'Sign in to unlock' : 'Ready',
      statusTone: isGuest ? 'info' : 'ready',
      screenshotSlug: 'history',
    },
    {
      id: 'themes',
      number: 13,
      title: 'Themes',
      description:
        'Preview and switch between Midnight, Aurora, Sunrise, and Light with WCAG AA contrast.',
      examplePrompt:
        'Settings > Appearance > choose Midnight, Aurora, Sunrise, or Light.',
      icon: Palette,
      targetSection: 'settings',
      actionLabel: 'Choose Theme',
      statusLabel: 'Ready',
      statusTone: 'ready',
      screenshotSlug: 'themes',
    },
    {
      id: 'guest-mode',
      number: 14,
      title: 'Guest mode',
      description: `Try NEXTGEN AI without signing in using the default model, Temp Chat, and basic Writing, Summarize, Translate, and Brainstorm tools. Guests have a ${GUEST_DAILY_MESSAGE_LIMIT}-message daily limit and guest chats are not saved to History.`,
      examplePrompt:
        'Try asking a quick question in Chat — sign in anytime to save history and unlock all tools.',
      icon: UserCheck,
      targetSection: 'chat',
      actionLabel: 'Try Guest Chat',
      statusLabel: isGuest ? 'Active now' : 'Available signed out',
      statusTone: 'info',
      screenshotSlug: 'guest-mode',
    },
    {
      id: 'sign-in',
      number: 15,
      title: 'Sign-in & Google sign-in',
      description:
        'Sign in with Continue with Google to verify your account for AI model requests, Best Response, Research, file analysis, saved history, Memory, and exports. Email demo only previews on this device.',
      examplePrompt:
        'Click Sign in in the sidebar or Profile, then choose Continue with Google.',
      icon: Lock,
      targetSection: 'profile',
      actionLabel: isGuest ? 'Sign in now' : 'Open Profile',
      statusLabel: user
        ? 'Signed in with Google'
        : gateUser
          ? 'Demo only (not signed in)'
          : firebaseReady
            ? 'Ready'
            : 'Setup needed',
      statusTone: user || firebaseReady ? 'ready' : 'needs-model',
      screenshotSlug: 'sign-in',
    },
    {
      id: 'sidebar',
      number: 16,
      title: 'Sidebar',
      description:
        'Navigate between Chat, Explore, and Account groups, collapse to a 64px icon rail on desktop, or slide out the mobile drawer.',
      examplePrompt:
        'Tap the sidebar collapse icon at the top left, or tap your account card at the bottom to open Profile.',
      icon: PanelLeft,
      targetSection: 'profile',
      actionLabel: 'Open Profile',
      statusLabel: 'Ready',
      statusTone: 'ready',
      screenshotSlug: 'sidebar',
    },
  ];

  const totalCount = features.length;

  const handleFeatureAction = (item: GuideFeatureItem) => {
    if (item.prefillChat) {
      setComposerDraft(item.examplePrompt);
      setSection('chat');
      return;
    }
    if (item.id === 'themes') {
      openSettingsTab('appearance');
      return;
    }
    if (item.id === 'sign-in') {
      if (isGuest) {
        openSignInModal();
      } else {
        setSection('profile');
      }
      return;
    }
    setSection(item.targetSection);
  };

  return (
    <PageContainer maxWidth="max-w-5xl" className="space-y-6">
      <PageHeader
        eyebrow="Feature Reference"
        title="How to Use NEXTGEN AI"
        description={`Explore all ${totalCount} workspace capabilities, the interactive feature tour, Guest mode limits, and real app screenshots.`}
        icon={<ShieldCheck className="w-4 h-4" />}
      />

      {/* Interactive Feature Tour */}
      <FeatureTour />

      {/* Screenshot Privacy Note */}
      <div
        data-testid="guide-screenshot-note"
        className="rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-surface)] px-4 py-3 text-xs sm:text-sm text-[var(--ng-text-muted)] flex items-center gap-2.5"
      >
        <ShieldCheck className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
        <span>{GUIDE_SCREENSHOT_NOTE}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {features.map((item) => {
          const Icon = item.icon;
          const badgeClass =
            item.statusTone === 'ready'
              ? 'bg-[var(--ng-success-soft)] text-[var(--ng-success)] border-[var(--ng-success)]/30'
              : item.statusTone === 'needs-model'
                ? 'bg-[var(--ng-warning-soft)] text-[var(--ng-warning)] border-[var(--ng-warning)]/30'
                : 'bg-[var(--ng-accent-soft)] text-[var(--ng-cyan)] border-[var(--ng-border-strong)]';
          const screenshotSlot = item.screenshotSlug ? SLOT_BY_SLUG[item.screenshotSlug] : undefined;

          return (
            <article
              key={item.id}
              data-testid={`how-to-card-${item.id}`}
              className="rounded-2xl ng-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--ng-accent-soft)] border border-[var(--ng-border-strong)] flex items-center justify-center text-[var(--ng-cyan)] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[var(--ng-text-soft)]">
                        {item.number} of {totalCount}
                      </span>
                      <h2 className="font-display font-bold text-base text-[var(--ng-text)] truncate">
                        {item.title}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 ${badgeClass}`}
                  >
                    {item.statusLabel}
                  </span>
                </div>

                <p className="text-sm text-[var(--ng-text-muted)] leading-relaxed">
                  {item.description}
                </p>

                {screenshotSlot && (
                  <GuideScreenshotCard
                    slot={screenshotSlot}
                    screenshotNumber={
                      availableSlots.findIndex((s) => s.slug === screenshotSlot.slug) + 1
                    }
                    screenshotTotal={availableSlots.length}
                    reduceMotion={reduceMotionActive}
                    buttonRef={(el) => {
                      triggerRefs.current[screenshotSlot.slug] = el;
                    }}
                    onOpenZoom={openLightboxBySlug}
                    onImageError={handleImageError}
                  />
                )}

                <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-[var(--ng-text-soft)] mb-1">
                    Example
                  </p>
                  <p className="text-xs text-[var(--ng-text)] leading-relaxed">
                    {item.examplePrompt}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleFeatureAction(item)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-cyan)] cursor-pointer transition-colors"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {item.id === 'history-memory' && (
                  <button
                    type="button"
                    onClick={() => openSettingsTab('memory')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-[var(--ng-text-muted)] hover:text-[var(--ng-text)] cursor-pointer"
                  >
                    <Brain className="w-3.5 h-3.5" />
                    <span>Memory settings</span>
                  </button>
                )}
                {item.id === 'research' && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ng-text-soft)]">
                    <Globe className="w-3.5 h-3.5" />
                    <span>+ menu toggle</span>
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {activeLightboxSlot && lightboxIndex !== null && (
        <div
          data-testid="guide-lightbox-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={closeLightbox}
            aria-hidden="true"
          />
          <div
            ref={lightboxDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-lightbox-title"
            className="relative z-10 w-full max-w-5xl rounded-2xl border border-[var(--ng-border-strong)] bg-[var(--ng-bg-elevated)] overflow-hidden flex flex-col max-h-[92dvh]"
            style={{ boxShadow: 'var(--ng-shadow-lg)' }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--ng-border)]">
              <div className="min-w-0">
                <p
                  data-testid="guide-lightbox-counter"
                  className="text-[11px] font-semibold text-[var(--ng-cyan)] tabular-nums"
                >
                  {lightboxIndex + 1} of {availableSlots.length}
                </p>
                <h3
                  id="guide-lightbox-title"
                  className="font-display font-bold text-base sm:text-lg text-[var(--ng-text)] truncate"
                >
                  {activeLightboxSlot.featureName}
                </h3>
              </div>
              <button
                type="button"
                data-testid="guide-lightbox-close"
                onClick={closeLightbox}
                aria-label="Close screenshot preview"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-[var(--ng-text)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 sm:p-4 bg-[var(--ng-bg)] flex items-center justify-center overflow-auto min-h-0">
              <picture className="w-full flex items-center justify-center">
                <source media="(max-width: 639px)" srcSet={activeLightboxSlot.mobilePublicSrc} />
                <img
                  src={activeLightboxSlot.publicSrc}
                  alt={activeLightboxSlot.altText}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[68dvh] h-auto object-contain rounded-xl border border-[var(--ng-border)]"
                />
              </picture>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[var(--ng-border)] flex-wrap">
              <p className="text-xs sm:text-sm text-[var(--ng-text-muted)] min-w-0 flex-1">
                {activeLightboxSlot.summary}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="guide-lightbox-prev"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : stepGuideScreenshotIndex(prev, -1, availableSlots.length)
                    )
                  }
                  aria-label="Previous screenshot"
                  className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Prev</span>
                </button>
                <button
                  type="button"
                  data-testid="guide-lightbox-next"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : stepGuideScreenshotIndex(prev, 1, availableSlots.length)
                    )
                  }
                  aria-label="Next screenshot"
                  className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
