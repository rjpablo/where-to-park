import React from 'react';
import {
  BackHandler,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '../components/AdBanner';
import { Button } from '../components/Button';
import { OnboardingVisualView } from '../components/onboarding/Visuals';
import { ProgressDots } from '../components/onboarding/ProgressDots';
import { useBannerSlot } from '../hooks/useBannerSlot';
import { clampIndex, indexFromOffset } from '../lib/carousel';
import {
  CHOICE_BODY,
  CHOICE_DRIVER_LABEL,
  CHOICE_OWNER_LABEL,
  CHOICE_TITLE,
  LOCATION_PRIMING,
  OWNER_ENDING,
  onboardingBack,
  slidesFor,
  type OnboardingPath,
  type OnboardingSlide,
} from '../lib/onboarding';
import { listSpaceRoute } from '../lib/listingEmail';
import { listingEmailStatus } from '../lib/listingEmailSession';
import { markOnboardingSeen, saveOnboardingPath } from '../lib/onboardingStorage';
import { logActivity } from '../lib/activityLog';
import { listSpaceSignInRoute } from '../lib/sidebar';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';
import { permissionFrom, type LocationPermission } from '../lib/userLocation';
import { useAuthStore } from '../stores/authStore';

const MAX_WIDTH = 520;

/**
 * First-launch onboarding (docs/plan-onboarding.md): a choice screen, then 3 screens for
 * drivers or 3 for owners. Skip everywhere; Back (arrow or Android Back) steps back.
 */
export function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { contentInset, onBannerShownChange } = useBannerSlot(theme.spacing.md);
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MAX_WIDTH);
  const user = useAuthStore((s) => s.user);
  const initialize = useAuthStore((s) => s.initialize);

  const [path, setPath] = React.useState<OnboardingPath | null>(null);
  const [index, setIndex] = React.useState(0);
  const [permission, setPermission] = React.useState<LocationPermission>('unknown');
  const [busy, setBusy] = React.useState<'allow' | 'list' | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const listRef = React.useRef<FlatList<OnboardingSlide>>(null);

  const slides = path ? slidesFor(path) : [];
  const last = path ? index === slides.length - 1 : false;

  // D3 shows "Get started" instead of the location request when it was already answered.
  React.useEffect(() => {
    if (path !== 'driver') return;
    let live = true;
    Location.getForegroundPermissionsAsync()
      .then((res) => {
        if (live) setPermission(permissionFrom(res));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);

  /** Leave onboarding for good: remember it was seen (and the finished path), then go. */
  const leave = async (dest: string, finished: OnboardingPath | null) => {
    await markOnboardingSeen();
    if (finished) {
      await saveOnboardingPath(finished);
      logActivity('onboarding_complete', { metadata: { path: finished } });
    } else {
      logActivity('onboarding_skip', { metadata: path ? { path } : {} });
    }
    router.replace(dest as never);
  };

  const skip = () => leave('/search', null);

  const choose = (next: OnboardingPath) => {
    setPath(next);
    setIndex(0);
    setNotice(null);
  };

  const goTo = (next: number) => {
    const i = clampIndex(next, slides.length);
    setIndex(i);
    listRef.current?.scrollToOffset({ offset: i * width, animated: true });
  };

  const back = () => {
    const step = onboardingBack(path, index);
    if (step === 'previous') goTo(index - 1);
    else if (step === 'choice') {
      setPath(null);
      setIndex(0);
      setNotice(null);
    } else void skip();
  };
  const backRef = React.useRef(back);
  backRef.current = back;

  React.useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(indexFromOffset(e.nativeEvent.contentOffset.x, width, slides.length));
  };

  const allowLocation = async () => {
    setBusy('allow');
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch {
      // Unavailable or refused: Find Parking handles it as it does today.
    }
    setBusy(null);
    await leave('/search', 'driver');
  };

  const listMySpace = async () => {
    setNotice(null);
    setBusy('list');
    try {
      if (!user) {
        await leave(listSpaceSignInRoute(), 'owner');
        return;
      }
      // Signed in (not expected on a first launch): same as the sidebar's List your parking space.
      if (user.account_type !== 'operator') {
        const { error } = await supabase
          .from('profiles')
          .update({ account_type: 'operator' })
          .eq('id', user.id);
        if (error) throw error;
        await initialize();
      }
      const status = await listingEmailStatus();
      if (status.error) {
        setNotice(status.error);
        return;
      }
      await leave(listSpaceRoute(status.verified), 'owner');
    } catch (err: any) {
      setNotice(err?.message || 'Could not start listing');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="onboarding">
      <View style={[styles.column, { width }]}>
        <View style={styles.topRow}>
          {path ? (
            <TouchableOpacity
              style={styles.topButton}
              onPress={back}
              accessibilityRole="button"
              accessibilityLabel={index > 0 ? 'Previous screen' : 'Back to the first question'}
              testID="onboarding-back"
            >
              <Ionicons name="arrow-back" size={24} color={theme.colors.text.primary} />
            </TouchableOpacity>
          ) : (
            <View style={styles.topButton} />
          )}
          <TouchableOpacity
            style={styles.skip}
            onPress={skip}
            accessibilityRole="button"
            accessibilityLabel="Skip introduction"
            testID="onboarding-skip"
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>

        {!path ? (
          <ScrollView contentContainerStyle={[styles.choice, contentInset]} testID="onboarding-choice">
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logo}
              resizeMode="contain"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <Text style={styles.title} accessibilityRole="header">
              {CHOICE_TITLE}
            </Text>
            <Text style={styles.body}>{CHOICE_BODY}</Text>
            <ChoiceCard
              icon="car-outline"
              label={CHOICE_DRIVER_LABEL}
              testID="onboarding-choose-driver"
              onPress={() => choose('driver')}
            />
            <ChoiceCard
              icon="location-outline"
              label={CHOICE_OWNER_LABEL}
              testID="onboarding-choose-owner"
              onPress={() => choose('owner')}
            />
          </ScrollView>
        ) : (
          <>
            <FlatList
              key={path}
              ref={listRef}
              data={slides as OnboardingSlide[]}
              keyExtractor={(s) => s.id}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              onMomentumScrollEnd={onScrollEnd}
              // The web has no momentum events for mouse/trackpad scrolling.
              onScroll={Platform.OS === 'web' ? onScrollEnd : undefined}
              scrollEventThrottle={64}
              style={styles.pager}
              testID={`onboarding-${path}-pager`}
              renderItem={({ item, index: i }) => (
                <ScrollView
                  style={{ width }}
                  contentContainerStyle={styles.slide}
                  testID={`onboarding-slide-${item.id}`}
                >
                  <OnboardingVisualView visual={item.visual} />
                  <Text style={styles.title} accessibilityRole="header">
                    {item.title}
                  </Text>
                  <Text style={styles.body}>{item.body}</Text>
                  {path === 'driver' && i === slides.length - 1 && permission === 'unknown' ? (
                    <View style={styles.priming} testID="onboarding-priming">
                      <Text style={styles.primingTitle}>{LOCATION_PRIMING.title}</Text>
                      <Text style={styles.primingBody}>{LOCATION_PRIMING.body}</Text>
                    </View>
                  ) : null}
                </ScrollView>
              )}
            />
            <View style={[styles.footer, contentInset]}>
              <ProgressDots count={slides.length} index={index} />
              {!last ? (
                <Button
                  title="Next"
                  size="large"
                  onPress={() => goTo(index + 1)}
                  style={styles.footerButton}
                  testID="onboarding-next"
                />
              ) : path === 'driver' ? (
                <>
                  {permission === 'unknown' ? (
                    <>
                      <Button
                        title={LOCATION_PRIMING.allow}
                        size="large"
                        loading={busy === 'allow'}
                        onPress={allowLocation}
                        style={styles.footerButton}
                        testID="onboarding-allow-location"
                      />
                      <Button
                        title={LOCATION_PRIMING.later}
                        size="large"
                        variant="outline"
                        onPress={() => leave('/search', 'driver')}
                        style={styles.footerButton}
                        testID="onboarding-not-now"
                      />
                    </>
                  ) : (
                    <Button
                      title={LOCATION_PRIMING.getStarted}
                      size="large"
                      onPress={() => leave('/search', 'driver')}
                      style={styles.footerButton}
                      testID="onboarding-get-started"
                    />
                  )}
                  <TouchableOpacity
                    style={styles.link}
                    onPress={() => leave('/auth', 'driver')}
                    accessibilityRole="link"
                    accessibilityLabel="Sign in"
                    testID="onboarding-sign-in"
                  >
                    <Text style={styles.linkText}>{LOCATION_PRIMING.signIn}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Button
                    title={OWNER_ENDING.list}
                    size="large"
                    loading={busy === 'list'}
                    onPress={listMySpace}
                    style={styles.footerButton}
                    testID="onboarding-list-space"
                  />
                  <Button
                    title={OWNER_ENDING.explore}
                    size="large"
                    variant="outline"
                    onPress={() => leave('/search', 'owner')}
                    style={styles.footerButton}
                    testID="onboarding-explore"
                  />
                  <Text style={styles.note}>{OWNER_ENDING.note}</Text>
                  {notice ? <Text style={styles.error}>{notice}</Text> : null}
                </>
              )}
            </View>
          </>
        )}
      </View>
      <View style={styles.banner}>
        <AdBanner onShownChange={onBannerShownChange} testID="onboarding-ad" />
      </View>
    </View>
  );
}

function ChoiceCard({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      <Ionicons name={icon} size={32} color={theme.colors.primary} />
      <Text style={styles.cardLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={22} color={theme.colors.text.tertiary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background, alignItems: 'center' },
  column: { flex: 1 },
  banner: { alignSelf: 'stretch' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.sm,
    minHeight: 56,
  },
  topButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  skip: { minWidth: 48, minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  skipText: { fontSize: 16, fontWeight: '600', color: theme.colors.text.secondary },
  choice: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    alignItems: 'stretch',
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 22,
    alignSelf: 'center',
    marginBottom: theme.spacing.md,
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text.primary,
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 76,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    backgroundColor: '#fff',
  },
  cardLabel: { flex: 1, fontSize: 18, fontWeight: '700', color: theme.colors.text.primary },
  pager: { flex: 1 },
  slide: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
  },
  priming: {
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  primingTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text.primary },
  primingBody: { fontSize: 14, color: theme.colors.text.secondary, marginTop: 4, lineHeight: 20 },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  footerButton: { alignSelf: 'stretch' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 16, fontWeight: '600', color: theme.colors.primary },
  note: { fontSize: 13, color: theme.colors.text.secondary, textAlign: 'center' },
  error: { fontSize: 13, color: theme.colors.danger, textAlign: 'center' },
});
