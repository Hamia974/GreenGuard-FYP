import type { AdminPredictionListItem } from "../types";

/** What a leaf test found, from Module 1's own result as the admin list returns it. */
export type Outcome = "disease" | "healthy" | "unclear";

export const OUTCOMES: Outcome[] = ["disease", "healthy", "unclear"];

/** No diagnosis: Module 1 could not tell. "Healthy": no disease. Anything else names a disease. */
export function outcomeOf(diagnosis: string | null): Outcome {
  if (!diagnosis) return "unclear";
  return diagnosis.trim().toLowerCase() === "healthy" ? "healthy" : "disease";
}

/** Midnight at the start of the week (Monday) that holds `date`, in local time. */
function weekStart(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const sinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - sinceMonday);
  return start;
}

export interface WeekBucket {
  start: Date;
  disease: number;
  healthy: number;
  unclear: number;
  total: number;
}

/** Leaf tests per week for the last `weeks` weeks (this week last), split by outcome. */
export function weeklyTrend(rows: AdminPredictionListItem[], weeks = 12, now = new Date()): WeekBucket[] {
  const thisWeek = weekStart(now);
  const buckets: WeekBucket[] = [];
  for (let index = weeks - 1; index >= 0; index--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - index * 7);
    buckets.push({ start, disease: 0, healthy: 0, unclear: 0, total: 0 });
  }
  const first = buckets[0].start.getTime();
  for (const row of rows) {
    const time = weekStart(new Date(row.createdAt)).getTime();
    if (time < first) continue;
    const bucket = buckets.find((item) => item.start.getTime() === time);
    if (!bucket) continue;
    bucket[outcomeOf(row.diagnosis)] += 1;
    bucket.total += 1;
  }
  return buckets;
}

export function outcomeSplit(rows: AdminPredictionListItem[]): Record<Outcome, number> {
  const split: Record<Outcome, number> = { disease: 0, healthy: 0, unclear: 0 };
  for (const row of rows) split[outcomeOf(row.diagnosis)] += 1;
  return split;
}

export interface Ranked {
  name: string;
  count: number;
}

function rank(names: string[], limit: number): Ranked[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The diseases Module 1 named most often. */
export function topDiseases(rows: AdminPredictionListItem[], limit = 5): Ranked[] {
  return rank(
    rows.filter((row) => outcomeOf(row.diagnosis) === "disease").map((row) => (row.diagnosis as string).trim()),
    limit,
  );
}

/** The users who ran the most leaf tests. */
export function topFarmers(rows: AdminPredictionListItem[], limit = 5): Ranked[] {
  return rank(
    rows.map((row) => row.user.trim()).filter(Boolean),
    limit,
  );
}

/** Tests in the last 7 days and in the 7 days before that. */
export function lastTwoWeeks(rows: AdminPredictionListItem[], now = new Date()): { thisWeek: number; lastWeek: number } {
  const day = 24 * 60 * 60 * 1000;
  const end = now.getTime();
  let thisWeek = 0;
  let lastWeek = 0;
  for (const row of rows) {
    const age = end - new Date(row.createdAt).getTime();
    if (age < 0) continue;
    if (age < 7 * day) thisWeek += 1;
    else if (age < 14 * day) lastWeek += 1;
  }
  return { thisWeek, lastWeek };
}
