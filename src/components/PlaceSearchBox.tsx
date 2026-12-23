import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getGeocoder, type PlaceSuggestion } from '../lib/geocoding';
import { LOCATE_BUTTON_SIZE } from './map/LocateButton';
import {
  loadRecentPlaceSearches,
  saveRecentPlaceSearch,
} from '../lib/recentPlaceSearches';
import type { Coordinate } from './map/types';
import { theme } from '../lib/theme';

type Props = {
  /** Bias suggestions towards this point (the current map centre). */
  near?: Coordinate;
  /**
   * Place name from outside the box (a shared link, or the name resolved after
   * Search this area). Undefined leaves the field alone. Null clears it.
   */
  label?: string | null;
  onSelect: (place: PlaceSuggestion, fromRecent?: boolean) => void;
  onClear?: () => void;
  /** Called when the suggestions list opens or closes. */
  onSuggestionsVisibleChange?: (visible: boolean) => void;
  /** Extra style for the field itself. Suggestions stay fully opaque. */
  boxStyle?: StyleProp<ViewStyle>;
  /**
   * When set, a field that is not focused is a circle with only the search icon.
   * Tapping the circle focuses the field and opens the full box. The pin picker
   * leaves this off so its search stays the full box.
   */
  collapseWhenIdle?: boolean;
};

/** Map place search with debounced as-you-type suggestions. */
export function PlaceSearchBox({
  near,
  label,
  onSelect,
  onClear,
  onSuggestionsVisibleChange,
  boxStyle,
  collapseWhenIdle = false,
}: Props) {
  const geocoder = getGeocoder();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const nearRef = useRef(near);
  nearRef.current = near;
  // The text shown after picking a place should not trigger another lookup.
  const skipNext = useRef(false);
  const labelApplied = useRef(false);
  const inputRef = useRef<TextInput>(null);
  // True from focus until a real blur settles. An outside place name must not
  // replace the text (and restart the keyboard) while the user is typing.
  const focusedRef = useRef(false);
  const queryRef = useRef('');
  queryRef.current = query;
  const labelRef = useRef(label);
  labelRef.current = label;
  // While true the field cannot take focus, which is what actually hides the
  // Android keyboard after a suggestion tap (blur alone leaves it focused).
  const [lockInput, setLockInput] = useState(false);
  // Recent picks on this device, shown while the empty field has focus.
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<PlaceSuggestion[]>([]);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    void loadRecentPlaceSearches().then((list) => {
      if (alive) setRecent(list);
    });
    return () => {
      alive = false;
      if (blurTimer.current) clearTimeout(blurTimer.current);
    };
  }, []);
  const releaseFocus = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (releaseFocus.current) clearTimeout(releaseFocus.current);
    },
    []
  );

  const closeKeyboard = () => {
    try {
      const state = TextInput.State;
      const focused = state?.currentlyFocusedInput?.();
      if (focused) state.blurTextInput?.(focused);
    } catch {
      // The web field has no native focus handle.
    }
    inputRef.current?.blur();
    Keyboard.dismiss();
  };

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const q = query.trim();
    if (q.length < geocoder.minQueryLength) {
      setSuggestions([]);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await geocoder.suggest(q, {
          near: nearRef.current,
          signal: controller.signal,
        });
        setSuggestions(results);
        setOpen(true);
      } catch (err: any) {
        if (err?.name !== 'AbortError') setError('Could not search places');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, geocoder.debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, geocoder]);

  // Applied after the query effect so filling the name does not start a lookup.
  // The first empty label is the field's own starting state and is left alone.
  useEffect(() => {
    if (label === undefined) return;
    if (!labelApplied.current && !label) return;
    if (focusedRef.current) return;
    labelApplied.current = true;
    skipNext.current = true;
    setQuery(label ?? '');
    setSuggestions([]);
    setOpen(false);
    setError(null);
  }, [label]);

  const pick = (place: PlaceSuggestion, fromRecent = false) => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    setFocused(false);
    void saveRecentPlaceSearch(place).then(setRecent);
    setLockInput(true);
    skipNext.current = true;
    setQuery(place.name);
    setSuggestions([]);
    setOpen(false);
    onSelect(place, fromRecent);
    closeKeyboard();
    // The name update can focus the field again. Blur after that paint, then
    // let the field be typed in once the keyboard is gone.
    if (releaseFocus.current) clearTimeout(releaseFocus.current);
    releaseFocus.current = setTimeout(() => {
      closeKeyboard();
      setLockInput(false);
    }, 80);
  };

  const clear = () => {
    // The X takes focus on the web and then disappears with the text, which
    // left the field unfocused. Put focus back so typing continues and the
    // recent searches show.
    if (blurTimer.current) clearTimeout(blurTimer.current);
    focusedRef.current = true;
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    setError(null);
    onClear?.();
    inputRef.current?.focus();
    setFocused(true);
    void loadRecentPlaceSearches().then(setRecent);
  };

  const showList = open && query.trim().length >= geocoder.minQueryLength;
  const listVisible = showList && (suggestions.length > 0 || !!error || !loading);
  const recentVisible = focused && !showList && query.trim() === '' && recent.length > 0;
  useEffect(() => {
    onSuggestionsVisibleChange?.(listVisible || recentVisible);
  }, [listVisible, recentVisible, onSuggestionsVisibleChange]);

  const listOpen = listVisible || recentVisible;
  const collapsed = collapseWhenIdle && !focused;

  return (
    <View
      style={[styles.wrap, collapsed && styles.wrapCollapsed]}
      testID="place-search"
      collapsable={false}
    >
      <View
        style={[
          styles.box,
          collapsed && styles.boxCollapsed,
          boxStyle,
          collapseWhenIdle && (collapsed ? styles.boxIdle : styles.boxFocused),
        ]}
        collapsable={false}
      >
        {collapsed ? (
          <TouchableOpacity
            style={styles.collapsedHit}
            focusable={false}
            onPress={() => {
              // Open the box from the tap itself. Focusing the tiny field does not
              // always report focus, and the circle would stay on screen.
              if (blurTimer.current) clearTimeout(blurTimer.current);
              focusedRef.current = true;
              setFocused(true);
              inputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel="Search a place or address"
            testID="place-search-collapsed"
          >
            <Text style={styles.icon}>⌕</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.icon}>⌕</Text>
        )}
        <TextInput
          ref={inputRef}
          style={[styles.input, collapsed && styles.inputHidden]}
          pointerEvents={collapsed ? 'none' : 'auto'}
          accessibilityElementsHidden={collapsed}
          importantForAccessibility={collapsed ? 'no-hide-descendants' : 'yes'}
          blurOnSubmit
          editable={!lockInput}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setOpen(true);
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            focusedRef.current = true;
            // Reopen a list that already has matches. An untouched place name
            // has none, and must not show "No places found".
            if (suggestions.length > 0) setOpen(true);
            setFocused(true);
            void loadRecentPlaceSearches().then(setRecent);
          }}
          onBlur={() => {
            // A short delay lets a tap on a suggestion land before the list goes.
            // Closing the keyboard or tapping outside ends the edit after that.
            if (blurTimer.current) clearTimeout(blurTimer.current);
            blurTimer.current = setTimeout(() => {
              focusedRef.current = false;
              setFocused(false);
              setOpen(false);
              const next = labelRef.current;
              if (next && !queryRef.current.trim() && !labelApplied.current) {
                labelApplied.current = true;
                skipNext.current = true;
                setQuery(next);
              }
            }, 150);
          }}
          placeholder="Search a place or address"
          placeholderTextColor={theme.colors.text.tertiary}
          returnKeyType="search"
          onSubmitEditing={() => suggestions[0] && pick(suggestions[0])}
          autoCorrect={false}
          testID="place-search-input"
        />
        {collapsed ? null : (
          <>
            <ActivityIndicator
              size="small"
              color={theme.colors.primary}
              animating={loading}
              style={loading ? styles.spinner : styles.spinnerHidden}
            />
            <TouchableOpacity
              onPress={clear}
              focusable={false}
              disabled={!query}
              accessibilityElementsHidden={!query}
              importantForAccessibility={query ? 'yes' : 'no-hide-descendants'}
              accessibilityLabel="Clear place search"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={query ? undefined : styles.hiddenControl}
              testID="place-search-clear"
            >
              <Text style={styles.clear}>✕</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <View
        style={[styles.list, !listOpen && styles.listClosed]}
        pointerEvents={listOpen ? 'auto' : 'none'}
        testID={listVisible ? 'place-suggestions' : recentVisible ? 'place-recent' : undefined}
        accessibilityElementsHidden={!listOpen}
      >
      {recentVisible ? (
        <>
          {recent.map((s, i) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.item, styles.recentItem, i > 0 && styles.itemBorder]}
              onPress={() => pick(s, true)}
              accessibilityRole="button"
              accessibilityLabel={'Recent search: ' + s.name}
              testID={'place-recent-' + i}
            >
              <Ionicons
                name="time-outline"
                size={20}
                color={theme.colors.text.secondary}
                style={styles.recentIcon}
              />
              <View style={styles.recentText}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {s.name}
                </Text>
                {s.detail ? (
                  <Text style={styles.itemDetail} numberOfLines={1}>
                    {s.detail}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}
        </>
      ) : null}

      {listVisible ? (
        <>
          {error ? <Text style={styles.empty}>{error}</Text> : null}
          {!error && !loading && suggestions.length === 0 ? (
            <Text style={styles.empty}>No places found</Text>
          ) : null}
          {suggestions.map((s, i) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.item, i > 0 && styles.itemBorder]}
              onPress={() => pick(s)}
              testID={`place-suggestion-${i}`}
            >
              <Text style={styles.itemName} numberOfLines={1}>
                {s.name}
              </Text>
              {s.detail ? (
                <Text style={styles.itemDetail} numberOfLines={1}>
                  {s.detail}
                </Text>
              ) : null}
            </TouchableOpacity>
          ))}
          <Text style={styles.attribution}>{geocoder.attribution}</Text>
        </>
      ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the vehicle menu and Search this area. The z-index stays put: changing it
  // while the field is focused closes the keyboard.
  wrap: { width: '100%', zIndex: 2 },
  wrapCollapsed: { width: LOCATE_BUTTON_SIZE, alignSelf: 'flex-start' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.full,
    minHeight: 46,
    ...theme.shadows.md,
  },
  boxCollapsed: {
    width: LOCATE_BUTTON_SIZE,
    height: LOCATE_BUTTON_SIZE,
    minHeight: LOCATE_BUTTON_SIZE,
    paddingHorizontal: 0,
    gap: 0,
    justifyContent: 'center',
  },
  boxIdle: { opacity: 0.9 },
  boxFocused: { opacity: 1 },
  collapsedHit: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.full,
  },
  icon: { fontSize: 18, color: theme.colors.text.secondary },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.text.primary,
  },
  inputHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    paddingVertical: 0,
    flex: 0,
  },
  clear: { fontSize: 16, color: theme.colors.text.secondary, paddingHorizontal: 4 },
  spinner: {},
  spinnerHidden: { width: 0, height: 0, opacity: 0 },
  hiddenControl: { width: 0, height: 0, opacity: 0, overflow: 'hidden' },
  list: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: theme.spacing.xs,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.md,
    zIndex: 3,
    elevation: 8,
  },
  listClosed: { opacity: 0, height: 0 },
  item: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  recentItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  recentIcon: { width: 22, textAlign: 'center' },
  recentText: { flex: 1 },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  itemName: { ...theme.typography.body, fontWeight: '600' },
  itemDetail: { ...theme.typography.caption, color: theme.colors.text.secondary },
  empty: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    padding: theme.spacing.md,
  },
  attribution: {
    ...theme.typography.caption,
    fontSize: 10,
    color: theme.colors.text.tertiary,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    textAlign: 'right',
  },
});
