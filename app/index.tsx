import { View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { forwardSearchParams, type SearchLinkQuery } from '../src/lib/searchLink';
import { useAuthStore } from '../src/stores/authStore';
import { useOnboardingGate } from '../src/hooks/useOnboardingGate';

export default function Index() {
  const params = useLocalSearchParams<SearchLinkQuery>();
  const forwarded = forwardSearchParams(params);
  const signedIn = useAuthStore((s) => !!s.user);
  const gate = useOnboardingGate(signedIn, !!forwarded);
  // First normal open on a device: onboarding (docs/plan-onboarding.md). A shared search
  // link, a signed-in user or a device with earlier app data goes straight to Find Parking.
  if (gate === 'checking') return <View style={{ flex: 1, backgroundColor: '#ffffff' }} />;
  if (gate === 'show') return <Redirect href="/onboarding" />;
  if (!forwarded) return <Redirect href="/search" />;
  return <Redirect href={{ pathname: '/search', params: forwarded }} />;
}
