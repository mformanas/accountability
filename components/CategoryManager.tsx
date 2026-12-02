"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { writeCached } from "@/lib/localCache";
import { categoryEmoji } from "@/lib/fun";
import { isWeightItem, type Category } from "@/lib/store/types";

/** `initial` may be this device's copy; `latest` is the Sheet's list once it arrives. */
export function CategoryManager({ initial, latest }: { initial: Category[]; latest?: Category[] | null }) {
  const [categories, setCategories] = useState(initial);
  // Once something is changed here, the list on screen is the truth (a load that began earlier mustn't undo it).
  const edited = useRef(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!latest) return;
    if (!edited.current) setCategories(latest);
    setSettled(true);
  }, [latest]);
  // Keep this device's copy in step with the list, once it's the Sheet's list or has been changed here.
  useEffect(() => {
    if (settled || edited.current) writeCached("categories", categories);
  }, [categories, settled]);
  const [name, setName] = useState("");
  const [counts, setCounts] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const c = await api.addCategory(name, counts);
      edited.current = true;
      setCategories((cs) => [...cs.filter((x) => x.id !== c.id), c].sort((a, b) => a.sortOrder - b.sortOrder));
      setName("");
      setCounts(false);
      setStatus(`Added ${c.name}${c.counts ? " as an essential" : ""}.`);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  async function setType(c: Category, counts: boolean) {
    if (c.counts === counts) return;
    // Show the change at once, and put it back if saving fails.
    edited.current = true;
    setCategories((cs) => cs.map((x) => (x.id === c.id ? { ...x, counts } : x)));
    try {
      await api.setCategoryCounts(c.id, counts);
      setStatus(`${c.name} is now ${counts ? "an essential" : "an other item"}.`);
    } catch (err) {
      setCategories((cs) => cs.map((x) => (x.id === c.id ? { ...x, counts: c.counts } : x)));
      setStatus(`Couldn't change ${c.name}. ${(err as Error).message}`);
    }
  }

  async function remove(c: Category) {
    const kept = isWeightItem(c)
      ? "Your weigh-ins are kept, and adding an item called Weight brings it back."
      : "Past check-ins are kept but it won't show on your checklist.";
    if (!window.confirm(`Delete ${c.name}? ${kept}`)) {
      return;
    }
    try {
      await api.removeCategory(c.id);
      edited.current = true;
      setCategories((cs) => cs.filter((x) => x.id !== c.id));
      setStatus(`Deleted ${c.name}.`);
      listHeading.current?.focus();
    } catch (err) {
      setStatus(`Couldn't delete ${c.name}. ${(err as Error).message}`);
    }
  }

  return (
    <>
      <p role="status" className="status">
        {status}
      </p>

      <section aria-labelledby="your-categories" className="card">
        <h2 id="your-categories" ref={listHeading} tabIndex={-1} className="visually-hidden">
          Your items
        </h2>
        {categories.length === 0 ? (
          <p>No items yet. Add one below.</p>
        ) : (
          <ul className="category-list">
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  href={isWeightItem(c) ? "/weight/" : `/category/?id=${encodeURIComponent(c.id)}`}
                  className="category-name"
                >
                  <span className="cat-emoji" aria-hidden="true">
                    {categoryEmoji(c.name)}
                  </span>
                  {c.name}
                </Link>
                <div className="category-actions">
                  <div className="type-switch" role="group" aria-label={`Type for ${c.name}`}>
                    <button
                      type="button"
                      aria-pressed={c.counts}
                      className={c.counts ? "on essential" : undefined}
                      onClick={() => setType(c, true)}
                    >
                      <span aria-hidden="true">⭐ </span>Essential
                    </button>
                    <button
                      type="button"
                      aria-pressed={!c.counts}
                      className={!c.counts ? "on" : undefined}
                      onClick={() => setType(c, false)}
                    >
                      Other
                    </button>
                  </div>
                  <button type="button" className="danger-button" onClick={() => remove(c)}>
                    Delete<span className="visually-hidden"> {c.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-category" className="card">
        <h2 id="add-category">Add an item</h2>
        <form onSubmit={add} className="add-form" noValidate>
          <label htmlFor="category-name">Name</label>
          <div className="row">
            <input
              id="category-name"
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? "category-error" : undefined}
              autoComplete="off"
            />
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? "Adding…" : "Add"}
            </button>
          </div>
          <div className="counts-choice">
            <input
              id="category-counts"
              type="checkbox"
              checked={counts}
              onChange={(e) => setCounts(e.target.checked)}
            />
            <label htmlFor="category-counts">
              Essential <span aria-hidden="true">⭐</span>
            </label>
          </div>
          <p className="hint">Essentials are the ones that make a day complete and earn its star. You can switch this later.</p>
          {formError && (
            <p id="category-error" className="field-error">
              {formError}
            </p>
          )}
        </form>
      </section>
    </>
  );
}
