import React from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button } from './Button';
import { useBottomInset } from '../hooks/useBottomInset';
import { vehicleTypesLabel } from '../lib/areas';
import type { ListingAreaDraft } from '../lib/listingAreas';
import {
  listingRateIssue,
  nextListingRateInput,
  rateVehicleTypes,
  type ListingRateDraft,
  type ListingRateInput,
  type ListingRateType,
} from '../lib/listingRates';
import { scrollDeltaToReveal } from '../lib/keyboardReveal';
import { LISTING_RATE_TYPES, RATE_TYPE_LABELS } from '../lib/rates';
import { WEEK_DAYS, toggleDay } from '../lib/rateForm';
import { VEHICLE_TYPE_LABELS, VEHICLE_TYPES } from '../lib/searchFilters';
import { theme } from '../lib/theme';

type Props = {
  rate: ListingRateDraft | null;
  areas: readonly ListingAreaDraft[];
  onClose: () => void;
  onSave: (rate: ListingRateDraft) => void;
};

export function ListingRateSheet({ rate, areas, onClose, onSave }: Props) {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const [draft, setDraft] = React.useState<ListingRateDraft | null>(rate);
  const [error, setError] = React.useState<string | null>(null);
  const inputs = React.useRef<Partial<Record<ListingRateInput, TextInput | null>>>({});
  const scrollRef = React.useRef<ScrollView>(null);
  const frameRef = React.useRef<View>(null);
  const scrollOffset = React.useRef(0);
  const focused = React.useRef<ListingRateInput | null>(null);
  const keyboardHeightRef = React.useRef(0);
  const [keyboardHeight, setKeyboardHeight] = React.useState(0);
  const windowHeight = useWindowDimensions().height;
  keyboardHeightRef.current = keyboardHeight;

  React.useEffect(() => {
    if (Platform.OS === 'web') {
      const viewport = window.visualViewport;
      if (!viewport) return undefined;
      const update = () => {
        const overlap = window.innerHeight - viewport.height - viewport.offsetTop;
        setKeyboardHeight(Math.max(0, Math.round(overlap)));
      };
      viewport.addEventListener('resize', update);
      viewport.addEventListener('scroll', update);
      return () => {
        viewport.removeEventListener('resize', update);
        viewport.removeEventListener('scroll', update);
      };
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
    });
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const reveal = React.useCallback((field: ListingRateInput) => {
    const node = inputs.current[field];
    const scroll = scrollRef.current;
    const frame = frameRef.current;
    if (!node || !scroll || !frame) return;
    node.measureInWindow((_x, y, _width, height) => {
      frame.measureInWindow((_sx, sy, _sw, sh) => {
        const uncovered = windowHeight - keyboardHeightRef.current;
        const visibleHeight = Math.max(0, Math.min(sh, uncovered - sy));
        const delta = scrollDeltaToReveal(y, height, sy, visibleHeight);
        if (delta === 0) return;
        scroll.scrollTo({
          y: Math.max(0, scrollOffset.current + delta),
          animated: true,
        });
      });
    });
  }, [windowHeight]);

  React.useEffect(() => {
    setDraft(rate ? { ...rate, days: [...rate.days], areaKeys: [...rate.areaKeys] } : null);
    setError(null);
  }, [rate]);

  React.useEffect(() => {
    const field = focused.current;
    if (!field || keyboardHeight === 0) return undefined;
    const id = setTimeout(() => reveal(field), 50);
    return () => clearTimeout(id);
  }, [keyboardHeight, reveal]);

  const set = <K extends keyof ListingRateDraft>(key: K, value: ListingRateDraft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setError(null);
  };

  const keyProps = (field: ListingRateInput) => {
    const next = draft ? nextListingRateInput(draft.rateType, field) : null;
    return {
      ref: (node: TextInput | null) => {
        inputs.current[field] = node;
      },
      returnKeyType: next ? ('next' as const) : ('done' as const),
      submitBehavior: next ? ('submit' as const) : ('blurAndSubmit' as const),
      onSubmitEditing: () => {
        if (next) inputs.current[next]?.focus();
      },
      onFocus: () => {
        focused.current = field;
        setTimeout(() => reveal(field), 80);
      },
    };
  };

  const save = () => {
    if (!draft) return;
    const issue = listingRateIssue(
      draft,
      areas.map((area) => area.key)
    );
    if (issue) {
      setError(issue.message);
      return;
    }
    onSave(draft);
  };

  const vehicles = draft ? rateVehicleTypes(draft.areaKeys, areas) : [];
  const sheetMax = Math.max(240, Math.min(windowHeight * 0.85, windowHeight - keyboardHeight - 8));

  return (
    <Modal visible={!!rate} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <TouchableOpacity
          style={styles.backdropTap}
          onPress={onClose}
          accessibilityLabel="Close rate"
        />
        {draft ? (
          <View
            style={[
              styles.sheet,
              { maxHeight: sheetMax },
              keyboardHeight > 0 && { height: sheetMax },
            ]}
            testID="onboarding-rate-sheet"
          >
            <View style={styles.titleRow}>
              <Text style={styles.heading}>Edit rate</Text>
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                testID="onboarding-rate-close"
              >
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </View>
            <View ref={frameRef} style={keyboardHeight > 0 ? styles.formScroll : undefined}>
            <ScrollView
              ref={scrollRef}
              style={keyboardHeight > 0 ? styles.formScroll : undefined}
              contentContainerStyle={bottomInset}
              keyboardShouldPersistTaps="handled"
              onScroll={(event) => {
                scrollOffset.current = event.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
            >
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={draft.name}
                onChangeText={(value) => set('name', value)}
                {...keyProps('name')}
                testID="onboarding-rate-name"
              />
              <Text style={styles.label}>Type</Text>
              <View style={styles.chips}>
                {LISTING_RATE_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => set('rateType', type as ListingRateType)}
                    style={[styles.chip, draft.rateType === type && styles.chipOn]}
                    testID={`onboarding-rate-type-${type}`}
                  >
                    <Text style={[styles.chipText, draft.rateType === type && styles.chipTextOn]}>
                      {RATE_TYPE_LABELS[type]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {draft.rateType === 'hourly' ? (
                <>
                  <Text style={styles.label}>Hourly Rate (₱)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.hourly}
                    onChangeText={(value) => set('hourly', value)}
                    keyboardType="decimal-pad"
                    {...keyProps('hourly')}
                    testID="onboarding-rate"
                  />
                </>
              ) : null}
              {draft.rateType === 'daily' ? (
                <>
                  <Text style={styles.label}>Daily Rate (₱)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.daily}
                    onChangeText={(value) => set('daily', value)}
                    keyboardType="decimal-pad"
                    {...keyProps('daily')}
                    testID="onboarding-rate-daily"
                  />
                </>
              ) : null}
              {draft.rateType === 'monthly' ? (
                <>
                  <Text style={styles.label}>Monthly Rate (₱)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.monthly}
                    onChangeText={(value) => set('monthly', value)}
                    keyboardType="decimal-pad"
                    {...keyProps('monthly')}
                    testID="onboarding-rate-monthly"
                  />
                </>
              ) : null}
              {draft.rateType === 'flat_then_hourly' ? (
                <>
                  <Text style={styles.label}>First N hours</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.firstHours}
                    onChangeText={(value) => set('firstHours', value)}
                    keyboardType="numeric"
                    {...keyProps('firstHours')}
                    testID="onboarding-rate-first-hours"
                  />
                  <Text style={styles.label}>Flat amount for the first N hours (₱)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.firstAmount}
                    onChangeText={(value) => set('firstAmount', value)}
                    keyboardType="decimal-pad"
                    {...keyProps('firstAmount')}
                    testID="onboarding-rate-first-amount"
                  />
                  <Text style={styles.label}>Succeeding hourly rate (₱)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.succeeding}
                    onChangeText={(value) => set('succeeding', value)}
                    keyboardType="decimal-pad"
                    {...keyProps('succeeding')}
                    testID="onboarding-rate-succeeding"
                  />
                </>
              ) : null}
              <Text style={styles.label}>Days</Text>
              <View style={styles.chips}>
                {WEEK_DAYS.map((day) => {
                  const on = draft.days.includes(day.value);
                  return (
                    <TouchableOpacity
                      key={day.value}
                      onPress={() => set('days', toggleDay(draft.days, day.value))}
                      style={[styles.chip, on && styles.chipOn]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      testID={`onboarding-rate-day-${day.value}`}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{day.short}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.label}>Areas</Text>
              <View style={styles.chips}>
                {areas.map((area) => {
                  const on = draft.areaKeys.includes(area.key);
                  return (
                    <TouchableOpacity
                      key={area.key}
                      onPress={() =>
                        set(
                          'areaKeys',
                          on
                            ? draft.areaKeys.filter((key) => key !== area.key)
                            : [...draft.areaKeys, area.key]
                        )
                      }
                      style={[styles.chip, on && styles.chipOn]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      testID={`onboarding-rate-area-${area.key}`}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{area.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.vehicles} testID="onboarding-rate-vehicles">
                {draft.areaKeys.length
                  ? `Applies to ${vehicleTypesLabel(
                      vehicles,
                      VEHICLE_TYPE_LABELS,
                      VEHICLE_TYPES.length
                    )}`
                  : 'Choose at least one area.'}
              </Text>
              {error ? (
                <Text style={styles.error} testID="onboarding-rate-sheet-error">
                  {error}
                </Text>
              ) : null}
              <Button title="Save rate" onPress={save} testID="onboarding-rate-save" />
            </ScrollView>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    flexShrink: 1,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  heading: { ...theme.typography.h3, flex: 1 },
  close: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  formScroll: { flex: 1, minHeight: 0 },
  label: { ...theme.typography.bodySmall, fontWeight: '600', marginTop: theme.spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    marginTop: theme.spacing.xs,
    fontSize: 16,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { ...theme.typography.caption, color: theme.colors.text.primary },
  chipTextOn: { color: '#fff' },
  vehicles: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginVertical: theme.spacing.sm,
  },
  error: { ...theme.typography.body, color: theme.colors.danger, marginBottom: theme.spacing.sm },
});
