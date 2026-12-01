"use client";

import { useEffect, useState } from "react";
import { formatLong, todayISO } from "@/lib/dates";
import { workoutApi } from "@/lib/workoutApi";
import {
  describeItem,
  FavoriteWorkout,
  getExercise,
  getQuickWorkout,
  QuickWorkout,
  WorkoutItem,
  WorkoutLog,
} from "@/lib/workouts";
import { ManualMode } from "./ManualMode";
import { Player } from "./Player";
import { QuickMode } from "./QuickMode";
import { Tabs } from "./Tabs";

type Running = { name: string; items: WorkoutItem[]; restSeconds?: number; warmup?: string[] };

/** Starred guided routines keep the name they had when starred; show the routine's current name instead. */
const withCurrentName = (f: FavoriteWorkout) =>
  f.source === "quick" ? { ...f, name: getQuickWorkout(f.quickId ?? "")?.name ?? f.name } : f;

const itemsOf = (f: FavoriteWorkout) => (f.source === "quick" ? getQuickWorkout(f.quickId ?? "")?.items ?? [] : f.items);

export function WorkoutPanel({ categoryId, onLogged }: { categoryId: string; onLogged?: () => void }) {
  const [tab, setTab] = useState("quick");
  const [favorites, setFavorites] = useState<FavoriteWorkout[]>([]);
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [draft, setDraft] = useState<WorkoutItem[]>([]);
  const [draftName, setDraftName] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    workoutApi.favorites().then((fs) => setFavorites(fs.map(withCurrentName)), (e: Error) => setError(e.message));
    workoutApi.logs(10).then(setLogs, (e: Error) => setError(e.message));
  }, []);

  const quickFavorite = (quickId: string) => favorites.find((f) => f.quickId === quickId);

  async function toggleQuickFavorite(w: QuickWorkout) {
    setError(null);
    try {
      const existing = quickFavorite(w.id);
      if (existing) {
        await workoutApi.removeFavorite(existing.id);
        setFavorites((fs) => fs.filter((f) => f.id !== existing.id));
        setStatus(`Removed ${w.name} from favorites.`);
      } else {
        const f = await workoutApi.favoriteQuick(w.id);
        setFavorites((fs) => [...fs, f]);
        setStatus(`Added ${w.name} to favorites.`);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function removeFavorite(f: FavoriteWorkout) {
    setError(null);
    try {
      await workoutApi.removeFavorite(f.id);
      setFavorites((fs) => fs.filter((x) => x.id !== f.id));
      setStatus(`Removed ${f.name} from favorites.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function log(date: string, name: string, mode: "quick" | "manual", items: WorkoutItem[]) {
    const entry = await workoutApi.log({ date, name, mode, items, categoryId });
    setLogs((ls) => [entry, ...(ls ?? [])].slice(0, 10));
    onLogged?.();
  }

  if (running) {
    return (
      <Player
        name={running.name}
        items={running.items}
        restSeconds={running.restSeconds}
        warmup={running.warmup}
        onExit={() => setRunning(null)}
        onFinish={async () => {
          await log(todayISO(), running.name, "quick", running.items);
          setRunning(null);
          setStatus(`Nice work. ${running.name} is logged and today's Workout is ticked off.`);
        }}
      />
    );
  }

  return (
    <>
      <p role="status" className="success">
        {status}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <Tabs
        label="Workout modes"
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: "quick",
            label: "Quick workout",
            content: (
              <QuickMode
                isFavorite={(id) => Boolean(quickFavorite(id))}
                onToggleFavorite={toggleQuickFavorite}
                onStart={(w) => setRunning({ name: w.name, items: w.items, restSeconds: w.restSeconds, warmup: w.warmup })}
              />
            ),
          },
          {
            id: "manual",
            label: "Manual",
            content: (
              <ManualMode
                items={draft}
                setItems={setDraft}
                name={draftName}
                setName={setDraftName}
                onLog={(date) => log(date, draftName.trim() || "Workout", "manual", draft)}
                onSaveFavorite={async () => {
                  const f = await workoutApi.saveCustom(draftName, draft);
                  setFavorites((fs) => [...fs, f]);
                }}
              />
            ),
          },
          {
            id: "favorites",
            label: `Favorites (${favorites.length})`,
            content: (
              <Favorites
                favorites={favorites}
                onStart={(f) => {
                  const quick = f.quickId ? getQuickWorkout(f.quickId) : undefined;
                  setRunning({ name: f.name, items: itemsOf(f), restSeconds: quick?.restSeconds, warmup: quick?.warmup });
                }}
                onEdit={(f) => {
                  setDraft(itemsOf(f).map((i) => ({ ...i })));
                  setDraftName(f.source === "custom" ? f.name : `${f.name} (my version)`);
                  setTab("manual");
                  setStatus(`Loaded ${f.name} into Manual. Change anything, then log it.`);
                }}
                onRemove={removeFavorite}
              />
            ),
          },
        ]}
      />

      <section aria-labelledby="recent-heading" className="card">
        <h2 id="recent-heading">Recent workouts</h2>
        {logs === null ? (
          <p>Loading…</p>
        ) : logs.length === 0 ? (
          <p>No workouts logged yet.</p>
        ) : (
          <ul className="log-list">
            {logs.map((l) => (
              <li key={l.id}>
                <strong>{l.name}</strong> <span className="hint">· {formatLong(l.date)}</span>
                <div className="hint">
                  {l.items.map((i) => `${getExercise(i.exerciseId)?.name ?? i.exerciseId} ${describeItem(i)}`.trim()).join("; ")}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Favorites({
  favorites,
  onStart,
  onEdit,
  onRemove,
}: {
  favorites: FavoriteWorkout[];
  onStart: (f: FavoriteWorkout) => void;
  onEdit: (f: FavoriteWorkout) => void;
  onRemove: (f: FavoriteWorkout) => void;
}) {
  if (favorites.length === 0) {
    return <p>No favorites yet. Star a quick workout, or build one in Manual and save it.</p>;
  }
  return (
    <ul className="routine-list">
      {favorites.map((f) => {
        const items = itemsOf(f);
        return (
          <li key={f.id} className="routine">
            <h3>{f.name}</h3>
            <p className="hint">
              {f.source === "quick" ? "Guided routine" : "Your workout"} ·{" "}
              {items.map((i) => getExercise(i.exerciseId)?.name).join(", ")}
            </p>
            <div className="row">
              <button type="button" className="primary-button" onClick={() => onStart(f)} disabled={!items.length}>
                Start<span className="visually-hidden"> {f.name}</span>
              </button>
              <button type="button" className="text-button" onClick={() => onEdit(f)}>
                Edit and log<span className="visually-hidden"> {f.name}</span>
              </button>
              <button type="button" className="danger-button" onClick={() => onRemove(f)}>
                Remove<span className="visually-hidden"> {f.name}</span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
