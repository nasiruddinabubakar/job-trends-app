// Converts the CSV pull in data/<date>/ into src/data/seed.json so the app can
// run in demo mode before Supabase credentials are configured.
// Usage: node scripts/build-seed.mjs [data/2026-12-07]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'data/2026-12-07';

// Minimal RFC 4180 CSV parser (quoted fields, embedded commas/newlines/quotes).
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const NUM = new Set(['rate_min', 'rate_max', 'fixed_budget', 'min_job_success', 'score', 'top_rank',
  'interviewing', 'hired', 'connects_cost', 'client_spend', 'client_rating', 'client_reviews',
  'client_jobs_posted', 'client_hire_rate', 'results_scanned', 'run_rank']);
const BOOL = new Set(['ds_relevant', 'is_enriched']);
// Never ship client contact details (see CLAUDE.md conventions).
const DROP = new Set(['contact_names']);

function typed(rec) {
  const out = {};
  for (const [k, v] of Object.entries(rec)) {
    if (DROP.has(k)) continue;
    if (v === '') out[k] = null;
    else if (NUM.has(k)) out[k] = Number(v);
    else if (BOOL.has(k)) out[k] = v === 'true';
    else out[k] = v;
  }
  return out;
}

const read = (name) => parseCsv(readFileSync(join(dir, name), 'utf8')).map(typed);
const readOptional = (name) => (existsSync(join(dir, name)) ? read(name) : []);
const seed = {
  jobs: read('jobs.csv'),
  job_tech: read('job_tech.csv'),
  job_snapshots: read('job_snapshots.csv'),
  fetch_runs: readOptional('fetch_runs.csv'),
  job_runs: readOptional('job_runs.csv'),
};

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/seed.json', JSON.stringify(seed));
console.log(`seed.json: ${seed.jobs.length} jobs, ${seed.job_tech.length} tech rows, ${seed.job_snapshots.length} snapshots, ${seed.fetch_runs.length} runs`);
