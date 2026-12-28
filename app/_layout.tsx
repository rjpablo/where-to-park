import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { getDefaultHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthStore } from '../src/stores/authStore';
import { registerPushToken } from '../src/lib/push';
import { initAds } from '../src/lib/adsInit';
import { useMapProviderStore } from '../src/stores/mapProviderStore';
import { useBackToExit } from '../src/hooks/useBackToExit';
import { SidebarToggle } from '../src/components/Sidebar';
import { Toast } from '../src/components/Toast';
import { ShortcutsMergePrompt } from '../src/components/ShortcutsMergePrompt';
import { PushNotificationsBridge } from '../src/components/PushNotificationsBridge';
import { FallbackBackButton } from '../src/components/FallbackBackButton';
import { OpenInAppPrompt } from '../src/components/OpenInAppPrompt';
import { ForceUpdateGate } from '../src/components/ForceUpdateGate';
import { RateAppPrompt } from '../src/components/RateAppPrompt';
import { SpotCheckPrompt } from '../src/components/SpotCheckPrompt';
import {
  BACKEND_WARNING_HEIGHT,
  BackendEnvironmentRibbon,
  useBackendEnvironmentWarning,
} from '../src/components/BackendEnvironmentRibbon';
import { noteAppInstall } from '../src/lib/appInstallStorage';
import { prepareAffiliateLink } from '../src/lib/affiliateLinkOpen';
import { backFallback, type RouteParams } from '../src/lib/backFallback';
import { theme } from '../src/lib/theme';

export default function RootLayout() {
  const user = useAuthStore((s) => s.user);
  const initialize = useAuthStore((s) => s.initialize);
  const initialized = useAuthStore((s) => s.initialized);
  useBackToExit();
  const pathname = usePathname();
  // Android is always edge-to-edge (SDK 54): the window no longer resizes for the
  // keyboard, so lift screen content ourselves. The search screen manages its own
  // layout (map + bottom sheet, search box at the top) and is left alone.
  const avoidKeyboard = Platform.OS === 'android' && pathname !== '/search' && pathname !== '/';
  const productionWarning = useBackendEnvironmentWarning();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const headerless = pathname === '/' || pathname === '/onboarding';
  const ribbonTop = headerless
    ? insets.top
    : getDefaultHeaderHeight(frame, false, insets.top);
  const contentTop = productionWarning
    ? headerless
      ? insets.top + BACKEND_WARNING_HEIGHT
      : BACKEND_WARNING_HEIGHT
    : 0;

  React.useEffect(() => {
    initialize();
  }, [initialize]);

  // AdMob (native only; a no-op on web): start the SDK once per launch.
  React.useEffect(() => {
    initAds();
    // PAD-17: read the map provider setting at startup (cached; MapLibre on error).
    void useMapProviderStore.getState().load();
    void noteAppInstall();
    void prepareAffiliateLink();
  }, []);

  // Push permission is asked once someone is signed in; the token follows the account.
  const userId = user?.id;
  React.useEffect(() => {
    if (userId) registerPushToken();
  }, [userId]);

  // Restore the saved session before any screen decides the user is signed out.
  if (!initialized) {
    return (
      <View style={{ flex: 1 }}>
        <BackendEnvironmentRibbon visible={productionWarning} top={ribbonTop} />
        <OpenInAppPrompt />
        <ForceUpdateGate />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          testID="auth-restoring"
        >
          <ActivityIndicator size="large" color="#2563eb" />
        </View>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BackendEnvironmentRibbon visible={productionWarning} top={ribbonTop} />
      <OpenInAppPrompt />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={avoidKeyboard}>
        <Stack
          screenOptions={({ navigation, route }) => {
            // No history (web refresh, deep link): Back still shows and opens the
            // screen's parent page instead (src/lib/backFallback.ts).
            const fallback = navigation.canGoBack()
              ? null
              : backFallback(route.name, route.params as RouteParams);
            return {
              // The bottom (navigation bar) inset is applied once, by each screen's content
              // (useBottomInset); headers already pad the top.
              contentStyle: {
                backgroundColor: theme.colors.background,
                paddingTop: contentTop,
              },
              ...(fallback
                ? {
                    headerLeft: ({ tintColor }: { tintColor?: string }) => (
                      <FallbackBackButton to={fallback} tintColor={tintColor} />
                    ),
                  }
                : null),
            };
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="auth" options={{ title: 'Sign in' }} />
          <Stack.Screen
            name="oauth-callback"
            options={{ title: 'Signing in', headerBackVisible: false }}
          />
          <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
          <Stack.Screen name="verify-email" options={{ title: 'Verify email' }} />
          <Stack.Screen name="profile" options={{ title: 'Profile' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="shortcuts" options={{ title: 'Shortcuts' }} />
          <Stack.Screen name="vehicles" options={{ title: 'Vehicles' }} />
          <Stack.Screen name="chat/[locationId]" options={{ title: 'Messages' }} />
          <Stack.Screen
            name="search"
            options={{
              title: 'Find Parking',
              headerLeft: () => <SidebarToggle />,
            }}
          />
          <Stack.Screen name="location/[id]" options={{ title: 'Listing details' }} />
          <Stack.Screen name="reserve/[locationId]/index" options={{ title: 'Reserve a spot' }} />
          <Stack.Screen name="reserve/[locationId]/review" options={{ title: 'Review details' }} />
          <Stack.Screen name="sessions/index" options={{ title: 'Sessions and Reservations' }} />
          <Stack.Screen name="sessions/[id]/index" options={{ title: 'Session' }} />
          <Stack.Screen name="sessions/pay/[id]" options={{ title: 'Make Payment' }} />
          <Stack.Screen name="operator/listings" options={{ title: 'My listings' }} />
          <Stack.Screen name="operator/reports/index" options={{ title: 'Reports' }} />
          <Stack.Screen name="operator/reports/collections" options={{ title: 'Collections' }} />
          <Stack.Screen
            name="operator/reports/reservation-fees"
            options={{ title: 'Reservation earnings' }}
          />
          <Stack.Screen
            name="operator/reports/reservation-fee/[id]"
            options={{ title: 'Payment details' }}
          />
          <Stack.Screen name="operator/hub/[id]" options={{ title: 'Listing' }} />
          <Stack.Screen name="operator/onboarding" options={{ title: 'List Your Space' }} />
          <Stack.Screen name="operator/edit/[id]" options={{ title: 'Edit listing' }} />
          <Stack.Screen name="operator/areas" options={{ title: 'Areas' }} />
          <Stack.Screen name="operator/area-edit" options={{ title: 'Area' }} />
          <Stack.Screen name="operator/area-rates" options={{ title: 'Area rates' }} />
          <Stack.Screen name="operator/rates" options={{ title: 'Rates' }} />
          <Stack.Screen name="operator/rate-edit" options={{ title: 'Rate' }} />
          <Stack.Screen name="operator/staff" options={{ title: 'Staff' }} />
          <Stack.Screen name="operator/fees" options={{ title: 'Fee Presets' }} />
          <Stack.Screen name="operator/inbox" options={{ title: 'Messages' }} />
          <Stack.Screen name="operator/availability" options={{ title: 'Availability' }} />
          <Stack.Screen name="operator/sessions" options={{ title: 'Sessions and Reservations' }} />
          <Stack.Screen
            name="operator/slots-editor"
            options={{ title: 'Available slots editor' }}
          />
          <Stack.Screen name="staff/checkin" options={{ title: 'Check In' }} />
          <Stack.Screen name="staff/session" options={{ title: 'Session' }} />
          <Stack.Screen name="staff/session-edit" options={{ title: 'Edit details' }} />
          <Stack.Screen name="staff/session-pay" options={{ title: 'Apply payment' }} />
          <Stack.Screen name="staff/session-fee" options={{ title: 'Add fee' }} />
          <Stack.Screen name="admin/verify" options={{ title: 'Verification Queue' }} />
          <Stack.Screen name="admin/reports" options={{ title: 'Moderation' }} />
          <Stack.Screen name="admin/contact" options={{ title: 'Contact messages' }} />
          <Stack.Screen name="admin/contact-item" options={{ title: 'Contact message' }} />
          <Stack.Screen name="admin/push" options={{ title: 'Push notifications' }} />
          <Stack.Screen name="admin/activity/index" options={{ title: 'Activity' }} />
          <Stack.Screen name="admin/activity/[locationId]" options={{ title: 'Listing activity' }} />
          <Stack.Screen name="admin/user/[userId]" options={{ title: 'Profile' }} />
          <Stack.Screen name="admin/guest/[deviceId]" options={{ title: 'Profile' }} />
          <Stack.Screen name="admin/settings" options={{ title: 'System Settings' }} />
          <Stack.Screen name="admin/payment-option" options={{ title: 'Payment Option Details' }} />
          <Stack.Screen name="admin/custom-ads" options={{ title: 'Custom Ads' }} />
          <Stack.Screen name="admin/custom-ad" options={{ title: 'Custom Ad Details' }} />
          <Stack.Screen name="admin/map-center" options={{ title: 'Default map center' }} />
          <Stack.Screen name="contact" options={{ title: 'Contact Us' }} />
          <Stack.Screen
            name="onboarding"
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen name="accounts" options={{ title: 'Accounts' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy Policy' }} />
        </Stack>
      </KeyboardAvoidingView>
      <Toast />
      <ShortcutsMergePrompt />
      <PushNotificationsBridge />
      <SpotCheckPrompt />
      <RateAppPrompt />
      <ForceUpdateGate />
    </GestureHandlerRootView>
  );
}
