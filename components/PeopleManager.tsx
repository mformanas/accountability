"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { initial, personHue } from "@/components/Calendar";
import { api } from "@/lib/api";
import type { User } from "@/lib/store/types";
import { InkLoader } from "@/components/InkLoader";

/** Add or remove people whose finished days show on this person's calendar. */
export function PeopleManager() {
  const [people, setPeople] = useState<User[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    api.watching().then(setPeople, (e: Error) => setLoadError(e.message));
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const u = await api.addWatch(name);
      setPeople((ps) => [...(ps ?? []), u]);
      setName("");
      setStatus(`Added ${u.name}. Their finished days now show on your friends board.`);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  async function remove(u: User) {
    try {
      await api.removeWatch(u.id);
      setPeople((ps) => (ps ?? []).filter((x) => x.id !== u.id));
      setStatus(`Removed ${u.name}.`);
      listHeading.current?.focus();
    } catch (err) {
      setStatus(`Couldn't remove ${u.name}. ${(err as Error).message}`);
    }
  }

  if (loadError) return <p role="alert" className="error">{loadError}</p>;

  return (
    <>
      <p role="status" className="status">
        {status}
      </p>

      <section aria-labelledby="following" className="card">
        <h2 id="following" ref={listHeading} tabIndex={-1} className="visually-hidden">
          Your friends
        </h2>
        {people === null ? (
          <InkLoader />
        ) : people.length === 0 ? (
          <p>No one yet. Add someone below.</p>
        ) : (
          <ul className="category-list">
            {people.map((u) => (
              <li key={u.id}>
                <span className="category-name">
                  <span className="person-face" aria-hidden="true" style={{ ["--hue" as string]: personHue(u.id) }}>
                    {initial(u.name)}
                  </span>
                  {u.name}
                </span>
                <button type="button" className="danger-button" onClick={() => remove(u)}>
                  Remove<span className="visually-hidden"> {u.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-person" className="card">
        <h2 id="add-person">Add a person</h2>
        <form onSubmit={add} className="add-form" noValidate>
          <label htmlFor="person-name">Their name in the app</label>
          <div className="row">
            <input
              id="person-name"
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? "person-error person-hint" : "person-hint"}
              autoComplete="off"
            />
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? "Adding…" : "Add"}
            </button>
          </div>
          <p id="person-hint" className="hint">
            They need to have opened the app with that name once.
          </p>
          {formError && (
            <p id="person-error" className="field-error">
              {formError}
            </p>
          )}
        </form>
      </section>
    </>
  );
}
