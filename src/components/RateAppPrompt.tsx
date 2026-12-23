import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PLAY_STORE_LISTING } from '../lib/openInApp';
import {
  rememberRateLater,
  rememberSentToStore,
  settleRatePrompt,
  subscribeRatePrompt,
} from '../lib/rateAppStorage';
import { theme } from '../lib/theme';

/**
 * After the first Yes on "Did you get a spot?", ask for a Play Store rating.
 * Each star opens the listing. Remind me later waits 1 day and only asks
 * again after another Yes. The website is skipped.
 */
export function RateAppPrompt() {
  const [visible, setVisible] = useState(false);
  const leftApp = React.useRef(false);

  const settle = useCallback(async () => {
    const show = await settleRatePrompt(Date.now());
    if (show) setVisible(true);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // A Yes whose prompt was not settled: this launch shows it again.
    void settle();
    const unsubscribe = subscribeRatePrompt((show) => {
      if (show) setVisible(true);
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        leftApp.current = true;
        return;
      }
      if (state === 'active' && leftApp.current) {
        leftApp.current = false;
        void settle();
      }
    });
    return () => {
      unsubscribe();
      sub.remove();
    };
  }, [settle]);

  const rate = async () => {
    setVisible(false);
    await rememberSentToStore();
    Linking.openURL(PLAY_STORE_LISTING).catch(() => {});
  };

  const later = async () => {
    setVisible(false);
    await rememberRateLater(Date.now());
  };

  if (Platform.OS !== 'android') return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => void later()}
      testID="rate-app-modal"
    >
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>Yey! Aren't we awesome? 😁</Text>
          <Text style={styles.body}>
            Let us know by leaving a rating and a review. Tap a star to rate it on the Play Store.
          </Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => void rate()}
                accessibilityRole="button"
                accessibilityLabel="Rate Parkaboo on the Play Store"
                testID={`rate-app-star-${n}`}
                style={styles.star}
              >
                <Ionicons name="star" size={36} color={theme.colors.warning} />
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            onPress={() => void later()}
            accessibilityRole="button"
            accessibilityLabel="Remind me later"
            testID="rate-app-later"
          >
            <Text style={styles.later}>Remind me later</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    textAlign: 'center',
    alignSelf: 'stretch',
    marginBottom: theme.spacing.sm,
  },
  body: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  stars: { flexDirection: 'row', marginBottom: theme.spacing.md },
  star: { padding: theme.spacing.xs },
  later: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
});
