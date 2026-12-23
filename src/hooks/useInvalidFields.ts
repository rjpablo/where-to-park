import React from 'react';
import { ScrollView, TextInput, View, type StyleProp, type TextStyle } from 'react-native';
import type { ListingFieldId } from '../lib/listingForm';
import { theme } from '../lib/theme';

/** Tracks which listing fields failed, so the form can outline them and move to the first. */
export function useInvalidFields() {
  const scrollRef = React.useRef<ScrollView | null>(null);
  const contentRef = React.useRef<View | null>(null);
  const inputs = React.useRef<Partial<Record<ListingFieldId, TextInput | null>>>({});
  const boxes = React.useRef<Partial<Record<ListingFieldId, View | null>>>({});
  const [invalid, setInvalid] = React.useState<ListingFieldId[]>([]);

  const reveal = React.useCallback((field: ListingFieldId) => {
    const box = boxes.current[field];
    const content = contentRef.current;
    const focus = () => inputs.current[field]?.focus();
    if (!box || !content || !scrollRef.current) {
      focus();
      return;
    }
    box.measureLayout(
      content,
      (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
        focus();
      },
      focus
    );
  }, []);

  const show = React.useCallback(
    (fields: ListingFieldId[]) => {
      setInvalid(fields);
      const first = fields[0];
      if (first) setTimeout(() => reveal(first), 50);
    },
    [reveal]
  );

  const clear = React.useCallback((field: ListingFieldId) => {
    setInvalid((current) => current.filter((id) => id !== field));
  }, []);

  const inputStyle = React.useCallback(
    (field: ListingFieldId, base: StyleProp<TextStyle>, extra?: StyleProp<TextStyle>) => [
      base,
      extra,
      invalid.includes(field) ? { borderColor: theme.colors.danger, borderWidth: 2 } : null,
    ],
    [invalid]
  );

  return {
    scrollRef,
    contentRef,
    invalid,
    show,
    clear,
    reveal,
    inputStyle,
    bindBox: (field: ListingFieldId) => (node: View | null) => {
      boxes.current[field] = node;
    },
    bindInput: (field: ListingFieldId) => (node: TextInput | null) => {
      inputs.current[field] = node;
    },
  };
}
