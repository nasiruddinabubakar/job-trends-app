import { useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { JobBrowser } from '@/components/job-browser';
import { Empty, ErrorView, Loading, Segmented, T } from '@/components/ui';
import { formatRunTime } from '@/lib/format';
import { useLatestJobs, useRunJobs, useRuns } from '@/lib/queries';
import type { LatestJob } from '@/lib/types';
import { space } from '@/theme';

type Mode = 'new' | 'all';

export default function RunScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const runs = useRuns();
  const links = useRunJobs(id);
  const jobs = useLatestJobs();
  const [mode, setMode] = useState<Mode>('new');

  const run = runs.data?.find((r) => r.id === id);

  // Join the run's links to full job rows; the run's own rank takes precedence on the card.
  const { newJobs, allJobs } = useMemo(() => {
    const byId = new Map((jobs.data ?? []).map((j) => [j.id, j]));
    const all: LatestJob[] = [];
    const fresh: LatestJob[] = [];
    for (const l of links.data ?? []) {
      const job = byId.get(l.job_id);
      if (!job) continue;
      const row = { ...job, top_rank: l.run_rank ?? null };
      all.push(row);
      if (l.is_new) fresh.push(row);
    }
    const order = (a: LatestJob, b: LatestJob) => (b.posted_on ?? '').localeCompare(a.posted_on ?? '');
    return { newJobs: fresh.sort(order), allJobs: all.sort(order) };
  }, [jobs.data, links.data]);

  const loading = runs.isLoading || links.isLoading || jobs.isLoading;
  const error = runs.error ?? links.error ?? jobs.error;
  const title = run ? formatRunTime(run.started_at) : 'Run';

  if (loading) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={() => { runs.refetch(); links.refetch(); jobs.refetch(); }} />;
  if (!run) return <Empty title="Run not found" />;

  const top = (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm }}>
      <Stack.Screen options={{ title }} />
      <T tone="secondary" size={13}>
        {run.jobs_new} new and {run.jobs_seen - run.jobs_new} seen before
        {run.results_scanned != null ? `, from ${run.results_scanned} search results` : ''}.
      </T>
      <Segmented
        options={[
          { value: 'new', label: `New in this run · ${newJobs.length}` },
          { value: 'all', label: `All in this run · ${allJobs.length}` },
        ]}
        value={mode}
        onChange={setMode}
      />
    </View>
  );

  return (
    <JobBrowser
      jobs={mode === 'new' ? newJobs : allJobs}
      top={top}
      emptyTitle={mode === 'new' ? 'No new jobs in this run' : 'No jobs match these filters'}
    />
  );
}
