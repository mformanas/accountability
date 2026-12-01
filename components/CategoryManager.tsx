"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { api } from "@/lib/api";
import { categoryEmoji } from "@/lib/fun";
import type { Category } from "@/lib/store/types";

export function CategoryManager({ initial }: { initial: Category[] }) {
  const [categories, setCategories] = useState(initial);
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
      setCategories((cs) => [...cs, c]);
      setName("");
      setCounts(false);
      setStatus(`Added ${c.name}${c.counts ? ". It counts toward your day" : ""}.`);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  async function remove(c: Category) {
    if (!window.confirm(`Remove ${c.name}? Past check-ins are kept but it won't show on your checklist.`)) {
      return;
    }
    try {
      await api.removeCategory(c.id);
      setCategories((cs) => cs.filter((x) => x.id !== c.id));
      setStatus(`Removed ${c.name}.`);
      listHeading.current?.focus();
    } catch (err) {
      setStatus(`Couldn't remove ${c.name}. ${(err as Error).message}`);
    }
  }

  return (
    <>
      <p role="status" className="status">
        {status}
      </p>

      <section aria-labelledby="your-categories" className="card">
        <h2 id="your-categories" ref={listHeading} tabIndex={-1}>
          Your categories
        </h2>
        {categories.length === 0 ? (
          <p>No categories yet. Add one below.</p>
        ) : (
          <ul className="category-list">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/category/?id=${encodeURIComponent(c.id)}`}>
                  <span className="cat-emoji" aria-hidden="true">
                    {categoryEmoji(c.name)}
                  </span>
                  {c.name}
                </Link>
                {c.counts && (
                  <span className="counts-chip" title="Counts toward your day">
                    <span aria-hidden="true">⭐ </span>Counts
                    <span className="visually-hidden"> toward your day</span>
                  </span>
                )}
                <button type="button" className="danger-button" onClick={() => remove(c)}>
                  Remove<span className="visually-hidden"> {c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-category" className="card">
        <h2 id="add-category">Add a category</h2>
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
              Counts toward my day <span aria-hidden="true">⭐</span>
            </label>
          </div>
          <p className="hint">Ticked items are the ones that make a day complete and earn its star.</p>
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
