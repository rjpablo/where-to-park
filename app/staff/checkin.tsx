import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { WalkInForm, type WalkInValues } from '../../src/components/WalkInForm';
import { Button } from '../../src/components/Button';
import {
  fullAreaPrompt,
  plateActiveMessage,
  plateConflict,
  type FullAreaPrompt,
  sessionReturnRoute,
  walkInErrorMessage,
} from '../../src/lib/walkIn';

// Walk-in check-in: vehicle, plate, start (now by default), optional end, rate
// (Automatic or any applicable rate) and the amount due. Saving opens Active Sessions.
export default function CheckInScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const sp = useLocalSearchParams<{
    locationId?: string | string[];
    from?: string | string[];
    areaId?: string | string[];
  }>();
  const locationId = firstParam(sp.locationId);
  // rj t139u: the area picker starts on the area selected on the Availability screen.
  const areaParam = firstParam(sp.areaId);
  // Opened from the Availability Sessions tab (+): saving returns there.
  const from = firstParam(sp.from);
  const [locationName, setLocationName] = useState('Listing');
  const [conflict, setConflict] = useState<{ id: string; plate: string } | null>(null);

  useEffect(() => {
    if (!locationId) return;
    supabase
      .from('locations')
      .select('name')
      .eq('id', locationId)
      .single()
      .then(({ data }) => {
        if (data?.name) setLocationName(data.name);
      });
  }, [locationId]);

  const checkIn = async (
    v: WalkInValues,
    opts: { allowFull: boolean }
  ): Promise<string | null | FullAreaPrompt> => {
    if (!locationId) return 'Pick a listing from My listings';
    const { data, error } = await supabase.rpc('start_walk_in', {
      p_location_id: locationId,
      p_vehicle_type: v.vehicleType,
      p_plate: v.plate,
      p_note: v.note || null,
      p_scheduled_end_at: v.endAt,
      p_started_at: v.startAt,
      p_rate_id: v.rateId,
      p_area_id: v.areaId,
      p_allow_full: opts.allowFull,
    });
    setConflict(null);
    if (error) return error.message;
    if (data?.error === 'plate_active') {
      setConflict(plateConflict(data));
      return plateActiveMessage(data.plate);
    }
    // 0083: no spots left / switched Full -> the form asks "Create the session anyway?".
    const full = fullAreaPrompt(data);
    if (full) return full;
    if (data?.error === 'no_longer_available' && data?.area_id)
      return walkInErrorMessage('no_longer_available_area');
    if (data?.error) return walkInErrorMessage(data.error);
    const plate = v.plate.toUpperCase();
    const reserved = new Date(v.startAt).getTime() > Date.now();
    showToast(`${reserved ? 'Reservation saved for' : 'Checked in'} ${plate}`, 'success');
    const back = sessionReturnRoute(from, {
      locationId,
      ...(v.areaId ? { areaId: v.areaId } : {}),
    });
    if (from === 'availability') router.dismissTo(back);
    else router.replace(back);
    return null;
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={bottomInset} testID="checkin-ready">
      <View style={styles.header}>
        <Text style={styles.subtitle}>{locationName}</Text>
      </View>
      <View style={styles.form}>
        {locationId ? (
          <>
            {/* Full area (no spots left or switched Full): allowed after confirming (0083). */}
            <WalkInForm
              locationId={locationId}
              showNote
              submitLabel="Check In"
              reservationSubmitLabel="Save reservation"
              onSubmit={checkIn}
              initial={areaParam ? { areaId: areaParam } : undefined}
              warnFull
            />
            {conflict ? (
              <Button
                title={`Open session ${conflict.plate}`}
                variant="outline"
                style={styles.conflict}
                onPress={() =>
                  router.push({
                    pathname: '/staff/session',
                    params: { id: conflict.id, locationId, ...(from ? { from } : {}) },
                  })
                }
                testID="plate-conflict-open"
              />
            ) : null}
          </>
        ) : (
          <Text testID="checkin-error">Pick a listing from My listings</Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { padding: theme.spacing.lg, backgroundColor: theme.colors.primary },
  subtitle: { ...theme.typography.body, color: '#fff', opacity: 0.9, marginTop: theme.spacing.xs },
  form: { padding: theme.spacing.lg },
  conflict: { marginTop: theme.spacing.md },
});
