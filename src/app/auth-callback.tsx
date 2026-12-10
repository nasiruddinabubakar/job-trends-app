import { Redirect } from 'expo-router';

import { Loading } from '@/components/ui';
import { useAuth } from '@/lib/auth';

// Target of the native magic-link deep link. AuthProvider reads the tokens from the URL;
// this screen just waits for the session and moves on.
export default function AuthCallback() {
  const { session, demo } = useAuth();
  if (session || demo) return <Redirect href="/" />;
  return <Loading />;
}
