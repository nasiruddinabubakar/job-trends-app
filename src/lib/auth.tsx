import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { registerForPush, unregisterPush } from './push';
import { isDemoMode, setRememberMe, supabase } from './supabase';

type AuthState = {
  session: Session | null;
  loading: boolean;
  demo: boolean;
  /** True after opening a password-reset link, until the new password is saved. */
  recovery: boolean;
};

const AuthContext = createContext<AuthState & { setRecovery: (on: boolean) => void }>({
  session: null,
  loading: true,
  demo: isDemoMode,
  recovery: false,
  setRecovery: () => {},
});

/** Where email links (confirm sign-up, magic link, reset password) send people back to. */
function redirectUrl(path: 'auth-callback' | 'reset-password') {
  return Platform.OS === 'web' ? `${window.location.origin}/${path === 'auth-callback' ? '' : path}` : Linking.createURL(path);
}

/**
 * Native email links arrive as jobtrends://auth-callback#access_token=…&refresh_token=…&type=…
 * Returns the link type ('signup', 'magiclink', 'recovery', ...) once the session is set.
 */
async function handleAuthUrl(url: string | null): Promise<string | null> {
  if (!url || !supabase) return null;
  const params = new URLSearchParams(url.split('#')[1] ?? url.split('?')[1] ?? '');
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  const code = params.get('code');
  if (access_token && refresh_token) await supabase.auth.setSession({ access_token, refresh_token });
  else if (code) await supabase.auth.exchangeCodeForSession(code);
  else return null;
  return params.get('type') ?? (url.includes('reset-password') ? 'recovery' : null);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: !isDemoMode, demo: isDemoMode, recovery: false });

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setState((s) => ({ ...s, session: data.session, loading: false })));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) =>
      setState((s) => ({
        ...s,
        session,
        loading: false,
        recovery: event === 'PASSWORD_RECOVERY' ? true : event === 'SIGNED_OUT' ? false : s.recovery,
      })),
    );
    let linkSub: { remove: () => void } | undefined;
    if (Platform.OS !== 'web') {
      const onUrl = async (url: string | null) => {
        try {
          if ((await handleAuthUrl(url)) === 'recovery') setState((s) => ({ ...s, recovery: true }));
        } catch {
          // An expired or already-used link: the sign-in screen stays up.
        }
      };
      Linking.getInitialURL().then(onUrl);
      linkSub = Linking.addEventListener('url', ({ url }) => onUrl(url));
    }
    return () => {
      sub.subscription.unsubscribe();
      linkSub?.remove();
    };
  }, []);

  // Once signed in on a phone, link this device for push. Failing is fine: Settings retries.
  const userId = state.session?.user.id;
  useEffect(() => {
    if (userId) registerForPush().catch(() => undefined);
  }, [userId]);

  const setRecovery = (on: boolean) => setState((s) => ({ ...s, recovery: on }));
  return <AuthContext.Provider value={{ ...state, setRecovery }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

function client() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export async function signInWithPassword(email: string, password: string, remember: boolean) {
  await setRememberMe(remember);
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Returns true when the account still needs its email confirmed. */
export async function signUp(email: string, password: string, remember: boolean): Promise<boolean> {
  await setRememberMe(remember);
  const { data, error } = await client().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirectUrl('auth-callback') },
  });
  if (error) throw error;
  // Supabase hides whether an address is already registered: it returns a user with
  // no identities instead of an error.
  if (data.user && data.user.identities?.length === 0) {
    throw new Error('An account with this email already exists. Sign in, or reset your password.');
  }
  return !data.session;
}

export async function sendMagicLink(email: string, remember: boolean) {
  await setRememberMe(remember);
  const { error } = await client().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectUrl('auth-callback'), shouldCreateUser: false },
  });
  if (error) throw error;
}

/** Type the 6-digit code from a sign-in or sign-up email instead of tapping its link. */
export async function verifyEmailCode(email: string, token: string, type: 'email' | 'signup' = 'email') {
  const { error } = await client().auth.verifyOtp({ email, token, type });
  if (error) throw error;
}

export async function sendPasswordReset(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: redirectUrl('reset-password') });
  if (error) throw error;
}

/** Reset with the 6-digit code from the reset email (works when the link won't open the app). */
export async function verifyResetCode(email: string, token: string) {
  const { error } = await client().auth.verifyOtp({ email, token, type: 'recovery' });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  await unregisterPush().catch(() => undefined);
  await supabase?.auth.signOut();
}
