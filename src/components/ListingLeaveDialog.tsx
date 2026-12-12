import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { LISTING_LEAVE_BODY, LISTING_LEAVE_TITLE } from '../lib/listingLeave';
import { theme } from '../lib/theme';
import { Button } from './Button';

export function ListingLeaveDialog({
  visible,
  onStay,
  onLeave,
}: {
  visible: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} testID="listing-leave-dialog">
          <Text style={styles.title}>{LISTING_LEAVE_TITLE}</Text>
          <Text style={styles.body}>{LISTING_LEAVE_BODY}</Text>
          <Button title="Leave" variant="danger" onPress={onLeave} testID="listing-leave-confirm" />
          <Button title="Stay" variant="outline" onPress={onStay} testID="listing-leave-stay" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  dialog: {
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  title: { ...theme.typography.h3 },
  body: { ...theme.typography.body, color: theme.colors.text.secondary },
});
