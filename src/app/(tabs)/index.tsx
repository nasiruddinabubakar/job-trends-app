import { JobBrowser } from '@/components/job-browser';
import { DemoBanner, ErrorView, Loading } from '@/components/ui';
import { useLatestJobs } from '@/lib/queries';

export default function LatestScreen() {
  const { data, isLoading, error, refetch, isRefetching } = useLatestJobs();

  if (isLoading) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={refetch} />;

  return <JobBrowser jobs={data ?? []} top={<DemoBanner />} refreshing={isRefetching} onRefresh={() => void refetch()} />;
}
