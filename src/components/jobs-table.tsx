import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { formatDate, formatPay, label } from '@/lib/format';
import { PROPOSAL_TIERS, type LatestJob } from '@/lib/types';
import { space, useColors } from '@/theme';

import { StatusBadge } from './job-card';
import { T } from './ui';

type Col = {
  key: string;
  title: string;
  width: number;
  render: (j: LatestJob) => string;
  sortValue?: (j: LatestJob) => number | string | null;
  align?: 'right';
};

const payValue = (j: LatestJob) => (j.job_type === 'hourly' ? j.rate_max ?? j.rate_min : j.fixed_budget);

const COLUMNS: Col[] = [
  { key: 'posted', title: 'Posted', width: 76, render: (j) => formatDate(j.posted_on), sortValue: (j) => j.posted_on },
  { key: 'title', title: 'Title', width: 320, render: (j) => j.title, sortValue: (j) => j.title.toLowerCase() },
  { key: 'position', title: 'Position', width: 170, render: (j) => j.position, sortValue: (j) => j.position },
  { key: 'pay', title: 'Pay', width: 120, render: (j) => formatPay(j), sortValue: payValue, align: 'right' },
  { key: 'level', title: 'Level', width: 100, render: (j) => label(j.experience_level), sortValue: (j) => j.experience_level },
  { key: 'proposals', title: 'Proposals', width: 90, render: (j) => j.proposals_tier ?? '—', sortValue: (j) => (j.proposals_tier ? PROPOSAL_TIERS.indexOf(j.proposals_tier as never) : null) },
  { key: 'spend', title: 'Client spend', width: 100, render: (j) => (j.client_spend == null ? '—' : `$${Math.round(j.client_spend).toLocaleString()}`), sortValue: (j) => j.client_spend, align: 'right' },
  { key: 'rating', title: 'Rating', width: 64, render: (j) => (j.client_rating == null ? '—' : j.client_rating.toFixed(1)), sortValue: (j) => j.client_rating, align: 'right' },
  { key: 'rank', title: 'Rank', width: 56, render: (j) => (j.top_rank == null ? '' : String(j.top_rank)), sortValue: (j) => j.top_rank, align: 'right' },
  { key: 'tech', title: 'Tech', width: 260, render: (j) => j.tech.slice(0, 5).join(', ') },
  { key: 'status', title: 'Status', width: 96, render: () => '' },
];

/** Dense, sortable table of every job. Used on wide screens (web/tablet). */
export function JobsTable({ jobs }: { jobs: LatestJob[] }) {
  const c = useColors();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'posted', dir: -1 });

  const sorted = useMemo(() => {
    const col = COLUMNS.find((x) => x.key === sort.key);
    if (!col?.sortValue) return jobs;
    const get = col.sortValue;
    return [...jobs].sort((a, b) => {
      const va = get(a), vb = get(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1; // blanks always last
      if (vb == null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [jobs, sort]);

  const toggle = (key: string) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'title' || key === 'position' ? 1 : -1 }));

  return (
    <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flex: 1 }}>
        <View style={[styles.row, styles.headRow, { borderColor: c.grid, backgroundColor: c.surfaceAlt }]}>
          {COLUMNS.map((col) => (
            <Pressable
              key={col.key}
              disabled={!col.sortValue}
              onPress={() => toggle(col.key)}
              style={[styles.cell, { width: col.width, flexGrow: col.key === 'title' ? 1 : 0 }]}>
              <T size={12} weight="600" tone={sort.key === col.key ? 'primary' : 'secondary'} style={col.align === 'right' && styles.right}>
                {col.title}
                {sort.key === col.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
              </T>
            </Pressable>
          ))}
        </View>
        {sorted.map((j) => (
          <Pressable
            key={j.id}
            onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.row,
              { borderColor: c.grid, backgroundColor: hovered || pressed ? c.surfaceAlt : c.surface, opacity: j.ds_relevant ? 1 : 0.6 },
            ]}>
            {COLUMNS.map((col) => (
              <View key={col.key} style={[styles.cell, { width: col.width, flexGrow: col.key === 'title' ? 1 : 0 }]}>
                {col.key === 'status' ? (
                  j.status === 'new' ? <T tone="muted" size={13}>New</T> : <StatusBadge status={j.status} />
                ) : (
                  <T
                    size={13}
                    numberOfLines={col.key === 'title' ? 2 : 1}
                    weight={col.key === 'title' ? '500' : undefined}
                    tone={col.key === 'title' || col.key === 'pay' ? 'primary' : 'secondary'}
                    style={[col.align === 'right' && styles.right, { fontVariant: ['tabular-nums'] }]}>
                    {col.render(j)}
                  </T>
                )}
              </View>
            ))}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'center', minHeight: 44 },
  headRow: { minHeight: 36 },
  cell: { paddingHorizontal: space.sm, paddingVertical: 6, justifyContent: 'center' },
  right: { textAlign: 'right' },
});
