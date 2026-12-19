import { Platform } from 'react-native';
import {
  normalizeLocationId,
  normalizePlatform,
  normalizeSource,
  sanitizeMetadata,
  type ActivityPayload,
  type ActivityType,
} from './activity';
import { getDeviceId } from './deviceId';
import { supabase } from './supabase';

/**
 * Fire-and-forget user activity logger (migration 0117).
 * Never throws and never blocks UI; safe for both guests (via wtp-device-id) and
 * signed-in users (server reads auth.uid()).
 */
/** Resolves true when the server accepted the event (including a deduplicated one). */
export async function logActivityResult(
  type: ActivityType,
  payload: ActivityPayload = {}
): Promise<boolean> {
  try {
    const deviceId = await getDeviceId();
    const { data, error } = await supabase.rpc('log_user_activity', {
      p_activity_type: type,
      p_location_id: normalizeLocationId(payload.locationId),
      p_device_id: deviceId,
      p_platform: normalizePlatform(Platform.OS),
      p_source: normalizeSource(payload.source),
      p_metadata: sanitizeMetadata(payload.metadata),
    });
    if (error) return false;
    return (data as { ok?: boolean } | null)?.ok === true;
  } catch {
    return false;
  }
}

export function logActivity(type: ActivityType, payload: ActivityPayload = {}): void {
  void logActivityResult(type, payload);
}
