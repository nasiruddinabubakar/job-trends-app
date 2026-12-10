import seed from '@/data/seed.json';

import { positionOf } from './position';
import { isDemoMode, requireSupabase } from './supabase';
import type { FetchRun, Job, JobDetail, JobStatus, LatestJob, RunJob, Snapshot, TechWeek } from './types';

// Explicit column list: `jobs_latest` is `j.*`, which includes contact_names.
// Client contact details are never fetched or shown (CLAUDE.md conventions).
const JOB_COLUMNS = [
  'id', 'source', 'source_job_id', 'url', 'title', 'area', 'job_type', 'budget_text',
  'rate_min', 'rate_max', 'fixed_budget', 'experience_level', 'duration', 'workload',
  'posted_on', 'client_location', 'company', 'contractor_type', 'min_job_success',
  'english_level', 'preferred_location', 'red_flags', 'proposal_angle', 'flags',
  'ds_relevant', 'is_enriched', 'score', 'top_rank', 'status', 'position', 'track',
  'checked_at', 'proposals_tier', 'interviewing', 'hired', 'connects_cost', 'client_spend',
  'client_rating', 'client_reviews', 'client_jobs_posted', 'client_hire_rate',
].join(',');

const PAGE = 1000; // PostgREST's default max rows per request

type TechRow = { job_id: string; tech: string; origin: string | null };

/** Fetches every row of a query, one page at a time. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Groups tech rows by job: platform skill tags first, then by overall popularity. */
function techByJob(rows: TechRow[]): Map<string, string[]> {
  const popularity = new Map<string, number>();
  for (const r of rows) popularity.set(r.tech, (popularity.get(r.tech) ?? 0) + 1);
  const grouped = new Map<string, TechRow[]>();
  for (const r of rows) {
    const list = grouped.get(r.job_id) ?? [];
    list.push(r);
    grouped.set(r.job_id, list);
  }
  const out = new Map<string, string[]>();
  for (const [jobId, list] of grouped) {
    list.sort(
      (a, b) =>
        Number(b.origin === 'skill_tag') - Number(a.origin === 'skill_tag') ||
        (popularity.get(b.tech) ?? 0) - (popularity.get(a.tech) ?? 0) ||
        a.tech.localeCompare(b.tech),
    );
    out.set(jobId, list.map((r) => r.tech));
  }
  return out;
}

function byPostedDesc(a: LatestJob, b: LatestJob) {
  return (b.posted_on ?? '').localeCompare(a.posted_on ?? '') || (a.top_rank ?? 99) - (b.top_rank ?? 99);
}

// ---------------------------------------------------------------------------
// Demo mode: the bundled CSV pull, with status edits kept in memory.

const demoStatus = new Map<string, JobStatus>();

function demoLatestJobs(): LatestJob[] {
  const latest = new Map<string, Snapshot>();
  for (const s of seed.job_snapshots as Snapshot[]) {
    const prev = latest.get(s.job_id);
    if (!prev || s.checked_at > prev.checked_at) latest.set(s.job_id, s);
  }
  const tech = techByJob(seed.job_tech as TechRow[]);
  return (seed.jobs as Job[])
    .map((j) => {
      const { job_id: _, ...snap } = latest.get(j.id) ?? ({} as Snapshot);
      return {
        ...j,
        ...snap,
        status: demoStatus.get(j.id) ?? j.status,
        track: j.track ?? 'data',
        tech: tech.get(j.id) ?? [],
        position: j.position || positionOf(j.title, j.area),
      } as LatestJob;
    })
    .sort(byPostedDesc);
}

/** Mirrors the `tech_demand_weekly` view. */
function demoTechWeekly(): TechWeek[] {
  const weekOf = new Map<string, string>();
  const weekTotals = new Map<string, number>();
  for (const j of seed.jobs as Job[]) {
    if (!j.ds_relevant || !j.posted_on) continue;
    const week = mondayOf(j.posted_on);
    weekOf.set(j.id, week);
    weekTotals.set(week, (weekTotals.get(week) ?? 0) + 1);
  }
  const counts = new Map<string, number>();
  for (const t of seed.job_tech as TechRow[]) {
    const week = weekOf.get(t.job_id);
    if (!week) continue;
    const key = `${week}|${t.tech}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, jobs]) => {
    const [week, tech] = key.split('|');
    return { week, tech, jobs, pct_of_week: Math.round((1000 * jobs) / weekTotals.get(week)!) / 10 };
  });
}

/** Mirrors the `job_runs_flagged` view: a job is new in the first run that saw it. */
function demoRunJobs(): RunJob[] {
  const runs = seed.fetch_runs as unknown as FetchRun[];
  const startedAt = new Map(runs.map((r) => [r.id, r.started_at]));
  const links = seed.job_runs as unknown as Omit<RunJob, 'is_new'>[];
  const firstRun = new Map<string, string>();
  const ordered = [...links].sort((a, b) => (startedAt.get(a.run_id) ?? '').localeCompare(startedAt.get(b.run_id) ?? ''));
  for (const l of ordered) if (!firstRun.has(l.job_id)) firstRun.set(l.job_id, l.run_id);
  return links.map((l) => ({ ...l, is_new: firstRun.get(l.job_id) === l.run_id }));
}

/** Mirrors the `fetch_runs_summary` view. */
function demoRuns(): FetchRun[] {
  const links = demoRunJobs();
  return (seed.fetch_runs as unknown as FetchRun[])
    .map((r) => {
      const mine = links.filter((l) => l.run_id === r.id);
      return {
        ...r,
        jobs_seen: mine.length,
        jobs_new: mine.filter((l) => l.is_new).length,
        jobs_ranked: mine.filter((l) => l.run_rank != null).length,
      };
    })
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
}

/** ISO date of the Monday starting the week (Postgres `date_trunc('week', …)`). */
export function mondayOf(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The signed-in user's own statuses (row-level security returns only theirs). */
async function myStatuses(jobId?: string): Promise<Map<string, JobStatus>> {
  const sb = requireSupabase();
  const rows = await fetchAll<{ job_id: string; status: JobStatus }>((from, to) => {
    let q = sb.from('job_user_status').select('job_id,status');
    if (jobId) q = q.eq('job_id', jobId);
    return q.order('job_id').range(from, to);
  });
  return new Map(rows.map((r) => [r.job_id, r.status]));
}

// ---------------------------------------------------------------------------
// Public API (used through TanStack Query hooks in ./queries.ts)

export async function fetchLatestJobs(): Promise<LatestJob[]> {
  if (isDemoMode) return demoLatestJobs();
  const sb = requireSupabase();
  const [jobs, tech, mine] = await Promise.all([
    fetchAll<LatestJob>((from, to) =>
      sb.from('jobs_latest').select(JOB_COLUMNS).order('posted_on', { ascending: false, nullsFirst: false }).order('id').range(from, to),
    ),
    fetchAll<TechRow>((from, to) => sb.from('job_tech').select('job_id,tech,origin').order('job_id').order('tech').range(from, to)),
    myStatuses(),
  ]);
  const techMap = techByJob(tech);
  return jobs
    .map((j) => ({
      ...j,
      status: mine.get(j.id) ?? j.status,
      tech: techMap.get(j.id) ?? [],
      position: j.position || positionOf(j.title, j.area),
    }))
    .sort(byPostedDesc);
}

export async function fetchJobDetail(id: string): Promise<JobDetail | null> {
  if (isDemoMode) {
    const job = demoLatestJobs().find((j) => j.id === id);
    if (!job) return null;
    const snapshots = (seed.job_snapshots as Snapshot[])
      .filter((s) => s.job_id === id)
      .sort((a, b) => a.checked_at.localeCompare(b.checked_at));
    return { job, snapshots };
  }
  const sb = requireSupabase();
  const [jobRes, techRes, snapRes, mine] = await Promise.all([
    sb.from('jobs_latest').select(JOB_COLUMNS).eq('id', id).maybeSingle(),
    sb.from('job_tech').select('job_id,tech,origin').eq('job_id', id),
    sb.from('job_snapshots').select('*').eq('job_id', id).order('checked_at', { ascending: true }),
    myStatuses(id),
  ]);
  if (jobRes.error) throw jobRes.error;
  if (techRes.error) throw techRes.error;
  if (snapRes.error) throw snapRes.error;
  if (!jobRes.data) return null;
  const tech = techByJob((techRes.data ?? []) as TechRow[]).get(id) ?? [];
  const job = jobRes.data as unknown as LatestJob;
  return {
    job: { ...job, status: mine.get(id) ?? job.status, tech, position: job.position || positionOf(job.title, job.area) },
    snapshots: (snapRes.data ?? []) as Snapshot[],
  };
}

export async function updateJobStatus(id: string, status: JobStatus): Promise<void> {
  if (isDemoMode) {
    demoStatus.set(id, status);
    return;
  }
  // Each user keeps their own status; the shared jobs row is never edited from the app.
  const sb = requireSupabase();
  const { data } = await sb.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error('Sign in to change a job’s status');
  const { error } = await sb
    .from('job_user_status')
    .upsert({ user_id: userId, job_id: id, status, updated_at: new Date().toISOString() }, { onConflict: 'user_id,job_id' });
  if (error) throw error;
}

/** Weekly demand rows for roughly the last `weeks` weeks of data. */
export async function fetchTechWeekly(weeks = 16): Promise<TechWeek[]> {
  if (isDemoMode) return demoTechWeekly();
  const since = new Date(Date.now() - weeks * 7 * 86400_000).toISOString().slice(0, 10);
  return fetchAll<TechWeek>((from, to) =>
    requireSupabase().from('tech_demand_weekly').select('week,tech,jobs,pct_of_week').gte('week', since).order('week').order('tech').range(from, to),
  ).then((rows) => rows.map((r) => ({ ...r, jobs: Number(r.jobs), pct_of_week: Number(r.pct_of_week) })));
}

export async function fetchRuns(limit = 90): Promise<FetchRun[]> {
  if (isDemoMode) return demoRuns();
  const { data, error } = await requireSupabase()
    .from('fetch_runs_summary')
    .select('*')
    .order('started_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...r,
    jobs_seen: Number(r.jobs_seen),
    jobs_new: Number(r.jobs_new),
    jobs_ranked: Number(r.jobs_ranked),
  })) as FetchRun[];
}

/** The jobs a run saw, flagged new or seen before. The caller joins them to full job rows. */
export async function fetchRunJobs(runId: string): Promise<RunJob[]> {
  if (isDemoMode) return demoRunJobs().filter((l) => l.run_id === runId);
  return fetchAll<RunJob>((from, to) =>
    requireSupabase().from('job_runs_flagged').select('run_id,job_id,run_rank,is_new').eq('run_id', runId).range(from, to),
  );
}
