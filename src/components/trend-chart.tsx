import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import { formatDate } from '@/lib/format';
import type { TrendMetric, TrendSeries } from '@/lib/trends';
import { radius, space, useColors } from '@/theme';

import { T } from './ui';

const Y_LABEL_WIDTH = 36;
const H_PAD = 24;

const fmt = (v: number, metric: TrendMetric) => (metric === 'share' ? `${Math.round(v)}%` : String(v));

/** Multi-line chart of the top technologies per week, with a hover/drag tooltip and a legend. */
export function TrendChart({ weeks, totals, series, metric }: {
  weeks: string[];
  totals: number[];
  series: TrendSeries[];
  metric: TrendMetric;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);

  const plotWidth = Math.max(0, width - Y_LABEL_WIDTH - H_PAD * 2);
  const spacing = weeks.length > 1 ? (plotWidth - 2 * H_PAD) / (weeks.length - 1) : plotWidth;
  const maxRaw = Math.max(1, ...series.flatMap((s) => s.values));
  const step = metric === 'share' ? (maxRaw > 50 ? 20 : 10) : Math.max(1, Math.ceil(maxRaw / 4));
  const sections = Math.max(2, Math.ceil(maxRaw / step));
  const thinLabels = weeks.length > 8;

  const dataSet = series.map((s) => ({
    data: s.values.map((value) => ({ value })),
    color: c.series[s.colorIndex],
    thickness: 2,
    dataPointsColor: c.series[s.colorIndex],
    dataPointsRadius: 3,
  }));

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && series.length > 0 && (
        <LineChart
          key={`${weeks.length}-${metric}-${width}`}
          dataSet={dataSet}
          width={plotWidth}
          height={220}
          initialSpacing={H_PAD}
          endSpacing={H_PAD}
          spacing={spacing}
          maxValue={sections * step}
          noOfSections={sections}
          stepValue={step}
          yAxisLabelWidth={Y_LABEL_WIDTH}
          yAxisLabelSuffix={metric === 'share' ? '%' : ''}
          yAxisTextStyle={{ color: c.muted, fontSize: 11 }}
          yAxisThickness={0}
          xAxisColor={c.axis}
          rulesColor={c.grid}
          rulesType="solid"
          xAxisLabelTexts={weeks.map((w, i) => (thinLabels && (weeks.length - 1 - i) % 2 ? '' : formatDate(w)))}
          xAxisLabelTextStyle={{ color: c.muted, fontSize: 10 }}
          disableScroll
          pointerConfig={{
            pointerStripColor: c.axis,
            pointerStripWidth: 1,
            pointerColorsForDataSet: series.map((s) => c.series[s.colorIndex]),
            radius: 5,
            pointerLabelWidth: 170,
            pointerLabelHeight: 40 + series.length * 18,
            autoAdjustPointerLabelPosition: true,
            activatePointersOnLongPress: false,
            pointerLabelComponent: (_items: unknown, _secondary: unknown, index: number) => (
              <View style={[styles.tooltip, { backgroundColor: c.surface, borderColor: c.border }]}>
                <T size={12} weight="600">Week of {formatDate(weeks[index])}</T>
                <T size={11} tone="muted">{totals[index]} jobs that week</T>
                {[...series]
                  .sort((a, b) => b.values[index] - a.values[index])
                  .map((s) => (
                    <View key={s.tech} style={styles.tooltipRow}>
                      <View style={[styles.swatch, { backgroundColor: c.series[s.colorIndex] }]} />
                      <T size={12} tone="secondary" style={{ flex: 1 }} numberOfLines={1}>{s.tech}</T>
                      <T size={12} weight="600" style={{ fontVariant: ['tabular-nums'] }}>{fmt(s.values[index], metric)}</T>
                    </View>
                  ))}
              </View>
            ),
          }}
        />
      )}

      <View style={styles.legend}>
        {series.map((s) => (
          <View key={s.tech} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: c.series[s.colorIndex] }]} />
            <T size={12} tone="secondary">{s.tech}</T>
            <T size={12} weight="600">{fmt(s.values.at(-1) ?? 0, metric)}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: { borderWidth: 1, borderRadius: radius.md, padding: space.sm, gap: 3 },
  tooltipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
