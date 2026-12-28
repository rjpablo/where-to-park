import { bytesForStorageUpload } from './base64';
import { getSupabaseUrl, isLocalSupabaseUrl } from './env';
import { listingCoverId, listingPhotoUploads, type ListingPhotoDraft } from './listingPhotos';
import { supabase } from './supabase';

export const PHOTO_UPLOAD_ERROR =
  'Could not upload the photo. Your listing was saved — you can retry the photo.';
export const PHOTO_READ_ERROR = 'Could not read the photo. Try another image.';

export function sanitizeStorageFilename(name: string, fallback = 'photo.jpg'): string {
  const trimmed = (name || fallback).trim() || fallback;
  return trimmed.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function locationPhotoPublicUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const path = storagePath.replace(/^location-photos\//, '').replace(/^\//, '');
  const base = getSupabaseUrl();
  if (!base || !path) return null;
  return `${base}/storage/v1/object/public/location-photos/${path}`;
}

export function paymentOptionQrUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const path = storagePath.replace(/^payment-option-qr\//, '').replace(/^\//, '');
  const base = getSupabaseUrl();
  if (!base || !path) return null;
  return `${base}/storage/v1/object/public/payment-option-qr/${path}`;
}

export function customAdImageUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const path = storagePath.replace(/^custom-ad-images\//, '').replace(/^\//, '');
  const base = getSupabaseUrl();
  if (!base || !path) return null;
  return `${base}/storage/v1/object/public/custom-ad-images/${path}`;
}

async function uploadToBucket(
  bucket:
    | 'chat-images'
    | 'location-photos'
    | 'review-photos'
    | 'contact-images'
    | 'payment-receipts'
    | 'payment-option-qr'
    | 'custom-ad-images',
  path: string,
  base64: string,
  contentType: string,
  upsert = true
): Promise<{ error: Error | null }> {
  let body: ArrayBuffer;
  try {
    body = bytesForStorageUpload(base64);
  } catch {
    return { error: new Error(PHOTO_READ_ERROR) };
  }
  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    contentType: contentType || 'image/jpeg',
    upsert,
  });
  return { error: error ? new Error(error.message) : null };
}

export async function uploadChatImage(args: {
  threadId: string;
  filename: string;
  base64: string;
  contentType: string;
}): Promise<{ error?: string }> {
  const filename = sanitizeStorageFilename(args.filename);
  const path = `${args.threadId}/${filename}`;
  const uploaded = await uploadToBucket('chat-images', path, args.base64, args.contentType);
  if (!uploaded.error) {
    const { data, error } = await supabase.rpc('register_chat_image', {
      p_thread_id: args.threadId,
      p_filename: filename,
      p_content_type: args.contentType,
    });
    if (error || data?.error) return { error: error?.message || String(data?.error) };
    return {};
  }

  const { data, error } = await supabase.rpc('put_chat_image', {
    p_thread_id: args.threadId,
    p_filename: filename,
    p_bytes_base64: args.base64,
    p_content_type: args.contentType,
  });
  if (error || data?.error) {
    return {
      error:
        error?.message ||
        String(data?.error) ||
        (isLocalSupabaseUrl()
          ? 'Local Storage is not available on the proxy'
          : 'Could not send the photo. Try another image.'),
    };
  }
  return {};
}

export async function uploadPaymentOptionQr(args: {
  optionId: string;
  base64: string;
  contentType: string;
}): Promise<{ error?: string; path?: string }> {
  const path = `${args.optionId}/qr.jpg`;
  const uploaded = await uploadToBucket('payment-option-qr', path, args.base64, args.contentType);
  if (uploaded.error) {
    return { error: uploaded.error.message || 'Could not upload the QR code. Try another image.' };
  }
  return { path };
}

export async function uploadCustomAdImage(args: {
  adId: string;
  base64: string;
  contentType: string;
}): Promise<{ error?: string; path?: string }> {
  const path = `${args.adId}/image.jpg`;
  const uploaded = await uploadToBucket('custom-ad-images', path, args.base64, args.contentType);
  if (uploaded.error) {
    return { error: uploaded.error.message || 'Could not upload the image. Try another image.' };
  }
  return { path };
}

export async function uploadPaymentReceipt(args: {
  sessionId: string;
  filename: string;
  base64: string;
  contentType: string;
}): Promise<{ error?: string; path?: string }> {
  const filename = sanitizeStorageFilename(args.filename, 'receipt.jpg');
  const path = `${args.sessionId}/${filename}`;
  const uploaded = await uploadToBucket('payment-receipts', path, args.base64, args.contentType);
  if (!uploaded.error) {
    const { data, error } = await supabase.rpc('submit_reservation_payment', {
      p_session_id: args.sessionId,
      p_filename: filename,
      p_content_type: args.contentType,
    });
    if (error || data?.error) return { error: error?.message || String(data?.error) };
    return { path: data?.path || path };
  }

  const { data, error } = await supabase.rpc('put_payment_receipt', {
    p_session_id: args.sessionId,
    p_filename: filename,
    p_bytes_base64: args.base64,
    p_content_type: args.contentType,
  });
  if (error || data?.error) {
    return {
      error:
        error?.message ||
        String(data?.error) ||
        (isLocalSupabaseUrl()
          ? 'Local Storage is not available on the proxy'
          : 'Could not upload the receipt. Try another image.'),
    };
  }
  return { path: data?.path || path };
}

export async function uploadLocationPhoto(args: {
  locationId: string;
  filename: string;
  base64?: string | null;
  contentType?: string;
  isCover?: boolean;
  caption?: string | null;
}): Promise<{ error?: string; storagePath?: string; photoId?: string }> {
  const filename = sanitizeStorageFilename(args.filename, 'facility.jpg');
  const path = `${args.locationId}/${filename}`;

  if (!args.base64 || args.base64.length <= 8) {
    return { error: PHOTO_READ_ERROR };
  }

  const uploaded = await uploadToBucket(
    'location-photos',
    path,
    args.base64,
    args.contentType || 'image/jpeg'
  );
  if (uploaded.error) {
    return { error: PHOTO_UPLOAD_ERROR };
  }

  const { data, error } = await supabase.rpc('put_location_photo', {
    p_location_id: args.locationId,
    p_filename: filename,
    p_is_cover: args.isCover !== false,
    p_caption: args.caption ?? null,
  });
  if (error || data?.error) return { error: PHOTO_UPLOAD_ERROR };
  return { storagePath: data?.storage_path || path, photoId: data?.photo_id as string | undefined };
}

/** Public URL of a review photo (bucket review-photos is public). */
export function reviewPhotoPublicUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const path = storagePath.replace(/^review-photos\//, '').replace(/^\//, '');
  const base = getSupabaseUrl();
  if (!base || !path) return null;
  return `${base}/storage/v1/object/public/review-photos/${path}`;
}

/**
 * Attach a photo to my review: upload the bytes under '<review_id>/' (Storage RLS:
 * only the review's author), then record it with register_review_photo (author check
 * and the 5-photo default cap).
 */
export async function uploadReviewPhoto(args: {
  reviewId: string;
  filename: string;
  base64: string;
  contentType?: string;
}): Promise<{ error?: string; code?: string }> {
  const filename = sanitizeStorageFilename(args.filename);
  const path = `${args.reviewId}/${filename}`;
  const uploaded = await uploadToBucket(
    'review-photos',
    path,
    args.base64,
    args.contentType || 'image/jpeg'
  );
  if (uploaded.error) return { error: uploaded.error.message };
  const { data, error } = await supabase.rpc('register_review_photo', {
    p_review_id: args.reviewId,
    p_filename: filename,
  });
  if (error || data?.error) {
    // Not recorded (e.g. over the cap): don't leave the file behind.
    await supabase.storage.from('review-photos').remove([path]);
    return { error: error?.message || String(data?.error), code: data?.error };
  }
  return {};
}

/** Remove one of my review's photos (row first, so it leaves the collection, then the file). */
export async function deleteReviewPhoto(photo: {
  id: string;
  storage_path: string;
}): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('review_photos')
    .delete()
    .eq('id', photo.id)
    .select('id');
  if (error) return { error: error.message };
  if (!data?.length) return { error: 'You can only remove photos from your own review' };
  await supabase.storage.from('review-photos').remove([photo.storage_path]);
  return {};
}

/**
 * Contact Us image (0059): private bucket, insert-only for the sender (no upsert:
 * anyone may add up to the declared count within 30 minutes; only admins can read).
 */
export async function uploadContactImage(args: {
  path: string;
  base64: string;
  contentType?: string;
}): Promise<{ error?: string }> {
  const res = await uploadToBucket(
    'contact-images',
    args.path,
    args.base64,
    args.contentType || 'image/jpeg',
    false
  );
  return res.error ? { error: res.error.message } : {};
}

/**
 * Upload new listing photos (the first in the list is the cover), keep an existing
 * first photo as the cover, and delete saved photos the form removed.
 */
export async function applyListingPhotos(
  locationId: string,
  photos: ListingPhotoDraft[],
  removed: { id: string; path: string }[]
): Promise<{ error?: string; photos: ListingPhotoDraft[] }> {
  const next = photos.map((photo) => ({ ...photo }));
  for (const upload of listingPhotoUploads(next)) {
    const index = next.findIndex((photo) => photo.filename === upload.filename && photo.base64);
    const uploaded = await uploadLocationPhoto({
      locationId,
      filename: upload.filename,
      base64: upload.base64,
      contentType: upload.contentType,
      isCover: upload.isCover,
    });
    if (uploaded.error) return { error: uploaded.error, photos: next };
    if (index >= 0) {
      next[index] = {
        ...next[index],
        base64: '',
        savedId: uploaded.photoId || next[index].savedId,
        savedPath: uploaded.storagePath || next[index].savedPath,
      };
    }
  }

  const coverId = listingCoverId(next);
  if (coverId) {
    const { error } = await supabase
      .from('location_photos')
      .update({ is_cover: true })
      .eq('id', coverId);
    if (error) return { error: PHOTO_UPLOAD_ERROR, photos: next };
  }

  for (const photo of removed) {
    const { error } = await supabase.from('location_photos').delete().eq('id', photo.id);
    if (error) return { error: PHOTO_UPLOAD_ERROR, photos: next };
    if (photo.path) {
      await supabase.storage.from('location-photos').remove([photo.path]);
    }
  }

  return { photos: next };
}
