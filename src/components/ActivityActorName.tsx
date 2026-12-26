import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import {
  activityActorProfilePath,
  actorDisplay,
  type ActivityFeedItem,
} from '../lib/adminActivity';
import { theme } from '../lib/theme';

/** Signed-in and guest names open that actor's profile when the viewer is an admin. */
export function ActivityActorName({
  item,
  linkUsers,
}: {
  item: Pick<ActivityFeedItem, 'userId' | 'userName' | 'deviceId'>;
  linkUsers: boolean;
}) {
  const router = useRouter();
  const label = actorDisplay(item);
  const href = linkUsers ? activityActorProfilePath(item.userId, item.deviceId) : null;
  if (!href) {
    return <Text style={styles.plain}>{label}</Text>;
  }
  return (
    <TouchableOpacity
      onPress={() => router.push(href as never)}
      accessibilityRole="link"
      accessibilityLabel={`Open ${label}'s profile`}
      testID={`activity-actor-${item.userId || item.deviceId}`}
    >
      <Text style={styles.link}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  plain: { ...theme.typography.caption, color: theme.colors.text.secondary },
  link: { ...theme.typography.caption, color: theme.colors.primary, fontWeight: '600' },
});
