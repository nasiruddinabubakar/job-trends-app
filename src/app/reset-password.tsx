import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Card, Loading, T } from '@/components/ui';
import { signOut, updatePassword, useAuth } from '@/lib/auth';
import { radius, space, useColors } from '@/theme';

const MIN_PASSWORD = 8;

/** Shown after opening a password-reset link (or typing its code): choose a new password. */
export default function ResetPasswordScreen() {
  const c = useColors();
  const { session, setRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <Loading />; // the reset link's session is still being set

  const save = async () => {
    setError(null);
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError('The two passwords don’t match.');
    setBusy(true);
    try {
      await updatePassword(password);
      setRecovery(false);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.bg }];

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <Card style={styles.card}>
        <T size={20} weight="700">Choose a new password</T>
        <T tone="secondary" size={13} style={{ marginTop: space.xs, marginBottom: space.md }}>
          For {session.user.email}
        </T>
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder={`New password (${MIN_PASSWORD}+ characters)`}
          placeholderTextColor={c.muted}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          style={input}
        />
        <TextInput
          value={confirm}
          onChangeText={setConfirm}
          placeholder="Type it again"
          placeholderTextColor={c.muted}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          style={[input, { marginTop: space.sm }]}
        />
        <Pressable
          onPress={save}
          disabled={busy || !password || !confirm}
          style={[styles.button, { backgroundColor: c.accent, opacity: busy || !password || !confirm ? 0.5 : 1 }]}>
          {busy ? <ActivityIndicator color={c.accentText} /> : <T weight="600" style={{ color: c.accentText }}>Save password</T>}
        </Pressable>
        <Pressable
          onPress={async () => {
            setRecovery(false);
            await signOut();
          }}
          style={{ marginTop: space.md }}>
          <T tone="accent" size={13}>Cancel</T>
        </Pressable>
        {error && <T tone="down" size={13} style={{ marginTop: space.md }}>{error}</T>}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: space.lg },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 15 },
  button: { marginTop: space.lg, borderRadius: radius.md, paddingVertical: space.md, alignItems: 'center' },
});
