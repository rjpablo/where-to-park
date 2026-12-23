import React from 'react';
import { Image, Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { paymentOptionQrUrl } from '../lib/storageUpload';
import { theme } from '../lib/theme';

/** Small QR thumbnail. Tap opens it fullscreen. */
export function PaymentOptionQr({
  path,
  testID = 'payment-option-qr',
}: {
  path: string | null | undefined;
  testID?: string;
}) {
  const url = paymentOptionQrUrl(path);
  const [open, setOpen] = React.useState(false);

  if (!url) return <View style={[styles.thumb, styles.placeholder]} />;

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel="Open QR code"
        testID={testID}
      >
        <Image source={{ uri: url }} style={styles.thumb} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.fullBackdrop}
          onPress={() => setOpen(false)}
          testID={`${testID}-full`}
        >
          <Image source={{ uri: url }} style={styles.full} resizeMode="contain" />
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  thumb: {
    width: 72,
    height: 72,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
  },
  placeholder: { borderWidth: 1, borderColor: theme.colors.border },
  fullBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  full: { width: '100%', height: '100%' },
});
