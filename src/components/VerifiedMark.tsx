import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../lib/theme';

/** Blue circle with a white check, beside a verified listing's name. */
export function VerifiedMark({ testID }: { testID?: string }) {
  return (
    <View style={styles.mark} accessibilityLabel="Verified" testID={testID}>
      <Ionicons name="checkmark" size={14} color={theme.colors.text.inverse} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
