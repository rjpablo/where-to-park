import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Avatar } from '../../../src/components/Avatar';
import { UserActivitiesTab } from '../../../src/components/UserActivitiesTab';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { parseAdminUserProfile, type AdminUserProfile } from '../../../src/lib/adminActivity';
import { firstParam } from '../../../src/lib/params';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { useAuthStore } from '../../../src/stores/authStore';

type TabKey = 'profile' | 'activities';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'profile', label: 'Profile' },
  { key: 'activities', label: 'Activities' },
];

function parseTab(raw: string | undefined): TabKey {
  return raw === 'activities' ? 'activities' : 'profile';
}

export default function AdminUserProfileScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{ userId?: string | string[]; tab?: string | string[] }>();
  const userId = firstParam(params.userId);
  const [tab, setTab] = React.useState<TabKey>(() => parseTab(firstParam(params.tab)));
  const [profile, setProfile] = React.useState<AdminUserProfile | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user?.is_admin || !userId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_user_profile', {
        p_user_id: userId,
      });
      if (cancelled) return;
      if (rpcError || data?.error) {
        setError(
          data?.error === 'not_found'
            ? 'That user was not found.'
            : rpcError?.message || String(data?.error)
        );
        setProfile(null);
      } else {
        setProfile(parseAdminUserProfile(data));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.is_admin, userId]);

  if (user && !user.is_admin) {
    return (
      <View style={styles.denied} testID="user-profile-denied">
        <Text style={styles.deniedText}>Admins only.</Text>
      </View>
    );
  }

  const name = profile?.displayName || 'Signed-in user';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, bottomInset]}
      testID="admin-user-ready"
    >
      {loading ? <Text style={styles.muted}>Loading…</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {profile ? (
        <>
          <View style={styles.header}>
            <Avatar url={profile.avatarUrl} size={64} name={name} testID="admin-user-avatar" />
            <View style={styles.headerText}>
              <Text style={styles.title}>{name}</Text>
              <Text style={styles.meta}>Account type: {profile.accountType}</Text>
              {profile.isAdmin ? <Text style={styles.meta}>Admin</Text> : null}
            </View>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist" testID="admin-user-tabs">
            {TABS.map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tab, tab === t.key && styles.tabActive]}
                onPress={() => setTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t.key }}
                testID={`admin-user-tab-${t.key}`}
              >
                <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {tab === 'profile' ? (
            <View testID="admin-user-panel-profile">
              <Text style={styles.meta}>Display name: {name}</Text>
            </View>
          ) : (
            <UserActivitiesTab userId={profile.id} />
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
  denied: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.lg },
  deniedText: { ...theme.typography.body, color: theme.colors.text.secondary },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  headerText: { flex: 1, gap: 2 },
  title: { ...theme.typography.h2, color: theme.colors.text.primary },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, fontWeight: '600' },
  tabTextActive: { color: theme.colors.primary },
  muted: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, paddingVertical: 8 },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger, paddingVertical: 8 },
});
