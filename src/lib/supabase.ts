import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { Platform } from 'react-native';

// Fill these in via .env (see .env.example). Only the public anon/publishable key belongs
// in the app: row-level security does the protecting. Never ship the service-role key.
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const isPlaceholder = (v: string) => !v || v.includes('YOUR_');

/** True until real credentials are configured; the app then reads the bundled seed data. */
export const isDemoMode = isPlaceholder(SUPABASE_URL) || isPlaceholder(SUPABASE_ANON_KEY);

// ---------------------------------------------------------------------------
// "Remember me"
//
// On: the session is saved to device storage and survives closing the app.
// Off: it lives in memory only (sessionStorage on web), so closing the app or the
// browser tab signs you out. The choice itself is remembered; the default is on.

const REMEMBER_KEY = 'jt.rememberMe';
let remember = true;
const memory = new Map<string, string>();

const ready: Promise<void> = AsyncStorage.getItem(REMEMBER_KEY)
  .then((v) => {
    remember = v !== '0';
  })
  .catch(() => undefined);

const webSession = (): Storage | null =>
  Platform.OS === 'web' && typeof window !== 'undefined' ? window.sessionStorage : null;

const sessionStore: SupportedStorage = {
  async getItem(key) {
    await ready;
    if (remember) return AsyncStorage.getItem(key);
    return webSession()?.getItem(key) ?? memory.get(key) ?? null;
  },
  async setItem(key, value) {
    await ready;
    if (remember) {
      await AsyncStorage.setItem(key, value);
    } else {
      const s = webSession();
      if (s) s.setItem(key, value);
      else memory.set(key, value);
      await AsyncStorage.removeItem(key); // don't leave an older remembered session behind
    }
  },
  async removeItem(key) {
    memory.delete(key);
    webSession()?.removeItem(key);
    await AsyncStorage.removeItem(key);
  },
};

export async function getRememberMe(): Promise<boolean> {
  await ready;
  return remember;
}

/** Call before signing in so the new session goes to the right place. */
export async function setRememberMe(value: boolean): Promise<void> {
  await ready;
  remember = value;
  await AsyncStorage.setItem(REMEMBER_KEY, value ? '1' : '0');
}

export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: sessionStore,
        autoRefreshToken: true,
        persistSession: true,
        // On web the email links land back on the page with the session in the URL.
        detectSessionInUrl: Platform.OS === 'web',
      },
    });

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}
