import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, Platform, RefreshControl, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { JobCard } from '@/components/job-card';
import { JobsTable } from '@/components/jobs-table';
import { Chip, ChipRow, Empty, Segmented, T } from '@/components/ui';
import type { LatestJob, Track } from '@/lib/types';
import { radius, space, useColors } from '@/theme';

type PayType = 'all' | 'hourly' | 'fixed';
type Competition = 'all' | 'low' | 'mid' | 'high';

const COMPETITION: { value: Competition; label: string; match: (tier: string | null) => boolean }[] = [
  { value: 'all', label: 'Any proposals', match: () => true },
  { value: 'low', label: 'Under 20', match: (t) => !!t && t !== '20 to 50' && t !== '50+' },
  { value: 'mid', label: '20 to 50', match: (t) => t === '20 to 50' },
  { value: 'high', label: '50+', match: (t) => t === '50+' },
];

const WIDE = 900;

/**
 * Filterable list of jobs: position chips (built from the data, so new positions written
 * by the fetch task appear on their own), pay type, competition, shortlisted, search.
 * Cards on phones, a sortable table on wide screens.
 */
export function JobBrowser({ jobs, top, refreshing, onRefresh, emptyTitle = 'No jobs match these filters' }: {
  jobs: LatestJob[];
  top?: ReactNode; // rendered above the filters
  refreshing?: boolean;
  onRefresh?: () => void;
  emptyTitle?: string;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();

  // Start on the data feed, unless this list only has CTO leads (e.g. a CTO run).
  const [track, setTrack] = useState<Track>(() => (jobs.some((j) => (j.track ?? 'data') === 'data') ? 'data' : 'cto'));
  const [position, setPosition] = useState<string | null>(null);
  const [payType, setPayType] = useState<PayType>('all');
  const [competition, setCompetition] = useState<Competition>('all');
  const [shortlisted, setShortlisted] = useState(false);
  const [showOffTopic, setShowOffTopic] = useState(false);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'auto' | 'cards' | 'table'>('auto');

  // Positions present in the data, most common first, with counts for the chips.
  const trackCounts = useMemo(() => {
    const n = { data: 0, cto: 0 };
    for (const j of jobs) if (j.ds_relevant) n[j.track ?? 'data']++;
    return n;
  }, [jobs]);
  const inTrack = useMemo(() => jobs.filter((j) => (j.track ?? 'data') === track), [jobs, track]);

  const positions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of inTrack) if (showOffTopic || j.ds_relevant) counts.set(j.position, (counts.get(j.position) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p, n]) => ({ p, n }));
  }, [inTrack, showOffTopic]);
  const offTopicCount = inTrack.filter((j) => !j.ds_relevant).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const comp = COMPETITION.find((x) => x.value === competition)!;
    return inTrack.filter(
      (j) =>
        (showOffTopic || j.ds_relevant) &&
        (!position || j.position === position) &&
        (payType === 'all' || j.job_type === payType) &&
        comp.match(j.proposals_tier) &&
        (!shortlisted || j.status === 'shortlisted') &&
        (!q || j.title.toLowerCase().includes(q) || j.tech.some((t) => t.toLowerCase().includes(q))),
    );
  }, [inTrack, position, payType, competition, shortlisted, showOffTopic, search]);

  const canTable = width >= 700;
  const asTable = canTable && (view === 'table' || (view === 'auto' && width >= WIDE));

  const header = (
    <View style={{ gap: space.sm, paddingBottom: space.md }}>
      {top}
      {trackCounts.cto > 0 && (
        <View style={[styles.toolbar, { paddingTop: space.md }]}>
          <Segmented
            options={[
              { value: 'data', label: `Data jobs · ${trackCounts.data}` },
              { value: 'cto', label: `CTO leads · ${trackCounts.cto}` },
            ]}
            value={track}
            onChange={(t) => {
              setTrack(t);
              setPosition(null);
            }}
          />
        </View>
      )}
      <View style={[styles.toolbar, { paddingTop: space.md }]}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search title or tech"
          placeholderTextColor={c.muted}
          style={[styles.search, { color: c.text, backgroundColor: c.surface, borderColor: c.border }]}
          clearButtonMode="while-editing"
        />
        {canTable && (
          <Segmented
            options={[{ value: 'cards', label: 'Cards' }, { value: 'table', label: 'Table' }]}
            value={asTable ? 'table' : 'cards'}
            onChange={(v) => setView(v)}
          />
        )}
      </View>
      <ChipRow>
        <Chip label="All positions" selected={!position} onPress={() => setPosition(null)} />
        {positions.map(({ p, n }) => (
          <Chip key={p} label={`${p} · ${n}`} selected={position === p} onPress={() => setPosition(position === p ? null : p)} />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip label="Shortlisted" selected={shortlisted} onPress={() => setShortlisted(!shortlisted)} />
        <Chip label="Hourly" selected={payType === 'hourly'} onPress={() => setPayType(payType === 'hourly' ? 'all' : 'hourly')} />
        <Chip label="Fixed" selected={payType === 'fixed'} onPress={() => setPayType(payType === 'fixed' ? 'all' : 'fixed')} />
        {COMPETITION.map((x) => (
          <Chip key={x.value} label={x.label} selected={competition === x.value} onPress={() => setCompetition(x.value)} />
        ))}
        {offTopicCount > 0 && (
          <Chip label={`Off-topic (${offTopicCount})`} selected={showOffTopic} onPress={() => setShowOffTopic(!showOffTopic)} />
        )}
      </ChipRow>
      <T tone="muted" size={12} style={{ paddingHorizontal: space.lg }}>
        {filtered.length} of {inTrack.length} jobs · newest first
      </T>
    </View>
  );

  const refreshControl =
    Platform.OS === 'web' || !onRefresh ? undefined : <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} />;

  if (asTable) {
    return (
      <FlatList
        style={{ backgroundColor: c.bg }}
        data={[0]}
        keyExtractor={() => 'table'}
        ListHeaderComponent={header}
        renderItem={() => (filtered.length ? <JobsTable jobs={filtered} /> : <Empty title={emptyTitle} />)}
      />
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      data={filtered}
      keyExtractor={(j) => j.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: space.lg }}>
          <JobCard job={item} />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Empty title={emptyTitle} hint="Try clearing a filter." />}
      refreshControl={refreshControl}
    />
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  search: { flex: 1, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 8, fontSize: 14 },
  list: { paddingBottom: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
});
