import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  Animated,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { useSearchStore } from '../stores/searchStore';
import { showToast } from '../stores/toastStore';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { VerifiedMark } from '../components/VerifiedMark';
import { Map } from '../components/map';
import {
  Coordinate,
  LocationPin,
  MapHandle,
  MapRegion,
  MapViewport,
} from '../components/map/types';
import { PlaceSearchBox } from '../components/PlaceSearchBox';
import { followUpForMapMove, resultsSheetForSearch, type MapMoveReason } from '../lib/placeSearch';
import {
  LISTING_FOCUS_SUPPRESS_MS,
  MAP_MOVE_SETTLE_MS,
  listingFocusActive,
  parseSearchRefreshMaxAgeMin,
  parseSearchRefreshOnMove,
  searchKeepsCamera,
  shouldRefreshAfterMove,
  type SearchedArea,
} from '../lib/searchOnMove';
import { Sidebar } from '../components/Sidebar';
import { useLocateMe } from '../hooks/useLocateMe';
import { deviceLocationPending, RECENTER_ZOOM } from '../lib/userLocation';
import {
  mapCenterWhenLocationDenied,
  parseDefaultMapCenter,
  type MapCenter,
} from '../lib/defaultMapCenter';
import { LocateButton, LocationNotice } from '../components/map/LocateButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  mapHeightAboveSheet,
  maximizedHeight,
  RESULT_SHEET_MAXIMIZE,
  nextSheetMode,
  MORE_DETAILS_LABEL,
  sheetShowsMoreDetails,
  resultsListScrolls,
  normalHeight,
  peekHeight,
  sheetCoverOnMap,
  sheetModeAt,
  sheetModeIndex,
} from '../lib/sheetLayout';
import { useSidebarStore } from '../stores/sidebarStore';
import { DistanceSlider } from '../components/DistanceSlider';
import { availableSlots, omitsSpotCount, searchSummary } from '../lib/availability';
import { etaText } from '../lib/listingEta';
import { listingPoint } from '../lib/geog';
import { navigateLabel, preferredNavApp } from '../lib/navigation';
import { openNavigation } from '../lib/openNavigation';
import { handleAffiliateTap } from '../lib/affiliateLinkOpen';
import { logActivity } from '../lib/activityLog';
import {
  MAX_DISTANCE_KM,
  LISTING_FOCUS_RADIUS_M,
  SEARCH_START_ZOOM,
  placePickRadiusM,
  centerToCornerMeters,
  distanceAfterSearch,
  fitDistanceToMax,
  formatDistanceKm,
  resultsInBounds,
  resultsWithinKm,
  searchCapKm,
  searchFetchRadiusM,
  searchLimitMessage,
  visibleDistanceKm,
  zoomForCornerMeters,
} from '../lib/distance';
import { getGeocoder, type PlaceSuggestion } from '../lib/geocoding';
import { firstParam } from '../lib/params';
import {
  buildSearchShareUrl,
  parseSearchLink,
  parseSearchLinkFilters,
  sameSearchCenter,
  searchLinkFiltersKey,
  shareSearchParams,
  searchSeo,
  type SearchLinkQuery,
  searchCenterKey,
  searchLinkParams,
  type SearchCenter,
} from '../lib/searchLink';
import { distanceMeters, zoomOutToFit } from '../components/map/camera';
import { formatPeso, formatDistance, formatDuration } from '../utils/formatters';
import { theme } from '../lib/theme';
import { EV_COLOR, EV_ICON, EV_LABEL } from '../lib/ev';
import { FilterDropdown } from '../components/FilterDropdown';
import { VehicleDetailsSheet } from '../components/VehicleDetailsSheet';
import { isRateType, RATE_FILTER_OPTIONS, resultRateParts } from '../lib/rates';
import {
  filterSummaryOpacity,
  isVehicleType,
  optionLabel,
  readonlyFilterSummary,
  sheetFilterOrder,
  showSortAndDistanceNote,
  SORT_LABELS,
  SORT_OPTIONS,
  VEHICLE_FILTER_OPTIONS,
  VEHICLE_TYPE_LABELS,
} from '../lib/searchFilters';
import { formatListingRating } from '../lib/rating';
import { useAuthStore } from '../stores/authStore';
import { supabase } from '../lib/supabase';
import {
  addGuestVehicle,
  createGuestVehicleId,
  loadGuestVehicles,
  markGuestVehicleCurrent,
  storeGuestVehicles,
} from '../lib/guestVehicle';
import {
  currentSavedVehicle,
  nextTypedVehicleName,
  orderSavedVehicles,
  vehicleToMakeCurrent,
  vehicleTypeIcon,
} from '../lib/savedVehicles';
import { loadMyMemberships } from '../lib/operatorAccess';
import { useBannerSlot } from '../hooks/useBannerSlot';
import { AdBanner } from '../components/AdBanner';
import { listingAvailability, listingPinLabel, visibleResults } from '../lib/areas';
import { useAvailabilityChanges } from '../hooks/useAvailabilityChanges';
import { changeAffectsSearch, LIVE_REFRESH_DEBOUNCE_MS } from '../lib/liveAvailability';
import { shareLink } from '../utils/shareLink';
import webHost from '../../web-host.json';

/** The public site: shared links and the canonical address use it. */
const SITE_ORIGIN = `https://${webHost.hosts[0]}`;

const NO_SEARCH_YET =
  'Search for a location or move the map and then select "Search this area" to search for parking spots';
const NO_SEARCH_YET_ON_MOVE =
  'Search for a location or move the map to search for parking spots';

// Results sheet, three modes (snap points, drag the handle between them):
// - Minimized: fits its top part (title, summary, one row of filters, distance slider);
// - Normal: 58.5% of the search screen (the area below the header); every new
//   search opens the sheet in Normal;
// - Maximized: its top sits SHEET_MAX_GAP px below the header, so that much map shows.
// The sort chips and the list are always rendered below the top part (clipped when
// Minimized), so changing mode needs no re-render. The sheet is drawn above every map
// element (search box, 'Search this area', pins, location dot and the ◎ button, which
// share one overlay layer under the sheet).
const SHEET_NORMAL_FRACTION = 0.585;
const SHEET_MAX_GAP = 10;
/** Minimized height until the top part has been measured, and its limits. */
const SHEET_PEEK_DEFAULT = 170;
const SHEET_PEEK_MIN = 120;
const SHEET_PEEK_MAX_FRACTION = 0.5;
/** Above the map overlay layer (search box, 'Search this area', ◎: zIndex 10 / elevation 12). */
const SHEET_LAYER = 30;
// Gap between the ◎ button and the top of the Minimized sheet.
const RECENTER_GAP = 16;
/** Screen size of the centre cursor (the Search this area spot). */
const CENTRE_CURSOR = 28;
/** How far the minimized sheet overlaps the map, so the edge does not show a gap. */
const MAP_UNDER_SHEET = 8;
/**
 * Bug fix (map missing): the map shows the Philippines while there is no search
 * centre yet (no link, device location pending, location off, or access denied
 * with no saved default). It is only a view: no search runs there. When access
 * is denied and a default centre is saved, the map opens there instead.
 */
const PLACEHOLDER_REGION: MapRegion = {
  latitude: 12.8797,
  longitude: 121.774,
  latitudeDelta: 15,
  longitudeDelta: 15,
};
const PLACEHOLDER_ZOOM = 4.5;
export function SearchScreen() {
  const router = useRouter();
  const routeParams = useLocalSearchParams<SearchLinkQuery>();
  // First paint only: a link already in the URL, so the map and the first search
  // start there. With no link, the first search waits for the device location.
  const openingLink = useRef(parseSearchLink(routeParams)).current;
  const openingCenter: SearchCenter | null = openingLink
    ? { lat: openingLink.lat, lng: openingLink.lng }
    : null;
  // A shared link's radius sets the slider until the driver runs a search of their
  // own. The search itself still uses the configured maximum. Only with the link's
  // coordinates.
  const linkRadiusKm = useRef<number | null>(
    openingLink ? (parseSearchLinkFilters(routeParams).distanceKm ?? null) : null
  );
  // A shared link set the vehicle filter, so the account's default vehicle does not replace it.
  const linkSetVehicle = useRef(false);
  const appliedLinkFilters = useRef<string | null>(null);
  const publishedFilters = useRef<string | null>(null);
  const {
    results,
    loading,
    error,
    search,
    refresh,
    lastSearch,
    filters,
    sortBy,
    setFilters,
    setSortBy,
    sheetPosition,
    setSheetPosition,
  } = useSearchStore();
  // Search origin: a shared link, else the device location. Never a stand-in city.
  const [location, setLocation] = useState<SearchCenter | null>(openingCenter);
  const locationRef = useRef<SearchCenter | null>(openingCenter);
  locationRef.current = location;
  const [placeLabel, setPlaceLabel] = useState<string | null>(openingLink?.place ?? null);
  const placeLabelRef = useRef(placeLabel);
  placeLabelRef.current = placeLabel;
  const [searchNonce, setSearchNonce] = useState(0);
  const [movedViewport, setMovedViewport] = useState<MapViewport | null>(null);
  const mapRef = useRef<MapHandle>(null);
  const sheetRef = useRef<BottomSheet>(null);
  // A new area search may need to zoom the map out once its pins arrive.
  // The flag survives the distance-slider re-run; the token is spent when that search returns.
  const pendingFit = useRef(false);
  const fitToken = useRef(0);
  const fittedToken = useRef(0);
  const [mapCenter, setMapCenter] = useState<Coordinate | null>(
    openingCenter ? { latitude: openingCenter.lat, longitude: openingCenter.lng } : null
  );
  // Slider maximum is the configured search limit, not the visible map.
  const [distanceMaxKm, setDistanceMaxKm] = useState(MAX_DISTANCE_KM);
  const [searchCap, setSearchCap] = useState(MAX_DISTANCE_KM);
  const [refreshOnMove, setRefreshOnMove] = useState(false);
  const [refreshMaxAgeMin, setRefreshMaxAgeMin] = useState(5);
  // Saved map centre for when location access is denied. Null keeps the country view.
  const [configuredCenter, setConfiguredCenter] = useState<MapCenter | null>(null);
  const deniedRegionRef = useRef<MapRegion | null>(null);
  // Identifies the current search (centre + 'Search this area' nonce) so the
  // effect can tell a new search from a filter/sort re-run.
  const lastSearchKey = useRef<string | null>(null);
  const searchSourceRef = useRef<
    'initial' | 'shared_link' | 'place_pick' | 'recent_pick' | 'search_area' | 'recenter' | 'map_move'
  >(openingLink ? 'shared_link' : 'initial');
  const pendingSearchLog = useRef(false);
  // The last search_nearby call. A slider move filters those rows and does not search again.
  const fetchedKey = useRef<string | null>(null);
  // A new search whose map shows more than the limit zooms in to that limit.
  const limitToCap = useRef(false);
  const limitToastKey = useRef<string | null>(null);
  const searchedCapM = useRef<number | null>(null);
  const searchedAreaRef = useRef<SearchedArea | null>(null);
  const nextFetchM = useRef<number | null>(null);
  const refreshOnMoveRef = useRef(false);
  const refreshMaxAgeRef = useRef(5);
  const sliderMaxRef = useRef(MAX_DISTANCE_KM);
  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Focusing a result moves the camera. That flight must not refresh the search.
  const listingFocusUntil = useRef(0);
  const latestViewport = useRef<MapViewport | null>(null);
  // Visible map while refresh-on-move is on. The list keeps listings inside it.
  const [viewBounds, setViewBounds] = useState<MapViewport['bounds'] | null>(null);
  refreshOnMoveRef.current = refreshOnMove;
  refreshMaxAgeRef.current = refreshMaxAgeMin;
  // After jumping to a searched place, offer "Search this area" there too.
  const offerSearchAfterMove = useRef(false);
  // A chosen place searches again once the map has finished moving there,
  // so the distance matches the place on screen.
  const searchAfterPlace = useRef(false);
  // The full filters scroll with the results. The summary fades in once they pass it.
  const listOffsetRef = useRef(0);
  const regularHeightRef = useRef(0);
  const summaryHeightRef = useRef(0);
  const summaryOpacity = useRef(new Animated.Value(0)).current;
  const summaryOpaqueRef = useRef(false);
  const [summaryOpaque, setSummaryOpaque] = useState(false);
  const beginAreaSearchRef = useRef<
    (center: SearchCenter, view: MapViewport | null, clearName: boolean) => void
  >(() => {});
  // Name from the search box, kept until the driver pans, recenters, or clears it.
  const pickedName = useRef<string | null>(null);
  // Centre we last wrote into the URL, so that write does not search again.
  const localPublish = useRef<string | null>(null);
  // Coordinates we already reverse-geocoded (or that arrived with a name).
  const reversedFor = useRef<string | null>(
    openingLink?.place && openingCenter ? searchCenterKey(openingCenter) : null
  );
  // The driver picked a place before the device fix arrived, so that pick wins.
  const userPlaced = useRef(false);
  const deviceSeeded = useRef(openingCenter != null);
  const linkSeq = useRef(0);
  const authUser = useAuthStore((s) => s.user);
  // Row Navigate buttons use the same map app as the details page (phone default for guests).
  const navApp = preferredNavApp(authUser?.preferred_nav_app);
  const [etas, setEtas] = useState<Record<string, { duration_s: number; source: string }>>({});
  const [hasWorkspace, setHasWorkspace] = useState(false);
  const [canReport, setCanReport] = useState(false);
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Expanded, the sheet reaches the screen bottom (behind the nav bar): end the list above it.
  // With the bottom banner ad showing, the map and sheet end above the ad, which already
  // pads for the nav bar, so neither the list nor the collapsed sheet adds that inset.
  // screenH (measured below) is then the height above the ad, so the map and sheet math
  // (mapHeightAboveSheet, sheetCoverOnMap, normal/maximized) follows automatically.
  const {
    contentInset: listBottom,
    bannerShown,
    onBannerShownChange,
  } = useBannerSlot(theme.spacing.lg);
  const sheetBottomInset = bannerShown ? 0 : insets.bottom;
  // Collapsed height = the handle plus the measured top part of the sheet (see onLayout below).
  // The handle is the sheet's own handle, not part of the scrolling content, so a drag on it
  // still moves the sheet after the results list has been scrolled.
  const [titleHeight, setTitleHeight] = useState(0);
  const [controlsHeight, setControlsHeight] = useState(0);
  const [regularHeight, setRegularHeight] = useState(0);
  const [summaryHeight, setSummaryHeight] = useState(0);
  const [sheetHandleHeight, setSheetHandleHeight] = useState(0);
  const measuredTop = titleHeight > 0 && controlsHeight > 0 ? titleHeight + controlsHeight : null;
  const peekPx = measuredTop
    ? peekHeight(
        measuredTop + sheetHandleHeight,
        sheetBottomInset,
        SHEET_PEEK_MIN,
        SHEET_PEEK_MAX_FRACTION,
        windowHeight
      )
    : SHEET_PEEK_DEFAULT;
  const [screenH, setScreenH] = useState(windowHeight);
  // screenH is this screen's height, which starts right under the header.
  const normalPx = normalHeight(screenH, SHEET_NORMAL_FRACTION, peekPx);
  const maxPx = maximizedHeight(screenH, SHEET_MAX_GAP, normalPx);
  const snapPoints = useMemo(
    () => (RESULT_SHEET_MAXIMIZE ? [peekPx, normalPx, maxPx] : [peekPx, normalPx]),
    [peekPx, normalPx, maxPx]
  );
  const currentSheetPx = snapPoints[sheetModeIndex(sheetPosition)];
  // The map ends just under the minimized sheet, so the centre cursor sits in the
  // map the driver can see. A taller sheet still covers more of that map.
  const mapHeight = mapHeightAboveSheet(screenH, peekPx, MAP_UNDER_SHEET);
  const sheetOnMap = sheetCoverOnMap(currentSheetPx, peekPx, MAP_UNDER_SHEET);
  // Keep cluster zooms clear of the bottom sheet (collapsed or expanded height).
  const overlayInsets = useMemo(
    () => ({
      top: 72, // place search box
      right: 0,
      left: 0,
      bottom: sheetOnMap,
    }),
    [sheetOnMap]
  );

  // Initial camera only, captured the first time a real centre exists.
  const regionRef = useRef<MapRegion | null>(
    openingCenter
      ? {
          latitude: openingCenter.lat,
          longitude: openingCenter.lng,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }
      : null
  );
  // From the first search centre only. A pan or a place pick on the placeholder
  // map must not snap the camera to it.
  if (location && !regionRef.current) {
    // The placeholder map is replaced by one opening here (see `key` on <Map>), so
    // its viewport must not size this search. The new map's first viewport then
    // searches again with the real one, as when the screen opens from a link.
    latestViewport.current = null;
    regionRef.current = {
      latitude: location.lat,
      longitude: location.lng,
      latitudeDelta: 0.05,
      longitudeDelta: 0.05,
    };
  }
  const region = regionRef.current;

  const handleViewportChange = useCallback((viewport: MapViewport) => {
    const user = viewport.isUserInteraction;
    const first = latestViewport.current == null;
    latestViewport.current = viewport;
    if (listingFocusActive(Date.now(), listingFocusUntil.current)) {
      setMapCenter(viewport.center);
      return;
    }
    if (refreshOnMoveRef.current) {
      setViewBounds((current) =>
        current &&
        current.ne.latitude === viewport.bounds.ne.latitude &&
        current.ne.longitude === viewport.bounds.ne.longitude &&
        current.sw.latitude === viewport.bounds.sw.latitude &&
        current.sw.longitude === viewport.bounds.sw.longitude
          ? current
          : viewport.bounds
      );
    }
    const reason: MapMoveReason = searchAfterPlace.current
      ? 'place'
      : offerSearchAfterMove.current
        ? 'recenter'
        : first
          ? 'camera'
          : user
            ? 'gesture'
            : 'camera';
    if (reason === 'place') searchAfterPlace.current = false;
    if (reason === 'recenter') offerSearchAfterMove.current = false;
    const follow = followUpForMapMove(reason);
    // Refresh-on-move searches a settled pan that leaves the last search,
    // and does not offer Search this area.
    if (
      follow === 'offer' &&
      refreshOnMoveRef.current &&
      shouldRefreshAfterMove(
        true,
        reason,
        viewport.bounds,
        searchedAreaRef.current,
        Date.now(),
        refreshMaxAgeRef.current
      )
    ) {
      setMapCenter(viewport.center);
      setMovedViewport(null);
      if (moveTimer.current) clearTimeout(moveTimer.current);
      moveTimer.current = setTimeout(() => {
        moveTimer.current = null;
        const view = latestViewport.current;
        if (
          !view ||
          !shouldRefreshAfterMove(
            true,
            reason,
            view.bounds,
            searchedAreaRef.current,
            Date.now(),
            refreshMaxAgeRef.current
          )
        ) {
          return;
        }
        searchSourceRef.current = reason === 'recenter' ? 'recenter' : 'map_move';
        beginAreaSearchRef.current(
          { lat: view.center.latitude, lng: view.center.longitude },
          view,
          true
        );
      }, MAP_MOVE_SETTLE_MS);
      return;
    }
    if (follow === 'offer' && refreshOnMoveRef.current) {
      setMapCenter(viewport.center);
      setMovedViewport(null);
      return;
    }
    // A chosen place searches that view. ◎ and a finger on the map only
    // offer Search this area.
    if (follow === 'search') {
      setMapCenter(viewport.center);
      beginAreaSearchRef.current(
        { lat: viewport.center.latitude, lng: viewport.center.longitude },
        viewport,
        true
      );
      return;
    }
    if (follow === 'offer') {
      setMapCenter(viewport.center);
      setMovedViewport(viewport);
      return;
    }
    setMapCenter(viewport.center);
    // Opening the map is not a reason to offer another search.
    if (first) {
      setSearchNonce((n) => n + 1);
      return;
    }
    // Hidden by a parking search. A pan or zoom of the map brings it back.
    if (user) {
      pickedName.current = null;
      setMovedViewport(viewport);
    }
  }, []);

  // Current-location puck + recenter button.
  const recenter = useCallback((coordinate: { latitude: number; longitude: number }) => {
    searchSourceRef.current = 'recenter';
    pickedName.current = null;
    offerSearchAfterMove.current = true;
    // The centre cursor marks the map centre, so the puck is placed there.
    mapRef.current?.focus({ coordinate, zoom: RECENTER_ZOOM }, { atCenter: true });
  }, []);
  const {
    permission,
    location: userLocation,
    notice: locationNotice,
    locate: handleRecenter,
  } = useLocateMe(recenter);

  // Camera only. Setting a search location here would look up listings at that city.
  const deniedCenter = mapCenterWhenLocationDenied(
    permission,
    configuredCenter,
    !!(openingCenter || location)
  );
  if (
    deniedCenter &&
    !region &&
    !deniedRegionRef.current &&
    !latestViewport.current?.isUserInteraction
  ) {
    deniedRegionRef.current = {
      latitude: deniedCenter.lat,
      longitude: deniedCenter.lng,
      latitudeDelta: 0.05,
      longitudeDelta: 0.05,
    };
  }
  const mapRegion = region ?? deniedRegionRef.current ?? PLACEHOLDER_REGION;
  const mapZoom = region || deniedRegionRef.current ? SEARCH_START_ZOOM : PLACEHOLDER_ZOOM;

  const handlePlaceSelect = useCallback((place: PlaceSuggestion, fromRecent = false) => {
    searchSourceRef.current = fromRecent ? 'recent_pick' : 'place_pick';
    userPlaced.current = true;
    pickedName.current = place.name;
    searchAfterPlace.current = true;
    const mode = resultsSheetForSearch();
    setSheetPosition(mode);
    sheetRef.current?.snapToIndex(sheetModeIndex(mode));
    setMapCenter(place.coordinate);
    beginAreaSearchRef.current(
      { lat: place.coordinate.latitude, lng: place.coordinate.longitude },
      null,
      false
    );
    const radiusM = placePickRadiusM(searchCap);
    const zoom = zoomForCornerMeters(
      windowWidth,
      mapHeight,
      radiusM,
      place.coordinate.latitude
    );
    // The place's own bounds are not the view. The circle is 1.5 km, or the
    // configured limit when that is smaller.
    mapRef.current?.focus(
      { coordinate: place.coordinate, zoom: zoom ?? SEARCH_START_ZOOM },
      { atCenter: true }
    );
  }, [mapHeight, searchCap, setSheetPosition, windowWidth]);

  // Writes lat/lng/place on the web and keeps the document title in step.
  // A picked name is used as-is. Otherwise one reverse lookup fills it in;
  // the parking search does not wait for that lookup.
  const publishSearchLink = useCallback(
    async (center: SearchCenter, knownName: string | null) => {
      const seq = ++linkSeq.current;
      const key = searchCenterKey(center);
      localPublish.current = key;
      reversedFor.current = key;
      const nameNow = knownName?.trim() || null;
      placeLabelRef.current = nameNow;
      setPlaceLabel(nameNow);
      if (Platform.OS === 'web') {
        router.setParams({
          ...searchLinkParams({ ...center, place: nameNow }),
          // Drop a previous name while a new one is still being looked up.
          place: nameNow ?? '',
        });
      }
      if (nameNow) return;
      let resolved: string | null = null;
      try {
        resolved = await getGeocoder().reverse({
          latitude: center.lat,
          longitude: center.lng,
        });
      } catch {
        resolved = null;
      }
      if (seq !== linkSeq.current) return;
      if (!locationRef.current || !sameSearchCenter(center, locationRef.current)) return;
      const name = resolved?.trim() || null;
      if (!name) return;
      placeLabelRef.current = name;
      setPlaceLabel(name);
      if (Platform.OS === 'web') router.setParams({ place: name });
    },
    [router]
  );

  const latParam = firstParam(routeParams.lat);
  const lngParam = firstParam(routeParams.lng);
  const placeParam = firstParam(routeParams.place);
  const radiusParam = firstParam(routeParams.r);
  const vehicleParam = firstParam(routeParams.v);
  const rateParam = firstParam(routeParams.rate);
  const freeParam = firstParam(routeParams.free);
  const evParam = firstParam(routeParams.ev);
  const resParam = firstParam(routeParams.res);
  const fullParam = firstParam(routeParams.full);
  const closedParam = firstParam(routeParams.closed);
  const sortParam = firstParam(routeParams.sort);
  // A URL with coordinates (including one that arrives while this screen is open)
  // becomes the search. Our own address update is ignored.
  useEffect(() => {
    const linked = parseSearchLink({ lat: latParam, lng: lngParam, place: placeParam });
    if (!linked) return;
    const center: SearchCenter = { lat: linked.lat, lng: linked.lng };
    const key = searchCenterKey(center);
    const same = locationRef.current != null && sameSearchCenter(center, locationRef.current);
    if (same && localPublish.current === key) {
      if (linked.place && linked.place !== placeLabelRef.current) {
        placeLabelRef.current = linked.place;
        setPlaceLabel(linked.place);
      }
      return;
    }
    if (!same) {
      linkRadiusKm.current = parseSearchLinkFilters({ r: radiusParam }).distanceKm ?? null;
      localPublish.current = null;
      pickedName.current = null;
      locationRef.current = center;
      placeLabelRef.current = linked.place;
      setLocation(center);
      setPlaceLabel(linked.place);
      setMovedViewport(null);
      setSearchNonce((n) => n + 1);
      mapRef.current?.focus(
        {
          coordinate: { latitude: center.lat, longitude: center.lng },
          zoom: SEARCH_START_ZOOM,
        },
        { atCenter: true }
      );
    } else if (linked.place && linked.place !== placeLabelRef.current) {
      placeLabelRef.current = linked.place;
      setPlaceLabel(linked.place);
    }
    if (!linked.place && reversedFor.current !== key) {
      void publishSearchLink(center, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latParam, lngParam, placeParam, publishSearchLink]);

  // Filters and sort from a shared link (only with valid coordinates). Bad values are
  // ignored. On the web they then leave the address bar, which keeps lat/lng/place.
  useEffect(() => {
    if (!parseSearchLink({ lat: latParam, lng: lngParam })) return;
    const linked = parseSearchLinkFilters({
      v: vehicleParam,
      rate: rateParam,
      free: freeParam,
      ev: evParam,
      res: resParam,
      full: fullParam,
      closed: closedParam,
      sort: sortParam,
    });
    const key = searchLinkFiltersKey(linked);
    if (key === searchLinkFiltersKey({}) || appliedLinkFilters.current === key) return;
    // Our own address-bar update (web), not a link.
    if (publishedFilters.current === key) return;
    appliedLinkFilters.current = key;
    const store = useSearchStore.getState();
    const next: Partial<typeof store.filters> = {};
    if (linked.vehicleType !== undefined) {
      linkSetVehicle.current = true;
      if (linked.vehicleType !== store.filters.vehicleType) next.vehicleType = linked.vehicleType;
    }
    if (linked.rateType !== undefined && linked.rateType !== store.filters.rateType) {
      next.rateType = linked.rateType;
    }
    if (linked.freeOnly !== undefined && linked.freeOnly !== store.filters.freeOnly) {
      next.freeOnly = linked.freeOnly;
    }
    if (linked.evOnly !== undefined && linked.evOnly !== store.filters.evOnly) {
      next.evOnly = linked.evOnly;
    }
    if (
      linked.reservationsOnly !== undefined &&
      linked.reservationsOnly !== store.filters.reservationsOnly
    ) {
      next.reservationsOnly = linked.reservationsOnly;
    }
    if (linked.showFull !== undefined && linked.showFull !== store.filters.showFull) {
      next.showFull = linked.showFull;
    }
    if (
      linked.includeClosed !== undefined &&
      linked.includeClosed !== store.filters.includeClosed
    ) {
      next.includeClosed = linked.includeClosed;
    }
    if (Object.keys(next).length) setFilters(next);
    if (linked.sortBy && linked.sortBy !== store.sortBy) setSortBy(linked.sortBy);
  }, [
    latParam,
    lngParam,
    vehicleParam,
    rateParam,
    freeParam,
    evParam,
    resParam,
    fullParam,
    closedParam,
    sortParam,
    setFilters,
    setSortBy,
  ]);

  // Web: the address bar carries the distance, filters and sort too, so it is
  // the same link Share sends, and a reload keeps the search.
  useEffect(() => {
    if (Platform.OS !== 'web' || !location) return;
    const params = shareSearchParams({ ...location, ...filters, sortBy });
    const own = parseSearchLinkFilters(params);
    publishedFilters.current = searchLinkFiltersKey(own);
    router.setParams({
      r: params.r,
      v: params.v,
      rate: params.rate,
      res: params.res,
      free: params.free,
      full: params.full,
      closed: params.closed,
      sort: params.sort,
    });
  }, [location, filters, sortBy, router]);

  const beginAreaSearch = useCallback(
    (center: SearchCenter, view: MapViewport | null, clearName: boolean) => {
      if (view) latestViewport.current = view;
      // The driver's own search: the shared link's distance no longer applies.
      linkRadiusKm.current = null;
      locationRef.current = center;
      setLocation(center);
      setMovedViewport(null);
      setSearchNonce((n) => n + 1);
      const known = pickedName.current;
      if (clearName) pickedName.current = null;
      void publishSearchLink(center, known);
    },
    [publishSearchLink]
  );
  beginAreaSearchRef.current = beginAreaSearch;

  const searchThisArea = () => {
    if (!movedViewport) return;
    // Inertia from the pan that revealed the button must not bring it back.
    mapRef.current?.settle();
    // The live camera, not the viewport from when the button appeared.
    const view = mapRef.current?.readViewport() ?? latestViewport.current;
    if (!view) return;
    searchSourceRef.current = 'search_area';
    beginAreaSearch(
      { lat: view.center.latitude, lng: view.center.longitude },
      view,
      true
    );
  };

  // Full listings stay hidden until Show Full is on. With refresh-on-move the
  // distance slider is hidden and the visible map keeps the rows. Otherwise the
  // slider hides rows farther than its value.
  const shown = useMemo(() => {
    const rows = visibleResults(results, filters.showFull, filters.includeClosed);
    return refreshOnMove
      ? resultsInBounds(rows, viewBounds)
      : resultsWithinKm(rows, filters.distanceKm);
  }, [
    results,
    filters.showFull,
    filters.includeClosed,
    filters.distanceKm,
    refreshOnMove,
    viewBounds,
  ]);

  // Convert search results to map pins
  const pins: LocationPin[] = useMemo(
    () =>
      shown.map((result) => ({
        id: result.id,
        coordinate: {
          latitude: result.latitude,
          longitude: result.longitude,
        },
        availableCount: result.available_count || 0,
        availableSlots: availableSlots(result),
        untracked: omitsSpotCount(result),
        // Free spots on the blue pin; P when they are not tracked; grey '0' when Full or Closed.
        pinLabel: result.is_closed
          ? '0'
          : listingPinLabel(result.available_count, result.open_status),
        isStale:
          result.stale_after_min && result.availability_updated_at
            ? new Date().getTime() - new Date(result.availability_updated_at).getTime() >
              result.stale_after_min * 60 * 1000
            : false,
        isFull:
          Boolean(result.is_closed) ||
          listingAvailability(result.available_count, result.open_status).full,
        title: result.name,
      })),
    [shown]
  );

  const handlePinPress = (locationId: string) => {
    handleAffiliateTap('listing');
    router.push(`/location/${locationId}?from=map_pin` as never);
  };

  useEffect(() => {
    if (!authUser) {
      setHasWorkspace(false);
      setCanReport(false);
      return;
    }
    // Account switch: don't keep the previous account's workspace while loading.
    setHasWorkspace(!!authUser.is_admin || authUser.account_type === 'operator');
    setCanReport(false);
    loadMyMemberships(authUser.id)
      .then((rows) => {
        setHasWorkspace(
          !!authUser.is_admin || authUser.account_type === 'operator' || rows.length > 0
        );
        setCanReport(rows.some((row) => row.role === 'owner' || row.role === 'manager'));
      })
      .catch(() => {
        setHasWorkspace(!!authUser.is_admin || authUser.account_type === 'operator');
        setCanReport(false);
      });
  }, [authUser]);

  // Sidebar counts drive the toggle's red badge: refresh on focus, sign-in/out,
  // and every 60 s while the map is on screen.
  const refreshSidebar = useSidebarStore((s) => s.refresh);
  useFocusEffect(
    useCallback(() => {
      refreshSidebar();
      const timer = setInterval(refreshSidebar, 60_000);
      return () => clearInterval(timer);
    }, [refreshSidebar])
  );
  const authUserId = authUser?.id;
  useEffect(() => {
    refreshSidebar();
  }, [authUserId, refreshSidebar]);

  const [savedVehicles, setSavedVehicles] = useState<
    { id: string; nickname: string; vehicle_type: string; is_default: boolean }[]
  >([]);
  const [vehiclesReady, setVehiclesReady] = useState(false);
  const [vehicleFormOpen, setVehicleFormOpen] = useState(false);
  const [vehicleSaving, setVehicleSaving] = useState(false);
  const [vehicleFormError, setVehicleFormError] = useState<string | null>(null);
  const vehicleFormDismissed = useRef(false);
  useEffect(() => {
    vehicleFormDismissed.current = false;
    setVehiclesReady(false);
  }, [authUserId]);

  const showVehicleRows = useCallback(
    (rows: { id: string; nickname: string; vehicle_type: string; is_default: boolean }[]) => {
      setSavedVehicles(rows);
      setVehiclesReady(true);
      const current = currentSavedVehicle(rows);
      if (!linkSetVehicle.current) {
        setFilters({
          vehicleType:
            current && isVehicleType(current.vehicle_type) ? current.vehicle_type : null,
        });
      }
      if (rows.length === 0 && !vehicleFormDismissed.current) setVehicleFormOpen(true);
      if (rows.length > 0) {
        vehicleFormDismissed.current = false;
        setVehicleFormOpen(false);
      }
    },
    [setFilters]
  );

  const loadSavedVehicles = useCallback(async () => {
    if (!authUserId) {
      showVehicleRows(orderSavedVehicles(await loadGuestVehicles()));
      return;
    }
    const { data } = await supabase
      .from('vehicles')
      .select('id, nickname, vehicle_type, is_default')
      .eq('driver_id', authUserId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });
    let rows = orderSavedVehicles(data || []);
    const repair = vehicleToMakeCurrent(rows);
    if (repair) {
      await supabase.rpc('set_default_vehicle', { p_vehicle_id: repair });
      rows = orderSavedVehicles(rows.map((row) => ({ ...row, is_default: row.id === repair })));
    }
    showVehicleRows(rows);
  }, [authUserId, showVehicleRows]);

  useFocusEffect(
    useCallback(() => {
      void loadSavedVehicles();
    }, [loadSavedVehicles])
  );

  const selectSavedVehicle = async (id: string) => {
    const vehicle = savedVehicles.find((row) => row.id === id);
    if (!vehicle) return;
    linkSetVehicle.current = false;
    if (authUserId) {
      await supabase.rpc('set_default_vehicle', { p_vehicle_id: id });
    } else {
      const stored = markGuestVehicleCurrent(await loadGuestVehicles(), id);
      if (!(await storeGuestVehicles(stored))) return;
    }
    setSavedVehicles((prev) =>
      orderSavedVehicles(prev.map((row) => ({ ...row, is_default: row.id === id })))
    );
    logActivity('vehicle_select', {
      source: 'search',
      metadata: { vehicle_type: vehicle.vehicle_type },
    });
    if (isVehicleType(vehicle.vehicle_type)) setFilters({ vehicleType: vehicle.vehicle_type });
  };

  const saveSearchVehicle = async (input: {
    name: string;
    vehicleType: string;
    plate: string;
  }) => {
    if (!input.name || vehicleSaving) return;
    if (!isVehicleType(input.vehicleType)) return;
    setVehicleSaving(true);
    setVehicleFormError(null);
    if (!authUserId) {
      const saved = addGuestVehicle(await loadGuestVehicles(), input, createGuestVehicleId());
      if (!saved || !(await storeGuestVehicles(saved))) {
        setVehicleSaving(false);
        setVehicleFormError('Could not save that vehicle');
        return;
      }
      setVehicleSaving(false);
      logActivity('vehicle_add', {
        source: 'search',
        metadata: { vehicle_type: input.vehicleType },
      });
      linkSetVehicle.current = false;
      showVehicleRows(orderSavedVehicles(saved));
      return;
    }
    const { data, error: rpcError } = await supabase.rpc('upsert_vehicle', {
      p_nickname: input.name,
      p_vehicle_type: input.vehicleType,
      p_plate: input.plate || null,
      p_is_default: true,
    });
    setVehicleSaving(false);
    if (rpcError || data?.error) {
      setVehicleFormError(rpcError?.message || 'Could not save that vehicle');
      return;
    }
    logActivity('vehicle_add', {
      source: 'search',
      metadata: { vehicle_type: input.vehicleType },
    });
    linkSetVehicle.current = false;
    setVehicleFormOpen(false);
    await loadSavedVehicles();
    setFilters({ vehicleType: input.vehicleType });
  };

  // The first search, when this screen did not open from a link, is the device location.
  useEffect(() => {
    if (deviceSeeded.current || userPlaced.current || locationRef.current || !userLocation) return;
    deviceSeeded.current = true;
    const center: SearchCenter = {
      lat: userLocation.coordinate.latitude,
      lng: userLocation.coordinate.longitude,
    };
    locationRef.current = center;
    setLocation(center);
    setMapCenter(userLocation.coordinate);
    void publishSearchLink(center, null);
  }, [userLocation, publishSearchLink]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.rpc('get_search_radius_cap');
      if (cancelled || error || data == null) return;
      const cap = searchCapKm(Number(data));
      setSearchCap(cap);
      setDistanceMaxKm(cap);
      sliderMaxRef.current = cap;
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [{ data, error }, age] = await Promise.all([
        supabase.rpc('get_search_refresh_on_move'),
        supabase.rpc('get_search_refresh_max_age_min'),
      ]);
      if (cancelled) return;
      if (!error) setRefreshOnMove(parseSearchRefreshOnMove(data));
      if (!age.error) setRefreshMaxAgeMin(parseSearchRefreshMaxAgeMin(age.data));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!refreshOnMove) return;
    const bounds = latestViewport.current?.bounds;
    if (bounds) setViewBounds(bounds);
  }, [refreshOnMove]);

  useEffect(
    () => () => {
      if (moveTimer.current) clearTimeout(moveTimer.current);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.rpc('get_default_map_center');
      if (cancelled || error) return;
      setConfiguredCenter(parseDefaultMapCenter(data));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!location) return;
    // The opening search waits until a saved vehicle is selected. Saving one,
    // or picking a place after that, runs the search.
    if (!vehiclesReady || !currentSavedVehicle(savedVehicles)) return;
    // The slider maximum and the search radius are the configured limit. A new
    // search moves the slider to the visible map when that map is smaller.
    // A filter or sort change keeps the slider. Moving only the slider filters
    // the rows already returned and does not search again.
    const searchKey = `${location.lat},${location.lng},${searchNonce}`;
    const isNewSearch = lastSearchKey.current !== searchKey;
    lastSearchKey.current = searchKey;
    const placePick =
      isNewSearch &&
      (searchSourceRef.current === 'place_pick' || searchSourceRef.current === 'recent_pick');
    if (isNewSearch) {
      pendingSearchLog.current = true;
      // A picked place already has its 1.5 km view. A refresh from a pan, zoom,
      // or recenter keeps the view that move settled on.
      pendingFit.current = placePick
        ? false
        : !searchKeepsCamera(refreshOnMove, searchSourceRef.current);
    }
    // A new parking search minimizes the sheet. A filter or sort re-run keeps it.
    if (isNewSearch) {
      const mode = resultsSheetForSearch();
      setSheetPosition(mode);
      sheetRef.current?.snapToIndex(sheetModeIndex(mode));
    }
    const capKm = searchCapKm(searchCap);
    const origin: [number, number] = [location.lng, location.lat];
    const viewport = latestViewport.current;
    const farthest = viewport
      ? Math.max(
          ...[
            [viewport.bounds.ne.longitude, viewport.bounds.ne.latitude],
            [viewport.bounds.sw.longitude, viewport.bounds.sw.latitude],
            [viewport.bounds.ne.longitude, viewport.bounds.sw.latitude],
            [viewport.bounds.sw.longitude, viewport.bounds.ne.latitude],
          ].map((corner) => distanceMeters(origin, corner as [number, number]))
        )
      : // Before the map reports its first viewport: estimate from the opening zoom.
        centerToCornerMeters(windowWidth, mapHeight, SEARCH_START_ZOOM, location.lat);
    const visibleKm = visibleDistanceKm(farthest, capKm);
    const visibleFetchM = searchFetchRadiusM(farthest, capKm, refreshOnMove);
    const placeRadiusM = placePick ? placePickRadiusM(capKm) : null;
    // A new search sets the slider, then this effect runs again. Keep that radius,
    // including the 1.5 km circle from a picked place.
    if (isNewSearch) nextFetchM.current = placeRadiusM ?? visibleFetchM;
    const fetchM =
      !isNewSearch && nextFetchM.current != null
        ? nextFetchM.current
        : (placeRadiusM ?? visibleFetchM);
    const areaKm = fetchM / 1000;
    const activeMaxKm = refreshOnMove
      ? isNewSearch
        ? areaKm
        : sliderMaxRef.current
      : capKm;
    if (!refreshOnMove || isNewSearch) {
      sliderMaxRef.current = activeMaxKm;
      setDistanceMaxKm(activeMaxKm);
    }
    const capChanged = searchedCapM.current != null && searchedCapM.current !== fetchM;
    const limited =
      placePick || refreshOnMove || !(isNewSearch || capChanged)
        ? null
        : searchLimitMessage(farthest, capKm);
    if (limited) {
      limitToCap.current = true;
      const toastKey = `${location.lat},${location.lng},${searchNonce},${fetchM}`;
      if (limitToastKey.current !== toastKey) {
        limitToastKey.current = toastKey;
        showToast(limited, 'info');
      }
    }
    const next = placeRadiusM
      ? fitDistanceToMax(placeRadiusM / 1000, activeMaxKm)
      : isNewSearch && linkRadiusKm.current != null
        ? fitDistanceToMax(linkRadiusKm.current, activeMaxKm)
        : distanceAfterSearch(
            isNewSearch ? 'area' : 'keep',
            filters.distanceKm,
            refreshOnMove ? areaKm : visibleKm,
            activeMaxKm
          );
    if (next !== filters.distanceKm) {
      setFilters({ distanceKm: next }); // re-runs this effect with the slider in place
      return;
    }
    const queryKey = [
      location.lat,
      location.lng,
      searchNonce,
      sortBy,
      filters.vehicleType,
      filters.rateType,
      filters.freeOnly,
      filters.evOnly,
      filters.reservationsOnly,
      filters.showFull,
      filters.includeClosed,
      fetchM,
    ].join('|');
    if (fetchedKey.current === queryKey) return;
    fetchedKey.current = queryKey;
    searchedCapM.current = fetchM;
    searchedAreaRef.current = {
      lat: location.lat,
      lng: location.lng,
      radiusM: fetchM,
      at: Date.now(),
    };
    if (pendingFit.current || limitToCap.current) {
      pendingFit.current = false;
      fitToken.current += 1;
    }
    const shouldLog = pendingSearchLog.current;
    pendingSearchLog.current = false;
    const logSource = searchSourceRef.current;
    const logMeta = {
      vehicle_type: filters.vehicleType,
      rate_type: filters.rateType,
      free_only: filters.freeOnly,
      ev_only: filters.evOnly,
      reservations_only: filters.reservationsOnly,
      show_full: filters.showFull,
      include_closed: filters.includeClosed,
      radius_km: filters.distanceKm,
    };
    void search(location.lat, location.lng, fetchM).then(
      (resultCount) => {
        if (shouldLog && resultCount !== null) {
          logActivity('parking_search', {
            source: logSource,
            metadata: { ...logMeta, result_count: resultCount },
          });
        }
      }
    );
    // searchNonce forces a re-run (e.g. Search this area on the same centre).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filters,
    sortBy,
    location?.lat,
    location?.lng,
    searchNonce,
    search,
    searchCap,
    refreshOnMove,
    vehiclesReady,
    savedVehicles,
  ]);

  const renderSheetHandle = useCallback(() => {
    const minimized = sheetShowsMoreDetails(sheetPosition);
    return (
      <TouchableOpacity
        testID="sheet-expand-toggle"
        accessibilityLabel={minimized ? MORE_DETAILS_LABEL : 'Toggle search sheet'}
        onPress={() =>
          sheetRef.current?.snapToIndex(sheetModeIndex(nextSheetMode(sheetPosition)))
        }
        onLayout={(e) => {
          const height = Math.ceil(e.nativeEvent.layout.height);
          setSheetHandleHeight((current) => (current === height ? current : height));
        }}
        style={styles.sheetHandleHit}
      >
        {minimized ? (
          <View style={styles.moreDetails} testID="sheet-more-details">
            <MaterialIcons
              name="keyboard-double-arrow-up"
              size={18}
              color={theme.colors.text.secondary}
            />
            <Text style={styles.moreDetailsText}>{MORE_DETAILS_LABEL}</Text>
          </View>
        ) : (
          <View style={styles.sheetHandle} />
        )}
      </TouchableOpacity>
    );
  }, [sheetPosition]);

  const onResultsScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      listOffsetRef.current = y;
      const opacity = filterSummaryOpacity(
        y,
        regularHeightRef.current,
        summaryHeightRef.current
      );
      summaryOpacity.setValue(opacity);
      const opaque = opacity >= 1;
      if (opaque === summaryOpaqueRef.current) return;
      summaryOpaqueRef.current = opaque;
      setSummaryOpaque(opaque);
    },
    [summaryOpacity]
  );

  useEffect(() => {
    const opacity = filterSummaryOpacity(
      listOffsetRef.current,
      regularHeight,
      summaryHeight
    );
    summaryOpacity.setValue(opacity);
    const opaque = opacity >= 1;
    if (opaque === summaryOpaqueRef.current) return;
    summaryOpaqueRef.current = opaque;
    setSummaryOpaque(opaque);
  }, [regularHeight, summaryHeight, summaryOpacity]);

  const selectedVehicle = currentSavedVehicle(savedVehicles);
  const filterSummary = readonlyFilterSummary({
    vehicle:
      selectedVehicle && filters.vehicleType === selectedVehicle.vehicle_type
        ? selectedVehicle.nickname
        : optionLabel(
            VEHICLE_FILTER_OPTIONS,
            isVehicleType(filters.vehicleType) ? filters.vehicleType : null
          ),
    rate: optionLabel(RATE_FILTER_OPTIONS, isRateType(filters.rateType) ? filters.rateType : null),
    freeOnly: filters.freeOnly,
    evOnly: filters.evOnly,
    reservationsOnly: filters.reservationsOnly,
    showFull: filters.showFull,
    includeClosed: filters.includeClosed,
    distance: formatDistanceKm(filters.distanceKm),
    showDistance: !refreshOnMove,
    sort: SORT_LABELS[sortBy],
  });

  // After a new area search, zoom in when the map shows more than the search limit,
  // so the farthest corner is that limit. Otherwise zoom out when a pin inside the
  // slider is off the map. A map that already shows those pins stays where it is.
  useEffect(() => {
    if (loading || fitToken.current === fittedToken.current) return;
    const view = mapRef.current?.readViewport() ?? latestViewport.current;
    if (!view) return;
    fittedToken.current = fitToken.current;
    if (limitToCap.current) {
      limitToCap.current = false;
      const zoom = zoomForCornerMeters(
        windowWidth,
        mapHeight,
        searchCapKm(searchCap) * 1000,
        view.center.latitude
      );
      if (zoom != null && zoom > view.zoom) {
        mapRef.current?.focus(
          {
            coordinate: { latitude: view.center.latitude, longitude: view.center.longitude },
            zoom,
          },
          { atCenter: true }
        );
      }
      return;
    }
    if (shown.length === 0) return;
    const points = shown
      .map((row) => listingPoint(row))
      .filter((point): point is { lat: number; lng: number } => point != null)
      .map((point) => [point.lng, point.lat] as [number, number]);
    const zoom = zoomOutToFit(
      points,
      [view.center.longitude, view.center.latitude],
      view.zoom,
      { width: windowWidth, height: mapHeight },
      { top: 72, right: 0, bottom: sheetCoverOnMap(normalPx, peekPx, MAP_UNDER_SHEET), left: 0 }
    );
    if (zoom == null) return;
    mapRef.current?.focus(
      { coordinate: { latitude: view.center.latitude, longitude: view.center.longitude }, zoom },
      { atCenter: true }
    );
  }, [loading, shown, windowWidth, mapHeight, normalPx, peekPx, mapCenter, searchCap]);

  // Live availability (rj t143u): a change to a listing in the results, or one inside the
  // searched circle that could now enter them, quietly re-runs the same search
  // (debounced, batched) so pins, cluster counts, the Show Full filtering and the sheet
  // rows all come from search_nearby / free_spaces again. The camera and sheet stay put.
  const resultIds = useMemo(() => new Set(results.map((r) => r.id)), [results]);
  useAvailabilityChanges(
    (change) => changeAffectsSearch(change, resultIds, lastSearch),
    () => {
      refresh();
    },
    LIVE_REFRESH_DEBOUNCE_MS
  );

  // ETAs follow the result ids only, so a live availability refresh does not re-fetch them.
  const etaIdsKey = useMemo(
    () =>
      results
        .slice(0, 20)
        .map((r) => r.id)
        .join(','),
    [results]
  );
  const searchLat = location?.lat;
  const searchLng = location?.lng;
  useEffect(() => {
    if (!etaIdsKey || searchLat == null || searchLng == null) return;
    const ids = etaIdsKey.split(',');
    supabase
      .rpc('get_etas', {
        p_lat: searchLat,
        p_lng: searchLng,
        p_location_ids: ids,
      })
      .then(({ data }) => {
        const next: Record<string, { duration_s: number; source: string }> = {};
        (data?.etas || []).forEach((e: any) => {
          next[e.location_id] = { duration_s: e.duration_s, source: e.source };
        });
        setEtas(next);
      });
  }, [etaIdsKey, searchLat, searchLng]);

  // Stable list props: expanding or collapsing the sheet re-renders this screen, but
  // the rows only re-render when the results, ETAs or nav app change.
  const listData = useMemo(
    () =>
      sortBy === 'eta'
        ? [...shown].sort(
            (a, b) => (etas[a.id]?.duration_s || 99999) - (etas[b.id]?.duration_s || 99999)
          )
        : shown,
    [sortBy, shown, etas]
  );
  const renderListItem = useCallback(
    ({ item }: { item: (typeof results)[0] }) => {
      const rate = resultRateParts(item, formatPeso);
      return (
      <TouchableOpacity
        style={styles.listItem}
        onPress={() => {
          handleAffiliateTap('listing');
          router.push(`/location/${item.id}?from=list_row` as never);
        }}
      >
        <View style={styles.listItemHeader}>
          <Text style={styles.listItemTitle} numberOfLines={2}>
            {item.name}
          </Text>
          {item.verification_status === 'verified' ? (
            <VerifiedMark testID={`verified-mark-${item.id}`} />
          ) : null}
        </View>

        <View style={styles.rateLine} testID={`list-rate-${item.id}`}>
          <View style={styles.ratePair}>
            {rate.base === 'See rates' ? (
              <Text style={styles.rateExtra}>See rates</Text>
            ) : (
              <View style={styles.rateBox}>
                <Text style={styles.rateBoxText}>{rate.base}</Text>
              </View>
            )}
            {rate.extra ? (
              <Text style={styles.rateExtra} numberOfLines={1}>
                {rate.extra}
              </Text>
            ) : null}
          </View>
          {item.has_monthly && (
            <View style={[styles.badge, { backgroundColor: theme.colors.secondary }]}>
              <Text style={styles.badgeText}>Monthly</Text>
            </View>
          )}
          {item.has_ev_chargers ? (
            <View
              style={[styles.badge, styles.evBadge]}
              accessibilityLabel={EV_LABEL}
              testID={`ev-badge-${item.id}`}
            >
              <Ionicons name={EV_ICON} size={12} color="#fff" />
              <Text style={styles.badgeText}>EV</Text>
            </View>
          ) : null}
          {item.is_closed ? (
            <View
              style={[styles.badge, styles.closedBadge]}
              accessibilityLabel="Closed"
              testID={`closed-badge-${item.id}`}
            >
              <Text style={styles.badgeText}>Closed</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.listItemInfo}>
          <AvailabilityBadge
            trackingMode={item.tracking_mode}
            availableCount={item.available_count}
            openStatus={item.open_status}
            updatedAt={item.availability_updated_at}
            staleThresholdMin={item.stale_after_min}
          />

          <Text
            style={styles.listItemDetail}
            numberOfLines={1}
            ellipsizeMode="tail"
            testID={`list-eta-${item.id}`}
          >
            {formatDistance(item.distance_m)}
            {etas[item.id] ? ` · ${etaText(etas[item.id], formatDuration)}` : ''}
          </Text>
        </View>

        <View style={styles.listItemFooter}>
          <Text
            style={[styles.listItemRating, !item.review_count && styles.listItemNotRated]}
            numberOfLines={1}
            testID={`list-rating-${item.id}`}
          >
            {formatListingRating(item.avg_rating, item.review_count)}
          </Text>
          <View style={styles.listItemActions}>
          {/* Its own touchable: a tap here moves the map, not the details page. */}
          <TouchableOpacity
            style={styles.listIconButton}
            onPress={(e) => {
              e?.stopPropagation?.();
              const point = listingPoint(item);
              if (!point) return;
              const zoom = zoomForCornerMeters(
                windowWidth,
                mapHeight,
                LISTING_FOCUS_RADIUS_M,
                point.lat
              );
              if (zoom == null) return;
              listingFocusUntil.current = Date.now() + LISTING_FOCUS_SUPPRESS_MS;
              mapRef.current?.focus(
                { coordinate: { latitude: point.lat, longitude: point.lng }, zoom },
                { atCenter: true }
              );
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`Center ${item.name} on the map`}
            testID={`list-center-${item.id}`}
          >
            <View style={styles.centerIcon}>
              <Ionicons name="scan-outline" size={33} color={theme.colors.text.secondary} />
              <MaterialCommunityIcons
                name="map-marker"
                size={24}
                color={theme.colors.primary}
                style={styles.centerPin}
              />
            </View>
          </TouchableOpacity>
          {/* Its own touchable: a tap here opens the map app, not the details page. */}
          <TouchableOpacity
            style={styles.listIconButton}
            onPress={(e) => {
              e?.stopPropagation?.();
              const point = listingPoint(item);
              if (point) {
                const { skipMaps } = handleAffiliateTap('navigate');
                if (skipMaps) return;
                logActivity('listing_navigate', {
                  locationId: item.id,
                  source: 'list_navigate',
                  metadata: { nav_app: navApp },
                });
                openNavigation(navApp, { ...point, name: item.name, locationId: item.id });
              }
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`${navigateLabel(navApp)}: ${item.name}`}
            testID={`list-navigate-${item.id}`}
          >
            <Ionicons name="navigate" size={30} color={theme.colors.primary} />
          </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
      );
    },
    [etas, mapHeight, navApp, router, windowWidth]
  );

  const seo = searchSeo(SITE_ORIGIN, location ? { ...location, place: placeLabel } : null);
  const shareSearch = () => {
    if (!location) return;
    const url = buildSearchShareUrl(SITE_ORIGIN, {
      ...location,
      place: placeLabel,
      distanceKm: filters.distanceKm,
      vehicleType: filters.vehicleType,
      rateType: filters.rateType,
      freeOnly: filters.freeOnly,
      evOnly: filters.evOnly,
      reservationsOnly: filters.reservationsOnly,
      showFull: filters.showFull,
      includeClosed: filters.includeClosed,
      sortBy,
    });
    logActivity('search_share', { source: 'search' });
    void shareLink(url, seo.title);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.container} onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}>
        {Platform.OS === 'web' ? (
          <Head>
            <title>{seo.title}</title>
            <meta name="description" content={seo.description} />
            <link rel="canonical" href={seo.canonical} />
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="Parkaboo" />
            <meta property="og:title" content={seo.title} />
            <meta property="og:description" content={seo.description} />
            <meta property="og:url" content={seo.canonical} />
            <meta property="og:image" content={seo.image} />
            <meta property="og:image:secure_url" content={seo.image} />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content={String(seo.imageWidth)} />
            <meta property="og:image:height" content={String(seo.imageHeight)} />
            <meta property="og:image:alt" content={seo.imageAlt} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={seo.title} />
            <meta name="twitter:description" content={seo.description} />
            <meta name="twitter:image" content={seo.image} />
            <meta name="twitter:image:alt" content={seo.imageAlt} />
          </Head>
        ) : null}
        {/* Map with location pins */}
        <Map
          // A new map at the first search centre, not a flight from the placeholder:
          // a flight can be cut short by the sheet's camera nudge.
          key={region ? 'search' : 'placeholder'}
          ref={mapRef}
          region={mapRegion}
          initialZoom={mapZoom}
          pins={pins}
          onPinPress={handlePinPress}
          style={StyleSheet.flatten([
            styles.map,
            { bottom: Math.max(0, peekPx - MAP_UNDER_SHEET) },
          ])}
          showsUserLocation={false}
          userLocation={userLocation}
          clusterPins
          overlayInsets={overlayInsets}
          onViewportChange={handleViewportChange}
          onMapPress={() => Keyboard.dismiss()}
        />

        <View
          pointerEvents="none"
          style={[styles.centreCursor, { top: mapHeight / 2 }]}
          testID="map-centre-cursor"
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          <View style={styles.centreCursorRing} />
          <View style={styles.centreCursorDot} />
        </View>

        <View style={styles.topOverlay} pointerEvents="box-none">
          <PlaceSearchBox
            near={mapCenter ?? undefined}
            label={placeLabel}
            onSelect={handlePlaceSelect}
            onClear={() => {
              pickedName.current = null;
            }}
            collapseWhenIdle
          />
          {movedViewport && !refreshOnMove ? (
            <TouchableOpacity
              style={styles.searchAreaButton}
              onPress={searchThisArea}
              accessibilityRole="button"
              testID="search-this-area"
            >
              <Text style={styles.searchAreaText}>Search this area</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* ◎ button: fixed on the map overlay layer (under the sheet), at the right, RECENTER_GAP
          above the Minimized sheet. It follows the measured Minimized height, not the live
          sheet position, so Normal and Maximized simply cover it. */}
        <View
          style={[styles.recenterWrap, { bottom: peekPx + RECENTER_GAP }]}
          pointerEvents="box-none"
          testID="recenter-layer"
        >
          <LocationNotice text={locationNotice} />
          <LocateButton
            active={permission === 'granted' && !!userLocation}
            onPress={handleRecenter}
            style={styles.mapControl}
          />
        </View>

        {/* Bottom sheet: swipe up/down anywhere on it (header or list) to expand/restore. */}
        <BottomSheet
          ref={sheetRef}
          index={sheetModeIndex(sheetPosition)}
          snapPoints={snapPoints}
          onChange={(index) => {
            if (index >= 0) setSheetPosition(sheetModeAt(index));
          }}
          // The library's handle gesture, so a drag still minimizes the sheet after the
          // results list is scrolled. A handle drawn inside the content is treated as a
          // list drag and snaps back.
          handleComponent={renderSheetHandle}
          // bottom-sheet v5 adds a content-sized snap point by default; ours are measured px.
          enableDynamicSizing={false}
          enablePanDownToClose={false}
          // The sheet locks its list until the position matches the top snap exactly, so a
          // settle that is a fraction off stays locked at Normal. Content panning is what
          // holds that lock; leaving it off at the top snap lets the list scroll. The
          // handle still moves the sheet.
          enableContentPanningGesture={!resultsListScrolls(sheetPosition)}
          // Horizontal drags (distance slider, chips) must not move the sheet.
          activeOffsetY={[-8, 8]}
          failOffsetX={[-8, 8]}
          backgroundStyle={styles.sheetBackground}
          style={styles.sheet}
          // Draw the sheet above all map overlays; on Android sibling order follows
          // elevation, so it needs a higher elevation than the search box (12).
          containerStyle={styles.sheetLayer}
        >
          <View
            style={styles.sheetBody}
            testID={loading ? 'search-loading' : error ? 'search-error' : 'search-ready'}
          >
            {/* Title stays put. Its height plus the filter controls is the collapsed sheet. */}
            <View
              testID="sheet-top"
              style={styles.sheetTitleSection}
              onLayout={(e) => {
                const height = Math.ceil(e.nativeEvent.layout.height);
                setTitleHeight((current) => (current === height ? current : height));
              }}
            >
              <View style={styles.sheetTitleRow}>
                  <View style={styles.sheetTitleBlock}>
                    <Text style={styles.sheetTitle} testID="sheet-title">
                      Search Result
                    </Text>
                    <Text
                      style={[styles.sheetSummary, !lastSearch && styles.sheetPrompt]}
                      numberOfLines={lastSearch ? 1 : undefined}
                      testID="search-summary"
                      accessibilityLiveRegion="polite"
                    >
                      {loading
                        ? 'Searching…'
                        : !lastSearch
                          ? refreshOnMove
                            ? NO_SEARCH_YET_ON_MOVE
                            : NO_SEARCH_YET
                          : error
                            ? 'Search failed'
                            : searchSummary(shown)}
                    </Text>
                  </View>
                  {location ? (
                    <TouchableOpacity
                      style={styles.shareButton}
                      onPress={shareSearch}
                      accessibilityRole="button"
                      accessibilityLabel="Share this search"
                      hitSlop={8}
                      testID="search-share"
                    >
                      <Ionicons
                        name={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'}
                        size={20}
                        color={theme.colors.primary}
                      />
                      <Text style={styles.shareText}>Share</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
            </View>

            <View style={styles.sheetListWrap}>
            <BottomSheetFlatList
              // The published props omit onScroll; the scrollable still forwards it.
              {...{
                onScroll: onResultsScroll,
                scrollEventThrottle: 16,
              }}
              data={listData}
              renderItem={renderListItem}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={[styles.listContent, listBottom]}
              ListHeaderComponent={
                <View
                  style={styles.filterHeader}
                  onLayout={(e) => {
                    const height = Math.ceil(e.nativeEvent.layout.height);
                    if (regularHeightRef.current === height) return;
                    regularHeightRef.current = height;
                    setRegularHeight(height);
                  }}
                >
                {/* Vehicle stays first. A filter that is on, or set past All, moves ahead of
                  the ones still at their default. The row scrolls sideways on narrow screens. */}
                <View
                  style={styles.filterControls}
                  onLayout={(e) => {
                    const height = Math.ceil(e.nativeEvent.layout.height);
                    setControlsHeight((current) => (current === height ? current : height));
                  }}
                >
                <GestureScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.filterScroll}
                  contentContainerStyle={styles.filterRow}
                  keyboardShouldPersistTaps="handled"
                  testID="filter-row"
                >
                  {sheetFilterOrder({
                    rate: isRateType(filters.rateType),
                    reservations: filters.reservationsOnly,
                    free: filters.freeOnly,
                    ev: filters.evOnly,
                    full: filters.showFull,
                    closed: filters.includeClosed,
                  }).map((key) => {
                    if (key === 'vehicle') {
                      return savedVehicles.length > 0 ? (
                        <FilterDropdown
                          key="vehicle"
                          label="Vehicle"
                          showLabel={false}
                          filled
                          value={selectedVehicle?.id ?? null}
                          options={savedVehicles.map((vehicle) => ({
                            value: vehicle.id,
                            label: vehicle.nickname,
                            icon: vehicleTypeIcon(vehicle.vehicle_type),
                          }))}
                          onChange={(id) => {
                            if (id) void selectSavedVehicle(id);
                          }}
                          onEdit={() => router.push('/vehicles')}
                          testID="search-vehicle"
                          style={styles.vehicleChip}
                        />
                      ) : (
                        <TouchableOpacity
                          key="vehicle"
                          onPress={() => setVehicleFormOpen(true)}
                          accessibilityRole="button"
                          testID="search-vehicle-add"
                          style={[styles.filterChip, styles.filterChipActive]}
                        >
                          <Text style={[styles.filterChipText, styles.filterChipTextOn]}>
                            Enter vehicle details
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    if (key === 'rate') {
                      return (
                        <FilterDropdown
                          key="rate"
                          label="Rate type"
                          showLabel={false}
                          value={isRateType(filters.rateType) ? filters.rateType : null}
                          options={RATE_FILTER_OPTIONS}
                          onChange={(rateType) => {
                            setFilters({ rateType });
                            logActivity('search_filter_change', {
                              source: 'search',
                              metadata: { filter: 'rate_type', value: rateType ?? 'all' },
                            });
                          }}
                          testID="filter-rate-type"
                        />
                      );
                    }
                    if (key === 'reservations') {
                      return (
                        <TouchableOpacity
                          key="reservations"
                          style={[
                            styles.filterChip,
                            filters.reservationsOnly && styles.filterChipActive,
                          ]}
                          onPress={() => {
                            const next = !filters.reservationsOnly;
                            setFilters({ reservationsOnly: next });
                            logActivity('search_filter_change', {
                              source: 'search',
                              metadata: { filter: 'reservations_only', value: next },
                            });
                          }}
                          accessibilityState={{ selected: filters.reservationsOnly }}
                          accessibilityLabel="Reservations allowed"
                          testID="filter-reservations"
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              filters.reservationsOnly && styles.filterChipTextOn,
                            ]}
                          >
                            Reservations allowed
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    if (key === 'free') {
                      return (
                        <TouchableOpacity
                          key="free"
                          style={[styles.filterChip, filters.freeOnly && styles.filterChipActive]}
                          onPress={() => {
                            const next = !filters.freeOnly;
                            setFilters({ freeOnly: next });
                            logActivity('search_filter_change', {
                              source: 'search',
                              metadata: { filter: 'free_only', value: next },
                            });
                          }}
                          accessibilityState={{ selected: filters.freeOnly }}
                          accessibilityLabel="Free parking"
                          testID="filter-free"
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              filters.freeOnly && styles.filterChipTextOn,
                            ]}
                          >
                            Free parking
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    if (key === 'ev') {
                      return (
                        <TouchableOpacity
                          key="ev"
                          style={[
                            styles.filterChip,
                            styles.filterChipIcon,
                            filters.evOnly && styles.filterChipActive,
                          ]}
                          onPress={() => {
                            const next = !filters.evOnly;
                            setFilters({ evOnly: next });
                            logActivity('search_filter_change', {
                              source: 'search',
                              metadata: { filter: 'ev_only', value: next },
                            });
                          }}
                          accessibilityState={{ selected: filters.evOnly }}
                          accessibilityLabel="EV chargers"
                          testID="filter-ev"
                        >
                          <Ionicons
                            name={EV_ICON}
                            size={14}
                            color={filters.evOnly ? theme.colors.text.inverse : EV_COLOR}
                          />
                          <Text
                            style={[
                              styles.filterChipText,
                              filters.evOnly && styles.filterChipTextOn,
                            ]}
                          >
                            {EV_LABEL}
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    if (key === 'full') {
                      return (
                        <TouchableOpacity
                          key="full"
                          style={[styles.filterChip, filters.showFull && styles.filterChipActive]}
                          onPress={() => {
                            const next = !filters.showFull;
                            setFilters({ showFull: next });
                            logActivity('search_filter_change', {
                              source: 'search',
                              metadata: { filter: 'show_full', value: next },
                            });
                          }}
                          accessibilityState={{ selected: filters.showFull }}
                          testID="filter-show-full"
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              filters.showFull && styles.filterChipTextOn,
                            ]}
                          >
                            Show Full
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    return (
                      <TouchableOpacity
                        key="closed"
                        style={[
                          styles.filterChip,
                          filters.includeClosed && styles.filterChipActive,
                        ]}
                        onPress={() => {
                          const next = !filters.includeClosed;
                          setFilters({ includeClosed: next });
                          logActivity('search_filter_change', {
                            source: 'search',
                            metadata: { filter: 'include_closed', value: next },
                          });
                        }}
                        accessibilityState={{ selected: filters.includeClosed }}
                        testID="filter-include-closed"
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            filters.includeClosed && styles.filterChipTextOn,
                          ]}
                        >
                          Include closed
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </GestureScrollView>
                {refreshOnMove ? null : (
                  <DistanceSlider
                    valueKm={filters.distanceKm}
                    maxKm={distanceMaxKm}
                    onChangeKm={(km) => {
                      setFilters({ distanceKm: km });
                      logActivity('search_filter_change', {
                        source: 'search',
                        metadata: { filter: 'radius_km', value: km },
                      });
                    }}
                    testID="filter-distance"
                  />
                )}
                </View>
            {!showSortAndDistanceNote(listData.length) ? null : (
              <View style={styles.sortRow}>
                <Text style={styles.sortLabel}>Sort by:</Text>
                {SORT_OPTIONS.map((sort) => (
                  <TouchableOpacity
                    key={sort}
                    style={[styles.sortChip, sortBy === sort && styles.sortChipActive]}
                    onPress={() => {
                      setSortBy(sort);
                      logActivity('search_filter_change', {
                        source: 'search',
                        metadata: { filter: 'sort', value: sort },
                      });
                    }}
                    testID={`sort-${sort}`}
                  >
                    <Text
                      style={[styles.sortChipText, sortBy === sort && styles.sortChipTextActive]}
                    >
                      {SORT_LABELS[sort]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!showSortAndDistanceNote(listData.length) ? null : (
              <View style={styles.distanceNote} testID="distance-note">
                <Ionicons
                  name="information-circle-outline"
                  size={14}
                  color={theme.colors.text.secondary}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
                <Text style={styles.distanceNoteText}>
                  Distance and estimated travel time are from the search location, not your current
                  location.
                </Text>
              </View>
            )}
                </View>
              }
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>
                    {!lastSearch
                      ? refreshOnMove
                        ? NO_SEARCH_YET_ON_MOVE
                        : NO_SEARCH_YET
                      : loading
                        ? 'Searching...'
                        : error
                          ? `Error: ${error}`
                          : !location
                            ? deviceLocationPending(permission, !!userLocation)
                              ? 'Finding your location…'
                              : 'Location is not available. Search for a place.'
                            : 'No listings found. Update the filters or update the search area.'}
                  </Text>
                </View>
              }
            />
            <Animated.View
              pointerEvents="none"
              style={[styles.filterSummaryOverlay, { opacity: summaryOpacity }]}
              onLayout={(e) => {
                const height = Math.ceil(e.nativeEvent.layout.height);
                if (summaryHeightRef.current === height) return;
                summaryHeightRef.current = height;
                setSummaryHeight(height);
              }}
            >
              <Text
                style={styles.filterSummary}
                accessibilityRole="text"
                accessibilityElementsHidden={!summaryOpaque}
                importantForAccessibility={summaryOpaque ? 'yes' : 'no-hide-descendants'}
                testID="filter-summary"
              >
                {filterSummary}
              </Text>
            </Animated.View>
            </View>
          </View>
        </BottomSheet>

        <Sidebar hasWorkspace={hasWorkspace} canReport={canReport} />
        <VehicleDetailsSheet
          visible={vehicleFormOpen}
          title="Select your vehicle type"
          saveTitle="Find Parking"
          typeFirst
          initialName={nextTypedVehicleName(
            savedVehicles.map((vehicle) => vehicle.nickname),
            VEHICLE_TYPE_LABELS.car
          )}
          suggestName={(type) =>
            nextTypedVehicleName(
              savedVehicles.map((vehicle) => vehicle.nickname),
              VEHICLE_TYPE_LABELS[type]
            )
          }
          saving={vehicleSaving}
          error={vehicleFormError}
          plateLink
          canClose={savedVehicles.length > 0}
          onClose={() => {
            if (savedVehicles.length === 0) return;
            vehicleFormDismissed.current = true;
            setVehicleFormOpen(false);
          }}
          onSignIn={
            !authUser && savedVehicles.length === 0
              ? () => {
                  setVehicleFormOpen(false);
                  router.push(`/auth?next=${encodeURIComponent('/search')}` as never);
                }
              : undefined
          }
          onSave={(input) => {
            void saveSearchVehicle(input);
          }}
          testID="search-vehicle-form"
        />
      </View>
      {/* Bottom of the screen, below the map and the results sheet (rj t196u). */}
      <AdBanner onShownChange={onBannerShownChange} testID="search-ad" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  map: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // Centre of the shortened map. The results sheet does not move it.
  centreCursor: {
    position: 'absolute',
    left: '50%',
    width: CENTRE_CURSOR,
    height: CENTRE_CURSOR,
    marginLeft: -CENTRE_CURSOR / 2,
    marginTop: -CENTRE_CURSOR / 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    elevation: 12,
  },
  centreCursorRing: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: 'transparent',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.45,
    shadowRadius: 2,
  },
  centreCursorDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  // Right side, RECENTER_GAP above the Minimized sheet; below the sheet's layer.
  recenterWrap: {
    position: 'absolute',
    right: theme.spacing.md,
    alignItems: 'flex-end',
    zIndex: 10,
    elevation: 12,
  },
  mapControl: { opacity: 0.8 },
  topOverlay: {
    position: 'absolute',
    top: theme.spacing.md,
    left: theme.spacing.md,
    right: theme.spacing.md,
    alignItems: 'center',
    zIndex: 10,
    elevation: 12,
    gap: theme.spacing.sm,
  },
  searchAreaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surface,
    ...theme.shadows.md,
  },
  searchAreaText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '700',
  },
  sheet: {
    ...theme.shadows.lg,
  },
  sheetLayer: {
    zIndex: SHEET_LAYER,
    elevation: SHEET_LAYER,
  },
  sheetBackground: {
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.xl,
    borderTopRightRadius: theme.borderRadius.xl,
  },
  sheetBody: {
    flex: 1,
  },
  sheetHandleHit: {
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: theme.colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: theme.spacing.md,
  },
  moreDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  moreDetailsText: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.secondary,
  },
  sheetTitleSection: {
    paddingHorizontal: theme.spacing.lg,
  },
  sheetListWrap: {
    flex: 1,
  },
  filterHeader: {
    marginHorizontal: -theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },
  filterControls: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  filterSummaryOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  sheetTitle: {
    ...theme.typography.h3,
  },
  sheetTitleBlock: {
    flex: 1,
    flexShrink: 1,
    marginRight: theme.spacing.sm,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  shareText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  sheetSummary: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    fontWeight: '600',
    marginTop: 2,
  },
  sheetPrompt: { fontWeight: '400' },
  vehicleChip: { maxWidth: 220 },
  filterScroll: {
    flexGrow: 0,
    // Bleed to the sheet edges so chips scroll under the side padding.
    marginHorizontal: -theme.spacing.lg,
  },
  filterSummary: {
    ...theme.typography.bodySmall,
    alignSelf: 'stretch',
    color: theme.colors.text.secondary,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  filterChip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterChipIcon: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  filterChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  filterChipText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.primary,
  },
  filterChipTextOn: { color: theme.colors.text.inverse },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  distanceNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  distanceNoteText: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
    flex: 1,
  },
  sortLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginRight: theme.spacing.xs,
  },
  sortChip: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
  },
  sortChipActive: {
    backgroundColor: theme.colors.surfaceDark,
  },
  sortChipText: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
  },
  sortChipTextActive: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },
  listItem: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.md,
    ...theme.shadows.sm,
  },
  listItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  listItemTitle: {
    ...theme.typography.h3,
    flex: 1,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    backgroundColor: theme.colors.warning,
    borderRadius: theme.borderRadius.sm,
    marginLeft: theme.spacing.sm,
  },
  evBadge: { backgroundColor: EV_COLOR, flexDirection: 'row', alignItems: 'center', gap: 2 },
  closedBadge: { backgroundColor: theme.colors.text.secondary },
  badgeText: {
    ...theme.typography.caption,
    color: '#fff',
    fontWeight: '600',
  },
  rateLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  ratePair: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    gap: theme.spacing.sm,
  },
  rateBox: {
    flexShrink: 0,
    backgroundColor: theme.colors.available,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
  },
  rateBoxText: {
    ...theme.typography.bodySmall,
    color: '#fff',
    fontWeight: '700',
  },
  rateExtra: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    flexShrink: 1,
  },
  // Wraps onto a second line on narrow screens instead of running past the card;
  // the details text shrinks and ellipsizes if it still does not fit.
  listItemInfo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing.md,
    rowGap: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  listItemDetail: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
  },
  listItemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: theme.spacing.xs,
    gap: theme.spacing.sm,
  },
  listItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: theme.spacing.sm,
  },
  listItemRating: {
    ...theme.typography.caption,
    color: theme.colors.warning,
    fontWeight: '600',
    flexShrink: 1,
  },
  listIconButton: {
    flexShrink: 0,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerIcon: {
    width: 33,
    height: 33,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerPin: {
    position: 'absolute',
    top: 5,
  },
  listItemNotRated: { color: theme.colors.text.tertiary, fontWeight: '400' },
  emptyState: {
    padding: theme.spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },
});
