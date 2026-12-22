import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { paymentReceiptUrl } from '../lib/paymentReceipt';
import { theme } from '../lib/theme';

/** Thumbnail of a payment receipt. Tap opens it fullscreen. */
export function PaymentReceiptThumb({
  path,
  testID = 'payment-receipt',
}: {
  path: string | null | undefined;
  testID?: string;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    setUrl(null);
    if (!path) return;
    paymentReceiptUrl(path).then((next) => {
      if (live) setUrl(next);
    });
    return () => {
      live = false;
    };
  }, [path]);

  if (!path) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Proof of payment</Text>
      <TouchableOpacity
        onPress={() => url && setOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel="Open proof of payment"
        testID={testID}
      >
        {url ? (
          <Image source={{ uri: url }} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.placeholder]} />
        )}
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.fullBackdrop}
          onPress={() => setOpen(false)}
          testID={`${testID}-full`}
        >
          {url ? <Image source={{ uri: url }} style={styles.full} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12 },
  label: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  thumb: {
    width: 96,
    height: 96,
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
