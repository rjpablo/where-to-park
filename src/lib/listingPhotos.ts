import type { ProcessedImage } from '../utils/processImage';

/** A listing can show this many of the operator's own photos. */
export const MAX_LISTING_PHOTOS = 8;

export type ListingPhotoDraft = {
  key: string;
  uri: string;
  base64: string;
  contentType: string;
  filename: string;
  savedId?: string;
  savedPath?: string;
};

export function listingPhotoRoom(count: number, max = MAX_LISTING_PHOTOS): number {
  return Math.max(0, max - count);
}

/** Cover first, then the rest in their existing order. */
export function orderListingPhotos<T extends { is_cover?: boolean | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(!!b.is_cover) - Number(!!a.is_cover));
}

export function listingPhotoDrafts(
  images: ProcessedImage[],
  startIndex: number,
  now = Date.now()
): ListingPhotoDraft[] {
  return images.map((image, i) => ({
    key: `new-${now}-${startIndex + i}`,
    uri: image.uri,
    base64: image.base64,
    contentType: image.contentType,
    filename: `facility-${now}-${startIndex + i + 1}.jpg`,
  }));
}

/** Append new photos until the listing is full. `dropped` is how many did not fit. */
export function appendListingPhotos(
  current: ListingPhotoDraft[],
  images: ProcessedImage[],
  now = Date.now()
): { photos: ListingPhotoDraft[]; dropped: number } {
  const room = listingPhotoRoom(current.length);
  const taken = images.slice(0, room);
  return {
    photos: [...current, ...listingPhotoDrafts(taken, current.length, now)],
    dropped: images.length - taken.length,
  };
}

export function removeListingPhoto(photos: ListingPhotoDraft[], key: string): ListingPhotoDraft[] {
  return photos.filter((photo) => photo.key !== key);
}

/** Saved photos that are no longer in the form, so the save can delete them. */
export function removedListingPhotos(
  initial: { id: string; path: string }[],
  current: ListingPhotoDraft[]
): { id: string; path: string }[] {
  const kept = new Set(current.map((photo) => photo.savedId).filter((id): id is string => !!id));
  return initial.filter((photo) => !kept.has(photo.id));
}

export type ListingPhotoUpload = {
  filename: string;
  base64: string;
  contentType: string;
  isCover: boolean;
};

/** New files to upload. The first photo in the list is the cover. */
export function listingPhotoUploads(photos: ListingPhotoDraft[]): ListingPhotoUpload[] {
  return photos.flatMap((photo, index) =>
    photo.base64
      ? [
          {
            filename: photo.filename,
            base64: photo.base64,
            contentType: photo.contentType,
            isCover: index === 0,
          },
        ]
      : []
  );
}

/** Saved id of the first photo when it is already stored. A new first photo sets the cover on upload. */
export function listingCoverId(photos: ListingPhotoDraft[]): string | null {
  const first = photos[0];
  if (!first?.savedId || first.base64) return null;
  return first.savedId;
}
