import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Image,
  Switch,
  Pressable,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { FacilityPhotoField } from '../../src/components/FacilityPhotoField';
import { ListingHoursFields } from '../../src/components/ListingHoursFields';
import { VehicleTypeChips } from '../../src/components/VehicleTypeChips';
import { ListingLeaveDialog } from '../../src/components/ListingLeaveDialog';
import { ListingRateSheet } from '../../src/components/ListingRateSheet';
import { EvChargersSwitch } from '../../src/components/EvChargersSwitch';
import { OvernightFields } from '../../src/components/OvernightFields';
import { ReservationSettingsFields } from '../../src/components/ReservationSettingsFields';
import { MapPinPicker } from '../../src/components/map/MapPinPicker';
import { getGeocoder, resolveListingAddress } from '../../src/lib/geocoding';
import {
  normalizeReservationNote,
  reservationErrorMessage,
  reservationNoteError,
} from '../../src/lib/reservations';
import {
  durationToMinutes,
  parseReservationFee,
  reservationPolicyError,
  type DurationUnit,
} from '../../src/lib/reservationPolicy';
import { supabase } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/stores/authStore';
import { vehicleTypesLabel, vehicleTypesToStore } from '../../src/lib/areas';
import {
  AREAS_STEP_NOTE,
  areaCapacityReview,
  defaultListingAreas,
  listingAreaIssues,
  listingCreateCapacity,
  newListingArea,
  type ListingAreaDraft,
} from '../../src/lib/listingAreas';
import { describeListingHours, listingHoursIssue } from '../../src/lib/listingHours';
import { parseListingCapacity } from '../../src/lib/listingCapacity';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS } from '../../src/lib/searchFilters';
import type { ListingPhotoDraft } from '../../src/lib/listingPhotos';
import { applyListingPhotos } from '../../src/lib/storageUpload';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import {
  RATES_FEES_NOTE,
  RATES_STEP_NOTE,
  listingRateDaysLabel,
  listingRateIssues,
  newListingRate,
  rateVehicleTypes,
  regularListingRate,
  syncListingRateAreas,
  type ListingRateDraft,
} from '../../src/lib/listingRates';
import { normalizeDays } from '../../src/lib/rateForm';
import { defaultRateParams, describeDefaultRate, rateErrorMessage } from '../../src/lib/rates';
import type { Coordinate } from '../../src/components/map/types';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { useConfirmLeave } from '../../src/hooks/useConfirmLeave';
import { useInvalidFields } from '../../src/hooks/useInvalidFields';
import {
  LISTING_STEP_COUNT,
  listingIssues,
  messageListingIssue,
  nameListingIssue,
  stepForListingField,
} from '../../src/lib/listingForm';
import { listingLandingRoute } from '../../src/lib/listingRoutes';
import {
  OVERNIGHT_SAVE_FIRST,
  overnightContinueIssue,
  overnightReviewLabel,
  overnightSaveArgs,
  overnightSaveMessage,
} from '../../src/lib/overnight';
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
  const [areas, setAreas] = React.useState<ListingAreaDraft[]>(defaultListingAreas);
  const areaKey = React.useRef(1);
  const areaIdsRef = React.useRef<Record<string, string>>({});
  const [rates, setRates] = React.useState<ListingRateDraft[]>([]);
  const rateKey = React.useRef(1);
  const [sheetRate, setSheetRate] = React.useState<ListingRateDraft | null>(null);
  const [rateToDelete, setRateToDelete] = React.useState<ListingRateDraft | null>(null);
  const openedStarterRate = React.useRef(false);
  const savedRateIds = React.useRef<Record<string, string>>({});
  const [openAllDay, setOpenAllDay] = React.useState(false);
  const [opens, setOpens] = React.useState('');
  const [closes, setCloses] = React.useState('');
  const hoursApplied = React.useRef(false);
  const [pin, setPin] = React.useState<Coordinate>({ latitude: 16.412, longitude: 120.596 });
  const [freeParking, setFreeParking] = React.useState(false);
  // PAD-9: unchecked by default.
  const [hasEvChargers, setHasEvChargers] = React.useState(false);
  const [publishNow, setPublishNow] = React.useState(false);
  const [verifyNow, setVerifyNow] = React.useState(false);
  const isAdmin = !!user?.is_admin;
  const release = listingReleaseForSubmit(isAdmin, publishNow, verifyNow);
  const [allowReservations, setAllowReservations] = React.useState(false);
  const [overnight, setOvernight] = React.useState(false);
  const [overnightEditing, setOvernightEditing] = React.useState(true);
  const [overnightStart, setOvernightStart] = React.useState('');
  const [overnightEnd, setOvernightEnd] = React.useState('');
  const [overnightPrice, setOvernightPrice] = React.useState('');
  const [reservationNote, setReservationNote] = React.useState('');
  const [reservationFee, setReservationFee] = React.useState('');
  const [unpaidAmount, setUnpaidAmount] = React.useState('5');
  const [unpaidUnit, setUnpaidUnit] = React.useState<DurationUnit>('minutes');
  const [validityAmount, setValidityAmount] = React.useState('30');
  const [validityUnit, setValidityUnit] = React.useState<DurationUnit>('minutes');
  const [endRequired, setEndRequired] = React.useState(false);
  const [skipApproval, setSkipApproval] = React.useState(false);
  const [rules, setRules] = React.useState('');
  const [photos, setPhotos] = React.useState<ListingPhotoDraft[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [createdLocationId, setCreatedLocationId] = React.useState<string | null>(null);
  const [photoError, setPhotoError] = React.useState<string | null>(null);
  const fields = useInvalidFields();
  const leave = useConfirmLeave();

  const updateAreas = (next: ListingAreaDraft[]) => {
    setRates((current) =>
      syncListingRateAreas(
        current,
        next.map((area) => area.key)
      )
    );
    setAreas(next);
  };

  const patchArea = (key: string, patch: Partial<ListingAreaDraft>) => {
    updateAreas(areas.map((area) => (area.key === key ? { ...area, ...patch } : area)));
  };

  const openRate = (rate: ListingRateDraft) => {
    setSheetRate({ ...rate, days: [...rate.days], areaKeys: [...rate.areaKeys] });
  };

  React.useEffect(() => {
    if (step !== 4 || freeParking) setSheetRate(null);
  }, [step, freeParking]);

  React.useEffect(() => {
    if (step !== 4 || freeParking || openedStarterRate.current) return;
    openedStarterRate.current = true;
    const draft = regularListingRate(areas.map((area) => area.key));
    setSheetRate({ ...draft, days: [...draft.days], areaKeys: [...draft.areaKeys] });
  }, [step, freeParking, areas]);

  const saveRate = (rate: ListingRateDraft) => {
    setRates((current) =>
      current.some((item) => item.key === rate.key)
        ? current.map((item) => (item.key === rate.key ? rate : item))
        : [...current, rate]
    );
    setSheetRate(null);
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

  const stopForOvernight = (issues: ReturnType<typeof listingIssues>, jump = false) => {
    const open = issues.filter((issue) => issue.message !== OVERNIGHT_SAVE_FIRST);
    if (reject(open, jump)) return true;
    if (open.length !== issues.length) {
      setError(OVERNIGHT_SAVE_FIRST);
      return true;
    }
    return false;
  };

  const handleNext = () => {
    setError(null);
    const hoursIssue = listingHoursIssue(openAllDay, opens, closes);
    const areaIssue = listingAreaIssues(areas)[0];
    const rateIssues = freeParking ? [] : listingRateIssues(rates, areas);
    const issues = listingIssues(
      step === 1
        ? [
            nameListingIssue(locationName),
            messageListingIssue(hoursIssue?.field ?? 'opens', hoursIssue?.message ?? null),
          ]
        : step === 3
          ? [areaIssue ? messageListingIssue(areaIssue.field, areaIssue.message) : null]
          : step === 4
            ? [
                ...rateIssues.map((issue) => messageListingIssue(issue.field, issue.message)),
                ...(freeParking
                  ? []
                  : [
                      overnightContinueIssue(
                        overnight,
                        overnightEditing,
                        overnightStart,
                        overnightEnd,
                        overnightPrice
                      ),
                    ]),
              ]
            : step === 5
              ? [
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
                ]
              : []
    );
    if (stopForOvernight(issues)) return;
    if (step < LISTING_STEP_COUNT) setStep(step + 1);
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
    // Open Availability for the new listing, replacing the form in history so Back
    // cannot return to a submitted form.
    leave.allow();
    router.replace(listingLandingRoute(locationId));
  };

  const handleFinish = async () => {
    const hoursIssue = listingHoursIssue(openAllDay, opens, closes);
    const areaIssue = listingAreaIssues(areas)[0];
    const issues = listingIssues([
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
      areaIssue ? messageListingIssue(areaIssue.field, areaIssue.message) : null,
      ...(freeParking
        ? []
        : [
            ...listingRateIssues(rates, areas).map((issue) =>
              messageListingIssue(issue.field, issue.message)
            ),
            overnightContinueIssue(
              overnight,
              overnightEditing,
              overnightStart,
              overnightEnd,
              overnightPrice
            ),
          ]),
    ]);
    if (stopForOvernight(issues, true)) return;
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
      const created = listingCreateCapacity(areas);
      if (!locationId) {
        const { data, error: rpcError } = await supabase.rpc('create_location', {
          p_name: locationName.trim(),
          p_address: listingAddress,
          p_lat: pin.latitude,
          p_lng: pin.longitude,
          p_capacity: created.capacity,
          // Paid listings get no default rate. The amount is unused; Free parking
          // still creates its own Free rate.
          p_hourly_amount: 0,
          p_is_free: freeParking,
          p_has_ev_chargers: hasEvChargers,
          p_monitored: created.monitored,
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
      }

      if (locationId) {
        for (const draft of areas) {
          let areaId = areaIdsRef.current[draft.key];
          if (!areaId && draft.isMain) {
            const { data: area, error: areaLoadError } = await supabase
              .from('areas')
              .select('id')
              .eq('location_id', locationId)
              .eq('is_main', true)
              .maybeSingle();
            if (areaLoadError || !area) {
              setError('Listing created, but the areas were not saved. Tap Retry.');
              return;
            }
            areaId = area.id;
            areaIdsRef.current[draft.key] = areaId;
          } else if (!areaId) {
            const { data: createdArea, error: createAreaError } = await supabase.rpc(
              'upsert_area',
              { p_location_id: locationId, p_name: draft.name.trim() }
            );
            if (createAreaError || createdArea?.error || !createdArea?.area_id) {
              setError('Listing created, but the areas were not saved. Tap Retry.');
              return;
            }
            areaId = createdArea.area_id as string;
            areaIdsRef.current[draft.key] = areaId;
          }
          const parsed = draft.trackCapacity ? parseListingCapacity(draft.capacity) : null;
          const { data: areaData, error: areaError } = await supabase.rpc('set_area_settings', {
            p_area_id: areaId,
            p_capacity: parsed && !('error' in parsed) ? parsed.capacity : null,
            p_vehicle_types: vehicleTypesToStore(draft.vehicleTypes, VEHICLE_TYPES.length),
            p_monitored: draft.trackCapacity,
          });
          if (areaError || areaData?.error) {
            setError('Listing created, but the areas were not saved. Tap Retry.');
            return;
          }
        }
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

      if (!freeParking && locationId) {
        for (const draft of rates) {
          for (const areaKey of draft.areaKeys) {
            const savedKey = `${draft.key}:${areaKey}`;
            if (savedRateIds.current[savedKey]) continue;
            const areaId = areaIdsRef.current[areaKey];
            if (!areaId) {
              setError('Listing created, but the rates were not saved. Tap Retry.');
              return;
            }
            const { data: rateData, error: rateError } = await supabase.rpc('upsert_rate', {
              p_location_id: locationId,
              p_name: draft.name.trim(),
              p_is_default: false,
              p_area_id: areaId,
              p_days_of_week: draft.days.length ? normalizeDays(draft.days) : null,
              ...defaultRateParams(draft),
            });
            if (rateError || rateData?.error) {
              setError(
                `Listing created, but the rates were not saved: ${
                  rateError?.message || rateErrorMessage(rateData?.error)
                }. Tap Retry to save them.`
              );
              return;
            }
            savedRateIds.current[savedKey] = String(rateData?.rate_id ?? savedKey);
          }
        }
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

      if (locationId && !freeParking) {
        const { data: overnightData, error: overnightError } = await supabase.rpc('set_overnight', {
          p_location_id: locationId,
          ...overnightSaveArgs(overnight, overnightStart, overnightEnd, overnightPrice),
        });
        if (overnightError || overnightData?.error) {
          setError(
            overnightSaveMessage(
              overnightData?.error,
              overnightError?.message || 'Listing created, but overnight was not saved. Tap Retry.'
            )
          );
          return;
        }
      }

      const { data: flagData, error: flagError } = await supabase.rpc('set_reservation_requests', {
        p_location_id: locationId,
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
            {Array.from({ length: LISTING_STEP_COUNT }, (_, index) => index + 1).map((i) => (
              <View key={i} style={[styles.progressDot, i <= step && styles.progressDotActive]} />
            ))}
          </View>

          <Text style={styles.stepTitle} testID="onboarding-step">
            Step {step} of {LISTING_STEP_COUNT}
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
              <Text style={styles.stepHeading}>Areas</Text>
              <Text style={styles.help} testID="onboarding-areas-note">
                {AREAS_STEP_NOTE}
              </Text>
              {areas.map((area) => (
                <View key={area.key} style={styles.areaCard} testID={`onboarding-area-${area.key}`}>
                  <View ref={fields.bindBox('areaName')} collapsable={false}>
                    <View style={styles.areaNameRow}>
                      <Text style={styles.areaNameLabel}>Area name *</Text>
                      {area.isMain || areas.length <= 1 ? null : (
                        <Pressable
                          onPress={() =>
                            updateAreas(areas.filter((item) => item.key !== area.key))
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${area.name}`}
                          hitSlop={8}
                          testID={`onboarding-area-delete-${area.key}`}
                        >
                          <Ionicons name="trash-outline" size={22} color={theme.colors.danger} />
                        </Pressable>
                      )}
                    </View>
                    <TextInput
                      style={fields.inputStyle('areaName', styles.input)}
                      value={area.name}
                      editable={!area.isMain}
                      onChangeText={(value) => {
                        patchArea(area.key, { name: value });
                        fields.clear('areaName');
                      }}
                      testID={`onboarding-area-name-${area.key}`}
                    />
                  </View>
                  <Text style={styles.label}>Allowed vehicles</Text>
                  <View ref={fields.bindBox('vehicles')} collapsable={false}>
                    <VehicleTypeChips
                      value={area.vehicleTypes}
                      hint="Choose at least one."
                      onChange={(next) => {
                        patchArea(area.key, { vehicleTypes: next });
                        fields.clear('vehicles');
                      }}
                      testID={`onboarding-vehicles-${area.key}`}
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.switchLabel}>Track capacity</Text>
                      <Text style={styles.switchHint}>Control the number of spots are free</Text>
                    </View>
                    <Switch
                      value={area.trackCapacity}
                      onValueChange={(on) => patchArea(area.key, { trackCapacity: on })}
                      accessibilityLabel={`Track capacity for ${area.name}`}
                      testID={`onboarding-track-${area.key}`}
                    />
                  </View>
                  {area.trackCapacity ? (
                    <View ref={fields.bindBox('capacity')} collapsable={false}>
                      <Text style={styles.label}>Total Capacity *</Text>
                      <TextInput
                        ref={fields.bindInput('capacity')}
                        style={fields.inputStyle('capacity', styles.input)}
                        value={area.capacity}
                        onChangeText={(value) => {
                          patchArea(area.key, { capacity: value });
                          fields.clear('capacity');
                        }}
                        placeholder="10"
                        keyboardType="number-pad"
                        testID={`onboarding-capacity-${area.key}`}
                      />
                    </View>
                  ) : null}
                </View>
              ))}
              <Button
                title="Add area"
                icon="add"
                variant="outline"
                onPress={() => {
                  const key = `area-${areaKey.current++}`;
                  updateAreas([...areas, newListingArea(`Area ${areas.length + 1}`, key)]);
                }}
                testID="onboarding-area-add"
              />
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepContent} testID="onboarding-step-4">
              <Text style={styles.stepHeading}>Rates</Text>
              <Text style={styles.help} testID="onboarding-rates-note">
                {RATES_STEP_NOTE} <Text testID="onboarding-rates-fees">{RATES_FEES_NOTE}</Text>
              </Text>
              <View style={[styles.switchRow, styles.freeParkingRow]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Free parking</Text>
                  <Text style={styles.switchHint}>
                    Drivers are not charged. A rate is not required.
                  </Text>
                </View>
                <Switch
                  value={freeParking}
                  onValueChange={setFreeParking}
                  accessibilityLabel="Free parking"
                  testID="onboarding-free"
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
                  testID="onboarding-overnight"
                />
              )}
              {freeParking
                ? null
                : rates.map((rate) => {
                    const linked = areas.filter((area) => rate.areaKeys.includes(area.key));
                    return (
                      <View
                        key={rate.key}
                        style={styles.areaCard}
                        testID={`onboarding-rate-${rate.key}`}
                      >
                        <View style={styles.rateTitleRow}>
                          <Text style={styles.rateName}>{rate.name}</Text>
                          <Pressable
                            onPress={() => openRate(rate)}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${rate.name}`}
                            hitSlop={8}
                            testID={`onboarding-rate-edit-${rate.key}`}
                          >
                            <Ionicons name="pencil" size={22} color={theme.colors.primary} />
                          </Pressable>
                          <Pressable
                            onPress={() => setRateToDelete(rate)}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${rate.name}`}
                            hitSlop={8}
                            testID={`onboarding-rate-delete-${rate.key}`}
                          >
                            <Ionicons name="trash-outline" size={22} color={theme.colors.danger} />
                          </Pressable>
                        </View>
                        <View style={styles.rateFields}>
                          <Text style={styles.rateField}>{describeDefaultRate(rate)}</Text>
                          <Text style={styles.rateField}>
                            <Text style={styles.rateFieldLabel}>Days: </Text>
                            {listingRateDaysLabel(rate.days)}
                          </Text>
                          <Text style={styles.rateField}>
                            <Text style={styles.rateFieldLabel}>
                              {linked.length > 1 ? 'Areas' : 'Area'}:{' '}
                            </Text>
                            {linked.map((area) => area.name).join(', ') || 'None'}
                          </Text>
                          <Text style={styles.rateField}>
                            <Text style={styles.rateFieldLabel}>Vehicles: </Text>
                            {vehicleTypesLabel(
                              rateVehicleTypes(rate.areaKeys, areas),
                              VEHICLE_TYPE_LABELS,
                              VEHICLE_TYPES.length
                            )}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
              {freeParking ? null : (
                <Button
                  title="Add rate"
                  icon="add"
                  variant="outline"
                  onPress={() =>
                    openRate(
                      newListingRate(
                        `rate-${rateKey.current++}`,
                        areas.map((area) => area.key)
                      )
                    )
                  }
                  testID="onboarding-rate-add"
                />
              )}
            </View>
          )}

          {step === 5 && (
            <View style={styles.stepContent} testID="onboarding-step-5">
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
                feeTestID="onboarding-reservation-fee"
                switchTestID="onboarding-reservations"
                noteTestID="onboarding-reservation-note"
              />

              <Text style={styles.label}>Photos (optional)</Text>
              <FacilityPhotoField photos={photos} onChange={setPhotos} testID="onboarding-photo" />
            </View>
          )}

          {step === 6 && (
            <View style={styles.stepContent} testID="onboarding-step-6">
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
              {areas.map((area) => (
                <View
                  key={area.key}
                  style={styles.reviewItem}
                  testID={`onboarding-review-area-${area.key}`}
                >
                  <Text style={styles.reviewLabel}>{area.name}</Text>
                  <Text
                    style={styles.reviewValue}
                    testID={`onboarding-review-vehicles-${area.key}`}
                  >
                    {vehicleTypesLabel(
                      area.vehicleTypes,
                      VEHICLE_TYPE_LABELS,
                      VEHICLE_TYPES.length
                    )}
                    {areaCapacityReview(area) ? ` · ${areaCapacityReview(area)}` : ''}
                  </Text>
                </View>
              ))}
              {freeParking ? (
                <View style={styles.reviewItem}>
                  <Text style={styles.reviewLabel}>Price</Text>
                  <Text style={styles.reviewValue} testID="onboarding-review-price">
                    Free
                  </Text>
                </View>
              ) : (
                rates.map((rate) => (
                  <View
                    key={rate.key}
                    style={styles.reviewItem}
                    testID={`onboarding-review-rate-${rate.key}`}
                  >
                    <Text style={styles.reviewLabel}>{rate.name}</Text>
                    <Text
                      style={styles.reviewValue}
                      testID={rate.key === 'regular' ? 'onboarding-review-price' : undefined}
                    >
                      {describeDefaultRate(rate)} · {listingRateDaysLabel(rate.days)} ·{' '}
                      {areas
                        .filter((area) => rate.areaKeys.includes(area.key))
                        .map((area) => area.name)
                        .join(', ') || 'No area'}
                    </Text>
                  </View>
                ))
              )}
              {freeParking ? null : (
                <View style={styles.reviewItem}>
                  <Text style={styles.reviewLabel}>Overnight</Text>
                  <Text style={styles.reviewValue} testID="onboarding-review-overnight">
                    {overnightReviewLabel(overnight, overnightStart, overnightEnd, overnightPrice)}
                  </Text>
                </View>
              )}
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
                  {allowReservations && !freeParking
                    ? `Requests allowed · fee ₱${reservationFee || '—'}${
                        skipApproval ? ' · pay without approval' : ''
                      }`
                    : 'Requests off'}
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
            ) : step < LISTING_STEP_COUNT ? (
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
      <ListingRateSheet
        rate={sheetRate}
        areas={areas}
        onClose={() => setSheetRate(null)}
        onSave={saveRate}
      />
      <Modal
        visible={!!rateToDelete}
        transparent
        animationType="fade"
        onRequestClose={() => setRateToDelete(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog} testID="onboarding-rate-delete-dialog">
            <Text style={styles.dialogTitle}>Delete '{rateToDelete?.name}'?</Text>
            <Text style={styles.dialogBody}>This removes the rate from the listing.</Text>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => {
                if (!rateToDelete) return;
                setRates((current) => current.filter((item) => item.key !== rateToDelete.key));
                if (sheetRate?.key === rateToDelete.key) setSheetRate(null);
                setRateToDelete(null);
              }}
              testID="onboarding-rate-delete-confirm"
            />
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setRateToDelete(null)}
              testID="onboarding-rate-delete-cancel"
            />
          </View>
        </View>
      </Modal>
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
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  dialog: {
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  dialogTitle: { ...theme.typography.h3 },
  dialogBody: { ...theme.typography.body, color: theme.colors.text.secondary },
  areaNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  areaNameLabel: { ...theme.typography.body, fontWeight: '600', flex: 1 },
  freeParkingRow: { marginBottom: theme.spacing.lg },
  rateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  rateName: { ...theme.typography.body, fontWeight: '600', flex: 1 },
  rateFields: { gap: 2 },
  rateField: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    lineHeight: 18,
  },
  rateFieldLabel: { fontWeight: '600', color: theme.colors.text.primary },
  areaCard: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 12,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    gap: theme.spacing.sm,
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
