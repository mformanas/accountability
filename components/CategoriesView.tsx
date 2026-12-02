"use client";

import { useEffect, useState } from "react";
import { CategoryManager } from "@/components/CategoryManager";
import { api } from "@/lib/api";
import { loadWithCache } from "@/lib/localCache";
import type { Category } from "@/lib/store/types";

export function CategoriesView() {
  // This device's last copy shows at once; the Sheet's list follows.
  const [initial, setInitial] = useState<Category[] | null>(null);
  const [latest, setLatest] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      loadWithCache(
        "categories",
        api.categories,
        (cs, fresh) => {
          setInitial((i) => i ?? cs);
          if (fresh) setLatest(cs);
        },
        (e, hadCopy) => !hadCopy && setError(e.message),
      ),
    [],
  );
  if (error) return <p role="alert" className="error">{error}</p>;
  if (!initial) return <p role="status">Loading your categories…</p>;
  return <CategoryManager initial={initial} latest={latest} />;
}
