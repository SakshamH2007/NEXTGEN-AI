export const THEME_STORAGE_KEY = 'nextgen_theme_v1';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'nextgen_sidebar_collapsed_v1';
export const DISPLAY_PREFS_STORAGE_KEY = 'nextgen_display_prefs_v1';

export const CHAT_DATA_STORAGE_KEYS = [
  'nextgen_guest_conversations_v1',
  'nextgen_guest_messages_v1',
  'nextgen_active_conversation_v1',
] as const;

export interface DisplayPreferences {
  showMessageActionsByDefault: boolean;
  reduceMotionOverride: boolean;
  startSidebarCollapsed: boolean;
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  showMessageActionsByDefault: true,
  reduceMotionOverride: false,
  startSidebarCollapsed: false,
};

export function normalizeDisplayPreferences(raw: unknown): DisplayPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    showMessageActionsByDefault:
      typeof obj.showMessageActionsByDefault === 'boolean'
        ? obj.showMessageActionsByDefault
        : DEFAULT_DISPLAY_PREFERENCES.showMessageActionsByDefault,
    reduceMotionOverride:
      typeof obj.reduceMotionOverride === 'boolean'
        ? obj.reduceMotionOverride
        : DEFAULT_DISPLAY_PREFERENCES.reduceMotionOverride,
    startSidebarCollapsed:
      typeof obj.startSidebarCollapsed === 'boolean'
        ? obj.startSidebarCollapsed
        : DEFAULT_DISPLAY_PREFERENCES.startSidebarCollapsed,
  };
}

export function shouldReduceMotion(
  systemPrefersReduced: boolean,
  reduceMotionOverride: boolean
): boolean {
  return Boolean(systemPrefersReduced || reduceMotionOverride);
}
