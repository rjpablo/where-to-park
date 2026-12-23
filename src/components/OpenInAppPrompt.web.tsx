import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { theme } from '../lib/theme';
import { logActivity } from '../lib/activityLog';
import {
  OPEN_IN_APP_DISMISS_KEY,
  openInAppIntentUrl,
  openInAppPromptVisible,
} from '../lib/openInApp';

// Web build only. The Android and iOS app build uses OpenInAppPrompt.tsx, which renders
// nothing, so none of the browser APIs below are ever touched there.

function dismissed(): boolean {
  try {
    return window.sessionStorage.getItem(OPEN_IN_APP_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Shown on the website in an Android browser when that browser stays on the
 * page. iOS is not released, so iPhone and iPad are not prompted. Dismiss
 * lasts for this browser tab.
 */
export function OpenInAppPrompt() {
  const pathname = usePathname();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    // Hidden while first-launch onboarding shows (docs/plan-onboarding.md).
    // The page URL is built from the router's pathname: after an in-app navigation
    // window.location can still hold the previous page when this effect runs, which kept the
    // bar hidden on Find Parking after onboarding.
    const pageUrl = `${window.location.origin}${pathname}${window.location.search}`;
    setVisible(
      pathname !== '/onboarding' &&
        openInAppPromptVisible('web', navigator.userAgent, pageUrl, dismissed())
    );
  }, [pathname]);

  if (!visible) return null;

  const open = () => {
    logActivity('web_open_in_app_tap', { metadata: { pathname } });
    const intent = openInAppIntentUrl(window.location.href);
    if (intent) window.location.assign(intent);
  };

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(OPEN_IN_APP_DISMISS_KEY, '1');
    } catch {
      // Private mode can block storage. Hiding it for this view is enough.
    }
    setVisible(false);
  };

  return (
    <View style={styles.bar} testID="open-in-app-prompt">
      <View style={styles.copy}>
        <Text style={styles.title}>Open in the app</Text>
        <Text style={styles.detail}>Use the app for a more seamless experience.</Text>
      </View>
      <Pressable
        onPress={open}
        style={styles.open}
        accessibilityRole="button"
        accessibilityLabel="Open in the app"
        testID="open-in-app"
      >
        <Text style={styles.openText}>Open</Text>
      </Pressable>
      <Pressable
        onPress={dismiss}
        style={styles.dismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={8}
        testID="open-in-app-dismiss"
      >
        <Text style={styles.dismissText}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.sm,
    backgroundColor: '#eff6ff',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  copy: {
    flex: 1,
  },
  title: {
    color: theme.colors.text.primary,
    fontSize: 15,
    fontWeight: '600',
  },
  detail: {
    color: theme.colors.text.secondary,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  open: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  openText: {
    color: theme.colors.text.inverse,
    fontSize: 14,
    fontWeight: '600',
  },
  dismiss: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    color: theme.colors.text.secondary,
    fontSize: 22,
    lineHeight: 24,
  },
});
