import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Card, Chip, DemoBanner, Segmented, T } from '@/components/ui';
import { signOut, useAuth } from '@/lib/auth';
import { fetchPushPrefs, pushSupported, registerForPush, savePushPrefs, type PushPrefs } from '@/lib/push';
import { radius, space, useColors } from '@/theme';

const SCORE_OPTIONS = [
  { value: 999, label: 'Top 10 only' },
  { value: 60, label: 'Score 60+' },
  { value: 40, label: 'Score 40+' },
];

export default function SettingsScreen() {
  const c = useColors();
  const { session, demo } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <DemoBanner />
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <T tone="muted" size={12} weight="600">ACCOUNT</T>
          <T style={{ marginTop: space.xs }}>{demo ? 'Demo mode (no Supabase connection)' : session?.user.email}</T>
          {!demo && (
            <Pressable onPress={signOut} style={[styles.button, { borderColor: c.border }]}>
              <T tone="down" weight="600">Sign out</T>
            </Pressable>
          )}
        </Card>
        {!demo && <NotificationsCard />}
      </ScrollView>
    </View>
  );
}

function NotificationsCard() {
  const c = useColors();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ['push', 'prefs'], queryFn: fetchPushPrefs, enabled: pushSupported });

  const setUp = useMutation({
    mutationFn: async () => {
      const token = await registerForPush();
      if (!token) throw new Error('Notifications are blocked. Allow them for Job Trends in your phone’s settings, then try again.');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['push', 'prefs'] }),
  });

  const save = useMutation({
    mutationFn: (p: Partial<PushPrefs>) => savePushPrefs(p),
    onMutate: (p) => {
      const prev = qc.getQueryData<PushPrefs | null>(['push', 'prefs']);
      if (prev) qc.setQueryData(['push', 'prefs'], { ...prev, ...p });
      return { prev };
    },
    onError: (_e, _p, ctx) => qc.setQueryData(['push', 'prefs'], ctx?.prev),
  });

  if (!pushSupported) {
    return (
      <Card style={{ marginTop: space.lg }}>
        <T tone="muted" size={12} weight="600">NOTIFICATIONS</T>
        <T tone="secondary" style={{ marginTop: space.xs }}>Push notifications work in the phone app, not on the web.</T>
      </Card>
    );
  }

  const p = prefs.data;
  const toggleTrack = (t: 'data' | 'cto') => {
    if (!p) return;
    const next = p.tracks.includes(t) ? p.tracks.filter((x) => x !== t) : [...p.tracks, t];
    if (next.length) save.mutate({ tracks: next });
  };
  const error = setUp.error ?? save.error ?? prefs.error;

  return (
    <Card style={{ marginTop: space.lg }}>
      <T tone="muted" size={12} weight="600">NOTIFICATIONS</T>
      {prefs.isLoading ? (
        <ActivityIndicator color={c.accent} style={{ marginTop: space.md }} />
      ) : !p ? (
        <>
          <T tone="secondary" style={{ marginTop: space.xs }}>Get a push when the morning run finds a strong new job.</T>
          <Pressable onPress={() => setUp.mutate()} disabled={setUp.isPending} style={[styles.button, { borderColor: c.accent }]}>
            {setUp.isPending ? <ActivityIndicator color={c.accent} /> : <T tone="accent" weight="600">Turn on notifications</T>}
          </Pressable>
        </>
      ) : (
        <>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <T>New job alerts</T>
              <T tone="muted" size={12}>One push per run, for jobs that match below.</T>
            </View>
            <Switch value={p.enabled} onValueChange={(v) => save.mutate({ enabled: v })} trackColor={{ true: c.accent, false: c.border }} thumbColor="#ffffff" />
          </View>

          <View style={{ opacity: p.enabled ? 1 : 0.4 }} pointerEvents={p.enabled ? 'auto' : 'none'}>
            <T tone="secondary" size={12} weight="600" style={styles.label}>FEEDS</T>
            <View style={styles.chips}>
              <Chip label="Data jobs" selected={p.tracks.includes('data')} onPress={() => toggleTrack('data')} />
              <Chip label="CTO leads" selected={p.tracks.includes('cto')} onPress={() => toggleTrack('cto')} />
            </View>
            <T tone="secondary" size={12} weight="600" style={styles.label}>WHICH JOBS</T>
            <Segmented options={SCORE_OPTIONS} value={p.min_score} onChange={(v) => save.mutate({ min_score: v })} />
          </View>
        </>
      )}
      {error && (
        <T tone="down" size={13} style={{ marginTop: space.md }}>
          {error instanceof Error ? error.message : String(error)}
        </T>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  button: { marginTop: space.lg, borderWidth: 1, borderRadius: radius.md, paddingVertical: space.md, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  label: { marginTop: space.lg, marginBottom: space.sm },
  chips: { flexDirection: 'row', gap: space.sm },
});
