import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { paymentReceiptUrl } from '../lib/paymentReceipt';
import { paymentProofPath } from '../lib/sessionDetail';
import { theme } from '../lib/theme';

function useReceiptUrl(path: string | null | undefined) {
  const [url, setUrl] = React.useState<string | null>(null);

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

  return url;
}

function ReceiptModal({
  url,
  open,
  onClose,
  testID,
}: {
  url: string | null;
  open: boolean;
  onClose: () => void;
  testID: string;
}) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.fullBackdrop} onPress={onClose} testID={`${testID}-full`}>
        {url ? <Image source={{ uri: url }} style={styles.full} resizeMode="contain" /> : null}
      </Pressable>
    </Modal>
  );
}

/** Thumbnail of a payment receipt. Tap opens it fullscreen. */
export function PaymentReceiptThumb({
  path,
  testID = 'payment-receipt',
}: {
  path: string | null | undefined;
  testID?: string;
}) {
  const url = useReceiptUrl(path);
  const [open, setOpen] = React.useState(false);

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
      <ReceiptModal url={url} open={open} onClose={() => setOpen(false)} testID={testID} />
    </View>
  );
}

/** Opens the attached proof of payment. Hidden when the payment has no photo. */
export function PaymentProofLink({
  path,
  testID = 'payment-proof-link',
}: {
  path: string | null | undefined;
  testID?: string;
}) {
  const proof = paymentProofPath(path);
  const url = useReceiptUrl(proof);
  const [open, setOpen] = React.useState(false);

  if (!proof) return null;

  return (
    <>
      <TouchableOpacity
        onPress={() => url && setOpen(true)}
        accessibilityRole="link"
        accessibilityLabel="See proof of payment"
        testID={testID}
      >
        <Text style={styles.link}>see proof</Text>
      </TouchableOpacity>
      <ReceiptModal url={url} open={open} onClose={() => setOpen(false)} testID={testID} />
    </>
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
  link: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  fullBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  full: { width: '100%', height: '100%' },
});
