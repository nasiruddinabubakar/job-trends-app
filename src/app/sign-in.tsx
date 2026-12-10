import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { Card, Segmented, T } from '@/components/ui';
import {
  sendMagicLink,
  sendPasswordReset,
  signInWithPassword,
  signUp,
  useAuth,
  verifyEmailCode,
  verifyResetCode,
} from '@/lib/auth';
import { getRememberMe } from '@/lib/supabase';
import { radius, space, useColors } from '@/theme';

type Mode = 'signin' | 'signup' | 'link' | 'forgot';
/** After an email has gone out we wait for the link to be tapped, or its code to be typed. */
type Pending = { kind: 'signup' | 'link' | 'reset'; email: string } | null;

const MIN_PASSWORD = 8;

export default function SignInScreen() {
  const c = useColors();
  const { setRecovery } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [pending, setPending] = useState<Pending>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRememberMe().then(setRemember);
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /^\S+@\S+\.\S+$/.test(cleanEmail);
  const input = [styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.bg }];

  const submit = () => {
    if (mode === 'signin') return run(() => signInWithPassword(cleanEmail, password, remember));
    if (mode === 'signup')
      return run(async () => {
        if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters for the password.`);
        if (password !== confirm) throw new Error('The two passwords don’t match.');
        const needsConfirm = await signUp(cleanEmail, password, remember);
        if (needsConfirm) setPending({ kind: 'signup', email: cleanEmail });
      });
    if (mode === 'link')
      return run(async () => {
        await sendMagicLink(cleanEmail, remember);
        setPending({ kind: 'link', email: cleanEmail });
      });
    return run(async () => {
      await sendPasswordReset(cleanEmail);
      setPending({ kind: 'reset', email: cleanEmail });
    });
  };

  const verify = () =>
    run(async () => {
      if (!pending) return;
      if (pending.kind === 'reset') {
        setRecovery(true); // switch to the new-password screen as soon as the session lands
        try {
          await verifyResetCode(pending.email, code.trim());
        } catch (e) {
          setRecovery(false);
          throw e;
        }
      } else {
        await verifyEmailCode(pending.email, code.trim(), pending.kind === 'signup' ? 'signup' : 'email');
      }
    });

  const canSubmit =
    emailOk &&
    !busy &&
    (mode === 'link' || mode === 'forgot' || password.length > 0) &&
    (mode !== 'signup' || confirm.length > 0);

  const submitLabel = { signin: 'Sign in', signup: 'Create account', link: 'Email me a sign-in link', forgot: 'Send reset email' }[mode];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <T size={22} weight="700">Job Trends</T>
          <T tone="secondary" style={{ marginTop: space.xs, marginBottom: space.lg }}>
            The freelance data &amp; CTO job market, every morning.
          </T>

          {pending ? (
            <>
              <T weight="600">Check your email</T>
              <T tone="secondary" size={13} style={{ marginTop: space.xs, marginBottom: space.md }}>
                {pending.kind === 'signup' && `We sent a confirmation email to ${pending.email}. `}
                {pending.kind === 'link' && `We sent a sign-in email to ${pending.email}. `}
                {pending.kind === 'reset' && `We sent a password-reset email to ${pending.email}. `}
                {Platform.OS === 'web' ? 'Open its link in this browser' : 'Tap its link on this phone'}, or type the 6-digit code from it.
              </T>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="6-digit code"
                placeholderTextColor={c.muted}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={10}
                style={input}
              />
              <Button label="Verify code" disabled={code.trim().length < 6 || busy} busy={busy} onPress={verify} />
              <Pressable
                onPress={() => {
                  setPending(null);
                  setCode('');
                  setError(null);
                }}
                style={{ marginTop: space.md }}>
                <T tone="accent" size={13}>Back</T>
              </Pressable>
            </>
          ) : (
            <>
              {(mode === 'signin' || mode === 'signup') && (
                <View style={{ marginBottom: space.md }}>
                  <Segmented
                    options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]}
                    value={mode}
                    onChange={(m) => {
                      setMode(m);
                      setError(null);
                    }}
                  />
                </View>
              )}
              {(mode === 'link' || mode === 'forgot') && (
                <T weight="600" style={{ marginBottom: space.sm }}>
                  {mode === 'link' ? 'Sign in with an email link' : 'Reset your password'}
                </T>
              )}

              <Label text="Email" />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                style={input}
              />

              {(mode === 'signin' || mode === 'signup') && (
                <>
                  <Label text="Password" />
                  <View>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder={mode === 'signup' ? `At least ${MIN_PASSWORD} characters` : 'Your password'}
                      placeholderTextColor={c.muted}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      textContentType={mode === 'signup' ? 'newPassword' : 'password'}
                      onSubmitEditing={mode === 'signin' && canSubmit ? submit : undefined}
                      style={[input, { paddingRight: 64 }]}
                    />
                    <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.reveal} hitSlop={8}>
                      <T tone="accent" size={13}>{showPassword ? 'Hide' : 'Show'}</T>
                    </Pressable>
                  </View>
                </>
              )}

              {mode === 'signup' && (
                <>
                  <Label text="Confirm password" />
                  <TextInput
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="Type it again"
                    placeholderTextColor={c.muted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    textContentType="newPassword"
                    style={input}
                  />
                </>
              )}

              {mode !== 'forgot' && (
                <View style={styles.rememberRow}>
                  <View style={{ flex: 1 }}>
                    <T>Remember me</T>
                    <T tone="muted" size={12}>
                      {remember ? 'Stay signed in on this device.' : 'Sign out when the app is closed.'}
                    </T>
                  </View>
                  <Switch value={remember} onValueChange={setRemember} trackColor={{ true: c.accent, false: c.border }} thumbColor="#ffffff" />
                </View>
              )}

              <Button label={submitLabel} disabled={!canSubmit} busy={busy} onPress={submit} />

              <View style={styles.links}>
                {mode === 'signin' && (
                  <>
                    <TextLink label="Forgot password?" onPress={() => setMode('forgot')} />
                    <TextLink label="Email me a link instead" onPress={() => setMode('link')} />
                  </>
                )}
                {(mode === 'link' || mode === 'forgot') && <TextLink label="Back to sign in" onPress={() => setMode('signin')} />}
              </View>
            </>
          )}

          {error && <T tone="down" size={13} style={{ marginTop: space.md }}>{error}</T>}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Turns Supabase auth errors into plain sentences. */
function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first: open the link we sent you, then sign in.';
  if (/signups? not allowed|user not found/i.test(msg)) return 'No account with this email yet. Create one first.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Wait a minute and try again.';
  if (/token has expired|invalid.*otp|otp.*invalid/i.test(msg)) return 'That code is wrong or has expired. Request a new email.';
  if (/password should be at least/i.test(msg)) return `Use at least ${MIN_PASSWORD} characters for the password.`;
  return msg;
}

function Label({ text }: { text: string }) {
  return <T tone="secondary" size={12} weight="600" style={{ marginTop: space.md, marginBottom: space.xs }}>{text}</T>;
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      <T tone="accent" size={13}>{label}</T>
    </Pressable>
  );
}

function Button({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[styles.button, { backgroundColor: c.accent, opacity: disabled ? 0.5 : 1 }]}>
      {busy ? <ActivityIndicator color={c.accentText} /> : <T weight="600" style={{ color: c.accentText }}>{label}</T>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: space.lg },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 15 },
  reveal: { position: 'absolute', right: space.md, top: 0, bottom: 0, justifyContent: 'center' },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  button: { marginTop: space.lg, borderRadius: radius.md, paddingVertical: space.md, alignItems: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.md, marginTop: space.md },
});
