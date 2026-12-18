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
export function logActivity(type: ActivityType, payload: ActivityPayload = {}): void {
  void (async () => {
    try {
      const deviceId = await getDeviceId();
      await supabase.rpc('log_user_activity', {
        p_activity_type: type,
        p_location_id: normalizeLocationId(payload.locationId),
        p_device_id: deviceId,
        p_platform: normalizePlatform(Platform.OS),
        p_source: normalizeSource(payload.source),
        p_metadata: sanitizeMetadata(payload.metadata),
      });
    } catch {
      // Activity logging is best-effort and must never disrupt the user.
    }
  })();
}
