import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TextInput,
  TouchableOpacity,
  Platform,
  Modal,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { AvailabilityBadge } from '../../src/components/AvailabilityBadge';
import { VerifiedMark } from '../../src/components/VerifiedMark';
import { freeSpaces } from '../../src/lib/availability';
import { supabase } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/stores/authStore';
import { formatPeso } from '../../src/utils/formatters';
import { rateSummary } from '../../src/lib/rates';
import { groupRatesByArea, ratesForListing, showAreaHeadings } from '../../src/lib/areaRates';
import { reservationsAllowed } from '../../src/lib/reservations';
import { OvernightSetting } from '../../src/components/OvernightSetting';
import {
  deleteReviewPhoto,
  locationPhotoPublicUrl,
  reviewPhotoPublicUrl,
  uploadLocationPhoto,
  uploadReviewPhoto,
} from '../../src/lib/storageUpload';
import {
  photosLeft,
  REVIEW_PHOTO_MAX,
  reviewPhotoError,
  reviewPhotoFilename,
  sortReviewPhotos,
} from '../../src/lib/reviewPhotos';
import {
  pickProcessedImage,
  pickProcessedImages,
  processWebFile,
  type ProcessedImage,
} from '../../src/utils/processImage';
import { describeListingHours } from '../../src/lib/listingHours';
import { overnightAllowedLabel } from '../../src/lib/overnight';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { Ionicons } from '@expo/vector-icons';
import { EV_COLOR, EV_ICON, EV_LABEL } from '../../src/lib/ev';
import { embeddedOne } from '../../src/lib/embed';
import { useListingViewers } from '../../src/hooks/useListingViewers';
import { useAvailabilityChanges } from '../../src/hooks/useAvailabilityChanges';
import { LIVE_REFRESH_DEBOUNCE_MS } from '../../src/lib/liveAvailability';
import { viewersLabel } from '../../src/lib/viewerPresence';
import { parseGeogPoint } from '../../src/lib/geog';
import { openNavigation } from '../../src/lib/openNavigation';
import { handleAffiliateTap } from '../../src/lib/affiliateLinkOpen';
import { listingViewSource } from '../../src/lib/activity';
import { logActivity } from '../../src/lib/activityLog';
import { ImageCarousel, type CarouselImage } from '../../src/components/ImageCarousel';
import {
  canViewListingActivities,
  DEFAULT_DETAIL_TAB,
  detailTabsFor,
  gridCellSize,
  tabLabel,
  type DetailTab,
} from '../../src/lib/detailTabs';
import { formatListingRating } from '../../src/lib/rating';
import {
  canManageListingPhotos,
  collectionImages,
  FROM_REVIEW_LABEL,
  listingPhotoWrites,
  reorderListingPhotos,
  type CollectionImage,
} from '../../src/lib/photoCollection';
import { ListingPhotoGrid } from '../../src/components/ListingPhotoGrid';
import { ListingActivitiesTab } from '../../src/components/ListingActivitiesTab';
import { showListingReport } from '../../src/lib/listingReport';
import {
  listingPhotoDrafts,
  listingPhotoRoom,
  MAX_LISTING_PHOTOS,
} from '../../src/lib/listingPhotos';
import { useSearchStore } from '../../src/stores/searchStore';
import { formatDistance, formatDuration } from '../../src/utils/formatters';
import {
  distanceEtaLabel,
  etaFor,
  pickEtaOrigin,
  straightLineMeters,
  type Eta,
  type LatLng,
} from '../../src/lib/listingEta';
import * as ExpoLocation from 'expo-location';
import { navigateLabel, preferredNavApp } from '../../src/lib/navigation';
import { useBannerSlot } from '../../src/hooks/useBannerSlot';
import { AdBanner } from '../../src/components/AdBanner';
import { Avatar } from '../../src/components/Avatar';
import { loadShortcuts, useShortcutsStore } from '../../src/stores/shortcutsStore';
import {
  buildListingShareUrl,
  listingSeo,
  parseListingId,
} from '../../src/lib/listingLink';
import { shareLink } from '../../src/utils/shareLink';
import webHost from '../../web-host.json';

/** The public site: shared listing links and the canonical address use it. */
const SITE_ORIGIN = `https://${webHost.hosts[0]}`;

const GRID_GAP = 4;

const collectionUrl = (source: string, path: string) =>
  source === 'review' ? reviewPhotoPublicUrl(path) : locationPhotoPublicUrl(path);

export default function LocationDetailScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset). With the
  // bottom banner ad showing, the content stops a gap above the ad so the ad is never
  // mistaken for one of the listing's buttons.
  const { contentInset: bottomInset, onBannerShownChange } = useBannerSlot(0, theme.spacing.lg);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string | string[] }>();
  const loggedViewIdRef = useRef<string | null>(null);
  const { user, initialize } = useAuthStore();
  const shortcutItems = useShortcutsStore((s) => s.items);
  const addShortcut = useShortcutsStore((s) => s.add);
  const removeShortcutFor = useShortcutsStore((s) => s.remove);
  const [shortcutBusy, setShortcutBusy] = useState(false);
  const [shortcutNotice, setShortcutNotice] = useState<string | null>(null);
  const [location, setLocation] = useState<any>(null);
  // "Listed by" (rj t179u): owner's name + photo only (listing_owner, migration 0079).
  const [owner, setOwner] = useState<{
    display_name: string | null;
    avatar_url: string | null;
  } | null>(null);
  // Live count of people on this page (including me), via Realtime Presence; joins once
  // the listing has loaded (not for 'Listing not found').
  const viewers = useListingViewers(location?.id ?? null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DetailTab>(DEFAULT_DETAIL_TAB);
  const scrollRef = useRef<ScrollView>(null);
  const pageRef = useRef<View>(null);
  const tabsRef = useRef<View>(null);
  const { width: windowWidth } = useWindowDimensions();
  const [collection, setCollection] = useState<CollectionImage[] | null>(null);
  // Open photo viewer: which photos and the one tapped.
  const [carousel, setCarousel] = useState<{ images: CarouselImage[]; start: number } | null>(null);
  // Distance + drive time, from the same origin as the results list (the search
  // centre); my current location only when no search has run. Never prompts.
  const searchOrigin = useSearchStore((s) => s.searchOrigin);
  // The row's own distance (search_nearby, from the search centre) when this listing
  // is in the current results, so details show exactly what the row showed.
  const rowDistanceM = useSearchStore((s) =>
    Number(s.results.find((r) => r.id === id)?.distance_m ?? NaN)
  );
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [eta, setEta] = useState<Eta | null>(null);
  const origin = pickEtaOrigin(searchOrigin, userLocation);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  // Photos picked in the review form, uploaded when the review is submitted.
  const [stagedPhotos, setStagedPhotos] = useState<
    { key: string; uri: string; base64: string; contentType: string }[]
  >([]);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: 'location' | 'review';
    id: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Inaccurate rates');
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [canManagePhotos, setCanManagePhotos] = useState(false);
  // Activities tab (0127): admins, and owners/managers of this listing.
  const [managesListing, setManagesListing] = useState(false);
  const [worksListing, setWorksListing] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CollectionImage | null>(null);
  const [photoDragging, setPhotoDragging] = useState(false);
  const photoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    initialize();
    setTab(DEFAULT_DETAIL_TAB);
    loadLocation();
    // Reload when the route id changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const operatorId = location?.operator_id;
    const locationId = location?.id ? String(location.id) : '';
    const profileId = user?.id;
    if (!operatorId || !profileId || !locationId) {
      setCanManagePhotos(false);
      setManagesListing(false);
      setWorksListing(false);
      return;
    }
    let cancelled = false;
    setCanManagePhotos(false);
    setManagesListing(false);
    setWorksListing(false);
    supabase
      .from('operator_members')
      .select('role, location_ids')
      .eq('operator_id', operatorId)
      .eq('profile_id', profileId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        const member = error
          ? null
          : {
              role: data?.role as string | undefined,
              locationIds: data?.location_ids as string[] | null,
            };
        setCanManagePhotos(!error && canManageListingPhotos(member?.role));
        setManagesListing(!error && canViewListingActivities(false, member?.role));
        setWorksListing(!showListingReport(true, member, locationId));
      });
    return () => {
      cancelled = true;
    };
  }, [location?.operator_id, location?.id, user?.id]);

  const submitReview = async () => {
    setReviewNotice(null);
    setReviewBusy(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('submit_location_review', {
        p_location_id: id,
        p_rating: rating,
        p_comment: comment.trim() || null,
      });
      if (rpcError || data?.error) {
        setReviewNotice(rpcError?.message || String(data?.error));
        return;
      }
      let photoError: string | null = null;
      const now = Date.now();
      const left: typeof stagedPhotos = [];
      for (let i = 0; i < stagedPhotos.length; i++) {
        const photo = stagedPhotos[i];
        const res = await uploadReviewPhoto({
          reviewId: data.review_id,
          filename: reviewPhotoFilename(i, now, Math.random().toString(36).slice(2)),
          base64: photo.base64,
          contentType: photo.contentType,
        });
        if (res.error) {
          photoError = reviewPhotoError(res.code);
          left.push(photo);
        }
      }
      setStagedPhotos(left);
      logActivity('listing_review_submit', {
        locationId: typeof id === 'string' ? id : null,
        metadata: { rating, photos: stagedPhotos.length },
      });
      const saved = data.booked_via_app ? 'Review saved · Booked via app' : 'Review saved';
      showToast(saved, 'success');
      setReviewNotice(photoError);
      await loadLocation();
    } finally {
      setReviewBusy(false);
    }
  };

  const stagePhoto = (p: { uri: string; base64: string; contentType: string }) =>
    setStagedPhotos((prev) => [...prev, { ...p, key: `s-${Date.now()}-${prev.length}` }]);

  const addReviewPhoto = async () => {
    setReviewNotice(null);
    try {
      if (Platform.OS === 'web') {
        const input = document.querySelector(
          '[data-testid="review-photo-file"]'
        ) as HTMLInputElement | null;
        input?.click();
        return;
      }
      const processed = await pickProcessedImage();
      if (processed) stagePhoto(processed);
    } catch (err: any) {
      setReviewNotice(err.message || 'Could not add the photo');
    }
  };

  const onReviewFiles = async (files: File[], room: number) => {
    for (const file of files.slice(0, room)) {
      try {
        stagePhoto(await processWebFile(file));
      } catch (err: any) {
        setReviewNotice(err.message || 'Could not read the photo. Try another image.');
      }
    }
    if (files.length > room) setReviewNotice(`A review can have up to ${REVIEW_PHOTO_MAX} photos`);
  };

  const removeSavedPhoto = async (photo: { id: string; storage_path: string }) => {
    setReviewNotice(null);
    const res = await deleteReviewPhoto(photo);
    if (res.error) setReviewNotice(res.error);
    await loadLocation();
  };

  const submitReport = async () => {
    if (!reportTarget) return;
    setReportNotice(null);
    const { data, error: rpcError } = await supabase.rpc('submit_report', {
      p_target_type: reportTarget.type,
      p_target_id: reportTarget.id,
      p_reason: reportReason.trim(),
    });
    if (rpcError || data?.error) {
      setReportNotice(rpcError?.message || String(data?.error));
      return;
    }
    logActivity('listing_report_submit', {
      locationId: typeof id === 'string' ? id : null,
      metadata: { target: reportTarget.type === 'location' ? 'listing' : 'review' },
    });
    showToast('Report sent', 'success');
    setReportTarget(null);
  };

  // Live availability (rj t143u): when this listing's availability changes, re-read just
  // the availability fields (the free_spaces source and the per-area rows) and merge them
  // in, without reloading photos, reviews or the page.
  const refreshAvailability = async () => {
    if (!id) return;
    const { data } = await supabase
      .from('locations')
      .select(
        'available_count, capacity, marked_full, manual_reserved_count, unavailable_count, availability_updated_at, free_spaces, listing_full, areas(id, name, is_main, sort_order, vehicle_types, monitored, marked_full, area_free, area_full)'
      )
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (data) setLocation((prev: any) => (prev ? { ...prev, ...data } : prev));
  };
  useAvailabilityChanges(
    (change) => change.id === id,
    () => {
      refreshAvailability();
    },
    LIVE_REFRESH_DEBOUNCE_MS,
    !!id
  );

  const loadLocation = async () => {
    const listingId = parseListingId(id);
    if (!listingId) {
      setLocation(null);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('locations')
        .select(
          `
          *,
          free_spaces,
          listing_full,
          areas(id, name, is_main, sort_order, vehicle_types, monitored, marked_full, area_free, area_full),
          location_photos(*),
          location_policies(*),
          rates(*),
          reviews(*, public_profiles(display_name, avatar_url), review_photos(id, storage_path, sort_order)),
          location_rating_stats(review_count, avg_rating)
        `
        )
        .eq('id', listingId)
        .is('deleted_at', null)
        .maybeSingle();

      if (fetchError) throw fetchError;
      // Derived photo collection (listing_photo_collection view, migration 0037).
      const { data: photoRows, error: photoError } = await supabase
        .from('listing_photo_collection')
        .select(
          'id, source, storage_path, review_id, source_rank, cover_rank, sort_order, created_at'
        )
        .eq('location_id', listingId);
      setCollection(photoError ? null : collectionImages(photoRows, collectionUrl));
      const { data: ownerRow } = data
        ? await supabase.rpc('listing_owner', { p_location_id: listingId })
        : { data: null };
      setOwner(ownerRow ?? null);
      // Deleted (or never existing) listings: show 'Listing not found', not an error.
      setLocation(data || null);
      if (data?.id && loggedViewIdRef.current !== data.id) {
        loggedViewIdRef.current = data.id;
        const fallback = Platform.OS === 'web' && !from ? 'shared_link' : 'direct';
        logActivity('listing_view', {
          locationId: data.id,
          source: listingViewSource(from, fallback),
        });
      }
    } catch (err: any) {
      console.error('Load location error:', err);
      setError(err.message || 'Failed to load the listing');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchOrigin) return;
    let cancelled = false;
    (async () => {
      try {
        const perm = await ExpoLocation.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return; // denied / not asked: no origin, nothing shown
        const pos =
          (await ExpoLocation.getLastKnownPositionAsync().catch(() => null)) ??
          (await ExpoLocation.getCurrentPositionAsync({
            accuracy: ExpoLocation.Accuracy.Balanced,
          }));
        if (!cancelled && pos)
          setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {
        // Location unavailable: leave the line out.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchOrigin]);

  const listingId: string | undefined = location?.id;
  const userId = user?.id ?? null;

  useEffect(() => {
    loadShortcuts(userId);
  }, [userId]);

  const hasShortcut = !!listingId && shortcutItems.some((s) => s.locationId === listingId);
  const toggleShortcut = async () => {
    if (!location || shortcutBusy) return;
    setShortcutBusy(true);
    setShortcutNotice(null);
    try {
      const err = hasShortcut
        ? await removeShortcutFor(location.id)
        : await addShortcut({ id: location.id, name: location.name });
      if (err) setShortcutNotice(err);
      else {
        setShortcutNotice(null);
        logActivity(hasShortcut ? 'listing_shortcut_remove' : 'listing_shortcut_add', {
          locationId: location.id,
          source: 'details',
        });
        showToast(hasShortcut ? 'Shortcut removed' : 'Added to Shortcuts in the menu', 'success');
      }
    } finally {
      setShortcutBusy(false);
    }
  };
  const originLat = origin?.lat;
  const originLng = origin?.lng;
  useEffect(() => {
    setEta(null);
    if (!listingId || originLat == null || originLng == null) return;
    let cancelled = false;
    // Same RPC as the results list; on failure the line keeps the straight-line distance.
    supabase
      .rpc('get_etas', { p_lat: originLat, p_lng: originLng, p_location_ids: [listingId] })
      .then(({ data, error: etaError }) => {
        if (!cancelled && !etaError) setEta(etaFor(data?.etas, listingId));
      })
      .then(undefined, () => {});
    return () => {
      cancelled = true;
    };
  }, [listingId, originLat, originLng]);

  // A review's photos for its thumbnails and carousel, in upload order.
  const reviewImages = (review: any): CarouselImage[] =>
    sortReviewPhotos<any>(review?.review_photos)
      .map((p: any) => ({ key: `rv-${p.id}`, uri: reviewPhotoPublicUrl(p.storage_path) || '' }))
      .filter((img) => !!img.uri);

  // The listing's photo collection (operator photos + review photos) for the gallery
  // strip and the carousel. Until the collection loads (or if the view is missing),
  // the operator photos alone.
  const galleryImages: CollectionImage[] =
    collection ??
    collectionImages(
      (location?.location_photos ?? []).map((p: any) => ({ ...p, source: 'listing' })),
      collectionUrl
    );
  const listingGallery = galleryImages.filter((img) => !img.fromReview);
  const photoRoom = listingPhotoRoom(listingGallery.length);
  const hoursLine = location
    ? describeListingHours(location.open_all_day, location.opens_at, location.closes_at)
    : '';
  const overnightPolicy = Array.isArray(location?.location_policies)
    ? location.location_policies[0]
    : location?.location_policies;
  const overnightLine =
    location && !location.is_free
      ? overnightAllowedLabel(
          overnightPolicy?.overnight_enabled === true,
          overnightPolicy?.overnight_start,
          overnightPolicy?.overnight_end
        )
      : null;

  const reloadPhotos = async () => {
    const { data: photoRows, error: photoError } = await supabase
      .from('listing_photo_collection')
      .select('id, source, storage_path, review_id, source_rank, cover_rank, sort_order, created_at')
      .eq('location_id', id);
    if (!photoError) setCollection(collectionImages(photoRows, collectionUrl));
  };

  const saveListingOrder = async (images: CollectionImage[]) => {
    const writes = listingPhotoWrites(images.filter((img) => !img.fromReview).map((img) => img.id));
    const ordered = [
      ...writes.filter((row) => !row.isCover),
      ...writes.filter((row) => row.isCover),
    ];
    for (const row of ordered) {
      const { error: updateError } = await supabase
        .from('location_photos')
        .update({ sort_order: row.sortOrder, is_cover: row.isCover })
        .eq('id', row.id);
      if (updateError) throw updateError;
    }
  };

  const reorderPhotos = async (from: number, to: number) => {
    const next = reorderListingPhotos(galleryImages, from, to);
    if (next === galleryImages) return;
    setPhotoBusy(true);
    setPhotoNotice(null);
    setCollection(next);
    try {
      await saveListingOrder(next);
    } catch {
      setPhotoNotice('Could not reorder the photos.');
      await reloadPhotos();
    } finally {
      setPhotoBusy(false);
    }
  };

  const addListingPhotos = async (images: ProcessedImage[]) => {
    const room = listingPhotoRoom(listingGallery.length);
    const drafts = listingPhotoDrafts(images.slice(0, room), listingGallery.length);
    if (!drafts.length) {
      setPhotoNotice(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      return;
    }
    setPhotoBusy(true);
    setPhotoNotice(null);
    let failed = false;
    try {
      for (let i = 0; i < drafts.length; i++) {
        const draft = drafts[i];
        const uploaded = await uploadLocationPhoto({
          locationId: String(id),
          filename: draft.filename,
          base64: draft.base64,
          contentType: draft.contentType,
          isCover: listingGallery.length === 0 && i === 0,
        });
        if (uploaded.error || !uploaded.photoId) {
          setPhotoNotice(uploaded.error || 'Could not add the photo.');
          failed = true;
          break;
        }
        const { error: orderError } = await supabase
          .from('location_photos')
          .update({
            sort_order: listingGallery.length + i,
            is_cover: listingGallery.length === 0 && i === 0,
          })
          .eq('id', uploaded.photoId);
        if (orderError) {
          setPhotoNotice('Could not add the photo.');
          failed = true;
          break;
        }
      }
      if (!failed && images.length > room) {
        setPhotoNotice(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      }
      await reloadPhotos();
    } finally {
      setPhotoBusy(false);
    }
  };

  const pickListingPhotos = async () => {
    if (photoRoom < 1) {
      setPhotoNotice(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      return;
    }
    setPhotoNotice(null);
    setPhotoBusy(true);
    try {
      const next = await pickProcessedImages(photoRoom);
      setPhotoBusy(false);
      if (next.length) await addListingPhotos(next);
    } catch (err: any) {
      setPhotoNotice(err.message || 'Could not open the photo library');
      setPhotoBusy(false);
    }
  };

  const onPickListingFiles = async (event: any) => {
    const files = Array.from((event?.target?.files || []) as FileList);
    if (event?.target) event.target.value = '';
    if (!files.length) return;
    if (photoRoom < 1) {
      setPhotoNotice(`A listing can have ${MAX_LISTING_PHOTOS} photos.`);
      return;
    }
    setPhotoBusy(true);
    try {
      const images = [];
      for (const file of files.slice(0, photoRoom)) {
        images.push(await processWebFile(file));
      }
      setPhotoBusy(false);
      await addListingPhotos(images);
    } catch (err: any) {
      setPhotoNotice(err.message || 'Could not process photo');
      setPhotoBusy(false);
    }
  };

  const deleteListingPhoto = async (photo: CollectionImage) => {
    if (photo.fromReview) return;
    setPhotoBusy(true);
    setPhotoNotice(null);
    const path = photo.storagePath.replace(/^location-photos\//, '').replace(/^\//, '');
    const { error: deleteError } = await supabase
      .from('location_photos')
      .delete()
      .eq('id', photo.id);
    if (deleteError) {
      setPhotoNotice('Could not delete the photo.');
      setPhotoBusy(false);
      return;
    }
    if (path) await supabase.storage.from('location-photos').remove([path]);
    try {
      await saveListingOrder(galleryImages.filter((img) => img.id !== photo.id));
    } catch {
      setPhotoNotice('Could not update the remaining photos.');
    }
    setPendingDelete(null);
    await reloadPhotos();
    setPhotoBusy(false);
  };

  const ratingStats = Array.isArray(location?.location_rating_stats)
    ? location.location_rating_stats[0]
    : location?.location_rating_stats;
  const reviewCount = Number(ratingStats?.review_count ?? location?.reviews?.length ?? 0);
  const ratingText = formatListingRating(ratingStats?.avg_rating, reviewCount);
  // Photos tab grid: 3 square cells across the content width (screen minus padding).
  const gridSize = gridCellSize(Math.min(windowWidth, 900) - theme.spacing.lg * 2, 3, GRID_GAP);

  const listingPoint = parseGeogPoint(location?.geog);
  const distanceLine = distanceEtaLabel(
    origin?.kind === 'search' && Number.isFinite(rowDistanceM)
      ? rowDistanceM
      : origin && listingPoint
        ? straightLineMeters(origin, listingPoint)
        : null,
    eta,
    origin?.kind,
    { distance: formatDistance, duration: formatDuration }
  );

  const coords = () => {
    // geog arrives as hex EWKB from PostgREST; the old GeoJSON-only read always
    // fell back to the default point.
    return parseGeogPoint(location?.geog) ?? { lat: 16.412, lng: 120.596 };
  };

  // One Navigate button: the map app chosen on the Profile screen (the only
  // place it's set), or the phone's default map app for guests / no choice.
  const navApp = preferredNavApp(user?.preferred_nav_app);
  const openNav = async () => {
    const { skipMaps } = handleAffiliateTap('navigate');
    if (skipMaps) return;
    const { lat, lng } = coords();
    if (location?.id) {
      logActivity('listing_navigate', {
        locationId: location.id,
        source: 'details',
        metadata: { nav_app: navApp },
      });
    }
    await openNavigation(navApp, { lat, lng, name: location?.name, locationId: location?.id });
  };

  const seo = listingSeo(
    SITE_ORIGIN,
    location ? { id: String(location.id), name: location.name } : null
  );
  const shareListing = () => {
    if (!location?.id) return;
    const url = buildListingShareUrl(SITE_ORIGIN, String(location.id));
    void shareLink(url, seo.title);
  };

  const showActivitiesTab = canViewListingActivities(user?.is_admin, managesListing ? 'manager' : null);
  useEffect(() => {
    if (tab === 'activities' && !showActivitiesTab) setTab(DEFAULT_DETAIL_TAB);
  }, [tab, showActivitiesTab]);

  const selectTab = (next: DetailTab) => {
    setTab(next);
    if ((next === 'reviews' || next === 'photos') && location?.id) {
      logActivity('listing_tab_view', {
        locationId: location.id,
        source: 'details',
        metadata: { tab: next },
      });
    }
  };

  const seeRates = () => {
    selectTab('rates');
    const tabs = tabsRef.current;
    const page = pageRef.current;
    if (!tabs || !page) return;
    tabs.measureLayout(
      page,
      (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
      },
      () => {}
    );
  };

  const openPhotoViewer = (
    images: CarouselImage[],
    start: number,
    source: 'gallery' | 'reviews' | 'photos'
  ) => {
    setCarousel({ images, start });
    if (location?.id) {
      logActivity('listing_photo_open', {
        locationId: location.id,
        source,
        metadata: { index: start, count: images.length },
      });
    }
  };

  const renderRateItem = (rate: any) => (
    <View key={rate.id} style={styles.rateItem}>
      <Text style={styles.rateType}>{rate.name || rate.rate_type}</Text>
      <Text style={styles.ratePrice}>{rateSummary(rate, formatPeso) ?? 'Contact for rates'}</Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loading} testID="location-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.loading} testID="location-error">
        <Text style={styles.errorText}>Error: {error}</Text>
        <TouchableOpacity onPress={loadLocation} style={styles.retryButton}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!location) {
    return (
      <View style={styles.loading} testID="location-not-found">
        <Text style={styles.errorText}>Listing not found</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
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
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={bottomInset}
        scrollEnabled={!photoDragging}
        testID="location-ready"
      >
        <View ref={pageRef} collapsable={false}>
        {/* Photo Gallery or Placeholder */}
        {galleryImages.length > 0 ? (
          <ScrollView horizontal style={styles.photoGallery}>
            {galleryImages.map((img, i) => (
              <TouchableOpacity
                key={img.key}
                onPress={() => openPhotoViewer(galleryImages, i, 'gallery')}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Photo ${i + 1} of ${galleryImages.length}`}
                testID={`listing-photo-${i}`}
              >
                <Image source={{ uri: img.uri }} style={styles.photo} />
                {img.fromReview ? (
                  <Text style={styles.fromReview} testID={`listing-photo-from-review-${i}`}>
                    {FROM_REVIEW_LABEL}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.photoPlaceholder}>
            <Text style={styles.photoPlaceholderText}>📷 No photos available</Text>
          </View>
        )}

        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={styles.nameLine}>
                <Text style={styles.title}>{location.name}</Text>
                {location.verification_status === 'verified' ? (
                  <VerifiedMark testID="listing-verified" />
                ) : null}
              </View>
              {location.is_free ? (
                <Text style={styles.freeBadge} testID="listing-free">
                  Free
                </Text>
              ) : null}
              {/* PAD-9: EV chargers indicator. */}
              {location.has_ev_chargers ? (
                <View
                  style={styles.evBadge}
                  accessibilityLabel="Has EV chargers"
                  testID="listing-ev"
                >
                  <Ionicons name={EV_ICON} size={14} color={EV_COLOR} />
                  <Text style={styles.evBadgeText}>{EV_LABEL}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.availability}>
              <AvailabilityBadge
                trackingMode={location.tracking_mode}
                availableCount={location.free_spaces === null ? null : freeSpaces(location)}
                openStatus={location.listing_full == null ? undefined : !location.listing_full}
                updatedAt={location.availability_updated_at}
                staleThresholdMin={location.stale_after_min}
                afterCount={
                  <TouchableOpacity
                    onPress={seeRates}
                    accessibilityRole="link"
                    accessibilityLabel="See rates"
                    hitSlop={8}
                    testID="see-rates"
                  >
                    <Text style={styles.seeRates}>See rates</Text>
                  </TouchableOpacity>
                }
              />
            </View>
            {distanceLine ? (
              <Text style={styles.distance} numberOfLines={2} testID="listing-distance">
                {distanceLine}
              </Text>
            ) : null}
            {hoursLine ? (
              <Text style={styles.address} testID="location-hours">
                {hoursLine}
              </Text>
            ) : null}
            {overnightLine ? (
              <Text style={styles.address} testID="listing-overnight">
                {overnightLine}
              </Text>
            ) : null}
            <TouchableOpacity
              onPress={() => selectTab('reviews')}
              accessibilityRole="button"
              accessibilityLabel={`${ratingText}. Show reviews`}
              style={styles.headerRating}
              testID="header-rating"
            >
              <Text style={[styles.headerRatingText, !reviewCount && styles.headerNotRated]}>
                {ratingText}
              </Text>
            </TouchableOpacity>
            <Text
              style={styles.viewers}
              accessibilityLabel={`${viewers} ${viewers === 1 ? 'person' : 'people'} viewing now`}
              accessibilityLiveRegion="polite"
              testID="listing-viewers"
            >
              {viewersLabel(viewers)}
            </Text>

            <View style={styles.listingActions}>
              <TouchableOpacity
                onPress={toggleShortcut}
                disabled={shortcutBusy}
                style={[styles.actionChip, hasShortcut && styles.actionChipOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: hasShortcut }}
                testID="shortcut-toggle"
              >
                <Text style={[styles.actionChipText, hasShortcut && styles.actionChipTextOn]}>
                  {hasShortcut ? '★ Remove shortcut' : '☆ Add shortcut'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.shareButton}
                onPress={shareListing}
                accessibilityRole="button"
                accessibilityLabel="Share this listing"
                hitSlop={8}
                testID="listing-share"
              >
                <Ionicons
                  name={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'}
                  size={18}
                  color={theme.colors.primary}
                />
                <Text style={styles.shareText}>Share</Text>
              </TouchableOpacity>
            </View>
            {shortcutNotice ? (
              <Text style={styles.shortcutNotice} testID="shortcut-notice">
                {shortcutNotice}
              </Text>
            ) : null}
            <Button
              title={navigateLabel(navApp)}
              icon="navigate-outline"
              onPress={openNav}
              testID="navigate"
              style={{ marginTop: theme.spacing.md, marginBottom: theme.spacing.sm }}
            />
            {reservationsAllowed(location.location_policies) ? (
              <Button
                title="Reserve a spot"
                variant="outline"
                onPress={() => {
                  if (location?.id) {
                    logActivity('listing_reserve_start', {
                      locationId: location.id,
                      source: 'details',
                    });
                  }
                  const path = `/reserve/${id}`;
                  if (!user) router.push(`/auth?next=${encodeURIComponent(path)}` as never);
                  else router.push(path as never);
                }}
                testID="reserve-spot"
                style={{ marginBottom: theme.spacing.sm }}
              />
            ) : null}
            <Button
              title="Open Chat"
              icon="chatbubble-outline"
              variant="outline"
              onPress={() => router.push(`/chat/${id}`)}
              testID="location-message"
            />
          </View>

          <View
            ref={tabsRef}
            collapsable={false}
            style={styles.tabs}
            accessibilityRole="tablist"
            testID="details-tabs"
          >
            {detailTabsFor(showActivitiesTab).map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tab, tab === t.key && styles.tabActive]}
                onPress={() => selectTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t.key }}
                testID={`tab-${t.key}`}
              >
                <Text
                  style={[styles.tabText, tab === t.key && styles.tabTextActive]}
                  numberOfLines={1}
                >
                  {tabLabel(t.key, reviewCount, galleryImages.length)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {tab === 'rates' ? (
            <View testID="tab-panel-rates">
              <View style={styles.section}>
                {location.is_free ? (
                  <Text style={styles.placeholderText} testID="rates-free">
                    Free parking
                  </Text>
                ) : (location.rates || []).some((r: any) => r.active && !r.deleted_at) ? (
                  // The seeded default is left out once every area has a rate of its own.
                  (() => {
                    const areas = location.areas || [];
                    const listed = ratesForListing(
                      (location.rates || []).filter((r: any) => r.active && !r.deleted_at),
                      areas
                    );
                    if (!listed.length) {
                      return (
                        <Text style={styles.placeholderText}>Contact the listing for rates</Text>
                      );
                    }
                    if (!showAreaHeadings(areas)) return listed.map(renderRateItem);
                    const g = groupRatesByArea(listed, areas);
                    return (
                      <>
                        {g.defaults.map(renderRateItem)}
                        {g.sections
                          .filter((sec) => sec.rates.length > 0)
                          .map((sec) => (
                            <View key={sec.area.id} testID={`rates-area-${sec.area.name}`}>
                              <Text style={styles.rateAreaTitle}>{sec.area.name}</Text>
                              {sec.rates.map(renderRateItem)}
                            </View>
                          ))}
                      </>
                    );
                  })()
                ) : (
                  <Text style={styles.placeholderText}>Contact the listing for rates</Text>
                )}
                {location.is_free ? null : (
                  <OvernightSetting
                    policy={
                      Array.isArray(location.location_policies)
                        ? location.location_policies[0]
                        : location.location_policies
                    }
                  />
                )}
              </View>
            </View>
          ) : null}

          {tab === 'reviews' ? (
            <View testID="tab-panel-reviews">
              <View style={styles.section}>
                {/* Write a review, above the reviews list */}
                {user ? (
                  <View style={styles.reviewForm} testID="review-form">
                    <Text style={styles.sectionTitle}>Write a review</Text>
                    <View style={styles.ratingRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Button
                          key={n}
                          title={`${n}`}
                          size="small"
                          variant={rating === n ? 'primary' : 'outline'}
                          onPress={() => setRating(n)}
                          testID={`review-rating-${n}`}
                        />
                      ))}
                    </View>
                    <TextInput
                      style={styles.input}
                      value={comment}
                      onChangeText={setComment}
                      placeholder="How was parking here?"
                      testID="review-comment"
                    />
                    {(() => {
                      const mine = location.reviews?.find((r: any) => r.author_id === user.id);
                      const saved = sortReviewPhotos<any>(mine?.review_photos);
                      const room = photosLeft(saved.length, stagedPhotos.length);
                      return (
                        <View style={styles.formPhotos} testID="review-form-photos">
                          {saved.length + stagedPhotos.length > 0 ? (
                            <View style={styles.thumbRow}>
                              {saved.map((p: any) => (
                                <View key={p.id}>
                                  <Image
                                    source={{ uri: reviewPhotoPublicUrl(p.storage_path) || '' }}
                                    style={styles.thumb}
                                    resizeMode="cover"
                                  />
                                  <TouchableOpacity
                                    style={styles.thumbRemove}
                                    onPress={() => removeSavedPhoto(p)}
                                    accessibilityLabel="Remove photo"
                                    testID={`review-photo-remove-${p.id}`}
                                  >
                                    <Text style={styles.thumbRemoveText}>✕</Text>
                                  </TouchableOpacity>
                                </View>
                              ))}
                              {stagedPhotos.map((p) => (
                                <View key={p.key}>
                                  <Image
                                    source={{ uri: p.uri }}
                                    style={[styles.thumb, styles.thumbStaged]}
                                    resizeMode="cover"
                                  />
                                  <TouchableOpacity
                                    style={styles.thumbRemove}
                                    onPress={() =>
                                      setStagedPhotos((prev) => prev.filter((x) => x.key !== p.key))
                                    }
                                    accessibilityLabel="Remove photo"
                                    testID="review-photo-unstage"
                                  >
                                    <Text style={styles.thumbRemoveText}>✕</Text>
                                  </TouchableOpacity>
                                </View>
                              ))}
                            </View>
                          ) : null}
                          {Platform.OS === 'web' ? (
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              data-testid="review-photo-file"
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                const files = Array.from(e.target.files || []);
                                e.target.value = '';
                                onReviewFiles(files, room);
                              }}
                            />
                          ) : null}
                          <Button
                            title={`Add photos (${saved.length + stagedPhotos.length}/${REVIEW_PHOTO_MAX})`}
                            size="small"
                            variant="outline"
                            onPress={addReviewPhoto}
                            disabled={room === 0 || reviewBusy}
                            testID="review-add-photo"
                          />
                          {stagedPhotos.length > 0 ? (
                            <Text style={styles.formPhotosHint}>
                              Photos are added when you submit the review
                            </Text>
                          ) : null}
                        </View>
                      );
                    })()}
                    <Button
                      title={reviewBusy ? 'Saving…' : 'Submit review'}
                      onPress={submitReview}
                      disabled={reviewBusy}
                      testID="review-submit"
                    />
                    {reviewNotice ? <Text style={styles.reviewNotice}>{reviewNotice}</Text> : null}
                  </View>
                ) : (
                  <Button
                    title="Sign in to review"
                    variant="outline"
                    onPress={() => router.push('/auth')}
                    style={styles.reviewSignIn}
                    testID="review-sign-in"
                  />
                )}

                {/* Reviews */}
                {(() => {
                  const stats = Array.isArray(location.location_rating_stats)
                    ? location.location_rating_stats[0]
                    : location.location_rating_stats;
                  const count = Number(stats?.review_count ?? location.reviews?.length ?? 0);
                  const avg = Number(stats?.avg_rating ?? 0);
                  return (
                    <>
                      <Text style={styles.sectionTitle} testID="reviews-heading">
                        Reviews ({count})
                      </Text>
                      {count > 0 && avg > 0 ? (
                        <View style={styles.ratingDisplay} testID="reviews-average">
                          <Text style={styles.ratingNumber}>{avg.toFixed(1)}</Text>
                          <Text style={styles.ratingStars}>⭐</Text>
                        </View>
                      ) : null}
                    </>
                  );
                })()}

                {location.reviews?.map((review: any) => (
                  <View
                    key={review.id}
                    style={styles.reviewItem}
                    testID={`review-${review.author_id}`}
                  >
                    <View style={styles.reviewAuthorRow}>
                      <Avatar
                        url={embeddedOne<any>(review.public_profiles)?.avatar_url}
                        size={28}
                        name={embeddedOne<any>(review.public_profiles)?.display_name}
                        testID={`review-avatar-${review.author_id}`}
                      />
                      <Text style={styles.reviewAuthor}>
                        {embeddedOne<any>(review.public_profiles)?.display_name || 'Anonymous'}
                      </Text>
                    </View>
                    {review.session_id || review.reservation_id ? (
                      <Text style={styles.bookedLabel} testID="booked-via-app">
                        Booked via app
                      </Text>
                    ) : null}
                    <Text style={styles.reviewRating}>{'⭐'.repeat(review.rating)}</Text>
                    {(() => {
                      const images = reviewImages(review);
                      if (!images.length) return null;
                      return (
                        <View style={styles.thumbRow} testID={`review-photos-${review.id}`}>
                          {images.map((img, i) => (
                            <TouchableOpacity
                              key={img.key}
                              onPress={() => openPhotoViewer(images, i, 'reviews')}
                              accessibilityRole="imagebutton"
                              accessibilityLabel={`Review photo ${i + 1} of ${images.length}`}
                              testID={`review-photo-${review.id}-${i}`}
                            >
                              <Image
                                source={{ uri: img.uri }}
                                style={styles.thumb}
                                resizeMode="cover"
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      );
                    })()}
                    {review.comment ? (
                      <Text style={styles.reviewText}>{review.comment}</Text>
                    ) : null}
                    {user ? (
                      <Button
                        title="Report review"
                        size="small"
                        variant="outline"
                        onPress={() => {
                          setReportTarget({ type: 'review', id: review.id });
                          setReportReason('Inappropriate');
                        }}
                        testID={`report-review-${review.id}`}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {tab === 'photos' ? (
            <View testID="tab-panel-photos">
              {canManagePhotos ? (
                <View style={styles.photoManage}>
                  {Platform.OS === 'web' ? (
                    <input
                      ref={photoFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={onPickListingFiles}
                      style={{ display: 'none' }}
                      data-testid="add-listing-photos-input"
                    />
                  ) : null}
                  <Button
                    title="Add photos"
                    variant="outline"
                    onPress={() => {
                      if (Platform.OS === 'web') photoFileRef.current?.click();
                      else void pickListingPhotos();
                    }}
                    loading={photoBusy}
                    disabled={photoRoom < 1 || photoBusy}
                    testID="add-listing-photos"
                  />
                  {listingGallery.length > 1 ? (
                    <Text style={styles.photoHint}>
                      Drag to reorder. The first photo is the cover.
                    </Text>
                  ) : null}
                  {photoNotice ? (
                    <Text style={styles.reviewNotice} testID="photo-manage-notice">
                      {photoNotice}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {galleryImages.length ? (
                <ListingPhotoGrid
                  images={galleryImages}
                  cellSize={gridSize}
                  gap={GRID_GAP}
                  columns={3}
                  canManage={canManagePhotos}
                  busy={photoBusy}
                  onOpen={(index) => openPhotoViewer(galleryImages, index, 'photos')}
                  onDelete={setPendingDelete}
                  onReorder={(from, to) => void reorderPhotos(from, to)}
                  onDraggingChange={setPhotoDragging}
                />
              ) : (
                <Text style={styles.placeholderText} testID="photos-empty">
                  No photos yet
                </Text>
              )}
            </View>
          ) : null}

          {tab === 'activities' && showActivitiesTab && location?.id ? (
            <ListingActivitiesTab locationId={String(location.id)} />
          ) : null}

          {tab === 'about' ? (
            <View testID="tab-panel-about">
              {owner ? (
                <View style={styles.listedBy} testID="listing-owner">
                  <Avatar
                    url={owner.avatar_url}
                    size={24}
                    name={owner.display_name}
                    testID="listing-owner-avatar"
                  />
                  <Text style={styles.listedByText} numberOfLines={1}>
                    Listed by {owner.display_name || 'the owner'}
                  </Text>
                </View>
              ) : null}
              {location.address ? (
                <View style={styles.section} testID="listing-address">
                  <Text style={styles.sectionTitle}>Address</Text>
                  <Text style={styles.policyText}>{location.address}</Text>
                </View>
              ) : null}
              {reservationsAllowed(location.location_policies) ? null : (
                <Text style={styles.reservationsOff} testID="reservations-not-allowed">
                  Reservations not allowed
                </Text>
              )}
              {location.location_policies?.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Rules & Policies</Text>
                  {location.location_policies.map((policy: any) => (
                    <Text key={policy.id} style={styles.policyText}>
                      • {policy.label}: {policy.value_text}
                    </Text>
                  ))}
                </View>
              )}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Contact</Text>
                <Text style={styles.contactText}>{location.contact || 'No contact provided'}</Text>
              </View>
            </View>
          ) : null}

          {user && !worksListing ? (
            <Button
              title="Report listing"
              variant="outline"
              onPress={() => {
                setReportNotice(null);
                setReportTarget({ type: 'location', id: String(id) });
                setReportReason('Inaccurate rates');
              }}
              testID="report-listing"
              style={{ marginTop: theme.spacing.lg }}
            />
          ) : null}
        </View>
        </View>
        <ImageCarousel
          images={carousel?.images ?? []}
          startIndex={carousel ? carousel.start : null}
          onClose={() => setCarousel(null)}
        />
      </ScrollView>
      <AdBanner onShownChange={onBannerShownChange} testID="location-ad" />
      <Modal
        visible={reportTarget != null}
        transparent
        animationType="slide"
        onRequestClose={() => setReportTarget(null)}
      >
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.backdropTap}
            onPress={() => setReportTarget(null)}
            accessibilityLabel="Close report"
          />
          <View
            style={[styles.sheet, { paddingBottom: insets.bottom + theme.spacing.md }]}
            testID="report-form"
          >
            <View style={styles.sheetTitleRow}>
              <Text style={styles.sheetHeading}>
                Report {reportTarget?.type === 'review' ? 'review' : 'listing'}
              </Text>
              <TouchableOpacity
                onPress={() => setReportTarget(null)}
                accessibilityRole="button"
                testID="report-close"
              >
                <Text style={styles.sheetClose}>Close</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              value={reportReason}
              onChangeText={setReportReason}
              testID="report-reason"
            />
            {reportNotice ? (
              <Text style={styles.reviewNotice} testID="report-sent">
                {reportNotice}
              </Text>
            ) : null}
            <Button title="Send report" onPress={submitReport} testID="report-submit" />
          </View>
        </View>
      </Modal>
      <Modal
        visible={pendingDelete != null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDelete(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog} testID="photo-delete-dialog">
            <Text style={styles.dialogTitle}>Delete this photo?</Text>
            <Text style={styles.dialogBody}>This removes it from the listing.</Text>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => {
                if (pendingDelete) void deleteListingPhoto(pendingDelete);
              }}
              loading={photoBusy}
              testID="photo-delete-confirm"
            />
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setPendingDelete(null)}
              testID="photo-delete-cancel"
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoGallery: {
    height: 240,
  },
  photo: {
    width: 300,
    height: 240,
    marginRight: theme.spacing.sm,
  },
  headerRating: { alignSelf: 'flex-start', marginBottom: theme.spacing.xs },
  headerRatingText: {
    ...theme.typography.bodySmall,
    color: theme.colors.warning,
    fontWeight: '600',
  },
  headerNotRated: { color: theme.colors.text.tertiary, fontWeight: '400' },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  tabTextActive: { color: theme.colors.primary, fontWeight: '700' },
  photoManage: { gap: theme.spacing.md, marginBottom: theme.spacing.md },
  photoHint: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
    gap: theme.spacing.md,
  },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  sheetHeading: { ...theme.typography.h3, flex: 1 },
  sheetClose: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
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
  fromReview: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    color: '#fff',
    fontSize: 11,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  content: {
    padding: theme.spacing.lg,
  },
  header: {
    marginBottom: theme.spacing.lg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: theme.spacing.sm,
  },
  title: {
    ...theme.typography.h2,
    flexShrink: 1,
  },
  freeBadge: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.inverse,
    backgroundColor: theme.colors.success,
    fontWeight: '700',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  evBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: EV_COLOR,
  },
  evBadgeText: { ...theme.typography.bodySmall, fontWeight: '700', color: EV_COLOR },
  listedBy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  listedByText: { ...theme.typography.body, color: theme.colors.text.secondary, flexShrink: 1 },
  address: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  distance: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  viewers: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.md,
  },
  availability: {
    marginBottom: theme.spacing.xs,
  },
  seeRates: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  listingActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  actionChip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  actionChipOn: { borderColor: theme.colors.primary, backgroundColor: '#eff6ff' },
  actionChipText: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.primary,
  },
  actionChipTextOn: { color: theme.colors.primary },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  shareText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  shortcutNotice: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionTitle: {
    ...theme.typography.h3,
    marginBottom: theme.spacing.md,
  },
  rateAreaTitle: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
  },
  rateItem: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
  },
  rateType: {
    ...theme.typography.body,
  },
  ratePrice: {
    ...theme.typography.body,
    fontWeight: '600',
    color: theme.colors.primary,
    marginTop: theme.spacing.xs,
  },
  policyText: {
    ...theme.typography.body,
    marginBottom: theme.spacing.sm,
  },
  ratingDisplay: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: theme.spacing.md,
  },
  ratingNumber: {
    ...theme.typography.h1,
    fontSize: 48,
    marginRight: theme.spacing.sm,
  },
  ratingStars: {
    fontSize: 24,
  },
  reviewItem: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
  },
  reviewAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  reviewAuthor: {
    ...theme.typography.body,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  reviewRating: {
    fontSize: 14,
    marginBottom: theme.spacing.xs,
  },
  reviewText: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
  },
  bookedLabel: {
    ...theme.typography.caption,
    color: theme.colors.secondary,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
  reviewForm: { marginBottom: theme.spacing.lg },
  reviewSignIn: { marginBottom: theme.spacing.lg },
  // Square thumbnails (cover-cropped) above a review's text.
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
    marginVertical: theme.spacing.xs,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.surfaceDark,
    overflow: 'hidden',
  },
  thumbStaged: { opacity: 0.7 },
  thumbRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbRemoveText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  formPhotos: { marginBottom: theme.spacing.sm, alignItems: 'flex-start' },
  formPhotosHint: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginTop: theme.spacing.xs,
  },
  ratingRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  reviewNotice: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginTop: theme.spacing.sm,
  },
  contactText: {
    ...theme.typography.body,
  },
  reservationsOff: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.sm,
  },
  placeholderText: {
    ...theme.typography.body,
    color: theme.colors.text.tertiary,
    fontStyle: 'italic',
  },
  photoPlaceholder: {
    height: 240,
    backgroundColor: theme.colors.surfaceDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoPlaceholderText: {
    ...theme.typography.h3,
    color: theme.colors.text.tertiary,
  },
  errorText: {
    ...theme.typography.body,
    color: theme.colors.danger,
    marginBottom: theme.spacing.md,
    textAlign: 'center',
  },
  retryButton: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    marginTop: theme.spacing.md,
  },
  retryButtonText: {
    ...theme.typography.button,
    color: '#fff',
  },
});
