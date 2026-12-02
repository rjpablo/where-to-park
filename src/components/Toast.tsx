import React from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '../stores/toastStore';
import { theme } from '../lib/theme';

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
 * bar inset on the web). Success, error and info use the same shape with a
 * translucent tinted background and white text.
 */
export function Toast() {
  const { message, kind, seq, hide } = useToastStore();
  const opacity = React.useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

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
        kind === 'success' && styles.success,
        kind === 'error' && styles.error,
        kind === 'info' && styles.info,
        webBlur,
        { opacity, top: insets.top + HEADER_CONTENT_HEIGHT + theme.spacing.sm },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      testID={`toast-${kind}`}
    >
      <Text style={styles.text}>{message}</Text>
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
    backgroundColor: 'rgba(31, 41, 55, 0.85)',
    zIndex: 100,
    elevation: 100,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  success: { backgroundColor: 'rgba(4, 120, 87, 0.85)' },
  error: { backgroundColor: 'rgba(185, 28, 28, 0.85)' },
  info: { backgroundColor: 'rgba(31, 41, 55, 0.85)' },
  text: {
    ...theme.typography.body,
    color: theme.colors.text.inverse,
    textAlign: 'center',
    flex: 1,
  },
});
