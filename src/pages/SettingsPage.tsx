import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  CloudUpload,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  Palette,
  PanelLeft,
  Plus,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  InlineBanner,
  PageContainer,
  PageHeader,
  SectionCard,
  SegmentedTabs,
  type SegmentedTabItem,
} from '../components/common/WorkspaceUI.tsx';
import { THEMES } from '../config/models.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import type { MemoryCategory, ProviderId } from '../shared/chatTypes.ts';
import { GUEST_LOCKED_LABEL } from '../utils/guestMode.ts';
import { sanitizeSlug } from '../utils/workspaceExpansionLogic.ts';

type SettingsTab =
  | 'appearance'
  | 'chat'
  | 'sidebar'
  | 'data'
  | 'about'
  | 'providers'
  | 'personas'
  | 'memory';

const PERSONA_COLORS = ['#22d3ee', '#3b82f6', '#a855f7', '#10b981', '#f59e0b', '#ec4899'];

function SettingsSwitchRow({
  id,
  testId,
  label,
  description,
  checked,
  onToggle,
}: {
  id: string;
  testId: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-3.5 sm:p-4 flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-[var(--ng-text)] cursor-pointer"
        >
          {label}
        </label>
        <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        data-testid={testId}
        onClick={() => onToggle(!checked)}
        className="min-w-[52px] min-h-[44px] flex items-center justify-center shrink-0 cursor-pointer rounded-xl"
      >
        <span
          className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
            checked
              ? 'bg-[var(--ng-accent)] justify-end'
              : 'bg-[var(--ng-surface-2)] border border-[var(--ng-border-strong)] justify-start'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
        </span>
      </button>
    </div>
  );
}

export function SettingsPage() {
  const {
    theme,
    previewTheme,
    isPreviewing,
    startPreviewTheme,
    cancelPreviewTheme,
    applyTheme,
  } = useTheme();
  const {
    user,
    isGuest,
    openSignInModal,
  } = useAuth();
  const {
    models,
    providers,
    selectedProvider,
    selectedModelId,
    selectModel,
    connectProviderKey,
    disconnectProviderKey,
    sidebarCollapsed,
    setSidebarCollapsed,
    displayPrefs,
    reduceMotionActive,
    updateDisplayPrefs,
    clearLocalPreferences,
    deleteDeviceChats,
    clearAllConversations,
    exportAllConversations,
    importConversationsFromFile,
    customInstructions,
    updateCustomInstructions,
    personalization,
    updatePersonalization,
    memories,
    addMemory,
    updateMemory,
    deleteMemory,
    clearMemories,
    personas,
    activePersonaId,
    setActivePersonaId,
    createPersona,
    deletePersona,
    restoreStarterPersonas,
    promptSnippets,
    createPromptSnippet,
    deletePromptSnippet,
    restoreStarterSnippets,
    preferredSettingsTab,
    setPreferredSettingsTab,
    setSection,
    addToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [openrouterKeyInput, setOpenrouterKeyInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [showOrKey, setShowOrKey] = useState(false);
  const [showGemKey, setShowGemKey] = useState(false);
  const [validatingProvider, setValidatingProvider] = useState<ProviderId | null>(null);
  const [confirmClearPrefs, setConfirmClearPrefs] = useState(false);
  const [confirmDeleteChats, setConfirmDeleteChats] = useState(false);
  const [confirmClearCloudHistory, setConfirmClearCloudHistory] = useState(false);

  const [ciDraft, setCiDraft] = useState(customInstructions);
  const [newMemText, setNewMemText] = useState('');
  const [newMemCat, setNewMemCat] = useState<MemoryCategory>('preference');

  const [personaName, setPersonaName] = useState('');
  const [personaTagline, setPersonaTagline] = useState('');
  const [personaInstructions, setPersonaInstructions] = useState('');
  const [personaColor, setPersonaColor] = useState(PERSONA_COLORS[0]);

  const [snippetSlug, setSnippetSlug] = useState('');
  const [snippetTitle, setSnippetTitle] = useState('');
  const [snippetCategory, setSnippetCategory] = useState('Everyday');
  const [snippetContent, setSnippetContent] = useState('');

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const cancelPreviewRef = useRef(cancelPreviewTheme);
  cancelPreviewRef.current = cancelPreviewTheme;

  useEffect(() => {
    if (!preferredSettingsTab) return;
    const mapped =
      preferredSettingsTab === 'preferences'
        ? 'chat'
        : preferredSettingsTab === 'account'
          ? 'about'
          : preferredSettingsTab;
    const validTabs: SettingsTab[] = [
      'appearance',
      'chat',
      'sidebar',
      'data',
      'about',
      'providers',
      'personas',
      'memory',
    ];
    if (validTabs.includes(mapped as SettingsTab)) {
      setActiveTab(mapped as SettingsTab);
    }
    setPreferredSettingsTab(null);
  }, [preferredSettingsTab, setPreferredSettingsTab]);

  // Revert any unapplied live preview cleanly when leaving Settings
  useEffect(() => {
    return () => {
      cancelPreviewRef.current();
    };
  }, []);

  const openrouterStatus = providers.find((p) => p.id === 'openrouter');
  const geminiStatus = providers.find((p) => p.id === 'gemini');

  const previewMeta = THEMES.find((t) => t.id === (previewTheme ?? theme));

  const tabs: SegmentedTabItem<SettingsTab>[] = [
    { id: 'appearance', label: 'Appearance', icon: <Palette className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    { id: 'sidebar', label: 'Sidebar', icon: <PanelLeft className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    { id: 'data', label: 'Data on this device', icon: <Database className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    { id: 'about', label: 'About', icon: <Info className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    { id: 'providers', label: 'Providers', icon: <KeyRound className="w-3.5 h-3.5 text-[var(--ng-cyan)]" /> },
    {
      id: 'personas',
      label: 'Personas & Prompts',
      icon: <Sparkles className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />,
      badge: personas.length + promptSnippets.length,
    },
    { id: 'memory', label: 'Memory', icon: <Brain className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />, badge: memories.length },
  ];

  const handleConnectKey = async (
    e: React.FormEvent,
    provider: ProviderId,
    rawKey: string,
    resetInput: () => void
  ) => {
    e.preventDefault();
    if (!rawKey.trim() || validatingProvider) return;
    setValidatingProvider(provider);
    try {
      const res = await connectProviderKey(provider, rawKey.trim());
      if (res.valid) {
        resetInput();
      }
    } finally {
      setValidatingProvider(null);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemText.trim()) return;
    const ok = await addMemory(newMemText.trim(), newMemCat, 'manual');
    if (ok) {
      setNewMemText('');
      addToast('success', 'Memory added.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await importConversationsFromFile(file);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to import conversations.');
    }
  };

  const handleCreatePersona = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personaName.trim() || !personaInstructions.trim()) return;
    await createPersona({
      name: personaName.trim(),
      tagline: personaTagline.trim(),
      instructions: personaInstructions.trim(),
      accentColor: personaColor,
    });
    setPersonaName('');
    setPersonaTagline('');
    setPersonaInstructions('');
  };

  const handleCreateSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = sanitizeSlug(snippetSlug || snippetTitle);
    if (!slug || !snippetTitle.trim() || !snippetContent.trim()) return;
    await createPromptSnippet({
      slug,
      title: snippetTitle.trim(),
      category: snippetCategory.trim() || 'Everyday',
      content: snippetContent,
    });
    setSnippetSlug('');
    setSnippetTitle('');
    setSnippetContent('');
  };

  const renderThemeCard = (t: (typeof THEMES)[number]) => {
    const isApplied = theme === t.id;
    const isPreviewSelected = isPreviewing && previewTheme === t.id;
    const highlighted = isPreviewSelected || (!isPreviewing && isApplied);

    return (
      <button
        key={t.id}
        type="button"
        data-testid={`theme-card-${t.id}`}
        onClick={() => startPreviewTheme(t.id)}
        className={`text-left p-3.5 min-h-[72px] rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
          highlighted
            ? 'border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)] ring-1 ring-[var(--ng-accent)]/35'
            : 'border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="w-11 h-11 rounded-xl border border-white/20 shrink-0 shadow-inner"
            style={{ background: t.gradient }}
          />
          <div className="min-w-0 space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display font-semibold text-sm text-[var(--ng-text)] truncate">
                {t.name}
              </span>
              {isApplied && !isPreviewSelected && (
                <Check className="w-4 h-4 text-[var(--ng-cyan)] shrink-0" />
              )}
              {isPreviewSelected && (
                <span className="text-[11px] font-semibold text-[var(--ng-cyan)] shrink-0">
                  Previewing
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ng-text-muted)] truncate">{t.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0" aria-label={`${t.name} color swatches`}>
          {t.swatches.map((hex) => (
            <span
              key={hex}
              className="w-3.5 h-3.5 rounded-full border border-[var(--ng-border-strong)]"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </button>
    );
  };

  return (
    <PageContainer maxWidth="max-w-5xl">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.md,.markdown"
        className="hidden"
        onChange={(e) => void handleImportFile(e)}
      />

      <PageHeader
        eyebrow="Workspace Configuration"
        title="Settings"
        description="Preview gradient themes live, configure session-only provider keys, personalize instructions, manage Memory, and control data exports."
        icon={<Sliders className="w-5 h-5" />}
      />

      <div className="overflow-x-auto ng-scrollbar pb-1">
        <SegmentedTabs
          items={tabs}
          activeId={activeTab}
          onChange={setActiveTab}
          ariaLabel="Settings sections"
        />
      </div>

      {isPreviewing && previewMeta && (
        <InlineBanner
          tone="info"
          title={`Live Preview: ${previewMeta.name}`}
          message="Your theme preview is active across the workspace. Apply to save this theme or cancel to revert."
          action={
            <>
              <button
                type="button"
                onClick={cancelPreviewTheme}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-medium text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  applyTheme();
                  addToast('success', `Theme applied: ${previewMeta.name}.`);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Apply Theme
              </button>
            </>
          }
        />
      )}

      {/* 1. APPEARANCE */}
      {activeTab === 'appearance' && (
        <SectionCard className="space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                Appearance Themes
              </h2>
              <p className="text-xs text-[var(--ng-text-muted)] mt-0.5">
                Choose Midnight, Aurora, Sunrise, or Light. Your choice is saved in browser localStorage as a display preference only.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--ng-text-soft)]">
              4 Themes · Display only
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {THEMES.map(renderThemeCard)}
          </div>
        </SectionCard>
      )}

      {/* 2. PROVIDERS */}
      {activeTab === 'providers' && (
        <SectionCard className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[var(--ng-cyan)]" />
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                Connected Providers (Session-Only Keys)
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[var(--ng-text-muted)]">
              Keys are validated server-side and held strictly in volatile server session memory.
              They are never persisted to Firestore, localStorage, or URLs.
            </p>
          </div>

          <form
            onSubmit={(e) =>
              void handleConnectKey(e, 'openrouter', openrouterKeyInput, () =>
                setOpenrouterKeyInput('')
              )
            }
            className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-display font-semibold text-sm text-[var(--ng-text)]">
                  OpenRouter API Key
                </h3>
                <p className="text-xs text-[var(--ng-text-muted)]">
                  {openrouterStatus?.maskedSessionKey
                    ? `Session key connected: ${openrouterStatus.maskedSessionKey}`
                    : openrouterStatus?.serverConfigured
                      ? 'Server OpenRouter key configured.'
                      : 'Not connected. Connect a key to use openrouter/free and live OpenRouter models.'}
                </p>
              </div>
              {openrouterStatus?.sessionConnected && (
                <button
                  type="button"
                  onClick={() => void disconnectProviderKey('openrouter')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--ng-danger)]/40 text-xs font-medium text-[var(--ng-danger)] hover:bg-[var(--ng-danger-soft)] cursor-pointer whitespace-nowrap"
                >
                  Disconnect
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showOrKey ? 'text' : 'password'}
                  value={openrouterKeyInput}
                  onChange={(e) => setOpenrouterKeyInput(e.target.value)}
                  placeholder="sk-or-v1-..."
                  autoComplete="off"
                  className="w-full min-h-[42px] pl-3 pr-9 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
                <button
                  type="button"
                  onClick={() => setShowOrKey((s) => !s)}
                  aria-label="Toggle OpenRouter key visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ng-text-soft)] hover:text-[var(--ng-text)] cursor-pointer"
                >
                  {showOrKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={!openrouterKeyInput.trim() || validatingProvider !== null}
                className="min-h-[42px] px-4 py-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                {validatingProvider === 'openrouter' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Validate &amp; Connect</span>
              </button>
            </div>
          </form>

          <form
            onSubmit={(e) =>
              void handleConnectKey(e, 'gemini', geminiKeyInput, () => setGeminiKeyInput(''))
            }
            className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-display font-semibold text-sm text-[var(--ng-text)]">
                  Google Gemini API Key (Optional Session Override)
                </h3>
                <p className="text-xs text-[var(--ng-text-muted)]">
                  {geminiStatus?.maskedSessionKey
                    ? `Session key connected: ${geminiStatus.maskedSessionKey}`
                    : geminiStatus?.serverConfigured
                      ? 'Platform-managed Gemini key is active.'
                      : 'Connect your Gemini API key for this session.'}
                </p>
              </div>
              {geminiStatus?.sessionConnected && (
                <button
                  type="button"
                  onClick={() => void disconnectProviderKey('gemini')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--ng-danger)]/40 text-xs font-medium text-[var(--ng-danger)] hover:bg-[var(--ng-danger-soft)] cursor-pointer whitespace-nowrap"
                >
                  Disconnect Session Key
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showGemKey ? 'text' : 'password'}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="AIza..."
                  autoComplete="off"
                  className="w-full min-h-[42px] pl-3 pr-9 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
                <button
                  type="button"
                  onClick={() => setShowGemKey((s) => !s)}
                  aria-label="Toggle Gemini key visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ng-text-soft)] hover:text-[var(--ng-text)] cursor-pointer"
                >
                  {showGemKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={!geminiKeyInput.trim() || validatingProvider !== null}
                className="min-h-[42px] px-4 py-2 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                {validatingProvider === 'gemini' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Validate &amp; Connect</span>
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* 2. CHAT */}
      {activeTab === 'chat' && (
        <div className="space-y-6">
          <SectionCard className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                Chat Display &amp; Motion
              </h2>
              <p className="text-xs text-[var(--ng-text-muted)]">
                Saved in browser storage on this device as display preferences only.
              </p>
            </div>

            <div className="space-y-3">
              <SettingsSwitchRow
                id="toggle-show-message-actions"
                testId="toggle-show-message-actions"
                label="Show message actions by default"
                description="Keep copy, read aloud, and feedback buttons visible below every message without hovering."
                checked={displayPrefs.showMessageActionsByDefault}
                onToggle={(next) => updateDisplayPrefs({ showMessageActionsByDefault: next })}
              />

              <SettingsSwitchRow
                id="toggle-reduce-motion"
                testId="toggle-reduce-motion"
                label="Reduce motion"
                description={`Override your system setting to pause decorative movement and feature tour autoplay.${
                  reduceMotionActive ? ' Currently active.' : ''
                }`}
                checked={displayPrefs.reduceMotionOverride}
                onToggle={(next) => updateDisplayPrefs({ reduceMotionOverride: next })}
              />
            </div>
          </SectionCard>

          <SectionCard className="space-y-4">
            <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
              Default AI Preferences
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Default Provider
                </span>
                <select
                  value={selectedProvider}
                  onChange={(e) => {
                    const nextProv = e.target.value as ProviderId;
                    const firstModel = models.find((m) => m.provider === nextProv);
                    selectModel(
                      nextProv,
                      firstModel?.id ||
                        (nextProv === 'gemini' ? 'gemini-4-hydrogen' : 'openrouter/free'),
                      true
                    );
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openrouter">OpenRouter</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Default Model
                </span>
                <select
                  value={selectedModelId}
                  onChange={(e) => selectModel(selectedProvider, e.target.value, true)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                >
                  {models
                    .filter((m) => m.provider === selectedProvider)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </SectionCard>

          <SectionCard className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Sliders className="w-5 h-5 text-[var(--ng-cyan)]" />
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                Custom Instructions
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Preferred Response Language
                </span>
                <input
                  type="text"
                  value={ciDraft.preferredLanguage}
                  onChange={(e) => setCiDraft((d) => ({ ...d, preferredLanguage: e.target.value }))}
                  placeholder="e.g., English, Hindi, Spanish"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Default Detail Level
                </span>
                <select
                  value={ciDraft.detailLevel}
                  onChange={(e) =>
                    setCiDraft((d) => ({
                      ...d,
                      detailLevel: e.target.value as 'concise' | 'balanced' | 'detailed',
                    }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                >
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Tone &amp; Style
                </span>
                <input
                  type="text"
                  value={ciDraft.responseStyle}
                  onChange={(e) => setCiDraft((d) => ({ ...d, responseStyle: e.target.value }))}
                  placeholder="e.g., Warm, clear, easy-to-scan headings"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Writing &amp; Format Preferences
                </span>
                <input
                  type="text"
                  value={ciDraft.codingPreferences}
                  onChange={(e) => setCiDraft((d) => ({ ...d, codingPreferences: e.target.value }))}
                  placeholder="e.g., Short bullet points, plain everyday words, clear examples"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                Additional Background Context
              </span>
              <textarea
                rows={3}
                value={ciDraft.additionalContext}
                onChange={(e) => setCiDraft((d) => ({ ...d, additionalContext: e.target.value }))}
                placeholder="Optional interests, goals, or formatting preferences..."
                className="w-full rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-3 text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
              />
            </label>

            <button
              type="button"
              onClick={() => void updateCustomInstructions(ciDraft)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Save Custom Instructions
            </button>
          </SectionCard>
        </div>
      )}

      {/* 3. SIDEBAR */}
      {activeTab === 'sidebar' && (
        <SectionCard className="space-y-4">
          <div className="space-y-0.5">
            <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
              Sidebar
            </h2>
            <p className="text-xs text-[var(--ng-text-muted)]">
              Control how the desktop navigation bar opens on this device. Saved as a display preference only.
            </p>
          </div>

          <SettingsSwitchRow
            id="toggle-start-sidebar-collapsed"
            testId="toggle-start-sidebar-collapsed"
            label="Start with sidebar collapsed"
            description="Open NEXTGEN AI in the compact 64px icon rail view on desktop by default."
            checked={displayPrefs.startSidebarCollapsed}
            onToggle={(next) => updateDisplayPrefs({ startSidebarCollapsed: next })}
          />

          <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--ng-text)]">Current sidebar state</p>
              <p className="text-xs text-[var(--ng-text-muted)]">
                {sidebarCollapsed ? 'Collapsed (64px icon rail)' : 'Expanded (260px navigation bar)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
            >
              {sidebarCollapsed ? 'Expand now' : 'Collapse now'}
            </button>
          </div>
        </SectionCard>
      )}

      {/* 3B. PERSONAS & SLASH PROMPTS */}
      {activeTab === 'personas' && (
        <div className="space-y-6">
          {/* Custom AI Personas */}
          <SectionCard className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[var(--ng-cyan)]" />
                <div>
                  <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                    Custom AI Personas ({personas.length})
                  </h2>
                  <p className="text-xs text-[var(--ng-text-muted)]">
                    Reusable domain experts injected into system instructions and shown in your chat breadcrumb.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void restoreStarterPersonas()}
                className="px-3 py-1.5 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-xs font-medium text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
              >
                Restore Starter Personas
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreatePersona(e)}
              className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                    Persona Name
                  </span>
                  <input
                    type="text"
                    value={personaName}
                    onChange={(e) => setPersonaName(e.target.value)}
                    placeholder="e.g., Travel & Event Planner"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                    Short Tagline
                  </span>
                  <input
                    type="text"
                    value={personaTagline}
                    onChange={(e) => setPersonaTagline(e.target.value)}
                    placeholder="e.g., Organized itineraries, checklists, and clear budgets"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  System Instructions
                </span>
                <textarea
                  rows={2}
                  value={personaInstructions}
                  onChange={(e) => setPersonaInstructions(e.target.value)}
                  placeholder="Describe how this persona should think, structure answers, and verify edge cases..."
                  className="w-full rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] p-3 text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
              </label>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--ng-text-muted)]">Accent:</span>
                  {PERSONA_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setPersonaColor(hex)}
                      aria-label={`Select accent color ${hex}`}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        personaColor === hex ? 'ring-2 ring-[var(--ng-text)] scale-110' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={!personaName.trim() || !personaInstructions.trim()}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Persona</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {personas.map((p) => {
                const isSelected = activePersonaId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                      isSelected
                        ? 'border-[var(--ng-border-strong)] bg-[var(--ng-accent-soft)]'
                        : 'border-[var(--ng-border)] bg-[var(--ng-bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.accentColor || '#22d3ee' }}
                        />
                        <p className="font-display font-semibold text-sm text-[var(--ng-text)] truncate">
                          {p.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActivePersonaId(isSelected ? null : p.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-[var(--ng-cyan)] text-[#04101d]'
                              : 'border border-[var(--ng-border)] bg-[var(--ng-surface)] text-[var(--ng-text)] hover:bg-[var(--ng-surface-2)]'
                          }`}
                        >
                          {isSelected ? 'Active' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePersona(p.id)}
                          aria-label={`Delete persona ${p.name}`}
                          className="p-1.5 rounded-lg text-[var(--ng-text-soft)] hover:text-[var(--ng-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {p.tagline && (
                      <p className="text-xs text-[var(--ng-cyan)]">{p.tagline}</p>
                    )}
                    <p className="text-xs text-[var(--ng-text-muted)] line-clamp-2">
                      {p.instructions}
                    </p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* Reusable /Slash Prompt Snippets */}
          <SectionCard className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Terminal className="w-5 h-5 text-[var(--ng-cyan)]" />
                <div>
                  <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                    /Slash Prompt Library ({promptSnippets.length})
                  </h2>
                  <p className="text-xs text-[var(--ng-text-muted)]">
                    Type <code className="font-mono text-[var(--ng-cyan)]">/</code> at the start of any chat message to trigger reusable templates. Supports{' '}
                    <code className="font-mono text-[var(--ng-cyan)]">{'{{selection}}'}</code>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void restoreStarterSnippets()}
                className="px-3 py-1.5 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] hover:bg-[var(--ng-surface-2)] text-xs font-medium text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
              >
                Restore Starter Prompts
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateSnippet(e)}
              className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                    /Command Slug
                  </span>
                  <input
                    type="text"
                    value={snippetSlug}
                    onChange={(e) => setSnippetSlug(e.target.value)}
                    placeholder="e.g., summary"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm font-mono text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                    Title
                  </span>
                  <input
                    type="text"
                    value={snippetTitle}
                    onChange={(e) => setSnippetTitle(e.target.value)}
                    placeholder="e.g., Clear Everyday Summary"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                    Category
                  </span>
                  <input
                    type="text"
                    value={snippetCategory}
                    onChange={(e) => setSnippetCategory(e.target.value)}
                    placeholder="Everyday"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--ng-text-muted)]">
                  Template Body
                </span>
                <textarea
                  rows={2}
                  value={snippetContent}
                  onChange={(e) => setSnippetContent(e.target.value)}
                  placeholder="Summarize the main points of this text in three short bullets: {{selection}}"
                  className="w-full rounded-xl border border-[var(--ng-border)] bg-[var(--ng-surface)] p-3 text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
                />
              </label>

              <button
                type="submit"
                disabled={!snippetTitle.trim() || !snippetContent.trim()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add /Slash Prompt</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--ng-border)]">
              {promptSnippets.map((snip) => (
                <div
                  key={snip.id}
                  className="py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="text-xs font-mono font-semibold text-[var(--ng-cyan)]">
                        /{snip.slug}
                      </code>
                      <span className="text-xs font-semibold text-[var(--ng-text)]">
                        {snip.title}
                      </span>
                      <span className="text-[11px] text-[var(--ng-text-soft)] font-mono tabular-nums">
                        {snip.category} · Used {snip.usageCount}x
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ng-text-muted)] line-clamp-2">
                      {snip.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deletePromptSnippet(snip.id)}
                    aria-label={`Delete snippet /${snip.slug}`}
                    className="p-1.5 rounded-lg text-[var(--ng-text-soft)] hover:text-[var(--ng-danger)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* 4. MEMORY */}
      {activeTab === 'memory' && isGuest && (
        <SectionCard className="py-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-[var(--ng-accent-soft)] border border-[var(--ng-border-strong)] flex items-center justify-center text-[var(--ng-cyan)] mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
              Memory — {GUEST_LOCKED_LABEL}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ng-text-muted)]">
              Sign in to save personal preferences, workflows, and instructions across sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={openSignInModal}
            className="min-h-[44px] px-5 py-2 inline-flex items-center gap-2 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in</span>
          </button>
        </SectionCard>
      )}

      {activeTab === 'memory' && !isGuest && (
        <SectionCard className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <Brain className="w-5 h-5 text-[var(--ng-cyan)]" />
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                NEXTGEN Memory ({memories.length})
              </h2>
            </div>

            <div className="flex items-center gap-4 flex-wrap text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ng-text)]">
                <input
                  type="checkbox"
                  checked={personalization.memoryEnabled}
                  onChange={(e) =>
                    void updatePersonalization({
                      ...personalization,
                      memoryEnabled: e.target.checked,
                    })
                  }
                />
                <span>Use Memory in Chat</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ng-text)]">
                <input
                  type="checkbox"
                  checked={personalization.autoSuggestMemory}
                  onChange={(e) =>
                    void updatePersonalization({
                      ...personalization,
                      autoSuggestMemory: e.target.checked,
                    })
                  }
                />
                <span>Suggest New Memories</span>
              </label>
            </div>
          </div>

          <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">
            Save durable preferences, workflows, or project notes. API keys, passwords, OTPs, and
            card numbers are automatically blocked. Manage memory in chat with{' '}
            <code className="font-mono text-[var(--ng-cyan)]">Remember this: ...</code>,{' '}
            <code className="font-mono text-[var(--ng-cyan)]">What do you remember about me?</code>,
            or <code className="font-mono text-[var(--ng-cyan)]">Forget ...</code>.
          </p>

          <form onSubmit={(e) => void handleAddMemory(e)} className="flex flex-col sm:flex-row gap-2">
            <select
              value={newMemCat}
              onChange={(e) => setNewMemCat(e.target.value as MemoryCategory)}
              aria-label="Memory category"
              className="h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-xs text-[var(--ng-text)]"
            >
              <option value="preference">Preference</option>
              <option value="project">Project</option>
              <option value="workflow">Workflow</option>
              <option value="context">Context</option>
              <option value="note">Note</option>
            </select>
            <input
              type="text"
              value={newMemText}
              onChange={(e) => setNewMemText(e.target.value)}
              placeholder="e.g., Prefer short, plain-language answers with clear steps"
              className="flex-1 h-10 px-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] text-sm text-[var(--ng-text)] focus:outline-none focus:border-[var(--ng-border-strong)]"
            />
            <button
              type="submit"
              disabled={!newMemText.trim()}
              className="h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          {memories.length > 0 && (
            <div className="space-y-2">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase text-[var(--ng-cyan)] shrink-0">
                      {m.category}
                    </span>
                    <span className="text-[var(--ng-text-soft)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs sm:text-sm text-[var(--ng-text)] truncate">
                      {m.content}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateMemory(m.id, { active: !m.active })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                        m.active
                          ? 'bg-[var(--ng-success-soft)] text-[var(--ng-success)]'
                          : 'bg-[var(--ng-surface-2)] text-[var(--ng-text-soft)]'
                      }`}
                    >
                      {m.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteMemory(m.id)}
                      aria-label={`Delete memory ${m.content}`}
                      className="p-1.5 rounded-lg text-[var(--ng-text-soft)] hover:text-[var(--ng-danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => void clearMemories()}
                className="text-xs text-[var(--ng-danger)] hover:underline cursor-pointer"
              >
                Clear All Memories
              </button>
            </div>
          )}
        </SectionCard>
      )}

      {/* 4. DATA ON THIS DEVICE */}
      {activeTab === 'data' && (
        <SectionCard className="space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[var(--ng-cyan)] shrink-0" />
            <div>
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                Data on this device
              </h2>
              <p className="text-xs text-[var(--ng-text-muted)]">
                Manage display settings separately from your saved conversations.
              </p>
            </div>
          </div>

          {/* Clear local preferences ONLY */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-[var(--ng-text)]">
                Clear local preferences
              </p>
              <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">
                Resets only your theme, message action display, reduce motion, and sidebar startup preference. Your saved chats are not deleted.
              </p>
            </div>
            {confirmClearPrefs ? (
              <div
                role="alertdialog"
                aria-label="Confirm clear local preferences"
                className="flex flex-wrap items-center gap-2 shrink-0"
              >
                <button
                  type="button"
                  data-testid="confirm-clear-prefs-btn"
                  onClick={() => {
                    setConfirmClearPrefs(false);
                    clearLocalPreferences();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--ng-accent)] hover:bg-[var(--ng-accent-hover)] text-[var(--ng-accent-fg)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Confirm Clear Preferences
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearPrefs(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] text-xs text-[var(--ng-text-muted)] hover:text-[var(--ng-text)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="clear-local-prefs-btn"
                onClick={() => {
                  setConfirmDeleteChats(false);
                  setConfirmClearPrefs(true);
                }}
                className="min-h-[44px] px-4 py-2 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Sliders className="w-4 h-4 text-[var(--ng-cyan)]" />
                <span>Clear local preferences</span>
              </button>
            )}
          </div>

          {/* Separate Delete all chats on this device action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--ng-danger)]/35 bg-[var(--ng-bg-elevated)] p-4">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-[var(--ng-text)]">
                Delete all chats on this device
              </p>
              <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">
                Permanently deletes local chat history stored in this browser. Display preferences are not touched.
              </p>
            </div>
            {confirmDeleteChats ? (
              <div
                role="alertdialog"
                aria-label="Confirm delete all chats on this device"
                className="flex flex-wrap items-center gap-2 shrink-0"
              >
                <button
                  type="button"
                  data-testid="confirm-delete-device-chats-btn"
                  onClick={() => {
                    setConfirmDeleteChats(false);
                    deleteDeviceChats();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--ng-danger)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Confirm Delete All Chats
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteChats(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] text-xs text-[var(--ng-text-muted)] hover:text-[var(--ng-text)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="delete-device-chats-btn"
                onClick={() => {
                  setConfirmClearPrefs(false);
                  setConfirmDeleteChats(true);
                }}
                className="min-h-[44px] px-4 py-2 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--ng-danger)]/45 text-xs font-semibold text-[var(--ng-danger)] hover:bg-[var(--ng-danger-soft)] shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete all chats on this device</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--ng-text)]">
                  Export Conversation History
                </p>
                <p className="text-xs text-[var(--ng-text-muted)] mt-0.5">
                  Download all saved conversations, timestamps, and model tags as structured JSON.
                </p>
              </div>
              <button
                type="button"
                title={isGuest ? GUEST_LOCKED_LABEL : 'Export All JSON'}
                onClick={() => {
                  if (isGuest) {
                    openSignInModal();
                    return;
                  }
                  void exportAllConversations();
                }}
                className="min-h-[44px] px-3.5 py-2 self-start inline-flex items-center gap-2 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
              >
                {isGuest ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[var(--ng-text-soft)]" />
                    <span>{GUEST_LOCKED_LABEL}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
                    <span>Export All JSON</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--ng-text)]">
                  Import Saved Conversations
                </p>
                <p className="text-xs text-[var(--ng-text-muted)] mt-0.5">
                  Restore any exported NEXTGEN <code className="font-mono">.json</code> or{' '}
                  <code className="font-mono">.md</code> conversation file back into chat.
                </p>
              </div>
              <button
                type="button"
                title={isGuest ? GUEST_LOCKED_LABEL : 'Import (.json / .md)'}
                onClick={() => {
                  if (isGuest) {
                    openSignInModal();
                    return;
                  }
                  importInputRef.current?.click();
                }}
                className="min-h-[44px] px-3.5 py-2 self-start inline-flex items-center gap-2 rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-surface)] hover:bg-[var(--ng-surface-2)] text-xs font-semibold text-[var(--ng-text)] cursor-pointer whitespace-nowrap"
              >
                {isGuest ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[var(--ng-text-soft)]" />
                    <span>{GUEST_LOCKED_LABEL}</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5 text-[var(--ng-cyan)]" />
                    <span>Import (.json / .md)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {user && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4">
              <div>
                <p className="text-sm font-semibold text-[var(--ng-text)]">
                  Clear Cloud Conversation History
                </p>
                <p className="text-xs text-[var(--ng-text-muted)]">
                  Permanently remove saved conversations from your signed-in cloud account.
                </p>
              </div>
              {confirmClearCloudHistory ? (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearCloudHistory(false);
                      void clearAllConversations();
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--ng-danger)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Confirm Delete Cloud History
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearCloudHistory(false)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--ng-border)] text-xs text-[var(--ng-text-muted)] hover:text-[var(--ng-text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearCloudHistory(true)}
                  className="min-h-[44px] px-4 py-2 inline-flex items-center gap-2 rounded-xl border border-[var(--ng-danger)]/40 text-xs font-semibold text-[var(--ng-danger)] hover:bg-[var(--ng-danger-soft)] shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Clear Cloud History</span>
                </button>
              )}
            </div>
          )}
        </SectionCard>
      )}

      {/* 5. ABOUT */}
      {activeTab === 'about' && (
        <SectionCard className="space-y-4">
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-[var(--ng-cyan)] shrink-0" />
            <div>
              <h2 className="font-display font-bold text-base text-[var(--ng-text)]">
                NEXTGEN AI
              </h2>
              <p className="text-xs text-[var(--ng-text-muted)]">
                Plain-language privacy and device storage summary
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-2">
              <p className="text-sm font-semibold text-[var(--ng-text)]">
                What is stored on this device
              </p>
              <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">
                Your browser keeps only display and workspace preferences on this device: selected theme, display settings (message actions, reduce motion, sidebar startup state), saved prompt templates, and the daily guest message counter.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--ng-border)] bg-[var(--ng-bg-elevated)] p-4 space-y-2">
              <p className="text-sm font-semibold text-[var(--ng-text)]">
                What is not stored on this device
              </p>
              <p className="text-xs text-[var(--ng-text-muted)] leading-relaxed">
                No API keys and no server secrets are stored in browser localStorage, frontend bundles, or profile state. Model requests pass through the server proxy.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--ng-border)] text-xs text-[var(--ng-text-muted)]">
            <button
              type="button"
              onClick={() => setSection('profile')}
              className="min-h-[44px] inline-flex items-center gap-1 text-[var(--ng-cyan)] hover:underline cursor-pointer"
            >
              <span>View Profile &amp; Guest Status</span>
            </button>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setSection('how-to-use')}
                className="min-h-[44px] inline-flex items-center gap-1 text-[var(--ng-cyan)] hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>How to Use Guide</span>
              </button>
              <button
                type="button"
                onClick={() => setSection('welcome')}
                className="min-h-[44px] text-[var(--ng-cyan)] hover:underline cursor-pointer"
              >
                Replay Welcome Onboarding
              </button>
            </div>
          </div>
        </SectionCard>
      )}
    </PageContainer>
  );
}
