import { Link } from 'expo-router';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { DemoBanner, Empty, ErrorView, Loading, T } from '@/components/ui';
import { formatRunTime, label } from '@/lib/format';
import { useRuns } from '@/lib/queries';
import type { FetchRun } from '@/lib/types';
import { radius, space, useColors } from '@/theme';

export default function RunsScreen() {
  const c = useColors();
  const { data, isLoading, error, refetch, isRefetching } = useRuns();

  if (isLoading) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={refetch} />;

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      data={data ?? []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={
        <View style={{ paddingBottom: space.md }}>
          <DemoBanner />
          <T tone="secondary" size={13} style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
            Each scheduled fetch, newest first. Open one to see the jobs it found.
          </T>
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: space.lg }}>
          <RunCard run={item} />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Empty title="No runs yet" hint="Runs appear here after the scheduled fetch writes to Supabase." />}
      refreshControl={Platform.OS === 'web' ? undefined : <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    />
  );
}

function RunCard({ run }: { run: FetchRun }) {
  const c = useColors();
  const problem = run.status === 'failed' || run.status === 'partial';
  return (
    <Link href={{ pathname: '/run/[id]', params: { id: run.id } }} asChild>
      <Pressable style={StyleSheet.flatten([styles.card, { backgroundColor: c.surface, borderColor: c.border }])}>
        <View style={styles.row}>
          <T size={16} weight="600" style={{ flex: 1 }}>{formatRunTime(run.started_at)}</T>
          {run.status !== 'ok' && (
            <View style={[styles.badge, { backgroundColor: problem ? c.warningSoft : c.surfaceAlt }]}>
              <T size={11} weight="600" style={{ color: problem ? c.warning : c.textSecondary }}>{label(run.status)}</T>
            </View>
          )}
        </View>
        <T tone="muted" size={12}>{label(run.source)}</T>
        <View style={[styles.row, { marginTop: space.sm, gap: space.lg }]}>
          <Stat value={run.jobs_new} label="new" strong />
          <Stat value={run.jobs_seen} label="seen" />
          <Stat value={run.jobs_ranked} label="ranked" />
        </View>
        {run.notes && <T tone="secondary" size={13} style={{ marginTop: space.sm }} numberOfLines={2}>{run.notes}</T>}
      </Pressable>
    </Link>
  );
}

function Stat({ value, label: text, strong }: { value: number; label: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
      <T size={strong ? 18 : 15} weight={strong ? '700' : '600'} tone={strong ? 'accent' : 'primary'}>{value}</T>
      <T tone="secondary" size={13}>{text}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm },
});
