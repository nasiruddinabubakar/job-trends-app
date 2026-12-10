import type { LatestJob } from './types';

const money = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : `$${Math.round(n)}`);

export function formatPay(j: Pick<LatestJob, 'job_type' | 'rate_min' | 'rate_max' | 'fixed_budget' | 'budget_text'>) {
  if (j.job_type === 'hourly') {
    if (j.rate_min != null && j.rate_max != null && j.rate_min !== j.rate_max) return `$${j.rate_min}–${j.rate_max}/hr`;
    const r = j.rate_max ?? j.rate_min;
    return r != null ? `$${r}/hr` : 'Hourly';
  }
  if (j.job_type === 'fixed') return j.fixed_budget != null ? `${money(j.fixed_budget)} fixed` : 'Fixed';
  return j.budget_text ?? '—';
}

export const formatSpend = (n: number | null) => (n == null ? '—' : `${money(n)} spent`);

export const formatRating = (n: number | null, reviews?: number | null) =>
  n == null ? 'No rating' : `★ ${n.toFixed(1)}${reviews ? ` (${reviews})` : ''}`;

export function formatDate(iso: string | null, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  if (!iso) return '—';
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}

/** "today", "3d ago", "5w ago" relative to now. */
export function formatAge(iso: string | null) {
  if (!iso) return '';
  const days = Math.floor((Date.now() - Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)) / 86400_000);
  if (days <= 0) return 'today';
  if (days < 14) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

export const label = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '—');

/** "Wed, Dec 9, 8:32 AM" in the device's time zone. */
export const formatRunTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
