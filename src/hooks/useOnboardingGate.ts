import { useEffect, useState } from 'react';
import { onboardingDecision } from '../lib/onboarding';
import { markOnboardingSeen, readOnboardingState } from '../lib/onboardingStorage';

export type OnboardingGate = 'checking' | 'show' | 'skip';

/**
 * Decides once, on the start route, whether this open shows onboarding. Called after the
 * saved session is restored (the layout renders routes only then), so `signedIn` is final.
 */
export function useOnboardingGate(signedIn: boolean, hasLinkParams: boolean): OnboardingGate {
  const [gate, setGate] = useState<OnboardingGate>('checking');
  useEffect(() => {
    let live = true;
    readOnboardingState().then((state) => {
      if (!live) return;
      const decision = onboardingDecision({ ...state, signedIn, hasLinkParams });
      if (decision.markSeen) void markOnboardingSeen();
      setGate(decision.show ? 'show' : 'skip');
    });
    return () => {
      live = false;
    };
    // Decided once per mount of the start route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return gate;
}
