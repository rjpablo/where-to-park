import React from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  MAX_LISTING_PHOTOS,
  appendListingPhotos,
  listingPhotoRoom,
  removeListingPhoto,
  type ListingPhotoDraft,
} from '../lib/listingPhotos';
import { theme } from '../lib/theme';
import { pickProcessedImages, processWebFile } from '../utils/processImage';
import { Button } from './Button';

export function FacilityPhotoField({
  photos,
  onChange,
  error,
  testID = 'facility-photo',
}: {
  photos: ListingPhotoDraft[];
  onChange: (photos: ListingPhotoDraft[]) => void;
  error?: string | null;
  testID?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const room = listingPhotoRoom(photos.length);

  const addImages = (
    images: { uri: string; base64: string; contentType: 'image/jpeg'; filename: string }[]
  ) => {
    const next = appendListingPhotos(photos, images);
    onChange(next.photos);
    setLocalError(next.dropped > 0 ? `A listing can have ${MAX_LISTING_PHOTOS} photos.` : null);
  };

  const pickNative = async () => {
    if (room < 1) {
      setLocalError(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      const next = await pickProcessedImages(room);
      if (next.length) addImages(next);
    } catch (err: any) {
      setLocalError(err.message || 'Could not open the photo library');
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = async (event: any) => {
    const files = Array.from((event?.target?.files || []) as FileList);
    event.target.value = '';
    if (!files.length) return;
    if (room < 1) {
      setLocalError(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      const images = [];
      for (const file of files.slice(0, room)) {
        images.push(await processWebFile(file));
      }
      addImages(images);
    } catch (err: any) {
      setLocalError(err.message || 'Could not process photo');
    } finally {
      setBusy(false);
    }
  };

  const message = error || localError;

  return (
    <View>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} testID={`${testID}-list`}>
          {photos.map((photo, index) => (
            <View key={photo.key} style={styles.tile}>
              <Image
                source={{ uri: photo.uri }}
                style={styles.preview}
                testID={index === 0 ? `${testID}-preview` : `${testID}-preview-${index}`}
              />
              <Pressable
                onPress={() => onChange(removeListingPhoto(photos, photo.key))}
                accessibilityRole="button"
                accessibilityLabel="Delete photo"
                style={styles.delete}
                testID={`${testID}-remove-${index}`}
              >
                <Ionicons name="trash" size={14} color="#fff" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.placeholder} testID={`${testID}-empty`}>
          <Text style={styles.placeholderText}>No photos selected</Text>
        </View>
      )}

      {Platform.OS === 'web' ? (
        <input
          type="file"
          accept="image/*"
          multiple
          data-testid={testID}
          onChange={onPickFile}
          style={{ marginTop: 8 }}
        />
      ) : (
        <Button
          title={photos.length ? 'Add photos' : 'Choose photos'}
          icon="add"
          variant="outline"
          onPress={pickNative}
          loading={busy}
          disabled={room < 1}
          testID={testID}
        />
      )}

      <Text style={styles.help}>
        {photos.length
          ? `${photos.length} of ${MAX_LISTING_PHOTOS}. The first photo is the cover.`
          : 'Add up to 8 photos. The first one is the cover.'}
      </Text>

      {message ? (
        <Text style={styles.error} testID={`${testID}-error`}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 160,
    marginRight: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    position: 'relative',
  },
  preview: {
    width: 160,
    height: 120,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
  },
  delete: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    width: '100%',
    height: 120,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.sm,
  },
  placeholderText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
  },
  help: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.sm,
  },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginTop: theme.spacing.sm,
  },
});
