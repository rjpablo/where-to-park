import { Linking } from 'react-native';
import {
  canOpenAffiliateLink,
  decideAffiliateTap,
  parseAffiliateLinkConfig,
  type AffiliateLinkConfig,
  type AffiliateTapKind,
} from './affiliateLink';
import {
  loadAffiliateLinkLocalState,
  readAffiliateLinkLocalState,
  writeAffiliateLinkLocalState,
} from './affiliateLinkStorage';
import { supabase } from './supabase';
import { useAuthStore } from '../stores/authStore';

let config: AffiliateLinkConfig = { url: null, cooldownMinutes: 5 };

export function readAffiliateLinkConfig(): AffiliateLinkConfig {
  return config;
}

export async function loadAffiliateLinkConfig(): Promise<AffiliateLinkConfig> {
  const { data, error } = await supabase.rpc('get_affiliate_link_config');
  if (!error) config = parseAffiliateLinkConfig(data);
  return config;
}

export async function prepareAffiliateLink(): Promise<void> {
  await Promise.all([loadAffiliateLinkLocalState(), loadAffiliateLinkConfig()]);
}

/**
 * Decide and open from the tap itself. The affiliate URL is opened with no await
 * before Linking.openURL. Persistence and the open count run after that.
 */
export function handleAffiliateTap(kind: AffiliateTapKind): { skipMaps: boolean } {
  const user = useAuthStore.getState().user;
  const local = readAffiliateLinkLocalState();
  const decision = decideAffiliateTap({
    kind,
    eligible: canOpenAffiliateLink(user),
    url: config.url,
    armed: local.armed,
    lastOpenedAt: local.lastOpenedAt,
    now: Date.now(),
    cooldownMinutes: config.cooldownMinutes,
  });
  if (decision.openAffiliate && config.url) {
    void Linking.openURL(config.url);
    writeAffiliateLinkLocalState({ armed: true, lastOpenedAt: Date.now() });
    // supabase-js sends the request only when the builder is awaited or given then().
    void supabase.rpc('record_affiliate_link_open').then(() => undefined);
  } else if (decision.arm) {
    writeAffiliateLinkLocalState({ armed: true, lastOpenedAt: local.lastOpenedAt });
  }
  return { skipMaps: decision.skipMaps };
}
