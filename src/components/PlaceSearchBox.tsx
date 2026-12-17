import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getGeocoder, type PlaceSuggestion } from '../lib/geocoding';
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
  /** Called when the suggestions list opens or closes (the search screen lifts the box
   *  above the results sheet while it is open). */
  onSuggestionsVisibleChange?: (visible: boolean) => void;
};

/** Map place search with debounced as-you-type suggestions. */
export function PlaceSearchBox({
  near,
  label,
  onSelect,
  onClear,
  onSuggestionsVisibleChange,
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

  return (
    <View style={styles.wrap} testID="place-search">
      <View style={styles.box}>
        <Text style={styles.icon}>⌕</Text>
        <TextInput
          ref={inputRef}
          style={styles.input}
          blurOnSubmit
          editable={!lockInput}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setOpen(true);
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setOpen(true);
            setFocused(true);
            void loadRecentPlaceSearches().then(setRecent);
          }}
          onBlur={() => {
            // A short delay lets a tap on a recent row land before the list goes.
            if (blurTimer.current) clearTimeout(blurTimer.current);
            blurTimer.current = setTimeout(() => setFocused(false), 150);
          }}
          placeholder="Search a place or address"
          placeholderTextColor={theme.colors.text.tertiary}
          returnKeyType="search"
          onSubmitEditing={() => suggestions[0] && pick(suggestions[0])}
          autoCorrect={false}
          testID="place-search-input"
        />
        {loading ? <ActivityIndicator size="small" color={theme.colors.primary} /> : null}
        {query ? (
          <TouchableOpacity
            onPress={clear}
            focusable={false}
            accessibilityLabel="Clear place search"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            testID="place-search-clear"
          >
            <Text style={styles.clear}>✕</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {recentVisible ? (
        <View style={styles.list} testID="place-recent">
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
        </View>
      ) : null}

      {listVisible ? (
        <View style={styles.list} testID="place-suggestions">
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
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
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
  icon: { fontSize: 18, color: theme.colors.text.secondary },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.text.primary,
  },
  clear: { fontSize: 16, color: theme.colors.text.secondary, paddingHorizontal: 4 },
  list: {
    marginTop: theme.spacing.xs,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.md,
  },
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
