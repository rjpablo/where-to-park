import React from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Image, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { FacilityPhotoField } from '../../src/components/FacilityPhotoField';
import { ListingHoursFields } from '../../src/components/ListingHoursFields';
import { VehicleTypeChips } from '../../src/components/VehicleTypeChips';
import { ListingLeaveDialog } from '../../src/components/ListingLeaveDialog';
import { EvChargersSwitch } from '../../src/components/EvChargersSwitch';
import { MapPinPicker } from '../../src/components/map/MapPinPicker';
import { getGeocoder, resolveListingAddress } from '../../src/lib/geocoding';
import {
  normalizeReservationNote,
  reservationErrorMessage,
  reservationNoteError,
} from '../../src/lib/reservations';
import { supabase } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/stores/authStore';
import { vehicleSelectionIssue, vehicleTypesLabel, vehicleTypesToStore } from '../../src/lib/areas';
import { describeListingHours, listingHoursIssue } from '../../src/lib/listingHours';
import { parseListingCapacity, reviewCapacityLabel } from '../../src/lib/listingCapacity';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS, type VehicleType } from '../../src/lib/searchFilters';
import type { ListingPhotoDraft } from '../../src/lib/listingPhotos';
import { applyListingPhotos } from '../../src/lib/storageUpload';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import {
  LISTING_RATE_TYPES,
  RATE_TYPE_LABELS,
  defaultRateParams,
  describeDefaultRate,
  invalidDefaultRateField,
  validateDefaultRate,
  type RateType,
} from '../../src/lib/rates';
import type { Coordinate } from '../../src/components/map/types';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { useConfirmLeave } from '../../src/hooks/useConfirmLeave';
import { useInvalidFields } from '../../src/hooks/useInvalidFields';
import {
  listingIssues,
  messageListingIssue,
  nameListingIssue,
  stepForListingField,
} from '../../src/lib/listingForm';
import { listingMenuRoute } from '../../src/lib/listingRoutes';
import { LISTING_TYPES, listingTypeLabel, type ListingType } from '../../src/lib/listingType';
import {
  listingReleaseForSubmit,
  listingReleaseNote,
  listingSubmitTitle,
} from '../../src/lib/listingRelease';
import { listingEmailStatus } from '../../src/lib/listingEmailSession';

export default function OnboardingScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(0);
  const router = useRouter();
  const { user, initialize } = useAuthStore();
  // Synchronous guard: state updates are async, so a fast double tap could
  // otherwise start two create_location calls before `submitting` re-renders.
  const submitLock = React.useRef(false);
  const [pageScroll, setPageScroll] = React.useState(true);
  const [step, setStep] = React.useState(1);
  const [locationName, setLocationName] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [addressDerived, setAddressDerived] = React.useState(true);
  const [listingType, setListingType] = React.useState<ListingType>('commercial');
  const [vehicleTypes, setVehicleTypes] = React.useState<VehicleType[]>([]);
  const vehicleTypesApplied = React.useRef(false);
  const [openAllDay, setOpenAllDay] = React.useState(false);
  const [opens, setOpens] = React.useState('');
  const [closes, setCloses] = React.useState('');
  const hoursApplied = React.useRef(false);
  const [pin, setPin] = React.useState<Coordinate>({ latitude: 16.412, longitude: 120.596 });
  const [capacity, setCapacity] = React.useState('10');
  const [trackCapacity, setTrackCapacity] = React.useState(false);
  const [freeParking, setFreeParking] = React.useState(false);
  // PAD-9: unchecked by default.
  const [hasEvChargers, setHasEvChargers] = React.useState(false);
  const [publishNow, setPublishNow] = React.useState(false);
  const [verifyNow, setVerifyNow] = React.useState(false);
  const isAdmin = !!user?.is_admin;
  const release = listingReleaseForSubmit(isAdmin, publishNow, verifyNow);
  const [allowReservations, setAllowReservations] = React.useState(false);
  const [reservationNote, setReservationNote] = React.useState('');
  const [rateType, setRateType] = React.useState<RateType>('flat_then_hourly');
  const [rate, setRate] = React.useState('50.00');
  const [dailyRate, setDailyRate] = React.useState('');
  const [monthlyRate, setMonthlyRate] = React.useState('');
  const [firstHours, setFirstHours] = React.useState('3');
  const [firstAmount, setFirstAmount] = React.useState('');
  const [succeedingRate, setSucceedingRate] = React.useState('');
  const [rateSaved, setRateSaved] = React.useState(false);
  const [rules, setRules] = React.useState('');
  const [photos, setPhotos] = React.useState<ListingPhotoDraft[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [createdLocationId, setCreatedLocationId] = React.useState<string | null>(null);
  const defaultRateIdRef = React.useRef<string | null>(null);
  const [photoError, setPhotoError] = React.useState<string | null>(null);
  const fields = useInvalidFields();
  const leave = useConfirmLeave();

  const rateInput = {
    rateType,
    hourly: rate,
    daily: dailyRate,
    monthly: monthlyRate,
    firstHours,
    firstAmount,
    succeeding: succeedingRate,
  };

  const reject = (issues: ReturnType<typeof listingIssues>, jump = false) => {
    if (!issues.length) {
      fields.show([]);
      return false;
    }
    setError(issues[0].message);
    if (jump) setStep(stepForListingField(issues[0].field));
    fields.show(issues.map((issue) => issue.field));
    return true;
  };

  const handleNext = () => {
    setError(null);
    const parsed = parseListingCapacity(capacity);
    const rateField = invalidDefaultRateField(rateInput);
    const hoursIssue = listingHoursIssue(openAllDay, opens, closes);
    const issues = listingIssues(
      step === 1
        ? [
            nameListingIssue(locationName),
            messageListingIssue('vehicles', vehicleSelectionIssue(vehicleTypes.length)),
            messageListingIssue(hoursIssue?.field ?? 'opens', hoursIssue?.message ?? null),
          ]
        : step === 3
          ? [
              messageListingIssue('capacity', 'error' in parsed ? parsed.error : null),
              freeParking
                ? null
                : messageListingIssue(rateField ?? 'hourly', validateDefaultRate(rateInput)),
            ]
          : step === 4
            ? [messageListingIssue('reservationNote', reservationNoteError(reservationNote))]
            : []
    );
    if (reject(issues)) return;
    if (step < 5) setStep(step + 1);
  };

  const handleBack = () => {
    setError(null);
    if (step > 1) setStep(step - 1);
  };

  const uploadPhotos = async (locationId: string) => {
    if (!photos.some((item) => item.base64)) return true;
    const applied = await applyListingPhotos(locationId, photos, []);
    setPhotos(applied.photos);
    if (applied.error) {
      setPhotoError(applied.error);
      return false;
    }
    setPhotoError(null);
    return true;
  };

  const openListing = (locationId: string) => {
    // Open the listing menu (rj PAD-5), replacing the form in history so Back
    // cannot return to a submitted form.
    leave.allow();
    router.replace(listingMenuRoute(locationId));
  };

  const handleFinish = async () => {
    const parsedCapacity = parseListingCapacity(capacity);
    const hoursIssue = listingHoursIssue(openAllDay, opens, closes);
    const issues = listingIssues([
      messageListingIssue(hoursIssue?.field ?? 'opens', hoursIssue?.message ?? null),
      messageListingIssue('reservationNote', reservationNoteError(reservationNote)),
      messageListingIssue('capacity', 'error' in parsedCapacity ? parsedCapacity.error : null),
    ]);
    if (reject(issues, true)) return;
    if ('error' in parsedCapacity) return;
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    setPhotoError(null);
    let navigated = false;
    try {
      let locationId = createdLocationId;
      const listingAddress = await resolveListingAddress(address, pin, (coordinate) =>
        getGeocoder().reverseAddress(coordinate)
      );
      if (listingAddress !== address) setAddress(listingAddress);
      if (!locationId) {
        const { data, error: rpcError } = await supabase.rpc('create_location', {
          p_name: locationName.trim(),
          p_address: listingAddress,
          p_lat: pin.latitude,
          p_lng: pin.longitude,
          p_capacity: parsedCapacity.capacity,
          // create_location always seeds an hourly default; it is retyped below.
          // A free listing skips that rate.
          p_hourly_amount: freeParking || rateType !== 'hourly' ? 0 : Number(rate),
          p_is_free: freeParking,
          p_has_ev_chargers: hasEvChargers,
          p_monitored: trackCapacity,
          p_listing_type: listingType,
          p_rules: rules.trim() || null,
          p_publish: release.publish,
          p_verify: release.verify,
        });
        if (rpcError) throw rpcError;
        if (data?.error === 'email_not_verified' || data?.error === 'email_required') {
          leave.allow();
          router.replace('/verify-email' as never);
          return;
        }
        if (data?.error) {
          setError(String(data.error));
          return;
        }
        locationId = data.location_id as string;
        setCreatedLocationId(locationId);
        defaultRateIdRef.current = data.rate_id ?? null;
      }

      if (locationId && !vehicleTypesApplied.current) {
        const stored = vehicleTypesToStore(vehicleTypes, VEHICLE_TYPES.length);
        if (stored) {
          const { data: area, error: areaLoadError } = await supabase
            .from('areas')
            .select('id, capacity, monitored')
            .eq('location_id', locationId)
            .eq('is_main', true)
            .maybeSingle();
          if (areaLoadError || !area) {
            setError(
              'Listing created, but the default area vehicle types were not saved. Tap Retry.'
            );
            return;
          }
          const { data: areaData, error: areaError } = await supabase.rpc('set_area_settings', {
            p_area_id: area.id,
            p_capacity: area.capacity,
            p_vehicle_types: stored,
            p_monitored: area.monitored,
          });
          if (areaError || areaData?.error) {
            setError(
              areaError?.message ||
                'Listing created, but the default area vehicle types were not saved. Tap Retry.'
            );
            return;
          }
        }
        vehicleTypesApplied.current = true;
      }

      if (locationId && !hoursApplied.current) {
        const { data: hoursData, error: hoursError } = await supabase.rpc('set_listing_hours', {
          p_location_id: locationId,
          p_open_all_day: openAllDay,
          p_opens: openAllDay ? null : opens,
          p_closes: openAllDay ? null : closes,
        });
        if (hoursError || hoursData?.error) {
          setError('Listing created, but the business hours were not saved. Tap Retry.');
          return;
        }
        hoursApplied.current = true;
      }

      if (!freeParking && rateType !== 'hourly' && !rateSaved && locationId) {
        const { data: rateData, error: rateError } = await supabase.rpc('upsert_rate', {
          p_location_id: locationId,
          p_name: 'Standard Rate',
          p_rate_id: defaultRateIdRef.current,
          p_is_default: true,
          ...defaultRateParams(rateInput),
        });
        if (rateError || rateData?.error) {
          setError(
            `Listing created, but the ${RATE_TYPE_LABELS[rateType].toLowerCase()} rate was not saved: ${
              rateError?.message || String(rateData?.error)
            }. Tap Retry to save it.`
          );
          return;
        }
        setRateSaved(true);
      }

      if (user && user.account_type !== 'operator') {
        const { error: typeError } = await supabase
          .from('profiles')
          .update({ account_type: 'operator' })
          .eq('id', user.id);
        if (typeError) throw typeError;
        await initialize();
      }

      if (locationId && photos.some((item) => item.base64)) {
        const uploaded = await uploadPhotos(locationId);
        if (!uploaded) {
          // Listing exists; let the operator retry the photo or continue without it.
          showToast(
            release.verify
              ? `Saved ${locationName.trim()}`
              : `Submitted ${locationName.trim()} for verification`,
            'success'
          );
          return;
        }
      }

      const { data: flagData, error: flagError } = await supabase.rpc('set_reservation_requests', {
        p_location_id: locationId,
        p_enabled: allowReservations,
        p_note: normalizeReservationNote(reservationNote) ?? '',
      });
      if (flagError || flagData?.error) {
        setError(flagError?.message || reservationErrorMessage(flagData?.error));
        return;
      }

      navigated = true;
      openListing(locationId!);
    } catch (err: any) {
      setError(err.message || 'Could not create the listing');
    } finally {
      if (!navigated) {
        submitLock.current = false;
        setSubmitting(false);
      }
    }
  };

  const [emailReady, setEmailReady] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await listingEmailStatus();
      if (cancelled) return;
      if (status.error || !status.verified) {
        leave.allow();
        router.replace('/verify-email' as never);
        return;
      }
      setEmailReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [leave, router]);

  React.useEffect(() => {
    fields.scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step, fields.scrollRef]);

  if (!emailReady) {
    return (
      <View style={[styles.container, styles.centered]} testID="onboarding-email-check">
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
        testID="onboarding-ready"
      >
        <View ref={fields.contentRef} collapsable={false}>
          <View style={styles.progress}>
            {[1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={[styles.progressDot, i <= step && styles.progressDotActive]} />
            ))}
          </View>

          <Text style={styles.stepTitle} testID="onboarding-step">
            Step {step} of 5
          </Text>

          {step === 1 && (
            <View style={styles.stepContent} testID="onboarding-step-1">
              <Text style={styles.stepHeading}>Basic Information</Text>

              <View ref={fields.bindBox('name')} collapsable={false}>
                <Text style={styles.label}>Listing name *</Text>
                <TextInput
                  ref={fields.bindInput('name')}
                  style={fields.inputStyle('name', styles.input)}
                  value={locationName}
                  onChangeText={(value) => {
                    setLocationName(value);
                    fields.clear('name');
                  }}
                  placeholder="e.g., Main Street Parking"
                  testID="onboarding-name"
                />
              </View>

              <Text style={styles.label}>Listing type</Text>
              <View style={styles.chips}>
                {LISTING_TYPES.map((type) => (
                  <Button
                    key={type}
                    title={listingTypeLabel(type)}
                    variant={listingType === type ? 'primary' : 'outline'}
                    size="small"
                    onPress={() => setListingType(type)}
                    testID={`onboarding-type-${type}`}
                  />
                ))}
              </View>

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
                  testID="onboarding-vehicles"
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
                testID="onboarding-hours"
              />

              <EvChargersSwitch
                value={hasEvChargers}
                onChange={setHasEvChargers}
                testID="onboarding-ev"
              />
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepContent} testID="onboarding-step-2">
              <Text style={styles.stepHeading}>Drop a pin</Text>
              <Text style={styles.help}>Tap the map to set the exact entrance.</Text>
              <MapPinPicker
                initialCoordinate={pin}
                onCoordinateSelect={setPin}
                onMapGestureChange={(active) => setPageScroll(!active)}
                address={address}
                onAddressChange={setAddress}
                addressDerived={addressDerived}
                onAddressDerivedChange={setAddressDerived}
                addressTestID="onboarding-address"
              />
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepContent} testID="onboarding-step-3">
              <Text style={styles.stepHeading}>
                {freeParking ? 'Capacity' : 'Capacity and rate'}
              </Text>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Free parking</Text>
                  <Text style={styles.switchHint}>
                    Drivers are not charged. A rate is not required.
                  </Text>
                </View>
                <Switch
                  value={freeParking}
                  onValueChange={(on) => {
                    setFreeParking(on);
                    if (!on) setTrackCapacity(false);
                  }}
                  accessibilityLabel="Free parking"
                  testID="onboarding-free"
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Track capacity</Text>
                  <Text style={styles.switchHint}>Control the number of spots are free</Text>
                </View>
                <Switch
                  value={trackCapacity}
                  onValueChange={setTrackCapacity}
                  accessibilityLabel="Track capacity"
                  testID="onboarding-track"
                />
              </View>

              {trackCapacity ? (
                <>
                  <View ref={fields.bindBox('capacity')} collapsable={false}>
                    <Text style={styles.label}>Total Capacity *</Text>
                    <TextInput
                      ref={fields.bindInput('capacity')}
                      style={fields.inputStyle('capacity', styles.input)}
                      value={capacity}
                      onChangeText={(value) => {
                        setCapacity(value);
                        fields.clear('capacity');
                      }}
                      placeholder="10"
                      keyboardType="number-pad"
                      testID="onboarding-capacity"
                    />
                  </View>
                </>
              ) : null}

              {freeParking ? null : (
                <>
                  <Text style={styles.label}>Default rate type *</Text>
                  <View style={styles.chips}>
                    {LISTING_RATE_TYPES.map((type) => (
                      <Button
                        key={type}
                        title={RATE_TYPE_LABELS[type]}
                        variant={rateType === type ? 'primary' : 'outline'}
                        size="small"
                        onPress={() => setRateType(type)}
                        testID={`onboarding-rate-type-${type}`}
                      />
                    ))}
                  </View>

                  {rateType === 'hourly' && (
                    <>
                      <View ref={fields.bindBox('hourly')} collapsable={false}>
                        <Text style={styles.label}>Hourly Rate (₱) *</Text>
                        <TextInput
                          ref={fields.bindInput('hourly')}
                          style={fields.inputStyle('hourly', styles.input)}
                          value={rate}
                          onChangeText={(value) => {
                            setRate(value);
                            fields.clear('hourly');
                          }}
                          placeholder="50.00"
                          keyboardType="decimal-pad"
                          testID="onboarding-rate"
                        />
                      </View>
                    </>
                  )}
                  {rateType === 'daily' && (
                    <>
                      <View ref={fields.bindBox('daily')} collapsable={false}>
                        <Text style={styles.label}>Daily Rate (₱) *</Text>
                        <TextInput
                          ref={fields.bindInput('daily')}
                          style={fields.inputStyle('daily', styles.input)}
                          value={dailyRate}
                          onChangeText={(value) => {
                            setDailyRate(value);
                            fields.clear('daily');
                          }}
                          placeholder="300.00"
                          keyboardType="decimal-pad"
                          testID="onboarding-rate-daily"
                        />
                      </View>
                    </>
                  )}
                  {rateType === 'monthly' && (
                    <>
                      <View ref={fields.bindBox('monthly')} collapsable={false}>
                        <Text style={styles.label}>Monthly Rate (₱) *</Text>
                        <TextInput
                          ref={fields.bindInput('monthly')}
                          style={fields.inputStyle('monthly', styles.input)}
                          value={monthlyRate}
                          onChangeText={(value) => {
                            setMonthlyRate(value);
                            fields.clear('monthly');
                          }}
                          placeholder="3500.00"
                          keyboardType="decimal-pad"
                          testID="onboarding-rate-monthly"
                        />
                      </View>
                    </>
                  )}
                  {rateType === 'flat_then_hourly' && (
                    <>
                      <View ref={fields.bindBox('firstHours')} collapsable={false}>
                        <Text style={styles.label}>First N hours *</Text>
                        <TextInput
                          ref={fields.bindInput('firstHours')}
                          style={fields.inputStyle('firstHours', styles.input)}
                          value={firstHours}
                          onChangeText={(value) => {
                            setFirstHours(value);
                            fields.clear('firstHours');
                          }}
                          placeholder="3"
                          keyboardType="numeric"
                          testID="onboarding-rate-first-hours"
                        />
                      </View>
                      <View ref={fields.bindBox('firstAmount')} collapsable={false}>
                        <Text style={styles.label}>Flat amount for the first N hours (₱) *</Text>
                        <TextInput
                          ref={fields.bindInput('firstAmount')}
                          style={fields.inputStyle('firstAmount', styles.input)}
                          value={firstAmount}
                          onChangeText={(value) => {
                            setFirstAmount(value);
                            fields.clear('firstAmount');
                          }}
                          placeholder="100.00"
                          keyboardType="decimal-pad"
                          testID="onboarding-rate-first-amount"
                        />
                      </View>
                      <View ref={fields.bindBox('succeeding')} collapsable={false}>
                        <Text style={styles.label}>Succeeding hourly rate (₱) *</Text>
                        <TextInput
                          ref={fields.bindInput('succeeding')}
                          style={fields.inputStyle('succeeding', styles.input)}
                          value={succeedingRate}
                          onChangeText={(value) => {
                            setSucceedingRate(value);
                            fields.clear('succeeding');
                          }}
                          placeholder="30.00"
                          keyboardType="decimal-pad"
                          testID="onboarding-rate-succeeding"
                        />
                      </View>
                    </>
                  )}

                  <View style={styles.info}>
                    <Text style={styles.infoText}>
                      ✓ Default rate type: {RATE_TYPE_LABELS[rateType]}
                    </Text>
                    <Text style={styles.infoText}>✓ You can add more rates later under Rates</Text>
                    {rateType === 'hourly' || rateType === 'flat_then_hourly' ? (
                      <Text style={styles.infoText}>✓ Billing is per started hour</Text>
                    ) : null}
                  </View>
                </>
              )}
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepContent} testID="onboarding-step-4">
              <Text style={styles.stepHeading}>Rules and photos</Text>

              <Text style={styles.label}>Rules</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={rules}
                onChangeText={setRules}
                placeholder="Hours, height limit, overnight policy…"
                multiline
                numberOfLines={4}
                testID="onboarding-rules"
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Allow reservation requests</Text>
                  <Text style={styles.switchHint}>
                    Drivers can ask for a future stay. You approve or reject each request.
                  </Text>
                </View>
                <Switch
                  value={allowReservations}
                  onValueChange={setAllowReservations}
                  accessibilityLabel="Allow reservation requests"
                  testID="onboarding-reservations"
                />
              </View>
              {allowReservations ? (
                <View>
                  <Text style={styles.label}>Note for drivers</Text>
                  <Text style={styles.switchHint}>
                    Shown after a driver sends a request, and added to the chat. For example, how to
                    pay the reservation fee.
                  </Text>
                  <View ref={fields.bindBox('reservationNote')} collapsable={false}>
                    <TextInput
                      ref={fields.bindInput('reservationNote')}
                      style={fields.inputStyle('reservationNote', styles.input, styles.textArea)}
                      value={reservationNote}
                      onChangeText={(value) => {
                        setReservationNote(value);
                        fields.clear('reservationNote');
                      }}
                      placeholder="Pay the reservation fee by GCash to…"
                      multiline
                      testID="onboarding-reservation-note"
                    />
                  </View>
                </View>
              ) : null}

              <Text style={styles.label}>Photos (optional)</Text>
              <FacilityPhotoField photos={photos} onChange={setPhotos} testID="onboarding-photo" />
            </View>
          )}

          {step === 5 && (
            <View style={styles.stepContent} testID="onboarding-step-5">
              <Text style={styles.stepHeading}>Review & Submit</Text>

              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Listing</Text>
                <Text style={styles.reviewValue}>{locationName}</Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Address</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-address">
                  {address.trim() || 'From the pin'}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Type</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-type">
                  {listingTypeLabel(listingType)}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Hours</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-hours">
                  {describeListingHours(openAllDay, opens, closes)}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Vehicles</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-vehicles">
                  {vehicleTypesLabel(vehicleTypes, VEHICLE_TYPE_LABELS, VEHICLE_TYPES.length)}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Pin</Text>
                <Text style={styles.reviewValue}>
                  {pin.latitude.toFixed(5)}, {pin.longitude.toFixed(5)}
                </Text>
              </View>
              {reviewCapacityLabel(trackCapacity, capacity) ? (
                <View style={styles.reviewItem}>
                  <Text style={styles.reviewLabel}>Capacity</Text>
                  <Text style={styles.reviewValue} testID="onboarding-review-capacity">
                    {reviewCapacityLabel(trackCapacity, capacity)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Price</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-price">
                  {freeParking ? 'Free' : describeDefaultRate(rateInput)}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>EV Charging</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-ev">
                  {hasEvChargers ? 'Yes' : 'No'}
                </Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Rules</Text>
                <Text style={styles.reviewValue}>{rules.trim() || 'None'}</Text>
              </View>
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Reservations</Text>
                <Text style={styles.reviewValue} testID="onboarding-review-reservations">
                  {allowReservations ? 'Requests allowed' : 'Requests off'}
                </Text>
              </View>
              {allowReservations && reservationNote.trim() ? (
                <View style={styles.reviewItem}>
                  <Text style={styles.reviewLabel}>Note for drivers</Text>
                  <Text style={styles.reviewValue} testID="onboarding-review-reservation-note">
                    {reservationNote.trim()}
                  </Text>
                </View>
              ) : null}
              <View style={styles.reviewItem}>
                <Text style={styles.reviewLabel}>Photos</Text>
                {photos.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {photos.map((item, index) => (
                      <Image
                        key={item.key}
                        source={{ uri: item.uri }}
                        style={styles.reviewThumb}
                        testID={
                          index === 0
                            ? 'onboarding-photo-preview'
                            : `onboarding-photo-preview-${index}`
                        }
                      />
                    ))}
                  </ScrollView>
                ) : (
                  <Text style={styles.reviewValue}>None</Text>
                )}
              </View>
              {freeParking ? null : (
                <View style={styles.reviewItem}>
                  <Text style={styles.reviewLabel}>Payment</Text>
                  <Text style={styles.reviewValue}>Cash only</Text>
                </View>
              )}

              {isAdmin ? (
                <View testID="onboarding-release">
                  <View style={styles.switchRow}>
                    <Text style={[styles.switchLabel, { flex: 1 }]}>Mark as verified</Text>
                    <Switch
                      value={verifyNow}
                      onValueChange={setVerifyNow}
                      disabled={!!createdLocationId}
                      accessibilityLabel="Mark as verified"
                      testID="onboarding-verify"
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={[styles.switchLabel, { flex: 1 }]}>Publish now</Text>
                    <Switch
                      value={publishNow}
                      onValueChange={setPublishNow}
                      disabled={!!createdLocationId}
                      accessibilityLabel="Publish now"
                      testID="onboarding-publish"
                    />
                  </View>
                </View>
              ) : null}

              <View style={styles.info}>
                <Text style={styles.infoText} testID="onboarding-release-note">
                  {listingReleaseNote(release)}
                </Text>
              </View>
            </View>
          )}

          {error ? (
            <Text style={styles.error} testID="onboarding-error">
              {error}
            </Text>
          ) : null}
          {photoError && createdLocationId ? (
            <View style={styles.photoRetry} testID="onboarding-photo-failed">
              <Text style={styles.error}>{photoError}</Text>
              <Button
                title="Retry photo"
                variant="outline"
                onPress={handleFinish}
                loading={submitting}
                testID="onboarding-photo-retry"
              />
              <Button
                title="Continue without photo"
                variant="outline"
                onPress={() => openListing(createdLocationId)}
                disabled={submitting}
                testID="onboarding-skip-photo"
              />
            </View>
          ) : null}

          <View style={styles.navigation}>
            {step > 1 && !createdLocationId && (
              <Button title="Back" variant="outline" onPress={handleBack} disabled={submitting} />
            )}
            {createdLocationId ? (
              photoError ? null : (
                <>
                  <Button
                    title="Retry"
                    onPress={handleFinish}
                    loading={submitting}
                    disabled={submitting}
                    testID="onboarding-retry"
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Open listing"
                    variant="outline"
                    onPress={() => openListing(createdLocationId)}
                    disabled={submitting}
                    testID="onboarding-open-listing"
                  />
                </>
              )
            ) : step < 5 ? (
              <Button
                title="Next"
                onPress={handleNext}
                testID="onboarding-next"
                style={{ flex: 1, marginLeft: step > 1 ? theme.spacing.md : 0 }}
              />
            ) : (
              <Button
                title={listingSubmitTitle(release.publish)}
                onPress={handleFinish}
                loading={submitting}
                disabled={submitting}
                testID="onboarding-submit"
                style={{ flex: 1, marginLeft: theme.spacing.md }}
              />
            )}
          </View>
        </View>
      </ScrollView>
      <ListingLeaveDialog visible={leave.visible} onStay={leave.stay} onLeave={leave.leave} />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  progress: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.lg,
  },
  progressDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.colors.border,
  },
  progressDotActive: {
    backgroundColor: theme.colors.primary,
  },
  stepTitle: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  stepContent: {
    padding: theme.spacing.lg,
  },
  stepHeading: {
    ...theme.typography.h3,
    marginBottom: theme.spacing.md,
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
  row: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  help: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.md,
  },
  reviewThumb: {
    width: 120,
    height: 90,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
    marginRight: theme.spacing.sm,
  },
  photoRetry: {
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  info: {
    marginTop: theme.spacing.lg,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surfaceDark,
    borderRadius: theme.borderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
  },
  infoTitle: {
    ...theme.typography.body,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  infoText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  reviewItem: {
    marginBottom: theme.spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  switchLabel: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '600' },
  switchHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  reviewLabel: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  reviewValue: {
    ...theme.typography.body,
    fontWeight: '500',
  },
  navigation: {
    flexDirection: 'row',
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  error: {
    ...theme.typography.body,
    color: theme.colors.danger,
    paddingHorizontal: theme.spacing.lg,
  },
});
