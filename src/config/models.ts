import type { AIModel, ThemeId, ToolDefinition } from '../shared/chatTypes.ts';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: [string, string, string];
  gradient: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    subtitle: 'Deep midnight navy, electric violet & luminous cyan',
    isDark: true,
    swatches: ['#070B19', '#9333EA', '#22D3EE'],
    gradient: 'linear-gradient(135deg, #070B19 0%, #1E1348 52%, #083344 100%)',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    subtitle: 'Northern lights teal, deep fjord slate & emerald shimmer',
    isDark: true,
    swatches: ['#041118', '#0F766E', '#2DD4BF'],
    gradient: 'linear-gradient(135deg, #041118 0%, #0D3B46 52%, #1E1B4B 100%)',
  },
  {
    id: 'sunrise',
    name: 'Sunrise',
    subtitle: 'Warm dawn ivory, burnt coral & sunlit rose amber',
    isDark: false,
    swatches: ['#FFF8F3', '#C2410C', '#BE185D'],
    gradient: 'linear-gradient(135deg, #FFFBF7 0%, #FFEDD5 52%, #FCE7F3 100%)',
  },
  {
    id: 'light',
    name: 'Light',
    subtitle: 'Crisp porcelain white, sapphire blue & sky mist',
    isDark: false,
    swatches: ['#F8FAFC', '#2563EB', '#0369A1'],
    gradient: 'linear-gradient(135deg, #FFFFFF 0%, #EFF6FF 52%, #E0F2FE 100%)',
  },
];

export function normalizeThemeId(raw?: string | null): ThemeId {
  switch (raw) {
    case 'midnight':
    case 'midnight-aurora':
    case 'cyberpunk':
    case 'obsidian':
      return 'midnight';
    case 'aurora':
    case 'emerald-galaxy':
    case 'ocean-emerald':
      return 'aurora';
    case 'sunrise':
    case 'sunset':
      return 'sunrise';
    case 'light':
    case 'crystal':
    case 'pure-light':
    case 'arctic':
    case 'lavender-dream':
    case 'lavender-light':
      return 'light';
    default:
      return 'midnight';
  }
}

export const CURATED_GEMINI_MODELS: AIModel[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    description:
      'Primary balanced multimodal model for everyday chat, code generation, document synthesis, and image understanding.',
    capabilities: ['chat', 'vision', 'document', 'coding', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    contextWindow: 1000000,
    pricingLabel: 'Free tier (free of charge within rate limits)',
    pricingTier: 'verified-free',
    isFreeVerified: true,
    isDefault: true,
    requiresPaidTier: false,
    availability: 'ready',
    verificationStatus: 'verified',
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash Lite',
    provider: 'gemini',
    description:
      'Low-latency lightweight model suited for rapid drafting, quick translations, and concise summaries.',
    capabilities: ['chat', 'vision', 'document', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    contextWindow: 1000000,
    pricingLabel: 'Free tier (free of charge within rate limits)',
    pricingTier: 'verified-free',
    isFreeVerified: true,
    isDefault: false,
    requiresPaidTier: false,
    availability: 'ready',
    verificationStatus: 'verified',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'gemini',
    description:
      'High-capability reasoning and agentic coding model for complex software architecture and multi-step analysis.',
    capabilities: ['chat', 'vision', 'document', 'coding', 'reasoning', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    contextWindow: 1000000,
    pricingLabel: 'Paid Gemini API billing tier',
    pricingTier: 'paid',
    isFreeVerified: false,
    isDefault: false,
    requiresPaidTier: true,
    availability: 'paid-tier',
    verificationStatus: 'paid-tier-required',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    provider: 'gemini',
    description:
      'Deep research and complex synthesis model tailored for nuanced writing and thorough technical critiques.',
    capabilities: ['chat', 'vision', 'document', 'coding', 'reasoning', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    contextWindow: 1000000,
    pricingLabel: 'Paid Gemini API billing tier',
    pricingTier: 'paid',
    isFreeVerified: false,
    isDefault: false,
    requiresPaidTier: true,
    availability: 'paid-tier',
    verificationStatus: 'paid-tier-required',
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon',
    provider: 'gemini',
    description:
      'Flagship frontier reasoning model for rigorous mathematical, scientific, and systems-level problem solving.',
    capabilities: ['chat', 'vision', 'document', 'coding', 'reasoning', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    contextWindow: 1000000,
    pricingLabel: 'Paid Gemini API billing tier',
    pricingTier: 'paid',
    isFreeVerified: false,
    isDefault: false,
    requiresPaidTier: true,
    availability: 'paid-tier',
    verificationStatus: 'paid-tier-required',
  },
];

export const FALLBACK_OPENROUTER_MODELS: AIModel[] = [
  {
    id: 'openrouter/free',
    name: 'OpenRouter Free Models Router',
    provider: 'openrouter',
    description:
      'Automatically routes each prompt to an available verified $0 free model on OpenRouter and reports the exact resolved model.',
    capabilities: ['chat', 'coding', 'streaming'],
    supportsStreaming: true,
    supportsVision: false,
    supportsDocuments: true,
    pricingLabel: '$0.00 — Verified Free Models Router (auto-routes to free models)',
    pricingTier: 'router',
    isFreeVerified: true,
    isRouter: true,
    availability: 'needs-key',
    verificationStatus: 'unverified',
  },
  {
    id: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash (via OpenRouter)',
    provider: 'openrouter',
    description:
      'Routed through OpenRouter when connected. Live pricing and availability refresh directly from OpenRouter.',
    capabilities: ['chat', 'vision', 'coding', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    pricingLabel: 'Pricing Unknown — verify on OpenRouter before use',
    pricingTier: 'unknown',
    isFreeVerified: false,
    availability: 'needs-key',
    verificationStatus: 'unverified',
  },
  {
    id: 'openai/gpt-4o-mini',
    name: 'GPT-4o Mini (via OpenRouter)',
    provider: 'openrouter',
    description:
      'Compact OpenAI model accessible via your OpenRouter API key for comparative chat and coding tasks.',
    capabilities: ['chat', 'vision', 'coding', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    pricingLabel: 'Pricing Unknown — verify on OpenRouter before use',
    pricingTier: 'unknown',
    isFreeVerified: false,
    availability: 'needs-key',
    verificationStatus: 'unverified',
  },
  {
    id: 'anthropic/claude-3.5-sonnet',
    name: 'Claude 3.5 Sonnet (via OpenRouter)',
    provider: 'openrouter',
    description:
      'Anthropic reasoning and coding model accessible through OpenRouter with a connected API key.',
    capabilities: ['chat', 'vision', 'coding', 'reasoning', 'streaming'],
    supportsStreaming: true,
    supportsVision: true,
    supportsDocuments: true,
    pricingLabel: 'Pricing Unknown — verify on OpenRouter before use',
    pricingTier: 'unknown',
    isFreeVerified: false,
    availability: 'needs-key',
    verificationStatus: 'unverified',
  },
];

export const AI_TOOLS: ToolDefinition[] = [
  {
    id: 'writing',
    name: 'AI Writing Studio',
    shortName: 'Writing',
    description: 'Draft articles, executive emails, reports, stories, or rewrite and proofread existing prose.',
    category: 'create',
    placeholder: 'Describe what you want to write or paste text to rewrite and polish...',
    supportsAttachment: 'document',
    options: [
      {
        key: 'format',
        label: 'Format',
        type: 'select',
        options: ['Article / Essay', 'Professional Email', 'Technical Report', 'Rewrite & Proofread', 'Creative Story'],
        defaultValue: 'Article / Essay',
      },
      {
        key: 'tone',
        label: 'Tone',
        type: 'select',
        options: ['Clear & Professional', 'Concise Executive', 'Warm & Conversational', 'Academic & Analytical'],
        defaultValue: 'Clear & Professional',
      },
    ],
    presets: [
      { label: 'Community Event Note', prompt: 'Draft a warm invitation announcing a neighborhood weekend community market.' },
      { label: 'Polish Draft', prompt: 'Rewrite and tighten the following text for clarity, grammar, and impact without changing the core facts:' },
    ],
  },
  {
    id: 'coding',
    name: 'AI Coding Workbench',
    shortName: 'Coding',
    description: 'Break down complex ideas or technical topics step by step in clear, everyday words.',
    category: 'create',
    placeholder: 'Explain a concept step by step.',
    supportsAttachment: 'document',
    options: [
      {
        key: 'task',
        label: 'Mode',
        type: 'select',
        options: ['Step-by-Step Guide', 'Beginner Overview', 'Compare Approaches', 'Plain Summary'],
        defaultValue: 'Step-by-Step Guide',
      },
      {
        key: 'style',
        label: 'Style',
        type: 'select',
        options: ['Everyday Language', 'With Examples', 'Short Checklist', 'Detailed Walkthrough'],
        defaultValue: 'Everyday Language',
      },
    ],
    presets: [
      { label: 'Step-by-Step Example', prompt: 'Explain a concept step by step.' },
      { label: 'Everyday Analogy', prompt: 'Explain how home Wi-Fi and cloud backups work using simple everyday analogies.' },
    ],
  },
  {
    id: 'summarizer',
    name: 'AI Summarizer',
    shortName: 'Summarizer',
    description: 'Condense long articles, transcripts, or uploaded documents into crisp takeaways and action items.',
    category: 'analyze',
    placeholder: 'Paste long text or attach a TXT or Markdown file to summarize...',
    supportsAttachment: 'document',
    options: [
      {
        key: 'style',
        label: 'Output Style',
        type: 'select',
        options: ['Executive Brief + Bullets', 'Key Takeaways Only', 'Detailed Section Breakdown', 'Action Items & Risks'],
        defaultValue: 'Executive Brief + Bullets',
      },
    ],
    presets: [
      { label: 'Meeting Notes Digest', prompt: 'Summarize these notes into decisions made, open questions, and next action items:' },
    ],
  },
  {
    id: 'translator',
    name: 'AI Translator',
    shortName: 'Translator',
    description: 'Translate text across languages while preserving tone, clarity, and formatting.',
    category: 'create',
    placeholder: 'Enter text or attach a document to translate...',
    supportsAttachment: 'document',
    options: [
      {
        key: 'targetLanguage',
        label: 'Target Language',
        type: 'select',
        options: ['Spanish', 'French', 'German', 'Japanese', 'Hindi', 'Mandarin Chinese', 'Arabic', 'Portuguese', 'Korean', 'English'],
        defaultValue: 'Spanish',
      },
      {
        key: 'register',
        label: 'Register',
        type: 'select',
        options: ['Natural & Idiomatic', 'Formal Business', 'Simple & Clear'],
        defaultValue: 'Natural & Idiomatic',
      },
    ],
    presets: [
      { label: 'Travel Phrases', prompt: 'Translate these helpful travel and greeting phrases naturally while keeping them polite:' },
    ],
  },
  {
    id: 'brainstorming',
    name: 'AI Brainstorming',
    shortName: 'Brainstorm',
    description: 'Generate diverse trip ideas, naming options, thoughtful gifts, and practical plans.',
    category: 'explore',
    placeholder: 'Share a goal, occasion, or question to explore creative and practical ideas...',
    supportsAttachment: 'any',
    options: [
      {
        key: 'angle',
        label: 'Approach',
        type: 'select',
        options: ['Diverse Ideas + Pros & Cons', 'Step-by-Step Breakdown', 'Names & Themes', 'Quick Weekend Plans'],
        defaultValue: 'Diverse Ideas + Pros & Cons',
      },
    ],
    presets: [
      { label: 'Thoughtful Gift Ideas', prompt: 'Brainstorm gift ideas for a friend who enjoys cooking, gardening, and weekend travel.' },
    ],
  },
  {
    id: 'research',
    name: 'AI Research Brief',
    shortName: 'Research',
    description: 'Structure clear topic explanations, compare everyday choices, and map open questions.',
    category: 'explore',
    placeholder: 'Ask a research question or topic you want structured clearly...',
    supportsAttachment: 'document',
    options: [
      {
        key: 'depth',
        label: 'Structure',
        type: 'select',
        options: ['Structured Synthesis', 'Comparative Matrix', 'Topic Map', 'Beginner-to-Expert Guide'],
        defaultValue: 'Structured Synthesis',
      },
    ],
    presets: [
      { label: 'Everyday Comparison', prompt: 'Compare train travel vs. scenic driving for a two-day autumn getaway across cost, comfort, and timing.' },
    ],
  },
  {
    id: 'document-analysis',
    name: 'Document Analysis',
    shortName: 'Documents',
    description: 'Upload TXT or Markdown files (up to 10 MB) to extract insights, audit clauses, or ask targeted questions. (PDF support coming soon)',
    category: 'analyze',
    placeholder: 'Ask a specific question about the attached document (or request a full breakdown)...',
    requiresAttachment: 'document',
    supportsAttachment: 'document',
    options: [
      {
        key: 'focus',
        label: 'Analysis Focus',
        type: 'select',
        options: ['Full Q&A & Key Findings', 'Risks, Gaps & Anomalies', 'Structured Data Extraction', 'Executive Summary'],
        defaultValue: 'Full Q&A & Key Findings',
      },
    ],
    presets: [
      { label: 'Extract Key Findings', prompt: 'Extract the main findings, concrete numbers/dates, and any unresolved questions from the attached document.' },
    ],
  },
  {
    id: 'image-understanding',
    name: 'Image Understanding',
    shortName: 'Vision',
    description: 'Upload PNG, JPG, JPEG, or WebP images (up to 8 MB) for visual inspection, OCR, UI review, or diagram explanation.',
    category: 'analyze',
    placeholder: 'Ask what you want analyzed in the attached image (OCR, UI critique, diagram explanation)...',
    requiresAttachment: 'image',
    supportsAttachment: 'image',
    options: [
      {
        key: 'inspection',
        label: 'Inspection Mode',
        type: 'select',
        options: ['General Visual Analysis', 'Extract Visible Text (OCR)', 'Explain Diagram / Chart', 'UI / Design Review'],
        defaultValue: 'General Visual Analysis',
      },
    ],
    presets: [
      { label: 'Read & Explain Image', prompt: 'Describe everything clearly visible in this image, transcribe any readable text accurately, and highlight key details.' },
    ],
  },
];
