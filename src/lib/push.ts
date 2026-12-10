import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { supabase } from './supabase';

// Push notifications for new jobs.
//
// The device's Expo push token is stored in `push_tokens` (one row per device, owned by
// the signed-in user). The notify-new-jobs Edge Function reads that table when the fetch
// task saves fresh top-ranked or high-scoring jobs. Needs a dev/preview/production build:
// push does not work in Expo Go or on web.

const TOKEN_KEY = 'jt.pushToken';

export const pushSupported = Platform.OS !== 'web';

export type PushPrefs = { enabled: boolean; tracks: ('data' | 'cto')[]; min_score: number };

// Show notifications while the app is open too.
if (pushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getStoredPushToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

/**
 * Asks for permission (once), gets this device's Expo push token and links it to the
 * signed-in user. Returns the token, or null when push isn't possible here.
 */
export async function registerForPush(): Promise<string | null> {
  if (!pushSupported || !supabase || !Device.isDevice) return null;

  if (Platform.OS === 'android') {
    // The channel must exist before Android 13+ shows the permission prompt.
    await Notifications.setNotificationChannelAsync('jobs', {
      name: 'New jobs',
      // eslint-disable-next-line import/namespace -- re-exported with `export *`; tsc resolves it
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw error;
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return token;
}

/** Removes this device's token for the current user (call before signing out). */
export async function unregisterPush(): Promise<void> {
  const token = await getStoredPushToken();
  if (!token || !supabase) return;
  await supabase.from('push_tokens').delete().eq('token', token);
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function fetchPushPrefs(): Promise<PushPrefs | null> {
  const token = await getStoredPushToken();
  if (!token || !supabase) return null;
  const { data, error } = await supabase
    .from('push_tokens')
    .select('enabled,tracks,min_score')
    .eq('token', token)
    .maybeSingle();
  if (error) throw error;
  return (data as PushPrefs | null) ?? null;
}

export async function savePushPrefs(prefs: Partial<PushPrefs>): Promise<void> {
  const token = await getStoredPushToken();
  if (!token || !supabase) throw new Error('Notifications are not set up on this device yet');
  const { error } = await supabase
    .from('push_tokens')
    .update({ ...prefs, updated_at: new Date().toISOString() })
    .eq('token', token);
  if (error) throw error;
}

function openFromNotification(response: Notifications.NotificationResponse | null) {
  const jobId = response?.notification.request.content.data?.jobId;
  if (typeof jobId === 'string' && jobId) router.push({ pathname: '/job/[id]', params: { id: jobId } });
}

/** Tapping a notification opens the job it is about. Mount once, inside the signed-in app. */
export function usePushRouting(enabled: boolean) {
  useEffect(() => {
    if (!pushSupported || !enabled) return;
    let cancelled = false;
    Notifications.getLastNotificationResponseAsync().then((r) => {
      if (!cancelled) openFromNotification(r);
    });
    const sub = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [enabled]);
}
