import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { TrendChart } from '@/components/trend-chart';
import { Card, DemoBanner, Empty, ErrorView, Loading, Segmented, T } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useTechWeekly } from '@/lib/queries';
import { buildTrends, type Mover, type TrendMetric } from '@/lib/trends';
import { space, useColors } from '@/theme';

const SMALL_WEEK = 10; // weeks with fewer jobs than this are flagged as thin samples

export default function TrendsScreen() {
  const c = useColors();
  const { data, isLoading, error, refetch, isRefetching } = useTechWeekly();
  const [range, setRange] = useState<4 | 8 | 12>(8);
  const [metric, setMetric] = useState<TrendMetric>('share');
  const [showData, setShowData] = useState(false);

  const trends = useMemo(() => buildTrends(data ?? [], { rangeWeeks: range, metric }), [data, range, metric]);

  if (isLoading) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={refetch} />;
  if (!trends.series.length) return <Empty title="No weekly data yet" hint="Trends appear once jobs are imported." />;

  const lastIdx = trends.lastWeek ? trends.weeks.indexOf(trends.lastWeek) : -1;
  const prevIdx = trends.prevWeek ? trends.weeks.indexOf(trends.prevWeek) : -1;
  const thin = [lastIdx, prevIdx].some((i) => i >= 0 && trends.weekTotals[i] < SMALL_WEEK);

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}>
      <DemoBanner />
      <View style={styles.body}>
        <View style={styles.controls}>
          <Segmented
            options={[{ value: 4, label: '4 wk' }, { value: 8, label: '8 wk' }, { value: 12, label: '12 wk' }]}
            value={range}
            onChange={setRange}
          />
          <Segmented
            options={[{ value: 'share', label: '% of jobs' }, { value: 'jobs', label: 'Job count' }]}
            value={metric}
            onChange={setMetric}
          />
        </View>

        <Card>
          <T size={16} weight="600">Top technologies</T>
          <T tone="secondary" size={13} style={{ marginBottom: space.md }}>
            {metric === 'share' ? 'Share of each week’s data-science jobs that ask for it' : 'Jobs per week that ask for it'}
          </T>
          <TrendChart weeks={trends.weeks} totals={trends.weekTotals} series={trends.series} metric={metric} />
          {metric === 'share' && trends.weekTotals.some((n) => n > 0 && n < SMALL_WEEK) && (
            <T tone="muted" size={12} style={{ marginTop: space.sm }}>
              Some weeks have fewer than {SMALL_WEEK} jobs, so their shares jump around. Hover a week or open the data for counts.
            </T>
          )}

          <Pressable onPress={() => setShowData(!showData)} style={{ marginTop: space.md }}>
            <T tone="accent" size={13} weight="600">{showData ? 'Hide data' : 'Show data'}</T>
          </Pressable>
          {showData && <DataTable weeks={trends.weeks} totals={trends.weekTotals} series={trends.series} metric={metric} />}
        </Card>

        <Card>
          <T size={16} weight="600">Week over week</T>
          {trends.lastWeek && trends.prevWeek ? (
            <T tone="secondary" size={13}>
              Week of {formatDate(trends.lastWeek)} ({trends.weekTotals[lastIdx]} jobs) vs {formatDate(trends.prevWeek)} (
              {trends.weekTotals[prevIdx]} jobs). Change in share of jobs, in percentage points.
            </T>
          ) : (
            <T tone="secondary" size={13}>Needs at least two weeks of data.</T>
          )}
          {thin && (
            <T size={12} style={{ color: c.warning, marginTop: space.xs }}>
              Small sample: under {SMALL_WEEK} jobs in one of these weeks, so treat moves as noise.
            </T>
          )}
          <View style={styles.movers}>
            <MoverList title="Rising" movers={trends.risers} />
            <MoverList title="Falling" movers={trends.fallers} />
          </View>
        </Card>
      </View>
    </ScrollView>
  );
}

function MoverList({ title, movers }: { title: string; movers: Mover[] }) {
  return (
    <View style={styles.moverCol}>
      <T tone="muted" size={12} weight="600" style={{ marginBottom: space.xs }}>{title.toUpperCase()}</T>
      {movers.length === 0 && <T tone="muted" size={13}>Nothing notable</T>}
      {movers.map((m) => (
        <View key={m.tech} style={styles.moverRow}>
          <T style={{ flex: 1 }} numberOfLines={1}>{m.tech}</T>
          <T tone="muted" size={12} style={styles.num}>
            {Math.round(m.prevPct)}% → {Math.round(m.lastPct)}%
          </T>
          <T tone={m.deltaPts > 0 ? 'up' : 'down'} weight="600" style={[styles.num, { minWidth: 64, textAlign: 'right' }]}>
            {m.deltaPts > 0 ? '▲' : '▼'} {Math.abs(m.deltaPts).toFixed(1)} pts
          </T>
        </View>
      ))}
    </View>
  );
}

function DataTable({ weeks, totals, series, metric }: {
  weeks: string[];
  totals: number[];
  series: { tech: string; values: number[] }[];
  metric: TrendMetric;
}) {
  const c = useColors();
  const cell = (text: string, bold = false, key?: string) => (
    <T key={key} size={12} weight={bold ? '600' : undefined} tone={bold ? 'primary' : 'secondary'} style={[styles.num, styles.dataCell]}>
      {text}
    </T>
  );
  return (
    <ScrollView horizontal style={{ marginTop: space.sm }}>
      <View>
        <View style={[styles.dataRow, { borderColor: c.grid }]}>
          <T size={12} weight="600" style={styles.dataFirst}>Week</T>
          {series.map((s) => cell(s.tech, true, s.tech))}
          {cell('Jobs', true)}
        </View>
        {weeks.map((w, i) => (
          <View key={w} style={[styles.dataRow, { borderColor: c.grid }]}>
            <T size={12} style={styles.dataFirst}>{formatDate(w)}</T>
            {series.map((s) => cell(metric === 'share' ? `${s.values[i]}%` : String(s.values[i]), false, s.tech))}
            {cell(String(totals[i]))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: space.xl },
  body: { padding: space.lg, gap: space.lg, maxWidth: 960, width: '100%', alignSelf: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'space-between' },
  movers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl, marginTop: space.md },
  moverCol: { flex: 1, minWidth: 260, gap: space.sm },
  moverRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  num: { fontVariant: ['tabular-nums'] },
  dataRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  dataFirst: { width: 64 },
  dataCell: { width: 84, textAlign: 'right' },
});
