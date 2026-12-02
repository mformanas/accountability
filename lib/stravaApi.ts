// Runs a Strava import against the Sheet (see stravaImport.ts for what it does).
import { requireUser } from "./session";
import { scriptCall } from "./store/sheets";
import { planStravaImport, type ImportResult, type StravaActivity } from "./stravaImport";

const rowsOf = (data: Record<string, unknown>) =>
  ((data.rows as unknown[][]) ?? []).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []));

/** Adds the activities as cardio logs, fills typed ones, ticks Workout. Returns what it did. */
export async function importStrava(activities: StravaActivity[]): Promise<Omit<ImportResult, "writes">> {
  const user = requireUser();
  if (!process.env.NEXT_PUBLIC_APPS_SCRIPT_URL) throw new Error("Strava import needs the Google Sheet.");
  const [logs, cats] = await Promise.all([
    scriptCall({ action: "read", tab: "workout_logs" }),
    scriptCall({ action: "read", tab: "categories" }),
  ]);
  const { writes, ...summary } = planStravaImport({
    activities,
    logRows: rowsOf(logs),
    categoryRows: rowsOf(cats),
    userId: user.id,
  });
  // One at a time: the script locks the Sheet for each write anyway.
  for (const w of writes) await scriptCall(w);
  return summary;
}
