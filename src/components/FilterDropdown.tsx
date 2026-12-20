import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { DropdownOption } from '../lib/searchFilters';
import { theme } from '../lib/theme';

type Option<T extends string> = DropdownOption<T> & {
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
};

type Common<T extends string> = {
  /** Menu title and screen-reader name, e.g. 'Vehicle'. */
  label: string;
  /** Show the label before the value on the chip ('Maps app: Google Maps'). Off for the
   *  search filters, whose option text says what they are ('All vehicles', 'Car'). */
  showLabel?: boolean;
  options: Option<T>[];
  /** Fill the chip when a non-'All' value is picked (filters); off for settings. */
  highlightActive?: boolean;
  testID?: string;
  /** Extra chip style (e.g. full width for long options). */
  style?: StyleProp<ViewStyle>;
  /** Keep the selected look even when no value is chosen. */
  filled?: boolean;
  /** Shown at the bottom of the menu. The vehicle menu uses it to open Vehicles. */
  onEdit?: () => void;
  /** Chip text when every option is selected (multi-select). */
  allLabel?: string;
  /** Chip text when nothing is selected (multi-select). */
  emptyLabel?: string;
};

type SingleProps<T extends string> = Common<T> & {
  multiple?: false;
  value: T | null;
  onChange: (value: T | null) => void;
};

type MultiProps<T extends string> = Common<T> & {
  multiple: true;
  values: T[];
  onChangeMany: (values: T[]) => void;
};

type Props<T extends string> = SingleProps<T> | MultiProps<T>;

function choiceValues<T extends string>(options: Option<T>[]): T[] {
  return options.map((o) => o.value).filter((v): v is T => v != null);
}

/** Chip that opens a list of options (filters: 'All' = no filter; also used for settings). */
export function FilterDropdown<T extends string>(props: Props<T>) {
  const {
    label,
    showLabel = true,
    options,
    highlightActive = true,
    testID,
    style,
    filled = false,
    onEdit,
    allLabel = 'All',
    emptyLabel = 'None',
  } = props;
  const multiple = props.multiple === true;
  const many = props.multiple === true ? props : null;
  const [open, setOpen] = React.useState(false);
  // Multi-select edits stay here until the menu closes, so the list does not
  // reload on every toggle.
  const [draft, setDraft] = React.useState<T[] | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const listMaxHeight = Math.max(160, Math.round(windowHeight * 0.55));
  const choices = choiceValues(options);
  const committed = multiple && many ? many.values : [];
  const selectedValues = multiple ? (draft ?? committed) : [];
  const selectedSet = new Set(selectedValues);
  const allSelected = multiple && choices.length > 0 && choices.every((v) => selectedSet.has(v));
  // No options yet (still loading): an empty chip instead of a crash.
  const single = !multiple ? props : null;
  const current =
    options.find((o) => o.value === single?.value) ?? options[0] ?? { label: '' };
  const one =
    multiple && selectedValues.length === 1
      ? options.find((o) => o.value === selectedValues[0])
      : null;
  const chipLabel = multiple
    ? allSelected
      ? allLabel
      : selectedValues.length === 0
        ? emptyLabel
        : one
          ? one.label
          : `${selectedValues.length} selected`
    : current.label;
  const active =
    filled ||
    (multiple ? highlightActive && !allSelected : highlightActive && single?.value != null);

  const replaceDraft = (values: T[]) => {
    const chosen = new Set(values);
    setDraft(choices.filter((v) => chosen.has(v)));
  };

  const openMenu = () => {
    if (many) replaceDraft(many.values);
    setOpen(true);
  };

  const closeMenu = () => {
    setOpen(false);
    if (many && draft !== null) {
      const chosen = new Set(committed);
      const previous = choices.filter((v) => chosen.has(v));
      const same =
        draft.length === previous.length &&
        draft.every((value, index) => value === previous[index]);
      if (!same) many.onChangeMany(draft);
    }
    setDraft(null);
  };

  const toggle = (value: T) => {
    if (!multiple) return;
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    replaceDraft([...next]);
  };

  return (
    <>
      <TouchableOpacity
        style={[styles.chip, active && styles.chipActive, style]}
        onPress={openMenu}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chipLabel}. Change`}
        testID={testID}
      >
        {!multiple && current.icon ? (
          <MaterialCommunityIcons
            name={current.icon}
            size={16}
            color={active ? theme.colors.text.inverse : theme.colors.text.primary}
          />
        ) : null}
        <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
          {showLabel ? `${label}: ` : ''}
          {chipLabel} ▾
        </Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={closeMenu}>
        <View style={styles.backdrop}>
          <Pressable
            style={styles.backdropTap}
            onPress={closeMenu}
            accessibilityLabel="Close"
          />
          <View style={styles.menu} testID={testID ? `${testID}-menu` : undefined}>
            <Text style={styles.menuTitle}>{label}</Text>
            {multiple ? (
              <View style={styles.bulkRow}>
                <TouchableOpacity
                  onPress={() => replaceDraft(choices)}
                  accessibilityRole="button"
                  accessibilityLabel="Select all"
                  testID={testID ? `${testID}-select-all` : undefined}
                >
                  <Text style={styles.bulkText}>Select all</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => replaceDraft([])}
                  accessibilityRole="button"
                  accessibilityLabel="Deselect all"
                  testID={testID ? `${testID}-deselect-all` : undefined}
                >
                  <Text style={styles.bulkText}>Deselect all</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <ScrollView
              style={{ maxHeight: listMaxHeight }}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {options.map((o) => {
                const selected = multiple
                  ? o.value != null && selectedSet.has(o.value)
                  : o.value === single?.value;
                return (
                  <TouchableOpacity
                    key={o.value ?? 'all'}
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => {
                      if (multiple) {
                        if (o.value != null) toggle(o.value);
                        return;
                      }
                      setOpen(false);
                      if (!selected && single) single.onChange(o.value);
                    }}
                    accessibilityRole={multiple ? 'checkbox' : 'menuitem'}
                    accessibilityState={{ selected, checked: multiple ? selected : undefined }}
                    testID={testID ? `${testID}-option-${o.value ?? 'all'}` : undefined}
                  >
                    {o.icon ? (
                      <MaterialCommunityIcons
                        name={o.icon}
                        size={18}
                        color={selected ? theme.colors.primary : theme.colors.text.primary}
                        style={styles.optionIcon}
                      />
                    ) : null}
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                      {o.label}
                    </Text>
                    {selected ? <Text style={styles.check}>✓</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {onEdit ? (
              <TouchableOpacity
                style={styles.edit}
                onPress={() => {
                  closeMenu();
                  onEdit();
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit vehicles"
                testID={testID ? `${testID}-edit` : undefined}
              >
                <Ionicons name="pencil" size={18} color={theme.colors.primary} />
                <Text style={styles.editText}>edit vehicles</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    maxWidth: 200,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { ...theme.typography.bodySmall },
  chipTextActive: { color: theme.colors.text.inverse },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    padding: theme.spacing.xl,
  },
  backdropTap: { ...StyleSheet.absoluteFillObject },
  bulkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  bulkText: { ...theme.typography.bodySmall, color: theme.colors.primary, fontWeight: '600' },
  menu: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.sm,
    ...theme.shadows.lg,
  },
  menuTitle: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    fontWeight: '700',
    textTransform: 'uppercase',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
  },
  optionSelected: { backgroundColor: theme.colors.surfaceDark },
  optionIcon: { marginRight: theme.spacing.sm },
  optionText: { ...theme.typography.body, flex: 1 },
  optionTextSelected: { fontWeight: '700', color: theme.colors.primary },
  check: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '700' },
  edit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    marginTop: theme.spacing.xs,
    paddingVertical: 14,
  },
  editText: { ...theme.typography.body, fontWeight: '600', color: theme.colors.primary },
});
