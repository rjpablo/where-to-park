import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { PaymentOptionQr } from '../../src/components/PaymentOptionQr';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { ACTIVITY_TYPES, activityLabel } from '../../src/lib/activity';
import {
  activityLoggingOrder,
  activityLoggingSummary,
  parseDisabledActivityTypes,
  withActivityLogging,
} from '../../src/lib/activityLogging';
import { parseSearchCapKm, searchCapKm } from '../../src/lib/distance';
import {
  parseSearchRefreshMaxAgeInput,
  parseSearchRefreshMaxAgeMin,
  parseSearchRefreshOnMove,
} from '../../src/lib/searchOnMove';
import { parseMinAppVersion, parseMinAppVersionInput } from '../../src/lib/appVersion';
import {
  affiliateLastOpenedLabel,
  affiliateLinkFieldLabel,
  affiliateOpenCountLabel,
  parseAffiliateLinkUrl,
} from '../../src/lib/affiliateLink';
import { loadAffiliateLinkConfig } from '../../src/lib/affiliateLinkOpen';
import {
  BACKEND_ENVIRONMENTS,
  parseBackendEnvironment,
  type BackendEnvironment,
} from '../../src/lib/backendEnvironment';
import {
  defaultCenterPlaceLabel,
  parseDefaultMapCenter,
  type MapCenter,
} from '../../src/lib/defaultMapCenter';
import { getGeocoder } from '../../src/lib/geocoding';
import {
  parsePaymentOptions,
  paymentOptionTypeLabel,
  type PaymentOption,
} from '../../src/lib/paymentOptions';
import {
  CUSTOM_AD_TYPES,
  customAdTypeActiveLabel,
  parseCustomAds,
  type CustomAd,
} from '../../src/lib/customAds';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';

/**
 * Admin › System Settings. The search radius cap: guests read it through
 * get_search_radius_cap; saving goes through admin_set_search_radius_cap, which refuses
 * anyone who is not an admin. PAD-35: the minimum app version (get_min_app_version /
 * admin_set_min_app_version); empty means no minimum and the update check is skipped.
 * The default map centre (get_default_map_center) is where Find Parking opens when
 * location access is denied. Edit opens a map; Clear removes it.
 */
export default function AdminSettingsScreen() {
  const router = useRouter();
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const [km, setKm] = useState('50');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshOnMove, setRefreshOnMove] = useState(false);
  const [refreshLoaded, setRefreshLoaded] = useState(false);
  const [refreshSaving, setRefreshSaving] = useState(false);
  const [refreshAge, setRefreshAge] = useState('5');
  const [refreshAgeSaving, setRefreshAgeSaving] = useState(false);
  const [refreshAgeError, setRefreshAgeError] = useState<string | null>(null);
  const [minVersion, setMinVersion] = useState('');
  const [savedMinVersion, setSavedMinVersion] = useState<string | null>(null);
  const [minLoading, setMinLoading] = useState(true);
  const [minSaving, setMinSaving] = useState(false);
  const [minError, setMinError] = useState<string | null>(null);
  const [center, setCenter] = useState<MapCenter | null>(null);
  const [centerLoaded, setCenterLoaded] = useState(false);
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [placeLoading, setPlaceLoading] = useState(false);
  const [centerSaving, setCenterSaving] = useState(false);
  const [centerError, setCenterError] = useState<string | null>(null);
  const [disabledLogging, setDisabledLogging] = useState<string[]>([]);
  const [logLoaded, setLogLoaded] = useState(false);
  const [logSaving, setLogSaving] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const [logSheet, setLogSheet] = useState(false);
  const [backendEnvironment, setBackendEnvironment] = useState<BackendEnvironment>('production');
  const [backendLoaded, setBackendLoaded] = useState(false);
  const [backendSaving, setBackendSaving] = useState(false);
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [paymentLoaded, setPaymentLoaded] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [deleteOption, setDeleteOption] = useState<PaymentOption | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [customAds, setCustomAds] = useState<CustomAd[]>([]);
  const [customAdsLoaded, setCustomAdsLoaded] = useState(false);
  const [customAdsError, setCustomAdsError] = useState<string | null>(null);
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [savedAffiliateUrl, setSavedAffiliateUrl] = useState<string | null>(null);
  const [affiliateCount, setAffiliateCount] = useState(0);
  const [affiliateLastOpened, setAffiliateLastOpened] = useState<string | null>(null);
  const [affiliateLoaded, setAffiliateLoaded] = useState(false);
  const [affiliateSaving, setAffiliateSaving] = useState(false);
  const [affiliateError, setAffiliateError] = useState<string | null>(null);
  const [affiliateEditing, setAffiliateEditing] = useState(false);
  const affiliateEditingRef = React.useRef(false);
  affiliateEditingRef.current = affiliateEditing;
  const { height: windowHeight } = useWindowDimensions();

  const loadBackend = React.useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc('get_backend_environment');
    if (!rpcError) setBackendEnvironment(parseBackendEnvironment(data));
    setBackendLoaded(true);
  }, []);

  const saveBackend = async (next: BackendEnvironment) => {
    setBackendSaving(true);
    setBackendEnvironment(next);
    const { data, error: rpcError } = await supabase.rpc('admin_set_backend_environment', {
      p_environment: next,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      void loadBackend();
    } else {
      setError(null);
      showToast('Saved', 'success');
    }
    setBackendSaving(false);
  };

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_search_radius_cap');
    if (rpcError || data == null) {
      setError(rpcError?.message || 'Could not load settings');
    } else {
      setKm(String(searchCapKm(Number(data))));
    }
    setLoading(false);
  }, []);

  const loadRefresh = React.useCallback(async () => {
    const [{ data, error: rpcError }, age] = await Promise.all([
      supabase.rpc('get_search_refresh_on_move'),
      supabase.rpc('get_search_refresh_max_age_min'),
    ]);
    if (!rpcError) setRefreshOnMove(parseSearchRefreshOnMove(data));
    if (!age.error) setRefreshAge(String(parseSearchRefreshMaxAgeMin(age.data)));
    setRefreshLoaded(true);
  }, []);

  const saveRefreshAge = async () => {
    const parsed = parseSearchRefreshMaxAgeInput(refreshAge);
    if ('error' in parsed) {
      setRefreshAgeError(parsed.error);
      return;
    }
    setRefreshAgeSaving(true);
    setRefreshAgeError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_search_refresh_max_age_min', {
      p_minutes: parsed.minutes,
    });
    if (rpcError || data?.error) {
      setRefreshAgeError(rpcError?.message || String(data?.error));
    } else {
      setRefreshAge(String(parsed.minutes));
      showToast('Saved', 'success');
    }
    setRefreshAgeSaving(false);
  };

  const toggleRefresh = async (enabled: boolean) => {
    setRefreshSaving(true);
    setRefreshOnMove(enabled);
    const { data, error: rpcError } = await supabase.rpc('admin_set_search_refresh_on_move', {
      p_enabled: enabled,
    });
    if (rpcError || data?.error) {
      setRefreshOnMove(!enabled);
      setError(rpcError?.message || String(data?.error));
    } else {
      setError(null);
    }
    setRefreshSaving(false);
  };

  const loadMinVersion = React.useCallback(async () => {
    setMinLoading(true);
    setMinError(null);
    const { data, error: rpcError } = await supabase.rpc('get_min_app_version');
    if (rpcError) {
      setMinError(rpcError.message || 'Could not load the minimum app version');
    } else {
      const current = parseMinAppVersion(data);
      setSavedMinVersion(current);
      setMinVersion(current ?? '');
    }
    setMinLoading(false);
  }, []);

  const saveMinVersion = async (raw: string) => {
    const parsed = parseMinAppVersionInput(raw);
    if ('error' in parsed) {
      setMinError(parsed.error);
      return;
    }
    setMinSaving(true);
    setMinError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_min_app_version', {
      p_version: parsed.version,
    });
    if (rpcError || data?.error) {
      setMinError(rpcError?.message || String(data?.error));
    } else {
      const stored = parseMinAppVersion(data?.min_app_version);
      setSavedMinVersion(stored);
      setMinVersion(stored ?? '');
      showToast(stored ? 'Saved' : 'Minimum app version cleared', 'success');
    }
    setMinSaving(false);
  };

  const loadAffiliate = React.useCallback(async () => {
    setAffiliateLoaded(false);
    setAffiliateError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_get_affiliate_link_settings');
    if (rpcError || data?.error) {
      setAffiliateError(rpcError?.message || String(data?.error) || 'Could not load the affiliate link');
    } else {
      const url = parseAffiliateLinkUrl(data?.url);
      setSavedAffiliateUrl(url);
      if (!affiliateEditingRef.current) setAffiliateUrl(url ?? '');
      setAffiliateCount(typeof data?.open_count === 'number' ? data.open_count : 0);
      setAffiliateLastOpened(typeof data?.last_opened_at === 'string' ? data.last_opened_at : null);
    }
    setAffiliateLoaded(true);
  }, []);

  const saveAffiliate = async (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed && !parseAffiliateLinkUrl(trimmed)) {
      setAffiliateError('Enter a link that starts with http:// or https://');
      return;
    }
    setAffiliateSaving(true);
    setAffiliateError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_affiliate_link_url', {
      p_url: trimmed,
    });
    if (rpcError || data?.error) {
      setAffiliateError(rpcError?.message || String(data?.error));
    } else {
      const stored = parseAffiliateLinkUrl(data?.url);
      setSavedAffiliateUrl(stored);
      setAffiliateUrl(stored ?? '');
      setAffiliateEditing(false);
      void loadAffiliateLinkConfig();
      showToast(stored ? 'Saved' : 'Affiliate link cleared', 'success');
      void loadAffiliate();
    }
    setAffiliateSaving(false);
  };

  const loadCenter = React.useCallback(async () => {
    setCenterLoaded(false);
    setCenterError(null);
    const { data, error: rpcError } = await supabase.rpc('get_default_map_center');
    if (rpcError) {
      setCenterError(rpcError.message || 'Could not load the default map center');
      setCenter(null);
    } else {
      setCenter(parseDefaultMapCenter(data));
    }
    setCenterLoaded(true);
  }, []);

  useEffect(() => {
    if (!centerLoaded || !center) {
      setPlaceName(null);
      setPlaceLoading(false);
      return;
    }
    let cancelled = false;
    setPlaceLoading(true);
    void (async () => {
      let name: string | null = null;
      try {
        name = await getGeocoder().reverseAddress({
          latitude: center.lat,
          longitude: center.lng,
        });
      } catch {
        name = null;
      }
      if (cancelled) return;
      setPlaceName(name);
      setPlaceLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [center, centerLoaded]);

  const clearCenter = async () => {
    setCenterSaving(true);
    setCenterError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_default_map_center', {
      p_lat: null,
      p_lng: null,
    });
    if (rpcError || data?.error) {
      setCenterError(rpcError?.message || String(data?.error));
    } else {
      setCenter(null);
      setPlaceName(null);
      showToast('Default map center cleared', 'success');
    }
    setCenterSaving(false);
  };

  const loadPaymentOptions = React.useCallback(async () => {
    setPaymentError(null);
    const { data, error: rpcError } = await supabase.rpc('get_payment_options');
    if (rpcError) {
      setPaymentError(rpcError.message || 'Could not load payment options');
      setPaymentOptions([]);
    } else {
      setPaymentOptions(parsePaymentOptions(data));
    }
    setPaymentLoaded(true);
  }, []);

  const confirmDeleteOption = async () => {
    if (!deleteOption) return;
    setDeleting(true);
    setPaymentError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_delete_payment_option', {
      p_id: deleteOption.id,
    });
    if (rpcError || data?.error) {
      setPaymentError(rpcError?.message || String(data?.error));
    } else {
      if (typeof data?.qr_path === 'string' && data.qr_path) {
        await supabase.storage.from('payment-option-qr').remove([data.qr_path]);
      }
      setDeleteOption(null);
      showToast('Payment option deleted', 'success');
      await loadPaymentOptions();
    }
    setDeleting(false);
  };

  const loadCustomAds = React.useCallback(async () => {
    setCustomAdsError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_list_custom_ads');
    if (rpcError || data?.error) {
      setCustomAdsError(rpcError?.message || String(data?.error) || 'Could not load custom ads');
      setCustomAds([]);
    } else {
      setCustomAds(parseCustomAds(data));
    }
    setCustomAdsLoaded(true);
  }, []);

  const loadLogging = React.useCallback(async () => {
    setLogError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_activity_logging');
    if (rpcError || data?.error) {
      setLogError(rpcError?.message || String(data?.error));
    } else {
      setDisabledLogging(parseDisabledActivityTypes(data, ACTIVITY_TYPES));
      setLogLoaded(true);
    }
  }, []);

  const toggleLogging = async (type: string, enabled: boolean) => {
    setLogError(null);
    setLogSaving(type);
    setDisabledLogging((prev) => withActivityLogging(prev, type, enabled));
    const { data, error: rpcError } = await supabase.rpc('admin_set_activity_logging', {
      p_type: type,
      p_enabled: enabled,
    });
    if (rpcError || data?.error) {
      setDisabledLogging((prev) => withActivityLogging(prev, type, !enabled));
      setLogError(rpcError?.message || String(data?.error));
    } else {
      setDisabledLogging(parseDisabledActivityTypes(data, ACTIVITY_TYPES));
    }
    setLogSaving(null);
  };

  useFocusEffect(
    React.useCallback(() => {
      if (user?.is_admin) {
        void load();
        void loadBackend();
        void loadRefresh();
        void loadMinVersion();
        void loadCenter();
        void loadLogging();
        void loadPaymentOptions();
        void loadCustomAds();
        void loadAffiliate();
      }
    }, [
      load,
      loadAffiliate,
      loadBackend,
      loadCenter,
      loadCustomAds,
      loadLogging,
      loadMinVersion,
      loadPaymentOptions,
      loadRefresh,
      user?.is_admin,
    ])
  );

  const save = async () => {
    const parsed = parseSearchCapKm(km);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_search_radius_cap', {
      p_km: parsed.km,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
    } else {
      setKm(String(parsed.km));
      showToast('Saved', 'success');
    }
    setSaving(false);
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="settings-admin-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  return (
    <>
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID={loading ? 'settings-admin-loading' : 'settings-admin-ready'}
    >
      <Text style={styles.sectionTitle}>Backend environment</Text>
      <Text style={styles.intro}>
        Production or staging. A development or preview build shows a warning across the top of the
        screen when this is production, and when it has not been set.
      </Text>
      <View style={styles.row}>
        {BACKEND_ENVIRONMENTS.map((value) => {
          const selected = backendEnvironment === value;
          return (
            <TouchableOpacity
              key={value}
              style={[styles.envChoice, selected && styles.envChoiceSelected]}
              disabled={!backendLoaded || backendSaving}
              onPress={() => void saveBackend(value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Backend environment ${value}`}
              testID={`settings-backend-${value}`}
            >
              <Text style={[styles.envChoiceText, selected && styles.envChoiceTextSelected]}>
                {value}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Payment Options</Text>
      <Text style={styles.intro}>
        GCash and Maya accounts drivers can use when they pay a reservation fee.
      </Text>
      {paymentError ? <Text style={styles.error}>{paymentError}</Text> : null}
      {!paymentLoaded ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : paymentOptions.length === 0 ? (
        <Text style={styles.meta} testID="settings-payment-options-empty">
          No payment options yet.
        </Text>
      ) : (
        paymentOptions.map((option) => (
          <View
            key={option.id}
            style={styles.payCard}
            testID={`settings-payment-option-${option.id}`}
          >
            <View style={styles.payCopy}>
              <Text style={styles.place}>{paymentOptionTypeLabel(option.type)}</Text>
              <Text style={styles.meta}>Account Name: {option.account_name}</Text>
              <Text style={styles.meta}>Account No: {option.account_no}</Text>
              <View style={styles.row}>
                <Button
                  title="Edit"
                  variant="outline"
                  onPress={() =>
                    router.push({
                      pathname: '/admin/payment-option',
                      params: { id: option.id },
                    })
                  }
                  style={styles.rowButton}
                  testID={`settings-payment-option-edit-${option.id}`}
                />
                <Button
                  title="Delete"
                  variant="dangerOutline"
                  onPress={() => setDeleteOption(option)}
                  style={styles.rowButton}
                  testID={`settings-payment-option-delete-${option.id}`}
                />
              </View>
            </View>
            <PaymentOptionQr
              path={option.qr_path}
              testID={`settings-payment-option-qr-${option.id}`}
            />
          </View>
        ))
      )}
      <Button
        title="+ Add"
        onPress={() => router.push('/admin/payment-option')}
        testID="settings-payment-option-add"
      />

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Custom Ads</Text>
      <Text style={styles.intro}>
        Image ads for the website, shown in the same Banner and Native slots as AdMob ads.
      </Text>
      {customAdsError ? <Text style={styles.error}>{customAdsError}</Text> : null}
      {!customAdsLoaded ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : (
        CUSTOM_AD_TYPES.map((type) => (
          <Text key={type} style={styles.meta} testID={`settings-custom-ads-${type}`}>
            {customAdTypeActiveLabel(customAds, type)}
          </Text>
        ))
      )}
      <Button
        title="Edit"
        variant="outline"
        onPress={() => router.push('/admin/custom-ads')}
        testID="settings-custom-ads-edit"
      />

      <View style={styles.divider} />
      <Text style={styles.intro}>
        A parking search never looks farther than this. When the map covers a wider area, the driver
        is told the search was limited to this distance.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Search radius limit (km)</Text>
      <TextInput
        value={km}
        onChangeText={(value) => {
          setKm(value);
        }}
        keyboardType="number-pad"
        editable={!loading && !saving}
        style={styles.input}
        accessibilityLabel="Search radius limit in kilometres"
        testID="settings-search-cap"
      />
      <Text style={styles.meta}>A whole number from 1 to 500. The default is 50.</Text>
      <Button
        title="Save"
        onPress={() => void save()}
        loading={saving}
        disabled={loading}
        testID="settings-search-cap-save"
      />
      <View style={styles.refreshRow}>
        <View style={styles.logCopy}>
          <Text style={styles.label}>Refresh when the map moves</Text>
          <Text style={styles.meta}>
            After the map settles on an area outside the last search, Find Parking searches it. A
            move inside that search does not. A move also searches again once that search is older
            than the time below. The distance slider is hidden. The list and pins show only
            listings inside the visible map. The search radius limit is not used, its notice is not
            shown, and Search this area is hidden.
          </Text>
        </View>
        <Switch
          value={refreshOnMove}
          disabled={!refreshLoaded || refreshSaving}
          onValueChange={(enabled) => void toggleRefresh(enabled)}
          accessibilityLabel="Refresh when the map moves"
          testID="settings-search-refresh"
        />
      </View>
      {refreshAgeError ? <Text style={styles.error}>{refreshAgeError}</Text> : null}
      <Text style={styles.label}>Search stays valid (minutes)</Text>
      <TextInput
        value={refreshAge}
        onChangeText={setRefreshAge}
        keyboardType="number-pad"
        editable={refreshLoaded && !refreshAgeSaving}
        style={styles.input}
        accessibilityLabel="Minutes a search stays valid"
        testID="settings-search-refresh-age"
      />
      <Text style={styles.meta}>A whole number from 1 to 120. The default is 5.</Text>
      <Button
        title="Save"
        onPress={() => void saveRefreshAge()}
        loading={refreshAgeSaving}
        disabled={!refreshLoaded}
        testID="settings-search-refresh-age-save"
      />

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Default map center</Text>
      <Text style={styles.intro}>
        When location access is denied, Find Parking opens the map here. No search runs until the
        driver searches this area or picks a place.
      </Text>
      <Text style={styles.place} testID="settings-default-center-place">
        {centerError
          ? 'The default map center could not be loaded.'
          : !centerLoaded || (center && placeLoading)
            ? 'Loading…'
            : defaultCenterPlaceLabel(placeName, center)}
      </Text>
      {centerError ? <Text style={styles.error}>{centerError}</Text> : null}
      <View style={styles.row}>
        <Button
          title="Edit"
          onPress={() => router.push('/admin/map-center')}
          disabled={centerSaving}
          style={styles.rowButton}
          testID="settings-default-center-edit"
        />
        <Button
          title="Clear"
          variant="outline"
          onPress={() => void clearCenter()}
          loading={centerSaving}
          disabled={!centerLoaded || centerSaving || !center}
          style={styles.rowButton}
          testID="settings-default-center-clear"
        />
      </View>

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Minimum app version</Text>
      <Text style={styles.intro}>
        Android builds whose version name is older than this show an "Update required" screen with a
        link to the Play Store. Leave it empty to skip the check, so nobody is asked to update. The
        website is never affected.
      </Text>
      <Text style={styles.meta} testID="settings-min-version-current">
        {minLoading
          ? 'Loading…'
          : savedMinVersion
            ? `Currently set to ${savedMinVersion}.`
            : 'No minimum is set, so the update check is skipped.'}
      </Text>
      {minError ? <Text style={styles.error}>{minError}</Text> : null}
      <Text style={styles.label}>Minimum version</Text>
      <TextInput
        value={minVersion}
        onChangeText={(value) => {
          setMinVersion(value);
        }}
        placeholder="e.g. 1.1.5"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        editable={!minLoading && !minSaving}
        style={styles.input}
        accessibilityLabel="Minimum app version"
        testID="settings-min-version"
      />
      <Text style={styles.meta}>
        A version name like 1.1.5. Only builds that already include this check can be forced to
        update; older builds ignore it.
      </Text>
      <View style={styles.row}>
        <Button
          title="Save"
          onPress={() => void saveMinVersion(minVersion)}
          loading={minSaving}
          disabled={minLoading}
          style={styles.rowButton}
          testID="settings-min-version-save"
        />
        <Button
          title="Clear"
          variant="outline"
          onPress={() => void saveMinVersion('')}
          disabled={minLoading || minSaving || (!savedMinVersion && minVersion.trim() === '')}
          style={styles.rowButton}
          testID="settings-min-version-clear"
        />
      </View>

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Affiliate link</Text>
      <Text style={styles.intro}>
        After the first listing or Navigate tap, drivers and operators can open this link. Admins
        never open it. Leave it empty to turn the link off.
      </Text>
      <Text style={styles.meta} testID="settings-affiliate-count">
        {affiliateLoaded ? affiliateOpenCountLabel(affiliateCount) : 'Loading…'}
      </Text>
      <Text style={styles.meta} testID="settings-affiliate-last-opened">
        {affiliateLoaded
          ? `Last opened: ${affiliateLastOpenedLabel(affiliateLastOpened)}`
          : 'Last opened: Loading…'}
      </Text>
      {affiliateError ? <Text style={styles.error}>{affiliateError}</Text> : null}
      <Text style={styles.label}>Affiliate link</Text>
      {affiliateEditing ? (
        <TextInput
          value={affiliateUrl}
          onChangeText={setAffiliateUrl}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          editable={affiliateEditing && affiliateLoaded && !affiliateSaving}
          style={styles.input}
          accessibilityLabel="Affiliate link"
          testID="settings-affiliate-url"
        />
      ) : (
        <Text style={styles.place} testID="settings-affiliate-url">
          {affiliateLoaded ? affiliateLinkFieldLabel(savedAffiliateUrl) : 'Loading…'}
        </Text>
      )}
      {affiliateEditing ? (
        <>
          <View style={styles.row}>
            <Button
              title="Save"
              onPress={() => void saveAffiliate(affiliateUrl)}
              loading={affiliateSaving}
              disabled={!affiliateLoaded}
              style={styles.rowButton}
              testID="settings-affiliate-save"
            />
            <Button
              title="Clear"
              variant="outline"
              onPress={() => void saveAffiliate('')}
              disabled={
                !affiliateLoaded ||
                affiliateSaving ||
                (!savedAffiliateUrl && affiliateUrl.trim() === '')
              }
              style={styles.rowButton}
              testID="settings-affiliate-clear"
            />
          </View>
          <Button
            title="Cancel"
            variant="outline"
            onPress={() => {
              setAffiliateUrl(savedAffiliateUrl ?? '');
              setAffiliateError(null);
              setAffiliateEditing(false);
            }}
            disabled={affiliateSaving}
            testID="settings-affiliate-cancel"
          />
        </>
      ) : (
        <Button
          title="Edit"
          onPress={() => {
            setAffiliateUrl(savedAffiliateUrl ?? '');
            setAffiliateError(null);
            setAffiliateEditing(true);
          }}
          disabled={!affiliateLoaded}
          testID="settings-affiliate-edit"
        />
      )}

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Activity logging</Text>
      {logError ? <Text style={styles.error}>{logError}</Text> : null}
      {!logLoaded ? (
        logError ? null : (
          <Text style={styles.meta}>Loading…</Text>
        )
      ) : (
        <View style={styles.logSummary}>
          <Text style={styles.logCount} testID="settings-activity-logging-count">
            {activityLoggingSummary(disabledLogging.length, ACTIVITY_TYPES.length)}
          </Text>
          <TouchableOpacity
            onPress={() => setLogSheet(true)}
            accessibilityRole="button"
            accessibilityLabel="Edit activity logging"
            hitSlop={8}
            testID="settings-activity-logging"
          >
            <Ionicons name="pencil" size={18} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
    <Modal
      visible={logSheet}
      transparent
      animationType="slide"
      onRequestClose={() => setLogSheet(false)}
    >
      <View style={styles.sheetBackdrop}>
        <TouchableOpacity
          style={styles.sheetBackdropTap}
          onPress={() => setLogSheet(false)}
          accessibilityLabel="Close activity logging"
        />
        <View
          style={[styles.sheet, { maxHeight: Math.max(240, Math.round(windowHeight * 0.85)) }]}
          testID="settings-activity-logging-sheet"
        >
          <View style={styles.sheetTitleRow}>
            <Text style={styles.sheetHeading}>Activity logging</Text>
            <TouchableOpacity
              onPress={() => setLogSheet(false)}
              accessibilityRole="button"
              testID="settings-activity-logging-close"
            >
              <Text style={styles.sheetClose}>Close</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.intro}>
            Every type is on until it is turned off. A type that is off is not stored, and it is left
            out of Recent Log.
          </Text>
          <ScrollView
            style={{ maxHeight: Math.max(180, Math.round(windowHeight * 0.62)) }}
            contentContainerStyle={bottomInset}
          >
            {activityLoggingOrder(ACTIVITY_TYPES, activityLabel).map((type) => (
              <View key={type} style={styles.logRow} testID={`settings-activity-log-${type}`}>
                <Text style={styles.logLabel}>{activityLabel(type)}</Text>
                <Switch
                  value={!disabledLogging.includes(type)}
                  disabled={logSaving === type}
                  onValueChange={(enabled) => void toggleLogging(type, enabled)}
                  accessibilityLabel={`Record ${activityLabel(type)}`}
                  testID={`settings-activity-log-switch-${type}`}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
    <Modal
      visible={!!deleteOption}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!deleting) setDeleteOption(null);
      }}
    >
      <Pressable
        style={styles.deleteBackdrop}
        onPress={() => {
          if (!deleting) setDeleteOption(null);
        }}
      >
        <Pressable style={styles.deleteDialog} testID="settings-payment-option-delete-dialog">
          <Text style={styles.sectionTitle}>Delete this payment option?</Text>
          <Text style={styles.intro}>
            Drivers will no longer see this account on Make Payment.
          </Text>
          <Button
            title="Delete"
            variant="danger"
            onPress={() => void confirmDeleteOption()}
            loading={deleting}
            testID="settings-payment-option-delete-confirm"
          />
          <Button
            title="Keep it"
            variant="outline"
            onPress={() => setDeleteOption(null)}
            disabled={deleting}
            testID="settings-payment-option-delete-keep"
          />
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.lg, backgroundColor: theme.colors.background },
  intro: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.md,
  },
  label: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.sm },
  input: {
    ...theme.typography.body,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.lg,
  },
  sectionTitle: { ...theme.typography.body, fontWeight: '700', marginBottom: theme.spacing.sm },
  place: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.md },
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  rowButton: { flex: 1 },
  envChoice: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.md,
    backgroundColor: theme.colors.surface,
  },
  envChoiceSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
  envChoiceText: { ...theme.typography.body, color: theme.colors.text.primary },
  envChoiceTextSelected: { color: theme.colors.text.inverse, fontWeight: '600' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  logSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  logCopy: { flex: 1 },
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  logCount: { ...theme.typography.body },
  logLabel: { ...theme.typography.body, flex: 1 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheetBackdropTap: { flex: 1 },
  sheet: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  sheetHeading: { ...theme.typography.h3, flex: 1 },
  sheetClose: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
  payCard: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    backgroundColor: theme.colors.surface,
  },
  payCopy: { flex: 1 },
  deleteBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  deleteDialog: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
});
