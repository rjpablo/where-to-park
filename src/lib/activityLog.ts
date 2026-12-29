import { Platform } from 'react-native';
import {
  activityPlatform,
  normalizeLocationId,
  normalizeSource,
  sanitizeMetadata,
  type ActivityPayload,
  type ActivityType,
} from './activity';
import { activityLogStored } from './activityLogging';
import { getDeviceId } from './deviceId';
import { supabase } from './supabase';

/**
 * Fire-and-forget user activity logger (migration 0117).
 * Never throws and never blocks UI; safe for both guests (via wtp-device-id) and
 * signed-in users (server reads auth.uid()).
 */
/** Resolves true when the server stored the event. A turned-off type is not stored. */
export async function logActivityResult(
  type: ActivityType,
  payload: ActivityPayload = {}
): Promise<boolean> {
  try {
    const deviceId = await getDeviceId();
    const web = Platform.OS === 'web' && typeof navigator !== 'undefined';
    const { data, error } = await supabase.rpc('log_user_activity', {
      p_activity_type: type,
      p_location_id: normalizeLocationId(payload.locationId),
      p_device_id: deviceId,
      p_platform: activityPlatform(
        Platform.OS,
        web ? navigator.userAgent : null,
        web ? navigator.maxTouchPoints : null
      ),
      p_source: normalizeSource(payload.source),
      p_metadata: sanitizeMetadata(payload.metadata),
    });
    if (error) return false;
    return activityLogStored(data);
  } catch {
    return false;
  }
}

export function logActivity(type: ActivityType, payload: ActivityPayload = {}): void {
  void logActivityResult(type, payload);
}
