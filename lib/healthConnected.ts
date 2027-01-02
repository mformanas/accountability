"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { addDays, todayISO } from "./dates";
import { useCurrentUser } from "./session";

/**
 * Jan 2 (Manas: "it still says connect Apple Health app, maybe there should be a way to tell it's connected"): whether
 * Apple Health is connected, judged by what has actually arrived: any day or workout that Health Sync sent for this person
 * in the last 30 days (from their start-over day on). Copying the link alone doesn't count. undefined while it's checked;
 * null when nothing came; otherwise the latest day that came.
 */
export function useHealthConnected(): string | null | undefined {
  const user = useCurrentUser();
  const id = user === undefined ? undefined : (user?.id ?? "");
  const [latest, setLatest] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (id === undefined) return;
    if (!id) return setLatest(null);
    let gone = false;
    const today = todayISO();
    api
      .healthRows(addDays(today, -30), today)
      .then((r) => {
        const days = [...r.daily.map((x) => x.date), ...r.workouts.map((x) => x.date)].map((d) => String(d ?? "").slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
        if (!gone) setLatest(days.sort().pop() ?? null);
      })
      .catch(() => !gone && setLatest(null));
    return () => {
      gone = true;
    };
  }, [id]);
  return latest;
}
