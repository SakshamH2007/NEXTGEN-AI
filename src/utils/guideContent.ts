export interface GuideScreenshotSlot {
  id: string;
  featureName: string;
  slug: string;
  filePath: string;
  publicSrc: string;
  mobileFilePath: string;
  mobilePublicSrc: string;
  altText: string;
  summary: string;
}

export const GUIDE_SCREENSHOT_NOTE =
  'Screenshots are taken from the real app. Hide your email address before saving.';

export const FEATURE_TOUR_VIDEO_SRC = '/guide/feature-tour.mp4';
export const FEATURE_TOUR_POSTER_SRC = '/guide/feature-tour-poster.png';

// Optional fallback MP4 at public/guide/feature-tour.mp4 must stay under 10 MB.
export const FEATURE_TOUR_VIDEO_MAX_MB = 10;

export const GUIDE_SCREENSHOT_SLOTS: GuideScreenshotSlot[] = [
  {
    id: 'chat',
    featureName: 'Chat',
    slug: 'chat',
    filePath: 'public/guide/chat.png',
    publicSrc: '/guide/chat.png',
    mobileFilePath: 'public/guide/chat-mobile.png',
    mobilePublicSrc: '/guide/chat-mobile.png',
    altText: 'NEXTGEN AI Chat screen showing a conversation and the message composer',
    summary: 'Ask everyday questions, plan trips, write messages, or follow up naturally in one thread.',
  },
  {
    id: 'best-response',
    featureName: 'Best Response',
    slug: 'best-response',
    filePath: 'public/guide/best-response.png',
    publicSrc: '/guide/best-response.png',
    mobileFilePath: 'public/guide/best-response-mobile.png',
    mobilePublicSrc: '/guide/best-response-mobile.png',
    altText: 'NEXTGEN AI Best Response view comparing model replies side by side',
    summary: 'Run multiple AI models on the same prompt and pick the clearest, most helpful answer.',
  },
  {
    id: 'tools',
    featureName: 'Tools',
    slug: 'tools',
    filePath: 'public/guide/tools.png',
    publicSrc: '/guide/tools.png',
    mobileFilePath: 'public/guide/tools-mobile.png',
    mobilePublicSrc: '/guide/tools-mobile.png',
    altText: 'NEXTGEN AI Tools catalog showing focused everyday assistants',
    summary: 'Switch into Writing, Research, Brainstorming, Summarizer, Translator, or Study modes.',
  },
  {
    id: 'image-understanding',
    featureName: 'Image understanding',
    slug: 'image-understanding',
    filePath: 'public/guide/image-understanding.png',
    publicSrc: '/guide/image-understanding.png',
    mobileFilePath: 'public/guide/image-understanding-mobile.png',
    mobilePublicSrc: '/guide/image-understanding-mobile.png',
    altText: 'NEXTGEN AI composer and response analyzing an attached photo or diagram',
    summary: 'Attach a photo, flyer, or diagram in Chat to extract details or explain what is shown.',
  },
  {
    id: 'document-analysis',
    featureName: 'Document analysis',
    slug: 'document-analysis.png'.replace('.png', ''),
    filePath: 'public/guide/document-analysis.png',
    publicSrc: '/guide/document-analysis.png',
    mobileFilePath: 'public/guide/document-analysis-mobile.png',
    mobilePublicSrc: '/guide/document-analysis-mobile.png',
    altText: 'NEXTGEN AI Document analysis screen showing attached files and extracted summaries',
    summary: 'Upload PDFs or notes to summarize key points, answer questions, or save project context.',
  },
  {
    id: 'history',
    featureName: 'History',
    slug: 'history',
    filePath: 'public/guide/history.png',
    publicSrc: '/guide/history.png',
    mobileFilePath: 'public/guide/history-mobile.png',
    mobilePublicSrc: '/guide/history-mobile.png',
    altText: 'NEXTGEN AI History list with searchable saved conversations',
    summary: 'Search past conversations, reopen earlier threads, or export backups from your device.',
  },
  {
    id: 'themes',
    featureName: 'Themes',
    slug: 'themes',
    filePath: 'public/guide/themes.png',
    publicSrc: '/guide/themes.png',
    mobileFilePath: 'public/guide/themes-mobile.png',
    mobilePublicSrc: '/guide/themes-mobile.png',
    altText: 'NEXTGEN AI Appearance settings showing Midnight, Aurora, Sunrise, and Light theme swatches',
    summary: 'Choose between Midnight, Aurora, Sunrise, and Light visual themes saved on this device.',
  },
  {
    id: 'sign-in',
    featureName: 'Sign-in',
    slug: 'sign-in',
    filePath: 'public/guide/sign-in.png',
    publicSrc: '/guide/sign-in.png',
    mobileFilePath: 'public/guide/sign-in-mobile.png',
    mobilePublicSrc: '/guide/sign-in-mobile.png',
    altText: 'NEXTGEN AI Sign-in dialog with Google sign-in and guest continuation',
    summary: 'Sign in with your account to unlock Best Response, Saved History, Canvas, and Study Decks.',
  },
  {
    id: 'guest-mode',
    featureName: 'Guest mode',
    slug: 'guest-mode',
    filePath: 'public/guide/guest-mode.png',
    publicSrc: '/guide/guest-mode.png',
    mobileFilePath: 'public/guide/guest-mode-mobile.png',
    mobilePublicSrc: '/guide/guest-mode-mobile.png',
    altText: 'NEXTGEN AI Profile screen showing Guest mode and remaining free daily messages',
    summary: 'Try Chat and everyday Tools immediately without signing in, with up to 5 free messages a day.',
  },
  {
    id: 'sidebar',
    featureName: 'Sidebar',
    slug: 'sidebar',
    filePath: 'public/guide/sidebar.png',
    publicSrc: '/guide/sidebar.png',
    mobileFilePath: 'public/guide/sidebar-mobile.png',
    mobilePublicSrc: '/guide/sidebar-mobile.png',
    altText: 'NEXTGEN AI Sidebar navigation showing grouped Chat, Explore, and Account sections',
    summary: 'Jump between Chat, Explore, and Account sections or collapse the rail down to quick icons.',
  },
];

export interface FeatureTourStep {
  id: 'chat' | 'best-response' | 'tools' | 'themes' | 'guest-mode' | 'sign-in';
  title: string;
  caption: string;
}

export const FEATURE_TOUR_STEPS: FeatureTourStep[] = [
  {
    id: 'chat',
    title: 'Chat',
    caption: 'Start with a simple question, photo, or everyday task and refine replies smoothly.',
  },
  {
    id: 'best-response',
    title: 'Best Response',
    caption: 'Compare multiple AI models side by side and synthesize one clear winning answer.',
  },
  {
    id: 'tools',
    title: 'Tools',
    caption: 'Pick a focused assistant for writing, research, summaries, translation, or studying.',
  },
  {
    id: 'themes',
    title: 'Themes',
    caption: 'Switch between Midnight, Aurora, Sunrise, and Light appearances in one tap.',
  },
  {
    id: 'guest-mode',
    title: 'Guest mode',
    caption: 'Explore immediately with 5 free daily guest messages before creating an account.',
  },
  {
    id: 'sign-in',
    title: 'Sign-in',
    caption: 'Unlock saved history, Best Response comparisons, Canvas drafts, and Study Decks.',
  },
];

export function resolveTourInitialState(reduceMotion: boolean): {
  activeStepIndex: number;
  isPlaying: boolean;
} {
  return {
    activeStepIndex: 0,
    isPlaying: !reduceMotion,
  };
}

export function stepGuideScreenshotIndex(
  currentIndex: number,
  delta: number,
  total: number = GUIDE_SCREENSHOT_SLOTS.length
): number {
  if (total <= 0) return 0;
  return (((currentIndex + delta) % total) + total) % total;
}

export function getAvailableGuideSlots(
  slots: GuideScreenshotSlot[],
  missingSlugs: Record<string, boolean>
): GuideScreenshotSlot[] {
  return slots.filter((slot) => !missingSlugs[slot.slug]);
}
