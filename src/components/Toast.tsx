import React from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '../stores/toastStore';
import { toastAppearance } from '../lib/toastColors';
import { theme } from '../lib/theme';
import {
  BACKEND_WARNING_HEIGHT,
  useBackendEnvironmentWarning,
} from './BackendEnvironmentRibbon';

/** How long a toast stays on screen before it fades out. */
export const TOAST_DURATION_MS = 3000;
/** Default stack header height below the status bar / safe-area inset. */
const HEADER_CONTENT_HEIGHT = 56;

const webBlur =
  Platform.OS === 'web'
    ? ({ backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as const)
    : null;

/**
 * App-wide toast: one design, at the top, just below the header (or the status
 * bar inset on the web). Error is red-orange with white text. Info is yellow
 * and success is green, both with dark text.
 */
export function Toast() {
  const { message, kind, seq, hide } = useToastStore();
  const opacity = React.useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  const productionWarning = useBackendEnvironmentWarning();
  const appearance = toastAppearance(kind);

  React.useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: false }).start();
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: false }).start(() =>
        hide()
      );
    }, TOAST_DURATION_MS);
    return () => clearTimeout(t);
  }, [message, seq, opacity, hide]);

  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.toast,
        { backgroundColor: appearance.backgroundColor },
        webBlur,
        {
          opacity,
          top:
            insets.top +
            HEADER_CONTENT_HEIGHT +
            theme.spacing.sm +
            (productionWarning ? BACKEND_WARNING_HEIGHT : 0),
        },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      testID={`toast-${kind}`}
    >
      <Text style={[styles.text, { color: appearance.color }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 480,
    paddingVertical: theme.spacing.sm + 4,
    paddingHorizontal: theme.spacing.md,
    borderRadius: 12,
    zIndex: 100,
    elevation: 100,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  text: {
    ...theme.typography.body,
    textAlign: 'center',
    flex: 1,
  },
});
