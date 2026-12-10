// Fallback for jobs.position. The daily fetch task writes the position itself (free text,
// so new roles appear in the app on their own); these title rules only cover rows where
// it is null, such as older imports. `area` is the kind of work; position is the role.

/** The starting vocabulary, also given to the fetch task so names stay consistent. */
export const POSITIONS = [
  'Data Engineer',
  'Data Scientist',
  'Data Analyst / BI',
  'ML Engineer',
  'AI / LLM Engineer',
  'AI Agent / Automation',
  'Computer Vision Engineer',
  'Scraping Engineer',
  'Training & Writing',
  'Other',
] as const;
type Position = (typeof POSITIONS)[number];

// Teaching, writing and mentoring gigs win regardless of where the keyword appears,
// e.g. "Data scientist to … write blog articles" is a writing job.
const TRAINING = /\b(instructor|teach|tutor|mentorship|write|writer|articles?|blog)\b/i;

const RULES: [Position, RegExp][] = [
  ['Data Engineer', /data engineer|data platform|data migration|\betl\b|elt\b|pipelines?|snowflake|data warehouse|dbt\b/i],
  ['Data Scientist', /data scien|statistic|quantitative|\bquant\b|forecast|mathematician|modeler|spss|stata|regression/i],
  ['Data Analyst / BI', /analyst|power ?bi|\bbi\b|looker|tableau|dashboard|data visuali[sz]ation|reporting/i],
  ['ML Engineer', /machine learning|\bml\b|mlops|deep learning|annotat/i],
  ['AI / LLM Engineer', /\bllms?\b|generative|\bnlp\b|\brag\b|ai engineer|ai\/ml|ai developer|ai integration|ai solutions|ai systems|applied ai|fine-?tun/i],
  ['AI Agent / Automation', /agent|automation|\bn8n\b|zapier|chatbot|voice/i],
  ['Computer Vision Engineer', /computer vision|lidar|photogrammetry|image|object detection|ocr\b/i],
  ['Scraping Engineer', /scrap|crawl/i],
];

const AREA_FALLBACK: Record<string, Position> = {
  'Data engineering / ETL': 'Data Engineer',
  'Data science / statistics': 'Data Scientist',
  'Data analysis / BI': 'Data Analyst / BI',
  'Dashboards / data viz': 'Data Analyst / BI',
  'ML engineering': 'ML Engineer',
  MLOps: 'ML Engineer',
  'NLP / LLM': 'AI / LLM Engineer',
  'RAG / AI agents': 'AI Agent / Automation',
  'Computer vision': 'Computer Vision Engineer',
  'Web scraping': 'Scraping Engineer',
};

/**
 * The role named first in the title wins ("Data Analyst / Data Scientist" → analyst);
 * ties go to the earlier rule. Falls back to the job's area, then "Other".
 */
export function positionOf(title: string, area: string | null): string {
  if (TRAINING.test(title)) return 'Training & Writing';
  let best: { pos: Position; at: number } | null = null;
  for (const [pos, re] of RULES) {
    const m = re.exec(title);
    if (m && (!best || m.index < best.at)) best = { pos, at: m.index };
  }
  return best?.pos ?? (area ? AREA_FALLBACK[area] : undefined) ?? 'Other';
}
