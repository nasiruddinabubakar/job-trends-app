import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchJobDetail, fetchLatestJobs, fetchRunJobs, fetchRuns, fetchTechWeekly, updateJobStatus } from './api';
import type { JobDetail, JobStatus, LatestJob } from './types';

export const keys = {
  latest: ['jobs', 'latest'] as const,
  job: (id: string) => ['jobs', 'detail', id] as const,
  techWeekly: ['tech', 'weekly'] as const,
  runs: ['runs'] as const,
  runJobs: (id: string) => ['runs', id, 'jobs'] as const,
};

export const useLatestJobs = () => useQuery({ queryKey: keys.latest, queryFn: fetchLatestJobs });

export const useJobDetail = (id: string) => useQuery({ queryKey: keys.job(id), queryFn: () => fetchJobDetail(id) });

export const useRuns = () => useQuery({ queryKey: keys.runs, queryFn: () => fetchRuns() });

export const useRunJobs = (id: string) => useQuery({ queryKey: keys.runJobs(id), queryFn: () => fetchRunJobs(id) });

export const useTechWeekly = () => useQuery({ queryKey: keys.techWeekly, queryFn: () => fetchTechWeekly(16) });

/** Updates `jobs.status` optimistically in both the list and the detail cache. */
export function useUpdateStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: JobStatus }) => updateJobStatus(id, status),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['jobs'] });
      const prevList = qc.getQueryData<LatestJob[]>(keys.latest);
      const prevDetail = qc.getQueryData<JobDetail | null>(keys.job(id));
      qc.setQueryData<LatestJob[]>(keys.latest, (list) => list?.map((j) => (j.id === id ? { ...j, status } : j)));
      qc.setQueryData<JobDetail | null>(keys.job(id), (d) => (d ? { ...d, job: { ...d.job, status } } : d));
      return { prevList, prevDetail };
    },
    onError: (_err, { id }, ctx) => {
      qc.setQueryData(keys.latest, ctx?.prevList);
      qc.setQueryData(keys.job(id), ctx?.prevDetail);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  });
}
