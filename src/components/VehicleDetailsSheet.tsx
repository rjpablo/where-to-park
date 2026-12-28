import React from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from './Button';
import { scrollDeltaToReveal } from '../lib/keyboardReveal';
import { vehicleNameForTypeChange, vehicleTypeIcon } from '../lib/savedVehicles';
import { theme } from '../lib/theme';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS, type VehicleType } from '../lib/searchFilters';

type Field = 'name' | 'plate';

type Props = {
  visible: boolean;
  title: string;
  initialName: string;
  initialPlate?: string;
  initialVehicleType?: VehicleType;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  /** When false, the backdrop, Close, and the device back button leave the form open. */
  canClose?: boolean;
  /** Enter vehicle details starts without the plate field. Add plate number reveals it. */
  plateLink?: boolean;
  /** The first-search form leads with the type choices and has no Vehicle type label. */
  typeFirst?: boolean;
  /**
   * Default name for a type, such as "Car 1". A type change uses it while the
   * name still matches the last suggestion.
   */
  suggestName?: (type: VehicleType) => string;
  /** Guest first-search form: Sign in loads the account's saved vehicles. */
  onSignIn?: () => void;
  saveTitle?: string;
  onSave: (input: { name: string; vehicleType: VehicleType; plate: string }) => void;
  testID?: string;
};

/** Name, vehicle type, and optional plate. The name starts filled in. */
export function VehicleDetailsSheet({
  visible,
  title,
  initialName,
  initialPlate = '',
  initialVehicleType = 'car',
  saving,
  error,
  onClose,
  canClose = true,
  plateLink = false,
  typeFirst = false,
  suggestName,
  onSignIn,
  saveTitle = 'Save vehicle',
  onSave,
  testID = 'vehicle-details',
}: Props) {
  const [name, setName] = React.useState(initialName);
  const [plate, setPlate] = React.useState('');
  const [vehicleType, setVehicleType] = React.useState<VehicleType>('car');
  const [showPlate, setShowPlate] = React.useState(false);
  const [keyboardHeight, setKeyboardHeight] = React.useState(0);
  const keyboardHeightRef = React.useRef(0);
  const inputs = React.useRef<Partial<Record<Field, TextInput | null>>>({});
  const scrollRef = React.useRef<ScrollView>(null);
  const frameRef = React.useRef<View>(null);
  const scrollOffset = React.useRef(0);
  const focused = React.useRef<Field | null>(null);
  const suggestedName = React.useRef(initialName);
  const windowHeight = useWindowDimensions().height;
  keyboardHeightRef.current = keyboardHeight;
  const requestClose = () => {
    if (!canClose || saving) return;
    onClose();
  };

  React.useEffect(() => {
    if (!visible) return undefined;
    if (Platform.OS === 'web') {
      const viewport = window.visualViewport;
      if (!viewport) return undefined;
      const update = () => {
        const overlap = window.innerHeight - viewport.height - viewport.offsetTop;
        setKeyboardHeight(Math.max(0, Math.round(overlap)));
      };
      viewport.addEventListener('resize', update);
      viewport.addEventListener('scroll', update);
      update();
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
  }, [visible]);

  const reveal = React.useCallback(
    (field: Field) => {
      const node = inputs.current[field];
      const scroll = scrollRef.current;
      const frame = frameRef.current;
      if (!node || !scroll || !frame) return;
      node.measureInWindow((_x, y, _width, height) => {
        frame.measureInWindow((_sx, sy, _sw, sh) => {
          const uncovered = windowHeight - keyboardHeightRef.current;
          const visibleHeight = Math.max(0, Math.min(sh, uncovered - sy));
          // The plate field keeps the Save button below it on screen.
          const extra = field === 'plate' ? 64 : 0;
          const delta = scrollDeltaToReveal(y, height + extra, sy, visibleHeight);
          if (delta === 0) return;
          scroll.scrollTo({ y: Math.max(0, scrollOffset.current + delta), animated: true });
        });
      });
    },
    [windowHeight]
  );

  React.useEffect(() => {
    const field = focused.current;
    if (!field || keyboardHeight === 0) return undefined;
    const id = setTimeout(() => reveal(field), 50);
    return () => clearTimeout(id);
  }, [keyboardHeight, reveal]);

  React.useEffect(() => {
    if (!visible) return;
    suggestedName.current = initialName;
    setName(initialName);
    setPlate(initialPlate);
    setVehicleType(initialVehicleType);
    setShowPlate(!plateLink || initialPlate.trim().length > 0);
    setKeyboardHeight(0);
  }, [visible, initialName, initialPlate, initialVehicleType, plateLink]);

  const focusProps = (field: Field) => ({
    ref: (node: TextInput | null) => {
      inputs.current[field] = node;
    },
    onFocus: () => {
      focused.current = field;
      setTimeout(() => reveal(field), 80);
    },
  });

  const sheetMax = Math.max(240, Math.min(windowHeight * 0.85, windowHeight - keyboardHeight - 8));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={requestClose}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <TouchableOpacity
          style={styles.backdropTap}
          onPress={requestClose}
          disabled={canClose && saving}
          accessibilityLabel={canClose ? 'Close vehicle details' : undefined}
        />
        <View
          style={[styles.sheet, { maxHeight: sheetMax }, keyboardHeight > 0 && { height: sheetMax }]}
          testID={testID}
        >
          <View style={styles.titleRow}>
            <Text style={styles.heading}>{title}</Text>
            {canClose ? (
              <TouchableOpacity
                onPress={requestClose}
                disabled={saving}
                accessibilityRole="button"
                testID={`${testID}-close`}
              >
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View ref={frameRef} style={keyboardHeight > 0 ? styles.formScroll : undefined}>
          <ScrollView
            ref={scrollRef}
            style={keyboardHeight > 0 ? styles.formScroll : undefined}
            keyboardShouldPersistTaps="handled"
            onScroll={(event) => {
              scrollOffset.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            {typeFirst ? null : (
              <>
                <Text style={styles.label}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  testID={`${testID}-name`}
                  {...focusProps('name')}
                />
              </>
            )}
            {typeFirst ? null : <Text style={styles.label}>Vehicle type</Text>}
            <View style={styles.types}>
              {VEHICLE_TYPES.map((type) => {
                const selected = vehicleType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => {
                      setVehicleType(type);
                      if (!suggestName) return;
                      const next = suggestName(type);
                      const updated = vehicleNameForTypeChange(name, suggestedName.current, next);
                      suggestedName.current = updated.suggested;
                      if (updated.name !== name) setName(updated.name);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.typeChip, selected && styles.typeChipOn]}
                    testID={`${testID}-type-${type}`}
                  >
                    <MaterialCommunityIcons
                      name={vehicleTypeIcon(type)}
                      size={16}
                      color={selected ? '#fff' : theme.colors.primary}
                    />
                    <Text style={[styles.typeChipText, selected && styles.typeChipTextOn]}>
                      {VEHICLE_TYPE_LABELS[type]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {typeFirst ? (
              <>
                <Text style={styles.label}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  testID={`${testID}-name`}
                  {...focusProps('name')}
                />
              </>
            ) : null}
            {showPlate ? (
              <>
                <Text style={styles.label}>Plate number (optional)</Text>
                <TextInput
                  style={styles.input}
                  value={plate}
                  onChangeText={setPlate}
                  autoCapitalize="characters"
                  testID={`${testID}-plate`}
                  {...focusProps('plate')}
                />
              </>
            ) : (
              <TouchableOpacity
                onPress={() => setShowPlate(true)}
                accessibilityRole="button"
                testID={`${testID}-add-plate`}
              >
                <Text style={styles.plateLink}>Add plate number</Text>
              </TouchableOpacity>
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button
              title={saveTitle}
              onPress={() => onSave({ name: name.trim(), vehicleType, plate: plate.trim() })}
              loading={saving}
              disabled={!name.trim() || saving}
              testID={`${testID}-save`}
              style={onSignIn ? styles.saveWithSignIn : styles.save}
            />
            {onSignIn ? (
              <>
                <View style={styles.orWrap} testID={`${testID}-or`}>
                  <View style={styles.orLine} />
                  <Text style={styles.orLabel}>or</Text>
                </View>
                <View style={styles.signInRow}>
                  <Button
                    title="Sign in"
                    variant="outline"
                    size="small"
                    onPress={onSignIn}
                    disabled={saving}
                    testID={`${testID}-sign-in`}
                  />
                  <Text style={styles.signInText}>to load your saved vehicles</Text>
                </View>
              </>
            ) : null}
          </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  formScroll: { flex: 1, minHeight: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  heading: { ...theme.typography.h3, flex: 1 },
  close: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  label: { ...theme.typography.bodySmall, fontWeight: '600', marginTop: theme.spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
  },
  types: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginVertical: theme.spacing.sm,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    minHeight: 32,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  typeChipOn: { backgroundColor: theme.colors.primary },
  typeChipText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  typeChipTextOn: { color: '#fff' },
  plateLink: {
    ...theme.typography.body,
    color: theme.colors.primary,
    fontWeight: '600',
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  error: { color: theme.colors.danger, marginBottom: theme.spacing.sm },
  save: { marginBottom: theme.spacing.lg },
  saveWithSignIn: { marginBottom: theme.spacing.md },
  orWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
    minHeight: 24,
  },
  orLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
  },
  orLabel: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.sm,
  },
  signInRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  signInText: { ...theme.typography.body, color: theme.colors.text.secondary },
});
