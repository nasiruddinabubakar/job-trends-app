import { mondayOf } from './api';
import type { TechWeek } from './types';

export type TrendMetric = 'share' | 'jobs';

const PALETTE_SIZE = 8; // categorical slots in theme.series

export type TrendSeries = { tech: string; total: number; values: number[]; colorIndex: number };

export type Mover = {
  tech: string;
  prevPct: number;
  lastPct: number;
  deltaPts: number;
  prevJobs: number;
  lastJobs: number;
};

export type Trends = {
  weeks: string[]; // Mondays, oldest first
  weekTotals: number[]; // relevant jobs posted each week
  series: TrendSeries[];
  risers: Mover[];
  fallers: Mover[];
  lastWeek: string | null;
  prevWeek: string | null;
};

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Builds chart series for the top technologies over the last `rangeWeeks` weeks of data,
 * plus the week-over-week movers (change in share of that week's jobs).
 */
export function buildTrends(
  rows: TechWeek[],
  { rangeWeeks, metric, topN = 6, minJobs = 2 }: { rangeWeeks: number; metric: TrendMetric; topN?: number; minJobs?: number },
): Trends {
  const empty: Trends = { weeks: [], weekTotals: [], series: [], risers: [], fallers: [], lastWeek: null, prevWeek: null };
  if (!rows.length) return empty;

  const latest = rows.reduce((m, r) => (r.week > m ? r.week : m), rows[0].week);
  const last = mondayOf(latest);
  const weeks = Array.from({ length: rangeWeeks }, (_, i) => addDays(last, -7 * (rangeWeeks - 1 - i)));
  const weekIndex = new Map(weeks.map((w, i) => [w, i]));

  const byTech = new Map<string, { jobs: number[]; pct: number[] }>();
  const weekTotals = weeks.map(() => 0);
  const totalBasis = weeks.map(() => 0); // jobs count of the row the total was derived from
  for (const r of rows) {
    const i = weekIndex.get(mondayOf(r.week));
    if (i === undefined) continue;
    const entry = byTech.get(r.tech) ?? { jobs: weeks.map(() => 0), pct: weeks.map(() => 0) };
    entry.jobs[i] = r.jobs;
    entry.pct[i] = r.pct_of_week;
    byTech.set(r.tech, entry);
    // The view has no week total column; recover it from count / share, using the
    // most common tech that week because its rounded share is the most precise.
    if (r.pct_of_week > 0 && r.jobs > totalBasis[i]) {
      totalBasis[i] = r.jobs;
      weekTotals[i] = Math.round((r.jobs * 100) / r.pct_of_week);
    }
  }

  const top = [...byTech]
    .map(([tech, v]) => ({ tech, total: v.jobs.reduce((a, b) => a + b, 0), values: metric === 'share' ? v.pct : v.jobs }))
    .sort((a, b) => b.total - a.total || a.tech.localeCompare(b.tech))
    .slice(0, topN);

  // Colour follows the technology, not its rank in this range: slots come from the
  // all-time ranking, so switching 4/8/12 weeks doesn't repaint the lines.
  const globalTotals = new Map<string, number>();
  for (const r of rows) globalTotals.set(r.tech, (globalTotals.get(r.tech) ?? 0) + r.jobs);
  const globalRank = [...globalTotals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  const used = new Set<number>();
  const preferred = top.map((s) => {
    const i = globalRank.indexOf(s.tech);
    if (i < PALETTE_SIZE && !used.has(i)) { used.add(i); return i; }
    return -1;
  });
  const series: TrendSeries[] = top.map((s, k) => {
    let colorIndex = preferred[k];
    if (colorIndex < 0) {
      colorIndex = [...Array(PALETTE_SIZE).keys()].find((i) => !used.has(i))!;
      used.add(colorIndex);
    }
    return { ...s, colorIndex };
  });

  // Compare the two most recent weeks that have any jobs.
  const withData = weeks.filter((_, i) => weekTotals[i] > 0);
  const lastWeek = withData.at(-1) ?? null;
  const prevWeek = withData.at(-2) ?? null;
  let risers: Mover[] = [];
  let fallers: Mover[] = [];
  if (lastWeek && prevWeek) {
    const li = weekIndex.get(lastWeek)!;
    const pi = weekIndex.get(prevWeek)!;
    const movers = [...byTech]
      .map(([tech, v]) => ({
        tech,
        prevPct: v.pct[pi],
        lastPct: v.pct[li],
        deltaPts: Math.round((v.pct[li] - v.pct[pi]) * 10) / 10,
        prevJobs: v.jobs[pi],
        lastJobs: v.jobs[li],
      }))
      .filter((m) => Math.max(m.prevJobs, m.lastJobs) >= minJobs && m.deltaPts !== 0);
    risers = movers.filter((m) => m.deltaPts > 0).sort((a, b) => b.deltaPts - a.deltaPts).slice(0, 5);
    fallers = movers.filter((m) => m.deltaPts < 0).sort((a, b) => a.deltaPts - b.deltaPts).slice(0, 5);
  }

  return { weeks, weekTotals, series, risers, fallers, lastWeek, prevWeek };
}
