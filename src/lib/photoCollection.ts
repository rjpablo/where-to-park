/** A listing's photo collection: operator photos first, then photos from its reviews. */

export type CollectionRow = {
  id: string;
  source: 'listing' | 'review' | string;
  bucket?: string | null;
  storage_path: string;
  review_id?: string | null;
  source_rank?: number | null;
  cover_rank?: number | null;
  sort_order?: number | null;
  created_at?: string | null;
};

export type CollectionImage = {
  key: string;
  uri: string;
  label?: string | null;
  fromReview: boolean;
  id: string;
  storagePath: string;
};

export const FROM_REVIEW_LABEL = 'From a review';

/** Same order as the view's documented order (in case rows arrive unordered). */
export function sortCollection<T extends CollectionRow>(rows: T[] | null | undefined): T[] {
  const n = (v: number | null | undefined) => v ?? 0;
  return [...(rows ?? [])].sort(
    (a, b) =>
      n(a.source_rank) - n(b.source_rank) ||
      n(a.cover_rank) - n(b.cover_rank) ||
      n(a.sort_order) - n(b.sort_order) ||
      String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
  );
}

/**
 * Carousel images for the collection. `urlFor(source, path)` builds the public URL for
 * the right bucket; rows without a URL are dropped. Review photos carry 'From a review'.
 */
export function collectionImages(
  rows: CollectionRow[] | null | undefined,
  urlFor: (source: string, path: string) => string | null
): CollectionImage[] {
  return sortCollection(rows)
    .map((r) => {
      const fromReview = r.source === 'review';
      return {
        key: `${fromReview ? 'rv' : 'op'}-${r.id}`,
        uri: urlFor(r.source, r.storage_path) || '',
        label: fromReview ? FROM_REVIEW_LABEL : null,
        fromReview,
        id: r.id,
        storagePath: r.storage_path,
      };
    })
    .filter((img) => !!img.uri);
}

/** Owners and managers change the listing's own photos. Review photos stay with the review. */
export function canManageListingPhotos(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'manager';
}

/**
 * Move a listing photo to another listing-photo slot. Review photos stay where they
 * are. Returns the same array when nothing moves.
 */
export function reorderListingPhotos<T extends { fromReview: boolean }>(
  photos: T[],
  from: number,
  to: number
): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= photos.length ||
    to >= photos.length ||
    photos[from].fromReview ||
    photos[to].fromReview
  ) {
    return photos;
  }
  const next = photos.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Grid slot under a point. Coordinates are relative to the grid. Drops past the
 * listing photos land on the last listing photo.
 */
export function photoDropIndex(
  x: number,
  y: number,
  cell: number,
  gap: number,
  columns: number,
  listingCount: number
): number {
  if (listingCount < 1 || cell <= 0 || columns < 1) return -1;
  const stride = cell + gap;
  const col = Math.min(columns - 1, Math.max(0, Math.floor(x / stride)));
  const row = Math.max(0, Math.floor(y / stride));
  return Math.min(listingCount - 1, row * columns + col);
}

/**
 * Swap a listing photo with its neighbor. Review photos stay where they are, and a
 * listing photo cannot move into that group. Returns the same array when nothing moves.
 */
export function moveListingPhoto<T extends { fromReview: boolean }>(
  photos: T[],
  index: number,
  direction: -1 | 1
): T[] {
  const target = index + direction;
  if (
    index < 0 ||
    target < 0 ||
    index >= photos.length ||
    target >= photos.length ||
    photos[index].fromReview ||
    photos[target].fromReview
  ) {
    return photos;
  }
  const next = photos.slice();
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

/** Persist a listing-photo order. The first photo is the cover. */
export function listingPhotoWrites(
  ids: string[]
): { id: string; sortOrder: number; isCover: boolean }[] {
  return ids.map((id, sortOrder) => ({ id, sortOrder, isCover: sortOrder === 0 }));
}
