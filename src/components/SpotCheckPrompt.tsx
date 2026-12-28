import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { AdNative } from './AdNative';
import { Button } from './Button';
import { noteYesForRatePrompt } from '../lib/rateAppStorage';
import { takePendingSpotCheck } from '../lib/spotCheckStorage';
import { logActivity } from '../lib/activityLog';
import {
  spotAnswerSaved,
  spotCheckActivity,
  spotCheckQuestion,
  type PendingSpotCheck,
  type SpotAnswer,
} from '../lib/spotCheck';
import { recordSpotReport } from '../lib/spotReport';
import { theme } from '../lib/theme';
import { showToast } from '../stores/toastStore';

/**
 * After Navigate, the next time the app is open again, ask once whether they
 * got a spot at that listing. The saved listing is cleared as the question
 * appears. Yes and It was full are saved. I didn't go is not. Every answer is
 * logged as one Spot check activity, with the choice in the metadata. The first
 * Yes is what opens the Play Store prompt on Android.
 */
export function SpotCheckPrompt() {
  const [place, setPlace] = useState<PendingSpotCheck | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const leftApp = React.useRef(false);

  const settle = useCallback(async () => {
    const pending = await takePendingSpotCheck();
    if (!pending) return;
    setPlace(pending);
    setVisible(true);
  }, []);

  useEffect(() => {
    // A Navigate whose process was killed: this launch is the reopen.
    void settle();
    const onLeave = () => {
      leftApp.current = true;
    };
    const onActive = () => {
      if (!leftApp.current) return;
      leftApp.current = false;
      void settle();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') onLeave();
      else if (state === 'active') onActive();
    });
    let removeVis = () => {};
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVis = () => {
        if (document.visibilityState === 'hidden') onLeave();
        else onActive();
      };
      document.addEventListener('visibilitychange', onVis);
      removeVis = () => document.removeEventListener('visibilitychange', onVis);
    }
    return () => {
      sub.remove();
      removeVis();
    };
  }, [settle]);

  const choose = (answer: SpotAnswer) => {
    if (busy || !place) return;
    const listing = place;
    setBusy(true);
    setVisible(false);
    void (async () => {
      logActivity('listing_spot_check', {
        locationId: listing.locationId,
        metadata: spotCheckActivity(answer),
      });
      if (spotAnswerSaved(answer)) {
        const saved = await recordSpotReport(listing.locationId, answer);
        if (!saved) showToast('Could not save that.', 'error');
      }
      if (answer === 'yes') await noteYesForRatePrompt(Date.now());
      setPlace(null);
      setBusy(false);
    })();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => setVisible(false)}
      testID="spot-check-modal"
    >
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{spotCheckQuestion(place?.name ?? '')}</Text>
          {visible ? <AdNative testID="spot-check-ad" /> : null}
          <Button
            title="Yes"
            onPress={() => choose('yes')}
            disabled={busy}
            testID="spot-check-yes"
            style={styles.choice}
          />
          <Button
            title="It was full"
            variant="outline"
            onPress={() => choose('full')}
            disabled={busy}
            testID="spot-check-full"
            style={styles.choice}
          />
          <Button
            title="I didn't go"
            variant="outline"
            onPress={() => choose('skipped')}
            disabled={busy}
            testID="spot-check-skip"
            style={styles.choice}
          />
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
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  choice: { marginBottom: theme.spacing.sm },
});
