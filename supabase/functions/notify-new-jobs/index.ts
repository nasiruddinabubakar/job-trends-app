// Sends an Expo push for freshly saved jobs.
//
// Called by the jobs_notify_* triggers (migration 0005) with { ids: string[] }.
// It is safe to call repeatedly: a job is "claimed" by setting jobs.notified_at, so
// each job is announced at most once, and ids that don't qualify are ignored.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Job = {
  id: string;
  title: string;
  track: 'data' | 'cto';
  score: number | null;
  top_rank: number | null;
  job_type: 'hourly' | 'fixed' | null;
  rate_min: number | null;
  rate_max: number | null;
  fixed_budget: number | null;
  client_location: string | null;
};
type Token = { token: string; tracks: string[]; min_score: number };

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function pay(j: Job): string {
  if (j.job_type === 'fixed' && j.fixed_budget) return `$${Math.round(j.fixed_budget).toLocaleString('en-US')} fixed`;
  if (j.rate_min && j.rate_max) return `$${j.rate_min}–${j.rate_max}/hr`;
  if (j.rate_max) return `up to $${j.rate_max}/hr`;
  return 'rate not stated';
}

/** Best first: top-10 rank, then score. */
const rank = (a: Job, b: Job) => (a.top_rank ?? 99) - (b.top_rank ?? 99) || (b.score ?? 0) - (a.score ?? 0);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const { ids } = await req.json().catch(() => ({ ids: [] }));
  if (!Array.isArray(ids) || ids.length === 0) return json({ sent: 0 });

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Claim the jobs: only rows still un-notified come back, so concurrent calls can't double-send.
  const { data: jobs, error } = await sb
    .from('jobs')
    .update({ notified_at: new Date().toISOString() })
    .in('id', ids.slice(0, 500).map(String))
    .is('notified_at', null)
    .eq('ds_relevant', true)
    .select('id,title,track,score,top_rank,job_type,rate_min,rate_max,fixed_budget,client_location');
  if (error) return json({ error: error.message }, 500);
  if (!jobs?.length) return json({ sent: 0 });

  const { data: tokens, error: tokErr } = await sb.from('push_tokens').select('token,tracks,min_score').eq('enabled', true);
  if (tokErr) return json({ error: tokErr.message }, 500);

  const messages = [];
  for (const t of (tokens ?? []) as Token[]) {
    const mine = (jobs as Job[])
      .filter((j) => t.tracks.includes(j.track) && (j.top_rank != null || (j.score ?? 0) >= t.min_score))
      .sort(rank);
    if (!mine.length) continue;
    const best = mine[0];
    const label = best.track === 'cto' ? 'CTO lead' : 'Data job';
    messages.push({
      to: t.token,
      channelId: 'jobs',
      sound: 'default',
      title: mine.length === 1 ? `New ${label}: ${best.title}` : `${mine.length} new leads`,
      body:
        mine.length === 1
          ? `${pay(best)} · ${best.client_location ?? 'client country unknown'}`
          : `Top: ${best.title} (${pay(best)}) and ${mine.length - 1} more`,
      data: mine.length === 1 ? { jobId: best.id } : { jobId: best.id, count: mine.length },
    });
  }

  // Expo accepts up to 100 messages per request.
  let sent = 0;
  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const res = await fetch(EXPO_PUSH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch),
    });
    const out = await res.json().catch(() => ({}));
    const tickets: { status: string; details?: { error?: string } }[] = out?.data ?? [];
    tickets.forEach((ticket, k) => {
      if (ticket.status === 'ok') sent++;
      else if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[k].to);
    });
  }
  if (dead.length) await sb.from('push_tokens').delete().in('token', dead);

  return json({ jobs: jobs.length, sent, removed: dead.length });
});
