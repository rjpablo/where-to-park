import React from 'react';
import { useNavigation } from 'expo-router';
import type { NavigationAction } from '@react-navigation/native';
import { leaveWhenDirty } from '../lib/listingLeave';

/**
 * Asks before the screen is removed. Call allow() when a save is leaving on purpose.
 * Pass whenDirty to ask only after a change. Omit it to ask every time.
 */
export function useConfirmLeave(whenDirty?: () => boolean) {
  const navigation = useNavigation();
  const allowRef = React.useRef(false);
  const whenDirtyRef = React.useRef(whenDirty);
  whenDirtyRef.current = whenDirty;
  const pending = React.useRef<NavigationAction | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      const dirty = whenDirtyRef.current ? whenDirtyRef.current() : true;
      if (leaveWhenDirty(dirty, allowRef.current) === 'leave') return;
      event.preventDefault();
      pending.current = event.data.action;
      setVisible(true);
    });
    return unsubscribe;
  }, [navigation]);

  const allow = React.useCallback(() => {
    allowRef.current = true;
  }, []);

  const stay = React.useCallback(() => {
    pending.current = null;
    setVisible(false);
  }, []);

  const leave = React.useCallback(() => {
    const action = pending.current;
    allowRef.current = true;
    setVisible(false);
    if (action) navigation.dispatch(action);
  }, [navigation]);

  return { visible, stay, leave, allow };
}
