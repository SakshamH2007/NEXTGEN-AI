import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CHAT_DATA_STORAGE_KEYS,
  DEFAULT_DISPLAY_PREFERENCES,
  DISPLAY_PREFS_STORAGE_KEY,
  normalizeDisplayPreferences,
  shouldReduceMotion,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from '../src/utils/displayPreferences.ts';
import {
  FEATURE_TOUR_STEPS,
  GUIDE_SCREENSHOT_NOTE,
  GUIDE_SCREENSHOT_SLOTS,
  getAvailableGuideSlots,
  resolveTourInitialState,
  stepGuideScreenshotIndex,
} from '../src/utils/guideContent.ts';
import {
  getInitialsFromDisplayName,
  getProfileIdentitySummary,
  getRealDisplayName,
  getSidebarAccountStatus,
  getWelcomeGreeting,
} from '../src/utils/profileIdentity.ts';

test('display preference normalization preserves safe defaults and booleans', () => {
  assert.deepEqual(normalizeDisplayPreferences(null), DEFAULT_DISPLAY_PREFERENCES);
  assert.deepEqual(normalizeDisplayPreferences({ reduceMotionOverride: true, extra: 1 }), {
    showMessageActionsByDefault: true,
    reduceMotionOverride: true,
    startSidebarCollapsed: false,
  });
  assert.equal(shouldReduceMotion(false, false), false);
  assert.equal(shouldReduceMotion(true, false), true);
  assert.equal(shouldReduceMotion(false, true), true);
});

test('local preference keys remain strictly separated from chat storage keys', () => {
  const prefKeys = new Set<string>([
    THEME_STORAGE_KEY,
    SIDEBAR_COLLAPSED_STORAGE_KEY,
    DISPLAY_PREFS_STORAGE_KEY,
  ]);
  for (const chatKey of CHAT_DATA_STORAGE_KEYS) {
    assert.equal(prefKeys.has(chatKey), false);
  }
});

test('profile identity never leaks email prefixes as names or initials', () => {
  assert.equal(getRealDisplayName('Sakshamhongekar2007@gmail.com'), null);
  assert.equal(getRealDisplayName('Member'), null);
  assert.equal(getInitialsFromDisplayName('alex@example.com'), null);
  assert.equal(getWelcomeGreeting('alex@example.com'), 'Welcome');

  assert.equal(getRealDisplayName('Maya Lin'), 'Maya Lin');
  assert.equal(getInitialsFromDisplayName('Maya Lin'), 'ML');
  assert.equal(getWelcomeGreeting('Maya Lin'), 'Welcome, Maya');

  assert.equal(
    getSidebarAccountStatus({ isSignedIn: false, displayName: 'Maya Lin' }),
    'Guest'
  );
  assert.equal(
    getSidebarAccountStatus({ isSignedIn: true, displayName: 'alex@example.com' }),
    'Signed in'
  );
  assert.equal(
    getSidebarAccountStatus({ isSignedIn: true, displayName: 'Maya Lin' }),
    'Maya Lin'
  );

  const emailOnlySummary = getProfileIdentitySummary({
    isSignedIn: true,
    displayName: 'alex@example.com',
    email: 'alex@example.com',
  });
  assert.equal(emailOnlySummary.displayName, null);
  assert.equal(emailOnlySummary.headingLabel, 'Signed in');
  assert.equal(emailOnlySummary.initials, null);
  assert.equal(emailOnlySummary.email, 'alex@example.com');
});

test('guide screenshot slots cover all 10 required features under public/guide/', () => {
  assert.equal(GUIDE_SCREENSHOT_SLOTS.length, 10);
  const expected = [
    'public/guide/chat.png',
    'public/guide/best-response.png',
    'public/guide/tools.png',
    'public/guide/image-understanding.png',
    'public/guide/document-analysis.png',
    'public/guide/history.png',
    'public/guide/themes.png',
    'public/guide/sign-in.png',
    'public/guide/guest-mode.png',
    'public/guide/sidebar.png',
  ];
  assert.deepEqual(
    GUIDE_SCREENSHOT_SLOTS.map((s) => s.filePath),
    expected
  );
  for (const slot of GUIDE_SCREENSHOT_SLOTS) {
    assert.ok(slot.altText.length >= 20);
    assert.equal(slot.publicSrc, `/${slot.filePath.replace(/^public\//, '')}`);
  }
  assert.equal(
    GUIDE_SCREENSHOT_NOTE,
    'Screenshots are taken from the real app. Hide your email address before saving.'
  );
});

test('feature tour has 6 steps and stops autoplay when reduceMotion is active', () => {
  assert.equal(FEATURE_TOUR_STEPS.length, 6);
  assert.deepEqual(resolveTourInitialState(false), { activeStepIndex: 0, isPlaying: true });
  assert.deepEqual(resolveTourInitialState(true), { activeStepIndex: 0, isPlaying: false });
});

test('all 10 desktop and mobile guide screenshot assets exist on disk and counters stay accurate', () => {
  for (const slot of GUIDE_SCREENSHOT_SLOTS) {
    const absDesktop = path.resolve(process.cwd(), slot.filePath);
    assert.equal(fs.existsSync(absDesktop), true, `Missing desktop screenshot file: ${slot.filePath}`);
    assert.ok(fs.statSync(absDesktop).size > 10_000, `Desktop screenshot file looks empty: ${slot.filePath}`);

    const absMobile = path.resolve(process.cwd(), slot.mobileFilePath);
    assert.equal(fs.existsSync(absMobile), true, `Missing mobile screenshot file: ${slot.mobileFilePath}`);
    assert.ok(fs.statSync(absMobile).size > 10_000, `Mobile screenshot file looks empty: ${slot.mobileFilePath}`);
    assert.equal(slot.mobilePublicSrc, `/${slot.mobileFilePath.replace(/^public\//, '')}`);
  }
  assert.equal(getAvailableGuideSlots(GUIDE_SCREENSHOT_SLOTS, {}).length, 10);
  assert.equal(getAvailableGuideSlots(GUIDE_SCREENSHOT_SLOTS, { history: true }).length, 9);
  assert.equal(stepGuideScreenshotIndex(0, -1, 10), 9);
  assert.equal(stepGuideScreenshotIndex(9, 1, 10), 0);
  assert.equal(stepGuideScreenshotIndex(4, 1, 10), 5);
});
