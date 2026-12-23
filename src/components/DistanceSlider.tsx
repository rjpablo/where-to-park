import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  MIN_DISTANCE_KM,
  DISTANCE_SLIDER_SETTLE_MS,
  distanceFilterStep,
  formatDistanceKm,
  kmToPosition,
  positionToKm,
  stepDistanceKm,
} from '../lib/distance';
import { theme } from '../lib/theme';

type Props = {
  valueKm: number;
  /** Upper end of the slider (follows the searched area). */
  maxKm: number;
  /** Called once the distance stays put, and immediately when the thumb is released. */
  onChangeKm: (km: number) => void;
  testID?: string;
};

const THUMB = 24;

/** Logarithmic distance slider (0.5 km to the searched area's edge) built on gesture-handler so it works inside the sheet. */
export function DistanceSlider({ valueKm, maxKm, onChangeKm, testID }: Props) {
  const [width, setWidth] = useState(0);
  const [draftKm, setDraftKm] = useState(valueKm);
  const dragging = useRef(false);
  // The gesture is built once. Refs keep the live value, width, and callback so a
  // parent render (the list filtering) does not rebuild the gesture mid-drag.
  const draftKmRef = useRef(draftKm);
  const valueKmRef = useRef(valueKm);
  const maxKmRef = useRef(maxKm);
  const usableRef = useRef(1);
  const onChangeRef = useRef(onChangeKm);
  draftKmRef.current = draftKm;
  maxKmRef.current = maxKm;
  onChangeRef.current = onChangeKm;

  useEffect(() => {
    if (dragging.current) return;
    valueKmRef.current = valueKm;
    setDraftKm(valueKm);
  }, [valueKm]);

  const usable = Math.max(1, width - THUMB);
  usableRef.current = usable;

  const kmAtRef = useRef<(x: number) => number>(() => valueKm);
  kmAtRef.current = (x: number) =>
    positionToKm((x - THUMB / 2) / usableRef.current, maxKmRef.current);

  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingKmRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    []
  );

  const publishRef = useRef<(km: number, released?: boolean) => void>(() => {});
  publishRef.current = (km: number, released = false) => {
    setDraftKm(km);
    const step = distanceFilterStep(km, valueKmRef.current, pendingKmRef.current, released);
    if (step.action === 'keep') return;
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
      pendingKmRef.current = null;
    }
    if (step.action === 'skip') return;
    const send = () => {
      settleTimer.current = null;
      pendingKmRef.current = null;
      valueKmRef.current = km;
      onChangeRef.current(km);
    };
    if (step.action === 'apply') {
      send();
      return;
    }
    pendingKmRef.current = km;
    settleTimer.current = setTimeout(send, DISTANCE_SLIDER_SETTLE_MS);
  };

  const commitRef = useRef<(km: number) => void>(() => {});
  commitRef.current = (km: number) => {
    dragging.current = false;
    publishRef.current(km, true);
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-4, 4])
        .failOffsetY([-14, 14])
        .onBegin((e) => {
          dragging.current = true;
          publishRef.current(kmAtRef.current(e.x));
        })
        .onUpdate((e) => publishRef.current(kmAtRef.current(e.x)))
        .onEnd((e) => commitRef.current(kmAtRef.current(e.x)))
        .onFinalize((_e, success) => {
          if (!success && dragging.current) commitRef.current(draftKmRef.current);
        }),
    []
  );

  const tap = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .onEnd((e) => commitRef.current(kmAtRef.current(e.x))),
    []
  );

  const gesture = useMemo(() => Gesture.Exclusive(pan, tap), [pan, tap]);

  const left = kmToPosition(draftKm, maxKm) * usable;

  return (
    <View style={styles.wrap} testID={testID}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Within</Text>
        <Text style={styles.value} testID={testID ? `${testID}-value` : undefined}>
          {formatDistanceKm(draftKm)}
        </Text>
      </View>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.hit}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Search distance"
          accessibilityValue={{ text: formatDistanceKm(draftKm) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            commitRef.current(
              stepDistanceKm(draftKm, e.nativeEvent.actionName === 'increment' ? 1 : -1, maxKm)
            )
          }
        >
          <View style={styles.track} />
          <View style={[styles.fill, { width: left + THUMB / 2 }]} />
          <View style={[styles.thumb, { left }]} />
        </View>
      </GestureDetector>
      <View style={styles.scale}>
        <Text style={styles.scaleText}>{formatDistanceKm(MIN_DISTANCE_KM)}</Text>
        <Text style={styles.scaleText} testID={testID ? `${testID}-max` : undefined}>
          {formatDistanceKm(maxKm)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: theme.spacing.sm },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  value: { ...theme.typography.bodySmall, fontWeight: '700', color: theme.colors.primary },
  hit: { height: 32, justifyContent: 'center' },
  track: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.border,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.primary,
  },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: theme.colors.primary,
    ...theme.shadows.sm,
  },
  scale: { flexDirection: 'row', justifyContent: 'space-between' },
  scaleText: { ...theme.typography.caption, fontSize: 10, color: theme.colors.text.tertiary },
});
