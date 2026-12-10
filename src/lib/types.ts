export const STATUSES = ['new', 'shortlisted', 'applied', 'interview', 'won', 'lost', 'skipped'] as const;
export type JobStatus = (typeof STATUSES)[number];

/** Which feed a job belongs to: data science / engineering, or fractional CTO leads. */
export type Track = 'data' | 'cto';

// Upwork proposal tiers, lowest competition first.
export const PROPOSAL_TIERS = ['Less than 5', '5 to 10', '10 to 15', '15 to 20', '20 to 50', '50+'] as const;

export type Job = {
  id: string;
  source: string;
  source_job_id: string;
  url: string | null;
  title: string;
  area: string | null;
  job_type: 'hourly' | 'fixed' | null;
  budget_text: string | null;
  rate_min: number | null;
  rate_max: number | null;
  fixed_budget: number | null;
  experience_level: string | null;
  duration: string | null;
  workload: string | null;
  posted_on: string | null;
  client_location: string | null;
  company: string | null;
  contractor_type: string | null;
  min_job_success: number | null;
  english_level: string | null;
  preferred_location: string | null;
  red_flags: string | null;
  proposal_angle: string | null;
  flags: string | null;
  ds_relevant: boolean;
  is_enriched: boolean;
  score: number | null;
  top_rank: number | null;
  status: JobStatus; // the signed-in user's own status, else the fetch task's pick
  position: string | null; // set by the fetch task; null for older rows
  track: Track;
};

export type Snapshot = {
  job_id: string;
  checked_at: string;
  proposals_tier: string | null;
  interviewing: number | null;
  hired: number | null;
  connects_cost: number | null;
  client_spend: number | null;
  client_rating: number | null;
  client_reviews: number | null;
  client_jobs_posted: number | null;
  client_hire_rate: number | null;
};

/** Row of the `jobs_latest` view, plus the job's technologies (most relevant first).
 *  `position` is always filled: the stored value, or one derived from the title. */
export type LatestJob = Omit<Job, 'position'> & Omit<Snapshot, 'job_id'> & { tech: string[]; position: string };

export type TechWeek = { week: string; tech: string; jobs: number; pct_of_week: number };

export type JobDetail = { job: LatestJob; snapshots: Snapshot[] };

/** Row of the `fetch_runs_summary` view. */
export type FetchRun = {
  id: string;
  source: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | 'ok' | 'partial' | 'failed';
  areas_searched: string | null;
  results_scanned: number | null;
  notes: string | null;
  jobs_seen: number;
  jobs_new: number;
  jobs_ranked: number;
};

/** Row of the `job_runs_flagged` view. */
export type RunJob = { run_id: string; job_id: string; run_rank: number | null; is_new: boolean };
