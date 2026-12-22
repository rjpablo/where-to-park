import React from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Switch } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../../src/components/Button';
import { EvChargersSwitch } from '../../../src/components/EvChargersSwitch';
import { OvernightFields } from '../../../src/components/OvernightFields';
import { ReservationSettingsFields } from '../../../src/components/ReservationSettingsFields';
import { ListingHoursFields } from '../../../src/components/ListingHoursFields';
import { VehicleTypeChips } from '../../../src/components/VehicleTypeChips';
import { ListingLeaveDialog } from '../../../src/components/ListingLeaveDialog';
import { MapPinPicker } from '../../../src/components/map/MapPinPicker';
import { getGeocoder, resolveListingAddress } from '../../../src/lib/geocoding';
import {
  areaErrorMessage,
  vehicleSelectionIssue,
  vehicleTypesForForm,
  vehicleTypesToStore,
} from '../../../src/lib/areas';
import { VEHICLE_TYPES, type VehicleType } from '../../../src/lib/searchFilters';
import {
  normalizeReservationNote,
  reservationErrorMessage,
  reservationNoteError,
} from '../../../src/lib/reservations';
import {
  durationToMinutes,
  minutesToDuration,
  parseReservationFee,
  reservationPolicyError,
  type DurationUnit,
} from '../../../src/lib/reservationPolicy';
import { listingMenuRoute } from '../../../src/lib/listingRoutes';
import { supabase } from '../../../src/lib/supabase';
import { firstParam } from '../../../src/lib/params';
import { showToast } from '../../../src/stores/toastStore';
import { theme } from '../../../src/lib/theme';
import type { Coordinate } from '../../../src/components/map/types';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { useConfirmLeave } from '../../../src/hooks/useConfirmLeave';
import { useInvalidFields } from '../../../src/hooks/useInvalidFields';
import { listingIssues, messageListingIssue, nameListingIssue } from '../../../src/lib/listingForm';
import { listingClock, listingHoursIssue } from '../../../src/lib/listingHours';
import {
  OVERNIGHT_SAVE_FIRST,
  overnightContinueIssue,
  overnightSaveArgs,
  overnightSaveMessage,
  overnightTimeText,
} from '../../../src/lib/overnight';

export default function EditLocationScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(theme.spacing.lg);
  const fields = useInvalidFields();
  const leave = useConfirmLeave();
  const router = useRouter();
  const id = firstParam(useLocalSearchParams<{ id: string | string[] }>().id);
  const [pageScroll, setPageScroll] = React.useState(true);
  const [name, setName] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [addressDerived, setAddressDerived] = React.useState(false);
  const [rules, setRules] = React.useState('');
  const [allowReservations, setAllowReservations] = React.useState(false);
  const [reservationNote, setReservationNote] = React.useState('');
  const [reservationFee, setReservationFee] = React.useState('');
  const [unpaidAmount, setUnpaidAmount] = React.useState('5');
  const [unpaidUnit, setUnpaidUnit] = React.useState<DurationUnit>('minutes');
  const [validityAmount, setValidityAmount] = React.useState('30');
  const [validityUnit, setValidityUnit] = React.useState<DurationUnit>('minutes');
  const [endRequired, setEndRequired] = React.useState(false);
  const [skipApproval, setSkipApproval] = React.useState(false);
  const [freeParking, setFreeParking] = React.useState(false);
  const [overnight, setOvernight] = React.useState(false);
  const [overnightEditing, setOvernightEditing] = React.useState(true);
  const [overnightStart, setOvernightStart] = React.useState('');
  const [overnightEnd, setOvernightEnd] = React.useState('');
  const [overnightPrice, setOvernightPrice] = React.useState('');
  const [hasEvChargers, setHasEvChargers] = React.useState(false);
  const evWasOn = React.useRef(false);
  const freeWasOn = React.useRef(false);
  const mainArea = React.useRef<{
    id: string;
    capacity: number;
    vehicle_types: string[] | null;
    monitored: boolean;
  } | null>(null);
  const [vehicleTypes, setVehicleTypes] = React.useState<VehicleType[]>([]);
  const [openAllDay, setOpenAllDay] = React.useState(false);
  const [opens, setOpens] = React.useState('');
  const [closes, setCloses] = React.useState('');
  const [capacity, setCapacity] = React.useState('');
  const [pin, setPin] = React.useState<Coordinate>({ latitude: 16.412, longitude: 120.596 });
  // The pin as last saved (null until loaded); 'Restore saved pin' goes back here.
  const [savedPin, setSavedPin] = React.useState<Coordinate | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from('locations')
          .select(
            'name, address, rules, capacity, is_free, has_ev_chargers, open_all_day, opens_at, closes_at, location_policies(reservations_enabled, reservation_note, reservation_fee, unpaid_cancel_minutes, validity_minutes, reservation_end_required, reservation_skip_approval, overnight_enabled, overnight_start, overnight_end, overnight_amount)'
          )
          .eq('id', id)
          .single();
        if (fetchError) throw fetchError;
        setName(data.name);
        setAddress(data.address);
        setRules(data.rules || '');
        const policy = Array.isArray(data.location_policies)
          ? data.location_policies[0]
          : data.location_policies;
        setAllowReservations(policy?.reservations_enabled === true);
        setReservationNote(policy?.reservation_note || '');
        setReservationFee(policy?.reservation_fee != null ? String(policy.reservation_fee) : '');
        const unpaid = minutesToDuration(policy?.unpaid_cancel_minutes ?? 5);
        setUnpaidAmount(unpaid.amount);
        setUnpaidUnit(unpaid.unit);
        const validity = minutesToDuration(policy?.validity_minutes ?? 30);
        setValidityAmount(validity.amount);
        setValidityUnit(validity.unit);
        setEndRequired(policy?.reservation_end_required === true);
        setSkipApproval(policy?.reservation_skip_approval === true);
        const overnightOn = policy?.overnight_enabled === true;
        const loadedStart = overnightTimeText(policy?.overnight_start);
        const loadedEnd = overnightTimeText(policy?.overnight_end);
        const loadedPrice =
          policy?.overnight_amount != null ? String(policy.overnight_amount) : '';
        setOvernight(overnightOn);
        setOvernightStart(loadedStart);
        setOvernightEnd(loadedEnd);
        setOvernightPrice(loadedPrice);
        setOvernightEditing(
          !overnightOn ||
            overnightContinueIssue(true, false, loadedStart, loadedEnd, loadedPrice) != null
        );
        setOpenAllDay(data.open_all_day === true);
        setOpens(listingClock(data.opens_at));
        setCloses(listingClock(data.closes_at));
        setFreeParking(data.is_free === true);
        freeWasOn.current = data.is_free === true;
        setHasEvChargers(data.has_ev_chargers === true);
        evWasOn.current = data.has_ev_chargers === true;
        setCapacity(String(data.capacity));
        const { data: area } = await supabase
          .from('areas')
          .select('id, capacity, vehicle_types, monitored')
          .eq('location_id', id)
          .eq('is_main', true)
          .maybeSingle();
        mainArea.current = area
          ? {
              id: area.id,
              capacity: area.capacity,
              vehicle_types: area.vehicle_types,
              monitored: area.monitored !== false,
            }
          : null;
        setVehicleTypes(vehicleTypesForForm(area?.vehicle_types, VEHICLE_TYPES));

        const { data: geo } = await supabase.rpc('search_nearby', {
          p_lat: 16.412,
          p_lng: 120.596,
          p_radius_m: 20000,
        });
        const match = (geo || []).find((row: any) => row.id === id);
        if (match) {
          const loaded = { latitude: Number(match.lat), longitude: Number(match.lng) };
          setPin(loaded);
          setSavedPin(loaded);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load the listing');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const leaveAfterSave = () => {
    leave.allow();
    showToast('Listing updated', 'success');
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (id) router.replace(listingMenuRoute(id));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const hoursIssue = listingHoursIssue(openAllDay, opens, closes);
    const overnightGate = freeParking
      ? null
      : overnightContinueIssue(
          overnight,
          overnightEditing,
          overnightStart,
          overnightEnd,
          overnightPrice
        );
    const issues = listingIssues([
      nameListingIssue(name),
      messageListingIssue('vehicles', vehicleSelectionIssue(vehicleTypes.length)),
      messageListingIssue(hoursIssue?.field ?? 'opens', hoursIssue?.message ?? null),
      messageListingIssue('reservationNote', reservationNoteError(reservationNote)),
      messageListingIssue(
        'reservationFee',
        reservationPolicyError({
          enabled: allowReservations,
          freeParking,
          fee: reservationFee,
          unpaidAmount,
          unpaidUnit,
          validityAmount,
          validityUnit,
        })
      ),
      overnightGate?.message === OVERNIGHT_SAVE_FIRST ? null : overnightGate,
    ]);
    if (issues.length) {
      setError(issues[0].message);
      fields.show(issues.map((issue) => issue.field));
      setSaving(false);
      return;
    }
    if (overnightGate?.message === OVERNIGHT_SAVE_FIRST) {
      setError(OVERNIGHT_SAVE_FIRST);
      setSaving(false);
      return;
    }
    try {
      const listingAddress = await resolveListingAddress(address, pin, (coordinate) =>
        getGeocoder().reverseAddress(coordinate)
      );
      if (listingAddress !== address) setAddress(listingAddress);
      const { data, error: rpcError } = await supabase.rpc('update_location', {
        p_location_id: id,
        p_name: name.trim(),
        p_address: listingAddress,
        p_lat: pin.latitude,
        p_lng: pin.longitude,
        p_rules: rules,
      });
      if (rpcError) throw rpcError;
      const { data: hoursData, error: hoursError } = await supabase.rpc('set_listing_hours', {
        p_location_id: id,
        p_open_all_day: openAllDay,
        p_opens: openAllDay ? null : opens,
        p_closes: openAllDay ? null : closes,
      });
      if (hoursError || hoursData?.error) {
        setError(hoursError?.message || 'Could not save business hours.');
        return;
      }
      if (data?.error) {
        setError(String(data.error));
        return;
      }
      if (!freeParking) {
        const { data: overnightData, error: overnightError } = await supabase.rpc('set_overnight', {
          p_location_id: id,
          ...overnightSaveArgs(overnight, overnightStart, overnightEnd, overnightPrice),
        });
        if (overnightError || overnightData?.error) {
          setError(
            overnightSaveMessage(
              overnightData?.error,
              overnightError?.message || 'Could not save overnight.'
            )
          );
          return;
        }
      }
      const { data: freeData, error: freeError } = await supabase.rpc('set_listing_free', {
        p_location_id: id,
        p_enabled: freeParking,
      });
      if (freeError || freeData?.error) {
        setError(
          freeError?.message ||
            reservationErrorMessage(freeData?.error) ||
            'Could not save free parking.'
        );
        return;
      }
      const { data: flagData, error: flagError } = await supabase.rpc('set_reservation_requests', {
        p_location_id: id,
        p_enabled: allowReservations && !freeParking,
        p_note: normalizeReservationNote(reservationNote) ?? '',
        p_fee: allowReservations && !freeParking ? parseReservationFee(reservationFee) : null,
        p_unpaid_cancel_minutes: durationToMinutes(unpaidAmount, unpaidUnit),
        p_validity_minutes: durationToMinutes(validityAmount, validityUnit),
        p_end_required: endRequired,
        p_skip_approval: skipApproval,
      });
      if (flagError || flagData?.error) {
        setError(flagError?.message || reservationErrorMessage(flagData?.error));
        return;
      }
      // PAD-9: saved only when it changed.
      if (hasEvChargers !== evWasOn.current) {
        const { data: evData, error: evError } = await supabase.rpc('set_listing_ev_chargers', {
          p_location_id: id,
          p_enabled: hasEvChargers,
        });
        if (evError || evData?.error) {
          setError(evError?.message || 'Could not save EV chargers.');
          return;
        }
        evWasOn.current = hasEvChargers;
      }
      if (mainArea.current) {
        const area = mainArea.current;
        const monitored = freeWasOn.current && !freeParking ? false : area.monitored;
        const stored = vehicleTypesToStore(vehicleTypes, VEHICLE_TYPES.length);
        const { data: areaData, error: areaError } = await supabase.rpc('set_area_settings', {
          p_area_id: area.id,
          p_capacity: area.capacity,
          p_vehicle_types: stored,
          p_monitored: monitored,
        });
        if (areaError || areaData?.error) {
          setError(areaError?.message || areaErrorMessage(areaData?.error, areaData));
          return;
        }
        mainArea.current = { ...area, monitored, vehicle_types: stored };
      }
      freeWasOn.current = freeParking;
      setSavedPin(pin);
      leaveAfterSave();
    } catch (err: any) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="edit-loading">
        <Text>Loading...</Text>
        <ListingLeaveDialog visible={leave.visible} onStay={leave.stay} onLeave={leave.leave} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        ref={fields.scrollRef}
        style={styles.container}
        contentContainerStyle={bottomInset}
        // Off while a finger is on the map pin picker, so the map pans / zooms (not the page).
        scrollEnabled={pageScroll}
        // Taps on place-search suggestions work with the keyboard open.
        keyboardShouldPersistTaps="handled"
        testID="edit-ready"
      >
        <View ref={fields.contentRef} collapsable={false}>
          <View ref={fields.bindBox('name')} collapsable={false}>
            <Text style={styles.label}>Name</Text>
            <TextInput
              ref={fields.bindInput('name')}
              style={fields.inputStyle('name', styles.input)}
              value={name}
              onChangeText={(value) => {
                setName(value);
                fields.clear('name');
              }}
              testID="edit-name"
            />
          </View>

          {/* rj t139u: spots and vehicle types are set per area (Main and any others). */}
          <Text style={styles.label}>Spots</Text>
          <Text style={styles.areasNote} testID="edit-spots-note">
            {capacity} counted spots. Total spots and monitoring are set per area. The types below
            apply to the default area.
          </Text>
          <Button
            title="Manage areas"
            variant="outline"
            size="small"
            onPress={() =>
              router.push({ pathname: '/operator/areas', params: { locationId: id! } })
            }
            testID="edit-manage-areas"
            style={{ alignSelf: 'flex-start', marginBottom: theme.spacing.md }}
          />

          <Text style={styles.label}>Allowed vehicles</Text>
          <View
            ref={fields.bindBox('vehicles')}
            collapsable={false}
            style={
              fields.invalid.includes('vehicles')
                ? { borderColor: theme.colors.danger, borderWidth: 2, borderRadius: 8 }
                : undefined
            }
          >
            <VehicleTypeChips
              value={vehicleTypes}
              onChange={(next) => {
                setVehicleTypes(next);
                fields.clear('vehicles');
              }}
              testID="edit-vehicles"
            />
          </View>

          <ListingHoursFields
            allDay={openAllDay}
            opens={opens}
            closes={closes}
            onAllDay={(value) => {
              setOpenAllDay(value);
              fields.clear('opens');
              fields.clear('closes');
            }}
            onOpens={(value) => {
              setOpens(value);
              fields.clear('opens');
            }}
            onCloses={(value) => {
              setCloses(value);
              fields.clear('closes');
            }}
            opensBox={fields.bindBox('opens')}
            closesBox={fields.bindBox('closes')}
            opensStyle={
              fields.invalid.includes('opens')
                ? { borderColor: theme.colors.danger, borderWidth: 2, borderRadius: 8 }
                : undefined
            }
            closesStyle={
              fields.invalid.includes('closes')
                ? { borderColor: theme.colors.danger, borderWidth: 2, borderRadius: 8 }
                : undefined
            }
            testID="edit-hours"
          />

          <Text style={styles.label}>Rules</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={rules}
            onChangeText={setRules}
            multiline
            testID="edit-rules"
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Free parking</Text>
              <Text style={styles.switchHint}>
                Drivers are not charged. Rates stay available so you can limit them by vehicle, and
                they apply again when this is off.
              </Text>
            </View>
            <Switch
              value={freeParking}
              onValueChange={setFreeParking}
              accessibilityLabel="Free parking"
              testID="edit-free"
            />
          </View>

          {freeParking ? null : (
            <OvernightFields
              enabled={overnight}
              editing={overnightEditing}
              start={overnightStart}
              end={overnightEnd}
              price={overnightPrice}
              onEnabled={(value) => {
                setOvernight(value);
                if (value) setOvernightEditing(true);
                fields.clear('overnightStart');
                fields.clear('overnightEnd');
                fields.clear('overnightPrice');
              }}
              onSave={() => {
                setOvernightEditing(false);
                setError(null);
                fields.clear('overnightStart');
                fields.clear('overnightEnd');
                fields.clear('overnightPrice');
              }}
              onEdit={() => setOvernightEditing(true)}
              onInvalid={(issue) => {
                setError(issue.message);
                fields.show([issue.field]);
              }}
              onStart={(value) => {
                setOvernightStart(value);
                fields.clear('overnightStart');
              }}
              onEnd={(value) => {
                setOvernightEnd(value);
                fields.clear('overnightEnd');
              }}
              onPrice={(value) => {
                setOvernightPrice(value);
                fields.clear('overnightPrice');
              }}
              startBox={fields.bindBox('overnightStart')}
              endBox={fields.bindBox('overnightEnd')}
              priceBox={fields.bindBox('overnightPrice')}
              priceInput={fields.bindInput('overnightPrice')}
              startStyle={
                fields.invalid.includes('overnightStart')
                  ? { borderColor: theme.colors.danger, borderWidth: 2, borderRadius: 8 }
                  : undefined
              }
              endStyle={
                fields.invalid.includes('overnightEnd')
                  ? { borderColor: theme.colors.danger, borderWidth: 2, borderRadius: 8 }
                  : undefined
              }
              priceStyle={fields.inputStyle('overnightPrice', undefined)}
              testID="edit-overnight"
            />
          )}

          <EvChargersSwitch value={hasEvChargers} onChange={setHasEvChargers} testID="edit-ev" />

          <ReservationSettingsFields
            allowReservations={allowReservations}
            onAllowReservations={setAllowReservations}
            freeParking={freeParking}
            fee={reservationFee}
            onFee={setReservationFee}
            unpaidAmount={unpaidAmount}
            onUnpaidAmount={setUnpaidAmount}
            unpaidUnit={unpaidUnit}
            onUnpaidUnit={setUnpaidUnit}
            validityAmount={validityAmount}
            onValidityAmount={setValidityAmount}
            validityUnit={validityUnit}
            onValidityUnit={setValidityUnit}
            endRequired={endRequired}
            onEndRequired={setEndRequired}
            skipApproval={skipApproval}
            onSkipApproval={setSkipApproval}
            note={reservationNote}
            onNote={setReservationNote}
            feeTestID="edit-reservation-fee"
            switchTestID="edit-reservations"
            noteTestID="edit-reservation-note"
          />

          <Text style={styles.label}>Map pin</Text>
          <MapPinPicker
            initialCoordinate={pin}
            onCoordinateSelect={setPin}
            onMapGestureChange={(active) => setPageScroll(!active)}
            savedCoordinate={savedPin}
            address={address}
            onAddressChange={setAddress}
            addressDerived={addressDerived}
            onAddressDerivedChange={setAddressDerived}
            addressTestID="edit-address"
          />

          {error ? (
            <Text style={styles.error} testID="edit-error">
              {error}
            </Text>
          ) : null}

          <Button title="Save changes" onPress={handleSave} loading={saving} testID="edit-save" />
        </View>
      </ScrollView>
      <ListingLeaveDialog visible={leave.visible} onStay={leave.stay} onLeave={leave.leave} />
    </>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  switchLabel: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.primary },
  switchHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  areasNote: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.sm,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    ...theme.typography.body,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    fontSize: 16,
    backgroundColor: theme.colors.surface,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  error: {
    ...theme.typography.body,
    color: theme.colors.danger,
    marginVertical: theme.spacing.md,
  },
});
