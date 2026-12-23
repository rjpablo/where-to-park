import { supabase } from './supabase';

const SIGNED_URL_TTL_S = 60 * 10;

/** Signed URL for a private receipt, or a data URL from the blob fallback. */
export async function paymentReceiptUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data: signed, error: signError } = await supabase.storage
    .from('payment-receipts')
    .createSignedUrl(path, SIGNED_URL_TTL_S);
  if (!signError && signed?.signedUrl) return signed.signedUrl;
  const { data: blob } = await supabase.rpc('get_payment_receipt', { p_path: path });
  if (blob?.base64) {
    return `data:${blob.content_type || 'image/jpeg'};base64,${blob.base64}`;
  }
  return null;
}
