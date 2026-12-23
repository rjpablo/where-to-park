import { getDeviceId } from './deviceId';
import { supabase } from './supabase';

/** Store a Yes or It was full answer and refresh that listing's last-updated time. */
export async function recordSpotReport(
  locationId: string,
  response: 'yes' | 'full'
): Promise<boolean> {
  try {
    const deviceId = await getDeviceId();
    const { data, error } = await supabase.rpc('record_spot_report', {
      p_location_id: locationId,
      p_device_id: deviceId,
      p_response: response,
    });
    if (error || !data || typeof data !== 'object') return false;
    return (data as { ok?: unknown }).ok === true;
  } catch {
    return false;
  }
}
