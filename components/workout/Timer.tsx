"use client";

import { useEffect, useState } from "react";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Countdown for timed exercises. Announces only when time is up, so screen readers aren't flooded. */
export function Timer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setLeft(seconds);
    setRunning(false);
  }, [seconds]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => (l <= 1 ? 0 : l - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (left === 0) setRunning(false);
  }, [left]);

  return (
    <div className="timer">
      <span className="timer-value" aria-hidden="true">
        {fmt(left)}
      </span>
      <span className="visually-hidden">{fmt(left)} left</span>
      <button type="button" className="primary-button" onClick={() => (left === 0 ? (setLeft(seconds), setRunning(true)) : setRunning(!running))}>
        {running ? "Pause" : left === 0 ? "Restart timer" : left === seconds ? "Start timer" : "Resume"}
      </button>
      {left !== seconds && left !== 0 && !running && (
        <button type="button" className="text-button" onClick={() => setLeft(seconds)}>
          Reset
        </button>
      )}
      <p role="status" className="visually-hidden">
        {left === 0 ? "Time's up." : ""}
      </p>
    </div>
  );
}
