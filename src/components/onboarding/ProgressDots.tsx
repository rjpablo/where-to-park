import React from 'react';
import { StyleSheet, View } from 'react-native';
import { theme } from '../../lib/theme';

export function ProgressDots({ count, index }: { count: number; index: number }) {
  return (
    <View
      style={styles.row}
      testID="onboarding-dots"
      accessible
      accessibilityLabel={`Screen ${index + 1} of ${count}`}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, i === index && styles.active]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.borderDark },
  active: { width: 22, backgroundColor: theme.colors.primary },
});
