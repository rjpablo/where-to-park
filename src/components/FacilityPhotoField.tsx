import React from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
              {index === 0 ? (
                <Text style={styles.cover} testID={`${testID}-cover`}>
                  Cover
                </Text>
              ) : null}
              <Pressable
                onPress={() => onChange(removeListingPhoto(photos, photo.key))}
                accessibilityRole="button"
                accessibilityLabel={index === 0 ? 'Remove cover photo' : 'Remove photo'}
                testID={`${testID}-remove-${index}`}
              >
                <Text style={styles.remove}>Remove</Text>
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
  },
  preview: {
    width: 160,
    height: 120,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
  },
  cover: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.primary,
    marginTop: theme.spacing.xs,
  },
  remove: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginTop: theme.spacing.xs,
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
